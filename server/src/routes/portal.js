import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { config } from '../config.js';
import { all, get, insert, now, update } from '../db.js';
import { requireUser, consumeOtp } from '../services/auth.js';
import { payments } from '../services/payments.js';
import { audit } from '../services/audit.js';
import { enqueue } from '../services/jobs.js';
import { priceBook } from '../services/settings.js';
import { resumeIfQuiet } from '../services/scheduler.js';
import { getProject, decideGate, parseGate, STAGES, say } from '../domain/workflow.js';
import { onInvoicePaid } from '../agents/actions.js';
import { write } from '../agents/llm.js';

export const portalRoutes = Router();
portalRoutes.use(requireUser('customer'));

const own = (req, id = req.params.id) => {
  const p = getProject(Number(id));
  if (p.customer_id !== req.user.id) throw Object.assign(new Error('Not your project'), { status: 403 });
  return p;
};

/** Plan dates for both sides from the estimate timeline. */
function schedule(p) {
  if (!p.estimate) return [];
  let d = new Date(p.created_at);
  const addDays = (n) => { d = new Date(d.getTime() + n * 864e5 * 1.4); return d.toISOString().slice(0, 10); }; // working→calendar
  const t = p.estimate.timeline;
  return [...t.ours.slice(0, 2).map((s) => ({ ...s, who: 'us' })), { ...t.customer[0], who: 'you' }, ...t.ours.slice(2, 4).map((s) => ({ ...s, who: 'us' })),
    { ...t.customer[1], who: 'you' }, { ...t.ours[4], who: 'us' }].map((s) => ({ ...s, due: addDays(s.days) }));
}

portalRoutes.get('/projects', (req, res) => {
  res.json(all(`SELECT id, title, stage, status, currency, created_at FROM projects WHERE customer_id=? ORDER BY id DESC`, req.user.id).map((p) => ({
    ...p, stageName: STAGES[p.stage - 1],
    waiting: get(`SELECT COUNT(*) n FROM gates WHERE project_id=? AND status='pending' AND approver='customer'`, p.id).n,
  })));
});

portalRoutes.get('/projects/:id', (req, res) => {
  const p = own(req);
  res.json({
    project: { id: p.id, title: p.title, stage: p.stage, status: p.status, currency: p.currency, brief: p.brief, estimate: p.estimate,
      staging_url: p.staging_url, live_url: p.live_url, csat: p.csat, artifacts: { previewUrl: p.artifacts.previewUrl, directions: p.artifacts.directions, checklist: p.artifacts.checklist }, rounds: p.rounds },
    stages: STAGES, schedule: schedule(p),
    gates: all(`SELECT * FROM gates WHERE project_id=? AND approver='customer' ORDER BY id`, p.id).map(parseGate),
    invoices: all(`SELECT id, milestone, amount, currency, status, paid_at, refunded FROM invoices WHERE project_id=? ORDER BY id`, p.id),
    messages: all(`SELECT author, author_type, body, created_at FROM messages WHERE project_id=? AND channel='customer' ORDER BY id`, p.id),
    files: all(`SELECT id, name, kind, licence, uploaded_by, created_at FROM files WHERE project_id=? ORDER BY id`, p.id),
    comments: all(`SELECT * FROM comments WHERE project_id=? ORDER BY id`, p.id),
    tickets: all(`SELECT * FROM tickets WHERE project_id=? ORDER BY id DESC`, p.id),
  });
});

portalRoutes.post('/gates/:id/decide', (req, res) => {
  const g = get(`SELECT project_id FROM gates WHERE id=?`, Number(req.params.id));
  if (!g) return res.status(404).json({ error: 'Gate not found' });
  own(req, g.project_id);
  resumeIfQuiet(g.project_id);
  const body = z.object({ decision: z.enum(['approve', 'changes', 'decline']), comment: z.string().max(4000).optional(), otp: z.string().optional(),
    edits: z.record(z.string(), z.any()).optional() }).parse(req.body);
  res.json(decideGate(Number(req.params.id), req.user, body));
});

const ownInvoice = (req) => {
  const inv = get(`SELECT * FROM invoices WHERE id=?`, Number(req.params.id));
  if (!inv) throw Object.assign(new Error('Invoice not found'), { status: 404 });
  return { inv, p: own(req, inv.project_id) };
};

portalRoutes.post('/invoices/:id/checkout', async (req, res) => {
  const { inv, p } = ownInvoice(req);
  if (inv.status !== 'open') return res.status(409).json({ error: 'Invoice is not open' });
  if (!consumeOtp(req.user.email, 'approve', req.body?.otp)) return res.status(401).json({ error: 'Valid one-time code required for payments' });
  const s = await payments().createCheckout({ invoice: inv, project: p, email: req.user.email });
  update('invoices', inv.id, { stripe_session: s.id });
  audit(`human:${req.user.email}`, 'checkout_started', p.id, { invoiceId: inv.id });
  res.json({ url: s.url });
});

portalRoutes.post('/invoices/:id/confirm', async (req, res) => {
  const { inv } = ownInvoice(req);
  if (!inv.stripe_session) return res.status(409).json({ error: 'No checkout session' });
  const s = await payments().retrieve(inv.stripe_session);
  if (s.paid) onInvoicePaid(inv.id, s.paymentIntent);
  res.json({ paid: s.paid });
});

portalRoutes.post('/projects/:id/messages', async (req, res) => {
  const p = own(req);
  resumeIfQuiet(p.id);
  const body = z.string().trim().min(1).max(4000).parse(req.body?.body);
  say(p.id, req.user.name || req.user.email, body, 'customer', 'customer');
  let hint = '';
  if (/refund|cancel/i.test(body)) hint = ' If you want to cancel, use "Cancel project" in Overview; our owner reviews every refund within 24 hours.';
  else if (/add|change|extra|new page/i.test(body)) hint = ' For new scope, use "Request a change" — you\'ll get a small quote, and work starts only after you approve it.';
  const reply = await write('lead', `Reply to the customer as their Lead Manager. Project stage: ${STAGES[p.stage - 1]}.`, { message: body },
    `Thanks for your message — noted on your project board. I'll come back within 1 working hour.${hint}`);
  say(p.id, 'lead', reply + (reply.includes(hint) ? '' : hint), 'customer');
  res.json({ ok: true });
});

portalRoutes.get('/pricebook', (req, res) => res.json(priceBook().filter((x) => x.key !== 'care_plan')));

portalRoutes.post('/projects/:id/changes', (req, res) => {
  const p = own(req);
  const keys = new Set(priceBook().map((x) => x.key));
  const { description, components } = z.object({ description: z.string().min(3).max(2000),
    components: z.array(z.object({ key: z.string().refine((k) => keys.has(k), 'Unknown component'), units: z.number().positive().max(100) })).min(1) }).parse(req.body);
  enqueue(p.id, 'lead', 'change.quote', { components, description, reason: `Customer change request: ${description.slice(0, 80)}` });
  res.json({ queued: true });
});

portalRoutes.post('/projects/:id/cancel', (req, res) => {
  const p = own(req);
  if (['cancelled', 'declined', 'closed'].includes(p.status)) return res.status(409).json({ error: 'Project already closed' });
  const reason = z.string().max(2000).parse(req.body?.reason || 'Customer cancelled');
  enqueue(p.id, 'finance', 'case.prepare', { kind: 'refund', reason });
  say(p.id, 'lead', 'Your cancellation request has gone to our owner, who decides within 24 hours.', 'customer');
  res.json({ queued: true });
});

portalRoutes.post('/projects/:id/files', (req, res) => {
  const p = own(req);
  const { name, contentBase64, licence } = z.object({ name: z.string().min(1).max(200), contentBase64: z.string().max(7_000_000), licence: z.string().max(200).optional() }).parse(req.body);
  const safe = `${Date.now()}-${path.basename(name).replace(/[^\w.-]/g, '_')}`;
  const dir = path.join(config.uploadDir, String(p.id));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, safe), Buffer.from(contentBase64, 'base64'));
  const id = insert('files', { project_id: p.id, name, kind: 'asset', path: path.join(String(p.id), safe), licence: licence || 'Customer-supplied', uploaded_by: req.user.email, created_at: now() });
  audit(`human:${req.user.email}`, 'file_uploaded', p.id, { name });
  res.json({ id });
});

portalRoutes.get('/files/:id', (req, res) => {
  const f = get(`SELECT * FROM files WHERE id=?`, Number(req.params.id));
  if (!f?.path) return res.status(404).json({ error: 'File not found' });
  own(req, f.project_id);
  res.download(path.resolve(config.uploadDir, f.path), f.name);
});

portalRoutes.post('/projects/:id/comments', (req, res) => {
  const p = own(req);
  const c = z.object({ target: z.enum(['design', 'staging']), x: z.number().min(0).max(100), y: z.number().min(0).max(100), body: z.string().min(1).max(1000) }).parse(req.body);
  res.json({ id: insert('comments', { project_id: p.id, ...c, author: req.user.name || req.user.email, created_at: now() }) });
});

portalRoutes.post('/projects/:id/tickets', (req, res) => {
  const p = own(req);
  if (p.stage < 9) return res.status(409).json({ error: 'Support tickets open after launch; use chat before then.' });
  const body = z.string().min(3).max(4000).parse(req.body?.body);
  const ticketId = insert('tickets', { project_id: p.id, body, created_at: now() });
  enqueue(p.id, 'support', 'ticket.handle', { ticketId });
  res.json({ id: ticketId });
});

portalRoutes.post('/projects/:id/csat', (req, res) => {
  const p = own(req);
  if (p.stage < 9 || !p.live_url) return res.status(409).json({ error: 'Survey opens after launch' });
  const { score, comment } = z.object({ score: z.number().int().min(1).max(5), comment: z.string().max(2000).optional() }).parse(req.body);
  update('projects', p.id, { csat: score, status: 'closed', updated_at: now() });
  say(p.id, req.user.name, `CSAT ${score}/5 ${comment || ''}`, 'customer', 'customer');
  audit(`human:${req.user.email}`, 'csat', p.id, { score });
  res.json({ closed: true });
});
