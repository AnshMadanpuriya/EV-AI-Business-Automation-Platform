import React, { lazy, Suspense, useState, useEffect } from 'react';
import EVChatbot from '../EVChatbot';
import WhatsAppButton from '../WhatsAppButton';
import './SupportDock.css';
import { Mic } from 'lucide-react';
const EVVoiceAgent = lazy(() => import('../EVVoiceAgent'));
export default function SupportDock() {
  const [panel, setPanel] = useState(null);
  const [viewport,setViewport] = useState({});
  const [keyboard,setKeyboard] = useState(false);
  useEffect(() => { const open = () => setPanel('voice'); window.addEventListener('ev:open-voice',open); return () => window.removeEventListener('ev:open-voice',open); }, []);
  useEffect(() => { window.dispatchEvent(new CustomEvent('ev:support-panel',{detail:Boolean(panel)})); return () => window.dispatchEvent(new CustomEvent('ev:support-panel',{detail:false})); }, [panel]);
  useEffect(()=>{
    const visual=window.visualViewport;
    if(!visual) return;
    const update=()=>{const offset=Math.max(0,window.innerHeight-visual.height-visual.offsetTop);setViewport({'--support-vh':`min(100dvh, ${visual.height}px)`,'--support-keyboard-offset':`${offset}px`});setKeyboard(offset>100);};
    update();window.addEventListener('resize',update);visual.addEventListener('resize',update);visual.addEventListener('scroll',update);
    return()=>{window.removeEventListener('resize',update);visual.removeEventListener('resize',update);visual.removeEventListener('scroll',update);};
  },[]);
  return <aside className="support-dock" data-keyboard={keyboard} style={viewport} aria-label="Customer support" onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();setPanel(null);}}}>
    <EVChatbot open={panel === 'chat'} onOpenChange={open => setPanel(open ? 'chat' : null)} />
    <WhatsAppButton />
    <button type="button" className="support-launcher support-voice-launcher" aria-label="Open voice assistant" aria-expanded={panel === 'voice'} onClick={() => setPanel(panel === 'voice' ? null : 'voice')} title="Voice assistant"><Mic size={23}/><span className="support-label">Voice</span></button>
    {panel === 'voice' && <Suspense fallback={<div className="support-panel" role="status">Loading voice assistant…</div>}><EVVoiceAgent onClose={() => setPanel(null)} /></Suspense>}
  </aside>;
}
