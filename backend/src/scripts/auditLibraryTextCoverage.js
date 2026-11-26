// Read-only field coverage for scripture text stored in the local MongoDB.
require('../config/env');
const mongoose = require('mongoose');
const env = require('../config/env');
const VedaText = require('../models/VedaText');
const GitaChapter = require('../models/GitaChapter');
const RamayanSarga = require('../models/RamayanSarga');
const Ramcharitmanas = require('../models/Ramcharitmanas');
const RigVeda = require('../models/RigVeda');
const Book = require('../models/Book');
const MediaItem = require('../models/MediaItem');

function summarize(label, verses, fields) {
  const row = { label, entries: verses.length };
  for (const field of fields) row[field] = verses.filter((v) => String(v[field] || '').trim()).length;
  return row;
}

async function run() {
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 8000 });
  const rows = [];
  const vedaDocs = await VedaText.find({}, { veda: 1, verses: 1, story: 1 }).lean();
  for (const veda of [...new Set(vedaDocs.map((d) => d.veda))].sort()) {
    rows.push(summarize(veda, vedaDocs.filter((d) => d.veda === veda).flatMap((d) => d.verses || []), ['sanskrit', 'transliteration', 'english', 'hindi']));
  }
  const [gita, ramayan, manas, rigveda, bookCount, media] = await Promise.all([
    GitaChapter.find({}, { verses: 1 }).lean(), RamayanSarga.find({}, { shlokas: 1 }).lean(),
    Ramcharitmanas.find({}, { verses: 1 }).lean(), RigVeda.find({}, { mantras: 1 }).lean(),
    Book.countDocuments(), MediaItem.find({}, { published: 1, category: 1, sourceType: 1, audioUrl: 1 }).lean(),
  ]);
  rows.push(summarize('gita', gita.flatMap((d) => d.verses || []), ['sanskrit', 'transliteration', 'wordMeanings', 'hindi', 'english']));
  rows.push(summarize('ramayan', ramayan.flatMap((d) => d.shlokas || []), ['sanskrit', 'transliteration', 'wordMeanings', 'hindi', 'english']));
  rows.push(summarize('ramcharitmanas', manas.flatMap((d) => d.verses || []), ['text']));
  rows.push(summarize('rigveda', rigveda.flatMap((d) => d.mantras || []), ['sanskrit', 'transliteration', 'english', 'hindi']));
  console.log(JSON.stringify({ bookCmsRecords: bookCount, media: {
    total: media.length, published: media.filter((m) => m.published).length,
    localAudioUrls: media.filter((m) => (m.audioUrl || '').startsWith('/uploads/')).length,
    byCategory: [...new Set(media.map((m) => m.category))].sort().map((category) => ({ category, count: media.filter((m) => m.category === category).length })),
  }, textCoverage: rows }, null, 2));
  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error(`Coverage audit failed (${error.name || 'Error'}): ${error.code || 'no-code'}`);
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});
