// Regenerate the packaged still directly from the same 3D mesh as the canvas.
import { writeFileSync } from "node:fs";
import { projectShield } from "../src/art/shield.ts";
const defs=[];
const polygons=projectShield(0).map((face,i)=>{
  let fill=face.fill;
  if(face.material==="glass" || face.material==="enamel"){
    const enamel=face.material==="enamel";
    defs.push(`<linearGradient id="m${i}" gradientUnits="userSpaceOnUse" x1="248" y1="${enamel?155:64}" x2="370" y2="${enamel?270:365}"><stop stop-color="${enamel?"#e6ffe7":"#356758"}"/><stop offset=".44" stop-color="${fill}"/><stop offset="1" stop-color="${enamel?"#46b99e":"#071d24"}"/></linearGradient>`);
    fill=`url(#m${i})`;
  }
  const points=face.points.map(p=>p.map(n=>n.toFixed(2)).join(",")).join(" ");
  return `<polygon points="${points}" fill="${fill}" stroke="${face.stroke}" stroke-width=".63"/>`;
});
writeFileSync(new URL("../public/art/shield-still.svg",import.meta.url),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 440"><defs>'+defs.join("")+'</defs>'+polygons.join("")+'</svg>\n');
