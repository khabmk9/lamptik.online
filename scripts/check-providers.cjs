const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs");
function load(name){
 const mod={};
 const js=ts.transpileModule(fs.readFileSync(name+".ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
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
console.log("Address exclusions, media ownership, provider defaults, per-platform samples and labels passed");
