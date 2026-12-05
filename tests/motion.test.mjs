import test from "node:test";
import assert from "node:assert/strict";
import { projectShield, sceneWidth, sceneHeight } from "../src/art/shield.ts";

test("the 3D camera tilts in both axes without leaving the scene", () => {
  const neutral=projectShield(2);
  assert.notDeepEqual(projectShield(2,1,0),neutral);
  assert.notDeepEqual(projectShield(2,0,1),neutral);
  assert.deepEqual(projectShield(2,90,-90),projectShield(2,1,-1));
  assert.deepEqual(projectShield(2,NaN,Infinity),neutral);
  for(const time of [0,2,7,17]) for(const aim of [-1,0,1]) {
    const facets=projectShield(time,aim,-aim);
    assert.equal(facets.length,neutral.length);
    assert.ok(facets.every(({points})=>points.every(([x,y])=>x>0&&x<sceneWidth&&y>0&&y<sceneHeight)));
    assert.ok(facets.every((face,index)=>index===0||facets[index-1].depth<=face.depth));
  }
});
