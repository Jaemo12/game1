// Room interiors: every big room in a layout gets a theme (office, server room, library, kitchen...), which sets its
// floor, its wall paint and a few pieces of furniture against the walls. Floors and wall paint for a room are merged
// into one mesh each, so a room costs about two draw calls plus its furniture.
import * as THREE from 'three';

// ------------------------------------------------------------------ textures drawn in code (small, cached)
const texCache = new Map();
function canvasTex(key, size, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const shade = (hex, k) => { const c = new THREE.Color(hex).multiplyScalar(k); return `#${c.getHexString()}`; };
function speckle(g, s, base, amount, n = 2500) {
  for (let i = 0; i < n; i++) { g.fillStyle = shade(base, 1 + (rnd() - 0.5) * amount); g.fillRect(rnd() * s, rnd() * s, 2, 2); }
}
// Each floor texture covers `tile` metres.
const FLOORS = {
  carpet: (c) => ({ tile: 2, map: canvasTex('carpet' + c, 256, (g, s) => { g.fillStyle = shade(c, 1); g.fillRect(0, 0, s, s); speckle(g, s, c, 0.35, 9000); }) }),
  wood: (c) => ({ tile: 3, map: canvasTex('wood' + c, 512, (g, s) => {
    const w = s / 6;
    for (let i = 0; i < 6; i++) {
      const off = (i % 2) * s * 0.5;
      for (let j = -1; j < 2; j++) {
        g.fillStyle = shade(c, 0.85 + rnd() * 0.3); g.fillRect(i * w, off + j * s, w, s);
        for (let k = 0; k < 14; k++) { g.fillStyle = shade(c, 0.75 + rnd() * 0.2); g.fillRect(i * w + rnd() * w, off + j * s, 1, s); } // grain
      }
      g.fillStyle = shade(c, 0.45); g.fillRect(i * w, 0, 2, s); g.fillRect(i * w, off % s, w, 2);
    }
  }) }),
  tiles: (a, b) => ({ tile: 2.4, map: canvasTex('tiles' + a + b, 256, (g, s) => {
    const n = 4, w = s / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = shade((i + j) % 2 ? a : b, 0.95 + rnd() * 0.1); g.fillRect(i * w, j * w, w, w); }
    g.fillStyle = 'rgba(0,0,0,0.35)'; for (let i = 0; i <= n; i++) { g.fillRect(i * w - 1, 0, 2, s); g.fillRect(0, i * w - 1, s, 2); }
  }) }),
  concrete: (c) => ({ tile: 4, map: canvasTex('concrete' + c, 256, (g, s) => { g.fillStyle = shade(c, 1); g.fillRect(0, 0, s, s); speckle(g, s, c, 0.25, 6000); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, s, 2); g.fillRect(0, 0, 2, s); }) }),
  grating: (c) => ({ tile: 1.2, map: canvasTex('grate' + c, 128, (g, s) => {
    g.fillStyle = shade(c, 0.5); g.fillRect(0, 0, s, s);
    g.fillStyle = shade(c, 1.1); for (let i = 0; i < s; i += 16) { g.fillRect(i, 0, 5, s); g.fillRect(0, i, s, 5); }
  }) }),
  stone: (c) => ({ tile: 3, map: canvasTex('stone' + c, 256, (g, s) => {
    for (let y = 0, row = 0; y < s; y += 42, row++) for (let x = -((row % 2) * 30); x < s; x += 60) {
      g.fillStyle = shade(c, 0.85 + rnd() * 0.3); g.fillRect(x + 2, y + 2, 56, 38);
    }
  }) }),
};
const plaster = () => canvasTex('plaster', 256, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); speckle(g, s, 0xffffff, 0.12, 5000); });
const books = () => canvasTex('books', 256, (g, s) => {
  const cols = ['#8a2a2a', '#2a4a8a', '#2a6a3a', '#b08a3a', '#5a2a6a', '#d8d0c0', '#3a3a3a'];
  for (let y = 0; y < s; y += 64) for (let x = 0; x < s;) { const w = 6 + rnd() * 10; g.fillStyle = cols[Math.floor(rnd() * cols.length)]; g.fillRect(x, y + 8 + rnd() * 10, w - 1, 56); x += w; }
});
const leds = () => canvasTex('leds', 128, (g, s) => {
  g.fillStyle = '#0a0c10'; g.fillRect(0, 0, s, s);
  for (let y = 4; y < s; y += 8) { g.fillStyle = '#1a1e26'; g.fillRect(6, y, s - 12, 5); for (let x = 10; x < s - 10; x += 9) if (rnd() < 0.5) { g.fillStyle = rnd() < 0.7 ? '#3cff8a' : '#ffb020'; g.fillRect(x, y + 1, 3, 3); } }
});
const screenTex = (c) => canvasTex('screen' + c, 64, (g, s) => {
  g.fillStyle = '#0a1018'; g.fillRect(0, 0, s, s);
  for (let y = 6; y < s - 6; y += 6) { g.fillStyle = c; g.globalAlpha = 0.4 + rnd() * 0.6; g.fillRect(6, y, 10 + rnd() * 40, 3); }
  g.globalAlpha = 1;
});

// ------------------------------------------------------------------ photo textures (CC0 PBR pack from OpenGameArt)
// carpet, tiles, wallpaper, plaster and ceiling: colour, normal and roughness maps in public/textures.
const loader = new THREE.TextureLoader();
const photoCache = new Map();
function photo(name) {
  if (!photoCache.has(name)) {
    const load = (k, srgb) => { const t = loader.load(`./textures/${name}-${k}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    photoCache.set(name, { map: load('color', true), normalMap: load('normal'), roughnessMap: load('rough') });
  }
  return photoCache.get(name);
}
// Share the loaded images. Repetition belongs to the mesh, so rooms never
// need to clone a texture before its asynchronous image load completes.
function photoMat(name, tint, extra) {
  return new THREE.MeshStandardMaterial({ ...photo(name), color: tint, roughness: 1, normalScale: new THREE.Vector2(0.6, 0.6), ...extra });
}

function repeatUV(geometry, rx, ry) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry);
}

// A whole wall bay is one tile. Keep the trim at the same height across
// adjacent faces, even when a room has several separate door openings.
function wallFinish(theme) {
  const styles = {
    server: ['#414d60','#212b38','#4bc7de'], factory: ['#686d71','#30373d','#ec9d43'],
    storage: ['#928b77','#565245','#e5bc5b'], lab: ['#e0ebed','#9db5c1','#258d9d'],
    arcade: ['#392c52','#17162e','#ca699f'], market: ['#e5c492','#396968','#e9ad56'],
    classroom: ['#dce0c8','#437374','#e1ad70'], conference: ['#bdb5aa','#5c443d','#c69463'],
    library: ['#cfb693','#6e4430','#c3976a'], office: ['#d2cbbf','#646e72','#cc835f'],
  };
  if (!styles[theme]) return null;
  const [upper,lower,accent] = styles[theme];
  return canvasTex('face-' + theme, 512, g => {
    const rect = (x,y,w,h,c) => {g.fillStyle=c; g.fillRect(x,y,w,h);};
    rect(0,0,512,512,upper);
    rect(0,363,512,149,lower);
    const timber = ['library','conference','classroom'].includes(theme);
    const industrial = ['server','factory','storage'].includes(theme);
    if (timber) {
      for (let x=0;x<512;x+=16) {
        rect(x,363,3,149,'#12070266'); rect(x+3,363,1,149,'#fce5c578');
      }
    } else {
      const size = industrial ? 256 : 128;
      for (let x=0;x<512;x+=size) {
        rect(x,0,3,512,'#0c1c245c'); rect(x+3,0,2,512,'#ffffff30');
        for (let y=0;y<512;y+=size/2) {
          rect(x,y,size,2,'#0c1c2433');
          if (industrial) for (const i of [12,size-12]) rect(x+i,y+9,4,3,'#121d23aa');
        }
      }
    }
    rect(0,345,512,12,accent); rect(0,359,512,5,'#171b2866');
    rect(0,12,512,5,lower); rect(0,25,512,2,accent);
    if (industrial) {
      rect(0,96,512,18,lower); rect(0,110,512,4,'#13151b66');
      for(let i=0;i<14;i++) rect(24+i*7,388,4,25,'#10161c84');
    }
    if (theme === 'arcade' || theme === 'market') {
      for(let i=0;i<512;i+=64) {
        g.save(); g.translate(i+32,307); g.rotate(Math.PI/4);
        rect(-18,-18,36,36,accent); rect(-12,-12,24,24,upper); g.restore();
      }
    }
    // Separate noise sequence keeps furniture placement independent of material choice.
    for(let i=0;i<18000;i++) rect(Math.random()*512,Math.random()*512,2,1,i%2?'#fff1':'#0001');
  });
}

// ------------------------------------------------------------------ furniture
const matCache = new Map();
function mat(color, { rough = 0.75, metal = 0.05, map = null, glow = 0 } = {}) {
  const key = [color, rough, metal, map?.uuid, glow].join();
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, map, emissive: glow ? 0xffffff : 0, emissiveMap: glow ? map : null, emissiveIntensity: glow }));
  return matCache.get(key);
}
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
function box(g, w, h, d, x, y, z, m) {
  const b = new THREE.Mesh(boxGeo, m);
  b.scale.set(w, h, d); b.position.set(x, y + h / 2, z); b.castShadow = true; b.receiveShadow = true;
  g.add(b);
  return b;
}
const WOOD = 0x8a6040, METAL = 0x7a8088, DARK = 0x24272d;
// Each returns the collider footprint [width, depth, height] (in the piece's own space; it faces +z, back to the wall).
const FURNITURE = {
  desk(g) {
    box(g, 1.5, 0.05, 0.75, 0, 0.72, 0, mat(0xb89a78, { rough: 0.6 }));
    for (const x of [-0.7, 0.7]) box(g, 0.05, 0.72, 0.7, x, 0, 0, mat(DARK));
    box(g, 0.55, 0.36, 0.04, 0, 0.82, -0.2, mat(DARK));
    box(g, 0.5, 0.3, 0.01, 0, 0.85, -0.177, mat(0x0a1018, { map: screenTex('#6ad0ff'), glow: 0.8 }));
    box(g, 0.45, 0.45, 0.45, 0, 0, 0.6, mat(0x2a2e36));                    // chair
    box(g, 0.45, 0.5, 0.06, 0, 0.45, 0.82, mat(0x2a2e36));
    return [1.5, 1.6, 0.95];
  },
  cabinet(g) {
    box(g, 0.5, 1.3, 0.6, 0, 0, 0, mat(0x8a9098, { metal: 0.4, rough: 0.5 }));
    for (const y of [0.25, 0.65, 1.05]) box(g, 0.46, 0.02, 0.01, 0, y, 0.305, mat(DARK));
    return [0.5, 0.6, 1.3];
  },
  shelf(g) {
    for (const x of [-0.95, 0.95]) for (const z of [-0.28, 0.28]) box(g, 0.05, 2, 0.05, x, 0, z, mat(METAL, { metal: 0.6 }));
    for (const y of [0.1, 0.75, 1.4, 1.95]) box(g, 1.95, 0.04, 0.6, 0, y, 0, mat(METAL, { metal: 0.6 }));
    for (const y of [0.14, 0.79, 1.44]) for (let i = 0; i < 3; i++) if (rnd() < 0.8) {
      const w = 0.4 + rnd() * 0.2;
      box(g, w, 0.3 + rnd() * 0.25, 0.45, -0.6 + i * 0.6, y, 0, mat([0xa0825a, 0x8a6a42, 0x6a7a8a][Math.floor(rnd() * 3)], { rough: 0.9 }));
    }
    return [2, 0.6, 2];
  },
  bookshelf(g) {
    box(g, 1.8, 2.1, 0.4, 0, 0, 0, mat(0x5a3a22));
    for (const y of [0.15, 0.65, 1.15, 1.6]) box(g, 1.65, 0.42, 0.02, 0, y, 0.19, mat(0xffffff, { map: books(), rough: 0.9 }));
    return [1.8, 0.4, 2.1];
  },
  rack(g) {
    box(g, 0.7, 2.0, 0.9, 0, 0, 0, mat(0x14161a, { metal: 0.5, rough: 0.4 }));
    box(g, 0.6, 1.85, 0.01, 0, 0.08, 0.455, mat(0xffffff, { map: leds(), glow: 1.2 }));
    return [0.7, 0.9, 2];
  },
  couch(g) {
    const f = mat(0x4a5a72, { rough: 0.95 });
    box(g, 2.0, 0.42, 0.85, 0, 0, 0, f); box(g, 2.0, 0.5, 0.2, 0, 0.42, -0.33, f);
    for (const x of [-0.92, 0.92]) box(g, 0.18, 0.62, 0.85, x, 0, 0, f);
    box(g, 0.9, 0.38, 0.5, 0, 0, 1.0, mat(0x6a4a30));                       // coffee table
    return [2.0, 1.5, 0.9];
  },
  table(g) {
    box(g, 1.4, 0.05, 0.9, 0, 0.72, 0, mat(0xa0784e, { rough: 0.6 }));
    box(g, 0.1, 0.72, 0.1, 0, 0, 0, mat(DARK));
    for (const [x, z] of [[-0.85, 0], [0.85, 0]]) { box(g, 0.42, 0.45, 0.42, x, 0, z, mat(0x8a3a32)); box(g, 0.06, 0.45, 0.42, x + Math.sign(x) * 0.2, 0.45, z, mat(0x8a3a32)); }
    return [2.2, 0.9, 0.9];
  },
  longtable(g) {
    box(g, 3.2, 0.06, 1.2, 0, 0.72, 0, mat(0x3a2a1e, { rough: 0.5 }));
    for (const x of [-1.4, 1.4]) box(g, 0.08, 0.72, 1.0, x, 0, 0, mat(DARK));
    for (const x of [-1, 0, 1]) for (const z of [-0.85, 0.85]) box(g, 0.45, 0.48, 0.45, x, 0, z, mat(0x1e2026));
    return [3.2, 2.2, 0.9];
  },
  counter(g) {
    box(g, 2.4, 0.92, 0.7, 0, 0, 0, mat(0xd8d2c4, { rough: 0.6 }));
    box(g, 2.45, 0.05, 0.75, 0, 0.92, 0, mat(0x2a2a2e, { rough: 0.3, metal: 0.3 }));
    for (const x of [-0.7, 0.1, 0.8]) box(g, 0.3, 0.25, 0.3, x, 0.97, 0, mat([0xc0503a, 0xe8c040, 0x6a8a4a][Math.floor(rnd() * 3)]));
    return [2.45, 0.75, 1.0];
  },
  labbench(g) {
    box(g, 2.2, 0.9, 0.8, 0, 0, 0, mat(0xe8ecef, { rough: 0.5 }));
    box(g, 2.25, 0.05, 0.85, 0, 0.9, 0, mat(0x1a1c20, { rough: 0.3 }));
    for (const x of [-0.7, -0.4, 0.5]) box(g, 0.1, 0.25, 0.1, x, 0.95, 0, mat(0x8fd8ff, { rough: 0.1, glow: 0 }));
    box(g, 0.5, 0.35, 0.4, 0.9, 0.95, -0.1, mat(0x3a4048));
    return [2.25, 0.85, 1.0];
  },
  machine(g) {
    box(g, 2.0, 1.8, 1.4, 0, 0, 0, mat(0x5a626c, { metal: 0.6, rough: 0.45 }));
    box(g, 2.02, 0.15, 1.42, 0, 1.2, 0, mat(0xe0b020, { rough: 0.6 }));
    box(g, 0.5, 0.35, 0.02, -0.5, 0.8, 0.71, mat(0xffffff, { map: screenTex('#ffb020'), glow: 0.9 }));
    box(g, 0.25, 2.6, 0.25, 0.8, 0, -0.5, mat(0x7a8088, { metal: 0.6 }));
    return [2.0, 1.4, 1.8];
  },
  arcade(g) {
    const screen = canvasTex('sky-rally',256,g => {
      const sky = g.createLinearGradient(0,0,0,256);
      sky.addColorStop(0,'#211041'); sky.addColorStop(.54,'#e6459a'); sky.addColorStop(.55,'#21133c');
      g.fillStyle=sky; g.fillRect(0,0,256,256);
      g.fillStyle='#ffbd5a'; g.beginPath(); g.arc(128,125,47,0,Math.PI*2); g.fill();
      for (let j=0;j<5;j++) {g.fillStyle='#f35f87';g.fillRect(72,102+j*9,112,2+j);}
      g.fillStyle='#13203c';g.fillRect(0,140,256,116);
      g.strokeStyle='#27ddee'; g.lineWidth=2;
      for (let i=-8;i<=8;i++) {
        g.beginPath();g.moveTo(128+i*6,140);g.lineTo(128+i*54,256);g.stroke();
      }
      for(let i=0;i<7;i++){g.beginPath();g.moveTo(0,142+i*i*3);g.lineTo(256,142+i*i*3);g.stroke();}
      g.font='italic 900 35px Arial';g.fillStyle='white';g.fillText('SKY RALLY',30,50);
    });
    for (const x of [-.47,.47]) {
      box(g,.88,1.96,.73,x,0,-.08,mat(0x181828));
      box(g,.73,.61,.02,x,1.1,.295,mat(0xffffff,{map:screen,glow:1.2}));
      box(g,.91,.13,.82,x,1.84,-.05,mat(x<0?0xe941b3:0x24baca));
      box(g,.86,.11,.31,x,.93,.34,mat(0x383451));
      box(g,.075,.09,.075,x-.18,1.04,.40,mat(0xec3556));
    }
    return [1.85,1,1.97];
  },
  pallet(g) {
    box(g, 1.2, 0.14, 1.0, 0, 0, 0, mat(0xa0825a, { rough: 0.95 }));
    box(g, 0.55, 0.5, 0.45, -0.28, 0.14, -0.2, mat(0x9a7a52)); box(g, 0.55, 0.5, 0.45, 0.28, 0.14, 0.2, mat(0x8a6a42));
    box(g, 0.5, 0.45, 0.4, 0, 0.64, 0, mat(0xa0825a));
    return [1.2, 1.0, 1.1];
  },
  stall(g) {
    box(g, 2.2, 0.9, 0.9, 0, 0, 0, mat(0x8a6a42));
    for (const x of [-0.7, 0, 0.7]) box(g, 0.45, 0.2, 0.45, x, 0.9, 0, mat([0xd8402a, 0xe8b02a, 0x4a9a3a][Math.floor(rnd() * 3)], { rough: 0.9 }));
    for (const x of [-1.05, 1.05]) box(g, 0.06, 2.2, 0.06, x, 0, -0.4, mat(0x5a4028));
    box(g, 2.4, 0.06, 1.2, 0, 2.2, -0.1, mat(0xd8a040, { rough: 0.9 }));
    return [2.2, 0.9, 0.9];
  },
  plant(g) {
    box(g, 0.5, 0.45, 0.5, 0, 0, 0, mat(0x8a7a6a));
    const leaf = mat(0x3f8a4c, { rough: 0.95 });
    for (const [x, y, z, r] of [[0, 0.95, 0, 0.42], [0.18, 0.75, 0.1, 0.3], [-0.15, 0.8, -0.1, 0.32]]) {
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), leaf); s.position.set(x, y, z); s.castShadow = true; g.add(s);
    }
    return [0.5, 0.5, 0.45];
  },
};
// Things hung on walls (no collision): whiteboards, notice boards, screens.
const WALL_DECOR = {
  whiteboard: (g) => { box(g, 2.0, 1.1, 0.04, 0, 1.1, 0, mat(0xf2f2ee, { rough: 0.3 })); box(g, 2.06, 0.05, 0.08, 0, 1.08, 0.02, mat(METAL, { metal: 0.6 })); },
  noticeboard: (g) => { box(g, 1.4, 0.9, 0.03, 0, 1.3, 0, mat(0xa07850, { rough: 0.95 })); for (let i = 0; i < 5; i++) box(g, 0.25, 0.3, 0.01, -0.5 + i * 0.25, 1.4 + (rnd() - 0.5) * 0.4, 0.02, mat([0xffffff, 0xffe680, 0x9fd0ff][i % 3])); },
  screen: (g) => { box(g, 1.6, 0.9, 0.05, 0, 1.5, 0, mat(0x0a0c10)); box(g, 1.5, 0.8, 0.01, 0, 1.55, 0.03, mat(0xffffff, { map: screenTex('#6ad0ff'), glow: 1 })); },
  poster: (g) => { box(g, 0.7, 1.0, 0.01, 0, 1.4, 0, mat([0xd8402a, 0x2a6ad8, 0xe8b02a][Math.floor(rnd() * 3)], { rough: 0.9 })); },
};

// ------------------------------------------------------------------ themes
export const THEMES = {
  office: { floor: ['photo', 'carpet', 0xb8c0d0, 2.5], wall: 0xcfc8b8, trim: 0x5a5048, along: ['desk', 'desk', 'cabinet', 'plant', 'desk'], decor: ['whiteboard', 'noticeboard'] },
  server: { floor: ['photo', 'tiles', 0x4a505c, 2], wall: 0x3e4450, trim: 0x1a1d22, along: ['rack', 'rack', 'rack', 'rack', 'cabinet'], decor: ['screen'] },
  lab: { floor: ['photo', 'tiles', 0xc8ccd2, 2], wall: 0xe8ebee, trim: 0x7a8a9a, along: ['labbench', 'labbench', 'cabinet', 'shelf'], decor: ['whiteboard', 'screen'] },
  storage: { floor: ['concrete', 0x7a7670], wall: 0x8a8f96, trim: 0xd8b21c, along: ['shelf', 'pallet', 'shelf', 'pallet', 'shelf'], decor: [] },
  lounge: { floor: ['wood', 0x8a5a3a], wall: 0xffe8d0, wallTex: 'wallpaper', trim: 0x4a3020, along: ['couch', 'plant', 'table', 'plant'], decor: ['poster', 'screen'] },
  classroom: { floor: ['wood', 0x9a6a42], wall: 0xd8f0d0, wallTex: 'wallpaper', trim: 0x4a5a40, along: ['desk', 'desk', 'desk', 'bookshelf', 'plant'], decor: ['whiteboard', 'poster'] },
  library: { floor: ['wood', 0x6a4228], wall: 0xc89070, wallTex: 'wallpaper', trim: 0x2a1a10, along: ['bookshelf', 'bookshelf', 'bookshelf', 'table', 'bookshelf'], decor: [] },
  restaurant: { floor: ['tiles', 0xe2ddd0, 0x2a2a2a], wall: 0xa8443a, trim: 0x2a1a18, along: ['counter', 'table', 'table', 'plant'], decor: ['poster', 'noticeboard'] },
  arcade: { floor: ['photo', 'carpet', 0x8a5ab0, 2], wall: 0x2a2440, trim: 0xff2bd6, along: ['arcade', 'arcade', 'arcade', 'arcade', 'couch'], decor: ['poster', 'screen'] },
  market: { floor: ['stone', 0xb89a70], wall: 0xd2b080, trim: 0x8a5a30, along: ['stall', 'pallet', 'stall', 'plant'], decor: ['poster'] },
  factory: { floor: ['grating', 0x6a7078], wall: 0x6a7078, trim: 0xe0b020, along: ['machine', 'shelf', 'machine', 'pallet'], decor: ['screen'] },
  conference: { floor: ['photo', 'carpet', 0x9aa8b8, 2.5], wall: 0xbab2a2, trim: 0x3a3028, along: ['cabinet', 'plant', 'cabinet'], center: 'longtable', decor: ['screen', 'whiteboard'] },
};

// ------------------------------------------------------------------ build
// rooms: [{ x0, z0, x1, z1, theme }] in cells; grid: rows of '#', '.', 'w'; blocked: Set of 'x,z' cells to keep clear.
export function decorateRooms({ scene, shadeSurface, swapFor, rooms, grid, cell, half, height, blocked, addCollider }) {
  const N = grid.length;
  const at = (x, z) => (x < 0 || z < 0 || x >= N || z >= N ? '#' : grid[z][x]);
  const cx = (x) => -half + (x + 0.5) * cell;
  const added = [];
  seed = 7;
  rooms.forEach((r, ri) => {
    const T = THEMES[r.theme];
    if (!T) return;
    const w = (r.x1 - r.x0 + 1) * cell, d = (r.z1 - r.z0 + 1) * cell;
    const mx = cx(r.x0) - cell / 2 + w / 2, mz = cx(r.z0) - cell / 2 + d / 2;
    // floor
    let fmat, tile = T.floor[3];
    if (T.floor[0] === 'photo') fmat = photoMat(T.floor[1], T.floor[2] ?? 0xffffff, { polygonOffset: true, polygonOffsetFactor: -1 });
    else {
      const f = FLOORS[T.floor[0]](T.floor[1], T.floor[2]);
      tile = f.tile;
      fmat = new THREE.MeshStandardMaterial({ map: f.map, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1 });
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d, Math.ceil(w / 0.85), Math.ceil(d / 0.85)), fmat);
    floor.rotation.x = -Math.PI / 2; floor.position.set(mx, 0.006, mz); floor.receiveShadow = true;
    repeatUV(floor.geometry, w / tile, d / tile);
    shadeSurface(floor);
    scene.add(floor); added.push(floor);
    // wall paint + skirting: one merged mesh of quads on every wall face around the room
    const pos = [], uv = [], skirt = [];
    const quad = (arr, ax, az, bx, bz, y0, y1, uvs) => {
      arr.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
      if (uvs) { const L = Math.hypot(bx - ax, bz - az) / 3, H = (y1 - y0) / 3; uvs.push(0, 0, L, 0, L, H, 0, 0, L, H, 0, H); }
    };
    const inset = 0.02, h0 = 0.0, h1 = height - 0.02;
    for (let z = r.z0; z <= r.z1; z++) for (let x = r.x0; x <= r.x1; x++) {
      if (at(x, z) !== '.') continue;
      const X0 = cx(x) - cell / 2, X1 = cx(x) + cell / 2, Z0 = cx(z) - cell / 2, Z1 = cx(z) + cell / 2;
      if (at(x, z - 1) === '#') { quad(pos, X0, Z0 + inset, X1, Z0 + inset, h0, h1, uv); quad(skirt, X0, Z0 + inset * 2, X1, Z0 + inset * 2, 0, 0.16); }
      if (at(x, z + 1) === '#') { quad(pos, X1, Z1 - inset, X0, Z1 - inset, h0, h1, uv); quad(skirt, X1, Z1 - inset * 2, X0, Z1 - inset * 2, 0, 0.16); }
      if (at(x - 1, z) === '#') { quad(pos, X0 + inset, Z1, X0 + inset, Z0, h0, h1, uv); quad(skirt, X0 + inset * 2, Z1, X0 + inset * 2, Z0, 0, 0.16); }
      if (at(x + 1, z) === '#') { quad(pos, X1 - inset, Z0, X1 - inset, Z1, h0, h1, uv); quad(skirt, X1 - inset * 2, Z0, X1 - inset * 2, Z1, 0, 0.16); }
    }
    if (pos.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      const finish = wallFinish(r.theme);
      const wall = new THREE.Mesh(geo, finish
        ? new THREE.MeshStandardMaterial({ map: finish, side: THREE.DoubleSide, roughness: .72 })
        : T.wallTex === 'wallpaper'
        ? photoMat('wallpaper', T.wall, { side: THREE.DoubleSide })
        : photoMat('plaster', T.wall, { side: THREE.DoubleSide, map: plaster() }));
      const repeat = T.wallTex === 'wallpaper' ? 1.5 : 1.2;
      if (finish) repeatUV(geo, 3 / cell, 3 / (h1 - h0));
      else repeatUV(geo, repeat, repeat);
      shadeSurface(wall);
      wall.receiveShadow = true;
      scene.add(wall); added.push(wall);
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(skirt, 3));
      sg.computeVertexNormals();
      const sk = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: T.trim, roughness: 0.6, side: THREE.DoubleSide }));
      scene.add(sk); added.push(sk);
    }
    // furniture against the walls, away from doorways and anything that must stay clear
    const nearOpening = (x, z) => {
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, nz = z + dz;
        const outside = nx < r.x0 || nx > r.x1 || nz < r.z0 || nz > r.z1;
        if (outside && at(nx, nz) !== '#') return true;
      }
      return false;
    };
    const used = [];
    let k = 0, decorK = 0;
    const spots = [];
    for (let z = r.z0; z <= r.z1; z++) for (let x = r.x0; x <= r.x1; x++) {
      // Compact rooms have no long walls. Allow the bay next to a doorway
      // when a full 3 m cell separates the furniture from the passage.
      const compact = Math.min(w, d) <= 9;
      if (at(x, z) !== '.' || blocked.has(x + ',' + z) || (!compact && nearOpening(x, z))) continue;
      if (compact && [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz]) => {
        const nx = x + dx, nz = z + dz;
        return (nx < r.x0 || nx > r.x1 || nz < r.z0 || nz > r.z1) && at(nx,nz) !== '#';
      })) continue;
      const walls = [[0, -1, 0], [0, 1, Math.PI], [-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2]].filter(([dx, dz]) => at(x + dx, z + dz) === '#');
      if (walls.length === 1 || (compact && walls.length === 2)) spots.push([x, z, walls[0]]);
    }
    spots.sort((a, b) => ((a[0] * 7 + a[1] * 13 + ri) % 5) - ((b[0] * 7 + b[1] * 13 + ri) % 5));
    const maxPieces = Math.min(T.along.length, Math.max(2, Math.round((w * d) / 40)));
    for (const [x, z, [dx, dz, rot]] of spots) {
      if (k >= maxPieces) break;
      if (used.some(([ux, uz]) => Math.abs(ux - x) + Math.abs(uz - z) < 2)) continue;
      const kind = T.along[k % T.along.length];
      const gp = new THREE.Group();
      const [fw, fd, fh] = FURNITURE[kind](gp);
      // stand against the wall: back edge touching it
      const px = cx(x) + dx * (cell / 2 - fd / 2 - 0.05), pz = cx(z) + dz * (cell / 2 - fd / 2 - 0.05);
      gp.position.set(px, 0, pz); gp.rotation.y = rot;
      if (kind === 'stall') swapFor(gp, `props/market_stall_${k === 0 ? 'red' : 'green'}.glb`, 2.33, 2.31, .99);
      scene.add(gp); added.push(gp);
      const side = Math.abs(Math.sin(rot)) > 0.5;
      addCollider(px, pz, side ? fd : fw, side ? fw : fd, fh);
      used.push([x, z]); k++;
      // and something on the wall above / beside it sometimes
      if (kind !== 'stall' && kind !== 'arcade' && T.decor.length && decorK < 2 && kind !== 'shelf' && kind !== 'bookshelf' && kind !== 'rack' && (x + z) % 2 === 0) {
        const dg = new THREE.Group();
        WALL_DECOR[T.decor[decorK % T.decor.length]](dg);
        dg.position.set(cx(x) + dx * (cell / 2 - 0.04), 0.4, cx(z) + dz * (cell / 2 - 0.04)); dg.rotation.y = rot;
        scene.add(dg); added.push(dg); decorK++;
      }
    }
    const midCell = `${Math.round((r.x0 + r.x1) / 2)},${Math.round((r.z0 + r.z1) / 2)}`;
    if (T.center && w >= 10 && d >= 10 && !blocked.has(midCell)) { // a big table in the middle of large rooms
      const gp = new THREE.Group();
      const [fw, fd, fh] = FURNITURE[T.center](gp);
      gp.position.set(mx, 0, mz);
      scene.add(gp); added.push(gp);
      addCollider(mx, mz, fw, fd, fh);
    }
  });
  return added;
}
