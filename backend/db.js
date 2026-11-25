// Database layer: SQLite via Node.js built-in `node:sqlite` (Node 22.5+).
// Creates the schema on first run and exposes a single shared connection.
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

function openDatabase(file) {
  const dbFile = file || process.env.DB_FILE || path.join(__dirname, 'data', 'eventsphere.db');
  if (dbFile !== ':memory:') fs.mkdirSync(path.dirname(dbFile), { recursive: true });

  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT    NOT NULL,
      email         TEXT    NOT NULL UNIQUE,
      password_hash TEXT    NOT NULL,
      role          TEXT    NOT NULL DEFAULT 'student' CHECK (role IN ('student','organizer')),
      created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS events (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      title        TEXT    NOT NULL,
      description  TEXT    NOT NULL DEFAULT '',
      category     TEXT    NOT NULL CHECK (category IN ('Technical','Cultural','Sports','Workshop','Seminar')),
      venue        TEXT    NOT NULL,
      event_date   TEXT    NOT NULL,
      capacity     INTEGER NOT NULL CHECK (capacity > 0),
      organizer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS registrations (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id       INTEGER NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
      event_id      INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      registered_at TEXT    NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, event_id)
    );

    CREATE INDEX IF NOT EXISTS idx_events_date ON events(event_date);
    CREATE INDEX IF NOT EXISTS idx_reg_event   ON registrations(event_id);
  `);
  return db;
}

module.exports = { openDatabase };
