const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict')
let src=fs.readFileSync('components/ads/visual-ad-slot.tsx','utf8')
const a=src.indexOf('    const host = adHostRef.current;',src.indexOf('}, [creativeStatus, format, variant]);')), b=src.indexOf('  }, [format, variant]);',a)
assert(a>0&&b>a)
const code=ts.transpile('function measureSlot(){'+src.slice(a,b)+'}',{target:ts.ScriptTarget.ES2020})
for(const [format,width] of [['rectangle',300],['leaderboard',728]]){
 let host={clientWidth:0},seen=[],resize,stopped=false
 class Observer{constructor(f){resize=f}observe(h){assert.equal(h,host)} disconnect(){stopped=true}}
 let clean=new Function('adHostRef','variant','format','setFits','ResizeObserver',code+';return measureSlot()')({current:host},'under-tool',format,x=>seen.push(x),Observer)
 for(let w of [width-1,width,width+1,0]){host.clientWidth=w;resize()}
 assert.deepEqual(seen,[false,false,true,true,false]);clean();assert(stopped)
 console.log(format,'hidden, undersized, exact fit, larger and cleanup passed')
}
