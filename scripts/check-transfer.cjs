const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
const src=fs.readFileSync('app/api/download/route.ts','utf8');
const fn=src.slice(src.indexOf("function countOnFirstChunk(")).split("\n}")[0]+"\n}";
const logs=[],starts=[];
const count=new Function("countTransferStarted","console",ts.transpile(fn,{target:ts.ScriptTarget.ES2022})+";return countOnFirstChunk")(e=>starts.push(e),{log:s=>logs.push(JSON.parse(s.slice(s.indexOf("{"))))});
(async()=>{
for(const status of [200,206]){
 const data=Buffer.from([0,1,2,3]);
 const out=await new Response(count(new Response(data).body,{status})).arrayBuffer();
 assert.deepEqual(Buffer.from(out),data);
 assert.equal(logs.at(-1).bytes,4);assert.equal(logs.at(-1).status,status);
}
await count(new Response('x').body,{}).cancel();
assert.equal(logs.at(-1).outcome,'cancel');
await assert.rejects(()=>new Response(count(new ReadableStream({start(c){c.error(new Error("private"))}}),{})).text(),/interrupted/);
assert.equal(logs.at(-1).outcome,'error');
await new Response(count(new Response('').body,{})).text();
assert.equal(starts.length,2);assert.equal(logs.length,5);
console.log('5 stream cases passed');
})();
