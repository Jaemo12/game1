import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Photon Bow. Pose the energy ribbon and the gloves from the same two
// points in view space, including during the inspection and recharge.
export function photonBow(accent, metal, rubber) {
  const root = new T.Group();
  root.name = 'Photon Bow';
  const gold = new T.MeshStandardMaterial({color:0xd49455,metalness:.78,roughness:.31});
  const enamel = new T.MeshStandardMaterial({color:0x315467,metalness:.48,roughness:.32});
  const ivory = new T.MeshStandardMaterial({color:0xd3e0df,metalness:.32,roughness:.42});
  const group = (parent,x=0,y=0,z=0) => {
    const g=new T.Group(); parent.add(g); g.position.set(x,y,z); return g;
  };
  const batches=new Map();
  function add(g,m,geo) {
    if(!batches.has(g)) batches.set(g,new Map());
    const b=batches.get(g);
    if(!b.has(m)) b.set(m,[]);
    b.get(m).push(geo.index ? geo.toNonIndexed() : geo);
  }
  function pad(g,m,x,y,z,w,h,d,tilt=0) {
    add(g,m,new RoundedBoxGeometry(w,h,d,1,.006).rotateX(tilt).translate(x,y,z));
  }
  // Tapered, swept facets along each crescent.
  function sweep(g,m,side,profile,x,width) {
    const v=[];
    for(const [y,z,r] of profile) {
      for(const [u,t] of [[-1,-.58],[-.64,-1],[.64,-1],[1,-.58],[1,.58],[.64,1],[-.64,1],[-1,.58]]) {
        v.push(x+u*width,side*y,z+t*r);
      }
    }
    const idx=[];
    for(let i=0;i<profile.length-1;i++) for(let j=0;j<8;j++) {
      const a=i*8+j,b=i*8+(j+1)%8;
      idx.push(a,a+8,b,b,a+8,b+8);
    }
    if(side<0) idx.reverse();
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(v,3));
    mesh.setIndex(idx);
    const flat=mesh.toNonIndexed(); flat.computeVertexNormals();flat.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(flat.attributes.position.count*2),2));
    add(g,m,flat);
  }
  const handle=group(root,-.052,.032,-.407);
  handle.rotation.z=.32;
  pad(handle,rubber,0,0,0,.045,.209,.062);
  for(let i=-4;i<=4;i++) pad(handle,metal,0,i*.017,0,.049,.01,.067,.08);
  const ends=[], up=new T.Vector3(0,1,0), delta=new T.Vector3();
  for(const side of [-1,1]) {
    pad(handle,gold,0,side*.087,0,.064,.018,.081);
    pad(handle,enamel,0,side*.124,-.009,.074,.072,.111,-side*.28);
    pad(handle,ivory,0,side*.132,.046,.052,.051,.014,-side*.28);
    pad(handle,accent,0,side*.132,.055,.013,.031,.006,-side*.28);
    const limb=group(handle,0,side*.147,-.024);
    const profile=[[0,0,.04],[.063,-.027,.048],[.143,-.013,.038],[.215,.034,.028],[.285,.112,.016],[.318,.147,.009]];
    sweep(limb,enamel,side,profile,0,.027);
    sweep(limb,ivory,side,profile.map(([y,z,r])=>[y,z-r*.68,r*.4]),0,.03);
    sweep(limb,accent,side,profile.map(([y,z,r])=>[y,z+r,.004]),0,.009);
    for(const s of [-1,1]) sweep(limb,gold,side,profile.map(([y,z,r])=>[y,z+r*.57,r*.125]),s*.027,.003);
    for(let i=0;i<3;i++) pad(limb,metal,0,side*(.05+i*.025),-.023,.068,.009,.102,side*.12);
    const tip=group(limb,0,side*.29,.117);
    for(const [r,d,m] of [[.049,.026,metal],[.041,.032,gold],[.033,.037,enamel],[.016,.044,accent]]) {
      add(tip,m,new T.CylinderGeometry(r,r,d,24).rotateZ(Math.PI/2));
    }
    const cord=new T.Mesh(new T.CylinderGeometry(.0022,.0022,1,6),accent);
    root.add(cord);
    ends.push({side,limb,tip,cord});
  }
  const arrow=group(root);
  add(arrow,metal,new T.CylinderGeometry(.007,.007,.67,10).rotateX(Math.PI/2).translate(0,0,-.335));
  for(const s of [-1,1]) {
    pad(arrow,accent,s*.006,0,-.325,.004,.006,.63);
    pad(arrow,gold,0,s*.012,-.069,.006,.018,.084,-s*.12);
  }
  add(arrow,accent,new T.ConeGeometry(.027,.088,6).rotateX(-Math.PI/2).translate(0,0,-.699));
  for(const [parent,batch] of batches) for(const [mat,parts] of batch) parent.add(new T.Mesh(mergeGeometries(parts),mat));
  const left=new T.Vector3(),right=new T.Vector3(),nock=new T.Vector3();
  root.userData.muzzle=-.73;
  const tip=group(arrow,0,0,-.735);
  root.userData.bow={left,right,tip,open:0,draw:1,pose};
  const ease=T.MathUtils.smoothstep;
  function pose(cycle,reload,zoom,inspect,loaded) {
    const p=reload>0 ? reload : cycle;
    const release=1-ease(p,0,.067);
    const pull=ease(p,.425,.935);
    const reach=ease(p,.09,.25)-ease(p,.32,.51);
    const draw=release+pull;
    const ring=Math.sin(p*52)*Math.exp(-p*10)*(1-release);
    const show=ease(inspect,0,.28)-ease(inspect,.7,1);
    root.userData.bow.draw=draw;
    // Keep the upper ribbon to the left of the HUD and draw below the camera.
    handle.rotation.z=.34+.24*zoom+.42*show;
    handle.position.x=-.052-.101*zoom;
    handle.position.z=-.407-.048*draw+.026*reach;
    handle.updateMatrix();
    left.set(-.008,-.063,.009).applyMatrix4(handle.matrix);
    nock.set((.168-.207*zoom)*draw*(1-.68*show),.036-.184*zoom,
      -.234+draw*(.289+.116*zoom)+.022*ring);
    const open=ease(p,0,.053)-ease(p,.27,.49);
    root.userData.bow.open=open;
    right.copy(nock);
    // Recover the hand before materializing the next arrow in the glove.
    const recover=(1-release)*(1-ease(p,.095,.325));
    right.z+=(.305+.116*zoom)*recover;
    right.x+=.025+.16*reach+(.172-.207*zoom)*recover;
    right.y-=.01+.178*reach+.03*recover;

    arrow.visible=(loaded||reload>0) && p>.32;
    arrow.scale.z=p>.32 ? ease(p,.32,.45) : 1;
    arrow.position.copy(nock);
    arrow.position.x+=.16*reach;
    arrow.position.y-=.178*reach;
    arrow.rotation.x=.22*reach;
    arrow.rotation.y=Math.atan2(nock.x+.039*zoom, nock.z-handle.position.z);
    // Aim the shaft through the same rest throughout the draw.
    arrow.rotation.x+=Math.atan2((.032+.078*zoom)-nock.y,
      Math.hypot(nock.x+.039*zoom,nock.z-handle.position.z));
    for(const {limb,tip,side,cord} of ends) {
      limb.rotation.x=side*(.22*draw+.072*ring);
      limb.updateMatrix();
      delta.copy(tip.position).applyMatrix4(limb.matrix).applyMatrix4(handle.matrix).sub(nock);
      cord.position.copy(nock).addScaledVector(delta,.5);
      cord.scale.y=delta.length();
      cord.quaternion.setFromUnitVectors(up,delta.normalize());
    }
  }
  return root;
}
