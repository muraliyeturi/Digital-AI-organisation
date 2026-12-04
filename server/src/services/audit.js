import { insert, now } from '../db.js';

/** Every estimate, message, file and decision is logged per project. */
export function audit(actor, action, projectId = null, detail = {}, ok = true) {
  insert('audit', { actor, action, project_id: projectId, detail, ok: ok ? 1 : 0, created_at: now() });
}
