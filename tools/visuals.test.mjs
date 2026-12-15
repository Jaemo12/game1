import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { MAPS } from '../public/map.js';
import { spans, overhead } from '../public/overhead.js';
import { makeSurfaceLight } from '../public/surface-light.js';
import { FINISHES } from '../public/finishes.js';

test('the reflective finishes have distinct ids and valid palette entries', () => {
  assert.equal(new Set(FINISHES.map(s=>s.id)).size, FINISHES.length);
  for (const s of FINISHES) {
    assert.ok([1,2,3].includes(s.pattern));
    for (const rgb of [s.panel,s.edge,s.c]) assert.ok(Number.isInteger(rgb) && rgb>=0 && rgb<=0xffffff);
  }
});
for (const map of MAPS) {
  test(map.id+' baked floor light is finite and stable', () => {
    const floor=new T.Mesh(new T.PlaneGeometry(map.size,map.size,32,32),new T.MeshStandardMaterial());
    floor.rotation.x=-Math.PI/2;
    const bake=makeSurfaceLight(map,false);
    bake(floor);
    const colors=floor.geometry.attributes.color.array;
    assert.ok(colors.every(v=>Number.isFinite(v)&&v>0));
    bake(floor);
    assert.deepEqual(floor.geometry.attributes.color.array,colors);
  });
  if (!['split','bazaar','facility','foundry'].includes(map.id)) continue;
  test(map.id+' overhead fixtures have wall anchors and bounded draw calls', () => {
    const runs=spans(map);
    assert.ok(runs.length>0);
    const cell=map.size/map.grid.length;
    for (const {x,z,flip,length} of runs) {
      for (const sign of [-1,1]) {
        const offset=sign*(length+cell)/2;
        const col=Math.floor((x+(flip?0:offset)+map.size/2)/cell);
        const row=Math.floor((z+(flip?offset:0)+map.size/2)/cell);
        assert.equal(map.grid[row][col],'#');
      }
    }
    const counts=[false,true].map(high=>{
      const scene=new T.Scene();
      overhead(scene,map,high);
      assert.ok(scene.children.length>0 && scene.children.length<=3);
      return scene.children.reduce((n,m)=>n+m.count,0);
    });
    assert.ok(counts[0]<counts[1]);
  });
}

import {planTour, tourPose} from '../public/tour.js';
for (const map of MAPS) {
  test(map.id+' tour includes a landmark and two clear site approaches',()=>{
    const obstacles=map.boxes.map(({x,z,y=0,w,d,h})=>({
      minX:x-w/2,maxX:x+w/2,minY:y,maxY:y+h,minZ:z-d/2,maxZ:z+d/2,
    }));
    const shots=planTour(map,obstacles);
    assert.equal(shots.length,3);
    assert.deepEqual(shots.slice(1).map(s=>s.name),['Site A','Site B']);
    for (const shot of shots) {
      for(let i=0;i<=60;i++) {
        const {x,y,z,lookX,lookZ}=tourPose(shot,i/60);
        assert.ok([x,y,z,lookX,lookZ].every(Number.isFinite));
        assert.ok(!obstacles.some(b=>x>b.minX-.2 && x<b.maxX+.2 &&
          z>b.minZ-.2 && z<b.maxZ+.2 && y>b.minY-.2 && y<b.maxY+.2));
      }
    }
  });
}
