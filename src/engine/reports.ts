import type { AnalysisReport, ReportFile } from "./types.ts";

export function exportReport(report: AnalysisReport, format: "text" | "json", analyzedAt: Date): ReportFile {
  const date = analyzedAt.toISOString();
  const warning = "Saved reports may contain sensitive information, including defanged hostnames. Share with care.";
  if (format === "json") {
    return { filename: "TrustZero-report.json", mime: "application/json", content: JSON.stringify({ product: "TrustZero by PrimeX", analyzedAt: date, ...report, warning }, null, 2) };
  }
  const lines = [
    "TrustZero by PrimeX", date, "Rule set " + report.version, "Input: " + report.mode, report.classification,
    "Heuristic risk index: " + (report.score === null ? "Unavailable" : report.score + "/100"),
    "", "Observed indicators (" + report.findings.length + ")"
  ];
  for (const f of report.findings) lines.push(f.id + " " + f.title + " (" + f.severity + ", " + f.source + ")", "Observed: " + f.observation + (f.normalizedExcerpt ? " (matched phrase: " + f.normalizedExcerpt + ")" : ""), "Interpretation: " + f.explanation, "Action: " + f.action, "");
  for (const url of report.urls) lines.push("Defanged host: " + (url.hostname ?? "Unavailable") + " | Registrable domain: " + (url.registrableDomain ?? "Unavailable"));
  for (const auth of report.authentication) lines.push("User-supplied authentication: " + auth.protocol + " " + auth.status);
  lines.push("", "Coverage", "Meaningful text: " + report.coverage.textEvaluated, "Recognized header fields: " + report.coverage.headerFieldsRead, "URL attempts: " + report.coverage.urlsAttempted, "", ...report.limitations, "", warning);
  return { filename: "TrustZero-report.txt", mime: "text/plain", content: lines.join("\n") };
}
