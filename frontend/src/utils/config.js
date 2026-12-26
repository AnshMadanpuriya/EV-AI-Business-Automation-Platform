// Relative URLs work behind the development proxy, on phones, and on the hosted app.
export const API_URL = (import.meta.env.REACT_APP_API_URL || '/api').replace(/\/$/, '');
export const RAG_API_URL = (import.meta.env.REACT_APP_RAG_API_URL || '').replace(/\/$/, '');
export const indiaDate = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date);

// Retain the public agent from this project's original voice widget.
export const LEGACY_VOICE_AGENT_ID = 'agent_6701knpzdtj4fjy85jkrc0kbqye9';
export function resolveVoiceAgentId(value, enabled = true) {
  return enabled === false || enabled === 'false' ? '' : (value || '').trim() || LEGACY_VOICE_AGENT_ID;
}
export const VOICE_AGENT_ID = resolveVoiceAgentId(import.meta.env.REACT_APP_ELEVENLABS_AGENT_ID, import.meta.env.REACT_APP_VOICE_ENABLED);

export const LEGACY_WHATSAPP_NUMBER = '919343144870';
export function resolveWhatsAppNumber(value, enabled = true) {
  if (enabled === false || enabled === 'false') return '';
  const number = (value || LEGACY_WHATSAPP_NUMBER).replace(/\D/g, '');
  return /^[1-9]\d{9,14}$/.test(number) ? number : '';
}
export const WHATSAPP_NUMBER = resolveWhatsAppNumber(import.meta.env.REACT_APP_WHATSAPP_NUMBER, import.meta.env.REACT_APP_WHATSAPP_ENABLED);
