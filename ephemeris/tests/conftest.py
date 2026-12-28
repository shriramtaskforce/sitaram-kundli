from datetime import datetime, timezone

import os

import pytest

os.environ["SERVICE_API_KEY"] = "test-key-local-only"  # before app.config is imported

AS_OF = datetime(2026, 12, 26, tzinfo=timezone.utc)  # pins transit-dependent results
DEG = 0.02  # degree tolerance (~1.2 arc-minutes)


@pytest.fixture
def lucknow():
    return dict(date="1985-05-23", time="05:00", lat=26.8467, lon=80.9462, tz="Asia/Kolkata", as_of=AS_OF)
