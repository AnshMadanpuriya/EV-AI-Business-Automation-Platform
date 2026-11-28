const test=require('node:test');const assert=require('node:assert/strict');
const {askRag}=require('../services/ragGateway');
test('server RAG gateway retains text/context and handles unavailable or malformed providers',async t=>{
 const previous=process.env.RAG_SERVICE_URL;process.env.RAG_SERVICE_URL='http://127.0.0.1:8000';t.after(()=>{if(previous===undefined)delete process.env.RAG_SERVICE_URL;else process.env.RAG_SERVICE_URL=previous;});
 const good=await askRag({message:'EV?',history:[],catalog_context:{version:1}},async(url,body,options)=>{assert.equal(url,'http://127.0.0.1:8000/chat');assert.equal(body.message,'EV?');assert.equal(options.timeout,12000);return {data:{answer:'Grounded reply',mode:'rag',sources:['source.txt',{}]}};});
 assert.equal(good.answer,'Grounded reply');assert.deepEqual(good.sources,['source.txt']);
 assert.equal(await askRag({message:'EV?'},async()=>{throw new Error('offline');}),null);
 assert.equal(await askRag({message:'EV?'},async()=>({data:{answer:{bad:true}}})),null);
});
