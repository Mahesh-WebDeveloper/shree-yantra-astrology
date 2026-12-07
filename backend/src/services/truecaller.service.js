'use strict';

const issuer = 'https://oauth-account-noneu.truecaller.com/v1';

function failure(status, message) {
  return Object.assign(new Error(message), { status, code: 'TRUECALLER_VERIFICATION_FAILED' });
}

async function providerRequest(path, options, request) {
  try {
    const response = await request(issuer + path, {
      ...options, redirect: 'error', signal: AbortSignal.timeout(8000),
    });
    if (response.ok) return await response.json();
    if (response.status >= 400 && response.status < 500 && response.status !== 429) {
      throw failure(401, 'Phone verification was declined.');
    }
  } catch (error) {
    if (error.code === 'TRUECALLER_VERIFICATION_FAILED') throw error;
  }
  throw failure(503, 'Phone verification is temporarily unavailable.');
}

async function verifyTruecallerPhone({ code, verifier }, {
  clientId = process.env.TRUECALLER_CLIENT_ID, request = fetch,
} = {}) {
  if (!clientId) throw failure(503, 'Truecaller login is not configured.');
  if (typeof code !== 'string' || !code.trim() || code.length > 4096 ||
      typeof verifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) {
    throw failure(400, 'Invalid phone verification request.');
  }
  const token = await providerRequest('/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'authorization_code', client_id: clientId, code, code_verifier: verifier }),
  }, request);
  if (typeof token?.access_token !== 'string' || !token.access_token) throw failure(401, 'Missing verification token.');
  const profile = await providerRequest('/userinfo', {
    headers: { Authorization: 'Bearer ' + token.access_token },
  }, request);
  if (profile?.phone_number_verified !== true || typeof profile.phone_number !== 'string' ||
      !/^\+?91[6-9]\d{9}$/.test(profile.phone_number)) {
    throw failure(401, 'A verified Indian mobile number is required.');
  }
  return '+' + profile.phone_number.replace(/^\+/, '');
}

module.exports = { verifyTruecallerPhone };
