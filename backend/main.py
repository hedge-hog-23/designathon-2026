from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.db.session import engine
from app.db import models

from app.api.v1.auth          import router as auth_router
from app.api.v1.referrals     import router as referral_router
from app.api.v1.chatbot       import router as chatbot_router
from app.api.v1.interns       import router as intern_router
from app.api.v1.dashboard     import router as dashboard_router
from app.api.v1.email_api     import router as email_router
from app.api.v1.notifications import router as notif_router
from app.api.v1.nda           import router as nda_router
from app.api.v1.provisioning  import router as provisioning_router
from app.api.v1.reports       import router as reports_router
from app.api.v1.ai_routes     import router as ai_router
from app.api.v1.users         import router as users_router

models.Base.metadata.create_all(bind=engine)

# ── Idempotent column migrations ─────────────────────────
# Uses SQLAlchemy inspector so it works on SQLite, PostgreSQL, and MySQL
from sqlalchemy import text as _sql_text
from sqlalchemy import inspect as _sa_inspect
import logging as _mig_log

try:
    _inspector = _sa_inspect(engine)
    _user_cols = [c["name"] for c in _inspector.get_columns("users")]
    if "must_change_password" not in _user_cols:
        with engine.connect() as _conn:
            # Use DEFAULT 0 (integer) for SQLite compatibility; PostgreSQL also accepts it
            _conn.execute(_sql_text(
                "ALTER TABLE users ADD COLUMN must_change_password BOOLEAN DEFAULT 0"
            ))
            _conn.commit()
        _mig_log.getLogger("migration").info("Added must_change_password column to users table")
except Exception as _mig_err:
    _mig_log.getLogger("migration").warning(f"Column migration skipped: {_mig_err}")

app = FastAPI(title="Hexaware Internship Platform", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # or specify: ["http://localhost:3000"]
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router,         prefix="/api/v1/auth",          tags=["Auth"])
app.include_router(users_router,        prefix="/api/v1/users",         tags=["Users"])
app.include_router(referral_router,     prefix="/api/v1/referrals",     tags=["Referrals"])
app.include_router(chatbot_router,      prefix="/api/v1/chatbot",       tags=["Chatbot"])
app.include_router(intern_router,       prefix="/api/v1/interns",       tags=["Interns"])
app.include_router(nda_router,          prefix="/api/v1/nda",           tags=["NDA"])
app.include_router(provisioning_router, prefix="/api/v1",               tags=["Provisioning"])
app.include_router(dashboard_router,    prefix="/api/v1/dashboard",     tags=["Dashboard"])
app.include_router(reports_router,      prefix="/api/v1/reports",       tags=["Reports"])
app.include_router(email_router,        prefix="/api/v1/email",         tags=["Email"])
app.include_router(notif_router,        prefix="/api/v1/notifications", tags=["Notifications"])
app.include_router(ai_router,           prefix="/api/v1/ai",            tags=["AI"])


@app.get("/health")
def health():
    return {"status": "ok", "version": "2.0.0"}