'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const Api = require('razorpay/dist/api');
const env = require('../config/env');
const { handleWebhook } = require('./payment.service');
const User = require('../models/User');
const Subscription = require('../models/PaymentSubscription');
const Event = require('../models/PaymentWebhookEvent');
const Transaction = require('../models/PaymentTransaction');

test('signed subscription lifecycle, redelivery and payment ledger', {
  skip: process.env.RUN_LOCAL_PAYMENT_INTEGRATION !== '1',
}, async (t) => {
  const original = { ...env.payments };
  const db = 'sy_webhook_test_' + crypto.randomUUID().replace(/-/g, '');
  await mongoose.connect('mongodb://127.0.0.1:27017/' + db);
  t.after(async () => {
    Object.assign(env.payments, original);
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  Object.assign(env.payments, { enabled: true, sandbox: false, razorpayKeyId: 'fixture',
    razorpayKeySecret: 'fixture', razorpayWebhookSecret: crypto.randomUUID(), razorpayPlanId: 'plan_fixture' });
  await Promise.all([User.init(), Subscription.init(), Event.init(), Transaction.init()]);
  const user = await User.create({ name: 'Webhook test' });
  const future = Math.floor(Date.now() / 1000) + 86400;
  const entity = { id: 'sub_fixture', plan_id: 'plan_fixture', status: 'authenticated',
    start_at: future, notes: { user_id: String(user._id) } };
  const trial = { id: 'pay_trial', amount: 100, currency: 'INR', status: 'captured', captured: true, subscription_id: entity.id };
  const monthly = { ...trial, id: 'pay_cycle', amount: 19900 };
  let providerDown = false;
  t.mock.method(Api.prototype, 'get', async ({ url }) => {
    if (providerDown) throw new Error('Temporary outage');
    if (url.endsWith(entity.id)) return entity;
    if (url.endsWith(trial.id)) return trial;
    if (url.endsWith(monthly.id)) return monthly;
    throw new Error('Unexpected provider read ' + url);
  });
  await Subscription.create({ user: user._id, providerSubscriptionId: entity.id, providerPlanId: entity.plan_id });
  const payload = (event, payment) => ({ event, payload: { subscription: { entity },
    ...(payment ? { payment: { entity: payment } } : {}) } });
  function deliver(id, data, invalid = false) {
    const body = Buffer.from(JSON.stringify(data));
    const signature = crypto.createHmac('sha256', env.payments.razorpayWebhookSecret).update(body).digest('hex');
    return handleWebhook(body, { 'x-razorpay-event-id': id, 'x-razorpay-signature': invalid ? 'invalid' : signature });
  }
  const first = payload('subscription.authenticated', trial);
  await assert.rejects(deliver('auth', first, true), { code: 'INVALID_WEBHOOK_SIGNATURE' });
  assert.equal(await Event.countDocuments(), 0);
  providerDown = true;
  await assert.rejects(deliver('auth', first), /outage/);
  providerDown = false;
  const deliveries = await Promise.allSettled([deliver('auth', first), deliver('auth', first)]);
  assert.equal(deliveries.filter(r => r.status === 'fulfilled' && !r.value.duplicate).length, 1);
  assert.deepEqual(await deliver('auth', first), { duplicate: true });
  assert.equal((await User.findById(user._id)).plan, 'premium');
  assert.equal(await Transaction.countDocuments(), 1);
  entity.status = 'active';
  entity.current_end = future + 30 * 86400;
  await deliver('month', payload('subscription.charged', monthly));
  assert.equal((await Transaction.findOne({ providerPaymentId: monthly.id })).amountPaise, 19900);
  await assert.rejects(deliver('month', first), { code: 'EVENT_CONFLICT' });
  monthly.amount_refunded = monthly.amount;
  monthly.status = 'refunded';
  await deliver('refund', { event: 'refund.processed', payload: { refund: { entity: { payment_id: monthly.id } } } });
  assert.equal((await Transaction.findOne({ providerPaymentId: monthly.id })).amountRefundedPaise, 19900);
  for (const [status, event, plan] of [
    ['paused', 'paused', 'free'], ['active', 'resumed', 'premium'], ['pending', 'pending', 'premium'],
    ['halted', 'halted', 'free'], ['cancelled', 'cancelled', 'free'],
  ]) {
    entity.status = status;
    await deliver(event, payload('subscription.' + event));
    assert.equal((await User.findById(user._id)).plan, plan);
  }
  await deliver('late', { event: 'subscription.activated', payload: { subscription: { entity: { ...entity, status: 'active' } } } });
  assert.equal((await User.findById(user._id)).plan, 'free');
  await deliver('retired', { event: 'subscription.cancelled', payload: { subscription: { entity: { ...entity, id: 'sub_old' } } } });
  assert.equal((await Event.findOne({ eventId: 'retired' })).status, 'ignored');
  assert.equal((await Subscription.findOne({ user: user._id })).providerSubscriptionId, entity.id);
});
