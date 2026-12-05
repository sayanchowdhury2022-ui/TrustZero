export type CameraBeat={yaw:number;pitch:number;roll:number;zoom:number;lift:number;spread:number;sweep:number};
const frames: readonly CameraBeat[]=[
  {yaw:0,pitch:0,roll:0,zoom:1,lift:0,spread:0,sweep:0},
  {yaw:.74,pitch:-.19,roll:-.28,zoom:1.27,lift:12,spread:14,sweep:.34},
  {yaw:-.31,pitch:.23,roll:.18,zoom:.84,lift:-4,spread:41,sweep:.79},
  {yaw:.48,pitch:0,roll:-.14,zoom:1.08,lift:-12,spread:0,sweep:1}
];
export function cameraBeat(progress:number):CameraBeat{
  const v=(Number.isFinite(progress)?Math.max(0,Math.min(1,progress)):0)*3;
  const i=Math.min(2,Math.floor(v));
  const fraction=v-i,k=fraction*fraction*(3-2*fraction);
  const a=frames[i]!, b=frames[i+1]!;
  const lerp=(x:number,y:number)=>x+(y-x)*k;
  return {yaw:lerp(a.yaw,b.yaw),pitch:lerp(a.pitch,b.pitch),roll:lerp(a.roll,b.roll),zoom:lerp(a.zoom,b.zoom),lift:lerp(a.lift,b.lift),spread:lerp(a.spread,b.spread),sweep:lerp(a.sweep,b.sweep)};
}
