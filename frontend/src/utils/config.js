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
