from datetime import date
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import or_
from app.api.dependencies import get_current_user
from app.db.models import User, Intern, Referral
from app.db.session import get_db

router = APIRouter()

MENTOR_MAX_INTERNS = 3


@router.get("/mentors")
def list_mentors(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Returns all mentor users with their current intern count and capacity.

    Capacity = active interns (onboarding/active/extended whose end_date >= today)
             + approved referrals not yet onboarded (slot reserved).

    An intern whose end date has already passed no longer occupies a slot even
    if the status hasn't been manually updated to 'completed'.
    """
    today   = date.today()
    mentors = db.query(User).filter(User.role == "mentor").all()

    result = []
    for m in mentors:
        # Interns currently in-flight whose period hasn't ended yet
        intern_count = (
            db.query(Intern)
            .join(Referral, Referral.id == Intern.referral_id)
            .filter(
                Referral.mentor_email == m.email,
                Intern.status.in_(["onboarding", "active", "extended"]),
                or_(Intern.end_date.is_(None), Intern.end_date >= today),
            )
            .count()
        )

        # Approved referrals that don't have an intern record yet (not yet onboarded)
        approved_count = (
            db.query(Referral)
            .filter(
                Referral.mentor_email == m.email,
                Referral.status == "approved",
                ~db.query(Intern).filter(Intern.referral_id == Referral.id).exists(),
            )
            .count()
        )

        active_count = intern_count + approved_count
        result.append({
            "id":            m.id,
            "name":          m.name,
            "email":         m.email,
            "department":    m.department or "",
            "active_interns": active_count,
            "max_interns":   MENTOR_MAX_INTERNS,
            "at_capacity":   active_count >= MENTOR_MAX_INTERNS,
        })

    # Available mentors first, then alphabetical
    result.sort(key=lambda x: (x["at_capacity"], x["name"]))
    return {"status": "success", "data": result}


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return {
        "status": "success",
        "data": {
            "id":         current_user.id,
            "name":       current_user.name,
            "email":      current_user.email,
            "role":       current_user.role,
            "department": current_user.department,
            "phone":      current_user.phone,
            "created_at": str(current_user.created_at) if current_user.created_at else None,
        },
    }
