const path=require('node:path');const {createRequire}=require('node:module');const backendRequire=createRequire(path.join(__dirname,'../backend/package.json'));backendRequire('dotenv').config({path:path.join(__dirname,'../backend/.env')});
const {configuration,accessToken}=require('../backend/services/bookingSheet');
(async()=>{try{const config=configuration();if(!config.spreadsheetId||!config.credentialsPath)throw new Error('Set BOOKING_SHEET_ID and GOOGLE_SERVICE_ACCOUNT_FILE in backend/.env.');
const token=await accessToken(config.credentialsPath);const result=await backendRequire('axios').get(`https://sheets.googleapis.com/v4/spreadsheets/${config.spreadsheetId}?fields=sheets.properties.title`,{headers:{Authorization:`Bearer ${token}`},timeout:10000,maxRedirects:0});
console.log('Google Sheets read access verified. Available tabs:',result.data.sheets.map(sheet=>sheet.properties.title).join(', '));
console.log('ChatMessages is created on the first queued chat sync. Check /dashboard/integrations for confirmed writes.');
}catch(error){console.error('Sheets check failed:',error.response?.status?`Google HTTP ${error.response.status}`:error.message);process.exitCode=1;}})();
