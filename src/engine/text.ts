import { rule, textRules } from "./rules.ts";
import { Evidence } from "./scoring.ts";
import type { Source } from "./types.ts";

const warning = /(?:\b(?:never|do not|don't|cannot|should not|shouldn't|avoid|beware of|we will never|won't ask|refuse to|no need to)\b|मत\s|না\s|\bmat\s|\bnahi\s)/u;
const explicitProtectiveAsk = /\b(?:we|our team|i)\s+(?:will not|would not|do not)\s+ask\s+(?:you|anyone)\s+to\s*$/u;
const postWarning = /^(?:\s+(?:ना|नहीं|না|mat|nahi))(?:\s|$)/u;

const newFamilyNumber={
  ...rule("MSG-13","New-number payment request","payment","Medium",31,
    "A message addresses or claims a relative, gives a new phone number and asks for money.",
    "A real relative can change numbers, but a payment request alone does not verify who is writing."),
  action:"Call your relative on the number you already had, or confirm with another trusted family member, before sending money."
};
const familyContext=/\b(?:(?:hi|hey|hello)\s+(?:mum|mom|mummy|dad|daddy|ma|maa|papa)|(?:it'?s me,?\s+your|i'?m your|this is your)\s+(?:son|daughter|brother|sister))\b/u;
const numberContext=/\b(?:this is my new (?:phone )?number|i (?:have|got) a new (?:phone )?number|i (?:changed|switched) my (?:phone )?number)\b/u;
const paymentContext=/\b(?:(?:send|transfer|wire)\s+(?:me\s+)?(?:(?:some|the|your)\s+)?(?:money|funds|rs\.?\s*\d+|inr\s*\d+|₹\s*\d+)|pay\s+(?:my|the)\s+bill)\b/u;
const advisoryLead=/\b(?:example|sample|someone (?:said|wrote|texts?)|a (?:scammer|fraudster)|watch out)\b/u;
function inspectNewNumber(clauses:string[], source:Source, evidence:Evidence) {
  // Use a small nearby window and never retain a claimed name, amount or excerpt.
  for(let i=0;i<clauses.length;i++){
    const lead=clauses[i]??"";
    if(!familyContext.test(lead)||warning.test(lead)||advisoryLead.test(lead)||advisoryLead.test(clauses[i-1]??""))continue;
    const nearby=clauses.slice(i,i+4).join(" ").slice(0,420);
    if(!numberContext.test(nearby))continue;
    const start=nearby.search(numberContext);
    const after=clauses.slice(i,i+4).join("\n").slice(start,420).split(/\n|,\s+/u);
    if(!after.some(part=>paymentContext.test(part)&&!warning.test(part)&&!advisoryLead.test(part)))continue;
    evidence.add(newFamilyNumber,source);
    return;
  }
}
export function inspectText(text: string, source: Source, evidence: Evidence) {
  const normalized = text.normalize("NFKC").toLowerCase().replace(/[’‘]/gu, "'").replace(/[\u200b-\u200d\ufeff]/gu, "");
  // Split at sentence and contrast boundaries. Negation applies to its own clause.
  const clauses=normalized.split(/[.!?;\n।]+|\b(?:but|however|instead)\b/u);
  inspectNewNumber(clauses,source,evidence);
  for (const clause of clauses) {
    for (const { meta, pattern } of textRules) {
      for (const match of clause.matchAll(new RegExp(pattern, "gu"))) {
        const before = clause.slice(Math.max(0, match.index - 90), match.index);
        const after = clause.slice(match.index + match[0].length, match.index + match[0].length + 16);
        if (warning.test(before) || postWarning.test(after) || (meta.id === "MSG-03" && explicitProtectiveAsk.test(before))) continue;
        if (meta.id === "MSG-02" && /(?:otp|password|pin|code)/u.test(after)) continue;
        if (meta.id === "MSG-03" && /\b(?:enter|confirm) (?:your |the )?(?:new )?password\b/u.test(match[0]) && /\b(?:official app|password manager|usual app)\b/u.test(after + clause.slice(match.index + match[0].length + 16, match.index + match[0].length + 55))) continue;
        // Only controlled rule vocabulary is matched. Never include surrounding submission text.
        evidence.add(meta, source, match[0].replace(/\s+/gu, " ").slice(0, 96));
        break;
      }
    }
  }
}

export function meaningfulText(text: string): boolean {
  return (text.match(/\p{L}/gu)?.length ?? 0) >= 8 && /[\p{L}\p{M}\p{N}]{2}\s+[\p{L}\p{N}]/u.test(text);
}
