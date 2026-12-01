from datetime import datetime, timedelta
from jose import jwt, JWTError
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from config import settings
from database import get_db
from models import User, Organisation, HOME_ORG_ID

# 10 bcrypt rounds (passlib default is 12): ~4x faster sign-in on Render's free CPU.
# Still well above OWASP's minimum of 10. Older 12-round hashes keep working and are
# re-saved at 10 rounds the next time that user signs in (see password_needs_rehash).
BCRYPT_ROUNDS = 10
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto", bcrypt__rounds=BCRYPT_ROUNDS)
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

ALGORITHM = "HS256"


def hash_password(p: str) -> str:
    return pwd_context.hash(p)


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return pwd_context.verify(plain, hashed)
    except (ValueError, TypeError):  # "!" = no password set yet, or a malformed hash
        return False


def password_needs_rehash(hashed: str) -> bool:
    """True for bcrypt hashes made with a different cost, e.g. $2b$12$…"""
    try:
        return int(hashed.split("$")[2]) != BCRYPT_ROUNDS
    except (IndexError, ValueError, AttributeError):
        return False


def create_token(user_id: int, version: int = 0) -> str:
    expire = datetime.utcnow() + timedelta(minutes=settings.access_token_expire_minutes)
    return jwt.encode({"sub": str(user_id), "v": version, "exp": expire}, settings.secret_key, algorithm=ALGORITHM)


def is_free_account(user: User) -> bool:
    """A visitor who signed up through the free test-request form: they can sit the test
    we send them, but not use the paid revision library or request more tests."""
    return getattr(user, "access_kind", None) == "free" and _role(user) == "student" and not is_admin(user)


def access_ended_message(user: User, org_name: str | None = None) -> str | None:
    """Why a student can no longer use Notenix, or None while their access is live.
    Staff and accounts with no access_until are never blocked."""
    until = getattr(user, "access_until", None)
    if until is None or _role(user) != "student" or is_admin(user):
        return None
    if datetime.utcnow() <= until:
        return None
    if not in_home_org(user):
        return f"Your access ended on {until.strftime('%d %b %Y')}. Please contact {org_name or 'your tutoring centre'} to renew."
    if getattr(user, "access_kind", None) == "pending":
        return "We're confirming your payment. Your access will switch on as soon as it arrives, and we'll email you."
    if getattr(user, "help_plan", None) and not getattr(user, "ks3_year", None):
        what = "free trial" if user.help_plan == "trial" else "Ask a Tutor plan"
        return (f"Your {what} ended on {until.strftime('%d %b %Y')}. Choose a plan at notenix.com/ask-a-tutor/continue "
                f"to keep asking: your questions and answers are saved.")
    if getattr(user, "ks3_year", None):
        what = "free week" if getattr(user, "access_kind", None) == "trial" else "Notenix KS3 year"
        return (f"Your {what} ended on {until.strftime('%d %b %Y')}. Continue Notenix KS3 at "
                f"notenix.com/ks3/continue: your results are saved.")
    if getattr(user, "sat_since", None):
        what = "free week of Notenix SAT" if getattr(user, "access_kind", None) == "trial" else "Notenix SAT access"
        return (f"Your {what} ended on {until.strftime('%d %b %Y')}. Continue at notenix.com/sat/continue: "
                f"your scores are saved.")
    what = "free trial" if getattr(user, "access_kind", None) == "trial" else "Notenix subscription"
    return f"Your {what} ended on {until.strftime('%d %b %Y')}. Please contact Beyond Tutors to renew."


# Paths a not-yet-activated student may still call (the activation screen itself).
_ACTIVATION_OK = ("/auth/me", "/auth/activation/send-code", "/auth/activation/verify")

# Beyond Tutors' / Notenix's own products and back office. Accounts of other institutes never
# reach these: they are paid to Beyond Tutors, staffed by its tutors, or show its whole user base.
_HOME_ONLY = ("/admin", "/payments", "/requests", "/help", "/teacher/help", "/doubt", "/ks3", "/series",
              "/partners", "/cbse", "/sync", "/courses/buy")


# ── Institutes (multi-tenancy) ───────────────────────────────────────────────

def org_id_of(user: User) -> int:
    return getattr(user, "org_id", None) or HOME_ORG_ID


def in_home_org(user: User) -> bool:
    return org_id_of(user) == HOME_ORG_ID


def same_org(a: User, b: User) -> bool:
    return org_id_of(a) == org_id_of(b)


def _home_only_path(path: str) -> bool:
    p = path.rstrip("/")
    return any(p == pre or p.startswith(pre + "/") for pre in _HOME_ONLY)


def _sat_path(path: str) -> bool:
    p = path.rstrip("/")
    return p == "/sat" or p.startswith("/sat/")


async def get_current_user(
    request: Request,
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    creds_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
        user_id = int(payload.get("sub"))
        version = int(payload.get("v", 0))
    except (JWTError, TypeError, ValueError):
        raise creds_exc
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if user is None or version != (getattr(user, "token_version", 0) or 0):
        # Older token: someone signed in elsewhere or the password was reset.
        raise creds_exc
    if getattr(user, "is_active", True) is False:
        raise HTTPException(status_code=403, detail="Your account has been suspended. Contact support.")
    from services.mail_template import use_brand
    org = None
    use_brand(None)
    if not in_home_org(user):
        org = await db.get(Organisation, org_id_of(user))
        if org is None or not org.is_active:
            raise HTTPException(status_code=403, detail="This institute's Notenix account is paused. Please contact your tutoring centre.")
        path = request.url.path
        if _home_only_path(path) or (_sat_path(path) and "sat" not in (org.library_courses or [])):
            raise HTTPException(status_code=403, detail="This part of Notenix isn't available on your institute's account.")
        use_brand(org)   # emails sent during this request carry the institute's name
    request.state.org = org
    ended = access_ended_message(user, org.name if org else None)
    if ended:
        raise HTTPException(status_code=403, detail=ended)
    if getattr(user, "needs_activation", False) and not request.url.path.rstrip("/").endswith(_ACTIVATION_OK):
        raise HTTPException(status_code=403, detail="activation_required")
    return user


def _admin_emails() -> set[str]:
    return {e.strip().lower() for e in (settings.admin_emails or "").split(",") if e.strip()}


def is_super_admin(user: User) -> bool:
    """The Notenix owner (SUPER_ADMIN_EMAILS): above every institute, Beyond Tutors included.
    Creates, edits, opens and deletes institutes."""
    supers = {e.strip().lower() for e in (settings.super_admin_emails or "").split(",") if e.strip()}
    return bool(user.email) and user.email.lower() in supers


def is_admin(user: User) -> bool:
    """Beyond Tutors admin (an admin of the home organisation, or in ADMIN_EMAILS): runs Beyond
    Tutors' accounts and Notenix's own products. The super-admin is one too. An institute's own
    admin is NOT this (see is_org_admin), and this is NOT the super-admin (see is_super_admin)."""
    if is_super_admin(user) or user.email.lower() in _admin_emails():
        return True
    return getattr(user, "role", None) == "admin" and in_home_org(user)


def is_org_admin(user: User) -> bool:
    """Runs an institute: manages its users, branding and all of its tests, notes and marks."""
    return getattr(user, "role", None) == "admin" or is_admin(user)


def owner_clause(owner_col, user: User):
    """WHERE clause limiting rows (by their owner's user id) to what this staff member may see:
    platform admin - everything (None); institute admin - anything owned inside their institute;
    teacher - their own."""
    if is_admin(user):
        return None
    if is_org_admin(user):
        return owner_col.in_(select(User.id).where(User.org_id == org_id_of(user)))
    return owner_col == user.id


async def may_manage(user: User, owner_id: int | None, db: AsyncSession) -> bool:
    """May this staff member act on something owned by owner_id (a test, a note…)?"""
    if is_admin(user) or (owner_id is not None and owner_id == user.id):
        return True
    if is_org_admin(user) and owner_id is not None:
        owner = await db.get(User, owner_id)
        return owner is not None and same_org(owner, user)
    return False


async def require_super_admin(user: User = Depends(get_current_user)) -> User:
    if not is_super_admin(user):
        raise HTTPException(status_code=403, detail="Notenix super-admin access required")
    return user


async def require_org_admin(user: User = Depends(get_current_user)) -> User:
    if not is_org_admin(user):
        raise HTTPException(status_code=403, detail="Institute admin access required")
    return user


def _role(user: User) -> str:
    return getattr(user, "role", None) or "student"


async def require_teacher(user: User = Depends(get_current_user)) -> User:
    """Guard for teacher/admin-only endpoints."""
    if _role(user) not in ("teacher", "admin") and not is_admin(user):
        raise HTTPException(status_code=403, detail="Teacher access required")
    return user


async def require_admin(user: User = Depends(get_current_user)) -> User:
    """Guard for admin-only endpoints (role=admin or email in ADMIN_EMAILS)."""
    if not is_admin(user):
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


# ── Written-answer practice gates ────────────────────────────────────────────

def can_write_practice(user: User) -> bool:
    """May access written-answer practice: Pro, admin-whitelisted, or teacher/admin."""
    return (
        getattr(user, "plan", "free") == "pro"
        or getattr(user, "can_write", False)
        or _role(user) in ("teacher", "admin")
        or is_admin(user)
    )


def ai_marks_for(user: User) -> bool:
    """Whether this user's written answers are AI-marked on submit. Never (since Nov 2026):
    every written answer is marked by a tutor."""
    return False


def can_mark_written(user: User, test) -> bool:
    """May manually mark an attempt: admins mark anything; teachers mark tests they own."""
    return is_admin(user) or (_role(user) == "teacher" and getattr(test, "owner_id", None) == user.id)


async def require_write_practice(user: User = Depends(get_current_user)) -> User:
    """Guard for the student written-practice endpoints."""
    if not can_write_practice(user):
        raise HTTPException(status_code=403, detail="Written practice is available on Pro or by invitation.")
    return user
