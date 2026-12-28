"""Local civil time -> UTC -> Julian Day, using IANA tzdata only."""
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .ephemeris import julday, revjul


class TimeError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def local_to_utc(date: str, time: str, tz: str, fold: int | None = None,
                 offset_override_minutes: int | None = None) -> tuple[datetime, int, list[str]]:
    """Return (utc, offset_minutes, warnings). Rejects non-existent and unresolved ambiguous times."""
    naive = datetime.fromisoformat(f"{date}T{time}")
    warnings: list[str] = []
    if offset_override_minutes is not None:
        utc = (naive - timedelta(minutes=offset_override_minutes)).replace(tzinfo=timezone.utc)
        return utc, offset_override_minutes, ["offset_overridden"]
    try:
        zone = ZoneInfo(tz)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise TimeError("invalid_timezone", f"Unknown IANA timezone: {tz}") from exc
    a, b = naive.replace(tzinfo=zone, fold=0), naive.replace(tzinfo=zone, fold=1)
    if a.utcoffset() != b.utcoffset():
        exists = a.astimezone(timezone.utc).astimezone(zone).replace(tzinfo=None) == naive
        if not exists:
            raise TimeError("nonexistent_local_time", "This clock time was skipped by a timezone change.")
        if fold is None:
            raise TimeError("ambiguous_local_time", "This clock time occurred twice; send fold 0 or 1.")
    local = naive.replace(tzinfo=zone, fold=fold or 0)
    offset = int(local.utcoffset().total_seconds() // 60)
    if naive.year < 1956 and tz == "Asia/Kolkata":
        warnings.append("historical_indian_time_verify")
    return local.astimezone(timezone.utc), offset, warnings


def julian_day_ut(utc: datetime) -> float:
    hour = utc.hour + utc.minute / 60 + (utc.second + utc.microsecond / 1e6) / 3600
    return julday(utc.year, utc.month, utc.day, hour)


def jd_to_local(jd: float, tz: str) -> datetime:
    y, m, d, h = revjul(jd)
    utc = datetime(y, m, d, tzinfo=timezone.utc) + timedelta(seconds=round(h * 3600))
    return utc.astimezone(ZoneInfo(tz))
