const site="https://www.lamptik.online";
const maps=["/sitemap.xml","/sitemap-priority.xml","/sitemap-en-core.xml"];
const priority="/ /instagram-reels-downloader /facebook-video-downloader /tiktok-video-download-iphone /vt-tiktok-com-downloader /tiktok-photo-downloader /instagram-reels-audio /tiktok-safe-zone-checker /tiktok-money-calculator /tools".split(" ");
async function get(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(12000),redirect:"manual"});
 const html=await r.text();
 return {status:r.status,html,to:r.headers.get("location")};
}
(async()=>{
 const urls=new Set();
 for(const map of maps){
  const {status,html}=await get(site+map).catch(e=>({status:e.name,html:""}));
  const locs=[...html.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  console.log(map,status,locs.length,new Set(locs).size,locs.filter(u=>!u.startsWith(site)||u.includes("?")||u.includes("/api/")).length,locs.filter(u=>!urls.has(u)).length);
  if(map===maps[0])locs.forEach(u=>urls.add(u));
 }
 for(const u of ["https://lamptik.online/","http://lamptik.online/","http://www.lamptik.online/"]){
   let url=u;
   const chain=[];
   for(let i=0;i<4;i++){
     const r=await get(url).catch(e=>({status:e.name}));chain.push(r.status);
     if(!r.to)break;
     const dest=new URL(r.to,url);
     if(!["www.lamptik.online","lamptik.online"].includes(dest.host))break;
     url=dest.href;
   }
   console.log(u,chain,url===site+"/");
 }
 for(const path of ["/robots.txt","/lamptik-missing-qa-08",...priority]){
  try{
   const {status,html}=await get(site+path);
   if(path==="/robots.txt"){console.log(path,status,html.includes("/api/"),maps.every(m=>html.includes(site+m)));continue}
   const canonical=html.match(/rel="canonical" href="([^"]*)"/)?.[1];
   console.log(path,status,canonical?.replace(/\/$/,"")===(site+path).replace(/\/$/,""),html.includes('property="og:image"'),html.includes('name="twitter:card"'),/name="robots" content="[^"]*noindex/.test(html));
  }catch(e){console.log(path,e.name)}
 }
 for(const url of ["https://creativecommons.org/licenses/by/3.0/","https://github.com/khabmk9/lamptik.online"]){
  try{const r=await fetch(url,{method:"HEAD",signal:AbortSignal.timeout(10000)});console.log(new URL(url).host,r.status)}catch(e){console.log(e.name)}
 }
})().catch(e=>{console.log("blocked",e.name,e.cause?.code);process.exitCode=1})
