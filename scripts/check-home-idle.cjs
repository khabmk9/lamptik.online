// Exercise the actual hook with a deterministic clock, without network or browser dependencies.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const ts = require("typescript");
const source = fs.readFileSync("components/ads/native-ad-card.tsx", "utf8");
const hook = source.slice(source.indexOf("function useReadingPause"), source.indexOf("export function HomeReadingCard"));
const code = ts.transpileModule(hook, { compilerOptions: {target: ts.ScriptTarget.ES2020} }).outputText;

function fixture(enabled=true) {
  const window = new EventTarget(), document = new EventTarget();
  const stored = new Map(), jobs = new Map();
  let now = 0, id = 0, observe, cleanup, shows = 0, consent = true;
  window.setTimeout = (fn, delay) => { jobs.set(++id,{fn, at:now+delay}); return id; };
  window.clearTimeout = key => jobs.delete(key);
  const advance = ms => {
    now += ms;
    for (const [key, job] of jobs) if (job.at <= now) { jobs.delete(key); job.fn(); }
  };
  document.hasFocus = () => true;
  document.getElementById = document.querySelector = () => null;
  window.IntersectionObserver = class {
    constructor(cb) { observe = v => cb([{isIntersecting:v,intersectionRatio:+v}]); }
    observe() {}
    disconnect() {}
  };
  const ctx = {
    window, document, IntersectionObserver:window.IntersectionObserver,
    sessionStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)},
    SESSION_KEY:"cap", LOADER_ID:"test", allowAds:()=>consent,
    useEffect:fn=>{cleanup=fn();}, useState:()=>[false,v=>{if(v) shows++;}],
  };
  const mount=()=>vm.runInNewContext(code+"\nuseReadingPause("+enabled+",{current:{}})",ctx);
  mount();
  return { document, window, advance, mount, show:v=>observe?.(v), unmount:()=>cleanup?.(),
    deny:()=>{consent=false;}, check:n=>assert.equal(shows,n) };
}

for (const mode of ["timer","offscreen","disabled","withdraw","hidden","editing","unmount","remount-cap","scroll","pointerdown","keydown"]) {
  const f=fixture(mode!=="disabled");
  f.show(mode!=="offscreen");
  f.advance(9999);
  f.check(0);
  if(mode==="hidden") f.document.hidden=true;
  if(mode==="withdraw") f.deny();
  if(mode==="editing") f.document.activeElement={closest:()=>true};
  if(mode==="unmount") f.unmount();
  const reset=["scroll","pointerdown","keydown"].includes(mode);
  if(reset) f.window.dispatchEvent(new Event(mode));
  f.advance(1);
  if(mode==="timer") {
    f.check(1); f.advance(60000); f.check(1);
  } else if(mode==="remount-cap") {
    f.check(1);
    f.unmount(); f.mount(); f.show(true); f.advance(20000); f.check(1);
  } else {
    f.check(0);
    if(reset){ f.advance(9999); f.check(1); }
  }
  f.unmount();
  console.log("PASS",mode);
}
