import { inspectHeaders } from "./email.ts";
import { Evidence, scoreFindings } from "./scoring.ts";
import { inspectText, meaningfulText } from "./text.ts";
import { extractUrls, inspectUrl } from "./urls.ts";
import { LIMITS, VERSION } from "./types.ts";
import type { AnalysisReport, AnalysisRequest, AnalysisResult } from "./types.ts";
export * from "./types.ts";
export { exportReport } from "./reports.ts";

function validRequest(value: unknown): value is AnalysisRequest {
  if (typeof value !== "object" || value === null || !("mode" in value)) return false;
  switch (value.mode) {
    case "message": return "text" in value && typeof value.text === "string";
    case "url": return "url" in value && typeof value.url === "string";
    case "email": return "body" in value && typeof value.body === "string" && (!("headers" in value) || typeof value.headers === "string");
    default: return false;
  }
}

export function analyze(request: unknown): AnalysisResult {
  if (!validRequest(request)) return { ok: false, error: "invalid-request" };
  const { mode } = request;
  const text = request.mode === "message" ? request.text : request.mode === "email" ? request.body : request.url;
  const headers = request.mode === "email" ? request.headers ?? "" : "";
  if (text.length + headers.length > LIMITS[mode]) return { ok: false, error: "input-limit" };

  const evidence = new Evidence();
  const report: AnalysisReport = {
    version: VERSION, mode, score: null, classification: "Insufficient information", findings: [], urls: [], authentication: [],
    coverage: { textEvaluated: false, headerFieldsRead: 0, urlsAttempted: 0, urlsSkippedOrInvalid: false, headersIncomplete: false },
    limitations: ["A heuristic risk index measures observed patterns. It cannot establish legitimacy or the probability of fraud."]
  };
  let sufficient = false;
  if (mode === "url") {
    if (text.trim()) {
      const detail = inspectUrl(text, evidence);
      if (!detail) return { ok: false, error: "invalid-url" };
      report.coverage.urlsAttempted = 1;
      report.urls.push(detail);
      sufficient = true;
    }
  } else {
    inspectText(text, mode === "message" ? "message" : "body", evidence);
    report.coverage.textEvaluated = meaningfulText(text);
    extractUrls(text, report, evidence);
    if (mode === "email") {
      sufficient = inspectHeaders(headers, report, evidence);
      report.limitations.push("Addresses and authentication results are user-supplied. Sender identity and mail delivery were not verified.");
    }
    report.limitations.push("Phrase coverage is primarily English, with limited Hindi, Bengali and transliterated OTP requests. Quotation, negation and translation can change meaning.");
    sufficient ||= report.coverage.textEvaluated || report.urls.length > 0;
  }
  if (report.urls.length) report.limitations.push("Only URL structure was inspected. HTTPS protects a connection and cannot establish the operator's legitimacy. Redirects, DNS and reputation were not checked.");
  if (report.coverage.urlsSkippedOrInvalid) report.limitations.push("One or more URL candidates exceeded a limit or could not be parsed.");
  if (report.coverage.headersIncomplete) report.limitations.push("Some supplied header information was ambiguous, malformed or exceeded a parsing limit.");
  report.findings = evidence.values();
  const incomplete = report.coverage.urlsSkippedOrInvalid || report.coverage.headersIncomplete;
  sufficient = report.findings.some(finding => finding.weight > 0) || (sufficient && !incomplete);
  Object.assign(report, scoreFindings(report.findings, sufficient));
  return { ok: true, report };
}
