const sharp=require('sharp'); const {firefox,chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const origin='http://127.0.0.1:3568';
(async()=>{
let failures=[];
for (let engine of [firefox,chromium,webkit]){
let b;try{b=await engine.launch();let ctx=await b.newContext({viewport:{width:320,height:844},serviceWorkers:"block"});await ctx.addInitScript(()=>{localStorage.setItem("lamptik-consent-v2","denied");localStorage.setItem("lamptik-ad-choice-v2","denied")}); await ctx.route('**/*',async r=>{if(!r.request().url().startsWith(origin+'/'))return r.abort();if(r.request().resourceType()!=='document')return r.continue(); const response=await r.fetch();const headers=response.headers(); headers['content-security-policy']=(headers['content-security-policy']||'').replace('upgrade-insecure-requests','');return r.fulfill({response,headers})});let p=await ctx.newPage();p.setDefaultTimeout(10000);
p.on('pageerror',e=>failures.push(engine.name()+':'+e.message.slice(0,100)));
let paths=['/','/download-videos-canada','/download-videos-united-kingdom','/download-videos-germany','/download-videos-united-states','/download-videos-australia','/subtitle-timing-editor','/instagram-reels-audio','/tiktok-video-download-iphone','/facebook-reels-downloader','/tiktok-photo-downloader','/tiktok-safe-zone-checker'];
let widths=[320,360,390,412,768,1024,1366,1440,1920],checks=0;
for(let path of paths){
let res=await p.goto(origin+path,{waitUntil:'load'});assert.equal(res.status(),200);await p.locator('h1').first().waitFor();let can=await p.locator('link[rel=canonical]').getAttribute('href');assert.equal(new URL(can).pathname,path);
for(let width of widths){await p.setViewportSize({width,height:844});await p.waitForTimeout(125);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));let extra=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(extra>1&&width===320&&path==="/")console.log(await p.evaluate(()=>[innerWidth,document.documentElement.clientWidth,Array.from(document.querySelectorAll("body *")).filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,6).map(e=>[e.tagName,e.className.toString().slice(0,40),e.getBoundingClientRect().right]) ]));if(extra>1)failures.push([engine.name(),path,width,extra]);checks++;
if(path==='/')assert(await p.locator('main a[href="/download-videos-canada"]').first().isVisible());
}
if(path.endsWith('checker')){await p.waitForTimeout(1000); const btn=name=>p.getByRole('button',{name,exact:true});
 const dl=btn('Download overlay PNG');
 await dl.waitFor();
 await p.waitForTimeout(1200);
 const download=async(id,top,bottom,right)=>{
 const [d]=await Promise.all([p.waitForEvent('download'),dl.click()]);
 assert.equal(d.suggestedFilename(),'lamptik-'+id+'-safe-zone-1080x1920.png');
 const {data,info}=await sharp(await d.path()).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 assert.equal(info.width,1080);assert.equal(info.height,1920);
 const alpha=(x,y)=>data[4*(y*1080+x)+3];
 assert.equal(alpha(540,960),0);
 assert.equal(alpha(540,50)>0,top);assert.equal(alpha(540,1800)>0,bottom);assert.equal(alpha(1000,800)>0,right);
 console.log(engine.name(),id,top,bottom,right,'passed');
 };
 const panel=dl.locator('xpath=ancestor::div[contains(@class,"panel")][1]');
 await download('tiktok',true,true,true);
 await p.locator('input[type=file][accept="image/*"]').setInputFiles({name:'private.png',mimeType:'image/png',buffer:await sharp({create:{width:36,height:64,channels:3,background:'green'}}).png().toBuffer()});
 await p.getByAltText('Frame preview with safe-zone overlay').waitFor();
 for(const [name,id] of [['Instagram Reels','reels'],['YouTube Shorts','shorts']]){
 await panel.getByRole('button',{name,exact:true}).click();await download(id,true,true,true);
 }
 let toggles=panel.locator('li button[aria-pressed]');
 assert.equal(await toggles.count(),3);
 await toggles.nth(0).click();await download('shorts',true,true,false);
 await toggles.nth(1).click();await toggles.nth(2).click();assert(await dl.isDisabled());
 await toggles.nth(2).click();await download('shorts',true,false,false);
}
if(path.endsWith('canada')){let o=p.locator('output').filter({hasText:'saves'}).first();await o.waitFor();await p.waitForTimeout(1200);assert.match(await o.innerText(),/22.10 MB/);await p.getByLabel('HD (MB)').fill("2,50");await p.getByLabel('Clips',{exact:true}).fill('2');console.log(await o.innerText());await p.getByText(/SD saves 3.00 MB/).waitFor();await p.getByLabel('Clips',{exact:true}).fill('-1');await p.getByText(/Enter 1 to 99,999/).waitFor()}
}console.log(engine.name(),checks,"viewport checks");}catch(e){failures.push([engine.name(),e.message.slice(0,220)])}finally{if(b)await b.close()}}
console.log("issues",JSON.stringify(failures.slice(0,12)));process.exit(failures.length?1:0)})().catch(e=>{console.error(e);process.exit(1)})

