from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.db.models import Notification, User
from app.api.dependencies import get_current_user

router = APIRouter()


@router.get("/")
def list_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notifs = (
        db.query(Notification)
        .filter(
            (Notification.recipient_id == current_user.id) |
            (Notification.recipient_id == None)
        )
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    return {"status": "success", "data": [
        {
            "id":           n.id,
            "type":         n.type,
            "title":        n.title,
            "message":      n.message,
            "is_read":      n.is_read,
            "entity_type":  n.related_entity_type,
            "entity_id":    n.related_entity_id,
            "created_at":   str(n.created_at),
        }
        for n in notifs
    ]}


@router.patch("/{notif_id}/read")
def mark_read(
    notif_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    n = db.query(Notification).filter(Notification.id == notif_id).first()
    if n:
        n.is_read = True
        db.commit()
    return {"status": "success"}


@router.post("/escalate/{task_id}")
def escalate_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Escalate a stalled onboarding task (task_id = intern_id)."""
    from app.db.models import Intern
    intern = db.query(Intern).filter(Intern.id == task_id).first()

    label = f"Intern #{task_id}"
    if intern and intern.referral:
        label = intern.referral.candidate_name

    n = Notification(
        type="error",
        title="⚠️ Escalation Raised",
        message=(
            f"Onboarding task escalated for {label}. "
            f"Current step: {intern.onboarding_status if intern else 'unknown'}. "
            "Immediate attention required — SLA at risk."
        ),
        related_entity_type="intern",
        related_entity_id=task_id,
    )
    db.add(n)
    db.commit()
    db.refresh(n)
    return {
        "status":  "success",
        "message": f"Escalation raised for {label}",
        "notification_id": n.id,
    }


@router.patch("/read-all")
def mark_all_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.query(Notification).filter(
        (Notification.recipient_id == current_user.id) |
        (Notification.recipient_id == None)
    ).update({"is_read": True})
    db.commit()
    return {"status": "success"}
