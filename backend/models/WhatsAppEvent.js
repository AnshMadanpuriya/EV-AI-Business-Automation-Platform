const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  dealershipId: { type: String, required: true },
  providerMessageId: { type: String, required: true },
  state: { type: String, enum: ['processing','recorded','replied','unknown','failed'], default: 'processing' },
  replyId: String
}, { timestamps: true });
schema.index({ dealershipId: 1, providerMessageId: 1 }, { unique: true });
module.exports = mongoose.model('WhatsAppEvent', schema);
