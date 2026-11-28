const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('../mobile/node_modules/typescript');
const code = ts.transpileModule(fs.readFileSync(require.resolve('../mobile/src/lib/userDataSync.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const empty = () => ({ jaap: {}, saved: {}, progress: {}, samagri: {}, prefs: {} });
function client(local, remote, put = async () => ({ data: remote })) {
  let session = 'first', timer;
  const api = { getAuthToken: () => session, getUserData: async () => ({ data: remote }), putUserData: put };
  const exports = {};
  vm.runInNewContext(code, {
    exports, require: name => name === './api' ? api : {default: {
      getItem: async () => JSON.stringify(local), setItem: async () => {}, removeItem: async () => {},
    }},
    setTimeout: cb => (timer = cb), clearTimeout: () => { timer = undefined; },
  });
  return { sync: exports, runPush: () => timer(), hasPush: () => !!timer, switchUser: () => { session = 'second'; } };
}
test('a startup pull does not echo identical bookmarks back to the server', async () => {
  const data = { ...empty(), saved: { gita: { on: true, at: 12 } } };
  const c = client(data, data);
  await c.sync.syncUserData();
  assert.equal(c.hasPush(), false);
});
test('an offline bookmark still uploads after a startup pull', async () => {
  const local = { ...empty(), saved: { gita: { on: true, at: 12 } } };
  const c = client(local, empty());
  await c.sync.syncUserData();
  assert.equal(c.hasPush(), true);
});
test('a failed upload from the previous account stays out of the next account queue', async () => {
  let reject, last;
  const c = client(empty(), empty(), patch => {
    last = patch;
    return new Promise((_, fail) => { reject = fail; });
  });
  c.sync.updateUserData({ saved: { old: { on: true, at: 1 } } });
  const previous = c.runPush();
  c.switchUser();
  await c.sync.clearUserData();
  reject(new Error('offline'));
  await previous;
  c.sync.updateUserData({ saved: { current: { on: true, at: 2 } } });
  const current = c.runPush();
  assert.deepEqual(Object.keys(last.saved), ['current']);
  reject(new Error('offline'));
  await current;
});
