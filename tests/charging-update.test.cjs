const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const installer=path.resolve(__dirname,'../scripts/update-charging-finder.cjs');
const source=fs.readFileSync(installer,'utf8');
const start=source.indexOf('const payload = ')+'const payload = '.length;
const payload=JSON.parse(source.slice(start,source.indexOf(';\nconst args',start)));
function fixture(crlf=false){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ev-repair-test-'));
 const put=(p,text)=>{const target=path.join(root,p);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,text);};
 for(const p of ['package.json','frontend/package.json'])put(p,'{}');
 put('backend/server.js','// fixture only');
 for(const entry of payload.files)if(entry.before){
  const result=spawnSync('git',['cat-file','blob',entry.before],{cwd:path.resolve(__dirname,'..'),encoding:'utf8'});
  if(result.status!==0)throw Error('Fetch history before installer tests: '+result.stderr);
  put(entry.path,crlf?result.stdout.replace(/\r?\n/g,'\r\n'):result.stdout);
 }
 put('backend/.env','KEEP_SECRET=local-only\n');put('rag-service/rag_chain.py','# local implementation\n');
 return{root,put,run:(...args)=>spawnSync(process.execPath,[installer,...args],{cwd:root,encoding:'utf8'}),clean:()=>fs.rmSync(root,{recursive:true,force:true})};
}
test('repair preflight, apply, idempotency and rollback preserve local configuration',()=>{
 const f=fixture();
 try{
  const before=fs.readFileSync(path.join(f.root,'frontend/src/pages/LandingPage.jsx'),'utf8');
  const check=f.run('--check');assert.equal(check.status,0,check.stderr);
  assert.equal(fs.existsSync(path.join(f.root,'.ev-update-backups')),false);
  const apply=f.run('--apply-only');assert.equal(apply.status,0,apply.stderr);
  for(const entry of payload.files)assert.equal(fs.readFileSync(path.join(f.root,entry.path),'utf8'),entry.content);
  assert.equal(fs.readFileSync(path.join(f.root,'backend/.env'),'utf8'),'KEEP_SECRET=local-only\n');
  assert.equal(fs.readFileSync(path.join(f.root,'rag-service/rag_chain.py'),'utf8'),'# local implementation\n');
  const repeat=f.run('--apply-only');assert.equal(repeat.status,0,repeat.stderr);assert.match(repeat.stdout,/already applied/);
  const rollback=f.run('--rollback','latest');assert.equal(rollback.status,0,rollback.stderr);
  assert.equal(fs.readFileSync(path.join(f.root,'frontend/src/pages/LandingPage.jsx'),'utf8'),before);
  assert.equal(fs.existsSync(path.join(f.root,'frontend/src/components/Charging/ChargingStations.jsx')),false);
 }finally{f.clean();}
});
test('repair accepts Windows CRLF source files',()=>{
 const f=fixture(true);try{const result=f.run('--apply-only');assert.equal(result.status,0,result.stderr);}finally{f.clean();}
});
test('repair stops before any writes when a source file has unknown local edits',()=>{
 const f=fixture();try{
  f.put('frontend/src/pages/LandingPage.jsx','/* MY LOCAL EDIT */');
  const dockBefore=fs.readFileSync(path.join(f.root,'backend/server.js'),'utf8');
  const result=f.run('--apply-only');assert.equal(result.status,1);assert.match(result.stderr,/No files changed/);
  assert.equal(fs.readFileSync(path.join(f.root,'backend/server.js'),'utf8'),dockBefore);
  assert.equal(fs.existsSync(path.join(f.root,'.ev-update-backups')),false);
 }finally{f.clean();}
});
test('rollback refuses to overwrite edits made after the repair',()=>{
 const f=fixture();try{
  assert.equal(f.run('--apply-only').status,0);
  f.put('frontend/src/pages/LandingPage.jsx','/* NEW EDIT AFTER UPDATE */');
  const result=f.run('--rollback','latest');assert.equal(result.status,1);assert.match(result.stderr,/Rollback stopped/);
  assert.equal(fs.readFileSync(path.join(f.root,'frontend/src/pages/LandingPage.jsx'),'utf8'),'/* NEW EDIT AFTER UPDATE */');
 }finally{f.clean();}
});
