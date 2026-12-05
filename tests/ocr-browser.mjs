import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import { preview } from "vite";
import { chromium } from "playwright-core";
import { newTestPage } from "./browser-page.mjs";
import { spatialEvidence } from "../scripts/spatial-paths.mjs";

const origin="http://127.0.0.1:4188",pathToWorker="/ocr/english.worker.js";
const server=await preview({configLoader:"native",preview:{host:"127.0.0.1",port:4188,strictPort:true,open:false}});
let browser;
try{
  browser=await chromium.launch({channel:"msedge",chromiumSandbox:true,headless:true});
  const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:"reduce",serviceWorkers:"block"});
  const requests=[],workerPolicies=[];
  const assets=await readdir(path.resolve(server.config.root,server.config.build.outDir,"assets"));
  const bootstrap=new Map([
    ["/",["document"]],["/art/mark.svg",["image","other"]],
    ["/art/orbits.svg",["image"]],["/art/shield-still.svg",["image"]]
  ]);
  for(const [suffix,type] of [[".js","script"],[".css","stylesheet"]]){
    const entries=assets.filter(name=>name.endsWith(suffix));
    assert.equal(entries.length,1);
    bootstrap.set("/assets/"+entries[0],[type]);
  }
  let loading=true,workerExpected=false;
  let outside=0,unexpected=0,consoleErrors=0,pageErrors=0,csp=0;
  const network=new EventEmitter();
  let hold=false,release;
  await context.routeWebSocket("**/*",socket=>{unexpected++;socket.close();});
  await context.route("**/*",async route=>{
    const request=route.request(),u=new URL(request.url());
    if(u.origin!==origin){outside++;return route.abort();}
    const worker=u.pathname===pathToWorker;
    if(u.href!==origin+u.pathname||request.method()!=="GET"||
      !(worker?workerExpected:loading&&bootstrap.get(u.pathname)?.includes(request.resourceType()))){
      unexpected++;return route.abort();
    }
    requests.push({path:u.pathname,type:request.resourceType()});
    if(worker){
      workerExpected=false;
      network.emit("worker");
      if(hold)await new Promise(resolve=>{release=resolve;});
    }
    return route.continue().catch(()=>{});
  });
  const page=await newTestPage(context);
  context.on("response",response=>{
    if(response.url()===origin+pathToWorker) workerPolicies.push(response.headers());
  });
  page.on("pageerror",()=>pageErrors++);
  page.on("console",msg=>{if(msg.type()==="error")consoleErrors++;});
  await page.exposeFunction("countViolation",()=>csp++);
  await page.addInitScript(()=>document.addEventListener("securitypolicyviolation",()=>window.countViolation()));
  // The bundled app mounts its images after the shell scripts arrive. Observe the
  // same fixed Edge favicon response as the main scanner suite before using inputs.
  const [shell]=await Promise.all([
    page.goto(origin,{waitUntil:"networkidle"}).then(response=>({response,count:requests.length})),
    page.waitForResponse(r=>r.url()===origin+"/art/mark.svg"&&r.request().resourceType()==="other"&&r.ok())
  ]);
  const pagePolicy=shell.response.headers()["content-security-policy"];
  assert.match(pagePolicy,/worker-src 'self'/u);assert.match(pagePolicy,/connect-src 'none'/u);
  assert.doesNotMatch(pagePolicy,/unsafe-eval|blob:/u);
  await page.getByRole("button",{name:"Screenshot",exact:true}).waitFor();
  await page.evaluate(()=>Promise.all(Array.from(document.images,image=>image.decode())));
  assert.deepEqual(new Set(requests.map(r=>r.path)),new Set(bootstrap.keys()),"fixed bootstrap resources only");
  assert.deepEqual([outside,unexpected,csp],[0,0,0]);
  console.log("Bootstrap requests at networkidle / before first input",shell.count,requests.length);
  console.log("Fixed resources observed after networkidle",requests.slice(shell.count).map(r=>r.type+" "+r.path));
  loading=false;
  const initial=requests.length;
  const choose=page.getByLabel("Choose a screenshot"),review=page.getByLabel("Review or enter screenshot text");
  async function selectFile(image){
    const before=requests.length;
    workerExpected=true;
    await Promise.all([
      once(network,"worker",{signal:AbortSignal.timeout(20_000)}),
      choose.setInputFiles(image)
    ]);
    assert.deepEqual(requests.slice(before).map(r=>r.path),[pathToWorker]);
  }
  async function fixture(mime){
    const data=await page.evaluate(type=>{
      const canvas=document.createElement("canvas");canvas.width=900;canvas.height=180;
      const ctx=canvas.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,900,180);
      ctx.fillStyle="black";ctx.font="34px Arial";
      ctx.fillText("Synthetic delivery notice",30,65);
      ctx.fillText("Send your OTP immediately.",30,125);
      return canvas.toDataURL(type).split(",")[1];
    },mime);
    return {name:mime==="image/png"?"sample.png":"sample.jpg",mimeType:mime,buffer:Buffer.from(data,"base64")};
  }
  const png=await fixture("image/png"),jpeg=await fixture("image/jpeg");
  await page.getByRole("button",{name:"Screenshot",exact:true}).click();
  await page.getByRole("button",{name:"Try a demo"}).click();
  await page.getByLabel("Message text").waitFor();
  await page.waitForFunction(()=>document.activeElement?.id==="submission");
  await page.getByRole("button",{name:"Screenshot",exact:true}).click();
  await review.fill("Manual sample: send your OTP immediately.");
  await page.getByRole("button",{name:"Analyse reviewed text"}).click();
  await page.getByRole("heading",{name:"High risk"}).waitFor();
  assert.equal(requests.length,initial,"manual text fallback makes no requests");
  assert.deepEqual([outside,unexpected,csp],[0,0,0],"no blocked attempts during manual entry");
  await page.getByRole("button",{name:"Clear session"}).click();
  assert.equal(await review.inputValue(),"");
  async function recognise(image){
    const started=Date.now();
    await selectFile(image);
    await page.waitForFunction(()=>/send your otp immediately/i.test(document.querySelector("#reviewed-text")?.value)||!!document.querySelector(".screenshot [role=alert]"),undefined,{timeout:65_000});
    const error=page.locator(".screenshot [role=alert]");
    assert.equal(await error.count()?await error.textContent():"","","recognition failed");
    assert.match(await review.inputValue(),/synthetic delivery notice/iu);
    assert.match(await review.inputValue(),/send your otp immediately/iu);
    assert.equal(await page.locator(".results").count(),0,"requires separate review/submit");
    return Date.now()-started;
  }
  const pngMs=await recognise(png);
  await review.fill((await review.inputValue())+" Reviewed.");
  await page.getByRole("button",{name:"Analyse reviewed text"}).click();
  await page.getByRole("heading",{name:"High risk"}).waitFor();
  if(process.env.TRUSTZERO_CAPTURE==="1"){
    const dir=path.resolve(spatialEvidence);await mkdir(dir,{recursive:true});
    await page.locator("#scanner").screenshot({path:path.join(dir,"screenshot-ocr.png")});
  }
  await page.getByRole("button",{name:"Clear session"}).click();
  const jpegMs=await recognise(jpeg);
  await selectFile({name:"mismatch.jpg",mimeType:"image/jpeg",buffer:png.buffer});
  await page.getByRole("alert").filter({hasText:"could not be validated"}).waitFor();
  assert.equal(await review.inputValue(),"");
  await page.getByRole("button",{name:"Clear session"}).click();
  assert.equal(await page.getByRole("alert").count(),0);
  await selectFile({name:"sample.txt",mimeType:"text/plain",buffer:Buffer.from("Synthetic unsupported format")});
  await page.getByRole("alert").filter({hasText:"could not be validated"}).waitFor();

  // Hold only the fixed worker response. A cancellation or mode change during
  // startup must be final even if that response becomes available afterwards.
  for(const action of ["cancel","switch","clear"]){
    hold=true;release=undefined;
    await selectFile(png);
    assert.equal(typeof release,"function","worker response held before cancellation");
    if(action==="cancel")await page.getByRole("button",{name:"Cancel extraction"}).click();
    if(action==="switch")await page.getByRole("button",{name:"Message",exact:true}).click();
    if(action==="clear")await page.getByRole("button",{name:"Clear session"}).click();
    hold=false;release?.();
    if(action==="switch")await page.getByRole("button",{name:"Screenshot",exact:true}).click();
    assert.equal(await review.inputValue(),"");assert.equal(await page.locator(".results").count(),0);
    assert.ok(await review.isEnabled());
  }
  await review.fill("After cancellation the user controls this text.");
  await page.waitForTimeout(250);assert.match(await review.inputValue(),/After cancellation/u);
  await page.getByRole("button",{name:"Clear session"}).click();
  await page.setViewportSize({width:320,height:740});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(await page.evaluate(async()=>[localStorage.length,sessionStorage.length,(await indexedDB.databases()).length,(await caches.keys()).length]),[0,0,0,0]);
  assert.equal((await context.cookies(origin)).length,0);
  assert.deepEqual([outside,unexpected,pageErrors,csp],[0,0,0,0]);
  assert.equal(consoleErrors,0);
  assert.deepEqual(requests.slice(initial).map(r=>r.path),Array(7).fill(pathToWorker),
    "one worker per file selection, including validation and cancelled startups");
  assert.ok(workerPolicies.length>=4,"responses for both recognised and both rejected files");
  for(const h of workerPolicies){
    assert.equal(h["cache-control"],"no-store");
    assert.match(h["content-security-policy"],/script-src 'wasm-unsafe-eval'; connect-src 'none'; worker-src 'none'/u);
    assert.doesNotMatch(h["content-security-policy"],/'unsafe-eval'|'self'|https?:/u);
  }
  console.log("PASS English OCR in private Edge",browser.version(),{pngMs,jpegMs,initialAssets:initial,workerRequests:requests.length-initial,external:outside,unexpected,storageEntries:0,originCookies:0,cspViolations:csp});
}finally{try{await browser?.close();}finally{await new Promise(resolve=>server.httpServer.close(resolve));}}
