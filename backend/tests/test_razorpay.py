"""Razorpay online payments. Run from backend/:  python -m pytest tests/test_razorpay.py -q
Razorpay's API is replaced by a stub; signatures are computed with the test secrets below."""
import asyncio
import hashlib
import hmac
import json
import os
import sys
import tempfile
from pathlib import Path

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{Path(_tmp, 'razorpay.db').as_posix()}"
os.environ["SECRET_KEY"] = "test-secret"
os.environ["ADMIN_EMAILS"] = "admin@example.com"
os.environ["SUPER_ADMIN_EMAILS"] = ""
os.environ["RAZORPAY_KEY_ID"] = "rzp_test_dummy"
os.environ["RAZORPAY_KEY_SECRET"] = "test_key_secret"
os.environ["RAZORPAY_WEBHOOK_SECRET"] = "test_webhook_secret"
for k in ("RESEND_API_KEY", "BREVO_API_KEY", "SMTP_PASSWORD", "ANTHROPIC_API_KEY"):
    os.environ[k] = ""
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx  # noqa: E402
from sqlalchemy import select  # noqa: E402

from database import init_db, SessionLocal  # noqa: E402
from main import app  # noqa: E402
from models import User, Enrolment, Payment, ONLINE_VIA  # noqa: E402
import routers.razorpay as rz  # noqa: E402
import services.email as email_svc  # noqa: E402

SENT: list[str] = []
ORDERS: list[dict] = []


async def _fake_deliver(to, subject, html, text, *a, **kw):
    SENT.append(subject)


async def _fake_razorpay(method, path, payload=None):
    ORDERS.append(payload)
    return {"id": f"order_TEST{len(ORDERS)}", "amount": payload["amount"], "currency": payload["currency"]}


email_svc._deliver = _fake_deliver
rz._razorpay = _fake_razorpay


def client():
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t")


def sig(secret: str, msg: bytes) -> str:
    return hmac.new(secret.encode(), msg, hashlib.sha256).hexdigest()


async def checkout(c, email: str, paid_via: str):
    r = await c.post("/payments/revision-checkout", json={
        "full_name": "Online Parent", "email": email, "password": "longpassword1",
        "course": "gcse-maths", "paid_via": paid_via, "payer_name": "Online Parent"})
    assert r.status_code == 200, r.text
    return r.json()


async def enrolment(email: str) -> Enrolment:
    async with SessionLocal() as db:
        u = (await db.execute(select(User).where(User.notify_email == email))).scalar_one()
        return (await db.execute(select(Enrolment).where(Enrolment.user_id == u.id,
                                                         Enrolment.course == "gcse-maths"))).scalar_one()


def test_online_checkout_pay_and_settle_once():
    async def scenario():
        await init_db()
        async with client() as c:
            assert (await c.get("/payments/razorpay/config")).json() == {"enabled": True, "key_id": "rzp_test_dummy"}

            SENT.clear()
            body = await checkout(c, "online.parent@gmail.com", ONLINE_VIA)
            assert body["status"] == "online_pending"
            assert not any(s.startswith("[Notenix] Payment to check") for s in SENT), SENT

            r = await c.post("/payments/razorpay/order", json={"reference": body["reference"]})
            assert r.status_code == 200, r.text
            o = r.json()
            assert o["amount"] == 9900 and o["currency"] == "GBP" and o["order_id"] == "order_TEST1"
            # asking again reuses the same order
            assert (await c.post("/payments/razorpay/order", json={"reference": body["reference"]})).json()["order_id"] == "order_TEST1"
            assert len(ORDERS) == 1

            bad = await c.post("/payments/razorpay/verify", json={
                "razorpay_order_id": "order_TEST1", "razorpay_payment_id": "pay_X", "razorpay_signature": "nope"})
            assert bad.status_code == 400

            good = await c.post("/payments/razorpay/verify", json={
                "razorpay_order_id": "order_TEST1", "razorpay_payment_id": "pay_X",
                "razorpay_signature": sig("test_key_secret", b"order_TEST1|pay_X")})
            assert good.status_code == 200, good.text
            assert good.json()["status"] == "confirmed"
            e = await enrolment("online.parent@gmail.com")
            assert e.kind == "paid"
            first_until = e.until
            assert any("Paid online" in s for s in SENT), SENT

            # Razorpay's webhook for the same payment must not add a second year
            event = json.dumps({"event": "payment.captured", "payload": {"payment": {"entity": {
                "id": "pay_X", "order_id": "order_TEST1"}}}}).encode()
            r = await c.post("/payments/razorpay/webhook", content=event,
                             headers={"X-Razorpay-Signature": sig("test_webhook_secret", event)})
            assert r.status_code == 200
            assert (await enrolment("online.parent@gmail.com")).until == first_until
            r = await c.post("/payments/razorpay/webhook", content=event, headers={"X-Razorpay-Signature": "bad"})
            assert r.status_code == 400
    asyncio.run(scenario())


def test_webhook_settles_when_browser_never_returns():
    async def scenario():
        await init_db()
        async with client() as c:
            body = await checkout(c, "closed.tab@gmail.com", ONLINE_VIA)
            o = (await c.post("/payments/razorpay/order", json={"reference": body["reference"]})).json()
            event = json.dumps({"event": "order.paid", "payload": {"payment": {"entity": {
                "id": "pay_Y", "order_id": o["order_id"]}}}}).encode()
            r = await c.post("/payments/razorpay/webhook", content=event,
                             headers={"X-Razorpay-Signature": sig("test_webhook_secret", event)})
            assert r.status_code == 200
        assert (await enrolment("closed.tab@gmail.com")).kind == "paid"
        async with SessionLocal() as db:
            p = (await db.execute(select(Payment).where(Payment.gateway_order_id == o["order_id"]))).scalar_one()
            assert p.status == "confirmed" and p.gateway_payment_id == "pay_Y"
    asyncio.run(scenario())


def test_bank_transfer_unchanged():
    async def scenario():
        await init_db()
        async with client() as c:
            SENT.clear()
            body = await checkout(c, "bank.parent@gmail.com", "Wise card")
            assert body["status"] == "claimed"
            assert any(s.startswith("[Notenix] Payment to check") for s in SENT), SENT
            r = await c.post("/payments/razorpay/order", json={"reference": body["reference"]})
            assert r.status_code == 404   # a bank-transfer claim can't be turned into an online order
    asyncio.run(scenario())


def test_local_currency_for_india():
    async def scenario():
        await init_db()
        import routers.payments as pay
        async def rates():
            return {"INR": 110.0, "AED": 4.6}
        pay.gbp_rates = rates
        async with client() as c:
            body = await checkout(c, "india.parent@gmail.com", ONLINE_VIA)
            o = (await c.post("/payments/razorpay/order", json={"reference": body["reference"], "country": "IN"})).json()
            assert o["currency"] == "INR" and o["amount"] == 1089900   # £99 x 110 = 10,890 -> 10,899
            # once the order exists, its amount is fixed
            o2 = (await c.post("/payments/razorpay/order", json={"reference": body["reference"], "country": "AE"})).json()
            assert o2["currency"] == "INR" and o2["order_id"] == o["order_id"]
    asyncio.run(scenario())


def test_minor_units():
    assert rz.tidy(286.6, "AUD") == 289 and rz.tidy(12634, "INR") == 12699 and rz.tidy(289, "AUD") == 289
    assert rz.minor_units(99, "GBP") == 9900
    assert rz.minor_units(12345.5, "INR") == 1234550
    assert rz.minor_units(5, "KWD") == 5000


def test_maths27_month_plan_survives_currency_change():
    import types
    from services import maths_2027
    assert maths_2027.is_month(types.SimpleNamespace(amount=69, price_gbp=None))
    assert maths_2027.is_month(types.SimpleNamespace(amount=7599.0, price_gbp=69.0))      # charged in INR
    assert not maths_2027.is_month(types.SimpleNamespace(amount=38499.0, price_gbp=349.0))
