const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs");
const port=3529,origin="https://127.0.0.1:"+port;
const app=require("next")({dev:false,hostname:"127.0.0.1",port});
(async()=>{
  await app.prepare();
  const server=require("node:https").createServer({key:fs.readFileSync(process.env.QA_TLS_KEY),cert:fs.readFileSync(process.env.QA_TLS_CERT)},app.getRequestHandler());
  await new Promise(r=>server.listen(port,"127.0.0.1",r));
  const browser=await chromium.launch();
  try{
    // Intercept every third-party request. Count loader attempts, never impressions.
    for (const [analytics, ads] of [[false,false],[true,false],[false,true],[true,true]]) {
      const ctx=await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:"block",ignoreHTTPSErrors:true});
      await ctx.addInitScript(([a,b])=>{
        localStorage.setItem("lamptik-consent-v2",a?"granted":"denied");
        localStorage.setItem("lamptik-ad-choice-v2",b?"granted":"denied");
      },[analytics,ads]);
      let ga=0,gtm=0,frames=0,signal=0;
      await ctx.route("**/*",r=>{
        const url=new URL(r.request().url());
        if(url.origin===origin){
          if(url.pathname.startsWith("/ad-frame"))frames++;
          return url.pathname.startsWith("/api/")?r.abort():r.continue();
        }
        if(url.href==="https://signal.webotapp.com/tracker.js")signal++;
        if(url.hostname==="www.googletagmanager.com"){
          if(url.pathname==="/gtm.js")gtm++;
          if(url.pathname==="/gtag/js")ga++;
        }
        return r.abort();
      });
      const page=await ctx.newPage();
      await page.goto(origin,{timeout:30000});
      await page.waitForTimeout(analytics && ads ? 7100 : 2500);
      const {configs,distinct}=await page.evaluate(()=>{
        const ids=(window.dataLayer||[]).filter(e=>e[0]==="config").map(e=>e[1]);
        return {configs:ids.length,distinct:new Set(ids.filter(Boolean)).size};
      });
      // One verified GA4 destination is configured by default. The older
      // G-TLNZNDJD4J property must stay out unless deliberately overridden.
      const expected=new Set((process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID??"G-8YQHV877RV")
        .split(",").map(v=>v.trim()).filter(Boolean)).size;
      const ids=await page.evaluate(()=>(window.dataLayer||[]).filter(e=>e[0]==="config").map(e=>e[1]));
      assert(!ids.includes("G-TLNZNDJD4J"),"older GA destination G-TLNZNDJD4J must not load");
      console.log("Consent",analytics,ads,{ga,gtm,frames,configs});
      assert.equal(signal,Number(analytics),"Signal requires analytics consent");
      assert.equal(await page.locator('script[src="https://signal.webotapp.com/tracker.js"][data-site-id="lamptik.online"][defer]').count(),Number(analytics));
      assert.equal(ga,Number(analytics && expected>0));
      assert.equal(configs,analytics?expected:0);
      assert.equal(distinct,configs);
      assert.equal(gtm,Number(analytics && ads && process.env.NEXT_PUBLIC_GTM_ID?.trim()!==""));
      assert.equal(frames>0,ads);
      await ctx.close();
    }
    for(const width of [390,1366]){
      const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block",ignoreHTTPSErrors:true});
      let frameScripts=0,topScripts=0;
      await ctx.route("**/*",r=>{
        const u=new URL(r.request().url());
        if(u.origin===origin&&!u.pathname.startsWith("/api/"))return r.continue();
        if(r.request().resourceType()==="script"){
          if(r.request().frame().parentFrame())frameScripts++;else topScripts++;
        }
        return r.abort();
      });
      const p=await ctx.newPage();
      await p.goto(origin,{timeout:30000});
      await p.waitForTimeout(1000);
      assert.equal(topScripts+frameScripts,0);
      await p.getByRole("button",{name:"Manage",exact:true}).click();
      await p.getByLabel("Adsterra ads",{exact:true}).check();
      await p.getByRole("button",{name:"Save choices",exact:true}).click();
      const frames=p.locator("[data-ad-slot] iframe");
      await frames.first().waitFor({state:"attached",timeout:8000});
      for(const f of await frames.all())await f.scrollIntoViewIfNeeded();
      await p.waitForTimeout(1500);
      const formats=await frames.evaluateAll(list=>list.map(el=>[el.clientWidth,el.clientHeight]));
      console.log(width,"blocked frame loaders",frameScripts,"blocked main scripts",topScripts,"sizes",formats);
      assert(frameScripts >= formats.length && frameScripts <= formats.length * 2, `frame scripts ${frameScripts} for ${formats.length} frames`);
      assert.equal(topScripts,0);
      assert(await p.locator("header").first().evaluate(el=>parseFloat(getComputedStyle(el).paddingTop)<=16));
      assert.equal(formats.length,2);
      const positions=await frames.evaluateAll(list=>list.map(el=>el.getBoundingClientRect().top));
      assert(positions[1]-positions[0]>900,"Separate the two placements");
      assert(formats.some(([w,h])=>w===300&&h===250));
      assert.equal(formats.some(([w,h])=>w===728&&h===90),width>=1024);
      assert.equal(await p.locator('[data-ad-state="filled"]').count(),0);
      await p.waitForFunction(()=>Array.from(document.querySelectorAll("[data-ad-slot] iframe")).every(el=>{
        const slot=el.closest("[data-ad-slot]");
        return slot.dataset.adState==="unfilled" && slot.offsetHeight<=64 && el.inert;
      }),null,{timeout:15000});
      assert.equal(await frames.count(),2);
      await ctx.close();
    }
  }finally{await browser.close();server.close();await app.close()}
})().then(()=>process.exit(0),e=>{console.log(e.name,e.stack.split("\n").find(v=>v.includes("check-consent")));process.exit(1)});
