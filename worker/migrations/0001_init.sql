-- Opportunities subscribers. Only what the weekly email needs.
CREATE TABLE IF NOT EXISTS subscribers (
  id TEXT PRIMARY KEY,               -- random, used in signed links
  email TEXT NOT NULL UNIQUE,        -- lower-case
  profile TEXT NOT NULL,             -- JSON, same fields as a shared profile link
  created_at TEXT NOT NULL,
  confirmed_at TEXT,                 -- when the emailed code was entered (consent)
  consent_version TEXT,              -- wording shown at the time, see docs/public-subscriptions-plan.md
  unsubscribed_at TEXT,              -- set = never send again (do-not-send list)
  last_sent_at TEXT
);
-- Waiting for a code to be entered: at most an hour.
CREATE TABLE IF NOT EXISTS pending (
  challenge TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  profile TEXT NOT NULL,
  created_at TEXT NOT NULL
);
