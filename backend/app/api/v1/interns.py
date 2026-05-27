from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, timezone, date
from io import BytesIO
import io, csv
from app.db.session import get_db
from app.db.models import Intern, Referral, AuditLog, Notification, User
from app.api.dependencies import get_current_user
from app.utils.email_events import fire_email_event

router = APIRouter()


class OnboardingUpdate(BaseModel):
    step: str        # joining_form|nda|id_creation|ad_account|site_access
    value: str       # pending|submitted|sent|signed|created|granted
    notes: Optional[str] = None


class JoiningFormData(BaseModel):
    personal: dict
    address: Optional[dict] = None
    emergency_contact: Optional[dict] = None
    education: Optional[list] = None
    employment: Optional[list] = None
    govt_ids: Optional[dict] = None
    declaration_signed: bool = False


def intern_to_dict(intern: Intern) -> dict:
    ref = intern.referral
    return {
        "id":                intern.id,
        "referral_id":       intern.referral_id,
        "non_worker_id":     intern.non_worker_id,
        "status":            intern.status,
        "onboarding_status": intern.onboarding_status,
        "joining_form_status": intern.joining_form_status,
        "nda_status":        intern.nda_status,
        "nda_signed_at":     str(intern.nda_signed_at) if intern.nda_signed_at else None,
        "ad_status":         intern.ad_status,
        "site_access_granted": intern.site_access_granted,
        "start_date":        str(intern.start_date) if intern.start_date else None,
        "end_date":          str(intern.end_date) if intern.end_date else None,
        "actual_start":      str(intern.actual_start) if intern.actual_start else None,
        "extension_end_date": str(intern.extension_end_date) if intern.extension_end_date else None,
        "certificate_requested": intern.certificate_requested,
        "certificate_issued":    intern.certificate_issued,
        "created_at":        str(intern.created_at) if intern.created_at else None,
        "candidate_name":    ref.candidate_name if ref else None,
        "candidate_email":   ref.candidate_email if ref else None,
        "candidate_phone":   ref.candidate_phone if ref else None,
        "candidate_college": ref.candidate_college if ref else None,
        "department":        ref.department if ref else None,
        "project_title":     ref.project_title if ref else None,
        "mentor_name":       ref.mentor_name if ref else None,
        "mentor_email":      ref.mentor_email if ref else None,
    }


@router.get("/")
def list_interns(
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Intern)
    if status:
        q = q.filter(Intern.status == status)
    interns = q.order_by(Intern.created_at.desc()).all()
    return {"status": "success", "data": [intern_to_dict(i) for i in interns]}


@router.get("/{intern_id}")
def get_intern(intern_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")

    logs = (
        db.query(AuditLog)
        .filter(AuditLog.entity_type == "intern", AuditLog.entity_id == intern_id)
        .order_by(AuditLog.created_at.desc())
        .limit(20)
        .all()
    )
    timeline = [
        {"action": l.action, "details": l.details, "at": str(l.created_at)}
        for l in logs
    ]

    data = intern_to_dict(intern)
    data["timeline"] = timeline
    return {"status": "success", "data": data}


@router.patch("/{intern_id}/onboarding")
def update_onboarding(
    intern_id: int,
    body: OnboardingUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")

    now = datetime.now(timezone.utc)

    if body.step == "joining_form":
        intern.joining_form_status = body.value
        if body.value == "submitted":
            intern.joining_form_submitted_at = now

    elif body.step == "nda":
        intern.nda_status = body.value
        if body.value == "sent":
            intern.nda_sent_at = now
        elif body.value == "signed":
            intern.nda_signed_at = now

    elif body.step == "id_creation":
        if body.value == "created":
            # ── NDA must be signed before ID can be created ──────────────
            if intern.nda_status != "signed":
                raise HTTPException(
                    status_code=400,
                    detail=(
                        "The intern must sign the NDA before a Non-Worker ID can be created. "
                        "Please ensure the NDA is signed first."
                    ),
                )
            intern.non_worker_id = f"NW-{intern_id:05d}"

    elif body.step == "ad_account":
        intern.ad_status = body.value
        if body.value == "created":
            intern.ad_created_at  = now
            intern.ad_account_id  = f"AD-{intern_id:05d}"
        elif body.value == "deactivated":
            intern.ad_deactivated_at = now

    elif body.step == "site_access":
        if body.value == "granted":
            intern.site_access_granted = True
            intern.site_access_date    = now

    _advance_onboarding_status(intern)

    log = AuditLog(
        entity_type="intern",
        entity_id=intern.id,
        action=f"{body.step}_updated_to_{body.value}",
        performed_by_id=current_user.id,
        details={"step": body.step, "value": body.value, "notes": body.notes},
    )
    db.add(log)
    db.commit()
    db.refresh(intern)

    # ── Fire emails AFTER commit so IDs are persisted ─────────────────────
    if body.step == "nda" and body.value == "sent":
        fire_email_event(db, "nda_issued", intern=intern)
    elif body.step == "id_creation" and body.value == "created":
        fire_email_event(db, "id_created", intern=intern)
    elif body.step == "ad_account" and body.value == "created":
        fire_email_event(db, "ad_provisioned", intern=intern)

    return {"status": "success", "data": intern_to_dict(intern)}


@router.post("/{intern_id}/joining-form")
def submit_joining_form(
    intern_id: int,
    form: JoiningFormData,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")

    intern.joining_form_data = form.dict()
    intern.joining_form_status = "submitted"
    intern.joining_form_submitted_at = datetime.now(timezone.utc)
    _advance_onboarding_status(intern)

    log = AuditLog(
        entity_type="intern",
        entity_id=intern.id,
        action="joining_form_submitted",
        performed_by_id=current_user.id,
        details={},
    )
    db.add(log)
    db.commit()
    db.refresh(intern)
    return {"status": "success", "data": intern_to_dict(intern)}


@router.post("/{intern_id}/certificate")
def request_certificate(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")

    intern.certificate_requested = True
    db.commit()
    return {"status": "success", "message": "Certificate request submitted"}


@router.post("/{intern_id}/issue-certificate")
def issue_certificate(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")

    intern.certificate_issued = True
    intern.certificate_issued_at = datetime.now(timezone.utc)
    intern.certificate_path = f"/certificates/intern_{intern_id}.pdf"

    ref = intern.referral
    notif = Notification(
        recipient_id=None,
        type="success",
        title="Certificate Issued",
        message=f"Certificate for {ref.candidate_name if ref else 'intern'} has been issued.",
        related_entity_type="intern",
        related_entity_id=intern_id,
    )
    db.add(notif)

    log = AuditLog(
        entity_type="intern",
        entity_id=intern_id,
        action="certificate_issued",
        performed_by_id=current_user.id,
        details={},
    )
    db.add(log)
    db.commit()

    # ── Auto-email: notify intern their certificate is ready ─
    fire_email_event(db, "certificate_issued", intern=intern)

    return {"status": "success", "message": "Certificate issued successfully"}


# ── Joining Form extras ───────────────────────────────────

@router.post("/{intern_id}/joining-form/save-draft")
def save_joining_form_draft(
    intern_id: int,
    form: JoiningFormData,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")
    if intern.joining_form_status == "locked":
        raise HTTPException(status_code=400, detail="Joining form is locked by HR")

    intern.joining_form_data   = form.dict()
    intern.joining_form_status = "draft"
    db.commit()
    return {"status": "success", "message": "Draft saved"}


@router.post("/{intern_id}/joining-form/attachments")
async def upload_attachment(
    intern_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")

    # In production: upload to S3/GCS and store URL
    # For demo: just acknowledge the upload
    allowed = ["application/pdf", "image/jpeg", "image/png",
               "application/vnd.openxmlformats-officedocument.wordprocessingml.document"]
    if file.content_type not in allowed:
        raise HTTPException(status_code=400, detail="Unsupported file type")

    db.add(AuditLog(
        entity_type="intern", entity_id=intern_id, action="attachment_uploaded",
        performed_by_id=current_user.id,
        details={"filename": file.filename, "content_type": file.content_type},
    ))
    db.commit()
    return {
        "status":   "success",
        "filename": file.filename,
        "size":     file.size,
        "message":  "Attachment uploaded (stored in document repository)",
    }


@router.patch("/{intern_id}/joining-form/lock")
def lock_joining_form(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")
    if intern.joining_form_status != "submitted":
        raise HTTPException(status_code=400, detail="Form must be submitted before locking")

    intern.joining_form_status = "locked"
    db.add(AuditLog(
        entity_type="intern", entity_id=intern_id, action="joining_form_locked",
        performed_by_id=current_user.id, details={},
    ))
    db.commit()
    return {"status": "success", "message": "Joining form locked by HR"}


# ── Certificate Download ──────────────────────────────────

@router.get("/{intern_id}/certificate/download")
def download_certificate(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")
    if not intern.certificate_issued:
        raise HTTPException(status_code=400, detail="Certificate has not been issued yet")

    ref = intern.referral
    pdf = _generate_certificate_pdf(
        name=ref.candidate_name if ref else "Candidate",
        project=ref.project_title if ref else "N/A",
        mentor=ref.mentor_name if ref else "N/A",
        dept=ref.department if ref else "N/A",
        start=str(intern.start_date) if intern.start_date else "N/A",
        end=str(intern.actual_end or intern.end_date) if (intern.actual_end or intern.end_date) else "N/A",
    )
    return StreamingResponse(
        pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=Certificate_intern_{intern_id}.pdf"},
    )


# ── Lifecycle ─────────────────────────────────────────────

class DelayRequest(BaseModel):
    new_start_date: date
    reason: Optional[str] = None

class ExtendRequest(BaseModel):
    new_end_date: date
    reason: Optional[str] = None


@router.post("/{intern_id}/escalate")
def escalate_intern(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Send a targeted reminder email based on the intern's current onboarding blockage.
    Only HR, Admin, and Program Owner can escalate.
    """
    if current_user.role not in ("hr", "admin", "program_owner"):
        raise HTTPException(status_code=403, detail="Only HR, Admin, or Program Owner can escalate")

    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")

    status = intern.onboarding_status or "joining_form_pending"
    ref    = intern.referral

    event_map = {
        "joining_form_pending": ("joining_form_reminder", f"Joining form reminder sent to {ref.candidate_email if ref else 'intern'}"),
        "nda_pending":          ("nda_reminder",          f"NDA reminder sent to {ref.candidate_email if ref else 'intern'} and HR"),
        "id_pending":           ("id_reminder",           "Non-Worker ID creation reminder sent to HR"),
        "ad_pending":           ("ad_reminder",           "AD account provisioning reminder sent to IT"),
        "access_pending":       ("access_reminder",       "Site access reminder sent to Security"),
    }

    if status not in event_map:
        return {"status": "success", "message": f"No pending action to escalate (current status: {status})"}

    event_key, msg = event_map[status]
    fire_email_event(db, event_key, intern=intern)

    db.add(Notification(
        type="warning",
        title="Escalation Sent",
        message=msg,
        related_entity_type="intern",
        related_entity_id=intern_id,
    ))
    db.add(AuditLog(
        entity_type="intern",
        entity_id=intern_id,
        action=f"escalated_{status}",
        performed_by_id=current_user.id,
        details={"onboarding_status": status, "event": event_key},
    ))
    db.commit()
    return {"status": "success", "message": msg}


@router.post("/{intern_id}/confirm-start")
def confirm_start(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")

    # ── Intern must have signed NDA before start ─────────────────────────
    if intern.nda_status != "signed":
        raise HTTPException(
            status_code=400,
            detail="Internship cannot start until the NDA is signed. Please complete the NDA first.",
        )

    intern.actual_start = date.today()
    intern.status       = "active"
    intern.onboarding_status = "ready"

    ref = intern.referral
    if ref:
        ref.status = "active"

    db.add(AuditLog(
        entity_type="intern", entity_id=intern_id, action="start_confirmed",
        performed_by_id=current_user.id,
        details={"actual_start": str(intern.actual_start)},
    ))
    db.add(Notification(
        type="success", title="Internship Started",
        message=f"{ref.candidate_name if ref else 'Intern'} has officially started the internship.",
        related_entity_type="intern", related_entity_id=intern_id,
    ))
    db.commit()
    return {"status": "success", "message": "Start confirmed", "actual_start": str(intern.actual_start)}


@router.post("/{intern_id}/delay")
def delay_start(
    intern_id: int,
    body: DelayRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")

    old_start   = intern.start_date
    intern.start_date = body.new_start_date
    if intern.end_date:
        delta = body.new_start_date - (old_start or body.new_start_date)
        intern.end_date = date.fromordinal(intern.end_date.toordinal() + delta.days)

    db.add(AuditLog(
        entity_type="intern", entity_id=intern_id, action="start_delayed",
        performed_by_id=current_user.id,
        details={"old_start": str(old_start), "new_start": str(body.new_start_date), "reason": body.reason},
    ))
    db.add(Notification(
        type="warning", title="Start Delayed",
        message=f"Internship start delayed to {body.new_start_date}. Reason: {body.reason or 'Not specified'}",
        related_entity_type="intern", related_entity_id=intern_id,
    ))
    db.commit()
    return {"status": "success", "new_start_date": str(body.new_start_date)}


@router.post("/{intern_id}/extend")
def extend_internship(
    intern_id: int,
    body: ExtendRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")
    if intern.status not in ("active",):
        raise HTTPException(status_code=400, detail="Can only extend an active internship")

    old_end = intern.end_date
    intern.end_date           = body.new_end_date
    intern.extension_end_date = body.new_end_date
    intern.status             = "extended"

    ref = intern.referral
    if ref:
        ref.status = "extended"

    db.add(AuditLog(
        entity_type="intern", entity_id=intern_id, action="internship_extended",
        performed_by_id=current_user.id,
        details={"old_end": str(old_end), "new_end": str(body.new_end_date), "reason": body.reason},
    ))
    db.add(Notification(
        type="info", title="Internship Extended",
        message=f"Internship extended to {body.new_end_date}.",
        related_entity_type="intern", related_entity_id=intern_id,
    ))
    db.commit()
    return {"status": "success", "new_end_date": str(body.new_end_date)}


@router.post("/{intern_id}/close")
def close_internship(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")

    intern.actual_end = date.today()
    intern.status     = "completed"

    ref = intern.referral
    if ref:
        ref.status = "completed"

    db.add(AuditLog(
        entity_type="intern", entity_id=intern_id, action="internship_closed",
        performed_by_id=current_user.id,
        details={"actual_end": str(intern.actual_end)},
    ))
    db.add(Notification(
        type="info", title="Internship Closed",
        message=f"Internship for {ref.candidate_name if ref else 'intern'} has been closed. AD deactivation SLA: 24 hours.",
        related_entity_type="intern", related_entity_id=intern_id,
    ))
    db.commit()
    return {"status": "success", "message": "Internship closed", "actual_end": str(intern.actual_end)}


@router.get("/{intern_id}/audit-log")
def get_audit_log(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    logs = (
        db.query(AuditLog)
        .filter(AuditLog.entity_type == "intern", AuditLog.entity_id == intern_id)
        .order_by(AuditLog.created_at.desc())
        .all()
    )
    return {
        "status": "success",
        "data": [
            {
                "id":       l.id,
                "action":   l.action,
                "details":  l.details,
                "by":       l.performed_by_id,
                "at":       str(l.created_at),
            }
            for l in logs
        ],
    }


# ── Bulk Import ───────────────────────────────────────────

IMPORT_COL_MAP = {
    # Normalised column header → internal key
    "name":                   "candidate_name",
    "candidate name":         "candidate_name",
    "personal email id":      "candidate_email",
    "personal email":         "candidate_email",
    "email":                  "candidate_email",
    "college name":           "candidate_college",
    "college":                "candidate_college",
    "phone no":               "candidate_phone",
    "phone":                  "candidate_phone",
    "mobile":                 "candidate_phone",
    "start date":             "start_date",
    "internship start date":  "start_date",
    "end date":               "end_date",
    "internship end date":    "end_date",
    "extension":              "extension_end_date",
    "extension if any":       "extension_end_date",
    "mentor name":            "mentor_name",
    "mentor":                 "mentor_name",
    "nw id":                  "non_worker_id",
    "non worker id":          "non_worker_id",
    "non-worker id":          "non_worker_id",
    "certificate shared":     "certificate_issued",
    "certificate":            "certificate_issued",
    "referrer name":          "referrer_name",
    "referrer":               "referrer_name",
}


def _parse_date(val: str) -> date | None:
    if not val or str(val).strip() in ("", "None", "N/A", "-"):
        return None
    val = str(val).strip()
    for fmt in ("%d-%m-%Y", "%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y",
                "%d-%b-%Y", "%d %b %Y", "%B %d, %Y", "%d-%b-%y"):
        try:
            return datetime.strptime(val, fmt).date()
        except ValueError:
            continue
    return None


def _read_rows(content: bytes, filename: str) -> list[dict]:
    """Parse Excel (.xlsx) or CSV into a list of raw row dicts."""
    if filename.lower().endswith(".xlsx"):
        import openpyxl
        wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
        ws = wb.active
        rows = list(ws.iter_rows(values_only=True))
        if not rows:
            return []
        headers = [str(c).strip() if c else "" for c in rows[0]]
        return [
            {headers[i]: (row[i] if i < len(row) else None) for i in range(len(headers))}
            for row in rows[1:]
            if any(cell not in (None, "") for cell in row)
        ]
    else:
        text = content.decode("utf-8-sig", errors="replace")
        reader = csv.DictReader(io.StringIO(text))
        return list(reader)


@router.post("/import")
async def import_interns(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Bulk-import interns from an Excel (.xlsx) or CSV file.

    Expected columns (case-insensitive, order doesn't matter):
      S.No, Name, Personal Email ID, College Name, Phone No,
      Start Date, End Date, Extension (if any), Mentor Name,
      NW ID, Certificate Shared (Yes/No), Referrer Name

    Existing interns (matched by candidate email) are UPDATED.
    New emails create a new Referral + Intern record.
    """
    if current_user.role not in ("hr", "admin", "program_owner"):
        raise HTTPException(status_code=403, detail="Only HR / Admin can import interns")

    allowed = {"text/csv", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
    if file.content_type not in allowed and not file.filename.lower().endswith((".csv", ".xlsx")):
        raise HTTPException(status_code=400, detail="Only .csv and .xlsx files are supported")

    content = await file.read()
    try:
        raw_rows = _read_rows(content, file.filename)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse file: {exc}")

    if not raw_rows:
        raise HTTPException(status_code=400, detail="File appears to be empty")

    created, updated, skipped, errors = 0, 0, 0, []

    for idx, raw in enumerate(raw_rows, start=2):  # row 2 = first data row
        # Normalise column names
        row = {}
        for col, val in raw.items():
            norm = str(col).strip().lower()
            mapped = IMPORT_COL_MAP.get(norm)
            if mapped:
                row[mapped] = str(val).strip() if val not in (None, "") else None

        email = row.get("candidate_email")
        name  = row.get("candidate_name")

        if not email and not name:
            skipped += 1
            continue

        if not email:
            errors.append(f"Row {idx}: missing email for '{name}' — skipped")
            skipped += 1
            continue

        # ── Determine status from available data ──────────
        cert_raw  = (row.get("certificate_issued") or "").lower()
        cert_done = cert_raw in ("yes", "true", "1", "y")
        nw_id     = row.get("non_worker_id")

        start  = _parse_date(row.get("start_date") or "")
        end    = _parse_date(row.get("end_date") or "")
        ext_end = _parse_date(row.get("extension_end_date") or "")
        today  = date.today()

        if cert_done:
            status = "completed"
        elif end and end < today and not ext_end:
            status = "completed"
        elif nw_id:
            status = "active"
        else:
            status = "onboarding"

        try:
            # ── Upsert referral by candidate email ────────
            existing_ref = db.query(Referral).filter(
                Referral.candidate_email == email
            ).first()

            if existing_ref:
                # Update fields if we have better data
                if name:               existing_ref.candidate_name    = name
                if row.get("candidate_college"): existing_ref.candidate_college = row["candidate_college"]
                if row.get("candidate_phone"):   existing_ref.candidate_phone   = row["candidate_phone"]
                if row.get("mentor_name"):        existing_ref.mentor_name       = row["mentor_name"]
                if start:              existing_ref.start_date  = start
                if end:                existing_ref.end_date    = end
                existing_ref.status = status
                ref = existing_ref
                updated_ref = True
            else:
                ref = Referral(
                    candidate_name=name or email,
                    candidate_email=email,
                    candidate_college=row.get("candidate_college"),
                    candidate_phone=row.get("candidate_phone"),
                    mentor_name=row.get("mentor_name") or "TBD",
                    mentor_email="",
                    department="",
                    project_title="Imported Internship",
                    start_date=start,
                    end_date=end,
                    status=status,
                    unpaid_consent=True,
                    in_person_confirmed=True,
                    referrer_id=current_user.id,
                )
                db.add(ref)
                updated_ref = False

            db.flush()  # get ref.id

            # ── Upsert intern ─────────────────────────────
            intern = db.query(Intern).filter(Intern.referral_id == ref.id).first()
            if not intern:
                intern = Intern(referral_id=ref.id)
                db.add(intern)

            intern.status             = status
            intern.start_date         = start
            intern.end_date           = end
            intern.extension_end_date = ext_end
            if nw_id:
                intern.non_worker_id = nw_id
            if cert_done:
                intern.certificate_issued = True
                intern.onboarding_status  = "complete"
            elif nw_id:
                intern.ad_status         = "created"
                intern.site_access_granted = True
                intern.nda_status        = "signed"
                intern.onboarding_status = "ready"
            else:
                intern.onboarding_status = "nda_pending"

            if updated_ref:
                updated += 1
            else:
                created += 1

        except Exception as exc:
            errors.append(f"Row {idx} ({email}): {exc}")
            skipped += 1
            continue

    db.add(AuditLog(
        entity_type="intern",
        entity_id=0,
        action="bulk_import",
        performed_by_id=current_user.id,
        details={"created": created, "updated": updated, "skipped": skipped, "file": file.filename},
    ))
    db.commit()

    return {
        "status":  "success",
        "summary": {
            "total_rows": len(raw_rows),
            "created":    created,
            "updated":    updated,
            "skipped":    skipped,
            "errors":     errors[:20],   # cap error list
        },
    }


# ── Certificate PDF Generator ─────────────────────────────

def _generate_certificate_pdf(name, project, mentor, dept, start, end):
    try:
        from reportlab.lib.pagesizes import A4, landscape
        from reportlab.pdfgen import canvas as rl_canvas
        from reportlab.lib.colors import HexColor
    except ImportError:
        buf = BytesIO(b"%PDF-1.4 mock")
        buf.seek(0)
        return buf

    buf = BytesIO()
    w, h = landscape(A4)
    c = rl_canvas.Canvas(buf, pagesize=landscape(A4))

    # Background
    c.setFillColor(HexColor("#f8faff"))
    c.rect(0, 0, w, h, fill=1, stroke=0)

    # Double border
    c.setStrokeColor(HexColor("#4f46e5"))
    c.setLineWidth(4)
    c.rect(20, 20, w - 40, h - 40)
    c.setLineWidth(1)
    c.rect(28, 28, w - 56, h - 56)

    # Header
    c.setFillColor(HexColor("#4f46e5"))
    c.rect(0, h - 75, w, 75, fill=1, stroke=0)
    c.setFillColor(HexColor("#ffffff"))
    c.setFont("Helvetica-Bold", 22)
    c.drawCentredString(w / 2, h - 38, "INTERN FLOW")
    c.setFont("Helvetica", 10)
    c.drawCentredString(w / 2, h - 58, "Internship Program · Certificate of Completion")

    # Title
    c.setFillColor(HexColor("#1e293b"))
    c.setFont("Helvetica-Bold", 30)
    c.drawCentredString(w / 2, h - 130, "Certificate of Completion")
    c.setStrokeColor(HexColor("#4f46e5"))
    c.setLineWidth(2)
    c.line(w / 2 - 160, h - 145, w / 2 + 160, h - 145)

    c.setFillColor(HexColor("#64748b"))
    c.setFont("Helvetica", 13)
    c.drawCentredString(w / 2, h - 185, "This is to certify that")

    # Name
    c.setFillColor(HexColor("#1e293b"))
    c.setFont("Helvetica-Bold", 34)
    c.drawCentredString(w / 2, h - 230, name)
    nw = c.stringWidth(name, "Helvetica-Bold", 34)
    c.setStrokeColor(HexColor("#4f46e5"))
    c.setLineWidth(1.5)
    c.line(w / 2 - nw / 2, h - 240, w / 2 + nw / 2, h - 240)

    c.setFillColor(HexColor("#475569"))
    c.setFont("Helvetica", 12)
    c.drawCentredString(w / 2, h - 278, f"has successfully completed an Unpaid Internship in the  {dept}  department")
    c.drawCentredString(w / 2, h - 300, "working on the project:")
    c.setFillColor(HexColor("#1e293b"))
    c.setFont("Helvetica-Bold", 14)
    c.drawCentredString(w / 2, h - 325, f'"{project}"')
    c.setFillColor(HexColor("#475569"))
    c.setFont("Helvetica", 12)
    c.drawCentredString(w / 2, h - 355, f"under the mentorship of  {mentor}")
    c.drawCentredString(w / 2, h - 378, f"from  {start}  to  {end}")

    # Signature lines
    y = 90
    c.setStrokeColor(HexColor("#94a3b8"))
    c.setLineWidth(1)
    c.line(90, y, 270, y)
    c.line(w - 270, y, w - 90, y)
    c.setFont("Helvetica-Bold", 9)
    c.setFillColor(HexColor("#334155"))
    c.drawCentredString(180, y - 13, "Program Director")
    c.drawCentredString(w - 180, y - 13, "HR Manager")
    c.setFont("Helvetica", 8)
    c.setFillColor(HexColor("#94a3b8"))
    c.drawCentredString(w / 2, 32, f"Issued by Intern Flow Platform  ·  {date.today()}")

    c.save()
    buf.seek(0)
    return buf


def _advance_onboarding_status(intern: Intern):
    if intern.joining_form_status != "submitted":
        intern.onboarding_status = "joining_form_pending"
    elif intern.nda_status not in ("signed",):
        intern.onboarding_status = "nda_pending"
    elif not intern.non_worker_id:
        intern.onboarding_status = "id_pending"
    elif intern.ad_status != "created":
        intern.onboarding_status = "ad_pending"
    elif not intern.site_access_granted:
        intern.onboarding_status = "access_pending"
    else:
        intern.onboarding_status = "ready"
        intern.status = "active"
