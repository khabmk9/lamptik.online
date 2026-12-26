const fs=require("node:fs");
const ts=require("typescript");
const assert=require("node:assert/strict");

function fixture(available, hosted, bridges) {
  let probes=0;
  function load(name, dependencies) {
    const source=fs.readFileSync(name+".ts","utf8");
    const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    const exports={};
    new Function("exports","require","process","fetch",js)(
      exports, id=>dependencies[id] ?? (id.startsWith("@/") ? {} : require(id)),
      {env:hosted?{VERCEL:"1"}:{}},async()=>new Response("{}", {status:200}));
    return exports;
  }
  const engine=load("lib/youtube-ytdlp",{
    "node:child_process":{execFile(file,args,options,done){
      assert.equal(file,"yt-dlp");
      assert.deepEqual(args,["--ignore-config","--version"]);
      assert.ok(options.timeout>0);
      probes++;
      setImmediate(()=>done(available?null:new Error("missing"),"version"));
    }},
    "@/lib/bridge-urls":{bridgeEndpoints:async()=>bridges,bridgeEndpointSource:async()=>"env",bridgeRuntimeConfigured:()=>false}
  });
  const route=load("app/api/health/route",{"@/lib/youtube-ytdlp":engine});
  return {route,engine,probes:()=>probes};
}

(async()=>{
  for(const [available,hosted,bridges] of [
    [true,false,[]],[false,false,[]],[true,true,[]],[true,false,["https://worker.example/private"]]
  ]) {
    const f=fixture(available,hosted,bridges);
    const responses=await Promise.all(Array.from({length:12},()=>f.route.GET()));
    for(const response of responses){
      assert.equal(response.headers.get("cache-control"),"no-store");
      const body=await response.json();
      assert.equal(body.youtube.ytdlp.binaryAvailable,hosted?null:available);
      assert.equal(body.youtube.ytdlp.bridges.length,bridges.length);
      assert.ok(!JSON.stringify(body).includes("worker.example"));
    }
    assert.equal(await f.engine.binaryAvailable(),!hosted&&available);
    assert.equal(f.probes(),hosted?0:1);
  }
  console.log("Health checks passed for local, missing, hosted and bridged engines");
})().catch(error=>{console.error(error);process.exitCode=1});
