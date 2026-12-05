declare module "virtual:trustzero-ocr" {
  interface TessApi {
    Init(path:string,language:string,engine:number):number;
    SetImage(pointer:number,width:number,height:number,channels:number,stride:number):void;
    SetPageSegMode(mode:number):void;
    SetSourceResolution(ppi:number):void;
    Recognize(monitor:number):number;
    GetUTF8Text():string;
    MeanTextConf():number;
    End():void;
  }
  interface TessModule {
    FS:{writeFile(path:string,bytes:Uint8Array):void;unlink(path:string):void};
    HEAPU8:Uint8Array;
    _malloc(size:number):number;
    _free(pointer:number):void;
    TessBaseAPI:new()=>TessApi;
    destroy(api:TessApi):void;
  }
  export const coreBinary:string;
  export const englishGzip:string;
  export function TesseractCore(options:{wasmBinary:Uint8Array; print:()=>void;printErr:()=>void}):Promise<TessModule>;
}
