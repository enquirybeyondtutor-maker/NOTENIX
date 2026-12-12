"""Public checkouts. Run from backend/:  python -m pytest tests/test_checkout.py -q"""
import asyncio
import os
import sys
import tempfile
from datetime import datetime, timedelta
from pathlib import Path

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{Path(_tmp, 'checkout.db').as_posix()}"
os.environ["SECRET_KEY"] = "test-secret"
os.environ["ADMIN_EMAILS"] = ""
os.environ["SUPER_ADMIN_EMAILS"] = ""
os.environ["DEV_EXPOSE_OTP"] = "true"
for k in ("RESEND_API_KEY", "BREVO_API_KEY", "SMTP_PASSWORD", "ANTHROPIC_API_KEY"):
    os.environ[k] = ""
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx  # noqa: E402
from sqlalchemy import select  # noqa: E402

from database import init_db, SessionLocal  # noqa: E402
from main import app  # noqa: E402
from models import User, Enrolment  # noqa: E402

P = "/payments"


def client():
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t")




def test_new_student_checkout():
    """The public GCSE £99 checkout used to crash (undefined names) and save nothing."""
    async def scenario():
        await init_db()
        async with client() as c:
            r = await c.post(f"{P}/revision-checkout", json={
                "full_name": "Test Parent", "email": "parent.test@gmail.com", "password": "longpassword1",
                "course": "gcse-maths", "paid_via": "Wise card", "payer_name": "Test Parent",
                "payer_note": "  paid today  "})
            assert r.status_code == 200, r.text
            body = r.json()
            assert body["login_id"].endswith("@notenix.com") and body["amount"] == 99
        async with SessionLocal() as db:
            u = (await db.execute(select(User).where(User.notify_email == "parent.test@gmail.com"))).scalar_one()
            assert (await db.execute(select(Enrolment).where(Enrolment.user_id == u.id))).scalars().all()
    asyncio.run(scenario())
