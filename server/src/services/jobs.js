import { all, get, insert, now, run, update, json } from '../db.js';
import { isPaused } from './controls.js';

/** Persisted job queue: agent tasks survive restarts; paused tasks wait as 'blocked'. */
const actions = {};
let running = null;

export const registerActions = (map) => Object.assign(actions, map);

export function enqueue(projectId, agent, action, args = {}) {
  insert('tasks', { project_id: projectId, agent, action, args, created_at: now(), updated_at: now() });
  kick();
}

export function kick() {
  running ??= Promise.resolve().then(drain).finally(() => { running = null; });
  return running;
}

async function drain() {
  for (;;) {
    const t = get(`SELECT * FROM tasks WHERE status='queued' ORDER BY id LIMIT 1`);
    if (!t) return;
    const paused = isPaused(t.agent, t.project_id);
    if (paused) { update('tasks', t.id, { status: 'blocked', error: paused, updated_at: now() }); continue; }
    run(`UPDATE agent_state SET task=?, project_id=?, updated_at=? WHERE key=?`, t.action, t.project_id, now(), t.agent);
    try {
      if (!actions[t.action]) throw new Error(`No action ${t.action}`);
      await actions[t.action](t.project_id, json(t.args, {}));
      update('tasks', t.id, { status: 'done', updated_at: now() });
    } catch (err) {
      update('tasks', t.id, { status: err.status === 403 ? 'blocked' : 'failed', error: err.message, updated_at: now() });
      console.error(`[job] ${t.action} #${t.project_id}: ${err.message}`);
    } finally {
      run(`UPDATE agent_state SET task=NULL, updated_at=? WHERE key=?`, now(), t.agent);
    }
  }
}

/** Re-queue blocked tasks after an owner resumes a switch. */
export function resumeBlocked() {
  run(`UPDATE tasks SET status='queued', error=NULL WHERE status='blocked'`);
  return kick();
}

/** Wait until the queue is empty (tests and graceful shutdown). */
export async function idle() {
  while (running || get(`SELECT id FROM tasks WHERE status='queued' LIMIT 1`)) await kick();
}

export const recentTasks = (limit = 50) => all(`SELECT * FROM tasks ORDER BY id DESC LIMIT ?`, limit);
