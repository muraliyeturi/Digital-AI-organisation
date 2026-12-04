import express from 'express';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ZodError } from 'zod';
import { config } from './config.js';
import { getDb } from './db.js';
import { seed } from './services/settings.js';
import { registerActions } from './services/jobs.js';
import { previewKey } from './services/auth.js';
import { payments } from './services/payments.js';
import { renderPreview } from './services/preview.js';
import { actions, onInvoicePaid } from './agents/actions.js';
import { publicRoutes } from './routes/public.js';
import { authRoutes } from './routes/auth.js';
import { portalRoutes } from './routes/portal.js';
import { ownerRoutes } from './routes/owner.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  getDb();
  seed();
  registerActions(actions);
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: { directives: { 'script-src': ["'self'"], 'img-src': ["'self'", 'data:'], 'frame-src': ["'self'"], 'connect-src': ["'self'"] } } }));

  // Stripe webhook needs the raw body for signature verification.
  app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => {
    const event = payments().verifyWebhook(req.body, req.headers['stripe-signature']);
    if (event.type === 'checkout.session.completed' && event.data.object.payment_status === 'paid')
      onInvoicePaid(Number(event.data.object.metadata.invoice_id), event.data.object.payment_intent);
    res.json({ received: true });
  });

  app.use(express.json({ limit: '8mb' }));
  app.get('/api/health', (req, res) => res.json({ ok: true, ai: config.ai.enabled ? 'claude' : 'mock', payments: !!config.stripeKey }));
  app.use('/api/public', publicRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/portal', portalRoutes);
  app.use('/api/owner', ownerRoutes);

  app.get('/previews/:id/:kind', (req, res) => {
    const { id, kind } = req.params;
    if (!['design', 'staging', 'live'].includes(kind) || req.query.k !== previewKey(Number(id), kind)) return res.status(404).send('Not found');
    res.type('html').send(renderPreview(Number(id), kind, req.query.direction === 'B' ? 'B' : 'A'));
  });

  const web = path.resolve(here, '../public');
  if (fs.existsSync(web)) {
    app.use(express.static(web, { maxAge: '1h', index: false }));
    app.get(/^\/(?!api|previews).*/, (req, res) => res.sendFile(path.join(web, 'index.html')));
  }

  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err instanceof ZodError) return res.status(400).json({ error: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong' : err.message });
  });
  return app;
}
