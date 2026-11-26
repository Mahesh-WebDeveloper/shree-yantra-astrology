// Operational probe: deliberately prints no keys, tokens or user records.
require('../config/env');
const { availability } = require('../services/palmReading.service');
const status = availability();
const dedicatedGeminiKeys = [process.env.PALM_GEMINI_API_KEY, ...String(process.env.PALM_GEMINI_API_KEYS || '').split(',')]
  .map((key) => (key || '').trim()).filter(Boolean);
const models = {
  gemini: (process.env.PALM_GEMINI_MODEL || process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
  groq: 'qwen/qwen3.8-27b',
  openai: process.env.PALM_OPENAI_MODEL || 'gpt-6.1-terra',
};
console.log(JSON.stringify({
  ...status,
  model: models[status.provider],
  ...(status.provider === 'gemini' && {
    dedicatedGeminiKeys: new Set(dedicatedGeminiKeys).size,
    reusesSharedGeminiKeys: !dedicatedGeminiKeys.length && process.env.PALM_GEMINI_REUSE_KEYS === 'true',
    paidGeminiConfirmed: process.env.PALM_GEMINI_PAID_PROJECT === 'true',
  }),
}));
