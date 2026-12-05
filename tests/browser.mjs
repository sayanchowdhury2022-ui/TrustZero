import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { preview } from "vite";
import { chromium } from "playwright-core";
import { newTestPage } from "./browser-page.mjs";
import { round2, spatialEvidence } from "../scripts/spatial-paths.mjs";

const target=path.resolve(round2?spatialEvidence+"/downloads":".tooling/browser");
const captures=path.resolve(round2?spatialEvidence+"/scanner-suite":process.env.TRUSTZERO_CAPTURE_DIR??"docs/preview");
const port=Number(process.env.TRUSTZERO_TEST_PORT??4183);
assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535,"valid loopback test port");
await mkdir(target,{recursive:true});
if(process.env.TRUSTZERO_CAPTURE==="1") await mkdir(captures,{recursive:true});
const server=await preview({configLoader:"native",preview:{host:"127.0.0.1",port,strictPort:true,open:false}});
const origin="http://127.0.0.1:"+port;
let browser;
try {
  browser=await chromium.launch({channel:"msedge",chromiumSandbox:true,headless:true,downloadsPath:target});
  async function setup(reducedMotion,width,height,withoutCanvas=false) {
    const context=await browser.newContext({viewport:{width,height},reducedMotion,serviceWorkers:"block"});
    const audit={requests:0,external:0,unexpected:0,errors:0,violations:0,localPaths:[]};
    await context.routeWebSocket("**/*",socket=>{audit.unexpected++;socket.close();});
    await context.route("**/*",async route=>{
      const u=new URL(route.request().url());audit.requests++;
      if(u.origin!==origin){audit.external++;return route.abort();}
      const known=u.pathname==="/" || /^\/assets\/index-[\w-]+\.(?:js|css)$/u.test(u.pathname)
        || ["/art/mark.svg","/art/orbits.svg","/art/shield-still.svg","/art/evidence-weave.svg"].includes(u.pathname);
      if(!known || u.search || route.request().method()!=="GET"){audit.unexpected++;return route.abort();}
      audit.localPaths.push(u.pathname+" ["+route.request().resourceType()+"]");
      return route.continue();
    });
    const page=await newTestPage(context);
    page.on("pageerror",()=>audit.errors++);
    page.on("console",m=>{if(m.type()==="error")audit.errors++;});
    await page.exposeFunction("countCspViolation",()=>audit.violations++);
    await page.addInitScript(()=>document.addEventListener("securitypolicyviolation",()=>window.countCspViolation()));
    await page.addInitScript(()=>{window.shieldDraws=0;const draw=WebGLRenderingContext.prototype.drawArrays;WebGLRenderingContext.prototype.drawArrays=function(...args){window.shieldDraws++;return draw.apply(this,args);};});
    if(withoutCanvas) await page.addInitScript(()=>{
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type==="webgl"?null:original.call(this,type,...args);
      };
    });
    const icon=page.waitForResponse(r=>r.url()===origin+"/art/mark.svg" && r.request().resourceType()==="other");
    const response=await page.goto(origin,{waitUntil:"networkidle"});
    await icon;
    assert.match(response.headers()["content-security-policy"],/frame-ancestors 'none'/u);
    assert.match(response.headers()["content-security-policy"],/connect-src 'none'/u);
    assert.equal(response.headers()["x-content-type-options"],"nosniff");
    return {context,page,audit,initial:audit.requests};
  }
  async function verifyPrivacy(session) {
    const {page,context,audit,initial}=session;
    assert.deepEqual(await page.evaluate(async()=>[localStorage.length,sessionStorage.length,(await indexedDB.databases()).length,(await caches.keys()).length]),[0,0,0,0]);
    assert.equal((await context.cookies(origin)).length,0,"app origin cookie count");
    assert.equal(audit.requests,initial,"unexpected requests after initial load: "+audit.localPaths.slice(initial).join(", "));
    assert.deepEqual([audit.external,audit.unexpected,audit.errors,audit.violations],[0,0,0,0]);
  }
  async function capture(page,name) {
    if(process.env.TRUSTZERO_CAPTURE==="1")await page.screenshot({path:path.join(captures,name+".png")});
  }
  async function hasNoOverflow(page) {
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  }
  async function save(page,format) {
    const pending=page.waitForEvent("download");
    await page.getByRole("button",{name:"Save "+format+" report"}).click();
    const file=await pending;assert.equal(file.suggestedFilename(),format==="text"?"TrustZero-report.txt":"TrustZero-report.json");
    return readFile(await file.path(),"utf8");
  }
  const desktop=await setup("no-preference",1440,1000);
  const {page}=desktop;
  await page.getByRole("button",{name:"Pause scene motion"}).waitFor();
  const snapshot=async()=>(await page.locator("canvas").screenshot()).toString("base64");
  const track=page.locator(".hero");
  const stage=page.locator(".hero-inside");
  const art=page.locator(".hero-art");
  const derived=()=>art.evaluate(n=>Number(n.dataset.scrollProgress));
  const pose=()=>stage.evaluate(n=>n.getBoundingClientRect().top);
  await page.mouse.move(28,220);
  const initial=await snapshot();
  await capture(page,"desktop-scroll-01-acquire");
  const travel=await track.evaluate(n=>n.offsetHeight-n.querySelector(".hero-inside").offsetHeight);
  const start=await track.evaluate(n=>n.getBoundingClientRect().top+scrollY);
  const inspectY=Math.round(start+.44*travel),verifyY=Math.round(start+.98*travel);
  await page.mouse.wheel(0,inspectY);
  await page.waitForFunction(()=>{const p=Number(document.querySelector(".hero-art").dataset.scrollProgress);return p>.30&&p<.56;});
  assert.ok(Math.abs(await pose())<3,"stage stays pinned while scrolling");
  assert.notEqual(await snapshot(),initial);
  const inspect=await snapshot();
  await capture(page,"desktop-scroll-02-inspect");
  const evidenceY=Math.round(start+.86*travel);
  await page.mouse.wheel(0,evidenceY-inspectY);
  await page.waitForFunction(()=>document.querySelector(".signal-card sup")?.textContent==="01");
  assert.equal(await page.locator(".signal-card sup").count(),1);
  assert.equal(await page.locator(".signal-card mark.identified").innerText(),"ten minutes01");
  await page.mouse.wheel(0,verifyY-evidenceY);
  await page.waitForFunction(()=>Number(document.querySelector(".hero-art").dataset.scrollProgress)>.94);
  assert.ok(Math.abs(await pose())<3,"stage stays pinned for the next beat");
  assert.notEqual(await snapshot(),inspect);
  assert.deepEqual(await page.locator(".signal-card sup").allTextContents(),["01","02"]);
  await capture(page,"desktop-scroll-03-verify");
  await page.mouse.wheel(0,inspectY-verifyY);
  await page.waitForFunction(()=>document.querySelector(".hero-art")?.dataset.beat==="2");
  assert.ok(Math.abs(await pose())<3,"reverse wheel returns to Inspect while pinned");
  await page.mouse.wheel(0,1005);
  await page.waitForFunction(()=>document.querySelector(".hero-inside").getBoundingClientRect().bottom<0);
  assert.ok(await track.evaluate(n=>n.getBoundingClientRect().bottom<0),"native scroll leaves the sequence");
  await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  await page.waitForFunction(()=>Number(document.querySelector(".hero-art").dataset.scrollProgress)===0);
  await page.waitForTimeout(150);const first=await page.evaluate(()=>window.shieldDraws);
  await page.waitForTimeout(180);assert.equal(await page.evaluate(()=>window.shieldDraws),first,"idle scene is stationary");
  await page.getByRole("button",{name:"Pause scene motion"}).click();
  await page.getByRole("button",{name:"Resume scene motion"}).waitFor();
  const fixed=await derived();await page.mouse.wheel(0,125);await page.waitForTimeout(130);assert.equal(await derived(),fixed,"pause freezes scroll-driven pose");
  const paused=await page.evaluate(()=>window.shieldDraws);await page.waitForTimeout(175);assert.equal(await page.evaluate(()=>window.shieldDraws),paused);await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  await hasNoOverflow(page);
  await capture(page,"desktop-overview");
  await page.getByRole("button",{name:"Resume scene motion"}).click();
  await page.getByRole("button",{name:"Analyse a threat"}).click();
  assert.ok(await page.getByLabel("Message text").evaluate(n=>document.activeElement===n));
  // Keyboard reachability of sample, mode selection, scan and guide dismiss.
  await page.keyboard.press("Shift+Tab");
  assert.equal(await page.evaluate(()=>document.activeElement.textContent.trim()),"Use a sample");
  await page.keyboard.press("Enter");
  assert.ok((await page.getByLabel("Message text").inputValue()).includes("OTP"));
  await page.getByLabel("Message text").fill("Send your OTP 000000 immediately. <synthetic-mark> https://case.example/private-segment?q=redacted");
  await page.keyboard.press("Tab");await page.keyboard.press("Enter");
  await page.getByRole("heading",{name:"High risk",exact:true}).waitFor();
  const report=page.getByRole("region",{name:"High risk"});
  assert.equal(await report.locator("synthetic-mark,a[href]").count(),0);
  await report.locator("summary").filter({hasText:"Request for private information"}).click();
  await page.locator("#scanner").evaluate(n=>n.scrollIntoView({behavior:"instant"}));
  await capture(page,"desktop-scan");
  await page.setViewportSize({width:1440,height:700});
  await page.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:"instant"}));
  await page.waitForFunction(()=>document.querySelector("canvas").getBoundingClientRect().bottom<0);
  await page.waitForTimeout(120);
  const offscreen=await page.evaluate(()=>window.shieldDraws);await page.waitForTimeout(180);assert.equal(await page.evaluate(()=>window.shieldDraws),offscreen,"offscreen renderer is idle");
  await page.setViewportSize({width:1440,height:1000});
  for(const fmt of ["text","JSON"]){
    const contents=await save(page,fmt);
    assert.doesNotMatch(contents,/000000|private-segment|synthetic-mark|q=redacted/u);
    assert.match(contents,/case\[\.\]example/u);
  }
  await page.getByRole("button",{name:"URL",exact:true}).focus();await page.keyboard.press("Space");
  await page.getByLabel("URL to inspect").fill("https://someone:test@sample.example");
  await page.getByRole("button",{name:"Analyse",exact:true}).click();await page.getByText("Embedded credentials",{exact:true}).waitFor();
  await page.getByLabel("URL to inspect").fill("bad url");assert.equal(await page.getByText("Save text report").count(),0);
  await page.getByRole("button",{name:"Analyse",exact:true}).click();await page.getByRole("alert").waitFor();
  await page.getByRole("button",{name:"Email",exact:true}).click();
  await page.getByLabel("Email body").fill("Synthetic delivery details attached as text.");
  await page.getByLabel("Optional pasted headers").fill("From: box@example.org\nReply-To: synthetic@example.net");
  await page.getByRole("button",{name:"Analyse",exact:true}).click();await page.getByText("Different reply domain",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Clear session"}).click();
  assert.equal(await page.getByLabel("Email body").inputValue(),"");assert.equal(await page.getByLabel("Optional pasted headers").inputValue(),"");
  assert.equal(await page.locator(".results").count(),0);
  for(const name of ["Privacy","Emergency help"]) {
    const button=page.getByRole("button",{name,exact:true});
    await button.focus();await page.keyboard.press("Enter");await page.getByRole("dialog").waitFor();
    if(name==="Emergency help") {
      assert.equal(await page.getByRole("dialog").getByRole("link").getAttribute("href"),"https://cybercrime.gov.in/");
      await page.getByRole("dialog").locator("summary").first().click();
      await page.getByText(/Contact your bank or payment provider immediately/).waitFor();
    }
    await page.keyboard.press("Escape");assert.equal(await page.getByRole("dialog").count(),0);
    assert.ok(await button.evaluate(n=>n===document.activeElement));
  }
  await verifyPrivacy(desktop);await desktop.context.close();
  async function staticEvidence(page,mode){
    for(const width of [320,390]){
      await page.setViewportSize({width,height:width===320?720:844});
      await page.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
      const caption=page.locator(".static-caption");
      await caption.waitFor();
      await hasNoOverflow(page);
      for(const name of ["Analyse a threat","Try a demo"]){
        const button=page.getByRole("button",{name,exact:true});
        await button.focus();
        assert.ok(await button.evaluate(n=>{const r=n.getBoundingClientRect();return document.activeElement===n&&r.left>=0&&r.right<=innerWidth&&r.height>=44;}));
      }
      await capture(page,mode+"-"+width);
    }
  }
  const mobile=await setup("reduce",390,844);const m=mobile.page;
  const still=m.locator('img[src="/art/shield-still.svg"]');
  assert.ok(await still.isVisible());assert.ok(await still.evaluate(n=>n.complete&&n.naturalWidth>0));
  assert.equal(await m.locator("canvas").isVisible(),false);assert.equal(await m.locator(".motion").count(),0);
  assert.equal(await m.getByRole("group",{name:"Explore shield stages"}).count(),0);
  assert.equal(await m.locator(".scene").evaluate(node=>getComputedStyle(node).animationName),"none","reduced-motion scene remains static");
  await staticEvidence(m,"reduced");
  await hasNoOverflow(m);await capture(m,"mobile-overview");
  await m.getByRole("button",{name:"Analyse a threat"}).click();
  const mobileEntry=m.getByLabel("Message text");
  await m.waitForFunction(()=>{const el=document.querySelector("#submission"), b=el?.getBoundingClientRect();return !!b&&b.top>=0&&b.top<innerHeight&&document.activeElement===el;});
  await mobileEntry.fill("A fictional parcel is on hold. Pay a refundable delivery fee immediately.");
  await m.getByRole("button",{name:"Analyse",exact:true}).click();
  await m.getByText("Refundable delivery fee demand",{exact:true}).waitFor();
  await m.getByRole("button",{name:"Clear session"}).click();
  assert.equal(await mobileEntry.inputValue(),"");
  await mobileEntry.fill("Hi Mum, this is my new number. Could you send me INR 80?");
  await m.getByRole("button",{name:"Analyse",exact:true}).click();
  const family=m.locator("summary").filter({hasText:"New-number payment request"});
  await family.click();
  await m.getByText(/Call your relative on the number you already had/).waitFor();
  await m.getByRole("button",{name:"Clear session"}).click();
  await mobileEntry.fill("Hi Mum, this is my new number. Can we catch up tomorrow?");
  await m.getByRole("button",{name:"Analyse",exact:true}).click();
  await m.getByRole("heading",{name:"Few detected indicators"}).waitFor();
  assert.equal(await family.count(),0);
  const loss=m.getByRole("button",{name:"Money already sent?"});
  await loss.press("Enter");
  const help=m.getByRole("dialog");
  await help.getByText(/Contact your bank or payment provider immediately/).waitFor();
  await help.getByText("1930",{exact:true}).waitFor();
  const official=help.getByRole("link",{name:/National Cyber Crime Reporting Portal/});
  assert.equal(await official.getAttribute("href"),"https://cybercrime.gov.in/");
  assert.match(await official.getAttribute("rel"),/noreferrer/u);
  await m.keyboard.press("Escape");
  assert.ok(await loss.evaluate(n=>n===document.activeElement));
  await m.getByRole("button",{name:"Clear session"}).click();
  await m.getByRole("button",{name:"Try a demo"}).click();await m.locator(".results").waitFor();await hasNoOverflow(m);
  await m.locator("#scanner").evaluate(n=>n.scrollIntoView({behavior:"instant"}));await capture(m,"mobile-scanner");
  await m.locator(".results").evaluate(n=>n.scrollIntoView({behavior:"instant"}));await capture(m,"mobile-report");
  await m.setViewportSize({width:320,height:720});await hasNoOverflow(m);
  for(const label of ["Message","URL","Email"]){await m.getByRole("button",{name:label,exact:true}).click();await hasNoOverflow(m);}
  await verifyPrivacy(mobile);await mobile.context.close();
  const fallback=await setup("no-preference",390,844,true);const f=fallback.page;
  assert.ok(await f.locator('img[src="/art/shield-still.svg"]').evaluate(n=>n.complete&&n.naturalWidth>0&&getComputedStyle(n).visibility==="visible"));
  assert.equal(await f.locator("canvas").isVisible(),false);
  await staticEvidence(f,"webgl-unavailable");
  await f.getByRole("button",{name:"Open scanner"}).press("Enter");
  assert.equal(await f.locator(":focus").getAttribute("id"),"submission");
  await f.getByLabel("Message text").fill("Synthetic notice: send your OTP immediately.");
  await f.getByRole("button",{name:"Analyse",exact:true}).click();
  const content=await save(f,"text");assert.match(content,/High risk/u);assert.match(content,/MSG-03/u);
  await verifyPrivacy(fallback);await fallback.context.close();
  const touch=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:"no-preference",serviceWorkers:"block"});
  const motionPage=await newTestPage(touch);
  try{
    let external=0;
    await touch.routeWebSocket("**/*",socket=>{external++;socket.close();});
    await motionPage.exposeFunction("countCspViolation",()=>external++);
    await motionPage.addInitScript(()=>document.addEventListener("securitypolicyviolation",()=>window.countCspViolation()));
    await touch.route("**/*",route=>{
      if(new URL(route.request().url()).origin===origin)return route.continue();
      external++;return route.abort();
    });
    await motionPage.goto(origin);
    await motionPage.getByRole("button",{name:"Pause scene motion"}).waitFor();
    const cdp=await touch.newCDPSession(motionPage);
    assert.ok(await motionPage.locator(".scroll-cue").evaluate(n=>n.offsetHeight<21&&n.getBoundingClientRect().right<=innerWidth),"phone entry cue occupies one line");
    await capture(motionPage,"mobile-scroll-01-acquire");
    const buttons=motionPage.getByRole("group",{name:"Explore shield stages"});
    await motionPage.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
    async function swipe(distance){
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:365,y:700}]});
      for(let i=1;i<=8;i++){
        await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:365,y:700-i*distance/8}]});
        await motionPage.waitForTimeout(28);
      }
      await motionPage.waitForTimeout(145);
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    }
    await swipe(280);
    console.log("touch pose",await motionPage.evaluate(()=>[scrollY,document.querySelector(".hero-art").dataset.scrollProgress]));
    await motionPage.waitForFunction(()=>document.querySelector(".hero-art")?.dataset.beat==="2");
    const gap=await motionPage.evaluate(()=>document.querySelector(".cinema-beats").getBoundingClientRect().top-document.querySelector(".scene canvas").getBoundingClientRect().bottom);
    assert.ok(gap>=4,"mobile stage controls clear the entire drawing buffer");
    await capture(motionPage,"mobile-scroll-02-inspect");
    await swipe(180);
    console.log("touch pose",await motionPage.evaluate(()=>[scrollY,document.querySelector(".hero-art").dataset.scrollProgress]));
    await motionPage.waitForFunction(()=>document.querySelector(".hero-art")?.dataset.beat==="3");
    await capture(motionPage,"mobile-scroll-03-verify");
    assert.ok(await motionPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await motionPage.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
    const first=await motionPage.evaluate(()=>scrollY);
    const verifyBox=await buttons.getByRole("button",{name:"Verify"}).boundingBox();
    assert.ok(verifyBox&&verifyBox.y>=0&&verifyBox.y+verifyBox.height<844,"Verify control is in the touch viewport");
    const point={x:verifyBox.x+verifyBox.width/2,y:verifyBox.y+verifyBox.height/2};
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await motionPage.waitForFunction(()=>Number(document.querySelector(".hero-art").dataset.scrollProgress)>.98);
    assert.equal(await buttons.getByRole("button",{name:"Verify"}).getAttribute("aria-pressed"),"true");
    assert.ok(Math.abs(await motionPage.evaluate(()=>scrollY)-first)<2,"tap does not scroll");
    const acquire=buttons.getByRole("button",{name:"Acquire"});
    await acquire.focus();await motionPage.keyboard.press("Enter");
    await motionPage.waitForFunction(()=>Number(document.querySelector(".hero-art").dataset.scrollProgress)<.02);
    assert.equal(await acquire.getAttribute("aria-pressed"),"true");
    await capture(motionPage,"mobile-keyboard-acquire");
    await motionPage.setViewportSize({width:320,height:720});
    for(const name of ["Inspect","Acquire","Verify"]){await buttons.getByRole("button",{name}).press("Enter");await motionPage.waitForFunction(label=>document.querySelector(".cinema-beats [aria-pressed=true]")?.textContent.includes(label),name);await hasNoOverflow(motionPage);assert.ok(await buttons.getByRole("button",{name}).evaluate(n=>n.matches(":focus-visible")));await capture(motionPage,"320-keyboard-"+name.toLowerCase());}
    await motionPage.getByRole("button",{name:"Analyse a threat"}).click();
    const input=motionPage.getByLabel("Message text");
    assert.ok(await input.evaluate(n=>document.activeElement===n));
    await input.fill("Synthetic example: confirm a redelivery fee");
    await motionPage.getByRole("button",{name:"Clear session"}).click();
    assert.equal(await input.inputValue(),"");
    assert.equal(external,0);
  }finally{await touch.close();}
  console.log("PASS Edge "+browser.version()+": 1440/390/320 layouts, keyboard scan and guide focus, scroll animation/pause/resume, reduced motion, renderer-unavailable scan/export, three modes, text/JSON downloads, session clearing. Initial requests per private context: "+[desktop.initial,mobile.initial,fallback.initial].join("/")+". Zero subsequent page requests, external requests, unexpected assets, origin cookies, storage entries, errors and CSP violations.");
} finally {
  try {await browser?.close();} finally {await new Promise(resolve=>server.httpServer.close(resolve));}
}
