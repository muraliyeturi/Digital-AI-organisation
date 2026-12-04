import { MILESTONES, ESTIMATE_VALID_DAYS } from './catalog.js';

const round2 = (n) => Math.round(n * 100) / 100;

/** Architect: break a requirement brief into price-book components. */
export function sizeComponents(brief) {
  const pages = Math.max(1, Number(brief.pages) || 5);
  const f = new Set(brief.features || []);
  const c = [];
  const add = (key, units = 1) => units > 0 && c.push({ key, units });
  switch (brief.type) {
    case 'landing':
      add('landing_page');
      break;
    case 'ecommerce':
      add('ecommerce_setup');
      add('page', Math.max(pages, 5));
      add('product_import', Math.ceil((Number(brief.products) || 25) / 25));
      add('payments_shipping');
      break;
    case 'redesign':
      add('page', pages);
      add('migration', pages);
      add('cms_setup');
      break;
    default:
      add('page', pages);
      add('cms_setup');
      add('seo_basic');
  }
  const pageCount = brief.type === 'landing' ? 1 : pages;
  if (f.has('cms') && !c.some((x) => x.key === 'cms_setup') && brief.type !== 'landing') add('cms_setup');
  if (f.has('seo') && !c.some((x) => x.key === 'seo_basic')) add('seo_basic');
  if (f.has('booking')) add('booking');
  if (f.has('forms') && brief.type !== 'landing') add('form');
  if (f.has('language')) add('extra_language', pageCount);
  if (brief.copywriting) add('copywriting', pageCount);
  return c;
}

/** UX/UI: design complexity from brand readiness. */
export const designComponent = (brief) =>
  ({ ready: 'design_template', some: 'design_custom', needed: 'design_brand' })[brief.brand] || 'design_custom';

/** Contingency: 10% ready, 20% content missing, 30% complex redesign. */
export function contingencyFor(brief) {
  if (brief.type === 'redesign' && Number(brief.pages) > 15) return 0.3;
  if (!brief.contentReady) return 0.2;
  return 0.1;
}

/** Non-standard work that needs the owner (outside approved stack / sizes). */
export function nonStandardFlags(brief) {
  const flags = [];
  if (Number(brief.pages) > 15) flags.push('More than 15 pages');
  if (brief.platform === 'woocommerce') flags.push('WooCommerce requested (outside default Shopify stack)');
  if (Number(brief.products) > 100) flags.push('More than 100 products');
  return flags;
}

/** Timeline in working days, customer review time shown separately. */
export function timeline(brief, components) {
  const small = brief.type === 'landing';
  const pages = Number(brief.pages) || 5;
  const build = small ? 1 : brief.type === 'ecommerce' ? 5 + Math.ceil((Number(brief.products) || 25) / 50) : Math.ceil(pages / 5) + (brief.type === 'redesign' ? 3 : 1);
  const ours = [
    { step: 'Discovery', days: small ? 1 : 2 },
    { step: 'Design (rounds)', days: small ? 1 : 2 },
    { step: 'Build', days: build + (components.some((c) => c.key === 'extra_language') ? 2 : 0) },
    { step: 'QA & security', days: small ? 1 : 2 },
    { step: 'Launch', days: 1 },
  ];
  const customer = [
    { step: 'Your design review', days: small ? 1 : 2 },
    { step: 'Your review of the finished site', days: small ? 1 : 3 },
  ];
  const sum = (a) => a.reduce((s, x) => s + x.days, 0);
  return { ours, customer, ourDays: sum(ours), customerDays: sum(customer), totalDays: sum(ours) + sum(customer) };
}

/**
 * Price = (Σ units × unit price) × (1 + contingency) + third-party − discount
 * Price book is in USD; result converted to the estimate currency.
 */
export function buildEstimate({ brief, priceBook, currency = 'USD', fx = { USD: 1 }, discount = 0, contingency, thirdParty = 0, extraComponents = [], notes = [] }) {
  const rate = fx[currency] || 1;
  const prices = Object.fromEntries(priceBook.map((p) => [p.key, p]));
  const comps = [...sizeComponents(brief), { key: designComponent(brief), units: 1 }, ...extraComponents];
  const lines = comps.map(({ key, units }) => {
    const p = prices[key];
    if (!p) throw new Error(`Unknown price-book component: ${key}`);
    return { key, label: p.label, units, unitPrice: round2(p.unit_price * rate), total: round2(p.unit_price * rate * units) };
  });
  const subtotal = round2(lines.reduce((s, l) => s + l.total, 0));
  const c = contingency ?? contingencyFor(brief);
  const third = round2(thirdParty * rate);
  const disc = round2(discount);
  const price = round2(subtotal * (1 + c) + third - disc);
  if (price <= 0) throw new Error('Estimate price must be positive');
  const tl = timeline(brief, comps);
  const validUntil = new Date(Date.now() + ESTIMATE_VALID_DAYS * 864e5).toISOString();
  const assumptions = [
    `Content ${brief.contentReady ? 'supplied by you' : 'missing at estimate time'}${brief.copywriting ? ' (copywriting included)' : ''}`,
    `Brand assets: ${brief.brand || 'unknown'}`,
    'Two revision rounds per design stage; one round of feedback on the finished site',
    'Timeline assumes your reviews within the days shown',
    ...notes,
  ];
  return {
    currency, lines, subtotal, contingency: c, thirdParty: third, discount: disc, price, timeline: tl, validUntil, assumptions,
    milestones: MILESTONES.map(([key, pct]) => ({ key, pct, amount: round2(price * pct) })),
    flags: nonStandardFlags(brief),
  };
}

/** Finance: margin check (compute + third-party cost model). */
export function marginCheck(est, computeRate = 0.15) {
  const cost = round2((est.subtotal * computeRate) + est.thirdParty);
  const margin = est.price > 0 ? round2((est.price - cost) / est.price) : 0;
  return { cost, margin, ok: margin >= 0.6 };
}

/** Change request quote: components only, 10% contingency, no discount. */
export function quoteChange({ components, priceBook, currency, fx }) {
  const rate = fx[currency] || 1;
  const prices = Object.fromEntries(priceBook.map((p) => [p.key, p]));
  const lines = components.map(({ key, units }) => {
    const p = prices[key];
    if (!p) throw new Error(`Unknown price-book component: ${key}`);
    return { key, label: p.label, units, total: round2(p.unit_price * rate * units) };
  });
  const price = round2(lines.reduce((s, l) => s + l.total, 0) * 1.1);
  return { lines, price, currency };
}
