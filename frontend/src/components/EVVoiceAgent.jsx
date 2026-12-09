import React, { useEffect, useRef, useState } from 'react';
import { ConversationProvider, useConversation } from '@elevenlabs/react';
import { Mic, MicOff, Phone, PhoneOff, MessageSquare, X, ShieldCheck, Radio } from 'lucide-react';
import { VOICE_AGENT_ID as AGENT_ID } from '../utils/config';
import './EVVoiceAgent.css';
import { createVoiceBookingClient } from '../utils/voiceBooking';
import { indiaDate } from '../utils/config';
function VoiceSession({ onClose }) {
  const [error, setError] = useState('');
  const [messages, setMessages] = useState([]);
  const [micMuted, setMicMuted] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [starting, setStarting] = useState(false);
  const [ending, setEnding] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const transcriptRef = useRef(null);
  const mounted = useRef(true);
  const [bookingReceipt,setBookingReceipt] = useState(null);
  const [bookingIssue,setBookingIssue] = useState('');
  const conversationRef = useRef(null);
  const bookingClient = useRef(null);
  const makeBookingClient = () => createVoiceBookingClient({
    conversationId: () => conversationRef.current?.getId?.() || '',
    onSaved: receipt => { if(mounted.current) { setBookingReceipt(receipt); setBookingIssue(''); window.dispatchEvent(new Event('ev:booking-saved')); } }
  });
  const submitBooking = async parameters => {
    if(!bookingClient.current) bookingClient.current=makeBookingClient();
    const result=await bookingClient.current(parameters);
    const data=JSON.parse(result);
    if(mounted.current && !data.success)setBookingIssue(data.message);
    return result;
  };
  const conversation = useConversation({ micMuted, clientTools:{book_test_drive:submitBooking,book_test_drive_website:submitBooking},
    onUnhandledClientToolCall: () => setBookingIssue('The booking tool is not connected. The showroom needs to check its ElevenLabs tool configuration.'), onMessage: event => {
    if (typeof event.message !== 'string') return;
    setMessages(current => [...current, { role: event.source === 'user' ? 'You' : 'EVA', text: event.message }].slice(-30));
  }, onError: () => { setStarting(false); setError('The call could not connect. Please retry or switch to chat.'); } });
  conversationRef.current=conversation;
  const endRef = useRef(conversation.endSession);
  endRef.current = conversation.endSession;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; void Promise.resolve().then(() => endRef.current()).catch(() => {}); }; }, []);
  const connected = conversation.status === 'connected';
  const busy = starting || ending || ['connecting','disconnecting'].includes(conversation.status);
  useEffect(() => {
    if (!connected) { setElapsed(0); setMicMuted(false); return; }
    const timer = window.setInterval(() => setElapsed(value => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [connected]);
  useEffect(() => { if (transcriptRef.current) transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight; }, [messages, showTranscript]);
  const start = async () => {
    if (busy || connected) return;
    setError('');
    setBookingReceipt(null); setBookingIssue(''); bookingClient.current=makeBookingClient();
    if (!window.isSecureContext || !navigator.mediaDevices) { setError('Voice needs HTTPS or localhost and microphone access. You can use chat on this connection.'); return; }
    setStarting(true);
    try { await conversation.startSession({ agentId: AGENT_ID, connectionType: 'webrtc', dynamicVariables:{ev_channel:'website',ev_today_india:indiaDate(),ev_booking_time_zone:'Asia/Kolkata'} }); if (!mounted.current) await Promise.resolve(endRef.current()).catch(() => {}); }
    catch (reason) { if (mounted.current) setError(reason?.name === 'NotAllowedError' ? 'Allow microphone access in your browser, then retry.' : 'The microphone or voice connection is unavailable. Please retry or switch to chat.'); }
    finally { if (mounted.current) setStarting(false); }
  };
  const end = async () => {
    setEnding(true);
    try { await conversation.endSession(); }
    catch { if (mounted.current) setError('The call could not end. Please close the assistant and retry.'); }
    finally { if (mounted.current) setEnding(false); }
  };
  // Closing the panel must remain responsive even when the provider is stalled.
  const close = () => onClose();
  const timer = `${String(Math.floor(elapsed / 60)).padStart(2,'0')}:${String(elapsed % 60).padStart(2,'0')}`;
  const status = !AGENT_ID ? 'Voice unavailable' : busy ? (ending ? 'Ending call…' : 'Connecting…') : connected ? (micMuted ? 'Microphone muted' : conversation.isSpeaking ? 'EVA is speaking' : 'Listening to you') : 'Ready when you are';
  return <section className="support-panel eva-voice-panel" role="dialog" aria-label="Voice assistant">
    <header className="eva-voice-header"><div className="eva-voice-brand"><span className="eva-voice-avatar"><Radio size={19}/></span><div><strong>EVA</strong><span>Your EV copilot</span></div></div><div className="eva-voice-header-actions">{connected && <span className="eva-voice-timer" aria-label={`Call duration ${timer}`}>{timer}</span>}<button type="button" className="eva-icon-button" onClick={close} aria-label="Close voice assistant"><X size={18}/></button></div></header>
    <div className="eva-voice-content">
      {showTranscript ? <div ref={transcriptRef} className="eva-transcript" role="log" aria-label="Voice transcript" aria-live="polite">{messages.length ? messages.map((message,index) => <p key={index} className={message.role === 'You' ? 'from-user' : ''}><strong>{message.role}</strong><span>{message.text}</span></p>) : <p className="eva-empty-transcript">Your conversation will appear here after the call begins.</p>}</div> : <div className="eva-voice-stage"><div className={`eva-voice-orb ${connected ? 'is-connected' : ''} ${conversation.isSpeaking && connected ? 'is-speaking' : ''}`} aria-hidden="true"><Mic size={28}/><span/><span/><span/></div><p className="eva-voice-status" role="status">{status}</p><p className="eva-voice-hint">{connected ? 'Speak naturally. EVA is here to help.' : 'Ask about EVs, charging or a test drive.'}</p></div>}
      {bookingIssue && <p className="eva-voice-error" role="alert">{bookingIssue}</p>}
      {error && <p className="eva-voice-error" role="alert">{error}</p>}
    </div>
      {bookingReceipt && <div className="eva-booking-receipt" role="status"><strong>Test-drive request saved</strong><span>Reference: {bookingReceipt.bookingCode}</span><span>Pending showroom confirmation</span></div>}
    <footer className="eva-voice-footer"><div className="eva-call-controls">{connected && <button type="button" className={`eva-icon-button eva-mute ${micMuted ? 'is-muted' : ''}`} aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'} aria-pressed={micMuted} onClick={() => setMicMuted(value => !value)}>{micMuted ? <MicOff size={18}/> : <Mic size={18}/>}</button>}<button type="button" className={`eva-call-button ${connected ? 'is-end' : ''}`} disabled={!AGENT_ID || busy} onClick={connected ? end : start}>{connected ? <PhoneOff size={17}/> : <Phone size={17}/>}<span>{busy ? (ending ? 'Ending…' : 'Connecting…') : connected ? 'End call' : 'Start call'}</span></button><button type="button" className="eva-icon-button" aria-label={showTranscript ? 'Hide transcript' : 'Show transcript'} aria-pressed={showTranscript} onClick={() => setShowTranscript(value => !value)}><MessageSquare size={18}/></button></div><p className="eva-voice-privacy"><ShieldCheck size={12}/> Microphone only after you start a call</p></footer>
  </section>;
}
export default function EVVoiceAgent(props) { return <ConversationProvider><VoiceSession {...props}/></ConversationProvider>; }
