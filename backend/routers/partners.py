"""Campus partners: college students apply on /earn, an admin approves them by hand and
Notenix issues their referral code (first name + last two phone digits, e.g. RAHUL47).
Families ask for a CBSE board pass on /boards (with or without a code) and pay by UPI. When an
admin confirms the payment, the partner's commission is fixed (every 5th student doubled) and it
joins that evening's payout list. Partners sign in to /earn/me with a code sent to their email."""
import re
from datetime import datetime, timedelta
from html import escape

from fastapi import APIRouter, Depends, HTTPException, Header
from jose import jwt, JWTError
from pydantic import BaseModel
from sqlalchemy import select, or_, func
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from database import get_db
from models import Partner, Referral
from security import require_admin, hash_password, verify_password, ALGORITHM
from services.email import _deliver, in_background, notify_admins, generate_otp, send_notice
from services import mail_template as T
from services import cbse
from routers.payments import payment_accounts
from urllib.parse import quote

router = APIRouter(prefix="/partners", tags=["partners"])

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
UPI_RE = re.compile(r"^[A-Za-z0-9.\-_]{2,64}@[A-Za-z][A-Za-z0-9.\-]{1,30}$")


def _digits(phone: str | None) -> str:
    return re.sub(r"\D", "", phone or "")


def _norm_phone(phone: str) -> str:
    """Store Indian numbers as +91XXXXXXXXXX; leave anything else as typed digits with +."""
    d = _digits(phone)
    if len(d) == 10:
        d = "91" + d
    elif len(d) == 11 and d.startswith("0"):
        d = "91" + d[1:]
    return "+" + d


def code_stem(full_name: str, phone: str) -> str:
    """RAHUL47: the first name in capitals (A–Z only, up to 8 letters) + the phone's last two digits."""
    first = (full_name or "").strip().split()[0] if (full_name or "").strip() else ""
    letters = re.sub(r"[^A-Z]", "", first.upper())[:8] or "NX"
    return letters + _digits(phone)[-2:]


async def issue_code(db: AsyncSession, full_name: str, phone: str) -> str:
    """The stem if it's free, else the stem + A, B, C… (RAHUL47, RAHUL47A, RAHUL47B…)."""
    stem = code_stem(full_name, phone)
    taken = {c for (c,) in (await db.execute(
        select(Partner.code).where(Partner.code.like(f"{stem}%")))).all() if c}
    if stem not in taken:
        return stem
    for ch in "ABCDEFGHIJKLMNOPQRSTUVWXYZ":
        if stem + ch not in taken:
            return stem + ch
    raise HTTPException(409, "Couldn't make a unique code for this name. Set one by hand.")


def _row(p: Partner) -> dict:
    return {
        "id": p.id, "full_name": p.full_name, "email": p.email, "whatsapp": p.whatsapp,
        "college": p.college, "city": p.city, "upi_id": p.upi_id, "status": p.status,
        "code": p.code, "admin_note": p.admin_note,
        "created_at": p.created_at.isoformat() if p.created_at else None,
        "approved_at": p.approved_at.isoformat() if p.approved_at else None,
    }


class ApplyIn(BaseModel):
    full_name: str
    email: str
    whatsapp: str
    college: str
    city: str | None = None
    upi_id: str


@router.post("/apply")
async def apply(data: ApplyIn, db: AsyncSession = Depends(get_db)):
    name = " ".join(data.full_name.split())[:120]
    email = data.email.strip().lower()[:255]
    college = " ".join(data.college.split())[:160]
    city = (" ".join((data.city or "").split())[:80]) or None
    upi = data.upi_id.strip()[:80]
    if len(name) < 2 or not re.search(r"[A-Za-z]", name):
        raise HTTPException(422, "Please enter your full name.")
    if not EMAIL_RE.match(email):
        raise HTTPException(422, "Please enter a valid email address.")
    if not (10 <= len(_digits(data.whatsapp)) <= 15):
        raise HTTPException(422, "Please enter a valid WhatsApp number, e.g. 98765 43210.")
    if len(college) < 2:
        raise HTTPException(422, "Please enter your college.")
    if not UPI_RE.match(upi):
        raise HTTPException(422, "Please enter a valid UPI ID, e.g. rahul@okaxis.")
    phone = _norm_phone(data.whatsapp)

    existing = (await db.execute(select(Partner).where(
        or_(Partner.email == email, Partner.whatsapp == phone)))).scalars().first()
    if existing:
        if existing.status == "approved":
            raise HTTPException(409, "You're already a Notenix partner. Your code was sent to your email.")
        if existing.status == "pending":
            raise HTTPException(409, "We already have your application. We'll be in touch within 24 hours.")
        raise HTTPException(409, "This email or number has applied before. Write to support@notenix.com.")

    p = Partner(full_name=name, email=email, whatsapp=phone, college=college, city=city, upi_id=upi)
    db.add(p)
    await db.commit()
    in_background(notify_admins(
        f"New campus partner: {name}", f"{name} from {college} wants to become a Notenix partner.",
        "/admin/partners", [("Name", name), ("College", college), ("WhatsApp", phone), ("Email", email)]))
    return {"ok": True}


@router.get("")
async def list_partners(_: object = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(Partner).order_by(Partner.created_at.desc()))).scalars().all()
    return [_row(p) for p in rows]


async def _send_code_email(p: Partner) -> None:
    first = T.first_name(p.full_name)
    heading = f"You're in, {first}! Your code is {p.code}"
    body = (T.para(f"Welcome to Notenix Campus Partners. Share your code with CBSE Class 10 and 12 "
                   f"students you know. When they join Notenix with it, you earn ₹75–₹200 for each "
                   f"student, paid to your UPI ({escape(p.upi_id)}) the same day. Every 5th student pays double. "
                   f"Your dashboard has ready-made WhatsApp messages and a status poster with your code: "
                   f"sign in with this email address.")
            + T.info_table([("Your code", f"<b>{escape(p.code or '')}</b>"),
                            ("Paid to", escape(p.upi_id))]))
    html = T.layout(preheader=f"Your Notenix partner code: {p.code}", heading=heading, body=body,
                    buttons=[(T.site("/earn/me"), "Open your dashboard")], tagline="Campus Partners")
    text = (f"{heading}\n\nShare {p.code} with CBSE Class 10 and 12 students. You earn ₹75–₹200 per "
            f"student, paid to {p.upi_id} the same day.\nYour dashboard has ready-made messages and your poster "
            f"(sign in with this email): {T.site('/earn/me')}" + T.text_footer())
    await _deliver(p.email, heading, html, text)


class ApproveIn(BaseModel):
    note: str | None = None


@router.post("/{pid}/approve")
async def approve(pid: int, data: ApproveIn | None = None, _: object = Depends(require_admin),
                  db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, pid)
    if not p:
        raise HTTPException(404, "Partner not found.")
    if p.status == "approved" and p.code:
        return _row(p)
    p.code = p.code or await issue_code(db, p.full_name, p.whatsapp)
    p.status = "approved"
    p.approved_at = datetime.utcnow()
    if data and data.note:
        p.admin_note = data.note.strip()[:1000]
    await db.commit()
    in_background(_send_code_email(p))
    return _row(p)


@router.post("/{pid}/reject")
async def reject(pid: int, data: ApproveIn | None = None, _: object = Depends(require_admin),
                 db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, pid)
    if not p:
        raise HTTPException(404, "Partner not found.")
    if p.status == "approved":
        raise HTTPException(409, "This partner already has a code.")
    p.status = "rejected"
    if data and data.note:
        p.admin_note = data.note.strip()[:1000]
    await db.commit()
    return _row(p)


# ---------------------------------------------------------------- public: config, codes, leaderboard

def _inr_accounts() -> list[dict]:
    accts = payment_accounts()
    inr = [a for a in accts if (a.get("currency") or "").upper() == "INR"]
    return inr or accts


@router.get("/config")
async def config():
    return {
        "packs": [{"key": k, **v, "options": [{"key": o[0], "label": o[1]} for o in cbse.OPTIONS[k]]}
                  for k, v in cbse.PACKS.items()],
        "marked_per_course": cbse.MARKED_PER_COURSE,
        "season_end": cbse.SEASON_END.date().isoformat(),
        "board_start": cbse.BOARD_START.isoformat(),
        "bonus_every": cbse.BONUS_EVERY,
        "certificate_at": cbse.CERTIFICATE_AT,
        "free_paper_url": settings.free_cbse_paper_url or None,
    }


async def _partner_by_code(db: AsyncSession, code: str | None) -> Partner | None:
    c = re.sub(r"[^A-Z0-9]", "", (code or "").upper())[:20]
    if not c:
        return None
    return (await db.execute(select(Partner).where(
        func.upper(Partner.code) == c, Partner.status == "approved"))).scalars().first()


@router.get("/code/{code}")
async def check_code(code: str, db: AsyncSession = Depends(get_db)):
    p = await _partner_by_code(db, code)
    return {"valid": bool(p), "code": p.code if p else None, "first_name": T.first_name(p.full_name) if p else None}


@router.get("/leaderboard")
async def leaderboard(db: AsyncSession = Depends(get_db)):
    """Top partners by students paid in the last 7 days: first name and college only."""
    since = datetime.utcnow() - timedelta(days=7)
    rows = (await db.execute(
        select(Partner.full_name, Partner.college, func.count(Referral.id).label("n"))
        .join(Referral, Referral.partner_id == Partner.id)
        .where(Referral.status == "paid", Referral.paid_at >= since)
        .group_by(Partner.id, Partner.full_name, Partner.college)
        .order_by(func.count(Referral.id).desc()).limit(10))).all()
    return [{"name": T.first_name(n), "college": c, "students": int(k)} for n, c, k in rows]


# ---------------------------------------------------------------- public: a family asks for a pass

class ReferralIn(BaseModel):
    parent_name: str
    student_name: str
    whatsapp: str
    email: str | None = None
    pack: str
    choice: str | None = None
    code: str | None = None


def _reference(r: Referral) -> str:
    return f"NX-C{r.id}"


# A UPI ID is name@handle with no dot in the handle (okaxis, ybl, oksbi…), so an email
# address (name@gmail.com) is never taken for one.
_UPI_RE = re.compile(r"^[A-Za-z0-9.\-_]{2,256}@[A-Za-z][A-Za-z0-9]{1,63}$")


def _upi_id() -> str | None:
    """The Google Pay Business UPI ID: CBSE_UPI_ID if set, else the first UPI ID found in
    PAYMENT_ACCOUNTS (India accounts first), whatever the detail is labelled (UPI ID, VPA, GPay…)."""
    if _UPI_RE.match((settings.cbse_upi_id or "").strip()):
        return settings.cbse_upi_id.strip()
    accts = payment_accounts()
    inr = [a for a in accts if (a.get("currency") or "").upper() == "INR"]
    for a in inr + [a for a in accts if a not in inr]:
        for v in (a.get("details") or {}).values():
            if isinstance(v, str) and _UPI_RE.match(v.strip()):
                return v.strip()
    return None


def _upi(r: Referral) -> dict | None:
    """A UPI payment link (opens Google Pay or any UPI app with the amount and reference
    filled in) for this request. The same link is shown as a QR code on computers."""
    pa = _upi_id()
    if not pa:
        return None
    ref = _reference(r)
    name = settings.cbse_upi_name or "Notenix"   # Google Pay shows the account's registered name anyway
    uri = (f"upi://pay?pa={quote(pa, safe='@.')}&pn={quote(name)}&am={r.price}.00&cu=INR"
           f"&tn={quote(ref + ' Notenix Board Pass')}&tr={quote(ref)}")
    return {"upi_id": pa, "payee": name, "amount": r.price, "reference": ref, "uri": uri}


@router.post("/referrals")
async def create_referral(data: ReferralIn, db: AsyncSession = Depends(get_db)):
    pack = cbse.PACKS.get(data.pack)
    if not pack:
        raise HTTPException(422, "Please choose a pack.")
    opt = cbse.option(data.pack, data.choice)
    if not opt:
        raise HTTPException(422, "Please choose the subject(s).")
    parent = " ".join(data.parent_name.split())[:120]
    student = " ".join(data.student_name.split())[:120]
    email = (data.email or "").strip().lower()[:255] or None
    if len(parent) < 2 or len(student) < 2:
        raise HTTPException(422, "Please enter the parent's and the student's names.")
    if not (10 <= len(_digits(data.whatsapp)) <= 15):
        raise HTTPException(422, "Please enter a valid WhatsApp number, e.g. 98765 43210.")
    if email and not EMAIL_RE.match(email):
        raise HTTPException(422, "Please enter a valid email address, or leave it blank.")
    phone = _norm_phone(data.whatsapp)

    partner = None
    if (data.code or "").strip():
        partner = await _partner_by_code(db, data.code)
        if not partner:
            raise HTTPException(422, "That code isn't valid. Check it with the person who shared it, or leave it blank.")
        if partner.whatsapp == phone or (email and partner.email == email):
            raise HTTPException(422, "Partners can't use their own code.")

    discount = pack["discount"] if partner else 0
    r = Referral(partner_id=partner.id if partner else None, code=partner.code if partner else None,
                 parent_name=parent, student_name=student, whatsapp=phone, email=email,
                 pack=data.pack, choice=opt[0], price=pack["price"] - discount, discount=discount)
    db.add(r)
    await db.commit()
    in_background(notify_admins(
        f"CBSE pass request: {student} ({pack['label']}, {opt[1]})",
        f"{parent} asked for the {pack['label']} pass ({opt[1]}) and will pay ₹{r.price} by Google Pay / UPI.",
        "/admin/partners", [("Student", student), ("Parent", parent), ("WhatsApp", phone),
                            ("Amount", f"₹{r.price}"), ("Reference", _reference(r)),
                            ("Partner code", r.code or "none")]))
    return {"id": r.id, "reference": _reference(r), "amount": r.price, "discount": discount,
            "pack": pack["label"], "subjects": opt[1], "code": r.code, "upi": _upi(r), "accounts": _inr_accounts()}


class ClaimIn(BaseModel):
    reference: str
    upi_txn: str | None = None


@router.post("/referrals/{rid}/claim")
async def claim_paid(rid: int, data: ClaimIn, db: AsyncSession = Depends(get_db)):
    """The family says they've paid: flag it for the team to check in Google Pay Business."""
    r = await db.get(Referral, rid)
    if not r or data.reference.strip().upper() != _reference(r):
        raise HTTPException(404, "Request not found.")
    if r.status not in ("new", "claimed"):
        return {"ok": True, "status": r.status}
    txn = re.sub(r"[^A-Za-z0-9]", "", data.upi_txn or "")[:40] or None
    r.status, r.claimed_at, r.upi_txn = "claimed", datetime.utcnow(), txn or r.upi_txn
    await db.commit()
    in_background(notify_admins(
        f"Payment to check: {_reference(r)} ₹{r.price}",
        f"{r.parent_name} says they've paid ₹{r.price} for {r.student_name}'s CBSE Board Pass. "
        f"Check Google Pay Business, then confirm it in Notenix.",
        "/admin/partners", [("Reference", _reference(r)), ("Amount", f"₹{r.price}"),
                            ("UPI reference", r.upi_txn or "not given"), ("WhatsApp", r.whatsapp)]))
    return {"ok": True, "status": r.status}


# ---------------------------------------------------------------- partner sign-in and dashboard

def _partner_token(p: Partner) -> str:
    exp = datetime.utcnow() + timedelta(days=30)
    return jwt.encode({"sub": f"p{p.id}", "typ": "partner", "exp": exp}, settings.secret_key, algorithm=ALGORITHM)


async def current_partner(authorization: str | None = Header(None), db: AsyncSession = Depends(get_db)) -> Partner:
    exc = HTTPException(401, "Please sign in again.")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise exc
    try:
        payload = jwt.decode(authorization[7:], settings.secret_key, algorithms=[ALGORITHM])
        if payload.get("typ") != "partner":
            raise exc
        pid = int(str(payload.get("sub", ""))[1:])
    except (JWTError, ValueError):
        raise exc
    p = await db.get(Partner, pid)
    if not p or p.status != "approved":
        raise exc
    return p


class LoginIn(BaseModel):
    email: str


@router.post("/login")
async def login(data: LoginIn, db: AsyncSession = Depends(get_db)):
    email = data.email.strip().lower()
    p = (await db.execute(select(Partner).where(Partner.email == email))).scalars().first()
    out = {"ok": True}
    if p and p.status == "approved":   # same answer either way, so emails can't be probed
        code = generate_otp()
        p.otp_hash = hash_password(code)
        p.otp_expires_at = datetime.utcnow() + timedelta(minutes=settings.otp_expiry_minutes)
        p.otp_attempts = 0
        await db.commit()
        mins = settings.otp_expiry_minutes
        heading = "Your Notenix partner sign-in code"
        html = T.layout(preheader=f"{code} is your sign-in code", heading=heading,
                        body=T.para("Enter this code on notenix.com to open your partner dashboard.") + T.code_box(code, mins),
                        tagline="Campus Partners")
        in_background(_deliver(p.email, f"{code} is your Notenix partner sign-in code", html,
                               f"{heading}: {code} (expires in {mins} minutes)" + T.text_footer()))
        if settings.dev_expose_otp:  # DEV ONLY
            out["dev_code"] = code
    return out


class VerifyIn(BaseModel):
    email: str
    code: str


@router.post("/login/verify")
async def verify(data: VerifyIn, db: AsyncSession = Depends(get_db)):
    p = (await db.execute(select(Partner).where(Partner.email == data.email.strip().lower()))).scalars().first()
    bad = HTTPException(400, "That code is wrong or has expired. Ask for a new one.")
    if not p or p.status != "approved" or not p.otp_hash or not p.otp_expires_at:
        raise bad
    if p.otp_expires_at < datetime.utcnow() or (p.otp_attempts or 0) >= settings.otp_max_attempts:
        raise bad
    if not verify_password(data.code.strip(), p.otp_hash):
        p.otp_attempts = (p.otp_attempts or 0) + 1
        await db.commit()
        raise bad
    p.otp_hash, p.otp_expires_at, p.otp_attempts = None, None, 0
    await db.commit()
    return {"token": _partner_token(p)}


@router.get("/me")
async def me(p: Partner = Depends(current_partner), db: AsyncSession = Depends(get_db)):
    refs = (await db.execute(select(Referral).where(Referral.partner_id == p.id)
                             .order_by(Referral.created_at.desc()))).scalars().all()
    paid = [r for r in refs if r.status == "paid"]
    today = datetime.utcnow().date()
    return {
        "full_name": p.full_name, "code": p.code, "college": p.college, "upi_id": p.upi_id,
        "students_paid": len(paid),
        "students_waiting": sum(1 for r in refs if r.status in ("new", "claimed")),
        "earned_total": sum(r.commission for r in paid),
        "earned_today": sum(r.commission for r in paid if r.paid_at and r.paid_at.date() == today),
        "owed": sum(r.commission for r in paid if r.payout_status == "owed"),
        "paid_out": sum(r.commission for r in paid if r.payout_status == "paid_out"),
        "bonus_every": cbse.BONUS_EVERY,
        "towards_bonus": len(paid) % cbse.BONUS_EVERY,
        "certificate_at": cbse.CERTIFICATE_AT,
        "certificate": len(paid) >= cbse.CERTIFICATE_AT,
        "since": p.approved_at.isoformat() if p.approved_at else None,
        "referrals": [{
            "student": T.first_name(r.student_name), "pack": cbse.PACKS.get(r.pack, {}).get("label", r.pack),
            "status": r.status, "commission": r.commission, "is_bonus": r.is_bonus,
            "payout_status": r.payout_status, "created_at": r.created_at.isoformat() if r.created_at else None,
        } for r in refs],
    }


# ---------------------------------------------------------------- admin: confirm payments, pay partners

def _ref_row(r: Referral, partners: dict) -> dict:
    p = partners.get(r.partner_id) if r.partner_id else None
    return {
        "id": r.id, "reference": _reference(r), "parent_name": r.parent_name, "student_name": r.student_name,
        "whatsapp": r.whatsapp, "email": r.email, "pack": r.pack,
        "pack_label": cbse.PACKS.get(r.pack, {}).get("label", r.pack),
        "subjects": (cbse.option(r.pack, r.choice) or (None, r.choice or "", []))[1],
        "claimed_at": r.claimed_at.isoformat() if r.claimed_at else None, "upi_txn": r.upi_txn,
        "user_id": r.user_id,
        "price": r.price, "discount": r.discount, "status": r.status, "code": r.code,
        "partner": {"id": p.id, "name": p.full_name} if p else None,
        "commission": r.commission, "is_bonus": r.is_bonus, "payout_status": r.payout_status,
        "created_at": r.created_at.isoformat() if r.created_at else None,
        "paid_at": r.paid_at.isoformat() if r.paid_at else None,
    }


async def _partners_for(db: AsyncSession, refs: list) -> dict:
    ids = {r.partner_id for r in refs if r.partner_id}
    if not ids:
        return {}
    return {p.id: p for p in (await db.execute(select(Partner).where(Partner.id.in_(ids)))).scalars().all()}


@router.get("/referrals/all")
async def all_referrals(_: object = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    refs = (await db.execute(select(Referral).order_by(Referral.created_at.desc()).limit(500))).scalars().all()
    partners = await _partners_for(db, refs)
    return [_ref_row(r, partners) for r in refs]


@router.post("/referrals/{rid}/confirm")
async def confirm_referral(rid: int, _: object = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    """Payment received: fix the partner's commission. Their 5th, 10th, 15th… paid student pays double."""
    r = await db.get(Referral, rid)
    if not r:
        raise HTTPException(404, "Request not found.")
    if r.status not in ("new", "claimed"):
        raise HTTPException(409, f"This request is already {r.status}.")
    r.status, r.paid_at = "paid", datetime.utcnow()
    login = await _open_pass(db, r)
    if r.partner_id:
        before = (await db.execute(select(func.count(Referral.id)).where(
            Referral.partner_id == r.partner_id, Referral.status == "paid", Referral.id != r.id))).scalar() or 0
        base = cbse.PACKS.get(r.pack, {}).get("commission", 0)
        r.is_bonus = (before + 1) % cbse.BONUS_EVERY == 0
        r.commission = base * 2 if r.is_bonus else base
        r.payout_status = "owed"
    await db.commit()
    row = _ref_row(r, await _partners_for(db, [r]))
    if login:
        row["login"] = login
        if r.email:
            in_background(_send_login_email(r, login))
    return row


@router.post("/referrals/{rid}/cancel")
async def cancel_referral(rid: int, _: object = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    r = await db.get(Referral, rid)
    if not r:
        raise HTTPException(404, "Request not found.")
    if r.status not in ("new", "claimed"):
        raise HTTPException(409, "Only a request that hasn't been paid can be cancelled.")
    r.status = "cancelled"
    await db.commit()
    return _ref_row(r, await _partners_for(db, [r]))


@router.get("/payouts")
async def payouts(_: object = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    """Tonight's payout list: every partner with confirmed commission not yet sent."""
    refs = (await db.execute(select(Referral).where(Referral.payout_status == "owed"))).scalars().all()
    partners = await _partners_for(db, refs)
    by: dict = {}
    for r in refs:
        by.setdefault(r.partner_id, []).append(r)
    out = []
    for pid, rs in by.items():
        p = partners.get(pid)
        if p:
            out.append({"partner_id": pid, "name": p.full_name, "code": p.code, "upi_id": p.upi_id,
                        "whatsapp": p.whatsapp, "amount": sum(r.commission for r in rs),
                        "students": len(rs), "bonuses": sum(1 for r in rs if r.is_bonus)})
    return sorted(out, key=lambda x: -x["amount"])


async def _send_payout_email(p: Partner, amount: int, students: int) -> None:
    heading = f"₹{amount} is on its way, {T.first_name(p.full_name)}!"
    html = T.layout(preheader=f"₹{amount} sent to {p.upi_id}", heading=heading,
                    body=T.para(f"We've sent ₹{amount} to your UPI ID {escape(p.upi_id)} for {students} "
                                f"student{'s' if students != 1 else ''} who joined with your code "
                                f"{escape(p.code or '')}. Enjoy the biryani!"),
                    buttons=[(T.site("/earn/me"), "Open my dashboard")], tagline="Campus Partners")
    await _deliver(p.email, heading, html, f"{heading}\nSent to {p.upi_id}." + T.text_footer())


@router.post("/payouts/{pid}/paid")
async def mark_paid_out(pid: int, _: object = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, pid)
    if not p:
        raise HTTPException(404, "Partner not found.")
    refs = (await db.execute(select(Referral).where(
        Referral.partner_id == pid, Referral.payout_status == "owed"))).scalars().all()
    if not refs:
        raise HTTPException(409, "Nothing is owed to this partner.")
    now = datetime.utcnow()
    for r in refs:
        r.payout_status, r.paid_out_at = "paid_out", now
    amount = sum(r.commission for r in refs)
    await db.commit()
    in_background(_send_payout_email(p, amount, len(refs)))
    return {"ok": True, "amount": amount}


# ---------------------------------------------------------------- opening the pass

async def _open_pass(db: AsyncSession, r: Referral) -> dict | None:
    """Payment confirmed: make the student's Notenix login and open the pack's courses until the
    end of the board season. Returns the login (password shown once) for the team to send."""
    from models import User
    from routers.admin import _free_id, _new_password
    from services import courses as course_svc
    opt = cbse.option(r.pack, r.choice)
    if not opt:
        return None
    if r.user_id:
        u = await db.get(User, r.user_id)
        password = None
    else:
        email = await _free_id(r.student_name, db)
        password = _new_password()
        u = User(email=email, full_name=r.student_name, role="student", password_hash=hash_password(password),
                 is_verified=True, token_version=0, needs_activation=False,
                 parent_email=r.email, parent_phone=r.whatsapp, billing_currency="INR", price_tier="normal")
        db.add(u)
        await db.flush()
        r.user_id = u.id
    for c in opt[2]:
        await course_svc.grant(u, c, "until", db, until=cbse.SEASON_END)
    u.board_pass_until = cbse.SEASON_END
    first = T.first_name(r.parent_name, "")
    login = {"user_id": u.id, "email": u.email, "password": password, "subjects": opt[1]}
    if password:
        msg = (f"Namaste{(' ' + first) if first else ''}! {T.first_name(r.student_name)}'s Notenix Board Pass "
               f"({opt[1]}) is ready.\n\nSign in: {T.site('/login')}\nID: {u.email}\nPassword: {password}\n\n"
               f"After signing in, open Board prep for the past papers and tutor marking. Best of luck for the boards!")
        login["whatsapp_url"] = f"https://wa.me/{_digits(r.whatsapp)}?text={quote(msg)}"
    return login


async def _send_login_email(r: Referral, login: dict) -> None:
    if not login.get("password"):
        return
    body = (f"{escape(T.first_name(r.student_name))}'s Notenix Board Pass ({escape(login['subjects'])}) is ready. "
            f"Sign in with ID <b>{escape(login['email'])}</b> and password <b>{escape(login['password'])}</b>, "
            f"then open <b>Board prep</b> for the past paper library and tutor marking.")
    text = (f"{T.first_name(r.student_name)}'s Notenix Board Pass is ready.\nID: {login['email']}\n"
            f"Password: {login['password']}\nSign in: {T.site('/login')}")
    await send_notice(r.email, "Your Notenix Board Pass is ready", "Your Board Pass is ready", body, text,
                      "/login", "Sign in to Notenix", audience="parent")
