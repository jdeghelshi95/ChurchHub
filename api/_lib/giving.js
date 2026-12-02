// Giving: each member's history and yearly statement, the Finance Admin's ledger, an audit trail, and the
// Stripe Connect skeleton. Online giving stays off until STRIPE_SECRET_KEY is set and the church has
// finished connecting its own Stripe account; until then gifts are recorded by hand.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { sq } from './sb.js';
import { currentOrg } from './store.js';

const church = () => currentOrg().uuid;
const bad = (status, message) => Object.assign(new Error(message), { status });
export const FUNDS = ['General', 'Tithe', 'Missions', 'Building'];
const METHODS = ['cash', 'check', 'card', 'ach'];
const uuidOf = async (pid) => (await sq('select id from members where church_id = $1 and legacy_id = $2', [church(), pid]))[0]?.id || null;

/** Writes one line to the audit trail. Never stops the action it describes. */
export async function audit(actorName, action, entity, entityId = '', detail = {}) {
  try { await sq(`insert into audit_log (church_id, actor_name, action, entity, entity_id, detail) values ($1, $2, $3, $4, $5, $6::jsonb)`, [church(), String(actorName || ''), action, entity, String(entityId || ''), JSON.stringify(detail)]); }
  catch (e) { console.warn('audit not written', e.message); }
}
export async function auditTrail(limit = 200) {
  return (await sq(`select actor_name, action, entity, entity_id, detail, created_at from audit_log where church_id = $1 order by created_at desc, id desc limit $2`, [church(), limit]))
    .map((r) => ({ by: r.actor_name, action: r.action, entity: r.entity, id: r.entity_id, detail: r.detail || {}, at: new Date(r.created_at).toISOString() }));
}

// ----- Stripe (skeleton) -----
const stripeKey = () => process.env.STRIPE_SECRET_KEY || '';
async function stripe(path, params = null, account = '') {
  const flat = (o, pre = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, pre ? `${pre}[${k}]` : k) : [[pre ? `${pre}[${k}]` : k, String(v)]]));
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: params ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${stripeKey()}`, ...(account ? { 'stripe-account': account } : {}), ...(params ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
    body: params ? new URLSearchParams(flat(params)).toString() : undefined,
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) { console.warn('stripe', path, r.status, json?.error?.code || '', json?.error?.message || ''); throw bad(502, 'The payment service didn’t answer. Try again in a minute.'); }
  return json;
}
const churchStripe = async () => (await sq('select stripe_account_id as account, stripe_onboarding_complete as done, giving_fee_card_bps as fee, name, contact_email from churches where id = $1', [church()]))[0] || {};

/** Where online giving stands: 'off' (no keys yet), 'connect' (keys set, church not connected) or 'on'. */
export async function onlineGiving() {
  if (!stripeKey()) return 'off';
  const c = await churchStripe();
  return c.account && c.done ? 'on' : 'connect';
}

/** Starts (or resumes) connecting the church's own Stripe account. Returns the link to finish on Stripe. */
export async function connectStart(origin) {
  if (!stripeKey()) throw bad(409, 'Online giving isn’t set up yet. Gifts can be recorded by hand for now.');
  let c = await churchStripe();
  if (!c.account) {
    const a = await stripe('accounts', { type: 'standard', ...(c.contact_email ? { email: c.contact_email } : {}), business_profile: { name: c.name } });
    await sq('update churches set stripe_account_id = $2 where id = $1', [church(), a.id]);
    c = { ...c, account: a.id };
  }
  const link = await stripe('account_links', { account: c.account, type: 'account_onboarding', refresh_url: `${origin}/finance`, return_url: `${origin}/finance?connected=1` });
  return { url: link.url };
}
/** After coming back from Stripe: is the church's account ready to take gifts? */
export async function connectCheck() {
  const c = await churchStripe();
  if (!stripeKey() || !c.account) return false;
  const a = await stripe(`accounts/${c.account}`);
  const done = !!a.charges_enabled;
  await sq('update churches set stripe_onboarding_complete = $2 where id = $1', [church(), done]);
  return done;
}

/** Starts an online gift: a pending donation and a Stripe Checkout page on the church's own account. */
export async function giveOnline(pid, body, origin) {
  if ((await onlineGiving()) !== 'on') throw bad(409, 'Online giving isn’t switched on yet.');
  const cents = Math.round(Number(body.amount) * 100);
  if (!(cents >= 100 && cents <= 10000000)) throw bad(400, 'Enter an amount of at least $1.');
  const fund = FUNDS.includes(body.fund) ? body.fund : 'General';
  const c = await churchStripe();
  const fee = Math.floor((cents * (c.fee || 0)) / 10000);
  const [d] = await sq(`insert into donations (church_id, member_id, amount_cents, fund, payment_method_type, status, application_fee_cents) values ($1, $2, $3, $4, 'card', 'pending', $5) returning id`, [church(), await uuidOf(pid), cents, fund, fee]);
  const s = await stripe('checkout/sessions', {
    mode: 'payment', success_url: `${origin}/giving?thanks=1`, cancel_url: `${origin}/giving`,
    line_items: { 0: { quantity: 1, price_data: { currency: 'usd', unit_amount: cents, product_data: { name: `${fund} gift to ${c.name}` } } } },
    metadata: { donation_id: d.id }, payment_intent_data: { metadata: { donation_id: d.id }, ...(fee ? { application_fee_amount: fee } : {}) },
  }, c.account);
  return { url: s.url };
}

/** Checks a webhook's signature (Stripe-Signature: t=...,v1=...) against STRIPE_WEBHOOK_SECRET. */
export function webhookEvent(raw, header) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET || '';
  const parts = Object.fromEntries(String(header || '').split(',').map((p) => p.split('=')));
  if (!secret || !parts.t || !parts.v1) return null;
  const want = createHmac('sha256', secret).update(`${parts.t}.${raw}`).digest('hex');
  if (want.length !== parts.v1.length || !timingSafeEqual(Buffer.from(want), Buffer.from(parts.v1))) return null;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return null;
  try { return JSON.parse(raw); } catch { return null; }
}
/** Applies a Stripe event once: a finished checkout marks its gift received; a refund marks it refunded. */
export async function applyStripeEvent(ev) {
  const [fresh] = await sq(`insert into stripe_events (id, type) values ($1, $2) on conflict do nothing returning id`, [ev.id, ev.type]);
  if (!fresh) return 'seen';
  const o = ev.data?.object || {};
  if (ev.type === 'checkout.session.completed' && o.metadata?.donation_id) {
    await sq(`update donations set status = 'succeeded', stripe_payment_intent_id = $2, payment_method_type = $3, updated_at = now() where id = $1 and status = 'pending'`,
      [o.metadata.donation_id, o.payment_intent || null, (o.payment_method_types || []).includes('us_bank_account') ? 'ach' : 'card']);
  } else if (ev.type === 'charge.refunded' && o.payment_intent) {
    await sq(`update donations set status = 'refunded', updated_at = now() where stripe_payment_intent_id = $1`, [o.payment_intent]);
  } else if (ev.type === 'account.updated' && o.id) {
    await sq('update churches set stripe_onboarding_complete = $2 where stripe_account_id = $1', [o.id, !!o.charges_enabled]);
  }
  return 'applied';
}

// ----- Members -----
const giftRow = (r) => ({ id: r.id, date: r.date, amount: r.amount_cents / 100, fund: r.fund, method: r.payment_method_type, status: r.status, note: r.note || '', person: r.pid || '', name: (r.name || '').trim(), by: r.recorded_by || '' });

/** One person's own giving: their gifts, each year's total, and whether they can give online yet. */
export async function givingFor(pid) {
  const rows = await sq(`select d.id, d.given_on::text as date, d.amount_cents, d.fund, d.payment_method_type, d.status, d.note from donations d join members m on m.id = d.member_id
                         where d.church_id = $1 and m.legacy_id = $2 and d.status in ('succeeded', 'refunded') order by d.given_on desc, d.created_at desc limit 500`, [church(), pid]);
  const gifts = rows.map(giftRow);
  const years = {};
  for (const g of gifts) if (g.status === 'succeeded') years[g.date.slice(0, 4)] = Math.round(((years[g.date.slice(0, 4)] || 0) + g.amount) * 100) / 100;
  return { online: await onlineGiving(), funds: FUNDS, gifts, years, church: currentOrg().name || '' };
}

// ----- Finance Admins -----
export async function financeBoard() {
  const rows = await sq(`select d.id, d.given_on::text as date, d.amount_cents, d.fund, d.payment_method_type, d.status, d.note, d.recorded_by, m.legacy_id as pid, m.first_name || ' ' || m.last_name as name
                         from donations d left join members m on m.id = d.member_id where d.church_id = $1 and d.status <> 'pending' order by d.given_on desc, d.created_at desc limit 500`, [church()]);
  const people = await sq(`select legacy_id as id, first_name || ' ' || last_name as name from members where church_id = $1 and legacy_id is not null order by lower(last_name), lower(first_name)`, [church()]);
  const sums = await sq(`select fund, sum(amount_cents) filter (where given_on >= date_trunc('month', current_date))::bigint as month, sum(amount_cents) filter (where given_on >= date_trunc('year', current_date))::bigint as year
                         from donations where church_id = $1 and status = 'succeeded' group by fund order by fund`, [church()]);
  return { online: await onlineGiving(), funds: FUNDS, gifts: rows.map(giftRow), people: people.map((p) => ({ id: p.id, name: p.name.trim() })),
    totals: sums.map((s) => ({ fund: s.fund, month: Number(s.month || 0) / 100, year: Number(s.year || 0) / 100 })) };
}

/** A cash or check gift written down by a Finance Admin. personId '' is an anonymous gift. */
export async function recordGift(body, by) {
  const cents = Math.round(Number(body.amount) * 100);
  if (!(cents > 0 && cents <= 100000000)) throw bad(400, 'Enter the amount.');
  const method = METHODS.slice(0, 2).includes(body.method) ? body.method : 'cash';
  const fund = FUNDS.includes(body.fund) ? body.fund : 'General';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || '')) ? body.date : null;
  const member = body.personId ? await uuidOf(String(body.personId)) : null;
  if (body.personId && !member) throw bad(404, 'That person isn’t on the list any more.');
  const [d] = await sq(`insert into donations (church_id, member_id, amount_cents, fund, payment_method_type, status, given_on, note, recorded_by) values ($1, $2, $3, $4, $5, 'succeeded', coalesce($6::date, current_date), $7, $8) returning id`,
    [church(), member, cents, fund, method, date, String(body.note || '').trim().slice(0, 200), by]);
  await audit(by, 'recorded a gift', 'donation', d.id, { amount: cents / 100, fund, method, person: body.personId || '' });
}
/** Takes back a gift recorded by mistake. It stays in the ledger, marked refunded. */
export async function voidGift(id, by) {
  const [d] = await sq(`update donations set status = 'refunded', updated_at = now() where church_id = $1 and id = $2 and status = 'succeeded' and payment_method_type in ('cash', 'check') returning amount_cents`, [church(), String(id)]);
  if (!d) throw bad(404, 'Only cash and check gifts can be undone here.');
  await audit(by, 'undid a gift', 'donation', id, { amount: d.amount_cents / 100 });
}
