import test from 'node:test';
import assert from 'node:assert/strict';
import { createMotor } from '../public/movement.js';
import { idlePose, settle, signatures } from '../public/stance.js';

test('feet on opposite sides of an edge sample independent treads', () => {
  const tread={minX:4,maxX:5,minZ:-1,maxZ:1,minY:0,maxY:.3125};
  const {groundAt}=createMotor([tread,{...tread,minY:2,maxY:3}]);
  assert.equal(groundAt(3.94,0,.3125),0);
  assert.equal(groundAt(4.06,0,.3125),.3125);
  assert.equal(groundAt(4.06,0,0),.3125);
  assert.equal(groundAt(4.06,0,1.5),1.5);
  assert.equal(groundAt(5.02,0,3),3);
});

test('crouch easing is independent of frame rate and handles a quick release', () => {
  for(const hz of [24,30,60,90,144]) {
    const s={value:0,velocity:0};
    for(let i=0;i<hz/6;i++) settle(s,1,28,1/hz);
    assert.ok(Math.abs(s.value-(1-(1+28/6)*Math.exp(-28/6)))<1e-8);
    for(let i=0;i<hz;i++) {
      settle(s,0,28,1/hz);
      assert.ok(s.value>=0 && s.value<=1);
    }
    assert.ok(s.value<1e-8);
  }
});

test('seven distinct idle gestures stay bounded and fade completely', () => {
  const poses=new Set();
  for(const id of Object.keys(signatures)) {
    poses.add(JSON.stringify(idlePose(id,0,1,{})));
    for(let t=0;t<10;t+=.05) {
      const p=idlePose(id,t,1,{});
      assert.ok(Math.abs(p.shift)<.04 && Math.abs(p.rise)<.01);
      assert.ok(Math.abs(p.yaw)<.32 && Math.abs(p.pitch)<.22 && Math.abs(p.roll)<.15);
      assert.ok(Object.values(idlePose(id,t,0,p)).every(x=>x===0));
    }
  }
  assert.equal(poses.size,7);
});
