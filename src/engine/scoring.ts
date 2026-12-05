import { VERSION } from "./types.ts";
import type { Category, Classification, Finding, Rule, Source } from "./types.ts";

export class Evidence {
  private readonly byId = new Map<string, Finding>();
  add(rule: Rule, source: Source, normalizedExcerpt: string | null = null) {
    if (!this.byId.has(rule.id)) this.byId.set(rule.id, { ...rule, source, version: VERSION, normalizedExcerpt });
  }
  values(): Finding[] { return [...this.byId.values()]; }
}

export function scoreFindings(findings: Finding[], sufficient: boolean): { score: number | null; classification: Classification } {
  if (!sufficient) return { score: null, classification: "Insufficient information" };
  const weights = new Map<Category, number>();
  for (const { category, weight } of findings) weights.set(category, Math.max(weight, weights.get(category) ?? 0));
  // Only the strongest observation within a family contributes.
  const sum = [...weights.values()].reduce((total, weight) => total + weight, 0);
  const interaction = weights.has("pressure") && (weights.has("credentials") || weights.has("payment")) ? 6 : 0;
  const score = Math.min(100, sum + interaction);
  const classification = score >= 80 ? "Critical risk" : score >= 60 ? "High risk" : score >= 40 ? "Elevated risk" : score >= 20 ? "Caution advised" : "Few detected indicators";
  return { score, classification };
}
