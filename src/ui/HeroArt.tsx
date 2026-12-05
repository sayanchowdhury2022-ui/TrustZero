import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { studio } from "../art/studio.ts";
import { Icon } from "./Icons.tsx";

const stages=["Acquire","Inspect","Verify"] as const;
const poses=[0,.44,1] as const;
export function HeroArt({paused,onPause,onAvailable}:{paused:boolean;onPause:(value:boolean)=>void;onAvailable:(value:boolean)=>void}){
  const canvas=useRef<HTMLCanvasElement>(null),art=useRef<HTMLElement>(null);
  const position=useRef(0),manual=useRef<number|null>(null);
  const schedule=useRef(()=>{}),freeze=useRef(false);
  const [ready,setReady]=useState(false);
  const [cue,setCue]=useState(false);
  const [reduced,setReduced]=useState(()=>matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [beat,setBeat]=useState(0),[signal,setSignal]=useState(0);
  useEffect(()=>{
    const pref=matchMedia("(prefers-reduced-motion: reduce)");
    const change=()=>setReduced(pref.matches);
    pref.addEventListener("change",change);
    return ()=>pref.removeEventListener("change",change);
  },[]);
  useLayoutEffect(()=>{
    const figure=art.current,node=canvas.current;
    const track=figure?.closest<HTMLElement>(".hero"),stage=figure?.closest<HTMLElement>(".hero-inside");
    if(!node||!figure||!track||!stage||reduced)return;
    let renderer:ReturnType<typeof studio>=null;
    try{renderer=studio(node);}catch{return;}
    if(!renderer)return;
    setReady(true);onAvailable(true);
    let frame=0,visible=false;
    function paint(){
      frame=0;
      if(!renderer||!track||!stage||!figure||!visible||document.hidden)return;
      if(!freeze.current){

        const span=track.offsetHeight-stage.offsetHeight||Math.min(260,innerHeight*.45);
        position.current=manual.current??Math.max(0,Math.min(1,-track.getBoundingClientRect().top/span));
      }
      const p=position.current,index=p<.22?0:p<.71?1:2;
      renderer.draw(p);
      setCue(!freeze.current && p<.71 && track.getBoundingClientRect().bottom-stage.getBoundingClientRect().bottom>96);
      figure.dataset.scrollProgress=p.toFixed(3);figure.dataset.beat=String(index+1);
      setBeat(index);setSignal(p<.71?0:p<.82?1:p<.91?2:3);setReady(true);
    }
    const queue=()=>{if(!frame&&visible&&!document.hidden)frame=requestAnimationFrame(paint);};
    schedule.current=queue;
    const scroll=()=>{if(!freeze.current)queue();};
    const resumeScroll=()=>{manual.current=null;};
    const keyScroll=(event:KeyboardEvent)=>{if(["ArrowDown","ArrowUp","PageDown","PageUp","Home","End"].includes(event.key)||(event.key===" "&&!(event.target instanceof HTMLButtonElement)))resumeScroll();};
    const scrollbar=(event:PointerEvent)=>{if(event.clientX>=document.documentElement.clientWidth)resumeScroll();};
    window.addEventListener("wheel",resumeScroll,{passive:true});window.addEventListener("touchmove",resumeScroll,{passive:true});
    window.addEventListener("keydown",keyScroll);window.addEventListener("pointerdown",scrollbar);
    const watch=new IntersectionObserver(entries=>{visible=!!entries[0]?.isIntersecting;queue();});
    const size=new ResizeObserver(queue);
    const lost=(event:Event)=>{event.preventDefault();renderer?.dispose();renderer=null;setReady(false);onAvailable(false);};
    const restore=()=>{renderer=studio(node);setReady(!!renderer);onAvailable(!!renderer);queue();};
    watch.observe(node);size.observe(stage);size.observe(node);
    node.addEventListener("webglcontextlost",lost);node.addEventListener("webglcontextrestored",restore);
    window.addEventListener("scroll",scroll,{passive:true});document.addEventListener("visibilitychange",queue);
    return ()=>{
      window.removeEventListener("wheel",resumeScroll);window.removeEventListener("touchmove",resumeScroll);
      window.removeEventListener("keydown",keyScroll);window.removeEventListener("pointerdown",scrollbar);
      watch.disconnect();size.disconnect();cancelAnimationFrame(frame);schedule.current=()=>{};
      window.removeEventListener("scroll",scroll);document.removeEventListener("visibilitychange",queue);
      node.removeEventListener("webglcontextlost",lost);node.removeEventListener("webglcontextrestored",restore);
      renderer?.dispose();setReady(false);onAvailable(false);
    };
  },[reduced,onAvailable]);
  const live=ready&&!reduced;
  return <figure ref={art} className={"hero-art"+(paused||!live?" still":"")+(live?" motion-ready":"")}>
    <div className="scene" role="img" aria-label={live&&beat===1?"Exploded view of the shield’s graphite shell, cobalt lens and silver mark":"Sculpted cobalt and graphite TrustZero shield"}>
      <img className="orbits" src="/art/orbits.svg" alt=""/>
      <img className={live?"art-hidden":""} src="/art/shield-still.svg" alt=""/>
      <canvas className={live?"":"art-hidden"} ref={canvas} width="640" height="440" aria-hidden="true"/>
    </div>
    {!live&&<figcaption className="static-caption">Static shield preview. Analyse a threat or try the fictional demo.</figcaption>}
    {live&&beat===1&&<span className="lens-callout">Signal lens</span>}
    {live&&cue&&beat===0&&<span className="scroll-cue"><i aria-hidden="true">↓</i> Scroll to inspect</span>}
    {live&&cue&&art.current?.closest(".hero")&&createPortal(<div className="scroll-rail wrap"><span aria-hidden="true">↓</span><strong>{beat===0?"Scroll to inspect":"Scroll to verify"}</strong><i aria-hidden="true"/></div>,art.current.closest(".hero")!)}
    {live&&signal>0&&<aside className="signal-card" aria-label="Fictional message analysis">
      <small>Fictional message</small><strong>Orbit Parcel</strong>
      <p>“Within <mark className={signal>=2?"identified":""}>ten minutes{signal>=2&&<sup>01</sup>}</mark>, pay <mark className={signal>=3?"identified":""}>a release fee{signal>=3&&<sup>02</sup>}</mark>.”</p>
      {signal>=2&&<div>01 <b>Artificial deadline</b></div>}
      {signal>=3&&<div>02 <b>Unexpected fee</b></div>}
    </aside>}
    {live&&<><div className="cinema-beats" role="group" aria-label="Explore shield stages">
      {stages.map((label,i)=><button key={label} disabled={paused} aria-pressed={beat===i} onClick={()=>{manual.current=poses[i]!;schedule.current();}}><span aria-hidden="true">0{i+1}</span> {label}</button>)}
    </div><button className="motion" aria-label={paused?"Resume scene motion":"Pause scene motion"} onClick={()=>{freeze.current=!paused;onPause(!paused);schedule.current();}}><Icon name={paused?"play":"pause"} size={12}/></button></>}
  </figure>;
}
