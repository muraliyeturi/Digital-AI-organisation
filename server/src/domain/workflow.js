import { all, get, insert, now, update, json } from '../db.js';
import { audit } from '../services/audit.js';
import { consumeOtp } from '../services/auth.js';
import { enqueue } from '../services/jobs.js';

export const STAGES = ['Intake & discovery', 'Estimate', 'Kick-off', 'Design', 'Build', 'Test', 'Customer review', 'Launch', 'Handover & support'];

/** Decision rights: every gate is approved by a named human, never an agent. */
export const GATES = {
  brief_confirmed: { no: 1, approver: 'customer', title: 'Confirm requirement brief' },
  estimate_released: { no: 2, approver: 'owner', title: 'Release estimate to customer' },
  estimate_accepted: { no: 3, approver: 'customer', otp: true, decline: true, title: 'Accept estimate (40% deposit)' },
  change_owner: { no: 4, approver: 'owner', decline: true, title: 'Approve change request / discount' },
  change_customer: { no: 4, approver: 'customer', otp: true, decline: true, title: 'Accept change request' },
  design_ready: { no: 5, approver: 'reviewer', title: 'Design ready for customer' },
  design_approved: { no: 6, approver: 'customer', title: 'Approve design (30% invoice)' },
  code_ready: { no: 7, approver: 'reviewer', title: 'Code ready for testing' },
  release_ready: { no: 8, approver: 'owner', title: 'Release ready (QA + security)' },
  site_accepted: { no: 9, approver: 'customer', otp: true, title: 'Accept finished site (30% invoice)' },
  go_live: { no: 10, approver: 'owner', title: 'Go live' },
  owner_case: { no: 11, approver: 'owner', decline: true, title: 'Owner decision' },
};

const fail = (status, error) => { throw Object.assign(new Error(error), { status }); };

export const getProject = (id) => {
  const p = get(`SELECT * FROM projects WHERE id=?`, id);
  if (!p) fail(404, 'Project not found');
  return { ...p, brief: json(p.brief, {}), estimate: json(p.estimate), rounds: json(p.rounds, {}), artifacts: json(p.artifacts, {}) };
};
export const parseGate = (g) => g && { ...g, payload: json(g.payload, {}), ...GATES[g.type] };
export const pendingGates = (projectId) => all(`SELECT * FROM gates WHERE project_id=? AND status='pending' ORDER BY id`, projectId).map(parseGate);

export function say(projectId, author, body, channel = 'internal', authorType = 'agent') {
  insert('messages', { project_id: projectId, author, author_type: authorType, channel, body, created_at: now() });
}

export function openGate(projectId, type, payload, recommendation, preparedBy) {
  if (get(`SELECT id FROM gates WHERE project_id=? AND type=? AND status='pending'`, projectId, type)) return null;
  const id = insert('gates', { project_id: projectId, type, approver: GATES[type].approver, stage: getProject(projectId).stage, payload, recommendation, prepared_by: preparedBy, created_at: now() });
  audit(preparedBy, `gate_opened:${type}`, projectId, { gateId: id });
  return id;
}

/** Close a stage with a hand-off note; the next owner acknowledges before starting. */
export function advanceStage(projectId, toStage, from, to, note) {
  const p = getProject(projectId);
  insert('handoffs', { project_id: projectId, stage: p.stage, from_agent: from, to_agent: to, note, created_at: now() });
  update('projects', projectId, { stage: toStage, updated_at: now() });
  say(projectId, from, `Hand-off to ${to}: ${note.done}`);
  audit(from, 'stage_closed', projectId, { from: p.stage, to: toStage });
}
export function acknowledgeHandoffs(projectId, agent) {
  all(`SELECT id FROM handoffs WHERE project_id=? AND to_agent=? AND acknowledged_at IS NULL`, projectId, agent)
    .forEach((h) => update('handoffs', h.id, { acknowledged_at: now() }));
}

function authorize(gate, project, user) {
  const ok = { customer: user.role === 'customer' && project.customer_id === user.id, owner: user.role === 'owner',
    reviewer: user.role === 'owner' || user.role === 'reviewer' }[gate.approver];
  if (!ok) fail(403, `Only the ${gate.approver} can decide "${gate.title}"`);
}

function precheck(gate, project) {
  if (gate.type === 'estimate_accepted' && new Date(gate.payload.validUntil) < new Date())
    fail(409, 'This estimate has expired (14 days). Ask the Lead Manager for a re-quote.');
  if (gate.type === 'release_ready') {
    const { qa, security } = gate.payload;
    if (qa.bugs.critical + qa.bugs.high + security.findings.critical + security.findings.high > 0)
      fail(409, 'Release blocked by QA/Cybersecurity: critical or high findings open');
  }
  if (gate.type === 'go_live') {
    const unpaid = get(`SELECT COUNT(*) n FROM invoices WHERE project_id=? AND status='open'`, project.id).n;
    const finalPaid = get(`SELECT id FROM invoices WHERE project_id=? AND milestone='final' AND status='paid'`, project.id);
    if (unpaid || !finalPaid) fail(409, 'Go-live requires the final payment to be received');
  }
}

/** A human decides a gate: approve, request changes or decline. Recorded with name, time, comment. */
export function decideGate(gateId, user, { decision, comment = '', otp, edits, adjustments }) {
  const gate = parseGate(get(`SELECT * FROM gates WHERE id=?`, gateId));
  if (!gate) fail(404, 'Gate not found');
  if (gate.status !== 'pending') fail(409, 'Gate already decided');
  const project = getProject(gate.project_id);
  authorize(gate, project, user);
  if (project.status === 'paused' && project.pause_reason !== 'customer quiet') fail(409, 'Project is paused by the owner');
  if (!['approve', 'changes', 'decline'].includes(decision)) fail(400, 'Invalid decision');
  if (decision === 'decline' && !gate.decline) fail(400, 'This gate cannot be declined; request changes instead');
  if (decision !== 'approve' && !comment.trim()) fail(400, 'Please add a comment describing the changes');
  if (decision === 'approve') {
    if (gate.otp && !consumeOtp(user.email, 'approve', otp)) fail(401, 'Valid one-time code required');
    precheck(gate, project);
  }
  const status = { approve: 'approved', changes: 'changes_requested', decline: 'declined' }[decision];
  update('gates', gateId, { status, decided_by: user.id, decided_by_name: user.name || user.email, decided_at: now(), comment });
  audit(`human:${user.email}`, `gate_${status}:${gate.type}`, project.id, { gateId, comment });
  if (comment) say(project.id, user.name || user.email, `${gate.title}: ${decision} — ${comment}`, user.role === 'customer' ? 'customer' : 'internal', user.role);
  onDecision(project, gate, decision, { comment, edits, adjustments });
  return { status };
}

/** What happens after each human decision (agents get tasks; nothing moves on assumption). */
function onDecision(p, gate, decision, input) {
  const id = p.id;
  const q = (agent, action, args) => enqueue(id, agent, action, args);
  const T = {
    brief_confirmed: {
      approve: () => {
        if (input.edits) update('projects', id, { brief: { ...p.brief, ...input.edits } });
        advanceStage(id, 2, 'lead', 'architect', { done: 'Brief confirmed by customer', decisions: [], open: [], links: [] });
        q('architect', 'estimate.prepare', {});
      },
      changes: () => q('lead', 'brief.revise', { comment: input.comment, edits: input.edits }),
    },
    estimate_released: {
      approve: () => q('lead', 'estimate.send', {}),
      changes: () => q('architect', 'estimate.prepare', { adjustments: input.adjustments, note: input.comment }),
    },
    estimate_accepted: {
      approve: () => q('finance', 'finance.invoice', { milestone: 'deposit' }),
      changes: () => q('architect', 'estimate.prepare', { note: `Customer asked: ${input.comment}` }),
      decline: () => { update('projects', id, { status: 'declined', updated_at: now() }); say(id, 'lead', 'Customer declined the estimate. Project closed.'); },
    },
    design_ready: { approve: () => q('ux', 'design.present', {}), changes: () => q('ux', 'design.produce', { feedback: input.comment, internal: true }) },
    design_approved: {
      approve: () => {
        advanceStage(id, 5, 'ux', 'frontend', { done: 'Final design approved by customer', decisions: [gate.payload.direction], open: [], links: [gate.payload.previewUrl] });
        q('finance', 'finance.invoice', { milestone: 'design' });
        q('frontend', 'build.run', {});
      },
      changes: () => {
        const rounds = (p.rounds.design || 0) + 1;
        update('projects', id, { rounds: { ...p.rounds, design: rounds } });
        if (rounds <= 2) q('ux', 'design.produce', { feedback: input.comment });
        else q('lead', 'change.quote', { reason: 'Third design revision round (paid change)', description: input.comment,
          components: [{ key: 'design_custom', units: 0.25 }], then: 'design.produce' });
      },
    },
    code_ready: {
      approve: () => { advanceStage(id, 6, 'frontend', 'qa', { done: 'Code reviewed and approved', decisions: [], open: [], links: [p.staging_url] }); q('qa', 'test.run', {}); },
      changes: () => q('frontend', 'build.run', { feedback: input.comment }),
    },
    release_ready: {
      approve: () => { advanceStage(id, 7, 'qa', 'lead', { done: 'Owner approved release from QA and security reports', decisions: [], open: [], links: [] }); q('lead', 'review.open', {}); },
      changes: () => q('frontend', 'build.run', { feedback: input.comment, retest: true }),
    },
    site_accepted: {
      approve: () => { advanceStage(id, 8, 'lead', 'backend', { done: 'Customer accepted staging site', decisions: [], open: [], links: [] });
        q('finance', 'finance.invoice', { milestone: 'final' }); q('backend', 'launch.prepare', {}); },
      changes: () => {
        const rounds = (p.rounds.review || 0) + 1;
        update('projects', id, { rounds: { ...p.rounds, review: rounds } });
        if (rounds <= 1) q('frontend', 'build.run', { feedback: input.comment, retest: true, toReview: true });
        else q('lead', 'change.quote', { reason: 'Extra feedback round on the finished site', description: input.comment, components: [{ key: 'page', units: 2 }], then: 'review.fix' });
      },
    },
    go_live: { approve: () => q('backend', 'launch.deploy', {}), changes: () => q('backend', 'launch.prepare', { feedback: input.comment }) },
    change_owner: {
      approve: () => q('lead', 'change.present', { gateId: gate.id }),
      changes: () => q('lead', 'change.quote', { ...gate.payload, ownerNote: input.comment, adjustments: input.adjustments }),
      decline: () => say(id, 'lead', `Owner declined change request: ${input.comment}`),
    },
    change_customer: {
      approve: () => q('finance', 'finance.invoice', { milestone: 'change', changeGateId: gate.id }),
      changes: () => q('lead', 'change.quote', { ...gate.payload, description: `${gate.payload.description} | Customer: ${input.comment}` }),
      decline: () => say(id, 'lead', 'Customer declined the change request; original scope continues.', 'customer'),
    },
    owner_case: {
      approve: () => q('finance', 'case.execute', { gateId: gate.id }),
      changes: () => q('ceo', 'case.prepare', { ...gate.payload, ownerNote: input.comment }),
      decline: () => say(id, 'ceo', `Owner declined: ${gate.payload.kind}. ${input.comment}`),
    },
  };
  T[gate.type][decision]?.();
}
