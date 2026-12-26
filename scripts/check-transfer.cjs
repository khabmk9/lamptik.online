const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
const src=fs.readFileSync('app/api/download/route.ts','utf8');
const fn=["countOnFirstChunk","toByteCount","rangePayloadLength","matchesRange"]
  .map(name=>src.slice(src.indexOf("function "+name+"(")).split("\n}")[0]+"\n}").join("\n");
const logs=[],starts=[];
const {countOnFirstChunk:count,toByteCount,rangePayloadLength,matchesRange}=new Function("countTransferStarted","console",ts.transpile(fn,{target:ts.ScriptTarget.ES2022})+";return {countOnFirstChunk,toByteCount,rangePayloadLength,matchesRange}")(e=>starts.push(e),{log:s=>logs.push(JSON.parse(s.slice(s.indexOf("{"))))});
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
for(const value of ["1.5", "2e3", "0x10", "9007199254740992", "-2", "", null]) {
  assert.equal(toByteCount(value), null);
}
for(const total of ["*", "100"]) {
  const header="bytes 10-13/"+total;
  const response=new Response(null,{status:206,headers:{"Content-Range":header}});
  assert.equal(matchesRange("bytes=10-13",response),true);
  assert.equal(matchesRange("bytes=10-",response),false);
  const bytes=toByteCount(rangePayloadLength(header));
  assert.equal(bytes,4);
  for(const bad of ["abc","abcde"]) {
    await assert.rejects(new Response(count(new Response(bad).body,{status:206,bytes})).text(),/interrupted/);
    assert.equal(logs.at(-1).outcome,"error");
  }
  response.headers.set("Content-Length","4e0");
  assert.equal(matchesRange("bytes=10-13",response),false);
}
const resume=async offset=>{
  assert.equal(offset,2);
  return new Response("cd").body;
};
const stream=count(new Response("ab").body,{status:206,bytes:4},undefined,undefined,resume);
assert.equal(await new Response(stream).text(),"abcd");
assert.equal(logs.at(-1).retries,1);
console.log("Range length, interrupted transfer and suffix resume passed");
})();
