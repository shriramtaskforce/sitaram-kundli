"""Environment configuration. No secrets are hard-coded."""
import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    ephe_path: str = os.getenv("SE_EPHE_PATH", "")
    require_ephe_files: bool = os.getenv("REQUIRE_EPHE_FILES", "false").lower() == "true"
    ayanamsha: str = os.getenv("AYANAMSHA", "lahiri")
    node_type: str = os.getenv("NODE_TYPE", "mean")  # mean | true
    dasha_year_days: float = float(os.getenv("DASHA_YEAR_DAYS", "365.25"))
    manglik_exclude_houses: str = os.getenv("MANGLIK_EXCLUDE_HOUSES", "")  # e.g. "1" for traditions without 1st house
    service_api_key: str = os.getenv("SERVICE_API_KEY", "")


settings = Settings()
