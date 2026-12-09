const mongoose = require('mongoose');
const operationLockSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  owner: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});
module.exports = mongoose.model('OperationLock', operationLockSchema);
