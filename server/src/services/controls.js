import { get, run } from '../db.js';

/** Stop switches: company-wide, per project, per agent. */
export function isPaused(agentKey, projectId) {
  if (get(`SELECT paused FROM controls WHERE key='company'`)?.paused) return 'company paused';
  if (agentKey && get(`SELECT paused FROM agent_state WHERE key=?`, agentKey)?.paused) return `agent ${agentKey} paused`;
  if (projectId) {
    const p = get(`SELECT status FROM projects WHERE id=?`, projectId);
    if (p?.status === 'paused') return 'project paused';
  }
  return null;
}
export function setControl(key, paused) {
  run(`INSERT INTO controls (key, paused) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET paused=excluded.paused`, key, paused ? 1 : 0);
}
export function setAgentPaused(key, paused) {
  run(`UPDATE agent_state SET paused=? WHERE key=?`, paused ? 1 : 0, key);
}
