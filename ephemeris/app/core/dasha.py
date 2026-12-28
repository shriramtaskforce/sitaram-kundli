"""Vimshottari dasha."""
from datetime import datetime, timedelta

from .charts import NAK_SPAN, nakshatra_index

LORDS = [("ketu", 7), ("venus", 20), ("sun", 6), ("moon", 10), ("mars", 7), ("rahu", 18),
         ("jupiter", 16), ("saturn", 19), ("mercury", 17)]
TOTAL = 120


def birth_balance(moon_lon: float) -> tuple[int, float, float]:
    """Return (lord index, elapsed fraction of nakshatra, balance in years)."""
    lord = nakshatra_index(moon_lon) % 9
    elapsed = ((moon_lon % 360) % NAK_SPAN) / NAK_SPAN
    return lord, elapsed, LORDS[lord][1] * (1 - elapsed)


def _children(lord: int, start: datetime, years: float, level: int, depth: int, year_days: float) -> list[dict]:
    out, cursor = [], start
    for i in range(9):
        sub = (lord + i) % 9
        sub_years = years * LORDS[sub][1] / TOTAL
        end = cursor + timedelta(days=sub_years * year_days)
        node = {"lord": LORDS[sub][0], "start": cursor, "end": end, "years": sub_years}
        if level < depth:
            node["sub"] = _children(sub, cursor, sub_years, level + 1, depth, year_days)
        out.append(node)
        cursor = end
    return out


def vimshottari(moon_lon: float, birth_utc: datetime, depth: int = 2, year_days: float = 365.25,
                cycles: int = 1) -> dict:
    """depth 1 = maha, 2 = + antar, 3 = + pratyantar. Periods are half-open [start, end)."""
    lord, elapsed, balance = birth_balance(moon_lon)
    cursor = birth_utc - timedelta(days=LORDS[lord][1] * elapsed * year_days)  # theoretical start
    maha = []
    for i in range(9 * cycles):
        idx = (lord + i) % 9
        name, years = LORDS[idx]
        end = cursor + timedelta(days=years * year_days)
        node = {"lord": name, "start": cursor, "end": end, "years": years}
        if depth > 1:
            # sub-periods are computed from the theoretical start, then clipped to birth
            subs = _children(idx, cursor, years, 2, depth, year_days)
            node["sub"] = _clip(subs, birth_utc)
        node["start"] = max(cursor, birth_utc)
        maha.append(node)
        cursor = end
    return {"start_lord": LORDS[lord][0], "balance_years": balance, "elapsed_fraction": elapsed, "maha": maha}


def _clip(nodes: list[dict], birth: datetime) -> list[dict]:
    out = []
    for n in nodes:
        if n["end"] <= birth:
            continue
        n = {**n, "start": max(n["start"], birth)}
        if "sub" in n:
            n["sub"] = _clip(n["sub"], birth)
        out.append(n)
    return out


def current(maha: list[dict], at: datetime) -> list[dict]:
    """Chain [maha, antar, pratyantar] active at `at`; empty if outside the timeline."""
    for n in maha:
        if n["start"] <= at < n["end"]:
            return [{"lord": n["lord"], "start": n["start"], "end": n["end"]}] + current(n.get("sub", []), at)
    return []
