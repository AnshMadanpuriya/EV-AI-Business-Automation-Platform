const Lead = require("../models/Lead");
const { qualifyLead } = require("./leadScoring");
// An unverified public email/phone is not authority to edit an existing CRM record.
async function capturePublicLead(value, { type, detail = "", sessionId } = {}) {
  const qualification = qualifyLead(value);
  const insert = {
    ...value,
    score: qualification.score,
    temperature: qualification.temperature,
    scoreReasons: qualification.reasons,
    nextBestAction: qualification.nextBestAction,
    status: qualification.temperature === "hot" ? "qualified" : "new",
  };
  const activity = { type, detail, actor: "customer" };
  const lead = sessionId
    ? await Lead.findOneAndUpdate(
        { sessionId, source: "chatbot" },
        {
          $setOnInsert: { ...insert, sessionId },
          $push: { activities: activity },
        },
        { upsert: true, returnDocument: 'after', runValidators: true },
      )
    : await Lead.create({ ...insert, activities: [activity] });
  return { lead, qualification };
}
module.exports = { capturePublicLead };
