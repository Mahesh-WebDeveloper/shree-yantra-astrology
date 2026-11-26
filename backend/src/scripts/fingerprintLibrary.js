// Read-only content fingerprint for comparing local and deployed library collections.
require('../config/env');
const crypto = require('crypto');
const mongoose = require('mongoose');
const env = require('../config/env');

const COLLECTIONS = [
  'books', 'mediaitems', 'vedatexts', 'gitachapters', 'ramayansargas',
  'ramcharitmanas', 'rigvedas', 'screencontents',
];

function normalize(value) {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value)
      .filter((key) => !['_id', '__v', 'createdAt', 'updatedAt'].includes(key))
      .sort()
      .map((key) => [key, normalize(value[key])]));
  }
  return value;
}

async function run() {
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 8000 });
  const report = {};
  for (const name of COLLECTIONS) {
    const docs = await mongoose.connection.collection(name).find({}).toArray();
    const fingerprints = docs.map((doc) => crypto.createHash('sha256')
      .update(JSON.stringify(normalize(doc))).digest('hex')).sort();
    report[name] = {
      count: docs.length,
      sha256: crypto.createHash('sha256').update(fingerprints.join('\n')).digest('hex'),
    };
  }
  console.log(JSON.stringify(report));
  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error(`Fingerprint failed (${error.name || 'Error'}): ${error.code || 'no-code'}`);
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});
