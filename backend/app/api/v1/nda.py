from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, timezone, date
from io import BytesIO
from app.db.session import get_db
from app.db.models import Intern, AuditLog, Notification
from app.api.dependencies import get_current_user
from app.db.models import User
from app.utils.email_events import fire_email_event

router = APIRouter()


class SignCallbackPayload(BaseModel):
    intern_id: int
    signature_ref: Optional[str] = None
    signed_at:     Optional[str] = None


# ── Issue NDA ────────────────────────────────────────────

@router.post("/{intern_id}/issue")
def issue_nda(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = _get_or_404(db, intern_id)

    if intern.nda_status == "signed":
        raise HTTPException(status_code=400, detail="NDA already signed")

    now = datetime.now(timezone.utc)
    intern.nda_status = "sent"
    intern.nda_sent_at = now

    # Simulated e-sign signing URL (replace with real e-sign provider in production)
    signing_url = f"https://esign.internflow.demo/sign?intern={intern_id}&token=demo_{intern_id}"

    db.add(AuditLog(
        entity_type="intern", entity_id=intern_id, action="nda_issued",
        performed_by_id=current_user.id,
        details={"signing_url": signing_url},
    ))
    db.add(Notification(
        type="info", title="NDA Issued",
        message=f"NDA has been sent to {intern.referral.candidate_name if intern.referral else 'intern'} for signature.",
        related_entity_type="intern", related_entity_id=intern_id,
    ))
    db.commit()

    # ── Auto-email: send NDA signing link to intern ────────
    fire_email_event(db, "nda_issued", intern=intern)

    return {
        "status": "success",
        "data": {
            "nda_status":   "sent",
            "sent_at":      str(now),
            "signing_url":  signing_url,
            "message":      "NDA issued — candidate must sign before start date",
        },
    }


# ── NDA Status ───────────────────────────────────────────

@router.get("/{intern_id}/status")
def nda_status(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = _get_or_404(db, intern_id)
    ref = intern.referral
    return {
        "status": "success",
        "data": {
            "intern_id":      intern_id,
            "candidate_name": ref.candidate_name if ref else None,
            "nda_status":     intern.nda_status,
            "sent_at":        str(intern.nda_sent_at)  if intern.nda_sent_at  else None,
            "signed_at":      str(intern.nda_signed_at) if intern.nda_signed_at else None,
            "start_date":     str(intern.start_date)   if intern.start_date   else None,
        },
    }


# ── Sign Callback (webhook from e-sign provider) ─────────

@router.post("/sign-callback")
def sign_callback(payload: SignCallbackPayload, db: Session = Depends(get_db)):
    intern = _get_or_404(db, payload.intern_id)
    now = datetime.now(timezone.utc)
    intern.nda_status   = "signed"
    intern.nda_signed_at = now

    db.add(AuditLog(
        entity_type="intern", entity_id=payload.intern_id, action="nda_signed",
        performed_by_id=None,
        details={"signature_ref": payload.signature_ref},
    ))
    db.add(Notification(
        type="success", title="NDA Signed",
        message=f"NDA signed by {intern.referral.candidate_name if intern.referral else 'intern'}.",
        related_entity_type="intern", related_entity_id=payload.intern_id,
    ))
    db.commit()

    # ── Auto-email: confirm NDA receipt to intern + HR ─────
    fire_email_event(db, "nda_signed", intern=intern)

    return {"status": "success", "message": "NDA marked as signed"}


# ── Download NDA PDF ──────────────────────────────────────

@router.get("/{intern_id}/download")
def download_nda(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = _get_or_404(db, intern_id)
    ref = intern.referral

    pdf_buf = _generate_nda_pdf(
        candidate_name=ref.candidate_name if ref else "Candidate",
        department=ref.department if ref else "N/A",
        start_date=str(intern.start_date) if intern.start_date else "TBD",
        end_date=str(intern.end_date) if intern.end_date else "TBD",
        signed=intern.nda_status == "signed",
        signed_at=str(intern.nda_signed_at) if intern.nda_signed_at else None,
    )

    return StreamingResponse(
        pdf_buf,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=NDA_intern_{intern_id}.pdf"},
    )


# ── Helpers ───────────────────────────────────────────────

def _get_or_404(db, intern_id):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")
    return intern


def _generate_nda_pdf(candidate_name, department, start_date, end_date, signed, signed_at):
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.pdfgen import canvas as rl_canvas
        from reportlab.lib.colors import HexColor
    except ImportError:
        # Fallback if reportlab missing
        buf = BytesIO(b"%PDF-1.4 mock NDA document")
        buf.seek(0)
        return buf

    buf = BytesIO()
    w, h = A4
    c = rl_canvas.Canvas(buf, pagesize=A4)

    # Header bar
    c.setFillColor(HexColor("#4f46e5"))
    c.rect(0, h - 70, w, 70, fill=1, stroke=0)
    c.setFillColor(HexColor("#ffffff"))
    c.setFont("Helvetica-Bold", 18)
    c.drawCentredString(w / 2, h - 30, "INTERN FLOW")
    c.setFont("Helvetica", 10)
    c.drawCentredString(w / 2, h - 50, "Non-Disclosure Agreement")

    # Title
    c.setFillColor(HexColor("#1e293b"))
    c.setFont("Helvetica-Bold", 16)
    c.drawCentredString(w / 2, h - 110, "NON-DISCLOSURE AGREEMENT")
    c.setFont("Helvetica", 10)
    c.setFillColor(HexColor("#64748b"))
    c.drawCentredString(w / 2, h - 128, "Unpaid Internship Program")

    # Body text
    y = h - 170
    lines = [
        f"This Non-Disclosure Agreement ('Agreement') is entered into between",
        f"Intern Flow ('Company') and {candidate_name} ('Intern').",
        "",
        f"Department: {department}",
        f"Internship Period: {start_date} to {end_date}",
        "",
        "1. CONFIDENTIAL INFORMATION",
        "   The Intern agrees to keep confidential all proprietary information,",
        "   trade secrets, business processes, client data, and technical",
        "   specifications disclosed during the internship.",
        "",
        "2. OBLIGATIONS",
        "   a) Not to disclose Confidential Information to third parties.",
        "   b) Not to use Confidential Information for personal benefit.",
        "   c) To promptly return all Company materials upon request.",
        "",
        "3. DURATION",
        "   This Agreement remains in effect during the internship and for",
        "   a period of two (2) years thereafter.",
        "",
        "4. INTELLECTUAL PROPERTY",
        "   All work product created during the internship shall remain",
        "   the exclusive property of the Company.",
        "",
        "5. UNPAID NATURE",
        "   The Intern acknowledges this is an unpaid internship for",
        "   educational and professional development purposes only.",
    ]
    c.setFillColor(HexColor("#334155"))
    for line in lines:
        if y < 150:
            break
        weight = "Helvetica-Bold" if line and not line.startswith(" ") and line[0].isdigit() else "Helvetica"
        c.setFont(weight, 9)
        c.drawString(60, y, line)
        y -= 14

    # Signature area
    y_sig = 120
    c.setStrokeColor(HexColor("#94a3b8"))
    c.setLineWidth(0.5)
    c.line(60, y_sig, 230, y_sig)
    c.line(w - 230, y_sig, w - 60, y_sig)
    c.setFont("Helvetica", 8)
    c.setFillColor(HexColor("#64748b"))
    c.drawString(60, y_sig - 12, "Intern Signature")
    c.drawString(60, y_sig - 22, candidate_name)
    if signed and signed_at:
        c.drawString(60, y_sig - 32, f"Signed: {signed_at[:10]}")
    c.drawString(w - 230, y_sig - 12, "Authorised Signatory")
    c.drawString(w - 230, y_sig - 22, "HR Manager, Intern Flow")

    # Status stamp
    if signed:
        c.setStrokeColor(HexColor("#059669"))
        c.setFillColor(HexColor("#d1fae5"))
        c.roundRect(w / 2 - 55, 55, 110, 28, 5, fill=1)
        c.setFillColor(HexColor("#059669"))
        c.setFont("Helvetica-Bold", 11)
        c.drawCentredString(w / 2, 65, "✓  SIGNED")
    else:
        c.setStrokeColor(HexColor("#d97706"))
        c.setFillColor(HexColor("#fef3c7"))
        c.roundRect(w / 2 - 65, 55, 130, 28, 5, fill=1)
        c.setFillColor(HexColor("#b45309"))
        c.setFont("Helvetica-Bold", 11)
        c.drawCentredString(w / 2, 65, "⚠  PENDING SIGNATURE")

    c.save()
    buf.seek(0)
    return buf
