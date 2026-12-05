// Playwright init script, installed before navigation in the desktop R2 context only.
// Follow work originating from the scanner's IntersectionObserver through its
// scroll/resize listeners, timer and RAF. Count geometry reads and SVG writes
// independently, including any performed outside that callback chain.
export function observeScannerWork() {
  const work={events:0,timersQueued:0,timersRun:0,framesQueued:0,framesRun:0,reads:0,paths:0};
  window.scannerWork=work;
  window.scannerPoseSteps=[];
  let inside=false;
  function scoped(fn,receiver,args){
    const previous=inside;
    inside=true;
    try{return fn.apply(receiver,args);}finally{inside=previous;}
  }
  const IO=window.IntersectionObserver;
  window.IntersectionObserver=class extends IO {
    constructor(callback,options){
      super((entries,observer)=>entries.some(entry=>entry.target.matches(".station-scanner"))
        ? scoped(callback,observer,[entries,observer]) : callback(entries,observer),options);
    }
  };
  const add=window.addEventListener,remove=window.removeEventListener;
  const listeners=new WeakMap();
  window.addEventListener=function(type,listener,options){
    if(inside&&(type==="scroll"||type==="resize")){
      if(!listeners.has(listener))listeners.set(listener,function(...args){
        work.events++;
        return scoped(listener,this,args);
      });
      return add.call(this,type,listeners.get(listener),options);
    }
    return add.call(this,type,listener,options);
  };
  window.removeEventListener=function(type,listener,options){
    return remove.call(this,type,listeners.get(listener)??listener,options);
  };
  for(const [method,queued,ran] of [
    ["requestAnimationFrame","framesQueued","framesRun"],["setTimeout","timersQueued","timersRun"]
  ]){
    const original=window[method];
    window[method]=function(callback,...args){
      if(!inside)return original.call(this,callback,...args);
      work[queued]++;
      return original.call(this,function(...values){
        work[ran]++;
        return scoped(callback,this,values);
      },...args);
    };
  }
  const bounds=Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect=function(){
    if(this.classList.contains("station-scanner"))work.reads++;
    return bounds.call(this);
  };
  const set=Element.prototype.setAttribute;
  Element.prototype.setAttribute=function(key,value){
    if(key==="data-pose"&&this.classList.contains("station-scanner"))window.scannerPoseSteps.push(Number(value));
    if(key==="d"&&this.closest(".station-scanner"))work.paths++;
    return set.call(this,key,value);
  };
}
