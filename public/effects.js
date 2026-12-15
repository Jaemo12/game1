import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Reuse a single transparent batch. Each streak is a camera-facing ribbon,
// with a soft outer edge and a bright leading point rather than a solid beam.
export function makeTrails(scene, camera) {
  const max=64, geo=new T.BufferGeometry(), indices=[];
  const positions=new T.BufferAttribute(new Float32Array(max*12),3).setUsage(T.DynamicDrawUsage);
  const colors=new T.BufferAttribute(new Float32Array(max*16),4).setUsage(T.DynamicDrawUsage);
  const uv=[];
  for(let i=0;i<max;i++) {
    const j=i*4;
    indices.push(j,j+1,j+2,j+2,j+1,j+3);
    uv.push(0,0,0,1,1,0,1,1);
  }
  geo.setAttribute('position',positions);
  geo.setAttribute('color',colors);
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  const c=document.createElement('canvas'); c.width=64;c.height=32;
  const ctx=c.getContext('2d'), pixels=ctx.createImageData(64,32);
  for(let x=0;x<64;x++) for(let y=0;y<32;y++) {
    const v=(y-15.5)/16, i=(y*64+x)*4;
    pixels.data.set([255,255,255,255*Math.pow(x/63,.7)*Math.min(1,(63-x)/6)*
      (.74*Math.exp(-v*v*32)+.26*Math.exp(-v*v*4))],i);
  }
  ctx.putImageData(pixels,0,0);
  const material=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),vertexColors:true,
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,side:T.DoubleSide});
  material.forceSinglePass=true;
  const mesh=new T.Mesh(geo,material);
  mesh.name='Light trails';mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
  const active=[],free=[],dir=new T.Vector3(),side=new T.Vector3(),point=new T.Vector3();
  function emit(start,end,w,color,local=false) {
    const distance=start.distanceTo(end);
    if(distance<.18 || !Number.isFinite(distance)) return;
    const t=free.pop() || (active.length>=max ? active.shift() :
      {a:new T.Vector3(),b:new T.Vector3(),color:new T.Color()});
    t.a.copy(start);t.b.copy(end);
    const bow=w.id==='bow', scatter=w.pellets>1;
    t.color.set(bow?color:0xffd3a1).multiplyScalar(scatter ? 1.2 : bow ? 3.4 : 2.35);
    t.life=(bow ? .125 : w.scope ? .081 : .046)+Math.min(.052,distance*.001);
    t.width=(bow ? 5.8 : w.scope ? 4.2 : scatter ? 2.5 : 3.4) * (local ? 1.1 : 1);
    t.span=Math.min(.69,(bow?5:9)/distance);
    t.local=local;t.age=0;
    active.push(t);
  }
  function update(dt) {
    let n=0;
    const scale=2*Math.tan(camera.fov*Math.PI/360)/Math.max(1,innerHeight);
    for(let i=active.length-1;i>=0;i--) {
      const t=active[i],p=t.age/t.life;
      if(p>=1) {free.push(t);active.splice(i,1);continue;}
      t.age+=dt;
      dir.subVectors(t.b,t.a);
      side.subVectors(t.a,camera.position).cross(dir).normalize();
      // Keep the first frame near the visible model even on a slow frame.
      const head=Math.min(1,(t.local ? .085 : .19)+p*1.13);
      const tail=Math.max(0,head-t.span*(1-p*p),t.local ? p*p*.8 : 0);
      for(let k=0;k<4;k++) {
        point.copy(t.a).addScaledVector(dir,k<2?tail:head);
        const radius=Math.min(.095,point.distanceTo(camera.position)*scale*t.width);
        point.addScaledVector(side,(k%2?1:-1)*radius*(k<2 ? .58 : 1));
        positions.setXYZ(n,point.x,point.y,point.z);
        colors.setXYZW(n++,t.color.r,t.color.g,t.color.b,1-p*p);
      }
    }
    mesh.visible=n>0;
    if(n) {geo.setDrawRange(0,n/4*6); positions.needsUpdate=colors.needsUpdate=true;}
  }
  return {emit,update};
}

// Colour-coded, faceted game capsules. Each type shares geometry and material
// between the glove preview and in-world copies.
export function capsuleLibrary(types) {
  const library={};
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.34});
  for(const [type,spec] of Object.entries(types)) {
    const parts=[],ink=0x1b2734,steel=0x85919a;
    const r=type==='frag' ? .085 : type==='flash' ? .058 : .071;
    function piece(geo,color) {
      const part=geo.index?geo.toNonIndexed():geo;
      part.deleteAttribute('uv');
      const c=new T.Color(color),rgb=new Float32Array(part.attributes.position.count*3);
      for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i);
      part.setAttribute('color',new T.BufferAttribute(rgb,3));parts.push(part);
    }
    function band(radius,y,h,col) {
      piece(new T.CylinderGeometry(radius,radius,h,12).translate(0,y,0),col);
    }
    band(r,0,.151,ink);
    const accent=type==='smoke'?0x68dcea:type==='flash'?0xffdf60:0xff7439;
    for(const s of [-1,1]) {
      band(r*.93,s*.083,.018,steel);
      band(r*1.04,s*.063,.013,accent);
      band(r*.68,s*.099,.017,ink);
    }
    for(let i=0;i<10;i++){
      const angle=i*Math.PI/5;
      piece(new T.BoxGeometry(r*.51,.089,.013).translate(0,0,r*.99).rotateY(angle),spec.color);
    }
    band(r*1.08,0,.027,ink);
    band(r*1.09,0,.008,accent);
    const geometry=mergeGeometries(parts);
    library[type]=new T.Mesh(geometry,material);
    library[type].name='Pulse '+type;
  }
  return library;
}
