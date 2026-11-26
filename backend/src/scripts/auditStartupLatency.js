// Read-only aggregate statistics: never print user data, prompts, or credentials.
const mongoose = require('mongoose');
const env = require('../config/env');
const Metrics = require('../models/ApiRequestMetric');
const Logs = require('../models/ObservabilityLog');
async function main() {
  await mongoose.connect(env.mongoUri);
  const since = new Date(Date.now() - 7 * 86400000);
  const endpoints = await Metrics.aggregate([
    { $match: { createdAt: { $gte: since }, route: /daily-prediction|auth\/me|panchang|app-config|screens/ } },
    { $group: { _id: { route: '$route', status: '$status_code' }, count: { $sum: 1 }, avgMs: { $avg: '$duration_ms' }, maxMs: { $max: '$duration_ms' }, over7s: { $sum: { $cond: [{ $gt: ['$duration_ms', 7000] }, 1, 0] } } } },
    { $sort: { maxMs: -1 } }, { $limit: 20 },
  ]);
  const upstream = await Logs.aggregate([
    { $match: { timestamp: { $gte: since }, event_name: /external/ } },
    { $group: { _id: { event: '$event_name', service: '$metadata.external_service', status: '$status_code' }, count: { $sum: 1 }, avgMs: { $avg: '$duration_ms' }, maxMs: { $max: '$duration_ms' } } },
    { $sort: { count: -1 } }, { $limit: 20 },
  ]);
  console.log(JSON.stringify({ since, endpoints, upstream }, null, 2));
}
main().catch(e => { console.error(e.name); process.exitCode = 1; }).finally(() => mongoose.disconnect());
