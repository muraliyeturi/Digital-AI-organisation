import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT, role TEXT NOT NULL, password_hash TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS otps (id INTEGER PRIMARY KEY, email TEXT, code_hash TEXT, purpose TEXT, expires_at TEXT, used INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS leads (id TEXT PRIMARY KEY, step INTEGER DEFAULT 0, brief TEXT DEFAULT '{}', status TEXT DEFAULT 'open', user_id INTEGER, project_id INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS projects (id INTEGER PRIMARY KEY, customer_id INTEGER, title TEXT, package TEXT, currency TEXT, stage INTEGER DEFAULT 1,
  status TEXT DEFAULT 'active', pause_reason TEXT, brief TEXT, estimate TEXT, rounds TEXT DEFAULT '{}', artifacts TEXT DEFAULT '{}',
  staging_url TEXT, live_url TEXT, csat INTEGER, created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS gates (id INTEGER PRIMARY KEY, project_id INTEGER, type TEXT, approver TEXT, stage INTEGER, status TEXT DEFAULT 'pending',
  payload TEXT, recommendation TEXT, prepared_by TEXT, decided_by INTEGER, decided_by_name TEXT, decided_at TEXT, comment TEXT, reminders INTEGER DEFAULT 0, created_at TEXT);
CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, project_id INTEGER, lead_id TEXT, author TEXT, author_type TEXT, channel TEXT, body TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS handoffs (id INTEGER PRIMARY KEY, project_id INTEGER, stage INTEGER, from_agent TEXT, to_agent TEXT, note TEXT, acknowledged_at TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS invoices (id INTEGER PRIMARY KEY, project_id INTEGER, milestone TEXT, amount REAL, currency TEXT, status TEXT DEFAULT 'open',
  stripe_session TEXT, payment_intent TEXT, paid_at TEXT, refunded REAL DEFAULT 0, created_at TEXT);
CREATE TABLE IF NOT EXISTS files (id INTEGER PRIMARY KEY, project_id INTEGER, name TEXT, kind TEXT, path TEXT, licence TEXT, uploaded_by TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY, project_id INTEGER, target TEXT, x REAL, y REAL, body TEXT, author TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS tickets (id INTEGER PRIMARY KEY, project_id INTEGER, body TEXT, hours REAL, status TEXT DEFAULT 'open', reply TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, actor TEXT, action TEXT, project_id INTEGER, detail TEXT, ok INTEGER DEFAULT 1, created_at TEXT);
CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY, project_id INTEGER, agent TEXT, action TEXT, args TEXT, status TEXT DEFAULT 'queued', error TEXT, created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS agent_state (key TEXT PRIMARY KEY, paused INTEGER DEFAULT 0, task TEXT, project_id INTEGER, updated_at TEXT);
CREATE TABLE IF NOT EXISTS controls (key TEXT PRIMARY KEY, paused INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS price_book (key TEXT PRIMARY KEY, label TEXT, unit TEXT, unit_price REAL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY, agent TEXT, body TEXT, created_at TEXT);
`;

let db;
export function getDb() {
  if (!db) {
    if (config.dbPath !== ':memory:') fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
    db = new DatabaseSync(config.dbPath);
    db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
    db.exec(SCHEMA);
  }
  return db;
}
export const all = (sql, ...p) => getDb().prepare(sql).all(...p);
export const get = (sql, ...p) => getDb().prepare(sql).get(...p);
export const run = (sql, ...p) => getDb().prepare(sql).run(...p);
export const now = () => new Date().toISOString();
export const json = (v, d = null) => (v == null ? d : JSON.parse(v));
export function resetDb() { db?.close(); db = undefined; }

/** Insert a row from an object; returns new id. */
export function insert(table, row) {
  const keys = Object.keys(row);
  const vals = keys.map((k) => (row[k] !== null && typeof row[k] === 'object' ? JSON.stringify(row[k]) : row[k]));
  return Number(run(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`, ...vals).lastInsertRowid);
}
export function update(table, id, row, idCol = 'id') {
  const keys = Object.keys(row);
  const vals = keys.map((k) => (row[k] !== null && typeof row[k] === 'object' ? JSON.stringify(row[k]) : row[k]));
  run(`UPDATE ${table} SET ${keys.map((k) => `${k}=?`).join(',')} WHERE ${idCol}=?`, ...vals, id);
}
