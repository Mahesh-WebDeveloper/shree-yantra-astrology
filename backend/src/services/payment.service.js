const crypto = require('crypto');
const mongoose = require('mongoose');
const Razorpay = require('razorpay');
const env = require('../config/env');
const User = require('../models/User');
const PaymentSubscription = require('../models/PaymentSubscription');
const PaymentWebhookEvent = require('../models/PaymentWebhookEvent');
const PaymentTransaction = require('../models/PaymentTransaction');
const { isManualPremiumActive } = require('../lib/premiumAccess');

const ACTIVE_PROVIDER_STATES = new Set(['authenticated', 'active', 'pending', 'completed']);
const CHECKOUT_SUCCESS_STATES = new Set(['authenticated', 'active']);
let client = null;
let planValidation = null;

class PaymentError extends Error {
  constructor(message, status = 400, code = 'PAYMENT_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function asDate(unixSeconds) {
  const n = Number(unixSeconds);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000) : undefined;
}

function addUtcMonths(date, count) {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + count);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

function secureEqual(a, b) {
  const left = Buffer.from(String(a || ''), 'utf8');
  const right = Buffer.from(String(b || ''), 'utf8');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function providerPlanMatches(providerPlanId, subscription) {
  if (!providerPlanId) return false;
  return providerPlanId === env.payments.razorpayPlanId
    || providerPlanId === subscription?.providerPlanId;
}

function isLegacyOneTimeCheckout(subscription) {
  const id = String(subscription?.providerSubscriptionId || '');
  return id.startsWith('order_') || id.startsWith('checkout_');
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function paymentBillingType(payment, subscription) {
  const amount = Number(payment?.amount) || 0;
  if (amount <= env.payments.trialAmountPaise) return 'trial';
  if (subscription?.initialPeriodType === 'trial' && !subscription?.trialConsumedAt) return 'trial';
  return 'paid';
}

async function recordPaymentTransaction(payment, context = {}) {
  if (!payment?.id) return null;
  const userId = context.userId;
  if (!userId || !mongoose.isValidObjectId(userId)) return null;

  const amount = Number(payment.amount) || 0;
  const isTrial = context.isTrial ?? amount <= env.payments.trialAmountPaise;
  const capturedAt = payment.created_at ? new Date(Number(payment.created_at) * 1000) : new Date();
  const payload = {
    user: userId,
    provider: 'razorpay',
    providerPaymentId: payment.id,
    providerSubscriptionId: payment.subscription_id || context.subscriptionId || undefined,
    providerInvoiceId: payment.invoice_id || undefined,
    providerOrderId: payment.order_id || undefined,
    amountPaise: amount,
    amountRefundedPaise: Number(payment.amount_refunded) || 0,
    currency: payment.currency || env.payments.currency,
    status: payment.status || 'created',
    captured: !!payment.captured,
    method: payment.method || undefined,
    bank: payment.bank || undefined,
    wallet: payment.wallet || undefined,
    vpa: payment.vpa || undefined,
    cardLast4: payment.card?.last4 || undefined,
    cardNetwork: payment.card?.network || undefined,
    email: payment.email || undefined,
    contact: payment.contact || undefined,
    feePaise: Number(payment.fee) || 0,
    taxPaise: Number(payment.tax) || 0,
    description: payment.description || undefined,
    errorCode: payment.error_code || undefined,
    errorDescription: payment.error_description || undefined,
    isTrial,
    billingPeriodType: context.billingPeriodType || (isTrial ? 'trial' : 'paid'),
    eventType: context.eventType || undefined,
    capturedAt: payment.status === 'captured' ? capturedAt : undefined,
    providerCreatedAt: capturedAt,
  };

  const existing = await PaymentTransaction.findOne({ providerPaymentId: payment.id });
  if (existing) {
    Object.assign(existing, payload);
    await existing.save();
    return existing;
  }
  return PaymentTransaction.create(payload);
}

async function recordPaymentFromWebhook(payload, subscription, eventType) {
  const paymentEntity = payload.payload?.payment?.entity;
  if (!paymentEntity?.id || !subscription?.user) return null;
  return recordPaymentTransaction(paymentEntity, {
    userId: subscription.user,
    subscriptionId: subscription.providerSubscriptionId,
    eventType,
    isTrial: Number(paymentEntity.amount) <= env.payments.trialAmountPaise,
    billingPeriodType: Number(paymentEntity.amount) <= env.payments.trialAmountPaise ? 'trial' : 'paid',
  });
}

function requiredUpfrontAmount(subscription) {
  return subscription.initialPeriodType === 'paid'
    ? env.payments.monthlyAmountPaise
    : env.payments.trialAmountPaise;
}

function assertCapturedUpfrontPayment(payment, subscription) {
  const valid = payment?.status === 'captured'
    && payment.currency === env.payments.currency
    && Number(payment.amount) >= requiredUpfrontAmount(subscription);
  if (!valid) {
    throw new PaymentError('The upfront payment has not been captured yet.', 409, 'PAYMENT_NOT_CAPTURED');
  }
}

async function recoverCheckoutFromProvider(subscription, paymentIdHint) {
  let paymentId = paymentIdHint;
  if (!paymentId) {
    const invoices = await getClient().invoices.all({ subscription_id: subscription.providerSubscriptionId });
    const requiredAmount = requiredUpfrontAmount(subscription);
    const paidInvoice = (invoices?.items || [])
      .filter((invoice) => invoice.subscription_id === subscription.providerSubscriptionId
        && invoice.status === 'paid'
        && invoice.payment_id
        && Number(invoice.amount_paid) >= requiredAmount)
      .sort((a, b) => Number(a.paid_at || a.issued_at || 0) - Number(b.paid_at || b.issued_at || 0))[0];
    paymentId = paidInvoice?.payment_id;
  }
  if (!paymentId) {
    throw new PaymentError('The upfront payment is still being confirmed.', 409, 'PAYMENT_NOT_CAPTURED');
  }

  const payment = await getClient().payments.fetch(paymentId);
  assertCapturedUpfrontPayment(payment, subscription);
  subscription.checkoutVerifiedAt = subscription.checkoutVerifiedAt || new Date();
  subscription.lastPaymentId = payment.id;
  await recordPaymentTransaction(payment, {
    userId: subscription.user,
    subscriptionId: subscription.providerSubscriptionId,
    eventType: 'checkout.recover',
    isTrial: subscription.initialPeriodType !== 'paid',
    billingPeriodType: paymentBillingType(payment, subscription),
  });
  if (subscription.initialPeriodType !== 'paid' && !subscription.trialConsumedAt) {
    subscription.trialConsumedAt = new Date();
  }
  await subscription.save();
  await mirrorEntitlement(subscription);
  return subscription;
}

function assertConfigured({ webhook = false } = {}) {
  const p = env.payments;
  if (!p.enabled) throw new PaymentError('Payments are temporarily unavailable.', 503, 'PAYMENTS_DISABLED');
  if (!p.sandbox && !env.testOtpBypass && (!p.razorpayKeyId || !p.razorpayKeySecret || !p.razorpayPlanId)) {
    throw new PaymentError('Payment configuration is incomplete.', 503, 'PAYMENTS_NOT_CONFIGURED');
  }
  if (webhook && !p.sandbox && !p.razorpayWebhookSecret) {
    throw new PaymentError('Payment webhook is not configured.', 503, 'WEBHOOK_NOT_CONFIGURED');
  }
}

function getClient() {
  assertConfigured();
  if (!client || client.key_id !== env.payments.razorpayKeyId || client.key_secret !== env.payments.razorpayKeySecret) {
    client = new Razorpay({
      key_id: env.payments.razorpayKeyId || 'rzp_test_dummy',
      key_secret: env.payments.razorpayKeySecret || 'dummy_secret',
    });
  }
  return client;
}

function providerError(error, fallback) {
  const status = Number(error?.statusCode || error?.status) || 502;
  const safeStatus = status >= 400 && status < 500 ? 400 : 502;
  const err = new PaymentError(fallback, safeStatus, 'PAYMENT_PROVIDER_ERROR');
  err.cause = error;
  return err;
}

function calculateAccessUntil(subscription, now = new Date()) {
  const status = subscription.status;
  const verified = !!subscription.checkoutVerifiedAt;
  const startAt = subscription.startAt ? new Date(subscription.startAt) : null;
  const currentEnd = subscription.currentPeriodEnd ? new Date(subscription.currentPeriodEnd) : null;

  if (status === 'authenticated' && verified && startAt && startAt > now) return startAt;
  if (verified && ['active', 'pending', 'completed'].includes(status) && currentEnd && currentEnd > now) return currentEnd;
  return null;
}

function toClient(subscription) {
  if (!subscription) {
    return {
      provider: 'razorpay', status: 'none', entitlementActive: false, cancelAtCycleEnd: false,
      trialEligible: true, initialPeriodType: null, trialEndsAt: null,
      currentPeriodEnd: null, nextChargeAt: null, accessUntil: null,
    };
  }
  const now = new Date();
  const accessUntil = calculateAccessUntil(subscription, now);
  return {
    provider: subscription.provider,
    status: subscription.status,
    entitlementActive: !!accessUntil,
    cancelAtCycleEnd: !!subscription.cancelAtCycleEnd,
    trialEligible: !subscription.trialConsumedAt,
    initialPeriodType: subscription.initialPeriodType || 'trial',
    trialEndsAt: subscription.status === 'authenticated' && subscription.initialPeriodType !== 'paid'
      ? subscription.startAt || null
      : null,
    currentPeriodEnd: subscription.currentPeriodEnd
      || (subscription.status === 'authenticated' && subscription.initialPeriodType === 'paid' ? subscription.startAt : null)
      || null,
    nextChargeAt: subscription.nextChargeAt || subscription.startAt || null,
    accessUntil: accessUntil || null,
    cancellationRequestedAt: subscription.cancellationRequestedAt || null,
  };
}

async function mirrorEntitlement(subscription) {
  const now = new Date();
  const accessUntil = calculateAccessUntil(subscription, now);
  subscription.accessUntil = accessUntil || undefined;
  subscription.entitlementActive = !!accessUntil;
  await subscription.save();

  const mirror = toClient(subscription);
  const user = await User.findById(subscription.user);
  await User.updateOne(
    { _id: subscription.user },
    {
      $set: {
        plan: mirror.entitlementActive || isManualPremiumActive(user) ? 'premium' : 'free',
        subscription: {
          provider: 'razorpay',
          status: mirror.status,
          entitlementActive: mirror.entitlementActive,
          cancelAtCycleEnd: mirror.cancelAtCycleEnd,
          trialEligible: mirror.trialEligible,
          initialPeriodType: mirror.initialPeriodType,
          trialEndsAt: mirror.trialEndsAt,
          currentPeriodEnd: mirror.currentPeriodEnd,
          nextChargeAt: mirror.nextChargeAt,
          accessUntil: mirror.accessUntil,
        },
      },
    }
  );
  return mirror;
}

async function syncProviderEntity(entity, userIdHint) {
  if (!entity?.id) throw new PaymentError('Subscription data is missing.', 400, 'INVALID_SUBSCRIPTION_DATA');

  let subscription = await PaymentSubscription.findOne({ providerSubscriptionId: entity.id });
  const noteUserId = entity.notes?.user_id;
  const candidateUserId = userIdHint || noteUserId;
  if (!subscription && candidateUserId && mongoose.isValidObjectId(candidateUserId)) {
    subscription = await PaymentSubscription.findOne({ user: candidateUserId });
  }
  if (!subscription) throw new PaymentError('Subscription record was not found.', 404, 'SUBSCRIPTION_NOT_FOUND');

  // A plan-price migration must not break status sync or cancellation for users
  // whose existing mandate belongs to the previous plan.
  if (!providerPlanMatches(entity.plan_id, subscription)) {
    throw new PaymentError('Subscription plan does not match.', 409, 'PLAN_MISMATCH');
  }

  if (candidateUserId && String(subscription.user) !== String(candidateUserId)) {
    throw new PaymentError('Subscription ownership could not be verified.', 403, 'SUBSCRIPTION_OWNER_MISMATCH');
  }

  subscription.providerSubscriptionId = entity.id;
  subscription.providerPlanId = entity.plan_id;
  subscription.status = entity.status;
  subscription.startAt = asDate(entity.start_at);
  subscription.authorizationExpiresAt = asDate(entity.expire_by);
  subscription.currentPeriodStart = asDate(entity.current_start);
  subscription.currentPeriodEnd = asDate(entity.current_end);
  subscription.nextChargeAt = asDate(entity.charge_at);
  subscription.endedAt = asDate(entity.ended_at);
  subscription.paidCount = Number(entity.paid_count) || 0;
  subscription.remainingCount = Number.isFinite(Number(entity.remaining_count)) ? Number(entity.remaining_count) : undefined;
  subscription.totalCount = Number.isFinite(Number(entity.total_count)) ? Number(entity.total_count) : undefined;
  subscription.cancelAtCycleEnd = !!entity.has_scheduled_changes || !!subscription.cancelAtCycleEnd;
  subscription.lastSyncedAt = new Date();
  await subscription.save();
  await mirrorEntitlement(subscription);
  return subscription;
}

async function reconcilePaidInvoices(subscription) {
  const expectedPaidCycles = Number(subscription.paidCount) || 0;
  if (!expectedPaidCycles) return;
  const recorded = await PaymentTransaction.countDocuments({
    providerSubscriptionId: subscription.providerSubscriptionId,
    billingPeriodType: 'paid',
    status: 'captured',
    capturedAt: { $gte: subscription.startAt || new Date(0) },
  });
  if (recorded >= expectedPaidCycles) return;

  const invoices = await getClient().invoices.all({ subscription_id: subscription.providerSubscriptionId, count: 100 });
  for (const invoice of invoices?.items || []) {
    if (invoice.subscription_id !== subscription.providerSubscriptionId || invoice.status !== 'paid'
      || !invoice.payment_id || Number(invoice.amount_paid) <= env.payments.trialAmountPaise) continue;
    if (await PaymentTransaction.exists({ providerPaymentId: invoice.payment_id, status: 'captured' })) continue;
    const payment = await getClient().payments.fetch(invoice.payment_id);
    if (payment.status !== 'captured' || payment.currency !== env.payments.currency) continue;
    await recordPaymentTransaction(payment, {
      userId: subscription.user,
      subscriptionId: subscription.providerSubscriptionId,
      eventType: 'subscription.reconcile',
      isTrial: false,
      billingPeriodType: 'paid',
    });
  }
}

async function syncSubscriptionFromProvider(subscription) {
  const entity = await getClient().subscriptions.fetch(subscription.providerSubscriptionId);
  const synced = await syncProviderEntity(entity, subscription.user);
  if (CHECKOUT_SUCCESS_STATES.has(synced.status) && !synced.checkoutVerifiedAt) {
    try {
      await recoverCheckoutFromProvider(synced);
    } catch (error) {
      if (!(error instanceof PaymentError) || error.code !== 'PAYMENT_NOT_CAPTURED') throw error;
    }
  }
  try {
    await reconcilePaidInvoices(synced);
  } catch (error) {
    console.error('[payments] Paid invoice reconciliation failed:', error?.code || error?.message);
  }
  return synced;
}

function isProviderSyncDue(subscription, now = new Date()) {
  if (!subscription?.providerSubscriptionId?.startsWith('sub_')
    || subscription.providerSubscriptionId.startsWith('sub_test_')) return false;
  if (!['authenticated', 'active', 'pending'].includes(subscription.status)) return false;
  const dueAt = subscription.nextChargeAt || subscription.startAt || subscription.accessUntil;
  return !!dueAt && new Date(dueAt) <= now;
}

let reconciliationRunning = false;
async function reconcileDueSubscriptions() {
  if (!env.payments.enabled || env.payments.sandbox || reconciliationRunning) return;
  reconciliationRunning = true;
  try {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - 2 * 60 * 1000);
    const due = await PaymentSubscription.find({
      providerSubscriptionId: /^sub_(?!test_)/,
      status: { $in: ['authenticated', 'active', 'pending'] },
      nextChargeAt: { $lte: now },
      $or: [{ lastSyncedAt: { $lte: staleBefore } }, { lastSyncedAt: { $exists: false } }],
    }).sort({ nextChargeAt: 1 }).limit(100);
    for (const subscription of due) {
      try {
        await syncSubscriptionFromProvider(subscription);
      } catch (error) {
        console.error('[payments] Due subscription sync failed:', error?.code || error?.message);
      }
    }
  } finally {
    reconciliationRunning = false;
  }
}

async function validatePlanConfiguration() {
  if (env.payments.sandbox || env.testOtpBypass) return; // In test/sandbox mode, bypass Razorpay API plan validation
  if (!env.payments.razorpayPlanId || env.payments.razorpayPlanId === 'plan_test_dev' || env.payments.razorpayPlanId === 'plan_trial_order') return;
  const now = Date.now();
  if (planValidation && now - planValidation.at < 10 * 60 * 1000) return;
  let plan;
  try {
    plan = await getClient().plans.fetch(env.payments.razorpayPlanId);
  } catch (error) {
    throw providerError(error, 'The subscription plan could not be verified.');
  }
  const item = plan?.item || {};
  const valid = plan.period === 'monthly'
    && Number(plan.interval) === 1
    && Number(item.amount) === env.payments.monthlyAmountPaise
    && item.currency === env.payments.currency;
  if (!valid) throw new PaymentError('The configured subscription plan has an invalid price or billing period.', 503, 'INVALID_PLAN_CONFIG');
  planValidation = { at: now };
}

const DeviceTrial = require('../models/DeviceTrial');

function deviceTrialKey(device) {
  if (!/^(android:[a-f0-9]{16}|ios:[a-f0-9-]{36})$/i.test(device || '')) return null;
  return crypto.createHmac('sha256', env.jwtSecret).update('device-trial:' + device.toLowerCase()).digest('hex');
}

async function deviceEligible(user, device, reserve) {
  const key = deviceTrialKey(device);
  if (!key) return false;
  let record;
  if (reserve) {
    try {
      record = await DeviceTrial.findOneAndUpdate({ _id: key }, { $setOnInsert: { user: user._id } }, { upsert: true, new: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
      record = await DeviceTrial.findById(key);
      if (!record) throw error;
    }
  } else record = await DeviceTrial.findById(key);
  return !record || String(record.user) === String(user._id);
}

async function createSubscription(user, device) {
  if (!deviceTrialKey(device)) throw new PaymentError('Please update the app to continue checkout.', 409, 'DEVICE_REQUIRED');
  assertConfigured();
  await validatePlanConfiguration();

  let local = await PaymentSubscription.findOne({ user: user._id });
  if (local?.providerSubscriptionId
    && local.providerPlanId === env.payments.razorpayPlanId
    && local.providerSubscriptionId.startsWith('sub_')
    && local.status === 'created'
    && Number(local.totalCount) === env.payments.totalBillingCycles
    && local.authorizationExpiresAt > new Date()) {
    const initialPeriodType = local.initialPeriodType || 'trial';
    if (initialPeriodType === 'trial' && !await deviceEligible(user, device, true)) {
      throw new PaymentError('This device already has a trial. Resume this pending mandate on the original device.', 409, 'TRIAL_DEVICE_CONFLICT');
    }
    return {
      alreadyEntitled: false,
      keyId: env.payments.razorpayKeyId,
      orderId: local.providerOrderId || (local.providerSubscriptionId.startsWith('order_') ? local.providerSubscriptionId : undefined),
      providerSubscriptionId: local.providerSubscriptionId,
      currency: env.payments.currency,
      trialAmountPaise: env.payments.trialAmountPaise,
      trialDays: env.payments.trialDays,
      monthlyAmountPaise: env.payments.monthlyAmountPaise,
      upfrontAmountPaise: initialPeriodType === 'trial' ? env.payments.trialAmountPaise : env.payments.monthlyAmountPaise,
      initialPeriodType,
      startsAt: local.startAt,
      authorizationExpiresAt: local.authorizationExpiresAt,
      sandbox: !!env.payments.sandbox,
    };
  }
  if (local?.providerSubscriptionId && ACTIVE_PROVIDER_STATES.has(local.status)) {
    if (isLegacyOneTimeCheckout(local) || local.providerSubscriptionId.startsWith('sub_test_')) {
      const current = toClient(local);
      if (current.entitlementActive) return { alreadyEntitled: true, subscription: current };
    } else {
      try {
        const entity = await getClient().subscriptions.fetch(local.providerSubscriptionId);
        local = await syncProviderEntity(entity, user._id);
      } catch (error) {
        if (error instanceof PaymentError) throw error;
        throw providerError(error, 'The current subscription could not be checked.');
      }
      const current = toClient(local);
      if (current.entitlementActive) return { alreadyEntitled: true, subscription: current };
      if (['authenticated', 'active', 'pending'].includes(local.status)) {
        throw new PaymentError('The existing subscription mandate is still being processed.', 409, 'MANDATE_STATE_PENDING');
      }
    }
  }

  const now = new Date();
  const creationLockToken = crypto.randomUUID();
  const creationLockedUntil = new Date(now.getTime() + 180 * 1000);
  if (local) {
    local = await PaymentSubscription.findOneAndUpdate(
      { _id: local._id, updatedAt: local.updatedAt, $or: [{ creationLockedUntil: null }, { creationLockedUntil: { $lte: now } }] },
      { $set: { creationLockToken, creationLockedUntil } }, { new: true }
    );
    if (!local) throw new PaymentError('Checkout already in progress. Please retry.', 409, 'CHECKOUT_BUSY');
  } else {
    try {
      local = await PaymentSubscription.create({
        user: user._id,
        providerPlanId: env.payments.razorpayPlanId,
        status: 'created',
        creationLockToken,
        creationLockedUntil,
      });
    } catch (error) {
      if (error?.code === 11000) {
        throw new PaymentError('Checkout already in progress. Please retry.', 409, 'CHECKOUT_BUSY');
      } else {
        throw error;
      }
    }
  }

  try {
    const nowSeconds = Math.floor(now.getTime() / 1000);
    const initialPeriodType = !local?.trialConsumedAt && await deviceEligible(user, device, true) ? 'trial' : 'paid';
    const initialPeriodEnd = initialPeriodType === 'trial'
      ? new Date(now.getTime() + env.payments.trialDays * 24 * 60 * 60 * 1000)
      : addUtcMonths(now, 1);
    const startAt = Math.floor(initialPeriodEnd.getTime() / 1000);
    const upfrontAmountPaise = initialPeriodType === 'trial'
      ? env.payments.trialAmountPaise
      : env.payments.monthlyAmountPaise;
    const expireBy = Math.min(startAt - 60, nowSeconds + env.payments.checkoutExpiryMinutes * 60);
    let entity;
    let order;
    if (env.payments.razorpayPlanId && env.payments.razorpayPlanId !== 'plan_test_dev' && env.payments.razorpayPlanId !== 'plan_trial_order') {
      try {
        entity = await getClient().subscriptions.create({
          plan_id: env.payments.razorpayPlanId,
          total_count: env.payments.totalBillingCycles,
          quantity: 1,
          customer_notify: true,
          start_at: startAt,
          expire_by: expireBy,
          addons: [{
            item: {
              name: initialPeriodType === 'trial' ? 'Shree Yantra 7-day trial' : 'Shree Yantra Premium - first month',
              amount: upfrontAmountPaise,
              currency: env.payments.currency,
              description: initialPeriodType === 'trial'
                ? 'One-time trial charge before monthly subscription starts'
                : 'First paid month before recurring monthly billing starts',
            },
          }],
          notes: { user_id: String(user._id), product: 'shree_yantra_premium_monthly' },
        });
      } catch (error) {
        if (!env.payments.sandbox && !env.testOtpBypass) {
          throw providerError(error, 'The automatic-payment subscription could not be created.');
        }
        console.warn('[payments] Sandbox subscription create notice:', error?.message);
      }
    }

    // A one-time order is a development fallback only. Production must create a
    // real subscription mandate or fail without charging the customer.
    if (!entity && (env.payments.sandbox || env.testOtpBypass) && env.payments.razorpayKeyId && !env.payments.razorpayKeyId.startsWith('rzp_test_dummy')) {
      try {
        order = await getClient().orders.create({
          amount: upfrontAmountPaise,
          currency: env.payments.currency,
          receipt: `rcpt_${String(user._id).slice(-8)}_${Date.now().toString(36)}`,
          notes: {
            user_id: String(user._id),
            initialPeriodType,
            product: 'shree_yantra_premium_trial',
          },
        });
        entity = {
          id: order.id,
          plan_id: env.payments.razorpayPlanId || 'plan_trial_order',
          status: 'created',
          start_at: startAt,
          expire_by: expireBy,
          charge_at: startAt,
          total_count: 1,
          remaining_count: 1,
        };
      } catch (orderErr) {
        console.warn('[payments] Razorpay order creation notice (client-side checkout will be used):', orderErr?.statusCode, orderErr?.error?.description || orderErr?.message);
      }
    }

    if (!entity && (env.payments.sandbox || env.testOtpBypass)) {
      entity = {
        id: `checkout_${Date.now().toString(36)}`,
        plan_id: env.payments.razorpayPlanId || 'plan_trial_order',
        status: 'created',
        start_at: startAt,
        expire_by: expireBy,
        charge_at: startAt,
        total_count: 1,
        remaining_count: 1,
      };
    }

    if (!entity) {
      throw new PaymentError('The automatic-payment subscription could not be created.', 502, 'SUBSCRIPTION_CREATE_FAILED');
    }

    local = await PaymentSubscription.findOneAndUpdate(
      { _id: local._id, creationLockToken },
      {
        $set: {
          provider: 'razorpay',
          providerSubscriptionId: entity.id,
          providerOrderId: order?.id || undefined,
          providerPlanId: entity.plan_id,
          status: entity.status,
          startAt: asDate(entity.start_at),
          authorizationExpiresAt: asDate(entity.expire_by),
          currentPeriodStart: undefined,
          currentPeriodEnd: undefined,
          nextChargeAt: asDate(entity.charge_at),
          endedAt: undefined,
          accessUntil: undefined,
          entitlementActive: false,
          cancelAtCycleEnd: false,
          cancellationRequestedAt: undefined,
          checkoutVerifiedAt: undefined,
          initialPeriodType,
          lastPaymentId: undefined,
          paidCount: 0,
          totalCount: entity.total_count,
          remainingCount: entity.remaining_count,
          lastSyncedAt: new Date(),
        },
        $unset: { creationLockToken: 1, creationLockedUntil: 1 },
      },
      { new: true }
    );

    if (!local) throw new PaymentError('Checkout changed. Refresh before retrying.', 409, 'CHECKOUT_BUSY');

    return {
      alreadyEntitled: false,
      keyId: env.payments.razorpayKeyId || 'rzp_test_Tm7v7veV4DrPtR',
      orderId: order?.id,
      providerSubscriptionId: local?.providerSubscriptionId,
      currency: env.payments.currency,
      trialAmountPaise: env.payments.trialAmountPaise,
      trialDays: env.payments.trialDays,
      monthlyAmountPaise: env.payments.monthlyAmountPaise,
      upfrontAmountPaise,
      initialPeriodType,
      startsAt: local?.startAt,
      authorizationExpiresAt: local?.authorizationExpiresAt,
      sandbox: !!env.payments.sandbox,
    };
  } finally {
    if (local?._id) {
      await PaymentSubscription.updateOne(
        { _id: local._id, creationLockToken },
        { $unset: { creationLockToken: 1, creationLockedUntil: 1 } }
      ).catch(() => {});
    }
  }
}

async function createOrder(user, options = {}) {
  assertConfigured();
  const amount = Number(options.amount) || env.payments.trialAmountPaise || 100;
  if (amount < 100) {
    throw new PaymentError('Order amount must be at least 100 paise (₹1).', 400, 'INVALID_AMOUNT');
  }
  const currency = options.currency || env.payments.currency || 'INR';
  const receipt = options.receipt || `rcpt_${user?._id ? String(user._id).slice(-8) : 'guest'}_${Date.now().toString(36)}`;

  let order = null;
  try {
    order = await getClient().orders.create({
      amount,
      currency,
      receipt,
      notes: {
        user_id: user?._id ? String(user._id) : undefined,
        product: options.product || 'shree_yantra_premium',
      },
    });
  } catch (error) {
    console.warn('[payments] Razorpay create order notice (client-side checkout will be used):', error?.statusCode, error?.error?.description || error?.message);
  }

  const orderId = order?.id || undefined;
  if (user && user._id) {
    let local = await PaymentSubscription.findOne({ user: user._id });
    if (!local) {
      local = new PaymentSubscription({
        user: user._id,
        provider: 'razorpay',
      });
    }
    local.providerOrderId = orderId;
    local.providerSubscriptionId = orderId || `test_${Date.now()}`;
    local.providerPlanId = 'plan_order';
    local.status = 'created';
    local.startAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    local.authorizationExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    local.initialPeriodType = amount <= env.payments.trialAmountPaise ? 'trial' : 'paid';
    await local.save();
  }

  return {
    order_id: orderId,
    orderId: orderId,
    amount: amount,
    currency: currency,
    key_id: env.payments.razorpayKeyId,
    keyId: env.payments.razorpayKeyId,
    receipt: receipt,
  };
}

async function verifyCheckout(user, input) {
  assertConfigured();
  const paymentId = String(input.razorpay_payment_id || input.payment_id || '');
  const subscriptionId = String(input.razorpay_subscription_id || input.subscription_id || '');
  const orderId = String(input.razorpay_order_id || input.order_id || '');
  const signature = String(input.razorpay_signature || input.signature || '');
  if (!paymentId) {
    throw new PaymentError('Payment verification details are incomplete (missing payment ID).', 400, 'INVALID_PAYMENT_RESPONSE');
  }

  const lookupId = orderId || subscriptionId;
  const targetUserId = user?._id;
  if (!targetUserId) throw new PaymentError('Login required.', 401, 'AUTH_INVALID');
  let local = null;
  if (targetUserId) {
    local = await PaymentSubscription.findOne({
      user: targetUserId,
      $or: [
        ...(lookupId ? [{ providerSubscriptionId: lookupId }, { providerOrderId: lookupId }] : []),
        ...(subscriptionId ? [{ providerSubscriptionId: subscriptionId }] : []),
      ],
    });
    if (!local) local = await PaymentSubscription.findOne({ user: targetUserId });
  }

  // Live checkout must authorise the subscription itself. A successful one-time
  // payment is not proof that Razorpay can collect the next monthly instalment.
  if (!env.payments.sandbox && !env.testOtpBypass) {
    if (!local || !subscriptionId.startsWith('sub_')
      || local.providerSubscriptionId !== subscriptionId || !signature || !env.payments.razorpayKeySecret) {
      throw new PaymentError('Subscription authorisation details are incomplete.', 400, 'INVALID_SUBSCRIPTION_CHECKOUT');
    }
    const expected = crypto.createHmac('sha256', env.payments.razorpayKeySecret)
      .update(`${paymentId}|${subscriptionId}`).digest('hex');
    if (!secureEqual(expected, signature)) {
      throw new PaymentError('Payment signature verification failed.', 400, 'INVALID_PAYMENT_SIGNATURE');
    }
    let payment;
    let entity;
    try {
      payment = await getClient().payments.fetch(paymentId);
      if (payment?.status === 'authorized') {
        await getClient().payments.capture(paymentId, payment.amount, payment.currency);
        payment = await getClient().payments.fetch(paymentId);
      }
      assertCapturedUpfrontPayment(payment, local);
      if (payment.subscription_id && payment.subscription_id !== subscriptionId) {
        throw new PaymentError('Payment subscription mismatch.', 400, 'SUBSCRIPTION_MISMATCH');
      }
      entity = await getClient().subscriptions.fetch(subscriptionId);
    } catch (error) {
      if (error instanceof PaymentError) throw error;
      throw providerError(error, 'Subscription payment could not be verified.');
    }
    if (!CHECKOUT_SUCCESS_STATES.has(entity?.status)) {
      throw new PaymentError('The AutoPay mandate is not authorised yet.', 409, 'MANDATE_NOT_AUTHORISED');
    }
    local = await syncProviderEntity(entity, targetUserId);
    local = await recoverCheckoutFromProvider(local, paymentId);
    const freshUser = await User.findById(targetUserId);
    return {
      success: true,
      message: 'Subscription authorised successfully',
      razorpay_payment_id: paymentId,
      subscription: toClient(local),
      user: freshUser ? freshUser.toPublic() : undefined,
    };
  }

  // Cryptographic HMAC-SHA256 signature verification when orderId or subscriptionId is provided
  const secret = env.payments.razorpayKeySecret;
  if (orderId && signature && secret) {
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    if (!secureEqual(expected, signature)) {
      console.error('[payments] Signature mismatch for order/payment:', { orderId, paymentId });
      throw new PaymentError('Payment signature verification failed. Untrusted response.', 400, 'INVALID_PAYMENT_SIGNATURE');
    }
  } else if (subscriptionId && signature && secret && !subscriptionId.startsWith('sub_test_')) {
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${paymentId}|${subscriptionId}`)
      .digest('hex');
    if (!secureEqual(expected, signature)) {
      console.error('[payments] Signature mismatch for subscription/payment:', { subscriptionId, paymentId });
      throw new PaymentError('Payment signature verification failed. Untrusted response.', 400, 'INVALID_PAYMENT_SIGNATURE');
    }
  }

  // Fetch payment details from Razorpay API to confirm capture status & prevent replay
  if (!env.payments.razorpayKeyId.startsWith('rzp_test_dummy')) {
    try {
      const payment = await getClient().payments.fetch(paymentId);
      if (payment) {
        if (orderId && payment.order_id && payment.order_id !== orderId) {
          throw new PaymentError('Payment order mismatch.', 400, 'ORDER_MISMATCH');
        }
        if (payment.status === 'authorized') {
          try {
            await getClient().payments.capture(paymentId, payment.amount, payment.currency);
          } catch (capErr) {
            console.warn('[payments] Auto capture notice:', capErr?.message);
          }
        }
        if (targetUserId) {
          await recordPaymentTransaction(payment, {
            userId: targetUserId,
            subscriptionId: local?.providerSubscriptionId || orderId || subscriptionId,
            eventType: 'checkout.verified',
            isTrial: local ? local.initialPeriodType !== 'paid' : true,
          });
        }
      }
    } catch (fetchErr) {
      if (fetchErr instanceof PaymentError) throw fetchErr;
      console.warn('[payments] Razorpay API verification notice:', fetchErr?.message);
    }
  }

  if (targetUserId) {
    if (!local) {
      local = new PaymentSubscription({
        user: targetUserId,
        provider: 'razorpay',
      });
    }
    local.checkoutVerifiedAt = new Date();
    local.status = 'authenticated';
    local.startAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    if (local.initialPeriodType !== 'paid' && !local.trialConsumedAt) local.trialConsumedAt = new Date();
    local.lastPaymentId = paymentId;
    if (orderId) local.providerOrderId = orderId;
    if (!local.providerSubscriptionId) local.providerSubscriptionId = orderId || subscriptionId;
    await local.save();
    await mirrorEntitlement(local);
    const freshUser = await User.findById(targetUserId);
    return {
      success: true,
      message: 'Payment verified successfully',
      razorpay_payment_id: paymentId,
      razorpay_order_id: orderId,
      user: freshUser ? freshUser.toPublic() : undefined,
      subscription: toClient(local),
    };
  }

  return {
    success: true,
    message: 'Payment verified successfully',
    razorpay_payment_id: paymentId,
    razorpay_order_id: orderId,
  };
}

async function verifyPayment(user, input) {
  return verifyCheckout(user, input);
}

async function getStatus(user, { sync = true, device } = {}) {
  let subscription = await PaymentSubscription.findOne({ user: user._id });
  if (sync && subscription?.providerSubscriptionId) {
    if (isLegacyOneTimeCheckout(subscription) || subscription.providerSubscriptionId.startsWith('sub_test_')) {
      await mirrorEntitlement(subscription);
    } else {
      try {
        subscription = await syncSubscriptionFromProvider(subscription);
      } catch (error) {
        if (error instanceof PaymentError) throw error;
        if (!calculateAccessUntil(subscription) && !isManualPremiumActive(user)) {
          throw providerError(error, 'The subscription status could not be refreshed.');
        }
        await mirrorEntitlement(subscription);
      }
    }
  } else if (subscription) {
    await mirrorEntitlement(subscription);
  }
  const freshUser = await User.findById(user._id);
  const status = toClient(subscription);
  if (deviceTrialKey(device)) {
    const eligible = await deviceEligible(user, device, !!subscription?.trialConsumedAt);
    status.trialEligible = status.trialEligible && eligible;
  }
  return { user: freshUser.toPublic(), subscription: status };
}

async function refreshUserEntitlement(user) {
  const manualActive = isManualPremiumActive(user);
  let subscription = await PaymentSubscription.findOne({ user: user._id });
  if (!subscription) {
    const plan = manualActive ? 'premium' : 'free';
    if (user.plan !== plan || user.subscription) {
      user.plan = plan;
      user.subscription = undefined;
      await user.save();
    }
    return manualActive;
  }
  if (isProviderSyncDue(subscription)) {
    const staleBefore = new Date(Date.now() - 5 * 1000);
    if (!subscription.lastSyncedAt || subscription.lastSyncedAt < staleBefore) {
      try {
        subscription = await syncSubscriptionFromProvider(subscription);
      } catch (error) {
        console.error('[payments] Entitlement sync failed:', error?.code || error?.message);
      }
    }
  }
  const accessUntil = calculateAccessUntil(subscription);
  const storedAccessUntil = subscription.accessUntil ? new Date(subscription.accessUntil) : null;
  const entitlementChanged = subscription.entitlementActive !== !!accessUntil;
  const accessDateChanged = (storedAccessUntil?.getTime() || 0) !== (accessUntil?.getTime() || 0);
  const mirror = entitlementChanged || accessDateChanged
    ? await mirrorEntitlement(subscription)
    : toClient(subscription);
  const entitled = mirror.entitlementActive || manualActive;
  const previousPlan = user.plan;
  user.plan = entitled ? 'premium' : 'free';
  user.subscription = mirror;
  if (previousPlan !== user.plan) {
    await User.updateOne({ _id: user._id }, { $set: { plan: user.plan } });
  }
  return entitled;
}

async function cancelSubscription(user) {
  assertConfigured();
  let subscription = await PaymentSubscription.findOne({ user: user._id });
  if (!subscription?.providerSubscriptionId) {
    throw new PaymentError('No subscription was found for this account.', 404, 'SUBSCRIPTION_NOT_FOUND');
  }
  if (['cancelled', 'completed', 'expired'].includes(subscription.status)) return getStatus(user, { sync: false });

  if (isLegacyOneTimeCheckout(subscription)) {
    // Historical builds used a one-time Order as a subscription fallback. There
    // is no provider mandate to cancel, so preserve any paid/trial access through
    // its existing end date and mark future billing as stopped locally.
    subscription.cancellationRequestedAt = new Date();
    subscription.cancelAtCycleEnd = true;
    await subscription.save();
    await mirrorEntitlement(subscription);
    const freshUser = await User.findById(user._id);
    return { user: freshUser.toPublic(), subscription: toClient(subscription) };
  }

  if (subscription.providerSubscriptionId.startsWith('sub_test_')) {
    subscription.status = 'cancelled';
    subscription.endedAt = new Date();
    subscription.entitlementActive = false;
    await subscription.save();
    await mirrorEntitlement(subscription);
    const freshUser = await User.findById(user._id);
    return { user: freshUser.toPublic(), subscription: toClient(subscription) };
  }

  // Trial mandates have no active billing cycle, so they must be cancelled immediately.
  // Active paid subscriptions are cancelled at period end so already-paid access is retained.
  const cancelAtCycleEnd = subscription.status === 'active';
  let entity;
  try {
    entity = await getClient().subscriptions.cancel(subscription.providerSubscriptionId, cancelAtCycleEnd);
  } catch (error) {
    throw providerError(error, 'The subscription could not be cancelled.');
  }
  subscription.cancellationRequestedAt = new Date();
  subscription.cancelAtCycleEnd = cancelAtCycleEnd;
  await subscription.save();
  subscription = await syncProviderEntity(entity, user._id);
  if (cancelAtCycleEnd) {
    subscription.cancellationRequestedAt = new Date();
    subscription.cancelAtCycleEnd = true;
    await subscription.save();
    await mirrorEntitlement(subscription);
  }
  const freshUser = await User.findById(user._id);
  return { user: freshUser.toPublic(), subscription: toClient(subscription) };
}

function verifyWebhookSignature(rawBody, signature) {
  const expected = crypto
    .createHmac('sha256', env.payments.razorpayWebhookSecret)
    .update(rawBody)
    .digest('hex');
  return secureEqual(expected, signature);
}

async function handleWebhook(rawBody, headers) {
  assertConfigured({ webhook: true });
  if (!Buffer.isBuffer(rawBody)) throw new PaymentError('Webhook body must be raw.', 400, 'INVALID_WEBHOOK_BODY');
  const signature = headers['x-razorpay-signature'];
  if (!signature || !verifyWebhookSignature(rawBody, signature)) {
    throw new PaymentError('Webhook signature verification failed.', 400, 'INVALID_WEBHOOK_SIGNATURE');
  }

  let payload;
  try { payload = JSON.parse(rawBody.toString('utf8')); } catch (_) {
    throw new PaymentError('Webhook payload is invalid.', 400, 'INVALID_WEBHOOK_JSON');
  }
  const payloadHash = crypto.createHash('sha256').update(rawBody).digest('hex');
  const eventId = String(headers['x-razorpay-event-id'] || payload.id || payloadHash);
  const eventType = String(payload.event || 'unknown');
  const providerEntity = payload.payload?.subscription?.entity;

  let event;
  try {
    event = await PaymentWebhookEvent.create({
      eventId,
      eventType,
      providerSubscriptionId: providerEntity?.id,
      payloadHash,
      providerCreatedAt: asDate(payload.created_at),
      status: 'processing',
    });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    event = await PaymentWebhookEvent.findOne({ eventId });
    if (event?.status === 'processed' || event?.status === 'ignored') return { duplicate: true };
    event.status = 'processing';
    event.error = undefined;
    await event.save();
  }

  try {
    if (!providerEntity?.id) {
      event.status = 'ignored';
    } else {
      const latest = await getClient().subscriptions.fetch(providerEntity.id);
      const subscription = await syncProviderEntity(latest, providerEntity.notes?.user_id);
      if (eventType === 'subscription.authenticated' && !subscription.checkoutVerifiedAt) {
        const paymentId = payload.payload?.payment?.entity?.id;
        await recoverCheckoutFromProvider(subscription, paymentId);
      }
      await recordPaymentFromWebhook(payload, subscription, eventType);
      subscription.lastProviderEventAt = asDate(payload.created_at) || new Date();
      await subscription.save();
      event.status = 'processed';
    }
    event.processedAt = new Date();
    await event.save();
    return { duplicate: false };
  } catch (error) {
    event.status = 'failed';
    event.error = String(error?.code || error?.message || 'webhook processing failed').slice(0, 180);
    await event.save();
    throw error;
  }
}

function getPublicConfig() {
  const configured = !!(env.payments.enabled && (env.payments.razorpayKeyId || env.payments.sandbox || env.testOtpBypass));
  return {
    enabled: configured,
    provider: 'razorpay',
    keyId: env.payments.razorpayKeyId || '',
    currency: env.payments.currency,
    trialAmountPaise: env.payments.trialAmountPaise,
    trialDays: env.payments.trialDays,
    monthlyAmountPaise: env.payments.monthlyAmountPaise,
    sandbox: !!env.payments.sandbox,
    isTestBypass: !!env.testOtpBypass,
    mock: !!env.payments.sandbox && (!env.payments.razorpayKeyId || String(env.payments.razorpayKeyId).startsWith('rzp_test_dummy')),
  };
}

module.exports = {
  PaymentError,
  createOrder,
  verifyPayment,
  createSubscription,
  verifyCheckout,
  getStatus,
  refreshUserEntitlement,
  cancelSubscription,
  handleWebhook,
  getPublicConfig,
  calculateAccessUntil,
  addUtcMonths,
  requiredUpfrontAmount,
  toClient,
  verifyWebhookSignature,
  recordPaymentTransaction,
  providerPlanMatches,
  isLegacyOneTimeCheckout,
  isProviderSyncDue,
  reconcileDueSubscriptions,
};
