import { overhead } from './overhead.js';
import { mountainDistrict } from './mountains.js';
import { landscape } from './landscape.js';
import * as THREE from 'three';

// Name and mounting height. Local +Z faces out of the wall.
const styles = {
  split: [['Brownstone', 0], ['Condenser', 2.51], ['Shop', 0]],
  bazaar: [['Cedar', 0], ['Shutters', 1.06], ['Canopy', 3.08]],
  foundry: [['Loading', 0], ['Risers', 0], ['Exhaust', 3.34]],
  facility: [['Airlock', 0], ['Cabinet', 0], ['Frosted', 1.04]],
};

// Select exposed wall faces from the actual floor plan. Keep the same placement
// across clients, independent of the order in which the models finish loading.
export function wallBays(map) {
  const { grid, size, interiors, env } = map, cell = size / grid.length;
  const bays = [];
  for (let z = 0; z < grid.length; z++) for (let x = 0; x < grid.length; x++) {
    if (grid[z][x] !== '.' || interiors.some(r => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1)) continue;
    for (const [dx, dz] of [[0,1], [1,0], [0,-1], [-1,0]]) {
      if (grid[z - dz]?.[x - dx] !== '#') continue;
      const px = (x + 0.5 - dx / 2) * cell - size / 2, pz = (z + 0.5 - dz / 2) * cell - size / 2;
      const angle = Math.atan2(dx, dz);
      const clear = !map.reserved.has(x + ',' + z)
        && !env.signs.some(([, , sx, , sz]) => Math.hypot(sx - px, sz - pz) < 3.4)
        && !env.lamps.some(([lx, lz]) => Math.hypot(lx - px, lz - pz) < 2);
      const seed = Math.sin(x * 36.2 + z * 17.97 + dx * 19 + dz * 3) * 43758.54;
      bays.push({ px, pz, angle, clear, order: seed - Math.floor(seed) });
    }
  }
  return bays.sort((a,b) => a.order - b.order);
}

function instances(scene, name, geometry, material, bays) {
  if (!bays.length) return;
  const group = new THREE.InstancedMesh(geometry, material, bays.length);
  const m = new THREE.Matrix4();
  for (const [i, {px, pz, angle, y = 0}] of bays.entries()) {
    group.setMatrixAt(i, m.makeRotationY(angle).setPosition(px, y, pz));
  }
  group.name = name;
  group.receiveShadow = true;
  scene.add(group);
}

// Repeating skirting, service channels and stone courses, one draw per map.
function wainscot(scene, id, bays, cell) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const bar = (y, h, color) => { g.fillStyle = color; g.fillRect(0, y, 512, h); };
  const industrial = id === 'foundry' || id === 'facility';
  const [base, accent] = {
    split: ['#5e5147','#a48b74'], bazaar: ['#c99765','#207073'],
    foundry: ['#414752','#ef912a'], facility: ['#909ba8','#227894'],
  }[id];
  bar(0,256,base);
  if (industrial) {
    bar(0,9,'#25303b'); bar(9,3,'#c1c6c8'); bar(17,32,accent);
    bar(54,4,accent); bar(218,38,'#313946'); bar(218,3,'#bac1c4');
    for (const x of [0,256]) {
      g.fillStyle='#202732'; g.fillRect(x,0,3,218);
      for (const i of [x+12,x+244]) for (const j of [68,205]) {
        g.fillStyle='#353c45'; g.fillRect(i-3,j-3,6,6);
        g.fillStyle='#aab4be'; g.fillRect(i-2,j-2,4,3);
      }
      if (id === 'foundry') for(let i=0;i<8;i++){
        g.fillStyle='#202630'; g.fillRect(x+24+i*10,152,6,38);
        g.fillStyle='#777d80'; g.fillRect(x+25+i*10,190,6,2);
      }
    }
  } else {
    for (let row=0;row<3;row++) {
      bar(row*86,5,'#0005'); bar(row*86+5,3,'#fff3');
      g.fillStyle='#0004';
      for (let x=row%2*128;x<512;x+=256) g.fillRect(x,row*86,4,86);
    }
    bar(0,24,accent); bar(1,5,'#fff4'); bar(24,9,'#0006');
    if (id === 'bazaar') {
      bar(34,58,'#ffdda1');
      for (let x=0;x<512;x+=32) {
        g.save(); g.translate(x,63); g.rotate(Math.PI/4);
        g.fillStyle=accent; g.fillRect(-11,-11,22,22);
        g.fillStyle='#efbc73'; g.fillRect(-5,-5,10,10); g.restore();
      }
    }
  }
  const shade = g.createLinearGradient(0,0,0,256);
  shade.addColorStop(0,'#0000'); shade.addColorStop(0.76,'#0001'); shade.addColorStop(1,'#0008');
  bar(0,256,shade);
  const pixels = g.getImageData(0,0,512,256);
  for (let i=0;i<pixels.data.length;i+=4) {
    const noise = (Math.random()-.5)*(industrial ? 10 : 28);
    for(let j=0;j<3;j++) pixels.data[i+j]+=noise;
  }
  g.putImageData(pixels,0,0);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const h = industrial ? 1.03 : .54;
  instances(scene, 'Wall courses', new THREE.PlaneGeometry(cell,h).translate(0,h/2,.006),
    new THREE.MeshStandardMaterial({map, roughness:.77}), bays);
}

// Project a fine mottled finish in local elevation. The three models in a
// district share a single small texture, including their per-vertex paint.
function finishMap() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#eee'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3500; i++) {
    g.fillStyle = i % 3 ? '#fff6' : '#654f3c16';
    g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 9);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

export async function dressArchitecture(scene, map, load, high=true) {
  const bays = wallBays(map);

  // Paint can also go on interior walls above the room furniture.
  const paintable = wallBays({...map, interiors: []});
  const murals = [];
  for (const site of map.sites) {
    const bay = landmarkBay(map, site, paintable, murals);
    if (bay) {
      landmark(scene, map, site, bay);
      murals.push(bay);
    }
  }
  if (map.id==='sakura' || map.id==='frost') return mountainDistrict(scene,map,bays,murals,high);
  if (map.env.landscape) return landscape(scene,map,bays,murals,high);
  overhead(scene,map,high);
  wainscot(scene, map.id, bays, map.size / map.grid.length);
  const {scene: library} = await load('architecture/' + map.id + '.glb');
  const chosen = [];
  const modules = styles[map.id];
  for (const bay of bays) {
    if (!bay.clear || murals.some(b => Math.hypot(b.px-bay.px,b.pz-bay.pz) < 2.6) || chosen.some(b => Math.hypot(b.px-bay.px,b.pz-bay.pz) < 4.8)) continue;
    const [name, y] = modules[chosen.length % modules.length];
    chosen.push({...bay, name, y});
    if (chosen.length >= 33) break;
  }
  const finish = finishMap();
  for (const [name] of modules) {
    const mesh = library.getObjectByName(name);
    if (!mesh?.isMesh) throw new Error('Missing facade ' + name);
    const {position} = mesh.geometry.attributes;
    const uv = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
      uv[2*i] = (position.getX(i) + position.getZ(i) * 0.7) / 1.8;
      uv[2*i+1] = (position.getY(i) + position.getZ(i) * 0.3) / 1.8;
    }
    mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    mesh.material.map = finish;
    instances(scene, name, mesh.geometry, mesh.material, chosen.filter(b => b.name === name));
  }
}
// Place paint on a wall visible from the site centre. Test the whole segment
// against the floor plan so a nearby corridor doesn't get the site's symbol.
export function landmarkBay(map, site, bays, occupied) {
  const options = bays.filter(b => {
    if (occupied.some(o => Math.hypot(o.px-b.px, o.pz-b.pz) < 2.6)) return false;
    if (map.env.signs.some(([, ,x, ,z]) => Math.hypot(x-b.px,z-b.pz) < 3.4)) return false;
    const dx = site.x-b.px, dz = site.z-b.pz;
    const dist = Math.hypot(dx,dz);
    if (dist > map.size * 0.175 || dx*Math.sin(b.angle)+dz*Math.cos(b.angle) < dist*0.6) return false;
    for (let i=1; i<=16; i++) {
      const cx = Math.floor((b.px+dx*i/16+map.size/2)/(map.size/map.grid.length));
      const cz = Math.floor((b.pz+dz*i/16+map.size/2)/(map.size/map.grid.length));
      if (map.grid[cz]?.[cx] !== '.') return false;
    }
    return true;
  });
  const distance = b => Math.hypot(site.x-b.px,site.z-b.pz);
  return options.sort((a,b) => distance(a)-distance(b))[0];
}

function landmark(scene, map, site, bay) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const light = ['split','foundry','forest'].includes(map.id) || (map.id === 'facility' && site.name === 'A');
  const ink = light ? '#fff3d7' : '#233748';
  const color = {sakura:'#bd2738',frost:'#00538f',forest:'#ffad48',coast:'#00639b',split:'#ff7550',bazaar:'#117678',foundry:'#ff9b24',facility:'#027da1'}[map.id];
  g.translate(256,256);
  g.fillStyle = color;
  if (map.id === 'bazaar') {
    for (let i=0;i<8;i++) {
      g.rotate(Math.PI/4);
      g.beginPath(); g.moveTo(-53,-177); g.lineTo(0,-248); g.lineTo(53,-177); g.fill();
    }
  } else if (map.id === 'split') {
    g.strokeStyle = color; g.lineWidth = 21;
    g.beginPath(); g.arc(0,0,218,0,Math.PI*2); g.stroke();
    g.fillRect(-243,-12,62,24); g.fillRect(181,-12,62,24);
  } else {
    for (const side of [-1,1]) {
      g.fillRect(201*side-11,-219,22,438);
      g.fillRect(150*side-50,-219,100,22);
      g.fillRect(150*side-50,197,100,22);
      for(let i=0;i<5;i++) g.fillRect(i*34-80,side*208-11,23,22);
    }
  }
  g.fillStyle = ink;
  g.textAlign = 'center'; g.font = '900 370px Arial';
  g.fillText(site.name,0,131);
  g.clearRect(-156,12,312,8);
  for (let i=0;i<4800;i++) g.clearRect(Math.random()*512-256, Math.random()*512-256, 2, 2);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.28,2.28),
    new THREE.MeshStandardMaterial({map:texture, transparent:true, depthWrite:false, opacity:.9}));
  mesh.name = 'Site mural ' + site.name;
  mesh.position.set(bay.px+.03*Math.sin(bay.angle),map.id === 'split' ? 2.48 : map.env.openSky ? 3.45 : 4.06,bay.pz+.03*Math.cos(bay.angle));
  mesh.rotation.y = bay.angle;
  scene.add(mesh);
}
