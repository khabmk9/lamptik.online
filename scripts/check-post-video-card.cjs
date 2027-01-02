// Deterministic component tests. No browser traffic or real ad requests.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const code = ts.transpileModule(fs.readFileSync("components/ads/post-video-card.tsx","utf8"), {
  compilerOptions:{jsx:ts.JsxEmit.ReactJSX, module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText;

function mount({allowed=true, enabled=true, width=350, cap=new Map()}={}) {
  const window = new EventTarget(), document = new EventTarget();
  let now=0, id=0, filled=false, tree, dirty=false, index=0;
  const tasks=new Map(), states=[], effects=[], observers=new Set(), changes=new Set();
  window.setTimeout=(fn,ms)=>{tasks.set(++id,{fn,at:now+ms});return id;};
  window.setInterval=(fn,ms)=>{tasks.set(++id,{fn,at:now+ms,ms});return id;};
  window.clearInterval=window.clearTimeout=k=>tasks.delete(k);
  window.IntersectionObserver=class {
    constructor(cb){this.cb=cb;}
    observe(){observers.add(this);}
    disconnect(){observers.delete(this);}
  };
  const node={clientWidth:width,querySelector:()=>filled};
  const jsx=(type,props)=>({type,props});
  const hooks={
    jsx,jsxs:jsx, useRef:()=>({current:node}),
    useState:v=>{
      const k=index++;
      if(!(k in states)) states[k]=v;
      return [states[k],value=>{dirty ||= states[k]!==value;states[k]=value;}];
    },
    useEffect:(fn,deps)=>{
      const k=index++, prev=effects[k];
      if(!prev || deps.some((x,i)=>x!==prev.deps[i])){
        prev?.cleanup?.();
        effects[k]={deps,cleanup:fn()};
      }
    },
    useProductionAdPlacement:()=>enabled, allowAds:()=>allowed, CONSENT_EVENT:"choice",
    VisualAdSlot:"fixture"
  };
  const api={};
  vm.runInNewContext(code,{
    exports:api,require:()=>hooks,window,document,performance:{now:()=>now},
    IntersectionObserver:window.IntersectionObserver,
    MutationObserver:class {
      constructor(cb){this.cb=cb;}
      observe(){changes.add(this);}
      disconnect(){changes.delete(this);}
    },
    sessionStorage:{getItem:k=>cap.get(k),setItem:(k,v)=>cap.set(k,v)}
  });
  function render(){
    do { dirty=false;index=0;tree=api.PostVideoCard(); } while(dirty);
  }
  render();
  return {
    view(v){for(const o of [...observers])o.cb([{isIntersecting:v,intersectionRatio:+v}]);render();},
    paint(v){filled=v;for(const o of [...changes])o.cb();render();},
    advance(ms){
      const end=now+ms;
      while(tasks.size){
        const [k,job]=[...tasks].sort((a,b)=>a[1].at-b[1].at)[0];
        if(job.at>end)break;
        now=job.at;
        if(job.ms) job.at+=job.ms; else tasks.delete(k);
        job.fn(); render();
      }
      now=end;
    },
    withdraw(){allowed=false;window.dispatchEvent(new Event("choice"));render();},
    hidden(v){document.hidden=v;document.dispatchEvent(new Event("visibilitychange"));render();},
    dismiss(){tree.props.children[0].props.children[1].props.onClick();render();},
    check(on){assert.equal(tree?.props.children[1]?.type==="fixture",on);},
    done(){effects.forEach(e=>e.cleanup?.());assert.equal(tasks.size+observers.size+changes.size,0);}
  };
}
for(const opts of [{allowed:false},{enabled:false},{width:290}]){
  const f=mount(opts);f.view(true);f.check(false);f.done();
}
for(const test of ["elapsed","dismiss","withdraw","no-fill","removed","unmount"]){
  const cap=new Map(), f=mount({cap});
  f.view(false);f.check(false);f.view(true);f.check(true);f.view(true);
  if(test==="no-fill"){f.advance(12000);}
  else {
    f.advance(3000);f.paint(true);f.view(true);
    if(test==="elapsed"){
      f.advance(5000);f.hidden(true);f.advance(20000);f.hidden(false);
      f.view(false);f.advance(15000);f.view(true);f.advance(4999);f.check(true);f.advance(1);
    }
    if(test==="withdraw") f.withdraw();
    if(test==="dismiss") f.dismiss();
    if(test==="removed") f.paint(false);
  }
  if(test!=="unmount")f.check(false);
  f.done();
  const again=mount({cap});again.view(true);again.check(false);again.done();
}
const panel=fs.readFileSync("components/result-panel.tsx","utf8");
assert.equal(panel.split('videoRequest: !sample && meta.format === "mp4"').length,3);
assert.match(panel,/started\?\.videoRequest && !handoffError && <PostVideoCard/);
assert(panel.indexOf("{t.another}")<panel.indexOf("<PostVideoCard"));
console.log("PASS post-video controls, 3 eligibility cases, 6 lifecycle cases and session cap");
