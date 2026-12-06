// Run from the app root. Reuse an existing Playwright installation and Chrome.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.json':'application/json','.png':'image/png','.ttf':'font/ttf'};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
});
(async()=>{let browser;try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const page=await browser.newPage({viewport:{width:1920,height:1080},acceptDownloads:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`http://127.0.0.1:${server.address().port}/video/player.html`);await page.evaluate(()=>window.ready);
 const download=page.waitForEvent('download',{timeout:120000});
 const recording=page.evaluate(()=>window.run(true));
 const result=await download;await recording;
 const out=path.resolve(process.argv[2]||'dist/pamasko-wheel-tutorial-en.webm');fs.mkdirSync(path.dirname(out),{recursive:true});await result.saveAs(out);
 const config=JSON.parse(fs.readFileSync(path.join(root,'video/tutorial.json'),'utf8'));
 require('./finalize-webm.cjs')(out,config.scenes.reduce((sum,scene)=>sum+scene.seconds,0));
 if(errors.length)throw Error(errors.join('\n'));
 console.log(`Rendered screenshot tutorial: ${out} (${fs.statSync(out).size} bytes)`);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}})().catch(e=>{console.error(e);process.exitCode=1});
