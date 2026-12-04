const env = process.env;
const isTest = env.NODE_ENV === 'test' || !!env.VITEST;
const isProd = env.NODE_ENV === 'production';

export const config = {
  isTest,
  isProd,
  port: Number(env.PORT || 4000),
  appUrl: env.APP_URL || 'http://localhost:5173',
  dbPath: isTest ? ':memory:' : env.DB_PATH || 'data/app.db',
  uploadDir: env.UPLOAD_DIR || 'data/uploads',
  secret: env.APP_SECRET || (isTest ? 'test-secret' : ''),
  owner: { email: env.OWNER_EMAIL || 'owner@digitalaiworld.test', password: env.OWNER_PASSWORD || (isProd ? '' : 'change-me-now'), name: env.OWNER_NAME || 'Owner' },
  ai: { model: env.CLAUDE_MODEL || 'claude-opus-5-5', enabled: !isTest && !!env.ANTHROPIC_API_KEY && env.MOCK_AI !== 'true' },
  stripeKey: env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
  smtpUrl: env.SMTP_URL || '',
  mailFrom: env.MAIL_FROM || 'Digital AI World <hello@digitalaiworld.test>',
  /** Built-in staff accounts for test/dev mode only (never usable in production). */
  demoStaff: isProd ? [] : [
    { email: 'owner@demo.test', password: 'Demo@12345', role: 'owner', name: 'Demo Owner' },
    { email: 'reviewer@demo.test', password: 'Demo@12345', role: 'reviewer', name: 'Demo Reviewer' },
  ],
  schedulerMs: Number(env.SCHEDULER_MS || 60 * 60 * 1000),
};

if (!config.secret) throw new Error('APP_SECRET is required');
if (isProd && !config.owner.password) throw new Error('OWNER_PASSWORD is required in production');
export const isDemoEmail = (email) => /@demo\.test$/i.test(email);
