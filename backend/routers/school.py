"""Notenix for Schools: classes, year groups, handing a test to a whole class, and class results.

A school is an institute (Organisation) with kind = "school". Everything an institute has still
applies (its own login IDs, branding, seats, the /institute console). This adds:

/school/overview                       school admin: classes, people and results by year group
/school/classes                        admin: every class; teacher: the classes they teach
/school/classes (POST), /{id} (PUT)    admin: create, rename, archive
/school/classes/{id}/members (PUT)     admin, or a teacher of the class (students only)
/school/classes/{id}                   admin or a teacher of the class: roster, work set, topics
/school/classes/{id}/assign (POST)     admin or a teacher of the class: one test to every student
/school/import (POST)                  admin: CSV of people straight into their classes

Hidden while SCHOOLS_ENABLED is off: every route answers 404, as if it did not exist.
A school only ever sees its own classes and people; a Notenix super-admin may pass ?org_id=.
"""
import csv
import io
import re
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from database import get_db
from models import Organisation, User, Test, TestAssignment, TestAttempt, SchoolClass, ClassMember, HOME_ORG_ID
from routers.org import NewUserIn, _create_user, _user_row, _iso, MAX_BULK
from security import require_teacher, is_org_admin, is_super_admin, org_id_of, may_manage
from services import orgs as svc

router = APIRouter(prefix="/school", tags=["schools"])


# ── Schemas ──────────────────────────────────────────────────────────────────

class ClassIn(BaseModel):
    name: str
    year_group: str | None = None
    subject: str | None = None
    teacher_ids: list[int] = []


class ClassUpdateIn(BaseModel):
    name: str | None = None
    year_group: str | None = None
    subject: str | None = None
    is_archived: bool | None = None


class MembersIn(BaseModel):
    add: list[int] = []
    remove: list[int] = []


class AssignIn(BaseModel):
    test_id: int
    due_at: datetime | None = None


class ImportIn(BaseModel):
    csv: str   # full_name,role,year_group,class,subject,parent_email (only full_name required)


@router.get("/public")
async def public_status():
    """For the schools.notenix.com front page: live, or "coming soon". Needs no sign-in."""
    return {"enabled": bool(settings.schools_enabled)}


# ── Access ───────────────────────────────────────────────────────────────────

async def _school(user: User, db: AsyncSession, org_id: int | None) -> Organisation:
    """The school this call acts on. 404 (never 403) when schools are off or this isn't a school,
    so the feature can't be discovered before it launches."""
    if not settings.schools_enabled:
        raise HTTPException(404, "Not Found")
    if org_id is not None and is_super_admin(user):
        org = await db.get(Organisation, org_id)
    else:
        org = await db.get(Organisation, org_id_of(user))
    if not org or org.id == HOME_ORG_ID or not svc.is_school(org) or not org.is_active:
        raise HTTPException(404, "Not Found")
    return org


def _is_school_admin(user: User, org: Organisation) -> bool:
    if is_super_admin(user):
        return True
    return (user.role or "student") == "admin" and org_id_of(user) == org.id and is_org_admin(user)


def _need_admin(user: User, org: Organisation) -> None:
    if not _is_school_admin(user, org):
        raise HTTPException(403, "Only the school's admins can do this.")


async def _class(org: Organisation, class_id: int, db: AsyncSession) -> SchoolClass:
    k = await db.get(SchoolClass, class_id)
    if not k or k.org_id != org.id:
        raise HTTPException(404, "Class not found")
    return k


async def _teaches(user: User, k: SchoolClass, db: AsyncSession) -> bool:
    return (await db.execute(select(ClassMember.id).where(
        ClassMember.class_id == k.id, ClassMember.user_id == user.id, ClassMember.role == "teacher"))).first() is not None


async def _may_open(user: User, org: Organisation, k: SchoolClass, db: AsyncSession) -> None:
    if not (_is_school_admin(user, org) or await _teaches(user, k, db)):
        raise HTTPException(404, "Class not found")


def _natural(v: str | None) -> list:
    """Sort key so "Year 9" comes before "Year 10"; no year group goes last."""
    if not v:
        return [(2, "")]
    return [(0, int(t), "") if t.isdigit() else (1, 0, t.lower()) for t in re.split(r"(\d+)", v) if t]


def _text(v: str | None, n: int) -> str | None:
    v = (v or "").strip()[:n]
    return v or None


# ── Rows ─────────────────────────────────────────────────────────────────────

async def _members(class_ids: list[int], db: AsyncSession) -> dict[int, list[tuple[ClassMember, User]]]:
    out: dict[int, list] = {i: [] for i in class_ids}
    if not class_ids:
        return out
    rows = (await db.execute(select(ClassMember, User).join(User, User.id == ClassMember.user_id)
                             .where(ClassMember.class_id.in_(class_ids)).order_by(User.full_name))).all()
    for m, u in rows:
        out[m.class_id].append((m, u))
    return out


def _class_row(k: SchoolClass, members: list[tuple[ClassMember, User]]) -> dict:
    return {
        "id": k.id, "name": k.name, "year_group": k.year_group, "subject": k.subject,
        "is_archived": bool(k.is_archived), "created_at": _iso(k.created_at),
        "teachers": [{"id": u.id, "full_name": u.full_name} for m, u in members if m.role == "teacher"],
        "students": sum(1 for m, u in members if m.role == "student" and u.is_active),
    }


def _counted(q):
    """Attempts that count towards results: marked, and not set aside by a teacher."""
    return q.where(TestAttempt.status == "graded", TestAttempt.excluded_from_analysis == False)  # noqa: E712


# ── Classes ──────────────────────────────────────────────────────────────────

@router.get("/classes")
async def list_classes(include_archived: bool = False, user: User = Depends(require_teacher),
                       db: AsyncSession = Depends(get_db), org_id: int | None = None):
    org = await _school(user, db, org_id)
    q = select(SchoolClass).where(SchoolClass.org_id == org.id)
    if not include_archived:
        q = q.where(SchoolClass.is_archived == False)  # noqa: E712
    if not _is_school_admin(user, org):
        q = q.where(SchoolClass.id.in_(select(ClassMember.class_id).where(
            ClassMember.user_id == user.id, ClassMember.role == "teacher")))
    classes = sorted((await db.execute(q)).scalars().all(), key=lambda k: (_natural(k.year_group), _natural(k.name)))
    members = await _members([k.id for k in classes], db)
    return {"is_admin": _is_school_admin(user, org), "school": org.name,
            "classes": [_class_row(k, members[k.id]) for k in classes]}


async def _add_members(org: Organisation, k: SchoolClass, user_ids: list[int], db: AsyncSession,
                       students_only: bool = False) -> int:
    if not user_ids:
        return 0
    people = (await db.execute(select(User).where(User.id.in_(user_ids), User.org_id == org.id))).scalars().all()
    if len(people) != len(set(user_ids)):
        raise HTTPException(404, "Some of those people aren't in this school.")
    have = set((await db.execute(select(ClassMember.user_id).where(ClassMember.class_id == k.id))).scalars().all())
    added = 0
    for u in people:
        role = "student" if (u.role or "student") == "student" else "teacher"
        if students_only and role != "student":
            raise HTTPException(403, "Only the school's admins can change a class's teachers.")
        if u.id not in have:
            db.add(ClassMember(class_id=k.id, user_id=u.id, role=role))
            have.add(u.id)
            added += 1
    return added


@router.post("/classes")
async def create_class(data: ClassIn, user: User = Depends(require_teacher), db: AsyncSession = Depends(get_db),
                       org_id: int | None = None):
    org = await _school(user, db, org_id)
    _need_admin(user, org)
    name = _text(data.name, 80)
    if not name or len(name) < 2:
        raise HTTPException(400, "Please give the class a name, e.g. 10B Physics.")
    if (await db.execute(select(SchoolClass.id).where(SchoolClass.org_id == org.id, SchoolClass.name == name,
                                                      SchoolClass.is_archived == False))).first():  # noqa: E712
        raise HTTPException(400, f"There is already a class called {name}.")
    k = SchoolClass(org_id=org.id, name=name, year_group=_text(data.year_group, 30), subject=_text(data.subject, 80))
    db.add(k)
    await db.flush()
    teachers = (await db.execute(select(User.id).where(User.id.in_(data.teacher_ids or [0]), User.org_id == org.id,
                                                       User.role.in_(("teacher", "admin"))))).scalars().all()
    if len(teachers) != len(set(data.teacher_ids)):
        raise HTTPException(400, "Teachers must be teachers or admins of this school.")
    await _add_members(org, k, list(teachers), db)
    await db.commit()
    return _class_row(k, (await _members([k.id], db))[k.id])


@router.put("/classes/{class_id}")
async def update_class(class_id: int, data: ClassUpdateIn, user: User = Depends(require_teacher),
                       db: AsyncSession = Depends(get_db), org_id: int | None = None):
    org = await _school(user, db, org_id)
    _need_admin(user, org)
    k = await _class(org, class_id, db)
    if data.name is not None:
        name = _text(data.name, 80)
        if not name or len(name) < 2:
            raise HTTPException(400, "Please give the class a name.")
        k.name = name
    if data.year_group is not None:
        k.year_group = _text(data.year_group, 30)
    if data.subject is not None:
        k.subject = _text(data.subject, 80)
    if data.is_archived is not None:
        k.is_archived = data.is_archived
    await db.commit()
    return _class_row(k, (await _members([k.id], db))[k.id])


@router.put("/classes/{class_id}/members")
async def set_members(class_id: int, data: MembersIn, user: User = Depends(require_teacher),
                      db: AsyncSession = Depends(get_db), org_id: int | None = None):
    """Admins change anyone; a class's own teacher may add or remove its students only."""
    org = await _school(user, db, org_id)
    k = await _class(org, class_id, db)
    await _may_open(user, org, k, db)
    admin = _is_school_admin(user, org)
    added = await _add_members(org, k, data.add, db, students_only=not admin)
    removed = 0
    if data.remove:
        rows = (await db.execute(select(ClassMember).where(
            ClassMember.class_id == k.id, ClassMember.user_id.in_(data.remove)))).scalars().all()
        for m in rows:
            if m.role == "teacher" and not admin:
                raise HTTPException(403, "Only the school's admins can change a class's teachers.")
            await db.delete(m)
            removed += 1
    await db.commit()
    return {"added": added, "removed": removed, **_class_row(k, (await _members([k.id], db))[k.id])}


@router.get("/classes/{class_id}")
async def class_detail(class_id: int, user: User = Depends(require_teacher), db: AsyncSession = Depends(get_db),
                       org_id: int | None = None):
    """Everything a teacher needs about one class: who is in it, how each student is doing on the
    work set to the class, each piece of work's completion, and the class's weakest topics."""
    org = await _school(user, db, org_id)
    k = await _class(org, class_id, db)
    await _may_open(user, org, k, db)
    members = (await _members([k.id], db))[k.id]
    students = [u for m, u in members if m.role == "student"]
    sids = [u.id for u in students] or [0]

    # Work set to this class = assignments carrying its name for its students.
    assigned = (await db.execute(select(TestAssignment.student_id, func.count()).where(
        TestAssignment.student_id.in_(sids), TestAssignment.class_label == k.name)
        .group_by(TestAssignment.student_id))).all()
    per_student = (await db.execute(_counted(
        select(TestAttempt.student_id, func.count(), func.avg(TestAttempt.score))
        .join(TestAssignment, TestAssignment.id == TestAttempt.assignment_id)
        .where(TestAssignment.student_id.in_(sids), TestAssignment.class_label == k.name))
        .group_by(TestAttempt.student_id))).all()
    n_set = dict(assigned)
    done = {sid: (n, avg) for sid, n, avg in per_student}

    work = (await db.execute(
        select(Test.id, Test.title, Test.topic, Test.subject, func.min(TestAssignment.due_at),
               func.count(TestAssignment.id), func.min(TestAssignment.created_at))
        .join(TestAssignment, TestAssignment.test_id == Test.id)
        .where(TestAssignment.student_id.in_(sids), TestAssignment.class_label == k.name)
        .group_by(Test.id, Test.title, Test.topic, Test.subject))).all()
    results = dict(((tid, (n, avg)) for tid, n, avg in (await db.execute(_counted(
        select(TestAttempt.test_id, func.count(), func.avg(TestAttempt.score))
        .join(TestAssignment, TestAssignment.id == TestAttempt.assignment_id)
        .where(TestAssignment.student_id.in_(sids), TestAssignment.class_label == k.name))
        .group_by(TestAttempt.test_id))).all()))

    topics: dict[str, list[float]] = {}
    work_rows = []
    for tid, title, topic, subject, due, n, created in work:
        c, avg = results.get(tid, (0, None))
        work_rows.append({"test_id": tid, "title": title, "topic": topic, "subject": subject, "due_at": _iso(due),
                          "set_at": _iso(created), "assigned": n, "completed": c,
                          "avg_score": round(avg, 1) if avg is not None else None})
        if avg is not None and topic:
            topics.setdefault(topic, []).append(avg)
    work_rows.sort(key=lambda w: w["set_at"] or "", reverse=True)
    topic_rows = sorted(({"topic": t, "avg_score": round(sum(v) / len(v), 1), "tests": len(v)}
                         for t, v in topics.items()), key=lambda r: r["avg_score"])

    roster = []
    for u in students:
        c, avg = done.get(u.id, (0, None))
        roster.append({**_user_row(u), "assigned": n_set.get(u.id, 0), "completed": c,
                       "avg_score": round(avg, 1) if avg is not None else None})
    return {**_class_row(k, members), "is_admin": _is_school_admin(user, org), "roster": roster,
            "work": work_rows, "weakest_topics": topic_rows[:5]}


@router.post("/classes/{class_id}/assign")
async def assign_to_class(class_id: int, data: AssignIn, user: User = Depends(require_teacher),
                          db: AsyncSession = Depends(get_db), org_id: int | None = None):
    """Give one test to every active student in the class. Students who already have it keep theirs."""
    org = await _school(user, db, org_id)
    k = await _class(org, class_id, db)
    await _may_open(user, org, k, db)
    if k.is_archived:
        raise HTTPException(400, "This class is archived.")
    test = await db.get(Test, data.test_id)
    if not test or test.is_archived or not (test.is_library or await may_manage(user, test.owner_id, db)):
        raise HTTPException(404, "Test not found")
    students = [u for m, u in (await _members([k.id], db))[k.id] if m.role == "student" and u.is_active]
    if not students:
        raise HTTPException(400, "This class has no students yet.")
    have = set((await db.execute(select(TestAssignment.student_id).where(
        TestAssignment.test_id == test.id, TestAssignment.student_id.in_([u.id for u in students])))).scalars().all())
    created = 0
    for u in students:
        if u.id in have:
            continue
        db.add(TestAssignment(test_id=test.id, student_id=u.id, assigned_by=user.id,
                              class_label=k.name, due_at=data.due_at))
        created += 1
    await db.commit()
    return {"assigned": created, "already_had_it": len(students) - created, "class": k.name, "test": test.title}


# ── School-wide ──────────────────────────────────────────────────────────────

@router.get("/people")
async def people(user: User = Depends(require_teacher), db: AsyncSession = Depends(get_db),
                 org_id: int | None = None):
    """The school's active people with their classes, for picking who goes in a class."""
    org = await _school(user, db, org_id)
    users = (await db.execute(select(User).where(User.org_id == org.id, User.is_active == True)  # noqa: E712
                              .order_by(User.role, User.full_name))).scalars().all()
    rows = (await db.execute(select(ClassMember.user_id, SchoolClass.name).join(
        SchoolClass, SchoolClass.id == ClassMember.class_id).where(
        SchoolClass.org_id == org.id, SchoolClass.is_archived == False))).all()  # noqa: E712
    classes: dict[int, list[str]] = {}
    for uid, name in rows:
        classes.setdefault(uid, []).append(name)
    return [{"id": u.id, "full_name": u.full_name, "login": u.email, "role": u.role or "student",
             "classes": sorted(classes.get(u.id, []))} for u in users]


@router.get("/overview")
async def overview(user: User = Depends(require_teacher), db: AsyncSession = Depends(get_db),
                   org_id: int | None = None):
    """Admin's picture of the school: people, classes, and results by year group."""
    org = await _school(user, db, org_id)
    _need_admin(user, org)
    classes = (await db.execute(select(SchoolClass).where(SchoolClass.org_id == org.id,
                                                          SchoolClass.is_archived == False))).scalars().all()  # noqa: E712
    members = await _members([k.id for k in classes], db)
    people = dict((await db.execute(select(User.role, func.count()).where(
        User.org_id == org.id, User.is_active == True).group_by(User.role))).all())  # noqa: E712
    in_class = {u.id for k in classes for m, u in members[k.id] if m.role == "student"}

    years: dict[str, dict] = {}
    for k in classes:
        y = years.setdefault(k.year_group or "No year group", {"classes": 0, "students": set(), "labels": set()})
        y["classes"] += 1
        y["labels"].add(k.name)
        y["students"] |= {u.id for m, u in members[k.id] if m.role == "student" and u.is_active}
    year_rows = []
    for name, y in sorted(years.items(), key=lambda kv: _natural(None if kv[0] == "No year group" else kv[0])):
        sids = list(y["students"]) or [0]
        set_n = (await db.execute(select(func.count()).select_from(TestAssignment).where(
            TestAssignment.student_id.in_(sids), TestAssignment.class_label.in_(y["labels"])))).scalar() or 0
        done_n, avg = (await db.execute(_counted(
            select(func.count(), func.avg(TestAttempt.score))
            .join(TestAssignment, TestAssignment.id == TestAttempt.assignment_id)
            .where(TestAssignment.student_id.in_(sids), TestAssignment.class_label.in_(y["labels"]))))).one()
        year_rows.append({"year_group": name, "classes": y["classes"], "students": len(y["students"]),
                          "work_set": set_n, "completed": done_n or 0,
                          "completion": round(100 * (done_n or 0) / set_n) if set_n else None,
                          "avg_score": round(avg, 1) if avg is not None else None})
    return {"school": org.name, "students": people.get("student", 0), "teachers": people.get("teacher", 0),
            "admins": people.get("admin", 0), "classes": len(classes),
            "students_without_class": max(people.get("student", 0) - len(in_class), 0),
            "year_groups": year_rows}


@router.post("/import")
async def import_people(data: ImportIn, user: User = Depends(require_teacher), db: AsyncSession = Depends(get_db),
                        org_id: int | None = None):
    """Create accounts from a CSV and put each person in their class (made if it doesn't exist).
    Columns: full_name (required), role, year_group, class, subject, parent_email. Rows that fail
    are reported and skipped; the rest are kept. Passwords are shown once, in the reply."""
    org = await _school(user, db, org_id)
    _need_admin(user, org)
    reader = csv.DictReader(io.StringIO((data.csv or "").lstrip("﻿")))
    if not reader.fieldnames or "full_name" not in [(h or "").strip().lower() for h in reader.fieldnames]:
        raise HTTPException(400, "The first row must be the headings, starting with full_name "
                                 "(then any of: role, year_group, class, subject, parent_email).")
    # (line in the file, row): line numbers stay true to the file even when blank rows are skipped
    rows = [(n, {(k or "").strip().lower(): (v or "").strip() for k, v in r.items()})
            for n, r in enumerate(reader, start=2)]
    rows = [(n, r) for n, r in rows if any(r.values())]
    if not rows:
        raise HTTPException(400, "No people found under the headings.")
    if len(rows) > MAX_BULK:
        raise HTTPException(400, f"Please upload at most {MAX_BULK} people at a time.")
    seats = [await svc.seats_left(org, db)]
    by_name = {k.name.lower(): k for k in (await db.execute(select(SchoolClass).where(
        SchoolClass.org_id == org.id, SchoolClass.is_archived == False))).scalars().all()}  # noqa: E712
    created, errors, new_classes = [], [], []
    for i, r in rows:   # row 1 is the headings
        cname = _text(r.get("class"), 80)
        made = None
        try:
            async with db.begin_nested():
                u, pw = await _create_user(org, NewUserIn(
                    full_name=r.get("full_name", ""), role=r.get("role") or "student",
                    parent_email=r.get("parent_email") or None), db, seats)
                if cname:
                    k = by_name.get(cname.lower())
                    if not k:
                        k = made = SchoolClass(org_id=org.id, name=cname, year_group=_text(r.get("year_group"), 30),
                                               subject=_text(r.get("subject"), 80))
                        db.add(k)
                        await db.flush()
                    db.add(ClassMember(class_id=k.id, user_id=u.id,
                                       role="student" if u.role == "student" else "teacher"))
                    await db.flush()
            if made:
                by_name[cname.lower()] = made
                new_classes.append(cname)
            created.append({**_user_row(u), "password": pw, "class": cname})
        except (ValueError, HTTPException) as e:
            errors.append({"row": i, "full_name": r.get("full_name", ""), "error": getattr(e, "detail", None) or str(e)})
    await db.commit()
    return {"created": created, "errors": errors, "new_classes": new_classes}
