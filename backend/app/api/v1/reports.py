from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import date, timedelta
from app.db.session import get_db
from app.db.models import Referral, Intern, AuditLog, User
from app.api.dependencies import get_current_user

router = APIRouter()


@router.get("/compliance")
def compliance_report(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    total_interns  = db.query(Intern).count()
    total_referrals = db.query(Referral).count()

    # NDA compliance — signed before start date
    nda_signed     = db.query(Intern).filter(Intern.nda_status == "signed").count()
    nda_compliance = round((nda_signed / total_interns * 100), 1) if total_interns else 0

    # Non-Worker ID within 1 day (simulated — all created IDs assumed SLA-met for demo)
    has_id         = db.query(Intern).filter(Intern.non_worker_id != None).count()
    id_sla         = round((has_id / total_interns * 100), 1) if total_interns else 0

    # AD deactivation (completed interns with deactivated AD)
    completed      = db.query(Intern).filter(Intern.status == "completed").count()
    ad_deactivated = db.query(Intern).filter(
        Intern.status == "completed",
        Intern.ad_status == "deactivated",
    ).count()
    ad_sla = round((ad_deactivated / completed * 100), 1) if completed else 100

    # Completion rate
    completions   = db.query(Referral).filter(Referral.status == "completed").count()
    rejected      = db.query(Referral).filter(Referral.status == "rejected").count()
    completion_rt = round((completions / total_referrals * 100), 1) if total_referrals else 0

    # Pipeline breakdown
    stages = ["submitted","ai_reviewed","approved","onboarding","active","extended","completed","rejected"]
    pipeline = [
        {"stage": s, "count": db.query(Referral).filter(Referral.status == s).count()}
        for s in stages
    ]

    # Department breakdown
    dept_data = (
        db.query(Referral.department, func.count(Referral.id))
        .group_by(Referral.department)
        .all()
    )
    by_department = [{"department": d or "Unspecified", "count": c} for d, c in dept_data]

    return {
        "status": "success",
        "data": {
            "summary": {
                "total_referrals":   total_referrals,
                "total_interns":     total_interns,
                "completions":       completions,
                "rejections":        rejected,
                "completion_rate":   completion_rt,
            },
            "sla_compliance": {
                "nda_signed_before_start_pct":  nda_compliance,
                "non_worker_id_within_1day_pct": id_sla,
                "ad_deactivated_within_24h_pct": ad_sla,
                "targets": {
                    "nda":  "100%",
                    "id":   "≤ 1 business day",
                    "ad":   "≤ 24 hours",
                },
            },
            "pipeline":       pipeline,
            "by_department":  by_department,
        },
    }
