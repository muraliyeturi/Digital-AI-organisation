import { all, get, run, insert, now } from '../db.js';
import { config, isDemoEmail } from '../config.js';
import { DEFAULT_PRICE_BOOK, DEFAULT_FX } from '../domain/catalog.js';
import { AGENTS } from '../agents/roster.js';
import { hashPassword } from './auth.js';

export const getSetting = (k, d) => { const r = get(`SELECT value FROM settings WHERE key=?`, k); return r ? JSON.parse(r.value) : d; };
export const setSetting = (k, v) => run(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`, k, JSON.stringify(v));
export const priceBook = () => all(`SELECT * FROM price_book ORDER BY rowid`);
export const fxRates = () => getSetting('fx', DEFAULT_FX);

/** Idempotent seed: price book, FX, agents, owner account. */
export function seed() {
  for (const [key, label, unit, price] of DEFAULT_PRICE_BOOK)
    run(`INSERT OR IGNORE INTO price_book (key, label, unit, unit_price) VALUES (?, ?, ?, ?)`, key, label, unit, price);
  if (!get(`SELECT key FROM settings WHERE key='fx'`)) setSetting('fx', DEFAULT_FX);
  for (const a of AGENTS) run(`INSERT OR IGNORE INTO agent_state (key, updated_at) VALUES (?, ?)`, a.key, now());
  const owner = get(`SELECT id FROM users WHERE role='owner' AND email NOT LIKE '%@demo.test' ORDER BY id`);
  const email = config.owner.email.toLowerCase();
  if (owner) { // .env is the source of truth for owner credentials
    const clash = get(`SELECT id FROM users WHERE email=? AND id!=?`, email, owner.id);
    if (clash) console.warn(`[seed] OWNER_EMAIL ${email} is used by another account; owner email not changed`);
    run(`UPDATE users SET email=?, name=?, password_hash=? WHERE id=?`, clash ? get(`SELECT email FROM users WHERE id=?`, owner.id).email : email,
      config.owner.name, hashPassword(config.owner.password), owner.id);
  } else if (!isDemoEmail(email))
    insert('users', { email, name: config.owner.name, role: 'owner', password_hash: hashPassword(config.owner.password), created_at: now() });
  for (const d of config.demoStaff) {
    const u = get(`SELECT id FROM users WHERE email=?`, d.email);
    if (u) run(`UPDATE users SET role=?, name=?, password_hash=? WHERE id=?`, d.role, d.name, hashPassword(d.password), u.id);
    else insert('users', { email: d.email, name: d.name, role: d.role, password_hash: hashPassword(d.password), created_at: now() });
  }
}
