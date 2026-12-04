import { all, get, insert, now, update } from '../db.js';
import { AGENTS } from '../agents/roster.js';
import { STAGES, say, pendingGates } from '../domain/workflow.js';
import { audit } from './audit.js';
import { getSetting, setSetting } from './settings.js';

const DAY = 864e5;

/** Customer silence: reminders on day 2 and 5, pause on day 10. Nothing is approved by timeout. */
function chaseGates(at) {
  for (const g of all(`SELECT g.*, p.status pstatus FROM gates g JOIN projects p ON p.id=g.project_id WHERE g.status='pending'`)) {
    const days = (at - new Date(g.created_at)) / DAY;
    if (g.approver === 'customer') {
      if (days >= 10 && g.pstatus === 'active') {
        update('projects', g.project_id, { status: 'paused', pause_reason: 'customer quiet', updated_at: now() });
        say(g.project_id, 'lead', 'We paused your project after 10 days without a reply. Reply any time and we will re-quote the timeline and continue.', 'customer');
        audit('lead', 'project_paused_quiet', g.project_id);
      } else if ((days >= 5 && g.reminders < 2) || (days >= 2 && g.reminders < 1)) {
        update('gates', g.id, { reminders: g.reminders + 1 });
        say(g.project_id, 'lead', `Friendly reminder: "${g.type.replace(/_/g, ' ')}" is waiting for your review in the portal.`, 'customer');
      }
    } else if (days >= g.reminders + 1) {
      update('gates', g.id, { reminders: g.reminders + 1 });
      say(g.project_id, 'ceo', `Reminder to owner: gate "${g.type}" has waited ${Math.floor(days)} day(s). Target response: 1 working day.`);
    }
  }
}

function onceADay(key, at, fn) {
  const day = at.toISOString().slice(0, 10);
  if (getSetting(key) === day) return;
  setSetting(key, day);
  fn();
}

export function tick(at = new Date()) {
  chaseGates(at);
  const active = all(`SELECT * FROM projects WHERE status='active'`);
  if ([1, 4].includes(at.getUTCDay())) onceADay('lastCustomerUpdate', at, () => {
    for (const p of active) {
      const waiting = pendingGates(p.id).filter((g) => g.approver === 'customer').map((g) => g.title);
      say(p.id, 'lead', `Update: we're in ${STAGES[p.stage - 1]}. Next: ${STAGES[p.stage] || 'care & support'}. ${waiting.length ? `We need from you: ${waiting.join(', ')}.` : 'Nothing needed from you right now.'}`, 'customer');
    }
  });
  onceADay('lastDailyReport', at, () => {
    for (const a of AGENTS) {
      const s = get(`SELECT * FROM agent_state WHERE key=?`, a.key);
      const blocked = get(`SELECT COUNT(*) n FROM tasks WHERE agent=? AND status IN ('blocked','failed')`, a.key).n;
      insert('reports', { agent: a.key, body: `${a.title}: ${s.paused ? 'PAUSED' : s.task || 'idle'}; blockers: ${blocked}`, created_at: now() });
    }
    const gates = get(`SELECT COUNT(*) n FROM gates WHERE status='pending' AND approver!='customer'`).n;
    insert('reports', { agent: 'ceo-brief', body: `Daily brief: ${active.length} active projects, ${gates} gate(s) waiting for you.`, created_at: now() });
  });
}

/** Customer came back after a quiet pause: resume and re-quote the timeline. */
export function resumeIfQuiet(projectId) {
  const p = get(`SELECT * FROM projects WHERE id=?`, projectId);
  if (p?.status !== 'paused' || p.pause_reason !== 'customer quiet') return;
  update('projects', projectId, { status: 'active', pause_reason: null, updated_at: now() });
  say(projectId, 'lead', 'Welcome back! Your project is active again; remaining dates are re-quoted from today.', 'customer');
}

export function startScheduler(ms) {
  return setInterval(() => { try { tick(); } catch (e) { console.error('[scheduler]', e.message); } }, ms).unref();
}
