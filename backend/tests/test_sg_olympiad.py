"""Singapore Science Olympiad & DSA course: admin-granted, never sold, opens only PSLE/Singapore content.
Run: python -m pytest tests/test_sg_olympiad.py -q"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from services import courses as c  # noqa: E402


def test_course_exists_but_is_not_sold():
    assert c.is_course("sg-olympiad")
    assert c.course_name("sg-olympiad") == "Singapore Science Olympiad & DSA"
    assert not c.is_sellable("sg-olympiad")
    assert "sg-olympiad" not in {x["key"] for x in c.catalogue()}


def test_content_matching():
    assert c.content_course("Primary (P4-P5)", "science", "MOE PSLE syllabus") == "sg-olympiad"
    assert c.content_course("Primary", "Singapore Science Olympiad", None) == "sg-olympiad"
    assert c.content_course("IGCSE", "chemistry") == "igcse-chemistry"   # unchanged
    assert c.content_course("A-Level", "TMUA") == "tmua"                 # unchanged


def test_access_is_limited_to_singapore_content():
    mine = {"sg-olympiad"}
    assert c.allows(mine, "Primary (P5)", "science", "PSLE")
    assert not c.allows(mine, "GCSE", "physics", "AQA")
    assert not c.allows(mine, None, "TMUA", None)
    assert not c.allows({"gcse-physics"}, "Primary (P5)", "science", "PSLE")
