import os
import uuid
import shutil
from typing import Optional
from datetime import date
from fastapi import APIRouter, UploadFile, File, HTTPException, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.ai.resume_parser import parse_resume
from app.db.session import get_db
from app.db.models import Referral, Intern, AuditLog, User, Notification
from app.api.dependencies import get_current_user
from app.utils.s3_upload import upload_resume_to_s3
from app.utils.email_events import fire_email_event
import bcrypt as _bcrypt

router = APIRouter()

UPLOAD_DIR = "temp_resumes"
os.makedirs(UPLOAD_DIR, exist_ok=True)

ALLOWED_TYPES = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]


# ─── Schemas ──────────────────────────────────────────────

class ReferralCreate(BaseModel):
    candidate_name:    str
    candidate_email:   str
    candidate_phone:   Optional[str] = None
    candidate_college: Optional[str] = None
    candidate_degree:  Optional[str] = None
    mentor_name:       str
    mentor_email:      str
    mentor_department: Optional[str] = None
    department:        Optional[str] = None
    project_title:     str
    project_description:  Optional[str] = None
    internship_location:  Optional[str] = None
    start_date:        Optional[date] = None
    end_date:          Optional[date] = None
    duration_months:   Optional[int] = None
    unpaid_consent:    bool
    in_person_confirmed: bool
    relationship_declaration: Optional[str] = "none"
    parsed_resume:     Optional[dict] = None


class ReferralStatusUpdate(BaseModel):
    status: str
    notes:  Optional[str] = None


# ─── Helpers ──────────────────────────────────────────────

class ReferralUpdate(BaseModel):
    mentor_name:          Optional[str] = None
    mentor_email:         Optional[str] = None
    mentor_department:    Optional[str] = None
    department:           Optional[str] = None
    project_title:        Optional[str] = None
    project_description:  Optional[str] = None
    internship_location:  Optional[str] = None
    start_date:           Optional[date] = None
    end_date:             Optional[date] = None
    duration_months:      Optional[int]  = None


def _to_dict(r: Referral) -> dict:
    return {
        "id":                r.id,
        "status":            r.status,
        "candidate_name":    r.candidate_name,
        "candidate_email":   r.candidate_email,
        "candidate_phone":   r.candidate_phone,
        "candidate_college": r.candidate_college,
        "candidate_degree":  r.candidate_degree,
        "mentor_name":       r.mentor_name,
        "mentor_email":      r.mentor_email,
        "mentor_department": r.mentor_department,
        "department":        r.department,
        "project_title":     r.project_title,
        "project_description": r.project_description,
        "internship_location": r.internship_location,
        "start_date":        str(r.start_date) if r.start_date else None,
        "end_date":          str(r.end_date) if r.end_date else None,
        "duration_months":   r.duration_months,
        "unpaid_consent":    r.unpaid_consent,
        "in_person_confirmed": r.in_person_confirmed,
        "relationship_declaration": r.relationship_declaration,
        "is_duplicate":      r.is_duplicate,
        "duplicate_ref_id":  r.duplicate_ref_id,
        "parsed_resume":     r.parsed_resume,
        "ai_confidence":     r.ai_confidence,
        "hr_notes":          r.hr_notes,
        "referrer_id":       r.referrer_id,
        "intern_id":         r.intern.id if r.intern else None,
        "created_at":        str(r.created_at) if r.created_at else None,
        "updated_at":        str(r.updated_at) if r.updated_at else None,
    }


# ─── AI Resume Parsing ────────────────────────────────────

@router.post("/parse-resume")
async def parse_resume_endpoint(file: UploadFile = File(...)):
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail="Only PDF and DOCX files are supported")

    ext = ".pdf" if "pdf" in file.content_type else ".docx"
    file_id   = str(uuid.uuid4())
    temp_path = os.path.join(UPLOAD_DIR, f"{file_id}{ext}")

    with open(temp_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    try:
        result = parse_resume(temp_path)

        # ── Upload to S3 (no-op if AWS creds not configured) ──
        s3_key = f"resumes/{file_id}{ext}"
        s3_url = upload_resume_to_s3(temp_path, s3_key)
        if s3_url:
            result["resume_s3_url"] = s3_url

        return {"status": "success", "data": result}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)


# ─── Referral CRUD ────────────────────────────────────────

@router.post("/")
def create_referral(
    data: ReferralCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # ── 1. Block: active referral with the same email ────────────────────
    active_by_email = db.query(Referral).filter(
        Referral.candidate_email == data.candidate_email,
        Referral.status.notin_(["rejected", "completed"]),
    ).first()
    if active_by_email:
        raise HTTPException(
            status_code=409,
            detail=(
                f"An active referral already exists for {data.candidate_email} "
                f"(current status: '{active_by_email.status}'). "
                "A new referral cannot be created for the same candidate while one is in progress."
            ),
        )

    # ── 2. Block: different candidate using the same phone number ────────
    if data.candidate_phone and data.candidate_phone.strip():
        phone_conflict = db.query(Referral).filter(
            Referral.candidate_phone == data.candidate_phone.strip(),
            Referral.status.notin_(["rejected", "completed"]),
            Referral.candidate_email != data.candidate_email,
        ).first()
        if phone_conflict:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Phone number {data.candidate_phone} is already linked to an active referral "
                    f"for a different candidate ({phone_conflict.candidate_email}). "
                    "This may indicate a duplicate submission. Please verify the candidate details."
                ),
            )

    # ── 3. Flag: historical match (rejected/completed) — allow but mark ──
    prev_by_email = db.query(Referral).filter(
        Referral.candidate_email == data.candidate_email,
    ).order_by(Referral.created_at.desc()).first()

    prev_by_phone = None
    if data.candidate_phone and data.candidate_phone.strip():
        prev_by_phone = db.query(Referral).filter(
            Referral.candidate_phone == data.candidate_phone.strip(),
        ).order_by(Referral.created_at.desc()).first()

    is_duplicate   = bool(prev_by_email or prev_by_phone)
    dup_source     = prev_by_email or prev_by_phone
    duplicate_ref_id = dup_source.id if dup_source else None

    referral = Referral(
        referrer_id=current_user.id,
        status="submitted",
        is_duplicate=is_duplicate,
        duplicate_ref_id=duplicate_ref_id,
        **data.dict(),
    )
    db.add(referral)
    db.commit()
    db.refresh(referral)

    db.add(AuditLog(
        entity_type="referral",
        entity_id=referral.id,
        action="created",
        performed_by_id=current_user.id,
        details={"candidate": data.candidate_name},
    ))
    db.commit()

    # ── Auto-email: notify HR a new referral was submitted ──
    fire_email_event(db, "referral_submitted", referral=referral)

    return {"status": "success", "data": _to_dict(referral)}


@router.get("/")
def list_referrals(
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Referral)
    if status:
        q = q.filter(Referral.status == status)
    if current_user.role == "referrer":
        q = q.filter(Referral.referrer_id == current_user.id)
    referrals = q.order_by(Referral.created_at.desc()).all()
    return {"status": "success", "data": [_to_dict(r) for r in referrals]}


@router.get("/{referral_id}")
def get_referral(
    referral_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    r = db.query(Referral).filter(Referral.id == referral_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Not found")
    return {"status": "success", "data": _to_dict(r)}


@router.get("/mine")
def my_referrals(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Returns only the referrals submitted by the current user."""
    referrals = (
        db.query(Referral)
        .filter(Referral.referrer_id == current_user.id)
        .order_by(Referral.created_at.desc())
        .all()
    )
    return {"status": "success", "data": [_to_dict(r) for r in referrals]}


@router.patch("/{referral_id}")
def update_referral(
    referral_id: int,
    body: ReferralUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    r = db.query(Referral).filter(Referral.id == referral_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Not found")
    if r.status not in ("submitted", "ai_reviewed"):
        raise HTTPException(status_code=400, detail="Cannot edit a referral that has already been approved or is in progress")

    for field, value in body.dict(exclude_unset=True).items():
        setattr(r, field, value)

    db.add(AuditLog(
        entity_type="referral", entity_id=r.id, action="fields_updated",
        performed_by_id=current_user.id, details=body.dict(exclude_unset=True),
    ))
    db.commit()
    db.refresh(r)
    return {"status": "success", "data": _to_dict(r)}


@router.delete("/{referral_id}")
def withdraw_referral(
    referral_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    r = db.query(Referral).filter(Referral.id == referral_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Not found")
    if r.status in ("onboarding", "active", "extended"):
        raise HTTPException(status_code=400, detail="Cannot withdraw a referral that is already onboarding or active")

    old_status = r.status
    r.status   = "rejected"
    r.hr_notes = f"Withdrawn by referrer (was: {old_status})"

    db.add(AuditLog(
        entity_type="referral", entity_id=r.id, action="withdrawn",
        performed_by_id=current_user.id, details={"previous_status": old_status},
    ))
    db.commit()
    return {"status": "success", "message": "Referral withdrawn"}


@router.patch("/{referral_id}/status")
def update_status(
    referral_id: int,
    body: ReferralStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    r = db.query(Referral).filter(Referral.id == referral_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Not found")

    old_status = r.status
    r.status = body.status
    if body.notes:
        r.hr_notes = body.notes

    new_intern = None
    if body.status == "onboarding" and old_status == "approved" and not r.intern:
        new_intern = Intern(
            referral_id=r.id,
            start_date=r.start_date,
            end_date=r.end_date,
            status="onboarding",
            onboarding_status="joining_form_pending",
        )
        db.add(new_intern)

    # ── Auto-create intern User account when HR gives final approval ──
    if body.status == "approved":
        existing_user = db.query(User).filter(User.email == r.candidate_email).first()
        if not existing_user:
            pw_hash = _bcrypt.hashpw(b"Password123!", _bcrypt.gensalt()).decode()
            new_user = User(
                name=r.candidate_name,
                email=r.candidate_email,
                password=pw_hash,
                role="intern",
                department=r.department,
                must_change_password=True,
            )
            db.add(new_user)
            db.add(Notification(
                type="info",
                title="Intern Account Created",
                message=f"Login account created for {r.candidate_name} ({r.candidate_email}) with default password. They must change it on first login.",
                related_entity_type="referral",
                related_entity_id=r.id,
            ))

    db.add(AuditLog(
        entity_type="referral",
        entity_id=r.id,
        action="status_changed",
        performed_by_id=current_user.id,
        details={"from": old_status, "to": body.status, "notes": body.notes},
    ))
    db.commit()
    db.refresh(r)

    # ── Auto-emails on status transitions ──────────────────
    if body.status == "approved":
        fire_email_event(db, "referral_approved", referral=r)
    elif body.status == "rejected":
        fire_email_event(db, "referral_rejected", referral=r)
    elif body.status == "onboarding":
        fire_email_event(db, "onboarding_started", referral=r, intern=new_intern or r.intern)

    return {"status": "success", "data": _to_dict(r)}