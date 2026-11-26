// Only a generated blank image is used. --gemini probes each configured key
// individually without enabling real uploads or printing credentials/bodies.
const sharp = require('sharp');
const env = require('../config/env');
const { analyzePalm, availability } = require('../services/palmReading.service');

async function main() {
  const image = await sharp({ create: { width: 500, height: 600, channels: 3, background: '#bfbfbf' } }).png().toBuffer();
  const gemini = process.argv.includes('--gemini');
  const model = process.env.PALM_GEMINI_MODEL || env.ai.geminiModel;
  const configs = gemini ? env.ai.geminiKeys.map((key) => ({ provider: 'gemini', enabled: true, model, keys: [key] })) : [undefined];
  if (!configs.length) throw new Error('No configured Gemini keys');
  await Promise.all(configs.map(async (config, index) => {
    let http;
    try {
      const result = await analyzePalm(image, { lang: 'en', hand: 'right' }, {
        config, timeoutMs: 20000, fetch: async (...args) => {
          const response = await fetch(...args);
          http = response.status;
          return response;
        },
      });
      console.log(JSON.stringify({ provider: config?.provider || availability().provider, keyIndex: index + 1, http, status: result.status, issue: result.issue }));
      if (result.status !== 'retake' || result.lines.length) process.exitCode = 1;
    } catch (error) {
      console.log(JSON.stringify({ provider: config?.provider || availability().provider, keyIndex: index + 1, http, code: error.code || 'PROBE_ERROR' }));
      process.exitCode = 1;
    }
  }));
}
main().catch(() => { console.error('Palm probe could not start.'); process.exitCode = 1; });
