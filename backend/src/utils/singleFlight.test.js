const test = require('node:test');
const assert = require('node:assert/strict');
const createSingleFlight = require('./singleFlight');

test('simultaneous cache misses generate once; independent keys run separately', async () => {
  const run = createSingleFlight();
  let calls = 0;
  let finish;
  const gate = new Promise(resolve => { finish = resolve; });
  const producer = async () => { calls++; await gate; return 42; };
  const jobs = Array.from({ length: 20 }, () => run('same', producer));
  assert.equal(await run('other', () => 7), 7);
  finish();
  assert.deepEqual(await Promise.all(jobs), Array(20).fill(42));
  assert.equal(calls, 1);
  await run('same', producer);
  assert.equal(calls, 2);
});

test('failed generations are shared and can be retried', async () => {
  const run = createSingleFlight();
  let calls = 0;
  const producer = () => { calls++; throw new Error('provider unavailable'); };
  const results = await Promise.allSettled([run('key', producer), run('key', producer)]);
  assert.ok(results.every(r => r.status === 'rejected'));
  assert.equal(calls, 1);
  assert.equal(await run('key', () => 'recovered'), 'recovered');
});
