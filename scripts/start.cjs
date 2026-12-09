#!/usr/bin/env node
const fs=require('node:fs');
const path=require('node:path');
const {spawn,spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
function localRagTarget(value){try{const url=new URL(value);return url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&url.pathname==='/'?url:null;}catch{return null;}}
function pythonCandidates(base=root,platform=process.platform,env=process.env){
 const executable=platform==='win32'?['Scripts','python.exe']:['bin','python'];
 const folders=[env.VIRTUAL_ENV,path.join(base,'.venv'),path.join(base,'rag-service','.venv')].filter(Boolean);
 const candidates=folders.map(folder=>({command:path.join(folder,...executable),args:[]})).filter(item=>fs.existsSync(item.command));
 candidates.push({command:'python',args:[]});if(platform==='win32')candidates.push({command:'py',args:['-3']});
 return candidates;
}
function readyPython(){
 const code="import importlib.util as u; import sys; sys.exit(0 if all(u.find_spec(x) for x in ['uvicorn','fastapi','dotenv','langchain_chroma','langchain_mistralai']) else 1)";
 return pythonCandidates().find(item=>{const result=spawnSync(item.command,[...item.args,'-X','utf8','-c',code],{cwd:root,stdio:'ignore',timeout:10000});return !result.error&&result.status===0;});
}
async function startLocalRag({env=process.env,url,probe,findPython=readyPython,launch=spawn}={}){
 const target=localRagTarget(url);
 if (!target || env.RAG_AUTOSTART==='false' || env.NODE_ENV==='production'&&env.RAG_AUTOSTART!=='true') return null;
 const health=await probe({url,fresh:true});
 if (health.reachable){console.log(`Python assistant already running (${health.mode}).`);return null;}
 const python=findPython();
 if (!python){console.warn('Python RAG not started: required packages were not found in your Python environment.');console.warn('Activate your existing .venv, run: python -m pip install -r rag-service/requirements.txt, then npm start.');return null;}
 const child=launch(python.command,[...python.args,'-X','utf8','-m','uvicorn','app:app','--app-dir',path.join(root,'rag-service'),'--host','127.0.0.1','--port',target.port||'80'],{cwd:root,stdio:'inherit',env:{...process.env,...env,PYTHONUTF8:'1'}});
 console.log(`Launching Python RAG service at ${url}. Your rag_chain.py and env files are preserved.`);
 return child;
}
async function main(){
 require('../backend/node_modules/dotenv').config({path:path.join(root,'backend/.env')});
 const {ragUrl,ragHealth}=require('../backend/services/ragGateway');
 const children=new Set();let stopping=false;
 function track(child,label){if(!child)return;children.add(child);child.once('error',()=>console.error(`${label} could not start. Check the displayed configuration instructions.`));child.once('exit',code=>{children.delete(child);if(label==='Python RAG'&&!stopping)console.warn('Python RAG stopped. Review the Python error above; Node chat fallback is still available.');if(label==='Website'&&!stopping)stop(code||0);});}
 function stop(code=0){if(stopping)return;stopping=true;for(const child of children)child.kill();const timer=setTimeout(()=>process.exit(code),3000);timer.unref();process.exitCode=code;}
 process.on('SIGINT',()=>stop(0));process.on('SIGTERM',()=>stop(0));
 const website=spawn(process.execPath,[path.join(root,'backend/server.js')],{cwd:root,stdio:'inherit',env:process.env});track(website,'Website');
 try {const rag=await startLocalRag({url:ragUrl(),probe:ragHealth});if(stopping)rag?.kill();else track(rag,'Python RAG');}catch{console.warn('Python RAG startup failed. Run npm run rag:start to see the Python error.');}
}
if(require.main===module)void main().catch(()=>{console.error('Startup failed. Review Node and Python configuration.');process.exitCode=1;});
module.exports={localRagTarget,startLocalRag,readyPython};
