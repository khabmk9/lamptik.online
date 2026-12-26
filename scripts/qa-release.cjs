const fs=require("node:fs"),path=require("node:path"),{spawnSync}=require("node:child_process");
const out=path.resolve(process.env.QA_DIR||".scratch/qa-release");
fs.mkdirSync(out,{recursive:true});
function run(exe,args,env={}){
  const result=spawnSync(exe,args,{stdio:"inherit",env:{...process.env,...env},timeout:900000});
  if(result.status!==0)throw Error("Check failed: "+path.basename(args[0])+" "+(result.error?.code||result.status));
}
const node=process.execPath;
function pythonCommand(){
  if(process.env.QA_PYTHON)return [process.env.QA_PYTHON];
  if(process.platform==="win32"){
    // `python` on Windows is often Python 2.7; the scripts need Python 3.
    const probe=spawnSync("py",["-3","--version"],{stdio:"ignore"});
    if(probe.status===0)return ["py","-3"];
  }
  return ["python3"];
}
const python=pythonCommand();
const npm=process.env.npm_execpath;
const key=path.join(out,"localhost.key"),cert=path.join(out,"localhost.crt");
const env={QA_TLS_KEY:key,QA_TLS_CERT:cert,NODE_PATH:path.join(out,"node_modules"),PLAYWRIGHT_BROWSERS_PATH:path.join(out,"browsers")};
if(!npm)throw Error("Run via npm run qa:release");
if(!process.argv.includes("--reuse")){
  run(node,[npm,"install","--prefix",out,"--no-audit","--no-fund","--ignore-scripts","playwright@1.66.0"]);
  const browserArgs=[path.join(env.NODE_PATH,"playwright/cli.js"),"install"];
  // Linux CI runners need the browser OS libraries (especially WebKit);
  // Playwright installs them with the distribution packages through sudo.
  if(process.platform==="linux"&&process.env.CI==="true")browserArgs.push("--with-deps");
  browserArgs.push("chromium","firefox","webkit");
  run(node,browserArgs,env);
}
run(process.env.QA_OPENSSL||"openssl",["req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN=localhost","-keyout",key,"-out",cert,"-addext","subjectAltName=IP:127.0.0.1"]);
if(!process.argv.includes("--built"))run(node,[npm,"run","verify"]);
for(const test of ["engine-health","ad-fit","ad-slots","ad-experiments","archive-sources","direct-media","reel-audio","tiktok-recovery","mirror-recovery","transfer","backpressure","providers","resolver-timeouts","cache-concurrency","creator-tools","business-report","facebook-retry","segmented-download"])
  run(node,["scripts/check-"+test+".cjs"]);
for(const test of ["test_growth_report","test_daily_report","audit-growth"])run(python[0],[...python.slice(1),"-B","scripts/"+test+".py"]);
for(const test of ["benchmark-relay","check-resource-limits","check-reliability","qa-crawl","check-consent","check-analytics-attempts","growth-browser","measure-home"])
  run(node,["scripts/"+test+".cjs","candidate-"],env);
