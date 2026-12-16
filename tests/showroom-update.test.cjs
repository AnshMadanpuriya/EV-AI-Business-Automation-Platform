const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), zlib = require('node:zlib');
const { spawnSync } = require('node:child_process');
const repo = path.resolve(__dirname, '..');
const installer = path.join(repo, 'scripts/apply-showroom-review.cjs');
const source = fs.readFileSync(installer, 'utf8');
const encoded = source.match(/const encodedPayload = "([A-Za-z0-9+/=]+)";/)[1];
const payload = JSON.parse(zlib.gunzipSync(Buffer.from(encoded, 'base64')).toString('utf8'));
function fixture(crlf = false) {
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ev-showroom-review-'));
 const put=(p,s)=>{const file=path.join(root,p);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,s);};
 for(const f of ['package.json','frontend/package.json'])put(f,'{}');
 for(const entry of payload.files)if(entry.before){const r=spawnSync('git',['cat-file','blob',entry.before],{cwd:repo,encoding:'utf8',maxBuffer:5000000});assert.equal(r.status,0,r.stderr);put(entry.path,crlf?r.stdout.replace(/\r?\n/g,'\r\n'):r.stdout);}
 put('README.md','My local project notes\n');put('.github/workflows/ui-regression.yml','name: KEEP MY CUSTOM CI\n');put('backend/.env','LOCAL_SECRET=preserve\n');put('rag-service/rag_chain.py','# user RAG implementation\n');
 return{root,put,run:(...args)=>spawnSync(process.execPath,[installer,...args],{cwd:root,encoding:'utf8'}),clean:()=>fs.rmSync(root,{recursive:true,force:true})};
}
test('showroom update preserves custom workflow, credentials and RAG through preflight, apply, repeat and rollback',()=>{
 const f=fixture();try{
  const original=fs.readFileSync(path.join(f.root,'backend/server.js'),'utf8');assert.equal(f.run('--check').status,0);assert.equal(fs.existsSync(path.join(f.root,'.ev-update-backups')),false);
  const r=f.run('--apply-only');assert.equal(r.status,0,r.stderr);
  for(const entry of payload.files)assert.equal(fs.readFileSync(path.join(f.root,entry.path),'utf8'),entry.content);
  assert.equal(fs.readFileSync(path.join(f.root,'README.md'),'utf8'),'My local project notes\n');
  assert.equal(fs.readFileSync(path.join(f.root,'.github/workflows/ui-regression.yml'),'utf8'),'name: KEEP MY CUSTOM CI\n');
  assert.equal(fs.readFileSync(path.join(f.root,'backend/.env'),'utf8'),'LOCAL_SECRET=preserve\n');assert.equal(fs.readFileSync(path.join(f.root,'rag-service/rag_chain.py'),'utf8'),'# user RAG implementation\n');
  assert.match(f.run('--apply-only').stdout,/already applied/);const rollback=f.run('--rollback','latest');assert.equal(rollback.status,0,rollback.stderr);
  assert.equal(fs.readFileSync(path.join(f.root,'backend/server.js'),'utf8'),original);assert.equal(fs.existsSync(path.join(f.root,'backend/services/publicLead.js')),false);
 }finally{f.clean();}
});
test('showroom update accepts Windows CRLF files',()=>{const f=fixture(true);try{const r=f.run('--apply-only');assert.equal(r.status,0,r.stderr);}finally{f.clean();}});
test('showroom update refuses unknown runtime edits before any write',()=>{const f=fixture();try{f.put('backend/server.js','// local custom work');const r=f.run('--apply-only');assert.equal(r.status,1);assert.match(r.stderr,/No files changed/);assert.equal(fs.existsSync(path.join(f.root,'backend/services/publicLead.js')),false);assert.equal(fs.existsSync(path.join(f.root,'.ev-update-backups')),false);}finally{f.clean();}});
test('showroom rollback never overwrites newer changes',()=>{const f=fixture();try{assert.equal(f.run('--apply-only').status,0);f.put('frontend/src/utils/loanMath.js','// new edits');const r=f.run('--rollback','latest');assert.equal(r.status,1);assert.match(r.stderr,/Rollback stopped/);}finally{f.clean();}});
test('showroom update accepts the installed pre-recovery revision and includes waveform and database recovery',()=>{
 const f=fixture();try{
  for(const entry of payload.files){const r=spawnSync('git',['show',`7683af782700df1051c78bf873ca449a9b6a9bb8:${entry.path}`],{cwd:repo,encoding:'utf8',maxBuffer:5000000});if(r.status===0)f.put(entry.path,r.stdout);else fs.rmSync(path.join(f.root,entry.path),{force:true});}
  const result=f.run('--apply-only');assert.equal(result.status,0,result.stderr);
  for(const p of ['backend/services/databaseConnection.js','scripts/check-database.cjs','frontend/src/components/Voice/VoiceSignal.jsx','frontend/src/components/Voice/VoiceSignal.css'])assert.equal(fs.readFileSync(path.join(f.root,p),'utf8'),fs.readFileSync(path.join(repo,p),'utf8'));
  assert.match(JSON.parse(fs.readFileSync(path.join(f.root,'package.json'),'utf8')).scripts['check:db'],/check-database/);
 }finally{f.clean();}
});
