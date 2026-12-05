import { useEffect, useRef, useState } from "react";
import { IMAGE_LIMITS } from "../ocr/images.ts";
import { isOcrReply } from "../ocr/protocol.ts";
import type { Stage } from "../ocr/protocol.ts";
import { LIMITS } from "../engine/index.ts";
import { Icon } from "./Icons.tsx";

const progress:Record<Stage,string>={
  validating:"Checking image format and size…",decoding:"Preparing the image…",recognising:"Reading English text on this device…"
};
const errors={
  "unsupported-image":"This image could not be validated. Use a static 8-bit PNG or baseline JPEG, or type the text below.",
  "image-size":"The image exceeds 3 megapixels or 3,072 pixels on one side. Crop it locally or enter the text below.",
  "file-size":"Choose a nonempty image of 5 MiB or less.",
  "unavailable":"Local extraction could not finish on this device. You can type or paste the text below.",
  "text-limit":"The extracted text exceeds 20,000 characters. Crop the screenshot to a smaller section and try again."
};
interface Props {
  invalidate:()=>void;
  analyse:(text:string)=>void;
  clear:()=>void;
}
export function Screenshot({invalidate,analyse,clear}:Props) {
  const worker=useRef<Worker|null>(null);
  const timer=useRef<number|undefined>(undefined);
  const [text,setText]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  function stop(){
    const active=worker.current;
    worker.current=null;
    if(active){active.onmessage=null;active.onerror=null;active.onmessageerror=null;active.terminate();}
    window.clearTimeout(timer.current);timer.current=undefined;
  }
  useEffect(()=>{
    window.addEventListener("pagehide",stop);
    return ()=>{window.removeEventListener("pagehide",stop);stop();};
  },[]);
  function fail(message:string){stop();setBusy(false);setError(message);setStatus("");}
  function start(file:File){
    stop();invalidate();setText("");setStatus("");setError("");setBusy(false);
    if(!file.size||file.size>IMAGE_LIMITS.bytes){setError(errors["file-size"]);return;}
    setStatus("Starting the local English reader…");setBusy(true);
    try {
      const active=new Worker(new URL("../ocr/worker.ts",import.meta.url));
      worker.current=active;
      timer.current=window.setTimeout(()=>{if(worker.current===active) fail("Reading stopped after 60 seconds. Crop the image or enter its text below.");},IMAGE_LIMITS.timeout);
      active.onerror=e=>{e.preventDefault();if(worker.current===active) fail(errors.unavailable);};
      active.onmessageerror=()=>{if(worker.current===active) fail(errors.unavailable);};
      active.onmessage=(event:MessageEvent<unknown>)=>{
        if(worker.current!==active) return;
        const reply=event.data;
        if(!isOcrReply(reply)){fail(errors.unavailable);return;}
        if(reply.type==="stage"){setStatus(progress[reply.stage]);return;}
        if(reply.type==="error"){fail(errors[reply.code]);return;}
        stop();setBusy(false);setText(reply.text);
        setStatus(!reply.text?"No readable text found. Type or paste it below.":reply.confidence<70?
          "Some text was difficult to read. Check each line against your screenshot.":"Text extracted. Review and correct it before analysis.");
      };
      active.postMessage(file);
    }catch{fail(errors.unavailable);}
  }
  return <div className="screenshot">
    <p className="eyebrow"><Icon name="image" size={15}/>English text recognition</p>
    <h3>Read a screenshot.</h3><p id="ocr-guidance">Choose a static PNG or baseline JPEG to extract its text on this device. You can also enter the text yourself.</p>
    <label className="image-picker"><Icon name="image" size={20}/><span>Choose an image</span><input type="file" accept="image/png,image/jpeg" aria-label="Choose a screenshot" aria-describedby="ocr-guidance ocr-limits" onChange={event=>{
      const file=event.currentTarget.files?.[0];event.currentTarget.value="";if(file) start(file);
    }}/></label>
    <p id="ocr-limits">5 MiB maximum · 3 megapixels · 3,072 px per side</p>
    <div role="status" className="ocr-status">{status}</div>
    {busy&&<button type="button" className="quiet-button" onClick={()=>{stop();setBusy(false);setStatus("Extraction cancelled. You can enter text below.");}}>Cancel extraction</button>}
    {error&&<p role="alert" className="error">{error}</p>}
    <label className="header-label" htmlFor="reviewed-text">Review or enter screenshot text</label>
    <textarea id="reviewed-text" spellCheck={false} autoComplete="off" disabled={busy} maxLength={LIMITS.message}
      placeholder="Extracted text appears here, or type it manually…" value={text}
      onChange={e=>{setText(e.target.value);invalidate();setError("");setStatus("");}}
      onPaste={e=>{const field=e.currentTarget;if(text.length-field.selectionEnd+field.selectionStart+e.clipboardData.getData("text/plain").length>LIMITS.message){
        e.preventDefault();setError("Shorten the pasted text to 20,000 characters.");invalidate();
      }}}/>
    <div className="field-meta"><span><Icon name="lock" size={13}/> Stays on this device</span><span>{text.length.toLocaleString("en-US")} / 20,000</span></div>
    <div className="form-actions"><button className="primary" type="button" disabled={busy||!text.trim()} onClick={()=>analyse(text)}><Icon name="scan" size={17}/>Analyse reviewed text</button>
      <button className="text-action" type="button" onClick={()=>{stop();clear();}}><Icon name="reset" size={14}/>Clear session</button></div>
  </div>;
}
