import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import { request } from "node:http";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { createPortableServer } from "../scripts/portable-server.mjs";

test("portable output does not serve secrets or accept external hosts, and preserves OCR sandbox",async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),"trustzero-portable-"));
  const site=pathToFileURL(dir+sep);
  for(const sub of ["art","assets","ocr"]) await mkdir(new URL(sub,site));
  for(const name of ["index.html","art/mark.svg","art/orbits.svg","art/shield-still.svg","art/evidence-weave.svg",
    "ocr/english.worker.js","ocr/NOTICE.txt","assets/index-ok.js","assets/index-ok.css",".env"])
    await writeFile(new URL(name,site),"synthetic");
  const server=createPortableServer(site).listen(0,"127.0.0.1");
  await once(server,"listening");
  const port=server.address().port;
  const query=(path,method="GET",host)=>new Promise((resolve,reject)=>{
    const r=request({hostname:"127.0.0.1",port,path,method,headers:host?{Host:host}:{}},response=>{
      let data=""; response.setEncoding("utf8");response.on("data",part=>data+=part);
      response.on("end",()=>resolve({status:response.statusCode,headers:response.headers,data}));
    });
    r.on("error",reject);r.end();
  });
  try{
    const page=await query("/");
    assert.equal(page.status,200);
    assert.match(page.headers["content-security-policy"],/connect-src 'none'/u);
    assert.doesNotMatch(page.headers["content-security-policy"],/wasm-unsafe-eval/u);
    const worker=await query("/ocr/english.worker.js","HEAD");
    assert.equal(worker.status,200);assert.equal(worker.data,"");
    assert.match(worker.headers["content-security-policy"],/script-src 'wasm-unsafe-eval'; connect-src 'none'/u);
    assert.equal(worker.headers["cache-control"],"no-store");
    assert.equal((await query("/.env")).status,404);
    assert.equal((await query("/%2e%2e/.env")).status,404);
    assert.equal((await query("/?value=synthetic")).status,404);
    assert.equal((await query("/index.html","POST")).status,405);
    assert.equal((await query("/index.html","GET","example.invalid")).status,421);
  }finally{
    server.close();
    await once(server,"close");
    if(dirname(resolve(dir))!==resolve(tmpdir())||!basename(dir).startsWith("trustzero-portable-")) throw Error("Unexpected cleanup directory");
    await rm(dir,{recursive:true,force:true});
  }
});
