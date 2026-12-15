"""Online payments through Razorpay: card, UPI, netbanking, wallets and international cards.

Every checkout still saves its Payment as before. When the payer picks the online option
(paid_via = models.ONLINE_VIA) the row starts as "online_pending"; then:

  1. POST /payments/razorpay/order    makes a Razorpay order for that row's amount and currency
  2. the browser opens Razorpay Checkout and the payer pays
  3. POST /payments/razorpay/verify   checks Razorpay's signature and switches access on
  4. POST /payments/razorpay/webhook  does the same if the browser never came back (tab closed)

Steps 3 and 4 can race; settling is claimed with one conditional UPDATE, so a payment is only
ever settled once. Nothing here stores card details: Razorpay handles them on its own page.
"""
import base64
import hashlib
import hmac
import json

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from database import get_db
from models import Payment, User
from routers.payments import settle, _payment_row
from services.email import notify_admins

router = APIRouter(prefix="/payments/razorpay", tags=["payments"])

API = "https://api.razorpay.com/v1"
# Razorpay takes amounts in the currency's smallest unit. Every currency Notenix charges in
# (services/pricing.py SYMBOLS) has 2 decimals; list any exception here before charging in it.
ZERO_DECIMAL: set[str] = {"JPY", "KRW", "VND", "CLP", "PYG", "UGX", "XAF", "XOF"}
THREE_DECIMAL: set[str] = {"BHD", "JOD", "KWD", "OMR", "TND"}


# The currency a payer is charged in, from their country, so Indian payers get UPI and netbanking
# (rupees only) and others avoid their bank's conversion. Countries not listed pay in GBP.
EU = {"AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU",
      "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"}
COUNTRY_CURRENCY = {"GB": "GBP", "IN": "INR", "AE": "AED", "US": "USD", "CA": "CAD", "AU": "AUD", "NZ": "NZD",
                    "SG": "SGD", "TH": "THB", **{c: "EUR" for c in EU}}


def currency_for(country: str | None) -> str:
    return COUNTRY_CURRENCY.get((country or "").strip().upper(), "GBP")


def tidy(amount: float, currency: str) -> int:
    """Same rounding as the site's local prices (frontend lib/country.ts): up to a price ending
    in 9, e.g. A$286.60 -> A$289, Rs 12,634 -> Rs 12,699."""
    import math
    step = 100 if currency in ("INR", "THB") else 10
    v = math.ceil(amount / step) * step - 1
    return v + step if v < amount else v


def enabled() -> bool:
    return bool(settings.razorpay_key_id and settings.razorpay_key_secret)


def minor_units(amount: float, currency: str) -> int:
    cur = currency.upper()
    places = 0 if cur in ZERO_DECIMAL else 3 if cur in THREE_DECIMAL else 2
    return int(round(float(amount) * (10 ** places)))


def _sign(secret: str, message: bytes) -> str:
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def signature_ok(order_id: str, payment_id: str, signature: str) -> bool:
    expected = _sign(settings.razorpay_key_secret, f"{order_id}|{payment_id}".encode())
    return hmac.compare_digest(expected, signature or "")


def webhook_signature_ok(body: bytes, signature: str) -> bool:
    if not settings.razorpay_webhook_secret:
        return False
    return hmac.compare_digest(_sign(settings.razorpay_webhook_secret, body), signature or "")


async def _razorpay(method: str, path: str, payload: dict | None = None) -> dict:
    token = base64.b64encode(f"{settings.razorpay_key_id}:{settings.razorpay_key_secret}".encode()).decode()
    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.request(method, f"{API}{path}", json=payload,
                                 headers={"Authorization": f"Basic {token}"})
    if r.status_code >= 400:
        detail = ""
        try:
            detail = r.json().get("error", {}).get("description", "")
        except Exception:
            pass
        print(f"[razorpay] {method} {path} -> {r.status_code} {detail or r.text[:200]}")
        # Razorpay's own wording ("Authentication failed", ...) is for us, not the payer: it stays in the log.
        raise HTTPException(502, "We couldn't open the payment window just now. Please try again in a minute, "
                                 "or pay by bank transfer.")
    return r.json()


@router.get("/config")
async def config():
    """Whether checkouts should offer the online option, and the public key Checkout needs."""
    return {"enabled": enabled(), "key_id": settings.razorpay_key_id if enabled() else None}


class OrderIn(BaseModel):
    reference: str   # the NX-... reference the checkout returned
    country: str | None = None   # the payer's country (2 letters): a GBP price is charged in its currency


@router.post("/order")
async def create_order(data: OrderIn, db: AsyncSession = Depends(get_db)):
    """Make (or reuse) the Razorpay order for the newest unpaid online payment with this reference.
    Public, like the checkouts themselves: the reference only finds a payment still waiting to be
    paid, and paying it can only switch on what that payment was for."""
    if not enabled():
        raise HTTPException(400, "Online payment isn't available right now. Please pay by bank transfer.")
    p = (await db.execute(select(Payment).where(
        Payment.reference == data.reference.strip(), Payment.status == "online_pending",
    ).order_by(Payment.created_at.desc()))).scalars().first()
    if not p:
        raise HTTPException(404, "We couldn't find a payment waiting with that reference. Please start the checkout again.")
    user = (await db.execute(select(User).where(User.id == p.user_id))).scalar_one()
    want = currency_for(data.country)
    if not p.gateway_order_id and p.currency.upper() == "GBP" and want != "GBP":
        # Prices are set in GBP. A course with a fixed price in the payer's currency (pricing.py
        # tables, the one the site shows) is charged that; anything else GBP at today's rate.
        from services import pricing
        fixed = pricing.local_price(p.course, p.amount, want) if p.purpose == "revision" else None
        if fixed:
            p.price_gbp = p.amount
            p.amount, p.currency = fixed, want
        else:
            from routers.payments import gbp_rates
            rate = (await gbp_rates()).get(want)
            if rate:
                p.price_gbp = p.amount
                p.amount, p.currency = float(tidy(p.amount * rate, want)), want
    if not p.gateway_order_id:
        order = await _razorpay("POST", "/orders", {
            "amount": minor_units(p.amount, p.currency), "currency": p.currency.upper(),
            "receipt": f"{p.reference}-{p.id}"[:40],
            "notes": {"reference": p.reference, "payment_id": str(p.id), "purpose": p.purpose,
                      "course": p.course or "", "notenix_user": user.email},
        })
        p.gateway_order_id = order["id"]
        await db.commit()
    from services import courses as course_svc
    what = course_svc.course_name(p.course) if p.course else {
        "ks3": "Notenix KS3", "doubt": "Ask a Tutor (30 days)", "plus": "Ask a Tutor Plus (30 days)",
        "annual": "Ask a Tutor (1 year)", "pro": "Notenix Pro", "test_request": "Tutor-marked test",
        "unlock": "Unlock tests"}.get(p.purpose, "Notenix")
    contact = user.notify_email or (user.email if not user.email.endswith("@notenix.com") else "")
    return {
        "key_id": settings.razorpay_key_id, "order_id": p.gateway_order_id,
        "amount": minor_units(p.amount, p.currency), "currency": p.currency.upper(),
        "name": "Notenix", "description": f"{what} · {p.reference}",
        "prefill": {"name": p.payer_name or user.full_name, "email": contact},
        "reference": p.reference,
    }


async def _settle_order(order_id: str, gateway_payment_id: str, db: AsyncSession) -> Payment | None:
    """Switch on what this order paid for, once. Returns the payment (settled now or earlier)."""
    p = (await db.execute(select(Payment).where(Payment.gateway_order_id == order_id))).scalar_one_or_none()
    if not p:
        return None
    claimed = await db.execute(update(Payment).where(
        Payment.id == p.id, Payment.status == "online_pending").values(
        status="online_paying", gateway_payment_id=gateway_payment_id))
    await db.commit()
    await db.refresh(p)
    if claimed.rowcount != 1:
        return p   # already settled (by the other of verify/webhook) or not an online payment
    await settle(p, True, db, reviewer_id=None)
    user = (await db.execute(select(User).where(User.id == p.user_id))).scalar_one()
    await notify_admins(
        f"Paid online: {p.reference}",
        f"{user.full_name} ({user.email}) paid {p.amount:g} {p.currency} online through Razorpay "
        f"({gateway_payment_id}). Access was switched on automatically; nothing to check.",
        "/admin/requests",
    )
    return p


class VerifyIn(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


@router.post("/verify")
async def verify(data: VerifyIn, db: AsyncSession = Depends(get_db)):
    """Called by the browser when Razorpay Checkout reports success."""
    if not enabled() or not signature_ok(data.razorpay_order_id, data.razorpay_payment_id, data.razorpay_signature):
        raise HTTPException(400, "We couldn't verify that payment. If money left your account, email support@notenix.com "
                                 "and we'll sort it out.")
    p = await _settle_order(data.razorpay_order_id, data.razorpay_payment_id, db)
    if not p:
        raise HTTPException(404, "Payment not found")
    return _payment_row(p)


@router.post("/webhook")
async def webhook(request: Request, db: AsyncSession = Depends(get_db)):
    """Razorpay's server-to-server confirmation (events: payment.captured, order.paid)."""
    body = await request.body()
    if not webhook_signature_ok(body, request.headers.get("X-Razorpay-Signature", "")):
        raise HTTPException(400, "Bad signature")
    event = json.loads(body or b"{}")
    if event.get("event") in ("payment.captured", "order.paid"):
        pay = (event.get("payload", {}).get("payment", {}) or {}).get("entity", {}) or {}
        if pay.get("order_id") and pay.get("id"):
            await _settle_order(pay["order_id"], pay["id"], db)
    return {"ok": True}
