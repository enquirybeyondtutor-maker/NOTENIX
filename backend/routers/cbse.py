"""Board prep: the student side of the CBSE Board Pass (services/cbse.py).

A pass holder sees their CBSE subjects, the official sample papers and marking schemes for each,
and can send up to MARKED_PER_COURSE papers per subject to a tutor for marking. A marked paper
reuses the request-a-test "mark my paper" flow: a one-question written test lands in the
marking queue and the student uploads photos of their answers.
"""
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import User, TestRequest
from security import get_current_user
from services import cbse
from services import courses as course_svc
from services.email import send_assignment_email
from routers.requests import PaperIn, _start_marked_paper

router = APIRouter(prefix="/cbse", tags=["cbse"])


async def _my_courses(user: User, db: AsyncSession) -> list:
    now = datetime.utcnow()
    return [e for e in await course_svc.enrolments(user.id, db)
            if e.course in cbse.COURSES and (e.until is None or e.until > now)]


async def _used(user: User, course: str, db: AsyncSession) -> int:
    return (await db.execute(select(func.count(TestRequest.id)).where(
        TestRequest.student_id == user.id, TestRequest.exam == "CBSE", TestRequest.subject == course,
        TestRequest.status != "cancelled"))).scalar() or 0


@router.get("/hub")
async def hub(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = await _my_courses(user, db)
    out = []
    for e in rows:
        used = await _used(user, e.course, db)
        reqs = (await db.execute(select(TestRequest).where(
            TestRequest.student_id == user.id, TestRequest.exam == "CBSE", TestRequest.subject == e.course,
            TestRequest.status != "cancelled").order_by(TestRequest.created_at.desc()))).scalars().all()
        out.append({
            "course": e.course, "name": cbse.COURSES[e.course],
            "until": e.until.isoformat() if e.until else None,
            "marked_total": cbse.MARKED_PER_COURSE, "marked_used": used,
            "marked_left": max(0, cbse.MARKED_PER_COURSE - used),
            "papers": cbse.PAPERS.get(e.course, []),
            "sent": [{"details": r.details, "status": r.status, "assignment_id": r.assignment_id,
                      "created_at": r.created_at.isoformat() if r.created_at else None} for r in reqs],
        })
    return {"courses": out, "board_start": cbse.BOARD_START.isoformat()}


class MarkIn(BaseModel):
    course: str
    paper: str   # a paper id from cbse.PAPERS


@router.post("/mark")
async def mark(data: MarkIn, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Send an official paper for tutor marking: opens its upload page straight away."""
    if data.course not in {e.course for e in await _my_courses(user, db)}:
        raise HTTPException(403, "This subject isn't part of your Board Pass.")
    paper = next((p for p in cbse.PAPERS.get(data.course, []) if p["id"] == data.paper), None)
    if not paper:
        raise HTTPException(404, "Paper not found.")
    if await _used(user, data.course, db) >= cbse.MARKED_PER_COURSE:
        raise HTTPException(400, f"You've used all {cbse.MARKED_PER_COURSE} tutor-marked papers for "
                                 f"{cbse.COURSES[data.course]}.")
    name = cbse.COURSES[data.course]
    p = PaperIn(name=paper["name"], series=paper["series"], course=name, qp=paper["qp"], ms=paper["ms"])
    req = TestRequest(student_id=user.id, exam="CBSE", subject=data.course, status="open", price=0, currency="INR",
                      details=f"Mark my past paper: {name} · {paper['series']} · {paper['name']}")
    db.add(req)
    await db.flush()
    test = await _start_marked_paper(db, req, user, p)
    test.subject = name.replace("CBSE ", "")[:60]   # "Class 12 Physics", not the course key
    await db.commit()
    await db.refresh(test)
    try:
        await send_assignment_email(user, test.title, test.subject, "The Notenix team", None)
    except Exception as ex:   # the upload page works without the email
        print(f"[cbse] marked-paper email failed: {ex}")
    return {"assignment_id": req.assignment_id}
