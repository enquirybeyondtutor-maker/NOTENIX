"""Teacher endpoints: author tests, assign to students, review results."""
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from services.timeutil import UtcDateTime
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from datetime import datetime
import secrets
import asyncio

from database import get_db
from models import User, Question, Test, TestAssignment, TestAttempt
from security import require_teacher, is_admin, may_manage, org_id_of, in_home_org
from services import ai
from services.email import send_assignment_email
from services.pdf_extract import extract_text, render_pages_to_png, crop_figures, read_uploads

router = APIRouter(prefix="/teacher", tags=["teacher"])


# ── Schemas ──────────────────────────────────────────────────────────────────

class QuestionIn(BaseModel):
    question: str
    options: list[str] = []     # empty = type-in numeric answer (e.g. SAT grid-in)
    answer: str
    explanation: str | None = None
    image: str | None = None    # optional figure (data URI), e.g. a graph


class CreateTestIn(BaseModel):
    title: str
    subject: str
    topic: str
    level: str = "GCSE"
    exam_board: str = "AQA"
    difficulty: str = "medium"
    kind: str = "test"          # test | homework
    duration_minutes: int | None = None
    # Either provide questions manually, or ask AI to generate `num_questions`.
    generate: bool = True
    num_questions: int = 10
    questions: list[QuestionIn] | None = None


class AssignIn(BaseModel):
    student_emails: list[str]
    class_label: str | None = None
    due_at: UtcDateTime | None = None
    # Locked until paid: the student sees the test with a lock and must pay this to open it.
    unlock_price: float | None = None
    unlock_currency: str | None = None   # e.g. EUR; defaults to EUR


class PhotoQuestionsIn(BaseModel):
    title: str = ""
    subject: str = "general"
    topic: str = ""
    level: str = "GCSE"
    exam_board: str = ""
    marks_per_question: int = 10
    images: list[str] = []          # compressed image data URIs, one per question
    marks: list[int] = []           # optional marks per image (else marks_per_question)
    mark_schemes: list[str] = []    # optional tutor-only mark scheme per image
    duration_minutes: int | None = None
    kind: str = "test"              # test | homework
    is_library: bool = False


class ExcludeIn(BaseModel):
    excluded: bool


class UpdateTestIn(BaseModel):
    title: str | None = None
    duration_minutes: int | None = None
    questions: list[QuestionIn] | None = None  # if provided, replaces the question set


# ── Helpers ──────────────────────────────────────────────────────────────────

def _test_summary(t: Test, assigned: int = 0, completed: int = 0, avg: float | None = None) -> dict:
    return {
        "id": t.id, "title": t.title, "subject": t.subject, "topic": t.topic,
        "level": t.level, "exam_board": t.exam_board, "difficulty": t.difficulty,
        "mode": getattr(t, "mode", "mcq"), "is_library": getattr(t, "is_library", False),
        "kind": getattr(t, "kind", "test"),
        "num_questions": t.num_questions, "duration_minutes": t.duration_minutes,
        "created_at": t.created_at.isoformat() if t.created_at else None,
        "assigned_count": assigned, "completed_count": completed,
        "avg_score": round(avg, 1) if avg is not None else None,
    }


# ── Routes ───────────────────────────────────────────────────────────────────

@router.get("/overview")
async def overview(teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    tests = (await db.execute(select(Test).where(Test.owner_id == teacher.id))).scalars().all()
    test_ids = [t.id for t in tests]

    assigned_count = completed_count = 0
    avg_score = None
    if test_ids:
        assigned_count = (await db.execute(
            select(func.count()).select_from(TestAssignment).where(TestAssignment.test_id.in_(test_ids))
        )).scalar() or 0
        completed_count = (await db.execute(
            select(func.count()).select_from(TestAttempt).where(TestAttempt.test_id.in_(test_ids))
        )).scalar() or 0
        avg_score = (await db.execute(
            select(func.avg(TestAttempt.score)).where(
                TestAttempt.test_id.in_(test_ids), TestAttempt.excluded_from_analysis == False  # noqa: E712
            )
        )).scalar()

    # recent attempts across this teacher's tests
    recent = []
    if test_ids:
        rows = (await db.execute(
            select(TestAttempt, User.full_name, Test.title)
            .join(User, User.id == TestAttempt.student_id)
            .join(Test, Test.id == TestAttempt.test_id)
            .where(TestAttempt.test_id.in_(test_ids))
            .order_by(TestAttempt.completed_at.desc()).limit(8)
        )).all()
        recent = [{
            "student": name, "test": title, "score": a.score, "grade": a.grade,
            "completed_at": a.completed_at.isoformat() if a.completed_at else None,
        } for a, name, title in rows]

    return {
        "tests": len(tests),
        "assignments": assigned_count,
        "completed": completed_count,
        "avg_score": round(avg_score, 1) if avg_score is not None else None,
        "recent": recent,
    }


@router.get("/tests")
async def list_tests(teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    tests = (await db.execute(
        select(Test).where(Test.owner_id == teacher.id, Test.is_archived == False)  # noqa: E712
        .order_by(Test.created_at.desc())
    )).scalars().all()

    # Aggregate counts in two grouped queries instead of 3 per test (avoids N+1).
    ids = [t.id for t in tests]
    assigned_map: dict[int, int] = {}
    completed_map: dict[int, int] = {}
    avg_map: dict[int, float] = {}
    if ids:
        for tid, cnt in (await db.execute(
            select(TestAssignment.test_id, func.count()).where(TestAssignment.test_id.in_(ids)).group_by(TestAssignment.test_id)
        )).all():
            assigned_map[tid] = cnt
        for tid, cnt in (await db.execute(
            select(TestAttempt.test_id, func.count()).where(TestAttempt.test_id.in_(ids)).group_by(TestAttempt.test_id)
        )).all():
            completed_map[tid] = cnt
        for tid, avg in (await db.execute(
            select(TestAttempt.test_id, func.avg(TestAttempt.score)).where(
                TestAttempt.test_id.in_(ids), TestAttempt.excluded_from_analysis == False  # noqa: E712
            ).group_by(TestAttempt.test_id)
        )).all():
            avg_map[tid] = avg
    return [_test_summary(t, assigned_map.get(t.id, 0), completed_map.get(t.id, 0), avg_map.get(t.id)) for t in tests]


@router.post("/tests")
async def create_test(data: CreateTestIn, teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    if data.generate:
        n = max(1, min(data.num_questions, 30))
        # Ground generation in any real past-paper questions for this topic.
        rows = (await db.execute(
            select(Question).where(
                Question.subject == data.subject,
                Question.level == data.level,
                Question.topic == data.topic,
            ).limit(15)
        )).scalars().all()
        context = [r.question_text for r in rows]
        generated = ai.generate_mcqs(data.subject, data.topic, data.difficulty, n, context)
        if not generated:
            raise HTTPException(502, "Could not generate questions. Please try again.")
        questions = generated
    else:
        if not data.questions:
            raise HTTPException(400, "Provide questions or enable AI generation.")
        questions = [q.model_dump() for q in data.questions]

    kind = "homework" if data.kind == "homework" else "test"
    test = Test(
        owner_id=teacher.id,
        title=data.title.strip()[:200] or f"{data.topic} test",
        subject=data.subject, topic=data.topic, level=data.level,
        exam_board=data.exam_board, difficulty=data.difficulty, kind=kind,
        questions=questions, num_questions=len(questions),
        duration_minutes=None if kind == "homework" else data.duration_minutes,
    )
    db.add(test)
    await db.commit()
    await db.refresh(test)
    return _test_summary(test)


@router.post("/tests/from-pdf")
async def create_test_from_pdf(
    files: list[UploadFile] = File(...),
    title: str = Form(""),
    subject: str = Form("general"),
    topic: str = Form(""),
    level: str = Form("GCSE"),
    exam_board: str = Form("AQA"),
    num_questions: int = Form(10),
    duration_minutes: int | None = Form(None),
    faithful: bool = Form(True),  # True = transcribe existing questions verbatim (vision)
    mode: str = Form("mcq"),      # mcq | written
    kind: str = Form("test"),     # test | homework
    is_library: bool = Form(False),  # admin only: publish to shared practice library
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
):
    """Upload one or more PDFs/images (screenshots/photos) of a past paper and build a
    test from them. Multiple files are merged into one document in order.
    mode=mcq → multiple-choice (faithful transcription or AI generation).
    mode=written → transcribe extended-response questions + draft mark schemes."""
    # Reading a paper uses AI (Claude): Beyond Tutors always, other institutes only once Notenix
    # switches PDF upload on for them (Institutes page). Otherwise they type or photograph questions.
    from models import Organisation
    org = None if in_home_org(teacher) else await db.get(Organisation, org_id_of(teacher))
    if org is not None and not org.pdf_upload:
        raise HTTPException(403, "Building tests from a PDF isn't part of your institute's plan. "
                                 "Type the questions, or add them as photo questions.")
    data = await read_uploads(files)
    first_name = files[0].filename or "PDF"

    mode = "written" if mode == "written" else "mcq"
    library = bool(is_library) and is_admin(teacher)  # only admins publish to the library
    n = max(1, min(num_questions, 30))
    generated = []

    if mode == "written":
        # written practice: vision-transcribe the extended-response questions only
        try:
            images = render_pages_to_png(data, max_pages=8)
        except Exception:
            images = []
        if images:
            generated = ai.extract_written_from_images(images, subject, level, n)
        if not generated:
            raise HTTPException(502, "Could not read written questions from the document. Try a clearer PDF.")
    else:
        if faithful:
            try:
                images = render_pages_to_png(data, max_pages=8)
            except Exception:
                images = []
            if images:
                generated = ai.transcribe_mcqs_from_images(images, subject, n)

        if not generated:
            # fallback (or faithful=False): text extraction + generation
            text = extract_text(data)
            if len(text) < 40 and not faithful:
                raise HTTPException(422, "Couldn't read any text from that PDF. It may be scanned images rather than text.")
            if text and len(text) >= 40:
                generated = ai.generate_mcqs_from_document(text, subject, level, n)

        if not generated:
            raise HTTPException(502, "Could not read questions from the document. Please try again or use a clearer PDF.")

    # Crop any figures/diagrams the vision model located and embed them in the questions.
    generated = crop_figures(data, generated)

    hw = "homework" if kind == "homework" else "test"
    test = Test(
        owner_id=teacher.id,
        title=(title.strip() or first_name.rsplit(".", 1)[0])[:200],
        subject=subject, topic=topic.strip() or "From document", level=level,
        exam_board=exam_board, difficulty="medium",
        mode=mode, kind=hw, is_library=library,
        questions=generated, num_questions=len(generated),
        duration_minutes=None if hw == "homework" else duration_minutes,
    )
    db.add(test)
    await db.commit()
    await db.refresh(test)
    return _test_summary(test)


@router.post("/tests/photo-questions")
async def create_photo_questions(data: PhotoQuestionsIn, teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    """Build a written test where each uploaded screenshot IS a question — shown whole,
    no cropping, no AI transcription. Students answer (type/photo) and a teacher marks it."""
    imgs = [i for i in (data.images or []) if isinstance(i, str) and i.startswith("data:image/")]
    if not imgs:
        raise HTTPException(400, "Add at least one screenshot.")
    if len(imgs) > 20:
        raise HTTPException(400, "You can add up to 20 screenshots.")
    total = 0
    for i in imgs:
        if len(i) > 1_600_000:
            raise HTTPException(400, "One of your screenshots is too large. Please use a smaller image.")
        total += len(i)
    if total > 32_000_000:
        raise HTTPException(400, "Your screenshots are too large in total. Please add fewer.")

    marks = max(1, min(int(data.marks_per_question or 10), 100))
    per = lambda lst, i, default: lst[i] if i < len(lst) else default
    questions = [{"question": "", "marks": max(1, min(int(per(data.marks, i, marks)), 100)),
                  "mark_scheme": str(per(data.mark_schemes, i, "")).strip(), "image": uri}
                 for i, uri in enumerate(imgs)]
    hw = data.kind == "homework"
    library = bool(data.is_library) and is_admin(teacher)

    test = Test(
        owner_id=teacher.id,
        title=(data.title.strip() or "Photo questions")[:200],
        subject=data.subject, topic=data.topic.strip() or "From screenshots", level=data.level,
        exam_board=(data.exam_board or "").strip(), difficulty="medium",
        mode="written", kind=("homework" if hw else "test"), is_library=library,
        questions=questions, num_questions=len(questions),
        duration_minutes=None if hw or not data.duration_minutes else max(1, min(int(data.duration_minutes), 600)),
    )
    db.add(test)
    await db.commit()
    await db.refresh(test)
    return _test_summary(test)


class WrittenQuestionIn(BaseModel):
    question: str
    marks: int = 6
    mark_scheme: str = ""


class WrittenTestIn(BaseModel):
    title: str
    subject: str
    topic: str = ""
    level: str = "GCSE"
    exam_board: str = ""
    kind: str = "test"
    duration_minutes: int | None = None
    is_library: bool = False
    questions: list[WrittenQuestionIn]


@router.post("/tests/written")
async def create_written_test(data: WrittenTestIn, teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    """Build a written (tutor-marked) test from typed questions, each with its marks and a
    mark scheme the tutor sees while marking. Used for custom requests and Notenix mocks."""
    qs = [q for q in data.questions if q.question.strip()]
    if not qs:
        raise HTTPException(400, "Add at least one question.")
    if len(qs) > 60:
        raise HTTPException(400, "You can add up to 60 questions.")
    questions = [{"question": q.question.strip(), "marks": max(1, min(int(q.marks), 100)),
                  "mark_scheme": q.mark_scheme.strip(), "image": None} for q in qs]
    kind = "homework" if data.kind == "homework" else "test"
    dur = data.duration_minutes if (kind == "test" and data.duration_minutes and 0 < data.duration_minutes <= 300) else None
    test = Test(
        owner_id=teacher.id,
        title=(data.title.strip() or "Written test")[:200],
        subject=data.subject, topic=data.topic.strip() or "Written questions", level=data.level,
        exam_board=(data.exam_board or "").strip(), difficulty="medium",
        mode="written", kind=kind, is_library=bool(data.is_library) and is_admin(teacher),
        questions=questions, num_questions=len(questions), duration_minutes=dur,
    )
    db.add(test)
    await db.commit()
    await db.refresh(test)
    return _test_summary(test)


@router.post("/tests/{test_id}/share")
async def enable_share(test_id: int, teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    """Create (or return existing) a public share token for the test."""
    test = (await db.execute(
        select(Test).where(Test.id == test_id, Test.owner_id == teacher.id)
    )).scalar_one_or_none()
    if not test:
        raise HTTPException(404, "Test not found")
    if not test.share_token:
        test.share_token = secrets.token_urlsafe(9)
        await db.commit()
    return {"share_token": test.share_token}


@router.delete("/tests/{test_id}/share")
async def disable_share(test_id: int, teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    test = (await db.execute(
        select(Test).where(Test.id == test_id, Test.owner_id == teacher.id)
    )).scalar_one_or_none()
    if not test:
        raise HTTPException(404, "Test not found")
    test.share_token = None
    await db.commit()
    return {"share_token": None}


@router.get("/tests/{test_id}")
async def test_detail(test_id: int, teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    test = (await db.execute(
        select(Test).where(Test.id == test_id, Test.owner_id == teacher.id)
    )).scalar_one_or_none()
    if not test:
        raise HTTPException(404, "Test not found")

    # assignments + their attempt status
    rows = (await db.execute(
        select(TestAssignment, User.full_name, User.email)
        .join(User, User.id == TestAssignment.student_id)
        .where(TestAssignment.test_id == test_id)
        .order_by(TestAssignment.created_at.desc())
    )).all()
    assignment_ids = [a.id for a, _, _ in rows]
    attempts_by_assignment = {}
    if assignment_ids:
        att = (await db.execute(
            select(TestAttempt).where(TestAttempt.assignment_id.in_(assignment_ids))
        )).scalars().all()
        attempts_by_assignment = {a.assignment_id: a for a in att}

    is_written = getattr(test, "mode", "mcq") == "written"
    assignments = []
    for a, name, email in rows:
        at = attempts_by_assignment.get(a.id)
        pending = bool(at and getattr(at, "status", "graded") == "awaiting_marking")
        if not at:
            status = a.status
        elif pending:
            status = "awaiting_marking"
        else:
            status = "completed"
        assignments.append({
            "assignment_id": a.id, "attempt_id": at.id if at else None,
            "student": name, "email": email,
            "class_label": a.class_label,
            "due_at": a.due_at.isoformat() if a.due_at else None,
            "status": status,
            "score": None if (not at or pending) else at.score,
            "grade": None if (not at or pending) else at.grade,
            "time_taken_seconds": (at.time_taken_seconds if at else None),
            "completed_at": at.completed_at.isoformat() if at and at.completed_at else None,
            "started_at": a.started_at.isoformat() if a.started_at else None,
            "excluded_from_analysis": bool(at and getattr(at, "excluded_from_analysis", False)),
            # integrity signals (null when not yet attempted)
            "integrity": None if not at else {
                "focus_lost": getattr(at, "focus_lost_count", 0) or 0,
                "time_away_seconds": getattr(at, "time_away_seconds", 0) or 0,
                "paste_attempts": getattr(at, "paste_attempts", 0) or 0,
                "copy_attempts": getattr(at, "copy_attempts", 0) or 0,
                "fullscreen_exits": getattr(at, "fullscreen_exits", 0) or 0,
                "burst_flags": getattr(at, "burst_flags", 0) or 0,
                "auto_submitted": bool(getattr(at, "auto_submitted", False)),
                "ai_flag": getattr(at, "ai_flag", None),
            },
        })

    if is_written:
        preview = [{"question": q.get("question"), "marks": q.get("marks"),
                    "mark_scheme": q.get("mark_scheme"), "image": q.get("image")} for q in test.questions]
    else:
        # question text + options only (no answers) for teacher preview
        preview = [{"question": q.get("question"), "options": q.get("options"), "image": q.get("image")} for q in test.questions]

    # ── Class timing analytics (averages across everyone who sat it, minus excluded sittings) ──
    attempt_list = [a for a in attempts_by_assignment.values() if not getattr(a, "excluded_from_analysis", False)]
    n = test.num_questions or len(test.questions)
    tlists = [a.question_times for a in attempt_list if getattr(a, "question_times", None)]
    per_question_avg = []
    if tlists and n:
        for i in range(n):
            vals = [t[i] for t in tlists if i < len(t) and isinstance(t[i], (int, float))]
            per_question_avg.append(round(sum(vals) / len(vals), 1) if vals else None)
    totals = [a.time_taken_seconds for a in attempt_list if a.time_taken_seconds]
    timing = {
        "responses": len(tlists),
        "avg_total_seconds": round(sum(totals) / len(totals)) if totals else None,
        "per_question": per_question_avg,
    }

    return {
        "test": {
            **_test_summary(test),
            "share_token": test.share_token,
            "questions": preview,
        },
        "assignments": assignments,
        "timing": timing,
    }


@router.post("/tests/{test_id}/assign")
async def assign_test(test_id: int, data: AssignIn, teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    test = (await db.execute(
        select(Test).where(Test.id == test_id, Test.owner_id == teacher.id)
    )).scalar_one_or_none()
    if not test:
        raise HTTPException(404, "Test not found")

    emails = [e.strip().lower() for e in data.student_emails if e.strip()]
    if not emails:
        raise HTTPException(400, "No student emails provided")

    # Only students of the teacher's own institute can be found (and so assigned).
    students = (await db.execute(select(User).where(
        User.email.in_(emails), User.org_id == org_id_of(teacher)))).scalars().all()
    found_by_email = {s.email: s for s in students}

    lock_price = data.unlock_price if data.unlock_price and data.unlock_price > 0 else None
    lock_currency = ((data.unlock_currency or "EUR").strip().upper()[:3]) if lock_price else None

    created, skipped, not_found = 0, 0, []
    newly_assigned: list[User] = []
    for email in emails:
        s = found_by_email.get(email)
        if not s:
            not_found.append(email)
            continue
        exists = (await db.execute(
            select(TestAssignment).where(
                TestAssignment.test_id == test_id, TestAssignment.student_id == s.id
            )
        )).scalar_one_or_none()
        if exists:
            if lock_price:   # re-assigning with a price locks a test the student already has
                exists.unlock_price, exists.unlock_currency = lock_price, lock_currency
            skipped += 1
            continue
        db.add(TestAssignment(
            test_id=test_id, student_id=s.id, assigned_by=teacher.id,
            class_label=data.class_label, due_at=data.due_at,
            unlock_price=lock_price, unlock_currency=lock_currency,
        ))
        newly_assigned.append(s)
        created += 1
    await db.commit()

    # Notify newly-assigned students (best-effort; never blocks the response on failure).
    if newly_assigned:
        await asyncio.gather(*[
            send_assignment_email(s, test.title, test.subject, teacher.full_name, data.due_at)
            for s in newly_assigned
        ], return_exceptions=True)

    return {"assigned": created, "skipped_already_assigned": skipped, "not_found": not_found}


@router.get("/tests/{test_id}/full")
async def test_full(test_id: int, teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    """Full test incl. answers — for the teacher's edit screen."""
    test = (await db.execute(
        select(Test).where(Test.id == test_id, Test.owner_id == teacher.id)
    )).scalar_one_or_none()
    if not test:
        raise HTTPException(404, "Test not found")
    attempts = (await db.execute(
        select(func.count()).select_from(TestAttempt).where(TestAttempt.test_id == test_id)
    )).scalar() or 0
    return {
        **_test_summary(test),
        "attempt_count": attempts,
        "questions": test.questions,  # full objects incl. answer/explanation
    }


@router.put("/tests/{test_id}")
async def update_test(test_id: int, data: UpdateTestIn, teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    test = (await db.execute(
        select(Test).where(Test.id == test_id, Test.owner_id == teacher.id)
    )).scalar_one_or_none()
    if not test:
        raise HTTPException(404, "Test not found")

    if data.title is not None:
        test.title = data.title.strip()[:200] or test.title
    if data.duration_minutes is not None:
        test.duration_minutes = data.duration_minutes or None
    if data.questions is not None:
        cleaned = [q.model_dump() for q in data.questions if q.question.strip() and all(o.strip() for o in q.options)]
        if not cleaned:
            raise HTTPException(400, "A test needs at least one complete question.")
        test.questions = cleaned
        test.num_questions = len(cleaned)
    await db.commit()
    await db.refresh(test)
    return _test_summary(test)


@router.delete("/tests/{test_id}")
async def delete_test(test_id: int, teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    test = (await db.execute(
        select(Test).where(Test.id == test_id, Test.owner_id == teacher.id)
    )).scalar_one_or_none()
    if not test:
        raise HTTPException(404, "Test not found")
    # remove dependent rows first (no DB-level cascade defined)
    from sqlalchemy import delete as sa_delete
    await db.execute(sa_delete(TestAttempt).where(TestAttempt.test_id == test_id))
    await db.execute(sa_delete(TestAssignment).where(TestAssignment.test_id == test_id))
    await db.execute(sa_delete(Test).where(Test.id == test_id))
    await db.commit()
    return {"deleted": test_id}


@router.post("/attempts/{attempt_id}/ai-check")
async def ai_check(attempt_id: int, teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    """Teacher-initiated: analyse a written attempt for likely AI authorship."""
    row = (await db.execute(
        select(TestAttempt, Test).join(Test, Test.id == TestAttempt.test_id)
        .where(TestAttempt.id == attempt_id)
    )).first()
    if not row:
        raise HTTPException(404, "Attempt not found")
    attempt, test = row
    if not await may_manage(teacher, test.owner_id, db):
        raise HTTPException(403, "You don't have access to this attempt.")
    if getattr(test, "mode", "mcq") != "written":
        raise HTTPException(400, "AI check only applies to written answers.")
    items = [
        {"question": r.get("question", ""), "answer": r.get("your_answer", "")}
        for r in (attempt.results or []) if (r.get("your_answer") or "").strip()
    ]
    if not items:
        raise HTTPException(400, "No typed answers to check (the student may have uploaded photos, or the responses were removed).")
    result = await run_in_threadpool(ai.assess_ai_likelihood, items, test.subject)
    attempt.ai_flag = result.get("verdict")
    attempt.ai_notes = result.get("notes")
    await db.commit()
    return result


async def _owned_assignment(assignment_id: int, teacher: User, db: AsyncSession):
    row = (await db.execute(
        select(TestAssignment, Test).join(Test, Test.id == TestAssignment.test_id)
        .where(TestAssignment.id == assignment_id)
    )).first()
    if not row:
        raise HTTPException(404, "Assignment not found")
    if not await may_manage(teacher, row[1].owner_id, db):
        raise HTTPException(403, "You don't have access to this assignment.")
    return row  # (assignment, test)


@router.post("/assignments/{assignment_id}/reset-timer")
async def reset_timer(assignment_id: int, teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    """Give a student a fresh, full-length clock (e.g. after a timing glitch).
    In progress: the countdown restarts when they next click Begin.
    Already submitted (incl. auto-submitted): the attempt is withdrawn and the test
    reopened, with their typed answers carried over as a draft."""
    assignment, _ = await _owned_assignment(assignment_id, teacher, db)
    attempt = (await db.execute(
        select(TestAttempt).where(TestAttempt.assignment_id == assignment_id)
    )).scalar_one_or_none()
    reopened = attempt is not None
    if attempt:
        answers = attempt.answers or []
        assignment.draft_answers = answers if any(answers) else None
        await db.delete(attempt)
    assignment.started_at = None
    assignment.status = "assigned"
    await db.commit()
    return {"assignment_id": assignment_id, "reopened": reopened}


@router.post("/attempts/{attempt_id}/exclude")
async def set_excluded(attempt_id: int, data: ExcludeIn, teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    """Leave an unreliable sitting out of (or put it back into) averages, timing and reports."""
    row = (await db.execute(
        select(TestAttempt, Test).join(Test, Test.id == TestAttempt.test_id)
        .where(TestAttempt.id == attempt_id)
    )).first()
    if not row:
        raise HTTPException(404, "Attempt not found")
    attempt, test = row
    if not await may_manage(teacher, test.owner_id, db):
        raise HTTPException(403, "You don't have access to this attempt.")
    attempt.excluded_from_analysis = data.excluded
    await db.commit()
    return {"attempt_id": attempt_id, "excluded_from_analysis": attempt.excluded_from_analysis}


@router.get("/students")
async def students(teacher: User = Depends(require_teacher), db: AsyncSession = Depends(get_db)):
    """Students this teacher has assigned work to, with attempt stats."""
    # DISTINCT on the student ids only: users has JSON columns, which Postgres can't compare for SELECT DISTINCT.
    assigned_ids = select(TestAssignment.student_id).where(TestAssignment.assigned_by == teacher.id)
    rows = (await db.execute(
        select(User).where(User.id.in_(assigned_ids)).order_by(User.full_name)
    )).scalars().all()

    ids = [s.id for s in rows]
    assigned_map: dict[int, int] = {}
    avg_map: dict[int, float] = {}
    if ids:
        for sid, cnt in (await db.execute(
            select(TestAssignment.student_id, func.count()).where(
                TestAssignment.student_id.in_(ids), TestAssignment.assigned_by == teacher.id
            ).group_by(TestAssignment.student_id)
        )).all():
            assigned_map[sid] = cnt
        for sid, avg in (await db.execute(
            select(TestAttempt.student_id, func.avg(TestAttempt.score)).where(
                TestAttempt.student_id.in_(ids), TestAttempt.excluded_from_analysis == False  # noqa: E712
            ).group_by(TestAttempt.student_id)
        )).all():
            avg_map[sid] = avg
    return [{
        "id": s.id, "full_name": s.full_name, "email": s.email,
        "assigned": assigned_map.get(s.id, 0),
        "avg_score": round(avg_map[s.id], 1) if avg_map.get(s.id) is not None else None,
    } for s in rows]
