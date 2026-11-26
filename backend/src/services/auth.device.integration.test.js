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
    const google = await User.create({ name: 'Test', googleId: 'test', providers: ['google'] });
    const device = 'android:0011223344556677';
    const offers = await Promise.all([google, current.user].map(u => payments.createSubscription(u, device)));
    assert.deepEqual(offers.map(o => o.initialPeriodType).sort(), ['paid', 'trial']);
    assert.equal(offers.find(o => o.initialPeriodType === 'paid').upfrontAmountPaise, env.payments.monthlyAmountPaise);
    assert.equal(await DeviceTrial.countDocuments(), 1);
    await assert.rejects(payments.createSubscription(current.user), e => e.code === 'DEVICE_REQUIRED');
  } finally {
    Object.assign(env.payments, original);
    if (mongoose.connection.name === name) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});