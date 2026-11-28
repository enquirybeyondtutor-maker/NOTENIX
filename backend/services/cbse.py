"""CBSE board pass packs for India (agreed Nov 2026). Keep in sync with frontend/lib/cbse.ts.
price = launch price in rupees; discount = money off with a partner's code;
commission = what the partner earns per paid student (every 5th student is doubled)."""
from datetime import date

PACKS = {
    "c10-single": {"label": "Class 10: Maths or Science", "price": 499, "discount": 50, "commission": 75},
    "c10-duo": {"label": "Class 10: Maths + Science", "price": 799, "discount": 100, "commission": 150},
    "c12-single": {"label": "Class 12: one subject", "price": 599, "discount": 50, "commission": 100},
    "c12-trio": {"label": "Class 12: PCM or PCB", "price": 1199, "discount": 100, "commission": 200},
}

BOARD_START = date(2027, 2, 16)   # CBSE 2027 date sheet: Class 10 and 12 begin 16 Feb 2027
BONUS_EVERY = 5                   # every 5th paid student pays the partner double
CERTIFICATE_AT = 20               # paid students for the Campus Ambassador certificate
