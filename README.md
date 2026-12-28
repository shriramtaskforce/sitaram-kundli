# Sitaram Kundli

Sitaram Pathshala kundli - free seva.

Licence: GNU Affero General Public License v3.0 (AGPL-3.0). Source is public per AGPL; see LICENSE. No secrets are included in this repository.

# Sitaram Pathshala Kundli module v2

Build complete, **not deployed**. See `DEPLOYMENT_CHECKLIST.md` before putting it on any server.

| Folder | What it holds |
|---|---|
| `ephemeris/` | Private Python calculation service (Swiss Ephemeris 3). AGPL v3 |
| `portal/` | Node API: sessions, consent, saved charts, delete my data, PDF queue, places, Ramdut, admin |
| `web/` | Angular standalone components and routes to copy into the existing app |
| `shared/` | Chart drawing and design tokens (bhagwa #FF7900) |

## Run the tests

    cd ephemeris && pip install -r requirements.txt && python -m pytest -q
    cd portal && npm install && npm run typecheck && npm test
    # end to end: needs an empty PostgreSQL 16 database, a running ephemeris service and Chromium
    DATABASE_URL=... EPHEMERIS_URL=... SERVICE_API_KEY=... CHROMIUM_PATH=... npm run test:e2e

## Joining the existing portal
- Login: this module does not check passwords or OTPs. After your own login succeeds, call
  `issueSession(res, { id, role })` from `portal/src/services/session.ts`.
- Make `saved_kundli.user_id` match your `users.id` and add the foreign key if wanted.
- Proxy `/seva/api/` to the portal service's `/api/`. Never expose the ephemeris service.
- Angular: add `kundliRoutes`, `provideHttpClient()`, and a catch-all to `index.html`.
- Ramdut: send each message to `POST api/v1/ramdut/kundli` and show `text` and `buttons`.
  When the reply has `report_request`, post it to `api/v1/kundli/report`.
  Do not forward these messages to a third-party LLM.

## Limits to know
- Rate limits, chart cache and Ramdut chat state are in memory, so run one portal instance.

## Swiss Ephemeris licence (not legal advice)

Decision of 26 December 2026: AGPL now, commercial-ready. Same code and library in both modes.

| Variable | agpl (default) | commercial |
|---|---|---|
| EPHEMERIS_LICENCE_MODE | agpl | commercial |
| EPHEMERIS_LICENCE_KEY | must be empty | order or contract reference |
| EPHEMERIS_LICENCEE_NAME | unused | required |
| EPHEMERIS_LICENCE_EXPIRY | unused | required, YYYY-MM-DD |
| EPHEMERIS_SOURCE_URL | required if PUBLIC_DEPLOYMENT=true | only if the contract allows or other code needs it |
| PUBLIC_DEPLOYMENT | true or false | true or false |

A bad configuration stops the service at startup. The publishable unit is `ephemeris/`;
`python scripts/export_source.py` packs it. Whether the portal and other code must also be
published is for Guru and an adviser to confirm.
