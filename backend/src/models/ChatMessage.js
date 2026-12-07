// Astrologer chat history — ek document = ek turn (user ka sawaal + poora jawab).
// DB me poori history rehti hai. Mobile app isse cursor ke through batches me padhti hai.
const mongoose = require('mongoose');

const chatMessageSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    conversationId: { type: String, default: null },
    question: { type: String, required: true },
    // poora AiAstrologerResponse (answer, sections, remedies, basis, followUps…) jaisa ka taisa
    response: { type: mongoose.Schema.Types.Mixed },
    error: { type: String }, // AI jawab fail — admin tracking ke liye
    lang: { type: String, default: 'en' },
  },
  { timestamps: true }
);

// newest-first per user (history + "before" cursor pagination)
chatMessageSchema.index({ user: 1, createdAt: -1 });

chatMessageSchema.index({ user: 1, _id: -1 });
chatMessageSchema.index({ user: 1, conversationId: 1, _id: -1 });

module.exports = mongoose.model('ChatMessage', chatMessageSchema);
