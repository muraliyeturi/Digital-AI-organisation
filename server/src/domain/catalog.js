/** Starting price book in USD (owner edits it in the dashboard). */
export const DEFAULT_PRICE_BOOK = [
  ['page', 'Designed & built page', 'page', 150],
  ['landing_page', 'Landing page (1 form + analytics)', 'item', 600],
  ['form', 'Extra form', 'form', 100],
  ['cms_setup', 'CMS setup', 'item', 400],
  ['seo_basic', 'Basic SEO setup', 'item', 250],
  ['booking', 'Booking integration', 'item', 300],
  ['ecommerce_setup', 'Shopify store setup', 'item', 1500],
  ['product_import', 'Product import (per 25)', 'batch', 150],
  ['payments_shipping', 'Payments & shipping setup', 'item', 400],
  ['migration', 'Content migration (per page)', 'page', 80],
  ['copywriting', 'Copywriting (per page)', 'page', 120],
  ['extra_language', 'Extra language incl. RTL (per page)', 'page', 90],
  ['design_template', 'Design: template-based', 'item', 300],
  ['design_custom', 'Design: custom', 'item', 900],
  ['design_brand', 'Design: full brand work', 'item', 1800],
  ['care_plan', 'Care plan (monthly)', 'month', 100],
];

export const PACKAGES = [
  { key: 'landing', name: 'Landing page', scope: '1 page, 1 form, analytics', range: [600, 1200], duration: '5 to 7 working days' },
  { key: 'business', name: 'Business website', scope: '5 to 10 pages, CMS, contact forms, basic SEO', range: [1500, 3500], duration: '2 to 3 weeks' },
  { key: 'ecommerce', name: 'E-commerce store', scope: 'Shopify, up to 100 products, payments, shipping setup', range: [3000, 7000], duration: '3 to 5 weeks' },
  { key: 'redesign', name: 'Redesign', scope: 'New design and rebuild of an existing site, content moved', range: [2000, 6000], duration: '3 to 4 weeks' },
  { key: 'care', name: 'Care plan (monthly)', scope: 'Hosting, updates, backups, 1 hour of changes', range: [50, 150], duration: 'Ongoing' },
];

export const CURRENCIES = ['USD', 'AED', 'INR'];
export const DEFAULT_FX = { USD: 1, AED: 3.67, INR: 84 };
export const MILESTONES = [['deposit', 0.4], ['design', 0.3], ['final', 0.3]];
export const ESTIMATE_VALID_DAYS = 14;

/** Requests the Lead Manager politely declines at launch. */
export const OUT_OF_SCOPE = [
  /user accounts?|login system|member(ship)? portal|saas|web app/i,
  /mobile app|ios app|android app|native app/i,
  /health records?|patient data|medical records?|banking|bank account|loan/i,
  /payment (gateway|system) from scratch|custom payments?/i,
];
