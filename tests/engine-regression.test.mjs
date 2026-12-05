import test from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../src/engine/index.ts";

function scan(text) {
  const outcome = analyze({ mode: "message", text });
  assert.equal(outcome.ok, true);
  return outcome.report;
}
const ids = report => report.findings.map(f => f.id);

test("an explicit protective policy does not impersonate a credential demand", () => {
  assert.equal(scan("Never share your one-time code. We will not ask you to tell us the code.").score, 0);
  assert.equal(scan("Our team does not ask customers for passwords.").score, 0);
  assert.ok(ids(scan("We will not ask you to tell us the code. Reply with your OTP to verify your account.")).includes("MSG-03"));
});
test("refundable delivery fee demands differ from ordinary notices and warnings", () => {
  const demand = scan("Your parcel is on hold. Pay a refundable delivery fee of INR 49 immediately to release it.");
  assert.ok(ids(demand).includes("MSG-12"));
  assert.ok(demand.score >= 20);
  assert.equal(scan("Your delivery fee was prepaid, and no payment is required.").score, 0);
  assert.equal(scan("Never pay a refundable delivery fee.").score, 0);
});

test("a new-number family payment request suggests a call to a known number without leaking the amount", () => {
  const report=scan("Hi Mum, this is my new number. Could you send me INR 87231?");
  const finding=report.findings.find(f=>f.id==="MSG-13");
  assert.ok(finding);
  assert.match(finding.action,/number you already had/u);
  assert.equal(finding.normalizedExcerpt,null);
  assert.equal(report.coverage.urlsAttempted,0);
  assert.equal(report.classification,"Caution advised");
  assert.doesNotMatch(JSON.stringify(report),/87231|Hi Mum/u);
  for(const benign of [
    "Hi Mum, this is my new number. Can we catch up tomorrow?",
    "Hi Mum. Could you send me INR 80?",
    "This is my new number. Could you send me INR 80?",
    "Hi Mum, this is my new number. Do not send me money.",
    "Watch out for this scam example: Hi Mum, this is my new number. Can you send me INR 80?"
  ]) assert.ok(!ids(scan(benign)).includes("MSG-13"),benign);
});
