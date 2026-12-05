export const VERSION = "1.0.2";
export const LIMITS = Object.freeze({ message: 20_000, email: 50_000, url: 4_096, urls: 30, headers: 200 });
export type AnalysisRequest =
  | { mode: "message"; text: string }
  | { mode: "url"; url: string }
  | { mode: "email"; body: string; headers?: string };
export type Mode = AnalysisRequest["mode"];
export type Source = "message" | "body" | "subject" | "headers" | "url";
export type Category = "pressure" | "credentials" | "payment" | "authority" | "access" | "destination" | "concealment" | "email";
export type Severity = "Informational" | "Low" | "Medium" | "High" | "Critical";
export interface Rule {
  id: string;
  title: string;
  category: Category;
  severity: Severity;
  weight: number;
  observation: string;
  explanation: string;
  action: string;
}
export interface Finding extends Rule { version: string; source: Source; normalizedExcerpt: string | null }
export interface UrlDetail {
  scheme: string;
  hostname: string | null;
  registrableDomain: string | null;
  subdomains: string | null;
  port: string | null;
  pathSegments: number;
  queryParameters: number;
  embeddedCredentials: boolean;
  internationalized: boolean;
  ip: boolean;
  assumedScheme: boolean;
}
export type AuthStatus = "pass" | "fail" | "softfail" | "neutral" | "temperror" | "permerror" | "none" | "policy";
export interface AuthObservation { protocol: "spf" | "dkim" | "dmarc"; status: AuthStatus }
export type Classification = "Insufficient information" | "Few detected indicators" | "Caution advised" | "Elevated risk" | "High risk" | "Critical risk";
export interface Coverage {
  textEvaluated: boolean;
  headerFieldsRead: number;
  urlsAttempted: number;
  urlsSkippedOrInvalid: boolean;
  headersIncomplete: boolean;
}
export interface AnalysisReport {
  version: string;
  mode: Mode;
  score: number | null;
  classification: Classification;
  findings: Finding[];
  urls: UrlDetail[];
  authentication: AuthObservation[];
  coverage: Coverage;
  limitations: string[];
}
export type AnalysisResult = { ok: true; report: AnalysisReport } | { ok: false; error: "invalid-request" | "input-limit" | "invalid-url" };
export type ReportFile = { filename: string; mime: "text/plain" | "application/json"; content: string };
