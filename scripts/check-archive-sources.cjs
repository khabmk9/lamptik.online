const fs=require('fs'),assert=require('node:assert/strict'),ts=require('typescript');
function load(name){
 const exp={};const js=ts.transpileModule(fs.readFileSync(name+".ts","utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 new Function("exports","require",js)(exp,x=>x.startsWith("@/")?load(x.slice(2)):require(x));return exp;
}
const {archiveVideo}=load('lib/archive-video');
(async()=>{
 const id="ABCDEFGHIJK";
 for(const mode of ["ok","private","wrongid","author","title","nc","denied","wrongfile","html","redirect","range","oversize"]){
 let calls=0;
 global.fetch=async url=>{
 calls++;
 if(calls===1)return Response.json({title:"A",author_name:"C"},{status:mode==="private"?403:200});
 if(calls===2){
 if(mode==="oversize")return Response.json({data:"a".repeat(270000)});
 return Response.json({metadata:{creator:mode==="author"?"X":"C",title:mode==="title"?"B":"A",mediatype:"movies",collection:["mirrortube"],identifier:"youtube-"+(mode==="wrongid"?"X":id),licenseurl:"https://creativecommons.org/licenses/"+(mode==="nc"?"by-nc":"by")+"/3.0/","access-restricted-item":mode==="denied"},files:[{name:mode==="wrongfile"?"no.mp4":id+".mp4",format:"h.264",source:"derivative",size:8000,length:45,height:480}]})
 }
 if(mode==="redirect")return Response.redirect("https://127.0.0.1/file");
 return new Response(mode==="html"?"<html>bad</html>":"0000ftypisom",{status:206,headers:{"Content-Type":"video/mp4","Content-Range":"bytes 0-31/"+(mode==="range"?"9000":"8000")}})
 };
 if(mode==="ok")assert.equal((await archiveVideo(id)).streams.archive.height,480);
 else await assert.rejects(archiveVideo(id));
 assert(calls<=3);
 }
 await assert.rejects(archiveVideo("../private"));
 console.log("13 isolated source validation cases passed")
})()
