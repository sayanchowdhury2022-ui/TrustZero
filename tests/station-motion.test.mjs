import assert from "node:assert/strict";
import test from "node:test";
import { trackStation } from "../src/art/station-motion.ts";

test("station scheduler cancels queued work at the edge and resumes the same projection",()=>{
  const view=new EventTarget(),doc=new EventTarget();
  let onIntersection,observed,now=100,id=0,reads=0,top=-150;
  const frames=new Map(),timers=new Map(),poses=[];
  Object.assign(view,{
    innerHeight:900,performance:{now:()=>now},
    requestAnimationFrame(fn){frames.set(++id,fn);return id;},
    cancelAnimationFrame(key){frames.delete(key);},
    setTimeout(fn){timers.set(++id,fn);return id;},
    clearTimeout(key){timers.delete(key);},
    IntersectionObserver:class {
      constructor(callback){onIntersection=callback;}
      observe(node){observed=node;}
      disconnect(){observed=null;}
    }
  });
  Object.assign(doc,{defaultView:view,hidden:false});
  const node={ownerDocument:doc,getBoundingClientRect(){reads++;return {top,height:200};}};
  const stop=trackStation(node,p=>poses.push(p));
  assert.equal(observed,node);
  const intersect=ratio=>onIntersection([{isIntersecting:ratio>=0,intersectionRatio:Math.max(0,ratio)}]);
  const scroll=()=>view.dispatchEvent(new Event("scroll"));
  const run=jobs=>{
    const entries=[...jobs.values()];
    jobs.clear();
    assert.equal(entries.length,1,"exactly one pending callback");
    entries[0]();
  };
  intersect(.25);run(frames);
  const initial=poses[0];
  scroll();scroll();assert.equal(timers.size,1);
  intersect(0); // A touching edge can still report isIntersecting=true.
  assert.equal(timers.size,0);
  top=-280;
  intersect(-1);
  const scheduled=id;
  for(let i=0;i<8;i++){now+=50;scroll();view.dispatchEvent(new Event("resize"));}
  assert.equal(id,scheduled);assert.equal(reads,1);
  top=-170;intersect(.15);run(frames);
  assert.ok(poses[1]>initial&&poses[1]-initial<=20/1100+1/90);
  top=-150;scroll();run(timers);run(frames);
  assert.equal(poses[2],initial);
  now+=60;scroll();assert.equal(frames.size,1);
  doc.hidden=true;doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(frames.size,0);scroll();assert.equal(timers.size,0);
  doc.hidden=false;doc.dispatchEvent(new Event("visibilitychange"));run(frames);
  scroll();stop();
  assert.equal(observed,null);assert.equal(timers.size,0);
  scroll();assert.equal(frames.size+timers.size,0);
});
