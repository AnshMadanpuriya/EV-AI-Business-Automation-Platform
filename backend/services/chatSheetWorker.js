const crypto = require('node:crypto');
const mongoose = require('mongoose');
const ChatSheetEvent = require('../models/ChatSheetEvent');
const { configured } = require('./bookingSheet');
const { writeMessages } = require('./chatSheet');
const { acquireOperationLock, releaseOperationLock } = require('./operationLock');
let busy = false;
async function tick({ write = writeMessages } = {}) {
  if (busy || !configured() || mongoose.connection.readyState !== 1) return;
  busy = true;
  let lease;
  try {
    lease = await acquireOperationLock('chat-sheet-worker',120000);
    if (!lease) return;
    const events = await ChatSheetEvent.find({status:{$in:['queued','failed']},$or:[{nextAttemptAt:{$exists:false}},{nextAttemptAt:{$lte:new Date()}}]}).sort({createdAt:1}).limit(10);
    if (!events.length) return;
    try {
      await write(events);
      await ChatSheetEvent.updateMany({_id:{$in:events.map(event=>event._id)}},{$set:{status:'synced',syncedAt:new Date(),error:''},$unset:{nextAttemptAt:''}});
    } catch (error) {
      for (const event of events) {
        const attempts=event.attempts+1;
        await ChatSheetEvent.updateOne({_id:event._id},{$set:{status:'failed',attempts,error:error.response?.status?`Google HTTP ${error.response.status}`:'Message sync failed; check sheet access and server configuration.',nextAttemptAt:new Date(Date.now()+Math.min(3600000,30000*2**Math.min(attempts,7)))}});
      }
    }
  } finally { if (lease) await releaseOperationLock(lease).catch(()=>{});busy=false; }
}
function startChatSheetWorker() { const timer=setInterval(()=>{void tick().catch(()=>console.warn('Chat sheet queue is temporarily unavailable.'));},5000);timer.unref();return()=>clearInterval(timer); }
module.exports={tick,startChatSheetWorker};
