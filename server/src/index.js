import { config } from './config.js';
import { createApp } from './app.js';
import { kick } from './services/jobs.js';
import { startScheduler } from './services/scheduler.js';

const app = createApp();
kick(); // resume any queued agent tasks after restart
startScheduler(config.schedulerMs);
app.listen(config.port, () => {
  console.log(`Digital AI World API on :${config.port} (AI: ${config.ai.enabled ? config.ai.model : 'mock'}, Stripe: ${config.stripeKey ? 'test mode' : 'NOT CONFIGURED'})`);
});
