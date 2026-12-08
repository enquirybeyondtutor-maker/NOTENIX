"""Sign-in protection: repeated wrong passwords lock that login ID for a while.

Run from backend/:  python -m pytest tests/test_login_guard.py -q
Uses a throwaway SQLite database; never touches the real one.
"""
import asyncio
import os
import sys
import tempfile
from pathlib import Path

_tmp = tempfile.mkdtemp()
os.environ.setdefault("DATABASE_URL", f"sqlite+aiosqlite:///{Path(_tmp, 'login_guard.db').as_posix()}")
os.environ.setdefault("SECRET_KEY", "test-secret")
for k in ("RESEND_API_KEY", "BREVO_API_KEY", "SMTP_PASSWORD", "ANTHROPIC_API_KEY"):
    os.environ.setdefault(k, "")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx  # noqa: E402
import pytest  # noqa: E402

from config import settings  # noqa: E402
from database import init_db, SessionLocal  # noqa: E402
from main import app  # noqa: E402
from models import User  # noqa: E402
from security import hash_password  # noqa: E402
from services import login_guard  # noqa: E402

PW = "right-pass-1"


@pytest.fixture(scope="module", autouse=True)
def seeded():
    async def build():
        await init_db()
        async with SessionLocal() as db:
            for email in ("guard.kid@beyondtutors.com", "guard.other@beyondtutors.com"):
                db.add(User(email=email, full_name="Guard Test", role="student", password_hash=hash_password(PW),
                            org_id=1, is_verified=True, is_active=True))
            await db.commit()
    asyncio.run(build())


@pytest.fixture(autouse=True)
def small_limits(monkeypatch):
    monkeypatch.setattr(settings, "login_max_failures", 3)
    monkeypatch.setattr(settings, "login_window_minutes", 15)
    monkeypatch.setattr(settings, "login_lock_minutes", 15)
    login_guard.clear()
    yield
    login_guard.clear()


async def _post(c, login, password):
    return await c.post("/auth/login", data={"username": login, "password": password})


def _run(coro_fn):
    async def go():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
            await coro_fn(c)
    asyncio.run(go())


def test_locks_after_repeated_wrong_passwords():
    async def body(c):
        for _ in range(3):
            assert (await _post(c, "guard.kid@beyondtutors.com", "wrong")).status_code == 401
        r = await _post(c, "guard.kid@beyondtutors.com", PW)          # right password, still locked
        assert r.status_code == 429, r.text
        assert "Too many wrong passwords" in r.json()["detail"]
        assert int(r.headers["Retry-After"]) > 0
        # Case and spaces don't dodge the lock
        assert (await _post(c, "  GUARD.KID@beyondtutors.com ", PW)).status_code == 429
        # Other accounts are unaffected (a classroom shares one IP)
        assert (await _post(c, "guard.other@beyondtutors.com", PW)).status_code == 200
    _run(body)


def test_success_resets_the_count():
    async def body(c):
        for _ in range(2):
            assert (await _post(c, "guard.kid@beyondtutors.com", "wrong")).status_code == 401
        assert (await _post(c, "guard.kid@beyondtutors.com", PW)).status_code == 200
        for _ in range(2):
            assert (await _post(c, "guard.kid@beyondtutors.com", "wrong")).status_code == 401
        assert (await _post(c, "guard.kid@beyondtutors.com", PW)).status_code == 200
    _run(body)


def test_unknown_ids_lock_the_same_way():
    """Same answers for a made-up ID, so the lock doesn't reveal which IDs exist."""
    async def body(c):
        for _ in range(3):
            assert (await _post(c, "nobody@beyondtutors.com", "x")).status_code == 401
        assert (await _post(c, "nobody@beyondtutors.com", "x")).status_code == 429
    _run(body)


def test_lock_expires_and_reset_unlocks(monkeypatch):
    for _ in range(3):
        login_guard.record_failure("a@b.com")
    assert login_guard.seconds_locked("a@b.com") > 0
    login_guard.clear("A@B.com")                       # what a tutor's password reset does
    assert login_guard.seconds_locked("a@b.com") == 0

    for _ in range(3):
        login_guard.record_failure("a@b.com")
    real = login_guard.time.monotonic
    monkeypatch.setattr(login_guard.time, "monotonic", lambda: real() + 15 * 60 + 1)
    assert login_guard.seconds_locked("a@b.com") == 0
