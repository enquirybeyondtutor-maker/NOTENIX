from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from database import get_db
from models import User, QuizSession, Test, TestAttempt
from security import get_current_user

router = APIRouter(prefix="/progress", tags=["progress"])

BADGES = [
    {"id": "first_quiz", "name": "First Steps", "threshold": 1, "metric": "quizzes"},
    {"id": "ten_quizzes", "name": "Getting Serious", "threshold": 10, "metric": "quizzes"},
    {"id": "streak_3", "name": "On Fire", "threshold": 3, "metric": "streak"},
    {"id": "streak_7", "name": "Unstoppable", "threshold": 7, "metric": "streak"},
    {"id": "xp_100", "name": "Centurion", "threshold": 100, "metric": "xp"},
    {"id": "xp_500", "name": "Scholar", "threshold": 500, "metric": "xp"},
]


@router.get("/dashboard")
async def dashboard(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    sessions = (await db.execute(
        select(QuizSession).where(QuizSession.user_id == user.id, QuizSession.completed_at.isnot(None))
        .order_by(QuizSession.completed_at.desc())
    )).scalars().all()

    # Marked tests a tutor set (the real work since quizzes were retired), plus any old quiz sessions.
    attempts = (await db.execute(
        select(TestAttempt, Test.subject, Test.topic, Test.title).join(Test, Test.id == TestAttempt.test_id)
        .where(TestAttempt.student_id == user.id, TestAttempt.status == "graded",
               TestAttempt.excluded_from_analysis == False)  # noqa: E712
        .order_by(TestAttempt.completed_at.desc())
    )).all()
    scored = [(subj, a.score) for a, subj, _, _ in attempts] + [(s.subject, s.score) for s in sessions]
    avg_score = round(sum(sc for _, sc in scored) / len(scored), 1) if scored else None   # None = nothing marked yet
    by_subject: dict = {}
    for subj, sc in scored:
        by_subject.setdefault(subj, []).append(sc)
    subject_stats = [{"subject": k, "avg": round(sum(v) / len(v), 1), "count": len(v)} for k, v in by_subject.items()]
    recent_items = [{"subject": subj, "topic": title or topic, "mode": "test", "score": a.score,
                     "completed_at": a.completed_at.isoformat() if a.completed_at else None}
                    for a, subj, topic, title in attempts]
    recent_items += [{"subject": s.subject, "topic": s.topic, "mode": s.mode, "score": s.score,
                      "completed_at": s.completed_at.isoformat() if s.completed_at else None} for s in sessions]
    recent_items.sort(key=lambda r: r["completed_at"] or "", reverse=True)

    metrics = {"quizzes": user.quiz_count, "streak": user.streak, "xp": user.xp}
    earned_badges = [b for b in BADGES if metrics.get(b["metric"], 0) >= b["threshold"]]

    return {
        "xp": user.xp, "streak": user.streak, "plan": user.plan,
        "quiz_count": user.quiz_count, "avg_score": avg_score,
        "subject_stats": subject_stats,
        "badges": earned_badges,
        "recent": recent_items[:5],
    }
