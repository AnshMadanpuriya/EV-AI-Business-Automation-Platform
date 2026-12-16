const test=require('node:test');const assert=require('node:assert/strict');
const {writeMessages,HEADERS}=require('../services/chatSheet');
const config={spreadsheetId:'fixture_chat_sheet',tab:'ChatMessages'};
const event={eventId:'event-1',sessionId:'session-1',question:'=IMPORTXML("x")',answer:'Answer',mode:'rag',sources:['https://example.com'],createdAt:new Date()};
test('chat sheet creates a dedicated tab and writes user text with RAW values',async()=>{
 const calls=[];const request=async options=>{calls.push(options);const url=decodeURIComponent(options.url);return {data:options.method==='GET'&&url.includes('A1:G1')?{values:[]}:{}};};
 await writeMessages([event],{config,token:'test',request});
 assert.ok(calls.some(call=>call.data?.requests?.[0]?.addSheet?.properties?.title==='ChatMessages'));
 const append=calls.find(call=>call.url.includes(':append'));assert.equal(append.data.values[0][2],event.question);assert.ok(append.url.includes('valueInputOption=RAW'));
});
test('chat retries update matching event IDs instead of appending duplicate rows',async()=>{
 const calls=[];const request=async options=>{calls.push(options);const url=decodeURIComponent(options.url);return {data:options.method==='GET'?url.includes('fields=')?{sheets:[{properties:{title:'ChatMessages'}}]}:url.includes('A1:G1')?{values:[HEADERS]}:{values:[[event.eventId]]}:{}};};
 await writeMessages([event],{config,token:'test',request});
 assert.equal(calls.some(call=>call.url.includes(':append')),false);const update=calls.find(call=>call.url.includes('/values:batchUpdate'));assert.equal(update.data.valueInputOption,'RAW');assert.ok(update.data.data[0].range.endsWith('A2:G2'));
});
test('chat sheet refuses an unrelated existing header layout',async()=>{
 const request=async options=>({data:options.url.includes('fields=')?{sheets:[{properties:{title:'ChatMessages'}}]}:{values:[['Unrelated private data']]}});
 await assert.rejects(writeMessages([event],{config,token:'test',request}),/headers differ/);
});
