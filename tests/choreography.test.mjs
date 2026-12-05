import { test } from "node:test";
import assert from "node:assert/strict";
import { cameraBeat } from "../src/art/choreography.ts";
import { projectShield, sceneHeight, sceneWidth } from "../src/art/shield.ts";

test("scroll frames zoom, separate layers and reassemble; vertices stay visible",()=>{
  assert.deepEqual(cameraBeat(NaN),cameraBeat(0));
  assert.deepEqual(cameraBeat(12),cameraBeat(1));
  assert.ok(cameraBeat(1/3).zoom>1.24);
  assert.ok(cameraBeat(2/3).spread>35);
  assert.equal(cameraBeat(1).spread,0);
  assert.notDeepEqual(projectShield(2,0,0,0),projectShield(2,0,0,1/3));
  for(const t of [0,5,9]) for(let p=0;p<=12;p++){
    const a=projectShield(t,1,-1,p/12);
    assert.ok(a.every(x=>x.points.every(([x,y])=>x>0&&x<sceneWidth&&y>0&&y<sceneHeight)));
  }
});
import {scanOrbit} from "../src/art/shield.ts";
test("scan ribbon advances through simulated depth and remains inside canvas at every beat",()=>{
  for(const p of [0,.25,.5,.75,1]){
    let front=false, back=false;
    for(const t of [0,2,4,6,8,10]){
      const a=scanOrbit(t,p);
      assert.equal(a.length,43);
      for(const {point:[x,y],depth,strength} of a){
        assert.ok(x>=0&&x<=640&&y>=0&&y<=440);
        assert.ok(strength>=0&&strength<=1);
        front||=depth>0;back||=depth<0;
      }
    }
    assert.ok(front&&back);
  }
});
