const test = require('node:test');
const assert = require('node:assert/strict');
const { addUtcMonths, calculateAccessUntil, isLegacyOneTimeCheckout, isProviderSyncDue, providerPlanMatches, requiredUpfrontAmount, toClient } = require('./payment.service');
const { refreshUserEntitlement } = require('./payment.service');
const PaymentSubscription = require('../models/PaymentSubscription');
const User = require('../models/User');

test('checkout retries a transient plan read once, shares the read, and rejects an invalid price', async (t) => {
  const env = require('../config/env');
  const { validatePlanConfiguration } = require('./payment.service');
  const original = { ...env.payments };
  const originalBypass = env.testOtpBypass;
  t.after(() => { Object.assign(env.payments, original); env.testOtpBypass = originalBypass; });
  env.testOtpBypass = true; // Login test settings must never skip live plan validation.
  Object.assign(env.payments, { sandbox: false, razorpayPlanId: 'plan_fixture', monthlyAmountPaise: 19900, currency: 'INR' });
  let calls = 0;
  const fetchPlan = t.mock.method(global, 'fetch', async () => {
    calls++;
    if (calls === 1) return new Response(null, { status: 502 });
    return Response.json({ id: 'plan_fixture', period: 'monthly', interval: 1, item: { amount: 19900, currency: 'INR' } });
  });
  await Promise.all([validatePlanConfiguration(), validatePlanConfiguration()]);
  await validatePlanConfiguration();
  assert.equal(calls, 2);
  env.payments.monthlyAmountPaise = 20000;
  await assert.rejects(validatePlanConfiguration(), { code: 'INVALID_PLAN_CONFIG' });
  fetchPlan.mock.mockImplementation(async () => new Response(null, { status: 401 }));
  await assert.rejects(validatePlanConfiguration(), { code: 'PLAN_LOOKUP_FAILED' });
  assert.equal(fetchPlan.mock.callCount(), 4);
});

test('live checkout requires a signed mandate even with the OTP test setting enabled', async (t) => {
  const env = require('../config/env');
  const { verifyCheckout, getPublicConfig } = require('./payment.service');
  const original = { ...env.payments };
  const originalBypass = env.testOtpBypass;
  t.after(() => { Object.assign(env.payments, original); env.testOtpBypass = originalBypass; });
  Object.assign(env.payments, { enabled: true, sandbox: false, razorpayKeyId: 'fixture',
    razorpayKeySecret: 'fixture', razorpayPlanId: 'plan_fixture' });
  env.testOtpBypass = true;
  t.mock.method(PaymentSubscription, 'findOne', async () => ({ providerSubscriptionId: 'sub_fixture' }));
  assert.equal(getPublicConfig().isTestBypass, false);
  await assert.rejects(verifyCheckout({ _id: 'fixture' }, {
    razorpay_payment_id: 'pay_fixture', razorpay_subscription_id: 'sub_fixture',
  }), { code: 'INVALID_SUBSCRIPTION_CHECKOUT' });
});

test('verified authenticated subscription grants access until trial end', () => {
  const now = new Date('2026-08-01T00:00:00.000Z');
  const trialEnd = new Date('2026-08-08T00:00:00.000Z');
  const access = calculateAccessUntil({ status: 'authenticated', checkoutVerifiedAt: now, startAt: trialEnd }, now);
  assert.equal(access.toISOString(), trialEnd.toISOString());
});

test('unverified checkout never grants trial access', () => {
  const now = new Date('2026-08-01T00:00:00.000Z');
  const access = calculateAccessUntil({ status: 'authenticated', startAt: new Date('2026-08-08T00:00:00.000Z') }, now);
  assert.equal(access, null);
});

test('active subscription grants access only through current period end', () => {
  const now = new Date('2026-08-01T00:00:00.000Z');
  const periodEnd = new Date('2026-09-01T00:00:00.000Z');
  const active = calculateAccessUntil({ status: 'active', checkoutVerifiedAt: now, currentPeriodEnd: periodEnd }, now);
  const expired = calculateAccessUntil({ status: 'active', checkoutVerifiedAt: now, currentPeriodEnd: new Date('2026-07-01T00:00:00.000Z') }, now);
  assert.equal(active.toISOString(), periodEnd.toISOString());
  assert.equal(expired, null);
});

test('provider active status alone cannot unlock an unverified checkout', () => {
  const now = new Date('2026-08-01T00:00:00.000Z');
  const periodEnd = new Date('2026-09-01T00:00:00.000Z');
  assert.equal(calculateAccessUntil({ status: 'active', currentPeriodEnd: periodEnd }, now), null);
});

test('a pending collection cannot extend premium beyond the previously granted period', () => {
  const now = new Date('2026-12-02T00:00:00Z');
  const accessUntil = new Date('2026-12-03T00:00:00Z');
  const pending = { status: 'pending', checkoutVerifiedAt: now, accessUntil,
    currentPeriodEnd: new Date('2027-01-03T00:00:00Z') };
  assert.deepEqual(calculateAccessUntil(pending, now), accessUntil);
  assert.equal(calculateAccessUntil(pending, accessUntil), null);
});

test('cancelled and halted subscriptions do not grant access', () => {
  const now = new Date('2026-08-01T00:00:00.000Z');
  const future = new Date('2026-09-01T00:00:00.000Z');
  assert.equal(calculateAccessUntil({ status: 'cancelled', currentPeriodEnd: future }, now), null);
  assert.equal(calculateAccessUntil({ status: 'halted', currentPeriodEnd: future }, now), null);
});

test('trial is offered once and returning subscribers owe the monthly amount upfront', () => {
  assert.equal(requiredUpfrontAmount({ initialPeriodType: 'trial' }), 100);
  assert.equal(requiredUpfrontAmount({ initialPeriodType: 'paid' }), 19900);
  assert.equal(toClient({ status: 'cancelled', trialConsumedAt: new Date() }).trialEligible, false);
});

test('paid introductory period advances by one calendar month', () => {
  const result = addUtcMonths(new Date('2027-01-31T12:30:00.000Z'), 1);
  assert.equal(result.toISOString(), '2027-02-28T12:30:00.000Z');
});

test('an existing subscription remains manageable after the configured plan changes', () => {
  assert.equal(providerPlanMatches('plan_legacy', { providerPlanId: 'plan_legacy' }), true);
  assert.equal(providerPlanMatches('plan_unrelated', { providerPlanId: 'plan_legacy' }), false);
});

test('legacy one-time Razorpay orders are not treated as recurring subscriptions', () => {
  assert.equal(isLegacyOneTimeCheckout({ providerSubscriptionId: 'order_legacy' }), true);
  assert.equal(isLegacyOneTimeCheckout({ providerSubscriptionId: 'checkout_legacy' }), true);
  assert.equal(isLegacyOneTimeCheckout({ providerSubscriptionId: 'sub_recurring' }), false);
});

test('authenticated mandate is synced when its first monthly charge becomes due', () => {
  const due = new Date('2026-11-09T10:33:01.000Z');
  const subscription = { providerSubscriptionId: 'sub_live', status: 'authenticated', nextChargeAt: due };
  assert.equal(isProviderSyncDue(subscription, new Date(due.getTime() - 1)), false);
  assert.equal(isProviderSyncDue(subscription, due), true);
  assert.equal(isProviderSyncDue({ ...subscription, status: 'cancelled' }, due), false);
  assert.equal(isProviderSyncDue({ ...subscription, providerSubscriptionId: 'sub_test_1' }, due), false);
});

test('manual premium remains active when the Razorpay subscription has expired', async (t) => {
  const subscription = {
    status: 'expired', entitlementActive: false, accessUntil: null,
    currentPeriodEnd: new Date('2026-01-01T00:00:00Z'),
  };
  t.mock.method(PaymentSubscription, 'findOne', async () => subscription);
  t.mock.method(User, 'updateOne', async () => ({}));
  const user = {
    _id: '507f1f77bcf86cd799439011', plan: 'free', role: 'user',
    manualPremium: { enabled: true, expiresAt: null },
  };
  assert.equal(await refreshUserEntitlement(user), true);
  assert.equal(user.plan, 'premium');
});

test('public user exposes manual access even when stored plan is stale', () => {
  const user = new User({ name: 'Guest', plan: 'free', manualPremium: { enabled: true } });
  const publicUser = user.toPublic();
  assert.equal(publicUser.plan, 'premium');
  assert.equal(publicUser.access.source, 'manual');
  assert.equal(publicUser.subscription.provider, 'manual');
  assert.equal(publicUser.subscription.entitlementActive, true);
  assert.equal(user.subscription, undefined);
});
