import { describe, it, expect } from 'vitest';
import { buildEstimate, contingencyFor, sizeComponents, marginCheck, quoteChange } from '../src/domain/estimate.js';
import { DEFAULT_PRICE_BOOK, PACKAGES } from '../src/domain/catalog.js';

const priceBook = DEFAULT_PRICE_BOOK.map(([key, label, unit, unit_price]) => ({ key, label, unit, unit_price }));
const fx = { USD: 1, AED: 3.67, INR: 84 };
const range = (k) => PACKAGES.find((p) => p.key === k).range;

describe('estimate engine', () => {
  it('applies the price formula with contingency, third-party and discount', () => {
    const brief = { type: 'business', pages: 8, contentReady: true, brand: 'ready', features: ['forms'] };
    const e = buildEstimate({ brief, priceBook, discount: 100, thirdParty: 50 });
    const subtotal = 8 * 150 + 400 + 250 + 100 + 300;
    expect(e.subtotal).toBe(subtotal);
    expect(e.contingency).toBe(0.1);
    expect(e.price).toBeCloseTo(subtotal * 1.1 + 50 - 100, 2);
    expect(e.milestones.map((m) => m.pct)).toEqual([0.4, 0.3, 0.3]);
    expect(e.milestones.reduce((s, m) => s + m.amount, 0)).toBeCloseTo(e.price, 1);
    expect(e.timeline.customerDays).toBeGreaterThan(0);
    expect(new Date(e.validUntil) - Date.now()).toBeGreaterThan(13 * 864e5);
  });

  it('uses 10/20/30% contingency by brief clarity', () => {
    expect(contingencyFor({ type: 'business', contentReady: true })).toBe(0.1);
    expect(contingencyFor({ type: 'business', contentReady: false })).toBe(0.2);
    expect(contingencyFor({ type: 'redesign', pages: 20, contentReady: true })).toBe(0.3);
  });

  it.each([
    ['landing', { type: 'landing', contentReady: true, brand: 'ready' }],
    ['business', { type: 'business', pages: 8, contentReady: true, brand: 'ready', features: ['forms'] }],
    ['ecommerce', { type: 'ecommerce', pages: 6, products: 100, contentReady: true, brand: 'ready' }],
    ['redesign', { type: 'redesign', pages: 10, contentReady: true, brand: 'some' }],
  ])('typical %s lands inside the published package range', (k, brief) => {
    const { price } = buildEstimate({ brief, priceBook });
    const [lo, hi] = range(k);
    expect(price).toBeGreaterThanOrEqual(lo);
    expect(price).toBeLessThanOrEqual(hi);
  });

  it('converts to AED and INR', () => {
    const brief = { type: 'landing', contentReady: true, brand: 'ready' };
    const usd = buildEstimate({ brief, priceBook }).price;
    expect(buildEstimate({ brief, priceBook, currency: 'AED', fx }).price).toBeCloseTo(usd * 3.67, 0);
    expect(buildEstimate({ brief, priceBook, currency: 'INR', fx }).currency).toBe('INR');
  });

  it('adds add-ons and flags non-standard work', () => {
    const brief = { type: 'business', pages: 20, features: ['language', 'seo'], copywriting: true, brand: 'needed' };
    const keys = sizeComponents(brief).map((c) => c.key);
    expect(keys).toEqual(expect.arrayContaining(['extra_language', 'copywriting', 'seo_basic']));
    expect(buildEstimate({ brief, priceBook }).flags).toContain('More than 15 pages');
  });

  it('checks margin and quotes changes', () => {
    const e = buildEstimate({ brief: { type: 'landing', contentReady: true, brand: 'ready' }, priceBook });
    expect(marginCheck(e).ok).toBe(true);
    expect(quoteChange({ components: [{ key: 'page', units: 2 }], priceBook, currency: 'USD', fx }).price).toBe(330);
  });
});
