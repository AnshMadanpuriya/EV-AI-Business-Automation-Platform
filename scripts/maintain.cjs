#!/usr/bin/env node
// Run from the project root: npm run maintain -- --accounts --publish --start
const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');const flags=new Set(process.argv.slice(2));
function run(command,args,options={}){const result=spawnSync(command,args,{cwd:root,encoding:'utf8',stdio:options.capture?'pipe':'inherit',shell:process.platform==='win32'&&command==='npm',...options});if(result.error||result.status!==0)throw new Error(`${command} ${args.join(' ')} failed. Local work and env files were preserved. A completed local commit may remain if push failed.`);return result.stdout?.trim()||'';}
const npm=args=>run('npm',args,{env:{...process.env,MONGOMS_DISABLE_POSTINSTALL:'1'}});
const {publishable,scanText,isRequestedOrigin}=require('./maintenance-policy.cjs');
function candidates(){
 const names=new Set([...run('git',['diff','--name-only','--no-renames','HEAD'],{capture:true}).split('\n'),...run('git',['ls-files','--others','--exclude-standard'],{capture:true}).split('\n')].filter(Boolean));
 return [...names].filter(publishable);
}
function scan(files){for(const file of files){const full=path.join(root,file);if(fs.existsSync(full))scanText(file,fs.readFileSync(full,'utf8'));}}
function hashes(files){return JSON.stringify(files.map(file=>[file,fs.existsSync(path.join(root,file))?crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex'):null]));}
(async()=>{try{
 if([...flags].some(flag=>!['--accounts','--publish','--start'].includes(flag)))throw new Error('Supported flags: --accounts --publish --start');
 const [major,minor]=process.versions.node.split('.').map(Number);if(major<22||major===22&&minor<12)throw new Error('Use Node.js 22.12 or newer.');
 const files=flags.has('--publish')?candidates():[];scan(files);const before=hashes(files);
 npm(['ci','--include=dev']);npm(['--prefix','backend','ci','--include=dev']);npm(['--prefix','frontend','ci','--include=dev']);npm(['run','setup']);run('npm',['run','verify'],{env:{...process.env,REACT_APP_API_URL:'',MONGOMS_DISABLE_POSTINSTALL:'1'}});
 if(flags.has('--publish')){
   if(before!==hashes(files))throw new Error('Source changed during checks. Run maintain again before publishing.');
   const staged=run('git',['diff','--cached','--name-only'],{capture:true}).split('\n').filter(Boolean);
   if(staged.some(file=>!files.includes(file)))throw new Error('Unrelated or environment files are already staged. Unstage those files before publishing.');
   const remote=run('git',['remote','get-url','origin'],{capture:true});if(!isRequestedOrigin(remote))throw new Error('The origin is not the requested EV repository. Review it before publishing.');
   if(files.length){
     const branch=`updates/ev-${new Date().toISOString().replace(/[^0-9]/g,'').slice(0,14)}`;
     run('git',['switch','-c',branch]);run('git',['add','--all','--',...files]);scan(files);run('git',['commit','-m','Verify EV support layout, message sync and account access']);run('git',['push','-u','origin',branch]);
     console.log(`Review on GitHub: https://github.com/AnshMadanpuriya/EV-AI-Business-Automation-Platform/tree/${branch}`);
   }else{
     const branch=run('git',['branch','--show-current'],{capture:true});if(!branch.startsWith('updates/ev-'))throw new Error('No verified local source changes to publish.');run('git',['push','-u','origin',branch]);
   }
 }
 if(flags.has('--accounts'))npm(['run','accounts:setup']);
 console.log('Checks/build complete. Google Sheets delivery is verified only when the dashboard reports synced.');
 if(flags.has('--start'))npm(['start']);
}catch(error){console.error(`Stopped: ${error.message}`);process.exitCode=1;}})();
