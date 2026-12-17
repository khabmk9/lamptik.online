const {chromium}=require("playwright");
const fs=require("fs"),port=3499;
const app=require("next")({dev:false,hostname:"127.0.0.1",port});
(async()=>{await app.prepare();const server=require("https").createServer({key:fs.readFileSync(process.env.QA_TLS_KEY),cert:fs.readFileSync(process.env.QA_TLS_CERT)},app.getRequestHandler());await new Promise(r=>server.listen(port,"127.0.0.1",r));
const browser=await chromium.launch();
try{
for(let run=0;run<(process.argv.includes("--repeat")?10:1);run++)for(const [width,height] of [[390,844],[1366,768]]){
 const p=await browser.newPage({viewport:{width,height},serviceWorkers:"block",ignoreHTTPSErrors:true});
 await p.route("**/*",r=>{const u=new URL(r.request().url());if(u.host!=="127.0.0.1:"+port||/^\/(api|ad-frame)/.test(u.pathname))return r.abort();return r.continue()});
 await p.addInitScript(()=>{localStorage.setItem("lamptik-consent-v2","denied");window.cls=0;new PerformanceObserver(list=>list.getEntries().forEach(e=>{if(!e.hadRecentInput)window.cls+=e.value})).observe({type:"layout-shift",buffered:true})});
 const cdp=await p.context().newCDPSession(p);await cdp.send("Performance.enable");
 await p.goto("https://127.0.0.1:"+port+"/",{waitUntil:"load"});await p.waitForTimeout(1200);
 const metric=await p.evaluate(()=>{const field=document.querySelector("#video-url");const b=field.closest("form").querySelector("button[type=submit]").getBoundingClientRect();const nav=performance.getEntriesByType("navigation")[0];return {ttfb:nav.responseStart,dcl:nav.domContentLoadedEventEnd,fonts:performance.getEntriesByType("resource").filter(r=>r.name.includes(".woff")).length,top:field.getBoundingClientRect().top,buttonBottom:b.bottom,visible:b.bottom<=innerHeight,cls:window.cls,load:performance.getEntriesByType("navigation")[0].loadEventEnd}});
 metric.js=(await cdp.send("Performance.getMetrics")).metrics.find(m=>m.name==="ScriptDuration").value*1000;
 console.log(width,JSON.stringify(metric));
 if(!run)await p.screenshot({path:".scratch/"+process.argv[2]+width+".png",animations:"disabled"});await p.close();
}
}finally{await browser.close();server.close();await app.close();}
})().then(()=>process.exit(0),()=>process.exit(1))
