const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs");
function load(name){
 const mod={};
 const js=ts.transpileModule(fs.readFileSync(name+".ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function("exports","require",js)(mod,p=>p.startsWith("@/")?load(p.slice(2)):require(p));
 return mod;
}
const {directMedia}=load("lib/direct-media");
const f={url:"https://media.example.org/a.mp4",protocol:"https",acodec:"aac",vcodec:"h264",ext:"mp4",tbr:100};
const sd={...f,url:"https://media.example.org/b.mp4",tbr:30};
const audio={...f,url:"https://media.example.org/music.m4a",vcodec:"none",ext:"m4a"};
assert.deepEqual(directMedia({...f,formats:[sd,f,sd,audio]}),{video:f.url,videoSd:sd.url,audio:audio.url});
for(const bad of [{url:"https://127.0.0.1/file"},{url:"https://media.example.org/a.m3u8?x=1"},{protocol:"m3u8_native"},{has_drm:true},{acodec:"none"},{vcodec:"none"},{ext:"webm"},{fragments:[{}]},{url:"bad"}])assert.equal(directMedia({...f,...bad}).video,null);
assert.equal(directMedia({formats:[sd,f]}).video,f.url);
assert.equal(directMedia({formats:[f,f]}).videoSd,null);
console.log("12 direct media assertions passed");
