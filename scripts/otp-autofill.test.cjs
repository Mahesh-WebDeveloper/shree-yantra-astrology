const test = require('node:test');
const assert = require('node:assert/strict');
const { otpFromSms } = require('../mobile/src/lib/otpAutofill.ts');

test('uses labelled OTP digits even when another number has the same length', () => {
  assert.equal(otpFromSms('Ref 2026. Your OTP is 0381', 4), '0381');
  assert.equal(otpFromSms('Ref 2026. 0042 is your OTP.', 4), '0042');
  assert.equal(otpFromSms('आपका ओटीपी: ०३८१', 4), '0381');
});

test('does not submit a partial or ambiguous code', () => {
  assert.equal(otpFromSms('Your OTP is 123456', 4), null);
  assert.equal(otpFromSms('Reference 1234 / 5678', 4), null);
  assert.equal(otpFromSms('Ref: 9912345678', 4), null);
});
