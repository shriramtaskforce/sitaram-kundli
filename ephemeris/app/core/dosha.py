"""MVP dosha rules. Pure functions of sidereal longitudes; wording lives in DISCLAIMERS."""
from .charts import house_of, separation, sign_index

MANGLIK_HOUSES = {1, 2, 4, 7, 8, 12}
SEVERITY_WEIGHT = {"lagna": 3, "moon": 2, "venus": 1}
DISCLAIMERS = {
    "manglik": "यह पारम्परिक ज्योतिष का एक योग है, भविष्यवाणी नहीं। This is a traditional indicator, not a prediction.",
    "kaal_sarp": "इस योग की परिभाषा पर परम्पराओं में मतभेद है। Traditions differ on this yoga.",
    "pitra": "यह व्याख्यात्मक संकेत है, निश्चित दोष नहीं। An interpretive indicator, not a certainty.",
    "sade_sati": "शनि का गोचर आत्मचिन्तन और धैर्य का काल माना जाता है। A transit period associated with patience.",
}


def manglik(lon: dict[str, float], lagna_lon: float | None, exclude_houses: frozenset[int] = frozenset()) -> dict:
    mars = lon["mars"]
    mars_sign = sign_index(mars)
    houses_set = MANGLIK_HOUSES - exclude_houses
    refs = {"moon": lon["moon"], "venus": lon["venus"]}
    if lagna_lon is not None:
        refs = {"lagna": lagna_lon, **refs}
    from_ref = {k: house_of(mars_sign, sign_index(v)) for k, v in refs.items()}
    triggered = [k for k, h in from_ref.items() if h in houses_set]
    cancellations = []
    if mars_sign in (0, 7):
        cancellations.append("mars_own_sign")
    if mars_sign == 9:
        cancellations.append("mars_exalted")
    if separation(mars, lon["jupiter"]) <= 8:
        cancellations.append("jupiter_conjunction")
    elif (sign_index(lon["jupiter"]) - mars_sign) % 12 in (4, 6, 8):  # Jupiter aspects Mars (5th, 7th, 9th)
        cancellations.append("jupiter_aspect")
    score = sum(SEVERITY_WEIGHT[k] for k in triggered)
    severity = "none" if not triggered else "high" if score >= 5 else "medium" if score >= 3 else "low"
    if cancellations and severity != "none":
        severity = {"high": "medium", "medium": "low", "low": "low"}[severity]
    return {"code": "manglik", "present": bool(triggered), "severity": severity, "from": triggered,
            "mars_house_from": from_ref, "cancellations": cancellations if triggered else [],
            "interpretive": False, "disclaimer": DISCLAIMERS["manglik"]}


def kaal_sarp(lon: dict[str, float]) -> dict:
    rahu = lon["rahu"]
    arcs = [(lon[g] - rahu) % 360 for g in ("sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn")]
    side_a = all(0 < a < 180 for a in arcs)   # Rahu -> Ketu in zodiacal order
    side_b = all(180 < a < 360 for a in arcs)  # Ketu -> Rahu
    present = side_a or side_b
    return {"code": "kaal_sarp", "present": present, "severity": "info" if present else "none",
            "direction": "rahu_to_ketu" if side_a else "ketu_to_rahu" if side_b else None,
            "outside_count": min(sum(not 0 < a < 180 for a in arcs), sum(not 180 < a < 360 for a in arcs)),
            "interpretive": True, "disclaimer": DISCLAIMERS["kaal_sarp"]}


def pitra(lon: dict[str, float], lagna_lon: float | None, orb: float = 10.0) -> dict:
    reasons = []
    for other in ("rahu", "ketu", "saturn"):
        if sign_index(lon["sun"]) == sign_index(lon[other]) and separation(lon["sun"], lon[other]) <= orb:
            reasons.append(f"sun_conjunct_{other}")
    if lagna_lon is not None:
        ninth = (sign_index(lagna_lon) + 8) % 12
        for g in ("rahu", "ketu", "saturn"):
            if sign_index(lon[g]) == ninth and sign_index(lon["sun"]) == ninth:
                reasons.append(f"ninth_house_sun_with_{g}")
    return {"code": "pitra", "present": bool(reasons), "severity": "info" if reasons else "none",
            "reasons": reasons, "interpretive": True, "disclaimer": DISCLAIMERS["pitra"]}


def sade_sati(natal_moon_lon: float, transit_saturn_lon: float) -> dict:
    """Sign-based: Saturn in 12th/1st/2nd from natal Moon = Sade Sati; 4th/8th = dhaiya."""
    rel = house_of(sign_index(transit_saturn_lon), sign_index(natal_moon_lon))
    phase = {12: "rising", 1: "peak", 2: "setting"}.get(rel)
    dhaiya = {4: "kantaka", 8: "ashtama"}.get(rel)
    return {"code": "sade_sati", "present": phase is not None, "severity": "info" if phase or dhaiya else "none",
            "phase": phase, "dhaiya": dhaiya, "saturn_house_from_moon": rel,
            "interpretive": False, "disclaimer": DISCLAIMERS["sade_sati"]}
