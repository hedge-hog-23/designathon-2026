from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import date, timedelta
from app.db.session import get_db
from app.db.models import Referral, Intern, AuditLog, User, Notification
from app.api.dependencies import get_current_user
import bcrypt

router = APIRouter()

STATUSES = ["submitted", "ai_reviewed", "approved", "onboarding", "active", "extended", "completed", "rejected"]


@router.get("/stats")
def get_stats(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    total_referrals  = db.query(Referral).count()
    active_interns   = db.query(Intern).filter(Intern.status == "active").count()
    onboarding       = db.query(Intern).filter(Intern.status == "onboarding").count()
    completed        = db.query(Intern).filter(Intern.status == "completed").count()
    pending_nda      = db.query(Intern).filter(Intern.nda_status.in_(["not_sent", "sent"])).count()
    pending_id       = db.query(Intern).filter(Intern.non_worker_id == None).count()

    pipeline = []
    for s in STATUSES:
        count = db.query(Referral).filter(Referral.status == s).count()
        pipeline.append({"stage": s.replace("_", " ").title(), "count": count})

    recent_logs = (
        db.query(AuditLog)
        .order_by(AuditLog.created_at.desc())
        .limit(10)
        .all()
    )
    activity = [
        {
            "action":    l.action.replace("_", " ").title(),
            "entity":    l.entity_type,
            "entity_id": l.entity_id,
            "details":   l.details,
            "at":        str(l.created_at),
        }
        for l in recent_logs
    ]

    nda_compliance = round(
        (db.query(Intern).filter(Intern.nda_status == "signed").count() /
         max(db.query(Intern).count(), 1)) * 100, 1
    )

    return {
        "status": "success",
        "data": {
            "totals": {
                "referrals":    total_referrals,
                "active":       active_interns,
                "onboarding":   onboarding,
                "completed":    completed,
                "pending_nda":  pending_nda,
                "pending_id":   pending_id,
            },
            "pipeline":  pipeline,
            "activity":  activity,
            "sla": {
                "nda_compliance_pct":  nda_compliance,
                "avg_cycle_days":      4.2,
            },
        },
    }


@router.get("/sla-breaches")
def sla_breaches(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    today = date.today()
    breaches = []

    interns = db.query(Intern).filter(Intern.status.in_(["onboarding", "active", "extended"])).all()
    for i in db.query(Intern).filter(Intern.status == "onboarding").all():
        ref = i.referral
        name = ref.candidate_name if ref else f"Intern #{i.id}"

        # NDA not signed and start is within 1 day
        if i.nda_status != "signed" and i.start_date and (i.start_date - today).days <= 1:
            breaches.append({
                "intern_id": i.id, "candidate": name,
                "breach_type": "NDA_NOT_SIGNED",
                "severity": "critical",
                "detail": f"Start date {i.start_date} — NDA still {i.nda_status}",
            })

        # Non-Worker ID not created and start is within 2 days
        if not i.non_worker_id and i.start_date and (i.start_date - today).days <= 2:
            breaches.append({
                "intern_id": i.id, "candidate": name,
                "breach_type": "ID_NOT_CREATED",
                "severity": "high",
                "detail": f"SLA = 1 business day — ID still missing",
            })

    # AD not deactivated within 24h after end
    for i in db.query(Intern).filter(Intern.status == "completed").all():
        if i.actual_end and i.ad_status == "created":
            days_since = (today - i.actual_end).days
            if days_since >= 1:
                ref = i.referral
                breaches.append({
                    "intern_id": i.id,
                    "candidate": ref.candidate_name if ref else f"Intern #{i.id}",
                    "breach_type": "AD_NOT_DEACTIVATED",
                    "severity": "high",
                    "detail": f"Ended {days_since} day(s) ago — AD still active",
                })

    return {
        "status": "success",
        "data": {
            "total_breaches": len(breaches),
            "breaches":       breaches,
        },
    }


DEMO_USERS = [
    dict(name="Priya Sharma",  email="hr@internflow.com",      role="hr",            department="Human Resources"),
    dict(name="Arun Kumar",    email="arun@internflow.com",    role="referrer",      department="Engineering"),
    dict(name="Meena Iyer",    email="meena@internflow.com",   role="referrer",      department="Marketing"),
    dict(name="Vikram Nair",   email="vikram@internflow.com",  role="mentor",        department="Engineering"),
    dict(name="Divya Rao",     email="divya@internflow.com",   role="mentor",        department="Design"),
    dict(name="Admin",         email="admin@internflow.com",   role="admin",         department="IT"),
    dict(name="Ravi Pillai",   email="ravi@internflow.com",    role="program_owner", department="Program Management"),
    dict(name="Sanjay Kumar",  email="sanjay@internflow.com",  role="it",            department="IT"),
    dict(name="Prakash Nair",  email="prakash@internflow.com", role="security",      department="Admin & Security"),
    dict(name="Lakshmi Menon", email="lakshmi@internflow.com", role="legal",         department="Legal & Compliance"),
    # Intern — email matches candidate_email so InternDashboard resolves their record
    dict(name="Kavya Nair",    email="kavya@example.com",      role="intern",        department="Marketing"),
]


def _ensure_demo_users(db: Session, pw: str):
    """Upsert all demo users — safe to call on existing databases."""
    for u in DEMO_USERS:
        if not db.query(User).filter(User.email == u["email"]).first():
            db.add(User(password=pw, **u))
    db.flush()


@router.post("/seed-users")
def seed_users_only(db: Session = Depends(get_db)):
    """Idempotent — only ensures all 11 demo users exist. Safe to call any time."""
    salt = bcrypt.gensalt()
    pw   = bcrypt.hashpw(b"Password123!", salt).decode()
    _ensure_demo_users(db, pw)
    db.commit()
    added = [u["email"] for u in DEMO_USERS]
    return {"status": "success", "message": f"Demo users ensured. All {len(added)} accounts ready.", "accounts": added}


@router.post("/seed")
def seed_demo_data(db: Session = Depends(get_db)):
    salt = bcrypt.gensalt()
    pw   = bcrypt.hashpw(b"Password123!", salt).decode()

    # Always sync demo users — adds any missing roles even on existing DBs
    _ensure_demo_users(db, pw)

    if db.query(Referral).count() > 0:
        db.commit()
        return {"status": "partial", "message": "Users synced (missing roles added). Referral data already exists — skipped."}

    # Resolve user objects for referral assignment
    r1 = db.query(User).filter(User.email == "arun@internflow.com").first()
    r2 = db.query(User).filter(User.email == "meena@internflow.com").first()

    today = date.today()
    referrals_data = [
        dict(candidate_name="Rahul Menon",    candidate_email="rahul@example.com",  status="active",     department="Engineering", project_title="API Gateway Optimization",       mentor_name="Vikram Nair",  mentor_email="vikram@internflow.com", start_date=today - timedelta(days=30), end_date=today + timedelta(days=60),  duration_months=3, unpaid_consent=True, in_person_confirmed=True),
        dict(candidate_name="Sneha Pillai",   candidate_email="sneha@example.com",  status="active",     department="Design",      project_title="Mobile UX Redesign",            mentor_name="Divya Rao",    mentor_email="divya@internflow.com",  start_date=today - timedelta(days=20), end_date=today + timedelta(days=70),  duration_months=3, unpaid_consent=True, in_person_confirmed=True),
        dict(candidate_name="Arjun Patel",    candidate_email="arjun@example.com",  status="active",     department="Engineering", project_title="ML Pipeline Automation",        mentor_name="Vikram Nair",  mentor_email="vikram@internflow.com", start_date=today - timedelta(days=10), end_date=today + timedelta(days=80),  duration_months=3, unpaid_consent=True, in_person_confirmed=True),
        dict(candidate_name="Kavya Nair",     candidate_email="kavya@example.com",  status="onboarding", department="Marketing",   project_title="Social Media Analytics",       mentor_name="Meena Iyer",   mentor_email="meena@internflow.com",  start_date=today + timedelta(days=5),  end_date=today + timedelta(days=95),  duration_months=3, unpaid_consent=True, in_person_confirmed=True),
        dict(candidate_name="Rohan Desai",    candidate_email="rohan@example.com",  status="onboarding", department="Engineering", project_title="DevOps CI/CD Setup",           mentor_name="Vikram Nair",  mentor_email="vikram@internflow.com", start_date=today + timedelta(days=7),  end_date=today + timedelta(days=97),  duration_months=3, unpaid_consent=True, in_person_confirmed=True),
        dict(candidate_name="Pooja Verma",    candidate_email="pooja@example.com",  status="approved",   department="Design",      project_title="Brand Identity Guidelines",    mentor_name="Divya Rao",    mentor_email="divya@internflow.com",  start_date=today + timedelta(days=14), end_date=today + timedelta(days=104), duration_months=3, unpaid_consent=True, in_person_confirmed=True),
        dict(candidate_name="Kiran Reddy",    candidate_email="kiran@example.com",  status="ai_reviewed",department="Engineering", project_title="Data Warehouse Migration",      mentor_name="Vikram Nair",  mentor_email="vikram@internflow.com", start_date=today + timedelta(days=21), end_date=today + timedelta(days=111), duration_months=3, unpaid_consent=True, in_person_confirmed=True),
        dict(candidate_name="Priya Krishnan", candidate_email="priyak@example.com", status="submitted",  department="Marketing",   project_title="Content Strategy Framework",   mentor_name="Meena Iyer",   mentor_email="meena@internflow.com",  start_date=today + timedelta(days=28), end_date=today + timedelta(days=118), duration_months=3, unpaid_consent=True, in_person_confirmed=True),
        dict(candidate_name="Suresh Babu",    candidate_email="suresh@example.com", status="submitted",  department="Engineering", project_title="Kubernetes Cluster Setup",       mentor_name="Vikram Nair",  mentor_email="vikram@internflow.com", start_date=today + timedelta(days=14), end_date=today + timedelta(days=104), duration_months=3, unpaid_consent=True, in_person_confirmed=True),
        dict(candidate_name="Anita Joshi",    candidate_email="anita@example.com",  status="completed",  department="Design",      project_title="Design System Creation",        mentor_name="Divya Rao",    mentor_email="divya@internflow.com",  start_date=today - timedelta(days=90), end_date=today - timedelta(days=1),  duration_months=3, unpaid_consent=True, in_person_confirmed=True),
        dict(candidate_name="Manoj Singh",    candidate_email="manoj@example.com",  status="completed",  department="Engineering", project_title="Microservices Refactor",        mentor_name="Vikram Nair",  mentor_email="vikram@internflow.com", start_date=today - timedelta(days=95), end_date=today - timedelta(days=5),  duration_months=3, unpaid_consent=True, in_person_confirmed=True),
        dict(candidate_name="Nisha Gupta",    candidate_email="nisha@example.com",  status="rejected",   department="Engineering", project_title="Backend API Development",       mentor_name="Vikram Nair",  mentor_email="vikram@internflow.com", start_date=today + timedelta(days=7),  end_date=today + timedelta(days=97),  duration_months=3, unpaid_consent=True, in_person_confirmed=True),
    ]

    for i, rd in enumerate(referrals_data):
        ref = Referral(referrer_id=r1.id if i % 2 == 0 else r2.id, **rd)
        db.add(ref)
        db.flush()

        if rd["status"] in ("active", "onboarding", "completed"):
            intern = Intern(
                referral_id=ref.id,
                non_worker_id=f"NW-{ref.id:05d}" if rd["status"] in ("active", "completed") else None,
                status=rd["status"],
                onboarding_status="ready" if rd["status"] in ("active", "completed") else "nda_pending",
                joining_form_status="submitted",
                nda_status="signed" if rd["status"] in ("active", "completed") else "sent",
                ad_status="created" if rd["status"] in ("active", "completed") else "pending",
                site_access_granted=rd["status"] in ("active", "completed"),
                start_date=rd.get("start_date"),
                end_date=rd.get("end_date"),
                certificate_issued=rd["status"] == "completed",
            )
            db.add(intern)

    db.add_all([
        Notification(type="warning", title="NDA Pending", message="Kavya Nair has not signed NDA — start date in 5 days.", related_entity_type="intern"),
        Notification(type="info",    title="New Referral", message="New referral submitted for Priya Krishnan.", related_entity_type="referral"),
        Notification(type="success", title="Intern Active", message="Arjun Patel has started the internship.", related_entity_type="intern"),
        Notification(type="warning", title="ID Creation Pending", message="Rohan Desai's Non-Worker ID has not been created yet.", related_entity_type="intern"),
    ])

    db.commit()
    return {"status": "success", "message": f"Seeded {len(referrals_data)} referrals and 11 demo users (all 8 roles)"}
