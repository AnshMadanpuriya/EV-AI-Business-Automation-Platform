const crypto = require('node:crypto');
const OperationLock = require('../models/OperationLock');
async function acquireOperationLock(key, durationMs = 60000) {
  const owner = crypto.randomUUID();
  try {
    await OperationLock.findOneAndUpdate(
      { key, expiresAt: { $lte: new Date() } },
      { $set: { owner, expiresAt: new Date(Date.now() + durationMs) } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );
    return { key, owner };
  } catch (error) { if (error.code === 11000) return null; throw error; }
}
const releaseOperationLock = lease => OperationLock.deleteOne({ key: lease.key, owner: lease.owner });
module.exports = { acquireOperationLock, releaseOperationLock };
