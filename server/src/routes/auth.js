import { Router } from 'express';
import { z } from 'zod';
import { get, insert, now } from '../db.js';
import { config, isDemoEmail } from '../config.js';
import { createOtp, consumeOtp, signToken, verifyPassword, requireUser } from '../services/auth.js';
import { sendMail } from '../services/mail.js';
import { convertLead } from '../agents/intake.js';
import { audit } from '../services/audit.js';

export const authRoutes = Router();
const hits = new Map();
function limited(key, max = 5, windowMs = 10 * 6e4) {
  const t = Date.now();
  const arr = (hits.get(key) || []).filter((x) => t - x < windowMs);
  arr.push(t);
  hits.set(key, arr);
  return arr.length > max;
}
const Email = z.string().trim().toLowerCase().email();
const STAFF_MSG = 'This is a staff account. Owners and reviewers sign in with a password on the Staff sign-in page.';
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role });

authRoutes.post('/otp', async (req, res) => {
  const email = Email.parse(req.body?.email);
  if (limited(`otp:${email}`)) return res.status(429).json({ error: 'Too many codes requested. Try again in 10 minutes.' });
  if (get(`SELECT id FROM users WHERE email=? AND role!='customer'`, email)) return res.status(409).json({ error: STAFF_MSG });
  const code = createOtp(email, 'login');
  await sendMail(email, 'Your Digital AI World sign-in code', `Your code is ${code}. It expires in 10 minutes.`);
  res.json({ sent: true });
});

authRoutes.post('/verify', (req, res) => {
  const { email, code, name, leadId } = z.object({ email: Email, code: z.string(), name: z.string().max(80).optional(), leadId: z.string().optional() }).parse(req.body);
  if (limited(`verify:${email}`, 10)) return res.status(429).json({ error: 'Too many attempts' });
  if (!consumeOtp(email, 'login', code)) return res.status(401).json({ error: 'Invalid or expired code' });
  let user = get(`SELECT * FROM users WHERE email=?`, email);
  if (!user) {
    insert('users', { email, name: name || email.split('@')[0], role: 'customer', created_at: now() });
    user = get(`SELECT * FROM users WHERE email=?`, email);
    audit(`human:${email}`, 'account_created');
  }
  if (user.role !== 'customer') return res.status(409).json({ error: STAFF_MSG });
  const projectId = leadId ? convertLead(leadId, user) : null;
  res.json({ token: signToken(user), user: publicUser(user), projectId });
});

authRoutes.post('/staff', (req, res) => {
  const { email, password } = z.object({ email: Email, password: z.string() }).parse(req.body);
  if (limited(`staff:${email}`, 10)) return res.status(429).json({ error: 'Too many attempts' });
  const user = get(`SELECT * FROM users WHERE email=? AND role IN ('owner','reviewer')`, email);
  if (config.isProd && isDemoEmail(email)) return res.status(401).json({ error: 'Invalid credentials' });
  if (!user || !verifyPassword(password, user.password_hash)) return res.status(401).json({ error: 'Invalid credentials' });
  audit(`human:${email}`, 'staff_login');
  res.json({ token: signToken(user), user: publicUser(user) });
});

/** Test mode only: show built-in staff accounts on the sign-in page. */
authRoutes.get('/demo-accounts', (req, res) => {
  if (config.isProd) return res.status(404).json({ error: 'Not found' });
  res.json(config.demoStaff.map(({ email, password, role }) => ({ email, password, role })));
});

authRoutes.get('/me', requireUser(), (req, res) => res.json(req.user));

/** One-time code for payments and final acceptance (sent to the signed-in account holder). */
authRoutes.post('/action-code', requireUser('customer'), async (req, res) => {
  if (limited(`action:${req.user.email}`, 10)) return res.status(429).json({ error: 'Too many codes requested' });
  const code = createOtp(req.user.email, 'approve');
  await sendMail(req.user.email, 'Your approval code', `Your one-time approval code is ${code}. Never share it — our agents will never ask for it.`);
  res.json({ sent: true });
});
