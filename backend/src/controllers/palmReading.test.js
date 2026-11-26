const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { once } = require('node:events');
const service = require('../services/palmReading.service');
const ctrl = require('./palmReading.controller');

test('multipart API: auth, consent, size limits, success and per-user concurrency', async () => {
  const previousAvailability = service.availability;
  const previousCheckAvailability = service.checkAvailability;
  const previousAnalyze = service.analyzePalm;
  let uploads = 0;
  let release;
  const app = express();
  const authorizeFixture = (req, res, next) => {
    if (!req.headers.authorization) return res.sendStatus(401);
    const _id = req.headers.authorization;
    const dob = { 'user-a': '01-01-1990', 'user-child': '01-01-2020', 'user-invalid': '31-02-1990' }[_id];
    req.user = { _id, profile: { dob } };
    next();
  };
  app.post('/palm', authorizeFixture, ctrl.capacity, ctrl.read);
  app.get('/palm/status', authorizeFixture, ctrl.status);
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/palm`;
  const geminiConsent = 'palm-gemini-v1';
  service.availability = () => ({ available: true, provider: 'gemini', consentVersion: geminiConsent });
  service.checkAvailability = async () => service.availability();
  service.analyzePalm = async (buffer) => { uploads++; return { status: 'complete', lines: [] }; };
  const form = (consent = 'true', bytes = 100) => {
    const body = new FormData(); body.append('palm', new Blob([Buffer.alloc(bytes)], { type: 'image/jpeg' }), 'palm.jpg');
    body.append('lang', 'en'); body.append('hand', 'right'); body.append('consent', consent); body.append('consentVersion', geminiConsent); return body;
  };
  const post = (body, user = 'user-a') => fetch(url, { method: 'POST', headers: { Authorization: user }, body });
  const getStatus = (user = 'user-a') => fetch(url + '/status', { headers: { Authorization: user } });
  try {
    assert.equal((await fetch(url, { method: 'POST' })).status, 401);
    assert.equal((await (await getStatus()).json()).available, true);
    for (const [user, reason] of [
      ['user-child', 'PALM_ADULTS_ONLY'], ['user-invalid', 'PALM_DOB_REQUIRED'], ['user-missing', 'PALM_DOB_REQUIRED'],
    ]) {
      const status = await (await getStatus(user)).json();
      assert.equal(status.available, false);
      assert.equal(status.restriction, reason);
      const denied = await post(form(), user);
      assert.equal(denied.status, 403);
      assert.equal((await denied.json()).code, reason);
    }
    assert.equal(uploads, 0);
    const legacy = form(); legacy.delete('consentVersion');
    const legacyResult = await post(legacy); assert.equal(legacyResult.status, 400);
    assert.equal((await legacyResult.json()).code, 'PALM_CONSENT_UPDATE_REQUIRED'); assert.equal(uploads, 0);
    const wrongProvider = form(); wrongProvider.set('consentVersion', service.CONSENT_VERSION);
    assert.equal((await (await post(wrongProvider)).json()).code, 'PALM_CONSENT_UPDATE_REQUIRED');
    assert.equal((await post(form('false'))).status, 400); assert.equal(uploads, 0);
    assert.equal((await post(form('true', service.MAX_BYTES + 1))).status, 400); assert.equal(uploads, 0);
    const success = await post(form()); assert.equal(success.status, 200); assert.equal(success.headers.get('cache-control'), 'no-store'); assert.equal(uploads, 1);
    service.analyzePalm = () => new Promise((resolve) => { release = resolve; });
    const first = post(form());
    while (!release) await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal((await post(form())).status, 429);
    release({ status: 'retake', lines: [] }); await first;
    service.availability = () => ({ available: false });
    assert.equal((await (await getStatus()).json()).available, false);
    assert.equal((await post(form())).status, 503);
  } finally {
    release?.({}); service.availability = previousAvailability; service.checkAvailability = previousCheckAvailability; service.analyzePalm = previousAnalyze;
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
  }
});
