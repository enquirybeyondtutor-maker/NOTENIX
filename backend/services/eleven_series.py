"""Notenix 11+ Mock Series (2027): 10 GL-style mocks, one every 3 days through December 2026.
A paid series anyone can join, run exactly like the TMUA Mock Series (services/tmua_series.py).

How it works
  * notenix.com/11-plus-mocks shows the series; "Enrol" goes to /11-plus-mocks/enrol.
  * Enrolling creates a locked Notenix account (access_kind "pending") for the child until an admin
    confirms the bank-transfer/Wise payment in /admin/requests.
  * Confirming gives the course KEY until ENDS. Every time the student opens Tests, every mock that
    has opened is assigned to them (sync_assignments), so each mock appears at 8 p.m. UK on its date.
  * Mocks are matched by test title, so a mock can be uploaded early without anyone seeing it:
        "11+ 2027 · Mock 1 · Paper 1 English", "... · Paper 2 Maths", "... · Paper 3 Verbal Reasoning",
        "... · Paper 4 Non-Verbal Reasoning"
    Content is built in Beyond Tutors/03 Content & Study Materials/Admissions Tests (TMUA, TARA, ESAT, UKMT)/11 Plus 2027.
"""
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

KEY = "11plus-mocks-2027"
NAME = "11+ Mock Series (2027)"
CLASS_LABEL = "11+ Mock Series"
REF = "E"                                     # payment reference NX-E<user id>
CURRENCY = "GBP"
PRICE = 199
EARLY_PRICE = 199                             # no early bird: one price
EARLY_UNTIL = datetime(2026, 12, 1, 0, 0)
ENDS = datetime(2027, 10, 1, 0, 0)            # access ends after the September 2027 tests
EXAM_WINDOW = "September 2027 (most grammar-school areas)"


def mock_prefix(n: int) -> str:
    return f"11+ 2027 · Mock {n} ·"


OPENS_AT = "8 p.m. UK time"
# (mock number, opens at UTC, level): one every 3 days from Tue 1 Dec 2026, 8 p.m. UK (= 20:00 UTC in winter).
MOCKS = [(n, datetime(2026, 12, 1, 20) + timedelta(days=3 * (n - 1)), "Standard" if n <= 7 else "Exam level")
         for n in range(1, 11)]
DEADLINES = [
    (datetime(2027, 6, 1), "11+ registration opens in most areas (June–July): register on your council or school website"),
    (datetime(2027, 10, 31), "Secondary school applications close (31 October)"),
]


def price(now: datetime | None = None) -> dict:
    now = now or datetime.utcnow()
    early = now < EARLY_UNTIL
    amount = EARLY_PRICE if early else PRICE
    return {"amount": amount, "currency": CURRENCY, "label": f"£{amount}", "early": early,
            "full": PRICE, "early_price": EARLY_PRICE, "early_until": EARLY_UNTIL.isoformat()}


def public_info() -> dict:
    now = datetime.utcnow()
    return {
        "key": KEY, "name": NAME, "price": price(now), "ends": ENDS.isoformat(), "exam_window": EXAM_WINDOW,
        "mocks": [{"n": n, "opens_at": at.isoformat(), "level": lvl, "open": at <= now} for n, at, lvl in MOCKS],
        "deadlines": [{"at": at.isoformat(), "label": label} for at, label in DEADLINES],
    }


async def is_member(user, db: AsyncSession) -> bool:
    """A paid, live place on the series."""
    from models import Enrolment
    e = (await db.execute(select(Enrolment).where(Enrolment.user_id == user.id, Enrolment.course == KEY))
         ).scalar_one_or_none()
    return bool(e and e.kind == "paid" and (e.until is None or e.until > datetime.utcnow()))


async def grant(user, db: AsyncSession, payment_id: int | None = None):
    from services import courses as course_svc
    return await course_svc.grant(user, KEY, "until", db, until=ENDS, payment_id=payment_id)


def _prefixes(now: datetime) -> list[str]:
    return [mock_prefix(n) for n, at, _ in MOCKS if at <= now]


async def sync_assignments(user, db: AsyncSession) -> int:
    """Assign every opened mock (all four papers) to a series student who doesn't have it yet."""
    prefixes = _prefixes(datetime.utcnow())
    if not prefixes or not await is_member(user, db):
        return 0
    from models import Test, TestAssignment, User
    from sqlalchemy import or_
    tests = (await db.execute(
        select(Test).join(User, User.id == Test.owner_id)
        .where(Test.is_archived.is_(False), User.role.in_(["admin", "teacher"]),
               or_(*[Test.title.startswith(p) for p in prefixes]))
    )).scalars().all()
    if not tests:
        return 0
    have = set((await db.execute(select(TestAssignment.test_id).where(
        TestAssignment.student_id == user.id, TestAssignment.test_id.in_([t.id for t in tests])))).scalars().all())
    added = 0
    for t in tests:
        if t.id in have:
            continue
        db.add(TestAssignment(test_id=t.id, student_id=user.id, assigned_by=t.owner_id, class_label=CLASS_LABEL))
        added += 1
    if added:
        await db.commit()
    return added
