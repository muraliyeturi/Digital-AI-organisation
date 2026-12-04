import { Router } from 'express';
import { PACKAGES, CURRENCIES } from '../domain/catalog.js';
import { STAGES, GATES } from '../domain/workflow.js';
import { AGENTS } from '../agents/roster.js';
import { fxRates } from '../services/settings.js';
import { startLead, getLead, leadMessage } from '../agents/intake.js';

export const publicRoutes = Router();

publicRoutes.get('/catalog', (req, res) => {
  const currency = CURRENCIES.includes(req.query.currency) ? req.query.currency : 'USD';
  const rate = fxRates()[currency];
  res.json({
    currency, currencies: CURRENCIES,
    packages: PACKAGES.map((p) => ({ ...p, range: p.range.map((n) => Math.round(n * rate)) })),
    stages: STAGES,
    customerGates: Object.entries(GATES).filter(([, g]) => g.approver === 'customer').map(([k, g]) => ({ key: k, title: g.title })),
    agents: AGENTS.map(({ key, name, title, team, color }) => ({ key, name, title, team, color })),
  });
});

publicRoutes.post('/chat', (req, res) => res.json(startLead(req.body?.currency)));
publicRoutes.get('/chat/:id', (req, res) => {
  const lead = getLead(req.params.id);
  return lead ? res.json(lead) : res.status(404).json({ error: 'Chat not found' });
});
publicRoutes.post('/chat/:id/messages', async (req, res) => res.json(await leadMessage(req.params.id, req.body?.text)));
