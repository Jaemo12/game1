import * as T from 'three';

// Span opposing solid walls. Reject tall platforms, openings and roofed
// outdoor rooms before choosing a support. There are no gameplay colliders.
export function spans(map) {
  const {grid, size, boxes, wallHeight:h} = map;
  const cell = size/grid.length, half = size/2;
  const blocked = boxes.filter(b => (b.roof && map.env.openSky) ||
    (!b.roof && ((b.y || 0) > 0 || b.h >= 1.2) && b.h < h));
  const result = [];
  for (const flip of [false,true]) {
    for (let row=2; row<grid.length-1; row+=3) {
      const tile = i => flip ? grid[i]?.[row] : grid[row][i];
      const lane = (row+.5)*cell-half;
      for (let i=1; i<grid.length;) {
        if (tile(i)!=='.') { i++; continue; }
        const first=i;
        while (tile(i)==='.') i++;
        const length=(i-first)*cell, mid=(i+first)*cell/2-half;
        if (length<5 || length>19 || tile(first-1)!=='#' || tile(i)!=='#') continue;
        const x=flip ? lane : mid, z=flip ? mid : lane;
        const w=flip ? .65 : length/2, d=flip ? length/2 : .65;
        const overlaps=b=> Math.abs(b.x-x)<w+b.w/2 && Math.abs(b.z-z)<d+b.d/2;
        if (blocked.some(overlaps) || result.some(overlaps)) continue;
        result.push({x,z,flip,length,w:w*2,d:d*2});
      }
    }
  }
  return result;
}

export function overhead(scene,map,high) {
  const {id,wallHeight:h} = map;
  if (!['foundry','facility','split','bazaar'].includes(id)) return;
  const indoor = !map.env.openSky, flags = id==='bazaar';
  const metal = new T.MeshStandardMaterial({roughness:.49,metalness:.35});
  const light = new T.MeshBasicMaterial({side:T.DoubleSide});
  const batches = new Map();
  const box = new T.BoxGeometry();
  const pipe = new T.CylinderGeometry(.5,.5,1,8).rotateZ(Math.PI/2);
  const bulb = new T.IcosahedronGeometry(.5,0);
  const pennant = new T.BufferGeometry();
  pennant.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,.07,-1,.12],3));
  const transform = new T.Matrix4(), local = new T.Object3D();
  for (const [index,line] of spans(map).entries()) {
    if (!high && index%2) continue;
    const {x,z,length:L,flip} = line;
    transform.makeRotationY(flip?Math.PI/2:0).setPosition(x,h-.66,z);
    function put(geo,color,px,py,pz,w,height,depth,roll=0) {
      if (!batches.has(geo)) batches.set(geo,[]);
      local.position.set(px,py,pz);
      local.rotation.z=roll;
      local.scale.set(w,height,depth);
      local.updateMatrix();
      batches.get(geo).push([transform.clone().multiply(local.matrix),new T.Color(color)]);
    }
    if (indoor) {
      const mill=id==='foundry';
      put(mill?pipe:box,mill?0xb3572b:0x9caebb,0,0,0,L,.36,.48);
      put(pipe,0x475369,0,.04,.4,L,.18,.18);
      for(let p=-L/2+.34;p<L/2;p+=2.5) {
        put(box,0x29313e,p,-.2,.09,.103,.09,.93);
        for(const side of [-.33,.51]) put(box,0x4b5767,p,.23,side,.07,.86,.055);
        put(mill?pipe:box,mill?0xffb24a:0x32b1c0,p,0,0,.12,.395,.51);
      }
    } else {
      const count=Math.ceil(L/.81);
      const y=t=>-.69*4*t*(1-t);
      for(let i=0;i<count;i++) {
        const a=i/count,b=(i+1)/count,dx=L/count,dy=y(b)-y(a);
        const p=(i+.5)*dx-L/2, q=(y(a)+y(b))/2, roll=Math.atan2(dy,dx);
        put(box,0x262735,p,q,0,Math.hypot(dx,dy)+.01,.032,.032,roll);
        if (flags) put(pennant,[0xd54d32,0xe5ac39,0x328c88,0xffe2ae][(i+index)%4],p,q,0,.48,.57,.65,roll);
        else {
          put(box,0x262735,p,q-.07,0,.055,.14,.055);
          put(bulb,0xffc06e,p,q-.18,0,.135,.17,.135);
        }
      }
    }
  }
  for (const [geo,batch] of batches) {
    const mesh=new T.InstancedMesh(geo,geo===bulb||geo===pennant?light:metal,batch.length);
    mesh.name='Overhead '+id;
    batch.forEach(([matrix,color],i)=>{
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,geo===bulb?color.multiplyScalar(2.4):color);
    });
    scene.add(mesh);
  }
}
