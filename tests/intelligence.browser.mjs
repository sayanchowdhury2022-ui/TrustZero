import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright-core";
import { newTestPage } from "./browser-page.mjs";
import { auditGuideRequests } from "./guide-requests.mjs";
const port=4217,origin="http://127.0.0.1:"+port;
const server=await preview({configLoader:"native",preview:{host:"127.0.0.1",port,strictPort:true,open:false}});
let browser;
try {
  browser=await chromium.launch({channel:"msedge",chromiumSandbox:true,headless:true});
  const context=await browser.newContext({viewport:{width:320,height:760},reducedMotion:"reduce",serviceWorkers:"block"});
  const audit=await auditGuideRequests(context,origin,server.config);
  const violations=[];
  await context.routeWebSocket("**/*",socket=>{violations.push("websocket");socket.close();});
  const page=await newTestPage(context);
  await page.exposeFunction("countCspViolation",()=>violations.push("csp"));
  await page.addInitScript(()=>document.addEventListener("securitypolicyviolation",()=>window.countCspViolation()));
  page.on("pageerror",error=>violations.push(error.name));
  await page.goto(origin,{waitUntil:"networkidle"});
  await audit.beforeInteraction(page);
  await page.locator('nav a[href="#intelligence"]').press("Enter");
  const section=page.getByRole("region",{name:"Recognise the pattern."});
  const seen=new Set();
  for(const name of ["Accounts","Payments","Offers","Pressure"]){
    const filter=section.getByRole("button",{name:new RegExp(name),exact:false});
    await filter.press("Enter");
    assert.equal(await filter.getAttribute("aria-pressed"),"true");
    const cards=section.locator(".intel-topic");
    assert.equal(await cards.count(),4);
    for(const card of await cards.all()){
      const summary=card.locator("summary");
      const title=(await summary.textContent()).trim();
      assert.ok(!seen.has(title)); seen.add(title);
      await summary.press("Enter");
      const source=card.getByRole("link");
      const href=new URL(await source.getAttribute("href"));
      assert.equal(href.protocol,"https:");
      assert.ok(["consumer.ftc.gov","www.rbi.org.in","rbi.org.in","investor.sebi.gov.in","cybercrime.gov.in"].includes(href.hostname));
      assert.equal(await source.getAttribute("target"),"_blank");
      assert.match(await source.getAttribute("rel"),/noreferrer/u);
      await summary.press("Enter");
    }
  }
  assert.equal(seen.size,16);
  const faq=section.getByText("What does a low scanner result mean?",{exact:false});
  await faq.press("Enter");
  await section.getByText(/not that the sender or link is safe/).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal((await context.cookies(origin)).length,0);
  await context.close();
  audit.assertRequests();
  assert.deepEqual(violations,[]);
  console.log("PASS 16 keyboard-accessible scam guides at 320 px, FAQ, fixed sources, no external requests or optional email uploads.");
} finally {
  await browser?.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
