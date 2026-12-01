"""Institutes (organisations): helpers shared by routers/org.py, routers/auth.py and security.py.

Every user belongs to one organisation. Organisation 1 is Beyond Tutors / Notenix itself (HOME_ORG_ID);
every other one is a tutoring company using Notenix under its own name. Their login IDs are always
name@<slug>.notenix.com, so they are unique across Notenix and never mistaken for a real inbox.
"""
import base64
import re

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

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
    }


async def seat_count(org_id: int, db: AsyncSession) -> int:
    """Students who take a seat: active student accounts."""
    return (await db.execute(select(func.count()).select_from(User).where(
        User.org_id == org_id, User.role == "student", User.is_active == True))).scalar() or 0  # noqa: E712


async def seats_left(org: Organisation, db: AsyncSession) -> int | None:
    if org.max_students is None:
        return None
    return max(0, org.max_students - await seat_count(org.id, db))
