from sqlalchemy import Column, Integer, String, DateTime, Boolean, Text, ForeignKey, JSON, Date
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.db.session import Base


class User(Base):
    __tablename__ = "users"

    id         = Column(Integer, primary_key=True, index=True)
    name       = Column(String, nullable=False)
    email      = Column(String, unique=True, nullable=False)
    password   = Column(String, nullable=False)
    role       = Column(String, nullable=False)  # admin|hr|referrer|mentor|intern|program_owner|it|security|legal
    department = Column(String)
    phone      = Column(String)
    must_change_password = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    referrals_submitted = relationship("Referral", foreign_keys="Referral.referrer_id", back_populates="referrer")
    referrals_mentored  = relationship("Referral", foreign_keys="Referral.mentor_id",   back_populates="mentor")
    notifications       = relationship("Notification", back_populates="recipient")


class Referral(Base):
    __tablename__ = "referrals"

    id     = Column(Integer, primary_key=True, index=True)
    status = Column(String, default="submitted")

    referrer_id       = Column(Integer, ForeignKey("users.id"), nullable=True)
    mentor_id         = Column(Integer, ForeignKey("users.id"), nullable=True)
    mentor_name       = Column(String)
    mentor_email      = Column(String)
    mentor_department = Column(String)

    candidate_name    = Column(String, nullable=False)
    candidate_email   = Column(String, nullable=False)
    candidate_phone   = Column(String)
    candidate_college = Column(String)
    candidate_degree  = Column(String)

    department           = Column(String)
    project_title        = Column(String)
    project_description  = Column(Text)
    internship_location  = Column(String)
    start_date           = Column(Date)
    end_date             = Column(Date)
    duration_months      = Column(Integer)

    unpaid_consent           = Column(Boolean, default=False)
    in_person_confirmed      = Column(Boolean, default=False)
    relationship_declaration = Column(String, default="none")

    resume_path        = Column(String)
    parsed_resume      = Column(JSON)
    ai_confidence      = Column(Integer)
    ai_notes           = Column(Text)
    is_duplicate       = Column(Boolean, default=False)
    duplicate_ref_id   = Column(Integer)
    hr_notes           = Column(Text)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    referrer = relationship("User", foreign_keys=[referrer_id], back_populates="referrals_submitted")
    mentor   = relationship("User", foreign_keys=[mentor_id],   back_populates="referrals_mentored")
    intern   = relationship("Intern", back_populates="referral", uselist=False)


class Intern(Base):
    __tablename__ = "interns"

    id          = Column(Integer, primary_key=True, index=True)
    referral_id = Column(Integer, ForeignKey("referrals.id"), unique=True)

    non_worker_id = Column(String, unique=True, nullable=True)

    joining_form_status       = Column(String, default="pending")
    joining_form_data         = Column(JSON)
    joining_form_submitted_at = Column(DateTime(timezone=True))

    nda_status   = Column(String, default="not_sent")
    nda_sent_at  = Column(DateTime(timezone=True))
    nda_signed_at = Column(DateTime(timezone=True))

    ad_status          = Column(String, default="pending")
    ad_account_id      = Column(String)
    ad_created_at      = Column(DateTime(timezone=True))
    ad_deactivated_at  = Column(DateTime(timezone=True))

    site_access_granted = Column(Boolean, default=False)
    site_access_date    = Column(DateTime(timezone=True))

    start_date         = Column(Date)
    end_date           = Column(Date)
    actual_start       = Column(Date)
    actual_end         = Column(Date)
    extension_end_date = Column(Date)

    onboarding_status = Column(String, default="joining_form_pending")
    status            = Column(String, default="onboarding")

    certificate_requested = Column(Boolean, default=False)
    certificate_issued    = Column(Boolean, default=False)
    certificate_path      = Column(String)
    certificate_issued_at = Column(DateTime(timezone=True))

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    referral = relationship("Referral", back_populates="intern")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id               = Column(Integer, primary_key=True, index=True)
    entity_type      = Column(String)
    entity_id        = Column(Integer)
    action           = Column(String)
    performed_by_id  = Column(Integer, ForeignKey("users.id"), nullable=True)
    details          = Column(JSON)
    created_at       = Column(DateTime(timezone=True), server_default=func.now())


class Notification(Base):
    __tablename__ = "notifications"

    id                  = Column(Integer, primary_key=True, index=True)
    recipient_id        = Column(Integer, ForeignKey("users.id"))
    type                = Column(String, default="info")
    title               = Column(String)
    message             = Column(Text)
    is_read             = Column(Boolean, default=False)
    related_entity_type = Column(String)
    related_entity_id   = Column(Integer)
    created_at          = Column(DateTime(timezone=True), server_default=func.now())

    recipient = relationship("User", back_populates="notifications")