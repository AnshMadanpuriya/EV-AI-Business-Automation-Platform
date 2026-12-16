const path=require('node:path');
const {createRequire}=require('node:module');
const backendRequire=createRequire(path.join(__dirname,'../backend/package.json'));
backendRequire('dotenv').config({path:path.join(__dirname,'../backend/.env')});
const mongoose=backendRequire('mongoose');
const {provisionAccounts}=require('../backend/services/provisionAccounts');
(async()=>{try{
  await mongoose.connect(process.env.MONGODB_URI||'mongodb://127.0.0.1:27017/tatamotors-ev',{serverSelectionTimeoutMS:10000});
  await require('../backend/models/User').init();
  const accounts=await provisionAccounts();
  console.log('\nSign-in URL: /login. Passwords are printed once here; keep them private.\n');
  for(const account of accounts){console.log(`${account.role.toUpperCase()}\nEmail: ${account.email}\nPassword: ${account.password||'Existing password preserved — use your saved password.'}\n`);}
}catch(error){console.error('Accounts could not be prepared:',error.message);process.exitCode=1;}finally{await mongoose.disconnect();}})();
