const http=require("node:http"), crypto=require("node:crypto"), assert=require("node:assert/strict");
const {fetch,getGlobalDispatcher,setGlobalDispatcher,Agent}=require("undici");
const {once}=require("node:events");
const {setTimeout:delay}=require("node:timers/promises");
const originPort=3497, port=3498;
const local="http://127.0.0.1:"+originPort;
const host="https://fixture.tiktokcdn.com";
const relay="http://127.0.0.1:"+port+"/api/download?platform=tiktok&kind=video&u=";
const block=Buffer.alloc(65536);
for(let i=0;i<block.length;i++)block[i]=(i*7+(i>>8))%251;
block.write("ftypisom",4);
function expected(size,offset=0){
  const h=crypto.createHash("sha256");
  for(let n=0;n<size;){
    const start=(offset+n)%block.length;
    const len=Math.min(size-n,block.length-start);
    h.update(block.subarray(start,start+len));n+=len;
  }
  return h.digest("hex");
}
let aborted=false,hits=0;
async function serve(req,res){
  hits++;
  const [path,mode]=req.url.slice(1).split("/");
  if(mode==="redirect")return res.writeHead(302,{Location:"https://outside.example/video"}).end();
  if(mode==="timeout")return;
  const flaky=["brokenrange","broken","changed","never","wrongstart"].includes(mode);
  if(mode==="tagged"||flaky)res.setHeader("ETag",mode==="changed"&&req.headers.range?'"origin-v2"':'"origin-v1"');
  if(flaky&&req.headers.range&&(mode!=="brokenrange"||req.headers["if-range"]))assert.equal(req.headers["if-range"],'"origin-v1"');
  const size=Number(path);
  let from=0,to=size-1;
  const match=req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
  if(match && mode!=="ignored"){
    from=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
    to=match[1]&&match[2]?Math.min(to,Number(match[2])):to;
    if(from>to){res.writeHead(416,{"Content-Range":"bytes */"+size}).end();return}
    if(mode==="short206")to=Math.min(to,524287);
    if(mode==="wrongstart") from--;
    res.statusCode=206;
    res.setHeader("Content-Range","bytes "+from+"-"+to+"/"+size);
  }
  res.setHeader("Content-Type","video/mp4");
  if(mode!=="unknown")res.setHeader("Content-Length",to-from+1);
  res.on("close",()=>{if(mode==="slow"&&!res.writableFinished)aborted=true});
  for(let i=from;i<=to&&!res.destroyed;){
    const start=i%block.length,len=Math.min(to+1-i,block.length-start);
    const ready=res.write(block.subarray(start,start+len));i+=len;
    if(!ready)await new Promise(resolve=>{
      function done(){res.off("drain",done);res.off("close",done);resolve()}
      res.once("drain",done);res.once("close",done);
    });
    if(flaky && (!match || mode==="never" || (mode==="brokenrange"&&!req.headers["if-range"])) && i-from>=262144){
      await delay(60);res.destroy();return;
    }
    if(mode==="slow")await delay(10);
  }
  if(!res.destroyed)res.end();
}
async function measure(label,url,range,deadline=30000){
  const cpu=process.cpuUsage(),begin=performance.now(),base=process.memoryUsage.rss();
  let peak=base,first=null,received=0,status=0,cr=null,length=null,mediaBytes=null,framing=null,type=null;
  const timer=setInterval(()=>peak=Math.max(peak,process.memoryUsage.rss()),10);
  const hash=crypto.createHash("sha256");
  let error=null;
  try{
    const signal=AbortSignal.timeout(deadline);
    const opts={headers:range?{Range:range}:{},signal,redirect:"manual"};
    let r=await fetch(url,opts);
    for(let hop=0;label==="archive" && hop<3 && r.status>=300 && r.status<400;hop++){
      const next=new URL(r.headers.get("location"),r.url);
      assert(next.protocol==="https:" && !next.port && !next.username && !next.password &&
        (next.hostname==="archive.org"||next.hostname.endsWith(".archive.org")));
      await r.body?.cancel(); r=await fetch(next,opts);
    }
    mediaBytes=r.headers.get("x-media-bytes");framing=r.headers.get("transfer-encoding");status=r.status;cr=r.headers.get("content-range");length=r.headers.get("content-length");type=r.headers.get("content-type");
    if(r.body)for await(const chunk of r.body){
      if(first===null)first=Math.round(performance.now()-begin);
      hash.update(chunk);received+=chunk.length;
      if(label==="cancel")break;
    }
  }catch(e){error=e.name==="TimeoutError"?(received?"body timeout":"first byte timeout"):e.name}
  clearInterval(timer);
  const ms=Math.round(performance.now()-begin);
  const used=process.cpuUsage(cpu);
  const result={cpuMs:(used.user+used.system)/1000,label,status,type,length,mediaBytes,framing,cr,received,first,ms,MBps:+(received/1000/Math.max(ms,1)).toFixed(2),peakMiB:Math.round(peak/1048576),deltaMiB:Math.round((peak-base)/1048576),sha:hash.digest("hex"),error};
  console.log("BENCH",JSON.stringify(result));return result;
}
function assertSize(row,size){
  assert.equal(row.received,size);
  assert.equal(row.type,"video/mp4");
  if(row.label.startsWith("origin")){
    assert.equal(row.length,String(size));
  }else{
    // Patched Next strips framing headers. Verify the exact wire mode,
    // declared application size AND delivered bytes for every fixture.
    assert.equal(row.mediaBytes,String(size));
    if(row.length===null)assert.equal(row.framing,"chunked");
    else assert.equal(row.length,String(size));
  }
}
async function run(){
  const https=require("node:https"),original=https.request;
  let unexpected=0;
  https.request=function(url,opts,cb){
    if(url.origin===host || url.origin==="https://fixture.googlevideo.com")return http.request(local+url.pathname,{headers:opts.headers,signal:opts.signal},cb);
    if(process.argv.includes("--archive") && /(^|\.)archive\.org$/.test(url.hostname))return original(url,opts,cb);
    unexpected++;
    throw Error("Unexpected outbound");
  };
  const fixture=http.createServer(serve);fixture.listen(originPort,"127.0.0.1");await once(fixture,"listening");
  const app=require("next")({dev:false,hostname:"127.0.0.1",port});await app.prepare();
  const server=http.createServer(app.getRequestHandler());server.listen(port,"127.0.0.1");await once(server,"listening");
  const old=getGlobalDispatcher(),agent=new Agent({connections:3});
  // Process-local transport substitution, never change the app URL guards.
  setGlobalDispatcher({dispatch(opts,handler){
    if(String(opts.origin)===host)return agent.dispatch({...opts,origin:local},handler);
    if(![local,"http://127.0.0.1:"+port].includes(String(opts.origin)) && !process.argv.includes("--archive"))throw Error("unexpected origin");
    return old.dispatch(opts,handler);
  }});
  const target=s=>relay+encodeURIComponent(host+"/"+s);
  try{
    if(process.argv.includes("--timing")){
      for(const label of ["cold","warm"]){
        const result=await measure(label,target(1000000));
        assert.equal(result.sha,expected(1000000));
      }
      return;
    }
    for(const mb of [1,5,10,25,50,100]){
      const size=mb*1000000,digest=expected(size);
      for(const [label,url] of [["origin",local+"/"+size],["relay",target(size)]]){
        const row=await measure(label+mb,url);
        assert.equal(row.status,200);assertSize(row,size);assert.equal(row.received,size);assert.equal(row.sha,digest);
      }
    }
    const large=600*1024*1024;
    const big=await measure("relay600MiB",target(large),null,120000);
    assert.equal(big.status,200);assertSize(big,large);assert.equal(big.sha,expected(large));
    const end=await measure("tail600MiB",target(large),"bytes="+(large-65536)+"-");
    assert.equal(end.status,206);assert.equal(end.sha,expected(65536,large-65536));
    assert.equal(end.cr,"bytes "+(large-65536)+"-"+(large-1)+"/"+large);
    for(const mode of ["broken","changed","never","wrongstart"]){
      const before=hits;
      const result=await measure(mode,target("2000000/"+mode));
      assert.equal(hits-before,mode==="never"?3:2);
      if(mode==="broken"){
        assertSize(result,2000000);assert.equal(result.sha,expected(2000000));
      }else{
        assert.ok(result.received<2000000);assert.ok(result.error);
      }
    }
    for (const [range,start,end] of [["bytes=0-",0,1999999],["bytes=500000-1500000",500000,1500000],["bytes=-800000",1200000,1999999]]){
      const before=hits;
      const row=await measure("recover206",target("2000000/brokenrange"),range);
      assert.equal(row.status,206);
      assert.equal(row.cr,"bytes "+start+"-"+end+"/2000000");
      assert.equal(hits-before,2);
      assert.equal(row.sha,expected(end-start+1,start));
    }
    const short=await measure("short206",target("2000000/short206"),"bytes=0-");
    assert.equal(short.status,422);assert.equal(short.received,0);
    const ignored=await measure("ignored",target("1000000/ignored"),"bytes=100-");
    assert.equal(ignored.status,416);assert.equal(ignored.received,0);
    const unknown=await measure("unknown",target("1000000/unknown"));
    assert.equal(unknown.sha,expected(1000000));assert.equal(unknown.length,null);assert.equal(unknown.mediaBytes,null);
    for(const [range,start,size] of [["bytes=13-4108",13,4096],["bytes=-17",999983,17],["bytes=999995-",999995,5]]){
      const row=await measure("range",target(1000000),range);
      assert.equal(row.status,206);assertSize(row,size);assert.equal(row.cr,"bytes "+start+"-"+(start+size-1)+"/1000000");assert.equal(row.sha,expected(size,start));
    }
    const tagged=target("1000000/tagged");
    const first=await fetch(tagged,{headers:{Range:"bytes=0-99"}});
    const tag=first.headers.get("etag");
    assert.match(tag,/^"[a-f0-9]{64}"$/);
    assert.equal(first.status,206);
    const digest=crypto.createHash("sha256").update(Buffer.from(await first.arrayBuffer()));
    const resume=await fetch(tagged,{headers:{Range:"bytes=100-","If-Range":tag}});
    assert.equal(resume.status,206);
    assert.equal(digest.update(Buffer.from(await resume.arrayBuffer())).digest("hex"),expected(1000000));
    for(const [url,condition] of [[tagged,'"stale"'],[target(1000000),tag],[target("2000000/tagged"),tag]]){
      const rejected=await fetch(url,{headers:{Range:"bytes=100-","If-Range":condition}});
      assert.equal(rejected.status,412);
      assert.equal((await rejected.arrayBuffer()).byteLength,0);
    }
    const before=hits,invalid=await measure("outside",target(1000000),"bytes=1000000-");
    const attempts=hits-before;
    for(const bad of ["bytes=20-1","bytes=-0","bytes=0-1,3-4","bytes=-"]){
      const invalid=await measure("malformed",target(1000000),bad);
      assert.equal(invalid.status,416);assert.equal(invalid.received,0);
    }
    assert.equal(hits-before,1);
    await measure("cancel",target("100000000/slow"));
    await delay(800);console.log("CANCEL",aborted,"OUTSIDE attempts",attempts);
    const parallel=await Promise.all([1,2].map(i=>measure("pair"+i,target(5000000))));
    for(const row of parallel)assert.equal(row.sha,expected(5000000));
    if(!process.argv.includes("--archive")){
      for(const uri of ["https://outside.example/v","https://fixture.tiktokcdn.com.evil.invalid/","https://fixture.tiktokcdn.com:444/v","https://127.0.0.1/v",host+"/1/redirect"]){
        for(const base of [relay,relay.split("/download")[0]+"/image?u="]){
          const r=await fetch(base+encodeURIComponent(uri),{signal:AbortSignal.timeout(15000)});
          assert(r.status>=400);await r.arrayBuffer();
        }
      }
      const yt="https://www.youtube.com/watch?v=aqz-KE-bpKQ";
      const ytStateRaw=(process.env.NEXT_PUBLIC_YOUTUBE_STATE||"").trim();
      const ytState=["available","degraded","unavailable","maintenance"].includes(ytStateRaw)?ytStateRaw:"degraded";
      const ytPaused=ytState==="unavailable"||ytState==="maintenance";
      const priorUnexpected=unexpected;
      for(const path of ["fetch","youtube","youtube/claim","youtube/playlist"]){
        const init=path.endsWith("playlist")?{}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:yt})};
        const r=await fetch("http://127.0.0.1:"+port+"/api/"+path,init);
        const body=await r.text();
        const headerState=r.headers.get("x-lamptik-provider-state");
        if(ytPaused){
          assert.equal(r.status,503,path+" must reject paused YouTube with 503");
          assert.equal(headerState,ytState,path+" must report paused provider state");
          assert.equal(JSON.parse(body)?.error?.code,"PROVIDER_PAUSED",path+" must return PROVIDER_PAUSED");
        }else{
          assert.notEqual(headerState,"unavailable",path+" must not report unavailable while "+ytState);
          assert.notEqual(headerState,"maintenance",path+" must not report maintenance while "+ytState);
          if(r.status===503){
            let parsed=null;try{parsed=JSON.parse(body)}catch{}
            assert.notEqual(parsed?.error?.code,"PROVIDER_PAUSED",path+" must not pause active/degraded YouTube");
          }
        }
      }
      if(!ytPaused){
        const before=hits;
        const videoUrl=relay.replace("platform=tiktok","platform=youtube")+encodeURIComponent("https://fixture.googlevideo.com/2000000/brokenrange");
        const recovered=await measure("youtube206",videoUrl);
        assert.equal(recovered.status,206);
        assert.equal(recovered.sha,expected(2000000));
        assert.equal(hits-before,2);
      }
      const blockedBefore=unexpected;
      const blocked=await fetch(relay.replace("platform=tiktok","platform=youtube")+encodeURIComponent("https://x.googlevideo.com/video"),{signal:AbortSignal.timeout(15000)});
      const blockedLen=(await blocked.arrayBuffer()).byteLength;
      if(ytPaused){
        assert.equal(blocked.status,503,"paused YouTube relay must return 503");
        assert.equal(blockedLen,0);
        assert.equal(unexpected,blockedBefore,"paused YouTube relay must never open upstream");
      }else{
        assert(blocked.status>=400,"unreachable googlevideo relay must fail safely");
        assert.equal(blockedLen,0);
        // Active/degraded mode is allowed to attempt upstream resolution;
        // reset only the intentional googlevideo probe interception below.
        unexpected=priorUnexpected;
      }
      const timed=await measure("timeout",target("1/timeout"));
      assert(timed.status>=400 && !timed.received);
      assert.equal(unexpected,0);
      console.log("Provider isolation (youtube="+ytState+"), origin restrictions and timeout verified");
    }
    if(process.argv.includes("--archive")){
      const u="https://archive.org/download/youtube-aqz-KE-bpKQ/aqz-KE-bpKQ.mp4";
      const direct=await measure("archive",u,"bytes=0-999999",45000);
      const via=await measure("archiveRelay",relay.replace("platform=tiktok","platform=youtube")+encodeURIComponent(u),"bytes=0-999999",45000);
      assert.equal(direct.received,1000000);assert.equal(via.sha,direct.sha);assert.equal(via.cr,direct.cr);
    }
    assert.equal(invalid.status,416);assert.equal(invalid.cr,"bytes */1000000");assert.equal(attempts,1);assert(aborted);
  }finally{https.request=original;setGlobalDispatcher(old);server.close();fixture.close();await agent.destroy();await app.close()}
}
run().then(()=>process.exit(0),e=>{console.log("FAIL",e.name,e.code,e.stack.split("\n").find(l=>l.includes("benchmark-relay")));process.exit(1)});
