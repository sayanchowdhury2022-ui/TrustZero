import http from "node:http";
import { createReadStream, readdirSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const pageCsp="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const workerCsp="default-src 'none'; script-src 'wasm-unsafe-eval'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
const worker="/ocr/english.worker.js";
const fixed={
  "/index.html":"text/html; charset=utf-8", "/art/evidence-weave.svg":"image/svg+xml",
  "/art/mark.svg":"image/svg+xml", "/art/orbits.svg":"image/svg+xml",
  "/art/shield-still.svg":"image/svg+xml", [worker]:"text/javascript; charset=utf-8",
  "/ocr/NOTICE.txt":"text/plain; charset=utf-8"
};
const assetName=/^index-[A-Za-z0-9_-]+\.(css|js)$/u;

export function createPortableServer(site = new URL("./site/",import.meta.url)) {
  const allowed=new Map();
  const add=(path,type)=>{
    const file=fileURLToPath(new URL("."+path,site));
    const stat=statSync(file);
    if(!stat.isFile()) throw new Error("Expected regular preview asset");
    allowed.set(path,{file,type,length:stat.size});
  };
  for(const [path,type] of Object.entries(fixed)) add(path,type);
  const buildAssets=readdirSync(new URL("assets/",site)).filter(name=>assetName.test(name));
  for(const extension of [".js",".css"]) {
    const names=buildAssets.filter(name=>name.endsWith(extension));
    if(names.length!==1) throw new Error("Expected exactly one bundled "+extension+" asset");
    add("/assets/"+names[0],extension===".css"?"text/css; charset=utf-8":"text/javascript; charset=utf-8");
  }
  return http.createServer((req,res)=>{
    const endpoint=res.socket?.localPort;
    const validHost=new Set(["127.0.0.1:"+endpoint,"localhost:"+endpoint]);
    if(!validHost.has(req.headers.host)){res.writeHead(421);res.end();return;}
    if(req.method!=="GET"&&req.method!=="HEAD"){res.writeHead(405,{Allow:"GET, HEAD"});res.end();return;}
    const path=req.url==="/"?"/index.html":req.url;
    const entry=allowed.get(path);
    if(!entry){res.writeHead(404);res.end();return;}
    res.writeHead(200,{
      "Content-Type":entry.type, "Content-Length":entry.length,"Cache-Control":"no-store",
      "Content-Security-Policy":path===worker?workerCsp:pageCsp,
      "X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer",
      "Permissions-Policy":"camera=(), microphone=(), geolocation=()",
      "Cross-Origin-Resource-Policy":"same-origin","X-Robots-Tag":"noindex, nofollow"
    });
    if(req.method==="HEAD"){res.end();return;}
    const stream=createReadStream(entry.file);
    stream.on("error",()=>res.destroy());
    res.on("close",()=>stream.destroy());
    stream.pipe(res);
  });
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const port=Number(process.argv[2]??4228);
  if(!Number.isInteger(port)||port<1024||port>65535) throw new Error("Supply a TCP port 1024–65535.");
  createPortableServer().listen(port,"127.0.0.1",()=>console.log("TrustZero · http://127.0.0.1:"+port+"/"));
}
