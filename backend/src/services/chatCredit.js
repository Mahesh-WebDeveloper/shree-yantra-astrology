const mongoose = require('mongoose');

// Set a new snapshot ID whenever reconciling/top-up. Prices must be the
// effective INR rates for this paid chat model; never assume a USD exchange rate.
const ledger = mongoose.model('ChatCreditEstimate', new mongoose.Schema({
  _id: String, spentInr: Number, calls: Number,
}));
function config() {
  const { CHAT_CREDIT_SNAPSHOT_ID: id, CHAT_CREDIT_OPENING_INR: opening,
    CHAT_INPUT_INR_PER_MILLION: input, CHAT_OUTPUT_INR_PER_MILLION: output,
    CHAT_CREDIT_MODEL: model } = process.env;
  if (!id || !model || [opening,input,output].some(v => !v?.trim() || !Number.isFinite(Number(v)) || Number(v) < 0)) return null;
  return { id, model, opening: Number(opening), input: Number(input), output: Number(output) };
}

function recordUsage(model, usage) {
  const c = config();
  if (!c || c.model !== model) return;
  const spentInr = ((usage.promptTokenCount || 0) * c.input +
    ((usage.candidatesTokenCount || 0) + (usage.thoughtsTokenCount || 0)) * c.output) / 1e6;
  ledger.updateOne({ _id: c.id }, { $inc: { spentInr, calls: 1 } }, { upsert: true })
    .catch(() => console.warn('Paid chat usage estimate write failed'));
}

async function snapshot() {
  const c = config();
  if (!c) return null;
  const doc = await ledger.findById(c.id).lean();
  return { estimatedInr: Math.max(0, c.opening - (doc?.spentInr || 0)), model: c.model };
}
module.exports = { recordUsage, snapshot };
