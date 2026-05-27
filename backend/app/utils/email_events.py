"""
email_events.py — Automatic email notifications for Intern Flow events.

Call `fire_email_event(db, event_key, referral=..., intern=..., extra={...})`
immediately after any DB commit in a route handler.

Non-blocking — spawns a daemon thread so the API response returns instantly.

SMTP env vars (all optional — simulate if absent):
  SMTP_HOST, SMTP_PORT  (default 587)
  SMTP_USER, SMTP_PASS
  SMTP_FROM             (default no-reply@internflow.com)
"""

import os
import threading
import smtplib
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

logger = logging.getLogger(__name__)

# ── SMTP config ───────────────────────────────────────────
SMTP_HOST = os.getenv("SMTP_HOST")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER")
SMTP_PASS = os.getenv("SMTP_PASS")
SMTP_FROM = os.getenv("SMTP_FROM", "no-reply@internflow.com")

HR_EMAIL       = os.getenv("HR_EMAIL",       "hr@hexaware.com")
SECURITY_EMAIL = os.getenv("SECURITY_EMAIL", "prakash@hexaware.com")
IT_EMAIL       = os.getenv("IT_EMAIL",       "sanjay@hexaware.com")

# ── Event → list of (email_type, [recipient_roles]) ──────
# Each event can trigger multiple emails to different recipients.
# recipient roles: "intern" | "mentor" | "referrer" | "hr" | "security"
EVENT_MAP: dict[str, list[tuple[str, list[str]]]] = {
    # New referral submitted
    "referral_submitted": [
        ("referral_form_request", ["referrer"]),   # Template 1 — to referrer
    ],
    # Referral approved — official offer letter to candidate
    "referral_approved": [
        ("congratulations", ["intern"]),            # Template 8 — to candidate
    ],
    # Referral rejected
    "referral_rejected": [
        ("rejection", ["intern"]),
    ],
    # Onboarding started — multiple emails fire at once
    "onboarding_started": [
        ("nda_and_joining_form",  ["intern"]),      # Template 2 — candidate gets NDA + joining form
        ("id_creation_alert",     ["hr"]),           # Template 3 — HR gets NW ID request
        ("intern_connect_mentor", ["intern"]),       # Template 11 — candidate told to contact mentor
        ("mentor_connect_intern", ["mentor"]),       # Template 12 — mentor told to connect with intern
    ],
    # NDA issued / DocuSign sent
    "nda_issued": [
        ("nda_docusign", ["intern"]),               # Template 4 — DocuSign notification
    ],
    # NDA signed by intern
    "nda_signed": [
        ("nda_signed_confirmation", ["intern"]),    # Confirmation to intern
        ("nda_signed_confirmation", ["hr"]),        # Copy to HR
    ],
    # All documentation complete — everyone gets the "ready to start" mail
    "documentation_complete": [
        ("start_confirmation", ["intern"]),          # Template 5
        ("start_confirmation", ["mentor"]),
        ("start_confirmation", ["referrer"]),
    ],
    # Documentation delayed
    "documentation_delay": [
        ("delay_notification", ["mentor"]),          # Template 6
        ("delay_notification", ["referrer"]),
    ],
    # Security/access provisioning needed
    "security_access": [
        ("site_access_alert", ["security"]),         # Template 7 — admin & security
    ],
    # Non-Worker ID created
    "id_created": [
        ("id_created_intern", ["intern"]),           # Intern notified of their ID
    ],
    # AD account provisioned — credentials + mentor update
    "ad_provisioned": [
        ("ad_credentials",       ["intern"]),        # Template 9 — credentials to intern
        ("mentor_contact_update", ["mentor"]),       # Template 10 — mentor gets intern's new email
    ],
    # Internship ending soon
    "internship_ending": [
        ("closure_reminder",       ["mentor"]),      # Template 13 — mentor notified of end + extension option
        ("ad_deactivation_request", ["hr"]),         # Template 14 — HR asked to deactivate ID
    ],
    # Certificate issued
    "certificate_issued": [
        ("certificate_ready", ["intern"]),           # Template 16 — intern gets their certificate
    ],

    # ── Escalation / reminder events (fired by PO / HR) ──────────────────
    "nda_reminder": [
        ("nda_reminder",           ["intern"]),      # Nudge intern to sign NDA
        ("nda_reminder_hr",        ["hr"]),          # Also copy HR
    ],
    "joining_form_reminder": [
        ("joining_form_reminder",  ["intern"]),      # Nudge intern to submit joining form
    ],
    "id_reminder": [
        ("id_reminder",            ["hr"]),          # Remind HR to create Non-Worker ID
    ],
    "ad_reminder": [
        ("ad_reminder",            ["it"]),          # Remind IT to provision AD account
    ],
    "access_reminder": [
        ("access_reminder",        ["security"]),    # Remind Security to grant site access
    ],
}


# ── Context builder ───────────────────────────────────────

def _build_context(referral=None, intern=None, extra: dict | None = None) -> dict:
    ctx: dict = {"company_name": "Hexaware"}

    ref = referral or (intern.referral if intern else None)
    if ref:
        ctx.update({
            "intern_name":        ref.candidate_name,
            "intern_email":       ref.candidate_email,
            "candidate_phone":    ref.candidate_phone or "",
            "candidate_college":  ref.candidate_college or "",
            "candidate_degree":   ref.candidate_degree or "",
            "mentor_name":        ref.mentor_name or "",
            "mentor_email":       ref.mentor_email or "",
            "department":         ref.department or "",
            "project_title":      ref.project_title or "",
            "start_date":         str(ref.start_date) if ref.start_date else "",
            "end_date":           str(ref.end_date) if ref.end_date else "",
            "duration_months":    str(ref.duration_months or ""),
            "joining_location":   "Chennai",   # default; customise via extra if needed
        })
        # Referrer email — available if referrer FK loaded
        if ref.referrer:
            ctx["referrer_name"]  = ref.referrer.name
            ctx["referrer_email"] = ref.referrer.email

    if intern:
        if intern.non_worker_id:
            ctx["non_worker_id"] = intern.non_worker_id
        if getattr(intern, "ad_account_id", None):
            ctx["ad_account_id"] = intern.ad_account_id
        if getattr(intern, "extension_end_date", None):
            ctx["extension_end_date"] = str(intern.extension_end_date)

    if extra:
        ctx.update(extra)

    return ctx


def _resolve_to(role: str, ctx: dict) -> str | None:
    mapping = {
        "intern":   ctx.get("intern_email"),
        "mentor":   ctx.get("mentor_email"),
        "hr":       HR_EMAIL,
        "referrer": ctx.get("referrer_email"),
        "security": ctx.get("security_email", SECURITY_EMAIL),
        "it":       ctx.get("it_email", IT_EMAIL),
    }
    return mapping.get(role) or None


# ── SMTP sender ───────────────────────────────────────────

def _smtp_send(to: str, subject: str, body: str) -> bool:
    if not SMTP_HOST:
        logger.info(f"[EMAIL SIMULATED] To={to!r} | {subject!r}")
        return False

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"]    = SMTP_FROM
    msg["To"]      = to
    msg.attach(MIMEText(body, "plain"))

    try:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=10) as srv:
            srv.ehlo()
            srv.starttls()
            if SMTP_USER and SMTP_PASS:
                srv.login(SMTP_USER, SMTP_PASS)
            srv.sendmail(SMTP_FROM, [to], msg.as_string())
        logger.info(f"[EMAIL SENT] To={to!r} | {subject!r}")
        return True
    except Exception as exc:
        logger.error(f"[EMAIL ERROR] {exc}")
        return False


# ── Background worker ─────────────────────────────────────

def _send_worker(event: str, ctx: dict, jobs: list[tuple[str, list[str]]]):
    """Runs in a daemon thread — drafts + sends each email job."""
    from app.db.session import SessionLocal
    from app.ai.email_draftor import draft_email
    from app.db.models import AuditLog, Notification

    db = SessionLocal()
    try:
        for email_type, recipients in jobs:
            for role in recipients:
                to_email = _resolve_to(role, ctx)
                if not to_email:
                    continue

                role_ctx = {**ctx, "recipient_role": role}
                try:
                    drafted = draft_email(email_type, role_ctx)
                    subject = drafted.get("subject") or f"Intern Flow — {event.replace('_', ' ').title()}"
                    body    = drafted.get("body") or ""
                    sent    = _smtp_send(to_email, subject, body)

                    db.add(AuditLog(
                        entity_type="email",
                        entity_id=0,
                        action=f"auto_email_{event}",
                        performed_by_id=None,
                        details={
                            "event":     event,
                            "type":      email_type,
                            "to":        to_email,
                            "role":      role,
                            "subject":   subject,
                            "sent":      sent,
                            "simulated": not sent,
                        },
                    ))
                    db.add(Notification(
                        type="info",
                        title="📧 Email Sent" if sent else "📧 Email Queued",
                        message=f'{"Sent" if sent else "Simulated"}: "{subject}" → {to_email}',
                        related_entity_type="email",
                    ))

                except Exception as exc:
                    logger.error(f"[EMAIL_EVENTS] {event}/{email_type} → {to_email}: {exc}")

        db.commit()

    except Exception as exc:
        logger.error(f"[EMAIL_EVENTS] worker commit error: {exc}")
        try:
            db.rollback()
        except Exception:
            pass
    finally:
        db.close()


# ── Public API ────────────────────────────────────────────

def fire_email_event(
    _db,
    event: str,
    referral=None,
    intern=None,
    extra: dict | None = None,
):
    """
    Trigger automatic email notifications for a system event.
    Non-blocking — returns immediately after spawning a daemon thread.

    Args:
        _db:      SQLAlchemy session (unused — worker opens its own)
        event:    key from EVENT_MAP
        referral: Referral ORM object (optional)
        intern:   Intern ORM object (optional)
        extra:    extra context dict (e.g. ad_account_id, deadline)
    """
    jobs = EVENT_MAP.get(event)
    if not jobs:
        logger.warning(f"fire_email_event: unknown event '{event}'")
        return

    # Snapshot context NOW — ORM objects aren't thread-safe after session closes
    ctx = _build_context(referral=referral, intern=intern, extra=extra)

    threading.Thread(
        target=_send_worker,
        args=(event, ctx, jobs),
        daemon=True,
        name=f"email-{event}",
    ).start()
