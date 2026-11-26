const test = require('node:test');
const assert = require('node:assert/strict');
const { getPremiumAccess } = require('./premiumAccess');

const now = new Date('2026-11-16T12:00:00.000Z');

test('manual grant activates premium without a paid subscription', () => {
  const access = getPremiumAccess({ manualPremium: { enabled: true, expiresAt: null } }, now);
  assert.deepEqual(access, { active: true, source: 'manual', expiresAt: null });
});

test('expired and revoked manual grants do not activate premium', () => {
  assert.equal(getPremiumAccess({ manualPremium: { enabled: true, expiresAt: '2026-11-15T00:00:00Z' } }, now).active, false);
  assert.equal(getPremiumAccess({ manualPremium: { enabled: false } }, now).active, false);
});

test('paid trial stays active until its recorded access end', () => {
  const user = { subscription: {
    entitlementActive: true, status: 'authenticated', initialPeriodType: 'trial',
    accessUntil: '2026-11-18T12:00:00Z',
  } };
  assert.equal(getPremiumAccess(user, now).source, 'trial');
  assert.equal(getPremiumAccess(user, new Date('2026-11-19T12:00:00Z')).active, false);
});
