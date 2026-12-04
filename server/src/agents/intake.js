import crypto from 'node:crypto';
import { get, insert, now, update, json, all } from '../db.js';
import { OUT_OF_SCOPE, CURRENCIES } from '../domain/catalog.js';
import { audit } from '../services/audit.js';
import { enqueue } from '../services/jobs.js';
import { write } from './llm.js';

const FEATURES = [['Contact form', 'forms', /form|contact/i], ['Blog / CMS', 'cms', /blog|cms/i], ['SEO setup', 'seo', /seo/i],
  ['Booking', 'booking', /book/i], ['Extra language (e.g. Arabic)', 'language', /language|arabic|rtl/i]];

/** Discovery questions the Lead Manager asks; each fills part of the requirement brief. */
const STEPS = [
  { ask: "Hi, I'm Leo, the Lead Manager agent at Digital AI World (we're AI agents with a human owner). What does your business do, and what should the website achieve?",
    parse: (t, b) => { b.goals = t; } },
  { ask: 'What kind of site do you need?', options: ['Landing page', 'Business website', 'E-commerce store', 'Redesign'],
    parse: (t, b) => { b.type = /land/i.test(t) ? 'landing' : /shop|store|e-?com/i.test(t) ? 'ecommerce' : /re-?design/i.test(t) ? 'redesign' : 'business';
      if (/woo/i.test(t)) b.platform = 'woocommerce'; } },
  { ask: (b) => ({ landing: 'Great. Any existing website or campaign link? (or "none")', ecommerce: 'How many pages and roughly how many products? (e.g. "6 pages, 80 products")',
      redesign: "What's the current site URL and how many pages does it have?" }[b.type] || 'Roughly how many pages do you need? (5 to 15 is typical)'),
    parse: (t, b) => { const n = (t.match(/\d+/g) || []).map(Number);
      b.pages = b.type === 'landing' ? 1 : n[0] || 5; if (b.type === 'ecommerce') b.products = n[1] || 25;
      const url = t.match(/https?:\/\/\S+|\b[\w-]+\.\w{2,}\b/); if (url) b.existingUrl = url[0]; } },
  { ask: 'Which features do you need? Pick any, or say "none".', options: FEATURES.map((f) => f[0]), multi: true,
    parse: (t, b) => { b.features = FEATURES.filter((f) => f[2].test(t)).map((f) => f[1]); } },
  { ask: 'Is your content (text and images) ready?', options: ['Content is ready', 'I need copywriting'],
    parse: (t, b) => { b.contentReady = /ready|yes/i.test(t) && !/need|no/i.test(t); b.copywriting = /copy|need|write/i.test(t); } },
  { ask: 'What about brand assets?', options: ['Logo & colours ready', 'Some assets', 'Need brand work'],
    parse: (t, b) => { b.brand = /need|none|no /i.test(t) ? 'needed' : /some|partial/i.test(t) ? 'some' : 'ready'; } },
  { ask: 'Do you have a deadline?', parse: (t, b) => { b.deadline = t; } },
  { ask: 'Last one: what budget range do you have in mind?', parse: (t, b) => { b.budget = t; } },
];

const view = (lead) => {
  const brief = json(lead.brief, {});
  const step = STEPS[lead.step];
  const msgs = all(`SELECT author, author_type, body, created_at FROM messages WHERE lead_id=? ORDER BY id`, lead.id);
  return { id: lead.id, status: lead.status, step: lead.step, brief, messages: msgs, options: step?.options || [], multi: !!step?.multi, projectId: lead.project_id };
};
const askText = (step, brief) => (typeof step.ask === 'function' ? step.ask(brief) : step.ask);
const post = (leadId, author, body, type = 'agent') => insert('messages', { lead_id: leadId, author, author_type: type, channel: 'customer', body, created_at: now() });

export function startLead(currency = 'USD') {
  const id = crypto.randomUUID();
  insert('leads', { id, brief: { currency: CURRENCIES.includes(currency) ? currency : 'USD' }, created_at: now() });
  post(id, 'lead', askText(STEPS[0], {}));
  return view(get(`SELECT * FROM leads WHERE id=?`, id));
}

export const getLead = (id) => { const l = get(`SELECT * FROM leads WHERE id=?`, id); return l && view(l); };

export async function leadMessage(id, text) {
  const lead = get(`SELECT * FROM leads WHERE id=?`, id);
  if (!lead) throw Object.assign(new Error('Chat not found'), { status: 404 });
  text = String(text || '').trim().slice(0, 2000);
  if (!text) throw Object.assign(new Error('Message required'), { status: 400 });
  post(id, 'visitor', text, 'visitor');
  if (lead.status !== 'open') return view(lead);
  const brief = json(lead.brief, {});

  if (OUT_OF_SCOPE.some((re) => re.test(text))) {
    update('leads', id, { status: 'declined' });
    audit('lead', 'lead_declined_out_of_scope', null, { leadId: id });
    post(id, 'lead', "Thank you for explaining. That's outside what we build at launch (custom web apps with accounts, native mobile apps, payment systems built from scratch, or regulated sectors like health records and banking). I've referred your request to our human owner, who may contact you personally.");
    return view(get(`SELECT * FROM leads WHERE id=?`, id));
  }
  if (/\?\s*$/.test(text) && lead.step > 0) {
    const answer = await write('lead', 'A website visitor asked a pre-sales question. Answer briefly and honestly from our offer (brochure sites, landing pages, Shopify stores, redesigns, SEO setup, care plans; 40/30/30 payments; estimates within 24h after a complete brief).', { question: text },
      'Good question! Our packages start from about $600 for a landing page; every project gets a written estimate within 24 hours of a complete brief, and payments are 40% / 30% / 30%. A human owner oversees every approval.');
    post(id, 'lead', `${answer}\n\n${askText(STEPS[lead.step], brief)}`);
    return view(lead);
  }
  STEPS[lead.step].parse(text, brief);
  const step = lead.step + 1;
  update('leads', id, { brief, step, status: step >= STEPS.length ? 'complete' : 'open' });
  post(id, 'lead', step >= STEPS.length
    ? 'Thank you, that completes your brief. Create your account (email + one-time code) to review it in your portal. Your estimate follows within 24 hours, after our owner approves it.'
    : askText(STEPS[step], brief));
  return view(get(`SELECT * FROM leads WHERE id=?`, id));
}

/** After account creation: convert the completed lead to a project and start Stage 1. */
export function convertLead(id, user) {
  const lead = get(`SELECT * FROM leads WHERE id=?`, id);
  if (!lead || lead.status !== 'complete') return null;
  const brief = json(lead.brief, {});
  const title = `${{ landing: 'Landing page', ecommerce: 'E-commerce store', redesign: 'Redesign', business: 'Business website' }[brief.type]} for ${user.name || user.email}`;
  const projectId = insert('projects', { customer_id: user.id, title, package: brief.type, currency: brief.currency || 'USD', brief, created_at: now(), updated_at: now() });
  update('leads', id, { status: 'converted', user_id: user.id, project_id: projectId });
  all(`SELECT id FROM messages WHERE lead_id=?`, id).forEach((m) => update('messages', m.id, { project_id: projectId }));
  audit('lead', 'project_created', projectId, { leadId: id });
  enqueue(projectId, 'lead', 'brief.write', {});
  return projectId;
}
