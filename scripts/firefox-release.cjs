const {firefox}=require('playwright'),assert=require('node:assert/strict');
const origin='http://127.0.0.1:3568';
(async()=>{
let failures=[];
for (let engine of [firefox]){
let b;try{b=await engine.launch();let ctx=await b.newContext({viewport:{width:320,height:844},serviceWorkers:"block"});await ctx.addInitScript(()=>{localStorage.setItem("lamptik-consent-v2","denied");localStorage.setItem("lamptik-ad-choice-v2","denied")});await ctx.route('**/*',r=>r.request().url().startsWith(origin+"/")?r.continue():r.abort());let p=await ctx.newPage();p.setDefaultTimeout(10000);
p.on('pageerror',e=>failures.push(engine.name()+':'+e.message.slice(0,100)));
let paths=['/','/download-videos-canada','/download-videos-united-kingdom','/download-videos-germany','/download-videos-united-states','/download-videos-australia','/subtitle-timing-editor','/instagram-reels-audio','/tiktok-video-download-iphone','/facebook-reels-downloader','/tiktok-photo-downloader'];
let widths=[320,360,390,412,768,1024,1366,1440,1920],checks=0;
for(let path of paths){
let res=await p.goto(origin+path,{waitUntil:'load'});assert.equal(res.status(),200);await p.locator('h1').first().waitFor();let can=await p.locator('link[rel=canonical]').getAttribute('href');assert.equal(new URL(can).pathname,path);
for(let width of widths){await p.setViewportSize({width,height:844});await p.waitForTimeout(125);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));let extra=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(extra>1&&width===320&&path==="/")console.log(await p.evaluate(()=>[innerWidth,document.documentElement.clientWidth,Array.from(document.querySelectorAll("body *")).filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,6).map(e=>[e.tagName,e.className.toString().slice(0,40),e.getBoundingClientRect().right]) ]));if(extra>1)failures.push([engine.name(),path,width,extra]);checks++;
if(path==='/')assert(await p.locator('main a[href="/download-videos-canada"]').first().isVisible());
}
if(path.endsWith('canada')){let o=p.locator('output').filter({hasText:'saves'}).first();await o.waitFor();await p.waitForTimeout(1200);assert.match(await o.innerText(),/22.10 MB/);await p.getByLabel('HD (MB)').fill("2,50");await p.getByLabel('Clips',{exact:true}).fill('2');console.log(await o.innerText());await p.getByText(/SD saves 3.00 MB/).waitFor();await p.getByLabel('Clips',{exact:true}).fill('-1');await p.getByText(/Enter 1 to 99,999/).waitFor()}
}console.log(engine.name(),checks,"viewport checks");}catch(e){failures.push([engine.name(),e.message.slice(0,220)])}finally{if(b)await b.close()}}
console.log("issues",JSON.stringify(failures.slice(0,12)));process.exit(failures.length?1:0)})().catch(e=>{console.error(e);process.exit(1)})

