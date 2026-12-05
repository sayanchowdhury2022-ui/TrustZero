/** Offline HIBP range-response boundary. Not wired to a production or preview endpoint. */
export type BreachSummary = { name: string; title: string; date: string; dataClasses: string[] };
export type BreachLookup = { state: "matches"; breaches: BreachSummary[] }
  | { state: "no-public-match" }
  | { state: "unavailable"; reason: "invalid-response" | "not-configured" | "provider-refused" | "rate-limited" };

const validName = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,79}$/u;
const validHash = /^[0-9a-f]{40}$/iu;
const validSuffix = /^[0-9a-f]{34}$/iu;
const invalid = (): BreachLookup => ({state:"unavailable",reason:"invalid-response"});

export function rangePrefix(digest: string): string | null {
  return validHash.test(digest) ? digest.slice(0,6).toUpperCase() : null;
}

type RangeRequest = (prefix: string) => Promise<{status:number; body?:unknown}>;
export async function checkDigest(digest: string, catalogue: readonly BreachSummary[], request?: RangeRequest): Promise<BreachLookup> {
  const prefix = rangePrefix(digest);
  if (!prefix) return invalid();
  if (!request) return {state:"unavailable",reason:"not-configured"};
  let response: Awaited<ReturnType<RangeRequest>>;
  try { response = await request(prefix); } catch { return {state:"unavailable",reason:"provider-refused"}; }
  if (response.status===404) return {state:"no-public-match"};
  if (response.status===429) return {state:"unavailable",reason:"rate-limited"};
  if (response.status!==200) return {state:"unavailable",reason:"provider-refused"};
  if (!Array.isArray(response.body) || response.body.length>4000) return invalid();
  const suffix = digest.slice(6).toUpperCase();
  const matches = new Set<string>();
  let matchedRow = false;
  for (const entry of response.body) {
    if (typeof entry!=="object" || entry===null || typeof entry.hashSuffix!=="string" || !validSuffix.test(entry.hashSuffix)) return invalid();
    if (entry.hashSuffix.toUpperCase()!==suffix) continue;
    if (matchedRow || !Array.isArray(entry.websites) || entry.websites.length<1 || entry.websites.length>256) return invalid();
    matchedRow = true;
    for(const name of entry.websites) {
      if(typeof name!=="string" || !validName.test(name)) return invalid();
      matches.add(name);
    }
  }
  if (!matchedRow) return {state:"no-public-match"};
  const breaches = [...matches].map(name => {
    const detail = catalogue.find(item=>item.name===name);
    return {
      name,
      title:detail?.title.slice(0,120) || name,
      date:detail?.date.match(/^\d{4}-\d{2}-\d{2}$/u)?.[0] || "",
      dataClasses:detail?.dataClasses.slice(0,20).map(item=>item.slice(0,70)) || []
    };
  });
  return {state:"matches",breaches};
}
