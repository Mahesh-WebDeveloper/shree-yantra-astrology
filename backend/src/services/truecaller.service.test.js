'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { verifyTruecallerPhone } = require('./truecaller.service');

const input = { code: 'example-code', verifier: 'x'.repeat(43) };
const verified = { phone_number: '919876543210', phone_number_verified: true };

function provider(profile) {
  return { clientId: 'app-id', request: async (url, options) => {
    if (url.endsWith('/token')) {
      assert.equal(options.body.get('client_id'), 'app-id');
      assert.equal(options.body.get('code_verifier'), input.verifier);
      assert.equal(options.body.get('code'), input.code);
      return Response.json({ access_token: 'provider-token' });
    }
    assert.ok(url.endsWith('/userinfo'));
    assert.equal(options.headers.Authorization, 'Bearer provider-token');
    return Response.json(profile);
  } };
}

test('uses the verified provider number as the account identity', async () => {
  assert.equal(await verifyTruecallerPhone({ ...input, phone: 'ignored' }, provider(verified)), '+919876543210');
});

test('requires a verified Indian phone and a configured client', async () => {
  for (const profile of [{}, { ...verified, phone_number_verified: false }, { ...verified, phone_number: '+12025550140' }]) {
    await assert.rejects(verifyTruecallerPhone(input, provider(profile)), { status: 401 });
  }
  await assert.rejects(verifyTruecallerPhone(input, { clientId: '' }), { status: 503 });
  await assert.rejects(verifyTruecallerPhone({ ...input, verifier: '' }, provider(verified)), { status: 400 });
});

test('rejects expired codes and handles temporary provider outages', async () => {
  for (const [status, expected] of [[403, 401], [429, 503], [500, 503]]) {
    await assert.rejects(verifyTruecallerPhone(input, {
      clientId: 'app-id', request: async () => new Response(null, { status }),
    }), { status: expected });
  }
});
