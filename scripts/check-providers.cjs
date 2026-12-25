const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs");
function load(name){
 const mod={};
 const file=fs.existsSync(name+".ts")?name+".ts":name+"/index.ts";
 const js=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 new Function("exports","require",js)(mod,p=>p.startsWith("@/")?load(p.slice(2)):
   p.startsWith("./")?load(require("node:path").join(require("node:path").dirname(name),p)):require(p));
 return mod;
}
const {detectLink}=load("lib/detect");
const cases=[
 ["tiktok","www.tiktok.com/@demo/video/7123456789012345678"],
 ["tiktok","vm.tiktok.com/ZExample/","isShort"],
 ["tiktok","vt.tiktok.com/ZExample/","isShort"],
 ["tiktok","www.tiktok.com/@demo/photo/7123456789012345678","isPhoto"],
 ["instagram","www.instagram.com/reel/Abc123xyz/"],
 ["instagram","www.instagram.com/p/Abc123xyz/"],
 ["instagram","www.instagram.com/share/reel/Abc123xyz/","isShort"],
 ["facebook","www.facebook.com/demo/videos/123456789012345/"],
 ["facebook","www.facebook.com/reel/123456789012345/"],
 ["facebook","www.facebook.com/share/v/Example123/","isShort"],
 ["facebook","fb.watch/Example123/","isShort"],
 ["youtube","www.youtube.com/watch?v=aqz-KE-bpKQ"],
 ["youtube","www.youtube.com/shorts/aqz-KE-bpKQ"],
 ["youtube","youtu.be/aqz-KE-bpKQ"],
];
for(const [platform,url,flag] of cases){
  const result=detectLink("https://"+url);
  assert.equal(result?.platform,platform,url);
  if(flag)assert(result[flag],url);
}
for(const invalid of ["invalid","https://example.org/file","https://youtube.com/watch?v=bad","https://instagram.com/user/"])assert(!detectLink(invalid),invalid);
console.log(cases.length+" provider URL and 4 negative fixture checks passed");

const {publicAddress,mediaOwner}=load("lib/relay-policy");
for(const ip of ["0.0.0.0","10.0.0.1","127.0.0.1","100.64.0.1","172.16.0.1","192.168.0.1",
 "169.254.0.1","198.18.0.1","192.0.2.1","203.0.113.1","255.255.255.255","::","::1","fc00::1",
 "fe80::1","::ffff:10.1.2.3","2001:db8::1","2002::1","3fff::1","ff00::1"])assert(!publicAddress(ip),ip);
for(const ip of ["8.8.8.8","2606:4700:4700::1111"])assert(publicAddress(ip));
for(const [name,host] of [["instagram","scontent.cdninstagram.com"],["facebook","video.xx.fbcdn.net"],["facebook","fcdn.fbcdn.net"],
 ["tiktok","edge.tiktokcdn.com"],["youtube","archive.org/download/youtube-aqz-KE-bpKQ/aqz-KE-bpKQ.mp4"]]){
 assert.equal(mediaOwner(new URL("https://"+host)),name);
 const flag="NEXT_PUBLIC_"+name.toUpperCase()+"_STATE", prior=process.env[flag];
 try{
  for(const state of ["available","degraded","unavailable","maintenance"]){
    process.env[flag]=state;
    const policy=load("lib/provider-status");
    assert.equal(policy.providerState(name),state);
    assert.equal(policy.paused(name),["unavailable","maintenance"].includes(state));
    assert.equal(Boolean(policy.notice(name)),state!=="available");
  }
 }finally{if(prior===undefined)delete process.env[flag];else process.env[flag]=prior}
}
{
 const save={};
 for(const name of ["youtube","instagram","facebook","tiktok"]){
  const flag="NEXT_PUBLIC_"+name.toUpperCase()+"_STATE";
  save[flag]=process.env[flag];
  delete process.env[flag];
 }
 try{
  const policy=load("lib/provider-status");
  assert.equal(policy.providerState("youtube"),"degraded");
  assert.equal(policy.paused("youtube"),false);
  assert(policy.notice("youtube").includes("Creative Commons"));
  assert.equal(policy.providerState("instagram"),"available");
  assert.equal(policy.providerState("tiktok"),"available");
  assert.equal(policy.providerState("facebook"),"available");
 }finally{
  for(const [flag,value] of Object.entries(save)){if(value===undefined)delete process.env[flag];else process.env[flag]=value;}
 }
}
// Per-platform sample regression: each sample must resolve to its own platform,
// and non-TikTok pages must not promise "no watermark".
const {PLATFORMS,PLATFORM_SAMPLE_URLS}=load("lib/platforms");
for(const platform of ["tiktok","instagram","facebook","youtube"]){
  assert.equal(detectLink(PLATFORM_SAMPLE_URLS[platform])?.platform,platform,"sample for "+platform);
  assert(PLATFORMS[platform].submitLabel,platform+" submit label");
  if(platform!=="tiktok") assert(!/watermark/i.test(PLATFORMS[platform].submitLabel),platform+" label must not promise no watermark");
}
const {ENGLISH_DOWNLOADER_COPY,DOWNLOADER_COPY}=load("lib/i18n/ui");
for(const [code,copy] of [["en",ENGLISH_DOWNLOADER_COPY],...Object.entries(DOWNLOADER_COPY)]){
  assert(copy.submitOptions,code+" neutral submit missing");
}
const pageSource=fs.readFileSync("components/downloader.tsx","utf8");
assert(pageSource.includes("PLATFORM_SAMPLE_URLS[platform]"),"downloader must use per-platform sample");
assert(!pageSource.includes('SAMPLE_URL = "https://www.youtube.com'),"hardcoded sample must stay removed");
assert(!/paused\(\"youtube\"\)/.test(pageSource),"sample visibility must follow the page platform");
const {cleanCaption}=load("lib/http");
assert.equal(
  cleanCaption('798K likes - &quot;POV: you&#039;re watching&quot; &amp; &#x27;Earth&#x27; &nbsp;<b>now</b>'),
  '798K likes - "POV: you\'re watching" & \'Earth\' now',
  "cleanCaption must decode HTML entities",
);
assert.equal(cleanCaption("bad &#99999999; &#x110000; ok"), "bad &#99999999; &#x110000; ok");
console.log("Address exclusions, media ownership, provider defaults, per-platform samples, labels and HTML entity decoding passed");

// API-level provider-isolation matrix across all four operating modes.
// Exercises the real route handlers with outbound network calls stubbed so
// pause/isolation behavior is verified at HTTP status, header, and JSON level.
async function checkRouteIsolation(){
  const {NextRequest}=require("next/server");
  const https=require("node:https");
  const realFetch=globalThis.fetch;
  const realHttps=https.request;
  let routeCalls=0;
  function loadRoute(name){
    const mod={};
    const file=name+".ts";
    const js=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
    new Function("exports","require",js)(mod,p=>{
      if(p==="@/lib/provider-status")return load("lib/provider-status");
      if(p==="@/lib/relay-policy")return load("lib/relay-policy");
      if(p==="@/lib/media")return {
        resolveMedia:async()=>{routeCalls++;throw new Error("stubbed-resolve");},
        assembleYouTubeMedia:()=>{throw new Error("stubbed-assemble");},
      };
      if(p==="@/lib/youtube")return {
        startYouTubeResolution:async()=>{routeCalls++;throw new Error("stubbed-yt");},
        rememberYouTubeStreams:()=>{},
      };
      if(p==="@/lib/youtube/playlist")return {
        fetchPlaylist:async()=>{routeCalls++;throw new Error("stubbed-playlist");},
      };
      if(p.startsWith("@/"))return load(p.slice(2));
      if(p.startsWith("./"))return load(require("node:path").join(require("node:path").dirname(name),p));
      return require(p);
    });
    return mod;
  }
  const flag="NEXT_PUBLIC_YOUTUBE_STATE",prior=process.env[flag];
  let ipCounter=0;
  const nextIp=()=>"203.0.113."+(++ipCounter);
  globalThis.fetch=async()=>{routeCalls++;throw new Error("stubbed-fetch");};
  https.request=()=>{routeCalls++;throw new Error("stubbed-https");};
  try{
    for(const state of ["available","degraded","unavailable","maintenance"]){
      process.env[flag]=state;
      const isPaused=state==="unavailable"||state==="maintenance";
      const fetchRoute=loadRoute("app/api/fetch/route");
      const ytRoute=loadRoute("app/api/youtube/route");
      const claimRoute=loadRoute("app/api/youtube/claim/route");
      const playlistRoute=loadRoute("app/api/youtube/playlist/route");
      const dlRoute=loadRoute("app/api/download/route");
      const ytUrl="https://www.youtube.com/watch?v=aqz-KE-bpKQ";
      const checks=[
        ["POST /api/fetch",()=>fetchRoute.POST(new NextRequest("http://127.0.0.1/api/fetch",{method:"POST",headers:{"content-type":"application/json","x-forwarded-for":nextIp()},body:JSON.stringify({url:ytUrl})})),false],
        ["POST /api/youtube",()=>ytRoute.POST(new NextRequest("http://127.0.0.1/api/youtube",{method:"POST",headers:{"content-type":"application/json","x-forwarded-for":nextIp()},body:JSON.stringify({url:ytUrl})})),false],
        ["POST /api/youtube/claim",()=>claimRoute.POST(new NextRequest("http://127.0.0.1/api/youtube/claim",{method:"POST",headers:{"content-type":"application/json","x-forwarded-for":nextIp()},body:JSON.stringify({videoId:"aqz-KE-bpKQ",format:"720",downloadUrl:"https://rr1---sn-test.googlevideo.com/videoplayback"})})),false],
        ["GET /api/youtube/playlist",()=>playlistRoute.GET(new NextRequest("http://127.0.0.1/api/youtube/playlist?url="+encodeURIComponent("https://www.youtube.com/playlist?list=PL1234567890"),{headers:{"x-forwarded-for":nextIp()}})),false],
        ["GET /api/download",()=>dlRoute.GET(new NextRequest("http://127.0.0.1/api/download?platform=youtube&kind=video&u="+encodeURIComponent("https://rr1---sn-test.googlevideo.com/videoplayback"),{headers:{"x-forwarded-for":nextIp()}})),true],
      ];
      for(const [label,invoke,attachment] of checks){
        routeCalls=0;
        const res=await invoke();
        const raw=await res.text();
        if(isPaused){
          assert.equal(res.status,503,`${state} ${label} must return 503`);
          assert.equal(res.headers.get("x-lamptik-provider-state"),state,`${state} ${label} state header`);
          assert.equal(routeCalls,0,`${state} ${label} must not call upstream while paused`);
          if(attachment)assert.equal(raw.length,0,`${state} ${label} attachment must be bodyless`);
          else assert.equal(JSON.parse(raw)?.error?.code,"PROVIDER_PAUSED",`${state} ${label} error code`);
        }else{
          assert.notEqual(res.headers.get("x-lamptik-provider-state"),"unavailable",`${state} ${label} must not be paused`);
          assert.notEqual(res.headers.get("x-lamptik-provider-state"),"maintenance",`${state} ${label} must not be paused`);
          if(res.status===503){
            let parsed=null;try{parsed=JSON.parse(raw)}catch{}
            assert.notEqual(parsed?.error?.code,"PROVIDER_PAUSED",`${state} ${label} must allow resolution`);
          }
          if(label!=="POST /api/youtube/claim"){
            assert(routeCalls>=1,`${state} ${label} must attempt resolution`);
          }
        }
      }
      // Cross-provider check: pausing YouTube must never pause TikTok /api/fetch.
      if(isPaused){
        routeCalls=0;
        const tt=await fetchRoute.POST(new NextRequest("http://127.0.0.1/api/fetch",{method:"POST",headers:{"content-type":"application/json","x-forwarded-for":nextIp()},body:JSON.stringify({url:"https://www.tiktok.com/@demo/video/7123456789012345678"})}));
        await tt.text();
        assert.notEqual(tt.status,503,`paused YouTube must not block TikTok (${state})`);
        assert(routeCalls>=1,`paused YouTube must still resolve TikTok (${state})`);
      }
    }
  }finally{
    globalThis.fetch=realFetch;
    https.request=realHttps;
    if(prior===undefined)delete process.env[flag];else process.env[flag]=prior;
  }
  console.log("API-level 4-mode provider isolation checks (available/degraded/unavailable/maintenance) passed");
}

async function checkInstagramOembedVerdicts(){
  const realFetch=globalThis.fetch;
  const {extractInstagram}=load("lib/instagram");
  let oembedReply=null;
  globalThis.fetch=async(url)=>{
    const href=String(url);
    if(href.includes("/api/v1/oembed/"))return oembedReply();
    if(href.includes("/embed/captioned/"))return new Response("<html><title>Instagram</title></html>",{status:200,headers:{"content-type":"text/html"}});
    if(href.includes("?__a=1"))return new Response("not found",{status:404});
    return new Response("<html><title>Instagram</title></html>",{status:200,headers:{"content-type":"text/html"}});
  };
  try{
    oembedReply=()=>new Response(JSON.stringify({message:"geoblock_required",gating_type:"unappealable",blocks_logging_data:"MIN_AGE_ACCOUNT",status:"fail"}),{status:400,headers:{"content-type":"application/json"}});
    await assert.rejects(()=>extractInstagram("https://www.instagram.com/reel/DhFVDqVt9lY/"),e=>e.code==="VIDEO_PRIVATE"&&/age or region/i.test(e.message));
    oembedReply=()=>new Response(JSON.stringify({message:"No Media Match",status:"fail"}),{status:404,headers:{"content-type":"application/json"}});
    await assert.rejects(()=>extractInstagram("https://www.instagram.com/reel/ZZZZZZZZZZZ/"),e=>e.code==="VIDEO_NOT_FOUND");
    oembedReply=()=>new Response("err",{status:500});
    await assert.rejects(()=>extractInstagram("https://www.instagram.com/reel/YYYYYYYYYYY/"),e=>e.code==="PROVIDER_UNAVAILABLE");
    oembedReply=()=>new Response("{}",{status:302,headers:{location:"https://www.instagram.com/accounts/login/"}});
    await assert.rejects(()=>extractInstagram("https://www.instagram.com/reel/XXXXXXXXXXX/"),e=>e.code==="PROVIDER_UNAVAILABLE");
  }finally{
    globalThis.fetch=realFetch;
  }
  console.log("Instagram oEmbed verdict checks (age-gate, not-found, 500, redirect) passed");
}
checkRouteIsolation()
  .then(()=>checkInstagramOembedVerdicts())
  .catch(e=>{console.error(e);process.exit(1);});
