"""Student endpoints: view assigned tests, sit them, submit, see results."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import datetime, timedelta

from database import get_db
from models import User, Test, TestAssignment, TestAttempt
from security import get_current_user, ai_marks_for, same_org
from services.grading import grade_mcq, grade_written, estimate_grade, _pending_written_results
from config import settings
from services.answer_pdf import pdf_to_answer_pages
from services import unlock as unlock_svc

router = APIRouter(prefix="/tests", tags=["student-tests"])


class SubmitIn(BaseModel):
    answers: list
    # written only: per-question list of uploaded answer photos (compressed JPEG data URIs)
    answer_images: list[list[str]] | None = None
    time_taken_seconds: int | None = None
    # seconds spent on each question (aligned to question order)
    question_times: list[int] | None = None
    # integrity signals gathered client-side during the sitting
    focus_lost_count: int = 0
    time_away_seconds: int = 0
    paste_attempts: int = 0
    copy_attempts: int = 0
    fullscreen_exits: int = 0
    burst_flags: int = 0


class DraftIn(BaseModel):
    answers: list


# Cap embedded answer photos so they don't bloat the attempts row.
_MAX_ANSWER_IMAGES_PER_Q = 4
_MAX_ANSWER_IMAGE_CHARS = 1_600_000        # ~1.2 MB per photo (base64)
_MAX_ANSWER_IMAGES_TOTAL_CHARS = 18_000_000  # whole submission


def _sanitize_answer_images(answer_images, n_questions: int, caps: list[int] | None = None) -> list[list[str]]:
    """Validate/trim uploaded answer photos: keep only data-URI images, cap count per
    question and total payload. Returns a per-question list aligned to the questions."""
    out: list[list[str]] = [[] for _ in range(n_questions)]
    if not answer_images:
        return out
    total = 0
    for i in range(min(len(answer_images), n_questions)):
        imgs = answer_images[i] or []
        kept: list[str] = []
        for img in imgs[:(caps[i] if caps and i < len(caps) else _MAX_ANSWER_IMAGES_PER_Q)]:
            if not isinstance(img, str) or not img.startswith("data:image/"):
                continue
            if len(img) > _MAX_ANSWER_IMAGE_CHARS:
                raise HTTPException(400, "One of your photos is too large. Please retake or use a smaller image.")
            total += len(img)
            if total > _MAX_ANSWER_IMAGES_TOTAL_CHARS:
                raise HTTPException(400, "Your uploaded photos are too large in total. Please remove some and try again.")
            kept.append(img)
        out[i] = kept
    return out


def _photo_cap(q: dict) -> int:
    """Answer photos allowed for one question: 4 normally, more for a whole past paper."""
    try:
        return max(1, min(int(q.get("max_photos") or _MAX_ANSWER_IMAGES_PER_Q), 24))
    except (TypeError, ValueError):
        return _MAX_ANSWER_IMAGES_PER_Q


def _sanitize_question_times(times, n_questions: int) -> list[int]:
    """Non-negative integer seconds per question, aligned to the questions (0 if missing)."""
    out = [0] * n_questions
    if not times:
        return out
    for i in range(min(len(times), n_questions)):
        try:
            out[i] = max(0, min(int(times[i]), 86400))  # cap at 24h to reject garbage
        except (TypeError, ValueError):
            out[i] = 0
    return out


@router.post("/join/{token}")
async def join_by_link(token: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Self-enrol into a test via a teacher's share link.
    Returns the assignment_id (existing or newly created) so the client can open it."""
    test = (await db.execute(select(Test).where(Test.share_token == token))).scalar_one_or_none()
    if not test:
        raise HTTPException(404, "This test link is invalid or has been disabled.")
    owner = await db.get(User, test.owner_id)
    if owner is None or not same_org(owner, user):   # a link only works inside the teacher's institute
        raise HTTPException(404, "This test link is invalid or has been disabled.")

    assignment = (await db.execute(
        select(TestAssignment).where(
            TestAssignment.test_id == test.id, TestAssignment.student_id == user.id
        )
    )).scalar_one_or_none()

    if not assignment:
        assignment = TestAssignment(
            test_id=test.id, student_id=user.id, assigned_by=test.owner_id,
            class_label="Via link",
        )
        db.add(assignment)
        await db.commit()
        await db.refresh(assignment)

    attempt = (await db.execute(
        select(TestAttempt).where(TestAttempt.assignment_id == assignment.id)
    )).scalar_one_or_none()

    return {
        "assignment_id": assignment.id,
        "title": test.title,
        "already_completed": attempt is not None,
    }


@router.get("")
async def my_assignments(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """All tests assigned to the current student, with status + score."""
    from services import tmua_series
    await tmua_series.sync_assignments(user, db)   # TMUA Mock Series: Baseline + every opened mock
    from services import eleven_series
    await eleven_series.sync_assignments(user, db)   # 11+ Mock Series: every opened mock
    await unlock_svc.sync_partial(user, db)   # part-paid plan: other subjects stay locked
    rows = (await db.execute(
        select(TestAssignment, Test, User.full_name)
        .join(Test, Test.id == TestAssignment.test_id)
        .join(User, User.id == TestAssignment.assigned_by)
        .where(TestAssignment.student_id == user.id)
        .order_by(TestAssignment.created_at.desc())
    )).all()

    assignment_ids = [a.id for a, _, _ in rows]
    attempts = {}
    if assignment_ids:
        att = (await db.execute(
            select(TestAttempt).where(TestAttempt.assignment_id.in_(assignment_ids))
        )).scalars().all()
        attempts = {a.assignment_id: a for a in att}

    out = []
    for a, t, teacher_name in rows:
        at = attempts.get(a.id)
        pending = bool(at and getattr(at, "status", "graded") == "awaiting_marking")
        out.append({
            "assignment_id": a.id,
            "test_id": t.id,
            "title": t.title,
            "subject": t.subject,
            "topic": t.topic,
            "level": t.level,
            "exam_board": t.exam_board,
            "mode": getattr(t, "mode", "mcq"),
            "kind": getattr(t, "kind", "test"),
            "num_questions": t.num_questions,
            "duration_minutes": t.duration_minutes,
            "class_label": a.class_label,
            "assigned_by": teacher_name,
            "due_at": a.due_at.isoformat() if a.due_at else None,
            "status": "completed" if at else "assigned",
            "started": bool(a.started_at or a.draft_answers),
            "locked": unlock_svc.is_locked(a) and not at,  # opened at least once ("New" until then)
            "marking_status": getattr(at, "status", None) if at else None,
            "score": None if (not at or pending) else at.score,
            "grade": None if (not at or pending) else at.grade,
            "completed_at": at.completed_at.isoformat() if at and at.completed_at else None,
        })
    return out


async def _load_assignment(assignment_id: int, user: User, db: AsyncSession):
    row = (await db.execute(
        select(TestAssignment, Test)
        .join(Test, Test.id == TestAssignment.test_id)
        .where(TestAssignment.id == assignment_id, TestAssignment.student_id == user.id)
    )).first()
    if not row:
        raise HTTPException(404, "Assignment not found")
    return row  # (assignment, test)


async def _block_if_locked(assignment: TestAssignment, user: User, db: AsyncSession) -> None:
    """A locked test is never sent or started until the student has paid (402 + what to pay)."""
    if not unlock_svc.is_locked(assignment):
        await unlock_svc.sync_partial(user, db)
        await db.refresh(assignment)
        if not unlock_svc.is_locked(assignment):
            return
    detail = await unlock_svc.info(user, db) or {"locked": True}
    detail["message"] = (f"Your payment isn't done yet. Please unlock this test by making a payment of "
                         f"{detail.get('price_label', '')}.").replace(" of .", ".")
    raise HTTPException(402, detail)


class PdfPagesIn(BaseModel):
    file: str            # data:application/pdf;base64,…
    max_pages: int = 4   # photo slots the student still has free on this question


@router.post("/{assignment_id}/pdf-pages")
async def pdf_answer_pages(assignment_id: int, data: PdfPagesIn, user: User = Depends(get_current_user),
                           db: AsyncSession = Depends(get_db)):
    """A student attaches a PDF of their answers (e.g. a scan): turn its pages into answer
    images, which then go in with the photos, so tutors mark them exactly the same way."""
    assignment, test = await _load_assignment(assignment_id, user, db)
    await _block_if_locked(assignment, user, db)
    if getattr(test, "mode", "mcq") != "written":
        raise HTTPException(400, "This test doesn't take uploaded answers.")
    if (await db.execute(select(TestAttempt.id).where(TestAttempt.assignment_id == assignment_id))).first():
        raise HTTPException(400, "You have already completed this test.")
    return await pdf_to_answer_pages(data.file, data.max_pages, _MAX_ANSWER_IMAGE_CHARS)


@router.get("/{assignment_id}")
async def get_test_to_attempt(assignment_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    assignment, test = await _load_assignment(assignment_id, user, db)
    await _block_if_locked(assignment, user, db)

    existing = (await db.execute(
        select(TestAttempt).where(TestAttempt.assignment_id == assignment_id)
    )).scalar_one_or_none()
    if existing:
        raise HTTPException(400, "You have already completed this test.")

    mode = getattr(test, "mode", "mcq")
    if mode == "written":
        # written questions: marks visible, mark scheme hidden
        safe = [{"question": q.get("question"), "marks": q.get("marks"), "image": q.get("image"),
                 "max_photos": _photo_cap(q), "paper_qp": q.get("paper_qp")} for q in test.questions]
    else:
        # MCQ questions WITHOUT answers/explanations
        safe = [{"question": q.get("question"), "options": q.get("options"), "image": q.get("image")} for q in test.questions]

    # The exam clock is anchored by POST /start (when the student clicks "Begin"),
    # not here — merely opening the start screen must not burn their time.
    now = datetime.utcnow()

    return {
        "assignment_id": assignment.id,
        "test_id": test.id,
        "title": test.title,
        "subject": test.subject,
        "topic": test.topic,
        "level": test.level,
        "exam_board": test.exam_board,
        "mode": mode,
        "kind": getattr(test, "kind", "test"),
        "duration_minutes": test.duration_minutes,
        "due_at": assignment.due_at.isoformat() if assignment.due_at else None,
        # server-anchored timer: client computes remaining = duration - (server_now - started_at)
        "started_at": assignment.started_at.isoformat() if assignment.started_at else None,
        "server_now": now.isoformat(),
        "draft_answers": getattr(assignment, "draft_answers", None),
        "questions": safe,
    }


@router.post("/{assignment_id}/start")
async def start_sitting(assignment_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Anchor the exam clock when the student actually begins. Idempotent: a resumed
    sitting keeps its original start so the countdown can't be reset by reopening."""
    assignment, _ = await _load_assignment(assignment_id, user, db)
    await _block_if_locked(assignment, user, db)
    existing = (await db.execute(
        select(TestAttempt).where(TestAttempt.assignment_id == assignment_id)
    )).scalar_one_or_none()
    if existing:
        raise HTTPException(400, "You have already completed this test.")
    now = datetime.utcnow()
    if assignment.started_at is None:
        assignment.started_at = now
        await db.commit()
        from services.sittings import nudge
        nudge()  # let the auto-submit sweep schedule this sitting's deadline
    return {"started_at": assignment.started_at.isoformat(), "server_now": now.isoformat()}


@router.post("/{assignment_id}/draft")
async def save_draft(assignment_id: int, data: DraftIn, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Autosave in-progress text answers so a resumed sitting isn't blank."""
    assignment, test = await _load_assignment(assignment_id, user, db)
    await _block_if_locked(assignment, user, db)
    existing = (await db.execute(
        select(TestAttempt).where(TestAttempt.assignment_id == assignment_id)
    )).scalar_one_or_none()
    if existing:
        return {"saved": False}  # already submitted
    assignment.draft_answers = data.answers
    await db.commit()
    return {"saved": True}


@router.post("/{assignment_id}/submit")
async def submit_test(assignment_id: int, data: SubmitIn, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    assignment, test = await _load_assignment(assignment_id, user, db)
    await _block_if_locked(assignment, user, db)

    existing = (await db.execute(
        select(TestAttempt).where(TestAttempt.assignment_id == assignment_id)
    )).scalar_one_or_none()
    if existing:
        raise HTTPException(400, "You have already completed this test.")

    mode = getattr(test, "mode", "mcq")

    # Answer photos (written only). Their presence forces human marking — AI can't
    # reliably grade handwriting — even for Pro students.
    answer_images = _sanitize_answer_images(data.answer_images, len(test.questions),
                                            [_photo_cap(q) for q in test.questions]) if mode == "written" else []
    has_photos = any(imgs for imgs in answer_images)
    qtimes = _sanitize_question_times(data.question_times, len(test.questions))

    # Image-only questions (a screenshot IS the question, no transcribed text/mark scheme)
    # can't be AI-graded — always route to a human.
    image_only = any(q.get("image") and not (q.get("question") or "").strip() for q in test.questions)
    # Whole past papers ("tutor_only") are always marked by a tutor, never by AI.
    image_only = image_only or any(q.get("tutor_only") for q in test.questions)

    # ── Written test that isn't AI-marked (non-Pro, photo answers, or image questions): human marking. ──
    if mode == "written" and (not ai_marks_for(user) or has_photos or image_only):
        results = _pending_written_results(test.questions, data.answers)
        for i, row in enumerate(results):
            row["answer_images"] = answer_images[i] if i < len(answer_images) else []
        attempt = TestAttempt(
            assignment_id=assignment.id, test_id=test.id, student_id=user.id,
            answers=data.answers, answer_images=answer_images, results=results,
            score=0.0, grade=None,
            status="awaiting_marking", time_taken_seconds=data.time_taken_seconds,
            question_times=qtimes,
            focus_lost_count=max(0, data.focus_lost_count), time_away_seconds=max(0, data.time_away_seconds),
            paste_attempts=max(0, data.paste_attempts), copy_attempts=max(0, data.copy_attempts),
            fullscreen_exits=max(0, data.fullscreen_exits), burst_flags=max(0, data.burst_flags),
        )
        db.add(attempt)
        assignment.status = "completed"
        assignment.draft_answers = None
        await db.commit()
        await db.refresh(attempt)
        return {
            "assignment_id": assignment.id,
            "status": "awaiting_marking",
            "mode": "written",
            "message": "Your answers were submitted and will be marked by your teacher.",
            "results": results,
        }

    # ── Auto-marked: MCQ (string compare) or written (Pro AI marking). ──
    if mode == "written":
        score, results = await grade_written(test.questions, data.answers, test.subject)
    else:
        score, results = grade_mcq(test.questions, data.answers)
    grade = estimate_grade(score, test.level)

    attempt = TestAttempt(
        assignment_id=assignment.id, test_id=test.id, student_id=user.id,
        answers=data.answers, results=results, score=score, grade=grade,
        status="graded", time_taken_seconds=data.time_taken_seconds,
        question_times=qtimes,
        focus_lost_count=max(0, data.focus_lost_count), time_away_seconds=max(0, data.time_away_seconds),
        paste_attempts=max(0, data.paste_attempts), copy_attempts=max(0, data.copy_attempts),
        fullscreen_exits=max(0, data.fullscreen_exits), burst_flags=max(0, data.burst_flags),
    )
    db.add(attempt)
    assignment.status = "completed"
    assignment.draft_answers = None

    # light gamification, consistent with quiz flow
    xp = int(score / 10) + (5 if score >= 80 else 0)
    today = datetime.utcnow().date()
    last = user.last_active.date() if user.last_active else None
    if last == today:
        user.streak = max(user.streak, 1)
    elif last == today - timedelta(days=1):
        user.streak += 1
    else:
        user.streak = 1
    user.last_active = datetime.utcnow()
    user.xp += xp

    await db.commit()
    await db.refresh(attempt)

    return {
        "assignment_id": assignment.id,
        "status": "graded",
        "mode": mode,
        "score": score,
        "grade": grade,
        "xp_earned": xp,
        "results": results,
    }


@router.get("/{assignment_id}/result")
async def get_result(assignment_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    assignment, test = await _load_assignment(assignment_id, user, db)
    attempt = (await db.execute(
        select(TestAttempt).where(TestAttempt.assignment_id == assignment_id)
    )).scalar_one_or_none()
    if not attempt:
        raise HTTPException(404, "No attempt found for this test.")

    pending = getattr(attempt, "status", "graded") == "awaiting_marking"
    from services.series_results import tmua_extras   # TMUA 1-9 estimate; Mock Series combined score + rank
    return {
        "tmua": None if pending else await tmua_extras(test, attempt, user, db),
        "title": test.title,
        "subject": test.subject,
        "topic": test.topic,
        "level": test.level,
        "mode": getattr(test, "mode", "mcq"),
        "status": getattr(attempt, "status", "graded"),
        "purged": getattr(attempt, "purged_at", None) is not None,
        "retention_days": settings.response_retention_days,
        "score": None if pending else attempt.score,
        "grade": None if pending else attempt.grade,
        "time_taken_seconds": attempt.time_taken_seconds,
        "completed_at": attempt.completed_at.isoformat() if attempt.completed_at else None,
        "results": attempt.results,
    }
