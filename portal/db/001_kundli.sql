CREATE TABLE kundli_session (
  token_hash    text PRIMARY KEY,           -- SHA-256 of the cookie value
  user_id       text,                       -- NULL for a guest
  role          text NOT NULL DEFAULT 'guest' CHECK (role IN ('guest','user','admin')),
  expires_at    timestamptz NOT NULL
);
CREATE TABLE kundli_consent (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_hash  text NOT NULL,              -- HMAC of user id or guest session
  notice_version text NOT NULL,
  lang          text NOT NULL DEFAULT 'hi+en',
  is_minor      boolean NOT NULL DEFAULT false,
  guardian_declared boolean NOT NULL DEFAULT false,
  accepted_at   timestamptz NOT NULL DEFAULT now(),
  withdrawn_at  timestamptz,
  CHECK (NOT is_minor OR guardian_declared)
);
CREATE INDEX kundli_consent_subject ON kundli_consent (subject_hash);
CREATE TABLE saved_kundli (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       text NOT NULL,              -- match the existing users.id type
  consent_id    uuid NOT NULL REFERENCES kundli_consent(id),
  key_id        smallint NOT NULL,
  birth_enc     bytea NOT NULL,             -- AES-256-GCM; minors are never stored
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX saved_kundli_user ON saved_kundli (user_id);
CREATE TABLE kundli_report (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_hash  text NOT NULL,
  idempotency_key text NOT NULL,
  status        text NOT NULL CHECK (status IN ('queued','running','ready','failed','expired')),
  input_enc     bytea,                      -- cleared as soon as the PDF is built
  file_path     text,                       -- encrypted PDF, random name outside the web root
  error_code    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  started_at    timestamptz,
  expires_at    timestamptz NOT NULL,
  UNIQUE (subject_hash, idempotency_key)
);
CREATE TABLE kundli_audit (
  id            bigserial PRIMARY KEY,
  at            timestamptz NOT NULL DEFAULT now(),
  subject_hash  text NOT NULL,
  action        text NOT NULL,
  object_id     uuid                        -- never birth data
);
