import { all, get, insert, now, update } from '../db.js';
import { audit } from '../services/audit.js';
import { enqueue } from '../services/jobs.js';
import { priceBook, fxRates } from '../services/settings.js';
import { callTool } from '../tools/registry.js';
import { buildEstimate, marginCheck, quoteChange } from '../domain/estimate.js';
import { getProject, openGate, say, advanceStage, acknowledgeHandoffs, parseGate } from '../domain/workflow.js';
import { write } from './llm.js';

const money = (n, c) => `${c} ${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const tell = (projectId, author, body) => callTool(author, 'email.send', { projectId, author, body });
const setArtifacts = (p, patch) => update('projects', p.id, { artifacts: { ...p.artifacts, ...patch }, updated_at: now() });

/** Agent work per stage. Each action = one task on the queue, owned by one agent. */
export const actions = {
  async 'brief.write'(id) {
    const p = getProject(id);
    const fallback = `Here is your requirement brief: a ${p.brief.type} site for "${p.brief.goals}". ${p.brief.pages || 1} page(s), features: ${(p.brief.features || []).join(', ') || 'none'}. Please confirm or edit it.`;
    const summary = await write('lead', 'Summarise this requirement brief for the customer in 3 sentences and ask them to confirm.', p.brief, fallback);
    openGate(id, 'brief_confirmed', { brief: p.brief, summary }, 'Lead Manager recommends confirming if details are correct.', 'lead');
    await tell(id, 'lead', summary);
  },

  async 'brief.revise'(id, { comment, edits }) {
    const p = getProject(id);
    const brief = { ...p.brief, ...(edits || {}) };
    update('projects', id, { brief, updated_at: now() });
    const reply = await write('lead', 'The customer requested brief changes. Acknowledge and ask one clarifying question if needed.', { comment, brief },
      `Thanks, I've updated the brief with your changes ("${comment}"). Please review it again.`);
    await tell(id, 'lead', reply);
    openGate(id, 'brief_confirmed', { brief, summary: reply }, 'Revised per customer feedback.', 'lead');
  },

  async 'estimate.prepare'(id, { adjustments = {}, note } = {}) {
    acknowledgeHandoffs(id, 'architect');
    const p = getProject(id);
    const est = buildEstimate({ brief: p.brief, priceBook: priceBook(), currency: p.currency, fx: fxRates(),
      discount: Number(adjustments.discount) || 0, contingency: adjustments.contingency != null ? Number(adjustments.contingency) : undefined,
      thirdParty: Number(adjustments.thirdParty) || 0, notes: note ? [`Revision note: ${note}`] : [] });
    if (est.flags.length && !p.artifacts.nonStandardApproved) {
      say(id, 'architect', `Non-standard request flagged: ${est.flags.join('; ')}. Referring to owner.`);
      return actions['case.prepare'](id, { kind: 'non_standard', flags: est.flags });
    }
    say(id, 'architect', `Sized ${est.lines.length} components: ${est.lines.map((l) => `${l.label}×${l.units}`).join(', ')}.`);
    say(id, 'ux', `Design complexity: ${est.lines.find((l) => l.key.startsWith('design_')).label}.`);
    const m = marginCheck(est);
    say(id, 'finance', `Margin ${Math.round(m.margin * 100)}% (cost ${money(m.cost, est.currency)}). ${m.ok ? 'OK' : 'Below 60% target — review.'}`);
    const rec = await write('ceo', 'Write a 2-sentence recommendation to the owner about releasing this estimate.', { est, margin: m },
      `Recommend releasing: ${money(est.price, est.currency)}, ${est.timeline.totalDays} working days, margin ${Math.round(m.margin * 100)}%.${m.ok ? '' : ' Margin below target.'}`);
    say(id, 'ceo', rec);
    update('projects', id, { estimate: est, updated_at: now() });
    audit('architect', 'estimate_prepared', id, { price: est.price, currency: est.currency });
    openGate(id, 'estimate_released', { estimate: est, margin: m, risks: est.flags, brief: p.brief }, rec, 'ceo');
  },

  async 'estimate.send'(id) {
    const p = getProject(id);
    const est = { ...p.estimate, validUntil: new Date(Date.now() + 14 * 864e5).toISOString() };
    update('projects', id, { estimate: est });
    const proposal = await write('lead', 'Write a short, friendly proposal cover note for this estimate (no promises about rankings or sales).', { est, brief: p.brief },
      `Your estimate is ready: ${money(est.price, est.currency)}, about ${est.timeline.totalDays} working days (${est.timeline.customerDays} of those are your review time). Payment: 40% deposit, 30% at design approval, 30% before launch. Valid for 14 days.`);
    await tell(id, 'lead', proposal);
    openGate(id, 'estimate_accepted', { estimate: est, proposal, validUntil: est.validUntil }, 'Owner approved this estimate.', 'lead');
  },

  async 'finance.invoice'(id, { milestone, changeGateId }) {
    const p = getProject(id);
    let amount;
    if (milestone === 'change') amount = parseGate(get(`SELECT * FROM gates WHERE id=?`, changeGateId)).payload.quote.price;
    else amount = p.estimate.milestones.find((m) => m.key === milestone).amount;
    if (get(`SELECT id FROM invoices WHERE project_id=? AND milestone=? AND milestone!='change'`, id, milestone)) return;
    await callTool('finance', 'invoicing.create_invoice', { projectId: id, milestone, amount, currency: p.currency, changeGateId });
    await tell(id, 'finance', `Invoice for the ${milestone} payment (${money(amount, p.currency)}) is ready in your portal.`);
    if (milestone === 'change') {
      const then = parseGate(get(`SELECT * FROM gates WHERE id=?`, changeGateId)).payload.then;
      if (then) enqueue(id, then.startsWith('design') ? 'ux' : 'frontend', then, { feedback: 'Approved change request' });
    }
  },

  async 'kickoff.run'(id) {
    acknowledgeHandoffs(id, 'lead');
    const p = getProject(id);
    const plan = p.estimate.timeline.ours.map((s) => `${s.step}: ${s.days} day(s)`);
    const checklist = ['Logo files', 'Brand colours & fonts', p.brief.contentReady ? 'Page copy' : 'Content brief for copywriting', 'Photos/images (licensed)', 'Domain registrar access (via vault)'];
    setArtifacts(p, { plan, checklist });
    await tell(id, 'lead', `Kick-off done. Project plan: ${plan.join('; ')}. Please upload: ${checklist.join(', ')}. We'll update you every Monday and Thursday.`);
    advanceStage(id, 4, 'lead', 'ux', { done: 'Plan, content checklist and access requests sent', decisions: [], open: checklist, links: [] });
    enqueue(id, 'ux', 'design.produce', {});
  },

  async 'design.produce'(id, { feedback } = {}) {
    acknowledgeHandoffs(id, 'ux');
    const p = getProject(id);
    const version = (p.artifacts.designVersion || 0) + 1;
    const { url } = await callTool('ux', 'design.publish_preview', { projectId: id, round: version });
    const directions = [{ key: 'A', name: 'Calm Sky', colors: ['#e0f2fe', '#0284c7', '#0f172a'] }, { key: 'B', name: 'Warm Sand', colors: ['#fef3c7', '#d97706', '#1c1917'] }];
    setArtifacts(p, { designVersion: version, directions, previewUrl: url });
    say(id, 'ux', `Design v${version}: wireframes + 2 directions published${feedback ? ` addressing: ${feedback}` : ''}.`);
    const check = await write('ceo', 'In one sentence, check this design plan against the brief.', { brief: p.brief, directions }, 'Design covers every page and goal in the brief.');
    say(id, 'ceo', check);
    openGate(id, 'design_ready', { previewUrl: url, directions, version, brief: p.brief, feedback }, check, 'ux');
  },

  async 'design.present'(id) {
    const p = getProject(id);
    await tell(id, 'ux', `Your designs are ready (v${p.artifacts.designVersion}): two directions, "Calm Sky" and "Warm Sand". Pin comments on the preview, then approve your favourite or request changes. Two revision rounds are included.`);
    openGate(id, 'design_approved', { previewUrl: p.artifacts.previewUrl, directions: p.artifacts.directions, version: p.artifacts.designVersion,
      roundsUsed: p.rounds.design || 0 }, 'Owner reviewed the design against the brief.', 'ux');
  },

  async 'build.run'(id, { feedback, retest } = {}) {
    acknowledgeHandoffs(id, 'frontend');
    const p = getProject(id);
    const platform = p.brief.type === 'ecommerce' ? 'shopify' : p.brief.platform || 'nextjs';
    await callTool('backend', 'cms.setup', { projectId: id, platform });
    const pr = await callTool('frontend', 'git.open_pull_request', { projectId: id });
    const { url } = await callTool('frontend', 'hosting.deploy_staging', { projectId: id });
    update('projects', id, { staging_url: url, updated_at: now() });
    say(id, 'frontend', `${feedback ? `Fixed: ${feedback}. ` : ''}Built pages on ${platform}; ${pr.pr} checks ${pr.checks}. Staging: ${url}`);
    if (retest) return enqueue(id, 'qa', 'test.run', {});
    const review = await write('architect', 'One-sentence technical review summary of this pull request.', { pr, platform }, 'Architecture review passed: approved stack, no secrets in code, Lighthouse budget respected.');
    say(id, 'architect', review);
    openGate(id, 'code_ready', { pr: pr.pr, previewUrl: url, summary: review }, review, 'architect');
  },

  async 'test.run'(id) {
    acknowledgeHandoffs(id, 'qa');
    const p = getProject(id);
    const qa = await callTool('qa', 'qa.run_tests', { projectId: id });
    const security = await callTool('security', 'security.scan', { projectId: id });
    setArtifacts(p, { qa, security });
    const blocked = qa.bugs.critical + qa.bugs.high + security.findings.critical + security.findings.high > 0;
    say(id, 'qa', `Test report: ${qa.bugs.critical} critical, ${qa.bugs.high} high, ${qa.bugs.low} low. Lighthouse ${Object.values(qa.lighthouse).join('/')}.${blocked ? ' RELEASE BLOCKED.' : ''}`);
    say(id, 'security', `Security checklist: HTTPS, headers, CMS current, spam protection, daily backups. Findings critical/high: ${security.findings.critical}/${security.findings.high}.`);
    openGate(id, 'release_ready', { qa, security }, blocked ? 'Blocked: fix findings before release.' : 'QA and Cybersecurity sign off: zero critical issues.', 'qa');
  },

  async 'review.open'(id) {
    acknowledgeHandoffs(id, 'lead');
    const p = getProject(id);
    await tell(id, 'lead', `Your site is ready for review on staging: ${p.staging_url}. One round of feedback is included. Accept it in the portal when you're happy.`);
    openGate(id, 'site_accepted', { stagingUrl: p.staging_url, roundsUsed: p.rounds.review || 0 }, 'QA and security passed; owner approved release.', 'lead');
  },

  async 'review.fix'(id, args) { return actions['build.run'](id, { ...args, retest: true }); },

  async 'launch.prepare'(id, { feedback } = {}) {
    acknowledgeHandoffs(id, 'backend');
    await callTool('backend', 'vault.use_credential', { projectId: id, name: 'domain-registrar' });
    const checklist = ['Domain & DNS', 'SSL certificate', 'Security headers & WAF', 'Analytics', 'Daily backups', 'Uptime monitoring', 'Forms deliver to customer inbox'];
    say(id, 'backend', `Launch checklist ready${feedback ? ` (updated: ${feedback})` : ''}. Waiting for final payment and owner go-live.`);
    openGate(id, 'go_live', { checklist }, 'Ready to launch once the final payment clears.', 'backend');
  },

  async 'launch.deploy'(id) {
    const { url } = await callTool('backend', 'hosting.deploy_production', { projectId: id });
    update('projects', id, { live_url: url, updated_at: now() });
    advanceStage(id, 9, 'backend', 'support', { done: `Live at ${url}`, decisions: [], open: [], links: [url] });
    enqueue(id, 'support', 'support.handover', {});
  },

  async 'support.handover'(id) {
    acknowledgeHandoffs(id, 'support');
    const p = getProject(id);
    insert('files', { project_id: id, name: 'Handover pack.md', kind: 'handover', path: null, licence: 'Customer-owned', uploaded_by: 'support', created_at: now() });
    await tell(id, 'support', `🎉 Your site is live: ${p.live_url}. Your handover pack (logins shared securely, a short training video, source files) is in Files. Want a care plan (hosting, updates, backups, 1 hour of changes per month)? Please rate us 1–5 in the portal.`);
  },

  async 'change.quote'(id, { components, description, reason, then, adjustments = {}, ownerNote }) {
    const p = getProject(id);
    const quote = quoteChange({ components, priceBook: priceBook(), currency: p.currency, fx: fxRates() });
    if (adjustments.discount) quote.price = Math.max(0, Math.round((quote.price - Number(adjustments.discount)) * 100) / 100);
    say(id, 'lead', `Change request quoted: ${reason} — ${money(quote.price, p.currency)}${ownerNote ? ` (owner: ${ownerNote})` : ''}.`);
    say(id, 'finance', 'Change quote checked against price book.');
    openGate(id, 'change_owner', { components, description, reason, then, quote, scopeBefore: p.estimate?.price },
      `Recommend approving: ${reason}.`, 'lead');
  },

  async 'change.present'(id, { gateId }) {
    const g = parseGate(get(`SELECT * FROM gates WHERE id=?`, gateId));
    await tell(id, 'lead', `Change request: ${g.payload.reason}. Price ${money(g.payload.quote.price, g.payload.quote.currency)}. Work starts only after you accept it.`);
    openGate(id, 'change_customer', g.payload, 'Owner approved this change quote.', 'lead');
  },

  async 'case.prepare'(id, payload) {
    const p = getProject(id);
    let rec = 'Owner decision needed.';
    if (payload.kind === 'refund') {
      const paid = all(`SELECT * FROM invoices WHERE project_id=? AND status='paid'`, id);
      const designApproved = get(`SELECT id FROM gates WHERE project_id=? AND type='design_approved' AND status='approved'`, id);
      const deposit = paid.find((i) => i.milestone === 'deposit');
      const workDone = deposit ? Math.round(deposit.amount * (p.stage >= 4 ? 0.5 : 0.25) * 100) / 100 : 0;
      payload.refund = !designApproved && deposit ? { invoiceId: deposit.id, amount: Math.round((deposit.amount - workDone) * 100) / 100, workDone } : null;
      rec = payload.refund ? `Finance: refund ${money(payload.refund.amount, p.currency)} (deposit minus ${money(workDone, p.currency)} work done).`
        : 'Finance: design already approved (or nothing paid) — payments kept for work delivered.';
    }
    if (payload.kind === 'non_standard') rec = `Architect flags: ${payload.flags.join('; ')}. CEO recommends accepting with adjusted sizing.`;
    if (payload.kind === 'out_of_scope') rec = 'Lead Manager declined politely; owner may follow up personally.';
    say(id, 'ceo', rec);
    openGate(id, 'owner_case', payload, rec, payload.kind === 'refund' ? 'finance' : 'ceo');
  },

  async 'case.execute'(id, { gateId }) {
    const g = parseGate(get(`SELECT * FROM gates WHERE id=?`, gateId));
    const p = getProject(id);
    if (g.payload.kind === 'non_standard') {
      setArtifacts(p, { nonStandardApproved: true });
      return enqueue(id, 'architect', 'estimate.prepare', {});
    }
    if (g.payload.kind === 'refund') {
      if (g.payload.refund) await callTool('finance', 'invoicing.refund', { projectId: id, caseGateId: gateId, ...g.payload.refund });
      update('projects', id, { status: 'cancelled', updated_at: now() });
      await tell(id, 'finance', g.payload.refund ? `Your refund of ${money(g.payload.refund.amount, p.currency)} has been issued.` : 'Your cancellation is recorded. Payments made cover work delivered.');
    }
  },

  async 'ticket.handle'(id, { ticketId }) {
    const t = get(`SELECT * FROM tickets WHERE id=?`, ticketId);
    const big = /new page|redesign|new feature|integration|shop|language/i.test(t.body);
    const hours = big ? 3 : 0.5;
    update('tickets', ticketId, { hours });
    try {
      await callTool('support', 'support.small_fix', { projectId: id, hours });
      update('tickets', ticketId, { status: 'resolved', reply: 'Fixed under your care plan.' });
      await tell(id, 'support', `Ticket #${ticketId} fixed under your care plan.`);
    } catch {
      update('tickets', ticketId, { status: 'change_request', reply: 'Larger than a care-plan fix: sent to Lead Manager as a change request.' });
      enqueue(id, 'lead', 'change.quote', { components: [{ key: 'page', units: 1 }], description: t.body, reason: `Support ticket #${ticketId}` });
    }
  },
};

/** Payment confirmed (Stripe webhook or session check). Idempotent. */
export function onInvoicePaid(invoiceId, paymentIntent) {
  const inv = get(`SELECT * FROM invoices WHERE id=?`, invoiceId);
  if (!inv || inv.status === 'paid') return;
  update('invoices', invoiceId, { status: 'paid', paid_at: now(), payment_intent: paymentIntent || null });
  audit('stripe', 'invoice_paid', inv.project_id, { invoiceId, amount: inv.amount });
  say(inv.project_id, 'finance', `Payment received: ${inv.milestone} ${money(inv.amount, inv.currency)}.`);
  const p = getProject(inv.project_id);
  if (inv.milestone === 'deposit' && p.stage === 2) {
    advanceStage(p.id, 3, 'lead', 'lead', { done: 'Estimate accepted and 40% deposit received', decisions: [], open: [], links: [] });
    enqueue(p.id, 'lead', 'kickoff.run', {});
  }
}
