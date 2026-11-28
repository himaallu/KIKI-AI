// SQLite setup. The database file lives in DATA_DIR (a Docker volume in production).
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { config } from './config.js';

fs.mkdirSync(config.dataDir, { recursive: true });

export const dbPath = path.join(config.dataDir, 'kiki.db');
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    name          TEXT,
    mother_tongue TEXT,
    target_lang   TEXT,
    goal          TEXT,
    call_time     TEXT,
    dial          INTEGER DEFAULT 20,
    onboarded     INTEGER DEFAULT 0,
    created_at    TEXT
  );

  CREATE TABLE IF NOT EXISTS memory_facts (
    id         INTEGER PRIMARY KEY,
    user_id    TEXT,
    fact       TEXT,
    created_at TEXT
  );

  CREATE TABLE IF NOT EXISTS calls (
    id                 INTEGER PRIMARY KEY,
    user_id            TEXT,
    started_at         TEXT,
    ended_at           TEXT,
    target_words_count INTEGER DEFAULT 0,
    noise_failures     INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS messages (
    id         INTEGER PRIMARY KEY,
    user_id    TEXT,
    call_id    INTEGER NULL,
    role       TEXT,   -- 'user' | 'kiki'
    text       TEXT,
    kind       TEXT,   -- 'chat' | 'call' | 'system'
    created_at TEXT
  );

  CREATE TABLE IF NOT EXISTS words (
    user_id      TEXT,
    word         TEXT,
    lang         TEXT,
    status       TEXT,  -- 'understands' | 'can_say'
    correct_uses INTEGER DEFAULT 0,
    first_seen   TEXT,
    PRIMARY KEY (user_id, word)
  );

  CREATE TABLE IF NOT EXISTS recaps (
    id           INTEGER PRIMARY KEY,
    call_id      INTEGER,
    phrases_json TEXT,
    created_at   TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_messages_user ON messages(user_id, id);
  CREATE INDEX IF NOT EXISTS idx_facts_user    ON memory_facts(user_id);
  CREATE INDEX IF NOT EXISTS idx_calls_user    ON calls(user_id);
`);

export function dbHealthy() {
  try {
    return db.prepare('SELECT 1 AS ok').get().ok === 1;
  } catch {
    return false;
  }
}
