import assert from "node:assert/strict";
import test from "node:test";
import { projectStation, stationFrames } from "../src/art/world.ts";

const stations=["scanner","radar","archive","privacy","recovery"];
test("each station has distinct, reversible geometry within the reserved viewport",()=>{
  const signatures=new Set();
  for(const kind of stations){
    const [left,top,width,height]=stationFrames[kind];
    const poses=new Map();
    for(let step=0;step<=90;step++){
      const faces=projectStation(kind,step/90,0);
      for(const {path,fill} of faces){
        assert.match(fill,/^rgb\(\d+,\d+,\d+\)$/u);
        assert.doesNotMatch(path,/NaN|Infinity/u);
        for(const match of path.matchAll(/[ML]([-\d.]+) ([-\d.]+)/gu)){
          assert.ok(+match[1]>=left&&+match[1]<=left+width&&+match[2]>=top&&+match[2]<=top+height);
        }
      }
      poses.set(step,faces.map(f=>f.path).join(""));
    }
    assert.equal(new Set(poses.values()).size,91);
    for(const step of [90,45,0]){
      assert.equal(projectStation(kind,step/90,0).map(f=>f.path).join(""),poses.get(step));
    }
    signatures.add(poses.get(45));
  }
  assert.equal(signatures.size,stations.length);
});

test("each archive category raises a different file at the same camera position",()=>{
  const shapes=[0,1,2,3].map(category=>projectStation("archive",.35,category).map(f=>f.path).join(""));
  assert.equal(new Set(shapes).size,4);
});
