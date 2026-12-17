const {spawn}=require("node:child_process"),assert=require("node:assert/strict");
const port=3496,origin="http://127.0.0.1:"+port;
const app=require("next")({dev:false,hostname:"127.0.0.1",port});
async function check(name){
  await new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,["scripts/check-"+name+".mjs"],{stdio:"inherit",env:{...process.env,INDEX_CHECK_ORIGIN:origin,I18N_ORIGIN:origin,SITEMAP_URL:origin+"/sitemap.xml"}});
    child.on("exit",code=>code?reject(Error(name)):resolve());
  });
}
(async()=>{
  await app.prepare();
  const server=require("node:http").createServer(app.getRequestHandler());
  await new Promise(r=>server.listen(port,"127.0.0.1",r));
  try {
    const maps=[];
    for(const map of ["sitemap","sitemap-priority","sitemap-en-core"]){
      const response=await fetch(origin+"/"+map+".xml");
      assert.equal(response.status,200);
      const urls=[...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]).href);
      assert(urls.length&&new Set(urls).size===urls.length);
      if(maps.length)assert.deepEqual(urls.filter(u=>!maps[0].includes(u)),[]);
      maps.push(urls);
    }
    console.log("Sitemap sizes",maps.map(m=>m.length));
    const image=await fetch(origin+"/opengraph-image");assert.equal(image.status,200);
    assert.equal(Buffer.from(await image.arrayBuffer()).subarray(1,4).toString(),"PNG");
    const missing=await fetch(origin+"/qa-missing-release");assert.equal(missing.status,404);
    assert((await missing.text()).includes("noindex"));
    await check("sitemap");await check("i18n-seo");
  }finally{server.close();await app.close()}
})().then(()=>process.exit(0),e=>{console.error(e.name,e.message.slice(0,100));process.exit(1)});
