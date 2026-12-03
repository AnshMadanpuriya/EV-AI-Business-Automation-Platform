const {test,expect}=require('@playwright/test');
const overlaps=(a,b)=>Math.min(a.x+a.width,b.x+b.width)>Math.max(a.x,b.x)+1&&Math.min(a.y+a.height,b.y+b.height)>Math.max(a.y,b.y)+1;
async function inspectDock(page,width,height){
 const selectors=['.ev-chat-launcher','.support-voice-launcher','.whatsapp-smart-chat'];
 const boxes=await Promise.all(selectors.map(selector=>page.locator(selector).boundingBox()));
 for(const b of boxes){expect(b).not.toBeNull();expect(b.width).toBeCloseTo(48,0);expect(b.height).toBeCloseTo(48,0);expect(b.x).toBeGreaterThanOrEqual(0);expect(b.y).toBeGreaterThanOrEqual(0);expect(b.x+b.width).toBeLessThanOrEqual(width);expect(b.y+b.height).toBeLessThanOrEqual(height);}
 const [rag,mic,wa]=boxes;
 expect(Math.abs(rag.y-mic.y)).toBeLessThan(1);expect(rag.x+rag.width+8).toBeLessThanOrEqual(mic.x);
 expect(Math.abs(wa.x-mic.x)).toBeLessThan(1);expect(wa.y+wa.height+8).toBeLessThanOrEqual(mic.y);
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)expect(overlaps(boxes[i],boxes[j])).toBe(false);
 for(let i=0;i<selectors.length;i++)expect(await page.locator(selectors[i]).evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));})).toBe(true);
 expect(await page.locator('.whatsapp-smart-chat').getAttribute('href')).toContain('wa.me/919343144870');
}
test.beforeEach(async({page})=>{
 await page.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:5099')?route.continue():route.abort());
});
for(const [width,height] of [[320,640],[360,740],[390,844],[768,320],[844,390],[1366,768],[1920,1080]]){
 test('real dock bounds and panel switching '+width+'x'+height,async({page},testInfo)=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width,height});await page.goto('/');
  await expect(page.locator('.ev-chat-launcher')).toBeVisible();
  await inspectDock(page,width,height);
  const slideControls=await page.locator('.premium-hero__nav').boundingBox();
  if(width<=760 && slideControls.y<height && slideControls.y+slideControls.height>0){
   for(const selector of ['.ev-chat-launcher','.support-voice-launcher','.whatsapp-smart-chat'])
    expect(overlaps(slideControls,await page.locator(selector).boundingBox())).toBe(false);
  }
  await page.locator('.support-voice-launcher').click();
  await expect(page.getByRole('dialog',{name:'Voice assistant',exact:true})).toBeVisible();
  await inspectDock(page,width,height);
  await page.locator('.ev-chat-launcher').click();
  const chat=page.getByRole('dialog',{name:'EV chat assistant',exact:true});
  await expect(chat).toBeVisible();
  await expect(page.getByRole('dialog',{name:'Voice assistant',exact:true})).toHaveCount(0);
  const panel=await chat.boundingBox();
  expect(panel.x).toBeGreaterThanOrEqual(0);expect(panel.y).toBeGreaterThanOrEqual(0);
  expect(panel.x+panel.width).toBeLessThanOrEqual(width+1);expect(panel.y+panel.height).toBeLessThanOrEqual(height+1);
  const mic=await page.locator('.support-voice-launcher').boundingBox();const rag=await page.locator('.ev-chat-launcher').boundingBox();
  expect(overlaps(panel,mic)).toBe(false);expect(overlaps(panel,rag)).toBe(false);
  await page.getByRole('button',{name:'Close chatbot',exact:true}).click();
  await page.screenshot({path:testInfo.outputPath('dock.png')});
  expect(errors).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 });
}
for(const reducedMotion of ['no-preference','reduce']){
 test('caption visibly dissolves with '+reducedMotion,async({page},testInfo)=>{
  await page.emulateMedia({reducedMotion});await page.goto('/');
  await expect(page.locator('.premium-hero__text-slide.is-active')).toHaveCSS('opacity','1');
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('ev:support-panel',{detail:true})));
  await page.getByRole('button',{name:'Show slide 2: Freedom',exact:true}).click();
  const samples=await page.evaluate(async()=>{
   const frames=[];for(let i=0;i<24;i++){
    const old=document.querySelectorAll('.premium-hero__text-slide')[0],next=document.querySelectorAll('.premium-hero__text-slide')[1];
    frames.push({old:Number(getComputedStyle(old).opacity),next:Number(getComputedStyle(next).opacity),
     children:[...next.children].map(child=>Number(getComputedStyle(child).opacity))});
    await new Promise(resolve=>setTimeout(resolve,50));
   }return frames;
  });
  expect(samples.some(s=>s.old>0.02&&s.old<.98)).toBe(true);
  expect(samples.some(s=>s.next>0.02&&s.next<.98&&s.children.every(a=>a>0))).toBe(true);
  await expect(page.locator('.premium-hero__text-slide.is-active')).toHaveCSS('opacity','1');
  await expect(page.getByRole('heading',{name:'Go farther. Choose smarter.'})).toBeVisible();
  expect(await page.locator('.premium-hero__pause').count()).toBe(0);
  await page.screenshot({path:testInfo.outputPath('caption.png')});
 });
}
test('LAN HTTP loads homepage and sends and resets real chat without secure UUID',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const page=await context.newPage();const errors=[];const requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.hostname!=='ev-lan.test')return route.abort();
  if(url.pathname==='/api/chat')requests.push(route.request().postDataJSON());
  const response=await route.fetch({url:'http://127.0.0.1:5099'+url.pathname+url.search,headers:{...route.request().headers(),host:url.host}});
  return route.fulfill({response});
 });
 try{
  await page.goto('http://ev-lan.test:5099/');
  expect(await page.evaluate(()=>window.isSecureContext)).toBe(false);
  expect(await page.evaluate(()=>typeof crypto.randomUUID)).toBe('undefined');
  await expect(page.getByRole('heading',{level:1})).toBeVisible();
  await page.locator('.ev-chat-launcher').click();
  const chat=page.locator('.ev-chat-window');
  await chat.locator('textarea').fill('How do I charge an EV?');await chat.locator('textarea').press('Enter');
  await expect(chat.locator('.ev-message-row.assistant')).toHaveCount(2);
  await page.getByRole('button',{name:'New chat and retry connection'}).click();
  await chat.locator('textarea').fill('Tell me about battery care');await chat.locator('textarea').press('Enter');
  await expect(chat.locator('.ev-message-row.assistant')).toHaveCount(2);
  expect(requests).toHaveLength(2);expect(requests[0].sessionId).not.toBe(requests[1].sessionId);
  expect(errors).toEqual([]);
 }finally{await context.close();}
});
test('HTTPS tunnel serves module assets and chat through an HTTP origin server',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const page=await context.newPage();const errors=[];let chatOrigin;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.hostname!=='ev-tunnel.test')return route.abort();
  const headers={...request.headers(),host:url.host};
  if(url.pathname==='/api/chat')chatOrigin=headers.origin;
  const response=await route.fetch({url:'http://127.0.0.1:5099'+url.pathname+url.search,headers});
  return route.fulfill({response});
 });
 try{
  await page.goto('https://ev-tunnel.test:5099/');
  await expect(page.getByRole('heading',{level:1})).toBeVisible();
  await page.locator('.ev-chat-launcher').click();
  const chat=page.locator('.ev-chat-window');
  await chat.locator('textarea').fill('How do I charge an EV?');await chat.locator('textarea').press('Enter');
  await expect(chat.locator('.ev-message-row.assistant')).toHaveCount(2);
  expect(chatOrigin).toBe('https://ev-tunnel.test:5099');
  expect(errors).toEqual([]);
 }finally{await context.close();}
});
