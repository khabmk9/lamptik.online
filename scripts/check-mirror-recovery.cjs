const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
const transpile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const c=fs.readFileSync('components/downloader.tsx','utf8');
const src=c.slice(c.indexOf("async function claimYouTubeJob"),c.indexOf("function LoadingConsole"));
const mod={},guard={};
new Function("exports",transpile(fs.readFileSync("lib/youtube-stream-url.ts","utf8")))(guard);
new Function("exports","require",transpile(fs.readFileSync("lib/youtube-client.ts","utf8")))(mod,()=>guard);
const run=new Function("window","clientMirrorStreams",transpile(src)+";return rescueYouTubeFromBrowser")({},mod.clientMirrorStreams);
(async()=>{
for(const mode of ["sd","hd-rejected","second","audio","silent","foreign","cancel","offline"]){
 const controller=new AbortController(),claimed=[];
 global.fetch=async (url,options)=>{
 if(url==='/api/youtube/claim'){
 const {downloadUrl}=JSON.parse(options.body);claimed.push(downloadUrl);
 return Response.json({ok:!(["hd-rejected","second"].includes(mode)&&claimed.length===1)});
 }
 const host=new URL(url).host;
 if(mode==='cancel')controller.abort();
 if(mode==='offline'||options.signal.aborted)throw Error();
 if(host==='inv.nadeko.net'&&["sd","second","hd-rejected"].includes(mode)){
 if(mode==='second')await new Promise(r=>setTimeout(r,25));
 const formatStreams=(mode==='hd-rejected'?["720p","360p"]:["360p"]).map(q=>({type:'video/mp4; codecs="avc1,mp4a"',qualityLabel:q,url:'https://'+host+'/'+q}));
 return Response.json({formatStreams});
 }
 if(host==='pipedapi.ducks.party' && !['sd','hd-rejected'].includes(mode))return Response.json({videoStreams:mode==='audio'?[]:[{quality:'720p',videoOnly:mode==='silent',mimeType:'video/mp4',url:'https://'+(mode==='foreign'?'pipedproxy.invalid':'pipedproxy.ducks.party')+'/hd'}],audioStreams:mode==='audio'?[{mimeType:'audio/mp4',url:'https://pipedproxy.ducks.party/audio'}]:[]});
 throw Error();
 };
 const result=await run({rawUrl:'https://youtu.be/aqz-KE-bpKQ',signal:controller.signal,onNote(){},onMergeAudio(){}});
 const expected={sd:1,'hd-rejected':2,second:2}[mode]||0;
 assert.equal(claimed.length,expected,mode);assert.equal(!!result,!!expected);
 if(expected)assert(claimed.at(-1).endsWith('360p'));
 console.log(mode,'passed');
}
})()
