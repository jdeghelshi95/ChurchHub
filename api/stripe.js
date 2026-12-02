// Stripe webhook (skeleton). Point a Stripe Connect webhook at /api/stripe once the keys are in place:
// events checkout.session.completed, charge.refunded and account.updated. Without STRIPE_WEBHOOK_SECRET
// every call is refused, so this does nothing until then.
import { webhookEvent, applyStripeEvent } from './_lib/giving.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only.' });
  let raw = '';
  try { for await (const chunk of req) raw += chunk; } catch { /* the body was already read */ }
  if (!raw && req.body) raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
  const ev = webhookEvent(raw, req.headers['stripe-signature']);
  if (!ev) return res.status(400).json({ error: 'Signature not accepted.' });
  try { return res.json({ ok: true, result: await applyStripeEvent(ev) }); }
  catch (e) { console.warn('stripe webhook failed', e.message); return res.status(500).json({ error: 'Try again.' }); }
}
