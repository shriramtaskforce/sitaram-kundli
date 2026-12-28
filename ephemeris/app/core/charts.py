"""Sign, nakshatra, D9, combustion and chart model."""
from . import enums

NAK_SPAN = 360 / 27
PADA_SPAN = 360 / 108
# Combustion orbs in degrees (direct, retrograde); common classical values, configurable later.
COMBUST_ORB = {"moon": (12, 12), "mars": (17, 17), "mercury": (14, 12), "jupiter": (11, 11),
               "venus": (10, 8), "saturn": (15, 15)}


def sign_index(lon: float) -> int:
    return int(lon % 360 // 30)


def nakshatra_index(lon: float) -> int:
    return int((lon % 360) / NAK_SPAN) % 27


def pada(lon: float) -> int:
    return int((lon % 360) / PADA_SPAN) % 4 + 1


def navamsha_sign(lon: float) -> int:
    """Movable signs start from themselves, fixed from the 9th, dual from the 5th."""
    sign = sign_index(lon)
    part = min(int((lon % 30) / (30 / 9)), 8)
    start_offset = (0, 8, 4)[sign % 3]
    return (sign + start_offset + part) % 12


def house_of(sign: int, lagna_sign: int) -> int:
    return (sign - lagna_sign) % 12 + 1


def separation(a: float, b: float) -> float:
    d = abs(a - b) % 360
    return min(d, 360 - d)


def near_boundary(lon: float, span: float, tolerance: float = 1 / 60) -> bool:
    r = (lon % 360) % span
    return r < tolerance or span - r < tolerance


def describe(name: str, lon: float, speed: float, lagna_sign: int | None, sun_lon: float) -> dict:
    sign = sign_index(lon)
    retro = name in ("rahu", "ketu") or speed < 0
    combust = None
    if name in COMBUST_ORB:
        combust = separation(lon, sun_lon) <= COMBUST_ORB[name][1 if retro else 0]
    en, hi = enums.GRAHA[name]
    return {"graha": name, "name_en": en, "name_hi": hi, "longitude": lon, "rashi": enums.rashi(sign),
            "degree_in_sign": lon % 30, "nakshatra": enums.nakshatra(nakshatra_index(lon)), "pada": pada(lon),
            "house": None if lagna_sign is None else house_of(sign, lagna_sign),
            "retrograde": retro, "combust": combust, "navamsha_rashi": enums.rashi(navamsha_sign(lon)),
            "near_boundary": near_boundary(lon, 30) or near_boundary(lon, PADA_SPAN)}


def chart_model(lagna_sign: int | None, placements: dict[str, int], reference: str = "lagna") -> dict:
    """Layout-neutral model: 12 houses from the reference sign. UI chooses North or South style."""
    base = lagna_sign if lagna_sign is not None else placements["moon"]
    return {"reference": reference,
            "houses": [{"house": h, "rashi_index": (base + h - 1) % 12,
                        "grahas": [g for g, s in placements.items() if s == (base + h - 1) % 12]}
                       for h in range(1, 13)]}
