import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright-core";
import { newTestPage } from "./browser-page.mjs";
import { auditGuideRequests } from "./guide-requests.mjs";
import { round2 } from "../scripts/spatial-paths.mjs";
const origin = "http://127.0.0.1:4211";
const server = await preview({ configLoader:"native", preview: { host: "127.0.0.1", port: 4211, strictPort: true, open: false } });
let browser;
try {
  browser = await chromium.launch({ channel: "msedge", chromiumSandbox: true, headless: true });
  const context = await browser.newContext({ viewport: { width: 320, height: 800 }, reducedMotion: "reduce", serviceWorkers: "block" });
  const audit = await auditGuideRequests(context, origin, server.config);
  const violations = [];
  await context.routeWebSocket("**/*",socket=>{violations.push("websocket");socket.close();});
  const page = await newTestPage(context);
  await page.exposeFunction("countCspViolation",()=>violations.push("csp"));
  await page.addInitScript(()=>document.addEventListener("securitypolicyviolation",()=>window.countCspViolation()));
  await page.goto(origin, {waitUntil: "networkidle"});
  await audit.beforeInteraction(page);
  await page.getByRole("link", {name: "Email exposure", exact: true}).press("Enter");
  const section = page.getByRole("region", {name:"Check email exposure."});
  await section.getByRole("heading", {name: "Look up an address"}).waitFor();
  const lookup = section.getByRole("link", {name: "Open Have I Been Pwned"});
  if(round2){
    const notice=section.getByText(/^No live breach search runs here\./u);
    assert.ok(await notice.isVisible());
    const noticeBox=await notice.boundingBox();
    assert.ok(noticeBox.y+noticeBox.height<=(await lookup.boundingBox()).y);
  }
  assert.equal(await lookup.getAttribute("href"), "https://haveibeenpwned.com/");
  assert.match(await lookup.getAttribute("rel"), /noreferrer/);
  assert.equal(await lookup.getAttribute("target"), "_blank");
  assert.equal(await section.locator("input,textarea,form,iframe").count(), 0);
  await section.getByRole("button",{name:"See example report"}).press("Enter");
  await section.getByText("Demo only · no real lookup").waitFor();
  await section.getByRole("heading",{name:"2 example breach matches"}).waitFor();
  await section.getByRole("button",{name:"Hide example report"}).press("Enter");
  assert.equal(await section.getByRole("heading",{name:"2 example breach matches"}).count(),0);
  for (const [choice, heading] of [
    ["A breach was found", "Secure the affected service"],
    ["No matches found", "Not found is not a safety verdict"],
    ["I see suspicious activity", "Recover the account now"]
  ]) {
    const button = section.getByRole("button", {name:choice, exact:true});
    await button.press("Enter");
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    await section.getByRole("heading", {name:heading}).waitFor();
  }
  assert.equal(await section.getByRole("link", {name:"Google account recovery guide"}).getAttribute("href"), "https://support.google.com/accounts/answer/6294825");
  assert.deepEqual(await page.evaluate(() => [
    document.documentElement.scrollWidth <= innerWidth,
    localStorage.length, sessionStorage.length
  ]), [true, 0, 0]);
  assert.equal((await context.cookies(origin)).length, 0);
  await context.close();
  audit.assertRequests();
  assert.deepEqual(violations,[]);
  console.log("PASS 320px, keyboard, three recovery paths, no address field, fixed noreferrer link, no external or input-derived requests or storage during triage.");
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => server.httpServer.close(error => error ? reject(error) : resolve()));
}
