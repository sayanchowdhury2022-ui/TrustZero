import { useEffect, useRef } from "react";
import { Icon } from "./Icons.tsx";
export type GuideName="privacy"|"help"|"payment";

export function Guide({name,close}:{name:GuideName;close:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current;
    const trigger=document.activeElement instanceof HTMLElement?document.activeElement:null;
    dialog?.showModal();
    return ()=>{ dialog?.close(); trigger?.focus({preventScroll:true}); };
  },[]);
  return <dialog ref={ref} aria-labelledby="guide-title" onCancel={close}>
    <div className="dialog-inner"><div className="dialog-top"><Icon name={name==="privacy"?"lock":"life"} size={25}/><button className="circle" onClick={close} aria-label="Close guide" autoFocus><Icon name="close"/></button></div>
    {name==="privacy"?<><h2 id="guide-title">Your scan stays here.</h2><p>TrustZero checks what you paste in this browser. You choose what to inspect and when to save a report.</p>
    <h3>During a scan</h3><p>The scanner reads text and URL structure. Screenshot mode loads its English reader locally, extracts text in memory and waits for you to review it. It never opens submitted links, contacts a sender, uploads your text or requests an account.</p>
    <h3>When you clear it</h3><p>Clear session removes the input and report from this page. Your browser, clipboard, extensions and downloaded files have their own controls.</p>
    <h3>What it can tell you</h3><p>Local rules identify known patterns. A low index cannot confirm a sender’s identity. Reports may retain matched phrases and defanged hostnames.</p></>:<>
    <h2 id="guide-title">Already interacted?</h2><p>Choose the situation that fits. Use contact details you obtain independently.</p>
    {[["Sent money or approved a payment","Contact your bank or payment provider immediately using its official app or the number on your card. Give the transaction reference and ask about stopping or disputing the payment."],
      ["Shared a password or one-time code","From a trusted device, change the affected password, sign out other sessions and contact the service provider. Review recovery details and recent activity."],
      ["Opened a link or installed an app","Close the page. If you granted remote access, end that session and disconnect the affected device. Use a trusted device to contact support."],
      ["Shared identity documents","Contact the issuing authority through its usual channel and ask about protective steps. Keep a private record of when and how the documents were shared."]].map(([title,body],index)=><details key={title} className="finding" open={name==="payment"&&index===0}><summary>{title}<Icon name="drop" size={14}/></summary><p>{body}</p></details>)}
    <div className="official"><h3>Reporting in India</h3><p>For financial cyber fraud, call <strong>1930</strong>. You can also file a complaint through the national portal.</p><a href="https://cybercrime.gov.in/" target="_blank" rel="noopener noreferrer">National Cyber Crime Reporting Portal <Icon name="diagonal" size={15}/></a><small>Official external website · Opens a new tab</small></div>
    </>}</div></dialog>;
}
