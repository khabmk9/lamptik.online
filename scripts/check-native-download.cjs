const {chromium}=require("playwright"),fs=require("node:fs"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const port=3495,origin="http://127.0.0.1:"+port;
const app=require("next")({dev:false,hostname:"127.0.0.1",port});
const media="https://developer.mozilla.org/shared-assets/videos/flower.mp4";
// Map only this QA process's synthetic destination to the licensed sample.
const https=require("node:https"),original=https.request;
const testMedia="https://fixture.tiktokcdn.com/flower.mp4";
https.request=(url,opts,cb)=>original(url.href===testMedia?new URL(media):url,opts,cb);
const link="/api/download?kind=video&platform=tiktok&u="+encodeURIComponent(testMedia);
async function test(channel){
  const browser=await chromium.launch({channel,headless:true});
  try{
    const page=await browser.newPage({acceptDownloads:true,serviceWorkers:"block"});
    await page.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.goto(origin+"/test");
    const [item]=await Promise.all([page.waitForEvent("download",{timeout:45000}),page.locator("a").click()]);
    const path=await item.path();
    const hash=crypto.createHash("sha256");
    for await(const chunk of fs.createReadStream(path))hash.update(chunk);
    assert.equal(hash.digest("hex"),"0cd83d944a6ca7822b4a8306cecc60a36e859b041f6702c6a1ad9ead78924451");
    await page.locator("input").setInputFiles(path);
    const details=await page.evaluate(async()=>{
      const v=document.createElement("video");
      const file=document.querySelector("input").files[0];
      const url=URL.createObjectURL(file);
      try{
        return await new Promise(resolve=>{
          const timeout=setTimeout(()=>resolve(null),6000);
          v.onloadeddata=()=>{clearTimeout(timeout);resolve([v.videoWidth,v.videoHeight,v.duration])};
          v.onerror=()=>{clearTimeout(timeout);resolve(null)};
          v.src=url;
        });
      }finally{URL.revokeObjectURL(url)}
    });
    console.log(channel,fs.statSync(path).size,"SHA matched",details);
    assert(details?.[0]>0);
  }finally{await browser.close()}
}
(async()=>{
 await app.prepare();
 const handle=app.getRequestHandler();
 const server=require("node:http").createServer((req,res)=>{
   if(req.url==="/test"){res.setHeader("Content-Type","text/html");res.end('<a href="'+link+'">Save owned example</a><input type="file">');return}
   return handle(req,res);
 });
 await new Promise(r=>server.listen(port,"127.0.0.1",r));
 let failed=false;
 for(const channel of ["chrome","msedge"]){
   try{await test(channel)}catch(e){failed=true;console.log(channel,e.name,e.code||"unverified")}
 }
 server.close();await app.close();process.exit(failed?1:0);
})()
