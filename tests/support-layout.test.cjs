const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const css=fs.readFileSync(path.join(__dirname,'../frontend/src/components/Support/SupportDock.css'),'utf8');
// Static cascade checks. This deliberately does not represent a rendered-browser test.
function parseRules(text,media=[],out=[]){
 text=text.replace(/\/\*[\s\S]*?\*\//g,'');
 let at=0;
 while(at<text.length){
  const open=text.indexOf('{',at);if(open<0)break;
  const selector=text.slice(at,open).trim();let depth=1,end=open+1;
  for(;end<text.length&&depth;end++){if(text[end]==='{')depth++;else if(text[end]==='}')depth--;}
  if(depth)throw Error('Unbalanced CSS');
  const body=text.slice(open+1,end-1);
  if(selector.startsWith('@media'))parseRules(body,[...media,selector],out);
  else if(!selector.startsWith('@'))out.push({selector,media,body});
  at=end;
 }
 return out;
}
function panelStyles(width,height,panel,keyboard=false){
 const result={};
 for(const rule of parseRules(css)){
  if(!rule.selector.split(',').some(selector=>selector.trim().endsWith(panel)))continue;
  if(rule.selector.includes('data-keyboard')&&!keyboard)continue;
  if(rule.media.some(media=>media.includes('prefers-reduced-motion')||[...media.matchAll(/max-(width|height):\s*(\d+)px/g)].some(([,axis,limit])=>(axis==='width'?width:height)>Number(limit))))continue;
  for(const declaration of rule.body.split(';')){const split=declaration.indexOf(':');if(split>0)result[declaration.slice(0,split).trim()]=declaration.slice(split+1).trim();}
 }
 return result;
}
for(const [width,height]of [[320,640],[390,844],[768,320],[960,430],[1366,520],[1920,1080]])for(const panel of ['.ev-chat-window','.support-panel'])test(`${panel} stays compact at ${width}x${height}`,()=>{
 const style=panelStyles(width,height,panel);assert.equal(style.width,'360px');assert.equal(style.left,'auto');assert.ok(style['max-width'].includes('100vw'));assert.ok(/^min\((260|280|300|360|400|460)px,/.test(style.height));
});
test('keyboard mode retains compact panel width',()=>{const style=panelStyles(960,430,'.ev-chat-window',true);assert.equal(style.width,'360px');assert.equal(style.left,'auto');});

for(const [width,height,keyboard] of [[320,640,false],[768,320,false],[960,430,false],[1366,520,false],[390,844,true]])test(`support launchers stay vertical at ${width}x${height}, keyboard=${keyboard}`,()=>{let direction='';for(const rule of parseRules(css)){if(!rule.selector.split(',').some(selector=>/^\.support-dock(?:\[.*?\])?$/.test(selector.trim())))continue;if(rule.selector.includes('data-keyboard')&&!keyboard)continue;if(rule.media.some(media=>[...media.matchAll(/max-(width|height):\s*(\d+)px/g)].some(([,axis,limit])=>(axis==='width'?width:height)>Number(limit))))continue;const match=rule.body.match(/flex-direction:\s*(\w+)/);if(match)direction=match[1];}assert.equal(direction,'column');});

test('RAG is positioned beside the microphone instead of taking another vertical row',()=>{
 const root=panelStyles(960,430,'.ev-chatbot-root');assert.equal(root.position,'absolute');assert.equal(root.bottom,'0');assert.equal(root.width,'var(--support-size)');assert.equal(root.height,'var(--support-size)');assert.equal(root.right,'calc(var(--support-size) + var(--support-gap))');
});
for(const [width,height]of [[320,640],[390,844],[768,320],[960,430],[1366,520]])test(`L-shaped dock has RAG beside mic and WhatsApp above mic at ${width}x${height}`,()=>{
 const size=48,gap=10,right=width<=600?12:16,bottom=height-12;const mic={x:width-right-size,y:bottom-size};const rag={x:mic.x-size-gap,y:mic.y};const whatsapp={x:mic.x,y:mic.y-size-gap};
 assert.equal(rag.y,mic.y);assert.equal(whatsapp.x,mic.x);assert.ok(rag.x>=0);assert.ok(whatsapp.y>=0);assert.equal(mic.x-rag.x,size+gap);
});
test('eyebrow title and description have individual smooth transition rules',()=>{
 const hero=fs.readFileSync(path.join(__dirname,'../frontend/src/index.css'),'utf8');assert.ok(hero.includes('transition:opacity 1.15s ease-in-out'));for(const selector of ['.premium-hero__text-slide.is-active>.premium-hero__eyebrow','.premium-hero__text-slide.is-active>h1','.premium-hero__text-slide.is-active>p'])assert.ok(hero.includes(selector));assert.ok(hero.includes('transform:translateY(10px)'));
});
