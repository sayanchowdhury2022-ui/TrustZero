import type { Category, Rule, Severity } from "./types.ts";

const actions: Record<Category, string> = {
  pressure: "Pause and independently verify the deadline.",
  credentials: "Keep codes and credentials private. Open your usual account app independently.",
  payment: "Verify the payee and reason using a contact method you already trust.",
  authority: "Verify the claimed organisation through an independently obtained channel.",
  access: "Verify the support contact before granting access or installing software.",
  destination: "Open the organisation's usual app or use a known bookmark.",
  concealment: "Verify the destination independently before interacting.",
  email: "Confirm the sender through a separate trusted channel."
};

export function rule(id: string, title: string, category: Category, severity: Severity, weight: number, observation: string, explanation: string): Rule {
  return { id, title, category, severity, weight, observation, explanation, action: actions[category] };
}

type TextRule = { meta: Rule; pattern: RegExp };
export const textRules: TextRule[] = [
  { meta: rule("MSG-01","Time pressure","pressure","Low",12,"An immediate deadline or urgent instruction appears.","A short deadline can discourage verification."), pattern: /\b(?:act now|immediately|within (?:one|two|24|48) hours?|urgent action|last chance|account (?:will be |is )?(?:suspended|blocked)|electricity (?:will be )?disconnected)\b/u },
  { meta: rule("MSG-02","Request for secrecy","pressure","Medium",22,"The text asks the reader to keep the matter secret.","Isolation can make independent checks harder."), pattern: /\b(?:keep (?:this|it) (?:a secret|secret|confidential)|do not tell anyone|don't tell anyone)\b/u },
  { meta: rule("MSG-03","Request for private information","credentials","High",43,"A sharing or entry instruction names a credential or identity document.","Disclosure could allow access to an account or misuse of identity."), pattern: /\b(?:share|tell|send|enter|provide|confirm|give|reply with|disclose|forward|submit)\s+(?:(?:me|us|your|the|a|my|bank|account|verification|security|six[ -]digit|one[ -]time)\s+){0,4}(?:otp|password|pin|code|recovery phrase|seed phrase|bank details|aadhaar(?: card)?|identity document)\b/u },
  { meta: rule("MSG-04","Advance payment request","payment","High",40,"A payment instruction mentions a fee before a job, delivery or withdrawal.","Upfront payment can be used to obtain money for a promised benefit."), pattern: /\b(?:pay|send|transfer|deposit)\s+(?:(?:an?|the|your|small|refundable)\s+){0,3}(?:registration|processing|joining|withdrawal|customs|release|recruitment|training|loan approval) fee\b/u },
  { meta: rule("MSG-12","Refundable delivery fee demand","payment","Medium",30,"A payment instruction asks for a refundable delivery fee.","Verify any redelivery fee directly with the carrier rather than paying from the message."), pattern: /\b(?:pay|send|transfer|deposit)\s+(?:(?:an?|the|small)\s+){0,2}refundable\s+(?:delivery|redelivery|courier) fee\b/u },
  { meta: rule("MSG-05","Guaranteed investment or easy income","payment","Medium",30,"The text promises guaranteed returns or effortless earnings.","Promises can obscure financial risk."), pattern: /\b(?:guaranteed (?:daily |investment |weekly )?returns|double your money|earn money without (?:work|effort)|deposit (?:money|funds) to unlock tasks)\b/u },
  { meta: rule("MSG-06","Payment framed as receiving money","payment","High",44,"A UPI approval or PIN is linked to receiving a refund or money.","Approving a collect request can authorise a debit."), pattern: /\b(?:approve (?:the |a )?(?:upi )?collect request|(?:enter|use) (?:your )?upi pin to (?:receive|collect))\b/u },
  { meta: rule("MSG-07","Coercive authority claim","authority","High",32,"The wording invokes digital arrest or a coercive official proceeding.","Claimed authority can pressure a recipient into compliance."), pattern: /\b(?:digital arrest|arrest warrant against you|customs (?:has )?detained your parcel)\b/u },
  { meta: rule("MSG-08","Remote access or protection change","access","High",38,"An instruction requests screen access, remote control or a security change.","Granting access can expose private information even during a support session."), pattern: /\b(?:share your screen|allow remote (?:access|control)|install (?:the |a )?remote (?:support|access) app|disable (?:your )?(?:antivirus|security protection)|share (?:the |your )?access code)\b/u },
  { meta: rule("MSG-09","KYC pressure","authority","Medium",22,"An instruction demands immediate KYC or Aadhaar verification.","Identity checks should be confirmed through the normal account channel."), pattern: /\b(?:update|verify|complete) (?:your )?(?:kyc|aadhaar) (?:immediately|now|or else)\b/u },
  { meta: rule("MSG-10","Time-sensitive money transfer","payment","High",38,"An instruction couples sending money with an immediate deadline.","Urgent transfers can be hard to reverse."), pattern: /\b(?:send|transfer|wire) (?:the |your )?(?:money|funds) (?:now|immediately)\b/u },
  { meta: rule("MSG-11","Code-sharing phrase","credentials","High",43,"A limited Hindi, Bengali or transliterated pattern requests an OTP.","An OTP can authorise an account or payment action."), pattern: /(?:ओटीपी|otp)\s*(?:बताएं|बताइए|भेजें|batao\b|bhejo\b)|(?:ওটিপি|otp)\s*(?:বলুন|পাঠান)/u },
];
