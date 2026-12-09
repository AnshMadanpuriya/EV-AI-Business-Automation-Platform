const {test,expect}=require('@playwright/test');
test.beforeEach(async({page})=>{
 await page.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:5099')?route.continue():route.abort());
});
for(const width of [390,1366,1920])test(`Hinglish shopping and readable controls at ${width}px`,async({page},info)=>{
 await page.setViewportSize({width,height:width===390?844:900});await page.goto('/');
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const nav=page.locator('.landing-nav-shell');
 expect(await nav.evaluate(el=>el.getBoundingClientRect().height)).toBe(width>=1024?80:64);
 const getStarted=nav.getByRole('link',{name:'Get Started',exact:true});
 expect(await getStarted.evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBe(width>=1024?16:13);
 if(width>=1024){
  expect(await nav.locator('.landing-nav-links button').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBe(16);
  expect(await page.locator('.premium-hero__primary').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(18);
  expect(await getStarted.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(48);
 }
 await page.getByRole('button',{name:'Open EV AI chatbot',exact:true}).click();
 const chat=page.getByRole('dialog',{name:'EV chat assistant',exact:true});
 const send=async(q,expected,count)=>{
  await chat.locator('textarea').fill(q);await chat.locator('textarea').press('Enter');
  await expect(chat.locator('.ev-message-row.assistant')).toHaveCount(count);
  await expect(chat.locator('.ev-message-row.assistant').last()).toContainText(expected);
 };
 await send('mujhe acchi budget me E vehicle leni hai','scooter/bike',2);
 expect(await chat.locator('.ev-message-bubble').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBe(width>=1024?16:12.5);
 const box=await chat.boundingBox();expect(box.width).toBe(width>=1024?400:360);
 expect(box.height).toBeLessThanOrEqual(width>=1024?520:400);
 await page.screenshot({path:info.outputPath('hinglish-and-controls.png')});
 await send('scooty chahiye','budget kitna',3);
 await send('mera budget ek lakh hai','TVS Orbiter',4);
 await expect(chat).not.toContainText('I do not have a confirmed source');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 expect(errors).toEqual([]);
});
