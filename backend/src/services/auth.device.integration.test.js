'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const auth = require('./auth.service');
const payments = require('./payment.service');
const env = require('../config/env');
const User = require('../models/User');
const DeviceTrial = require('../models/DeviceTrial');
const Subscription = require('../models/PaymentSubscription');
const requireAuth = require('../middleware/auth');

test('OTP races, session replacement and one trial across sign-in methods', {
  skip: process.env.RUN_LOCAL_AUTH_INTEGRATION !== '1',
}, async () => {
  const name = 'sy_auth_test_' + crypto.randomUUID().replace(/-/g, '');
  const original = { ...env.payments };
  await mongoose.connect('mongodb://127.0.0.1:27017/' + name, { serverSelectionTimeoutMS: 3000 });
  try {
    Object.assign(env.payments, { enabled: true, sandbox: true, razorpayKeyId: 'rzp_test_dummy',
      razorpayKeySecret: '', razorpayPlanId: 'plan_test_dev' });
    await Promise.all([User.init(), DeviceTrial.init(), Subscription.init()]);
    const phone = '+919900000001';
    const [a, b] = await Promise.all([auth.completeOtpLogin(phone), auth.completeOtpLogin(phone)]);
    assert.equal(await User.countDocuments({ phone }), 1);
    const authorized = async token => {
      let status = 200;
      await requireAuth({ headers: { authorization: 'Bearer ' + token } },
        { status: n => ({ json: () => { status = n; } }) }, err => { if (err) throw err; });
      return status;
    };
    assert.deepEqual((await Promise.all([authorized(a.token), authorized(b.token)])).sort(), [200, 401]);
    const current = await auth.completeOtpLogin(phone);
    assert.equal(await authorized(a.token), 401);
    assert.equal(await authorized(b.token), 401);
    assert.equal(await authorized(current.token), 200);
    const viaTruecaller = await auth.completeOtpLogin(phone, undefined, User, 'truecaller');
    assert.equal(viaTruecaller.user.id, current.user.id);
    assert.equal(viaTruecaller.isNew, false);
    assert.deepEqual(new Set(viaTruecaller.user.providers), new Set(['otp', 'truecaller']));
    assert.equal(await authorized(current.token), 401);
    assert.equal(await authorized(viaTruecaller.token), 200);
    const newPhone = '+919900000002';
    const registration = await auth.completeOtpLogin(newPhone, undefined, User, 'truecaller');
    assert.equal(registration.isNew, true);
    assert.equal(registration.profileComplete, false);
    assert.equal(registration.user.phoneVerified, true);
    const viaOtp = await auth.completeOtpLogin(newPhone);
    assert.equal(viaOtp.isNew, false);
    assert.equal(viaOtp.user.id, registration.user.id);
    const google = await User.create({ name: 'Test', googleId: 'test', providers: ['google'] });
    const device = 'android:0011223344556677';
    await assert.rejects(payments.createSubscription(google, device, 7), { code: 'TRIAL_OFFER_CHANGED' });
    const beforeCheckout = Date.now();
    const offers = await Promise.all([google, current.user].map(u => payments.createSubscription(u, device)));
    const trial = offers.find(o => o.initialPeriodType === 'trial');
    assert.equal(trial.trialDays, 1);
    assert.equal(trial.upfrontAmountPaise, 100);
    const trialEnd = new Date(trial.startsAt).getTime();
    assert.ok(trialEnd >= beforeCheckout + 86400000 - 1000 && trialEnd <= Date.now() + 86400000);
    assert.deepEqual(offers.map(o => o.initialPeriodType).sort(), ['paid', 'trial']);
    assert.equal(offers.find(o => o.initialPeriodType === 'paid').upfrontAmountPaise, env.payments.monthlyAmountPaise);
    assert.equal(await DeviceTrial.countDocuments(), 1);
    await assert.rejects(payments.createSubscription(current.user), e => e.code === 'DEVICE_REQUIRED');

    const trialUser = [google, current.user][offers.indexOf(trial)];
    const sandboxMandate = 'sub_test_returning';
    await Subscription.updateOne({ user: trialUser._id }, { providerSubscriptionId: sandboxMandate });
    const approved = await payments.verifyCheckout(trialUser, {
      razorpay_subscription_id: sandboxMandate, razorpay_payment_id: 'pay_test_trial',
    });
    assert.equal(approved.subscription.trialEligible, false);
    const cancelled = await payments.cancelSubscription(trialUser);
    assert.equal(cancelled.subscription.status, 'cancelled');
    assert.equal(cancelled.subscription.trialEligible, false);
    const newDevice = 'android:0011223344556678';
    const reopened = await payments.getStatus(trialUser, { device: newDevice });
    assert.equal(reopened.subscription.entitlementActive, false);
    assert.equal(reopened.subscription.trialEligible, false);
    // An older record with a verified checkout but no marker must also renew at full price.
    await Subscription.updateOne({ user: trialUser._id }, { $unset: { trialConsumedAt: 1 } });
    const renewal = await payments.createSubscription(trialUser, newDevice);
    assert.equal(renewal.initialPeriodType, 'paid');
    assert.equal(renewal.upfrontAmountPaise, 19900);
    assert.equal((await payments.getStatus(trialUser, { device: newDevice })).subscription.trialEligible, false);
  } finally {
    Object.assign(env.payments, original);
    if (mongoose.connection.name === name) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
