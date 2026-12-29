// Run the actual component against a mock view observer. Never navigate to ads.
const assert = require("node:assert/strict");
const ts = require("typescript");
const source = require("node:fs").readFileSync("components/result-panel.tsx", "utf8");
const start = source.indexOf("const offerKey =");
assert(start > 0);
const code = ts.transpileModule(source.slice(start), {
  compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2020 },
}).outputText;
let allowed = true, visible = false, now = 10000000, observe, timer, effect;
const storage = new Map(), listeners = new Map();
class Observer {
  constructor(callback) { observe = ratio => callback([{ intersectionRatio: ratio }]); }
  observe() {}
  disconnect() { observe = undefined; }
}
const win = {
  IntersectionObserver: Observer,
  setTimeout(fn, ms) { assert.equal(ms, 10000); timer = fn; return 1; },
  clearTimeout() { timer = undefined; },
  addEventListener(k, f) { listeners.set(k, f); },
  removeEventListener(k) { listeners.delete(k); },
};
const bindings = {
  React: { createElement: (tag, props, ...children) => ({ tag, props, children }) },
  cn: () => "", Glyph: "glyph", Zap: "zap",
  smartlinkUrl: "https://sponsor.invalid/", notePartnerClick: assert.fail,
  useEffect: f => { effect = f; }, useState: () => [visible, v => { visible = v; }],
  useRef: () => ({ current: {} }), allowAds: () => allowed,
  window: win, document: win, CONSENT_EVENT: "consent", IntersectionObserver: Observer,
  sessionStorage: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) },
  Date: { now: () => now },
};
const render = new Function(...Object.keys(bindings), code + ";return PostSaveOffer;")(...Object.values(bindings));
const view = () => render({ label: "Sponsored", children: "Tip" });
function mount() { visible = false; view(); return effect(); }
allowed = false;
mount();
assert.equal(observe, undefined);
allowed = true;
let clean = mount();
observe(0.49);
assert(!visible && !storage.size);
observe(0.5);
assert(visible);
const [, close, link] = view().children[1].children;
assert.equal(link.props.href, bindings.smartlinkUrl);
assert.equal(link.props.target, "_blank");
assert.match(link.props.rel, /sponsored.*noopener.*noreferrer/);
close.props.onClick();
assert(!visible);
clean();
assert(!timer && !listeners.size);
clean = mount();
observe(1);
assert(!visible);
clean();
for (const action of ["timeout", "consent", "storage", "visibilitychange"]) {
  now += 600000;
  clean = mount();
  observe(1);
  assert(visible);
  if (action === "timeout") timer();
  else {
    if (action === "visibilitychange") win.hidden = true;
    else allowed = false;
    listeners.get(action)();
  }
  assert(!visible);
  clean();
  allowed = true;
  win.hidden = false;
}
bindings.sessionStorage.getItem = () => { throw Error("storage disabled"); };
clean = mount();
observe(1);
assert(!visible);
clean();
console.log("Post-handoff consent, visibility, destination, close, cap, timeout, withdrawal, hidden tab, storage and cleanup passed");
