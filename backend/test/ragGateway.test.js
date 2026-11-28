const test=require('node:test');const assert=require('node:assert/strict');
const {askRag,ragUrl,ragHealth}=require('../services/ragGateway');
test('server RAG gateway retains text/context and handles unavailable or malformed providers',async t=>{
 const previous=process.env.RAG_SERVICE_URL;process.env.RAG_SERVICE_URL='http://127.0.0.1:8000';t.after(()=>{if(previous===undefined)delete process.env.RAG_SERVICE_URL;else process.env.RAG_SERVICE_URL=previous;});
 const good=await askRag({message:'EV?',history:[],catalog_context:{version:1}},async(url,body,options)=>{assert.equal(url,'http://127.0.0.1:8000/chat');assert.equal(body.message,'EV?');assert.equal(options.timeout,12000);return {data:{answer:'Grounded reply',mode:'rag',sources:['source.txt',{}]}};});
 assert.equal(good.answer,'Grounded reply');assert.deepEqual(good.sources,['source.txt']);
 assert.equal(await askRag({message:'EV?'},async()=>{throw new Error('offline');}),null);
 assert.equal(await askRag({message:'EV?'},async()=>({data:{answer:{bad:true}}})),null);
});

test('RAG resolves the legacy local default and explicit remote/disabled settings',()=>{
 assert.equal(ragUrl({env:{NODE_ENV:'development'}}),'http://127.0.0.1:8000');
 assert.equal(ragUrl({env:{NODE_ENV:'test'}}),'');
 assert.equal(ragUrl({env:{NODE_ENV:'production'}}),'');
 assert.equal(ragUrl({env:{NODE_ENV:'development',RAG_SERVICE_URL:''}}),'http://127.0.0.1:8000');
 assert.equal(ragUrl({env:{RAG_ENABLED:'false'}}),'');
 assert.equal(ragUrl({env:{RAG_SERVICE_URL:'https://rag.example.com/'}}),'https://rag.example.com');
});
test('RAG health distinguishes an actual ready service from a configured but unavailable URL',async()=>{
 const ready=await ragHealth({url:'http://synthetic:8000',fresh:true,request:async()=>({data:{ready:true,mode:'rag'}})});assert.equal(ready.ready,true);assert.equal(ready.mode,'rag');
 const unavailable=await ragHealth({url:'http://synthetic:8000',fresh:true,request:async()=>{throw Error('offline');}});assert.equal(unavailable.configured,true);assert.equal(unavailable.ready,false);assert.equal(unavailable.reachable,false);
});
