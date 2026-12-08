"""Stops password guessing on /auth/login.

Counted per login ID (not per IP: a whole classroom signs in from one school IP, and behind
Vercel's rewrite the IP Render sees is not the student's anyway). After LOGIN_MAX_FAILURES wrong
passwords within LOGIN_WINDOW_MINUTES, that ID is refused for LOGIN_LOCK_MINUTES, even with the
right password. A successful sign-in clears the count. IDs that don't exist are counted the same
way, so the lock never reveals whether an account exists.

Kept in memory: fine for one backend instance. A restart clears every count (harmless). If the
backend is ever scaled to several instances, move this into the database or Redis.
"""
import time

from config import settings

_failures: dict[str, list[float]] = {}   # login id -> times of recent wrong passwords
_locked_until: dict[str, float] = {}     # login id -> time the lock ends


def _key(login: str) -> str:
    return (login or "").strip().lower()


def _prune(now: float) -> None:
    """Drop stale entries so the dicts can't grow without bound."""
    window = settings.login_window_minutes * 60
    for k in [k for k, t in _locked_until.items() if t <= now]:
        del _locked_until[k]
    for k in list(_failures):
        recent = [t for t in _failures[k] if now - t < window]
        if recent:
            _failures[k] = recent
        else:
            del _failures[k]


def seconds_locked(login: str) -> int:
    """Seconds left on this ID's lock; 0 = may try."""
    until = _locked_until.get(_key(login))
    if not until:
        return 0
    left = until - time.monotonic()
    return int(left) + 1 if left > 0 else 0


def record_failure(login: str) -> None:
    now = time.monotonic()
    if len(_failures) > 10_000:
        _prune(now)
    k = _key(login)
    window = settings.login_window_minutes * 60
    recent = [t for t in _failures.get(k, []) if now - t < window] + [now]
    if len(recent) >= settings.login_max_failures:
        _locked_until[k] = now + settings.login_lock_minutes * 60
        _failures.pop(k, None)
    else:
        _failures[k] = recent


def record_success(login: str) -> None:
    k = _key(login)
    _failures.pop(k, None)
    _locked_until.pop(k, None)


def clear(login: str | None = None) -> None:
    """Admin password reset (one ID) or tests (everything)."""
    if login is None:
        _failures.clear()
        _locked_until.clear()
    else:
        record_success(login)


def locked_message(seconds: int) -> str:
    mins = max(1, (seconds + 59) // 60)
    return (f"Too many wrong passwords for this user ID. Please wait {mins} minute{'s' if mins != 1 else ''} "
            "and try again, or ask your tutor to reset your password.")
