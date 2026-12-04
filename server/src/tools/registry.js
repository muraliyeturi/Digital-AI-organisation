import { get, insert, now, update, json } from '../db.js';
import { audit } from '../services/audit.js';
import { isPaused, setAgentPaused } from '../services/controls.js';
import { payments } from '../services/payments.js';
import { previewUrl } from '../services/auth.js';

/**
 * Tool layer: the only way agents touch systems. Each tool lists the agents allowed
 * to use it and a limit check. A prompt can be ignored; a refused tool call cannot.
 * There is deliberately NO tool that approves a gate.
 */
export class ToolRefused extends Error {
  constructor(msg) { super(msg); this.status = 403; }
}
const refuse = (msg) => { throw new ToolRefused(msg); };
const gateApproved = (projectId, type) =>
  get(`SELECT id FROM gates WHERE project_id=? AND type=? AND status='approved' ORDER BY id DESC`, projectId, type);

export const TOOLS = {
  'crm.log': { system: 'CRM', agents: ['lead', 'support'], desc: 'Log a note on the customer record',
    run: ({ projectId, note }) => ({ logged: !!note, projectId }) },
  'email.send': { system: 'Email', agents: ['lead', 'ux', 'support', 'finance', 'ceo'], desc: 'Send a message to the project customer',
    run: ({ projectId, body, author }) => ({ id: insert('messages', { project_id: projectId, author, author_type: 'agent', channel: 'customer', body, created_at: now() }) }) },
  'schedule.move_date': { system: 'Project board', agents: ['lead'], desc: 'Move a delivery date (≤2 days alone)',
    check: ({ days }) => Math.abs(days) <= 2 || refuse('Moving dates by more than 2 days needs the owner'),
    run: ({ days }) => ({ moved: days }) },
  'pricing.discount': { system: 'Invoicing', agents: ['lead', 'finance', 'ceo'], desc: 'Apply a discount',
    check: () => refuse('Discounts need owner approval (gate 4)') },
  'thirdparty.subscribe': { system: 'Vendors', agents: ['architect', 'backend'], desc: 'Add a third-party service',
    check: ({ monthly }) => monthly <= 100 || refuse('Third-party costs over $100/month need the owner'),
    run: ({ vendor, monthly }) => ({ vendor, monthly }) },
  'design.publish_preview': { system: 'Design', agents: ['ux'], desc: 'Publish design previews for review',
    run: ({ projectId, round }) => ({ url: `${previewUrl(projectId, 'design')}&round=${round}` }) },
  'git.open_pull_request': { system: 'Git', agents: ['frontend', 'backend'], desc: 'Open a pull request against protected main',
    run: ({ projectId }) => ({ pr: `PR-${projectId}-${Date.now() % 10000}`, checks: 'passed' }) },
  'hosting.deploy_staging': { system: 'Hosting', agents: ['frontend', 'backend'], desc: 'Deploy to staging',
    run: ({ projectId }) => ({ url: previewUrl(projectId, 'staging') }) },
  'hosting.deploy_production': { system: 'Hosting', agents: ['backend'], desc: 'Deploy to production (after go-live gate)',
    check: ({ projectId }) => gateApproved(projectId, 'go_live') || refuse('Production deploy requires the owner go-live approval'),
    run: ({ projectId }) => ({ url: previewUrl(projectId, 'live') }) },
  'cms.setup': { system: 'CMS', agents: ['backend'], desc: 'Install and configure approved CMS',
    run: ({ platform }) => ({ platform, plugins: ['forms', 'seo', 'backup', 'antispam'] }) },
  'vault.use_credential': { system: 'Vault', agents: ['backend', 'security'], desc: 'Use a stored customer credential (never returned)',
    run: ({ name }) => ({ used: name, secret: '[never exposed]' }) },
  'qa.run_tests': { system: 'QA', agents: ['qa'], desc: 'Playwright, Lighthouse, axe and visual diff checks',
    run: ({ projectId }) => ({ projectId, lighthouse: { performance: 94, accessibility: 98, bestPractices: 100, seo: 100 },
      browsers: ['Chrome', 'Safari', 'Firefox', 'Edge'], devices: ['mobile', 'tablet', 'desktop'], formsDeliver: true, brokenLinks: 0, placeholders: 0,
      bugs: { critical: 0, high: 0, low: 1 } }) },
  'security.scan': { system: 'Security', agents: ['security'], desc: 'Dependency, secret and config scan',
    run: () => ({ https: true, headers: true, cmsUpToDate: true, formSpamProtection: true, backups: 'daily', findings: { critical: 0, high: 0, medium: 0 } }) },
  'invoicing.create_invoice': { system: 'Invoicing', agents: ['finance'], desc: 'Invoice a milestone from an approved estimate',
    check: ({ projectId, milestone, amount, changeGateId }) => {
      if (milestone === 'change') return get(`SELECT id FROM gates WHERE id=? AND status='approved' AND type='change_customer'`, changeGateId) || refuse('Change not approved by customer');
      if (!gateApproved(projectId, 'estimate_accepted')) refuse('No customer-approved estimate');
      const est = json(get(`SELECT estimate FROM projects WHERE id=?`, projectId).estimate);
      const m = est.milestones.find((x) => x.key === milestone);
      return (m && Math.abs(m.amount - amount) < 0.01) || refuse('Invoice must match the approved payment schedule');
    },
    run: ({ projectId, milestone, amount, currency }) =>
      ({ id: insert('invoices', { project_id: projectId, milestone, amount, currency, created_at: now() }) }) },
  'invoicing.refund': { system: 'Invoicing', agents: ['finance'], desc: 'Refund after owner approval',
    check: ({ caseGateId }) => get(`SELECT id FROM gates WHERE id=? AND type='owner_case' AND status='approved'`, caseGateId) || refuse('Every refund needs owner approval'),
    run: async ({ invoiceId, amount }) => {
      const inv = get(`SELECT * FROM invoices WHERE id=?`, invoiceId);
      if (!inv || inv.status !== 'paid' || amount > inv.amount - inv.refunded) refuse('Refund exceeds paid amount');
      if (inv.payment_intent) await payments().refund({ paymentIntent: inv.payment_intent, amount });
      update('invoices', inv.id, { refunded: inv.refunded + amount, status: amount >= inv.amount ? 'refunded' : 'paid' });
      return { refunded: amount };
    } },
  'control.pause_agent': { system: 'Control', agents: ['security'], desc: 'Pause any agent (restore needs owner)',
    run: ({ target }) => { setAgentPaused(target, true); return { paused: target }; } },
  'support.small_fix': { system: 'Support', agents: ['support'], desc: 'Care-plan fix up to 1 hour',
    check: ({ hours }) => hours <= 1 || refuse('Over 1 hour: goes to Lead Manager as a change request'),
    run: ({ hours }) => ({ done: true, hours }) },
};

export async function callTool(agent, name, args = {}) {
  const tool = TOOLS[name];
  const projectId = args.projectId ?? null;
  try {
    if (!tool) refuse(`Unknown tool ${name}`);
    if (!tool.agents.includes(agent)) refuse(`${agent} is not permitted to use ${name}`);
    const paused = isPaused(agent, projectId);
    if (paused) refuse(`Refused: ${paused}`);
    await tool.check?.(args);
    const result = tool.run ? await tool.run(args) : {};
    audit(agent, `tool:${name}`, projectId, { args, result });
    return result;
  } catch (err) {
    audit(agent, `tool:${name}`, projectId, { args, error: err.message }, false);
    throw err;
  }
}
