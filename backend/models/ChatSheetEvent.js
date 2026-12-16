const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  sessionId: { type: String, required: true, index: true },
  question: { type: String, required: true, maxlength: 500 },
  answer: { type: String, required: true, maxlength: 40000 },
  mode: String,
  notice: String,
  catalogContext: mongoose.Schema.Types.Mixed,
  sources: [String],
  status: { type: String, enum: ['queued','synced','failed'], default: 'queued', index: true },
  attempts: { type: Number, default: 0 },
  nextAttemptAt: Date,
  syncedAt: Date,
  error: { type: String, default: '' },
}, { timestamps: true });
schema.index({ status: 1, nextAttemptAt: 1, createdAt: 1 });
module.exports = mongoose.model('ChatSheetEvent', schema);
