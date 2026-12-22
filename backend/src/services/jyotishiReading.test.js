const { test } = require('node:test');
const assert = require('node:assert/strict');
const env = require('../config/env');
const Kundli = require('../models/Kundli');
const { generateChatReply } = require('./jyotishiProvider');
const { readingFacts, shape, read } = require('./jyotishiReading');
const { sadeSatiTimeline } = require('../utils/sadeSati');

test('birth time changes the natal houses, while transits use the time of the question', async t => {
  t.mock.method(Kundli, 'findOne', async () => null);
  const birth = { dob: '19-08-1994', tob: '07:42', tz: '+05:30', lat: 26.3, lng: 73.0 };
  const now = new Date('2026-11-27T07:35:00Z');
  const morning = await readingFacts(birth, now, 'work', ['D10']);
  const evening = await readingFacts({ ...birth, tob: '19:42' }, now, 'work', ['D10']);
  assert.notEqual(morning.facts.lagna, evening.facts.lagna);
  assert.notEqual(morning.facts.birth_Sun, evening.facts.birth_Sun);
  assert.equal(morning.facts.now_Sun.split(' · ')[2], evening.facts.now_Sun.split(' · ')[2]);
  assert.equal(morning.vargas[0].code, 'D10');
  const antar = morning.currentSubPeriods.find(p => p.current);
  assert.ok(Date.parse(antar.start) <= +now && +now < Date.parse(antar.end));
  assert.equal(Object.keys(morning.facts).filter(k => k.startsWith('now_')).length, 9);
});

test('Mahesh has distinct career and marriage evidence across the mahadasha boundary', async t => {
  t.mock.method(Kundli, 'findOne', async () => null);
  const f = await readingFacts({ name: 'Mahesh', gender: 'Male', dob: '19-04-2005', tob: '22:00', tz: '+05:30',
    place: 'Agolai, Jodhpur', lat: 26.285, lng: 72.635 }, new Date('2026-12-07T06:00:00Z'), 'career', ['D10']);
  assert.equal(f.identity.age, 21);
  assert.equal(f.placements.Sun.sign, 'Aries');
  assert.equal(f.placements.Sun.house, 'House6');
  assert.equal(f.placements.Sun.dignity, 'exalted');
  assert.equal(f.houses[7].sign, 'Taurus');
  assert.equal(f.navamsha.lagna, 'Scorpio');
  assert.equal(f.timeline.currentAntar.lord, 'Ketu');
  assert.equal(f.timeline.currentAntar.end, f.timeline.nextMaha.start);
  assert.equal(f.timeline.nextMaha.start.slice(0,10), '2027-03-28');
  assert.deepEqual(f.timeline.nextAntars.map(a => [a.maha, a.lord]), [['Sun','Sun'], ['Sun','Moon']]);
});

test('paid quota failure and invalid evidence preserve the turn through fallback; failed routes cool down', async t => {
  const oldPaid = process.env.CHAT_GEMINI_PAID_API_KEY;
  const original = { ...env.ai };
  process.env.CHAT_GEMINI_PAID_API_KEY = 'test-paid';
  Object.assign(env.ai, { geminiKeys: ['test-paid', 'test-spare'], groqKey: 'test-backup', openrouterKeys: [] });
  t.after(() => {
    Object.assign(env.ai, original);
    if (oldPaid == null) delete process.env.CHAT_GEMINI_PAID_API_KEY;
    else process.env.CHAT_GEMINI_PAID_API_KEY = oldPaid;
  });
  const routes = [];
  const prompt = JSON.stringify({ previous: [{ question: 'When?', answer: 'In this period.' }], question: 'Why?' });
  const facts = { dasha: 'Jupiter / Saturn' };
  const reply = { topic: 'reading', answer: 'Look at the current period.', fact_ids: ['dasha'] };
  t.mock.method(global, 'fetch', async (_url, opts) => {
    const key = opts.headers['x-goog-api-key'] || opts.headers.Authorization;
    routes.push(key);
    const body = JSON.parse(opts.body);
    const messages = body.contents?.map(t => [t.role, t.parts[0].text]) || body.messages.slice(1).map(t => [t.role, t.content]);
    assert.deepEqual(messages, [['user', 'When?'], [body.contents ? 'model' : 'assistant', 'In this period.'], ['user', prompt]]);
    if (key === 'test-paid') return new Response('', { status: 429 });
    if (key === 'test-spare') return Response.json({ candidates: [{ finishReason: 'STOP',
      content: { parts: [{ text: JSON.stringify({ ...reply, fact_ids: ['invented'] }) }] } }] });
    return Response.json({ choices: [{ message: { content: JSON.stringify(reply) } }] });
  });
  const ask = () => generateChatReply('system', prompt, out => shape(out, facts, 'Why?', false), [{ question: 'When?', answer: 'In this period.' }]);
  assert.deepEqual((await ask()).vedastroBasis, [facts.dasha]);
  assert.deepEqual((await ask()).vedastroBasis, [facts.dasha]);
  assert.deepEqual(routes, ['test-paid', 'test-spare', 'Bearer test-backup', 'test-spare', 'Bearer test-backup']);
});

test('out-of-scope replies discard model prose and contain no chart claims', () => {
  const reply = shape({ topic: 'other', answer: 'Unrelated advice', fact_ids: ['unknown'] }, {}, 'Code this', true);
  assert.doesNotMatch(reply.answer, /Unrelated/);
  assert.deepEqual(reply.vedastroBasis, []);
});

test('sani spelling and its timing follow-up get the calculated answer even after incorrect chat history', async t => {
  t.mock.method(Kundli, 'findOne', async () => null);
  const fetch = t.mock.method(global, 'fetch', () => { throw Error('Unexpected upstream request'); });
  const birth = { dob: '19-04-2005', tob: '22:00', tz: '+05:30', lat: 26.285, lng: 72.635, lang: 'hi' };
  const at = new Date('2026-11-27T08:00:00Z');
  const question = 'Kya mujhe abhi sani laga huaa hai ya nhi agar ha to kab khatam hoga';
  const stale = [{ question, answer: 'शनि तुला में हैं।' }];
  for (const q of [question, 'aur kab tak?']) {
    const reply = await read({ ...birth, question: q }, stale, at, ['D1']);
    assert.match(reply.answer, /ढैय्या चल रही है/);
    assert.match(reply.answer, /करीब 3 जून 2027 तक/);
    assert.match(reply.answer, /20 अक्तूबर 2027|20 अक्टूबर 2027/);
    assert.match(reply.answer, /23 फ़रवरी 2028|23 फरवरी 2028/);
    assert.doesNotMatch(reply.answer, /तुला|मीन|क्रमांक|भाव|गोचर|29 मार्च 2025/);
    assert.match(reply.vedastroBasis.join(' '), /मीन.*भाव 8/);
    assert.match(reply.sections[0].text, /29 मार्च 2025/);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('retrograde gaps remain visible, including a temporary exit before the final end', () => {
  const leo = at => sadeSatiTimeline('Leo', new Date(at));
  assert.equal(leo('2027-07-01').dhaiya, false);
  assert.equal(leo('2027-12-01').dhaiya, true);
  assert.equal(leo('2028-03-01').dhaiya, false);
  const ss = leo('2026-11-27').next;
  assert.equal(ss.segments.length, 2);
  const istDay = v => new Date(v + 330 * 60000).toISOString().slice(0, 10);
  assert.equal(istDay(ss.segments[0].start), '2034-07-13');
  assert.equal(istDay(ss.segments[1].end), '2041-09-26');
  assert.equal(leo('2041-02-01').active, false);
  assert.equal(leo('2041-03-01').active, true);
});

test('a signed-in chat uses the saved birth profile even when the phone sends stale details', async t => {
  const ai = require('./ai.service');
  const controller = require('../controllers/ai.controller');
  const ChatMessage = require('../models/ChatMessage');
  const profile = { dob: '11-04-1998', tob: '23:10', place: 'Jaipur', tz: '+05:30' };
  const previous = [{ question: 'My career?', answer: 'Consider the current period.' }];
  const ask = t.mock.method(ai, 'askAstrologer', async () => ({ answer: 'Test reply' }));
  const query = { sort() { return this; }, limit() { return this; }, select() { return this; },
    async lean() { return previous.map(({ question, answer }) => ({ question, response: { answer } })); } };
  t.mock.method(ChatMessage, 'find', () => query);
  t.mock.method(ChatMessage, 'create', async () => ({}));
  await controller.askAstrologer({ user: { _id: 'test-owner', profile }, body: {
    dob: '01-01-2000', tob: '00:00', place: 'Other', lat: 1, question: 'And when?', previous: [], memory: {work:'Teacher', owner:'ignored'},
  } }, { json() {} }, err => { throw err; });
  const [input, owner] = ask.mock.calls[0].arguments;
  assert.equal(owner, 'test-owner');
  assert.equal(input.dob, profile.dob);
  assert.equal(input.tob, profile.tob);
  assert.equal(input.place, profile.place);
  assert.equal(input.lat, undefined);
  assert.deepEqual(input.previous, previous);
  assert.deepEqual(input.memory,{work:'Teacher'});
});


test('a repeated business answer is revised and old follow-up chips are removed', async t => {
  const oldKey = process.env.CHAT_GEMINI_PAID_API_KEY;
  process.env.CHAT_GEMINI_PAID_API_KEY = 'business-regression';
  t.after(() => {
    if (oldKey == null) delete process.env.CHAT_GEMINI_PAID_API_KEY;
    else process.env.CHAT_GEMINI_PAID_API_KEY = oldKey;
  });
  t.mock.method(Kundli, 'findOne', async () => null);
  const answer = 'महेश जी, निर्माण सामग्री या मशीनरी की आपूर्ति पर विचार करें।';
  const old = 'क्या मुझे साझेदारी में काम करना चाहिए या अकेले?';
  const fresh = 'मेरे लिए किस तरह के ग्राहक बेहतर रहेंगे?';
  const turns = [{ question: 'Konsa vyapar?', answer, followUps: [old] }];
  let calls = 0;
  t.mock.method(global, 'fetch', async () => {
    const reply = ++calls === 1 ? answer : 'स्थानीय ठेकेदारों को निर्माण सामग्री की आपूर्ति से शुरुआत कर सकते हैं।';
    return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text:
      JSON.stringify({ topic: 'reading', reply: [reply], fact_ids: ['house_10'], followUps: [old, 'व्यापार में लाभ', fresh] }) }] } }] });
  });
  const result = await read({ name: 'Mahesh', lang: 'hi', question: 'Inme se best konsa?',
    dob: '19-04-2005', tob: '22:00', tz: '+05:30', lat: 26.285, lng: 72.635 }, turns, new Date('2026-12-07'), ['D10']);
  assert.equal(calls, 2);
  assert.match(result.answer, /ठेकेदारों/);
  assert.deepEqual(result.followUpQuestions, [fresh]);
});
