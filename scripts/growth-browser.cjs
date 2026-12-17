const pw = require("playwright");
const assert = require("node:assert/strict");
const port = 3387;
const origin = "https://127.0.0.1:" + port;
const next = require("next")({dev:false,hostname:"127.0.0.1",port});
const sizes = [[360,800],[375,812],[390,844],[412,915],[768,1024],[1366,768],[1440,900],[1920,1080]];
async function test(engine) {
  const browser = await pw[engine].launch();
  try {
    const ctx = await browser.newContext({serviceWorkers:"block",ignoreHTTPSErrors:true});
    let calls = 0;
    let success = false;
    await ctx.route("**/*", r => {
      const u = new URL(r.request().url());
      if(u.origin !== origin) return r.abort();
      if(u.pathname.startsWith("/ad-frame")) return r.fulfill({contentType:"text/html",body:"<html></html>"});
      if(u.pathname.startsWith("/api/")) {
        calls++;
        if (success) {
          const video={id:"7123456789012345678",title:"QA example",duration:12,thumbnail:"",author:{username:"sample",nickname:"Sample",avatar:null},stats:{likes:0,comments:0,shares:0,plays:0},quality:"sd",source:"tikwm",downloads:{video:"/api/download"}};
          return r.fulfill({json:{ok:true,video,media:{...video,platform:"tiktok",author:"Sample",videoHd:"/api/download"}}});
        }
        return r.fulfill({status:429,json:{ok:false,error:{code:"RATE_LIMITED",message:"Please try again later."}}});
      }
      return r.continue();
    });
    await ctx.addInitScript(()=>{if(!localStorage.getItem("lamptik-consent"))localStorage.setItem("lamptik-consent","denied")});
    const p = await ctx.newPage();
    p.setDefaultTimeout(6500);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.name));
    for(const route of ["/","/tools"]){
      await p.setViewportSize({width:360,height:800});
      assert.equal((await p.goto(origin+route,{timeout:30000,waitUntil:"domcontentloaded"})).status(),200);
      await p.waitForSelector(route==="/"? "#video-url":"#studio");
      await p.waitForTimeout(600);
      for (const [width,height] of sizes) {
        await p.setViewportSize({width,height});
        await p.waitForTimeout(140);
        const check = await p.evaluate(()=>{
          const input=document.querySelector("#video-url");
          const rect=input?.getBoundingClientRect();
          return [document.documentElement.scrollWidth-innerWidth,Math.round(rect?.top||0),
            !rect||document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)===input];
        });
        console.log(engine,route,width,...check);
        assert(check[0]<=0 && check[2]);
        if(engine==="chromium" && [390,1366].includes(width)) await p.screenshot({path:".scratch/after"+(route==="/"?"":"tools")+width+".png",animations:"disabled"});
      }
      if(route==="/"){
        const field=p.locator("#video-url");
        await field.focus();
        await p.keyboard.press("Tab");
        assert(await field.evaluate(el=>el!==document.activeElement));
        await p.getByText(/Fill example link/).first().click();
        await p.waitForFunction(()=>document.querySelector("#video-url").value.includes("aqz-KE-bpKQ"));
        assert.equal(calls,0);
        await field.fill("invalid");
        await field.press("Enter");
        assert.equal(calls,0);
        await field.fill("https://www.tiktok.com/@sample/video/7123456789012345678");
        await field.press("Enter");
        await p.waitForTimeout(1200);
        assert.equal(calls,1);
        assert.equal(await field.getAttribute('aria-invalid'),'true');
        assert(await p.evaluate(()=>!Object.keys(sessionStorage).some(k=>k.startsWith("lamptik_last_result")) && !(window.dataLayer||[]).some(v=>v[1]==="resolve_request")));
        await p.evaluate(()=>{localStorage.setItem("lamptik-consent","granted");localStorage.setItem("lamptik-visit-day","2020-01-01")});
        success=true;
        await p.evaluate(()=>window.dispatchEvent(new CustomEvent("lamptik:consent",{detail:"granted"})));
        await field.fill("https://www.tiktok.com/@sample/video/7123456789012345679");
        await field.press("Enter");
        const restore=p.getByLabel(/Restore this link/);
        await restore.waitFor();
        const remembered=()=>p.evaluate(()=>!!sessionStorage.getItem("lamptik_last_result_/"));
        assert.equal(await remembered(),false);
        await restore.check();
        assert.equal(await remembered(),true);
        await p.reload({waitUntil:"domcontentloaded",timeout:30000});
        await restore.waitFor();
        assert(await restore.isChecked());
        await restore.uncheck();
        assert.equal(await remembered(),false);
        await p.evaluate(()=>localStorage.setItem("lamptik-visit-day","2020-01-01"));
      }
    }
    const tab = title=>p.locator("#studio").getByRole("button",{name:title,exact:true}).click();
    const output=()=>p.locator("#estimate output").innerText();
    assert.match(await output(),/9:16.*60.96/);
    await tab("Caption length");
    await p.locator("#studio textarea").fill("🌻A");
    assert.match(await output(),/^2 characters/);
    await tab("Sponsorship");
    assert.match(await output(),/200.*140/);
    await tab("File details");
    await p.locator("#studio input[type=file]").setInputFiles({name:"invalid.mp4",mimeType:"video/mp4",buffer:Buffer.from("invalid")});
    await p.waitForFunction(()=>document.querySelector("#estimate output").innerText.includes("Unsupported"));
    if (process.env.QA_MP4) {
      await p.locator("#studio input[type=file]").setInputFiles(process.env.QA_MP4);
      await p.waitForFunction(()=>/\u00d7|Unsupported|Choose a video/.test(document.querySelector("#estimate output").innerText));
      console.log(engine,"metadata",await output());
    }
    await tab("Content calendar");
    await p.locator("#studio input[type=date]").fill("2027-01-01");
    assert.match(await output(),/2027-01-07/);
    for(let i=0;i<2;i++)await tab("Review result");
    const counts=await p.evaluate(()=>["return_visit","creator_tool_completed"].map(name=>(window.dataLayer||[]).filter(v=>v[1]===name).length));
    console.log(engine,"consented event counts",counts,"errors",errors);
    assert.deepEqual(counts,[1,(await p.evaluate(()=>(window.dataLayer||[]).some(v=>v[1]==="creator_tool_completed" && v[2].tool==="File details")))?2:1]);
    assert.equal(errors.length,0);
  } finally {await browser.close()}
}
(async()=>{
  await next.prepare();
  const fs=require("node:fs");
  const server=require("node:https").createServer({
    key:fs.readFileSync(process.env.QA_TLS_KEY),
    cert:fs.readFileSync(process.env.QA_TLS_CERT),
  },next.getRequestHandler());
  await new Promise(r=>server.listen(port,"127.0.0.1",r));
  let failed=false;
  for(const e of ["chromium","firefox","webkit"]){
    try {await test(e)} catch(err){failed=true;console.log(e,err.name,err.message.slice(0,130).replace(/https?:\S+/g,"[url]"),err.stack.split("\n").find(s=>s.includes("growth-browser.cjs")))}
  }
  server.close();
  await next.close();
  process.exit(failed?1:0);
})().catch(e=>{console.error(e.name);process.exit(1)});
