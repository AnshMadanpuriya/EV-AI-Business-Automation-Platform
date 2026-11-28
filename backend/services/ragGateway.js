const axios = require('axios');
const fs = require('node:fs');
const path = require('node:path');
function ragUrl() {
  if (process.env.RAG_SERVICE_URL !== undefined) return process.env.RAG_SERVICE_URL.replace(/\/$/,'');
  if (process.env.NODE_ENV === 'test') return '';
  const file=path.resolve(__dirname,'../../frontend/.env');
  if (!fs.existsSync(file)) return '';
  return (require('dotenv').parse(fs.readFileSync(file)).REACT_APP_RAG_API_URL || '').replace(/\/$/,'');
}
async function askRag({message,history,catalog_context}, request=axios.post) {
  const url=ragUrl();
  if (!url) return null;
  try {
    const response=await request(`${url}/chat`,{message,history,catalog_context},{timeout:12000,maxRedirects:0,maxContentLength:200000});
    const data=response.data;
    if (typeof data.answer!=='string' || !data.answer.trim() || data.answer.length>40000) return null;
    return {...data, mode:['rag','catalog','mistral','live-retrieval'].includes(data.mode)?data.mode:'rag', sources:Array.isArray(data.sources)?data.sources.filter(source=>typeof source==='string').slice(0,8):[], notice:typeof data.notice==='string'?data.notice:''};
  } catch { return null; }
}
module.exports={askRag,ragUrl};
