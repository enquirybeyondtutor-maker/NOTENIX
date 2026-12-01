"""Institutes (multi-tenancy): two institutes and Beyond Tutors must never see each other's people
or work, and the Notenix super-admin must see all of them.

Run from backend/:  python -m pytest tests/test_institutes.py -q
Uses a throwaway SQLite database; never touches the real one.
"""
import asyncio
import base64
import os
import sys
import tempfile
from pathlib import Path

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{Path(_tmp, 'institutes.db').as_posix()}"
os.environ["SECRET_KEY"] = "test-secret"
os.environ["ADMIN_EMAILS"] = ""
os.environ["SUPER_ADMIN_EMAILS"] = "owner@notenix.com"   # the Notenix owner
for k in ("RESEND_API_KEY", "BREVO_API_KEY", "SMTP_PASSWORD", "ANTHROPIC_API_KEY"):
    os.environ[k] = ""
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx  # noqa: E402
import pytest  # noqa: E402

from database import init_db, SessionLocal  # noqa: E402
from main import app  # noqa: E402
from models import User, Test, TestAssignment, TestAttempt, Organisation  # noqa: E402
from security import hash_password  # noqa: E402

PNG = "data:image/png;base64," + base64.b64encode(
    bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010806000000"
                  "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082")).decode()
SVG = "data:image/svg+xml;base64," + base64.b64encode(b"<svg onload='alert(1)'/>").decode()


async def _seed_home(email, role, name):
    async with SessionLocal() as db:
        db.add(User(email=email, full_name=name, role=role, password_hash=hash_password("pass-12345"),
                    org_id=1, is_verified=True, is_active=True))
        await db.commit()


async def _login(c, login, password="pass-12345"):
    r = await c.post("/auth/login", data={"username": login, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}, r.json()["user"]


@pytest.fixture(scope="module")
def world():
    async def build():
        await init_db()
        await _seed_home("owner@notenix.com", "admin", "Notenix Owner")
        await _seed_home("boss@beyondtutors.com", "admin", "Beyond Tutors Admin")
        await _seed_home("bt.teacher@beyondtutors.com", "teacher", "BT Teacher")
        await _seed_home("bt.kid@beyondtutors.com", "student", "BT Kid")
    asyncio.run(build())
    return {}


def run(coro):
    return asyncio.run(coro)


def client():
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t")


def test_everything(world):
    async def scenario():
        async with client() as c:
            owner, me = await _login(c, "owner@notenix.com")
            assert me["is_super_admin"] and me["org"] is None
            boss, me = await _login(c, "boss@beyondtutors.com")
            assert me["is_admin"] and not me["is_super_admin"] and me["org"] is None

            # Beyond Tutors' admin runs Beyond Tutors, not Notenix: no institute pages
            for path in ("/platform/orgs", "/platform/summary"):
                assert (await c.get(path, headers=boss)).status_code == 403, path
            assert (await c.post("/platform/orgs", headers=boss, json={
                "name": "Nope", "slug": "nope", "admin_name": "X Y"})).status_code == 403
            # …and can't see or touch the owner's account
            bt_list = {u["email"] for u in (await c.get("/admin/users", headers=boss)).json()}
            assert "owner@notenix.com" not in bt_list and "boss@beyondtutors.com" in bt_list
            async with SessionLocal() as db:
                from sqlalchemy import select as _sel
                owner_id = (await db.execute(_sel(User.id).where(User.email == "owner@notenix.com"))).scalar()
            assert (await c.post(f"/admin/users/{owner_id}/reset-password", headers=boss)).status_code == 404
            assert (await c.post(f"/admin/users/{owner_id}/ban", headers=boss)).status_code == 404

            # ── Super-admin creates two institutes ────────────────────────────
            r = await c.post("/platform/orgs", headers=owner, json={
                "name": "Alpha Academy", "slug": "alpha", "country": "Nigeria", "plan": "starter",
                "max_students": 2, "library_courses": ["igcse-chemistry"], "monthly_fee": 79,
                "fee_currency": "USD", "admin_name": "Ada Alpha"})
            assert r.status_code == 200, r.text
            alpha = r.json()
            assert alpha["admin"]["login"] == "ada@alpha.notenix.com"
            r = await c.post("/platform/orgs", headers=owner, json={
                "name": "Beta Tutors", "slug": "beta", "plan": "pilot", "admin_name": "Ben Beta"})
            beta = r.json()
            assert (await c.post("/platform/orgs", headers=owner, json={
                "name": "Dup", "slug": "alpha", "admin_name": "X Y"})).status_code == 400
            assert (await c.post("/platform/orgs", headers=owner, json={
                "name": "Bad", "slug": "www", "admin_name": "X Y"})).status_code == 400

            a_admin, a_me = await _login(c, alpha["admin"]["login"], alpha["password"])
            b_admin, _ = await _login(c, beta["admin"]["login"], beta["password"])
            assert a_me["is_org_admin"] and not a_me["is_admin"]
            assert a_me["org"]["name"] == "Alpha Academy"

            # ── Institute admin: people, seats, CSV ───────────────────────────
            r = await c.post("/org/users", headers=a_admin, json={"full_name": "Tara Teach", "role": "teacher"})
            a_teacher_login, a_teacher_pw = r.json()["user"]["login"], r.json()["password"]
            r = await c.post("/org/users", headers=a_admin, json={
                "full_name": "Sam Student", "parent_email": "mum@example.com"})
            assert r.status_code == 200, r.text
            a_kid = r.json()["user"]
            a_kid_pw = r.json()["password"]
            assert a_kid["login"] == "sam@alpha.notenix.com"
            r = await c.post("/org/users/bulk", headers=a_admin, json={
                "csv": "full_name,role,parent_email\nZoe Two,student,\nYan Three,student,\nN,student,\nTim Tutor,teacher,"})
            res = r.json()
            assert [u["full_name"] for u in res["created"]] == ["Zoe Two", "Tim Tutor"], res
            assert any("allows 2 students" in e["error"] for e in res["errors"])   # seat limit hit
            assert any("full name" in e["error"] for e in res["errors"])
            assert (await c.post("/org/users", headers=a_admin,
                                 json={"full_name": "Too Many"})).status_code == 400

            r = await c.post("/org/users", headers=b_admin, json={"full_name": "Bea Kid"})
            b_kid = r.json()["user"]
            r = await c.post("/org/users", headers=b_admin, json={"full_name": "Bo Teacher", "role": "teacher"})
            b_teacher, _ = await _login(c, r.json()["user"]["login"], r.json()["password"])

            # Branding: raster logos only, colour checked; public branding + logo served
            assert (await c.put("/org/me", headers=a_admin, json={"logo": SVG})).status_code == 400
            assert (await c.put("/org/me", headers=a_admin, json={"brand_color": "red"})).status_code == 400
            r = await c.put("/org/me", headers=a_admin, json={"logo": PNG, "brand_color": "#0a7f5a",
                                                             "support_email": "help@alpha.example"})
            assert r.status_code == 200 and r.json()["brand_color"] == "#0A7F5A"
            assert (await c.get("/org/alpha/public")).json()["logo_url"] == "/api/org/alpha/logo"
            r = await c.get("/org/alpha/logo")
            assert r.status_code == 200 and r.headers["content-type"] == "image/png"

            # ── Isolation: lists and lookups stay inside the institute ────────
            a_users = {u["login"] for u in (await c.get("/org/users", headers=a_admin)).json()}
            b_users = {u["login"] for u in (await c.get("/org/users", headers=b_admin)).json()}
            assert "sam@alpha.notenix.com" in a_users and not any("alpha" in u for u in b_users)
            assert not any("beyondtutors" in u for u in a_users | b_users)
            assert (await c.post(f"/org/users/{a_kid['id']}/reset-password", headers=b_admin)).status_code == 404
            assert (await c.put(f"/org/users/{a_kid['id']}/active", headers=b_admin,
                                json={"active": False})).status_code == 404

            # An institute admin is not a platform admin
            for path in ("/admin/users", "/platform/orgs", "/platform/summary"):
                assert (await c.get(path, headers=a_admin)).status_code == 403, path
            # …and can't reach Beyond Tutors' own products
            assert (await c.get("/payments/mine", headers=a_admin)).status_code == 403
            # Beyond Tutors' admin page lists only its own accounts
            bt_users = {u["email"] for u in (await c.get("/admin/users", headers=boss)).json()}
            assert bt_users and all(u.endswith("beyondtutors.com") for u in bt_users)

            # ── Teachers: assigning only reaches their own institute ──────────
            a_teach, _ = await _login(c, a_teacher_login, a_teacher_pw)
            r = await c.post("/teacher/tests/written", headers=a_teach, json={
                "title": "Alpha mock", "subject": "Chemistry", "is_library": True,
                "questions": [{"question": "Define an ion.", "marks": 2, "mark_scheme": "charged particle"}]})
            test_id = r.json()["id"]
            assert r.json()["is_library"] is False    # only Notenix can publish to the shared library
            r = await c.post(f"/teacher/tests/{test_id}/assign", headers=a_teach, json={
                "student_emails": [a_kid["login"], b_kid["login"], "bt.kid@beyondtutors.com"]})
            assert r.json()["assigned"] == 1
            assert set(r.json()["not_found"]) == {b_kid["login"], "bt.kid@beyondtutors.com"}

            # PDF upload (read by AI) is off for institutes until the super-admin switches it on
            pdf = {"files": ("paper.pdf", b"%PDF-1.4 not really", "application/pdf")}
            assert (await c.post("/teacher/tests/from-pdf", headers=a_teach, files=pdf)).status_code == 403
            assert (await c.post(f"/platform/orgs/{alpha['org']['id']}", headers=owner)).status_code == 405
            r = await c.put(f"/platform/orgs/{alpha['org']['id']}", headers=owner, json={"pdf_upload": True})
            assert r.json()["pdf_upload"] is True
            assert (await c.post("/teacher/tests/from-pdf", headers=a_teach, files=pdf)).status_code != 403
            await c.put(f"/platform/orgs/{alpha['org']['id']}", headers=owner, json={"pdf_upload": False})

            bt_teach, _ = await _login(c, "bt.teacher@beyondtutors.com")
            r = await c.post("/teacher/tests/written", headers=bt_teach, json={
                "title": "BT test", "subject": "Maths", "questions": [{"question": "1+1?", "marks": 1}]})
            r = await c.post(f"/teacher/tests/{r.json()['id']}/assign", headers=bt_teach,
                             json={"student_emails": [a_kid["login"]]})
            assert r.json()["not_found"] == [a_kid["login"]]

            # Notes share the same rule
            r = await c.post("/teacher/notes", headers=b_teacher, json={
                "title": "Beta notes", "body": "hello", "student_emails": [a_kid["login"], b_kid["login"]]})
            assert r.json()["not_found"] == [a_kid["login"]]
            assert [n["title"] for n in (await c.get("/teacher/notes", headers=b_teacher)).json()] == ["Beta notes"]

            # Share links only work inside the teacher's institute
            token = (await c.post(f"/teacher/tests/{test_id}/share", headers=a_teach)).json()["share_token"]
            b_kid_auth, _ = await _login(c, b_kid["login"], (await c.post(
                f"/org/users/{b_kid['id']}/reset-password", headers=b_admin)).json()["password"])
            assert (await c.post(f"/tests/join/{token}", headers=b_kid_auth)).status_code == 404

            # ── Marking: another institute's teacher/admin can't open a sitting ─
            async with SessionLocal() as db:
                asg = (await db.execute(TestAssignment.__table__.select().where(
                    TestAssignment.test_id == test_id))).first()
                at = TestAttempt(assignment_id=asg.id, test_id=test_id, student_id=a_kid["id"],
                                 answers=["an ion is charged"], status="awaiting_marking")
                db.add(at)
                await db.commit()
                attempt_id = at.id
            assert (await c.get(f"/marking/{attempt_id}", headers=b_teacher)).status_code == 403
            assert (await c.get(f"/marking/{attempt_id}", headers=b_admin)).status_code == 403
            assert (await c.get(f"/marking/{attempt_id}", headers=a_admin)).status_code == 200   # own institute
            assert [q["attempt_id"] for q in (await c.get("/marking/queue", headers=a_admin)).json()] == [attempt_id]
            assert (await c.get("/marking/queue", headers=b_admin)).json() == []
            assert [t["title"] for t in (await c.get("/org/tests", headers=a_admin)).json()] == ["Alpha mock"]
            assert (await c.get("/org/tests", headers=b_admin)).json() == []

            # ── Shared library: only the courses the institute has ────────────
            from services import courses as course_svc
            async with SessionLocal() as db:
                kid = await db.get(User, a_kid["id"])
                assert await course_svc.live_courses(kid, db) == {"igcse-chemistry"}
                bkid = await db.get(User, b_kid["id"])
                assert await course_svc.live_courses(bkid, db) == set()

            # ── Leaderboard is Notenix's own students only ───────────────────
            names = [r["name"] for r in (await c.get("/leaderboard/global")).json()]
            assert "Sam Student" not in names and "Bea Kid" not in names

            # ── Super-admin sees every institute ─────────────────────────────
            # Money Beyond Tutors' people pay on Notenix counts as Notenix revenue from Beyond Tutors
            from models import Payment, Referral
            from datetime import datetime as _dt
            async with SessionLocal() as db:
                from sqlalchemy import select as _sel
                bt_kid_id = (await db.execute(_sel(User.id).where(User.email == "bt.kid@beyondtutors.com"))).scalar()
                db.add(Payment(user_id=bt_kid_id, purpose="course", reference="T1", amount=149, currency="GBP",
                               status="confirmed", reviewed_at=_dt.utcnow()))
                db.add(Payment(user_id=bt_kid_id, purpose="course", reference="T2", amount=99, currency="GBP",
                               status="claimed"))   # not confirmed yet: not counted
                db.add(Referral(parent_name="P", student_name="S", whatsapp="1", pack="p", price=1499,
                                status="paid", paid_at=_dt.utcnow()))   # board pass: Notenix's own
                direct = User(email="riya.parent@example.com", full_name="Riya (direct)", role="student",
                              password_hash="!", org_id=1)   # signed up on notenix.com, not a BT student
                db.add(direct)
                await db.flush()
                db.add(Payment(user_id=direct.id, purpose="course", reference="T3", amount=109, currency="GBP",
                               status="confirmed", reviewed_at=_dt.utcnow()))   # TMUA mock series
                await db.commit()
            s = (await c.get("/platform/summary", headers=owner)).json()
            # rows: Notenix (direct), Beyond Tutors, Alpha, Beta
            assert s["institutes"] == 4 and s["paying_institutes"] == 3
            assert s["monthly_revenue"] == {"USD": 79.0, "GBP": 258.0, "INR": 1499.0}
            assert s["students"] == 5 and s["awaiting_marking"] == 1
            listed = (await c.get("/platform/orgs", headers=owner)).json()
            assert [r["slug"] for r in listed[:2]] == ["notenix", "beyond-tutors"]
            assert listed[0]["is_virtual"] and listed[0]["collected_30d"] == {"GBP": 109.0, "INR": 1499.0}
            assert listed[0]["students"] == 1
            assert listed[1]["collected_30d"] == {"GBP": 149.0} and listed[1]["students"] == 1
            orgs = {o["slug"]: o for o in listed}
            assert orgs["alpha"]["students"] == 2 and orgs["alpha"]["tests"] == 1
            # …and can open any institute's console
            assert len((await c.get(f"/org/users?org_id={orgs['beta']['id']}", headers=owner)).json()) == 3
            # an institute admin can't use org_id to look at another institute
            ids = {u["login"] for u in (await c.get(f"/org/users?org_id={orgs['beta']['id']}", headers=a_admin)).json()}
            assert not any("beta" in i for i in ids)

            # Super-admin pauses an institute: its people are signed out and can't sign in
            sam, _ = await _login(c, a_kid["login"], a_kid_pw)
            r = await c.put(f"/platform/orgs/{orgs['alpha']['id']}", headers=owner, json={"is_active": False})
            assert r.status_code == 200
            assert (await c.get("/auth/me", headers=sam)).status_code == 403
            assert (await c.post("/auth/login", data={"username": a_kid["login"], "password": a_kid_pw})).status_code == 403
            await c.put(f"/platform/orgs/{orgs['alpha']['id']}", headers=owner, json={"is_active": True})
            assert (await c.put("/platform/orgs/1", headers=owner, json={"is_active": False})).status_code == 400

            # ── Deleting an institute removes it and everything in it, nothing else ─
            beta_id = orgs["beta"]["id"]
            assert (await c.delete("/platform/orgs/1?confirm=beyond-tutors", headers=owner)).status_code == 400
            assert (await c.delete(f"/platform/orgs/{beta_id}?confirm=beta", headers=boss)).status_code == 403
            assert (await c.delete(f"/platform/orgs/{beta_id}?confirm=wrong", headers=owner)).status_code == 400
            r = await c.delete(f"/platform/orgs/{beta_id}?confirm=beta", headers=owner)
            assert r.status_code == 200, r.text
            assert r.json()["people"] == 3
            assert (await c.post("/auth/login", data={"username": b_kid["login"], "password": "x"})).status_code == 401
            assert "beta" not in {o["slug"] for o in (await c.get("/platform/orgs", headers=owner)).json()}
            # Alpha and Beyond Tutors untouched
            assert len((await c.get("/org/users", headers=a_admin)).json()) == 5
            assert "bt.kid@beyondtutors.com" in {u["email"] for u in (await c.get("/admin/users", headers=boss)).json()}
            # no row anywhere still points at a deleted person or test (foreign keys intact)
            from database import Base, engine
            from sqlalchemy import text as _t
            async with engine.connect() as conn:
                for table in Base.metadata.sorted_tables:
                    for fk in table.foreign_keys:
                        tgt = fk.column.table.name
                        col = fk.parent.name
                        n = (await conn.execute(_t(
                            f"SELECT COUNT(*) FROM {table.name} WHERE {col} IS NOT NULL AND {col} NOT IN (SELECT id FROM {tgt})"
                        ))).scalar()
                        assert n == 0, f"{table.name}.{col} has {n} dangling row(s)"

    run(scenario())


def test_email_branding():
    from services import mail_template as T
    org = Organisation(slug="alpha", name="Alpha Academy", login_domain="alpha.notenix.com",
                       logo=None, brand_color="#0A7F5A", support_email="help@alpha.example")
    T.use_brand(org)
    html = T.layout(preheader="p", heading="New test", body="b")
    assert "Alpha Academy" in html and "help@alpha.example" in html and "powered by" in html
    assert "a unit of Beyond Groups" not in html
    assert T.sender_name() == "Alpha Academy via Notenix"
    T.use_brand(None)
    html = T.layout(preheader="p", heading="New test", body="b")
    assert "Alpha Academy" not in html and "Beyond Groups" in html


def test_institute_logins_are_not_inboxes():
    from services.email import is_mailbox
    assert not is_mailbox("sam@alpha.notenix.com")
    assert is_mailbox("mum@example.com")
