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
    const mediaMethods=[];
    const payload=Buffer.alloc(8192,42);
    await ctx.route("**/*", r => {
      const u = new URL(r.request().url());
      if(u.origin !== origin) return r.abort();
      if(u.pathname.startsWith("/ad-frame")) return r.fulfill({contentType:"text/html",body:"<html></html>"});
      if(u.pathname==="/api/download"){
        mediaMethods.push(r.request().method());
        if(r.request().method()==="HEAD")return r.fulfill({status:429});
        return r.fulfill({status:200,contentType:"video/mp4",headers:{"Content-Disposition":"attachment; filename=test.mp4"},body:payload});
      }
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
    await ctx.addInitScript(()=>{if(!localStorage.getItem("lamptik-consent-v2"))localStorage.setItem("lamptik-consent-v2","denied")});
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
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
        assert.equal(await p.getByText(/Fill example link/).count(),1);
        await field.fill("https://www.youtube.com/watch?v=aqz-KE-bpKQ");
        await field.press("Enter");
        await p.getByText(/public Creative Commons videos with a matching archive copy/).first().waitFor({timeout:4000});
        assert.equal(calls,1);
        await field.fill("invalid");
        await field.press("Enter");
        assert.equal(calls,1);
        await field.fill("https://www.tiktok.com/@sample/video/7123456789012345678");
        await field.press("Enter");
        await p.waitForTimeout(1200);
        assert.equal(calls,2);
        assert.equal(await field.getAttribute('aria-invalid'),'true');
        assert(await p.evaluate(()=>!Object.keys(sessionStorage).some(k=>k.startsWith("lamptik_last_result")) && !(window.dataLayer||[]).some(v=>v[1]==="resolve_request")));
        await p.evaluate(()=>{localStorage.setItem("lamptik-consent-v2","granted");localStorage.setItem("lamptik-visit-day","2020-01-01")});
        success=true;
        await p.evaluate(()=>window.dispatchEvent(new CustomEvent("lamptik:consent",{detail:"granted"})));
        await field.fill("https://www.tiktok.com/@sample/video/7123456789012345679");
        await field.press("Enter");
        const restore=p.getByLabel(/Restore this link/);
        await restore.waitFor();
        if(engine==="chromium"){
          const baseline=calls;
          const [saved]=await Promise.all([
            p.waitForEvent("download",{timeout:10000}),
            p.getByRole("button",{name:/Server 01/}).first().click()
          ]);
          assert.equal(await saved.failure(),null);
          assert.deepEqual(require("node:fs").readFileSync(await saved.path()),payload);
          await p.waitForTimeout(1800);
          assert.deepEqual(mediaMethods,["GET"]);
          assert.equal(calls,baseline,"an attachment must not trigger a second resolution");
          assert.equal(await p.getByText(/TikTok stream link expired|If the Server 01 did not start/).count(),0);
          console.log("TikTok browser saved exact bytes with a single GET and no stale-link refresh");
        }
        const remembered=()=>p.evaluate(()=>!!sessionStorage.getItem("lamptik_last_result_/"));
        assert.equal(await remembered(),false);
        await restore.check();
        assert.equal(await remembered(),true);
        await p.reload({waitUntil:"commit",timeout:30000});
        await restore.waitFor({timeout:30000});
        assert(await restore.isChecked());
        assert.equal(await p.evaluate(()=>localStorage.getItem("lamptik-consent-v2")),"granted");
        await p.goto(origin+"/",{waitUntil:"domcontentloaded",timeout:30000});
        await restore.waitFor();
        assert(await restore.isChecked());
        await p.goto(origin+"/tools",{waitUntil:"domcontentloaded",timeout:30000});
        await p.goBack({waitUntil:"commit",timeout:30000});
        await restore.waitFor({timeout:30000});
        assert(await restore.isChecked());
        await p.goForward({waitUntil:"commit",timeout:30000});
        await p.locator("#studio").waitFor({timeout:30000});
        await p.goBack({waitUntil:"commit",timeout:30000});
        await restore.waitFor({timeout:30000});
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
    await p.waitForFunction(()=>document.querySelector("#estimate output").innerText.includes("cannot read"));
    if (process.env.QA_MP4) {
      await p.locator("#studio input[type=file]").setInputFiles(process.env.QA_MP4);
      await p.waitForFunction(()=>/\u00d7|cannot read/.test(document.querySelector("#estimate output").innerText));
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
    await choices(browser);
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

async function choices(browser) {
  const ctx=await browser.newContext({viewport:{width:390,height:844},ignoreHTTPSErrors:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const counters={external:0,ga:0,frames:0};
  await ctx.route("**/*",r=>{
    const u=new URL(r.request().url());
    if(u.origin!==origin){
      if(r.request().resourceType()==="script"){
        counters.external++;
        if(u.pathname.includes("/gtag/js"))counters.ga++;
      }
      return r.abort();
    }
    if(u.pathname==="/ad-frame"){
      counters.frames++;
      return r.fulfill({contentType:"text/html",body:"<html></html>"});
    }
    return u.pathname.startsWith("/api/")?r.abort():r.continue();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(12000);
  const click=name=>p.getByRole("button",{name,exact:true}).first().click();
  await p.goto(origin+"/?utm_source=youtube&utm_campaign=creator_workflows&utm_medium=organic_social&utm_content=day09&private=DROP_THIS",{timeout:30000});
  await p.waitForTimeout(800);
  assert.equal(counters.external+counters.frames,0);
  assert(await p.locator("#video-url").getAttribute("aria-label"));
  const hit=()=>p.locator("#video-url").evaluate(el=>{
    const b=el.closest("form").querySelector("button[type=submit]");
    const r=b.getBoundingClientRect();
    return r.height>=40&&r.bottom<innerHeight&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  });
  assert(await hit());
  await click("Decline");await p.waitForTimeout(300);assert.equal(counters.external+counters.frames,0);
  await click("Privacy settings");
  await p.getByLabel("Analytics",{exact:true}).check();await click("Save choices");
  await p.waitForFunction(()=>(window.dataLayer||[]).some(e=>e[0]==="config"));
  const clean=await p.evaluate(()=>(window.dataLayer||[]).filter(e=>e[0]==="config").every(e=>e[2].page_location.includes("utm_content=day09")&&!e[2].page_location.includes("DROP_THIS")));
  assert(clean);assert.equal(counters.frames,0);
  await p.waitForTimeout(500);
  assert.equal(counters.ga,1);
  await click("Privacy settings");await click("Accept all");await p.waitForTimeout(1000);
  await p.locator("[data-ad-slot] iframe").first().scrollIntoViewIfNeeded();
  await p.waitForTimeout(600);
  assert(counters.frames>0);
  assert.equal(counters.ga,1);
  await p.evaluate(()=>window.scrollTo(0,0));await p.waitForTimeout(250);
  assert(await hit());
  await click("Privacy settings");
  await Promise.all([p.waitForEvent("load"),click("Decline")]);
  const total=counters.frames+counters.external;
  await p.waitForTimeout(1100);
  assert.equal(counters.frames+counters.external,total);
  assert.equal(await p.evaluate(()=>localStorage.getItem("lamptik-visit-day")),null);
  await p.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  await click("Switch to light theme");
  await p.waitForTimeout(300);
  assert(await hit());
  await ctx.close();
  console.log("Privacy and accessibility checks passed");
}
