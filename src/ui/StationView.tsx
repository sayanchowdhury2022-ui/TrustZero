import { createContext, memo, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { projectStation, stationFrames, type Station } from "../art/world.ts";

import { trackStation } from "../art/station-motion.ts";

export const WorldMotion=createContext({paused:false,available:false});
export const StationView=memo(function StationView({kind,selection=0}:{kind:Station;selection?:number}){
  const {paused,available}=useContext(WorldMotion);
  const ref=useRef<HTMLSpanElement>(null);
  const gradient=useId();
  const [pose,setPose]=useState(.35);
  useEffect(()=>{
    const node=ref.current;
    if(!node||paused||!available)return;
    return trackStation(node,setPose);
  },[available,paused]);
  const p=available?pose:.35;
  const geometry=useMemo(()=>projectStation(kind,p,selection),[kind,p,selection]);
  return <span className={"station-view station-"+kind} ref={ref} data-pose={p.toFixed(3)} aria-hidden="true">
    <svg viewBox={stationFrames[kind].join(" ")} focusable="false">
      {(kind==="scanner"||kind==="privacy")&&<>
        <defs><radialGradient id={gradient}><stop stopColor="#090e18" stopOpacity=".85"/><stop offset="1" stopColor="#090e18" stopOpacity="0"/></radialGradient></defs>
        <ellipse cx="240" cy="247" rx="164" ry="50" fill={`url(#${gradient})`}/>
      </>}
      {geometry.map((face,i)=><path key={i} d={face.path} fill={face.fill} stroke={face.fill} strokeWidth=".6" strokeLinejoin="round"/>)}
    </svg>
  </span>;
});
