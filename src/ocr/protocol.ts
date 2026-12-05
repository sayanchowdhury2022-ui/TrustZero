export type Stage = "validating" | "decoding" | "recognising";
export type OcrReply =
  | {type:"stage"; stage:Stage}
  | {type:"done"; text:string; confidence:number}
  | {type:"error"; code:"unsupported-image"|"image-size"|"file-size"|"unavailable"|"text-limit"};
export function isOcrReply(value:unknown):value is OcrReply {
  if(!value || typeof value!=="object" || !("type" in value)) return false;
  if(value.type==="stage") return "stage" in value && ["validating","decoding","recognising"].includes(String(value.stage));
  if(value.type==="done") return "text" in value && typeof value.text==="string" && value.text.length<=20_000 &&
    "confidence" in value && typeof value.confidence==="number" && Number.isFinite(value.confidence) && value.confidence>=0 && value.confidence<=100;
  return value.type==="error" && "code" in value && ["unsupported-image","image-size","file-size","unavailable","text-limit"].includes(String(value.code));
}
