const axios = require('axios');
const fs = require('node:fs');
const path = require('node:path');
function ragUrl({ env = process.env, root = path.resolve(__dirname,'../..') } = {}) {
  if (env.RAG_ENABLED === 'false') return '';
  if (env.RAG_SERVICE_URL?.trim()) return env.RAG_SERVICE_URL.trim().replace(/\/$/,'');
  if (env.REACT_APP_RAG_API_URL) return env.REACT_APP_RAG_API_URL.trim().replace(/\/$/,'');
  const names = [`.env.${env.NODE_ENV || 'development'}.local`,'.env.local',`.env.${env.NODE_ENV || 'development'}`,'.env'];
  if (env.NODE_ENV !== 'test') for (const name of names) {
    const file = path.join(root,'frontend',name);
    if (!fs.existsSync(file)) continue;
    const values = require('dotenv').parse(fs.readFileSync(file));
    if (values.REACT_APP_RAG_API_URL?.trim()) return values.REACT_APP_RAG_API_URL.trim().replace(/\/$/,'');
  }
  return env.NODE_ENV === 'test' || env.NODE_ENV === 'production' ? '' : 'http://127.0.0.1:8000';
}
let healthCache;
async function ragHealth({ url = ragUrl(), request = axios.get, fresh = false } = {}) {
  if (!url) return { configured:false, reachable:false, ready:false, mode:'offline' };
  if (!fresh && healthCache?.url === url && healthCache.until > Date.now()) return healthCache.value;
  let value;
  try {
    const {data} = await request(`${url}/health`,{ timeout:1500,maxRedirects:0,maxContentLength:16000 });
    value = {configured:true,reachable:true,ready:data.ready === true,mode:['rag','catalog','mistral','live-retrieval'].includes(data.mode)?data.mode:'setup-required'};
  } catch { value = {configured:true,reachable:false,ready:false,mode:'offline'}; }
  healthCache = {url,until:Date.now()+3000,value};
  return value;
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
module.exports={askRag,ragUrl,ragHealth};
