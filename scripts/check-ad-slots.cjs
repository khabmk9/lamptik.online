const ts=require("typescript"),fs=require("fs"),assert=require("node:assert/strict")
const src=fs.readFileSync("components/ads/visual-ad-slot.tsx","utf8")
assert.match(src,/creativeStatus !== "confirmed"/)
const part=src.slice(src.indexOf("    let observer: MutationObserver"),src.indexOf("      // StrictMode"))
const code=ts.transpile("function mount(){const host={appendChild(x){if(!x.src)throw Error()}};"+part+"}}",{target:ts.ScriptTarget.ES2020})
for(const scenario of ["confirmed","late","normal","hidden","small","consent","consent-withdrawal","teardown","blank","empty","unloaded","burst","visible-unverified","genuine-creative","delayed-confirmation"]){
 const win=new EventTarget(),frame=new EventTarget(),doc=new EventTarget(),events=[]
 let size=300,opacity="1",consent="granted",filled=false,timer
 if(scenario==="hidden")opacity="0"
 if(scenario==="small"||scenario==="late"||scenario==="teardown"||scenario==="delayed-confirmation")size=1
 if(scenario==="consent"||scenario==="consent-withdrawal")consent="denied"
 let reads=0;const confirmedSet=new Set(["confirmed","consent","burst","genuine-creative","delayed-confirmation"]);doc.querySelectorAll=()=>{reads++;return scenario==="empty"?[]:[{getAttribute:()=>scenario==="blank"?"about:blank":"https://example.org/",tagName:["confirmed","unloaded","genuine-creative"].includes(scenario)?"IMG":"IFRAME",naturalWidth:scenario==="unloaded"?0:(["confirmed","genuine-creative"].includes(scenario)?2:1),getBoundingClientRect:()=>({width:size,height:size}),srcdoc:confirmedSet.has(scenario)?"<p>x</p>":"",contentDocument:confirmedSet.has(scenario)?{body:{childElementCount:1}}:null}]}
 doc.defaultView={getComputedStyle:()=>({opacity})}
 frame.contentDocument=doc;frame.style={};let raf;win.requestAnimationFrame=f=>{raf=f;return 1};win.cancelAnimationFrame=()=>raf=null;const flush=()=>{raf?.();raf=null}
 win.setTimeout=f=>{timer=f;return 1};win.clearTimeout=()=>{timer=null}
 class Observer {observe(){} disconnect(){}}
 const run=new Function("window","frame","readConsent","trackEvent","setFilled","setExpired","MutationObserver","CONSENT_EVENT","variant","format","setStage","setCreativeStatus","creativeRef",code+";return mount()")
 const cleanup=run(win,frame,()=>consent,(name,params)=>{if(name==="ad_slot_result")events.push(params)},v=>filled=v,v=>assert.equal(v,true),Observer,"consent","result","rectangle",()=>{},()=>{},{current:"none"})
 assert.equal(timer,undefined)
 frame.dispatchEvent(new Event("load"))
 if(scenario==="teardown"){cleanup();assert.equal(timer,null);assert.equal(events.length,0);continue}
 if(scenario==="consent"){assert.equal(events.length,0);consent="granted";win.dispatchEvent(new Event("consent"))}
 if(scenario==="consent-withdrawal"){assert.equal(events.length,0);cleanup();continue}
 if(scenario==="burst"){const count=reads;for(let i=0;i<20;i++)doc.dispatchEvent(new Event("load"));flush();assert.equal(reads,count+1)}
 timer?.()
 if(scenario==="late"||scenario==="delayed-confirmation"){size=300;doc.dispatchEvent(new Event("load"));flush();assert(filled)}
 win.dispatchEvent(new Event("consent"))
 assert.equal(frame.inert,!filled);assert.equal(frame.style.opacity,filled?"1":"0");assert.equal(events.length,1);assert.equal(events[0].outcome,["confirmed","consent","burst","genuine-creative"].includes(scenario)?"filled":"timeout")
 cleanup()
}
console.log("15 simulated slot scenarios passed")
