"""Notenix for Schools: hidden while switched off; classes, whole-class assigning, results and CSV
import work; two schools never see each other; teachers only open their own classes.

Run from backend/:  python -m pytest tests/test_schools.py -q
Uses a throwaway SQLite database; never touches the real one.
"""
import asyncio
import os
import sys
import tempfile
from pathlib import Path

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{Path(_tmp, 'schools.db').as_posix()}"
os.environ["SECRET_KEY"] = "test-secret"
os.environ["ADMIN_EMAILS"] = ""
os.environ["SUPER_ADMIN_EMAILS"] = "owner@notenix.com"
for k in ("RESEND_API_KEY", "BREVO_API_KEY", "SMTP_PASSWORD", "ANTHROPIC_API_KEY"):
    os.environ[k] = ""
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx  # noqa: E402

from config import settings  # noqa: E402
from database import init_db, SessionLocal  # noqa: E402
from main import app  # noqa: E402
from models import User, Test, TestAttempt, TestAssignment  # noqa: E402
from security import hash_password  # noqa: E402

Q = [{"question": "2+2?", "options": ["3", "4"], "answer": "4"}]


def client():
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t")


async def _login(c, login, password="pass-12345"):
    r = await c.post("/auth/login", data={"username": login, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}, r.json()["user"]


def test_schools():
    async def scenario():
        await init_db()
        async with SessionLocal() as db:
            db.add(User(email="owner@notenix.com", full_name="Owner", role="admin", org_id=1,
                        password_hash=hash_password("pass-12345"), is_verified=True, is_active=True))
            await db.commit()
        async with client() as c:
            owner, _ = await _login(c, "owner@notenix.com")

            # ── Switched off: no school can be made, /school doesn't exist ────
            settings.schools_enabled = False
            r = await c.post("/platform/orgs", headers=owner, json={
                "name": "Hill School", "slug": "hill", "kind": "school", "admin_name": "Hana Head"})
            assert r.status_code == 400 and "not switched on" in r.text
            assert (await c.get("/school/classes", headers=owner)).status_code == 404

            # ── Switched on ──────────────────────────────────────────────────
            settings.schools_enabled = True
            r = await c.post("/platform/orgs", headers=owner, json={
                "name": "Hill School", "slug": "hill", "kind": "school", "admin_name": "Hana Head"})
            assert r.status_code == 200, r.text
            hill = r.json()
            assert hill["org"]["kind"] == "school" and hill["org"]["is_school"]
            r = await c.post("/platform/orgs", headers=owner, json={
                "name": "Dale School", "slug": "dale", "kind": "school", "admin_name": "Dev Dale"})
            dale = r.json()
            r = await c.post("/platform/orgs", headers=owner, json={
                "name": "Plain Tutors", "slug": "plain", "admin_name": "Pat Plain"})
            plain = r.json()

            head, me = await _login(c, hill["admin"]["login"], hill["password"])
            assert me["org"]["is_school"] is True
            dev, _ = await _login(c, dale["admin"]["login"], dale["password"])
            pat, me = await _login(c, plain["admin"]["login"], plain["password"])
            assert me["org"]["is_school"] is False
            assert (await c.get("/school/classes", headers=pat)).status_code == 404   # an institute, not a school

            # ── CSV import puts people straight into classes ─────────────────
            r = await c.post("/school/import", headers=head, json={"csv": (
                "﻿full_name,role,year_group,class,subject\n"
                "Tom Teach,teacher,Year 10,10B Physics,Physics\n"
                "Amy One,student,Year 10,10B Physics,Physics\n"
                "Ben Two,student,Year 10,10B Physics,Physics\n"
                "Cat Three,student,Year 9,9A Maths,Maths\n"
                ",,,,\n"
                "X,student,Year 9,9A Maths,Maths\n"
                "Uma Unplaced,student,,,\n")})
            assert r.status_code == 200, r.text
            res = r.json()
            assert [p["full_name"] for p in res["created"]] == ["Tom Teach", "Amy One", "Ben Two", "Cat Three", "Uma Unplaced"]
            assert sorted(res["new_classes"]) == ["10B Physics", "9A Maths"]
            assert len(res["errors"]) == 1 and res["errors"][0]["row"] == 7
            logins = {p["full_name"]: (p["login"], p["password"], p["id"]) for p in res["created"]}

            classes = (await c.get("/school/classes", headers=head)).json()
            assert classes["is_admin"]
            by = {k["name"]: k for k in classes["classes"]}
            physics, maths = by["10B Physics"], by["9A Maths"]
            assert physics["students"] == 2 and [t["full_name"] for t in physics["teachers"]] == ["Tom Teach"]
            assert maths["year_group"] == "Year 9" and maths["teachers"] == []

            # Another school sees none of it
            assert (await c.get("/school/classes", headers=dev)).json()["classes"] == []
            assert (await c.get(f"/school/classes/{physics['id']}", headers=dev)).status_code == 404
            r = await c.put(f"/school/classes/{physics['id']}/members", headers=dev, json={"add": []})
            assert r.status_code == 404
            r = await c.post("/school/classes", headers=dev, json={"name": "Steal", "teacher_ids": [logins["Tom Teach"][2]]})
            assert r.status_code == 400   # a teacher from another school

            # ── Teacher: only their own classes ──────────────────────────────
            tom, me = await _login(c, logins["Tom Teach"][0], logins["Tom Teach"][1])
            mine = (await c.get("/school/classes", headers=tom)).json()
            assert not mine["is_admin"] and [k["name"] for k in mine["classes"]] == ["10B Physics"]
            assert (await c.get(f"/school/classes/{maths['id']}", headers=tom)).status_code == 404
            assert (await c.post("/school/classes", headers=tom, json={"name": "Mine"})).status_code == 403
            assert (await c.get("/school/overview", headers=tom)).status_code == 403
            assert (await c.post("/school/import", headers=tom, json={"csv": "full_name\nA B"})).status_code == 403
            # a teacher may add a student, not a teacher
            r = await c.put(f"/school/classes/{physics['id']}/members", headers=tom,
                            json={"add": [logins["Uma Unplaced"][2]]})
            assert r.status_code == 200 and r.json()["students"] == 3
            hana_id = hill["admin"]["id"]
            assert (await c.put(f"/school/classes/{physics['id']}/members", headers=tom,
                                json={"add": [hana_id]})).status_code == 403
            assert (await c.put(f"/school/classes/{physics['id']}/members", headers=tom,
                                json={"remove": [logins["Tom Teach"][2]]})).status_code == 403
            ppl = (await c.get("/school/people", headers=tom)).json()
            assert {p["full_name"] for p in ppl} >= {"Amy One", "Uma Unplaced", "Hana Head"}
            assert next(p for p in ppl if p["full_name"] == "Uma Unplaced")["classes"] == ["10B Physics"]
            assert all(p["login"].endswith("@hill.notenix.com") for p in ppl)
            # Students can't use any of it
            amy, _ = await _login(c, logins["Amy One"][0], logins["Amy One"][1])
            assert (await c.get("/school/classes", headers=amy)).status_code == 403

            # ── Whole-class assigning ────────────────────────────────────────
            async with SessionLocal() as db:
                t = Test(owner_id=logins["Tom Teach"][2], title="Forces quiz", subject="Physics", topic="Forces",
                         questions=Q, num_questions=1)
                other = Test(owner_id=dale["admin"]["id"], title="Dale test", subject="Maths", topic="X",
                             questions=Q, num_questions=1)
                db.add_all([t, other])
                await db.commit()
                tid, other_id = t.id, other.id
            assert (await c.post(f"/school/classes/{physics['id']}/assign", headers=tom,
                                 json={"test_id": other_id})).status_code == 404   # not his test
            r = await c.post(f"/school/classes/{physics['id']}/assign", headers=tom, json={"test_id": tid})
            assert r.status_code == 200 and r.json()["assigned"] == 3, r.text
            r = await c.post(f"/school/classes/{physics['id']}/assign", headers=tom, json={"test_id": tid})
            assert r.json()["assigned"] == 0 and r.json()["already_had_it"] == 3

            # Amy completes it: results show on the class page
            async with SessionLocal() as db:
                from sqlalchemy import select
                a = (await db.execute(select(TestAssignment).where(
                    TestAssignment.test_id == tid, TestAssignment.student_id == logins["Amy One"][2]))).scalar_one()
                assert a.class_label == "10B Physics"
                a.status = "completed"
                db.add(TestAttempt(assignment_id=a.id, test_id=tid, student_id=a.student_id, score=50.0, status="graded"))
                await db.commit()
            d = (await c.get(f"/school/classes/{physics['id']}", headers=tom)).json()
            assert d["work"][0]["assigned"] == 3 and d["work"][0]["completed"] == 1 and d["work"][0]["avg_score"] == 50.0
            amy_row = next(s for s in d["roster"] if s["full_name"] == "Amy One")
            assert amy_row["assigned"] == 1 and amy_row["completed"] == 1 and amy_row["avg_score"] == 50.0
            assert d["weakest_topics"] == [{"topic": "Forces", "avg_score": 50.0, "tests": 1}]

            # ── Admin overview + archive ─────────────────────────────────────
            o = (await c.get("/school/overview", headers=head)).json()
            assert o["classes"] == 2 and o["students"] == 4 and o["teachers"] == 1
            y10 = next(y for y in o["year_groups"] if y["year_group"] == "Year 10")
            assert y10["students"] == 3 and y10["work_set"] == 3 and y10["completed"] == 1 and y10["completion"] == 33
            assert o["students_without_class"] == 0
            r = await c.put(f"/school/classes/{maths['id']}", headers=head, json={"is_archived": True})
            assert r.json()["is_archived"]
            assert [k["name"] for k in (await c.get("/school/classes", headers=head)).json()["classes"]] == ["10B Physics"]

            # ── CBSE (India) school: Indian defaults ─────────────────────────
            assert (await c.post("/platform/orgs", headers=owner, json={
                "name": "Bad", "slug": "badcur", "kind": "school", "curriculum": "xyz", "admin_name": "A B"})).status_code == 400
            assert (await c.post("/platform/orgs", headers=owner, json={
                "name": "Bad", "slug": "badcur", "curriculum": "cbse", "admin_name": "A B"})).status_code == 400
            r = await c.post("/platform/orgs", headers=owner, json={
                "name": "Lotus Valley Test School", "slug": "lotus-test", "kind": "school", "curriculum": "cbse",
                "admin_name": "Priya Principal"})
            assert r.status_code == 200, r.text
            dps = r.json()["org"]
            assert dps["curriculum"] == "cbse" and dps["country"] == "India"
            assert [c_["key"] for c_ in dps["library_courses"]] == [
                "cbse-maths", "cbse-science", "cbse-physics", "cbse-chemistry", "cbse-biology"]
            priya, me = await _login(c, r.json()["admin"]["login"], r.json()["password"])
            assert me["org"]["curriculum"] == "cbse"
            r = await c.post("/school/import", headers=priya, json={"csv": (
                "full_name,role,year_group,class,subject\n"
                "Ravi Kumar,student,Class 10,10-A Science,Science\n"
                "Anika Sharma,student,Class 9,9-B Maths,Maths\n")})
            assert len(r.json()["created"]) == 2
            got = (await c.get("/school/classes", headers=priya)).json()["classes"]
            assert [k["year_group"] for k in got] == ["Class 9", "Class 10"]   # 9 before 10
            r = await c.put(f"/platform/orgs/{dps['id']}", headers=owner, json={"curriculum": ""})
            assert r.json()["curriculum"] is None

            # Super-admin can open any school
            assert (await c.get("/school/overview", headers=owner, params={"org_id": hill["org"]["id"]})).status_code == 200

            # Switching off again hides everything, including for existing schools
            settings.schools_enabled = False
            assert (await c.get("/school/classes", headers=head)).status_code == 404
            r = await c.get("/auth/me", headers=head)
            assert r.json()["org"]["is_school"] is False
            settings.schools_enabled = True

    asyncio.run(scenario())
