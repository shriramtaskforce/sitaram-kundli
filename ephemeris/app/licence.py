"""Swiss Ephemeris licence configuration: a startup and compliance concern only.

Calculation code must not import this module. The library and data are the same in
both modes; the difference is legal (what must be published and credited).
The licence key is checked for presence and then discarded: it is never stored or logged.
Swiss Ephemeris itself has no technical key; record the order or contract reference here.
"""
import logging
import os
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date, datetime, timezone
from functools import lru_cache

log = logging.getLogger("licence")
MODES = ("agpl", "commercial")
WARN_DAYS = 90
# Section 6 of the contract permits this label. Section 9 bars naming Astrodienst or the
# authors without written permission. [CONFIRM WITH CONTRACT]
COMMERCIAL_TEXT = "SWISS EPHEMERIS Inside"
AGPL_TEXT = ("Calculations use Swiss Ephemeris, (C) Astrodienst AG, under the GNU Affero "
             "General Public License v3. No warranty.")


class LicenceError(RuntimeError):
    """Refuse to start. Messages name variables only, never their values."""


def _today() -> date:
    return datetime.now(timezone.utc).date()


@dataclass(frozen=True)
class Licence:
    mode: str
    public: bool
    source_url: str = ""
    licencee: str = ""
    expiry: date | None = None
    commercial_text: str = ""

    def expired(self, today: date | None = None) -> bool:
        return self.expiry is not None and (today or _today()) > self.expiry

    def attribution(self) -> dict:
        text = AGPL_TEXT if self.mode == "agpl" else (self.commercial_text or COMMERCIAL_TEXT)
        return {"licence_mode": self.mode, "text": text, "source_url": self.source_url or None}


def load(env: Mapping[str, str] | None = None, today: date | None = None) -> Licence:
    env = os.environ if env is None else env

    def get(name: str) -> str:
        return env.get(name, "").strip()

    mode = get("EPHEMERIS_LICENCE_MODE") or "agpl"
    if mode not in MODES:
        raise LicenceError("EPHEMERIS_LICENCE_MODE must be 'agpl' or 'commercial'")
    flag = get("PUBLIC_DEPLOYMENT") or "false"
    if flag not in ("true", "false"):
        raise LicenceError("PUBLIC_DEPLOYMENT must be 'true' or 'false'")
    public = flag == "true"
    url = get("EPHEMERIS_SOURCE_URL")
    if url and not url.startswith("https://"):
        raise LicenceError("EPHEMERIS_SOURCE_URL must be an https:// URL")

    if mode == "agpl":
        if get("EPHEMERIS_LICENCE_KEY"):
            raise LicenceError("EPHEMERIS_LICENCE_KEY must be empty in agpl mode")
        if not url:
            if public:
                raise LicenceError("agpl mode with PUBLIC_DEPLOYMENT=true requires EPHEMERIS_SOURCE_URL")
            log.warning("AGPL mode without EPHEMERIS_SOURCE_URL: do NOT expose this service to the public")
        return Licence(mode, public, url)

    missing = [n for n in ("EPHEMERIS_LICENCE_KEY", "EPHEMERIS_LICENCEE_NAME", "EPHEMERIS_LICENCE_EXPIRY")
               if not get(n)]
    if missing:
        raise LicenceError("commercial mode requires " + ", ".join(missing))
    try:
        expiry = date.fromisoformat(get("EPHEMERIS_LICENCE_EXPIRY"))
    except ValueError:
        raise LicenceError("EPHEMERIS_LICENCE_EXPIRY must be an ISO date, YYYY-MM-DD") from None
    lic = Licence(mode, public, url, get("EPHEMERIS_LICENCEE_NAME"), expiry, get("EPHEMERIS_ATTRIBUTION_TEXT"))
    if lic.expired(today):
        raise LicenceError("commercial licence has expired (EPHEMERIS_LICENCE_EXPIRY is in the past)")
    days = (expiry - (today or _today())).days
    if days <= WARN_DAYS:
        log.warning("Swiss Ephemeris licence expires in %d days: renew before then", days)
    return lic


@lru_cache(maxsize=1)
def current() -> Licence:
    return load()
