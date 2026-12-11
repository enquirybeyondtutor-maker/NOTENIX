"""Notenix GCSE free trial: a student signs up on /gcse/trial with their own email.

Step 1: name, subjects and their own email (e.g. Gmail) -> 6-digit code emailed.
Step 2: code right -> Notenix issues a user ID (name@notenix.com) and a short-lived setup token.
Step 3: the student chooses a password -> each chosen subject opens as a 7-day trial course.

The email they typed is kept as notify_email (receipts and updates go there; a login ID has
no inbox). One free trial per email. Normal sign-up stays off.
"""
import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from database import get_db
from models import User
from security import hash_password, verify_password, create_token
from services import courses as course_svc
from services.email import (generate_otp, send_otp_email, EmailSendError, notify_admins, in_background,
                            _deliver, is_mailbox)
from services import mail_template as T
from routers.admin import _free_id
from routers.auth import _user_dict, _within_cooldown, _otp_sent_response, EMAIL_FAIL_MSG

router = APIRouter(prefix="/gcse", tags=["gcse"])

PENDING = "gcse_pending"
SETUP_MINUTES = 30
# Only courses with timed mocks (the exam engine: backend/exam_content/gcse-*) are offered, so a
# trial never opens an empty course. Add IGCSE or more subjects here once they have content.
LEVELS = {"gcse": "GCSE"}
SUBJECTS = ["maths", "biology", "chemistry", "physics"]   # keys from services/courses.SUBJECTS
MAX_SUBJECTS = 4


class StartIn(BaseModel):
    full_name: str
    email: EmailStr
    level: str = "gcse"                # a LEVELS key
    subjects: list[str]
    parent_email: EmailStr | None = None
    agree_terms: bool = False


class VerifyIn(BaseModel):
    email: EmailStr
    code: str


class CompleteIn(BaseModel):
    email: EmailStr
    setup_token: str
    password: str


def _courses(level: str, subjects: list[str]) -> list[str]:
    return [f"{level}-{s}" for s in subjects]


async def _pending(email: str, db: AsyncSession) -> User:
    u = (await db.execute(select(User).where(User.notify_email == email.lower(), User.access_kind == PENDING)
                          .order_by(User.id.desc()))).scalars().first()
    if not u or not u.otp_hash or not u.otp_expires_at:
        raise HTTPException(400, "Please ask for a code first.")
    if datetime.utcnow() > u.otp_expires_at:
        raise HTTPException(400, "That has expired. Please start again and ask for a new code.")
    if (u.otp_attempts or 0) >= settings.otp_max_attempts:
        raise HTTPException(429, "Too many wrong attempts. Please ask for a new code.")
    return u


@router.get("/trial/options")
async def trial_options():
    return {"levels": [{"key": k, "name": v} for k, v in LEVELS.items()],
            "subjects": [{"key": s, "name": course_svc.SUBJECTS[s]} for s in SUBJECTS],
            "max_subjects": MAX_SUBJECTS, "days": settings.trial_days}


@router.post("/trial/start")
async def trial_start(data: StartIn, db: AsyncSession = Depends(get_db)):
    name = re.sub(r"\s+", " ", data.full_name).strip()[:120]
    if len(name) < 2:
        raise HTTPException(400, "Please enter your name.")
    level = (data.level or "").lower()
    if level not in LEVELS:
        raise HTTPException(400, "The free trial is for GCSE.")
    subjects = list(dict.fromkeys(s for s in data.subjects if s in SUBJECTS))
    if not subjects:
        raise HTTPException(400, "Please choose at least one subject.")
    if len(subjects) > MAX_SUBJECTS:
        raise HTTPException(400, f"Please choose up to {MAX_SUBJECTS} subjects for the free week.")
    if not data.agree_terms:
        raise HTTPException(400, "Please agree to the Terms and Privacy policy to continue.")
    email = data.email.lower()
    if not is_mailbox(email):
        raise HTTPException(400, "Please enter your own email address.")
    parent = data.parent_email.lower() if data.parent_email else None
    if parent and (parent == email or not is_mailbox(parent)):
        parent = None

    known = (await db.execute(select(User).where((User.email == email) | (User.notify_email == email))
                              .order_by(User.id.desc()))).scalars().all()
    done = next((x for x in known if x.access_kind != PENDING), None)
    if done:
        raise HTTPException(400, f"This email already has a Notenix account (user ID {done.email}). "
                                 "Sign in at notenix.com, or reply to any of our emails to continue.")
    u = known[0] if known else None
    if u and _within_cooldown(u):
        raise HTTPException(429, "Please wait a minute before asking for another code.")
    if not u:
        u = User(email=await _free_id(name, db, domain=settings.ks3_id_domain), notify_email=email,
                 full_name=name, role="student", is_verified=True, password_hash="!",  # no password yet
                 needs_activation=True, token_version=0, access_kind=PENDING)
        db.add(u)
    u.full_name, u.parent_email = name, parent
    u.trial_courses = _courses(level, subjects)   # opened when the trial starts (step 3)
    code = generate_otp()
    u.otp_hash = hash_password(code)
    u.otp_expires_at = datetime.utcnow() + timedelta(minutes=settings.otp_expiry_minutes)
    u.otp_attempts = 0
    await db.commit()
    try:
        await send_otp_email(email, name, code, kind="gcse")
    except EmailSendError:
        raise HTTPException(502, EMAIL_FAIL_MSG)
    return _otp_sent_response(email, code)


@router.post("/trial/verify")
async def trial_verify(data: VerifyIn, db: AsyncSession = Depends(get_db)):
    """The emailed code is right -> show the issued @notenix.com user ID and let the student
    choose a password (step 3) with a short-lived setup token."""
    u = await _pending(data.email, db)
    if not verify_password(data.code.strip(), u.otp_hash):
        u.otp_attempts = (u.otp_attempts or 0) + 1
        await db.commit()
        raise HTTPException(400, "That code isn't right. Please check the email and try again.")
    token = secrets.token_urlsafe(24)
    # A long random token, so a fast SHA-256 is enough (bcrypt is for short, guessable secrets).
    u.otp_hash = "sha256$" + hashlib.sha256(token.encode()).hexdigest()  # the 6-digit code is now spent
    u.otp_expires_at = datetime.utcnow() + timedelta(minutes=SETUP_MINUTES)
    u.otp_attempts = 0
    await db.commit()
    return {"login_id": u.email, "setup_token": token, "full_name": u.full_name}


@router.post("/trial/complete")
async def trial_complete(data: CompleteIn, db: AsyncSession = Depends(get_db)):
    """The chosen password -> account opens and each chosen subject starts a 7-day trial."""
    if len(data.password) < 8:
        raise HTTPException(400, "Please choose a password of at least 8 characters.")
    u = await _pending(data.email, db)
    want = "sha256$" + hashlib.sha256(data.setup_token.encode()).hexdigest()
    if not hmac.compare_digest(want, u.otp_hash or ""):
        u.otp_attempts = (u.otp_attempts or 0) + 1
        await db.commit()
        raise HTTPException(400, "This sign-up link has expired. Please start again.")
    courses = [c for c in (u.trial_courses or []) if course_svc.is_course(c)]
    if not courses:
        raise HTTPException(400, "Please start again and choose your subjects.")
    now = datetime.utcnow()
    until = now + timedelta(days=settings.trial_days)
    u.password_hash = hash_password(data.password)
    u.needs_activation = False
    u.activated_at = u.terms_accepted_at = u.last_active = now
    u.otp_hash, u.otp_expires_at, u.otp_attempts = None, None, 0
    level = LEVELS[courses[0].split("-", 1)[0]]
    u.terms_price = f"Free {settings.trial_days}-day Notenix {level} trial"
    u.token_version = (u.token_version or 0) + 1
    u.trial_courses = None
    await db.flush()
    for c in courses:
        await course_svc.grant(u, c, "trial", db, until=until)   # also sets access_kind="trial"
    await db.commit()
    names = [course_svc.course_name(c) for c in courses]
    in_background(_deliver(u.notify_email, *welcome(u, names)))
    in_background(notify_admins(f"New {level} trial: {u.full_name}",
                                f"{u.full_name} ({u.notify_email}) started a free Notenix {level} trial.",
                                "/admin", rows=[("Student", u.full_name), ("User ID", u.email),
                                                ("Email", u.notify_email), ("Parent", u.parent_email or "-"),
                                                ("Subjects", ", ".join(names))]))
    return {"access_token": create_token(u.id, u.token_version), "token_type": "bearer",
            "user": _user_dict(u), "login_id": u.email, "courses": names}


def welcome(u: User, names: list[str]) -> tuple[str, str, str]:
    name = T.first_name(u.full_name)
    days = settings.trial_days
    subjects = ", ".join(names)
    body = (T.para(f"Your free week of Notenix has started, {name}. You have {days} days of {subjects}.") +
            '<ol style="margin:0 0 6px;padding-left:20px">'
            "<li>Open <b>My courses</b>, pick a subject and sit a timed practice paper.</li>"
            "<li>Look at your marks and the questions you dropped: those are your topics to fix first.</li>"
            "<li>Want a tutor to go through them with you? Book a free trial class with Beyond Tutors.</li></ol>" +
            T.login_box(u.email) +
            T.para("Sign in with this user ID (not your email) and the password you chose. "
                   "The trial ends by itself after 7 days; nothing is charged."))
    html = T.layout(preheader="Your free week of Notenix starts now", heading="Your Notenix week has started",
                    body=body, buttons=[(T.site("/courses"), "Open my courses"),
                                        (settings.book_class_url, "Book a free trial class")],
                    audience="student")
    text = (f"Your free week of Notenix has started ({subjects}). Sign in at notenix.com with your user ID "
            f"{u.email} and the password you chose." + T.text_footer())
    return "Your free week of Notenix has started", html, text
