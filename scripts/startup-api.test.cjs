const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('../mobile/node_modules/typescript');
const code = ts.transpileModule(fs.readFileSync(require.resolve('../mobile/src/lib/api.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

function client(customFetch) {
  const activity = [], timers = [], urls = [];
  const exports = {};
  vm.runInNewContext(code, {
    exports, process: { env: {} }, __DEV__: false, console, AbortController,
    setTimeout: (fn, ms) => { timers.push(ms); return setTimeout(fn, ms); }, clearTimeout,
    fetch: customFetch || (async url => { urls.push(url); return { ok: true, json: async () => ({ generatedFor: 'today' }) }; }),
    require: name => {
      if (name === 'expo-application') return {};
      if (name === 'react-native') return { Platform: { OS: 'android' } };
      if (name === './networkActivity') return { beginNetworkActivity: meta => { activity.push(meta); return () => {}; } };
      if (name === './correlation') return { correlationHeaders: async () => ({}) };
      if (name === './analytics') return { track: () => {} };
      throw new Error(name);
    },
  });
  return { api: exports, activity, timers, urls };
}
const birth = { dob: '01-01-2000', tob: '10:00', tz: '+05:30', place: 'Delhi' };
test('home AI request uses its full timeout without a blocking overlay or HTTP replay', async () => {
  const c = client();
  await c.api.getDailyPrediction(birth, { background: true });
  assert.equal(c.activity[0], null);
  assert.deepEqual(c.timers, [120000]);
  assert.deepEqual(c.urls, ['https://api.shreeyantraastrology.com/api/ai/daily-prediction']);
});
test('dedicated prediction screen retains its awaited loading indicator', async () => {
  const c = client();
  await c.api.getDailyPrediction(birth);
  assert.equal(c.activity[0].primary, true);
});
test('home panchang also runs without blocking navigation', async () => {
  const c = client();
  await c.api.getPanchang({ place: 'Delhi' }, { background: true });
  assert.equal(c.activity[0], null);
});

test('overlapping Home and detail reads share a request, then refresh normally', async () => {
  const c = client();
  await Promise.all([c.api.getPersonalRashifal('daily'), c.api.getPersonalRashifal('daily')]);
  assert.equal(c.urls.length, 1);
  await c.api.getPersonalRashifal('daily');
  assert.equal(c.urls.length, 2);
});

test('a report finishing after an account switch cannot return the previous account data', async () => {
  let finish;
  let started;
  const sent = new Promise(resolve => { started = resolve; });
  const c = client(async () => {
    started();
    return new Promise(resolve => { finish = resolve; });
  });
  c.api.setAuthToken('account-a');
  const old = c.api.getPersonalRashifal('daily');
  await sent;
  c.api.setAuthToken('account-b');
  finish({ ok: true, json: async () => ({}) });
  await assert.rejects(old, { code: 'SESSION_CHANGED' });
});
