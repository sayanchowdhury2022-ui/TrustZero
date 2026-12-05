import { createRoot } from "react-dom/client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ClipboardEvent } from "react";
import { analyze, LIMITS } from "./engine/index.ts";
import type { AnalysisReport, Mode } from "./engine/index.ts";
import { Brand, Icon } from "./ui/Icons.tsx";
import type { IconName } from "./ui/Icons.tsx";
import { Screenshot } from "./ui/Screenshot.tsx";
import { HeroArt } from "./ui/HeroArt.tsx";
import { StationView, WorldMotion } from "./ui/StationView.tsx";
import { Results } from "./ui/Reports.tsx";
import { Guide } from "./ui/Guide.tsx";
import type { GuideName } from "./ui/Guide.tsx";
import { AccountExposure } from "./ui/AccountExposure.tsx";
import { Intelligence } from "./ui/Intelligence.tsx";
import "./shell.css";

const modes: {key:Mode; name:string; icon:IconName; label:string; placeholder:string; sample:string}[]=[
  {key:"message",name:"Message",icon:"message",label:"Message text",placeholder:"Paste a suspicious SMS, chat or direct message here…",sample:"Share your OTP immediately to release the parcel. Pay a processing fee."},
  {key:"url",name:"URL",icon:"link",label:"URL to inspect",placeholder:"Paste the address you want to inspect…",sample:"https://desk:sample@delivery.example.test/notice"},
  {key:"email",name:"Email",icon:"mail",label:"Email body",placeholder:"Paste the email as plain text…",sample:"Act now. Send your verification code to confirm the delivery."}
];
const sampleHeaders="From: Sample Desk <desk@example.org>\nReply-To: returns@example.net\nSubject: Delivery notice";
const errors={"invalid-url":"Enter a complete address or a dotted hostname.","input-limit":"The input exceeds this scanner’s limit. Shorten the text and try again.","invalid-request":"Choose a supported input type."};

function App() {
  const [paused,setPaused]=useState(false),[available,setAvailable]=useState(false);
  const motion=useMemo(()=>({paused,available}),[paused,available]);
  const [mode,setMode]=useState<Mode>("message");
  const [screenshot,setScreenshot]=useState(false),[revision,setRevision]=useState(0);
  const [text,setText]=useState(""), [headers,setHeaders]=useState("");
  const [current,setCurrent]=useState<{report:AnalysisReport;at:Date}|null>(null);
  const [error,setError]=useState(""),[guide,setGuide]=useState<GuideName|null>(null);
  const input=useRef<HTMLTextAreaElement>(null);
  const section=useRef<HTMLElement>(null);
  const active=modes.find(m=>m.key===mode)!;
  function clear() { setRevision(value=>value+1);setText(""); setHeaders(""); setCurrent(null); setError(""); }
  useEffect(()=>{
    const restored=(event:PageTransitionEvent)=>{if(event.persisted) clear();};
    window.addEventListener("pagehide",clear); window.addEventListener("pageshow",restored);
    return ()=>{window.removeEventListener("pagehide",clear);window.removeEventListener("pageshow",restored);};
  },[]);
  function openScanner() {
    section.current?.scrollIntoView({block:"start",behavior:"instant"});
    if(screenshot) document.getElementById("reviewed-text")?.focus({preventScroll:true});
    else input.current?.focus({preventScroll:true});
  }
  function submit(key=mode,value=text,pastedHeaders=headers) {
    const request=key==="message"?{mode:key,text:value}:key==="email"?{mode:key,body:value,headers:pastedHeaders}:{mode:key,url:value};
    const result=analyze(request);
    if (result.ok) {setCurrent({report:result.report,at:new Date()});setError("");}
    else {setCurrent(null);setError(errors[result.error]);}
  }
  function sample(run=false) {
    const chosen=run?modes[0]!:active;
    const h=chosen.key==="email"?sampleHeaders:"";
    setScreenshot(false);setMode(chosen.key);setText(chosen.sample);setHeaders(h);setError("");setCurrent(null);
    if(run){submit(chosen.key,chosen.sample,h);section.current?.scrollIntoView({block:"start"});requestAnimationFrame(()=>input.current?.focus({preventScroll:true}));}
    else input.current?.focus();
  }
  function checkPaste(e:ClipboardEvent<HTMLTextAreaElement>) {
    const field=e.currentTarget;
    const total=text.length+headers.length-(field.selectionEnd-field.selectionStart)+e.clipboardData.getData("text/plain").length;
    if(total>LIMITS[mode]) { e.preventDefault();setError(errors["input-limit"]);setCurrent(null); }
  }
  function change(value: string, isHeader=false) {
    if(isHeader) setHeaders(value);else setText(value);
    setCurrent(null);setError("");
  }
  return <WorldMotion.Provider value={motion}><a className="skip" href="#scanner">Skip to scanner</a>
    <header><div className="nav wrap"><a className="brand-link" href="#home" aria-label="TrustZero home"><Brand/></a>
      <nav aria-label="Main navigation"><a href="#scanner">Scanner</a><a href="#account-exposure">Email exposure</a><a href="#intelligence">Scam guides</a><button onClick={()=>setGuide("privacy")}>Privacy</button><button onClick={()=>setGuide("help")}>Emergency help</button></nav>
      <button className="header-cta" onClick={openScanner}>Open scanner <Icon name="diagonal" size={15}/></button></div></header>
    <main id="home"><section className="hero"><div className="hero-inside wrap">
      <div className="hero-copy"><p className="eyebrow"><span className="signal"/> Browser-local scam scanner</p>
        <h1>Inspect the signs <br/>behind a <em>scam.</em></h1>
        <p className="intro">Check suspicious messages, links, emails and screenshots before you act. See the warning signs while keeping your information on your device.</p>
        <div className="actions"><button className="primary" onClick={openScanner}><Icon name="scan"/>Analyse a threat<Icon name="arrow" size={17}/></button>
        <button className="text-action" onClick={()=>sample(true)}><span className="play-ring"><Icon name="play" size={10}/></span>Try a demo</button></div>
      </div><HeroArt paused={paused} onPause={setPaused} onAvailable={setAvailable}/></div></section>
      <div className="principles"><div className="wrap principle-grid">
        <span><Icon name="lock"/>Browser-local analysis</span><span><Icon name="layers"/>Explainable findings</span><span><Icon name="fingerprint"/>No account required</span>
      </div></div>
      <section className="workspace wrap" id="scanner" ref={section} aria-labelledby="scanner-title">
        <div className="section-head"><div><p className="eyebrow"><span className="line"/> Scanner</p><h2 id="scanner-title">Inspect a suspicious item.</h2></div>
        <p>Choose what you received to look for known warning signs.</p></div>
        <div className="workspace-grid"><form className="panel editor" onSubmit={e=>{e.preventDefault();if(!screenshot)submit();}}>
          <div className="mode-picker" role="group" aria-label="Input type">{modes.map(m=><button key={m.key} type="button" aria-pressed={!screenshot&&mode===m.key} onClick={()=>{if(screenshot||m.key!==mode){clear();setScreenshot(false);setMode(m.key);}}}><Icon name={m.icon} size={17}/>{m.name}</button>)}<button type="button" aria-pressed={screenshot} onClick={()=>{if(!screenshot){clear();setScreenshot(true);}}}><Icon name="image" size={17}/>Screenshot</button></div>
          {screenshot?<Screenshot key={revision} invalidate={()=>{setCurrent(null);setError("");}} analyse={value=>submit("message",value,"")} clear={clear}/>:<><div className="input-head"><label htmlFor="submission">{active.label}</label><button type="button" className="sample" onClick={()=>sample()}><Icon name="spark" size={14}/>Use a sample</button></div>
          <textarea id="submission" ref={input} aria-describedby="input-note input-count" aria-invalid={!!error} spellCheck={false} autoComplete="off" maxLength={LIMITS[mode]} value={text} placeholder={active.placeholder} onPaste={checkPaste} onChange={e=>change(e.target.value)}/>
          {mode==="email"&&<><label className="header-label" htmlFor="mail-headers">Optional pasted headers</label><textarea id="mail-headers" className="headers" autoComplete="off" spellCheck={false} value={headers} maxLength={LIMITS.email} onPaste={checkPaste} onChange={e=>change(e.target.value,true)} placeholder="From, Reply-To or Authentication-Results…"/></>}
          <div className="field-meta"><span id="input-note"><Icon name="lock" size={13}/> Stays on this device</span><span id="input-count">{(text.length+headers.length).toLocaleString("en-US")} / {LIMITS[mode].toLocaleString("en-US")}</span></div>
          {error&&<p className="error" role="alert">{error}</p>}
          <div className="form-actions"><button type="submit" className="primary"><Icon name="scan" size={17}/>Analyse</button><button type="button" className="text-action" onClick={clear}><Icon name="reset" size={14}/>Clear session</button></div></>}
          <span className="sr" role="status">{current?"Analysis complete. "+current.report.classification:""}</span>
        </form>
        {current&&<Results report={current.report} at={current.at} onPaymentHelp={()=>setGuide("payment")}/>}<aside hidden={!!current} className="panel reader"><StationView kind="scanner"/>
          <div className="reader-copy"><p className="eyebrow">Understanding your scan</p><h3>See the evidence.</h3><p>Each finding shows the pattern that triggered it, why it matters and a practical next step.</p><button className="inline-link" onClick={()=>sample(true)}>Explore a sample report <Icon name="arrow" size={16}/></button></div></aside>
        </div></section>
      <AccountExposure/>
      <Intelligence/>
      <section className="guide-grid wrap" aria-label="Privacy and safety guides">
        <button className="guide-card" onClick={()=>setGuide("privacy")}><StationView kind="privacy"/><span><strong>Privacy by design</strong><small>How your submission is handled</small></span><Icon name="diagonal" size={17}/></button>
        <button className="guide-card" onClick={()=>setGuide("help")}><StationView kind="recovery"/><span><strong>Already interacted?</strong><small>Get practical recovery steps</small></span><Icon name="diagonal" size={17}/></button>
      </section></main>
    <footer><div className="wrap"><Brand/><p>Trust is earned. Never assumed.</p></div></footer>
    {guide&&<Guide name={guide} close={()=>setGuide(null)}/>}</WorldMotion.Provider>;
}
const root=document.getElementById("root");
if(root)createRoot(root).render(<App/>);
