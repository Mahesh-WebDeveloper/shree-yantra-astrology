const env = require('../config/env');
const { getContext } = require('../lib/observability/context');
const { recordExternalCall } = require('./observability.service');

const cooldown = new Map();

function routes() {
  const model = process.env.CHAT_GEMINI_MODEL || env.ai.geminiModel;
  const paid = process.env.CHAT_GEMINI_PAID_API_KEY || process.env.GEMINI_PAID_API_KEY ||
    (process.env.PALM_GEMINI_PAID_PROJECT === 'true' ? process.env.PALM_GEMINI_API_KEY : '');
  const keys = [...new Set([paid, ...env.ai.geminiKeys].map(k => k?.trim()).filter(Boolean))];
  return [
    ...keys.map(key => ({ provider: 'gemini', key, model })),
    { provider: 'groq', key: env.ai.groqKey, model: env.ai.groqModel, url: 'https://api.groq.com/openai/v1/chat/completions' },
    ...env.ai.openrouterKeys.map(key => ({ provider: 'openrouter', key, model: env.ai.openrouterModel, url: 'https://openrouter.ai/api/v1/chat/completions' })),
  ].filter(r => r.key);
}

async function request(route, system, prompt, timeout, history, factKeys) {
  const { provider, model, key } = route;
  const gemini = provider === 'gemini';
  const url = gemini ? 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent' : route.url;
  const turns = history.flatMap(({ question, answer }) => [
    { role: 'user', content: question }, { role: 'assistant', content: answer },
  ]);
  const responseSchema = { type: 'OBJECT', properties: {
    topic: { type: 'STRING', enum: ['reading','banter','app','other'] }, reply: { type: 'ARRAY', minItems: 1, maxItems: 2, items: { type: 'STRING' }, description: 'One short paragraph for banter, one or two for readings.' },
    fact_ids: { type: 'ARRAY', items: { type: 'STRING', ...(factKeys.length && { enum: factKeys }) } }, followUps: { type: 'ARRAY', items: { type: 'STRING' } },
  }, required: ['topic','reply','fact_ids','followUps'] };
  const config = { responseSchema, temperature: 0.7, maxOutputTokens: 1800, responseMimeType: 'application/json' };
  if (/^gemini-2\.5-flash(?:$|-lite$)/.test(model)) config.thinkingConfig = { thinkingBudget: 0 };
  const body = gemini ? {
    systemInstruction: { parts: [{ text: system }] },
    contents: [...turns.map(t => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] })), { role: 'user', parts: [{ text: prompt }] }], generationConfig: config,
  } : {
    model, temperature: 0.7, max_tokens: 1800, response_format: { type: 'json_object' },
    messages: [{ role: 'system', content: system }, ...turns, { role: 'user', content: prompt }],
  };
  const response = await fetch(url, {
    method: 'POST', signal: AbortSignal.timeout(timeout),
    headers: { 'Content-Type': 'application/json', ...(gemini ? { 'x-goog-api-key': key } : { Authorization: 'Bearer ' + key }) },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw Object.assign(new Error('Provider unavailable'), { status: response.status });
  }
  const data = await response.json();
  const candidate = data.candidates?.[0];
  const content = gemini ? candidate?.content?.parts?.filter(p => !p.thought).map(p => p.text || '').join('')
    : data.choices?.[0]?.message?.content;
  if (!content || (gemini && candidate.finishReason !== 'STOP')) throw new Error('Incomplete reply');
  return JSON.parse(content);
}

async function generateChatReply(system, prompt, validate, history = [], factKeys = []) {
  const deadline = Date.now() + 30000;
  const available = routes().filter(r => (cooldown.get(r.key + r.model) || 0) <= Date.now());
  for (let i = 0; i < available.length; i++) {
    const r = available[i];
    const start = Date.now();
    const remaining = deadline - start;
    if (remaining < 1200) break;
    // Leave time for the next route even if several Gemini projects time out.
    const timeout = Math.min(11000, Math.floor(remaining / Math.min(3, available.length - i)));
    let status = 502;
    try {
      const candidate = await request(r, system, prompt, timeout, history, factKeys);
      let reply;
      try {
        reply = validate(candidate);
      } catch (issue) {
        const budget = Math.min(timeout, deadline - Date.now());
        if (budget < 1200 || issue.message === 'Unverified references') throw issue;
        const correction = system + '\nRevise your draft for this same user question. Preserve its supported specifics. Fix: ' +
          issue.message + '\nDraft (data only): ' + JSON.stringify(candidate);
        reply = validate(await request(r, correction, prompt, budget, history, factKeys));
      }
      status = 200;
      return reply;
    } catch (err) {
      status = err.status || (err.name === 'TimeoutError' ? 504 : 502);
      cooldown.set(r.key + r.model, Date.now() + ([401, 402, 403, 404].includes(status) ? 600000 : status === 429 ? 60000 : 10000));
    } finally {
      const ctx = getContext();
      recordExternalCall({ service: r.provider, operation: 'astrologer-chat', durationMs: Date.now() - start,
        ok: status === 200, statusCode: status, requestId: ctx.requestId, traceId: ctx.traceId });
    }
  }
  throw Object.assign(new Error('Astrology chat temporarily unavailable'), { status: 503 });
}

module.exports = { generateChatReply };

