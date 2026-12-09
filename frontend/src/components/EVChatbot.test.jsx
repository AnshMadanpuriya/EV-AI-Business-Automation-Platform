import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {Simulate} from 'react-dom/test-utils';
import EVChatbot from './EVChatbot';
const firstContext={version:1,category:'two_wheeler',vehicle_subtype:'scooter',brands:[],budget_inr:100000,seen:['TVS|Orbiter 3.1 kWh']};
let container,root,originalFetch,originalScroll;
beforeEach(()=>{
  global.IS_REACT_ACT_ENVIRONMENT=true;
  originalFetch=global.fetch;originalScroll=HTMLElement.prototype.scrollTo;
  HTMLElement.prototype.scrollTo=vi.fn();
  container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);
});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();global.fetch=originalFetch;HTMLElement.prototype.scrollTo=originalScroll;});
async function open(){await act(async()=>root.render(<EVChatbot/>));await act(async()=>container.querySelector('.ev-chat-launcher').click());}
async function send(text){await act(async()=>Simulate.change(container.querySelector('textarea'),{target:{value:text}}));await act(async()=>container.querySelector('.ev-send-button').click());}

test('server-gateway chat retains model context, renders safe source links and resets with new chat',async()=>{
  const requests=[];
  global.fetch=vi.fn(async(url,options)=>{
    if(url.endsWith('/health')||url.endsWith('/assistant/status'))return {ok:true,json:async()=>({ready:true,mode:'catalog'})};
    const body=JSON.parse(options.body);requests.push({url,body});
    if(body.message==='more names'&&url.includes(':8000'))return {ok:false,status:503,json:async()=>({detail:'temporary failure'})};
    return {ok:true,json:async()=>({answer:'**TVS Orbiter**\n[Manufacturer source](https://www.tvsmotor.com/electric-scooters/tvs-orbiter)\n[bad](javascript:alert)',response:'**TVS Orbiter**\n[Manufacturer source](https://www.tvsmotor.com/electric-scooters/tvs-orbiter)\n[bad](javascript:alert)',mode:'catalog',catalog_context:firstContext})};
  });
  await open();await send('best scooter under 1 lakh');
  expect(container.querySelector('a[href^="https://www.tvsmotor.com"]').textContent).toBe('Manufacturer source');
  expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
  await send('more names');
  const followups=requests.filter(r=>r.body.message==='more names');
  expect(followups).toHaveLength(1);
  followups.forEach(r=>expect(r.body.catalog_context).toEqual(firstContext));
  expect(followups[0].url).toMatch(/\/api\/chat$/);
  await act(async()=>container.querySelector('[aria-label="New chat and retry connection"]').click());
  await send('show car names');
  expect(requests[requests.length-1].body.catalog_context).toBeNull();
});

test('an in-flight old reply cannot restore cleared conversation context',async()=>{
  let release;
  global.fetch=vi.fn(async(url)=>(url.endsWith('/health')||url.endsWith('/assistant/status'))?{ok:true,json:async()=>({ready:true,mode:'catalog'})}:new Promise(resolve=>{release=resolve;}));
  await open();await send('old question');
  await act(async()=>container.querySelector('[aria-label="New chat and retry connection"]').click());
  await act(async()=>release({ok:true,json:async()=>({answer:'STALE ANSWER',mode:'catalog',catalog_context:firstContext})}));
  expect(container.textContent).not.toContain('STALE ANSWER');
  expect(container.querySelector('textarea').disabled).toBe(false);
});

test('LAN HTTP can mount, send and reset chat without randomUUID',async()=>{
 const cryptoBefore=Object.getOwnPropertyDescriptor(globalThis,'crypto');
 Object.defineProperty(globalThis,'crypto',{configurable:true,value:{getRandomValues:bytes=>{for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256);return bytes;}}});
 try {
  const sent=[];global.fetch=vi.fn(async(url,options)=>{
   if(!options?.body)return {ok:true,json:async()=>({success:true})};
   sent.push(JSON.parse(options.body));return {ok:true,json:async()=>({response:'LAN answer',mode:'local'})};
  });
  await open();await send('charging');
  expect(container.textContent).toContain('LAN answer');
  const oldSession=sent[0].sessionId;
  await act(async()=>container.querySelector('[aria-label="New chat and retry connection"]').click());
  await send('range');
  expect(sent[1].sessionId).not.toBe(oldSession);
  expect(sent[1].messageId).not.toBe(sent[0].messageId);
 } finally {
  if(cryptoBefore)Object.defineProperty(globalThis,'crypto',cryptoBefore);else delete globalThis.crypto;
 }
});
