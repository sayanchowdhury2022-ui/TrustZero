export function trackStation(node:HTMLElement,setPose:(pose:number)=>void){
  const doc=node.ownerDocument,view=doc.defaultView;
  if(!view)return;
  let active=false,frame=0,timer=0,last=0;
  const paint=()=>{
    frame=0;
    if(!active||doc.hidden)return;
    const box=node.getBoundingClientRect();
    const progress=(view.innerHeight-box.top)/(view.innerHeight+box.height);
    setPose(Math.round(Math.max(0,Math.min(1,progress))*90)/90);
    last=view.performance.now();
  };
  const queue=()=>{
    if(!active||doc.hidden||frame||timer)return;
    const delay=42-(view.performance.now()-last);
    if(delay>0)timer=view.setTimeout(()=>{timer=0;frame=view.requestAnimationFrame(paint);},delay);
    else frame=view.requestAnimationFrame(paint);
  };
  const stop=()=>{
    active=false;
    view.removeEventListener("scroll",queue);
    view.removeEventListener("resize",queue);
    view.clearTimeout(timer);view.cancelAnimationFrame(frame);
    timer=0;frame=0;
  };
  let inView=false;
  const sync=()=>{
    if(!inView||doc.hidden){stop();return;}
    if(active)return;
    active=true;
    view.addEventListener("scroll",queue,{passive:true});
    view.addEventListener("resize",queue);
    queue();
  };
  const observer=new view.IntersectionObserver(([entry])=>{
    inView=!!entry?.isIntersecting&&entry.intersectionRatio>0;
    sync();
  },{threshold:[0,Number.EPSILON]});
  observer.observe(node);
  doc.addEventListener("visibilitychange",sync);
  return ()=>{observer.disconnect();doc.removeEventListener("visibilitychange",sync);stop();};
}
