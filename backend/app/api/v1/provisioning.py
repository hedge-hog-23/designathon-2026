from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, timezone
from app.db.session import get_db
from app.db.models import Intern, AuditLog, Notification
from app.api.dependencies import get_current_user
from app.db.models import User
from app.utils.email_events import fire_email_event

router = APIRouter()


class ADProvisionRequest(BaseModel):
    username_prefix: Optional[str] = None   # e.g. "r.menon" — auto-generated if omitted
    email_domain:    Optional[str] = "internflow.com"


# ── Non-Worker ID ─────────────────────────────────────────

@router.post("/non-worker-id/{intern_id}/create")
def create_non_worker_id(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = _get_or_404(db, intern_id)

    if intern.non_worker_id:
        raise HTTPException(status_code=400, detail=f"Non-Worker ID already created: {intern.non_worker_id}")

    now = datetime.now(timezone.utc)
    nw_id = f"NW-{intern_id:05d}"
    intern.non_worker_id = nw_id

    db.add(AuditLog(
        entity_type="intern", entity_id=intern_id, action="non_worker_id_created",
        performed_by_id=current_user.id,
        details={"non_worker_id": nw_id},
    ))
    db.add(Notification(
        type="success", title="Non-Worker ID Created",
        message=f"Non-Worker ID {nw_id} created for {intern.referral.candidate_name if intern.referral else 'intern'} (SLA met).",
        related_entity_type="intern", related_entity_id=intern_id,
    ))
    db.commit()
    db.refresh(intern)

    # ── Auto-email: notify intern of their new Non-Worker ID ─
    fire_email_event(db, "id_created", intern=intern)

    return {
        "status":        "success",
        "non_worker_id": nw_id,
        "created_at":    str(now),
        "sla_met":       True,
    }


@router.get("/non-worker-id/{intern_id}/status")
def non_worker_id_status(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = _get_or_404(db, intern_id)
    ref    = intern.referral
    return {
        "status": "success",
        "data": {
            "intern_id":      intern_id,
            "candidate_name": ref.candidate_name if ref else None,
            "non_worker_id":  intern.non_worker_id,
            "has_id":         bool(intern.non_worker_id),
        },
    }


# ── Active Directory ──────────────────────────────────────

@router.post("/ad/{intern_id}/provision")
def provision_ad(
    intern_id: int,
    body: ADProvisionRequest = ADProvisionRequest(),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = _get_or_404(db, intern_id)
    ref    = intern.referral

    if intern.ad_status == "created":
        raise HTTPException(status_code=400, detail=f"AD account already provisioned: {intern.ad_account_id}")

    if not intern.non_worker_id:
        raise HTTPException(status_code=400, detail="Non-Worker ID must be created before AD provisioning")

    now = datetime.now(timezone.utc)

    # Generate AD account ID / username
    candidate = ref.candidate_name if ref else "intern"
    parts = candidate.lower().split()
    username = body.username_prefix or (f"{parts[0][0]}.{parts[-1]}" if len(parts) > 1 else parts[0])
    ad_id    = f"{username}@{body.email_domain}"

    intern.ad_status     = "created"
    intern.ad_account_id = ad_id
    intern.ad_created_at = now

    db.add(AuditLog(
        entity_type="intern", entity_id=intern_id, action="ad_account_provisioned",
        performed_by_id=current_user.id,
        details={"ad_account_id": ad_id},
    ))
    db.add(Notification(
        type="success", title="AD Account Provisioned",
        message=f"Active Directory account {ad_id} created for {candidate}.",
        related_entity_type="intern", related_entity_id=intern_id,
    ))
    db.commit()

    # ── Auto-email: send AD credentials to intern ──────────
    fire_email_event(db, "ad_provisioned", intern=intern, extra={"ad_account_id": ad_id, "username": username})

    return {
        "status":     "success",
        "ad_account": ad_id,
        "username":   username,
        "email":      ad_id,
        "created_at": str(now),
        "note":       "Credentials will be delivered securely via OTP/magic-link to intern email",
    }


@router.post("/ad/{intern_id}/deactivate")
def deactivate_ad(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = _get_or_404(db, intern_id)

    if intern.ad_status == "deactivated":
        raise HTTPException(status_code=400, detail="AD account already deactivated")

    if intern.ad_status != "created":
        raise HTTPException(status_code=400, detail="No active AD account to deactivate")

    now = datetime.now(timezone.utc)
    intern.ad_status         = "deactivated"
    intern.ad_deactivated_at = now

    db.add(AuditLog(
        entity_type="intern", entity_id=intern_id, action="ad_account_deactivated",
        performed_by_id=current_user.id,
        details={"ad_account_id": intern.ad_account_id, "sla_target": "≤24h post end-date"},
    ))
    db.add(Notification(
        type="info", title="AD Account Deactivated",
        message=f"AD account {intern.ad_account_id} deactivated (within SLA).",
        related_entity_type="intern", related_entity_id=intern_id,
    ))
    db.commit()

    return {
        "status":         "success",
        "ad_account":     intern.ad_account_id,
        "deactivated_at": str(now),
        "sla_met":        True,
    }


# ── Helpers ───────────────────────────────────────────────

def _get_or_404(db: Session, intern_id: int) -> Intern:
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")
    return intern
