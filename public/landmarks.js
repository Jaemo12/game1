import * as T from 'three';

// Coordinates use layout cells in plan and metres in elevation. Keep the
// architecture above the play space or flush against existing surfaces.
export function addLandmarks(scene, map) {
  const palettes = {
    split: [0x164758,0xff9e39,0xffe9bd],
    bazaar: [0x126263,0xcc512e,0xffda88],
    foundry: [0x263749,0xf68a20,0xffbf52],
    facility: [0x123451,0x28c9bc,0x94faff],
  };
  if (!palettes[map.id]) return;
  const [ink,paint,light] = palettes[map.id];
  const side=map.size/map.grid.length, pos=i=>(i+.5)*side-map.size/2;
  const box=new T.BoxGeometry(), ball=new T.SphereGeometry(1,24,14);
  const drum=new T.CylinderGeometry(1,1,1,24);
  const solid=new T.MeshStandardMaterial({roughness:.61,metalness:.17});
  const lit=new T.MeshBasicMaterial({toneMapped:false});
  const batches=new Map(), frame=new T.Object3D();
  function part(geo,color,x,y,z,w,h,d,rx=0,ry=0,rz=0,glow=false) {
    const material=glow?lit:solid;
    if(!batches.has(geo)) batches.set(geo,new Map());
    const group=batches.get(geo);
    if(!group.has(material)) group.set(material,[]);
    frame.position.set(x,y,z);
    frame.scale.set(w,h,d);
    frame.rotation.set(rx,ry,rz);
    frame.updateMatrix();
    group.get(material).push([frame.matrix.clone(),new T.Color(color)]);
  }
  const beam=(...args)=>part(box,...args);
  const strip=(c,x,y,z,w,h,d)=>beam(c,x,y,z,w,h,d,0,0,0,true);

  // Frame exposed lintels on both faces. Leave the full passage clear.
  for(const b of map.boxes) {
    if(b.y!==2.8 || b.w!==side || b.d!==side) continue;
    const i=Math.floor((b.x+map.size/2)/side),j=Math.floor((b.z+map.size/2)/side);
    const alongX=map.grid[j][i-1]==='#' || map.grid[j][i+1]==='#';
    for(const s of [-1,1]) {
      const x=b.x+(alongX?0:s*1.52), z=b.z+(alongX?s*1.52:0);
      beam(ink,x,3.05,z,alongX?3:.08,.48,alongX ? .08:3);
      strip(i<16?light:paint,x,2.9,z,alongX?2.5:.095,.055,alongX ? .095:2.5);
      for(const t of [-1,1]) beam(paint,x+(alongX?t*1.28:0),3.11,z+(alongX?0:t*1.28),
        alongX ? .21:.1,.31,alongX ? .1:.21);
    }
  }

  if(map.id==='split') {
    // Suspended local train and a pair of tracks above the dogleg.
    const x=pos(15.5),z=pos(19);
    for(const dx of [-13.5,16.5]) {
      beam(ink,x+dx,4.86,z,2.85,.55,3.8);
      beam(ink,x+dx,5.5,z,1,.72,3);
      beam(ink,x+dx,6.6,z,.35,2.2,.4);
      beam(ink,x+dx,7.7,z,1.5,.22,3);
    }
    for(const s of [-1,1]) {
      beam(ink,x+1.5,5.12,z+s*.91,31,.44,.24);
      beam(0xbab8ab,x+1.5,5.37,z+s*.91,31,.07,.34);
      if (s===1) for(let i=-13;i<=16;i+=2) beam(ink,x+i,4.95,z,.22,.18,2.65);
      for(const dx of [-4,4]) {
        beam(ink,x+dx,5.62,z+s*1.22,2.24,.38,.26);
        for(const t of [-1,1]) part(drum,0x20202b,x+dx+t*.72,5.59,z+s*1.3,.32,.19,.32,Math.PI/2);
      }
      for(const dx of [-3,3]) {
        beam(ink,x+dx,6.67,z+s*1.31,1.76,2.12,.09);
        beam(0x36747d,x+dx,6.67,z+s*1.37,1.58,1.98,.04);
        beam(ink,x+dx,6.67,z+s*1.41,.04,1.98,.04);
      }
      for(let i=-5;i<=5;i+=2) {
        beam(ink,x+i,6.96,z+s*1.28,1.86,1.27,.11);
        strip(i===1?0xffcc8a:0x96cee2,x+i,6.96,z+s*1.46,1.66,1.07,.03);
        beam(ink,x+i,6.96,z+s*1.49,.054,1.09,.025);
      }
      beam(ink,x+s*6.08,6.95,z,.13,1.24,2.21);
      for(const t of [-1,1]) strip(light,x+s*6.17,6.04,z+t*.89,.09,.19,.3);
      for(let i=-3;i<=3;i++) beam(0xdfcfa6,x+i*.78,.018,pos(s<0?18:21),.41,.014,2.3);
    }
    strip(light,x+1.5,4.83,z+1.12,30,.05,.045);
    beam(paint,x,6.63,z,12.1,2.44,2.5);
    beam(0xeee0bc,x,6.31,z,12.18,.18,2.57);
    beam(ink,x,7.93,z,12.25,.23,2.63);
    for(const [i,j] of [[4,7],[25,7],[15,28],[16,3]]) {
      for(const s of [-1,1]) for(let t=-2;t<=2;t++)
        beam(0xe1a24c,pos(i)+s*2.6,.018,pos(j)+t*1.95,.13,.01,1.15);
    }
  } else if(map.id==='bazaar') {
    // Striped canvas pitched in shallow folds and pierced by bands of sunlight.
    for(const [i,j,w,len] of [[15.5,20,11.9,6],[8,14,14.9,3],[25,8,12,5],[15.5,28,18,4],[15,2,12,4]]) {
      const x=pos(i),z=pos(j);
      for(const s of [-1,1]) {
        beam(ink,x,5.35,z+s*len/2,w,.13,.13);
        for(let k=0;k<12;k++) {
          if(k===3||k===8) continue;
          beam(k%2?0xffde9e:(j===8?ink:paint),x+w*((k+.5)/12-.5),5,z+s*len/4,
            w/12,.053,Math.hypot(len/2,.7),-s*Math.atan2(.7,len/2));
        }
      }
      for(const dx of [-w*.32,0,w*.32]) {
        beam(ink,x+dx,4.44,z,.04,.5,.04);
        part(drum,0x874723,x+dx,4.24,z,.24,.13,.24);
        part(ball,light,x+dx,3.95,z,.19,.29,.19,0,0,0,true);
        part(drum,ink,x+dx,3.66,z,.13,.09,.13);
      }
    }
    for(const [i,j,r] of [[10,6,3],[20,11,3.4],[4,24,4],[28,21,3.2]]) {
      const x=pos(i),z=pos(j);
      part(drum,0xe3ae72,x,6.45,z,r,1.4,r);
      part(ball,ink,x,7,z,r,r*.88,r);
      for(let k=0;k<3;k++) part(drum,light,x,6.85+.15*k,z,r+.05,.045,r+.05);
      part(drum,0xe89934,x,7+r*.88,z,.055,1.7,.055);
      part(ball,light,x,7.6+r*.88,z,.19,.19,.19);
    }
  } else if(map.id==='foundry') {
    // Crane rails, strip lights, suspended cable reels and bridge edge paint.
    for(const [i,j,w] of [[15,14,21],[15,21,31],[5,7,21],[25,7,21],[15,28,27],[15,2,17]]) {
      const x=pos(i),z=pos(j);
      for(const s of [-1,1]) {
        beam(paint,x,6.09,z+s*1.38,w,.63,.25);
        beam(ink,x,5.74,z+s*1.38,w,.13,.47);
        for(let dx=-w/2+1.5;dx<w/2;dx+=3) strip(light,x+dx,5.64,z+s*1.38,1.7,.07,.18);
      }
      beam(ink,x,5.91,z,3,.65,3.2);
      part(drum,paint,x,5.44,z,.52,2.2,.52,0,0,Math.PI/2);
      for(let k=-4;k<=4;k++) part(drum,ink,x+k*.22,5.44,z,.54,.082,.54,0,0,Math.PI/2);
    }
    for(const s of [-1,1]) for(let k=-10;k<=10;k++) {
      beam(k%2?paint:ink,pos(15)+k,2.4,pos(21)+s*1.52,1,.38,.06);
      strip(light,pos(15)+k,2.56,pos(21)+s*1.56,.72,.04,.02);
    }
  } else {
    // Planetarium mobiles. The rings sit high enough to leave the floor open.
    const orbit=new T.TorusGeometry(1,.018,6,64);
    for(const [i,j,r] of [[15.5,13,1.24],[15.5,2,.88],[15.5,25.5,.96],[7,8,1],[24,8,1]]) {
      const x=pos(i),z=pos(j);
      part(drum,ink,x,5.81,z,r*1.8,.23,r*1.8);
      part(ball,j===8?0x406fbb:ink,x,4.5,z,r,r,r);
      for(let k=0;k<3;k++) {
        const a=1.28+.27*k, b=r*(1.4+k*.44);
        part(orbit,k===1?0xffc172:light,x,4.5,z,b,b,b,a,0,0,true);
        const t=k*2.5+.45;
        part(ball,k===1?0xffc172:paint,x+b*Math.cos(t),4.5+b*Math.sin(t)*Math.cos(a),
          z+b*Math.sin(t)*Math.sin(a),.19,.19,.19);
      }
    }
    for(const [i,j] of [[15,14],[16,17],[15,7],[20,13],[22,24]]) {
      for(const s of [-1,1]) {
        beam(ink,pos(i)+1.51*s,2.9,pos(j),.05,5.8,3);
        for(let k=-5;k<=5;k++) beam(k%3?0x247957:0x63a871,pos(i)+1.55*s,2.82,pos(j)+k*.25,.08,4.6+(k%3)*.21,.21);
        strip(light,pos(i)+1.6*s,.32,pos(j),.05,.055,2.85);
      }
    }
  }
  for(const [geo,materials] of batches) for(const [mat,instances] of materials) {
    const mesh=new T.InstancedMesh(geo,mat,instances.length);
    instances.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
    mesh.receiveShadow=mat===solid;
    mesh.name='Architecture';
    scene.add(mesh);
  }
}
