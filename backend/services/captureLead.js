const Lead = require('../models/Lead');
const { qualifyLead } = require('./leadScoring');
const { scope } = require('./tenancy');
// Public identity is self-reported, not authenticated. Never overwrite existing
// customer contact, assignment, status or consent on the strength of an email.
async function captureLead(value, tenant, activity, { staff = false } = {}) {
  const identity = [];
  if (value.email) identity.push({ email: value.email });
  if (value.phone) identity.push({ phone: value.phone });
  const filter = scope(tenant, { archivedAt: { $exists: false }, $or: identity });
  const matches = await Lead.find(filter).limit(2);
  if (matches.length > 1) throw Object.assign(new Error('Conflicting contact records; ask a manager to reconcile.'), { status: 409 });
  const previous = matches[0];
  if (previous) {
    if (staff) throw Object.assign(new Error('Lead already exists; edit the existing record.'), { status: 409 });
    // Preserve confirmed details, consent and scoring on re-enquiries.
    await Lead.updateOne(scope(tenant, { _id: previous._id }), { $push: { activities: activity } });
    return { lead: previous, created: false };
  }
  const qualification = qualifyLead(value);
  const lead = await Lead.create({
    ...value, dealershipId: tenant, score: qualification.score, temperature: qualification.temperature,
    scoreReasons: qualification.reasons, nextBestAction: qualification.nextBestAction,
    status: qualification.temperature === 'hot' ? 'qualified' : 'new',
    activities: [activity]
  });
  return { lead, created: true };
}
module.exports = { captureLead };
