'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {prepareEnvironment,ensureOwner,sheetFile}=require('../scripts/cloud-start.cjs');
const base={JWT_SECRET:'x'.repeat(48),MONGODB_URI:'mongodb://example.invalid/test',PORT:'12345'};
const log={info(){},warn(){}};
test('cloud uses a private Python URL and dynamic website port; allowed domain is exact',()=>{
 const env=prepareEnvironment({...base,RAILWAY_PUBLIC_DOMAIN:'test.up.railway.app',FRONTEND_URLS:'https://example.org'});
 assert.equal(env.NODE_ENV,'production');assert.equal(env.RAG_SERVICE_URL,'http://127.0.0.1:8000');assert.equal(env.EV_KNOWLEDGE_API_URL,'http://127.0.0.1:12345/api/ev/context');assert.equal(env.FRONTEND_URLS,'https://example.org,https://test.up.railway.app');
 for(const override of [{PORT:'8000'},{JWT_SECRET:'short'},{MONGODB_URI:''}])assert.throws(()=>prepareEnvironment({...base,...override}));
});
test('cloud owner bootstrap preserves an existing administrator or customer email',async()=>{
 let created=0,closed=0;const mongoose={connect:async()=>{},disconnect:async()=>{closed++;}};
 for(const existing of ['admin','email',null]){
 const User={init:async()=>{},exists:async(query)=>Boolean(existing&&query[existing==='admin'?'role':'email']),create:async()=>{created++;}};
 await ensureOwner({...base,EV_OWNER_EMAIL:'owner@example.org',EV_OWNER_PASSWORD:'fixture-long-secret'},{mongoose,User,log});
 }assert.equal(created,1);assert.equal(closed,3);
});
test('cloud materializes Google secret in a private temp file, cleans it up',()=>{
 const env={GOOGLE_SERVICE_ACCOUNT_JSON:JSON.stringify({type:'service_account',client_email:'example@example.org',private_key:'fixture'})};
 const cleanup=sheetFile(env);try{assert.equal(env.GOOGLE_SERVICE_ACCOUNT_JSON,undefined);assert.equal(fs.statSync(env.GOOGLE_SERVICE_ACCOUNT_FILE).mode&0o777,0o600);assert.equal(JSON.parse(fs.readFileSync(env.GOOGLE_SERVICE_ACCOUNT_FILE)).private_key,'fixture');}finally{cleanup();}assert.equal(fs.existsSync(env.GOOGLE_SERVICE_ACCOUNT_FILE),false);
});
