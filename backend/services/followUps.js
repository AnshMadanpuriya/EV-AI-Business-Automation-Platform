const crypto = require('crypto');
const axios = require('axios');
const Lead = require('../models/Lead');
const { scope, publicDealership } = require('./tenancy');
const { cleanText } = require('../utils/validation');
const { VALID_EMAIL, VALID_INDIAN_PHONE } = require('./leadScoring');

function equalSecret(actual, expected) {
  if (typeof actual !== 'string' || typeof expected !== 'string' || expected.length < 24) return false;
  const a = Buffer.from(actual), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function hasConsent(lead, channel) {
  if (channel === 'email') return lead.consent?.email === true && VALID_EMAIL.test(lead.email || '');
  if (channel === 'whatsapp') return lead.consent?.whatsapp === true && VALID_INDIAN_PHONE.test(lead.phone || '');
  return channel === 'call' && VALID_INDIAN_PHONE.test(lead.phone || '');
}
function eligible(lead, channel) {
  return !lead.archivedAt && !lead.automationPaused && !['converted','lost'].includes(lead.status) && hasConsent(lead, channel);
}
function configurationError(channel, tenant) {
  // One set of external credentials per deployment: never route another
  // dealership's customer data into this dealership's provider account.
  if (tenant !== publicDealership()) return 'Configure a dedicated provider deployment for this dealership.';
  if (channel === 'email' && (!process.env.N8N_FOLLOWUP_WEBHOOK_URL || !equalSecret(process.env.N8N_FOLLOWUP_SECRET, process.env.N8N_FOLLOWUP_SECRET))) return 'n8n email workflow is not configured.';
  if (channel === 'whatsapp' && !['WA_ACCESS_TOKEN','WA_PHONE_NUMBER_ID','WA_TEMPLATE_NAME','WA_GRAPH_VERSION','WA_APP_SECRET','WA_VERIFY_TOKEN'].every(k => process.env[k])) return 'WhatsApp provider is not configured.';
  return '';
}

async function sendNotification(lead, http = axios) {
  const f = lead.followUp;
  const configError = configurationError(f.channel, lead.dealershipId);
  if (configError) return { status: 'failed', error: configError };
  try {
    if (f.channel === 'email') {
      const result = await http.post(process.env.N8N_FOLLOWUP_WEBHOOK_URL, {
        event: 'lead.followup.requested', eventId: f.eventId, data: {
          dealershipId: lead.dealershipId, leadId: String(lead._id), email: lead.email,
          name: lead.name, message: f.message || 'Thank you for your EV enquiry. Please let us know if you need assistance choosing a model or arranging a test drive.',
          consent: true
        }
      }, { headers: { 'X-TataEV-Followup-Secret': process.env.N8N_FOLLOWUP_SECRET }, timeout: 45000, maxRedirects: 0 });
      const receipt = result.data;
      if (receipt?.eventId === f.eventId && receipt.status === 'sent' && typeof receipt.providerId === 'string' && receipt.providerId) return { status: 'sent', providerId: receipt.providerId, error: '' };
      if (receipt?.eventId === f.eventId && receipt.status === 'failed') return { status: 'failed', error: 'Email provider rejected the message.' };
      return { status: 'unknown', error: 'No matching provider receipt; verify n8n execution before retrying.' };
    }
    const response = await http.post(
      `https://graph.facebook.com/${process.env.WA_GRAPH_VERSION}/${process.env.WA_PHONE_NUMBER_ID}/messages`,
      { messaging_product: 'whatsapp', to: '91' + lead.phone, type: 'template',
        biz_opaque_callback_data: f.eventId,
        template: { name: process.env.WA_TEMPLATE_NAME, language: { code: process.env.WA_TEMPLATE_LANGUAGE || 'en_US' } } },
      { headers: { Authorization: `Bearer ${process.env.WA_ACCESS_TOKEN}` }, timeout: 15000, maxRedirects: 0 }
    );
    const providerId = response.data?.messages?.[0]?.id;
    return providerId ? { status: 'sent', providerId, error: '' } : { status: 'unknown', error: 'WhatsApp did not return a message ID.' };
  } catch (error) {
    // An interrupted/5xx request may already have sent; never auto-retry it.
    const status = error.response?.status;
    return { status: status >= 400 && status < 500 ? 'failed' : 'unknown', error: status ? `Provider HTTP ${status}` : 'Provider request interrupted; reconcile before retrying.' };
  }
}
function receiptPredecessors(status) {
  return ({ sent: ['triggered','unknown'], delivered: ['triggered','unknown','sent'], read: ['triggered','unknown','sent','delivered'], failed: ['triggered','unknown','sent'] })[status] || [];
}
async function recordReceipt({ tenant, eventId, providerId, status, error = '', channel }) {
  if (typeof eventId !== 'string' || typeof providerId !== 'string' || !providerId || !receiptPredecessors(status).length) return null;
  return Lead.findOneAndUpdate(scope(tenant, {
    'followUp.eventId': eventId, 'followUp.channel': channel,
    $and: [{ $or: [{ 'followUp.providerId': providerId }, { 'followUp.providerId': { $exists: false } }] }],
    'followUp.status': { $in: receiptPredecessors(status) }
  }), { $set: { 'followUp.status': status, 'followUp.providerId': providerId, 'followUp.updatedAt': new Date(), 'followUp.error': cleanText(error, 300) },
    $push: { activities: { type: 'followup.' + status, actor: 'provider', detail: channel + ' • ' + eventId } } }, { new: true });
}

async function runDueFollowUps() {
  // Crashed workers can have sent but not recorded a result. Mark uncertain.
  await Lead.updateMany({ 'followUp.status': 'triggered', 'followUp.eventId': { $exists: true }, 'followUp.lastAttemptAt': { $lt: new Date(Date.now() - 180000) } },
    { $set: { 'followUp.status': 'unknown', 'followUp.error': 'Interrupted attempt; reconcile before retrying.' } });
  for (let i = 0; i < 10; i++) {
    const lead = await Lead.findOneAndUpdate({
      'followUp.status': 'scheduled', 'followUp.eventId': { $exists: true },
      'followUp.channel': { $in: ['email','whatsapp'] }, 'followUp.scheduledAt': { $lte: new Date() }
    }, { $set: { 'followUp.status': 'triggered', 'followUp.lastAttemptAt': new Date() } }, { new: true, sort: { 'followUp.scheduledAt': 1 } });
    if (!lead) break;
    const result = eligible(lead, lead.followUp.channel) ? await sendNotification(lead) : { status: 'cancelled', error: 'Consent revoked, lead closed, or human handoff active.' };
    const fields = Object.fromEntries(Object.entries(result).map(([k,v]) => ['followUp.'+k,v]));
    await Lead.updateOne({ _id: lead._id, 'followUp.eventId': lead.followUp.eventId, 'followUp.status': 'triggered' },
      { $set: { ...fields, 'followUp.updatedAt': new Date() }, $push: { activities: { type: 'followup.' + result.status, actor: 'worker', detail: lead.followUp.channel + ' • ' + lead.followUp.eventId } } });
  }
}
module.exports = { equalSecret, eligible, hasConsent, configurationError, sendNotification, recordReceipt, receiptPredecessors, runDueFollowUps };
