# Deployment checklist for Ramdut

Nothing has been deployed or published. Do not start section D until section A is signed off.

## A. Approvals needed from Guru before public launch
- [ ] **AGPL source publication scope** (adviser to confirm; this is not legal advice). Options:
      (1) publish `ephemeris/` only, on the view that the portal is a separate program calling it over HTTP;
      (2) also publish the portal, shared and web Kundli code, the cautious reading;
      (3) buy the commercial licence instead. The separation in option 1 is not guaranteed to hold.
- [ ] Where the source will be published, who keeps it matching the running version, and the copyright owner and contribution terms.
- [ ] What would trigger buying the commercial licence, and the budget.
- [ ] Privacy and data-deletion text, Hindi and English, including the two bracketed items (backups, server logs).
- [ ] Children: a self-declared guardian tick may not meet the "verifiable parental consent" expected under India's DPDP Act and Rules. Adviser to confirm; until then consider refusing under-18 charts.
- [ ] How long to keep consent records and the action log (there is no automatic deletion today).
- [ ] Wording of the dosha indicators and disclaimers, and a Jyotish review of the calculation rules.

## B. Integration (developer)
- [ ] Wire the existing login to `issueSession()`; assign the admin role to named people only.
- [ ] Match `user_id` to the existing users table; delete a user's Kundli rows when the account is deleted.
- [ ] Self-host Noto Serif and Noto Sans Devanagari in the Angular app.
- [ ] Decide the retention jobs not built: unused saved charts, consent and audit records; set up the email deletion process.
- [ ] Add Angular routes and privacy links; connect the Ramdut chat to `api/v1/ramdut/kundli`.
- [ ] Reverse proxy `/seva/api/` to the portal; HTTPS only; set `TRUST_PROXY_HOPS` to the real number of proxies.
- [ ] Check that proxy logs do not record request bodies, and treat `/places/search?q=` and download tokens in URLs as sensitive.

## C. Staging
- [ ] Build both Docker images (not yet built or tested anywhere).
- [ ] Set new secrets in `.env` or a secret store: SERVICE_API_KEY, FIELD_KEY_1, SUBJECT_HMAC_KEY,
      DOWNLOAD_SIGNING_KEY (`openssl rand -base64 32`), POSTGRES_PASSWORD (URL-safe). Never in Git or chat.
- [ ] Back up FIELD_KEY_1 separately: without it saved charts cannot be read.
- [ ] `PUBLIC_DEPLOYMENT=false` on private staging; `COOKIE_SECURE=true`; `PUBLIC_ORIGIN` set.
- [ ] Run Python, unit and end-to-end tests against staging settings.
- [ ] Compare the test chart (23-05-1985, 05:00, Lucknow: Vrishabha lagna, Moon in Ardra) and a few real-world cases with a second trusted source.
- [ ] Try on a phone: calculate, PDF, save, delete, child chart, Ramdut in Hindi and English.
- [ ] Database backup and restore drill; decide how deleted data leaves backups.

## D. Go live (only after A, B and C, and on Guru's instruction)
- [ ] Publish the agreed source, set `EPHEMERIS_SOURCE_URL` to the matching tag, then `PUBLIC_DEPLOYMENT=true`.
- [ ] Confirm the footer and a PDF show the credit line and a working source link.
- [ ] Publish the approved privacy page and remove the DRAFT banner.
- [ ] Watch `/healthz`, report failures and 429 counts for the first week.
- [ ] Rollback: remove the Kundli route from the proxy and menu; keep the database.
