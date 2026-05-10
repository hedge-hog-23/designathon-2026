import os
import bcrypt
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from pydantic import BaseModel
from jose import jwt
from app.db.session import get_db
from app.db.models import User
from dotenv import load_dotenv

load_dotenv()

router = APIRouter()

SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM  = "HS256"
TOKEN_EXPIRE_MINUTES = 60


# ─────────────────────────────
# SCHEMAS
# ─────────────────────────────

class LoginRequest(BaseModel):
    email: str
    password: str

class LoginResponse(BaseModel):
    access_token: str
    token_type: str
    role: str
    name: str

class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str
    role: str  # admin | referrer | intern


# ─────────────────────────────
# HELPERS
# ─────────────────────────────

def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))

def hash_password(plain: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(plain.encode("utf-8"), salt).decode("utf-8")

def create_token(data: dict) -> str:
    payload = data.copy()
    payload["exp"] = datetime.utcnow() + timedelta(minutes=TOKEN_EXPIRE_MINUTES)
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


# ─────────────────────────────
# ROUTES
# ─────────────────────────────

@router.post("/login", response_model=LoginResponse)
def login(request: LoginRequest, db: Session = Depends(get_db)):

    user = db.query(User).filter(User.email == request.email).first()

    if not user or not verify_password(request.password, user.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    token = create_token({"sub": user.email, "role": user.role})

    return {
        "access_token": token,
        "token_type":   "bearer",
        "role":         user.role,
        "name":         user.name,
    }


# ─────────────────────────────
# REGISTER (for testing only)
# ─────────────────────────────

@router.post("/register")
def register(request: RegisterRequest, db: Session = Depends(get_db)):

    existing = db.query(User).filter(User.email == request.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        name     = request.name,
        email    = request.email,
        password = hash_password(request.password),
        role     = request.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    return {"message": "User created", "email": user.email, "role": user.role}