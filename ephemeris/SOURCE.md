# Corresponding source

This directory is the whole ephemeris service: code, tests, Dockerfile and pinned dependencies.

Build and run: `docker build -t ephemeris . && docker run -e SERVICE_API_KEY=... -p 127.0.0.1:8000:8000 ephemeris`
Test: `pip install -r requirements.lock && python -m pytest -q`

Publish one tag per deployed version and point EPHEMERIS_SOURCE_URL at that tag.
Contributions: offered under AGPL-3.0-or-later; see CONTRIBUTING.md.
