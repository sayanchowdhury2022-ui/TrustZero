import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const core = new URL("../node_modules/tesseract.js-core/",import.meta.url);
const model = new URL("../node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",import.meta.url);
const hashes = {
  glue:"48a3ee8e00924cb8c7f0cc0d099b1318fea120af56b3ee8fb3a70dd2311806c2",
  wasm:"220e2e87551edccb85519796a170469f8ab2a8055216789e3b8b1ada18b7bc2b",
  english:"45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91",
  expanded:"5dc5d8d640a212c9d6184921ba103b186f50e0fed9ee716c53e6b312b400d747",
  license:"c6596eb7be8581c18be736c846fb9173b69eccf6ef94c5135893ec56bd92ba08"
};
function verified(url, expected) {
  const bytes=readFileSync(url);
  if(hash("sha256",bytes)!==expected) throw new Error("Pinned OCR asset differs: "+url.pathname.split("/").at(-1));
  return bytes;
}
export function cappedWasm() {
  const bytes=verified(new URL("tesseract-core-lstm.wasm",core),hashes.wasm);
  // Memory section of this exact SHA-pinned module: count 1, limits 1,
  // initial 256 pages, maximum 32768 pages. Preserve section length with
  // padded unsigned LEB128 and lower only the maximum to 2048 (128 MiB).
  const memory=Buffer.from([5,7,1,1,128,2,128,128,2]);
  if(!bytes.subarray(5160,5169).equals(memory)) throw new Error("Unexpected Wasm memory declaration");
  bytes.set([128,144,0],5166);
  if(!WebAssembly.validate(bytes)) throw new Error("Invalid memory-limited OCR module");
  return bytes;
}
export function ocrVendor() {
  return {
    name:"pinned-local-ocr",
    resolveId(id){if(id==="virtual:trustzero-ocr") return "\0trustzero-ocr";},
    load(id){
      if(id!=="\0trustzero-ocr") return;
      const data=verified(model,hashes.english);
      const expanded=gunzipSync(data,{maxOutputLength:5_199_098});
      if(hash("sha256",expanded)!==hashes.expanded) throw new Error("Unexpected English language data");
      return `export const TesseractCore=trustZeroCoreFactory;export const coreBinary="${cappedWasm().toString("base64")}";export const englishGzip="${data.toString("base64")}";`;
    },
    renderChunk(code){
      const glue=verified(new URL("tesseract-core-lstm.js",core),hashes.glue).toString("utf8");
      return {code:"/* Tesseract.js Core 6.1.2, Apache-2.0. See /ocr/NOTICE.txt. */\nconst trustZeroCoreFactory=(()=>{\n"+glue+"\nreturn TesseractCore;})();\n"+code,map:null};
    }
  };
}
export function ocrNotices() {
  return {name:"ocr-licence-notices",generateBundle(){
    const notice="TrustZero local English OCR\nTesseract.js Core 6.1.2 (Apache-2.0), naptha/tesseract.js-core. The Wasm maximum memory is reduced to 128 MiB.\nEnglish 4.0.0_best_int, @tesseract.js-data/eng 1.0.0 (npm wrapper MIT), naptha/tessdata; model derived from Tesseract tessdata_best (Apache-2.0).\nSee docs/OCR.md for revisions and checksums.\n\n";
    this.emitFile({type:"asset",fileName:"ocr/NOTICE.txt",source:notice+verified(new URL("LICENSE",core),hashes.license).toString("utf8")});
  }};
}
