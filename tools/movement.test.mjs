import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createMotor, approachGround, cadence, queuePose, samplePose } from '../public/movement.js';
const body=()=>({pos:new Vector3(),vel:new Vector3(),grounded:true,buf:[]});
const box=(minX,maxX,maxY,minZ=-2,maxZ=2,minY=0)=>({minX,maxX,minY,maxY,minZ,maxZ});
const stairs=Array.from({length:8},(_,i)=>box(1+i*.75,1.75+i*.75,(i+1)*.3125));
for(const fps of [24,30,60,90,144]) {
  test('continuous stair ascent and descent at '+fps+' FPS',()=>{
    const {moveBody,hitBox}=createMotor(stairs.slice().reverse());
    const e=body();
    for (const sign of [1,-1]) {
      e.vel.x=sign*6;
      for(let i=0;i<fps;i++) {
        assert.equal(moveBody(e,1/fps),false);
        assert.equal(e.grounded,true);
        assert.equal(hitBox(e.pos),null);
      }
      assert.equal(e.pos.y,sign>0?2.5:0);
    }
    assert.equal(e.stepRise,0);
  });
  test('quick stop and reversal at '+fps+' FPS',()=>{
    const v=new Vector3();
    for(let i=0;i<fps;i++) approachGround(v,1,0,7.2,1/fps);
    assert.equal(v.x,7.2);
    for(let i=0;i<Math.ceil(.1*fps);i++) approachGround(v,0,0,7.2,1/fps);
    assert.ok(Math.abs(v.x)<.001);
    for(let i=0;i<Math.ceil(.12*fps);i++) approachGround(v,-1,0,7.2,1/fps);
    assert.equal(v.x,-7.2);
  });
}
test('rounded corner keeps tangential movement and stops at second wall',()=>{
  const {moveBody,hitBox}=createMotor([box(1,3,4,0,3),box(-5,5,4,-3,-2)]);
  const e=body();
  e.pos.z=-.25; e.vel.x=6;
  for(let i=0;i<35;i++) {
    moveBody(e,1/30);
    assert.equal(hitBox(e.pos),null);
  }
  assert.ok(e.pos.x>2 && e.pos.z< -1.6);
});
test('low ceiling blocks stepping up until crouched',()=>{
  const {moveBody}=createMotor([box(1,3,.4),box(.9,3,4,-2,2,1.86)]);
  const e=body();
  e.vel.x=6;
  for(let i=0;i<10;i++)moveBody(e,1/30);
  assert.ok(e.pos.x<.66 && e.pos.y===0);
  e.height=1.15;e.vel.x=6;
  for(let i=0;i<6;i++)moveBody(e,1/30);
  assert.equal(e.pos.y,.4);
});
test('jump and long drops are never glued to the ground',()=>{
  const {moveBody}=createMotor([box(-3,0,1.25)]);
  const e=body();
  e.pos.y=1.25; e.vel.x=7;
  moveBody(e,.08);assert.ok(!e.grounded && e.pos.y>1);
  e.vel.y=8.2; e.grounded=false;
  moveBody(e,.04);assert.ok(!e.grounded && e.pos.y>1.4);
});
test('cadence increases through walk, jog and sprint and stays finite at rest',()=>{
  assert.equal(cadence(0),0);
  assert.ok(cadence(2.5)<cadence(6.6) && cadence(6.6)<cadence(9.9));
  assert.ok(cadence(1.98,1)<cadence(3.6,1));
  assert.ok(cadence(7.2)>1.5 && cadence(9.9)<2.25);
});
test('remote turn takes the short arc and stance follows the buffered pose',()=>{
  const e=body();
  queuePose(e,0,0,0,0,3.1,false,false);
  queuePose(e,.05,.35,0,0,-3.1,true,false);
  samplePose(e,.075,.016);
  assert.equal(e.crouching,false);
  assert.ok(e.pos.x>0 && e.pos.x<.175 && e.yaw>3);
  samplePose(e,.11,.016);
  assert.equal(e.crouching,true);
  assert.ok(e.delay<.07);
  queuePose(e,.12,20,0,0,0,false,false,true);
  assert.equal(e.pos.x,20); assert.equal(e.vel.x,0);
});
test('bursty delivery does not reverse or extrapolate a straight run',()=>{
  const e=body();
  const arrivals=[0,.05,.113,.15,.19,.28,.282,.34,.4];
  let next=0,last=0;
  for(let i=0;i<70;i++){
    const now=i/120;
    while(next<arrivals.length && arrivals[next]<=now) {
      queuePose(e,arrivals[next],next*.32,0,0,0,false,false);next++;
    }
    samplePose(e,now,1/120);
    assert.ok(e.pos.x>=last && e.pos.x<=(next-1)*.32);
    last=e.pos.x;
  }
  assert.equal(last,2.56);
});
import { MAPS } from '../public/map.js';
import { LAYOUTS } from '../public/layouts.js';

for(const map of MAPS) {
  test(map.id+' traverses authored stair flights in both directions',()=>{
    const obstacles=map.boxes.map(({x,y=0,z,w,h,d})=>({
      minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:y,maxY:y+h
    }));
    const {moveBody,hitBox}=createMotor(obstacles);
    for(const [i,j,dir,y0=0,y1=1.25] of LAYOUTS[map.id].stairs){
      const [x,z]=({E:[1,0],W:[-1,0],N:[0,-1],S:[0,1]})[dir];
      const cell=map.size/map.grid.length;
      const e=body();
      const label=[i,j,dir].join(',');
      const side=map.grid[j-z][i-x]==='#';
      const offset=side ? .9 : cell/2+.42;
      e.pos.set((i+.5)*cell-map.size/2-x*offset,y0,(j+.5)*cell-map.size/2-z*offset);
      function travel(dx,dz,steps) {
        e.vel.set(dx*6,0,dz*6);
        for(let t=0;t<steps;t++){
          assert.equal(moveBody(e,1/60),false,label+' blocked');
          assert.ok(e.grounded,label+' airborne');
        }
      }
      const sx=map.grid[j-x]?.[i+z]==='.' ? z : -z;
      const sz=map.grid[j-x]?.[i+z]==='.' ? -x : x;
      if(side) { e.pos.x+=sx*2; e.pos.z+=sz*2; }
      assert.equal(hitBox(e.pos),null,label+' approach');
      if(side) travel(-sx,-sz,20);
      travel(x,z,side?20:30);
      assert.ok(Math.abs(e.pos.y-y1)<.001,label+' top '+e.pos.y);
      travel(-x,-z,side?20:30);
      if(side) travel(sx,sz,20);
      assert.ok(Math.abs(e.pos.y-y0)<.001,label+' bottom '+e.pos.y);
    }
  });
}
