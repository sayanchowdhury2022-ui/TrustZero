export const IMAGE_LIMITS = Object.freeze({
  bytes: 5 * 1024 * 1024, dimension: 3072, pixels: 3_000_000,
  ocrDimension: 1800, ocrPixels: 1_300_000, timeout: 60_000
});
type Format = "image/png" | "image/jpeg";
export interface Raster {
  width: number;
  height: number;
  format: Format;
  parts: Uint8Array<ArrayBuffer>[];
  compressed?: Uint8Array<ArrayBuffer>[];
  scanBytes?: number;
}
function reject(): never { throw new Error("unsupported-image"); }
function dimensions(width: number, height: number) {
  if (!width || !height || width > IMAGE_LIMITS.dimension || height > IMAGE_LIMITS.dimension ||
      width * height > IMAGE_LIMITS.pixels) throw new Error("image-size");
}
const crcTable = Uint32Array.from({length:256}, (_,i) => {
  let n=i;
  for(let bit=0;bit<8;bit++) n=n&1 ? 0xedb88320^(n>>>1) : n>>>1;
  return n>>>0;
});
function png(bytes:Uint8Array<ArrayBuffer>, view:DataView):Raster {
  const parts=[bytes.subarray(0,8)], compressed:Uint8Array<ArrayBuffer>[]=[];
  let width=0,height=0,channels=0,color=-1,palette=0,transparency=false,endedData=false;
  let offset=8,chunks=0;
  while(offset+12<=bytes.length && ++chunks<=4096) {
    const size=view.getUint32(offset), data=offset+8, end=data+size;
    if(end+4>bytes.length) reject();
    const type=String.fromCharCode(...bytes.subarray(offset+4,data));
    let crc=0xffffffff;
    for(let i=offset+4;i<end;i++) crc=crcTable[(crc^bytes[i]!)&255]!^(crc>>>8);
    if(((crc^0xffffffff)>>>0)!==view.getUint32(end)) reject();
    if(chunks===1 && type!=="IHDR") reject();
    if(compressed.length && type!=="IDAT") endedData=true;
    let keep=true;
    switch(type) {
      case "IHDR":
        if(chunks!==1 || size!==13) reject();
        width=view.getUint32(data);height=view.getUint32(data+4);dimensions(width,height);
        color=bytes[data+9]!;
        channels=({0:1,2:3,3:1,4:2,6:4} as Record<number,number>)[color]??0;
        if(!channels || bytes[data+8]!==8 || bytes[data+10] || bytes[data+11] || bytes[data+12]) reject();
        break;
      case "PLTE":
        if(palette || compressed.length || !size || size>768 || size%3 || color===0 || color===4) reject();
        palette=size/3;break;
      case "tRNS":
        if(transparency || compressed.length || !(color===0&&size===2 || color===2&&size===6 || color===3&&size>0&&size<=palette)) reject();
        transparency=true;break;
      case "IDAT":
        if(endedData || (color===3&&!palette)) reject();
        compressed.push(bytes.subarray(data,end));break;
      case "IEND":
        if(size || !compressed.length || end+4!==bytes.length) reject();
        parts.push(bytes.subarray(offset,end+4));
        return {width,height,format:"image/png",parts,compressed,scanBytes:(width*channels+1)*height};
      default:
        // Reject animation and unknown critical chunks. Strip ancillary data,
        // including text and colour profiles, before handing bytes to a codec.
        if(["acTL","fcTL","fdAT"].includes(type) || !/^[a-z][a-zA-Z]{3}$/u.test(type)) reject();
        keep=false;
    }
    if(keep) parts.push(bytes.subarray(offset,end+4));
    offset=end+4;
  }
  return reject();
}
function jpeg(bytes:Uint8Array<ArrayBuffer>,view:DataView):Raster {
  const parts=[bytes.subarray(0,2)];
  let width=0,height=0,components=0,offset=2,count=0;
  const ids=new Set<number>();
  while(offset+4<=bytes.length && ++count<=512) {
    const start=offset;
    if(bytes[offset++]!==255) reject();
    while(bytes[offset]===255) offset++;
    const marker=bytes[offset++]!;
    if(offset+2>bytes.length) reject();
    const length=view.getUint16(offset),data=offset+2,end=offset+length;
    if(length<2 || end>bytes.length) reject();
    if(marker===0xc0) {
      if(width || length<11 || bytes[data]!==8) reject();
      height=view.getUint16(data+1);width=view.getUint16(data+3);dimensions(width,height);
      components=bytes[data+5]!;
      if(![1,3].includes(components) || length!==8+3*components) reject();
      for(let i=0;i<components;i++){
        const p=data+6+i*3;
        if(ids.has(bytes[p]!) || ![0x11,0x12,0x21,0x22].includes(bytes[p+1]!) || bytes[p+2]!>3) reject();
        ids.add(bytes[p]!);
      }
    }else if(marker===0xda){
      if(!width || length!==6+2*components || bytes[data]!==components ||
        bytes[end-3]!==0 || bytes[end-2]!==63 || bytes[end-1]!==0) reject();
      const scanIds=new Set<number>();
      for(let i=0;i<components;i++){
        const id=bytes[data+1+i*2]!;
        if(!ids.has(id)||scanIds.has(id)) reject();
        scanIds.add(id);
      }
      // Accept one baseline scan only. No second frame, DNL or trailing payload.
      for(let i=end;i<bytes.length;i++){
        if(bytes[i]!==255) continue;
        while(bytes[i+1]===255) i++;
        const next=bytes[++i];
        if(next===0 || (next!==undefined && next>=0xd0 && next<=0xd7)) continue;
        if(next===0xd9 && i===bytes.length-1 && i>end+1){
          parts.push(bytes.subarray(start));return {width,height,parts,format:"image/jpeg"};
        }
        reject();
      }
      reject();
    }else if((marker>=0xe0&&marker<=0xef)||marker===0xfe){
      // Omit EXIF, embedded thumbnails, ICC, comments and application data.
      offset=end;continue;
    }else if(![0xc4,0xdb,0xdd].includes(marker)) reject();
    parts.push(bytes.subarray(start,end));offset=end;
  }
  return reject();
}
export function inspectImage(bytes:Uint8Array<ArrayBuffer>,mime:string,name:string):Raster {
  if(!bytes.length || bytes.length>IMAGE_LIMITS.bytes) throw new Error("file-size");
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let format:Format;
  if(bytes.length>=8 && view.getUint32(0)===0x89504e47 && view.getUint32(4)===0x0d0a1a0a) format="image/png";
  else if(bytes.length>=4 && view.getUint16(0)===0xffd8) format="image/jpeg";
  else return reject();
  if(mime && mime!==format) reject();
  if(name.includes(".") && !(format==="image/png"?/\.png$/iu:/\.jpe?g$/iu).test(name)) reject();
  return format==="image/png"?png(bytes,view):jpeg(bytes,view);
}
export async function validateScanlines(raster:Raster) {
  if(!raster.compressed || raster.scanBytes===undefined) return;
  const reader=new Blob(raster.compressed).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  let count=0;
  try {
    while(true) {
      const chunk=await reader.read();
      if(chunk.done) break;
      count+=chunk.value.length;
      if(count>raster.scanBytes) {await reader.cancel();reject();}
    }
    if(count!==raster.scanBytes) reject();
  }finally{reader.releaseLock();}
}
export function ocrDimensions(width:number,height:number) {
  const scale=Math.min(1,IMAGE_LIMITS.ocrDimension/Math.max(width,height),Math.sqrt(IMAGE_LIMITS.ocrPixels/(width*height)));
  return {width:Math.max(1,Math.floor(width*scale)),height:Math.max(1,Math.floor(height*scale))};
}
