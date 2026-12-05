import test from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import { inspectImage, validateScanlines, ocrDimensions, IMAGE_LIMITS } from "../src/ocr/images.ts";
import { isOcrReply } from "../src/ocr/protocol.ts";
import { cappedWasm } from "../scripts/ocr-assets.mjs";

function chunk(type, body=Buffer.alloc(0)) {
  const out=Buffer.alloc(body.length+12);out.writeUInt32BE(body.length);out.write(type,4);body.copy(out,8);
  let crc=0xffffffff;
  for(const byte of out.subarray(4,-4)){
    crc^=byte;
    for(let bit=0;bit<8;bit++)crc=crc&1?0xedb88320^(crc>>>1):crc>>>1;
  }
  out.writeUInt32BE((crc^0xffffffff)>>>0,out.length-4);
  return out;
}
function png({width=2,height=1,scan=Buffer.alloc(3),extra=[],depth=8}={}) {
  const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=depth;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",header),...extra,chunk("IDAT",deflateSync(scan)),chunk("IEND")]);
}
const inspect=(bytes,type="image/png",name="synthetic.png")=>inspectImage(new Uint8Array(bytes),type,name);

test("PNG validates exact scanline budget, strips ancillary metadata and requires CRCs",async()=>{
  const image=inspect(png({extra:[chunk("tEXt",Buffer.from("fabricated metadata"))]}));
  assert.deepEqual([image.width,image.height,image.format],[2,1,"image/png"]);
  assert.equal(Buffer.concat(image.parts).includes("fabricated metadata"),false);
  await validateScanlines(image);
  const bad=png();bad[bad.length-1]^=1;
  assert.throws(()=>inspect(bad),/unsupported-image/u);
});
test("PNG rejects wrong type, extension, animation, unsupported depth and trailing bytes",()=>{
  for(const value of [png({extra:[chunk("acTL")]}),png({depth:16}),Buffer.concat([png(),Buffer.from([0])]),Buffer.from("synthetic text")]){
    assert.throws(()=>inspect(value),/unsupported-image/u);
  }
  assert.throws(()=>inspect(png(),"image/jpeg","sample.jpg"),/unsupported-image/u);
  assert.throws(()=>inspect(png(),"image/png","sample.txt"),/unsupported-image/u);
  assert.ok(inspect(png(),"","sample.PNG"));
});
test("rejects malformed structural lengths and truncated inputs before decoding",()=>{
  const image=png();image.writeUInt32BE(0xffffffff,8);
  assert.throws(()=>inspect(image),/unsupported-image/u);
  const short=Buffer.from([255,216,255,192,0,17,8]);
  assert.throws(()=>inspect(short,"image/jpeg","sample.jpg"),/unsupported-image/u);
});
test("bounded synthetic PNG scanline length mismatches are rejected",async()=>{
  for(const scan of [Buffer.alloc(2),Buffer.alloc(4)]){
    await assert.rejects(validateScanlines(inspect(png({scan}))),/unsupported-image/u);
  }
});
test("file and dimension ceilings apply to PNG and JPEG before native decoding",()=>{
  assert.throws(()=>inspect(new Uint8Array(IMAGE_LIMITS.bytes+1)),/file-size/u);
  assert.throws(()=>inspect(new Uint8Array()),/file-size/u);
  for(const dims of [{width:0},{width:3073},{width:2000,height:2000}]){
    assert.throws(()=>inspect(png(dims)),/image-size/u);
  }
  const hugeHeader=Buffer.from([255,216,255,192,0,11,8,0,1,16,0,1,1,17,0]);
  assert.throws(()=>inspect(hugeHeader,"image/jpeg","sample.jpg"),/image-size/u);
});
test("JPEG rejects progressive frames, unsupported signature and missing scan",()=>{
  for(const bytes of [[255,216,255,194,0,2],[255,216,255,217],[0,0,0,0]]){
    assert.throws(()=>inspect(bytes,"image/jpeg","sample.jpeg"),/unsupported-image/u);
  }
});
test("OCR downscaling retains aspect and caps the working raster",()=>{
  assert.deepEqual(ocrDimensions(120,100),{width:120,height:100});
  for(const [w,h] of [[3000,1000],[1000,3000],[1800,1600]]){
    const resized=ocrDimensions(w,h);
    assert.ok(Math.max(resized.width,resized.height)<=IMAGE_LIMITS.ocrDimension);
    assert.ok(resized.width*resized.height<=IMAGE_LIMITS.ocrPixels);
    assert.ok(Math.abs(resized.width/resized.height-w/h)<0.01);
  }
});
test("worker response schema rejects unknown or oversized data and invalid confidence",()=>{
  assert.ok(isOcrReply({type:"done",text:"sample",confidence:74}));
  for(const value of [null,{}, {type:"stage",stage:"made-up"}, {type:"done",text:"a".repeat(20001),confidence:1},{type:"done",text:"x",confidence:NaN},{type:"done",text:"x",confidence:101}])assert.equal(isOcrReply(value),false);
});
test("verified Wasm defines 16 MiB initial and 128 MiB maximum linear memory",()=>{
  const bytes=cappedWasm();
  assert.deepEqual([...bytes.subarray(5160,5169)],[5,7,1,1,128,2,128,144,0]);
  assert.ok(WebAssembly.validate(bytes));
  assert.equal(createHash("sha256").update(bytes).digest("hex").length,64);
});
