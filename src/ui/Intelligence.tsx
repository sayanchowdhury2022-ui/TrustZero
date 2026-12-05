import { useState } from "react";
import { Icon } from "./Icons.tsx";
import { StationView } from "./StationView.tsx";
import "./intelligence.css";

const sources={
  "phish": [
    "FTC phishing guide",
    "https://consumer.ftc.gov/articles/how-recognize-avoid-phishing-scams"
  ],
  "signs": [
    "FTC scam warning signs",
    "https://consumer.ftc.gov/consumer-alerts/2025/03/what-are-signs-scam"
  ],
  "support": [
    "FTC tech support guide",
    "https://consumer.ftc.gov/articles/how-spot-avoid-and-report-tech-support-scams"
  ],
  "rbi": [
    "Reserve Bank of India fraud guidance",
    "https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=53185"
  ],
  "sebi": [
    "SEBI investor protection guide",
    "https://investor.sebi.gov.in/spot-any-scam.html"
  ],
  "qr": [
    "RBI payments safety booklet",
    "https://rbi.org.in/commonman/Upload/english/Content/PDFs/English%20BEAWARE.pdf"
  ],
  "job": [
    "FTC fake job guide",
    "https://consumer.ftc.gov/features/pass-it-on/job-and-money-making-scams"
  ],
  "romance": [
    "FTC romance scam guide",
    "https://consumer.ftc.gov/consumer-alerts/2025/02/looking-love-watch-out-scammers"
  ],
  "lottery": [
    "FTC lottery scam guide",
    "https://consumer.ftc.gov/articles/fake-prize-sweepstakes-and-lottery-scams"
  ],
  "delivery": [
    "FTC delivery text guidance",
    "https://consumer.ftc.gov/consumer-alerts/2025/04/think-text-message-usps-it-could-be-scam"
  ],
  "i4c": [
    "I4C digital arrest advisory",
    "https://cybercrime.gov.in/pdf/Advisories/ADVISORYTAU-ADV-003DigitalArrest06.03.2025.pdf"
  ]
} as const;
const groups: ReadonlyArray<{name:string;number:string;topics:readonly (readonly [string,string,string,string,keyof typeof sources])[]}>=[
  {
    "name": "Accounts",
    "number": "01",
    "topics": [
      [
        "Phishing",
        "An unexpected email asks you to sign in or open an attachment.",
        "A familiar brand and a real-looking logo do not verify the sender.",
        "Open the service from your own bookmark. If you entered a password, change it from a trusted device and sign out other sessions.",
        "phish"
      ],
      [
        "Smishing",
        "Texts can imitate a delivery, utility or bank alert.",
        "An unfamiliar link, a looming cutoff or a request for an OTP is a reason to stop.",
        "Check the provider's app directly. If you shared details, contact the provider through its usual support and report the message as junk.",
        "phish"
      ],
      [
        "Account impersonation",
        "A message claims to be from a relative, friend or colleague, sometimes from a new number.",
        "A payment request or insistence that you keep it private should not be treated as proof of identity.",
        "Call on a number you already know or confirm with a trusted mutual contact. Flag the impersonating profile on its platform.",
        "signs"
      ],
      [
        "Fake customer support",
        "An unsolicited caller or pop-up says your account or device needs urgent help.",
        "An unexpected callback number or request for access is a warning sign.",
        "Close the message and contact support through the official app or website. If access was granted, end the session and use a trusted device for recovery.",
        "support"
      ]
    ]
  },
  {
    "name": "Payments",
    "number": "02",
    "topics": [
      [
        "Banking fraud",
        "Someone claiming to be your bank asks for codes, card details or a transfer to protect an account.",
        "No legitimate support interaction requires disclosing your OTP, PIN or password to a caller.",
        "Hang up and call your bank using the number on your card or in the official app. If money moved, ask about stopping or disputing it and report promptly.",
        "rbi"
      ],
      [
        "UPI fraud",
        "A collect request can be presented as a refund or incoming payment.",
        "Entering a UPI PIN can authorise a debit, not receive a refund.",
        "Decline unexpected requests. Check the transaction inside your UPI app, and contact the bank or payment provider after any unrecognised debit.",
        "rbi"
      ],
      [
        "Investment scams",
        "An unsolicited tip, group or app offers unusually large, guaranteed gains.",
        "Pressure to act fast or a demand for more fees to withdraw are reasons to pause.",
        "Verify the entity and app through official regulator sources before paying. If you already paid, stop further payments and contact your bank.",
        "sebi"
      ],
      [
        "QR payment fraud",
        "A QR code can point at a payee or a site that you did not expect.",
        "Being told to scan an unknown code and enter a PIN to receive money should make you stop.",
        "Confirm the payee and amount within your payment app. Report any unrecognised debit with its transaction reference.",
        "qr"
      ]
    ]
  },
  {
    "name": "Offers",
    "number": "03",
    "topics": [
      [
        "Fake job offers",
        "An unsolicited recruiter offers a role, then asks for money or personal documents.",
        "A job, training slot or payout that depends on an upfront payment is a warning sign.",
        "Verify the vacancy through the employer's careers page. Stop paying and report a fake listing to the platform.",
        "job"
      ],
      [
        "Romance scams",
        "A new online relationship turns into a request for emergency money or an investment.",
        "Repeated excuses not to meet, moving the chat elsewhere and asking for money together warrant caution.",
        "Talk to someone you trust before paying. If you paid, contact the payment provider and report the account to the platform.",
        "romance"
      ],
      [
        "Lottery scams",
        "You are told you won a prize you do not remember entering.",
        "A fee, sensitive information or a particular payment method as a condition of claiming it is a warning sign.",
        "Do not pay to claim a prize. Verify the contest independently and keep the contact details privately for any report.",
        "lottery"
      ],
      [
        "Courier scams",
        "A delivery message asks for an urgent rebooking fee or payment details.",
        "Small fees and familiar branding can make an unexpected message look routine.",
        "Check the tracking number through the merchant or courier you actually used. Contact the bank if you entered card details.",
        "delivery"
      ]
    ]
  },
  {
    "name": "Pressure",
    "number": "04",
    "topics": [
      [
        "Fake government notices",
        "A notice claims you owe a fine, need to update identity details or must respond immediately.",
        "A link from an unexpected chat or a demand not to tell anyone is grounds to verify.",
        "Use the agency's official website or a known public number. Preserve the message privately and report through the official channel.",
        "signs"
      ],
      [
        "Remote-access scams",
        "Someone uses a support or account problem as a reason to see or control your screen.",
        "You should not install a support tool or share an access code at the direction of an unsolicited caller.",
        "End the remote session and disconnect the affected device. From a different trusted device, contact assistance and protect affected accounts.",
        "support"
      ],
      [
        "Digital arrest scams",
        "A caller posing as law enforcement claims you are detained over video or must pay to clear your name.",
        "Threats, isolation and pressure to send money are warning signs.",
        "End the call and verify with local police through independently obtained details. If you sent money, contact your bank immediately and report in India.",
        "i4c"
      ],
      [
        "Social engineering",
        "The message relies on trust, urgency or authority to get you to act without checking.",
        "Even accurate personal details do not establish that the sender is genuine.",
        "Pause, verify the request through a separate channel and never share verification codes. If you acted, use the appropriate recovery steps.",
        "signs"
      ]
    ]
  }
];

export function Intelligence(){
  const [index,setIndex]=useState(0);
  const group=groups[index]??groups[0]!;
  return <section id="intelligence" className="intelligence wrap" aria-labelledby="intel-title">
    <div className="section-head"><div><p className="eyebrow"><span className="line"/> Scam intelligence centre</p>
      <h2 id="intel-title">Recognise the pattern.</h2></div>
      <p>What to look for, what to verify, and what to do next. Choose the situation that fits.</p></div>
    <div className="intel-console panel">
      <div className="intel-selector" role="group" aria-label="Scam categories">
        {groups.map(({name,number},i)=><button key={name} type="button" aria-pressed={index===i} aria-controls="intel-topics" onClick={()=>setIndex(i)}><small>{number}</small>{name}</button>)}
      </div>
      <StationView kind="archive" selection={index}/>
      <div className="archive-controls">
      <div id="intel-topics" className="intel-topics" aria-label={group.name+" scam guides"} key={group.name}>
        {group.topics.map(([title,about,warning,response,source])=><details key={title} className="intel-topic">
          <summary>{title}<Icon name="drop" size={15}/></summary>
          <div className="intel-body"><p>{about}</p><p><strong>Watch for.</strong> {warning}</p><p><strong>Do next.</strong> {response}</p>
          <a href={sources[source][1]} target="_blank" rel="noopener noreferrer">{sources[source][0]} <Icon name="diagonal" size={13}/><span className="sr"> (opens in a new tab)</span></a></div>
        </details>)}
      </div>
      <p className="intel-foot">India: contact your bank immediately if you lost money, call <strong>1930</strong> for financial cyber fraud and use the <a href="https://cybercrime.gov.in/" target="_blank" rel="noopener noreferrer">official reporting portal<span className="sr"> (opens in a new tab)</span></a>. Outside India, use your local authority. Sources reviewed 30 November 2026.</p>
      </div>
    </div>
    <details className="intel-faq"><summary>What does a low scanner result mean? <Icon name="drop" size={15}/></summary><p>Few matching signals were found, not that the sender or link is safe. Open the real service through a known app or bookmark and verify important requests separately.</p></details>
    <details className="intel-faq"><summary>Does TrustZero visit my links or check a breach database? <Icon name="drop" size={15}/></summary><p>No. The scanner checks the text and structure on this device. The email-exposure guide offers an optional separate lookup; it does not ask for your email or submit it for you.</p></details>
  </section>;
}
