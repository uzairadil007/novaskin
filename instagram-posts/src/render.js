const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
(async()=>{const b=await chromium.launch();
for(const f of fs.readdirSync(__dirname).filter(f=>/^\d\d-.*\.html$/.test(f))){
 const p=await b.newPage({viewport:{width:1080,height:1350},deviceScaleFactor:1});
 await p.goto('file://'+path.join(__dirname,f));await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(200);
 await p.screenshot({path:path.join(__dirname,'..','nova-skin-post-'+f.replace('.html','.png'))});await p.close();console.log(f)}
await b.close()})();
