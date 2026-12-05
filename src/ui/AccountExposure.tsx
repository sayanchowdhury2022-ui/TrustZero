import { useState } from "react";
import { Icon } from "./Icons.tsx";
import { StationView } from "./StationView.tsx";
import "./account-exposure.css";

const options = [
  {
    id: "breach", label: "A breach was found", heading: "Secure the affected service",
    steps: [
      "Go to the service through a trusted bookmark or its official app. Change the affected password to a new, unique one.",
      "Change that password anywhere else you reused it. Start with your email and financial accounts.",
      "Turn on two-step verification. Be wary of messages using details from the breach."
    ]
  },
  {
    id: "none", label: "No matches found", heading: "Not found is not a safety verdict",
    steps: [
      "The lookup covers known breaches in the provider's database, not every incident.",
      "If you see an unfamiliar sign-in or settings change, use the recovery steps regardless of the result.",
      "Use a unique password for every important account and turn on two-step verification."
    ]
  },
  {
    id: "active", label: "I see suspicious activity", heading: "Recover the account now",
    steps: [
      "Use a trusted device and open your provider's official account recovery page. Don't follow a link from a suspicious message.",
      "Change the password, review recent sign-ins, and sign out unfamiliar devices. Check your recovery details and forwarding rules.",
      "Enable two-step verification once you've secured the account. If money may be at risk, contact your bank through its official channel."
    ]
  }
] as const;

export function AccountExposure() {
  const [selection, setSelection] = useState<(typeof options)[number]["id"] | null>(null);
  const [example,setExample] = useState(false);
  const chosen = options.find(item => item.id === selection);
  return <section id="account-exposure" className="wrap exposure" aria-labelledby="exposure-title">
    <div className="section-head">
      <div><p className="eyebrow"><span className="line"/> Account safety</p>
        <h2 id="exposure-title">Check email exposure.</h2></div>
      <p>Find out what a known breach match means, and what to do next.</p>
    </div>
    <div className="exposure-grid">
      <article className="panel exposure-card">
        <StationView kind="radar"/>
        <h3>Look up an address</h3>
        <p>No live breach search runs here. You can check your email address on Have I Been Pwned.</p>
        <a className="primary exposure-cta" href="https://haveibeenpwned.com/" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
          Open Have I Been Pwned <Icon name="diagonal" size={16}/>
        </a>
        <small>External site, opens in a new tab. TrustZero doesn't collect or send your email.</small>
        <button type="button" className="inline-link exposure-demo" aria-expanded={example} aria-controls="breach-example" onClick={()=>setExample(v=>!v)}>{example?"Hide example report":"See example report"}</button>
        <div id="breach-example" className="breach-example" hidden={!example}>
          <p className="eyebrow">Demo only · no real lookup</p>
          <h4>2 example breach matches</h4>
          <ul>
            <li><strong>Example Shop</strong><span>April 2024 · Email addresses, password hashes</span></li>
            <li><strong>Example Forum</strong><span>July 2022 · Usernames, email addresses</span></li>
          </ul>
          <p>These services and results are fictional. Use the official lookup above for your own address.</p>
        </div>
      </article>
      <article className="panel exposure-card">
        <p className="eyebrow">What to do next</p>
        <h3>Choose what you found</h3>
        <div className="exposure-options" role="group" aria-label="Breach result or account concern">
          {options.map(item => <button key={item.id} type="button" aria-pressed={selection === item.id} onClick={() => setSelection(selection === item.id ? null : item.id)}>{item.label}</button>)}
        </div>
        <div className="exposure-result" aria-live="polite">
          {chosen ? <><h4>{chosen.heading}</h4><ol>{chosen.steps.map(step => <li key={step}>{step}</li>)}</ol>
            {chosen.id === "active" && <a className="inline-link" href="https://support.google.com/accounts/answer/6294825" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Google account recovery guide <Icon name="diagonal" size={13}/></a>}
          </> : <p>A breach match doesn't mean someone is signed into your account now. No match doesn't prove your account is safe.</p>}
        </div>
      </article>
    </div>
  </section>;
}
