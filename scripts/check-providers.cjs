const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs");
function load(name){
 const mod={};
 const js=ts.transpileModule(fs.readFileSync(name+".ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function("exports","require",js)(mod,p=>p.startsWith("@/")?load(p.slice(2)):require(p));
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
