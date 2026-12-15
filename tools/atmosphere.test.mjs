import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { MAPS } from '../public/map.js';
import { groundMask } from '../public/ground-light.js';
import { fallingLeaves, planterCrown } from '../public/weather.js';
import { makeSky, uTime } from '../public/atmosphere.js';

test('contact shade softens around corners without stacking or darkening under roofs',()=>{
  const wall={minX:-1,maxX:1,minZ:-1,maxZ:1,minY:0,maxY:4};
  const roof={...wall,minY:4};
  const data=groundMask([wall],10,100);
  const at=(x,z)=>data[x+z*100];
  assert.ok(at(60,50)<at(62,50) && at(62,50)<at(62,62));
  assert.equal(at(75,50),255);
  assert.deepEqual(data,groundMask([wall,roof,wall],10,100));
  assert.ok(groundMask([roof],10,100).every(x=>x===255));
});

test('sky motion uses a shared texture and respects reduced motion',()=>{
  const sky=MAPS[0].env.sky;
  const normal=makeSky(sky).material.uniforms, still=makeSky(sky,true).material.uniforms;
  assert.equal(normal.uTime,uTime);
  assert.notEqual(still.uTime,uTime);
  assert.equal(still.uTime.value,0);
  assert.equal(normal.uCloudField.value,still.uCloudField.value);
});

for(const map of MAPS) test(map.id+' particles use one bounded batch in open cells',()=>{
  const counts=[];
  for(const high of [false,true]){
    const scene=new T.Scene();
    fallingLeaves(scene,map,high);
    assert.equal(scene.children.length,1);
    const cloud=scene.children[0], pos=cloud.geometry.attributes.position;
    counts.push(pos.count);
    const cell=map.size/map.grid.length;
    for(let i=0;i<pos.count;i++){
      const col=Math.floor((pos.getX(i)+map.size/2)/cell);
      const row=Math.floor((pos.getZ(i)+map.size/2)/cell);
      assert.equal(map.grid[row][col],'.');
      assert.ok(pos.getY(i)<map.wallHeight || map.env.openSky);
    }
    const crown=planterCrown(map,-4,3,high);
    assert.ok(crown.isInstancedMesh && crown.instanceMatrix.array.every(Number.isFinite));
  }
  assert.ok(counts[0]>0 && counts[0]<counts[1] && counts[1]<3000);
});
