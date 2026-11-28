"""CBSE Board Pass for India (agreed Nov 2026). Keep in sync with frontend/lib/cbse.ts.

price = launch price in rupees; discount = money off with a partner's code;
commission = what the partner earns per paid student (every 5th student is doubled).

A pack opens one or more CBSE courses (an Enrolment each, see services/courses.py) until
SEASON_END. Packs with a choice (one subject, PCM or PCB) list their options in OPTIONS.
Each course includes MARKED_PER_COURSE tutor-marked papers (routers/cbse.py).
"""
from datetime import date, datetime

PACKS = {
    "c10-single": {"label": "Class 10: Maths or Science", "price": 499, "discount": 50, "commission": 75},
    "c10-duo": {"label": "Class 10: Maths + Science", "price": 799, "discount": 100, "commission": 150},
    "c12-single": {"label": "Class 12: one subject", "price": 599, "discount": 50, "commission": 100},
    "c12-trio": {"label": "Class 12: PCM or PCB", "price": 1199, "discount": 100, "commission": 200},
}

# Course key -> name. Class 10 and 12 are separate courses ("cbse10-maths" vs "cbse12-maths").
COURSES = {
    "cbse10-maths": "CBSE Class 10 Maths",
    "cbse10-science": "CBSE Class 10 Science",
    "cbse12-physics": "CBSE Class 12 Physics",
    "cbse12-chemistry": "CBSE Class 12 Chemistry",
    "cbse12-maths": "CBSE Class 12 Maths",
    "cbse12-biology": "CBSE Class 12 Biology",
}

# pack -> [(choice key, label, courses)]. A pack with one option needs no choice.
OPTIONS = {
    "c10-single": [("maths", "Maths", ["cbse10-maths"]), ("science", "Science", ["cbse10-science"])],
    "c10-duo": [("both", "Maths + Science", ["cbse10-maths", "cbse10-science"])],
    "c12-single": [("physics", "Physics", ["cbse12-physics"]), ("chemistry", "Chemistry", ["cbse12-chemistry"]),
                   ("maths", "Maths", ["cbse12-maths"]), ("biology", "Biology", ["cbse12-biology"])],
    "c12-trio": [("pcm", "Physics, Chemistry, Maths", ["cbse12-physics", "cbse12-chemistry", "cbse12-maths"]),
                 ("pcb", "Physics, Chemistry, Biology", ["cbse12-physics", "cbse12-chemistry", "cbse12-biology"])],
}

BOARD_START = date(2027, 2, 16)   # CBSE 2027 date sheet: Class 10 and 12 begin 16 Feb 2027
SEASON_END = datetime(2027, 4, 15)  # the pass runs until the last Class 12 papers are over
BONUS_EVERY = 5                   # every 5th paid student pays the partner double
CERTIFICATE_AT = 20               # paid students for the Campus Ambassador certificate
MARKED_PER_COURSE = 4             # tutor-marked papers per subject, for the whole pass


def option(pack: str, choice: str | None) -> tuple[str, str, list[str]] | None:
    """The chosen option of a pack; a one-option pack needs no choice."""
    opts = OPTIONS.get(pack, [])
    if len(opts) == 1:
        return opts[0]
    return next((o for o in opts if o[0] == choice), None)


# Official CBSE sample question papers (SQP) and marking schemes (MS), from cbseacademic.nic.in.
_B = "https://cbseacademic.nic.in/web_material/SQP"


def _sqp(year: str, folder: str, file: str, name: str) -> dict:
    return {"id": f"{folder}-{file}".lower(), "series": f"Sample paper {year}", "name": name,
            "qp": f"{_B}/{folder}/{file}-SQP.pdf", "ms": f"{_B}/{folder}/{file}-MS.pdf"}


def _both(file: str, name: str, cls: str) -> list[dict]:
    return [_sqp("2025-26", f"Class{cls}_2025_26", file, name), _sqp("2024-25", f"Class{cls}_2024_25", file, name)]


PAPERS = {
    "cbse10-maths": _both("MathsStandard", "Mathematics (Standard)", "X") + _both("MathsBasic", "Mathematics (Basic)", "X"),
    "cbse10-science": _both("Science", "Science", "X"),
    "cbse12-physics": _both("Physics", "Physics", "XII"),
    "cbse12-chemistry": _both("Chemistry", "Chemistry", "XII"),
    "cbse12-maths": _both("Maths", "Mathematics", "XII"),
    "cbse12-biology": _both("Biology", "Biology", "XII"),
}
