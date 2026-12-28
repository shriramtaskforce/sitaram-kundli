"""Pydantic models for the internal calculation API (mirrors the public contract)."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ChartRequest(Strict):
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$")
    time_accuracy: Literal["exact", "approximate", "unknown"] = "exact"
    lat: float = Field(ge=-66, le=66)
    lon: float = Field(ge=-180, le=180)
    tz: str
    fold: Literal[0, 1] | None = None
    offset_override_minutes: int | None = Field(default=None, ge=-840, le=840)
    ayanamsha: Literal["lahiri", "raman", "kp"] = "lahiri"
    node_type: Literal["mean", "true"] = "mean"

    @model_validator(mode="after")
    def check(self):
        if self.time_accuracy != "unknown" and not self.time:
            raise ValueError("time_required")
        if not "1800-01-01" <= self.date <= "2099-12-31":
            raise ValueError("date_out_of_range")
        return self


class DashaRequest(ChartRequest):
    depth: int = Field(default=2, ge=1, le=3)


class PanchangQuery(Strict):
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    lat: float = Field(ge=-66, le=66)
    lon: float = Field(ge=-180, le=180)
    tz: str
