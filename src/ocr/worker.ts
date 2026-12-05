import { coreBinary, englishGzip, TesseractCore } from "virtual:trustzero-ocr";
import { IMAGE_LIMITS, inspectImage, validateScanlines, ocrDimensions } from "./images.ts";
import type { OcrReply, Stage } from "./protocol.ts";

const scope=self as unknown as {onmessage:((e:MessageEvent<unknown>)=>void)|null;postMessage(value:OcrReply):void};
function stage(value:Stage){scope.postMessage({type:"stage",stage:value});}
function binary(base64:string) {
  const decoded=atob(base64), bytes=new Uint8Array(decoded.length);
  for(let i=0;i<decoded.length;i++) bytes[i]=decoded.charCodeAt(i);
  return bytes;
}
async function pixels(file:File) {
  if(!file.size || file.size>IMAGE_LIMITS.bytes) throw new Error("file-size");
  const raster=inspectImage(new Uint8Array(await file.arrayBuffer()),file.type,file.name);
  await validateScanlines(raster);
  stage("decoding");
  const bitmap=await createImageBitmap(new Blob(raster.parts,{type:raster.format}));
  const size=ocrDimensions(raster.width,raster.height);
  const canvas=new OffscreenCanvas(size.width,size.height);
  try {
    if(bitmap.width!==raster.width || bitmap.height!==raster.height) throw new Error("unsupported-image");
    const ctx=canvas.getContext("2d",{alpha:false});
    if(!ctx) throw new Error("unavailable");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,size.width,size.height);
    ctx.drawImage(bitmap,0,0,size.width,size.height);
    const rgba=ctx.getImageData(0,0,size.width,size.height).data;
    const gray=new Uint8Array(size.width*size.height);
    for(let i=0;i<gray.length;i++) gray[i]=(77*rgba[4*i]!+150*rgba[4*i+1]!+29*rgba[4*i+2]!)>>>8;
    return {...size,gray};
  }finally{bitmap.close();canvas.width=1;canvas.height=1;}
}
async function run(file:File) {
  stage("validating");
  const frame=await pixels(file);
  stage("recognising");
  const core=await TesseractCore({wasmBinary:binary(coreBinary),print:()=>{},printErr:()=>{}});
  const stream=new Blob([binary(englishGzip)]).stream().pipeThrough(new DecompressionStream("gzip"));
  const english=new Uint8Array(await new Response(stream).arrayBuffer());
  core.FS.writeFile("/eng.traineddata",english);
  const api=new core.TessBaseAPI();
  let pointer=0;
  try{
    if(api.Init("/","eng",1)!==0) throw new Error("unavailable");
    core.FS.unlink("/eng.traineddata");
    pointer=core._malloc(frame.gray.length);
    if(!pointer) throw new Error("unavailable");
    core.HEAPU8.set(frame.gray,pointer);
    api.SetImage(pointer,frame.width,frame.height,1,frame.width);
    api.SetSourceResolution(200);
    api.SetPageSegMode(6);
    if(api.Recognize(0)!==0) throw new Error("unavailable");
    const text=api.GetUTF8Text().trim();
    if(text.length>20_000) throw new Error("text-limit");
    scope.postMessage({type:"done",text,confidence:Math.max(0,Math.min(100,api.MeanTextConf()))});
  }finally{api.End();core.destroy(api);if(pointer)core._free(pointer);}
}
scope.onmessage=async e=>{
  // A new dedicated worker serves one file. Parent termination releases all
  // memory, including native decode and synchronous recognition on cancellation.
  scope.onmessage=null;
  try{
    if(!(e.data instanceof File)) throw new Error("unsupported-image");
    await run(e.data);
  }catch(error){
    const message=error instanceof Error?error.message:"";
    const code=message==="file-size"||message==="image-size"||message==="unsupported-image"||message==="text-limit"?message:"unavailable";
    scope.postMessage({type:"error",code});
  }
};
