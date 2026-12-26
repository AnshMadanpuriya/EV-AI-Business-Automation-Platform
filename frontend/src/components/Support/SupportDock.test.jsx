import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import SupportDock from './SupportDock';
const voiceMocks=vi.hoisted(()=>({start:vi.fn(async()=>{}),end:vi.fn(()=>undefined)}));
vi.mock('../../utils/api',()=>({default:{get:vi.fn(async()=>({data:{}}))}}));
vi.mock('@elevenlabs/react',()=>({ConversationProvider:({children})=>children,useConversation:()=>({status:'disconnected',isSpeaking:false,startSession:voiceMocks.start,endSession:voiceMocks.end})}));
let root,container,oldFetch;
beforeEach(()=>{global.IS_REACT_ACT_ENVIRONMENT=true;voiceMocks.start.mockClear();voiceMocks.end.mockClear();oldFetch=global.fetch;global.fetch=vi.fn(async()=>({ok:true,json:async()=>({success:true})}));HTMLElement.prototype.scrollTo=vi.fn();container=document.createElement('div');document.body.append(container);root=createRoot(container);});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();global.fetch=oldFetch;});
test('three support launchers exist and only one assistant panel can be open',async()=>{
 await act(async()=>root.render(<SupportDock/>));
 expect(container.querySelector('[aria-label="Chat with TataEV on WhatsApp"]')).not.toBeNull();
 const chat=container.querySelector('.ev-chat-launcher');const voice=container.querySelector('[aria-label="Open voice assistant"]');
 await act(async()=>chat.click());expect(container.querySelector('[aria-label="EV chat assistant"]')).not.toBeNull();
 await act(async()=>voice.click());await act(async()=>{await vi.dynamicImportSettled();});
 expect(container.querySelector('[aria-label="EV chat assistant"]')).toBeNull();expect(container.querySelector('[aria-label="Voice assistant"]')).not.toBeNull();
 await act(async()=>container.querySelector('[aria-label="Close voice assistant"]').click());expect(container.querySelector('[role="dialog"]')).toBeNull();
});
test('opening voice never starts a microphone call automatically',async()=>{
 await act(async()=>root.render(<SupportDock/>));await act(async()=>container.querySelector('[aria-label="Open voice assistant"]').click());await act(async()=>{await vi.dynamicImportSettled();});
 expect(voiceMocks.start).not.toHaveBeenCalled();expect(container.textContent).toContain('Start call');expect(container.textContent).toContain('only after you start');
});

test('switching from unstarted voice back to chat handles synchronous SDK cleanup',async()=>{
 await act(async()=>root.render(<SupportDock/>));await act(async()=>container.querySelector('[aria-label="Open voice assistant"]').click());await act(async()=>{await vi.dynamicImportSettled();});
 await act(async()=>container.querySelector('.ev-chat-launcher').click());
 expect(container.querySelector('[aria-label="EV chat assistant"]')).not.toBeNull();expect(container.querySelector('[aria-label="Voice assistant"]')).toBeNull();
 expect(voiceMocks.end).toHaveBeenCalled();
});

test('hero voice action opens the panel and WhatsApp remains immediately above the matching mic launcher',async()=>{await act(async()=>root.render(<SupportDock/>));const link=container.querySelector('[aria-label="Chat with TataEV on WhatsApp"]');const mic=container.querySelector('[aria-label="Open voice assistant"]');expect(link.href).toContain('https://wa.me/12025550123');expect(link.nextElementSibling).toBe(mic);await act(async()=>window.dispatchEvent(new Event('ev:open-voice')));await act(async()=>{await vi.dynamicImportSettled();});expect(container.querySelector('[aria-label="Voice assistant"]')).not.toBeNull();});

test('no floating Voice label is rendered over the WhatsApp launcher',async()=>{await act(async()=>root.render(<SupportDock/>));expect(container.querySelector('.support-label')).toBeNull();const mic=container.querySelector('[aria-label="Open voice assistant"]');expect(mic.textContent).toBe('');expect(mic.getAttribute('title')).toBeNull();});
