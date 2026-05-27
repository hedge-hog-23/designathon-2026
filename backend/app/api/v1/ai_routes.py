import os
import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from datetime import date
from groq import Groq
from dotenv import load_dotenv
from app.db.session import get_db
from app.db.models import Referral, Intern
from app.api.dependencies import get_current_user
from app.db.models import User

load_dotenv()
client = Groq(api_key=os.getenv("GROQ_API_KEY"))
router = APIRouter()


class DuplicateCheckRequest(BaseModel):
    candidate_name:  str
    candidate_email: str


# ── Duplicate Check ───────────────────────────────────────

@router.post("/check-duplicate")
def check_duplicate(
    req: DuplicateCheckRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # DB checks
    exact_email = db.query(Referral).filter(
        Referral.candidate_email.ilike(req.candidate_email),
        Referral.status.notin_(["rejected"]),
    ).all()

    name_parts   = req.candidate_name.lower().split()
    name_matches = db.query(Referral).filter(
        Referral.candidate_name.ilike(f"%{name_parts[-1]}%"),
        Referral.status.notin_(["rejected"]),
    ).limit(5).all()

    exact_hits = [{"id": r.id, "email": r.candidate_email, "name": r.candidate_name, "status": r.status}
                  for r in exact_email]
    name_hits  = [{"id": r.id, "email": r.candidate_email, "name": r.candidate_name, "status": r.status}
                  for r in name_matches
                  if r.candidate_email.lower() != req.candidate_email.lower()]

    is_exact_dup = len(exact_hits) > 0

    # AI assessment
    prompt = f"""You are a duplicate detection AI for an internship platform.
Analyse whether this is a duplicate referral and provide a risk assessment.

New referral:
- Name:  {req.candidate_name}
- Email: {req.candidate_email}

Exact email matches (active referrals): {json.dumps(exact_hits)}
Name-similar matches: {json.dumps(name_hits)}

Return ONLY valid JSON:
{{
  "is_duplicate": true|false,
  "confidence": 0-100,
  "risk_level": "none|low|medium|high",
  "assessment": "1-2 sentence summary",
  "recommendation": "what HR should do"
}}"""

    try:
        resp = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[{"role": "user", "content": prompt}],
            temperature=0, max_tokens=300,
        )
        raw = resp.choices[0].message.content.strip()
        ai  = json.loads(raw.replace("```json","").replace("```","").strip())
    except Exception:
        ai = {
            "is_duplicate":   is_exact_dup,
            "confidence":     100 if is_exact_dup else 0,
            "risk_level":     "high" if is_exact_dup else "none",
            "assessment":     "Exact email match found." if is_exact_dup else "No duplicate detected.",
            "recommendation": "Review before approving." if is_exact_dup else "Safe to proceed.",
        }

    return {
        "status": "success",
        "data": {
            **ai,
            "exact_matches": exact_hits,
            "name_matches":  name_hits,
        },
    }


# ── SLA Risk Predictor ────────────────────────────────────

@router.get("/sla-risk/{intern_id}")
def sla_risk(
    intern_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    intern = db.query(Intern).filter(Intern.id == intern_id).first()
    if not intern:
        raise HTTPException(status_code=404, detail="Intern not found")

    today = date.today()
    days_to_start = (intern.start_date - today).days if intern.start_date else None
    days_to_end   = (intern.end_date   - today).days if intern.end_date   else None

    pending_items = []
    if intern.joining_form_status != "submitted":  pending_items.append("Joining form not submitted")
    if intern.nda_status not in ("signed",):        pending_items.append(f"NDA status: {intern.nda_status}")
    if not intern.non_worker_id:                    pending_items.append("Non-Worker ID not created")
    if intern.ad_status != "created":               pending_items.append(f"AD account: {intern.ad_status}")
    if not intern.site_access_granted:              pending_items.append("Site access not granted")

    context = f"""Analyse SLA risk for this intern's onboarding:

Status: {intern.status}
Onboarding step: {intern.onboarding_status}
Days until start: {days_to_start if days_to_start is not None else 'unknown'}
Days until end:   {days_to_end if days_to_end is not None else 'unknown'}
Pending items ({len(pending_items)}): {', '.join(pending_items) if pending_items else 'None'}
NDA: {intern.nda_status}
Non-Worker ID: {'Yes' if intern.non_worker_id else 'No'}
AD Account: {intern.ad_status}
Site Access: {'Yes' if intern.site_access_granted else 'No'}

Return ONLY valid JSON:
{{
  "risk_level": "low|medium|high|critical",
  "score": 0-100,
  "flags": ["list of specific risk flags"],
  "recommendations": ["prioritised action items"],
  "sla_at_risk": true|false
}}"""

    try:
        resp = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[{"role": "user", "content": context}],
            temperature=0, max_tokens=400,
        )
        raw    = resp.choices[0].message.content.strip()
        result = json.loads(raw.replace("```json","").replace("```","").strip())
    except Exception:
        # Fallback scoring
        score = len(pending_items) * 20
        if days_to_start is not None and days_to_start < 3:
            score += 30
        score = min(score, 100)
        result = {
            "risk_level":      "critical" if score >= 80 else "high" if score >= 60 else "medium" if score >= 30 else "low",
            "score":           score,
            "flags":           pending_items,
            "recommendations": [f"Complete: {p}" for p in pending_items],
            "sla_at_risk":     score >= 60,
        }

    return {
        "status": "success",
        "data": {
            **result,
            "intern_id":      intern_id,
            "days_to_start":  days_to_start,
            "days_to_end":    days_to_end,
            "pending_count":  len(pending_items),
        },
    }
