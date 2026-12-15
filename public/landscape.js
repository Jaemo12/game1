import { breeze } from './weather.js';
// Seeded surface patterns and scenery for the outdoor districts. Scenery is
// batched by primitive and placed on solid cells or outside the playable area.
import * as T from 'three';

function random(seed) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

export function outdoorTexture(type) {
  const rand=random(811), c=document.createElement('canvas');
  c.width=c.height=512;
  const g=c.getContext('2d');
  const rect=(col,x,y,w,h)=>{ g.fillStyle=col;g.fillRect(x,y,w,h); };
  if(type==='timber') {
    rect('#45342a',0,0,512,512);
    for(let y=0;y<512;y+=32) {
      rect(['#906644','#946b4b','#845d41','#815937'][Math.floor(rand()*4)],0,y,512,30);
      rect('#c69568',0,y,512,1);
      for(let j=0;j<85;j++) rect(rand()<.5?'#381f141e':'#f8b87124',rand()*512,y+rand()*30,5+rand()*92,.4+rand());
      for(const x of [13,498]) rect('#392a22',x,y+11,3,3);
      const x=rand()*512;
      for(let r=1;r<6;r++) {
        g.strokeStyle='#4f2f2040';g.beginPath();g.ellipse(x,y+15,r*3,r,0,0,7);g.stroke();
      }
    }
  } else if(type==='pavers') {
    rect('#948375',0,0,512,512);
    for(let y=0;y<512;y+=64) for(let x=-128+(y%128?64:0);x<512;x+=128) {
      rect(['#d3b590','#dcc8aa','#c9af93','#d7bd9f'][Math.floor(rand()*4)],x+1,y+1,126,62);
      rect('#efe1c8',x+2,y+1,123,1);
      rect('#b39a84',x+1,y+61,126,2);
    }
  } else rect('#f0ece1',0,0,512,512);
  for(let i=0;i<1600;i++) rect(rand()<.5?'#61462709':'#ffffff10',rand()*512,rand()*512,rand()*22,rand()*11);
  const data=g.getImageData(0,0,512,512), pix=data.data;
  for(let i=0;i<pix.length;i+=4) {
    const grain=(rand()-.5)*24;
    for(let k=0;k<3;k++) pix[i+k]+=grain;
  }
  g.putImageData(data,0,0);
  const map=new T.CanvasTexture(c);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  // Wrap the differences across the seam so repeated courses stay continuous.
  const normal=document.createElement('canvas');
  normal.width=normal.height=512;
  const ctx=normal.getContext('2d'), field=ctx.createImageData(512,512);
  const value=(x,y)=>pix[4*((y&511)*512+(x&511))];
  for(let y=0;y<512;y++) for(let x=0;x<512;x++) {
    const i=4*(y*512+x);
    field.data[i]=128+(value(x-1,y)-value(x+1,y))*.67;
    field.data[i+1]=128+(value(x,y+1)-value(x,y-1))*.67;
    field.data[i+2]=255; field.data[i+3]=255;
  }
  ctx.putImageData(field,0,0);
  const normalMap=new T.CanvasTexture(normal);
  normalMap.wrapS=normalMap.wrapT=T.RepeatWrapping;
  return {map,normalMap};
}

// Each tier has an irregular, scalloped edge with drooping branch tips.
function boughs(n) {
  const points=[],faces=[];
  for(let i=0;i<n;i++) {
    const a=i*2*Math.PI/n, s=Math.sin(a),c=Math.cos(a);
    const r=(i%2?.54:.32)+.08*Math.sin(23*i);
    points.push(s*r,(i%2?-.42:-.22)+.09*Math.sin(7*i),c*r,
      s*r*.54,.03+Math.cos(i*7)*.12,c*r*.54,0,.56,0,0,-.18,0);
    const j=i*4,k=(j+4)%(n*4);
    faces.push(j,k,j+1,k,k+1,j+1,j+1,k+1,j+2,j,j+3,k);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}

export function landscape(scene,map,bays,murals,high) {
  const forest=map.id==='forest', rand=random(forest?3157:7741), h=map.wallHeight;
  const primitive={
    beam:new T.BoxGeometry(), rock:high?new T.DodecahedronGeometry(.5):new T.IcosahedronGeometry(.5),
    pine:boughs(high?24:12), distant:new T.ConeGeometry(.5,1,7), cap:new T.ConeGeometry(.5,1,12), pole:new T.CylinderGeometry(.43,.5,1,10),
    leaf:new T.OctahedronGeometry(.5),
  };
  const batches=new Map(), dummy=new T.Object3D();
  function add(kind,col,x,y,z,w,height,d,angle=0,pitch=0,roll=0) {
    if(!batches.has(kind)) batches.set(kind,[]);
    dummy.position.set(x,y,z);dummy.rotation.set(pitch,angle,roll,'YXZ');dummy.scale.set(w,height,d);dummy.updateMatrix();
    batches.get(kind).push([dummy.matrix.clone(),col]);
  }
  function fir(x,z,size,y=0) {
    add('pole',0x533b2b,x,y+size*.43,z,size*.049,size*.86,size*.049);
    for(let i=0;i<6;i++) {
      const r=size*(.39-i*.047);
      // Keep the random stream identical on every graphics setting.
      const angle=rand()*6, tilt=rand()*.12;
      const distant=!high && y===0;
      if(distant && i%2) continue;
      add(distant?'distant':'pine',[0x153932,0x1a4739,0x245340,0x306648,0x407651,0x58804d][i],x,y+size*(.39+.105*i),z,r,size*(distant?.48:.34-i*.018),r,angle,tilt);
    }
  }
  function palm(x,z,size) {
    add('pole',0x97704c,x,size/2,z,.38,size,.38);
    for(let j=0;j<11;j++) {
      const angle=j*2.4, slope=j%3*.32-.1;
      for(let k=0;k<3;k++) {
        const r=.44+.78*k;
        add('leaf',[0x246544,0x528640,0x759444][j%3],x+Math.sin(angle)*r,size+r*slope-k*k*.29,z+Math.cos(angle)*r,.76,.26,1.65,angle,k*.53-slope);
      }
    }
  }
  for(let i=0;i<65;i++) {
    const a=i*2.4, r=80+rand()*46;
    if(!forest && Math.cos(a)>.44) continue;
    add('rock',forest?0x547472:0xc6a887,Math.cos(a)*r,-7,Math.sin(a)*r,32+rand()*34,32+rand()*48,48,a,.2);
  }
  if(forest) {
    for(let i=0;i<120;i++) {
      const a=i*2.4,r=(50+rand()*15)/Math.max(Math.abs(Math.sin(a)),Math.abs(Math.cos(a)));
      fir(Math.cos(a)*r,Math.sin(a)*r,10+rand()*17);
    }
  } else {
    add('beam',0x139cac,150,-1.4,0,205,1,400);
    for (const [z,len] of [[-21,12],[0,18]]) {
      add('beam',0x13548b,47.77,.98,z,.54,.09,len);
      for(let j=0;j<=len;j+=3) add('beam',0xf5e8d7,47.73,.62,z-len/2+j,.62,1.23,.4);
    }
    for(let i=0;i<190;i++) add('beam',i%2?0x42bfcb:0x258ea2,49+rand()*120,-.88,rand()*150-75,.14,.06,rand()*10+1);
    for(const [x,z] of [[79,-31],[105,23],[129,-5]]) {
      add('rock',0xba9e7c,x,-2,z,24,13,19);
      for(let i=0;i<4;i++) add('beam',0xffeed9,x+rand()*6,5,z+rand()*8,4,rand()*7+2,4);
    }
    // Striped lighthouse on the breakwater, visible over the rooftops.
    add('rock',0x887767,67,-1,-6,13,8,14);
    for(let i=0;i<5;i++) add('pole',i%2?0xc84129:0xfff3d5,67,4+i*3.1,-6,5-i*.35,3.2,5-i*.35);
    add('pole',0x123752,67,18.2,-6,5.7,.6,5.7);
    add('pole',0xf3c069,67,19.6,-6,3.2,2.3,3.2);
    add('cap',0x165383,67,21.6,-6,5,2,5);
  }
  const blue=0x13548b,trim=forest?0x453327:blue, roof=forest?0x274435:0xc46843;
  for (const b of map.boxes) {
    if(b.h!==h||b.y) continue;
    add('beam',roof,b.x,h+.09,b.z,b.w+.35,.21,b.d+.35);
    if(forest || b.w>24 || b.d<6) continue;
    const rise=1+rand()*3;
    add('beam',rand()<.5?0xffecd2:0xf3e3cb,b.x,h+rise/2,b.z,b.w-.6,rise,b.d-.6);
    add('beam',roof,b.x,h+rise,b.z,b.w-.27,.23,b.d-.27);
  }
  const boardX=forest?3:0,boardZ=33;
  trailBoard(scene,forest,boardX,boardZ);
  const trees=[];
  for(const bay of bays) {
    const {px,pz,angle:a,clear}=bay, sn=Math.sin(a),cs=Math.cos(a);
    const local=(kind,col,x,y,z,w,t,d,tilt=0)=>add(kind,col,px+x*cs+z*sn,y,pz-x*sn+z*cs,w,t,d,a,tilt);
    local('beam',forest?0x493d2d:0x2d71a2,0,.29,.024,3,.58,.052);
    local('beam',trim,0,.62,.048,3,.092,.1);
    if(Math.abs(px-boardX)<3.1 && pz===boardZ && cs>.9) continue;
    const tx=px-sn*1.5,tz=pz-cs*1.5;
    if(rand()<(forest?.29:.08) && trees.every(([x,z])=>Math.hypot(x-tx,z-tz)>(forest?5:10))) {
      trees.push([tx,tz]);
      if(forest) {
        fir(tx,tz,8+rand()*8,h-1.05);
        for(let i=0;i<4;i++) {
          const t=i*1.56;
          add('rock',i%2?0x536642:0x687e47,tx+.8*Math.cos(t),h+.33,tz+.8*Math.sin(t),2.2,1.42,2.2,t);
        }
      }
      else if(tx<42) palm(tx,tz,8+rand()*2.5);
    }
    if(forest) {
      for(let k=0;k<7;k++) {
        const x=rand()*2.8-1.4;
        local('leaf',k%2?0x728c39:0x485d28,x,.14,.17,.19,.23+rand()*.34,.24,rand());
        if(k%3===0) local('rock',0x737364,x,.07,.23,.38,.23,.35);
      }
      if(rand()<.56) local('beam',trim,1.4,h/2,.068,.16,h,.16);
    }
    if(forest && rand()<.48) {
      const x=rand()*2-1;
      for(let i=0;i<11;i++) {
        const t=i*.57;
        local('leaf',i%2?0x698f39:0x547034,x+.3*Math.cos(t),.22+rand()*.12,.41+.24*Math.sin(t),.17,.62,.14,t*.16);
      }
      for(let i=0;i<4;i++) local('rock',0xffc047,x+.55*rand()-.28,.48+rand()*.11,.41+rand()*.1,.12,.094,.12);
    }
    if(!clear || murals.some(m=>Math.hypot(m.px-px,m.pz-pz)<2.7)) continue;
    const pick=rand();
    if(pick<.14) {
      local('beam',trim,0,1.31,.045,1.66,2.62,.1);
      for(let j=0;j<7;j++) local('beam',forest?0x77543c:0x226394,(j-3)*.21,1.23,.108,.195,2.44,.04);
      local('pole',0xd8a258,.49,1.12,.15,.088,.34,.09);
      local('beam',roof,0,2.79,.29,2.08,.14,.78,.17);
    } else if(pick<.38) {
      const y=forest?2.62:3.26;
      local('beam',trim,0,y,.06,1.67,1.7,.12);
      for(const x of [-.36,.36]) for(const t of [-.37,.37])
        local('beam',forest?0xe2af6b:0x284353,x,y+t,.13,.654,.66,.04);
      for(const s of [-1,1]) {
        local('beam',trim,s*1.1,y,.07,.48,1.64,.12);
        for(let j=0;j<8;j++) local('beam',forest?0x795631:0x357bad,s*1.1,y-.66+j*.19,.14,.43,.12,.044,.25);
      }
      local('beam',forest?trim:0xe1c9a7,0,y-.88,.13,1.93,.14,.33);
      if(!forest && rand()<.5) {
        for(let j=0;j<9;j++) local('beam',j%2?0xf4e3c1:0xcf4d30,(j-4)*.31,y+.9,.58,.31,.085,1.35,.33);
        for(const side of [-1,1]) local('beam',0x6b4535,side*1.14,y+.59,.44,.065,.074,1,-.61);
      }
    }
    if(rand()<(forest?.3:.23)) {
      for(let j=0;j<15;j++) {
        const x=rand()*2.6-1.3, y=h-rand()*.78-.55*Math.cos(x*2);
        local('rock',j%2?0x356337:0x628140,x,y,.14,.88,.78,.66);
        if(!forest) local('rock',j%2?0xc52769:0xf65b9c,x,y+.04,.42,.67,.54,.41);
      }
    }
  }
  const mat=new T.MeshStandardMaterial({roughness:.91,flatShading:true});
  const moving=breeze(mat);
  for(const [kind,items] of batches) {
    const mesh=new T.InstancedMesh(primitive[kind],['pine','distant','leaf'].includes(kind)?moving:mat,items.length);
    mesh.name=map.name+' / '+kind;
    items.forEach(([matrix,col],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(col));});
    mesh.receiveShadow=true;
    mesh.castShadow=kind==='pine' || (high && (kind==='leaf' || kind==='beam'));
    scene.add(mesh);
  }
}

// A local landmark doubles as a left/right guide at the south entrance.
function trailBoard(scene,forest,x,z) {
  const c=document.createElement('canvas');c.width=768;c.height=384;
  const g=c.getContext('2d');
  const cream='#ffecc1', dark=forest?'#143c36':'#124781';
  g.fillStyle=dark;g.fillRect(0,0,768,384);
  g.strokeStyle=cream;g.lineWidth=6;g.strokeRect(12,12,744,360);
  g.save();g.beginPath();g.rect(20,20,728,211);g.clip();
  g.fillStyle=forest?'#7eaa9a':'#64c9dc';g.fillRect(20,20,728,211);
  g.fillStyle='#ffc05b';g.beginPath();g.arc(384,129,92,0,Math.PI*2);g.fill();
  function poly(color,pts) {
    g.fillStyle=color;g.beginPath();for (const [x,y] of pts)g.lineTo(x,y);g.closePath();g.fill();
  }
  if(forest) {
    poly('#395c55',[[0,232],[172,76],[254,159],[333,100],[420,186],[532,54],[760,232]]);
    poly(cream,[[460,139],[532,54],[618,120],[538,92],[518,124],[509,108]]);
    for(let i=0;i<22;i++) {
      const p=i*37,y=155-66*Math.cos(i*2);
      poly(dark,[[p-45,234],[p,y],[p+45,234]]);
    }
  } else {
    poly(cream,[[374,35],[374,185],[246,185]]);
    poly('#ef683f',[[392,65],[392,185],[492,185]]);
    poly(dark,[[224,193],[526,193],[479,230],[270,230]]);
    for(let j=0;j<3;j++) for(let i=0;i<14;i++) {
      g.fillStyle=['#2478a0','#369ab8',dark][j];g.beginPath();g.arc(i*62,225+j*13,43,0,7);g.fill();
    }
  }
  g.restore();
  g.fillStyle=cream;g.textAlign='center';g.font='bold 62px Arial';
  g.fillText(forest?'PINEWATCH':'PORTO AZUL',384,307);
  g.font='bold 29px Arial';
  g.fillText(forest?'←  A   LODGE                 MILL   B  →':'←  A   PLAZA                  PORT   B  →',384,349);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const board=new T.Mesh(new T.PlaneGeometry(5.25,2.625),new T.MeshStandardMaterial({map,roughness:.8}));
  board.position.set(x,2.37,z+.18);scene.add(board);
}
