import { rule } from "./rules.ts";
import { Evidence } from "./scoring.ts";
import { inspectText, meaningfulText } from "./text.ts";
import { LIMITS } from "./types.ts";
import type { AnalysisReport, AuthObservation, AuthStatus } from "./types.ts";
import { extractUrls } from "./urls.ts";

const mismatch = rule("MAIL-01","Different reply domain","email","Medium",20,"The From and Reply-To mailbox domains differ.","Legitimate services can use different reply addresses. A discrepancy warrants independent confirmation.");
const envelope = rule("MAIL-02","Different return domain","email","Low",6,"The Return-Path and From domains differ.","Mail providers commonly use a separate bounce domain.");
const failed = rule("MAIL-03","Pasted authentication failure","email","Medium",20,"A supplied Authentication-Results field contains an explicit failure.","The pasted result could be forged, incomplete or from an untrusted hop.");
const displayConflict = rule("MAIL-04","Address-like display name","email","Medium",22,"An address in the display name shows a different domain from the From mailbox.","Mail readers may display only the sender's chosen name.");
const authMeaning = {
  spf: "SPF concerns the sending server's permission to use an envelope domain.",
  dkim: "DKIM concerns a message signature associated with a signing domain.",
  dmarc: "DMARC concerns alignment of the visible From domain with SPF or DKIM."
};
const headerNames = new Set(["from", "reply-to", "return-path", "subject", "authentication-results"]);

function mailboxDomain(value: string): string | null {
  // Single simple mailbox only. Ambiguous lists and unusual syntax are missing coverage.
  const match = /^(?:[^<>,;]*<([^<>\s,;]+)>|([^<>\s,;]+))$/u.exec(value);
  const addr = match?.[1] ?? match?.[2] ?? "";
  const domain = /^[^@\s]+@([a-z\d-]+(?:\.[a-z\d-]+)+)$/iu.exec(addr)?.[1];
  return domain?.toLowerCase() ?? null;
}
function readFields(raw: string, report: AnalysisReport) {
  const fields = new Map<string, string[]>();
  let active = "";
  let count = 0;
  for (const line of raw.split(/\r\n|\r|\n/u)) {
    if (!line.trim()) break;
    if (++count > LIMITS.headers || line.length > 998) { report.coverage.headersIncomplete = true; break; }
    if (/^[ \t]/u.test(line)) {
      const values = fields.get(active);
      if (values?.length) values[values.length - 1] += " " + line.trim();
      else if (!active) report.coverage.headersIncomplete = true;
      continue;
    }
    const field = /^([a-z][a-z\d-]{0,63}):[ \t]*(.*)$/iu.exec(line);
    active = field?.[1]?.toLowerCase() ?? "";
    if (!active) { report.coverage.headersIncomplete = true; continue; }
    if (!headerNames.has(active)) continue;
    report.coverage.headerFieldsRead++;
    const values = fields.get(active) ?? [];
    values.push(field?.[2]?.trim() ?? "");
    fields.set(active, values);
  }
  return fields;
}

function parseAuth(raw: string): AuthObservation[] {
  const result: AuthObservation[] = [];
  // Only read method results at clause starts. A trusted receiving hop is unknown.
  for (const clause of raw.split(";").slice(1)) {
    const match = /^\s*(spf|dkim|dmarc)\s*=\s*(pass|fail|softfail|neutral|temperror|permerror|none|policy)(?=\s|$)/iu.exec(clause);
    if (match) result.push({ protocol: match[1]!.toLowerCase() as AuthObservation["protocol"], status: match[2]!.toLowerCase() as AuthStatus });
  }
  return result;
}

export function inspectHeaders(raw: string, report: AnalysisReport, evidence: Evidence): boolean {
  const fields = readFields(raw, report);
  function domain(name: string): string | null {
    const values = fields.get(name);
    if (!values) return null;
    const parsed = values.length === 1 ? mailboxDomain(values[0] ?? "") : null;
    if (!parsed) report.coverage.headersIncomplete = true;
    return parsed;
  }
  const from = domain("from"), reply = domain("reply-to"), bounce = domain("return-path");
  const displayed = fields.get("from")?.[0]?.split("<", 1)[0]?.trim().replace(/^"|"$/gu, "");
  if (from && displayed) {
    const displayDomain = mailboxDomain(displayed);
    if (displayDomain && displayDomain !== from) evidence.add(displayConflict, "headers");
  }
  if (from && reply && from !== reply) evidence.add(mismatch, "headers");
  if (from && bounce && from !== bounce) evidence.add(envelope, "headers");
  const observed = new Set<string>();
  for (const field of fields.get("authentication-results") ?? []) {
    const results = parseAuth(field);
    if (!results.length) report.coverage.headersIncomplete = true;
    for (const auth of results) {
      const key = auth.protocol + ":" + auth.status;
      if (observed.has(key)) continue;
      observed.add(key);
      report.authentication.push(auth);
      if (auth.status === "fail" || auth.status === "softfail") evidence.add(failed, "headers");
    }
  }
  for (const protocol of new Set(report.authentication.map(auth => auth.protocol))) report.limitations.push(authMeaning[protocol]);
  for (const subject of fields.get("subject") ?? []) {
    inspectText(subject, "subject", evidence);
    extractUrls(subject, report, evidence);
    if (meaningfulText(subject)) report.coverage.textEvaluated = true;
  }
  return !!(from && reply) || report.authentication.length > 0;
}
