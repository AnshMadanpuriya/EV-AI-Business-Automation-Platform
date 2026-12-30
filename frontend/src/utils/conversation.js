const BASE = process.env.REACT_APP_API_URL || 'http://127.0.0.1:5000/api';
const KEY = 'ev_conversation_token';
let pending;
let generation = 0;
export function resetConversation() {
  generation++;
  sessionStorage.removeItem(KEY);
  pending = undefined;
  window.dispatchEvent(new Event('ev-conversation-reset'));
}
export async function conversationToken() {
  const current = sessionStorage.getItem(KEY);
  if (current) {
    try {
      const payload = JSON.parse(atob(current.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
      if (payload.exp * 1000 > Date.now() + 60000) return current;
    } catch { /* expired or malformed token */ }
  }
  if (!pending) {
    const startGeneration = generation;
    pending = fetch(BASE + '/chat/session/start', { method: 'POST' })
      .then(async r => {
        const data = await r.json();
        if (!r.ok || !data.sessionToken) throw new Error('Conversation unavailable');
        if (generation !== startGeneration) throw new Error('Conversation was reset');
        sessionStorage.setItem(KEY, data.sessionToken);
        return data.sessionToken;
      }).finally(() => { if (generation === startGeneration) pending = undefined; });
  }
  return pending;
}
