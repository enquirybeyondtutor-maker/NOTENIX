"""Notenix GCSE Maths 2027 and IGCSE Maths 2027 courses: topic tests + a full mock every Sunday.

Sold on their own, apart from the yearly course catalogue (GCSE £99 / others £149 a year):
  * Season: one payment for December 2026 to the summer 2027 exams. £349, or £299 if paid by
    Sat 5 Dec 2026 (early bird).
  * Monthly: £69 for 31 days, paid again each month through the same checkout (it extends from
    the current end date), never past the end of the season.
How it works (same as the TMUA Mock Series, services/tmua_series.py):
  * notenix.com/gcse-maths and /igcse-maths show the offer; "Enrol" goes to /maths-2027/<gcse|igcse>.
  * Enrolling creates (or reuses) a Notenix account, locked until an admin confirms the payment in
    /admin/requests. Confirming gives the course KEY and the subject course behind it (gcse-maths or
    igcse-maths, so the practice and tests open) until the end of the paid period.
  * The plan is taken from the amount paid: MONTH_PRICE is the monthly plan, anything else the season.
"""
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

CURRENCY = "GBP"
SEASON_PRICE = 349
EARLY_PRICE = 299
EARLY_UNTIL = datetime(2026, 12, 6, 0, 0)   # UTC = UK time in December: early bird ends after Sat 5 Dec
MONTH_PRICE = 69
MONTH_DAYS = 31
ENDS = datetime(2027, 6, 30, 0, 0)          # access ends after the summer 2027 exams
FIRST_MOCK = datetime(2026, 12, 13)

# url slug -> course details
COURSES = {
    "gcse": {"key": "gcse-maths-2027", "name": "GCSE Maths 2027 Course", "subject_course": "gcse-maths",
             "board": "Edexcel GCSE Maths (1MA1), Higher tier", "ref": "G"},
    "igcse": {"key": "igcse-maths-2027", "name": "IGCSE Maths 2027 Course", "subject_course": "igcse-maths",
              "board": "Edexcel International GCSE Maths A (4MA1), Higher tier", "ref": "I"},
}
BY_KEY = {c["key"]: c for c in COURSES.values()}
PLANS = ("season", "month")


def is_key(key: str | None) -> bool:
    return key in BY_KEY


def price(plan: str, now: datetime | None = None) -> dict:
    now = now or datetime.utcnow()
    early = now < EARLY_UNTIL
    if plan == "month":
        amount = MONTH_PRICE
    else:
        amount = EARLY_PRICE if early else SEASON_PRICE
    return {"plan": plan, "amount": amount, "currency": CURRENCY, "early": early and plan == "season"}


def public_info(slug: str) -> dict:
    c = COURSES[slug]
    now = datetime.utcnow()
    early = now < EARLY_UNTIL
    return {
        "slug": slug, "key": c["key"], "name": c["name"], "board": c["board"],
        "season": {"amount": EARLY_PRICE if early else SEASON_PRICE, "full": SEASON_PRICE, "early": early,
                   "early_price": EARLY_PRICE, "early_until": EARLY_UNTIL.isoformat()},
        "month": {"amount": MONTH_PRICE, "days": MONTH_DAYS},
        "ends": ENDS.isoformat(), "first_mock": FIRST_MOCK.isoformat(), "closed": now >= ENDS,
    }


async def paid_until(user, key: str, db: AsyncSession) -> datetime | None:
    """End of a live paid place on the course, or None."""
    from models import Enrolment
    e = (await db.execute(select(Enrolment).where(Enrolment.user_id == user.id, Enrolment.course == key))
         ).scalar_one_or_none()
    if e and e.kind == "paid" and (e.until is None or e.until > datetime.utcnow()):
        return e.until or ENDS
    return None


def is_month(payment) -> bool:
    """The monthly plan, read from the GBP price (price_gbp when it was charged in another currency)."""
    gbp = payment.price_gbp if getattr(payment, "price_gbp", None) else payment.amount
    return float(gbp) == MONTH_PRICE


async def grant(user, payment, db: AsyncSession):
    """Open the course (and its subject course) for the season, or for one more month."""
    from services import courses as course_svc
    c = BY_KEY[payment.course]
    if is_month(payment):
        start = max(datetime.utcnow(), await paid_until(user, c["key"], db) or datetime.utcnow())
        until = min(start + timedelta(days=MONTH_DAYS), ENDS)
    else:
        until = ENDS
    await course_svc.grant(user, c["key"], "until", db, until=until, payment_id=payment.id)
    sub = c["subject_course"]
    if course_svc.is_course(sub):
        from models import Enrolment
        e = (await db.execute(select(Enrolment).where(Enrolment.user_id == user.id, Enrolment.course == sub))
             ).scalar_one_or_none()
        # never shorten a longer place the student already holds (e.g. a full-year course)
        if not (e and e.kind == "paid" and (e.until is None or e.until >= until)):
            await course_svc.grant(user, sub, "until", db, until=until, payment_id=payment.id)
    return until
