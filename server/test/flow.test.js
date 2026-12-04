import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { idle } from '../src/services/jobs.js';
import { outbox } from '../src/services/mail.js';
import { setPaymentProvider } from '../src/services/payments.js';
import { tick } from '../src/services/scheduler.js';
import { run, get } from '../src/db.js';
import { config } from '../src/config.js';

let app;
const paidSessions = new Set();
setPaymentProvider({
  createCheckout: async ({ invoice }) => ({ id: `cs_${invoice.id}`, url: `https://checkout.test/${invoice.id}` }),
  retrieve: async (id) => ({ paid: paidSessions.has(id), paymentIntent: `pi_${id}` }),
  refund: async () => ({ id: 're_1' }),
});

const code = (email) => [...outbox].reverse().find((m) => m.to === email).text.match(/\d{6}/)[0];
const api = (token) => ({
  get: (u) => request(app).get(u).set('Authorization', `Bearer ${token}`),
  post: (u, b) => request(app).post(u).set('Authorization', `Bearer ${token}`).send(b),
});

async function chat(answers, currency = 'USD') {
  let lead = (await request(app).post('/api/public/chat').send({ currency })).body;
  for (const text of answers) lead = (await request(app).post(`/api/public/chat/${lead.id}/messages`).send({ text })).body;
  return lead;
}
async function customer(email, leadId) {
  await request(app).post('/api/auth/otp').send({ email }).expect(200);
  return (await request(app).post('/api/auth/verify').send({ email, code: code(email), name: 'Dana', leadId }).expect(200)).body;
}
async function actionCode(c, email) { await c.post('/api/auth/action-code').expect(200); return code(email); }
const pending = async (c, id) => (await c.get(`/api/portal/projects/${id}`)).body.gates.find((g) => g.status === 'pending');
async function ownerGate(o, type) {
  await idle();
  const g = (await o.get('/api/owner/queue')).body.find((x) => x.type === type);
  expect(g, `owner gate ${type}`).toBeTruthy();
  return g;
}
async function pay(c, email, invoice) {
  await c.post(`/api/portal/invoices/${invoice.id}/checkout`, { otp: await actionCode(c, email) }).expect(200);
  paidSessions.add(`cs_${invoice.id}`);
  await c.post(`/api/portal/invoices/${invoice.id}/confirm`).expect(200);
  await idle();
}
const ANSWERS = ['We run a dental clinic and want more bookings', 'Business website', '6 pages', 'Contact form, SEO setup', 'Content is ready', 'Logo & colours ready', 'In 4 weeks', 'Around $3000'];

beforeAll(async () => { app = createApp(); });

describe('Digital AI World end-to-end', () => {
  let owner, cust, projectId;
  const email = 'dana@clinic.test';

  it('owner signs in with password', async () => {
    const r = await request(app).post('/api/auth/staff').send({ email: config.owner.email, password: config.owner.password }).expect(200);
    owner = api(r.body.token);
  });

  it('intake: Lead Manager collects a brief, customer creates account, project starts', async () => {
    const lead = await chat(ANSWERS);
    expect(lead.status).toBe('complete');
    expect(lead.brief).toMatchObject({ type: 'business', pages: 6, contentReady: true, brand: 'ready', features: ['forms', 'seo'] });
    const r = await customer(email, lead.id);
    projectId = r.projectId;
    cust = api(r.token);
    expect(projectId).toBeTruthy();
    await idle();
  });

  it('gate 1: customer confirms brief (agents cannot)', async () => {
    const g = await pending(cust, projectId);
    expect(g.type).toBe('brief_confirmed');
    await owner.post(`/api/owner/gates/${g.id}/decide`, { decision: 'approve' }).expect(403);
    await cust.post(`/api/portal/gates/${g.id}/decide`, { decision: 'approve' }).expect(200);
  });

  it('gate 2: owner releases estimate (after asking for a discount revision)', async () => {
    let g = await ownerGate(owner, 'estimate_released');
    expect(g.payload.estimate.price).toBeGreaterThan(0);
    expect(g.recommendation).toBeTruthy();
    await cust.post(`/api/portal/gates/${g.id}/decide`, { decision: 'approve' }).expect(403);
    await owner.post(`/api/owner/gates/${g.id}/decide`, { decision: 'changes' }).expect(400); // comment required
    await owner.post(`/api/owner/gates/${g.id}/decide`, { decision: 'changes', comment: 'Friend discount', adjustments: { discount: 100 } }).expect(200);
    const g2 = await ownerGate(owner, 'estimate_released');
    expect(g2.payload.estimate.price).toBeCloseTo(g.payload.estimate.price - 100, 1);
    await owner.post(`/api/owner/gates/${g2.id}/decide`, { decision: 'approve' }).expect(200);
    await owner.post(`/api/owner/gates/${g2.id}/decide`, { decision: 'approve' }).expect(409);
  });

  it('gate 3: customer accepts with one-time code, pays 40% deposit, kick-off and design start', async () => {
    await idle();
    const g = await pending(cust, projectId);
    expect(g.type).toBe('estimate_accepted');
    await cust.post(`/api/portal/gates/${g.id}/decide`, { decision: 'approve', otp: '000000' }).expect(401);
    await cust.post(`/api/portal/gates/${g.id}/decide`, { decision: 'approve', otp: await actionCode(cust, email) }).expect(200);
    await idle();
    let d = (await cust.get(`/api/portal/projects/${projectId}`)).body;
    const deposit = d.invoices.find((i) => i.milestone === 'deposit');
    expect(deposit.amount).toBeCloseTo(d.project.estimate.price * 0.4, 1);
    await cust.post(`/api/portal/invoices/${deposit.id}/checkout`, {}).expect(401); // OTP for payments
    await pay(cust, email, deposit);
    d = (await cust.get(`/api/portal/projects/${projectId}`)).body;
    expect(d.project.stage).toBe(4);
    expect(d.project.artifacts.checklist.length).toBeGreaterThan(0);
  });

  it('gates 5–6: reviewer checks design; customer revises twice, third round becomes a paid change', async () => {
    let g = await ownerGate(owner, 'design_ready');
    await owner.post(`/api/owner/gates/${g.id}/decide`, { decision: 'approve' }).expect(200);
    for (let round = 1; round <= 3; round++) {
      await idle();
      const cg = await pending(cust, projectId);
      expect(cg.type).toBe('design_approved');
      await cust.post(`/api/portal/gates/${cg.id}/decide`, { decision: 'changes', comment: `Round ${round}: bigger photos` }).expect(200);
      if (round < 3) { g = await ownerGate(owner, 'design_ready'); await owner.post(`/api/owner/gates/${g.id}/decide`, { decision: 'approve' }).expect(200); }
    }
    const ch = await ownerGate(owner, 'change_owner');
    expect(ch.payload.reason).toMatch(/Third design revision/);
    await owner.post(`/api/owner/gates/${ch.id}/decide`, { decision: 'approve' }).expect(200);
    await idle();
    const cc = await pending(cust, projectId);
    expect(cc.type).toBe('change_customer');
    await cust.post(`/api/portal/gates/${cc.id}/decide`, { decision: 'approve', otp: await actionCode(cust, email) }).expect(200);
    await idle();
    const inv = (await cust.get(`/api/portal/projects/${projectId}`)).body.invoices.find((i) => i.milestone === 'change');
    await pay(cust, email, inv);
    g = await ownerGate(owner, 'design_ready');
    await owner.post(`/api/owner/gates/${g.id}/decide`, { decision: 'approve' }).expect(200);
    await idle();
    const final = await pending(cust, projectId);
    await cust.post(`/api/portal/gates/${final.id}/decide`, { decision: 'approve', edits: { direction: 'B' } }).expect(200);
    await idle();
    const d = (await cust.get(`/api/portal/projects/${projectId}`)).body;
    expect(d.invoices.find((i) => i.milestone === 'design').amount).toBeCloseTo(d.project.estimate.price * 0.3, 1);
    expect(d.project.stage).toBe(5);
  });

  it('gates 7–8: code review, QA + security reports, owner releases', async () => {
    const g7 = await ownerGate(owner, 'code_ready');
    await owner.post(`/api/owner/gates/${g7.id}/decide`, { decision: 'approve' }).expect(200);
    const g8 = await ownerGate(owner, 'release_ready');
    expect(g8.payload.qa.bugs.critical).toBe(0);
    expect(g8.payload.security.findings.high).toBe(0);
    await owner.post(`/api/owner/gates/${g8.id}/decide`, { decision: 'approve' }).expect(200);
  });

  it('gate 9: customer accepts staging site; gate 10 go-live waits for final payment', async () => {
    await idle();
    const g = await pending(cust, projectId);
    expect(g.type).toBe('site_accepted');
    await cust.post(`/api/portal/gates/${g.id}/decide`, { decision: 'approve', otp: await actionCode(cust, email) }).expect(200);
    const live = await ownerGate(owner, 'go_live');
    const r = await owner.post(`/api/owner/gates/${live.id}/decide`, { decision: 'approve' }).expect(409);
    expect(r.body.error).toMatch(/final payment/);
    const invs = (await cust.get(`/api/portal/projects/${projectId}`)).body.invoices.filter((i) => i.status === 'open');
    for (const inv of invs) await pay(cust, email, inv);
    await owner.post(`/api/owner/gates/${live.id}/decide`, { decision: 'approve' }).expect(200);
    await idle();
    const d = (await cust.get(`/api/portal/projects/${projectId}`)).body;
    expect(d.project.stage).toBe(9);
    expect(d.project.live_url).toMatch(/live/);
    expect(d.files.some((f) => f.kind === 'handover')).toBe(true);
  });

  it('stage 9: support ticket routing and CSAT closes the project', async () => {
    await cust.post(`/api/portal/projects/${projectId}/tickets`, { body: 'Fix a typo on the contact page' }).expect(200);
    await cust.post(`/api/portal/projects/${projectId}/tickets`, { body: 'Add a new page for our team' }).expect(200);
    await idle();
    const d = (await cust.get(`/api/portal/projects/${projectId}`)).body;
    expect(d.tickets.map((t) => t.status).sort()).toEqual(['change_request', 'resolved']);
    await cust.post(`/api/portal/projects/${projectId}/csat`, { score: 5 }).expect(200);
    expect(get(`SELECT status FROM projects WHERE id=?`, projectId).status).toBe('closed');
  });

  it('every gate decision is recorded with a named human and hand-offs are acknowledged', async () => {
    const d = (await owner.get(`/api/owner/projects/${projectId}`)).body;
    for (const g of d.gates.filter((x) => x.status !== 'pending')) expect(g.decided_by_name).toBeTruthy();
    expect(d.handoffs.length).toBeGreaterThanOrEqual(7);
    expect(d.handoffs.filter((h) => h.from_agent !== h.to_agent && !h.acknowledged_at).map((h) => h.to_agent)).toEqual([]);
    expect(d.audit.length).toBeGreaterThan(10);
  });
});

describe('rules and edge cases', () => {
  let owner;
  beforeAll(async () => {
    const r = await request(app).post('/api/auth/staff').send({ email: config.owner.email, password: config.owner.password });
    owner = api(r.body.token);
  });

  it('declines out-of-scope requests politely and refers to owner', async () => {
    const lead = await chat(['We need a mobile app with user accounts for patients']);
    expect(lead.status).toBe('declined');
    expect(lead.messages.at(-1).body).toMatch(/outside what we build/);
  });

  it('answers pre-sales questions without losing the step', async () => {
    const lead = await chat(['A bakery', 'How much does it cost?']);
    expect(lead.step).toBe(1);
    expect(lead.messages.at(-1).body).toMatch(/What kind of site/);
  });

  it('non-standard projects go to the owner before estimating; estimates expire after 14 days', async () => {
    const lead = await chat(['Big corp', 'Business website', '25 pages', 'none', 'Content is ready', 'Some assets', 'none', '$10k'], 'AED');
    const c = await customer('big@corp.test', lead.id);
    const cu = api(c.token);
    await idle();
    let g = await pending(cu, c.projectId);
    await cu.post(`/api/portal/gates/${g.id}/decide`, { decision: 'approve' }).expect(200);
    const ns = await ownerGate(owner, 'owner_case');
    expect(ns.payload.kind).toBe('non_standard');
    await owner.post(`/api/owner/gates/${ns.id}/decide`, { decision: 'approve' }).expect(200);
    const est = await ownerGate(owner, 'estimate_released');
    expect(est.payload.estimate.currency).toBe('AED');
    await owner.post(`/api/owner/gates/${est.id}/decide`, { decision: 'approve' }).expect(200);
    await idle();
    g = await pending(cu, c.projectId);
    run(`UPDATE gates SET payload=json_set(payload, '$.validUntil', '2000-01-01') WHERE id=?`, g.id);
    const r = await cu.post(`/api/portal/gates/${g.id}/decide`, { decision: 'approve', otp: await actionCode(cu, 'big@corp.test') }).expect(409);
    expect(r.body.error).toMatch(/expired/);
  });

  it('quiet customers get reminders on day 2 and 5, project pauses on day 10, resumes on return', async () => {
    const lead = await chat(ANSWERS);
    const c = await customer('quiet@x.test', lead.id);
    const cu = api(c.token);
    await idle();
    const g = await pending(cu, c.projectId);
    const at = (d) => new Date(new Date(g.created_at).getTime() + d * 864e5);
    tick(at(2.1)); tick(at(5.1));
    expect(get(`SELECT reminders FROM gates WHERE id=?`, g.id).reminders).toBe(2);
    tick(at(10.1));
    expect(get(`SELECT status FROM projects WHERE id=?`, c.projectId).status).toBe('paused');
    expect(get(`SELECT status FROM gates WHERE id=?`, g.id).status).toBe('pending'); // never approved by timeout
    await cu.post(`/api/portal/projects/${c.projectId}/messages`, { body: 'Sorry, back now' }).expect(200);
    expect(get(`SELECT status FROM projects WHERE id=?`, c.projectId).status).toBe('active');
  });

  it('owner stop switch blocks agent work until resumed', async () => {
    await owner.post('/api/owner/controls', { scope: 'company', paused: true }).expect(200);
    const lead = await chat(ANSWERS);
    const c = await customer('paused@x.test', lead.id);
    await idle();
    expect(get(`SELECT status FROM tasks WHERE project_id=? ORDER BY id DESC`, c.projectId).status).toBe('blocked');
    await owner.post('/api/owner/controls', { scope: 'company', paused: false }).expect(200);
    await idle();
    expect(get(`SELECT COUNT(*) n FROM gates WHERE project_id=?`, c.projectId).n).toBe(1);
  });

  it('cancellation before design approval: owner approves refund of deposit minus work done', async () => {
    const lead = await chat(ANSWERS);
    const email = 'cancel@x.test';
    const c = await customer(email, lead.id);
    const cu = api(c.token);
    await idle();
    let g = await pending(cu, c.projectId);
    await cu.post(`/api/portal/gates/${g.id}/decide`, { decision: 'approve' });
    const est = await ownerGate(owner, 'estimate_released');
    await owner.post(`/api/owner/gates/${est.id}/decide`, { decision: 'approve' });
    await idle();
    g = await pending(cu, c.projectId);
    await cu.post(`/api/portal/gates/${g.id}/decide`, { decision: 'approve', otp: await actionCode(cu, email) });
    await idle();
    const dep = (await cu.get(`/api/portal/projects/${c.projectId}`)).body.invoices[0];
    await pay(cu, email, dep);
    await cu.post(`/api/portal/projects/${c.projectId}/cancel`, { reason: 'Changed plans' }).expect(200);
    const cs = await ownerGate(owner, 'owner_case');
    expect(cs.payload.refund.amount).toBeLessThan(dep.amount);
    await owner.post(`/api/owner/gates/${cs.id}/decide`, { decision: 'approve' }).expect(200);
    await idle();
    expect(get(`SELECT refunded FROM invoices WHERE id=?`, dep.id).refunded).toBe(cs.payload.refund.amount);
    expect(get(`SELECT status FROM projects WHERE id=?`, c.projectId).status).toBe('cancelled');
  });

  it('owner dashboard: floor, ask agent, price book, reviewers; customers cannot access it', async () => {
    const f = (await owner.get('/api/owner/floor').expect(200)).body;
    expect(f.agents).toHaveLength(10);
    expect(f.pipeline.leads).toBeGreaterThan(0);
    expect((await owner.post('/api/owner/agents/lead/ask', { question: 'What are you doing?' }).expect(200)).body.answer).toMatch(/Leo/);
    await owner.post('/api/owner/reviewers', { email: 'rev@x.test', name: 'Rita', password: 'long-password-1' }).expect(200);
    const rev = api((await request(app).post('/api/auth/staff').send({ email: 'rev@x.test', password: 'long-password-1' })).body.token);
    expect((await rev.get('/api/owner/queue').expect(200)).body.every((g) => g.approver === 'reviewer')).toBe(true);
    await rev.post('/api/owner/controls', { scope: 'company', paused: true }).expect(403);
    const lead = await chat(['x']);
    const c = await customer('nosy@x.test', lead.id);
    await api(c.token).get('/api/owner/floor').expect(403);
    await request(app).get('/api/public/catalog?currency=INR').expect(200).then((r) => expect(r.body.packages[0].range[0]).toBe(50400));
  });
});
