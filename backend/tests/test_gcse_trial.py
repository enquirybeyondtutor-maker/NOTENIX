"""GCSE / IGCSE free trial: a student signs up with their own email, Notenix issues a
name@notenix.com user ID, and each chosen subject opens as a 7-day trial course.

Run from backend/:  python -m pytest tests/test_gcse_trial.py -q
Uses a throwaway SQLite database; never touches the real one.
"""
import asyncio
import os
import sys
import tempfile
from datetime import datetime, timedelta
from pathlib import Path

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{Path(_tmp, 'gcse.db').as_posix()}"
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


def client():
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t")


START = {"full_name": "Priya Sharma", "email": "Priya.S@gmail.com", "level": "gcse",
         "subjects": ["maths", "chemistry"], "agree_terms": True}


def test_gcse_trial():
    async def scenario():
        await init_db()
        async with client() as c:
            # Form checks
            assert (await c.post("/gcse/trial/start", json={**START, "agree_terms": False})).status_code == 400
            assert (await c.post("/gcse/trial/start", json={**START, "subjects": ["latin"]})).status_code == 400
            assert (await c.post("/gcse/trial/start", json={**START, "level": "igcse"})).status_code == 400
            assert (await c.post("/gcse/trial/start", json={**START, "subjects": ["english_language"]})).status_code == 400
            assert (await c.post("/gcse/trial/start", json={**START, "email": "x@notenix.com"})).status_code == 400
            opts = (await c.get("/gcse/trial/options")).json()
            assert opts["days"] == 7 and any(s["key"] == "maths" for s in opts["subjects"])

            # 1. code emailed to her own address
            r = await c.post("/gcse/trial/start", json=START)
            assert r.status_code == 200, r.text
            code = r.json()["dev_otp"]
            # not signed in yet: no password
            assert (await c.post("/auth/login", data={"username": "priya@notenix.com", "password": "!"})).status_code != 200

            bad = await c.post("/gcse/trial/verify", json={"email": START["email"], "code": "000000"})
            assert bad.status_code == 400

            # 2. code right -> issued user ID
            r = await c.post("/gcse/trial/verify", json={"email": START["email"], "code": code})
            assert r.status_code == 200, r.text
            login_id, token = r.json()["login_id"], r.json()["setup_token"]
            assert login_id == "priya@notenix.com"

            assert (await c.post("/gcse/trial/complete", json={"email": START["email"], "setup_token": "nope",
                                                               "password": "pass-12345"})).status_code == 400
            # 3. password -> trial starts
            r = await c.post("/gcse/trial/complete", json={"email": START["email"], "setup_token": token,
                                                           "password": "pass-12345"})
            assert r.status_code == 200, r.text
            assert r.json()["courses"] == ["GCSE Maths", "GCSE Chemistry"]

            # Signs in with the issued ID, not the Gmail
            r = await c.post("/auth/login", data={"username": login_id, "password": "pass-12345"})
            assert r.status_code == 200, r.text
            me = r.json()["user"]
            assert me["notify_email"] == "priya.s@gmail.com"

            async with SessionLocal() as db:
                u = (await db.execute(select(User).where(User.email == login_id))).scalar_one()
                assert u.access_kind == "trial" and not u.needs_activation and u.trial_courses is None
                assert timedelta(days=6) < u.access_until - datetime.utcnow() <= timedelta(days=7)
                rows = (await db.execute(select(Enrolment).where(Enrolment.user_id == u.id))).scalars().all()
                assert sorted(e.course for e in rows) == ["gcse-chemistry", "gcse-maths"]
                assert all(e.kind == "trial" for e in rows)

            # One free trial per email
            r = await c.post("/gcse/trial/start", json=START)
            assert r.status_code == 400 and "priya@notenix.com" in r.json()["detail"]

            # A second student with the same first name gets a different ID
            r = await c.post("/gcse/trial/start", json={**START, "full_name": "Priya Kaur", "email": "pk@gmail.com",
                                                        "subjects": ["physics"]})
            code = r.json()["dev_otp"]
            r = await c.post("/gcse/trial/verify", json={"email": "pk@gmail.com", "code": code})
            assert r.json()["login_id"] != "priya@notenix.com"

    asyncio.run(scenario())
