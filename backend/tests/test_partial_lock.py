"""Part-paid plan: only paid subjects open, the rest locked until paid. Run: python -m pytest tests/test_partial_lock.py -q"""
import asyncio
import os
import sys
import tempfile
from datetime import datetime, timedelta
from pathlib import Path

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{Path(_tmp, 'partial.db').as_posix()}"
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

from models import Test, TestAssignment, Payment  # noqa: E402
from security import create_token, hash_password  # noqa: E402
from services import unlock as unlock_svc  # noqa: E402


def client():
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t")


def test_partial_lock():
    async def scenario():
        await init_db()
        async with SessionLocal() as db:
            tutor = User(email="tutor@x.com", full_name="Tutor", role="teacher", password_hash=hash_password("x" * 10))
            kid = User(email="kid@notenix.com", full_name="Kid", role="student", password_hash=hash_password("x" * 10),
                       is_verified=True, access_kind="paid", access_until=datetime.utcnow() + timedelta(days=300))
            db.add_all([tutor, kid]); await db.flush()
            ids = {}
            for subj in ("Maths", "Science", "English"):
                t = Test(owner_id=tutor.id, title=f"{subj} test", subject=subj, topic="t", questions=[])
                db.add(t); await db.flush()
                a = TestAssignment(test_id=t.id, student_id=kid.id, assigned_by=tutor.id)
                db.add(a); await db.flush(); ids[subj] = a.id
            kid.partial_lock = {"keep": ["Maths"], "amount": 100, "currency": "GBP"}
            await db.commit()
            kid_id, tok = kid.id, create_token(kid.id, kid.token_version or 0)
        h = {"Authorization": f"Bearer {tok}"}
        async with client() as c:
            rows = {r["subject"]: r for r in (await c.get("/tests", headers=h)).json()}
            assert rows["Maths"]["locked"] is False
            assert rows["Science"]["locked"] is True and rows["English"]["locked"] is True
            u = (await c.get("/payments/unlock", headers=h)).json()
            assert u["locked"] and u["partial"] and u["price_label"] == "£100", u
        async with SessionLocal() as db:   # admin confirms the £100 -> everything opens, lock gone
            kid = await db.get(User, kid_id)
            await unlock_svc.unlock_all(kid, db); await db.commit()
        async with client() as c:
            assert (await c.get("/payments/unlock", headers=h)).json() == {"locked": False}
        async with SessionLocal() as db:
            kid = await db.get(User, kid_id)
            assert kid.partial_lock is None
            assert not (await unlock_svc.locked(kid, db))
    asyncio.run(scenario())
