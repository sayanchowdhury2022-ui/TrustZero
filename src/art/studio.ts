import { faces } from "./shield.ts";

// Four independent solids share the outline of the original TrustZero crest.
const materials: Record<string, number[]> = {
  steel:[.23,.25,.30], graphite:[.04,.048,.063], mint:[.12,.32,.91],
  polished:[.48,.52,.60], glass:[.075,.15,.37], badgeEdge:[.27,.43,.85], enamel:[.84,.9,1]
};
const vertex = `
attribute vec3 position, normal, pigment;
attribute float layer;
uniform vec4 camera;
uniform vec2 framing;
varying vec3 color, N, V, P;
vec3 rotate(vec3 p) {
  float a=camera.x,b=camera.y;
  vec3 q=vec3(cos(a)*p.x+sin(a)*p.z,p.y,-sin(a)*p.x+cos(a)*p.z);
  return vec3(q.x,cos(b)*q.y-sin(b)*q.z,sin(b)*q.y+cos(b)*q.z);
}
void main(){
  vec3 p=position;
  p.z+=camera.w*layer;
  vec3 eye=rotate(p);
  eye.z-=camera.z;
  eye.x+=framing.y;
  float w=-eye.z;
  gl_Position=vec4(eye.x*2.9/framing.x,eye.y*2.9,1.04*w-0.408,w);
  P=eye; N=rotate(normal); V=-eye; color=pigment;
}`;
const fragment = `
precision mediump float;
varying vec3 color,N,V,P;
void main(){
  vec3 n=normalize(N),v=normalize(V);
  if(dot(n,v)<0.)n=-n;
  vec3 l=normalize(vec3(-.55,.8,.65));
  float key=max(dot(n,l),0.);
  float rim=pow(1.-max(dot(n,v),0.),2.);
  float strip=pow(max(dot(n,normalize(l+v)),0.),18.);
  float edge=pow(max(dot(n,normalize(vec3(.92,-.18,.24))),0.),4.);
  vec3 lit=color*(.53+.65*key)+vec3(.48,.54,.67)*strip+mix(vec3(.16,.18,.22),vec3(.10,.23,.53),smoothstep(.09,.3,color.b-color.r))*(edge+rim);
  // Reflections of two broad studio panels travel over the lens and rim.
  vec3 r=reflect(-v,n);
  float lens=smoothstep(.19,.34,color.b-color.r);
  float keyOffset=r.x+.34*r.y+.28, fillOffset=r.x-.36*r.y-.5;
  float satin=exp(-5.*keyOffset*keyOffset)*smoothstep(-.9,.65,r.y);
  float softbox=exp(-9.*fillOffset*fillOffset)*smoothstep(-.75,.4,-r.y);
  float falloff=clamp(.73+.16*P.y-.085*P.x,.48,1.1);
  lit=lit*falloff+vec3(.23,.31,.51)*satin*(.65+.42*lens)
      +vec3(.14,.23,.45)*softbox;
  gl_FragColor=vec4(lit,1.);
}`;

function geometry(){
  const data:number[]=[];
  for(const [index,face] of faces.entries()){
    const points=face.vertices.map(([x,y,z])=>[x/100,-y/100,z/100] as const);
    const [a,b,c]=points;
    if(!a||!b||!c)continue;
    const u=b.map((v,i)=>v-a[i]!),v=c.map((n,i)=>n-a[i]!);
    const normal=[u[1]!*v[2]!-u[2]!*v[1]!,u[2]!*v[0]!-u[0]!*v[2]!,u[0]!*v[1]!-u[1]!*v[0]!];
    const layer=index<18*5?-1.35:index<18*12?-.35:face.material==="enamel"||face.material==="badgeEdge"?1.45:.55;
    for(let i=1;i<points.length-1;i++)for(const p of [a,points[i]!,points[i+1]!]){
      data.push(...p,...normal,...materials[face.material]!,layer);
    }
  }
  return new Float32Array(data);
}
function smooth(v:number){const x=Math.max(0,Math.min(1,v));return x*x*(3-2*x);}
export function studio(canvas:HTMLCanvasElement){
  const gl=canvas.getContext("webgl",{alpha:true,antialias:true,powerPreference:"low-power",preserveDrawingBuffer:false});
  if(!gl)return null;
  const program=gl.createProgram(),buffer=gl.createBuffer();
  if(!program||!buffer){gl.deleteProgram(program);gl.deleteBuffer(buffer);return null;}
  const dispose=()=>{gl.deleteBuffer(buffer);gl.deleteProgram(program);};
  for(const [type,text] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
    const shader=gl.createShader(type);
    if(!shader){dispose();return null;}
    gl.shaderSource(shader,text);gl.compileShader(shader);
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){dispose();return null;}
  gl.useProgram(program);
  const data=geometry();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  for(const [i,name] of ["position","normal","pigment","layer"].entries()){
    const attr=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,i===3?1:3,gl.FLOAT,false,40,i*12);
  }
  const camera=gl.getUniformLocation(program,"camera"),framing=gl.getUniformLocation(program,"framing");
  gl.enable(gl.DEPTH_TEST);
  function draw(progress:number){
    if(!gl)return;
    const inspect=smooth(progress/.44),verify=smooth((progress-.44)/.56);
    const ratio=Math.min(1.5,devicePixelRatio||1,1024/Math.max(1,canvas.clientWidth));
    const width=Math.max(1,Math.round(canvas.clientWidth*ratio)),height=Math.max(1,Math.round(canvas.clientHeight*ratio));
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    gl.viewport(0,0,width,height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(camera,-.35+1.45*inspect-1.78*verify,.12-.35*inspect+.48*verify,
      6.65-1.25*inspect+2.55*verify,.84*inspect*(1-verify));
    gl.uniform2f(framing,width/height,-2.42*verify);
    gl.drawArrays(gl.TRIANGLES,0,data.length/10);
  }
  return {draw,dispose};
}
