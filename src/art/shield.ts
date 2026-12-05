// Model space uses a right-handed depth axis toward the viewer. The same
// projected polygons drive the animated canvas and the locally packaged still.
import { cameraBeat, type CameraBeat } from "./choreography.ts";
export type Point = [number, number];
type Vector = [number, number, number];
type Face = { vertices: Vector[]; material: string; stroke: string };
export type Polygon = { points: Point[]; fill: string; stroke: string; depth: number; material: string };
export const sceneWidth = 640;
export const sceneHeight = 440;

// A crested top, swept shoulders and tapered keel give the shell its silhouette.
const outline: Point[] = [
  [0,-139],[47,-122],[94,-104],[113,-99],[111,-33],[104,16],
  [90,53],[67,87],[34,120],[0,144],[-34,120],[-67,87],[-90,53],
  [-104,16],[-111,-33],[-113,-99],[-94,-104],[-47,-122]
];

export const faces: Face[] = [];
function layer(scale: number, z: number): Vector[] {
  return outline.map(([x,y]) => [x * scale,y * scale,z]);
}
function band(outer: Vector[], inner: Vector[], material: string, stroke: string) {
  outer.forEach((v,i) => {
    const next = (i+1) % outer.length;
    faces.push({vertices:[v,outer[next]!,inner[next]!,inner[i]!],material,stroke});
  });
}
const rims: [number,number,string][] = [
  [.90,-36,"steel"],[.995,-25,"steel"],[1,-16,"graphite"],[.993,-12,"mint"],
  [.99,-8,"graphite"],[.99,4,"steel"],[1.01,10,"steel"],[.998,16,"polished"],
  [.972,22,"polished"],[.948,23,"graphite"],[.934,19,"mint"],[.921,16,"steel"],
  [.892,14,"graphite"],[.86,18,"polished"],[.838,20,"mint"],[.814,15,"steel"]
];
const rings = rims.map(([scale,z]) => layer(scale,z));
for (let i=1;i<rims.length;i++) {
  const [, ,m] = rims[i]!;
  band(rings[i-1]!,rings[i]!,m,m === "mint" ? "#6a91ea" : "rgba(100,123,177,.22)");
}

// Large triangular panes meet along a raised central spine.
const panel = layer(.813,15), hub:Vector = [-13,-23,40];
panel.forEach((p,i) => {
  faces.push({vertices:[p,panel[(i+1)%panel.length]!,hub],material:"glass",stroke:"rgba(95,136,232,.19)"});
});

function emblem(shape: Point[]) {
  const base: Vector[] = shape.map(([x,y]) => [x,y,44]);
  const top: Vector[] = shape.map(([x,y]) => [x,y,52]);
  band(base,top,"badgeEdge","rgba(132,168,252,.45)");
  faces.push({vertices:top,material:"enamel",stroke:"#c2d4fe"});
}
emblem([[-45,-38],[41,-38],[24,-20],[-61,-20]]);
emblem([[17,-14],[44,-14],[-16,47],[-44,47]]);
emblem([[-8,35],[40,35],[28,48],[-21,48]]);

function clampView(value:number) { return Number.isFinite(value) ? Math.max(-1,Math.min(1,value)) : 0; }
function rotation(t:number, lookX:number, lookY:number, beat:CameraBeat) {
  const yaw = beat.yaw-.46 + Math.sin(t*.37)*.18 + .17*clampView(lookX);
  const pitch = beat.pitch-.10 + Math.cos(t*.29)*.055 + .12*clampView(lookY);
  const roll = beat.roll+.14 + Math.sin(t*.22)*.045 + .035*clampView(lookX);
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
  const transformed=new Map<Vector,Vector>();
  return (p:Vector):Vector=>{
    const existing=transformed.get(p);
    if(existing) return existing;
    const [x,y,rawZ]=p,z=rawZ*(1+beat.spread/39), a=x*cy+z*sy, b=-x*sy+z*cy, c=y*cp-b*sp;
    const v:Vector=[a*cr-c*sr,a*sr+c*cr,y*sp+b*cp];
    transformed.set(p,v);return v;
  };
}
function project([x,y,z]:Vector,t:number,beat:CameraBeat):Point {
  const perspective = beat.zoom*780/(780-z);
  return [322+x*perspective,213+beat.lift+y*perspective+Math.sin(t*.72)*3.5];
}
export function projectShield(t:number,lookX=0,lookY=0,progress=0):Polygon[] {
  const beat=cameraBeat(progress);
  const rotate=rotation(t,lookX,lookY,beat);
  const projected=new Map<Vector,Point>();
  const point=(p:Vector):Point=>{
    const old=projected.get(p);
    if(old) return old;
    const value=project(p,t,beat);
    projected.set(p,value);
    return value;
  };
  return faces.map(face => {
    const vertices = face.vertices.map(rotate);
    const [a,b,c] = vertices as [Vector,Vector,Vector,...Vector[]];
    const u = [b[0]-a[0],b[1]-a[1],b[2]-a[2]] as Vector;
    const v = [c[0]-a[0],c[1]-a[1],c[2]-a[2]] as Vector;
    const nx=u[1]*v[2]-u[2]*v[1], ny=u[2]*v[0]-u[0]*v[2], nz=u[0]*v[1]-u[1]*v[0];
    const length=Math.hypot(nx,ny,nz)||1;
    const diffuse = Math.max(0,(-.54*nx-.7*ny+.47*nz)/length);
    const specular = Math.pow(Math.max(0,(-.34*nx-.39*ny+.85*nz)/length),12);
    const light = Math.min(1,diffuse*.72+specular*.7);
    const [low,high] = palette[face.material]!;
    const fill = "rgb("+low.map((n,i)=>Math.round(n+(high[i]!-n)*light)).join(",")+")";
    // The raised emblem is always in front over this limited rotation range.
    const front=face.material==="enamel"?220:face.material==="badgeEdge"?200:0;
    return {points:vertices.map(point),depth:front+vertices.reduce((sum,p)=>sum+p[2],0)/vertices.length,fill,stroke:face.stroke,material:face.material};
  }).sort((a,b)=>a.depth-b.depth);
}
const palette:Record<string,[Vector,Vector]> = {
  steel:[[10,20,42],[156,170,203]],graphite:[[4,10,25],[53,64,90]],
  polished:[[34,45,72],[221,229,247]],mint:[[14,42,106],[164,191,253]],
  glass:[[4,12,31],[55,82,146]],badgeEdge:[[11,41,112],[100,142,240]],
  enamel:[[77,115,203],[212,225,254]]
};
// A lit scanner ring recedes behind the shield and then crosses the foreground.
export function scanOrbit(t:number, progress:number) {
  const beat=cameraBeat(progress), slots=42;
  const radius=168+beat.spread*.82;
  const heading=beat.yaw*.84-.22, tilt=.44+beat.pitch*2;
  const co=Math.cos(heading), si=Math.sin(heading), ct=Math.cos(tilt), st=Math.sin(tilt);
  const sweep=t*.65+beat.sweep*Math.PI*2;
  const lens={...beat,zoom:1,lift:beat.lift*.45};
  return Array.from({length:slots+1},(_,i)=>{
    const angle=sweep-.95+i*2.64/slots;
    const x=Math.cos(angle)*radius, vy=Math.sin(angle)*(radius-24), z=vy*ct, y=vy*st;
    const v:Vector=[x*co+z*si,y,-x*si+z*co];
    return {point:project(v,t,lens), depth:v[2], strength:Math.sin(Math.PI*i/slots)};
  });
}
export function drawShield(ctx:CanvasRenderingContext2D,t:number,lookX=0,lookY=0,progress=0) {
  ctx.clearRect(0,0,sceneWidth,sceneHeight);
  const beat=cameraBeat(progress);
  const phase=t*.52+.68+beat.sweep*6.28;
  const second=phase*.62+3.64;
  function drawPulse() {
    ctx.save();ctx.translate(320,225);ctx.rotate(15*Math.PI/180);
    ctx.lineWidth=.9;ctx.strokeStyle="rgba(126,180,255,.44)";
    ctx.beginPath();ctx.ellipse(0,0,204,124,0,second-.22,second);ctx.stroke();
    ctx.fillStyle="#b8d4ff";ctx.beginPath();ctx.arc(204*Math.cos(second),124*Math.sin(second),1.7,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  function drawOrbit() {
    ctx.save();ctx.translate(320,225);ctx.rotate(-23*Math.PI/180);
    ctx.lineWidth=1.4;
    ctx.strokeStyle="rgba(150,180,249,.57)";
    ctx.beginPath();ctx.ellipse(0,0,261,113,0,phase-.50,phase);ctx.stroke();
    const x=261*Math.cos(phase),y=113*Math.sin(phase);
    const glow=ctx.createRadialGradient(x,y,0,x,y,8);
    glow.addColorStop(0,"#e6edfe");glow.addColorStop(.24,"#b6cbfe");glow.addColorStop(1,"rgba(114,155,252,0)");
    ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,8,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  if(progress>.02){
    ctx.save();ctx.translate(321,217);ctx.rotate(beat.roll*.65);
    const radii=[166,207,249];
    radii.forEach((r,i)=>{
      ctx.beginPath();ctx.setLineDash([3+i*2,8+i*3]);ctx.lineWidth=1+i*.23;
      ctx.strokeStyle=i===1?"rgba(125,182,254,.35)":"rgba(151,180,249,.41)";
      const arc=beat.sweep*2.6+i*1.35;
      ctx.ellipse(0,0,r,64+i*26+beat.spread*.72,0,arc,arc+2.3);ctx.stroke();
    });
    ctx.restore();
  }
  const intensity=Math.min(1,progress*5);
  const ribbon=intensity>0?scanOrbit(t,progress):[];
  function drawRibbon(front:boolean) {
    for(let i=1;i<ribbon.length;i++){
      const a=ribbon[i-1]!, b=ribbon[i]!;
      if (((a.depth+b.depth)>=0)!==front) continue;
      ctx.beginPath();ctx.moveTo(...a.point);ctx.lineTo(...b.point);
      ctx.lineWidth=2.2;ctx.strokeStyle="rgba(72,125,253,"+(b.strength*intensity*.26)+")";ctx.stroke();
      ctx.lineWidth=.65;ctx.strokeStyle="rgba(198,222,255,"+(b.strength*intensity*.78)+")";ctx.stroke();
    }
  }
  drawRibbon(false);
  if(Math.sin(phase)<0) drawOrbit();
  if(Math.sin(second)<0) drawPulse();
  for (const face of projectShield(t,lookX,lookY,progress)) {
    ctx.beginPath();
    face.points.forEach(([x,y],i) => { if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y); });
    ctx.closePath();
    if(face.material==="glass" || face.material==="enamel"){
      const enamel=face.material==="enamel";
      const gradient=ctx.createLinearGradient(248,enamel?155:64,370,enamel?270:365);
      gradient.addColorStop(0,enamel?"#e6eeff":"#344369");
      gradient.addColorStop(.44,face.fill);
      gradient.addColorStop(1,enamel?"#4367bc":"#060f25");
      ctx.fillStyle=gradient;
    } else ctx.fillStyle=face.fill;
    ctx.fill();
    ctx.strokeStyle=face.stroke; ctx.lineWidth=.63; ctx.stroke();
  }
  drawRibbon(true);
  if(Math.sin(phase)>=0) drawOrbit();
  if(Math.sin(second)>=0) drawPulse();
}
