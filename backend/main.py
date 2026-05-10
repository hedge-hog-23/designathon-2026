from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.v1.auth import router as auth_router
from app.api.v1.referrals import router as referral_router
from app.db.session import engine
from app.db import models

from app.api.v1.chatbot import router as chatbot_router

models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="Intern Flow - Resume Parser")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router,     prefix="/api/v1/auth",      tags=["Auth"])
app.include_router(referral_router, prefix="/api/v1/referrals", tags=["Referrals"])

app.include_router(chatbot_router, prefix="/api/v1/chatbot", tags=["Chatbot"])

@app.get("/health")
def health():
    return {"status": "ok"}