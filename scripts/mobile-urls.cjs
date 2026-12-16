const os=require('node:os');
function mobileUrls(port){const urls=[];try{for(const addresses of Object.values(os.networkInterfaces()))for(const info of addresses||[])if(info.family==='IPv4'&&!info.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(info.address))urls.push(`http://${info.address}:${port}`);}catch{}return [...new Set(urls)];}
module.exports={mobileUrls};
