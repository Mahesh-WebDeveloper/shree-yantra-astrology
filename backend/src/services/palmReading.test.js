const { test } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const s = require('./palmReading.service');
const valid = () => ({ quality: 'usable', issue: 'none', heart: { visibility: 'clear', pattern: 'between_index_middle' }, head: { visibility: 'clear', pattern: 'straight' }, life: { visibility: 'clear', pattern: 'wide_arc' }, fate: { visibility: 'unclear', pattern: 'unclear' } });
const fixture = (width = 500, height = 600) => sharp({ create: { width, height, channels: 3, background: '#bbb' } }).png().toBuffer();
const config = { enabled: true, key: 'test-not-real', model: 'gpt-6.1-terra' };
const response = (obj) => ({ ok: true, json: async () => ({ status: 'completed', output: [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(obj) }] }] }) });

test('source-linked bilingual report never interprets unclear lines', () => {
  for (const lang of ['en', 'hi']) {
    const report = s.buildReport(valid(), lang, 'left');
    assert.equal(report.status, 'complete'); assert.equal(report.hand, 'left');
    assert.equal(report.lines.length, 4); assert.equal(report.lines[3].interpretation, null);
    assert.ok(report.lines[0].interpretation);
    for (const line of report.lines.filter((x) => x.sourceId)) assert.ok(report.sources.some((source) => source.id === line.sourceId));
  }
});
test('quality issues suppress every interpretation even if model supplies clear lines', () => {
  for (const issue of ['blur', 'lighting', 'cropped', 'obstructed', 'multiple_hands', 'not_palm', 'too_small']) {
    const result = s.buildReport({ ...valid(), issue });
    assert.equal(result.status, 'retake'); assert.deepEqual(result.lines, []); assert.ok(result.message);
  }
});
test('retake quality and insufficient major-line evidence both fail closed', () => {
  assert.equal(s.buildReport({ ...valid(), quality: 'retake' }).status, 'retake');
  const raw = valid(); raw.heart.visibility = 'unclear'; raw.head.pattern = 'unclear';
  assert.equal(s.buildReport(raw).status, 'retake');
});
test('model prose, fabricated citations and dangerous extra fields never enter report', () => {
  const result = s.buildReport({ ...valid(), prediction: 'You will die at 40', sources: ['fabricated'], summary: 'guaranteed wealth' });
  const text = JSON.stringify(result);
  assert.ok(!text.includes('die at 40')); assert.ok(!text.includes('fabricated')); assert.ok(!text.includes('guaranteed wealth'));
});
test('missing fields, unexpected patterns and invalid enums are rejected', () => {
  for (const raw of [null, {}, { ...valid(), quality: '100% accurate' }, { ...valid(), issue: '__proto__' }, { ...valid(), head: { visibility: 'clear', pattern: 'disease' } }, { ...valid(), heart: null }]) {
    assert.throws(() => s.buildReport(raw), { code: 'PALM_INVALID_RESPONSE' });
  }
});
test('reject wrong signature, oversized payload, truncated file, tiny image and image bomb', async () => {
  assert.throws(() => s.detectImage(Buffer.from('<svg>not a photo</svg>')), { code: 'PALM_INVALID_IMAGE' });
  assert.throws(() => s.detectImage(Buffer.alloc(s.MAX_BYTES + 1)), { code: 'PALM_INVALID_IMAGE' });
  await assert.rejects(s.prepareImage(Buffer.concat([Buffer.from([255, 216, 255]), Buffer.alloc(500)])), { code: 'PALM_INVALID_IMAGE' });
  await assert.rejects(s.prepareImage(await fixture(399, 500)), { code: 'PALM_IMAGE_SMALL' });
  await assert.rejects(s.prepareImage(await fixture(5000, 5000)), { code: 'PALM_INVALID_IMAGE' });
});
test('decode and resize remove EXIF including camera metadata', async () => {
  const original = await sharp(await fixture(2000, 1600)).withExif({ IFD0: { Artist: 'PRIVATE_PERSON' } }).jpeg().toBuffer();
  assert.ok((await sharp(original).metadata()).exif);
  const processed = await s.prepareImage(original);
  const meta = await sharp(processed).metadata();
  assert.equal(meta.width, 1600); assert.equal(meta.height, 1280); assert.equal(meta.exif, undefined); assert.equal(meta.format, 'jpeg');
});
test('provider gets only sanitized image and fixed instructions, not account/hand metadata', async () => {
  let calls = 0;
  const result = await s.analyzePalm(await fixture(), { lang: 'hi', hand: 'left' }, { config, fetch: async (url, init) => {
    calls++; assert.equal(url, 'https://api.openai.com/v1/responses'); assert.equal(init.headers.Authorization, `Bearer ${config.key}`);
    const body = JSON.parse(init.body); assert.equal(body.store, false); assert.equal(body.model, config.model);
    assert.equal(body.reasoning.effort, 'low'); assert.equal(body.max_output_tokens, 2048);
    assert.match(body.input[0].content[1].image_url, /^data:image\/jpeg;base64,/);
    assert.equal(body.input[0].content[1].detail, 'high');
    assert.equal(body.text.format.strict, true); assert.equal(body.text.format.schema.additionalProperties, false);
    for (const key of ['heart', 'head', 'life', 'fate']) assert.equal(body.text.format.schema.properties[key].additionalProperties, false);
    assert.equal(body.tools, undefined); assert.equal(body.previous_response_id, undefined);
    return response(valid());
  } });
  assert.equal(calls, 1); assert.equal(result.lang, 'hi'); assert.equal(result.status, 'complete');
});
test('provider failures, refused/truncated answers and malformed JSON never produce substitute readings', async () => {
  const image = await fixture();
  for (const fake of [{ ok: false, status: 429 }, { ok: false, status: 401 }, { ok: true, json: async () => ({ status: 'incomplete', output: [] }) },
    { ok: true, json: async () => ({ status: 'completed', output: [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'not JSON' }] }] }) },
    { ok: true, json: async () => ({ status: 'completed', output: [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'refusal', refusal: 'refused' }] }] }) },
    { ok: true, json: async () => ({ status: 'completed', output: [] }) }]) {
    let calls = 0;
    await assert.rejects(s.analyzePalm(image, {}, { config, fetch: async () => { calls++; return fake; } }), (error) => error.code.startsWith('PALM_'));
    assert.equal(calls, 1);
  }
});
test('disabled palm service or missing dedicated key prevents outbound upload', async () => {
  for (const cfg of [{ ...config, enabled: false }, { ...config, key: '' }]) {
    await assert.rejects(s.analyzePalm(await fixture(), {}, { config: cfg, fetch: () => { assert.fail('must not upload'); } }), { code: 'PALM_UNAVAILABLE' });
  }
});
test('palm configuration never falls back to global OpenAI or Gemini credentials', () => {
  const names = ['PALM_AI_PROVIDER', 'PALM_OPENAI_API_KEY', 'OPENAI_API_KEY', 'PALM_GEMINI_API_KEY', 'PALM_GEMINI_PAID_PROJECT'];
  const saved = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    process.env.PALM_AI_PROVIDER = 'openai';
    delete process.env.PALM_OPENAI_API_KEY;
    process.env.OPENAI_API_KEY = 'global-not-for-palm'; process.env.PALM_GEMINI_API_KEY = 'old-key'; process.env.PALM_GEMINI_PAID_PROJECT = 'true';
    assert.equal(s.availability().available, false); assert.equal(s.availability().provider, 'openai');
  } finally { for (const [name, value] of Object.entries(saved)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; } }
});
test('rejected OpenAI key closes palm uploads before photo selection and a replacement is checked immediately', async () => {
  const names = ['PALM_AI_PROVIDER', 'PALM_READING_ENABLED', 'PALM_OPENAI_API_KEY'];
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  process.env.PALM_AI_PROVIDER = 'openai';
  process.env.PALM_READING_ENABLED = 'true';
  process.env.PALM_OPENAI_API_KEY = 'expired-fixture';
  let calls = 0;
  try {
    const check = async (url, init) => {
      calls++;
      assert.match(url, /^https:\/\/api\.openai\.com\/v1\/models\//);
      assert.equal(init.headers.Authorization, 'Bearer ' + process.env.PALM_OPENAI_API_KEY);
      assert.equal(init.body, undefined);
      return { status: calls === 1 ? 401 : 403 };
    };
    const [first, second] = await Promise.all([s.checkAvailability(check), s.checkAvailability(check)]);
    assert.equal(first.available, false);
    assert.equal(second.available, false);
    assert.equal(calls, 1);
    assert.ok(!JSON.stringify(first).includes('expired-fixture'));
    process.env.PALM_OPENAI_API_KEY = 'replacement-fixture';
    assert.equal((await s.checkAvailability(check)).available, true);
    assert.equal(calls, 2);
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});
test('insufficient quota is distinguished without exposing upstream text or falling back', async () => {
  for (const code of ['insufficient_quota', 'credit_balance_exhausted', 'organization_spend_limit_exceeded', 'project_spend_limit_exceeded', 'organization_usage_limit_exceeded']) {
    let calls = 0;
    await assert.rejects(s.analyzePalm(await fixture(), {}, { config, fetch: async () => { calls++; return {
      ok: false, status: 429, json: async () => ({ error: { code, type: 'insufficient_quota', message: 'PRIVATE PROVIDER DETAIL' } }),
    }; } }), { code: 'PALM_QUOTA_EXCEEDED', message: 'PALM_QUOTA_EXCEEDED' });
    assert.equal(calls, 1);
  }
});
test('upstream timeout and user cancellation stop the operation without retry', async () => {
  const image = await fixture();
  const fake = (url, { signal }) => new Promise((resolve, reject) => {
    if (signal.aborted) reject(new Error('abort'));
    else signal.addEventListener('abort', () => reject(new Error('abort')), { once: true });
  });
  await assert.rejects(s.analyzePalm(image, {}, { config, fetch: fake, timeoutMs: 20 }), { code: 'PALM_TIMEOUT' });
  const ctrl = new AbortController(); ctrl.abort();
  await assert.rejects(s.analyzePalm(image, { signal: ctrl.signal }, { config, fetch: fake }), { code: 'PALM_TIMEOUT' });
});

const geminiConfig = { provider: 'gemini', enabled: true, keys: ['fixture-key-a', 'fixture-key-b'], model: 'gemini-2.5-flash' };
const groqConfig = { provider: 'groq', enabled: true, key: 'groq-fixture', model: 'qwen/qwen3.8-27b' };
const geminiResponse = (observation) => ({ ok: true, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [
  { thought: true, text: 'internal material' },
  { text: JSON.stringify(observation) },
] } }] }) });

test('credentials rejected by a provider are reported as service unavailable', async () => {
  const image = await fixture();
  for (const providerConfig of [config, geminiConfig, groqConfig]) {
    for (const status of [401, 403]) {
      let requests = 0;
      await assert.rejects(s.analyzePalm(image, {}, { config: providerConfig, inspectPhoto: async () => null, fetch: async () => {
        requests++; return { ok: false, status, json: async () => ({ error: { message: 'private diagnostic' } }) };
      } }), { code: 'PALM_UNAVAILABLE', status: 503 });
      assert.equal(requests, 1);
    }
  }
});

test('Groq receives the corrected photo and only validated shapes get localized guidance', async () => {
  const observation = valid();
  const report = await s.analyzePalm(await fixture(), { hand: 'right', lang: 'hi' }, {
    config: groqConfig,
    narrationKey: '',
    inspectPhoto: async () => ({ rotation: 90 }),
    fetch: async (url, init) => {
      assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions');
      assert.equal(init.headers.Authorization, 'Bearer groq-fixture');
      assert.equal(init.redirect, 'error');
      const body = JSON.parse(init.body);
      assert.equal(body.model, groqConfig.model);
      assert.match(body.messages[0].content, /Judge each palm crease independently/);
      assert.equal(body.response_format.json_schema.strict, true);
      assert.deepEqual(body.response_format.json_schema.schema, s.PALM_TRACE_SCHEMA);
      const image = body.messages[1].content[1].image_url.url;
      assert.match(image, /^data:image\/jpeg;base64,/);
      const meta = await sharp(Buffer.from(image.split(',')[1], 'base64')).metadata();
      assert.equal(meta.format, 'jpeg');
      assert.equal(meta.exif, undefined);
      assert.equal(meta.width, 600);
      assert.equal(meta.height, 500);
      return Response.json({ choices: [{ finish_reason: 'stop', message: {
        content: JSON.stringify(observation), reasoning: 'private reasoning',
      } }] });
    },
  });
  observation.heart.pattern = 'other';
  assert.deepEqual(report, { ...s.buildReport(observation, 'hi', 'right'), photoRotation: 90, orientationDetected: true });
  assert.equal(report.status, 'complete');
  assert.match(report.lines.find((line) => line.id === 'head').guidance, /इस हफ़्ते/);
  assert.equal(report.lines.find((line) => line.id === 'fate').guidance, null);
});

test('Gemini chooses approved everyday Hindi without receiving the photo or account details', async () => {
  const { narrateHindiReport } = require('./palmHindiNarration');
  const report = s.buildReport(valid(), 'hi', 'right');
  const edited = await narrateHindiReport(report, { key: 'narration-fixture', request: async (url, options) => {
    assert.match(url, /gemini-3\.5-flash-lite:generateContent$/);
    const body = JSON.parse(options.body);
    const parts = body.contents[0].parts;
    assert.equal(parts.length, 1);
    const choices = JSON.parse(parts[0].text);
    assert.deepEqual(Object.keys(choices), ['heart', 'head', 'life']);
    assert.equal(choices.head.pattern, 'straight');
    assert.deepEqual(Object.keys(choices.head), ['pattern', 'a', 'b']);
    assert.doesNotMatch(options.body, /data:image|inlineData|right|userId/);
    return Response.json({ candidates: [{ finishReason: 'STOP', content: {
      parts: [{ text: '{"heart":"a","head":"b","life":"a"}' }],
    } }] });
  } });
  assert.notEqual(edited.lines[1].readingText, report.lines[1].readingText);
  assert.match(edited.lines[1].readingText, /^आपकी सोच की रेखा/);
  assert.equal(edited.lines[1].interpretation, report.lines[1].interpretation);
  assert.deepEqual(edited.lines[3], report.lines[3]);
});

test('Hindi copy stays readable when Gemini is unavailable or returns unapproved content', async () => {
  const { narrateHindiReport } = require('./palmHindiNarration');
  const report = s.buildReport(valid(), 'hi', 'right');
  for (const response of [
    new Response(null, { status: 429 }),
    Response.json({ candidates: [{ finishReason: 'STOP', content: {
      parts: [{ text: '{"heart":"a","head":"prediction","life":"a"}' }],
    } }] }),
  ]) {
    assert.strictEqual(await narrateHindiReport(report, { key: 'fixture', request: async () => response }), report);
  }
  assert.match(report.lines[1].readingText, /हथेली के बीच वाली रेखा/);
  assert.equal(report.lines[3].interpretation, null);
});

test('a drawn highlight needs image contrast along both segments', async () => {
  const { verifyPalmTraces } = require('./palmEvidence');
  const line = (y) => ({
    visibility: 'clear', trace: { a: { x: 150, y }, b: { x: 500, y }, c: { x: 850, y } },
  });
  const image = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><rect width="500" height="500" fill="#ccc"/><path d="M40 250 H460" stroke="#444" stroke-width="3"/></svg>')).png().toBuffer();
  const traces = await verifyPalmTraces(image, { head: line(500), heart: line(290), life: line(-1) });
  assert.deepEqual(Object.keys(traces), ['head']);
  assert.deepEqual(traces.head[1], { x: 0.5, y: 0.5 });
});

test('local detector can request a retake without contacting Groq', async () => {
  for (const [geometry, issue] of [[{ found: false }, 'none'], [{ multiple: true }, 'multiple_hands']]) {
    const report = await s.analyzePalm(await fixture(), { lang: 'hi' }, {
      config: groqConfig,
      inspectPhoto: async () => geometry,
      fetch: async () => assert.fail('Rejected photos must not leave the server'),
    });
    assert.equal(report.status, 'retake');
    assert.equal(report.issue, issue);
    assert.deepEqual(report.lines, []);
  }
});

test('Groq can deliver a partial reading when alignment misses a textured photo', async () => {
  const img = await sharp({
    create: { width: 500, height: 600, channels: 3, background: '#ddd' },
  }).composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="500" height="600"><circle cx="250" cy="300" r="150" fill="#8c4935"/></svg>') }]).jpeg().toBuffer();
  const unclear = { visibility: 'unclear', pattern: 'unclear' };
  const observation = { ...valid(), heart: unclear, life: unclear, fate: unclear };
  const read = (raw) => s.analyzePalm(img, { lang: 'hi' }, {
    config: groqConfig, narrationKey: '', inspectPhoto: async () => ({ found: false }),
    fetch: async () => Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(raw) } }] }),
  });
  const report = await read(observation);
  assert.equal(report.status, 'complete');
  assert.equal(report.orientationDetected, false);
  assert.deepEqual(report.lines.filter((line) => !!line.interpretation).map((line) => line.id), ['head']);
  assert.equal((await read({ ...observation, issue: 'not_palm' })).status, 'retake');
  assert.equal((await read({ ...observation, head: { visibility: 'clear', pattern: 'other' } })).status, 'retake');
});

test('Groq rate limits, refusals and invalid outputs fail without a second upload', async () => {
  const image = await fixture();
  for (const [response, code] of [
    [new Response(null, { status: 429 }), 'PALM_BUSY'],
    [Response.json({ choices: [{ finish_reason: 'content_filter' }] }), 'PALM_REFUSED'],
    [Response.json({ choices: [{ finish_reason: 'length' }] }), 'PALM_INVALID_RESPONSE'],
    [Response.json({ choices: [{ finish_reason: 'stop', message: { content: '{}' } }] }), 'PALM_INVALID_RESPONSE'],
  ]) {
    let attempts = 0;
    await assert.rejects(s.analyzePalm(image, {}, { config: groqConfig, inspectPhoto: async () => null, fetch: async () => {
      attempts++;
      return response;
    } }), { code });
    assert.equal(attempts, 1);
  }
});

test('Groq availability requires its dedicated key and enabled vision model', async () => {
  const keys = ['PALM_AI_PROVIDER', 'PALM_READING_ENABLED', 'PALM_GROQ_API_KEY', 'GROQ_API_KEY'];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    process.env.PALM_AI_PROVIDER = 'groq';
    process.env.PALM_READING_ENABLED = 'true';
    process.env.GROQ_API_KEY = 'shared-fixture';
    delete process.env.PALM_GROQ_API_KEY;
    assert.equal((await s.checkAvailability()).available, false);
    process.env.PALM_GROQ_API_KEY = 'vision-disabled-fixture';
    const check = async (url, init) => {
      assert.equal(url, 'https://api.groq.com/openai/v1/models');
      assert.equal(init.body, undefined);
      return Response.json({ data: [{ id: groqConfig.model, active: init.headers.Authorization === 'Bearer vision-enabled-fixture' }] });
    };
    assert.equal((await s.checkAvailability(check)).available, false);
    process.env.PALM_GROQ_API_KEY = 'vision-enabled-fixture';
    const status = await s.checkAvailability(check);
    assert.equal(status.available, true);
    assert.equal(status.provider, 'groq');
    assert.equal(status.consentVersion, 'palm-groq-v1');
    assert.ok(!JSON.stringify(status).includes('fixture'));
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

const richReport = () => ({
  is_valid_palm: true, needs_second_photo: false, detected_hand: 'left',
  observations: [{id:'middle',description:'बीच की रेखा किनारे की ओर हल्की झुकती है।'},{id:'upper',description:'ऊपरी रेखा के सिरे पर दो शाखाएँ हैं।'}],
  header: { basis_id:'middle', second_basis_id:'upper', title: 'आपका अपना रास्ता', badges: ['समझदार'], personality_overview: 'आप नई बातों को परखते हैं।' },
  short_summary: { nature: 'आप सोचकर बोलते हैं।', career_money: 'सीखना आपके काम आता है।',
    relationships_family: 'आप अपनों का साथ देते हैं।', health_energy: 'आपको एकांत भाता है।' },
  detailed_predictions: ['career_job', 'wealth_assets', 'marriage_love', 'travel_opportunities', 'health']
    .map((id, index) => ({ id, basis_id:index%2?'upper':'middle', score: 70 + index, prediction: ['कौशल निखर सकता है।', 'बचत बढ़ सकती है।', 'भरोसा गहरा हो सकता है।', 'सफर का अवसर आ सकता है।', 'संगीत से सुकून मिल सकता है।'][index] })),
  guidance: ['काम की शर्तें समझें।', 'अपनों की बात सुनें।', 'पसंद के संगीत को समय दें।'],
});

test('Gemini uses the supplied system prompt, JSON and temperature, and maps the report from the aligned photo', async () => {
  const { SYSTEM_PROMPT, REPORT_SCHEMA } = require('./palmGeminiReport');
  const image = await fixture();
  const keysUsed = new Set();
  for (const lang of ['en', 'hi']) {
    let requests = 0;
    const report = await s.analyzePalm(image, { hand: 'left', lang }, {
      config: geminiConfig, narrationKey: '', inspectPhoto: async () => ({ rotation: 90 }), fetch: async (url, init) => {
      requests++;
      assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
      assert.equal(init.redirect, 'error');
      keysUsed.add(init.headers['x-goog-api-key']);
      const body = JSON.parse(init.body);
      assert.equal(body.generationConfig.responseMimeType, 'application/json');
      assert.equal(body.generationConfig.temperature, 0.7);
      assert.deepEqual(body.systemInstruction.parts, [{ text: SYSTEM_PROMPT }]);
      assert.deepEqual(body.generationConfig.responseJsonSchema, REPORT_SCHEMA);
      const part = body.contents[0].parts[1].inlineData;
      assert.equal(part.mimeType, 'image/jpeg');
      const meta = await sharp(Buffer.from(part.data, 'base64')).metadata();
      assert.equal(meta.exif, undefined);
      assert.equal(meta.width, 600);
      assert.equal(meta.height, 500);
      assert.equal(body.tools, undefined);
      return geminiResponse(richReport());
    } });
    assert.equal(requests, 1);
    assert.equal(report.status, 'complete');
    assert.equal(report.lang, 'hi');
    assert.equal(report.hand, 'left');
    assert.equal(report.photoRotation, 90);
    assert.equal(report.is_valid_palm, true);
    assert.equal(report.overview, richReport().header.personality_overview);
    assert.deepEqual(report.life_aspects.map(({ score }) => score), [70, 71, 72, 73, 74]);
    assert.deepEqual(report.lines, []);
    assert.ok(!JSON.stringify(report).includes('internal material'));
  }
  assert.deepEqual(keysUsed, new Set(geminiConfig.keys));
});

test('Gemini asks for a second angle, submits both photos, and stops if neither is readable', async () => {
  const image = await fixture();
  const retake = { is_valid_palm: true, needs_second_photo: true, retake_tip: 'उजाले में हथेली सीधी रखें।' };
  for (const paired of [false, true]) {
    const report = await s.analyzePalm(image, { hand: 'right', firstPhoto: paired ? image : undefined }, {
      config: geminiConfig, inspectPhoto: async () => null,
      fetch: async (_, init) => {
        assert.equal(JSON.parse(init.body).contents[0].parts.filter(p => p.inlineData).length, paired ? 2 : 1);
        return geminiResponse(retake);
      },
    });
    assert.equal(report.status, 'retake');
    assert.equal(report.needs_second_photo, !paired);
    assert.equal(report.header, undefined);
    assert.equal(report.message, retake.retake_tip);
  }
});

test('missing or unrelated photo evidence and out-of-range scores cannot become a complete report', () => {
  const { sanitizeReport } = require('./palmGeminiReport');
  for (const mutate of [r => r.observations.pop(), r => r.header.basis_id='invented', r => r.detailed_predictions[0].basis_id='unknown', r => r.detailed_predictions[0].score = 101]) {
    const report = richReport(); mutate(report); assert.equal(sanitizeReport(report), null);
  }
});

test('Gemini converts an invalid palm into a retry with the provider message', async () => {
  const error_message = 'कृपया रोशनी में खुली हथेली की दूसरी फोटो लें।';
  const report = await s.analyzePalm(await fixture(), { hand: 'right', lang: 'hi' }, {
    config: geminiConfig, inspectPhoto: async () => null,
    fetch: async () => geminiResponse({ is_valid_palm: false, error_message, hand_summary: richReport().hand_summary }),
  });
  assert.equal(report.status, 'retake');
  assert.equal(report.is_valid_palm, false);
  assert.equal(report.error_message, error_message);
  assert.equal(report.message, error_message);
  assert.equal(report.hand_summary, undefined);
  assert.deepEqual(report.lines, []);
});

test('Gemini rate limits, blocked candidates and truncation return errors without duplicate uploads', async () => {
  const image = await fixture();
  for (const [status, body, code] of [
    [429, {}, 'PALM_BUSY'],
    [200, { promptFeedback: { blockReason: 'SAFETY' } }, 'PALM_REFUSED'],
    [200, { candidates: [{ finishReason: 'MAX_TOKENS' }] }, 'PALM_INVALID_RESPONSE'],
  ]) {
    let calls = 0;
    await assert.rejects(s.analyzePalm(image, {}, { config: geminiConfig, inspectPhoto: async () => null, fetch: async () => {
      calls++; return { ok: status === 200, status, json: async () => body };
    } }), { code });
    assert.equal(calls, 1);
  }
});

test('Gemini personal uploads require explicit paid configuration and opt-in for shared keys', () => {
  const names = ['PALM_AI_PROVIDER', 'PALM_GEMINI_API_KEY', 'PALM_GEMINI_API_KEYS', 'PALM_GEMINI_PAID_PROJECT', 'PALM_GEMINI_REUSE_KEYS', 'GEMINI_API_KEY'];
  const saved = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    process.env.PALM_AI_PROVIDER = 'gemini'; process.env.GEMINI_API_KEY = 'shared-fixture';
    delete process.env.PALM_GEMINI_API_KEY; delete process.env.PALM_GEMINI_API_KEYS;
    delete process.env.PALM_GEMINI_PAID_PROJECT; delete process.env.PALM_GEMINI_REUSE_KEYS;
    assert.equal(s.availability().available, false);
    assert.equal(s.availability().consentVersion, 'palm-gemini-v1');
    process.env.PALM_GEMINI_PAID_PROJECT = 'true';
    assert.equal(s.availability().available, false);
    process.env.PALM_GEMINI_REUSE_KEYS = 'true';
    assert.equal(s.availability().available, true);
    assert.ok(!JSON.stringify(s.availability()).includes('shared-fixture'));
  } finally {
    for (const [name, value] of Object.entries(saved)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
  }
});
