-- BenzineTracker schema (idempotent: safe to apply on every startup)

CREATE TABLE IF NOT EXISTS persons (
  id       INTEGER PRIMARY KEY,
  name     TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  -- OIDC mapping columns (added by backend: needed to map login -> person)
  email    TEXT,
  username TEXT
);

CREATE TABLE IF NOT EXISTS cars (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  avg_l_100km REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS trips (
  id                 INTEGER PRIMARY KEY,
  person_id          INT NOT NULL REFERENCES persons(id),
  car_id             INT NOT NULL REFERENCES cars(id),
  date               TEXT NOT NULL,             -- ISO date/datetime of the trip
  km                 REAL NOT NULL,
  l_100km_override   REAL NULL,                 -- per-trip consumption override
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS fillings (
  id         INTEGER PRIMARY KEY,
  person_id  INT NOT NULL REFERENCES persons(id),
  car_id     INT NOT NULL REFERENCES cars(id),
  date       TEXT NOT NULL,
  liters     REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS reservations (
  id         INTEGER PRIMARY KEY,
  car_id     INT NOT NULL REFERENCES cars(id),
  person_id  INT NOT NULL REFERENCES persons(id),
  date_start TEXT NOT NULL,             -- ISO date or ISO datetime (local time)
  date_end   TEXT NOT NULL,             -- ISO date or ISO datetime (local time)
  start_time TEXT,                      -- 'HH:MM' or NULL (same-day hourly booking)
  end_time   TEXT,                      -- 'HH:MM' or NULL
  note       TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS user_tokens (
  id         INTEGER PRIMARY KEY,
  person_id  INT NOT NULL REFERENCES persons(id),
  token      TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id     INTEGER PRIMARY KEY,
  at     TEXT NOT NULL,
  actor  TEXT,
  action TEXT NOT NULL,
  detail TEXT
);

-- Idempotent seed (fixed ids + INSERT OR IGNORE).
-- NOTE: persons are NOT seeded anymore — they are created by OIDC login
-- (production) or via POST /api/auth/dev/persons (DEV_MODE). Seeded rows had
-- no email/username, so every OIDC login created a duplicate person.
INSERT OR IGNORE INTO cars (id, name, avg_l_100km) VALUES (1, 'VW Polo 2013', 5.5);
INSERT OR IGNORE INTO cars (id, name, avg_l_100km) VALUES (2, 'Peugeot 208 2014', 5.0);
