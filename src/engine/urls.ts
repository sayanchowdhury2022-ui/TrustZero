import { parse } from "tldts";
import { agencies } from "./registry.ts";
import { rule } from "./rules.ts";
import { Evidence } from "./scoring.ts";
import { LIMITS } from "./types.ts";
import type { AnalysisReport, UrlDetail } from "./types.ts";

const checks = {
  scheme: rule("URL-01","Unusual URL scheme","destination","Medium",24,"The scheme is outside HTTP and HTTPS.","An application-specific scheme can trigger different handling."),
  user: rule("URL-02","Embedded credentials","concealment","High",35,"The authority contains user information before the host.","Text before the at-sign can distract from the actual destination."),
  ip: rule("URL-03","Numeric host","destination","Low",10,"The host resolves syntactically to an IP address.","An IP literal provides little organisation identity context."),
  short: rule("URL-04","Shortened destination","concealment","Low",12,"The hostname matches a known shortening service.","The final destination is hidden."),
  controls: rule("URL-05","Invisible or directional characters","concealment","Medium",28,"The submitted URL contains control or direction-changing characters.","Its displayed order or boundaries may be misleading."),
  layers: rule("URL-06","Deep hostname","concealment","Low",8,"There are at least four subdomain labels.","Many labels can make the registrable domain harder to identify."),
  brand: rule("URL-07","Agency name outside listed domain","authority","Medium",24,"A host label contains a listed agency token outside that agency's registered domain.","This can suggest affiliation. The comparison cannot establish ownership."),
  encoding: rule("URL-08","Encoded or ambiguous structure","concealment","Low",10,"Encoded separators or backslashes occur in the URL.","Different presentations can obscure structural boundaries."),
  idn: rule("URL-09","Internationalised hostname","destination","Informational",0,"A hostname label uses Punycode.","Internationalised labels are legitimate. Compare the ASCII hostname with an independent source.")
};

const shortHosts = new Set(["bit.ly","t.co","tinyurl.com","youtu.be"]);
const invisibles = /[\p{Cc}\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/u;
function defang(host: string | null): string | null {
  return host ? host.replaceAll(".", "[.]").replaceAll(":", "[:]") : null;
}

export function inspectUrl(raw: string, evidence: Evidence): UrlDetail | null {
  if (raw.length > LIMITS.url || /[\ud800-\udfff]/u.test(raw)) return null;
  const value = raw.trim();
  if (!value || /\s/u.test(value.replace(/[\t\r\n]/gu, ""))) return null;
  let assumedScheme = false;
  let parsed: URL;
  try {
    // Accept bare dotted hosts, including a port. A scheme is never inferred for arbitrary prose.
    if (/^(?:[\p{L}\p{N}-]+\.)+[\p{L}\p{N}-]+(?=[:/?#]|$)|^\[[a-f\d:]+\](?=[:/?#]|$)/iu.test(value)) {
      parsed = new URL("https://" + value);
      assumedScheme = true;
    } else {
      if (!/^[a-z][a-z\d+.-]*:/iu.test(value)) return null;
      if (/^https?:/iu.test(value) && !/^https?:\/\/[^/]/iu.test(value)) return null;
      parsed = new URL(value);
    }
  } catch { return null; }

  const web = parsed.protocol === "http:" || parsed.protocol === "https:";
  const host = parsed.hostname.toLowerCase().replace(/\.$/u, "");
  // Opaque/custom schemes can carry arbitrary text in every component.
  const asciiHost = web && /^[a-z\d.:[\]-]+$/u.test(host) ? host : null;
  const domainInfo = asciiHost ? parse(asciiHost, { extractHostname: false, allowPrivateDomains: true }) : null;
  const suffixKnown = domainInfo?.isIcann || domainInfo?.isPrivate;
  const domain = suffixKnown ? domainInfo?.domain ?? null : null;
  const sub = suffixKnown ? domainInfo?.subdomain ?? null : null;
  const idn = host.split(".").some(label => label.startsWith("xn--"));
  const embeddedCredentials = !!(parsed.username || parsed.password) || /^[a-z][\w+.-]*:\/\/[^/?#]*@/iu.test(value);
  const ip = !!domainInfo?.isIp || /^\[[a-f\d:]+\]$/iu.test(host);
  if (!web) evidence.add(checks.scheme, "url");
  if (embeddedCredentials) evidence.add(checks.user, "url");
  if (ip) evidence.add(checks.ip, "url");
  if (shortHosts.has(host)) evidence.add(checks.short, "url");
  if (invisibles.test(raw)) evidence.add(checks.controls, "url");
  if (sub && sub.split(".").length >= 4) evidence.add(checks.layers, "url");
  if (/[\\]|%(?:2f|5c|40|25|2e)/iu.test(value)) evidence.add(checks.encoding, "url");
  if (idn) evidence.add(checks.idn, "url");
  const tokens = host.split(/[.-]/u);
  if (agencies.some(agency => tokens.includes(agency.token) && host !== agency.domain && !host.endsWith("." + agency.domain))) evidence.add(checks.brand, "url");

  return {
    scheme: web ? parsed.protocol.slice(0,-1) : "other", hostname: defang(asciiHost), registrableDomain: defang(domain), subdomains: defang(sub),
    port: web && parsed.port ? parsed.port : null, pathSegments: web ? parsed.pathname.split("/").filter(Boolean).length : 0,
    queryParameters: web ? parsed.searchParams.size : 0, embeddedCredentials, internationalized: idn, ip, assumedScheme
  };
}

export function extractUrls(text: string, report: AnalysisReport, evidence: Evidence) {
  for (const match of text.matchAll(/\b(?:[a-z][a-z\d+.-]{0,31}:\/\/|www\.)[^\s<>"'`]+/giu)) {
    if (report.coverage.urlsAttempted >= LIMITS.urls) {
      report.coverage.urlsSkippedOrInvalid = true;
      return;
    }
    report.coverage.urlsAttempted++;
    if (match[0].length > LIMITS.url) { report.coverage.urlsSkippedOrInvalid = true; continue; }
    let end = match[0].length;
    while (end && ".,;!?)]".includes(match[0].charAt(end - 1))) end--;
    const candidate = match[0].slice(0, end);
    // A final ] can be the closing bracket of a bare IPv6 host.
    const detail = inspectUrl(/^https?:\/\/\[[\da-f:]+\]$/iu.test(match[0]) ? match[0] : candidate, evidence);
    if (detail) report.urls.push(detail);
    else report.coverage.urlsSkippedOrInvalid = true;
  }
}
