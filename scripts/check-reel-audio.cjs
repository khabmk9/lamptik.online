const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs");
function load(name){
 const mod={};
 const js=ts.transpileModule(fs.readFileSync(name+".ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 new Function("exports","require",js)(mod,p=>p.startsWith("@/")?load(p.slice(2)):
   p.startsWith("./")?load(require("node:path").join(require("node:path").dirname(name),p)):require(p));
 if(name==="lib/relay-policy")mod.mediaRequest=(url,headers,signal)=>global.fetch(url.href,{headers,signal});
 return mod;
}
const {probeMp4,selectUniversalMp4}=load("lib/mp4");
const {extractInstagram}=load("lib/instagram");
const {parseFacebookUrl}=load("lib/facebook");
const {detectLink}=load("lib/detect");
const cdn="https://media.cdninstagram.com/";
const box=(name,payload)=>{
  const data=Buffer.from(payload),head=Buffer.alloc(8);
  head.writeUInt32BE(8+data.length);head.write(name,4);
  return Buffer.concat([head,data]);
};
const media=(tracks)=>Buffer.concat([box("ftyp","isom0000isom"),box("moov",tracks),box("mdat","mp4a")]);
const track=(type,codec)=>box("trak",box("mdia",Buffer.concat([
  box("hdlr",Buffer.concat([Buffer.alloc(8),Buffer.from(type),Buffer.alloc(12)])),
  box("minf",codec),
])));
const video=track("vide","avc1"),audio=track("soun","mp4a");
const samples={
  silent:media(video),voice:media(Buffer.concat([video,audio])),
  misleading:media(Buffer.concat([video,box("udta","original sound mp4a Opus")])),
  malformed:media(Buffer.concat([video,box("trak","soun")])),
  longReel:media(Buffer.concat([video,box("free",Buffer.alloc(230000)),audio])),
  oversized:media(Buffer.concat([video,box("free",Buffer.alloc(530000)),audio])),
  uncertain:media(Buffer.concat([video,box("free",Buffer.alloc(230000)),audio])),
  unsupported:media(Buffer.concat([track("vide","hvc1"),audio])),
};
const realFetch=global.fetch;
async function run(){
  if(process.argv[2] && !process.argv[3]) samples.voice=fs.readFileSync(process.argv[2]);
  if(process.argv[2] && process.argv[3]){
    samples.silent=fs.readFileSync(process.argv[2]);
    samples.voice=fs.readFileSync(process.argv[3]);
  }
  let html="";
  global.fetch=async (url,init)=>{
    if(String(url).startsWith("https://www.instagram.com/")) return new Response(html);
    if(String(url).startsWith("https://i.instagram.com/"))return new Response("{}",{status:404});
    assert.ok(String(url).startsWith(cdn));
    const bytes=samples[new URL(url).pathname.slice(1)];
    if(!bytes)return new Response("error",{status:404});
    const range=init.headers.Range;
    const start=range.startsWith("bytes=-")?Math.max(0,bytes.length-196608):0;
    const requested = Number(range.split("-")[1]) + 1;
    const end=Math.min(range.startsWith("bytes=-") || String(url).endsWith("/uncertain") ?
      start+196608 : requested,bytes.length);
    return new Response(bytes.subarray(start,end),{status:206,headers:{
      "Content-Type":"video/mp4","Content-Range":"bytes "+start+"-"+(end-1)+"/"+bytes.length}});
  };
  assert.equal((await probeMp4(cdn+"misleading")).hasAudio,false);
  assert.equal((await probeMp4(cdn+"malformed")).hasAudio,null);
  const opts={cacheKey:"same-slot"};
  assert.equal((await probeMp4(cdn+"silent",opts)).hasAudio,false);
  assert.equal((await probeMp4(cdn+"voice",opts)).hasAudio,true);
  assert.equal((await probeMp4(cdn+"longReel")).hasAudio,true);
  assert.equal((await probeMp4(cdn+"oversized")).hasAudio,null);
  assert.equal((await probeMp4(cdn+"uncertain")).hasAudio,null);
  const pick=(...keys)=>selectUniversalMp4(keys.map(x=>cdn+x));
  assert.equal((await pick("uncertain","voice")).url,cdn+"voice");
  assert.equal(await pick("silent","unsupported"),null);
  assert.equal((await pick("silent","voice")).hasAudio,true);
  const embed=(...keys)=>JSON.stringify({video_versions:keys.map((key,i)=>({url:cdn+key,width:1080-i*100}))});
  html=embed("silent","silent","voice");
  const selected=await extractInstagram("https://www.instagram.com/reel/TestReel01/");
  assert.equal(selected.videoUrl,cdn+"voice");
  assert.equal(selected.hasAudio,true);
  html=embed("silent");
  assert.equal((await extractInstagram("https://www.instagram.com/reel/TestReel02/")).hasAudio,false);
  for(const link of ["https://fb.com/reels/123456789/","https://www.facebook.com/watch?v=123456789","https://m.facebook.com/name/videos/123456789/"]){
    assert.equal(detectLink(link).platform,"facebook");
    assert.equal(parseFacebookUrl(link).id,"123456789");
  }
  const {assertInputUrl}=load("lib/url-guard");
  const wrap=next=>"https://www.facebook.com/login/?next="+encodeURIComponent(next);
  const watch=wrap("/watch/?v=123456789&tracking=unused");
  assert.equal(detectLink(watch).url,"https://www.facebook.com/watch/?v=123456789");
  assert.equal(assertInputUrl(watch).url.href,detectLink(watch).url);
  for(const bad of ["https://other.example/reel/123456789","/login/?next=x","/profile.php","https://facebook.com.example.org/watch/?v=123456789"]){
    assert.equal(detectLink(wrap(bad)),null);
    assert.throws(()=>assertInputUrl(wrap(bad)));
  }
  assert.equal(detectLink("https://youtube.com/shorts/aqz-KE-bpKQ").videoId,"aqz-KE-bpKQ");
  console.log("PASS Reel audio selection, silent fallback, cache isolation, Facebook links and Shorts parsing");
}
run().finally(()=>{global.fetch=realFetch}).catch(e=>{console.error(e);process.exitCode=1});
