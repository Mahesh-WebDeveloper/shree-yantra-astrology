const test = require('node:test');
const assert = require('node:assert/strict');
const User = require('../models/User');
const { updateUser } = require('./admin.controller');

const adminId = '507f1f77bcf86cd799439012';
const userId = '507f1f77bcf86cd799439011';

async function update(user, body) {
  let response;
  let nextError;
  await updateUser(
    { params: { id: userId }, user: { _id: adminId }, body },
    { json(value) { response = value; } },
    (error) => { nextError = error; },
  );
  if (nextError) throw nextError;
  return response.user;
}

test('admin grant activates premium without payment and revoke removes it', async (t) => {
  const user = new User({ _id: userId, name: 'Test user' });
  t.mock.method(User, 'findById', async () => user);
  t.mock.method(user, 'save', async () => user);

  const granted = await update(user, {
    manualPremium: { enabled: true, expiresAt: '2030-01-01T00:00:00.000Z', note: 'Support grant' },
  });
  assert.equal(granted.access.active, true);
  assert.equal(granted.access.source, 'manual');
  assert.equal(granted.plan, 'premium');
  assert.equal(granted.manualPremium.note, 'Support grant');
  assert.equal(String(granted.manualPremium.grantedBy), adminId);

  const revoked = await update(user, { manualPremium: { enabled: false } });
  assert.equal(revoked.access.active, false);
  assert.equal(revoked.plan, 'free');
  assert.equal(revoked.manualPremium.enabled, false);
});

test('admin cannot grant premium with an expired date', async (t) => {
  const user = new User({ _id: userId, name: 'Test user' });
  t.mock.method(User, 'findById', async () => user);
  t.mock.method(user, 'save', async () => user);
  await assert.rejects(
    update(user, { manualPremium: { enabled: true, expiresAt: '2020-01-01T00:00:00.000Z' } }),
    (error) => error.status === 400,
  );
  assert.equal(user.manualPremium, undefined);
});
