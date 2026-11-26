// Read-only local/live library audit. Prints counts and content coverage, never DB URIs or secrets.
require('../config/env');
const mongoose = require('mongoose');
const Book = require('../models/Book');
const VedaText = require('../models/VedaText');
const GitaChapter = require('../models/GitaChapter');
const RamayanSarga = require('../models/RamayanSarga');
const Ramcharitmanas = require('../models/Ramcharitmanas');
const RigVeda = require('../models/RigVeda');
const MediaItem = require('../models/MediaItem');
const env = require('../config/env');

async function run() {
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 8000 });
  const media = await MediaItem.find({}, { title: 1, category: 1, subCategory: 1, sourceType: 1, audioUrl: 1, published: 1, licenseName: 1 }).lean();
  const books = await Book.find({}, { title: 1, category: 1, published: 1, chapters: 1 }).lean();
  const [vedaGroups, gita, ramayan, manas, rig, vedaCount, vedaChalisa] = await Promise.all([
    VedaText.aggregate([{ $group: { _id: '$veda', sections: { $sum: 1 }, verses: { $sum: '$verseCount' } } }, { $sort: { _id: 1 } }]),
    GitaChapter.find({}, { chapter: 1, verses: 1 }).lean(),
    RamayanSarga.find({}, { kandaOrder: 1, shlokas: 1 }).lean(),
    Ramcharitmanas.find({}, { kandaOrder: 1, verses: 1, verseCount: 1 }).lean(),
    RigVeda.find({}, { mantras: 1 }).lean(),
    VedaText.countDocuments(),
    VedaText.find({ veda: 'hanuman-chalisa' }, { veda: 1, book: 1, section: 1, verseCount: 1, verses: 1 }).lean(),
  ]);
  const countNested = (docs, field) => docs.reduce((n, d) => n + (d[field] || []).length, 0);
  const mediaGroups = [...new Set(media.map((m) => m.category))].sort().map((category) => ({ category, total: media.filter((m) => m.category === category).length, published: media.filter((m) => m.category === category && m.published).length }));
  const report = {
    database: mongoose.connection.name,
    cmsBooks: { total: books.length, published: books.filter((b) => b.published).length, records: books.map((b) => ({ title: b.title, category: b.category, published: b.published, chapters: (b.chapters || []).length, chapterChars: (b.chapters || []).reduce((n, c) => n + (c.content || '').length, 0) })) },
    hanumanChalisa: { sections: vedaChalisa.length, verses: vedaChalisa.reduce((n, d) => n + (d.verses || []).length, 0), declaredVerses: vedaChalisa.reduce((n, d) => n + (d.verseCount || 0), 0), sampleVerses: vedaChalisa[0]?.verses?.length ? [vedaChalisa[0].verses[0], vedaChalisa[0].verses.at(-1)].map((v) => ({ verse: v.verse, hasHindi: !!v.hindi, hasEnglish: !!v.english, hasSanskrit: !!v.sanskrit })) : [] },
    scriptures: { gitaChapters: gita.length, gitaVerses: countNested(gita, 'verses'), ramayanSargas: ramayan.length, ramayanVerses: countNested(ramayan, 'shlokas'), ramcharitmanasKandas: manas.length, ramcharitmanasVerses: countNested(manas, 'verses'), rigvedaSuktas: rig.length, rigvedaMantras: countNested(rig, 'mantras'), vedaTextSections: vedaCount, vedaGroups },
    media: { total: media.length, published: media.filter((m) => m.published).length, byCategory: mediaGroups, hanuman: media.filter((m) => /hanuman|chalisa/i.test(`${m.title} ${m.subCategory} ${m.audioUrl}`)).map((m) => ({ title: m.title, category: m.category, subCategory: m.subCategory, sourceType: m.sourceType, audioUrl: m.audioUrl, published: m.published, licenseName: m.licenseName })) },
  };
  console.log(JSON.stringify(report, null, 2));
  await mongoose.disconnect();
}
run().catch(async (error) => { console.error(`Audit failed (${error.name || 'Error'}): ${error.code || 'no-code'}`); await mongoose.disconnect().catch(() => {}); process.exitCode = 1; });
