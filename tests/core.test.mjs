import test from "node:test";
import assert from "node:assert/strict";
import { analyze, exportReport, LIMITS } from "../src/engine/index.ts";
import { scoreFindings } from "../src/engine/scoring.ts";

function scan(input) { const result = analyze(input); assert.equal(result.ok, true); return result.report; }
function message(text) { return scan({ mode: "message", text }); }
function url(value) { return scan({ mode: "url", url: value }); }
function email(headers, body = "") { return scan({ mode: "email", body, headers }); }
const ids = report => report.findings.map(f => f.id);

test("runtime contract rejects invalid types and oversized aggregate email", () => {
  for (const bad of [null, [], {}, { mode: "ocr" }, { mode: "message", text: 3 }, { mode: "email",body:"",headers:null }]) assert.deepEqual(analyze(bad), {ok:false,error:"invalid-request"});
  for (const bad of [{ mode:"message", text:"x".repeat(20001) },{mode:"url",url:"x".repeat(4097)},{mode:"email",body:"x".repeat(49999),headers:"xx"}]) assert.equal(analyze(bad).error,"input-limit");
  assert.ok(analyze({ mode:"message", text:"x".repeat(20000) }).ok);
});
test("missing material has no reassuring score", () => {
  for (const r of [message(""),message("?!"),url("  "),email(""),email("From: <incomplete>")]) {
    assert.equal(r.score,null); assert.equal(r.classification,"Insufficient information");
  }
});
test("observations distinguish protective wording, positive instructions and context", () => {
  for (const s of ["Never share your OTP.","Don't share your password.","Do not tell anyone your OTP.","Enter your password in your usual app."]) assert.equal(message(s).findings.length,0);
  const result = message("Never share your OTP. But send your password immediately.");
  assert.deepEqual(ids(result),["MSG-01","MSG-03"]);
  assert.equal(result.score,61);
});
test("Unicode normalization and selected language phrases", () => {
  for (const value of ["Ｓｈａｒｅ your OTP","ओटीपी भेजें","ওটিপি পাঠান","OTP bhejo"]) assert.ok(message(value).findings.some(f => f.category === "credentials"));
  assert.equal(message("ওটিপি পাঠান না").findings.length,0);
  assert.ok(ids(message("Sh\u200bare your OTP")).includes("MSG-03"));
});
test("duplicates, correlated families, interactions and score cap", () => {
  const one = message("Send your OTP."); assert.equal(one.score,43);
  assert.deepEqual(one,message("Send your OTP. ".repeat(15)));
  const correlated = message("Pay a processing fee. Guaranteed returns."); assert.equal(correlated.score,40);
  const max = message("Share your password immediately. Pay a recruitment fee. Allow remote control.");
  assert.equal(max.score,100); assert.equal(max.classification,"Critical risk");
  for (const [weight,classification] of [[19,"Few detected indicators"],[20,"Caution advised"],[40,"Elevated risk"],[60,"High risk"],[80,"Critical risk"]]) assert.equal(scoreFindings([{category:"pressure",weight}],true).classification,classification);
});
test("WHATWG host, ICANN and private PSL, explicitly unknown suffixes", () => {
  const a = url("demo.example.co.uk:8042/two/paths?a=hidden&b=hidden").urls[0];
  assert.equal(a.registrableDomain,"example[.]co[.]uk"); assert.equal(a.subdomains,"demo"); assert.equal(a.port,"8042");
  assert.equal(a.pathSegments,2); assert.equal(a.queryParameters,2); assert.ok(a.assumedScheme);
  assert.equal(url("https://demo.github.io").urls[0].registrableDomain,"demo[.]github[.]io");
  assert.equal(url("https://unknown.example.test").urls[0].registrableDomain,null);
});
test("URL indicators respect IDNs, embedded credentials, unsupported schemes and IPs", () => {
  const international = url("https://bücher.example");
  assert.ok(international.urls[0].internationalized); assert.equal(international.score,0);
  assert.match(international.urls[0].hostname,/xn--/u);
  assert.ok(url("https://sample:private@example.test").urls[0].embeddedCredentials);
  assert.ok(url("https://[2001:db8::1]").urls[0].ip);
  assert.ok(url("https://192.0.2.10").urls[0].ip);
  const other=url("demo:inactive-placeholder"); assert.ok(ids(other).includes("URL-01")); assert.equal(other.urls[0].hostname,null);
  assert.ok(ids(url("https://example.test/path\u202etest")).includes("URL-05"));
  assert.ok(ids(url("https://example.test/%2Ffolder")).includes("URL-08"));
});
test("malformed direct URLs return typed errors", () => {
  for(const value of ["not a url","https://","https:/sample.example","https://host name.example","https://\ud800"]) assert.deepEqual(analyze({mode:"url",url:value}),{ok:false,error:"invalid-url"});
});
test("agency comparison uses domain boundaries", () => {
  assert.ok(ids(url("https://irs.review.example")).includes("URL-07"));
  assert.ok(!ids(url("https://desk.irs.gov")).includes("URL-07"));
  assert.ok(!ids(url("https://unlisted.example")).includes("URL-07"));
});
test("one URL budget spans body and subject; oversized and malformed candidates are disclosed", () => {
  const r=email("Subject: https://extra.example", "See https://sample.example/a ".repeat(30));
  assert.equal(r.urls.length,LIMITS.urls); assert.equal(r.coverage.urlsAttempted,30); assert.ok(r.coverage.urlsSkippedOrInvalid); assert.equal(r.score,null);
  const bad=message("Read https://example.test/"+"a".repeat(4100)); assert.equal(bad.urls.length,0); assert.ok(bad.coverage.urlsSkippedOrInvalid);
  assert.ok(message("See https://[bad").coverage.urlsSkippedOrInvalid);
});
test("header mismatches and declared authentication remain user-supplied", () => {
  const r=email("From: Desk <msg@example.org>\r\nReply-To: replies@example.net\r\nReturn-Path: <return@example.net>\r\nSubject: Act now\r\nAuthentication-Results: source.example; spf=pass;\r\n dkim=fail; dmarc=temperror");
  assert.deepEqual(r.authentication,[{protocol:"spf",status:"pass"},{protocol:"dkim",status:"fail"},{protocol:"dmarc",status:"temperror"}]);
  for(const id of ["MAIL-01","MAIL-02","MAIL-03","MSG-01"]) assert.ok(ids(r).includes(id));
  assert.ok(r.limitations.some(line=>line.includes("user-supplied")));
});
test("ambiguous, oversized, blank-separated and excessive headers are bounded", () => {
  const repeated=email("From: a@example.org\nFrom: b@example.net\nReply-To: a@example.net"); assert.ok(repeated.coverage.headersIncomplete); assert.equal(repeated.score,null);
  assert.ok(email("Subject: "+"a".repeat(999)).coverage.headersIncomplete);
  assert.ok(email("X-Header: value\n".repeat(201)).coverage.headersIncomplete);
  assert.equal(email("From: a@example.org\n\nReply-To: a@example.net").findings.length,0);
});
test("literal markup, source addresses, secrets and active links never enter exported text or JSON", () => {
  const r=email("From: Fiction <source@example.org>","<sample>Send your OTP 000000. Visit https://user:SANITIZED@example.test/private-path?secret=VALUE#fragment</sample>");
  const time=new Date("2026-01-01T00:00:00Z");
  for(const format of ["text","json"]) {
    const file=exportReport(r,format,time);
    assert.doesNotMatch(file.content, /<sample>|source@|000000|SANITIZED|private-path|VALUE|#fragment|https?:\/\//iu);
    assert.match(file.content,/example\[\.\]test/u); assert.match(file.content,/2026-01-01/u);
    assert.deepEqual(file,exportReport(r,format,time));
    if (format === "json") assert.deepEqual(JSON.parse(file.content).findings,r.findings);
    assert.ok(file.filename.startsWith("TrustZero-report."));
  }
});
test("bounded large synthetic shapes and repeated public entry-point calls", () => {
  for(const text of ["!".repeat(20_000),"ab ".repeat(6_666),("https://example.test/"+".".repeat(3000)+"x ").repeat(6)]) {
    const first=analyze({mode:"message",text});
    assert.deepEqual(analyze({mode:"message",text}),first);
  }
});

test("normalized evidence excerpts disclose a rule phrase without adjacent data", () => {
  const r = message("Send   your OTP 000000 after reading the note.");
  assert.equal(r.findings[0].normalizedExcerpt,"send your otp");
  assert.ok(!JSON.stringify(r).includes("000000"));
  const h = email('From: "agent@example.org" <desk@example.net>'); assert.ok(ids(h).includes("MAIL-04"));
  assert.equal(h.findings[0].normalizedExcerpt,null);
  assert.ok(!JSON.stringify(h).includes("agent@"));
});
test("embedded hierarchical non-web schemes are also inspected", () => {
  const r=message("The fixture contains demo://record.example/marker");
  assert.ok(ids(r).includes("URL-01")); assert.equal(r.urls.length,1); assert.equal(r.urls[0].hostname,null);
});
