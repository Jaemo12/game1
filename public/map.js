// Shared between the browser and the server.
//
// MAPS: each map has hand-designed tactical/arena architecture inspired by Valorant, Call of Duty, and Deadshot.io.
// Each box: x/z = center, y = bottom, w/h/d = size,
//   t = material: concrete | barrier | crate | container | steel | brick | panel | locker
//   p = paint/tint color, c = small neon accent color (used sparingly).
// Players step smoothly up ledges <= 0.55 m (stairs) and can jump ~1.4 m.

const CYAN = 0x00e5ff, PINK = 0xff2bd6, ORANGE = 0xff8a00, VIOLET = 0x8b5cff, GREEN = 0x7cff4f;
const SCHOOL_WALL = 0xc8d0e0, DESK = 0xe8ecf4, SHELF = 0x6a4a3a, BENCH = 0x8a93a8;
const SAND = 0xd9bd8c, SAND2 = 0xc4a272, TERRA = 0xb5654a, STEEL_P = 0xdde2ea;
const RUST = 0x9a3f2c, BLUE = 0x2f5a8c, DGREEN = 0x3f6e4c, GREY = 0x8a8f96, OCHRE = 0xc06a2b, WHITE = 0xd8d8d0;

// A 6 m shipping container. axis 'x' or 'z' = long axis. level 0 = ground, 1 = stacked.
const box6 = (x, z, axis, paint, level = 0) => ({
  x, z, y: level * 2.4, w: axis === 'x' ? 6 : 2.4, h: 2.4, d: axis === 'x' ? 2.4 : 6, t: 'container', p: paint,
});

// Straight wall between two points (axis-aligned), 0.8 m thick.
const wall = (x1, z1, x2, z2, h = 4.5, p = 0xcdbfa8, c, t = 'concrete') => ({
  x: (x1 + x2) / 2, z: (z1 + z2) / 2, y: 0, w: Math.max(0.8, Math.abs(x2 - x1)), h, d: Math.max(0.8, Math.abs(z2 - z1)),
  t, p, wd: true, ...(c ? { c } : {}),
});

const mx = (b) => [b, { ...b, x: -b.x }];

// Walkable stairs starting at edge (x0, z0), ascending toward dir ('N'|'S'|'E'|'W'), width w, to topY.
// Each step rises <= 0.4 m (below player STEP = 0.55 m), tread = 0.6 m (6 steps = 3.6 m run for 2.4 m height).
function stairs(x0, z0, dir, w, topY = 2.4, t = 'concrete', p = 0x9aa0a8) {
  const n = Math.ceil(topY / 0.4);
  const dh = topY / n, tread = 0.6;
  const dx = dir === 'E' ? 1 : dir === 'W' ? -1 : 0;
  const dz = dir === 'S' ? 1 : dir === 'N' ? -1 : 0;
  const out = [];
  for (let i = 0; i < n; i++) {
    const h = (i + 1) * dh;
    out.push({
      x: x0 + dx * (i + 0.5) * tread,
      y: 0,
      z: z0 + dz * (i + 0.5) * tread,
      w: dx ? tread : w,
      h,
      d: dz ? tread : w,
      t, p,
    });
  }
  return out;
}

// Enterable rectangular structure centered at (x, z), outer size (w, d), wall height h, wall thickness 0.8 m.
// openings: { N: [[offset, width, kind], ...], ... } where kind = 'door' | 'arch' | 'win'.
function enclosure(x, z, w, d, h = 4.5, openings = {}, { t = 'concrete', p = 0xb8b0a0, c, roof = false } = {}) {
  const th = 0.8, out = [];
  const wallSpan = (side, alongLen, fixedPos, alongX) => {
    const ops = (openings[side] || []).slice().sort((a, b) => a[0] - b[0]);
    let cur = -alongLen / 2;
    const emit = (s, e, y0, hh, accent) => {
      if (e - s < 0.05) return;
      const mid = (s + e) / 2;
      out.push({
        x: alongX ? x + mid : x + fixedPos,
        z: alongX ? z + fixedPos : z + mid,
        y: y0, w: alongX ? e - s : th, h: hh, d: alongX ? th : e - s,
        t, p, ...(accent ? { c: accent } : {}),
      });
    };
    for (const [off, ow, kind = 'arch'] of ops) {
      const a = off - ow / 2, b = off + ow / 2;
      emit(cur, a, 0, h, c);
      if (kind === 'win') {
        emit(a, b, 0, 1.0);
        emit(a, b, 2.4, h - 2.4, c);
      } else if (kind === 'arch' && h > 2.8) {
        emit(a, b, 2.8, h - 2.8, c);
      }
      cur = b;
    }
    emit(cur, alongLen / 2, 0, h, c);
  };
  wallSpan('N', w, -d / 2 + th / 2, true);
  wallSpan('S', w, d / 2 - th / 2, true);
  wallSpan('W', d - th * 2, -w / 2 + th / 2, false);
  wallSpan('E', d - th * 2, w / 2 - th / 2, false);
  if (roof) out.push({ x, y: h - 0.3, z, w, h: 0.3, d, t, p });
  return out;
}

const DUSK_SKY = {
  top: [0.03, 0.045, 0.12], mid: [0.16, 0.13, 0.26], hor: [0.55, 0.28, 0.3], horSun: [1.1, 0.5, 0.22],
  sunDir: [-0.75, 0.25, -0.5], sunGlow: [1.2, 0.55, 0.25], cloudDark: [0.22, 0.17, 0.26], cloudLit: [0.8, 0.42, 0.3],
  below: [0.12, 0.1, 0.14], clouds: 0.7,
};

export const MAPS = [
  // ---------------------------------------------------------------- 1. Dusk Yard (CoD Shoot House + Valorant Ascent)
  // 80 m open-air dusk compound. Solid perimeter buildings frame a clean 3-lane layout:
  // Center Courtyard (with bunker + van blocking spawn-to-spawn sniping), A Compound (west), B Compound (east),
  // and walkable stairs on the north side up to a 2.4 m Office Overlook watching Mid.
  {
    id: 'yard', name: 'Dusk Yard', tag: 'CoD-style 3-lane compound. Central bunker, office overlook, clean chokes.',
    size: 80, wallHeight: 8,
    boxes: [
      // Site perimeter walls: only A Main (-28, -14), B Main (+28, -14), and 1 Mid Short connector each
      ...mx(wall(-40, -14, -33, -14, 4.5, 0x9a948c)),
      ...mx(wall(-23, -14, -13, -14, 4.5, 0x9a948c, PINK)),
      ...mx(wall(-13, -40, -13, -32, 4.5, 0x9a948c)),
      ...mx(wall(-13, -24, -13, -14, 4.5, 0x9a948c)),
      // Solid mid-flank warehouse buildings (create real lanes instead of open sprawl)
      ...mx({ x: -20, y: 0, z: 4, w: 12, h: 5.5, d: 18, t: 'brick', p: 0x8e6b5e, c: CYAN, bld: true }),
      // Attacker spawn side garages (break early sightlines, frame A/B push)
      ...mx({ x: -22, y: 0, z: 24, w: 14, h: 4.8, d: 10, t: 'concrete', p: 0x9a948c, bld: true }),
      // Mid centerpiece: concrete bunker + barrier + stacked crates (breaks spawn-to-spawn sniping)
      { x: 0, y: 0, z: 2, w: 6, h: 2.2, d: 5, t: 'concrete', p: 0x8a847c, c: PINK },
      ...mx({ x: -5.5, y: 0, z: 12, w: 4, h: 1.2, d: 1, t: 'barrier' }),
      { x: 0, y: 0, z: 18, w: 2.4, h: 1.25, d: 2.4, t: 'crate' },
      // North Office Overlook (2.4 m deck overlooking Mid Courtyard, climbed via stairs from Defender side)
      { x: 0, y: 2.0, z: -18, w: 12, h: 0.4, d: 4.4, t: 'concrete', p: 0x8e96a2, c: CYAN },
      { x: 0, y: 2.4, z: -15.9, w: 12, h: 1.0, d: 0.4, t: 'barrier' }, // waist-high overlook parapet
      ...stairs(-7.8, -18, 'E', 2.4, 2.4, 'concrete', 0x8e96a2),
      ...stairs(7.8, -18, 'W', 2.4, 2.4, 'concrete', 0x8e96a2),
      // Site A (West) realistic cargo & barrier cover
      box6(-34, -30, 'z', RUST), box6(-34, -30, 'z', GREY, 1),
      { x: -21, y: 0, z: -28, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: -27, y: 0, z: -21, w: 5, h: 1.1, d: 1, t: 'barrier' },
      // Site B (East) realistic containers & cover
      box6(34, -29, 'z', BLUE),
      { x: 22, y: 0, z: -32, w: 2.4, h: 1.25, d: 2.4, t: 'crate' },
      { x: 28, y: 0, z: -21, w: 1, h: 1.1, d: 5, t: 'barrier' },
      // Outer lane containers
      box6(-36, 4, 'z', DGREEN), box6(36, 4, 'z', OCHRE),
      ...mx({ x: -34, y: 0, z: 18, w: 4, h: 1.1, d: 1, t: 'barrier' }),
    ],
    props: [
      ['car', -7, 29, 0, 0x3a78b0], ['car', 34, 29, Math.PI / 2, 0xc0503a],
      ['barrel', -24, -22], ['barrel', 24, -22], ['barrel', -38, 12], ['barrel', 38, 12],
      ['planter', -7, -28], ['planter', 7, -28], ['planter', -10, 22], ['planter', 10, 22],
      ['bench', 0, -25, 0], ['vending', -13.6, 10, Math.PI / 2],
      ['post', -10, 20], ['post', 10, 20], ['post', -32, 14], ['post', 32, 14], ['post', 0, -10],
    ],
    spawns: [
      [-34, 0, 34], [34, 0, 34], [0, 0, 36], [-34, 0, -22], [34, 0, -22], [0, 0, -36], [-8, 0, -6], [8, 0, 8],
    ],
    teamSpawns: {
      a: [[-10, 0, 37], [-5, 0, 37], [0, 0, 37], [5, 0, 37], [10, 0, 37]],
      b: [[-10, 0, -37], [-5, 0, -37], [0, 0, -37], [5, 0, -37], [10, 0, -37]],
    },
    sites: [{ name: 'A', x: -26, z: -30, r: 4.5 }, { name: 'B', x: 26, z: -30, r: 4.5 }],
    callouts: [
      { name: 'A Site', x: -26, z: -30 }, { name: 'B Site', x: 26, z: -30 },
      { name: 'A Main', x: -28, z: -14 }, { name: 'B Main', x: 28, z: -14 },
      { name: 'A Short', x: -13, z: -28 }, { name: 'B Short', x: 13, z: -28 },
      { name: 'Office Overlook', x: 0, z: -18 }, { name: 'Mid Courtyard', x: 0, z: 2 },
      { name: 'A Long', x: -33, z: 4 }, { name: 'B Long', x: 33, z: 4 },
      { name: 'Defender Spawn', x: 0, z: -36 }, { name: 'Attacker Spawn', x: 0, z: 36 },
    ],
    pickups: [
      { t: 'hp', x: 0, z: -10 }, { t: 'hp', x: 0, z: 28 }, { t: 'hp', x: -30, z: 8 }, { t: 'hp', x: 30, z: 8 },
      { t: 'ammo', x: 0, z: -24 }, { t: 'ammo', x: -22, z: -20 }, { t: 'ammo', x: 22, z: -20 }, { t: 'ammo', x: 0, z: 12 },
    ],
    env: {
      sky: DUSK_SKY, fog: { color: [0.2, 0.16, 0.22], density: 0.009 },
      exposure: 1.0, bloom: 0.35, openSky: true,
      hemi: { sky: 0x8a9ad0, ground: 0x3a2a24, intensity: 0.95 },
      sun: { color: 0xffb27a, intensity: 2.0, pos: [-45, 24, -30] },
      floor: 'asphalt', wall: 'wall', wallLight: 0x9fd8ff,
      lamps: [[-10, 22, 0xffb070], [10, 22, 0xffb070], [-28, -8, 0xffb070], [28, -8, 0xffb070]],
      wallSigns: [
        ['DUSK YARD', PINK, 'N', 0, 9], ['SECTOR A', CYAN, 'N', -26, 5], ['SECTOR B', ORANGE, 'N', 26, 5], ['LOADOUT', GREEN, 'S', 0, 6],
      ],
      rain: true, rainColor: [0.16, 0.18, 0.24], hologram: false, centerLight: 0xff4fb0,
      skyline: { color: 0x1c1e26, windows: 0.45, beacons: true },
    },
  },

  // ---------------------------------------------------------------- 2. Harbor (CoD Cargo + Deadshot.io Docks)
  // 80 m sunny waterfront container yard with open sea to the south, cranes, bollards,
  // 3 container lanes, and walkable steel stairs onto a central elevated Container Catwalk.
  {
    id: 'harbor', name: 'Harbor', tag: 'Sunny cargo port. Stacked containers, dockside lanes, elevated catwalk.',
    size: 80, wallHeight: 8,
    boxes: [
      // West Container Lane (A)
      box6(-28, -26, 'z', RUST), box6(-28, -26, 'z', WHITE, 1),
      box6(-28, -14, 'z', BLUE), box6(-28, 6, 'z', DGREEN), box6(-28, 22, 'z', OCHRE),
      box6(-16, -24, 'z', GREY), box6(-16, 16, 'z', RUST),
      // East Container Lane (B)
      box6(28, -26, 'z', BLUE), box6(28, -26, 'z', RUST, 1),
      box6(28, -14, 'z', OCHRE), box6(28, 6, 'z', GREY), box6(28, 22, 'z', DGREEN),
      box6(16, -24, 'z', WHITE), box6(16, 16, 'z', BLUE),
      // Center Cargo Hub: two parallel containers + walkable 2.4 m steel catwalk spanning between them
      box6(-7, 0, 'z', OCHRE), box6(7, 0, 'z', DGREEN),
      { x: 0, y: 2.0, z: 0, w: 11.6, h: 0.4, d: 3.2, t: 'steel', p: 0x9aa4b4 },
      { x: 0, y: 2.4, z: -1.5, w: 11.6, h: 0.9, d: 0.2, t: 'barrier' },
      { x: 0, y: 2.4, z: 1.5, w: 11.6, h: 0.9, d: 0.2, t: 'barrier' },
      ...stairs(-7, 6.6, 'N', 2.4, 2.4, 'steel', 0x9aa4b4),
      ...stairs(7, -6.6, 'S', 2.4, 2.4, 'steel', 0x9aa4b4),
      // Mid and site tactical cover
      { x: 0, y: 0, z: -16, w: 6, h: 1.2, d: 1, t: 'barrier' },
      { x: 0, y: 0, z: 16, w: 6, h: 1.2, d: 1, t: 'barrier' },
      { x: -22, y: 0, z: -32, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: 22, y: 0, z: -32, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: -22, y: 0, z: 2, w: 2.4, h: 1.25, d: 2.4, t: 'crate' },
      { x: 22, y: 0, z: 2, w: 2.4, h: 1.25, d: 2.4, t: 'crate' },
      { x: -12, y: 0, z: 28, w: 5, h: 1.1, d: 1, t: 'barrier' },
      { x: 12, y: 0, z: 28, w: 5, h: 1.1, d: 1, t: 'barrier' },
      // Mooring bollards along the waterfront
      ...[-28, -20, -12, -4, 4, 12, 20, 28].map((x) => ({ x, y: 0, z: 37.5, w: 0.5, h: 0.7, d: 0.5, t: 'steel', p: 0x2b2d31 })),
    ],
    props: [
      ['car', -34, 28, Math.PI / 2, 0xd9a03a], ['car', 34, 28, Math.PI / 2, 0x3a78b0],
      ['barrel', -19, -18], ['barrel', 19, -18], ['barrel', -11, 10], ['barrel', 11, -10],
    ],
    spawns: [
      [-34, 0, 32], [34, 0, 32], [0, 0, 33], [-34, 0, -24], [34, 0, -24], [0, 0, -35], [-12, 0, 0], [12, 0, 0],
    ],
    teamSpawns: {
      a: [[-10, 0, 34], [-5, 0, 34], [0, 0, 34], [5, 0, 34], [10, 0, 34]],
      b: [[-10, 0, -37], [-5, 0, -37], [0, 0, -37], [5, 0, -37], [10, 0, -37]],
    },
    sites: [{ name: 'A', x: -22, z: -26, r: 4.5 }, { name: 'B', x: 22, z: -26, r: 4.5 }],
    callouts: [
      { name: 'A Yard', x: -22, z: -26 }, { name: 'B Yard', x: 22, z: -26 },
      { name: 'West Lane', x: -34, z: 0 }, { name: 'East Lane', x: 34, z: 0 },
      { name: 'Center Catwalk', x: 0, z: 0 }, { name: 'North Pier', x: 0, z: -22 },
      { name: 'South Dock', x: 0, z: 24 }, { name: 'Attacker Spawn', x: 0, z: 34 }, { name: 'Defender Spawn', x: 0, z: -36 },
    ],
    pickups: [
      { t: 'hp', x: 0, z: -12 }, { t: 'hp', x: 0, z: 12 }, { t: 'hp', x: -34, z: 0 }, { t: 'hp', x: 34, z: 0 },
      { t: 'ammo', x: -12, z: -28 }, { t: 'ammo', x: 12, z: -28 }, { t: 'ammo', x: -20, z: 26 }, { t: 'ammo', x: 20, z: 26 },
    ],
    env: {
      sky: {
        top: [0.12, 0.28, 0.65], mid: [0.35, 0.55, 0.85], hor: [0.75, 0.82, 0.9], horSun: [1.0, 0.92, 0.8],
        sunDir: [0.48, 0.8, 0.32], sunGlow: [1.5, 1.3, 1.0], cloudDark: [0.72, 0.76, 0.84], cloudLit: [1.0, 0.98, 0.95],
        below: [0.45, 0.52, 0.6], clouds: 0.45,
      },
      fog: { color: [0.62, 0.7, 0.8], density: 0.0065 },
      exposure: 1.0, bloom: 0.15, openSide: 'S',
      hemi: { sky: 0xc8dcff, ground: 0x8a7a66, intensity: 1.2 },
      sun: { color: 0xfff1dc, intensity: 3.0, pos: [30, 50, 20] },
      floor: 'dock', wall: 'wall', wallLight: null,
      lamps: [], wallSigns: [], rain: false, hologram: false, cranes: true,
      skyline: { color: 0x5f6b7a, windows: 0.04, beacons: false },
    },
  },

  // ---------------------------------------------------------------- 3. Neon Alley (Valorant Split + CoD Night Street)
  // 80 m rainy cyberpunk city streets. Solid multi-story brick buildings with neon signs & awnings form clean
  // streets (A Street, Mid Plaza, B Street) connected by only 2 tight alley cuts—zero random wall openings.
  {
    id: 'alley', name: 'Neon Alley', tag: 'Rainy night city streets. Solid storefronts, neon plaza, tight street lanes.',
    size: 80, wallHeight: 8,
    boxes: [
      // Four large solid city blocks (brick buildings with windows, doors, awnings, AC units)
      { x: -21, y: 0, z: -18, w: 16, h: 6.5, d: 16, t: 'brick', p: 0x8c564c, c: PINK, bld: true },
      { x: 21, y: 0, z: -18, w: 16, h: 6.5, d: 16, t: 'brick', p: 0x767270, c: CYAN, bld: true },
      { x: -21, y: 0, z: 16, w: 16, h: 6.5, d: 16, t: 'brick', p: 0x7d6c60, c: ORANGE, bld: true },
      { x: 21, y: 0, z: 16, w: 16, h: 6.5, d: 16, t: 'brick', p: 0x8c564c, c: VIOLET, bld: true },
      // Mid central shop kiosk + low barriers creating two clean mid lanes
      { x: 0, y: 0, z: 0, w: 4.5, h: 3.4, d: 4.5, t: 'brick', p: 0x566270, c: PINK, bld: true },
      { x: -6, y: 0, z: -5, w: 4, h: 1.1, d: 0.9, t: 'barrier' },
      { x: 6, y: 0, z: 5, w: 4, h: 1.1, d: 0.9, t: 'barrier' },
      // Site A (NW corner plaza) & Site B (NE corner plaza) cover
      { x: -34, y: 0, z: -32, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: -24, y: 0, z: -31, w: 5, h: 1.1, d: 0.9, t: 'barrier' },
      { x: 34, y: 0, z: -32, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: 24, y: 0, z: -31, w: 5, h: 1.1, d: 0.9, t: 'barrier' },
      // Side street cover (A Long & B Long)
      { x: -34, y: 0, z: 2, w: 2.4, h: 1.25, d: 2.4, t: 'crate' },
      { x: 34, y: 0, z: -2, w: 2.4, h: 1.25, d: 2.4, t: 'crate' },
      { x: -35, y: 0, z: 22, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: 35, y: 0, z: 22, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: 0, y: 0, z: -24, w: 6, h: 1.1, d: 0.9, t: 'barrier' },
      { x: 0, y: 0, z: 24, w: 6, h: 1.1, d: 0.9, t: 'barrier' },
    ],
    props: [
      ['car', -35, -14, Math.PI / 2, 0xc0503a], ['car', 35, 12, Math.PI / 2, 0x3a78b0], ['car', -9, 31, 0, 0xd9a03a],
      ['stall', -8, 12, Math.PI / 2], ['stall', 8, -12, -Math.PI / 2],
      ['vending', -12.6, 2, Math.PI / 2], ['vending', 12.6, -2, -Math.PI / 2],
      ['barrel', -38, -6], ['barrel', 38, 4], ['barrel', -16, -37], ['barrel', 16, -37],
      ['post', -10, -10], ['post', 10, 10], ['post', -34, 28], ['post', 34, 28],
    ],
    spawns: [
      [-35, 0, 35], [35, 0, 35], [0, 0, 37], [-35, 0, -24], [35, 0, -24], [0, 0, -37], [-10, 0, 0], [10, 0, 0],
    ],
    teamSpawns: {
      a: [[-10, 0, 37], [-5, 0, 37], [0, 0, 37], [5, 0, 37], [10, 0, 37]],
      b: [[-10, 0, -37], [-5, 0, -37], [0, 0, -37], [5, 0, -37], [10, 0, -37]],
    },
    sites: [{ name: 'A', x: -30, z: -32, r: 4.5 }, { name: 'B', x: 30, z: -32, r: 4.5 }],
    callouts: [
      { name: 'A Plaza', x: -30, z: -32 }, { name: 'B Plaza', x: 30, z: -32 },
      { name: 'A Street', x: -34, z: 0 }, { name: 'B Street', x: 34, z: 0 },
      { name: 'West Cut', x: -21, z: -1 }, { name: 'East Cut', x: 21, z: -1 },
      { name: 'Neon Plaza', x: 0, z: 0 }, { name: 'North Street', x: 0, z: -30 },
      { name: 'South Street', x: 0, z: 30 }, { name: 'Defender Spawn', x: 0, z: -37 }, { name: 'Attacker Spawn', x: 0, z: 37 },
    ],
    pickups: [
      { t: 'hp', x: -8, z: 0 }, { t: 'hp', x: 8, z: 0 }, { t: 'hp', x: -34, z: -8 }, { t: 'hp', x: 34, z: 8 },
      { t: 'ammo', x: 0, z: -16 }, { t: 'ammo', x: 0, z: 16 }, { t: 'ammo', x: -24, z: -1 }, { t: 'ammo', x: 24, z: -1 },
    ],
    env: {
      sky: {
        top: [0.006, 0.004, 0.02], mid: [0.045, 0.018, 0.09], hor: [0.32, 0.07, 0.24], horSun: [0.32, 0.07, 0.24],
        sunDir: [0, -1, 0], sunGlow: [0, 0, 0], cloudDark: [0.16, 0.05, 0.16], cloudLit: [0.16, 0.05, 0.16],
        below: [0.02, 0.01, 0.035], clouds: 0.75,
      },
      fog: { color: [0.045, 0.02, 0.085], density: 0.016 },
      exposure: 1.05, bloom: 0.55, openSky: true,
      hemi: { sky: 0x4a3a9a, ground: 0x12061a, intensity: 0.65 },
      sun: { color: 0x8fa6ff, intensity: 0.5, pos: [-25, 45, -15] },
      floor: 'asphalt', wall: 'brick', wallLight: PINK,
      lamps: [[-10, -26, CYAN], [10, 26, PINK], [-33, 18, VIOLET], [33, -18, ORANGE]],
      wallSigns: [['CHINATOWN', PINK, 'N', 0, 9], ['RAMEN', ORANGE, 'S', -18, 5], ['HOTEL', CYAN, 'E', -16, 5]],
      signs: [
        ['NOODLES', ORANGE, -12.95, 3.8, -18, Math.PI / 2, 4.5], ['ARCADE', PINK, 12.95, 3.8, -18, -Math.PI / 2, 4.5],
        ['KARAOKE', VIOLET, -12.95, 3.8, 16, Math.PI / 2, 4.5], ['24/7', GREEN, 12.95, 3.8, 16, -Math.PI / 2, 3.2],
      ],
      rain: true, rainColor: [0.22, 0.28, 0.42], hologram: false, centerLight: 0xff2bd6,
      skyline: { color: 0x0e1018, windows: 0.6, beacons: true, neon: true },
    },
  },

  // ---------------------------------------------------------------- 4. Sunset Split (Valorant Split / Ascent)
  // 84 m golden-hour Demolition map. Classic Valorant structure: A Site and B Site each have 1 Main choke
  // + 1 Mid Link, a central Mid Courtyard with solid flanking buildings, and walkable stairs up to A/B Heaven!
  {
    id: 'split', name: 'Sunset Split', tag: 'Valorant-inspired Demolition map. Clean site chokes, mid courtyard, A & B Heaven.',
    size: 84, wallHeight: 8,
    boxes: [
      // Site perimeter walls: A Main (-28, -14) & B Main (+28, -14); A Link & B Link from Defender Courtyard
      ...mx(wall(-42, -14, -33, -14, 4.5, 0xcdbfa8)),
      ...mx(wall(-23, -14, -13, -14, 4.5, 0xcdbfa8, ORANGE)),
      ...mx(wall(-13, -42, -13, -34, 4.5, 0xcdbfa8)),
      ...mx(wall(-13, -24, -13, -14, 4.5, 0xcdbfa8)),
      // Mid corridor buildings (no Swiss-cheese gaps: forces real Mid control)
      ...mx({ x: -21, y: 0, z: 3, w: 14, h: 5.2, d: 16, t: 'concrete', p: 0xc4b49a, c: PINK, bld: true }),
      // Attacker spawn buildings (frame A Lobby & B Lobby)
      ...mx({ x: -19, y: 0, z: 25, w: 14, h: 4.8, d: 10, t: 'concrete', p: 0xb9a58c, c: CYAN, bld: true }),
      // Mid courtyard cover + raised Mailroom/Vent pillar
      { x: 0, y: 0, z: 4, w: 3.5, h: 2.5, d: 3.5, t: 'concrete', p: 0xb9a58c, c: ORANGE },
      ...mx({ x: -7, y: 0, z: -4, w: 4, h: 1.1, d: 0.9, t: 'barrier' }),
      ...mx({ x: -6, y: 0, z: 14, w: 4, h: 1.1, d: 0.9, t: 'barrier' }),
      // Site A Heaven (2.4 m raised balcony along west wall with walkable stairs from North/Defender side)
      { x: -38.5, y: 0, z: -29, w: 6, h: 2.4, d: 10, t: 'concrete', p: 0xb9a58c },
      { x: -35.6, y: 2.4, z: -29, w: 0.3, h: 1.0, d: 10, t: 'barrier' },
      ...stairs(-38.5, -37.6, 'S', 3, 2.4, 'concrete', 0xb9a58c),
      // Site B Heaven (2.4 m raised balcony along east wall with walkable stairs from North/Defender side)
      { x: 38.5, y: 0, z: -29, w: 6, h: 2.4, d: 10, t: 'concrete', p: 0xb9a58c },
      { x: 35.6, y: 2.4, z: -29, w: 0.3, h: 1.0, d: 10, t: 'barrier' },
      ...stairs(38.5, -37.6, 'S', 3, 2.4, 'concrete', 0xb9a58c),
      // Site A & B cover
      { x: -22, y: 0, z: -31, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: -27, y: 0, z: -22, w: 5, h: 1.1, d: 1, t: 'barrier' },
      box6(23, -32, 'z', DGREEN),
      { x: 28, y: 0, z: -22, w: 5, h: 1.1, d: 1, t: 'barrier' },
      // Outer lanes
      ...mx(box6(-36, 16, 'z', RUST)),
    ],
    props: [
      ['car', -35, 6, Math.PI / 2, 0x3a78b0], ['car', 35, 6, Math.PI / 2, 0xc0503a],
      ['planter', -8, 32], ['planter', 8, 32], ['planter', -8, -32], ['planter', 8, -32],
      ['bench', -6, -19, 0], ['bench', 6, -19, 0], ['barrel', -19, -22], ['barrel', 19, -22],
      ['post', -10, 20], ['post', 10, 20], ['post', -34, 24], ['post', 34, 24],
    ],
    spawns: [
      [-34, 0, 36], [34, 0, 36], [0, 0, 39], [-28, 0, -18], [28, 0, -18], [0, 0, -39], [-8, 0, 2], [8, 0, 2],
    ],
    teamSpawns: {
      a: [[-10, 0, 39], [-5, 0, 39], [0, 0, 39], [5, 0, 39], [10, 0, 39]],
      b: [[-10, 0, -39], [-5, 0, -39], [0, 0, -39], [5, 0, -39], [10, 0, -39]],
    },
    sites: [{ name: 'A', x: -27, z: -30, r: 4.5 }, { name: 'B', x: 27, z: -30, r: 4.5 }],
    callouts: [
      { name: 'A Site', x: -27, z: -30 }, { name: 'B Site', x: 27, z: -30 },
      { name: 'A Heaven', x: -38, z: -29 }, { name: 'B Heaven', x: 38, z: -29 },
      { name: 'A Main', x: -28, z: -14 }, { name: 'B Main', x: 28, z: -14 },
      { name: 'A Link', x: -13, z: -29 }, { name: 'B Link', x: 13, z: -29 },
      { name: 'Mid Courtyard', x: 0, z: 4 }, { name: 'Defender Spawn', x: 0, z: -38 }, { name: 'Attacker Spawn', x: 0, z: 38 },
    ],
    pickups: [
      { t: 'hp', x: 0, z: -17 }, { t: 'hp', x: 0, z: 28 }, { t: 'hp', x: -35, z: -4 }, { t: 'hp', x: 35, z: -4 },
      { t: 'ammo', x: 0, z: 10 }, { t: 'ammo', x: -24, z: -20 }, { t: 'ammo', x: 24, z: -20 }, { t: 'ammo', x: -28, z: 36 }, { t: 'ammo', x: 28, z: 36 },
    ],
    env: {
      sky: DUSK_SKY, fog: { color: [0.2, 0.16, 0.22], density: 0.0085 },
      exposure: 1.0, bloom: 0.35, openSky: true,
      hemi: { sky: 0x8a9ad0, ground: 0x3a2a24, intensity: 0.95 },
      sun: { color: 0xffb27a, intensity: 2.0, pos: [-45, 22, -30] },
      floor: 'asphalt', wall: 'wall', wallLight: 0xffb070,
      lamps: [[-10, -26, 0xffb070], [10, -26, 0xffb070], [0, 28, 0xffb070]],
      wallSigns: [['SPLIT', ORANGE, 'N', 0, 9], ['SITE A', CYAN, 'N', -28, 6], ['SITE B', PINK, 'N', 28, 6], ['ATTACK', GREEN, 'S', 0, 6]],
      rain: false, hologram: false, centerLight: 0xffb070,
      skyline: { color: 0x1c1e26, windows: 0.45, beacons: true },
    },
  },

  // ---------------------------------------------------------------- 5. Dune Bazaar (Valorant Bind / Dust2 / CoD Crash)
  // 88 m sunny desert market town. Solid sandstone buildings, covered Souk tunnel down Mid (no open roof spam),
  // A Courtyard with walkable stairs up to A Heaven, and B Plaza with a 2nd-story B Window overlook.
  {
    id: 'bazaar', name: 'Dune Bazaar', tag: 'Sunny desert town. Shaded Souk, A/B Heaven ledges, classic Dust2/Bind lanes.',
    size: 88, wallHeight: 8,
    boxes: [
      // Central Shaded Souk: two clean walls with 1 mid arch each + overhead concrete roof beams
      wall(-8, 20, -8, 6, 4.5, SAND2), wall(-8, 0, -8, -12, 4.5, SAND2),
      wall(8, 20, 8, 6, 4.5, SAND2), wall(8, 0, 8, -12, 4.5, SAND2),
      { x: 0, y: 4.1, z: 13, w: 16.8, h: 0.4, d: 12, t: 'concrete', p: TERRA },
      { x: 0, y: 4.1, z: -6, w: 16.8, h: 0.4, d: 12, t: 'concrete', p: TERRA },
      { x: 0, y: 0, z: 4, w: 2.6, h: 2.4, d: 2.6, t: 'crate' },
      // West & East Sandstone Town Blocks (solid realistic architecture)
      { x: -22, y: 0, z: 12, w: 14, h: 5.5, d: 16, t: 'concrete', p: SAND, c: ORANGE, bld: true },
      { x: 22, y: 0, z: 12, w: 14, h: 5.5, d: 16, t: 'concrete', p: SAND, c: CYAN, bld: true },
      // Site perimeter walls: A Main (-29, -14) & B Main (+29, -14); B Window on east courtyard wall
      wall(-44, -14, -34, -14, 4.5, SAND), wall(-24, -14, -14, -14, 4.5, SAND, ORANGE),
      wall(-14, -44, -14, -36, 4.5, SAND), wall(-14, -26, -14, -14, 4.5, SAND),
      wall(44, -14, 34, -14, 4.5, SAND), wall(24, -14, 14, -14, 4.5, SAND, CYAN),
      wall(14, -44, 14, -36, 4.5, SAND), wall(14, -30, 14, -24, 4.5, SAND), wall(14, -20, 14, -14, 4.5, SAND),
      { x: 14, y: 0, z: -22, w: 0.8, h: 1.0, d: 4, t: 'concrete', p: SAND2 },
      { x: 14, y: 2.4, z: -22, w: 0.8, h: 2.1, d: 4, t: 'concrete', p: SAND2 },
      // A Heaven & B Heaven (2.4 m raised ledges with walkable stairs)
      { x: -41, y: 0, z: -32, w: 6, h: 2.4, d: 12, t: 'concrete', p: SAND2 },
      ...stairs(-41, -22.4, 'N', 2.8, 2.4, 'concrete', SAND2),
      { x: 41, y: 0, z: -32, w: 6, h: 2.4, d: 12, t: 'concrete', p: SAND2 },
      ...stairs(41, -22.4, 'N', 2.8, 2.4, 'concrete', SAND2),
      // Site & Courtyard Cover
      { x: -22, y: 0, z: -28, w: 2.5, h: 2.5, d: 2.5, t: 'crate' },
      { x: -29, y: 0, z: -21, w: 5, h: 1.1, d: 1, t: 'barrier' },
      box6(24, -25, 'z', DGREEN),
      { x: 29, y: 0, z: -21, w: 1, h: 1.1, d: 5, t: 'barrier' },
      { x: -37, y: 0, z: 2, w: 5, h: 1.1, d: 1, t: 'barrier' },
      { x: 37, y: 0, z: 2, w: 5, h: 1.1, d: 1, t: 'barrier' },
    ],
    props: [
      ['stall', -4.5, 13, Math.PI / 2], ['stall', 4.5, 11, -Math.PI / 2],
      ['stall', -4.5, -5, Math.PI / 2], ['stall', 4.5, -5, -Math.PI / 2],
      ['fountain', 0, 30], ['fountain', 0, -24],
      ['planter', -14, 38], ['planter', 14, 38], ['planter', -9, -34], ['planter', 9, -34],
      ['car', 35, 29, 0, 0xd9a03a], ['car', -35, 29, 0, 0x3a78b0],
      ['barrel', -26, -22], ['barrel', 32, -36], ['bench', -7, -17, 0], ['bench', 7, -17, 0],
      ['post', -12, 26], ['post', 12, 26], ['post', -36, 12], ['post', 36, 12],
    ],
    spawns: [
      [-38, 0, 36], [38, 0, 36], [0, 0, 40], [-32, 0, -22], [32, 0, -22], [0, 0, -40], [-11, 0, 4], [11, 0, 4],
    ],
    teamSpawns: {
      a: [[-10, 0, 40], [-5, 0, 40], [0, 0, 40], [5, 0, 40], [10, 0, 40]],
      b: [[-10, 0, -40], [-5, 0, -40], [0, 0, -40], [5, 0, -40], [10, 0, -40]],
    },
    sites: [{ name: 'A', x: -29, z: -31, r: 4.5 }, { name: 'B', x: 29, z: -31, r: 4.5 }],
    callouts: [
      { name: 'A Site', x: -29, z: -31 }, { name: 'B Site', x: 29, z: -31 },
      { name: 'A Heaven', x: -41, z: -32 }, { name: 'B Heaven', x: 41, z: -32 },
      { name: 'B Window', x: 14, z: -22 }, { name: 'Souk', x: 0, z: 4 },
      { name: 'A Long', x: -37, z: 4 }, { name: 'B Long', x: 37, z: 4 },
      { name: 'Courtyard', x: 0, z: -24 }, { name: 'Plaza', x: 0, z: 30 },
      { name: 'Defender Spawn', x: 0, z: -40 }, { name: 'Attacker Spawn', x: 0, z: 40 },
    ],
    pickups: [
      { t: 'hp', x: 0, z: -16 }, { t: 'hp', x: 6, z: 34 }, { t: 'hp', x: -11, z: 3 }, { t: 'hp', x: 11, z: 3 },
      { t: 'ammo', x: 0, z: 12 }, { t: 'ammo', x: -36, z: 14 }, { t: 'ammo', x: 36, z: 14 }, { t: 'ammo', x: -22, z: -22 }, { t: 'ammo', x: 22, z: -28 },
    ],
    env: {
      sky: {
        top: [0.14, 0.3, 0.68], mid: [0.4, 0.58, 0.86], hor: [0.85, 0.8, 0.72], horSun: [1.2, 0.9, 0.6],
        sunDir: [0.55, 0.55, 0.25], sunGlow: [1.6, 1.2, 0.8], cloudDark: [0.8, 0.76, 0.74], cloudLit: [1.0, 0.95, 0.88],
        below: [0.5, 0.45, 0.4], clouds: 0.35,
      },
      fog: { color: [0.78, 0.68, 0.55], density: 0.007 },
      exposure: 1.0, bloom: 0.15, openSky: true,
      hemi: { sky: 0xd8e4ff, ground: 0x9a7a52, intensity: 1.15 },
      sun: { color: 0xffe2b8, intensity: 2.5, pos: [40, 40, 10] },
      floor: 'dock', wall: 'wall', wallLight: null,
      lamps: [[-10, 36, 0xffcf90], [10, 36, 0xffcf90], [0, -12, 0xffcf90]],
      wallSigns: [['BAZAAR', ORANGE, 'N', 0, 9], ['SPICES', 0xff6a3a, 'S', -20, 6], ['TEA HOUSE', CYAN, 'S', 20, 6]],
      rain: false, hologram: false,
      skyline: { color: 0x8f7d68, windows: 0.04, beacons: false },
    },
  },

  // ---------------------------------------------------------------- 6. Foundry (Deadshot.io Refinery + CoD Rust/Warehouse)
  // 80 m dusk industrial plant (openSky: true). Central Steel Hall with walkable stairs at BOTH ends
  // up to a 2.4 m Catwalk, West Pipe Lane with industrial tanks/containers, East Container Yard.
  {
    id: 'foundry', name: 'Foundry', tag: 'Deadshot-style refinery. Walkable central catwalk, industrial tanks, cargo yard.',
    size: 80, wallHeight: 8,
    boxes: [
      // Central Steel Hall (x ±13, z -10..12) with 1 doorway on each side + wide N/S entries
      wall(-13, 12, -13, 4, 5, STEEL_P, undefined, 'steel'), wall(-13, -2, -13, -10, 5, STEEL_P, undefined, 'steel'),
      wall(13, 12, 13, 4, 5, STEEL_P, undefined, 'steel'), wall(13, -2, 13, -10, 5, STEEL_P, undefined, 'steel'),
      wall(-13, -10, -5, -10, 5, STEEL_P, ORANGE, 'steel'), wall(5, -10, 13, -10, 5, STEEL_P, ORANGE, 'steel'),
      // Walkable Steel Catwalk spanning Central Hall (y = 2.0..2.4, stairs at both ends)
      { x: 0, y: 2.0, z: 1, w: 16, h: 0.4, d: 3.2, t: 'steel', p: 0xb8c0ce },
      { x: 0, y: 2.4, z: -0.5, w: 16, h: 0.9, d: 0.2, t: 'barrier' },
      { x: 0, y: 2.4, z: 2.5, w: 16, h: 0.9, d: 0.2, t: 'barrier' },
      ...stairs(-11.6, 1, 'E', 2.6, 2.4, 'steel', 0xb8c0ce),
      ...stairs(11.6, 1, 'W', 2.6, 2.4, 'steel', 0xb8c0ce),
      { x: 0, y: 0, z: -5.5, w: 4, h: 2.2, d: 3, t: 'steel', p: 0xe0905a, c: ORANGE }, // turbine under/north of catwalk
      // West Machine Shop & Pipe Alley
      { x: -22, y: 0, z: 12, w: 8, h: 5.5, d: 14, t: 'steel', p: STEEL_P, c: ORANGE, bld: true },
      box6(-36, 0, 'z', RUST), { x: -34, y: 0, z: 12, w: 5, h: 1.1, d: 1, t: 'barrier' },
      // East Container Yard
      box6(25, 14, 'x', RUST), box6(25, 14, 'x', GREY, 1),
      box6(34, 4, 'z', BLUE), box6(24, -2, 'x', DGREEN),
      // Site A (Furnace, NW) & Site B (Dock, NE) clean perimeter walls (2 entries each)
      wall(-40, -14, -33, -14, 5, STEEL_P, undefined, 'steel'), wall(-23, -14, -15, -14, 5, STEEL_P, ORANGE, 'steel'),
      wall(-15, -40, -15, -30, 5, STEEL_P, undefined, 'steel'), wall(-15, -22, -15, -14, 5, STEEL_P, undefined, 'steel'),
      wall(40, -14, 33, -14, 5, STEEL_P, undefined, 'steel'), wall(23, -14, 15, -14, 5, STEEL_P, CYAN, 'steel'),
      wall(15, -40, 15, -30, 5, STEEL_P, undefined, 'steel'), wall(15, -22, 15, -14, 5, STEEL_P, undefined, 'steel'),
      // Furnace (A) & Dock (B) Cover
      { x: -33, y: 0, z: -32, w: 5, h: 2.4, d: 5, t: 'steel', p: 0xe0905a, c: ORANGE },
      { x: -23, y: 0, z: -26, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: -29, y: 0, z: -20, w: 5, h: 1.1, d: 1, t: 'barrier' },
      box6(33, -32, 'x', RUST), { x: 24, y: 0, z: -24, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: 29, y: 0, z: -20, w: 1, h: 1.1, d: 5, t: 'barrier' },
      // South & North Plaza Cover
      { x: 0, y: 0, z: -24, w: 2.4, h: 4.5, d: 2.4, t: 'steel', p: 0xb8c0ce, c: ORANGE },
      { x: 0, y: 0, z: 26, w: 2.5, h: 2.5, d: 2.5, t: 'crate' },
      ...mx({ x: -16, y: 0, z: 29, w: 4, h: 1.1, d: 1, t: 'barrier' }),
    ],
    props: [
      ['barrel', -33, -22, 0, 0x8a3a2a], ['barrel', 21, -29, 0, 0x2a6a8a],
      ['barrel', -19, 2, 0, 0xb08a2a], ['barrel', 18, 12, 0, 0xb08a2a],
      ['car', 11, 31, 0, 0x9a9a9a], ['car', -28, 33, 0, 0xb08a2a],
      ['post', -12, 34], ['post', 12, 34], ['post', -32, 22], ['post', 32, 22],
    ],
    spawns: [
      [-34, 0, 34], [34, 0, 34], [0, 0, 37], [-28, 0, -24], [28, 0, -24], [0, 0, -37], [-16, 0, 1], [16, 0, 1],
    ],
    teamSpawns: {
      a: [[-10, 0, 37], [-5, 0, 37], [0, 0, 37], [5, 0, 37], [10, 0, 37]],
      b: [[-10, 0, -37], [-5, 0, -37], [0, 0, -37], [5, 0, -37], [10, 0, -37]],
    },
    sites: [{ name: 'A', x: -27, z: -28, r: 4.5 }, { name: 'B', x: 27, z: -28, r: 4.5 }],
    callouts: [
      { name: 'Furnace (A)', x: -27, z: -28 }, { name: 'Dock (B)', x: 27, z: -28 },
      { name: 'Catwalk', x: 0, z: 1 }, { name: 'Turbine Hall', x: 0, z: 6 },
      { name: 'Pipe Alley', x: -34, z: 4 }, { name: 'Container Yard', x: 28, z: 4 },
      { name: 'Courtyard', x: 0, z: -24 }, { name: 'Defender Spawn', x: 0, z: -37 }, { name: 'Attacker Spawn', x: 0, z: 37 },
    ],
    pickups: [
      { t: 'hp', x: 0, z: -16 }, { t: 'hp', x: 0, z: 33 }, { t: 'hp', x: -16, z: 1 }, { t: 'hp', x: 16, z: 1 },
      { t: 'ammo', x: 0, z: 10 }, { t: 'ammo', x: -34, z: 24 }, { t: 'ammo', x: -23, z: -22 }, { t: 'ammo', x: 22, z: -22 },
    ],
    env: {
      sky: {
        top: [0.012, 0.02, 0.04], mid: [0.05, 0.07, 0.11], hor: [0.34, 0.2, 0.1], horSun: [0.34, 0.2, 0.1],
        sunDir: [0, -1, 0], sunGlow: [0, 0, 0], cloudDark: [0.05, 0.06, 0.09], cloudLit: [0.2, 0.15, 0.1],
        below: [0.03, 0.03, 0.04], clouds: 0.5,
      },
      fog: { color: [0.07, 0.06, 0.07], density: 0.012 },
      exposure: 1.05, bloom: 0.45, openSky: true,
      hemi: { sky: 0x8090a8, ground: 0x3a2a20, intensity: 1.05 },
      sun: { color: 0xffa860, intensity: 0.7, pos: [-30, 40, -20] },
      floor: 'asphalt', wall: 'panel', wallLight: ORANGE,
      lamps: [[-10, 24, ORANGE], [10, 24, ORANGE], [-30, 2, ORANGE], [30, 2, ORANGE], [-8, -26, ORANGE], [8, -26, ORANGE]],
      wallSigns: [['FOUNDRY 9', ORANGE, 'N', 0, 9], ['HOT WORK', 0xff5a2a, 'S', -16, 6], ['FURNACE', ORANGE, 'N', -27, 5], ['DOCK', CYAN, 'N', 27, 5]],
      rain: false, hologram: false, centerLight: ORANGE,
      skyline: { color: 0x14161c, windows: 0.3, beacons: true },
    },
  },

  // ---------------------------------------------------------------- 7. Facility (CoD Killhouse / Clean Indoor Server Warehouse)
  // 80 m indoor complex (5 m ceiling, INDOOR = true). ZERO random interiors.js couches/restaurants!
  // Clean 3-lane tactical warehouse: Server Room (A, west) with realistic server rack rows,
  // Cargo Bay (B, east) with shipping containers & crates, and a central windowed Control Room.
  {
    id: 'facility', name: 'Facility', tag: 'Indoor tactical data center. Server racks, cargo bay, windowed control hub.',
    size: 80, wallHeight: 5,
    boxes: [
      // Central Control Room (enterable, N/S doors + E/W observation windows — NO random openings!)
      ...enclosure(0, 0, 14, 16, 5, { N: [[0, 4, 'arch']], S: [[0, 4, 'arch']], W: [[0, 4, 'win']], E: [[0, 4, 'win']] }, { t: 'panel', p: 0x9aa8bc, c: CYAN }),
      { x: 0, y: 0, z: 0, w: 3.5, h: 1.1, d: 1.2, t: 'panel', p: 0x3a424e, c: CYAN },
      // West Wing: Server Room (A) separated by clean corridor walls with 2 entries (A Main + North Link)
      wall(-40, -10, -32, -10, 5, 0xa8b4c4, undefined, 'panel'), wall(-22, -10, -14, -10, 5, 0xa8b4c4, CYAN, 'panel'),
      wall(-14, -40, -14, -30, 5, 0xa8b4c4, undefined, 'panel'), wall(-14, -22, -14, -10, 5, 0xa8b4c4, undefined, 'panel'),
      // Server rack rows inside Server Room (realistic tactical cover)
      { x: -33, y: 0, z: -26, w: 1.2, h: 2.3, d: 6, t: 'steel', p: 0x1e2430, c: CYAN },
      { x: -25, y: 0, z: -32, w: 1.2, h: 2.3, d: 6, t: 'steel', p: 0x1e2430, c: CYAN },
      { x: -24, y: 0, z: -18, w: 4, h: 1.1, d: 0.9, t: 'barrier' },
      // East Wing: Cargo Bay (B) with 2 entries (B Main + North Link)
      wall(40, -10, 32, -10, 5, 0xa8b4c4, undefined, 'panel'), wall(22, -10, 14, -10, 5, 0xa8b4c4, PINK, 'panel'),
      wall(14, -40, 14, -30, 5, 0xa8b4c4, undefined, 'panel'), wall(14, -22, 14, -10, 5, 0xa8b4c4, undefined, 'panel'),
      box6(32, -32, 'x', BLUE), box6(23, -24, 'z', DGREEN),
      { x: 32, y: 0, z: -18, w: 2.4, h: 1.25, d: 2.4, t: 'crate' },
      // South Corridor Framing Walls (clean lanes from Attacker Spawn to A/Mid/B)
      ...mx(wall(-28, 12, -14, 12, 5, 0x9aa8bc, undefined, 'panel')),
      ...mx(wall(-14, 12, -14, 24, 5, 0x9aa8bc, undefined, 'panel')),
      // Corridor tactical cover
      { x: -27, y: 0, z: 2, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: 27, y: 0, z: 2, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: -27, y: 0, z: 22, w: 4, h: 1.1, d: 0.9, t: 'barrier' },
      { x: 27, y: 0, z: 22, w: 4, h: 1.1, d: 0.9, t: 'barrier' },
      { x: 0, y: 0, z: -24, w: 5, h: 1.1, d: 0.9, t: 'barrier' },
      { x: 0, y: 0, z: 24, w: 5, h: 1.1, d: 0.9, t: 'barrier' },
    ],
    props: [
      ['vending', -13.2, 20, Math.PI / 2], ['vending', 13.2, 20, -Math.PI / 2],
      ['barrel', -36, 6], ['barrel', 36, 6], ['planter', -10, 34], ['planter', 10, 34],
    ],
    spawns: [
      [-34, 0, 34], [34, 0, 34], [0, 0, 36], [-34, 0, -2], [34, 0, -2], [0, 0, -36], [-11, 0, 0], [11, 0, 0],
    ],
    teamSpawns: {
      a: [[-10, 0, 36], [-5, 0, 36], [0, 0, 36], [5, 0, 36], [10, 0, 36]],
      b: [[-10, 0, -36], [-5, 0, -36], [0, 0, -36], [5, 0, -36], [10, 0, -36]],
    },
    sites: [{ name: 'A', x: -29, z: -28, r: 4.5 }, { name: 'B', x: 29, z: -28, r: 4.5 }],
    callouts: [
      { name: 'Server Room (A)', x: -29, z: -28 }, { name: 'Cargo Bay (B)', x: 29, z: -28 },
      { name: 'Control Room', x: 0, z: 0 }, { name: 'West Hall', x: -27, z: 2 },
      { name: 'East Hall', x: 27, z: 2 }, { name: 'North Hall', x: 0, z: -22 },
      { name: 'South Hall', x: 0, z: 22 }, { name: 'Defender Spawn', x: 0, z: -36 }, { name: 'Attacker Spawn', x: 0, z: 36 },
    ],
    pickups: [
      { t: 'hp', x: 0, z: 3 }, { t: 'hp', x: -27, z: 18 }, { t: 'hp', x: 27, z: 18 }, { t: 'hp', x: 0, z: -18 },
      { t: 'ammo', x: -11, z: 0 }, { t: 'ammo', x: 11, z: 0 }, { t: 'ammo', x: -22, z: -34 }, { t: 'ammo', x: 22, z: -34 },
    ],
    env: {
      sky: DUSK_SKY, fog: { color: [0.05, 0.06, 0.09], density: 0.011 },
      exposure: 1.1, bloom: 0.35,
      hemi: { sky: 0xc8d8f0, ground: 0x605850, intensity: 1.1 },
      sun: { color: 0xfff0dc, intensity: 0.85, pos: [-20, 50, 15] },
      floor: 'dock', wall: 'wall', wallLight: CYAN,
      lamps: [], wallSigns: [['FACILITY', CYAN, 'S', 0, 7], ['SERVERS A', CYAN, 'N', -29, 5], ['CARGO B', PINK, 'N', 29, 5]],
      rain: false, hologram: false,
      skyline: { color: 0x1c1e26, windows: 0, beacons: false },
    },
  },

  // ---------------------------------------------------------------- 8. Neon Academy (Campus Courtyard)
  // 80 m open-air night campus. Two solid classroom buildings frame an open Hologram Quad
  // with planters, benches, and walkable stairs up to North & South Campus Terraces.
  {
    id: 'academy', name: 'Neon Academy', tag: 'Night campus quad. Solid classroom wings, hologram plaza, terrace stairs.',
    size: 80, wallHeight: 8,
    boxes: [
      // West & East Campus Wing Buildings (solid realistic school buildings, clean lanes around them)
      { x: -24, y: 0, z: 0, w: 12, h: 6, d: 22, t: 'panel', p: SCHOOL_WALL, c: CYAN, bld: true },
      { x: 24, y: 0, z: 0, w: 12, h: 6, d: 22, t: 'panel', p: SCHOOL_WALL, c: PINK, bld: true },
      // Site A (NW Library Courtyard) & Site B (NE Science Courtyard)
      wall(-40, -18, -31, -18, 4.5, SCHOOL_WALL, undefined, 'panel'),
      wall(-23, -18, -14, -18, 4.5, SCHOOL_WALL, CYAN, 'panel'),
      wall(40, -18, 31, -18, 4.5, SCHOOL_WALL, undefined, 'panel'),
      wall(23, -18, 14, -18, 4.5, SCHOOL_WALL, PINK, 'panel'),
      // Central Hologram Quad: low concrete plinth + symmetrical study barriers
      { x: 0, y: 0, z: 0, w: 3.4, h: 1.1, d: 3.4, t: 'panel', p: 0x2a3348, c: CYAN },
      ...mx({ x: -8, y: 0, z: 0, w: 0.9, h: 1.1, d: 5, t: 'barrier' }),
      { x: 0, y: 0, z: -12, w: 5, h: 1.1, d: 0.9, t: 'barrier' },
      { x: 0, y: 0, z: 12, w: 5, h: 1.1, d: 0.9, t: 'barrier' },
      // Elevated North Terrace (2.0 m high overlooking Quad, climbed by stairs)
      { x: 0, y: 0, z: -24, w: 12, h: 2.0, d: 5, t: 'panel', p: 0x9aa4b8, c: CYAN },
      { x: 0, y: 2.0, z: -21.6, w: 12, h: 0.9, d: 0.25, t: 'barrier' },
      ...stairs(-9.0, -24, 'E', 2.6, 2.0, 'panel', 0x9aa4b8),
      ...stairs(9.0, -24, 'W', 2.6, 2.0, 'panel', 0x9aa4b8),
      // Site cover
      { x: -28, y: 0, z: -30, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: -21, y: 0, z: -25, w: 4, h: 1.1, d: 0.9, t: 'barrier' },
      { x: 28, y: 0, z: -30, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: 21, y: 0, z: -25, w: 4, h: 1.1, d: 0.9, t: 'barrier' },
      // South Plaza low cover
      ...mx({ x: -20, y: 0, z: 22, w: 4, h: 1.1, d: 0.9, t: 'barrier' }),
      ...mx({ x: -34, y: 0, z: 0, w: 2.4, h: 1.25, d: 2.4, t: 'crate' }),
    ],
    props: [
      ['planter', -10, -10], ['planter', 10, -10], ['planter', -10, 10], ['planter', 10, 10],
      ['planter', -14, 32], ['planter', 14, 32],
      ['bench', -6, 0, Math.PI / 2], ['bench', 6, 0, -Math.PI / 2],
      ['vending', -17.6, 6, Math.PI / 2], ['vending', 17.6, -6, -Math.PI / 2],
      ['post', -12, -16], ['post', 12, -16], ['post', -12, 16], ['post', 12, 16],
    ],
    spawns: [
      [-34, 0, 34], [34, 0, 34], [0, 0, 36], [-34, 0, -26], [34, 0, -26], [0, 0, -36], [-13, 0, 0], [13, 0, 0],
    ],
    teamSpawns: {
      a: [[-10, 0, 36], [-5, 0, 36], [0, 0, 36], [5, 0, 36], [10, 0, 36]],
      b: [[-10, 0, -36], [-5, 0, -36], [0, 0, -36], [5, 0, -36], [10, 0, -36]],
    },
    sites: [{ name: 'A', x: -27, z: -28, r: 4.5 }, { name: 'B', x: 27, z: -28, r: 4.5 }],
    callouts: [
      { name: 'Library Yard (A)', x: -27, z: -28 }, { name: 'Lab Yard (B)', x: 27, z: -28 },
      { name: 'Hologram Quad', x: 0, z: 0 }, { name: 'North Terrace', x: 0, z: -24 },
      { name: 'West Walk', x: -35, z: 0 }, { name: 'East Walk', x: 35, z: 0 },
      { name: 'Defender Spawn', x: 0, z: -36 }, { name: 'Attacker Spawn', x: 0, z: 36 },
    ],
    pickups: [
      { t: 'hp', x: 0, z: -8 }, { t: 'hp', x: 0, z: 8 }, { t: 'hp', x: -35, z: 4 }, { t: 'hp', x: 35, z: 4 },
      { t: 'ammo', x: -16, z: -28 }, { t: 'ammo', x: 16, z: -28 }, { t: 'ammo', x: -20, z: 28 }, { t: 'ammo', x: 20, z: 28 },
    ],
    env: {
      sky: {
        top: [0.004, 0.006, 0.03], mid: [0.02, 0.03, 0.09], hor: [0.12, 0.07, 0.32], horSun: [0.12, 0.07, 0.32],
        sunDir: [0, -1, 0], sunGlow: [0, 0, 0], cloudDark: [0.05, 0.06, 0.14], cloudLit: [0.05, 0.06, 0.14],
        below: [0.02, 0.02, 0.05], clouds: 0.5,
      },
      fog: { color: [0.03, 0.035, 0.09], density: 0.013 },
      exposure: 1.05, bloom: 0.5, openSky: true,
      hemi: { sky: 0x6070c8, ground: 0x182030, intensity: 0.8 },
      sun: { color: 0x9fb4ff, intensity: 0.6, pos: [-25, 45, -15] },
      floor: 'academy', wall: 'panel', wallLight: CYAN,
      lamps: [[-10, -14, CYAN], [10, 14, PINK], [10, -14, VIOLET], [-10, 14, CYAN]],
      wallSigns: [['NEON ACADEMY', CYAN, 'N', 0, 8], ['GO TEAM!', PINK, 'S', 0, 5]],
      rain: false, hologram: true, centerLight: CYAN,
      skyline: { color: 0x0e1018, windows: 0.6, beacons: true, neon: true },
    },
  },

  // ---------------------------------------------------------------- 9. Neon Transit (CoD Express + Valorant Icebox)
  // 80 m open-air dusk metro station. West: Ticket Terminal (enterable with 2 doors + 1 window).
  // Center: Elevated 1.6 m Ticket Concourse with walkable stairs. East: Train Platform with subway cars!
  {
    id: 'transit', name: 'Neon Transit', tag: 'Dusk metro terminal. Subway train cars, ticket hall, raised concourse.',
    size: 80, wallHeight: 8,
    boxes: [
      // West: Ticket Terminal (A) — clean enclosure with 2 doors (S and E) + 1 Mid peek window
      ...enclosure(-26, -18, 18, 20, 4.8, { S: [[0, 4, 'arch']], E: [[-4, 4, 'arch'], [4, 3, 'win']] }, { t: 'panel', p: 0x9aa4b4, c: CYAN, roof: true }),
      { x: -28, y: 0, z: -20, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: -22, y: 0, z: -14, w: 4, h: 1.1, d: 0.9, t: 'barrier' },
      // East: Subway Train Platform (B) — two realistic train cars + platform barrier
      { x: 24, y: 0, z: -18, w: 4, h: 3.2, d: 18, t: 'container', p: BLUE, c: CYAN },
      { x: 35, y: 0, z: -12, w: 4, h: 3.2, d: 18, t: 'container', p: WHITE, c: PINK },
      { x: 29.5, y: 0, z: -24, w: 4, h: 1.1, d: 0.9, t: 'barrier' },
      { x: 29.5, y: 0, z: -4, w: 2.4, h: 1.25, d: 2.4, t: 'crate' },
      // Center: Raised Ticket Concourse (1.6 m platform, walkable stairs N & S)
      { x: 0, y: 0, z: 0, w: 12, h: 1.6, d: 10, t: 'concrete', p: 0x8e96a2, c: CYAN },
      { x: 0, y: 1.6, z: -4.8, w: 12, h: 0.9, d: 0.25, t: 'barrier' },
      { x: 0, y: 1.6, z: 4.8, w: 12, h: 0.9, d: 0.25, t: 'barrier' },
      ...stairs(0, 7.4, 'N', 3.5, 1.6, 'concrete', 0x8e96a2),
      ...stairs(0, -7.4, 'S', 3.5, 1.6, 'concrete', 0x8e96a2),
      // Framing buildings & south station cover
      { x: -28, y: 0, z: 14, w: 12, h: 5.2, d: 14, t: 'brick', p: 0x6e727c, c: ORANGE, bld: true },
      { x: 26, y: 0, z: 16, w: 12, h: 5.2, d: 12, t: 'panel', p: 0x7a8494, c: CYAN, bld: true },
      { x: 0, y: 0, z: 22, w: 6, h: 1.1, d: 1, t: 'barrier' },
      { x: 0, y: 0, z: -24, w: 6, h: 1.1, d: 1, t: 'barrier' },
    ],
    props: [
      ['vending', -16.5, 2, Math.PI / 2], ['vending', 16.5, 2, -Math.PI / 2],
      ['bench', 21.5, -14, -Math.PI / 2], ['bench', 21.5, -22, -Math.PI / 2],
      ['car', -12, 30, 0, 0x3a78b0], ['car', 14, -32, 0, 0xc0503a],
      ['post', -12, 10], ['post', 12, 10], ['post', -12, -10], ['post', 12, -10],
    ],
    spawns: [
      [-35, 0, 34], [35, 0, 34], [0, 0, 36], [-36, 0, -34], [35, 0, -34], [0, 0, -36], [-11, 0, 0], [11, 0, 0],
    ],
    teamSpawns: {
      a: [[-10, 0, 36], [-5, 0, 36], [0, 0, 36], [5, 0, 36], [10, 0, 36]],
      b: [[-10, 0, -36], [-5, 0, -36], [0, 0, -36], [5, 0, -36], [10, 0, -36]],
    },
    sites: [{ name: 'A', x: -26, z: -20, r: 4.5 }, { name: 'B', x: 29.5, z: -16, r: 4.5 }],
    callouts: [
      { name: 'Ticket Hall (A)', x: -26, z: -18 }, { name: 'Train Platform (B)', x: 29, z: -16 },
      { name: 'Concourse', x: 0, z: 0 }, { name: 'West Approach', x: -26, z: -2 },
      { name: 'East Platform', x: 29, z: 4 }, { name: 'North Track', x: 0, z: -26 },
      { name: 'South Lobby', x: 0, z: 26 }, { name: 'Defender Spawn', x: 0, z: -36 }, { name: 'Attacker Spawn', x: 0, z: 36 },
    ],
    pickups: [
      { t: 'hp', x: 0, z: 12 }, { t: 'hp', x: -12, z: -14 }, { t: 'hp', x: 14, z: 6 }, { t: 'hp', x: 0, z: 30 },
      { t: 'ammo', x: -26, z: 2 }, { t: 'ammo', x: 29, z: -8 }, { t: 'ammo', x: 0, z: -18 }, { t: 'ammo', x: 14, z: 26 },
    ],
    env: {
      sky: DUSK_SKY, fog: { color: [0.12, 0.14, 0.2], density: 0.009 },
      exposure: 1.05, bloom: 0.4, openSky: true,
      hemi: { sky: 0x90b0e0, ground: 0x2a2430, intensity: 1.0 },
      sun: { color: 0xd0e4ff, intensity: 1.4, pos: [-30, 35, 20] },
      floor: 'asphalt', wall: 'panel', wallLight: CYAN,
      lamps: [[-12, 18, CYAN], [12, 18, CYAN], [-12, -18, ORANGE], [12, -18, PINK]],
      wallSigns: [['TRANSIT', CYAN, 'N', 0, 8], ['TERMINAL A', ORANGE, 'N', -26, 6], ['PLATFORM B', PINK, 'N', 28, 6]],
      rain: false, hologram: false,
      skyline: { color: 0x14161e, windows: 0.4, beacons: true },
    },
  },

  // ---------------------------------------------------------------- 10. Skyline Rooftop (CoD Highrise + Deadshot.io Rooftop)
  // 80 m open-air skyscraper roof. West: Helipad (A) with low perimeter barriers and AC units.
  // East: Penthouse (B) with 2 clean doors + 2 windows. Center: walkable 2.4 m Skybridge!
  {
    id: 'rooftop', name: 'Skyline Rooftop', tag: 'High-rise rooftop. Helipad, glass penthouse, walkable central skybridge.',
    size: 80, wallHeight: 8,
    boxes: [
      // West: Raised Helipad Deck (0.8 m high, walkable 2-step approach) + HVAC units
      { x: -26, y: 0, z: -18, w: 16, h: 0.8, d: 16, t: 'concrete', p: 0x6a707a, c: CYAN },
      ...stairs(-26, -8.8, 'N', 6, 0.8, 'concrete', 0x6a707a),
      ...stairs(-16.8, -18, 'W', 6, 0.8, 'concrete', 0x6a707a),
      { x: -31, y: 0.8, z: -23, w: 3, h: 1.4, d: 2, t: 'steel', p: 0x8a929c },
      { x: -20, y: 0.8, z: -13, w: 3, h: 1.2, d: 1.2, t: 'barrier' },
      // East: Penthouse Lounge (B) — solid enterable roofed building with 2 doors + 2 windows
      ...enclosure(26, -18, 16, 16, 4.5, { S: [[0, 4, 'arch']], W: [[-4, 3.5, 'arch'], [4, 3.5, 'win']], N: [[0, 3.5, 'win']] }, { t: 'concrete', p: 0x8c929c, c: PINK, roof: true }),
      { x: 26, y: 0, z: -18, w: 3, h: 1.1, d: 1.2, t: 'barrier' },
      // Center: Walkable 2.4 m Skybridge spanning Mid (stairs from West & East)
      { x: 0, y: 2.0, z: 0, w: 14, h: 0.4, d: 4, t: 'steel', p: 0xa0a8b6, c: PINK },
      { x: 0, y: 2.4, z: -1.9, w: 14, h: 0.9, d: 0.2, t: 'barrier' },
      { x: 0, y: 2.4, z: 1.9, w: 14, h: 0.9, d: 0.2, t: 'barrier' },
      ...stairs(-10.6, 0, 'E', 3, 2.4, 'steel', 0xa0a8b6),
      ...stairs(10.6, 0, 'W', 3, 2.4, 'steel', 0xa0a8b6),
      // Rooftop HVAC & Elevator Housing blocks (realistic cover, break long sightlines)
      { x: -24, y: 0, z: 14, w: 10, h: 4.5, d: 8, t: 'concrete', p: 0x7a808a, bld: true },
      { x: 24, y: 0, z: 14, w: 10, h: 4.5, d: 8, t: 'concrete', p: 0x7a808a, bld: true },
      { x: 0, y: 0, z: 18, w: 6, h: 2.2, d: 3, t: 'steel', p: 0x8a929c },
      { x: 0, y: 0, z: -20, w: 6, h: 2.2, d: 3, t: 'steel', p: 0x8a929c },
      ...mx({ x: -12, y: 0, z: 26, w: 4, h: 1.1, d: 0.9, t: 'barrier' }),
    ],
    props: [
      ['planter', -14, -34], ['planter', 14, -34], ['planter', -14, 32], ['planter', 14, 32],
      ['bench', -8, 28, Math.PI], ['bench', 8, 28, Math.PI],
      ['barrel', -36, 4], ['barrel', 36, 4],
    ],
    spawns: [
      [-34, 0, 34], [34, 0, 34], [0, 0, 36], [-36, 0, -34], [36, 0, -34], [0, 0, -36], [-14, 0, 0], [14, 0, 0],
    ],
    teamSpawns: {
      a: [[-10, 0, 36], [-5, 0, 36], [0, 0, 36], [5, 0, 36], [10, 0, 36]],
      b: [[-10, 0, -36], [-5, 0, -36], [0, 0, -36], [5, 0, -36], [10, 0, -36]],
    },
    sites: [{ name: 'A', x: -25, z: -18, r: 4.5 }, { name: 'B', x: 26, z: -18, r: 4.5 }],
    callouts: [
      { name: 'Helipad (A)', x: -26, z: -18 }, { name: 'Penthouse (B)', x: 26, z: -18 },
      { name: 'Skybridge', x: 0, z: 0 }, { name: 'North HVAC', x: 0, z: -20 },
      { name: 'South HVAC', x: 0, z: 18 }, { name: 'West Deck', x: -34, z: 0 },
      { name: 'East Deck', x: 34, z: 0 }, { name: 'Defender Spawn', x: 0, z: -36 }, { name: 'Attacker Spawn', x: 0, z: 36 },
    ],
    pickups: [
      { t: 'hp', x: 0, z: -12 }, { t: 'hp', x: 0, z: 12 }, { t: 'hp', x: -35, z: 0 }, { t: 'hp', x: 35, z: 0 },
      { t: 'ammo', x: -14, z: -18 }, { t: 'ammo', x: 14, z: -18 }, { t: 'ammo', x: 0, z: 28 }, { t: 'ammo', x: 0, z: -28 },
    ],
    env: {
      sky: DUSK_SKY, fog: { color: [0.22, 0.16, 0.24], density: 0.0075 },
      exposure: 1.05, bloom: 0.35, openSky: true,
      hemi: { sky: 0x9ab0e8, ground: 0x3a2a24, intensity: 1.1 },
      sun: { color: 0xffb27a, intensity: 2.2, pos: [-40, 28, -30] },
      floor: 'asphalt', wall: 'concrete', wallLight: PINK,
      lamps: [[18, 22, PINK], [-18, -28, CYAN], [18, -28, ORANGE], [-18, 22, CYAN]],
      wallSigns: [['SKYLINE', PINK, 'N', 0, 8], ['HELIPAD', CYAN, 'N', -26, 6], ['PENTHOUSE', ORANGE, 'N', 26, 6]],
      rain: false, hologram: false, skyline: { color: 0x181a24, windows: 0.55, beacons: true },
    },
  },

  // ---------------------------------------------------------------- 11. Data Vault (CoD Dome + Deadshot.io Symmetrical Arena)
  // 80 m open-air high-tech courtyard. Clean central Vault Bunker (2 opposing doors + 2 peek windows),
  // outer security perimeter with shipping containers, and walkable flank ramps.
  {
    id: 'vault', name: 'Data Vault', tag: 'CoD Dome-style arena. Central vault bunker, symmetric flanking lanes.',
    size: 80, wallHeight: 8,
    boxes: [
      // Central Vault Bunker: 2 opposing N/S arch doors + 2 E/W peek windows (NO 4-way maze)
      ...enclosure(0, 0, 14, 14, 4.8, { N: [[0, 4, 'arch']], S: [[0, 4, 'arch']], W: [[0, 4, 'win']], E: [[0, 4, 'win']] }, { t: 'panel', p: 0x8a9ab0, c: CYAN, roof: true }),
      { x: 0, y: 0, z: 0, w: 3, h: 1.1, d: 3, t: 'steel', p: 0x222834, c: CYAN },
      // Site A (West Wing) & Site B (East Wing) protective container & barrier compounds
      box6(-28, 0, 'z', BLUE), box6(-28, 0, 'z', GREY, 1),
      box6(28, 0, 'z', RUST), box6(28, 0, 'z', GREY, 1),
      ...mx({ x: -20, y: 0, z: -14, w: 5, h: 1.1, d: 0.9, t: 'barrier' }),
      ...mx({ x: -20, y: 0, z: 14, w: 5, h: 1.1, d: 0.9, t: 'barrier' }),
      // Walkable flank perches on NW / NE corners overlooking Site A & B
      { x: -30, y: 0, z: -24, w: 8, h: 1.6, d: 6, t: 'concrete', p: 0x8a9ab0 },
      ...stairs(-22.4, -24, 'W', 3, 1.6, 'concrete', 0x8a9ab0),
      { x: 30, y: 0, z: -24, w: 8, h: 1.6, d: 6, t: 'concrete', p: 0x8a9ab0 },
      ...stairs(22.4, -24, 'E', 3, 1.6, 'concrete', 0x8a9ab0),
      // South & North courtyard buildings/containers breaking spawn lines
      ...mx({ x: -16, y: 0, z: 24, w: 10, h: 4.5, d: 8, t: 'panel', p: 0x7c8a9e, c: CYAN, bld: true }),
      ...mx({ x: -14, y: 0, z: -24, w: 4, h: 2.4, d: 4, t: 'steel', p: 0x5c6674 }),
      { x: 0, y: 0, z: -20, w: 6, h: 1.1, d: 0.9, t: 'barrier' },
      { x: 0, y: 0, z: 20, w: 6, h: 1.1, d: 0.9, t: 'barrier' },
    ],
    props: [
      ['car', -35, 22, Math.PI / 2, 0x3a78b0], ['car', 35, 22, Math.PI / 2, 0xc0503a],
      ['barrel', -24, -10], ['barrel', 24, -10], ['planter', -8, 32], ['planter', 8, 32],
      ['post', -12, 12], ['post', 12, 12], ['post', -12, -12], ['post', 12, -12],
    ],
    spawns: [
      [-35, 0, 35], [35, 0, 35], [0, 0, 36], [-35, 0, -34], [35, 0, -34], [0, 0, -36], [-35, 0, 0], [35, 0, 0],
    ],
    teamSpawns: {
      a: [[-10, 0, 36], [-5, 0, 36], [0, 0, 36], [5, 0, 36], [10, 0, 36]],
      b: [[-10, 0, -36], [-5, 0, -36], [0, 0, -36], [5, 0, -36], [10, 0, -36]],
    },
    sites: [{ name: 'A', x: -33, z: 0, r: 4.5 }, { name: 'B', x: 33, z: 0, r: 4.5 }],
    callouts: [
      { name: 'Vault Core', x: 0, z: 0 }, { name: 'A Wing', x: -33, z: 0 }, { name: 'B Wing', x: 33, z: 0 },
      { name: 'A Perch', x: -30, z: -24 }, { name: 'B Perch', x: 30, z: -24 },
      { name: 'North Yard', x: 0, z: -24 }, { name: 'South Yard', x: 0, z: 24 },
      { name: 'Defender Spawn', x: 0, z: -36 }, { name: 'Attacker Spawn', x: 0, z: 36 },
    ],
    pickups: [
      { t: 'hp', x: 0, z: 3.5 }, { t: 'hp', x: -22, z: 0 }, { t: 'hp', x: 22, z: 0 }, { t: 'hp', x: 0, z: 30 },
      { t: 'ammo', x: 0, z: -14 }, { t: 'ammo', x: 0, z: 14 }, { t: 'ammo', x: -34, z: -12 }, { t: 'ammo', x: 34, z: -12 },
    ],
    env: {
      sky: DUSK_SKY, fog: { color: [0.06, 0.09, 0.14], density: 0.009 },
      exposure: 1.05, bloom: 0.4, openSky: true,
      hemi: { sky: 0xb0d0f0, ground: 0x303844, intensity: 1.1 },
      sun: { color: 0xe0f0ff, intensity: 1.6, pos: [25, 45, -15] },
      floor: 'dock', wall: 'panel', wallLight: CYAN,
      lamps: [[-14, 16, CYAN], [14, 16, CYAN], [-14, -16, CYAN], [14, -16, CYAN]],
      wallSigns: [['DATA VAULT', CYAN, 'N', 0, 9], ['WING A', ORANGE, 'W', 0, 5], ['WING B', PINK, 'E', 0, 5]],
      rain: false, hologram: false, skyline: { color: 0x141820, windows: 0.35, beacons: true },
    },
  },

  // ---------------------------------------------------------------- 12. Canal District (Valorant Pearl)
  // 80 m open-air evening district. West side: compact Old Town brick buildings (tight CQB street for SMGs/Shotguns).
  // East side: wide Canal Promenade with parked cars and 2 walkable arched canal bridges (for Rifles/Snipers).
  // Connected in the center by 1 Stone Footbridge.
  {
    id: 'canal', name: 'Canal District', tag: 'Valorant Pearl-style split. Tight Old Town street vs. long Canal bridges.',
    size: 80, wallHeight: 8,
    boxes: [
      // West: Old Town Brick Buildings (solid architectural blocks framing a clean street + Market Square A)
      { x: -16, y: 0, z: -16, w: 12, h: 6, d: 14, t: 'brick', p: 0x9c6a58, c: ORANGE, bld: true },
      { x: -16, y: 0, z: 16, w: 12, h: 6, d: 14, t: 'brick', p: 0x8a5e50, c: CYAN, bld: true },
      { x: -35, y: 0, z: 0, w: 10, h: 5.5, d: 16, t: 'brick', p: 0x9c6a58, bld: true },
      // East: Canal Promenade dividers & 2 walkable arched Canal Bridges (1.2 m decks + stairs)
      { x: 24, y: 0, z: 0, w: 2.2, h: 1.1, d: 8, t: 'concrete', p: 0xa8a094 },
      { x: 24, y: 0, z: -14, w: 12, h: 1.2, d: 5, t: 'concrete', p: 0xb8b0a0, c: ORANGE },
      ...stairs(24, -18.3, 'S', 4, 1.2, 'concrete', 0xb8b0a0),
      ...stairs(24, -9.7, 'N', 4, 1.2, 'concrete', 0xb8b0a0),
      { x: 24, y: 0, z: 14, w: 12, h: 1.2, d: 5, t: 'concrete', p: 0xb8b0a0, c: CYAN },
      ...stairs(24, 9.7, 'S', 4, 1.2, 'concrete', 0xb8b0a0),
      ...stairs(24, 18.3, 'N', 4, 1.2, 'concrete', 0xb8b0a0),
      // Central Stone Footbridge linking West Old Town to East Canal
      { x: 0, y: 0, z: 0, w: 8, h: 1.2, d: 5, t: 'concrete', p: 0xb8b0a0, c: ORANGE },
      ...stairs(-5.8, 0, 'E', 3.5, 1.2, 'concrete', 0xb8b0a0),
      ...stairs(5.8, 0, 'W', 3.5, 1.2, 'concrete', 0xb8b0a0),
      // Site A (Market Square) & Site B (Canal Lock) Cover
      { x: -32, y: 0, z: -28, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: -24, y: 0, z: -28, w: 4, h: 1.1, d: 0.9, t: 'barrier' },
      { x: 28, y: 0, z: -28, w: 2.4, h: 2.4, d: 2.4, t: 'crate' },
      { x: 18, y: 0, z: -26, w: 4, h: 1.1, d: 0.9, t: 'barrier' },
      { x: 0, y: 0, z: -16, w: 5, h: 1.1, d: 0.9, t: 'barrier' },
      { x: 0, y: 0, z: 16, w: 5, h: 1.1, d: 0.9, t: 'barrier' },
    ],
    props: [
      ['stall', -24, -18, Math.PI / 2], ['stall', -24, 18, Math.PI / 2],
      ['fountain', -29, -20], ['car', 34, 24, Math.PI / 2, 0xd9a03a], ['car', 34, -22, Math.PI / 2, 0x3a78b0],
      ['planter', -8, 30], ['planter', 8, 30], ['planter', -8, -30], ['planter', 8, -30],
      ['bench', 12, -2, Math.PI / 2], ['bench', -12, 2, -Math.PI / 2],
      ['post', -26, 28], ['post', 14, 24], ['post', 14, -24], ['post', -26, -28],
    ],
    spawns: [
      [-35, 0, 35], [35, 0, 35], [0, 0, 36], [-35, 0, -35], [35, 0, -35], [0, 0, -36], [-26, 0, 0], [14, 0, 0],
    ],
    teamSpawns: {
      a: [[-10, 0, 36], [-5, 0, 36], [0, 0, 36], [5, 0, 36], [10, 0, 36]],
      b: [[-10, 0, -36], [-5, 0, -36], [0, 0, -36], [5, 0, -36], [10, 0, -36]],
    },
    sites: [{ name: 'A', x: -29, z: -29, r: 4.5 }, { name: 'B', x: 26, z: -29, r: 4.5 }],
    callouts: [
      { name: 'Market Square (A)', x: -29, z: -29 }, { name: 'Canal Lock (B)', x: 26, z: -29 },
      { name: 'Footbridge', x: 0, z: 0 }, { name: 'Old Town', x: -26, z: 0 },
      { name: 'North Bridge', x: 24, z: -14 }, { name: 'South Bridge', x: 24, z: 14 },
      { name: 'Promenade', x: 14, z: 0 }, { name: 'Defender Spawn', x: 0, z: -36 }, { name: 'Attacker Spawn', x: 0, z: 36 },
    ],
    pickups: [
      { t: 'hp', x: -26, z: 0 }, { t: 'hp', x: 14, z: 0 }, { t: 'hp', x: 0, z: 24 }, { t: 'hp', x: 0, z: -24 },
      { t: 'ammo', x: -22, z: -20 }, { t: 'ammo', x: 34, z: 0 }, { t: 'ammo', x: -12, z: 30 }, { t: 'ammo', x: 12, z: -30 },
    ],
    env: {
      sky: DUSK_SKY, fog: { color: [0.16, 0.14, 0.18], density: 0.009 },
      exposure: 1.05, bloom: 0.3, openSky: true,
      hemi: { sky: 0xaac0e0, ground: 0x4a3a2a, intensity: 1.1 },
      sun: { color: 0xffd2a0, intensity: 1.8, pos: [-30, 35, 20] },
      floor: 'asphalt', wall: 'brick', wallLight: ORANGE,
      lamps: [[-26, 20, ORANGE], [14, 20, ORANGE], [-26, -20, ORANGE], [14, -20, ORANGE]],
      wallSigns: [['CANAL DISTRICT', ORANGE, 'N', 0, 9], ['OLD TOWN', CYAN, 'N', -28, 6], ['PROMENADE', ORANGE, 'N', 26, 6]],
      rain: false, hologram: false, skyline: { color: 0x1c1e26, windows: 0.35, beacons: false },
    },
  },
];

export const mapById = (id) => MAPS.find((m) => m.id === id) || MAPS[0];

// Defaults for older code (the server uses the first map's spawns).
export const ARENA = { size: MAPS[0].size, wallHeight: MAPS[0].wallHeight };
export const BOXES = MAPS[0].boxes;
export const SPAWNS = MAPS[0].spawns;

// Weapon tuning.
//   body/head    damage per bullet (per pellet for the shotgun)
//   interval     ms between shots       auto     hold to keep firing
//   spread       base inaccuracy        adsSpread  multiplier while aiming (right mouse)
//   moveSpread   extra inaccuracy while moving
//   falloff      [start, end] metres: damage drops to 30% between these
//   adsFov       zoom level while aiming (lower = more zoom)   kick  recoil
export const WEAPONS = {
  rifle: {
    id: 'rifle', slot: 1, name: 'Pulse Rifle', short: 'RIFLE', color: 0x00e5ff,
    body: 20, head: 50, interval: 100, mag: 30, reload: 1500, range: 120, auto: true, pellets: 1,
    spread: 0.003, adsSpread: 0.4, moveSpread: 0.01, adsFov: 58, kick: 0.009, reserve: 90, price: 2900,
  },
  shotgun: {
    id: 'shotgun', slot: 2, name: 'Scatter Gun', short: 'SHOTGUN', color: 0xff8a00,
    body: 11, head: 16, interval: 750, mag: 6, reload: 2000, range: 40, auto: false, pellets: 10,
    spread: 0.055, adsSpread: 0.8, moveSpread: 0.008, adsFov: 68, kick: 0.045, falloff: [8, 30], reserve: 24, price: 1200,
  },
  sniper: {
    id: 'sniper', slot: 3, name: 'Rail Sniper', short: 'SNIPER', color: 0xff2bd6,
    body: 110, head: 250, interval: 1250, mag: 5, reload: 2600, range: 220, auto: false, pellets: 1,
    // Right click toggles the scope (click again for more zoom): adsFov = first zoom, adsFov2 = second. pierce = ignores most armor.
    spread: 0.06, adsSpread: 0, moveSpread: 0.04, adsFov: 30, adsFov2: 11, kick: 0.07, scope: true, pierce: 0.8, speed: 0.88, reserve: 15, price: 4700,
  },
  pistol: {
    id: 'pistol', slot: 4, name: 'Volt Pistol', short: 'PISTOL', color: 0x7cff4f,
    body: 18, head: 45, interval: 160, mag: 12, reload: 1100, range: 80, auto: false, pellets: 1,
    spread: 0.004, adsSpread: 0.5, moveSpread: 0.006, adsFov: 64, kick: 0.012, speed: 1.05, reserve: 48, price: 0,
  },
  // SMG: very fast, low damage per bullet, accurate on the move.
  smg: {
    id: 'smg', slot: 7, name: 'Hornet SMG', short: 'SMG', color: 0x4dffb8,
    body: 14, head: 28, interval: 65, mag: 35, reload: 1400, range: 60, auto: true, pellets: 1,
    spread: 0.006, adsSpread: 0.6, moveSpread: 0.004, adsFov: 66, kick: 0.006, falloff: [18, 50], speed: 1.06, reserve: 105, price: 1700,
  },
  // Burst rifle: one click fires 3 quick shots (burstGap ms apart), then a short pause (interval = whole cycle).
  burst: {
    id: 'burst', slot: 8, name: 'Trident Burst', short: 'BURST', color: 0xffc04d,
    body: 24, head: 60, interval: 340, burst: 3, burstGap: 65, mag: 30, reload: 1600, range: 110, auto: false, pellets: 1,
    spread: 0.002, adsSpread: 0.35, moveSpread: 0.012, adsFov: 56, kick: 0.016, reserve: 90, price: 2400,
  },
  // Heavy pistol: one-shot headshots, but big recoil and very inaccurate while running.
  cannon: {
    id: 'cannon', slot: 5, name: 'Hand Cannon', short: 'CANNON', color: 0xffe600,
    body: 45, head: 110, interval: 450, mag: 7, reload: 1800, range: 100, auto: false, pellets: 1,
    spread: 0.003, adsSpread: 0.5, moveSpread: 0.04, adsFov: 60, kick: 0.065, reserve: 21, price: 700,
  },
  // Melee. Left click = quick slash (body), right click = heavy stab (heavy).
  // Hitting someone from behind multiplies damage (backstab).
  knife: {
    id: 'knife', slot: 6, name: 'Arc Blade', short: 'KNIFE', color: 0x8b5cff, melee: true,
    body: 50, heavy: 75, backstab: 2, interval: 420, heavyInterval: 950, range: 2.3, mag: 0,
    speed: 1.15, price: 0,
  },
};
//   reserve: spare ammo beyond the magazine (refilled by ammo boxes and each life)
//   price: cost in Demolition's buy menu (the pistol and knife are free)

// Demolition economy
export const ECONOMY = {
  start: 800, max: 9000, kill: 300, roundWin: 3000, roundLoss: 1900, plant: 300,
  armorPrice: 1000, buyTime: 15, // seconds you can still buy after the round starts
};

export const MAX_HP = 100;
export const RESPAWN_MS = 3000;
