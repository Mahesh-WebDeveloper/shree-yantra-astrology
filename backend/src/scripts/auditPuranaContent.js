// Read-only coverage check for all mobile Purana reader IDs.
require('../config/env');
const mongoose = require('mongoose');
const env = require('../config/env');
const VedaText = require('../models/VedaText');

async function run() {
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 8000 });
  const rows = await VedaText.aggregate([
    { $match: { veda: /^puran-/ } },
    { $group: {
      _id: '$veda', sections: { $sum: 1 }, verses: { $sum: '$verseCount' },
      emptySections: { $sum: { $cond: [{ $gt: ['$verseCount', 0] }, 0, 1] } },
    } },
    { $sort: { _id: 1 } },
  ]);
  console.log(JSON.stringify({ puranaCount: rows.length, records: rows }));
  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error(`Purana audit failed (${error.name || 'Error'}): ${error.code || 'no-code'}`);
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});
