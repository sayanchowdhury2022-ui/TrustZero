import { defineConfig } from "vite";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { ocrNotices, ocrVendor } from "./scripts/ocr-assets.mjs";
import { spatialDist } from "./scripts/spatial-paths.mjs";

const pageCsp="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const workerCsp="default-src 'none'; script-src 'wasm-unsafe-eval'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
const headers = {
  "Content-Security-Policy":pageCsp,
  "X-Frame-Options":"DENY","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",
  "Permissions-Policy":"camera=(), microphone=(), geolocation=()", "Cross-Origin-Resource-Policy":"same-origin"
};
const workerPath="/ocr/english.worker.js";
const workerHeaders={...headers,"Content-Security-Policy":workerCsp,"Cache-Control":"no-store","Content-Type":"application/javascript; charset=utf-8"};
function workerPolicy() {
  return {name:"dedicated-ocr-policy",
    configurePreviewServer(server){
      server.middlewares.use(async(req,res,next)=>{
        if(req.url!==workerPath) return next();
        if(req.method!=="GET" && req.method!=="HEAD"){res.writeHead(405);res.end();return;}
        try{
          const source=await readFile(resolve(server.config.root,server.config.build.outDir,workerPath.slice(1)));
          res.writeHead(200,workerHeaders);res.end(req.method==="HEAD"?undefined:source);
        }catch{res.writeHead(404);res.end();}
      });
    }
  };
}
export default defineConfig({
  plugins:[ocrNotices(),workerPolicy()],
  server:{host:"127.0.0.1",hmr:false},preview:{host:"127.0.0.1",headers},
  worker:{format:"iife",plugins:()=>[ocrVendor()],rolldownOptions:{output:{entryFileNames:"ocr/english.worker.js"}}},
  build:{outDir:({"1":".tooling/dist-review1","2":".tooling/dist-review2","spatial":spatialDist,"spatial-r2":spatialDist})[process.env.TRUSTZERO_REVIEW_BUILD]??"dist",modulePreload:{polyfill:false}}
});
