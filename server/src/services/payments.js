import Stripe from 'stripe';
import { config } from '../config.js';

const cents = (n) => Math.round(n * 100);

/** Stripe (test mode) provider. Tests swap it with setPaymentProvider(). */
function stripeProvider() {
  if (!config.stripeKey) return null;
  const stripe = new Stripe(config.stripeKey);
  return {
    async createCheckout({ invoice, project, email }) {
      const s = await stripe.checkout.sessions.create({
        mode: 'payment',
        customer_email: email,
        line_items: [{ quantity: 1, price_data: { currency: invoice.currency.toLowerCase(), unit_amount: cents(invoice.amount),
          product_data: { name: `${project.title}: ${invoice.milestone} payment` } } }],
        metadata: { invoice_id: String(invoice.id), project_id: String(project.id) },
        success_url: `${config.appUrl}/portal/${project.id}?paid=${invoice.id}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${config.appUrl}/portal/${project.id}`,
      });
      return { id: s.id, url: s.url };
    },
    async retrieve(id) {
      const s = await stripe.checkout.sessions.retrieve(id);
      return { paid: s.payment_status === 'paid', paymentIntent: s.payment_intent, invoiceId: Number(s.metadata?.invoice_id) };
    },
    async refund({ paymentIntent, amount }) {
      const r = await stripe.refunds.create({ payment_intent: paymentIntent, amount: cents(amount) });
      return { id: r.id };
    },
    verifyWebhook(raw, sig) {
      return stripe.webhooks.constructEvent(raw, sig, config.stripeWebhookSecret);
    },
  };
}

let provider = stripeProvider();
export const payments = () => {
  if (!provider) throw Object.assign(new Error('Payments unavailable: set STRIPE_SECRET_KEY (Stripe test mode).'), { status: 503 });
  return provider;
};
export const setPaymentProvider = (p) => { provider = p; };
