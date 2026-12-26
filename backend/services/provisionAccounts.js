const crypto=require('node:crypto');
const User=require('../models/User');
const ACCOUNTS=[{role:'admin',name:'EV Owner',email:'admin@ev-platform.test'},{role:'manager',name:'EV Manager',email:'manager@ev-platform.test'},{role:'user',name:'EV Test Customer',email:'client@ev-platform.test'}];
async function provisionAccounts({reset=false,accounts=ACCOUNTS}={}) {
  const result=[];
  for(const account of accounts){
    const existing=await User.findOne({email:account.email});
    if(existing){
      if(existing.role!==account.role) throw new Error(`Account role differs for ${account.email}; review it manually.`);
      if(reset) throw new Error('Password resets require an explicit account-specific command; no account was changed.');
      result.push({...account,created:false,password:null});continue;
    }
    const password=crypto.randomBytes(18).toString('base64url');
    await User.create({...account,password});
    result.push({...account,created:true,password});
  }
  return result;
}
module.exports={provisionAccounts,ACCOUNTS};
