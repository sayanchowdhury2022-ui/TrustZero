import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { chromium } from "playwright-core";
import { newTestPage } from "./browser-page.mjs";
import { createPortableServer } from "../scripts/portable-server.mjs";
import { round2, spatialDist, spatialEvidence } from "../scripts/spatial-paths.mjs";
import { observeScannerWork } from "./scanner-work.mjs";

const captures=resolve(spatialEvidence,round2?"sections":".");
const server=createPortableServer(new URL("../"+spatialDist+"/",import.meta.url));
server.listen(0,"127.0.0.1");
await once(server,"listening");
const origin="http://127.0.0.1:"+server.address().port;
const scenes=["scanner","radar","archive","privacy","recovery"];
let browser,external=0,violations=0;

async function session(width,mode="live") {
  const mobile=width<500;
  const context=await browser.newContext({
    viewport:{width,height:mobile?(width===320?720:844):900},
    hasTouch:mobile,isMobile:mobile,serviceWorkers:"block",
    reducedMotion:mode==="reduced"?"reduce":"no-preference"
  });
  await context.route("**/*",route=>{
    if(new URL(route.request().url()).origin===origin)return route.continue();
    external++;return route.abort();
  });
  await context.routeWebSocket("**/*",socket=>{external++;socket.close();});
  if(mode==="fallback")await context.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  if(round2&&width===1440)await context.addInitScript(observeScannerWork);
  const page=await newTestPage(context);
  await page.exposeFunction("countViolation",()=>violations++);
  await page.addInitScript(()=>{
    document.addEventListener("securitypolicyviolation",()=>window.countViolation());
    window.layoutShift=0;
    new PerformanceObserver(list=>{
      for(const entry of list.getEntries())if(!entry.hadRecentInput)window.layoutShift+=entry.value;
    }).observe({type:"layout-shift",buffered:true});
  });
  assert.equal((await page.goto(origin,{waitUntil:"networkidle"})).status(),200);
  assert.equal(await page.title(),"TrustZero by PRIMEX");
  assert.equal(await page.locator(".station-view").count(),scenes.length);
  return {context,page};
}

const pose=(page,kind)=>page.locator(".station-"+kind).getAttribute("data-pose");
const outline=(page,kind)=>page.locator(".station-"+kind+" path").evaluateAll(paths=>paths.map(p=>p.getAttribute("d")).join(""));
async function position(page,kind) {
  await page.locator(".station-"+kind).evaluate(node=>{
    const end=document.documentElement.scrollHeight-innerHeight;
    const target=scrollY+node.getBoundingClientRect().top+node.offsetHeight/2-innerHeight*.70;
    scrollTo({top:Math.min(end-72,target),behavior:"instant"});
  });
  await page.waitForTimeout(150);
}
// Sample the committed pose against the visible station's actual bounds. A
// wheel can arrive asynchronously and span multiple 42 ms projection periods.
async function settledScene(page,kind,phase,departFrom=null){
  return page.locator(".station-"+kind).evaluate(async(node,{kind,phase,departFrom})=>{
    const start=performance.now();
    let lastY,lastPose,stableSince=start;
    for(;;){
      const now=performance.now(),y=scrollY,pose=node.dataset.pose;
      const box=node.getBoundingClientRect();
      const progress=(innerHeight-box.top)/(innerHeight+box.height);
      const expected=(Math.round(Math.max(0,Math.min(1,progress))*90)/90).toFixed(3);
      if(y!==lastY||pose!==lastPose){
        stableSince=now;
        lastY=y;
        lastPose=pose;
      }
      if(y!==departFrom&&pose===expected&&now-stableSince>=150){
        const faces=Array.from(node.querySelectorAll("path"));
        return {y,pose,paths:faces.map(p=>p.getAttribute("d")),fills:faces.map(p=>p.getAttribute("fill"))};
      }
      if(now-start>=5000){
        throw Error(`${kind} ${phase} did not settle: scrollY=${y} pose=${pose} expectedPose=${expected} departFrom=${departFrom}`);
      }
      await new Promise(resolve=>setTimeout(resolve,25));
    }
  },{kind,phase,departFrom});
}

function sceneAt(state){
  return `scrollY=${state.y} pose=${state.pose}`;
}
async function scannerSnapshot(page) {
  return page.locator(".station-scanner").evaluate(node=>new Promise(resolveSnapshot=>{
    // Match StationView's viewport root and default zero root margin.
    const observer=new IntersectionObserver(([entry])=>{
      observer.disconnect();
      const {top,bottom}=entry.boundingClientRect;
      resolveSnapshot({
        bounds:{top,bottom,intersects:entry.isIntersecting,ratio:entry.intersectionRatio},
        pose:node.dataset.pose,
        geometry:Array.from(node.querySelectorAll("path"),p=>[p.getAttribute("d"),p.getAttribute("fill")])
      });
    });
    observer.observe(node);
  }));
}
async function wheelPastScanner(page,visibleKind) {
  const before=await scannerSnapshot(page);
  const visiblePose=await pose(page,visibleKind);
  const y=await page.evaluate(()=>scrollY);
  await page.mouse.wheel(0,48);
  await page.waitForFunction(([kind,p,y])=>scrollY>=y+48&&
    Number(document.querySelector(".station-"+kind).dataset.pose)>Number(p),[visibleKind,visiblePose,y]);
  const after=await scannerSnapshot(page);
  const measurements={before:before.bounds,after:after.bounds};
  console.log("Scanner intersection during wheel at "+visibleKind,measurements);
  if(!before.bounds.intersects&&!after.bounds.intersects){
    assert.equal(after.pose,before.pose,"offscreen scanner pose changed");
    assert.ok(isDeepStrictEqual(after.geometry,before.geometry),"offscreen scanner geometry changed");
  }
  return measurements;
}
async function frameSample(page) {
  return page.evaluate(()=>new Promise(resolveSample=>{
    const intervals=[];
    let last;
    function frame(now){
      if(last!==undefined)intervals.push(now-last);
      last=now;
      if(intervals.length<45){requestAnimationFrame(frame);return;}
      intervals.sort((a,b)=>a-b);
      resolveSample({intervals:intervals.length,medianMs:intervals[22],p95Ms:intervals[42]});
    }
    requestAnimationFrame(frame);
  }));
}
async function checkScannerWork(page){
  await page.bringToFront();
  const work=()=>page.evaluate(()=>{
    if(document.visibilityState!=="visible"||!document.hasFocus())throw Error("Scanner probe lost foreground");
    return {...window.scannerWork};
  });
  const wheelTo=async y=>{
    await page.mouse.wheel(0,y-await page.evaluate(()=>scrollY));
    await page.waitForFunction(target=>scrollY===target,y);
    await page.waitForTimeout(180); // More than four 42 ms scheduling periods.
  };
  const entryY=await page.locator(".station-scanner").evaluate(node=>
    Math.floor(scrollY+node.getBoundingClientRect().bottom)-48);
  await wheelTo(entryY-64);
  const live=await work();
  await wheelTo(entryY);
  const entry=await scannerSnapshot(page);
  assert.ok(entry.bounds.intersects&&entry.bounds.ratio>0&&entry.bounds.bottom>=48);
  const moved=await work();
  for(const key of ["events","framesQueued","framesRun","reads","paths"])
    assert.ok(moved[key]>live[key],"visible scanner probe must observe "+key);
  await wheelTo(entryY+112);
  const outside=await scannerSnapshot(page);
  assert.ok(!outside.bounds.intersects&&outside.bounds.ratio===0&&outside.bounds.bottom< -48);
  const stopped=await work();
  await position(page,"archive");
  const bounds=await wheelPastScanner(page,"archive");
  assert.ok(!bounds.before.intersects&&!bounds.after.intersects);
  await wheelTo(entryY+112);
  assert.deepEqual(await work(),stopped,"foreground offscreen scanner handled or scheduled work");
  const backOutside=await scannerSnapshot(page);
  assert.deepEqual(backOutside,outside);
  const stepStart=await page.evaluate(()=>window.scannerPoseSteps.length);
  // Enter 24 px past the edge, then retrace the exact original coordinate.
  await wheelTo(entryY+24);
  const first=await scannerSnapshot(page);
  const resumed=await work();
  assert.ok(first.bounds.intersects&&first.bounds.ratio>0);
  assert.ok(resumed.framesRun>stopped.framesRun&&resumed.reads>stopped.reads);
  const travel=entry.bounds.bottom-entry.bounds.top+await page.evaluate(()=>innerHeight);
  const bound=48/travel+1/90+.001;
  assert.ok(Math.abs(Number(first.pose)-Number(outside.pose))<=bound,"re-entry jumped");
  await wheelTo(entryY);
  const restored=await scannerSnapshot(page);
  assert.deepEqual(restored,entry,"reverse wheel restores scanner intersection, pose, paths and fills");
  assert.ok((await work()).paths>stopped.paths,"resumed scanner must draw geometry");
  const steps=await page.evaluate(start=>window.scannerPoseSteps.slice(start),stepStart);
  assert.equal(steps.at(-1),Number(entry.pose),"probe records the final committed pose");
  let previous=Number(outside.pose);
  for(const step of steps){
    assert.ok(Math.abs(step-previous)<=bound,"transient re-entry step exceeded bound");
    previous=step;
  }
  return {live,moved,stopped,resumed,exitPose:outside.pose,reentrySteps:steps,bound,restoredY:entryY};
}
async function checkEntryAction(section,name,width){
  const selector={scanner:".editor button[type=submit]",radar:".exposure-cta",archive:".intel-selector button"}[name];
  if(!selector)return;
  const action=section.locator(selector).first();
  assert.ok(await action.evaluate(node=>{
    const box=node.getBoundingClientRect();
    const hit=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
    return box.y>=0&&box.bottom<=innerHeight&&node.contains(hit);
  }),width+" "+name+" primary action must fit and be reachable on section entry");
  if(name==="scanner"){
    assert.ok(await section.evaluate(n=>{
      const editor=n.querySelector(".editor"),art=n.querySelector(".station-scanner");
      return !!(editor.compareDocumentPosition(art)&Node.DOCUMENT_POSITION_FOLLOWING)&&
        editor.getBoundingClientRect().bottom<=art.getBoundingClientRect().top;
    }),"scanner controls must precede decoration");
  }
  if(name==="archive"){
    for(const button of await section.locator(selector).all()){
      assert.ok(await button.evaluate(node=>{
        const text=document.createRange();
        text.selectNodeContents(node);
        const label=text.getBoundingClientRect(),box=node.getBoundingClientRect();
        return label.left>=box.left&&label.right<=box.right&&box.height>=44;
      }),"category text must fit its touch target");
    }
  }
}
async function captureSections(page,width) {
  for(const [name,selector] of Object.entries({
    entrance:".hero-inside",scanner:"#scanner",radar:"#account-exposure",archive:"#intelligence",recovery:".guide-grid"
  })){
    const section=page.locator(selector);
    await section.evaluate(node=>node.scrollIntoView({block:"start",behavior:"instant"}));
    await page.waitForTimeout(150);
    if(round2&&width<=390)await checkEntryAction(section,name,width);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    for(const el of await section.locator("h1,h2,button:not([hidden]),textarea,a[href],summary").all()){
      if(!await el.isVisible())continue;
      const rect=await el.boundingBox();
      assert.ok(rect.x>=-1&&rect.x+rect.width<=width+1,name+" control or text clips");
    }
    await section.screenshot({path:resolve(captures,width+"-"+name+".png")});
  }
}

try {
  await mkdir(captures,{recursive:true});
  browser=await chromium.launch({channel:"msedge",headless:true,chromiumSandbox:true});
  const {context,page}=await session(1440);
  await page.mouse.move(5,240);
  const metrics={};
  for(const kind of scenes){
    await position(page,kind);
    const before=await settledScene(page,kind,"baseline");
    await page.mouse.wheel(0,64);
    const forward=await settledScene(page,kind,"forward wheel",before.y);
    assert.ok(forward.y>before.y&&Number(forward.pose)>Number(before.pose)&&
      !isDeepStrictEqual(forward.paths,before.paths),
      `${kind} forward wheel: ${sceneAt(before)} -> ${sceneAt(forward)}; expected increased scroll, pose and changed geometry`);

    await page.mouse.wheel(0,-64);
    const reverse=await settledScene(page,kind,"reverse wheel",forward.y);
    assert.ok(reverse.y<forward.y&&Number(reverse.pose)<Number(forward.pose)&&
      !isDeepStrictEqual(reverse.paths,forward.paths),
      `${kind} reverse wheel: ${sceneAt(forward)} -> ${sceneAt(reverse)}; expected decreased scroll, pose and changed geometry`);

    let restored=reverse;
    if(reverse.y!==before.y){
      console.log(`${kind} native reverse settled at ${sceneAt(reverse)}; replaying ${sceneAt(before)}`);
      await page.evaluate(top=>scrollTo({top,behavior:"instant"}),before.y);
      restored=await settledScene(page,kind,"exact return",reverse.y);
    }
    assert.ok(isDeepStrictEqual(restored,before),
      `${kind} exact return: ${sceneAt(restored)}; expected ${sceneAt(before)} and identical SVG paths and fills`);
  }
  await position(page,"radar");
  const sample=frameSample(page);
  for(let i=0;i<24;i++){await page.mouse.wheel(0,i%8<4?20:-20);await page.waitForTimeout(15);}
  metrics.frameSample=await sample;
  const idle=()=>page.locator(".station-view").evaluateAll(nodes=>nodes.map(n=>n.dataset.pose));
  await page.waitForTimeout(150);
  const resting=await idle();
  await page.waitForTimeout(350);
  assert.deepEqual(await idle(),resting);
  metrics.scannerNearRadar=await wheelPastScanner(page,"radar");
  await position(page,"archive");
  const outside=(bounds)=>!bounds.intersects&&bounds.ratio===0&&bounds.bottom < -48;
  assert.ok(outside((await scannerSnapshot(page)).bounds),"scanner must be fully above the viewport before the wheel");
  metrics.scannerNearArchive=await wheelPastScanner(page,"archive");
  assert.ok(outside(metrics.scannerNearArchive.before)&&outside(metrics.scannerNearArchive.after),
    "both geometry samples must be fully outside the viewport");
  if(round2)metrics.scannerWork=await checkScannerWork(page);
  metrics.layoutShift=await page.evaluate(()=>window.layoutShift);
  assert.equal(metrics.layoutShift,0,"unprompted desktop layout shift");
  await captureSections(page,1440);
  await context.close();

  for(const width of [390,320]){
    const {context,page}=await session(width);
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").innerText(),"Skip to scanner");
    await page.keyboard.press("Enter");
    await page.waitForFunction(()=>location.hash==="#scanner");
    await position(page,"radar");
    const before=await pose(page,"radar"),y=await page.evaluate(()=>scrollY);
    const cdp=await context.newCDPSession(page);
    const x=width-12;
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y:450}]});
    for(let i=1;i<=6;i++){
      await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:450-i*15}]});
      await page.waitForTimeout(25);
    }
    await page.waitForTimeout(140);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await page.waitForFunction(([p,y])=>scrollY>y&&Number(document.querySelector(".station-radar").dataset.pose)>Number(p),[before,y]);
    await captureSections(page,width);
    await context.close();
  }
  for(const mode of ["reduced","fallback"]){
    const {context,page}=await session(320,mode);
    await page.locator(".static-caption").waitFor();
    for(const kind of scenes){
      const still=await outline(page,kind);
      await position(page,kind);await page.mouse.wheel(0,48);await page.waitForTimeout(120);
      assert.equal(await outline(page,kind),still);
    }
    if(round2){
      for(const [name,selector] of [["scanner","#scanner"],["radar","#account-exposure"],["archive","#intelligence"]]){
        const section=page.locator(selector);
        await section.evaluate(n=>n.scrollIntoView({block:"start",behavior:"instant"}));
        await checkEntryAction(section,name,320);
      }
    }
    await page.getByRole("button",{name:"Open scanner"}).press("Enter");
    assert.equal(await page.locator(":focus").getAttribute("id"),"submission");
    await context.close();
  }
  assert.deepEqual([external,violations],[0,0]);
  const result={edge:browser.version(),external,violations,...metrics};
  if(round2)await writeFile(resolve(spatialEvidence,"spatial-metrics.json"),JSON.stringify(result,null,2)+"\n");
  console.log("PASS spatial",JSON.stringify(result));
} finally {
  try {await browser?.close();} finally {await new Promise(resolve=>server.close(resolve));}
}
