// Local materials share a light source. Each station has its own silhouette.
export type Station = "scanner"|"radar"|"archive"|"privacy"|"recovery";
export const stationFrames={
  scanner:[-60,-36,600,500],privacy:[-60,-36,600,500],
  radar:[0,85,480,240],archive:[8,-5,456,294],recovery:[27,-16,415,360]
} as const;
type Vec=[number,number,number];
type Face={vertices:Vec[];color:string};
const steel="#486181",dark="#293948",silver="#a0b5cd",blue="#406bd0",ice="#a4c7ff",ink="#172433";
const tau=Math.PI*2;
export function projectStation(kind:Station,progress:number,selection:number){
  const faces:Face[]=[];
  const face=(vertices:Vec[],color:string)=>faces.push({vertices,color});
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color=steel){
    const a:Vec=[x-w/2,y,z-d/2],b:Vec=[x+w/2,y,z-d/2],c:Vec=[x+w/2,y,z+d/2],e:Vec=[x-w/2,y,z+d/2];
    const up=(v:Vec):Vec=>[v[0],v[1]+h,v[2]];
    const ring=[a,b,c,e];
    for(let i=0;i<4;i++){const u=ring[i]!,v=ring[(i+1)%4]!;face([u,v,up(v),up(u)],color);}
    face(ring.map(up),color);
  }
  function disc(x:number,y:number,z:number,outer:number,inner:number,color:string,tilt=0,start=0,end=tau,rise=0){
    const steps=Math.max(3,Math.ceil((end-start)*4));
    const point=(a:number,r:number):Vec=>{
      const depth=Math.sin(a)*r,level=rise*(r/outer)**2;
      return [x+Math.cos(a)*r,y+depth*Math.sin(tilt)+level*Math.cos(tilt),z+depth*Math.cos(tilt)-level*Math.sin(tilt)];
    };
    for(let i=0;i<steps;i++){
      const a=start+(end-start)*i/steps,b=start+(end-start)*(i+1)/steps;
      face([point(a,outer),point(b,outer),point(b,inner),point(a,inner)],color);
    }
  }
  if(kind==="scanner"||kind==="privacy"){
    for(const x of [-1.6,1.6]){
      box(x,-.20,0,.15,.19,5.5,dark);
      box(x,-.01,0,.055,.035,5.5,silver);
    }
    for(const z of [-2,-1,0,1,2])box(0,-.25,z,3.45,.10,.18,ink);
    box(0,-.05,0,3.1,.18,2.8,dark);
  }
  if(kind==="scanner"){
    // An open aperture straddles a moving document carriage.
    const z=1.30-progress*2.6;
    for(const x of [-1.52,1.52]){
      box(x,.05,z,.28,1.98,.46,steel);
      box(x,.18,z+.24,.055,1.66,.035,blue);
    }
    box(0,1.88,z,3.32,.29,.46,silver);
    box(0,1.85,z+.245,2.65,.068,.03,ice);
    box(0,.15,.05,2.45,.11,3.05,blue);
    box(0,.27,.05,1.84,.045,2.42,silver);
    for(let i=0;i<5;i++)box(-.12,.32,-.63+i*.28,1.05+(i%2)*.32,.016,.042,steel);
    box(0,.36,z,1.95,.02,.065,ice);
  }else if(kind==="radar"){
    // Plan-position display. Open rings frame a graded sector and a bright leading edge.
    const sweep=-2.6+progress*3.8;
    disc(0,.64,0,2.75,2.69,silver);
    for(const r of [.86,1.65,2.40])disc(0,.66,0,r,r-.035,steel);
    for(let i=0;i<24;i++){
      const a=i*tau/24;
      disc(0,.68,0,2.64,i%3===0?2.38:2.54,silver,0,a,a+.022);
    }
    for(const [i,color] of [dark,steel,blue,ice].entries()){
      const a=sweep-.84+i*.22;
      disc(0,.74,0,2.65,.09,color,0,a,a+(i===3?.065:.22));
    }
    disc(0,.78,0,.16,0,ice);
  }else if(kind==="archive"){
    for(let i=0;i<4;i++){
      const selected=i===selection;
      const x=-1.64+i*1.08;
      const z=.70-i*.46;
      const y=-.42+i*.30+(selected?.28:0)+progress*i*.045;
      box(x,y,z,1.53,1.72,.075,selected?blue:steel);
      box(x-.45,y+1.72,z,.63,.15,.075,selected?ice:silver);
      box(x,y+1.26,z+.047,1.23,.25,.015,selected?ice:silver);
      for(let k=0;k<3;k++)box(x-.12-.09*k,y+.96-k*.20,z+.05,1-.18*k,.054,.015,silver);
    }
  }else if(kind==="privacy"){
    box(0,.14,0,2.6,1.81,.85,dark);
    box(0,.24,.46,2.35,1.57,.10,steel);
    disc(0,1.01,.61,.71,.49,silver,Math.PI/2);
    disc(0,1.01,.66,.48,.06,blue,Math.PI/2);
    for(let i=0;i<3;i++){const a=i*tau/3+progress*.7;disc(0,1.01,.70,.58,.18,ice,Math.PI/2,a,a+.13);}
  }else{
    // An ascending route bends through three waypoints to an open signal beacon.
    const route:Vec[]=[[-2.22,-.45,.84],[-1.18,.04,.52],[-.70,.34,-.55],[.42,.76,.12],[1.30,1.20,-.32]];
    for(let i=1;i<route.length;i++){
      const a=route[i-1]!,b=route[i]!;
      const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
      const offset=(p:Vec,side:number):Vec=>[p[0]-side*.12*dy/len,p[1]+side*.12*dx/len,p[2]];
      face([offset(a,1),offset(b,1),offset(b,-1),offset(a,-1)],i===route.length-1?ice:silver);
    }
    for(const [x,y,z] of route)disc(x,y,z+.06,.22,.09,ice,Math.PI/2);
    box(1.30,1.20,-.32,.12,.59,.12,silver);
    disc(1.30,1.86,-.27,.15,0,ice,Math.PI/2);
    for(const r of [.48,.83])disc(1.30,1.86,-.30,r,r-.11,ice,Math.PI/2,.25,Math.PI-.25);
  }
  const yaw=kind==="archive"?-.28+progress*.26:-.50+progress*.76;
  const pitch=kind==="radar"?.34+progress*.08:kind==="archive"?.24+progress*.07:.40+progress*.14;
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  const camera=(v:Vec):Vec=>{
    const x=v[0]*cy+v[2]*sy,z=-v[0]*sy+v[2]*cy,y=v[1]-.83;
    return [x,y*cp-z*sp,y*sp+z*cp];
  };
  return faces.map(({vertices,color})=>{
    const points=vertices.map(camera),[a,b,c]=points as [Vec,Vec,Vec,...Vec[]];
    const u=b.map((v,i)=>v-a[i]!),v=c.map((n,i)=>n-a[i]!);
    const nx=u[1]!*v[2]!-u[2]!*v[1]!,ny=u[2]!*v[0]!-u[0]!*v[2]!,nz=u[0]!*v[1]!-u[1]!*v[0]!;
    const light=.62+.52*Math.abs((-.46*nx+.80*ny+.38*nz)/(Math.hypot(nx,ny,nz)||1));
    const channel=(offset:number)=>Math.min(255,Math.round(parseInt(color.slice(offset,offset+2),16)*light));
    return {depth:points.reduce((sum,p)=>sum+p[2],0)/points.length,
      fill:`rgb(${channel(1)},${channel(3)},${channel(5)})`,
      path:points.map(([x,y,z],i)=>{const s=650/(8.3-z);return (i?"L":"M")+(240+x*s).toFixed(1)+" "+(160-y*s).toFixed(1);}).join("")+"Z"};
  }).sort((a,b)=>a.depth-b.depth);
}
