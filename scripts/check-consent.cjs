const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs");
const port=3529,origin="https://127.0.0.1:"+port;
const app=require("next")({dev:false,hostname:"127.0.0.1",port});
(async()=>{
  await app.prepare();
  const server=require("node:https").createServer({key:fs.readFileSync(process.env.QA_TLS_KEY),cert:fs.readFileSync(process.env.QA_TLS_CERT)},app.getRequestHandler());
  await new Promise(r=>server.listen(port,"127.0.0.1",r));
  const browser=await chromium.launch();
  try{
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
      assert.equal(frameScripts,formats.length);
      assert.equal(topScripts,1);
      assert(formats.some(([w,h])=>w===300&&h===250));
      assert.equal(formats.some(([w,h])=>w===728&&h===90),width>=1024);
      assert.equal(await p.locator('[data-ad-state="filled"]').count(),0);
      await ctx.close();
    }
  }finally{await browser.close();server.close();await app.close()}
})().then(()=>process.exit(0),e=>{console.log(e.name,e.stack.split("\n").find(v=>v.includes("check-consent")));process.exit(1)});
