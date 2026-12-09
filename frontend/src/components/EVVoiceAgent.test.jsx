import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import EVVoiceAgent from './EVVoiceAgent';
const sdk=vi.hoisted(()=>({status:'disconnected',speaking:false,options:null,start:vi.fn(),end:vi.fn()}));
vi.mock('@elevenlabs/react',()=>({ConversationProvider:({children})=>children,useConversation:options=>{sdk.options=options;return {status:sdk.status,isSpeaking:sdk.speaking,startSession:sdk.start,endSession:sdk.end};}}));
let root,container,secure,media;
beforeEach(()=>{global.IS_REACT_ACT_ENVIRONMENT=true;sdk.status='disconnected';sdk.speaking=false;sdk.start.mockReset();sdk.end.mockReset();sdk.start.mockImplementation(async()=>{sdk.status='connected';});sdk.end.mockImplementation(()=>{sdk.status='disconnected';});secure=Object.getOwnPropertyDescriptor(window,'isSecureContext');media=Object.getOwnPropertyDescriptor(navigator,'mediaDevices');Object.defineProperty(window,'isSecureContext',{configurable:true,value:true});Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{}});container=document.createElement('div');document.body.append(container);root=createRoot(container);});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();if(secure)Object.defineProperty(window,'isSecureContext',secure);else delete window.isSecureContext;if(media)Object.defineProperty(navigator,'mediaDevices',media);else delete navigator.mediaDevices;});
const button=label=>container.querySelector(`[aria-label="${label}"]`);
async function render(){await act(async()=>root.render(<EVVoiceAgent onClose={()=>{}}/>));}
// The real SDK context rerenders on connection status changes; refresh the mocked context explicitly.
async function start(){await act(async()=>[...container.querySelectorAll('button')].find(button=>button.textContent.includes('Start call')).click());await render();}
test('no automatic call; explicit start, mute and end controls use the SDK',async()=>{await render();expect(sdk.start).not.toHaveBeenCalled();await start();expect(sdk.start).toHaveBeenCalledWith(expect.objectContaining({agentId:'agent_fixture',connectionType:'webrtc',dynamicVariables:expect.objectContaining({ev_channel:'website',ev_booking_time_zone:'Asia/Kolkata'})}));expect(container.textContent).toContain('Listening to you');await act(async()=>button('Mute microphone').click());expect(sdk.options.micMuted).toBe(true);expect(button('Unmute microphone')).not.toBeNull();await act(async()=>[...container.querySelectorAll('button')].find(button=>button.textContent.includes('End call')).click());await render();expect(sdk.end).toHaveBeenCalled();expect(container.textContent).toContain('Start call');});
test('transcript toggle displays real callback messages and a useful empty state',async()=>{await render();await act(async()=>button('Show transcript').click());expect(container.textContent).toContain('Your conversation will appear');await act(async()=>sdk.options.onMessage({source:'user',message:'Compare EV range'}));await act(async()=>sdk.options.onMessage({source:'ai',message:'Which models would you like to compare?'}));expect(container.querySelector('[role=log]').textContent).toContain('Compare EV range');expect(container.textContent).toContain('Which models');await act(async()=>button('Hide transcript').click());expect(container.querySelector('[role=log]')).toBeNull();});
test('microphone denial is actionable and insecure mobile HTTP does not start a call',async()=>{await render();sdk.start.mockRejectedValueOnce(Object.assign(new Error('permission'),{name:'NotAllowedError'}));await start();expect(container.querySelector('[role=alert]').textContent).toContain('Allow microphone access');Object.defineProperty(window,'isSecureContext',{configurable:true,value:false});sdk.start.mockClear();await start();expect(sdk.start).not.toHaveBeenCalled();expect(container.querySelector('[role=alert]').textContent).toContain('HTTPS or localhost');});
test('closing a stalled call does not wait for the provider and late connections are ended',async()=>{
 let connect; sdk.start.mockImplementation(()=>new Promise(resolve=>{connect=resolve;}));
 const close=vi.fn();await act(async()=>root.render(<EVVoiceAgent onClose={close}/>));
 await act(async()=>[...container.querySelectorAll('button')].find(b=>b.textContent.includes('Start call')).click());
 sdk.end.mockImplementation(()=>new Promise(()=>{}));
 await act(async()=>button('Close voice assistant').click());expect(close).toHaveBeenCalledTimes(1);
 sdk.end.mockImplementation(async()=>{});
 await act(async()=>root.render(null));await act(async()=>connect());expect(sdk.end).toHaveBeenCalled();
});

test('voice booking tools save through the backend and display the returned pending receipt',async()=>{
 const original=global.fetch;global.fetch=vi.fn().mockResolvedValueOnce({status:200,json:async()=>({success:true,token:'scope-only'})}).mockResolvedValueOnce({status:201,json:async()=>({success:true,booking:{bookingCode:'TEV-VOICE-QA',status:'pending',sheetSyncStatus:'queued'}})});
 try{await render();await act(async()=>sdk.options.clientTools.book_test_drive_website({customerConfirmed:true,consent:{privacyAccepted:true},name:'QA Person'}));expect(container.textContent).toContain('TEV-VOICE-QA');expect(container.textContent).toContain('Pending showroom confirmation');expect(sdk.options.clientTools.book_test_drive).toBeTypeOf('function');}finally{global.fetch=original;}
});
