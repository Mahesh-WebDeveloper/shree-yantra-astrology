import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const names=['01-hero-overview','02-daily-rashifal','03-janam-kundli','04-palmistry','05-panchang-choghadiya','06-shubh-muhurat','07-baby-naamkaran','08-bhakti-library','00-feature-graphic'];
const variant=process.argv.find(a=>a.startsWith('--variant='))?.split('=')[1];
if(variant&&!['playstore','social'].includes(variant))throw Error('Use playstore or social');
const server=createServer(async(req,res)=>{
 try{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep))throw Error();const body=await readFile(file);res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.ttf':'font/ttf'})[path.extname(file)]||'application/octet-stream');res.end(body)}catch{res.writeHead(404).end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
const browser=await chromium.launch({channel:process.env.CHROME_PATH?undefined:'chrome',executablePath:process.env.CHROME_PATH});
try{for(const mode of variant?[variant]:['playstore','social']){
const dir=path.join(root,'output',mode);await mkdir(dir,{recursive:true});
for(const [i,name] of names.entries()){
 const wide=i===8;if(wide&&mode==='social')continue;
 const page=await browser.newPage({viewport:{width:wide?1024:540,height:wide?500:960},deviceScaleFactor:wide?1:2});
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html?i='+i+'&variant='+mode);
 await page.waitForSelector('html[data-ready]');await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(im=>im.decode()));});
 await page.screenshot({path:path.join(dir,name+'.png')});await page.close();
}}}finally{await browser.close()}
}finally{server.close()}
