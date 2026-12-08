"""Institutes (organisations): helpers shared by routers/org.py, routers/auth.py and security.py.

Every user belongs to one organisation. Organisation 1 is Beyond Tutors / Notenix itself (HOME_ORG_ID);
every other one is a tutoring company using Notenix under its own name. Their login IDs are always
name@<slug>.notenix.com, so they are unique across Notenix and never mistaken for a real inbox.
"""
import base64
import re

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from models import Organisation, User

ID_SUFFIX = "notenix.com"
SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{1,30})[a-z0-9]$")
RESERVED_SLUGS = {"www", "api", "app", "admin", "mail", "email", "support", "help", "notenix", "beyond-tutors",
                  "beyondtutors", "platform", "status", "staging", "dev", "test"}
# Logos are shown on the web app and in emails. Raster only: an SVG served from our own origin
# could carry script.
LOGO_TYPES = {"image/png", "image/jpeg", "image/webp"}
MAX_LOGO_CHARS = 400_000   # data URI, ~290 KB image
HEX_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")
PLANS = ("pilot", "starter", "growth", "academy")

# Notenix for Schools curricula. A school on one gets its library courses (when none are picked) and
# its country by default; the app uses its wording (CBSE: "Class 10", sections "10-A").
CURRICULA = {
    "cbse": {"label": "CBSE (India)", "country": "India",
             "courses": ["cbse-maths", "cbse-science", "cbse-physics", "cbse-chemistry", "cbse-biology"]},
}


def login_domain_for(slug: str) -> str:
    return f"{slug}.{ID_SUFFIX}"


def check_slug(slug: str) -> str:
    slug = (slug or "").strip().lower()
    if not SLUG_RE.fullmatch(slug) or "--" in slug:
        raise ValueError("Short name must be 3-32 letters, numbers or dashes (e.g. brightminds).")
    if slug in RESERVED_SLUGS:
        raise ValueError(f"'{slug}' is reserved. Please pick another short name.")
    return slug


def check_logo(data_uri: str | None) -> str | None:
    if not data_uri:
        return None
    m = re.match(r"^data:([a-z/+.-]+);base64,", data_uri)
    if not m or m.group(1) not in LOGO_TYPES:
        raise ValueError("The logo must be a PNG, JPEG or WebP image.")
    if len(data_uri) > MAX_LOGO_CHARS:
        raise ValueError("The logo is too large. Please use an image under 250 KB.")
    try:
        base64.b64decode(data_uri.split(",", 1)[1], validate=True)
    except Exception:
        raise ValueError("That logo file couldn't be read.")
    return data_uri


def check_color(color: str | None) -> str | None:
    if not color:
        return None
    if not HEX_COLOR.fullmatch(color.strip()):
        raise ValueError("Brand colour must look like #5444DC.")
    return color.strip().upper()


def logo_bytes(org: Organisation) -> tuple[bytes, str] | None:
    if not org.logo:
        return None
    head, b64 = org.logo.split(",", 1)
    return base64.b64decode(b64), head[5:].split(";", 1)[0]


def public_org(org: Organisation | None) -> dict | None:
    """What anyone may know about an institute: shown on its sign-in page and in its app header."""
    if org is None:
        return None
    return {
        "id": org.id, "slug": org.slug, "name": org.name,
        "logo_url": f"/api/org/{org.slug}/logo" if org.logo else None,
        "brand_color": org.brand_color,
        "support_email": org.support_email,
        "login_domain": org.login_domain,
        "pdf_upload": bool(org.pdf_upload),   # tutors may build tests from a PDF/image
        "is_school": is_school(org),           # shows the Classes pages
        "curriculum": org.curriculum if is_school(org) else None,   # "cbse" -> Indian wording
    }


def is_school(org: Organisation | None) -> bool:
    """A school using Notenix for Schools. Always False while SCHOOLS_ENABLED is off."""
    return bool(org) and settings.schools_enabled and (org.kind or "institute") == "school"


async def seat_count(org_id: int, db: AsyncSession) -> int:
    """Students who take a seat: active student accounts."""
    return (await db.execute(select(func.count()).select_from(User).where(
        User.org_id == org_id, User.role == "student", User.is_active == True))).scalar() or 0  # noqa: E712


async def seats_left(org: Organisation, db: AsyncSession) -> int | None:
    if org.max_students is None:
        return None
    return max(0, org.max_students - await seat_count(org.id, db))


async def delete_institute(org: Organisation, db: AsyncSession) -> dict:
    """Permanently delete an institute: its people and everything they made or did (tests, sittings,
    marks, notes, homework, payments, enrolments, practice history), then the institute itself.
    Rows elsewhere that only *mention* one of its people (e.g. marked_by) are set to NULL.
    Children go first so the database's foreign keys are never broken. Caller commits."""
    from sqlalchemy import delete, update, or_
    from models import (Test, TestAssignment, TestAttempt, TestRequest, Payment, Enrolment, ClassNote,
                        NoteShare, NotePage, HomeworkSubmission, QuizSession, SatAttempt, SatDrillAnswer,
                        ExamAttempt, ExamDrillAnswer, ExamGoal, HelpRequest, Referral, HOME_ORG_ID)
    if org.id == HOME_ORG_ID:
        raise ValueError("Beyond Tutors can't be deleted.")
    users = select(User.id).where(User.org_id == org.id)
    tests = select(Test.id).where(Test.owner_id.in_(users))
    notes = select(ClassNote.id).where(ClassNote.owner_id.in_(users))
    assigns = select(TestAssignment.id).where(or_(TestAssignment.test_id.in_(tests), TestAssignment.student_id.in_(users)))
    requests = select(TestRequest.id).where(TestRequest.student_id.in_(users))
    people = (await db.execute(select(func.count()).select_from(User).where(User.org_id == org.id))).scalar() or 0
    n_tests = (await db.execute(select(func.count()).select_from(Test).where(Test.owner_id.in_(users)))).scalar() or 0

    await db.execute(delete(TestAttempt).where(or_(TestAttempt.test_id.in_(tests), TestAttempt.student_id.in_(users),
                                                    TestAttempt.assignment_id.in_(assigns))))
    await db.execute(update(TestRequest).where(TestRequest.assignment_id.in_(assigns)).values(assignment_id=None))
    await db.execute(delete(Enrolment).where(or_(Enrolment.user_id.in_(users), Enrolment.payment_id.in_(
        select(Payment.id).where(or_(Payment.user_id.in_(users), Payment.request_id.in_(requests)))))))
    await db.execute(delete(Payment).where(or_(Payment.user_id.in_(users), Payment.request_id.in_(requests))))
    await db.execute(delete(TestRequest).where(TestRequest.student_id.in_(users)))
    await db.execute(delete(TestAssignment).where(TestAssignment.id.in_(assigns)))
    await db.execute(delete(Test).where(Test.owner_id.in_(users)))
    await db.execute(delete(NoteShare).where(or_(NoteShare.note_id.in_(notes), NoteShare.student_id.in_(users))))
    await db.execute(delete(NotePage).where(NotePage.note_id.in_(notes)))
    await db.execute(delete(HomeworkSubmission).where(or_(HomeworkSubmission.note_id.in_(notes),
                                                          HomeworkSubmission.student_id.in_(users))))
    await db.execute(delete(ClassNote).where(ClassNote.owner_id.in_(users)))
    for model in (QuizSession, SatAttempt, SatDrillAnswer, ExamAttempt, ExamDrillAnswer, ExamGoal):
        await db.execute(delete(model).where(model.user_id.in_(users)))
    await db.execute(delete(HelpRequest).where(HelpRequest.student_id.in_(users)))
    # rows outside the institute that only point at one of its people
    await db.execute(update(Referral).where(Referral.user_id.in_(users)).values(user_id=None))
    await db.execute(update(TestAttempt).where(TestAttempt.marked_by.in_(users)).values(marked_by=None))
    await db.execute(update(HomeworkSubmission).where(HomeworkSubmission.marked_by.in_(users)).values(marked_by=None))
    await db.execute(update(HelpRequest).where(HelpRequest.replied_by.in_(users)).values(replied_by=None))
    await db.execute(update(Payment).where(Payment.reviewed_by.in_(users)).values(reviewed_by=None))
    await db.execute(delete(User).where(User.org_id == org.id))
    await db.delete(org)
    return {"people": people, "tests": n_tests}
