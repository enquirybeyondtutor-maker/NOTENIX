"""Institutes: the console a tutoring company uses to run Notenix under its own name, and the
platform pages where the Notenix team creates and manages those institutes.

/org/{slug}/public, /org/{slug}/logo   anyone (sign-in page branding, email logo)
/org/...                               the institute's own admins (role "admin" in that institute)
/platform/orgs...                      Notenix platform admins only

An institute admin only ever sees and changes users, tests and marks inside their own institute.
Its accounts skip Beyond Tutors' parent activation and pricing: the institute bills its own families.
"""
import csv
import io
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import select, func, case, and_, or_, not_
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from database import get_db
from models import Organisation, User, Test, TestAssignment, TestAttempt, ClassNote, HOME_ORG_ID
from routers.admin import _new_password, _free_id
from security import require_org_admin, require_super_admin, hash_password, org_id_of, in_home_org, is_super_admin
from services import courses as course_svc
from services import orgs as svc
from services import login_guard
from services.email import is_mailbox

router = APIRouter(tags=["institutes"])

ROLES = ("student", "teacher", "admin")
MAX_BULK = 500


# ── Schemas ──────────────────────────────────────────────────────────────────

class OrgSettingsIn(BaseModel):
    name: str | None = None
    logo: str | None = None            # data URI; "" removes the logo
    brand_color: str | None = None     # "#5444DC"; "" resets
    support_email: str | None = None


class NewUserIn(BaseModel):
    full_name: str
    role: str = "student"
    login: str | None = None           # the part before @; blank = from the name
    parent_email: str | None = None
    notify_email: str | None = None    # the student's own inbox for homework emails


class BulkIn(BaseModel):
    csv: str                           # header row: full_name,role,parent_email,notify_email (role optional)


class ActiveIn(BaseModel):
    active: bool


class RoleIn(BaseModel):
    role: str


class NewOrgIn(BaseModel):
    name: str
    slug: str
    country: str | None = None
    plan: str = "pilot"
    max_students: int | None = None
    library_courses: list[str] = []
    support_email: str | None = None
    monthly_fee: float | None = None   # what they pay Notenix per month
    fee_currency: str = "USD"
    pdf_upload: bool = False           # build tests from a PDF/image (uses AI)
    kind: str = "institute"            # institute | school (school needs SCHOOLS_ENABLED)
    curriculum: str | None = None      # schools only: a key of services/orgs.CURRICULA, e.g. "cbse"
    admin_name: str                    # the institute's first admin (usually the owner)


class OrgUpdateIn(BaseModel):
    name: str | None = None
    country: str | None = None
    plan: str | None = None
    max_students: int | None = None
    clear_max_students: bool = False
    library_courses: list[str] | None = None
    is_active: bool | None = None
    monthly_fee: float | None = None
    fee_currency: str | None = None
    pdf_upload: bool | None = None
    curriculum: str | None = None      # schools only; "" = general


class OrgRenameIn(BaseModel):
    slug: str


# ── Helpers ──────────────────────────────────────────────────────────────────

def _bad(e: ValueError):
    raise HTTPException(400, str(e))


async def _my_org(user: User, db: AsyncSession, org_id: int | None = None) -> Organisation:
    """The institute this console call acts on: the admin's own; or, for a Notenix platform admin
    (the super-admin over every institute), whichever institute they pass as ?org_id=."""
    if org_id is not None and is_super_admin(user):
        org = await db.get(Organisation, org_id)
        if not org or org.id == HOME_ORG_ID:
            raise HTTPException(404, "Institute not found")
        return org
    if in_home_org(user):
        # Beyond Tutors runs its own accounts from /admin (with BT pricing and parent activation).
        raise HTTPException(400, "Beyond Tutors accounts are managed on the Admin page.")
    org = await db.get(Organisation, org_id_of(user))
    if not org:
        raise HTTPException(404, "Institute not found")
    return org


async def _org_user(org: Organisation, user_id: int, db: AsyncSession) -> User:
    u = await db.get(User, user_id)
    if not u or u.org_id != org.id:   # never reveal whether the id exists elsewhere
        raise HTTPException(404, "User not found")
    return u


def _iso(dt) -> str | None:
    """UTC timestamp the browser reads as UTC (the database stores naive UTC)."""
    return dt.isoformat() + "Z" if dt else None


def _user_row(u: User) -> dict:
    return {
        "id": u.id, "login": u.email, "full_name": u.full_name, "role": u.role or "student",
        "is_active": bool(u.is_active), "parent_email": u.parent_email, "notify_email": u.notify_email,
        "last_active": _iso(u.last_active),
        "created_at": _iso(u.created_at),
    }


def _settings_row(org: Organisation) -> dict:
    return {**svc.public_org(org), "kind": org.kind or "institute", "curriculum": org.curriculum, "country": org.country, "plan": org.plan, "max_students": org.max_students,
            "is_active": org.is_active, "monthly_fee": org.monthly_fee, "fee_currency": org.fee_currency,
            "library_courses": [{"key": k, "name": course_svc.course_name(k)} for k in (org.library_courses or [])]}


def _clean_email(value: str | None, what: str) -> str | None:
    v = (value or "").strip().lower()
    if not v:
        return None
    if not is_mailbox(v) or "@" not in v or "." not in v.rsplit("@", 1)[1]:
        raise HTTPException(400, f"{what} must be a real email address.")
    return v[:255]


async def _create_user(org: Organisation, data: NewUserIn, db: AsyncSession, seats: list[int | None]) -> tuple[User, str]:
    """Adds (not commits) one account. seats = [students still allowed] (None = no limit), shared by a batch."""
    name = (data.full_name or "").strip()[:120]
    if len(name) < 2:
        raise ValueError("Please enter the person's full name.")
    role = (data.role or "student").strip().lower()
    if role not in ROLES:
        raise ValueError("Role must be student, teacher or admin.")
    if role == "student" and seats[0] is not None:
        if seats[0] <= 0:
            raise ValueError(f"Your plan allows {org.max_students} students. Contact Notenix to add more seats.")
        seats[0] -= 1
    if data.login:
        local = "".join(ch for ch in data.login.strip().lower().split("@")[0] if ch.isalnum() or ch in ".-_")
        if not local:
            raise ValueError("The user ID can only use letters, numbers, dots and dashes.")
        login = f"{local}@{org.login_domain}"
        if (await db.execute(select(User.id).where(User.email == login))).first():
            raise ValueError(f"{login} is already taken.")
    else:
        login = await _free_id(name, db, domain=org.login_domain)
    password = _new_password()
    u = User(org_id=org.id, email=login, full_name=name, role=role, password_hash=hash_password(password),
             is_verified=True, is_active=True, token_version=0, needs_activation=False,
             parent_email=_clean_email(data.parent_email, "Parent email"),
             notify_email=_clean_email(data.notify_email, "Student email"))
    db.add(u)
    await db.flush()   # so the next generated ID in a batch sees this one
    return u, password


# ── Public: branding for the sign-in page and emails ─────────────────────────

@router.get("/org/{slug}/public")
async def org_public(slug: str, db: AsyncSession = Depends(get_db)):
    org = (await db.execute(select(Organisation).where(Organisation.slug == slug.lower()))).scalar_one_or_none()
    if not org or org.id == HOME_ORG_ID or not org.is_active:
        raise HTTPException(404, "Institute not found")
    return svc.public_org(org)


@router.get("/org/{slug}/logo")
async def org_logo(slug: str, db: AsyncSession = Depends(get_db)):
    org = (await db.execute(select(Organisation).where(Organisation.slug == slug.lower()))).scalar_one_or_none()
    got = svc.logo_bytes(org) if org else None
    if not got:
        raise HTTPException(404, "No logo")
    body, ctype = got
    return Response(body, media_type=ctype, headers={
        "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff"})


# ── The institute's own console ──────────────────────────────────────────────

@router.get("/org/me")
async def my_org(admin: User = Depends(require_org_admin), db: AsyncSession = Depends(get_db), org_id: int | None = None):
    org = await _my_org(admin, db, org_id)
    used = await svc.seat_count(org.id, db)
    return {**_settings_row(org), "students_used": used}


@router.put("/org/me")
async def update_my_org(data: OrgSettingsIn, admin: User = Depends(require_org_admin), db: AsyncSession = Depends(get_db), org_id: int | None = None):
    org = await _my_org(admin, db, org_id)
    try:
        if data.name is not None:
            name = data.name.strip()[:120]
            if len(name) < 2:
                raise ValueError("Please enter your institute's name.")
            org.name = name
        if data.logo is not None:
            org.logo = svc.check_logo(data.logo) if data.logo else None
        if data.brand_color is not None:
            org.brand_color = svc.check_color(data.brand_color) if data.brand_color else None
    except ValueError as e:
        _bad(e)
    if data.support_email is not None:
        org.support_email = _clean_email(data.support_email, "Support email")
    await db.commit()
    return await my_org(admin, db, org_id)


@router.get("/org/overview")
async def org_overview(admin: User = Depends(require_org_admin), db: AsyncSession = Depends(get_db), org_id: int | None = None):
    org = await _my_org(admin, db, org_id)
    members = select(User.id).where(User.org_id == org.id)
    count = lambda q: db.execute(q)  # noqa: E731
    by_role = dict((await db.execute(select(User.role, func.count()).where(User.org_id == org.id, User.is_active == True)  # noqa: E712
                                     .group_by(User.role))).all())
    month = datetime.utcnow() - timedelta(days=30)
    tests = (await count(select(func.count()).select_from(Test).where(Test.owner_id.in_(members)))).scalar() or 0
    done = (await count(select(func.count()).select_from(TestAttempt).join(Test, Test.id == TestAttempt.test_id)
                        .where(Test.owner_id.in_(members), TestAttempt.completed_at >= month))).scalar() or 0
    waiting = (await count(select(func.count()).select_from(TestAttempt).join(Test, Test.id == TestAttempt.test_id)
                           .where(Test.owner_id.in_(members), TestAttempt.status == "awaiting_marking"))).scalar() or 0
    notes = (await count(select(func.count()).select_from(ClassNote).where(ClassNote.owner_id.in_(members)))).scalar() or 0
    active_week = (await count(select(func.count()).select_from(User).where(
        User.org_id == org.id, User.role == "student", User.last_active >= datetime.utcnow() - timedelta(days=7)))).scalar() or 0
    return {"students": by_role.get("student", 0), "teachers": by_role.get("teacher", 0), "admins": by_role.get("admin", 0),
            "max_students": org.max_students, "students_active_this_week": active_week,
            "tests": tests, "tests_completed_30_days": done, "awaiting_marking": waiting, "notes_and_homework": notes}


@router.get("/org/users")
async def org_users(role: str | None = None, admin: User = Depends(require_org_admin), db: AsyncSession = Depends(get_db), org_id: int | None = None):
    org = await _my_org(admin, db, org_id)
    q = select(User).where(User.org_id == org.id).order_by(User.role, User.full_name)
    if role in ROLES:
        q = q.where(User.role == role)
    return [_user_row(u) for u in (await db.execute(q)).scalars().all()]


@router.post("/org/users")
async def org_add_user(data: NewUserIn, admin: User = Depends(require_org_admin), db: AsyncSession = Depends(get_db), org_id: int | None = None):
    """Create one account. The password is shown once, here; it is never stored in plain text."""
    org = await _my_org(admin, db, org_id)
    try:
        u, password = await _create_user(org, data, db, [await svc.seats_left(org, db)])
    except ValueError as e:
        _bad(e)
    await db.commit()
    return {"user": _user_row(u), "password": password}


@router.post("/org/users/bulk")
async def org_bulk_add(data: BulkIn, admin: User = Depends(require_org_admin), db: AsyncSession = Depends(get_db), org_id: int | None = None):
    """Create many accounts from CSV (full_name,role,parent_email,notify_email). Rows that fail are
    reported and skipped; the rest are created. Passwords are returned once, here."""
    org = await _my_org(admin, db, org_id)
    reader = csv.DictReader(io.StringIO((data.csv or "").lstrip("﻿")))
    if not reader.fieldnames or "full_name" not in [h.strip().lower() for h in reader.fieldnames]:
        raise HTTPException(400, "The first row must be the headings: full_name,role,parent_email,notify_email")
    rows = [{(k or "").strip().lower(): (v or "").strip() for k, v in r.items()} for r in reader]
    rows = [r for r in rows if any(r.values())]
    if not rows:
        raise HTTPException(400, "No people found under the headings.")
    if len(rows) > MAX_BULK:
        raise HTTPException(400, f"Please upload at most {MAX_BULK} people at a time.")
    seats = [await svc.seats_left(org, db)]
    created, errors = [], []
    for i, r in enumerate(rows, start=2):   # row 1 is the headings
        try:
            async with db.begin_nested():
                u, pw = await _create_user(org, NewUserIn(
                    full_name=r.get("full_name", ""), role=r.get("role") or "student",
                    parent_email=r.get("parent_email"), notify_email=r.get("notify_email")), db, seats)
            created.append({**_user_row(u), "password": pw})
        except (ValueError, HTTPException) as e:
            errors.append({"row": i, "full_name": r.get("full_name", ""), "error": getattr(e, "detail", None) or str(e)})
    await db.commit()
    return {"created": created, "errors": errors}


@router.post("/org/users/{user_id}/reset-password")
async def org_reset_password(user_id: int, admin: User = Depends(require_org_admin), db: AsyncSession = Depends(get_db), org_id: int | None = None):
    org = await _my_org(admin, db, org_id)
    u = await _org_user(org, user_id, db)
    password = _new_password()
    u.password_hash = hash_password(password)
    login_guard.clear(u.email)
    u.token_version = (u.token_version or 0) + 1   # signs them out everywhere
    await db.commit()
    return {"user": _user_row(u), "password": password}


@router.put("/org/users/{user_id}/active")
async def org_set_active(user_id: int, data: ActiveIn, admin: User = Depends(require_org_admin), db: AsyncSession = Depends(get_db), org_id: int | None = None):
    org = await _my_org(admin, db, org_id)
    u = await _org_user(org, user_id, db)
    if u.id == admin.id and not data.active:
        raise HTTPException(400, "You can't suspend your own account.")
    if data.active and not u.is_active and (u.role or "student") == "student":
        left = await svc.seats_left(org, db)
        if left is not None and left <= 0:
            raise HTTPException(400, f"Your plan allows {org.max_students} students. Contact Notenix to add more seats.")
    u.is_active = data.active
    if not data.active:
        u.token_version = (u.token_version or 0) + 1
    await db.commit()
    return _user_row(u)


@router.put("/org/users/{user_id}/role")
async def org_set_role(user_id: int, data: RoleIn, admin: User = Depends(require_org_admin), db: AsyncSession = Depends(get_db), org_id: int | None = None):
    org = await _my_org(admin, db, org_id)
    u = await _org_user(org, user_id, db)
    if data.role not in ROLES:
        raise HTTPException(400, "Role must be student, teacher or admin.")
    if u.id == admin.id and data.role != "admin":
        raise HTTPException(400, "You can't remove your own admin role. Ask another admin.")
    if data.role == "student" and (u.role or "student") != "student" and u.is_active:
        left = await svc.seats_left(org, db)
        if left is not None and left <= 0:
            raise HTTPException(400, f"Your plan allows {org.max_students} students.")
    u.role = data.role
    await db.commit()
    return _user_row(u)


@router.get("/org/tests")
async def org_tests(admin: User = Depends(require_org_admin), db: AsyncSession = Depends(get_db), org_id: int | None = None):
    """Every test and homework set the institute's teachers have made (their private content)."""
    org = await _my_org(admin, db, org_id)
    rows = (await db.execute(
        select(Test, User.full_name).join(User, User.id == Test.owner_id)
        .where(User.org_id == org.id, Test.is_archived == False)  # noqa: E712
        .order_by(Test.created_at.desc()))).all()
    ids = [t.id for t, _ in rows]
    assigned, done = {}, {}
    if ids:
        assigned = dict((await db.execute(select(TestAssignment.test_id, func.count())
                                           .where(TestAssignment.test_id.in_(ids)).group_by(TestAssignment.test_id))).all())
        done = dict((await db.execute(select(TestAttempt.test_id, func.count())
                                       .where(TestAttempt.test_id.in_(ids)).group_by(TestAttempt.test_id))).all())
    return [{"id": t.id, "title": t.title, "subject": t.subject, "level": t.level, "kind": t.kind, "mode": t.mode,
             "owner": owner, "num_questions": t.num_questions, "assigned": assigned.get(t.id, 0),
             "completed": done.get(t.id, 0), "created_at": _iso(t.created_at)}
            for t, owner in rows]


# ── Platform: the Notenix team creates and manages institutes ────────────────

def _curriculum(value: str | None, kind: str) -> str | None:
    v = (value or "").strip().lower() or None
    if v and kind != "school":
        raise HTTPException(400, "Only schools have a curriculum.")
    if v and v not in svc.CURRICULA:
        raise HTTPException(400, f"Curriculum must be one of: {', '.join(svc.CURRICULA)}")
    return v


def _check_courses(keys: list[str]) -> list[str]:
    bad = [k for k in keys if not course_svc.is_course(k)]
    if bad:
        raise HTTPException(400, f"Unknown course: {', '.join(bad)}")
    return list(dict.fromkeys(keys))


def _fee(v: float | None) -> float | None:
    if v is None:
        return None
    if not (0 <= float(v) < 1_000_000):
        raise HTTPException(400, "Monthly fee must be 0 or more.")
    return round(float(v), 2)


def _currency(c: str | None) -> str | None:
    c = (c or "").strip().upper()
    if c and (len(c) != 3 or not c.isalpha()):
        raise HTTPException(400, "Currency must be a 3-letter code like USD.")
    return c or None


_EMPTY = {"students": 0, "teachers": 0, "admins": 0, "active_students_7d": 0, "tests": 0,
          "tests_completed_30d": 0, "awaiting_marking": 0, "last_active": None}

# The home organisation holds two businesses: Beyond Tutors' own students and Notenix's direct
# customers (people who signed up on notenix.com: TMUA mock series, KS3, SAT, GCSE 2027, CBSE
# board passes…). For the super-admin's figures they are reported apart, Notenix as row id 0.
# Same rule as the Beyond Tutors price (routers/courses._is_bt_student): the admin's price list
# when set, otherwise a login on a Beyond Tutors domain.
NOTENIX_ROW = 0
_BT_DOMAIN = or_(func.lower(User.email).like("%@beyondtutors.com"), func.lower(User.email).like("%@thebeyondtutors.com"))
_TIER = func.coalesce(User.price_tier, "")   # NULL-safe: an empty tier must not make the test unknown
_IS_BT = or_(_TIER == "bt", and_(_TIER.notin_(("bt", "normal")), _BT_DOMAIN))
BUCKET = case((and_(User.org_id == HOME_ORG_ID, not_(_IS_BT)), NOTENIX_ROW), else_=User.org_id)


async def _usage(db: AsyncSession) -> dict[int, dict]:
    """Per-institute usage for the super-admin dashboard, in a few grouped queries."""
    week = datetime.utcnow() - timedelta(days=7)
    month = datetime.utcnow() - timedelta(days=30)
    out: dict[int, dict] = {}

    def row(oid):
        return out.setdefault(oid, dict(_EMPTY))

    for oid, role, n in (await db.execute(select(BUCKET, User.role, func.count()).where(User.is_active == True)  # noqa: E712
                                          .group_by(BUCKET, User.role))).all():
        key = {"student": "students", "teacher": "teachers", "admin": "admins"}.get(role or "student")
        if key:
            row(oid)[key] = n
    for oid, n in (await db.execute(select(BUCKET, func.count())
                                    .where(User.role == "student", User.last_active >= week).group_by(BUCKET))).all():
        row(oid)["active_students_7d"] = n
    for oid, last in (await db.execute(select(BUCKET, func.max(User.last_active)).group_by(BUCKET))).all():
        row(oid)["last_active"] = _iso(last)
    for oid, n in (await db.execute(select(BUCKET, func.count()).select_from(Test)
                                    .join(User, User.id == Test.owner_id).group_by(BUCKET))).all():
        row(oid)["tests"] = n
    attempts = (select(BUCKET, func.count()).select_from(TestAttempt)
                .join(Test, Test.id == TestAttempt.test_id).join(User, User.id == Test.owner_id))
    for oid, n in (await db.execute(attempts.where(TestAttempt.completed_at >= month).group_by(BUCKET))).all():
        row(oid)["tests_completed_30d"] = n
    for oid, n in (await db.execute(attempts.where(TestAttempt.status == "awaiting_marking").group_by(BUCKET))).all():
        row(oid)["awaiting_marking"] = n
    return out


def _add(bucket: dict, cur: str | None, amount) -> None:
    cur = (cur or "GBP").upper()
    bucket[cur] = round(bucket.get(cur, 0) + float(amount or 0), 2)


async def _earnings(db: AsyncSession) -> dict[int, dict]:
    """Money Notenix has collected from each institute's people: confirmed payments (subscriptions,
    courses, test series, unlocks…), by who paid: Beyond Tutors students count for Beyond Tutors,
    direct customers for Notenix. Paid CBSE board passes are Notenix's own product: Notenix.
    {row id: {"30d": {cur: amount}, "all": {cur: amount}}}"""
    from models import Payment, Referral
    month = datetime.utcnow() - timedelta(days=30)
    out: dict[int, dict] = {}

    def row(oid):
        return out.setdefault(oid, {"30d": {}, "all": {}})

    for oid, cur, amount, when in (await db.execute(
            select(BUCKET, Payment.currency, Payment.amount, func.coalesce(Payment.reviewed_at, Payment.created_at))
            .join(User, User.id == Payment.user_id).where(Payment.status == "confirmed"))).all():
        r = row(oid)
        _add(r["all"], cur, amount)
        if when and when >= month:
            _add(r["30d"], cur, amount)
    for price, when in (await db.execute(select(Referral.price, Referral.paid_at).where(Referral.status == "paid"))).all():
        r = row(NOTENIX_ROW)
        _add(r["all"], "INR", price)
        if when and when >= month:
            _add(r["30d"], "INR", price)
    return out


def _merge(*buckets: dict) -> dict:
    total: dict[str, float] = {}
    for b in buckets:
        for cur, v in b.items():
            _add(total, cur, v)
    return total


async def _rows(db: AsyncSession) -> list[dict]:
    """One row per institute for the super-admin: Notenix (direct) and Beyond Tutors first, then the rest."""
    orgs = (await db.execute(select(Organisation).order_by(Organisation.created_at.desc()))).scalars().all()
    orgs.sort(key=lambda o: o.id != HOME_ORG_ID)
    usage, earned = await _usage(db), await _earnings(db)

    def money(oid):
        e = earned.get(oid, {})
        return {"collected_30d": e.get("30d", {}), "collected_all": e.get("all", {})}

    home = next((o for o in orgs if o.id == HOME_ORG_ID), None)
    notenix = {   # not a separate organisation: Notenix's own direct customers (see BUCKET)
        "id": NOTENIX_ROW, "slug": "notenix", "name": "Notenix (direct)", "logo_url": None, "brand_color": None,
        "support_email": None, "login_domain": "notenix.com", "pdf_upload": True, "is_school": False, "kind": "institute", "country": None, "plan": None,
        "max_students": None, "is_active": True, "monthly_fee": None, "fee_currency": None, "library_courses": [],
        "created_at": _iso(home.created_at) if home else None, "is_home": True, "is_virtual": True,
        **usage.get(NOTENIX_ROW, _EMPTY), **money(NOTENIX_ROW)}
    rows = [notenix]
    for o in orgs:
        rows.append({**_settings_row(o), "created_at": _iso(o.created_at), "is_home": o.id == HOME_ORG_ID,
                     "is_virtual": False, **usage.get(o.id, _EMPTY), **money(o.id)})
    return rows


@router.get("/platform/summary")
async def platform_summary(admin: User = Depends(require_super_admin), db: AsyncSession = Depends(get_db)):
    """The super-admin view over every institute (Notenix direct and Beyond Tutors included): how many
    there are, who is using Notenix, and what Notenix earns from each (fees + money collected)."""
    rows = await _rows(db)
    fees: dict[str, float] = {}
    for r in rows:
        if r["is_active"] and r["monthly_fee"]:
            _add(fees, r["fee_currency"] or "USD", r["monthly_fee"])
    collected_30d = _merge(*(r["collected_30d"] for r in rows))
    collected_all = _merge(*(r["collected_all"] for r in rows))

    def total(k):
        return sum(r[k] for r in rows)
    return {
        "institutes": len(rows), "active_institutes": sum(1 for r in rows if r["is_active"]),
        "paying_institutes": sum(1 for r in rows if r["is_active"] and ((r["monthly_fee"] or 0) > 0 or r["collected_30d"])),
        # last 30 days: institute fees + everything collected from their people on Notenix
        "monthly_revenue": _merge(fees, collected_30d),
        "fees_per_month": fees, "collected_30d": collected_30d, "collected_all": collected_all,
        "students": total("students"), "teachers": total("teachers"),
        "active_students_7d": total("active_students_7d"), "tests": total("tests"),
        "tests_completed_30d": total("tests_completed_30d"), "awaiting_marking": total("awaiting_marking"),
    }


@router.get("/platform/orgs")
async def platform_orgs(admin: User = Depends(require_super_admin), db: AsyncSession = Depends(get_db)):
    return await _rows(db)


@router.post("/platform/orgs")
async def platform_create_org(data: NewOrgIn, admin: User = Depends(require_super_admin), db: AsyncSession = Depends(get_db)):
    """Create an institute and its first admin account. The admin's password is shown once, here."""
    try:
        slug = svc.check_slug(data.slug)
    except ValueError as e:
        _bad(e)
    name = data.name.strip()[:120]
    if len(name) < 2:
        raise HTTPException(400, "Please enter the institute's name.")
    if data.plan not in svc.PLANS:
        raise HTTPException(400, f"Plan must be one of: {', '.join(svc.PLANS)}")
    if data.max_students is not None and data.max_students < 1:
        raise HTTPException(400, "Seat limit must be at least 1 (or leave it empty for no limit).")
    kind = (data.kind or "institute").strip().lower()
    if kind not in ("institute", "school"):
        raise HTTPException(400, "Type must be institute or school.")
    if kind == "school" and not settings.schools_enabled:
        raise HTTPException(400, "Notenix for Schools is not switched on yet.")
    curriculum = _curriculum(data.curriculum, kind)
    preset = svc.CURRICULA.get(curriculum or "", {})
    domain = svc.login_domain_for(slug)
    if (await db.execute(select(Organisation.id).where(
            (Organisation.slug == slug) | (Organisation.login_domain == domain)))).first():
        raise HTTPException(400, f"An institute called '{slug}' already exists.")
    org = Organisation(slug=slug, name=name, login_domain=domain,
                       country=(data.country or "").strip()[:60] or preset.get("country"),
                       plan=data.plan, max_students=data.max_students,
                       library_courses=_check_courses(data.library_courses or preset.get("courses", [])),
                       support_email=_clean_email(data.support_email, "Support email"), is_active=True,
                       monthly_fee=_fee(data.monthly_fee), fee_currency=_currency(data.fee_currency),
                       pdf_upload=data.pdf_upload, kind=kind, curriculum=curriculum)
    db.add(org)
    await db.flush()
    try:
        owner, password = await _create_user(org, NewUserIn(full_name=data.admin_name, role="admin"), db, [None])
    except ValueError as e:
        await db.rollback()
        _bad(e)
    await db.commit()
    return {"org": _settings_row(org), "admin": _user_row(owner), "password": password}


@router.put("/platform/orgs/{org_id}")
async def platform_update_org(org_id: int, data: OrgUpdateIn, admin: User = Depends(require_super_admin),
                              db: AsyncSession = Depends(get_db)):
    org = await db.get(Organisation, org_id)
    if not org:
        raise HTTPException(404, "Institute not found")
    if org.id == HOME_ORG_ID and data.is_active is False:
        raise HTTPException(400, "Beyond Tutors can't be paused.")
    if data.name is not None and len(data.name.strip()) >= 2:
        org.name = data.name.strip()[:120]
    if data.country is not None:
        org.country = data.country.strip()[:60] or None
    if data.plan is not None:
        if data.plan not in svc.PLANS:
            raise HTTPException(400, f"Plan must be one of: {', '.join(svc.PLANS)}")
        org.plan = data.plan
    if data.clear_max_students:
        org.max_students = None
    elif data.max_students is not None:
        if data.max_students < 1:
            raise HTTPException(400, "Seat limit must be at least 1.")
        org.max_students = data.max_students
    if data.library_courses is not None:
        org.library_courses = _check_courses(data.library_courses)
    if data.is_active is not None:
        org.is_active = data.is_active
    if data.monthly_fee is not None:
        org.monthly_fee = _fee(data.monthly_fee)
    if data.fee_currency is not None:
        org.fee_currency = _currency(data.fee_currency)
    if data.pdf_upload is not None:
        org.pdf_upload = data.pdf_upload
    if data.curriculum is not None:
        org.curriculum = _curriculum(data.curriculum, org.kind or "institute")
    await db.commit()
    return _settings_row(org)


@router.post("/platform/orgs/{org_id}/rename")
async def platform_rename_org(org_id: int, data: OrgRenameIn, admin: User = Depends(require_super_admin),
                              db: AsyncSession = Depends(get_db)):
    """Change an institute's address (<slug>.notenix.com) and every login ID with it:
    name@old.notenix.com becomes name@new.notenix.com. Passwords and open sessions (tokens carry
    the user id) are untouched. All or nothing: any clash and nothing changes."""
    org = await db.get(Organisation, org_id)
    if not org:
        raise HTTPException(404, "Institute not found")
    if org.id == HOME_ORG_ID:
        raise HTTPException(400, "Beyond Tutors' address can't be changed.")
    try:
        slug = svc.check_slug(data.slug)
    except ValueError as e:
        _bad(e)
    if slug == org.slug:
        raise HTTPException(400, f"{org.name} is already on {slug}.notenix.com.")
    domain = svc.login_domain_for(slug)
    if (await db.execute(select(Organisation.id).where(
            ((Organisation.slug == slug) | (Organisation.login_domain == domain)) & (Organisation.id != org.id)))).first():
        raise HTTPException(400, f"'{slug}' is already used by another institute.")

    old_slug, old_suffix = org.slug, "@" + org.login_domain.lower()
    people = (await db.execute(select(User).where(User.org_id == org.id))).scalars().all()
    moves = {u.id: u.email[: -len(old_suffix)] + "@" + domain
             for u in people if u.email.lower().endswith(old_suffix)}
    if moves and (await db.execute(select(User.email).where(
            func.lower(User.email).in_([e.lower() for e in moves.values()]), User.org_id != org.id))).first():
        raise HTTPException(400, f"Some login IDs on {domain} are already taken. Nothing was changed.")
    for u in people:
        if u.id in moves:
            u.email = moves[u.id]
    org.slug, org.login_domain = slug, domain
    await db.commit()
    return {"org": _settings_row(org), "old_slug": old_slug, "renamed": len(moves)}


@router.delete("/platform/orgs/{org_id}")
async def platform_delete_org(org_id: int, confirm: str = "", admin: User = Depends(require_super_admin),
                              db: AsyncSession = Depends(get_db)):
    """Permanently delete an institute and everything in it. ?confirm= must be its short name."""
    org = await db.get(Organisation, org_id)
    if not org:
        raise HTTPException(404, "Institute not found")
    if org.id == HOME_ORG_ID:
        raise HTTPException(400, "Beyond Tutors can't be deleted.")
    if confirm.strip().lower() != org.slug:
        raise HTTPException(400, f"To delete, type the institute's short name ({org.slug}) to confirm.")
    name = org.name
    gone = await svc.delete_institute(org, db)
    await db.commit()
    return {"deleted": name, **gone}
