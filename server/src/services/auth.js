import crypto from 'node:crypto';
import { config } from '../config.js';
import { get, insert, run, now } from '../db.js';

const b64 = (s) => Buffer.from(s).toString('base64url');
const hmac = (s) => crypto.createHmac('sha256', config.secret).update(s).digest('base64url');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(pw, salt, 32).toString('hex')}`;
}
export function verifyPassword(pw, stored) {
  if (!stored) return false;
  const [salt, hash] = stored.split(':');
  const a = Buffer.from(hash, 'hex');
  const b = crypto.scryptSync(pw, salt, 32);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function signToken(user, ttlHours = 12) {
  const body = b64(JSON.stringify({ id: user.id, role: user.role, exp: Date.now() + ttlHours * 36e5 }));
  return `${body}.${hmac(body)}`;
}
export function verifyToken(token) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const expected = hmac(body);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const p = JSON.parse(Buffer.from(body, 'base64url').toString());
  return p.exp > Date.now() ? p : null;
}

/** One-time codes for sign-in, payments and final acceptance. */
export function createOtp(email, purpose) {
  const code = String(crypto.randomInt(100000, 1000000));
  run(`UPDATE otps SET used=1 WHERE email=? AND purpose=?`, email, purpose);
  insert('otps', { email, purpose, code_hash: sha(code), expires_at: new Date(Date.now() + 10 * 6e4).toISOString() });
  return code;
}
export function consumeOtp(email, purpose, code) {
  const row = get(`SELECT * FROM otps WHERE email=? AND purpose=? AND used=0 AND expires_at>? ORDER BY id DESC`, email, purpose, now());
  if (!row || row.code_hash !== sha(String(code || ''))) return false;
  run(`UPDATE otps SET used=1 WHERE id=?`, row.id);
  return true;
}

/** Express middleware: require a signed-in human with one of the roles. */
export const requireUser = (...roles) => (req, res, next) => {
  const p = verifyToken((req.headers.authorization || '').replace(/^Bearer /, ''));
  const user = p && get(`SELECT id, email, name, role FROM users WHERE id=?`, p.id);
  if (!user) return res.status(401).json({ error: 'Sign in required' });
  if (roles.length && !roles.includes(user.role)) return res.status(403).json({ error: 'Not allowed' });
  req.user = user;
  next();
};

/** Unguessable preview links for design/staging/live previews. */
export const previewKey = (projectId, kind) => hmac(`preview:${projectId}:${kind}`).slice(0, 16);
export const previewUrl = (projectId, kind) => `/previews/${projectId}/${kind}?k=${previewKey(projectId, kind)}`;
