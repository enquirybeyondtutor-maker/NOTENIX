from urllib.parse import urlsplit, urlunsplit
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.orm import DeclarativeBase
from config import settings


def _prepare(url: str):
    """Convert to async driver and strip libpq-only query params asyncpg rejects
    (sslmode, channel_binding, etc.). Returns (url, connect_args)."""
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+asyncpg://", 1)
    elif url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+asyncpg://", 1)

    connect_args = {}
    if "asyncpg" in url:
        parts = urlsplit(url)
        had_ssl = "sslmode=require" in (parts.query or "") or "sslmode=verify" in (parts.query or "")
        # drop the entire query string — Neon params (sslmode, channel_binding) are libpq-only
        url = urlunsplit((parts.scheme, parts.netloc, parts.path, "", ""))
        if had_ssl or "neon.tech" in parts.netloc:
            connect_args = {"ssl": True}
    return url, connect_args


DATABASE_URL, connect_args = _prepare(settings.database_url)

# No pool_pre_ping: it costs an extra database round trip on every request, and the database is
# far from the web server. Recycling connections every 4 minutes (before Neon's 5-minute idle
# suspend) keeps them fresh instead.
engine = create_async_engine(DATABASE_URL, echo=False, pool_recycle=240, connect_args=connect_args)
SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


import re as _re

_ADD_COL = _re.compile(r"ALTER TABLE (\w+) ADD COLUMN IF NOT EXISTS (\w+)", _re.I)


class _SafeConn:
    """Skips `ADD COLUMN IF NOT EXISTS` when the column is already there. Even a no-op
    ALTER takes an exclusive table lock on Postgres, which deadlocked against the
    still-running old instance during a zero-downtime deploy."""

    def __init__(self, conn):
        self._c = conn
        self._cols = None

    async def execute(self, stmt, *a, **kw):
        m = _ADD_COL.search(str(stmt))
        if m and self._c.dialect.name == "postgresql":
            from sqlalchemy import text
            if self._cols is None:
                rows = (await self._c.execute(text(
                    "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = current_schema()"
                ))).all()
                self._cols = {(t.lower(), c.lower()) for t, c in rows}
            if (m.group(1).lower(), m.group(2).lower()) in self._cols:
                return None
        return await self._c.execute(stmt, *a, **kw)

    def __getattr__(self, name):
        return getattr(self._c, name)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with SessionLocal() as session:
        yield session


async def init_db():
    import models  # noqa: F401  (register models)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    import asyncio
    for step in (migrate_orgs, run_migrations, migrate_note_kinds, _load_ks3_content):
        for attempt in range(3):  # a deploy can briefly overlap the old instance
            try:
                await step()
                break
            except Exception as e:
                print(f"[migrate] {step.__name__} attempt {attempt + 1} failed: {e}")
                await asyncio.sleep(3)
    await bootstrap_admin()


async def _load_ks3_content():
    from services.ks3_content import sync_content
    stats = await sync_content()
    if any(stats.values()):
        print(f"[ks3-content] {stats}")


async def bootstrap_admin():
    """Create or reset BOOTSTRAP_ADMIN_EMAIL as an admin with BOOTSTRAP_ADMIN_PASSWORD."""
    from sqlalchemy import select
    from models import User
    from security import hash_password

    email = settings.bootstrap_admin_email.strip().lower()
    password = settings.bootstrap_admin_password
    if not email or not password:
        return
    if len(password) < 10:
        print("[bootstrap] BOOTSTRAP_ADMIN_PASSWORD must be at least 10 characters; skipped")
        return
    async with SessionLocal() as db:
        u = (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()
        if not u:
            supers = {e.strip().lower() for e in (settings.super_admin_emails or "").split(",")}
            u = User(email=email, full_name="Notenix" if email in supers else "Beyond Tutors", password_hash="")
            db.add(u)
        u.password_hash = hash_password(password)
        u.role, u.is_active, u.is_verified = "admin", True, True
        u.token_version = (u.token_version or 0) + 1
        await db.commit()
    print(f"[bootstrap] admin ready: {email}")


async def migrate_orgs():
    """Institutes (multi-tenancy): make sure the home organisation (Beyond Tutors, id 1) exists,
    then give every existing account an org_id pointing at it. Additive and idempotent."""
    from sqlalchemy import text
    async with engine.begin() as raw:
        conn = _SafeConn(raw)
        have = (await conn.execute(text("SELECT id FROM organisations WHERE id = 1"))).first()
        if not have:
            domain = (settings.student_id_domain or "beyondtutors.com").strip().lower()
            await conn.execute(text(
                "INSERT INTO organisations (id, slug, name, login_domain, support_email, is_active, created_at) "
                "VALUES (1, 'beyond-tutors', 'Beyond Tutors', :d, :s, :t, CURRENT_TIMESTAMP)"
            ), {"d": domain, "s": settings.support_email, "t": True})
            if engine.dialect.name == "postgresql":  # keep the id sequence past the row we inserted by hand
                await conn.execute(text(
                    "SELECT setval(pg_get_serial_sequence('organisations', 'id'), "
                    "GREATEST((SELECT MAX(id) FROM organisations), 1))"))
        org_cols = [("monthly_fee", "DOUBLE PRECISION", "FLOAT"), ("fee_currency", "VARCHAR(3)", "VARCHAR(3)"),
                    ("pdf_upload", "BOOLEAN DEFAULT FALSE", "BOOLEAN DEFAULT 0"),
                    ("kind", "VARCHAR(20) DEFAULT 'institute'", "VARCHAR(20) DEFAULT 'institute'"),
                    ("curriculum", "VARCHAR(20)", "VARCHAR(20)")]
        if engine.dialect.name == "postgresql":
            await conn.execute(text(
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS org_id INTEGER DEFAULT 1 REFERENCES organisations(id)"))
            await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_users_org_id ON users (org_id)"))
            for col, pg, _ in org_cols:
                await conn.execute(text(f"ALTER TABLE organisations ADD COLUMN IF NOT EXISTS {col} {pg}"))
        else:
            cols = {c[1] for c in (await conn.execute(text("PRAGMA table_info(users)"))).all()}
            if "org_id" not in cols:
                await conn.execute(text("ALTER TABLE users ADD COLUMN org_id INTEGER DEFAULT 1"))
            ocols = {c[1] for c in (await conn.execute(text("PRAGMA table_info(organisations)"))).all()}
            for col, _, lite in org_cols:
                if col not in ocols:
                    await conn.execute(text(f"ALTER TABLE organisations ADD COLUMN {col} {lite}"))
        await conn.execute(text("UPDATE users SET org_id = 1 WHERE org_id IS NULL"))


async def run_migrations():
    """Idempotent, additive-only migrations for columns create_all cannot add to
    pre-existing tables. Safe to run on every boot."""
    from sqlalchemy import text

    dialect = engine.dialect.name  # 'postgresql' | 'sqlite'
    async with engine.begin() as raw:
        conn = _SafeConn(raw)
        if dialect == "postgresql":
            await conn.execute(text(
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) DEFAULT 'student'"
            ))
            await conn.execute(text(
                "UPDATE users SET role = 'student' WHERE role IS NULL"
            ))
            await conn.execute(text(
                "ALTER TABLE tests ADD COLUMN IF NOT EXISTS share_token VARCHAR(64)"
            ))
            await conn.execute(text(
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE"
            ))
            await conn.execute(text(
                "UPDATE users SET is_active = TRUE WHERE is_active IS NULL"
            ))
            # Email-verification columns. is_verified DEFAULT TRUE keeps existing
            # accounts verified; only new signups are set False by register().
            await conn.execute(text(
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT TRUE"
            ))
            await conn.execute(text(
                "UPDATE users SET is_verified = TRUE WHERE is_verified IS NULL"
            ))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_hash VARCHAR(255)"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_expires_at TIMESTAMP"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_attempts INTEGER DEFAULT 0"))
            # Written-answer practice (extended-response). All additive.
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS can_write BOOLEAN DEFAULT FALSE"))
            await conn.execute(text("UPDATE users SET can_write = FALSE WHERE can_write IS NULL"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS name_changed_at TIMESTAMP"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS pro_until TIMESTAMP"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS access_until TIMESTAMP"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS access_kind VARCHAR(20)"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(20)"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER DEFAULT 0"))
            await conn.execute(text("UPDATE users SET token_version = 0 WHERE token_version IS NULL"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS needs_activation BOOLEAN DEFAULT FALSE"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS parent_email VARCHAR(255)"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS parent_phone VARCHAR(30)"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS activated_at TIMESTAMP"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMP"))
            await conn.execute(text("ALTER TABLE tests ADD COLUMN IF NOT EXISTS mode VARCHAR(20) DEFAULT 'mcq'"))
            await conn.execute(text("UPDATE tests SET mode = 'mcq' WHERE mode IS NULL"))
            await conn.execute(text("ALTER TABLE tests ADD COLUMN IF NOT EXISTS is_library BOOLEAN DEFAULT FALSE"))
            await conn.execute(text("UPDATE tests SET is_library = FALSE WHERE is_library IS NULL"))
            await conn.execute(text("ALTER TABLE tests ADD COLUMN IF NOT EXISTS kind VARCHAR(20) DEFAULT 'test'"))
            await conn.execute(text("UPDATE tests SET kind = 'test' WHERE kind IS NULL"))
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'graded'"))
            await conn.execute(text("UPDATE test_attempts SET status = 'graded' WHERE status IS NULL"))
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS marked_by INTEGER"))
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS answer_images JSON"))
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS question_times JSON"))
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS purged_at TIMESTAMP"))
            # Server-anchored timer + draft autosave
            await conn.execute(text("ALTER TABLE test_assignments ADD COLUMN IF NOT EXISTS started_at TIMESTAMP"))
            await conn.execute(text("ALTER TABLE test_assignments ADD COLUMN IF NOT EXISTS draft_answers JSON"))
            await conn.execute(text("ALTER TABLE test_assignments ADD COLUMN IF NOT EXISTS unlock_price DOUBLE PRECISION"))
            await conn.execute(text("ALTER TABLE test_assignments ADD COLUMN IF NOT EXISTS unlock_currency VARCHAR(3)"))
            # Integrity signals
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS focus_lost_count INTEGER DEFAULT 0"))
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS time_away_seconds INTEGER DEFAULT 0"))
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS paste_attempts INTEGER DEFAULT 0"))
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS auto_submitted BOOLEAN DEFAULT FALSE"))
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS ai_flag VARCHAR(20)"))
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS ai_notes TEXT"))
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS copy_attempts INTEGER DEFAULT 0"))
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS fullscreen_exits INTEGER DEFAULT 0"))
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS burst_flags INTEGER DEFAULT 0"))
            await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS excluded_from_analysis BOOLEAN DEFAULT FALSE"))
        elif dialect == "sqlite":
            # SQLite lacks ADD COLUMN IF NOT EXISTS — check PRAGMA first.
            cols = {c[1] for c in (await conn.execute(text("PRAGMA table_info(users)"))).all()}
            if "role" not in cols:
                await conn.execute(text("ALTER TABLE users ADD COLUMN role VARCHAR(20) DEFAULT 'student'"))
            if "is_active" not in cols:
                await conn.execute(text("ALTER TABLE users ADD COLUMN is_active BOOLEAN DEFAULT 1"))
            if "is_verified" not in cols:
                await conn.execute(text("ALTER TABLE users ADD COLUMN is_verified BOOLEAN DEFAULT 1"))
            if "otp_hash" not in cols:
                await conn.execute(text("ALTER TABLE users ADD COLUMN otp_hash VARCHAR(255)"))
            if "otp_expires_at" not in cols:
                await conn.execute(text("ALTER TABLE users ADD COLUMN otp_expires_at TIMESTAMP"))
            if "otp_attempts" not in cols:
                await conn.execute(text("ALTER TABLE users ADD COLUMN otp_attempts INTEGER DEFAULT 0"))
            if "can_write" not in cols:
                await conn.execute(text("ALTER TABLE users ADD COLUMN can_write BOOLEAN DEFAULT 0"))
            if "name_changed_at" not in cols:
                await conn.execute(text("ALTER TABLE users ADD COLUMN name_changed_at TIMESTAMP"))
            if "pro_until" not in cols:
                await conn.execute(text("ALTER TABLE users ADD COLUMN pro_until TIMESTAMP"))
            for col, ddl in [("access_until", "TIMESTAMP"), ("access_kind", "VARCHAR(20)"), ("phone", "VARCHAR(20)"),
                             ("token_version", "INTEGER DEFAULT 0"), ("needs_activation", "BOOLEAN DEFAULT 0"),
                             ("parent_email", "VARCHAR(255)"), ("parent_phone", "VARCHAR(30)"),
                             ("activated_at", "TIMESTAMP"), ("terms_accepted_at", "TIMESTAMP")]:
                if col not in cols:
                    await conn.execute(text(f"ALTER TABLE users ADD COLUMN {col} {ddl}"))
            tcols = {c[1] for c in (await conn.execute(text("PRAGMA table_info(tests)"))).all()}
            if tcols and "share_token" not in tcols:
                await conn.execute(text("ALTER TABLE tests ADD COLUMN share_token VARCHAR(64)"))
            if tcols and "mode" not in tcols:
                await conn.execute(text("ALTER TABLE tests ADD COLUMN mode VARCHAR(20) DEFAULT 'mcq'"))
            if tcols and "is_library" not in tcols:
                await conn.execute(text("ALTER TABLE tests ADD COLUMN is_library BOOLEAN DEFAULT 0"))
            if tcols and "kind" not in tcols:
                await conn.execute(text("ALTER TABLE tests ADD COLUMN kind VARCHAR(20) DEFAULT 'test'"))
            acols = {c[1] for c in (await conn.execute(text("PRAGMA table_info(test_attempts)"))).all()}
            if acols and "status" not in acols:
                await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN status VARCHAR(20) DEFAULT 'graded'"))
            if acols and "marked_by" not in acols:
                await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN marked_by INTEGER"))
            if acols and "answer_images" not in acols:
                await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN answer_images JSON"))
            if acols and "question_times" not in acols:
                await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN question_times JSON"))
            if acols and "purged_at" not in acols:
                await conn.execute(text("ALTER TABLE test_attempts ADD COLUMN purged_at TIMESTAMP"))
            for col, ddl in [
                ("focus_lost_count", "INTEGER DEFAULT 0"), ("time_away_seconds", "INTEGER DEFAULT 0"),
                ("paste_attempts", "INTEGER DEFAULT 0"), ("auto_submitted", "BOOLEAN DEFAULT 0"),
                ("ai_flag", "VARCHAR(20)"), ("ai_notes", "TEXT"),
                ("copy_attempts", "INTEGER DEFAULT 0"), ("fullscreen_exits", "INTEGER DEFAULT 0"),
                ("burst_flags", "INTEGER DEFAULT 0"), ("excluded_from_analysis", "BOOLEAN DEFAULT 0"),
            ]:
                if acols and col not in acols:
                    await conn.execute(text(f"ALTER TABLE test_attempts ADD COLUMN {col} {ddl}"))
            ascols = {c[1] for c in (await conn.execute(text("PRAGMA table_info(test_assignments)"))).all()}
            if ascols and "started_at" not in ascols:
                await conn.execute(text("ALTER TABLE test_assignments ADD COLUMN started_at TIMESTAMP"))
            if ascols and "draft_answers" not in ascols:
                await conn.execute(text("ALTER TABLE test_assignments ADD COLUMN draft_answers JSON"))
            if ascols and "unlock_price" not in ascols:
                await conn.execute(text("ALTER TABLE test_assignments ADD COLUMN unlock_price FLOAT"))
            if ascols and "unlock_currency" not in ascols:
                await conn.execute(text("ALTER TABLE test_assignments ADD COLUMN unlock_currency VARCHAR(3)"))


async def migrate_note_kinds():
    """class_notes.kind / due_at / class_date (homework + lesson link); users billing currency."""
    from sqlalchemy import text
    async with engine.begin() as raw:
        conn = _SafeConn(raw)
        if engine.dialect.name == "postgresql":
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS billing_currency VARCHAR(3)"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_price VARCHAR(40)"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS price_tier VARCHAR(10)"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS ks3_year INTEGER"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_email VARCHAR(255)"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS help_plan VARCHAR(20)"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS help_until TIMESTAMP"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS sg_level VARCHAR(20)"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS help_emails JSON"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_email_at TIMESTAMP"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS ks3_trial_started_at TIMESTAMP"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS ks3_emails JSON"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS trial_courses JSON"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS partial_lock JSON"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS ks3_track VARCHAR(8)"))
            await conn.execute(text("ALTER TABLE class_notes ADD COLUMN IF NOT EXISTS ks3_track VARCHAR(8)"))
            await conn.execute(text("ALTER TABLE tests ADD COLUMN IF NOT EXISTS ks3_slot VARCHAR(20)"))
            await conn.execute(text("ALTER TABLE class_notes ADD COLUMN IF NOT EXISTS kind VARCHAR(20) DEFAULT 'notes'"))
            await conn.execute(text("ALTER TABLE class_notes ADD COLUMN IF NOT EXISTS due_at TIMESTAMP"))
            await conn.execute(text("ALTER TABLE class_notes ADD COLUMN IF NOT EXISTS class_date VARCHAR(10)"))
            await conn.execute(text("ALTER TABLE class_notes ADD COLUMN IF NOT EXISTS ks3_year INTEGER"))
            await conn.execute(text("ALTER TABLE class_notes ADD COLUMN IF NOT EXISTS ks3_key VARCHAR(60)"))
            await conn.execute(text("ALTER TABLE class_notes ADD COLUMN IF NOT EXISTS solution_name VARCHAR(255)"))
            await conn.execute(text("ALTER TABLE class_notes ADD COLUMN IF NOT EXISTS solution_data TEXT"))
            await conn.execute(text("ALTER TABLE note_shares ADD COLUMN IF NOT EXISTS seen_at TIMESTAMP"))
            await conn.execute(text("ALTER TABLE class_notes ADD COLUMN IF NOT EXISTS printable BOOLEAN DEFAULT FALSE"))
            await conn.execute(text("ALTER TABLE note_shares ADD COLUMN IF NOT EXISTS print_count INTEGER DEFAULT 0"))
            await conn.execute(text("ALTER TABLE note_shares ADD COLUMN IF NOT EXISTS printed_at TIMESTAMP"))
            await conn.execute(text("ALTER TABLE payments ADD COLUMN IF NOT EXISTS course VARCHAR(60)"))
            await conn.execute(text("ALTER TABLE payments ADD COLUMN IF NOT EXISTS payer_dob VARCHAR(10)"))
            await conn.execute(text("ALTER TABLE payments ADD COLUMN IF NOT EXISTS payer_country VARCHAR(60)"))
            await conn.execute(text("ALTER TABLE payments ADD COLUMN IF NOT EXISTS gateway_order_id VARCHAR(40)"))
            await conn.execute(text("ALTER TABLE payments ADD COLUMN IF NOT EXISTS gateway_payment_id VARCHAR(40)"))
            await conn.execute(text("ALTER TABLE payments ADD COLUMN IF NOT EXISTS price_gbp FLOAT"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS sat_since TIMESTAMP"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS sat_test_date VARCHAR(10)"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS sat_target INTEGER"))
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS sat_emails JSON"))
            # CBSE Board Pass (services/cbse.py): the pass end date, and what a family chose and paid.
            await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS board_pass_until TIMESTAMP"))
            await conn.execute(text("ALTER TABLE referrals ADD COLUMN IF NOT EXISTS choice VARCHAR(20)"))
            await conn.execute(text("ALTER TABLE referrals ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMP"))
            await conn.execute(text("ALTER TABLE referrals ADD COLUMN IF NOT EXISTS upi_txn VARCHAR(40)"))
            await conn.execute(text("ALTER TABLE referrals ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id)"))
        else:
            ucols = {c[1] for c in (await conn.execute(text("PRAGMA table_info(users)"))).all()}
            if "billing_currency" not in ucols:
                await conn.execute(text("ALTER TABLE users ADD COLUMN billing_currency VARCHAR(3)"))
            if "terms_price" not in ucols:
                await conn.execute(text("ALTER TABLE users ADD COLUMN terms_price VARCHAR(40)"))
            if "price_tier" not in ucols:
                await conn.execute(text("ALTER TABLE users ADD COLUMN price_tier VARCHAR(10)"))
            for col, typ in (("ks3_year", "INTEGER"), ("ks3_trial_started_at", "TIMESTAMP"), ("ks3_emails", "JSON"), ("trial_courses", "JSON"), ("partial_lock", "JSON"),
                             ("ks3_track", "VARCHAR(8)"),
                             ("notify_email", "VARCHAR(255)"), ("notify_email_at", "TIMESTAMP"),
                             ("help_plan", "VARCHAR(20)"), ("help_until", "TIMESTAMP"), ("sg_level", "VARCHAR(20)"),
                             ("help_emails", "JSON"), ("sat_since", "TIMESTAMP"), ("sat_test_date", "VARCHAR(10)"),
                             ("sat_target", "INTEGER"), ("sat_emails", "JSON"), ("board_pass_until", "TIMESTAMP")):
                if col not in ucols:
                    await conn.execute(text(f"ALTER TABLE users ADD COLUMN {col} {typ}"))
            rcols = {c[1] for c in (await conn.execute(text("PRAGMA table_info(referrals)"))).all()}
            for col, typ in (("choice", "VARCHAR(20)"), ("claimed_at", "TIMESTAMP"), ("upi_txn", "VARCHAR(40)"),
                             ("user_id", "INTEGER")):
                if rcols and col not in rcols:
                    await conn.execute(text(f"ALTER TABLE referrals ADD COLUMN {col} {typ}"))
            tcols = {c[1] for c in (await conn.execute(text("PRAGMA table_info(tests)"))).all()}
            if "ks3_slot" not in tcols:
                await conn.execute(text("ALTER TABLE tests ADD COLUMN ks3_slot VARCHAR(20)"))
            cols = {c[1] for c in (await conn.execute(text("PRAGMA table_info(class_notes)"))).all()}
            if "kind" not in cols:
                await conn.execute(text("ALTER TABLE class_notes ADD COLUMN kind VARCHAR(20) DEFAULT 'notes'"))
            if "due_at" not in cols:
                await conn.execute(text("ALTER TABLE class_notes ADD COLUMN due_at TIMESTAMP"))
            if "class_date" not in cols:
                await conn.execute(text("ALTER TABLE class_notes ADD COLUMN class_date VARCHAR(10)"))
            if "ks3_year" not in cols:
                await conn.execute(text("ALTER TABLE class_notes ADD COLUMN ks3_year INTEGER"))
            if "ks3_track" not in cols:
                await conn.execute(text("ALTER TABLE class_notes ADD COLUMN ks3_track VARCHAR(8)"))
            if "ks3_key" not in cols:
                await conn.execute(text("ALTER TABLE class_notes ADD COLUMN ks3_key VARCHAR(60)"))
            if "solution_name" not in cols:
                await conn.execute(text("ALTER TABLE class_notes ADD COLUMN solution_name VARCHAR(255)"))
            if "solution_data" not in cols:
                await conn.execute(text("ALTER TABLE class_notes ADD COLUMN solution_data TEXT"))
            if "printable" not in cols:
                await conn.execute(text("ALTER TABLE class_notes ADD COLUMN printable BOOLEAN DEFAULT 0"))
            scols = {c[1] for c in (await conn.execute(text("PRAGMA table_info(note_shares)"))).all()}
            if "seen_at" not in scols:
                await conn.execute(text("ALTER TABLE note_shares ADD COLUMN seen_at TIMESTAMP"))
            if "print_count" not in scols:
                await conn.execute(text("ALTER TABLE note_shares ADD COLUMN print_count INTEGER DEFAULT 0"))
            if "printed_at" not in scols:
                await conn.execute(text("ALTER TABLE note_shares ADD COLUMN printed_at TIMESTAMP"))
            pcols = {c[1] for c in (await conn.execute(text("PRAGMA table_info(payments)"))).all()}
            if "course" not in pcols:
                await conn.execute(text("ALTER TABLE payments ADD COLUMN course VARCHAR(60)"))
            if "payer_dob" not in pcols:
                await conn.execute(text("ALTER TABLE payments ADD COLUMN payer_dob VARCHAR(10)"))
            if "payer_country" not in pcols:
                await conn.execute(text("ALTER TABLE payments ADD COLUMN payer_country VARCHAR(60)"))
            for col in ("gateway_order_id", "gateway_payment_id"):
                if col not in pcols:
                    await conn.execute(text(f"ALTER TABLE payments ADD COLUMN {col} VARCHAR(40)"))
            if "price_gbp" not in pcols:
                await conn.execute(text("ALTER TABLE payments ADD COLUMN price_gbp FLOAT"))
