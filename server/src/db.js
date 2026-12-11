// Database layer — SQLite. One database stores everything for the website and the apps.
//   • Laptop (default): a local file, server/data/arogyamitra.db, via Node's built-in `node:sqlite`.
//   • Online (free hosting): a Turso cloud database (hosted SQLite) when TURSO_DATABASE_URL
//     and TURSO_AUTH_TOKEN are set — the host's own disk is wiped on restart, Turso keeps the data.
//   • DB_DRIVER=libsql uses the Turso driver on a local file (used to test that driver offline).
// In the pitch deck the production stack is PostgreSQL + Redis; for a pilot SQLite gives the
// same relational model. Slot locking (Redis in the deck) is done with a partial UNIQUE index,
// so two people can never book the same slot.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(here, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
export const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'arogyamitra.db');

const TURSO_URL = process.env.TURSO_DATABASE_URL;
export const DB_KIND = TURSO_URL ? 'turso' : process.env.DB_DRIVER === 'libsql' ? 'libsql-file' : 'sqlite-file';

// Turso runs as an "embedded replica" by default: a local copy of the cloud database is
// downloaded at start-up, reads are served from it (instant), and every write goes
// straight to Turso, so the cloud copy is always the source of truth. Without it every
// query is a network round trip, and because this driver is synchronous a slow page
// would freeze the whole server. TURSO_REPLICA=off talks to Turso directly instead.
const TURSO_REPLICA = TURSO_URL && process.env.TURSO_REPLICA !== 'off';

async function openDb() {
  if (DB_KIND === 'sqlite-file') return new DatabaseSync(DB_PATH);
  const { default: Database } = await import('libsql');
  if (!TURSO_URL) return new Database(DB_PATH);
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!TURSO_REPLICA) return new Database(TURSO_URL, { authToken });
  try {
    const replica = new Database(process.env.TURSO_REPLICA_PATH || path.join(DATA_DIR, 'turso-replica.db'), {
      syncUrl: TURSO_URL,
      authToken,
      syncPeriod: 30, // also pull changes made elsewhere (e.g. a laptop on the same database)
    });
    replica.sync();
    return replica;
  } catch (e) {
    // e.g. Windows/OneDrive folders can block the replica file; fall back to direct mode.
    console.warn(`[db] Turso replica unavailable (${e.message}); using direct cloud mode.`);
    return new Database(TURSO_URL, { authToken });
  }
}

export const db = await openDb();
if (DB_KIND !== 'turso') db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  email TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'patient' CHECK (role IN ('patient','clinic','admin')),
  lang TEXT NOT NULL DEFAULT 'en',
  large_text INTEGER NOT NULL DEFAULT 0,
  sms_reminders INTEGER NOT NULL DEFAULT 0,
  whatsapp_opt_in INTEGER NOT NULL DEFAULT 1,
  ai_consent INTEGER NOT NULL DEFAULT 0,
  referral_code TEXT UNIQUE,
  referred_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  premium_until TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS family_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relation TEXT NOT NULL DEFAULT 'self',
  age INTEGER,
  gender TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS caregivers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  caregiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (owner_id, caregiver_id)
);

CREATE TABLE IF NOT EXISTS clinics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  specialty TEXT NOT NULL,
  doctor_name TEXT,
  qualifications TEXT,
  registration_no TEXT,
  languages TEXT NOT NULL DEFAULT 'en,hi',
  insurance TEXT NOT NULL DEFAULT '',
  address TEXT,
  city TEXT NOT NULL DEFAULT 'Lucknow',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  phone TEXT,
  fee INTEGER NOT NULL DEFAULT 300,
  open_time TEXT NOT NULL DEFAULT '10:00',
  close_time TEXT NOT NULL DEFAULT '18:00',
  slot_minutes INTEGER NOT NULL DEFAULT 15,
  days TEXT NOT NULL DEFAULT '1,2,3,4,5,6',
  video_consult INTEGER NOT NULL DEFAULT 0,
  about TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected')),
  status_note TEXT,
  verified_at TEXT,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','basic','pro')),
  plan_until TEXT,
  rating_sum INTEGER NOT NULL DEFAULT 0,
  rating_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  clinic_id INTEGER NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id INTEGER REFERENCES family_members(id) ON DELETE SET NULL,
  patient_name TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'in_person' CHECK (mode IN ('in_person','video')),
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled','completed','no_show')),
  booking_fee INTEGER NOT NULL DEFAULT 0,
  video_link TEXT,
  reminder_sent INTEGER NOT NULL DEFAULT 0,
  rated INTEGER NOT NULL DEFAULT 0,
  clinic_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Slot lock: only one active booking per clinic/date/time.
CREATE UNIQUE INDEX IF NOT EXISTS ux_booking_slot
  ON bookings (clinic_id, date, time) WHERE status IN ('confirmed','completed');

CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id INTEGER REFERENCES family_members(id) ON DELETE SET NULL,
  medicine TEXT NOT NULL,
  dose TEXT,
  meal TEXT NOT NULL DEFAULT 'after' CHECK (meal IN ('before','after','with','any')),
  times TEXT NOT NULL,            -- JSON array of "HH:MM"
  start_date TEXT NOT NULL,
  end_date TEXT,
  notes TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS dose_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reminder_id INTEGER NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('taken','skipped','snoozed')),
  snooze_until TEXT,
  logged_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (reminder_id, date, time)
);

CREATE TABLE IF NOT EXISTS articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  specialty TEXT,
  reviewed_by TEXT NOT NULL,
  read_minutes INTEGER NOT NULL DEFAULT 2,
  translations TEXT NOT NULL,     -- JSON {lang: {title, summary, body}}
  keywords TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('sms','whatsapp','in_app')),
  to_phone TEXT,
  body TEXT NOT NULL,
  status TEXT NOT NULL,           -- sent | logged | failed
  provider TEXT NOT NULL,         -- twilio | local-log
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS health_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id INTEGER REFERENCES family_members(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'note',
  date TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS vitals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id INTEGER REFERENCES family_members(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('bp','sugar','weight','pulse','spo2')),
  value1 REAL NOT NULL,           -- systolic for bp, otherwise the value
  value2 REAL,                    -- diastolic for bp
  context TEXT,                   -- sugar: fasting | after_meal | random
  measured_at TEXT NOT NULL,      -- local "YYYY-MM-DD HH:MM"
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ix_vitals_user ON vitals (user_id, kind, measured_at);

-- One-time passwords for sign-up, sent by email (only a hash of the code is stored).
DROP TABLE IF EXISTS otp_codes;
CREATE TABLE IF NOT EXISTS signup_otps (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ratings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  clinic_id INTEGER NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS nps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  role TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 10),
  comment TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS consents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  granted INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  clinic_id INTEGER REFERENCES clinics(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,             -- clinic_plan | premium
  item TEXT NOT NULL,
  amount_inr INTEGER NOT NULL,
  ref TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'mock',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_queries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  engine TEXT NOT NULL,           -- claude | rules | emergency
  specialty TEXT,
  urgency TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// ---- small helpers -------------------------------------------------------
// The libsql driver adds a `_metadata` field to each row; drop it so API responses stay the same.
// Turso also re-writes table definitions and upper-cases column names that are SQL
// keywords (clinics.plan comes back as "PLAN"). All our columns are lower-case, so
// lower-case every key to keep row.plan working everywhere.
const clean = (row) => {
  if (!row || typeof row !== 'object') return row;
  if ('_metadata' in row) delete row._metadata;
  for (const k of Object.keys(row)) {
    const low = k.toLowerCase();
    if (k !== low) { row[low] = row[k]; delete row[k]; }
  }
  return row;
};
export const one = (sql, ...p) => clean(db.prepare(sql).get(...p));
export const all = (sql, ...p) => db.prepare(sql).all(...p).map(clean);
export const run = (sql, ...p) => db.prepare(sql).run(...p);

export function tx(fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** Local date helpers (server runs in the clinic's timezone — IST in the pilot). */
export function todayStr(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function nowHM(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}
export function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return todayStr(d);
}
