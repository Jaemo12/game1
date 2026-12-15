import { breeze, cableMotion, fallingLeaves } from './weather.js';
import * as T from 'three';

// Small instanced scenery library for the two mountain districts. All props
// occupy solid cells, are flush with walls, or hang above the playable space.
export function mountainDistrict(scene,map,bays,murals,high) {
  fallingLeaves(scene,map,high);
  const snow=map.id==='frost', h=map.wallHeight;
  const at=i=>(i+.5)*map.size/map.grid.length-map.size/2;
  let seed=snow?6217:9811;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const box=new T.BoxGeometry(), rock=new T.DodecahedronGeometry(1,0);
  const round=new T.CylinderGeometry(1,1,1,16), spire=new T.ConeGeometry(1,1,9);
  const tile=new T.CylinderGeometry(.43,1,1,4).rotateY(Math.PI/4);
  const matte=new T.MeshStandardMaterial({roughness:.84,flatShading:true});
  const moving=breeze(matte);
  const glow=new T.MeshBasicMaterial({toneMapped:false});
  const batches=new Map(), pivot=new T.Object3D();
  function add(shape,c,x,y,z,w,v,d,ry=0,rz=0,rx=0,mat=matte) {
    if(!batches.has(shape)) batches.set(shape,new Map());
    const group=batches.get(shape);
    if(!group.has(mat)) group.set(mat,[]);
    pivot.position.set(x,y,z);
    pivot.scale.set(w,v,d);
    pivot.rotation.set(rx,ry,rz,'YXZ');
    pivot.updateMatrix();
    group.get(mat).push([pivot.matrix.clone(),new T.Color(c)]);
  }
  const beam=(...args)=>add(box,...args);
  const red=0xc93926,ink=snow?0x193952:0x2e2230, ice=0xe7f6ff, orange=0xf87a24;
  // Two ridges, with smaller peaks in front. Snow caps follow the same slope.
  for(let i=0;i<48;i++) {
    const a=i*2.4,r=87+rand()*43,x=Math.cos(a)*r,z=Math.sin(a)*r;
    const height=22+rand()*(snow?45:22),w=14+rand()*22;
    const tilt=.46*Math.sin(i*2.3), shade=snow?[0x627c9d,0x415e83,0x7e98b2][i%3]:0x654f76;
    add(spire,shade,x,height*.5-6,z,w*1.4,height,w,a,tilt);
    if(snow) {
      const offset=-Math.sin(tilt)*height*.31;
      add(spire,ice,x+offset*Math.cos(a),height*(.5+.31*Math.cos(tilt))-5.85,z-offset*Math.sin(a),
        w*.55,height*.38,w*.392,a,tilt);
      add(rock,shade,x,2,z,w*.8,height*.47,w*.7,a,-tilt);
    }
  }
  const trees=[];
  function tree(x,z,base,k) {
    trees.push([x,z]);
    add(round,0x4f302d,x,base+1.8*k,z,.22*k,3.6*k,.22*k);
    if(snow) {
      for(let i=0;i<4;i++) {
        const w=(1.72-i*.28)*k,y=base+(2.5+i*.92)*k;
        add(spire,0x214656,x,y,z,w,2.5*k,w,0,0,0,moving);
        add(spire,ice,x,y+.36*k,z,.77*w,1.94*k,.77*w,0,0,0,moving);
      }
    } else {
      for(let i=0;i<6;i++) {
        const a=i*2.4,r=(i===0?0:1.55)*k;
        const y=(4.9-i*.34)*k;
        add(round,0x503033,x+Math.cos(a)*r*.45,base+2.8*k,z+Math.sin(a)*r*.45,.105*k,2.3*k,.105*k,-a,-.84);
        add(rock,[0xffc4d6,0xff9ab5,0xf588a9,0xffb2cb,0xe97997,0xffcad1][i],
          x+Math.cos(a)*r,base+y,z+Math.sin(a)*r,1.84*k,1.05*k,1.51*k,a,.13,0,moving);
      }
    }
  }
  for(let i=0;i<75;i++) {
    const t=rand()*110-55, edge=(i%2?1:-1)*(53+rand()*9);
    tree(i%4<2?t:edge,i%4<2?edge:t,0,1.25+rand()*1.3);
  }
  for(const {px,pz,angle,order,clear} of bays) {
    const dx=Math.sin(angle),dz=Math.cos(angle);
    const local=(c,u,y,v,w,height,depth,mat)=>beam(c,px+dz*u+dx*v,y,pz-dx*u+dz*v,w,height,depth,angle,0,0,mat);
    const x=px-1.5*dx,z=pz-1.5*dz;
    if(order<.14 && trees.every(([a,b])=>Math.hypot(a-x,b-z)>9)) {
      // Cap the wall planter below the crown so trunks never float above a roof.
      beam(ink,x,h+.19,z,2.38,.4,2.38);
      beam(snow?ice:red,x,h+.42,z,2.46,.12,2.46);
      tree(x,z,h-1.07,.86+rand()*.32);
    }
    local(ink,0,.23,.038,3,.46,.08);
    local(snow?ice:ink,0,h,.04,3.02,.24,snow ? .66 : .94);
    local(snow?orange:red,0,h-.31,.02,3,.13,.11);
    if(!clear || order>.47 || murals.some(m=>Math.hypot(m.px-px,m.pz-pz)<2.8)) continue;
    if(snow) {
      local(ink,0,2.72,.047,2.58,1.55,.12);
      for(const u of [-.8,0,.8]) {
        local(order<.17?0xffc982:0x366381,u,2.72,.12,.71,1.21,.045,order<.17?glow:matte);
        local(0x80afbf,u,3.2,.15,.67,.045,.02);
      }
      local(ice,0,3.56,.2,2.72,.15,.68);
      local(orange,-1.36,1.98,.06,.11,3.7,.13);
    } else {
      local(ink,0,1.64,.03,2.51,3.23,.09);
      local(order<.22?0xffbd80:0xf3dcbb,0,1.92,.095,2.27,2.34,.04,order<.22?glow:matte);
      for(let j=-3;j<=3;j++)local(ink,j*.31,1.92,.135,.041,2.4,.04);
      for(let j=0;j<5;j++)local(ink,0,.78+j*.53,.14,2.3,.054,.05);
      local(red,0,3.23,.17,2.84,.12,.54);
      local(ink,0,3.37,.18,2.94,.16,.74);
    }
  }

  if(snow) {
    // Three weather stations above the ridge, with blue faceted radomes.
    const dome=new T.IcosahedronGeometry(1,2);
    for(const [i,j,r] of [[10,11,5],[26,2,4.2],[14,-3,8],[22,20,3]]) {
      const x=at(i),z=at(j);
      add(round,ink,x,4,z,r*.79,8,r*.79);
      add(round,orange,x,7.8,z,r*.84,.7,r*.84);
      add(dome,ice,x,8+r*.57,z,r,r,r);
      for(let k=0;k<12;k++) {
        const a=k*Math.PI/6;
        beam(0x81ebff,x+Math.sin(a)*r*.8,6.62,z+Math.cos(a)*r*.8,r*.3,.33,.09,a,0,0,glow);
      }
    }
    for(const s of [-1,1]) {
      const z=at(16)+s*1.53;
      beam(ink,at(15),2.38,z,27,.35,.12);
      for(let i=11;i<=19;i++) {
        beam(orange,at(i),2.41,z+s*.08,2.81,.24,.06);
        beam(ice,at(i),2.56,z+s*.1,2.85,.06,.08);
      }
    }
    const car=cableMotion(matte);
    const cabin=(...args)=>beam(...args,0,0,0,car);
    // Weather mast and the two high lines linking the relay towers.
    for(const j of [5,20]) {
      for(const i of [1,30]) {
        const x=at(i),z=at(j);
        for(let n=0;n<8;n++) add(round,n%2?orange:ice,x,h+.8+n*1.6,z,.21,1.61,.21);
        beam(ink,x,h+12,z,.46,.37,4);
      }
      for(const s of [-1,1])beam(ink,0,h+12,at(j)+s*1.62,87,.065,.065);
      const x=j===5?-15:16,z=at(j);
      cabin(ink,x,h+10.7,z,.24,2.6,.24);
      cabin(orange,x,h+8.4,z,4.1,2.8,3.35);
      cabin(ink,x,h+8.77,z,4.22,1.45,3.46);
      cabin(ice,x,h+9.87,z,4.32,.19,3.55);
      for(let n=-1;n<=1;n++)cabin(orange,x+1.45*n,h+8.8,z,.1,1.51,3.49);
    }
  } else {
    // Vermilion gates on the two approaches. Posts sit within the wall edges.
    for(const [i,j] of [[14.5,20],[14.5,5]]) {
      const x=at(i),z=at(j);
      for(const s of [-1,1]) {
        const u=x+s*3.09;
        add(round,red,u,2.97,z,.26,5.94,.26);
        add(round,ink,u,.51,z,.31,1.02,.31);
        add(round,0xffbe5e,u,1.08,z,.3,.13,.3);
        beam(ink,x+s*4.59,6.22,z,1.55,.28,.95,0,s*.25);
        beam(red,x+s*4.59,6.01,z,1.55,.17,.74,0,s*.25);
        add(round,ink,x+s*2.32,3.85,z,.22,1.22,.22);
        add(round,0xffaf4c,x+s*2.32,3.82,z,.43,.84,.43,0,0,0,glow);
      }
      beam(red,x,4.53,z,8.12,.32,.43);
      beam(red,x,5.69,z,7.96,.46,.75);
      beam(ink,x,6.04,z,7.94,.32,.96);
      beam(0xdea452,x,5.06,z,1.02,1.41,.48);
      beam(ink,x,5.06,z,.87,1.27,.51);
      for(const s of [-1,1])beam(0xffc35c,x,5.06,z+s*.27,.43,.43,.04,0,.785);
    }
    // Layered pavilion silhouettes above the shrine district.
    for(const [i,j,levels] of [[15,-2,5],[9,13,3],[21,13,3],[19,22,2],[1,24,2]]) {
      const x=at(i),z=at(j);
      for(let n=0;n<levels;n++) {
        const y=h+n*3.15,r=4.8-.49*n;
        beam(red,x,y+.85,z,r*.94,2.3,r*.94);
        for(const s of [-1,1]) {
          beam(0xffb65c,x,y+1,z+s*r*.48,r*.71,1,.06,0,0,0,glow);
          for(const u of [-.3,0,.3])beam(ink,x+u*r,y+1,z+s*r*.5,.14,1.55,.1);
        }
        add(tile,ink,x,y+2.52,z,r*1.14,1.53,r*1.14);
        add(tile,0xe69c4d,x,y+1.76,z,r*1.15,.15,r*1.15);
      }
      add(spire,0xd89f55,x,h+levels*3.15+1.1,z,.39,3,.39);
    }
    // Lantern strings sag over the plazas, anchored in opposite walls.
    for(const [a,b,j] of [[10,21,29.8],[11,20,1.2],[12,19,15],[2,9,5.4],[22,29,7],[3,8,11]]) {
      const len=(b-a+1)*3, x=at((a+b)/2),z=at(j);
      const count=Math.round(len/2.6);
      const level=t=>4.65-.87*Math.sin(Math.PI*t);
      for(let k=0;k<count;k++) {
        const u=k/count,v=(k+1)/count,y=level(u),dy=level(v)-y;
        const xx=x+((u+v)/2-.5)*len;
        beam(ink,xx,y+dy/2,z,Math.hypot(len/count,dy),.038,.038,0,Math.atan2(dy,len/count));
        add(round,ink,xx,y+dy/2-.42,z,.16,.84,.16);
        add(round,k%3?0xff5934:0xffcf75,xx,y+dy/2-.45,z,.29,.62,.29,0,0,0,glow);
        add(round,0xffcb65,xx,y+dy/2-.93,z,.04,.24,.04);
      }
    }
  }
  for(const [geometry,materials] of batches)for(const [material,items] of materials) {
    const mesh=new T.InstancedMesh(geometry,material,items.length);
    items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
    mesh.name='Mountain district';
    // Cable car positions move beyond the static batch bounds.
    if(material.customProgramCacheKey()==='cable-motion-v1') mesh.frustumCulled=false; mesh.receiveShadow=material!==glow;
    scene.add(mesh);
  }
}
