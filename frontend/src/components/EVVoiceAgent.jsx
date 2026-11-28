import React, { useEffect, useRef, useState } from 'react';
import { ConversationProvider, useConversation } from '@elevenlabs/react';
const AGENT_ID = import.meta.env.REACT_APP_ELEVENLABS_AGENT_ID || '';
function VoiceSession({ onClose }) {
  const [error, setError] = useState('');
  const [messages, setMessages] = useState([]);
  const conversation = useConversation({ onMessage: event => {
    if (typeof event.message !== 'string') return;
    setMessages(current => [...current, { role: event.source === 'user' ? 'You' : 'Assistant', text: event.message }].slice(-30));
  }, onError: () => setError('The call could not connect. Please retry or use chat.') });
  const endRef = useRef(conversation.endSession);
  endRef.current = conversation.endSession;
  useEffect(() => () => { void Promise.resolve().then(() => endRef.current()).catch(() => {}); }, []);
  const connected = conversation.status === 'connected';
  const busy = ['connecting','disconnecting'].includes(conversation.status);
  const start = async () => {
    setError('');
    if (!window.isSecureContext || !navigator.mediaDevices) { setError('Voice needs HTTPS or localhost and microphone access. You can use chat on this connection.'); return; }
    try { await conversation.startSession({ agentId: AGENT_ID, connectionType: 'webrtc' }); }
    catch { setError('Microphone access or the voice connection is unavailable. Please retry or use chat.'); }
  };
  const close = async () => { await Promise.resolve().then(() => conversation.endSession()).catch(() => {}); onClose(); };
  return <section className="support-panel" role="dialog" aria-label="Voice assistant">
    <header className="support-panel__header"><strong>Voice assistant</strong><button type="button" onClick={close} aria-label="Close voice assistant">×</button></header>
    <div className="support-panel__body">
      <p>Speak with EVA. Your microphone is used only after you start a call.</p>
      <p role="status">{!AGENT_ID ? 'Voice unavailable' : connected ? (conversation.isSpeaking ? 'EVA is speaking' : 'Listening…') : busy ? 'Connecting…' : 'Ready to call'}</p>
      {!AGENT_ID && <p>Voice calls are currently unavailable. Please use chat.</p>}
      <div className="support-panel__actions"><button type="button" disabled={!AGENT_ID || busy} onClick={connected ? conversation.endSession : start}>{connected ? 'End call' : 'Start call'}</button></div>
      {error && <p role="alert">{error}</p>}
      <div aria-live="polite">{messages.map((message,index) => <p key={index}><strong>{message.role}:</strong> {message.text}</p>)}</div>
    </div>
  </section>;
}
export default function EVVoiceAgent(props) { return <ConversationProvider><VoiceSession {...props} /></ConversationProvider>; }
