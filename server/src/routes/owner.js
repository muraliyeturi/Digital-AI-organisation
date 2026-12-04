import { Router } from 'express';
import { z } from 'zod';
import { all, get, insert, now, run, update, json } from '../db.js';
import { requireUser, hashPassword } from '../services/auth.js';
import { audit } from '../services/audit.js';
import { setControl, setAgentPaused } from '../services/controls.js';
import { resumeBlocked, recentTasks } from '../services/jobs.js';
import { priceBook, fxRates, setSetting } from '../services/settings.js';
import { tick } from '../services/scheduler.js';
import { AGENTS, agentByKey } from '../agents/roster.js';
import { write } from '../agents/llm.js';
import { decideGate, getProject, parseGate, STAGES } from '../domain/workflow.js';
import { marginCheck } from '../domain/estimate.js';

export const ownerRoutes = Router();
ownerRoutes.use(requireUser('owner', 'reviewer'));
const ownerOnly = requireUser('owner');

/** Approval queue: every gate waiting on a human (not customer), oldest first. */
ownerRoutes.get('/queue', (req, res) => {
  const roles = req.user.role === 'owner' ? ['owner', 'reviewer'] : ['reviewer'];
  res.json(all(`SELECT g.*, p.title, p.currency FROM gates g JOIN projects p ON p.id=g.project_id WHERE g.status='pending' AND g.approver IN (${roles.map(() => '?').join(',')}) ORDER BY g.id`, ...roles)
    .map((g) => ({ ...parseGate(g), ageHours: Math.round((Date.now() - new Date(g.created_at)) / 36e5), targetHours: 24 })));
});

ownerRoutes.post('/gates/:id/decide', (req, res) => {
  const body = z.object({ decision: z.enum(['approve', 'changes', 'decline']), comment: z.string().max(4000).optional(),
    adjustments: z.object({ discount: z.number().min(0).optional(), contingency: z.number().min(0).max(0.5).optional(), thirdParty: z.number().min(0).optional() }).optional() }).parse(req.body);
  res.json(decideGate(Number(req.params.id), req.user, body));
});

/** Agent Floor: avatars, work, pipeline, money, switches, discussion log. */
ownerRoutes.get('/floor', (req, res) => {
  const projects = all(`SELECT * FROM projects`);
  const leads = get(`SELECT COUNT(*) n FROM leads`).n;
  const invoices = all(`SELECT * FROM invoices`);
  const sum = (arr) => Math.round(arr.reduce((s, i) => s + i.amount, 0) * 100) / 100;
  const fx = fxRates();
  const usd = (i) => ({ ...i, amount: i.amount / (fx[i.currency] || 1) });
  res.json({
    agents: AGENTS.map((a) => ({ ...a, ...get(`SELECT paused, task, project_id, updated_at FROM agent_state WHERE key=?`, a.key) })),
    companyPaused: !!get(`SELECT paused FROM controls WHERE key='company'`)?.paused,
    pipeline: {
      leads,
      estimatesSent: get(`SELECT COUNT(*) n FROM gates WHERE type='estimate_accepted' AND status='pending'`).n,
      accepted: projects.filter((p) => p.stage >= 3).length,
      inDelivery: projects.filter((p) => p.stage >= 3 && p.stage <= 8 && p.status === 'active').length,
      launched: projects.filter((p) => p.live_url).length,
    },
    money: {
      currency: 'USD',
      depositsReceived: sum(invoices.filter((i) => i.milestone === 'deposit' && i.status !== 'open').map(usd)),
      collected: sum(invoices.filter((i) => i.status !== 'open').map(usd)),
      outstanding: sum(invoices.filter((i) => i.status === 'open').map(usd)),
      margins: projects.filter((p) => p.estimate).map((p) => ({ id: p.id, title: p.title, ...marginCheck(json(p.estimate)) })),
    },
    discussion: all(`SELECT m.*, p.title FROM messages m LEFT JOIN projects p ON p.id=m.project_id WHERE m.channel='internal' ORDER BY m.id DESC LIMIT 60`),
    reports: all(`SELECT * FROM reports ORDER BY id DESC LIMIT 20`),
    tasks: recentTasks(30),
  });
});

ownerRoutes.get('/projects', (req, res) => res.json(all(`SELECT p.*, u.email customer FROM projects p LEFT JOIN users u ON u.id=p.customer_id ORDER BY p.id DESC`)
  .map((p) => ({ ...p, brief: json(p.brief), estimate: json(p.estimate), stageName: STAGES[p.stage - 1] }))));

ownerRoutes.get('/projects/:id', (req, res) => {
  const p = getProject(Number(req.params.id));
  res.json({
    project: p, stages: STAGES,
    gates: all(`SELECT * FROM gates WHERE project_id=? ORDER BY id`, p.id).map(parseGate),
    messages: all(`SELECT * FROM messages WHERE project_id=? ORDER BY id`, p.id),
    handoffs: all(`SELECT * FROM handoffs WHERE project_id=? ORDER BY id`, p.id).map((h) => ({ ...h, note: json(h.note) })),
    invoices: all(`SELECT * FROM invoices WHERE project_id=?`, p.id),
    audit: all(`SELECT * FROM audit WHERE project_id=? ORDER BY id DESC LIMIT 200`, p.id),
  });
});

/** Ask any agent: it answers from its recorded state. */
ownerRoutes.post('/agents/:key/ask', async (req, res) => {
  const a = agentByKey[req.params.key];
  if (!a) return res.status(404).json({ error: 'Unknown agent' });
  const question = z.string().min(1).max(2000).parse(req.body?.question);
  const state = {
    status: get(`SELECT * FROM agent_state WHERE key=?`, a.key),
    tasks: all(`SELECT action, project_id, status, error, updated_at FROM tasks WHERE agent=? ORDER BY id DESC LIMIT 10`, a.key),
    said: all(`SELECT project_id, body, created_at FROM messages WHERE author=? ORDER BY id DESC LIMIT 10`, a.key),
  };
  const last = state.tasks[0];
  const fallback = `${a.name} (${a.title}): ${state.status.paused ? 'I am paused.' : state.status.task ? `Working on ${state.status.task} for project #${state.status.project_id}.` : 'Idle.'} ` +
    (last ? `Last task: ${last.action} on #${last.project_id} (${last.status}${last.error ? `: ${last.error}` : ''}).` : 'No tasks yet.');
  const answer = await write(a.key, `The owner asks: "${question}". Answer only from your recorded state below.`, state, fallback);
  audit(`human:${req.user.email}`, 'ask_agent', null, { agent: a.key, question });
  res.json({ answer });
});

/** Stop switches per agent, per project and company-wide. */
ownerRoutes.post('/controls', ownerOnly, async (req, res) => {
  const { scope, id, paused } = z.object({ scope: z.enum(['company', 'project', 'agent']), id: z.union([z.string(), z.number()]).optional(), paused: z.boolean() }).parse(req.body);
  if (scope === 'company') setControl('company', paused);
  if (scope === 'agent') { if (!agentByKey[id]) return res.status(404).json({ error: 'Unknown agent' }); setAgentPaused(id, paused); }
  if (scope === 'project') update('projects', Number(id), { status: paused ? 'paused' : 'active', pause_reason: paused ? 'owner' : null, updated_at: now() });
  audit(`human:${req.user.email}`, `${paused ? 'pause' : 'resume'}:${scope}`, scope === 'project' ? Number(id) : null, { id });
  if (!paused) resumeBlocked();
  res.json({ ok: true });
});

ownerRoutes.get('/pricebook', (req, res) => res.json({ items: priceBook(), fx: fxRates() }));
ownerRoutes.put('/pricebook', ownerOnly, (req, res) => {
  const { items, fx } = z.object({ items: z.array(z.object({ key: z.string(), unit_price: z.number().positive() })).optional(),
    fx: z.object({ USD: z.literal(1), AED: z.number().positive(), INR: z.number().positive() }).optional() }).parse(req.body);
  items?.forEach((i) => run(`UPDATE price_book SET unit_price=? WHERE key=?`, i.unit_price, i.key));
  if (fx) setSetting('fx', fx);
  audit(`human:${req.user.email}`, 'pricebook_updated', null, { items, fx });
  res.json({ items: priceBook(), fx: fxRates() });
});

ownerRoutes.get('/audit', (req, res) => res.json(all(`SELECT * FROM audit ORDER BY id DESC LIMIT 300`)));

/** Owner names human reviewers for design/code gates. */
ownerRoutes.post('/reviewers', ownerOnly, (req, res) => {
  const { email, name, password } = z.object({ email: z.string().email(), name: z.string().min(1), password: z.string().min(10) }).parse(req.body);
  if (get(`SELECT id FROM users WHERE email=?`, email.toLowerCase())) return res.status(409).json({ error: 'User exists' });
  const id = insert('users', { email: email.toLowerCase(), name, role: 'reviewer', password_hash: hashPassword(password), created_at: now() });
  audit(`human:${req.user.email}`, 'reviewer_added', null, { email });
  res.json({ id });
});

ownerRoutes.post('/scheduler/tick', ownerOnly, (req, res) => { tick(); res.json({ ok: true }); });
