-- Arcadia cloud: control-plane schema (D1).
--
-- D1 holds what must be listed, joined or kept unique across the whole platform:
-- accounts, identities, the project index, the asset index and published slugs.
-- The contents of a project (world document, history, checkpoints, chat) are NOT
-- here; they live in that project's Durable Object.
--
-- Every tenant-owned table carries account_id, and every query in the Worker
-- filters on it.

CREATE TABLE accounts (
  id         TEXT PRIMARY KEY,              -- UUID; the tenant id
  name       TEXT NOT NULL,                 -- display name
  plan       TEXT NOT NULL DEFAULT 'free',
  created_at INTEGER NOT NULL               -- Unix milliseconds
);

-- External identities that can sign in to an account. One row per (provider, subject):
-- ('dev', 'alice') today; ('passkey', <credential id>) or ('github', <user id>) later.
CREATE TABLE identities (
  provider   TEXT NOT NULL,
  subject    TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (provider, subject)
);
CREATE INDEX identities_by_account ON identities(account_id);

CREATE TABLE projects (
  id          TEXT PRIMARY KEY,             -- UUID
  account_id  TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  version     INTEGER NOT NULL DEFAULT 1,   -- last world version reported by the project object (may lag ~30 s)
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX projects_by_account ON projects(account_id, updated_at DESC);

-- One row per stored file. Bytes are in R2 at accounts/<account>/projects/<project>/assets/<id>.
-- A row is inserted as 'pending' before the upload (that reserves quota) and becomes 'ready' after.
CREATE TABLE assets (
  id           TEXT PRIMARY KEY,            -- UUID
  account_id   TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('asset', 'audio')),
  name         TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size         INTEGER NOT NULL CHECK (size >= 0),
  status       TEXT NOT NULL CHECK (status IN ('pending', 'ready')),
  meta         TEXT,                        -- JSON: provenance of imported audio (source, title, credits, license)
  created_at   INTEGER NOT NULL
);
CREATE INDEX assets_by_project ON assets(account_id, project_id, created_at DESC);

-- Published games. The primary key makes a slug unique platform-wide; KV only mirrors this for fast reads.
CREATE TABLE publications (
  slug         TEXT PRIMARY KEY,
  project_id   TEXT NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
  account_id   TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  version      INTEGER NOT NULL,            -- world version that was published
  r2_key       TEXT NOT NULL,               -- snapshot object
  runtime      TEXT NOT NULL,               -- runtime version the game was published for
  title        TEXT NOT NULL,
  published_at INTEGER NOT NULL
);
CREATE INDEX publications_by_account ON publications(account_id);
