import { describe, it, expect, beforeAll } from 'vitest';
import { createApp } from '../src/app.js';
import { callTool, TOOLS } from '../src/tools/registry.js';
import { setControl, setAgentPaused } from '../src/services/controls.js';
import { all } from '../src/db.js';

beforeAll(() => { createApp(); });

describe('tool layer guardrails', () => {
  it('has no tool that can approve a gate', () => {
    expect(Object.keys(TOOLS).some((n) => /approve|gate|decide/i.test(n))).toBe(false);
  });
  it('refuses tools outside an agent role', async () => {
    await expect(callTool('lead', 'hosting.deploy_production', { projectId: 1 })).rejects.toThrow(/not permitted/);
  });
  it('enforces written limits', async () => {
    await expect(callTool('lead', 'schedule.move_date', { days: 3 })).rejects.toThrow(/owner/);
    await expect(callTool('lead', 'schedule.move_date', { days: 2 })).resolves.toEqual({ moved: 2 });
    await expect(callTool('architect', 'thirdparty.subscribe', { vendor: 'x', monthly: 150 })).rejects.toThrow(/\$100/);
    await expect(callTool('lead', 'pricing.discount', {})).rejects.toThrow(/owner approval/);
    await expect(callTool('support', 'support.small_fix', { hours: 2 })).rejects.toThrow(/change request/);
    await expect(callTool('finance', 'invoicing.refund', { caseGateId: 999 })).rejects.toThrow(/owner approval/);
    await expect(callTool('backend', 'hosting.deploy_production', { projectId: 999 })).rejects.toThrow(/go-live/);
  });
  it('never exposes vault secrets', async () => {
    expect((await callTool('backend', 'vault.use_credential', { name: 'registrar' })).secret).toBe('[never exposed]');
  });
  it('honours agent and company stop switches; security can pause agents', async () => {
    await callTool('security', 'control.pause_agent', { target: 'qa' });
    await expect(callTool('qa', 'qa.run_tests', {})).rejects.toThrow(/paused/);
    setAgentPaused('qa', false);
    setControl('company', true);
    await expect(callTool('ux', 'design.publish_preview', { projectId: 1 })).rejects.toThrow(/company paused/);
    setControl('company', false);
  });
  it('audits refused and allowed calls', () => {
    const rows = all(`SELECT ok FROM audit WHERE action LIKE 'tool:%'`);
    expect(rows.some((r) => r.ok === 0) && rows.some((r) => r.ok === 1)).toBe(true);
  });
});

describe('test-mode staff accounts', () => {
  it('demo owner and reviewer can sign in with the default password', async () => {
    const { default: request } = await import('supertest');
    const app = createApp();
    const accts = (await request(app).get('/api/auth/demo-accounts').expect(200)).body;
    expect(accts.map((a) => a.role)).toEqual(['owner', 'reviewer']);
    for (const a of accts) {
      const r = await request(app).post('/api/auth/staff').send({ email: a.email, password: a.password }).expect(200);
      expect(r.body.user.role).toBe(a.role);
    }
  });
});
