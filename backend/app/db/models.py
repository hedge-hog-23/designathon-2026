from sqlalchemy import Column, Integer, String, Enum
from app.db.session import Base

class User(Base):
    __tablename__ = "users"

    id       = Column(Integer, primary_key=True, index=True)
    name     = Column(String, nullable=False)
    email    = Column(String, unique=True, nullable=False)
    password = Column(String, nullable=False)           # hashed
    role     = Column(Enum("admin", "referrer", "intern", name="user_role"), nullable=False)