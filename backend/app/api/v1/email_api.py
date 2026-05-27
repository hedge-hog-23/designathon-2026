from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Optional
from app.ai.email_draftor import draft_email, EMAIL_PURPOSES
from app.api.dependencies import get_current_user
from app.db.models import User

router = APIRouter()


class EmailDraftRequest(BaseModel):
    email_type: str
    intern_name: Optional[str] = None
    intern_email: Optional[str] = None
    mentor_name: Optional[str] = None
    mentor_email: Optional[str] = None
    referrer_name: Optional[str] = None
    department: Optional[str] = None
    project_title: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    non_worker_id: Optional[str] = None
    extension_end_date: Optional[str] = None
    extra_context: Optional[dict] = None


@router.get("/types")
def list_email_types(current_user: User = Depends(get_current_user)):
    return {"status": "success", "data": [
        {"key": k, "label": v} for k, v in EMAIL_PURPOSES.items()
    ]}


@router.post("/send")
def send_email(
    req: EmailDraftRequest,
    current_user: User = Depends(get_current_user),
):
    """Draft with AI then simulate sending (logs the send action)."""
    from app.db.session import SessionLocal
    from app.db.models import AuditLog, Notification

    if req.email_type not in EMAIL_PURPOSES:
        raise HTTPException(status_code=400, detail=f"Unknown email type: {req.email_type}")

    context = {
        "intern_name": req.intern_name, "intern_email": req.intern_email,
        "mentor_name": req.mentor_name, "mentor_email": req.mentor_email,
        "referrer_name": req.referrer_name, "department": req.department,
        "project_title": req.project_title, "start_date": req.start_date,
        "end_date": req.end_date, "non_worker_id": req.non_worker_id,
        "extension_end_date": req.extension_end_date, "company_name": "Intern Flow",
    }
    if req.extra_context:
        context.update(req.extra_context)

    try:
        drafted = draft_email(req.email_type, context)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    # Log send in DB
    db = SessionLocal()
    try:
        db.add(AuditLog(
            entity_type="email", entity_id=0, action=f"email_sent_{req.email_type}",
            performed_by_id=current_user.id,
            details={"to": drafted.get("to"), "subject": drafted.get("subject")},
        ))
        db.add(Notification(
            type="info", title="Email Sent",
            message=f"Email '{drafted.get('subject')}' sent to {drafted.get('to') or req.intern_email or 'recipient'}.",
            related_entity_type="email",
        ))
        db.commit()
    finally:
        db.close()

    return {
        "status":  "success",
        "message": "Email drafted and sent (simulated — connect SMTP for production)",
        "data":    drafted,
    }


@router.post("/draft")
def create_email_draft(
    req: EmailDraftRequest,
    current_user: User = Depends(get_current_user),
):
    if req.email_type not in EMAIL_PURPOSES:
        raise HTTPException(status_code=400, detail=f"Unknown email type: {req.email_type}")

    context = {
        "intern_name":     req.intern_name,
        "intern_email":    req.intern_email,
        "mentor_name":     req.mentor_name,
        "mentor_email":    req.mentor_email,
        "referrer_name":   req.referrer_name,
        "department":      req.department,
        "project_title":   req.project_title,
        "start_date":      req.start_date,
        "end_date":        req.end_date,
        "non_worker_id":   req.non_worker_id,
        "extension_end_date": req.extension_end_date,
        "company_name":    "Intern Flow",
    }
    if req.extra_context:
        context.update(req.extra_context)

    try:
        result = draft_email(req.email_type, context)
        return {"status": "success", "data": result}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
