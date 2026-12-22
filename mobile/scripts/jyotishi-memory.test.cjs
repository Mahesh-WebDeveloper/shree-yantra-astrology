// Run with node --test scripts/jyotishi-memory.test.cjs (no Android runtime required).
const {test}=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript');
const source=require('fs').readFileSync(require.resolve('../src/lib/jyotishiMemory.ts'),'utf8');
const js=ts.transpile(source,{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS});
function instance() {
  const values=new Map(), api={};
  const store={getItemAsync:async k=>values.get(k),setItemAsync:async(k,v)=>values.set(k,v),deleteItemAsync:async k=>values.delete(k)};
  new Function('require','exports',js)(name=>{assert.equal(name,'expo-secure-store'); return store;},api);
  return {api,values};
}
const birth={dob:'02-01-2000',tob:'16:12',place:'Delhi'};
test('recalls categories across topics without persisting user text or mixing accounts',async()=>{
  const {api,values}=instance();
  await api.chatContext('one',birth,'Main software developer hu aur business kaise karu? secret@example.org');
  const next=await api.chatContext('one',birth,'Mera career?');
  assert.equal(next.memory.work,'Software developer');
  assert.equal(next.memory.interests,'Career, Business');
  assert.doesNotMatch([...values.values()].join(''),/secret|example|kaise/);
  assert.deepEqual((await api.chatContext('two',birth,'hello')).memory,api.blank);
});
test('recognises corrections and preserves manual changes',async()=>{
  const {api}=instance();
  await api.chatContext('a',birth,'I am a teacher.');
  assert.equal((await api.chatContext('a',birth,'मैं एक छात्र हूँ।')).memory.work,'Student');
  await api.saveSettings('a',{...api.blank,work:'Artist',question:'Business?',advice:'Pinned note'},true);
  assert.equal((await api.chatContext('a',birth,'I am a teacher.')).memory.work,'Artist');
  assert.equal((await api.chatContext('a',birth,'Travel?')).memory.advice,'');
  assert.equal((await api.chatContext('a',birth,'पिछला सुझाव याद है?')).memory.advice,'Pinned note');
});
test('birth uncertainty follows the correct profile, erase disables future collection',async()=>{
  const {api,values}=instance();
  await api.saveAccuracy('one',birth,15,['D9']);
  assert.deepEqual((await api.chatContext('one',birth,'Business?')).changed,['D9']);
  assert.equal((await api.chatContext('one',{...birth,tob:'17:12'},'Hello')).changed,undefined);
  await api.eraseLocalMemory('one');
  assert.deepEqual(await api.chatContext('one',birth,'I am a teacher.'),{});
  assert.doesNotMatch([...values.values()].join(''),/Teacher|Business|Delhi/);
});
test('does not infer occupation from someone else or a denial',async()=>{
  const {api}=instance();
  for(const text of ['I am not a teacher','My brother is a teacher','मेरा भाई शिक्षक है']) {
    assert.equal((await api.chatContext('user',birth,text)).memory.work,'');
  }
});
