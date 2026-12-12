"""Tests locked until paid.

A locked assignment (TestAssignment.unlock_price set) shows in the student's list with a
lock, but its questions are never sent until the student pays. One bank-transfer payment
(purpose "unlock") unlocks every locked test of that student together; an admin confirms it
like any other payment, and confirming clears the lock.
"""
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models import Payment, TestAssignment, User

PURPOSE = "unlock"

_SYMBOLS = {"EUR": "€", "GBP": "£", "USD": "$"}


def is_locked(a: TestAssignment) -> bool:
    return bool(getattr(a, "unlock_price", None))


def reference(user_id: int) -> str:
    return f"NX-U{user_id}"


def money(amount: float, currency: str) -> str:
    sym = _SYMBOLS.get(currency.upper())
    num = f"{amount:g}" if float(amount).is_integer() else f"{amount:.2f}"
    return f"{sym}{num}" if sym else f"{num} {currency.upper()}"


async def locked(user: User, db: AsyncSession) -> list[TestAssignment]:
    return list((await db.execute(select(TestAssignment).where(
        TestAssignment.student_id == user.id, TestAssignment.unlock_price.is_not(None),
        TestAssignment.unlock_price > 0))).scalars().all())


async def info(user: User, db: AsyncSession) -> dict | None:
    """What the student owes to unlock their tests, or None if nothing is locked."""
    await sync_partial(user, db)
    rows = await locked(user, db)
    if not rows:
        return None
    top = max(rows, key=lambda a: a.unlock_price or 0)
    amount, currency = float(top.unlock_price), (top.unlock_currency or "EUR").upper()
    pending = (await db.execute(select(Payment.id).where(
        Payment.user_id == user.id, Payment.purpose == PURPOSE, Payment.status == "claimed"))).first()
    return {
        "locked": True,
        "count": len(rows),
        "amount": amount,
        "currency": currency,
        "price_label": money(amount, currency),
        "reference": reference(user.id),
        "payment_pending": pending is not None,
        "partial": bool(getattr(user, "partial_lock", None)),   # part-paid plan: show the dashboard warning
    }


def _kept(subject: str | None, keep: list[str]) -> bool:
    s = (subject or "").lower()
    return any(k.lower().rstrip("s") in s for k in keep)   # "maths" keeps "Maths" and "Math"


async def sync_partial(user: User, db: AsyncSession) -> int:
    """Part-paid plan (User.partial_lock): lock every not-yet-taken test outside the paid subjects,
    including tests assigned later (half-term tests, tutor-set ones). Returns how many it locked."""
    from models import Test, TestAttempt
    lock = getattr(user, "partial_lock", None) or {}
    keep, amount = lock.get("keep") or [], float(lock.get("amount") or 0)
    if not keep or amount <= 0:
        return 0
    currency = (lock.get("currency") or "GBP").upper()[:3]
    done = select(TestAttempt.assignment_id)
    rows = (await db.execute(select(TestAssignment, Test.subject).join(Test, Test.id == TestAssignment.test_id).where(
        TestAssignment.student_id == user.id, TestAssignment.unlock_price.is_(None),
        TestAssignment.id.not_in(done)))).all()
    n = 0
    for a, subject in rows:
        if not _kept(subject, keep):
            a.unlock_price, a.unlock_currency = amount, currency
            n += 1
    if n:
        await db.commit()
    return n


async def unlock_all(user: User, db: AsyncSession) -> int:
    if getattr(user, "partial_lock", None):
        user.partial_lock = None   # the rest is paid: nothing gets locked again
    rows = await locked(user, db)
    for a in rows:
        a.unlock_price, a.unlock_currency = None, None
    return len(rows)
