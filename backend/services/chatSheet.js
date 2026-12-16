const axios = require('axios');
const { configuration, accessToken } = require('./bookingSheet');
const HEADERS = ['Event ID','Session ID','User Message','Assistant Reply','Answer Mode','Sources','Created At'];
const chatConfiguration = () => ({ ...configuration(), tab: process.env.CHAT_SHEET_TAB || 'ChatMessages' });
const cache = new Map();
const row = event => [event.eventId,event.sessionId,event.question,event.answer,event.mode || '',(event.sources || []).join('\n'),new Date(event.createdAt).toISOString()].map(value => String(value ?? ''));
async function writeMessages(events, { config = chatConfiguration(), token, request = axios.request } = {}) {
  if (!events.length) return;
  if (!/^[A-Za-z0-9_-]+$/.test(config.spreadsheetId) || !config.tab || config.tab.length > 100) throw new Error('Invalid chat sheet configuration');
  const auth = token || await accessToken(config.credentialsPath);
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${config.spreadsheetId}`;
  const a1 = suffix => `'${config.tab.replace(/'/g,"''")}'!${suffix}`;
  const call = async (method,url,data) => (await request({ method,url,data,headers:{Authorization:`Bearer ${auth}`},timeout:10000,maxRedirects:0,maxContentLength:5_000_000 })).data;
  const layoutKey = `${config.spreadsheetId}:${config.tab}`;
  try {
    if (!cache.has(layoutKey) || cache.get(layoutKey) < Date.now() || token) {
      const metadata = await call('GET',`${base}?fields=sheets.properties.title`);
      const exists = metadata.sheets?.some(sheet => sheet.properties?.title === config.tab);
      if (!exists) await call('POST',`${base}:batchUpdate`,{requests:[{addSheet:{properties:{title:config.tab}}}]});
      const header = (await call('GET',`${base}/values/${encodeURIComponent(a1('A1:G1'))}`)).values?.[0] || [];
      if (!header.length) await call('PUT',`${base}/values/${encodeURIComponent(a1('A1:G1'))}?valueInputOption=RAW`,{values:[HEADERS]});
      else if (JSON.stringify(header)!==JSON.stringify(HEADERS)) throw new Error('Chat sheet headers differ; select a dedicated ChatMessages tab');
      cache.set(layoutKey,Date.now()+300000);
    }
    const ids = (await call('GET',`${base}/values/${encodeURIComponent(a1('A2:A'))}`)).values || [];
    const positions = new Map(ids.map((value,index)=>[value[0],index+2]));
    const existing=[],fresh=[];
    for (const event of events) {
      const position = positions.get(event.eventId);
      if (position) existing.push({range:a1(`A${position}:G${position}`),values:[row(event)]});
      else fresh.push(row(event));
    }
    if (existing.length) await call('POST',`${base}/values:batchUpdate`,{valueInputOption:'RAW',data:existing});
    if (fresh.length) await call('POST',`${base}/values/${encodeURIComponent(a1('A:G'))}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,{values:fresh});
  } catch (error) { cache.delete(layoutKey);throw error; }
}
module.exports = { HEADERS, row, writeMessages, chatConfiguration };
