import * as THREE from 'three';

// Sample once on static surfaces, in world coordinates so adjacent tiles agree.
export function makeSurfaceLight(map, high) {
  const { env, wallHeight, size } = map;
  const indoor = !env.openSky && !env.openSide;
  const spill = env.signs.map(([, color, x, y, z]) => ({ x, y, z, color: new THREE.Color(color) }));
  for (const [x,z,color] of env.lamps || []) spill.push({x,y:3.75,z,color:new THREE.Color(color).multiplyScalar(.72)});
  const cover = map.boxes.filter(b=>b.roof);
  const panelPitch = (size + 2) / (size / 4.8);
  const panel = (v) => Math.cos(2 * Math.PI * ((v + size / 2 + 1) / panelPitch - 0.25));
  const tint = new THREE.Color();
  const materials = new Map();
  // Distance to nearby corners, evaluated once per vertex. Ignore the
  // surface's own wall by sampling on the air side of its normal.
  const cells = new Map();
  const key = (x,z) => x*1024 + z;
  for (const b of map.boxes) {
    if (b.roof || b.y > .1 || b.h < 1) continue;
    const x0=b.x-b.w/2, x1=b.x+b.w/2, z0=b.z-b.d/2, z1=b.z+b.d/2;
    for (let i=Math.floor((x0-2)/4);i<=Math.floor((x1+2)/4);i++)
      for (let j=Math.floor((z0-2)/4);j<=Math.floor((z1+2)/4);j++) {
        const k=key(i,j);
        if (!cells.has(k)) cells.set(k,[]);
        cells.get(k).push({x0,x1,z0,z1,h:b.h});
      }
  }
  const none=[];
  function ambient(x,y,z,nx,nz) {
    let occ=0;
    for (const b of cells.get(key(Math.floor(x/4),Math.floor(z/4))) || none) {
      const dx=Math.max(0,b.x0-x,x-b.x1), dz=Math.max(0,b.z0-z,z-b.z1);
      if ((nx && Math.abs(x-(nx>0?b.x1:b.x0))<.01) ||
          (nz && Math.abs(z-(nz>0?b.z1:b.z0))<.01)) continue;
      const d2=dx*dx+dz*dz+Math.max(0,y-b.h+.3)**2;
      occ+=Math.max(0,1-d2/3.24)**2;
    }
    return 1-.14*Math.min(1.8,occ);
  }
  const wear = high && map.id !== 'facility' ? runoff(map.id) : null;

  return function shade(mesh) {
    const geo = mesh.geometry;
    if(geo.type==='PlaneGeometry' && mesh.rotation.x===-Math.PI/2) mesh.userData.floorLighting=true;
    const p = geo.attributes.position;
    const colors = new Float32Array(3 * p.count);
    const point = new THREE.Vector3();
    mesh.updateMatrix();
    for (let i = 0; i < p.count; i++) {
      const { x, y, z } = point.fromBufferAttribute(p, i).applyMatrix4(mesh.matrix);
      const base = geo.type === 'PlaneGeometry' ? 1 : 1 - 0.34 * Math.exp(-Math.abs(y) / 0.8);
      const normal = geo.attributes.normal;
      const box = geo.type === 'BoxGeometry';
      const nx=box ? normal.getX(i) : 0, nz=box ? normal.getZ(i) : 0;
      tint.setScalar(base * ambient(x,y,z,nx,nz));
      if (!indoor && y < 1) {
        for (const b of cover) {
          const gap = Math.max(Math.abs(x-b.x)-b.w/2, Math.abs(z-b.z)-b.d/2);
          if (gap >= 1.3) continue;
          const shade = 1-THREE.MathUtils.smoothstep(gap,-.65,1.3);
          tint.multiplyScalar(1-.28*shade);
          tint.g+=.025*shade;
          tint.b+=.065*shade;
          break;
        }
      }
      if (indoor) {
        // Plane faces down, so the lit quarter of the ceiling texture is at +Z.
        const pool = (1 + panel(x)) * (1 + panel(-z)) * 0.25;
        const falloff = 1 - 0.25 * Math.exp(-Math.abs(wallHeight - y) / 0.65);
        const poolLight=pool*pool;
        tint.multiplyScalar((.9+.24*pool)*falloff);
        // Cool strips in the lab, warm task lights over the factory floor.
        tint.r+=poolLight*(map.id==='foundry' ? .36 : .17);
        tint.g+=poolLight*.24;
        tint.b+=poolLight*(map.id==='foundry' ? .125 : .34);
      }
      for (const light of spill) {
        const d2 = (x - light.x) ** 2 + (z - light.z) ** 2 + (y - light.y) ** 2;
        if (d2 >= 36) continue;
        const k = 1.65 * (1 - d2 / 36) ** 2 / (1 + 0.2 * d2);
        tint.r += light.color.r * k;
        tint.g += light.color.g * k;
        tint.b += light.color.b * k;
      }
      tint.toArray(colors, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    // Some wall materials are also used by unsubdivided props.
    const mat = mesh.material;
    if (!materials.has(mat)) {
      const lit = mat.clone();
      lit.vertexColors = true;
      if (wear && geo.type === 'BoxGeometry') weatherWall(lit,wear);
      materials.set(mat, lit);
    }
    mesh.material = materials.get(mat);
  };
}

// Packed mask: streaks, mineral chips, cracks. One sample per wall pixel
// on High, generated once with a stable seed for each district.
function runoff(id) {
  const c=document.createElement('canvas');
  c.width=c.height=512;
  const g=c.getContext('2d');
  let seed=109+id.charCodeAt(0)*37+id.length;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  g.fillStyle='black'; g.fillRect(0,0,512,512);
  g.globalCompositeOperation='lighter';
  for(let i=0;i<160;i++) {
    const x=rand()*512, y=rand()*390, length=12+110*rand();
    const fade=g.createLinearGradient(x,y,x,y+length);
    fade.addColorStop(0,'#ff000000');fade.addColorStop(.1,'#ff000080');fade.addColorStop(1,'#ff000000');
    g.fillStyle=fade;
    g.fillRect(x,y,1+rand()*6,length);
  }
  g.fillStyle='#00ff00aa';
  for(let i=0;i<1250;i++) g.fillRect(rand()*512,512-512*rand()**3,rand()*4,rand()*2);
  if (!['sakura','foundry','forest'].includes(id)) {
    g.strokeStyle='#0000ffcc';
    for(let i=0;i<9;i++) {
      let x=60+380*rand(),y=30+350*rand();
      g.beginPath(); g.moveTo(x,y);
      for(let j=0;j<15;j++) g.lineTo(x+=rand()*11-5,y+=rand()*7);
      g.stroke();
    }
  }
  const tex=new THREE.CanvasTexture(c);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  return tex;
}
function weatherWall(mat,tex) {
  mat.customProgramCacheKey=()=> 'runoff-v2';
  mat.onBeforeCompile=sh=>{
    sh.uniforms.uWear={value:tex};
    sh.vertexShader='varying vec3 vWall;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vWall = (modelMatrix * vec4(position,1.)).xyz;`);
    sh.fragmentShader='varying vec3 vWall; uniform sampler2D uWear;\n'+sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 worn=texture2D(uWear,vec2(vWall.x+vWall.z,vWall.y)/4.).rgb;
      float damp=1.-smoothstep(.0,1.6,vWall.y);
      diffuseColor.rgb *= 1.-worn.r*(.19+.19*damp)-.44*worn.b;
      diffuseColor.rgb += vec3(.13,.115,.09)*worn.g*(.24+.76*damp);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-.18*worn.r*(.4+.6*damp)+.16*worn.g,.26,1.);`);
  };
}
