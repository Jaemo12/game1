// Forge — original first-person meshes. Coordinates are in art units relative
// to the existing glove rig. Each colour batch is merged per moving group.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const designs = {
  // palette, inlay, width, nose, back, grip, travel
  rifle:   [0x637581, 0xffa43e, 114, -826, 328,  48,  36],
  burst:   [0xbcb6a4, 0xff502c, 126, -762, 306,  50,  42],
  smg:     [0x397e81, 0x60ffda, 108, -635, 252,  75,  29],
  shotgun: [0xa24931, 0xffbb59, 134, -778, 366, 150,  58],
  sniper:  [0x637462, 0xc2f85b, 118, -935, 365, 106,  62],
  pistol:  [0x748499, 0x62dcff,  91, -435,  10,-101,  55],
  cannon:  [0xc0965b, 0xff683a, 113, -515,  27, -90,  66],
};

export function buildForge(ctx, project) {
  const out = {};
  for (const [id, spec] of Object.entries(designs)) out[id] = sculpt(id, spec, ctx, project);
  return out;
}

function sculpt(id, [paint, light, w, nose, back, grip, travel], ctx, project) {
  const short = id === 'pistol' || id === 'cannon', compact = id === 'smg';
  const twin = id === 'shotgun', scope = id === 'sniper', split = id === 'burst';
  const group = new T.Group();
  group.name = 'Forge_' + id;
  const sub = name => { const g = new T.Group(); g.name = name; group.add(g); return g; };
  const shell = sub('Carapace'), shuttle = sub('Shuttle');
  const panel = new T.MeshStandardMaterial({color:paint, metalness:.48, roughness:.39,
    normalMap:ctx.mats.steel.normalMap, normalScale:new T.Vector2(.46,.46)});
  const shadow = new T.MeshStandardMaterial({color:0x171b22,metalness:.24,roughness:.61});
  const { metal, steel, dark } = ctx.mats, glow = ctx.accent(light);
  const bins = new Map();
  function add(parent, mat, geo) {
    if (!bins.has(parent)) bins.set(parent,new Map());
    const batch = bins.get(parent);
    if (!batch.has(mat)) batch.set(mat,[]);
    batch.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
  }
  // Clipped corners and a second bevel catch the two studio rim lights.
  function slab(parent,mat,x,y,z,width,h,d,cut=4,tilt=0,roll=0) {
    const a=width/2, b=h/2, k=Math.min(cut,a*.86,b*.86);
    const path=new T.Shape();
    path.moveTo(-a+k,-b);
    for(const [u,v] of [[a-k,-b],[a,-b+k],[a,b-k],[a-k,b],[-a+k,b],[-a,b-k],[-a,-b+k]]) path.lineTo(u,v);
    path.closePath();
    const r=Math.min(1.6,k*.34,d*.15);
    const g=new T.ExtrudeGeometry(path,{depth:d-2*r,bevelThickness:r,bevelSize:r,bevelSegments:1});
    g.translate(0,0,-d/2+r).rotateX(tilt).rotateZ(roll).translate(x,y,z);
    add(parent,mat,g);
  }
  function disc(parent,mat,x,y,z,r,d,side=false) {
    const g=new T.CylinderGeometry(r,r,d,16);
    if(side) g.rotateZ(Math.PI/2); else g.rotateX(Math.PI/2);
    add(parent,mat,g.translate(x,y,z));
  }
  const y=short?48:15, face=short?back:split?142:compact?110:96;
  const front=short?nose+14:compact?-330:split?-282:-238;
  const top=y+(short?46:60);
  slab(shell,shadow,0,-73,grip,65,178,94,14,-.18);
  for(let i=0;i<5;i++) slab(shell,dark,0,-54-i*20,grip+i*3,69,10,98,4,-.18);
  slab(shell,metal,0,y-37,(front+face)/2,w*.81,82,face-front,16);
  slab(shuttle,metal,0,y,(front+face)/2,w,short?88:114,face-front,19);
  slab(shuttle,panel,0,top-21,(front+face)/2,w+4,39,face-front-14,13);
  slab(shuttle,steel,0,top-4,front+48,w-18,10,64,4);
  // The rear face is visible for most of the match. Recessed stacked
  // chevrons and the narrow exposed edge repeat on every silhouette.
  slab(shuttle,dark,0,y+5,face+3,w-9,short?72:92,12,14);
  slab(shuttle,shadow,0,y+6,face+10,w-27,55,5,11);
  for(const s of [-1,1]) {
    for(let i=0;i<2;i++) slab(shuttle,i?steel:glow,s*13,y+14-i*14,face+14,26,5,3,1,0,s*.42);
    const side=s*(w/2+3);
    slab(shuttle,panel,side,y-9,face-78,7,52,135,3);
    slab(shuttle,dark,side+s*5,y-10,face-76,4,25,90,2);
    for(let i=0;i<3;i++) slab(shuttle,i===2?glow:steel,side+s*8,y-10,face-54-i*20,3,18,9,1,-.45);
    for(const z of [face-17,face-137,front+24]) {
      disc(shuttle,steel,side+s*5,y-7,z,6,5,true);
      disc(shuttle,shadow,side+s*8,y-7,z,3,2,true);
    }
    for(let i=0;i<(compact?3:5);i++) slab(shuttle,shadow,side,y+10,front+51+i*20,7,34,10,2,.36);
    slab(shuttle,glow,s*(w/2-10),top+1,face-68,4,3,91,1);
  }
  // Break up the upper plane with separate crests. Keep all the details
  // below the sight window, including during the shuttle animation.
  const mid=(front+face)/2;
  if (split) {
    for (const side of [-1,1]) {
      slab(shuttle,metal,side*48,top+5,mid,27,29,face-front-48,9);
      slab(shuttle,glow,side*48,top+20,face-52,11,3,43,1);
      for(let i=0;i<6;i++) slab(shuttle,dark,side*48,top+20,face-88-i*13,20,3,7,1);
    }
    slab(shuttle,shadow,0,top,face-94,56,10,137,3);
    for(let i=0;i<3;i++) slab(shuttle,panel,0,top+6,face-54-i*19,41,4,11,1);
  } else if (twin) {
    for(let i=0;i<5;i++) {
      slab(shuttle,dark,0,top-12,face-26-i*35,w+15,64,23,25);
      slab(shuttle,metal,0,top+19,face-26-i*35,w-44,5,14,2);
    }
  } else if(compact) {
    slab(shuttle,dark,0,top,mid,63,17,face-front-28,7);
    for(let i=0;i<9;i++) slab(shuttle,i<2?glow:metal,0,top+10,face-41-i*17,42,6,9,2);
    for(const side of [-1,1]) disc(shuttle,panel,side*57,y+11,face-56,18,129);
  } else {
    const d=short?face-front-45:208;
    slab(shuttle,dark,0,top,face-d/2-19,w*.59,14,d,6);
    slab(shuttle,metal,0,top+7,face-d/2-18,w*.4,6,d-12,2);
    for(let i=0;i<6;i++) slab(shuttle,shadow,0,top+11,face-42-i*14,w*.35,4,8,1);
    if(id==='rifle') for(const side of [-1,1]) {
      slab(shuttle,metal,side*51,top-14,face-82,34,59,136,12,0,-side*.3);
      slab(shuttle,panel,side*54,top+10,face-82,27,15,121,5,0,-side*.3);
      slab(shuttle,glow,side*54,top+19,face-49,7,3,41,1);
    }
  }
  if(short) {
    slab(shuttle,dark,0,y,nose+14,w+6,94,26,19);
    slab(shell,panel,0,-22,nose+111,w*.77,39,161,9);
    if(id==='cannon') for(let i=0;i<3;i++) slab(shuttle,steel,0,y,nose+53+i*28,w+12,109,10,22);
  } else {
    const tail=back-face;
    slab(shell,shadow,0,-38,face+tail/2,w*.61,70,tail,15,.13);
    slab(shell,metal,0,-30,back-72,w*.69,62,145,19);
    slab(shell,panel,0,-2,back-89,w*.69,25,132,10);
    for(let i=0;i<5;i++) slab(shell,dark,0,12,back-50-i*18,w*.56,5,7,2);
    slab(shell,shadow,0,-73,back,w*.7,127,38,14);
    const end=nose+(scope?244:compact?56:106);
    disc(shell,dark,0,y,(nose+front)/2,32,front-nose);
    if(twin) disc(shell,metal,0,-34,(nose+front)/2,29,front-nose);
    const depth=front-end;
    slab(shell,metal,0,y-3,(front+end)/2,w*.79,87,depth,18);
    const n=split?2:compact?1:twin?4:3;
    for(let i=0;i<n;i++) {
      const z=end+depth*(i+.5)/n;
      slab(shell,i===1&&!split?dark:panel,0,y+5,z,w*(split?1.05:.88),split?117:92,depth/n-9,21);
      for(const s of [-1,1]) slab(shell,shadow,s*w*(split?.53:.45),y+6,z,6,18,depth/n*.64,2);
    }
    for(let i=0;i<3;i++) disc(shell,i===1?steel:metal,0,y,nose+15+i*21,43,16);
    slab(shell,dark,0,top-3,front-81,44,14,205,5);
    for(let i=0;i<8;i++) slab(shell,metal,0,top+6,front-6-i*22,51,8,13,3);
  }
  if(twin) {
    const sled=sub('Sled');
    slab(sled,shadow,0,-39,0,105,53,179,14);
    for(let i=-3;i<=3;i++) slab(sled,panel,0,-42,i*23,110,49,13,15);
    sled.position.z=-.36;
    group.userData.pump=sled;
  } else {
    const cell=sub('Cell'), z=short?grip+13:compact?-70:split?-169:-119;
    slab(cell,dark,0,-158,z,short?54:74,202,short?66:104,9);
    slab(cell,panel,0,-243,z,short?68:82,28,short?82:112,8);
    for(const s of [-1,1]) for(let i=-1;i<=1;i++) slab(cell,metal,s*(short?28:39),-154,z+i*19,6,116,8,2);
    const anchor=new T.Object3D();
    anchor.position.set(0,-.169,z*.001); cell.add(anchor);
    group.userData.mag=cell; group.userData.reloadAnchor=anchor;
  }
  const sight=top+(short?26:scope?70:49);
  if(scope) {
    disc(shell,metal,0,sight,-91,48,358);
    for(const z of [-267,74]) {
      disc(shell,dark,0,sight,z,66,71);
      disc(shell,panel,0,sight,z,68,18);
    }
    disc(shell,steel,0,sight,110,57,3);
    const lens=new T.MeshStandardMaterial({color:0x12384d,metalness:.64,roughness:.13,emissive:0x04121f});
    disc(shell,lens,0,sight,113,52,4);
    disc(shell,glow,0,sight,116,3,1);
    for(const side of [-1,1]) slab(shell,metal,side*49,sight-33,-91,14,47,176,6);
    slab(shell,metal,0,top+7,-91,66,40,198,8);
  } else {
    const mount=short?face-29:compact?-84:front+104;
    const arch=!short && !twin && !compact;
    const span=short?23:twin?31:split?51:41;
    for(const s of [-1,1]) {
      slab(shuttle,dark,s*span,sight-6,mount,12,short?31:arch?79:twin?44:62,38,4);
      slab(shuttle,glow,s*span,sight,mount+20,5,5,3,1);
    }
    if(!short) {
      if(arch) slab(shuttle,metal,0,sight+34,mount,span*2+10,10,38,4);
      if(compact) slab(shuttle,panel,0,sight+25,mount,96,13,46,5);
      if(twin) slab(shuttle,metal,0,top+12,mount,83,22,40,7);
      slab(shuttle,dark,0,top+6,mount,94,15,55,6);
    }
  }
  for(const [parent,batch] of bins) for(const [mat,parts] of batch) {
    const geo=mergeGeometries(parts).scale(.001,.001,.001);
    const mesh=new T.Mesh(project(geo,5),mat);
    parent.add(mesh);
  }
  group.userData.muzzle=nose*.001;
  group.userData.forge={panel,paint,shuttle,travel:travel*.001,flashY:y*.001};
  return {group,sightY:sight*.001,optic:!scope};
}
