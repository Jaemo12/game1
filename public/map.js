// Shared between the browser and the server.
//
// MAPS: each map has a layout (boxes + spawn points) and an `env` describing how it looks.
// Each box: x/z = center, y = bottom, w/h/d = size,
//   t = material: concrete | barrier | crate | container | steel | brick
//   p = paint/tint color, c = small neon accent color (used sparingly).
// Players can jump about 1.4 m, so anything taller needs a crate (or similar) next to it.

import { LAYOUTS, buildLayout } from './layouts.js';

const CYAN = 0x00e5ff, PINK = 0xff2bd6, ORANGE = 0xff8a00, VIOLET = 0x8b5cff, GREEN = 0x7cff4f;
// Neon Academy colors
const SCHOOL_WALL = 0xc8d0e0, DESK = 0xe8ecf4, TEACHER = 0x5a6a8a, SHELF = 0x6a4a3a, BENCH = 0x8a93a8;
const LOCKER_A = 0x3f6fae, LOCKER_B = 0xb04a5a, LOCKER_C = 0x2f8a8a;
const SAND = 0xd9bd8c, SAND2 = 0xc4a272, TERRA = 0xb5654a, STEEL_P = 0xdde2ea;
const RUST = 0x9a3f2c, BLUE = 0x2f5a8c, DGREEN = 0x3f6e4c, GREY = 0x8a8f96, OCHRE = 0xc06a2b, WHITE = 0xd8d8d0;

function mirror4(b) {
  // Repeat a box in all four quadrants.
  return [
    { ...b },
    { ...b, x: -b.x },
    { ...b, z: -b.z },
    { ...b, x: -b.x, z: -b.z },
  ];
}

// A 6 m shipping container. axis 'x' or 'z' = which way it is long. level 0 = on the ground, 1 = stacked.
const box6 = (x, z, axis, paint, level = 0) => ({
  x, z, y: level * 2.4, w: axis === 'x' ? 6 : 2.4, h: 2.4, d: axis === 'x' ? 2.4 : 6, t: 'container', p: paint,
});


// Straight wall between two points (axis-aligned), 0.8 m thick.
const wall = (x1, z1, x2, z2, h = 4.5, p = 0xcdbfa8, c, t = 'concrete') => ({
  x: (x1 + x2) / 2, z: (z1 + z2) / 2, y: 0, w: Math.max(0.8, Math.abs(x2 - x1)), h, d: Math.max(0.8, Math.abs(z2 - z1)), t, p, wd: true, ...(c ? { c } : {}),
});
const mx = (b) => [b, { ...b, x: -b.x }]; // repeat on the other side of the map

const CORNER_SPAWNS = [
  [0, 0, -28], [0, 0, 28], [-28, 0, 0], [28, 0, 0],
  [-28, 0, -28], [28, 0, 28], [-28, 0, 28], [28, 0, -28],
];

// Sky colors are linear RGB (0..1+). sunDir points towards the sun.
const DUSK_SKY = {
  top: [0.03, 0.045, 0.12], mid: [0.16, 0.13, 0.26], hor: [0.55, 0.28, 0.3], horSun: [1.1, 0.5, 0.22],
  sunDir: [-0.75, 0.25, -0.5], sunGlow: [1.2, 0.55, 0.25], cloudDark: [0.22, 0.17, 0.26], cloudLit: [0.8, 0.42, 0.3],
  below: [0.12, 0.1, 0.14], clouds: 0.7,
};

// ---- room maps: a 5 x 5 grid of 16 m rooms. D = wall with a 4 m doorway, S = solid wall, O = open (rooms merge).
const ROOM_LINES = [-40, -24, -8, 8, 24, 40];
function roomWalls(vert, horiz, h, colors) {
  const out = [];
  const add = (kind, fixed, a, b, alongZ, p) => {
    if (kind === 'O') return;
    const mid = (a + b) / 2;
    for (const [s, e] of kind === 'D' ? [[a, mid - 2], [mid + 2, b]] : [[a, b]]) {
      out.push(alongZ ? wall(fixed, s, fixed, e, h, p) : wall(s, fixed, e, fixed, h, p));
    }
  };
  vert.forEach((row, r) => [...row].forEach((k, c) => add(k, ROOM_LINES[c + 1], ROOM_LINES[r], ROOM_LINES[r + 1], true, colors[(r + c) % colors.length])));
  horiz.forEach((row, r) => [...row].forEach((k, c) => add(k, ROOM_LINES[r + 1], ROOM_LINES[c], ROOM_LINES[c + 1], false, colors[(r + c + 1) % colors.length])));
  return out;
}
// A little cover in each room, kept away from the doorway lines in the middle.
function roomCover() {
  const out = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
    const x = -32 + c * 16, z = -32 + r * 16, k = (r * 3 + c * 5) % 4;
    if ((c === 0 || c === 4) && r < 2) continue; // bombsites get their own
    if ((r === 0 || r === 4) && c === 2) continue; // spawns stay clear
    if (k === 0) out.push({ x: x - 4, y: 0, z: z - 4, w: 2.5, h: 2.5, d: 2.5, t: 'crate' }, { x: x + 4, y: 0, z: z + 3.5, w: 4, h: 1.2, d: 1, t: 'barrier' });
    if (k === 1) out.push({ x: x + 4, y: 0, z: z - 4, w: 2, h: 1.25, d: 2, t: 'crate' }, { x: x - 4, y: 0, z: z + 4, w: 2, h: 1.25, d: 2, t: 'crate' });
    if (k === 2) out.push({ x: x - 4.5, y: 0, z: z + 3.5, w: 1, h: 1.2, d: 4, t: 'barrier' }, { x: x + 4, y: 0, z: z - 4, w: 2.5, h: 2.4, d: 2.5, t: 'steel' });
    if (k === 3) out.push({ x: x + 3.8, y: 0, z: z + 3.8, w: 2.5, h: 1.25, d: 2.5, t: 'crate' }, { x: x - 4, y: 0, z: z - 4.5, w: 4, h: 1.2, d: 1, t: 'barrier' });
  }
  return out;
}

export const MAPS = [
  // ---------------------------------------------------------------- Dusk Yard
  {
    id: 'yard', name: 'Dusk Yard', tag: 'Rainy dusk lot. Crates, barriers and containers.',
    size: 64, wallHeight: 7,
    boxes: [
      // Center concrete bunker + crates to climb it
      { x: 0, y: 0, z: 0, w: 8, h: 2.6, d: 8, c: PINK, t: 'concrete' },
      { x: 5.5, y: 0, z: 0, w: 3, h: 1.3, d: 3, t: 'crate' },
      { x: -5.5, y: 0, z: 0, w: 3, h: 1.3, d: 3, t: 'crate' },
      // Tall concrete pillars
      ...mirror4({ x: 14, y: 0, z: 14, w: 2, h: 6, d: 2, c: VIOLET, t: 'concrete' }),
      // Low cover: concrete road barriers
      { x: 0, y: 0, z: 16, w: 12, h: 1.2, d: 1, t: 'barrier' },
      { x: 0, y: 0, z: -16, w: 12, h: 1.2, d: 1, t: 'barrier' },
      { x: 16, y: 0, z: 0, w: 1, h: 1.2, d: 12, t: 'barrier' },
      { x: -16, y: 0, z: 0, w: 1, h: 1.2, d: 12, t: 'barrier' },
      // Scattered crates
      ...mirror4({ x: 22, y: 0, z: 8, w: 2.5, h: 2.5, d: 2.5, t: 'crate' }),
      ...mirror4({ x: 8, y: 0, z: 24, w: 2.5, h: 1.2, d: 4, t: 'crate' }),
      ...mirror4({ x: 7, y: 0, z: 9, w: 1.5, h: 1.5, d: 1.5, t: 'crate' }),
      // Shipping containers to climb on, with a step crate each
      { x: 24, y: 0, z: -22, w: 8, h: 2.4, d: 6, t: 'container', p: RUST },
      { x: 24, y: 0, z: -17.5, w: 3, h: 1.2, d: 3, t: 'crate' },
      { x: -24, y: 0, z: 22, w: 8, h: 2.4, d: 6, t: 'container', p: BLUE },
      { x: -24, y: 0, z: 17.5, w: 3, h: 1.2, d: 3, t: 'crate' },
      // Long mid walls (tall, block sightlines): steel plate
      { x: -24, y: 0, z: -12, w: 1, h: 4, d: 10, t: 'steel' },
      { x: 24, y: 0, z: 12, w: 1, h: 4, d: 10, t: 'steel', p: DGREEN },
    ],
    spawns: CORNER_SPAWNS,
    // Team modes: side a = blue / attackers, side b = red / defenders. Bombsites for Demolition.
    teamSpawns: {
      a: [[-12, 0, -29], [-6, 0, -29], [0, 0, -29], [6, 0, -29], [12, 0, -29]],
      b: [[-12, 0, 29], [-6, 0, 29], [0, 0, 29], [6, 0, 29], [12, 0, 29]],
    },
    sites: [{ name: 'A', x: -17, z: 21, r: 3.5 }, { name: 'B', x: 17, z: 21, r: 3.5 }],
    pickups: [
      { t: 'hp', x: -10, z: -6 }, { t: 'hp', x: 10, z: 6 }, { t: 'hp', x: 0, z: -22 }, { t: 'hp', x: 0, z: 22 },
      { t: 'ammo', x: -22, z: 0 }, { t: 'ammo', x: 22, z: 0 }, { t: 'ammo', x: -12, z: -22 }, { t: 'ammo', x: 12, z: 22 },
    ],
    env: {
      sky: DUSK_SKY,
      fog: { color: [0.2, 0.16, 0.22], density: 0.012 },
      exposure: 1.0, bloom: 0.35,
      hemi: { sky: 0x8a9ad0, ground: 0x3a2a24, intensity: 0.9 },
      sun: { color: 0xffb27a, intensity: 1.9, pos: [-45, 22, -30] },
      floor: 'asphalt', wall: 'wall', wallLight: 0x9fd8ff,
      lamps: [[19.5, 19.5, 0xffb070], [-19.5, -19.5, 0xffb070], [19.5, -19.5, 0xdfe8ff], [-19.5, 19.5, 0xffb070]],
      // Signs on the outer walls: [text, color, wall N/S/E/W, position along the wall, width]
      wallSigns: [
        ['NEON ARENA', PINK, 'N', 0, 9], ['ARC-7', CYAN, 'N', -19, 5], ['OPEN 24H', ORANGE, 'S', -14, 6],
        ['VOLT//', GREEN, 'S', 13, 5], ['SECTOR 9', VIOLET, 'E', 9, 6], ['RAIN CITY', CYAN, 'W', -9, 6.5],
      ],
      rain: true, rainColor: [0.16, 0.18, 0.24], hologram: true, centerLight: 0xff4fb0,
      skyline: { color: 0x1c1e26, windows: 0.45, beacons: true },
    },
  },

  // ---------------------------------------------------------------- Harbor
  {
    id: 'harbor', name: 'Harbor', tag: 'Sunny docks. Stacked containers and long sightlines.',
    size: 64, wallHeight: 7,
    boxes: [
      // West container row (one double stack at each end)
      box6(-22, -20, 'z', RUST), box6(-22, -20, 'z', BLUE, 1),
      box6(-22, -11, 'z', DGREEN),
      box6(-22, 11, 'z', GREY),
      box6(-22, 20, 'z', OCHRE), box6(-22, 20, 'z', WHITE, 1),
      { x: -18.6, y: 0, z: -15.5, w: 2, h: 1.2, d: 2, t: 'crate' }, // steps up the west row
      // East container row
      box6(22, -20, 'z', WHITE), box6(22, -20, 'z', RUST, 1),
      box6(22, -11, 'z', BLUE),
      box6(22, 11, 'z', OCHRE),
      box6(22, 20, 'z', DGREEN), box6(22, 20, 'z', GREY, 1),
      { x: 18.6, y: 0, z: 15.5, w: 2, h: 1.2, d: 2, t: 'crate' },
      // Center: a square of containers with gaps at the corners, and a climbable tower on the north side
      box6(0, -6, 'x', BLUE), box6(0, 6, 'x', RUST), box6(-6, 0, 'z', OCHRE), box6(6, 0, 'z', DGREEN),
      // Climb: ground crate -> container roof -> crate -> half container on top (sniper perch)
      { x: -2.2, y: 0, z: -9, w: 1.6, h: 1.2, d: 2, t: 'crate' },
      { x: -1.0, y: 2.4, z: -6, w: 1.2, h: 1.2, d: 2, t: 'crate' },
      { x: 1.5, y: 2.4, z: -6, w: 3, h: 2.4, d: 2.4, t: 'container', p: WHITE },
      { x: 0, y: 0, z: 0, w: 1.6, h: 1.6, d: 1.6, t: 'crate' },                  // cover inside the square
      // Scattered cargo
      { x: 12, y: 0, z: -20, w: 2.5, h: 2.5, d: 2.5, t: 'crate' },
      { x: -12, y: 0, z: 20, w: 2.5, h: 2.5, d: 2.5, t: 'crate' },
      { x: 13, y: 0, z: 14, w: 3, h: 1.2, d: 1.5, t: 'crate' },
      { x: -13, y: 0, z: -14, w: 3, h: 1.2, d: 1.5, t: 'crate' },
      { x: 10, y: 0, z: 24, w: 6, h: 1.2, d: 1, t: 'barrier' },
      { x: -10, y: 0, z: -24, w: 6, h: 1.2, d: 1, t: 'barrier' },
      // Mooring bollards along the waterfront
      ...[-20, -12, -4, 4, 12, 20].map((x) => ({ x, y: 0, z: 29.6, w: 0.5, h: 0.7, d: 0.5, t: 'steel', p: 0x2b2d31 })),
    ],
    spawns: CORNER_SPAWNS,
    teamSpawns: {
      a: [[-12, 0, -29], [-6, 0, -29], [0, 0, -29], [6, 0, -29], [12, 0, -29]],
      b: [[-12, 0, 27], [-6, 0, 27], [0, 0, 27], [6, 0, 27], [12, 0, 27]],
    },
    sites: [{ name: 'A', x: -14, z: 18, r: 4 }, { name: 'B', x: 14, z: 18, r: 4 }],
    pickups: [
      { t: 'hp', x: 0, z: -14 }, { t: 'hp', x: 0, z: 14 }, { t: 'hp', x: -16, z: 0 }, { t: 'hp', x: 16, z: 0 },
      { t: 'ammo', x: -10, z: -28 }, { t: 'ammo', x: 9, z: 26 }, { t: 'ammo', x: -27, z: 10 }, { t: 'ammo', x: 27, z: -10 },
    ],
    env: {
      sky: {
        top: [0.12, 0.28, 0.65], mid: [0.35, 0.55, 0.85], hor: [0.75, 0.82, 0.9], horSun: [1.0, 0.92, 0.8],
        sunDir: [0.48, 0.8, 0.32], sunGlow: [1.5, 1.3, 1.0], cloudDark: [0.72, 0.76, 0.84], cloudLit: [1.0, 0.98, 0.95],
        below: [0.45, 0.52, 0.6], clouds: 0.45,
      },
      fog: { color: [0.62, 0.7, 0.8], density: 0.007 },
      exposure: 1.0, bloom: 0.15,
      hemi: { sky: 0xc8dcff, ground: 0x8a7a66, intensity: 1.2 },
      sun: { color: 0xfff1dc, intensity: 3.0, pos: [30, 50, 20] },
      floor: 'dock', wall: 'wall', wallLight: null,
      openSide: 'S', // the south edge is a waterfront with a railing instead of a wall
      lamps: [], wallSigns: [], rain: false, hologram: false, cranes: true,
      skyline: { color: 0x5f6b7a, windows: 0.04, beacons: false },
    },
  },

  // ---------------------------------------------------------------- Neon Alley
  {
    id: 'alley', name: 'Neon Alley', tag: 'Rainy night streets. Tight corners, neon everywhere.',
    size: 64, wallHeight: 8,
    boxes: [
      // Four corner blocks
      { x: -19, y: 0, z: -19, w: 12, h: 7, d: 12, t: 'brick', p: 0xb0675a },
      { x: 19, y: 0, z: -19, w: 12, h: 7, d: 12, t: 'brick', p: 0x8f8a84 },
      { x: -19, y: 0, z: 19, w: 12, h: 7, d: 12, t: 'brick', p: 0x9c8a7a },
      { x: 19, y: 0, z: 19, w: 12, h: 7, d: 12, t: 'brick', p: 0xb0675a },
      // Edge blocks: two are tall, two are low shops you can climb onto
      { x: 0, y: 0, z: -24, w: 10, h: 2.6, d: 8, t: 'brick', p: 0xa59a8c },
      { x: 0, y: 0, z: 24, w: 10, h: 7, d: 8, t: 'brick', p: 0x8f8a84 },
      { x: -24, y: 0, z: 0, w: 8, h: 7, d: 10, t: 'brick', p: 0xa0705e },
      { x: 24, y: 0, z: 0, w: 8, h: 2.6, d: 10, t: 'brick', p: 0xa59a8c },
      { x: 0, y: 0, z: -18.8, w: 2, h: 1.3, d: 2, t: 'crate' },  // steps onto the low shops
      { x: 18.8, y: 0, z: 0, w: 2, h: 1.3, d: 2, t: 'crate' },
      // Plaza: newsstand kiosk, dumpsters, a food cart and crates
      { x: 0, y: 0, z: 0, w: 3, h: 2.4, d: 3, t: 'steel', p: 0x3f6e4c },
      { x: -8, y: 0, z: -6, w: 2.2, h: 1.4, d: 1.2, t: 'steel', p: 0x2f5a3c },
      { x: 8, y: 0, z: 6, w: 2.2, h: 1.4, d: 1.2, t: 'steel', p: 0x2f5a3c },
      { x: 6, y: 0, z: -8, w: 1.6, h: 1.2, d: 2.6, t: 'container', p: OCHRE },
      { x: -6, y: 0, z: 8, w: 1.5, h: 1.5, d: 1.5, t: 'crate' },
      { x: -9, y: 0, z: 9, w: 6, h: 1.2, d: 1, t: 'barrier' },
      { x: 9, y: 0, z: -9, w: 1, h: 1.2, d: 6, t: 'barrier' },
      // Back-alley cover
      { x: -29, y: 0, z: -10, w: 1.5, h: 1.5, d: 1.5, t: 'crate' },
      { x: 29, y: 0, z: 10, w: 1.5, h: 1.5, d: 1.5, t: 'crate' },
      { x: 10, y: 0, z: -29, w: 1.5, h: 1.5, d: 1.5, t: 'crate' },
      { x: -10, y: 0, z: 29, w: 1.5, h: 1.5, d: 1.5, t: 'crate' },
      { x: -29.4, y: 0, z: 12, w: 1.2, h: 1.4, d: 2.2, t: 'steel', p: 0x2f5a3c },
      { x: 29.4, y: 0, z: -12, w: 1.2, h: 1.4, d: 2.2, t: 'steel', p: 0x5a2f2f },
    ],
    spawns: [
      [-29, 0, -29], [29, 0, 29], [-29, 0, 29], [29, 0, -29],
      [0, 0, -30], [0, 0, 30], [-30, 0, 0], [30, 0, 0],
    ],
    teamSpawns: {
      a: [[-29, 0, -30], [-20, 0, -30], [-10, 0, -30], [14, 0, -30], [20, 0, -30]],
      b: [[-29, 0, 30], [-20, 0, 30], [-14, 0, 30], [14, 0, 30], [20, 0, 30]],
    },
    sites: [{ name: 'A', x: -9, z: 20, r: 3.5 }, { name: 'B', x: 9, z: 20, r: 3.5 }],
    pickups: [
      { t: 'hp', x: -11, z: 0 }, { t: 'hp', x: 11, z: 0 }, { t: 'hp', x: 0, z: -16 }, { t: 'hp', x: 0, z: 16 },
      { t: 'ammo', x: -29, z: -20 }, { t: 'ammo', x: 29, z: 20 }, { t: 'ammo', x: -20, z: -10 }, { t: 'ammo', x: 20, z: 10 },
    ],
    env: {
      sky: {
        top: [0.006, 0.004, 0.02], mid: [0.045, 0.018, 0.09], hor: [0.32, 0.07, 0.24], horSun: [0.32, 0.07, 0.24],
        sunDir: [0, -1, 0], sunGlow: [0, 0, 0], cloudDark: [0.16, 0.05, 0.16], cloudLit: [0.16, 0.05, 0.16],
        below: [0.02, 0.01, 0.035], clouds: 0.75,
      },
      fog: { color: [0.045, 0.02, 0.085], density: 0.022 },
      exposure: 1.05, bloom: 0.55,
      hemi: { sky: 0x4a3a9a, ground: 0x12061a, intensity: 0.5 },
      sun: { color: 0x8fa6ff, intensity: 0.45, pos: [-25, 45, -15] },
      floor: 'asphalt', wall: 'brick', wallLight: PINK,
      lamps: [[-10, -10, CYAN], [10, 10, PINK], [-10, 10, VIOLET], [10, -10, ORANGE], [-30, 20, CYAN], [30, -20, PINK]],
      wallSigns: [['CHINATOWN', PINK, 'N', 14, 8], ['RAMEN', ORANGE, 'S', -14, 5], ['HOTEL', CYAN, 'E', -16, 5]],
      // Shop signs on building faces: [text, color, x, y, z, rotationY, width]
      signs: [
        ['NOODLES', ORANGE, -12.95, 3.2, -19, Math.PI / 2, 4.5], ['ARCADE', PINK, 12.95, 3.2, -19, -Math.PI / 2, 4.5],
        ['KARAOKE', VIOLET, -12.95, 3.2, 19, Math.PI / 2, 4.5], ['24/7', GREEN, 12.95, 3.2, 19, -Math.PI / 2, 3.2],
        ['PAWN', CYAN, -19, 3.2, -12.95, 0, 3.6], ['BAR', PINK, 19, 3.2, 12.95, Math.PI, 3],
        ['CYBER CAFE', CYAN, 0, 4.2, 19.95, Math.PI, 6], ['TATTOO', ORANGE, -19.95, 4.2, 0, Math.PI / 2, 4.5],
      ],
      rain: true, rainColor: [0.22, 0.28, 0.42], hologram: true, centerLight: 0xff2bd6,
      skyline: { color: 0x0e1018, windows: 0.6, beacons: true, neon: true },
    },
  },

  // ---------------------------------------------------------------- Neon Academy
  // A futuristic school: classrooms (north), library + science lab (south), and a locker-lined
  // atrium in between with the school crest as a hologram. Room walls are 3.4 m (not climbable).
  {
    id: 'academy', name: 'Neon Academy', tag: 'Futuristic school at night. Classrooms, lockers and a holo-atrium.',
    size: 64, wallHeight: 8,
    boxes: [
      // Classroom 3-A (north-west) and 3-B (north-east): doors in the south and inner walls
      ...[-1, 1].flatMap((s) => [
        { x: s * 24, z: -18, w: 4, h: 3.4, d: 0.5, t: 'panel', p: SCHOOL_WALL },
        { x: s * 16, z: -18, w: 7, h: 3.4, d: 0.5, t: 'panel', p: SCHOOL_WALL },
        { x: s * 8, z: -18, w: 4, h: 3.4, d: 0.5, t: 'panel', p: SCHOOL_WALL },
        { x: s * 26, z: -25, w: 0.5, h: 3.4, d: 14, t: 'panel', p: SCHOOL_WALL },
        { x: s * 6, z: -29, w: 0.5, h: 3.4, d: 6, t: 'panel', p: SCHOOL_WALL },
        { x: s * 6, z: -20.75, w: 0.5, h: 3.4, d: 5.5, t: 'panel', p: SCHOOL_WALL },
        // desks (low cover) and the teacher's desk
        ...[-22, -18, -14, -10].flatMap((x) => [-28, -24.5].map((z) => ({ x: s * -x, z, w: 1.4, h: 0.8, d: 0.8, t: 'panel', p: DESK }))),
        { x: s * 16, z: -30.6, w: 3, h: 0.9, d: 1, t: 'panel', p: TEACHER },
      ]),
      // Library (south-west) and science lab (south-east)
      ...[-1, 1].flatMap((s) => [
        { x: s * 24, z: 18, w: 4, h: 3.4, d: 0.5, t: 'panel', p: SCHOOL_WALL },
        { x: s * 16, z: 18, w: 7, h: 3.4, d: 0.5, t: 'panel', p: SCHOOL_WALL },
        { x: s * 8, z: 18, w: 4, h: 3.4, d: 0.5, t: 'panel', p: SCHOOL_WALL },
        { x: s * 26, z: 25, w: 0.5, h: 3.4, d: 14, t: 'panel', p: SCHOOL_WALL },
        { x: s * 6, z: 29, w: 0.5, h: 3.4, d: 6, t: 'panel', p: SCHOOL_WALL },
        { x: s * 6, z: 20.75, w: 0.5, h: 3.4, d: 5.5, t: 'panel', p: SCHOOL_WALL },
      ]),
      { x: -23, z: 25, w: 0.6, h: 2.4, d: 5, t: 'locker', p: SHELF },                 // bookshelves
      { x: -9, z: 25, w: 0.6, h: 2.4, d: 5, t: 'locker', p: SHELF },
      { x: -16, z: 30.4, w: 3, h: 0.8, d: 1.2, t: 'panel', p: DESK },                 // reading table
      { x: 10, z: 25, w: 1.2, h: 1, d: 4, t: 'steel', p: 0xd0d8e0 },                  // lab benches
      { x: 22, z: 25, w: 1.2, h: 1, d: 4, t: 'steel', p: 0xd0d8e0 },
      { x: 16, z: 30.2, w: 1.4, h: 3, d: 1.4, t: 'panel', p: 0x2a3348, c: CYAN },     // reactor core
      // Lockers along the atrium side of every room wall (they leave the doors free)
      ...[-1, 1].flatMap((s) => [-1, 1].flatMap((n) => [
        { x: s * 24, z: n * 17.45, w: 3.5, h: 2.2, d: 0.6, t: 'locker', p: LOCKER_A },
        { x: s * 16, z: n * 17.45, w: 6.5, h: 2.2, d: 0.6, t: 'locker', p: s * n > 0 ? LOCKER_B : LOCKER_C },
        { x: s * 8, z: n * 17.45, w: 3.5, h: 2.2, d: 0.6, t: 'locker', p: LOCKER_A },
      ])),
      // Atrium: crest plinth under the hologram, benches, columns, cover, cafeteria, vending machines
      { x: 0, z: 0, w: 3, h: 1, d: 3, t: 'panel', p: 0x2a3348, c: PINK },
      { x: 0, z: -6, w: 3, h: 0.5, d: 0.8, t: 'panel', p: BENCH },
      { x: 0, z: 6, w: 3, h: 0.5, d: 0.8, t: 'panel', p: BENCH },
      { x: -6, z: 0, w: 0.8, h: 0.5, d: 3, t: 'panel', p: BENCH },
      { x: 6, z: 0, w: 0.8, h: 0.5, d: 3, t: 'panel', p: BENCH },
      ...mirror4({ x: 12, z: 10, w: 1.2, h: 8, d: 1.2, t: 'panel', p: 0x2a3348, c: CYAN }),
      { x: -19, z: 0, w: 0.5, h: 1.1, d: 7, t: 'panel', p: 0x3a4a6a, c: VIOLET },
      { x: 19, z: 0, w: 0.5, h: 1.1, d: 7, t: 'panel', p: 0x3a4a6a, c: VIOLET },
      { x: -20, z: -8, w: 3, h: 0.8, d: 1.2, t: 'panel', p: DESK },
      { x: 20, z: 8, w: 3, h: 0.8, d: 1.2, t: 'panel', p: DESK },
      { x: -29.3, z: -10, w: 1, h: 2.2, d: 1.4, t: 'steel', p: 0xb02a7a },
      { x: 29.3, z: 10, w: 1, h: 2.2, d: 1.4, t: 'steel', p: 0x2a7ab0 },
    ],
    spawns: [
      [0, 0, -28], [0, 0, 28], [-29, 0, 0], [29, 0, 0],
      [-29, 0, -29], [29, 0, 29], [-29, 0, 29], [29, 0, -29],
    ],
    teamSpawns: {
      a: [[-29, 0, -28], [-29, 0, -22], [0, 0, -29], [-3, 0, -25], [3, 0, -25], [29, 0, -28]],
      b: [[-29, 0, 28], [-29, 0, 22], [0, 0, 29], [-3, 0, 25], [3, 0, 25], [29, 0, 28]],
    },
    sites: [{ name: 'A', x: -16, z: 24.5, r: 3.5 }, { name: 'B', x: 16, z: 24.5, r: 3.5 }],
    pickups: [
      { t: 'hp', x: 0, z: -13 }, { t: 'hp', x: 0, z: 13 }, { t: 'hp', x: -29, z: 12 }, { t: 'hp', x: 29, z: -12 },
      { t: 'ammo', x: -16, z: -21 }, { t: 'ammo', x: 16, z: -21 }, { t: 'ammo', x: -16, z: 21 }, { t: 'ammo', x: 16, z: 21 },
    ],
    env: {
      sky: {
        top: [0.004, 0.006, 0.03], mid: [0.02, 0.03, 0.09], hor: [0.12, 0.07, 0.32], horSun: [0.12, 0.07, 0.32],
        sunDir: [0, -1, 0], sunGlow: [0, 0, 0], cloudDark: [0.05, 0.06, 0.14], cloudLit: [0.05, 0.06, 0.14],
        below: [0.02, 0.02, 0.05], clouds: 0.5,
      },
      fog: { color: [0.03, 0.035, 0.09], density: 0.016 },
      exposure: 1.05, bloom: 0.5,
      hemi: { sky: 0x6070c8, ground: 0x182030, intensity: 0.75 },
      sun: { color: 0x9fb4ff, intensity: 0.55, pos: [-25, 45, -15] },
      floor: 'academy', wall: 'panel', wallLight: CYAN,
      lamps: [[-8, -14, CYAN], [8, 14, PINK], [8, -14, VIOLET], [-8, 14, CYAN]],
      wallSigns: [['NEON ACADEMY', CYAN, 'N', 0, 7], ['GO TEAM!', PINK, 'S', 0, 5]],
      signs: [
        ['CLASS 3-A', CYAN, -16, 2.85, -17.7, 0, 3.2], ['CLASS 3-B', PINK, 16, 2.85, -17.7, 0, 3.2],
        ['LIBRARY', VIOLET, -16, 2.85, 17.7, Math.PI, 3.2], ['SCIENCE LAB', GREEN, 16, 2.85, 17.7, Math.PI, 3.6],
        ['QUIZ FRIDAY', PINK, -16, 2.2, -31.95, 0, 4], ['NO RUNNING', ORANGE, 16, 2.2, -31.95, 0, 4],
        ['QUIET PLEASE', VIOLET, -16, 2.2, 31.95, Math.PI, 4.4], ['LAB 07', GREEN, 16, 2.2, 31.95, Math.PI, 3],
      ],
      rain: false, hologram: true, centerLight: CYAN,
      skyline: { color: 0x0e1018, windows: 0.6, beacons: true, neon: true },
    },
  },

  // ---------------------------------------------------------------- Sunset Split
  // A bigger, Demolition-style map (84 m). Attackers start in the south, defenders in the north.
  // Two sites (A west, B east), a walled mid corridor with a window, and an outer lane on each side.
  {
    id: 'split', name: 'Sunset Split', tag: 'Big sunset map built for Demolition: two sites, a mid corridor, long lanes.',
    size: 84, wallHeight: 8,
    boxes: [
      // Site front walls (leave a 12 m main entrance each) and the walls toward the defender spawn
      ...mx(wall(-42, -14, -33, -14)), ...mx(wall(-21, -14, -13, -14, 4.5, 0xcdbfa8, ORANGE)),
      ...mx(wall(-13, -42, -13, -35)), ...mx(wall(-13, -24, -13, -14)),
      // Mid corridor: two walls with a window-door in the middle
      ...mx(wall(-6, -8, -6, 1, 4.5, 0xb9a58c)), ...mx(wall(-6, 7, -6, 14, 4.5, 0xb9a58c)),
      { x: 0, y: 0, z: 3.5, w: 2.5, h: 1.25, d: 2.5, t: 'crate' },
      // Attacker-side buildings
      ...mx({ x: -17, y: 0, z: 24, w: 16, h: 4.5, d: 12, t: 'concrete', p: 0xb9a58c, c: CYAN, bld: true }),
      // Mid-side buildings (shops) and a kiosk on each side, so the middle of the map is built up too
      ...mx({ x: -21.5, y: 0, z: 2, w: 15, h: 4.5, d: 12, t: 'concrete', p: 0xc4b49a, c: PINK, bld: true }),
      ...mx({ x: -37, y: 0, z: -8, w: 5, h: 3.2, d: 4, t: 'concrete', p: 0xa89880, bld: true }),
      // Outer lanes: staggered containers
      ...mx(box6(-30, 22, 'z', RUST)), ...mx(box6(-37, 28, 'z', BLUE)),
      // Attacker plaza cover
      { x: 0, y: 0, z: 24, w: 2.5, h: 2.5, d: 2.5, t: 'crate' },
      ...mx({ x: -5, y: 0, z: 31, w: 4, h: 1.2, d: 1, t: 'barrier' }),
      // Defender courtyard: pillar and low barriers
      { x: 0, y: 0, z: -22, w: 2, h: 4.5, d: 2, t: 'concrete', p: 0xb9a58c, c: PINK },
      ...mx({ x: -9, y: 0, z: -20, w: 4, h: 1.2, d: 1, t: 'barrier' }),
      // Site A: raised plant platform, crates, a container
      { x: -28, y: 0, z: -37, w: 9, h: 1.2, d: 6, t: 'concrete', p: OCHRE, c: CYAN },
      { x: -20, y: 0, z: -28, w: 2.5, h: 2.5, d: 2.5, t: 'crate' },
      { x: -38, y: 0, z: -25, w: 2.5, h: 1.25, d: 2.5, t: 'crate' },
      box6(-37, -33, 'z', BLUE),
      { x: -27, y: 0, z: -19, w: 5, h: 1.2, d: 1, t: 'barrier' },
      // Site B: similar, different layout
      { x: 28, y: 0, z: -37, w: 9, h: 1.2, d: 6, t: 'concrete', p: OCHRE, c: PINK },
      { x: 21, y: 0, z: -26, w: 2.5, h: 2.5, d: 2.5, t: 'crate' },
      { x: 37, y: 0, z: -27, w: 2.5, h: 2.5, d: 2.5, t: 'crate' },
      box6(36, -34, 'z', DGREEN),
      { x: 27, y: 0, z: -19, w: 1, h: 1.2, d: 5, t: 'barrier' },
    ],
    // Props: [kind, x, z, rotation, color?]. barrel, car, planter, vending, bench, post (street lamp)
    props: [
      ['car', -34, 12, Math.PI / 2, 0x3a78b0], ['car', 36, 14, Math.PI / 2, 0xc0503a], ['car', 12, 34, 0, 0xd9a03a],
      ['barrel', -23, -22], ['barrel', -22.3, -22.6], ['barrel', 24, -22], ['barrel', 32.5, -20],
      ['barrel', -10, 12], ['barrel', 10, 12.6], ['barrel', -40, -24], ['barrel', 40, -24],
      ['planter', -7, 34], ['planter', 7, 34], ['planter', -9, -33], ['planter', 9, -33],
      ['vending', -5.2, 11, Math.PI / 2], ['vending', 5.2, -5, -Math.PI / 2], ['vending', -5.2, -5.4, Math.PI / 2],
      ['bench', -6, -18, 0], ['bench', 6, -18, 0], ['bench', 0, 28, Math.PI],
      ['post', -12, 36], ['post', 12, 36], ['post', -11, -12], ['post', 11, -12], ['post', -36, 18], ['post', 36, 18],
      ['post', -22, -10], ['post', 22, -10],
    ],
    spawns: [
      [-30, 0, 36], [30, 0, 36], [0, 0, 39], [-30, 0, -22], [30, 0, -22], [0, 0, -39], [-8, 0, -26], [8, 0, -26],
    ],
    // a = attackers (south), b = defenders (north, near the sites)
    teamSpawns: {
      a: [[-10, 0, 39], [-5, 0, 39], [0, 0, 39], [5, 0, 39], [10, 0, 39]],
      b: [[-10, 0, -39], [-5, 0, -39], [0, 0, -39], [5, 0, -39], [10, 0, -39]],
    },
    sites: [{ name: 'A', x: -28, z: -30, r: 4.5 }, { name: 'B', x: 28, z: -30, r: 4.5 }],
    // Area names shown under the minimap and on it
    callouts: [
      { name: 'A Site', x: -28, z: -31 }, { name: 'B Site', x: 28, z: -31 },
      { name: 'A Main', x: -27, z: -17 }, { name: 'B Main', x: 27, z: -17 },
      { name: 'A Link', x: -12, z: -30 }, { name: 'B Link', x: 12, z: -30 },
      { name: 'Courtyard', x: 0, z: -21 }, { name: 'Defender Spawn', x: 0, z: -38 },
      { name: 'Mid', x: 0, z: 3 }, { name: 'A Approach', x: -22, z: -9 }, { name: 'B Approach', x: 22, z: -9 },
      { name: 'A Lane', x: -35, z: 8 }, { name: 'B Lane', x: 35, z: 8 },
      { name: 'Attacker Plaza', x: 0, z: 27 }, { name: 'Attacker Spawn', x: 0, z: 38 },
      { name: 'A Garage', x: -34, z: 30 }, { name: 'B Garage', x: 34, z: 30 },
    ],
    pickups: [
      { t: 'hp', x: 0, z: -17 }, { t: 'hp', x: 0, z: 36 }, { t: 'hp', x: -22, z: -18 }, { t: 'hp', x: 22, z: -18 },
      { t: 'ammo', x: 0, z: 10 }, { t: 'ammo', x: -27, z: 36 }, { t: 'ammo', x: 27, z: 36 }, { t: 'ammo', x: -18, z: -38 }, { t: 'ammo', x: 18, z: -38 },
    ],
    env: {
      sky: DUSK_SKY,
      fog: { color: [0.2, 0.16, 0.22], density: 0.009 },
      exposure: 1.0, bloom: 0.35,
      hemi: { sky: 0x8a9ad0, ground: 0x3a2a24, intensity: 0.9 },
      sun: { color: 0xffb27a, intensity: 1.9, pos: [-45, 22, -30] },
      floor: 'asphalt', wall: 'wall', wallLight: 0xffb070,
      lamps: [[-10, -26, 0xffb070], [10, -26, 0xffb070], [0, 28, 0xffb070], [-26, 32, 0xdfe8ff], [26, 32, 0xdfe8ff]],
      wallSigns: [['SPLIT', ORANGE, 'N', 0, 9], ['SITE A', CYAN, 'N', -28, 6], ['SITE B', PINK, 'N', 28, 6], ['ATTACK', GREEN, 'S', 0, 6]],
      rain: false, hologram: false, centerLight: 0xffb070,
      skyline: { color: 0x1c1e26, windows: 0.45, beacons: true },
    },
  },

  // ---------------------------------------------------------------- Dune Bazaar
  // A sunny market town built for Demolition (88 m). Attackers start in the south, defenders in the north.
  // Five routes north: a long west lane (A Long), a narrow alley beside it (A Alley) with a small cut between them,
  // the covered Souk in the middle, a tight B Alley, and the east lane. Sites have two doors each, B also has a window.
  // Each site has a raised ledge ("heaven") you can climb with the step crate to hold the site from above.
  {
    id: 'bazaar', name: 'Dune Bazaar', tag: 'Sunny market town. Covered souk, long lanes, high ledges over both sites.',
    size: 88, wallHeight: 8,
    boxes: [
      // Souk: two long walls with stall arches, and roof slabs that give shade (and cover from above)
      wall(-8, 22, -8, 14, 4.5, SAND2), wall(-8, 8, -8, -2, 4.5, SAND2), wall(-8, -8, -8, -12, 4.5, SAND2),
      wall(8, 22, 8, 16, 4.5, SAND2), wall(8, 10, 8, 0, 4.5, SAND2), wall(8, -6, 8, -12, 4.5, SAND2),
      { x: 0, y: 3.2, z: 18, w: 17, h: 0.4, d: 8, t: 'concrete', p: TERRA },
      { x: 0, y: 3.2, z: 3, w: 17, h: 0.4, d: 12, t: 'concrete', p: TERRA },
      { x: 0, y: 0, z: 8, w: 2.5, h: 2.5, d: 2.5, t: 'crate' },
      { x: -3.5, y: 0, z: -5, w: 3.5, h: 0.9, d: 1.2, t: 'panel', p: 0x9a7a52 },
      // West: two shop blocks with a 3 m cut between them, A Alley beside the Souk, A Long along the edge
      { x: -22, y: 0, z: 17, w: 14, h: 4.5, d: 10, t: 'concrete', p: SAND, c: ORANGE, bld: true },
      { x: -22, y: 0, z: 5.5, w: 14, h: 4.5, d: 7, t: 'concrete', p: SAND2, bld: true },
      { x: -40, y: 0, z: 10, w: 2, h: 1.3, d: 2, t: 'crate' }, { x: -34, y: 0, z: -4, w: 5, h: 1.2, d: 1, t: 'barrier' },
      box6(-41, -8, 'z', RUST), { x: -37, y: 0, z: 22, w: 6, h: 1.2, d: 1, t: 'barrier' },
      // East: one big block, a tight B Alley beside the Souk, a small annex splitting the east lane
      { x: 21, y: 0, z: 13, w: 18, h: 4.5, d: 18, t: 'concrete', p: SAND, c: CYAN, bld: true },
      { x: 37, y: 0, z: 10, w: 6, h: 3.2, d: 6, t: 'concrete', p: SAND2, bld: true },
      { x: 41, y: 0, z: -2, w: 2.5, h: 2.5, d: 2.5, t: 'crate' }, { x: 33, y: 0, z: -4, w: 1, h: 1.2, d: 5, t: 'barrier' },
      box6(40, 22, 'z', BLUE),
      // Defender site walls: A Main (10 m) and A Door; B Main (6 m), B Door and B Window
      wall(-44, -14, -34, -14), wall(-24, -14, -14, -14, 4.5, SAND, ORANGE),
      wall(-14, -44, -14, -36), wall(-14, -26, -14, -14),
      wall(44, -14, 36, -14), wall(30, -14, 14, -14, 4.5, SAND, CYAN),
      wall(14, -44, 14, -36), wall(14, -30, 14, -24), wall(14, -20, 14, -14),
      { x: 14, y: 0, z: -22, w: 0.8, h: 1.0, d: 4, t: 'concrete', p: SAND2 },   // window sill (jump over it)
      { x: 14, y: 2.4, z: -22, w: 0.8, h: 2.1, d: 4, t: 'concrete', p: SAND2 }, // window lintel
      // Site A: plant platform, heaven ledge with its step, cover
      { x: -30, y: 0, z: -41, w: 10, h: 1.2, d: 4, t: 'concrete', p: OCHRE, c: CYAN },
      { x: -41, y: 0, z: -33, w: 5, h: 2.4, d: 12, t: 'concrete', p: SAND2 },
      { x: -37.5, y: 0, z: -27, w: 2, h: 1.2, d: 2, t: 'crate' },
      { x: -22, y: 0, z: -26, w: 2.5, h: 2.5, d: 2.5, t: 'crate' }, { x: -33, y: 0, z: -21, w: 2.5, h: 1.25, d: 2.5, t: 'crate' },
      { x: -29, y: 0, z: -19, w: 5, h: 1.2, d: 1, t: 'barrier' },
      // Site B: platform, heaven ledge, containers
      { x: 30, y: 0, z: -41, w: 10, h: 1.2, d: 4, t: 'concrete', p: OCHRE, c: PINK },
      { x: 41, y: 0, z: -31, w: 5, h: 2.4, d: 12, t: 'concrete', p: SAND2 },
      { x: 37.5, y: 0, z: -25, w: 2, h: 1.2, d: 2, t: 'crate' },
      box6(24, -24, 'z', DGREEN), { x: 32, y: 0, z: -22, w: 2.5, h: 2.5, d: 2.5, t: 'crate' }, { x: 27, y: 0, z: -19, w: 1, h: 1.2, d: 5, t: 'barrier' },
      // Courtyard and plaza cover
      { x: -8, y: 0, z: -19, w: 4, h: 1.2, d: 1, t: 'barrier' }, { x: 8, y: 0, z: -19, w: 4, h: 1.2, d: 1, t: 'barrier' },
      ...mx({ x: -22, y: 0, z: 30, w: 2.5, h: 2.5, d: 2.5, t: 'crate' }),
      { x: -12, y: 0, z: 22, w: 2, h: 4.5, d: 2, t: 'concrete', p: TERRA }, { x: 12, y: 0, z: 22, w: 2, h: 4.5, d: 2, t: 'concrete', p: TERRA },
    ],
    props: [
      ['stall', -4.5, 17, Math.PI / 2], ['stall', 4.5, 13, -Math.PI / 2], ['stall', -4.5, 3, Math.PI / 2], ['stall', 4.5, -3, -Math.PI / 2],
      ['stall', -20, 33], ['stall', 20, 34], ['stall', -38, 16, Math.PI / 2], ['stall', 12, -30],
      ['fountain', 0, 32], ['fountain', 0, -23],
      ['planter', -13, 38], ['planter', 13, 38], ['planter', -9, -33], ['planter', 9, -33], ['planter', -12, -10], ['planter', 12, -10],
      ['barrel', -26, -23], ['barrel', 40, -24], ['barrel', -11.5, 13], ['barrel', 10.5, 3], ['barrel', 33, 6], ['barrel', -42, 14],
      ['car', 36, 30, 0, 0xd9a03a], ['car', -30, 38, 0, 0x3a78b0],
      ['bench', -7, -16, 0], ['bench', 7, -16, 0], ['bench', 0, 38, Math.PI],
      ['post', -12, 30], ['post', 12, 30], ['post', -37, 4], ['post', 38, 26], ['post', 0, -12],
    ],
    spawns: [
      [-38, 0, 36], [38, 0, 36], [0, 0, 40], [-36, 0, -22], [36, 0, -22], [0, 0, -40], [-11, 0, 8], [11, 0, -8],
    ],
    teamSpawns: {
      a: [[-10, 0, 40], [-5, 0, 40], [0, 0, 40], [5, 0, 40], [10, 0, 40]],
      b: [[-10, 0, -40], [-5, 0, -40], [0, 0, -40], [5, 0, -40], [10, 0, -40]],
    },
    sites: [{ name: 'A', x: -29, z: -31, r: 4.5 }, { name: 'B', x: 29, z: -31, r: 4.5 }],
    callouts: [
      { name: 'A Site', x: -29, z: -32 }, { name: 'B Site', x: 29, z: -32 },
      { name: 'A Heaven', x: -41, z: -33 }, { name: 'B Heaven', x: 41, z: -31 },
      { name: 'A Main', x: -29, z: -17 }, { name: 'B Main', x: 33, z: -17 }, { name: 'B Window', x: 18, z: -22 },
      { name: 'A Door', x: -17, z: -31 }, { name: 'B Door', x: 17, z: -33 }, { name: 'Courtyard', x: 0, z: -25 },
      { name: 'Souk', x: 0, z: 3 }, { name: 'A Alley', x: -11.5, z: 8 }, { name: 'B Alley', x: 10, z: 8 },
      { name: 'A Cut', x: -22, z: 10.5 }, { name: 'A Long', x: -37, z: 4 }, { name: 'East Lane', x: 38, z: 0 },
      { name: 'Plaza', x: 0, z: 30 }, { name: 'Attacker Spawn', x: 0, z: 40 }, { name: 'Defender Spawn', x: 0, z: -40 },
    ],
    pickups: [
      { t: 'hp', x: 0, z: -16 }, { t: 'hp', x: 5, z: 35 }, { t: 'hp', x: -11.5, z: 3 }, { t: 'hp', x: 40, z: 12 },
      { t: 'ammo', x: 0, z: 12 }, { t: 'ammo', x: -37, z: 14 }, { t: 'ammo', x: -22, z: -22 }, { t: 'ammo', x: 22, z: -28 }, { t: 'ammo', x: 36, z: 34 },
    ],
    env: {
      sky: {
        top: [0.14, 0.3, 0.68], mid: [0.4, 0.58, 0.86], hor: [0.85, 0.8, 0.72], horSun: [1.2, 0.9, 0.6],
        sunDir: [0.55, 0.55, 0.25], sunGlow: [1.6, 1.2, 0.8], cloudDark: [0.8, 0.76, 0.74], cloudLit: [1.0, 0.95, 0.88],
        below: [0.5, 0.45, 0.4], clouds: 0.35,
      },
      fog: { color: [0.78, 0.68, 0.55], density: 0.0075 },
      exposure: 1.0, bloom: 0.15,
      hemi: { sky: 0xd8e4ff, ground: 0x9a7a52, intensity: 1.15 },
      sun: { color: 0xffe2b8, intensity: 2.4, pos: [40, 40, 10] },
      floor: 'dock', wall: 'wall', wallLight: null,
      lamps: [[-10, 36, 0xffcf90], [10, 36, 0xffcf90], [0, -12, 0xffcf90]],
      wallSigns: [['BAZAAR', ORANGE, 'N', 0, 9], ['SPICES', 0xff6a3a, 'S', -20, 6], ['TEA HOUSE', CYAN, 'S', 20, 6], ['A', 0xffd08a, 'N', -29, 4], ['B', 0xffd08a, 'N', 29, 4]],
      rain: false, hologram: false,
      skyline: { color: 0x8f7d68, windows: 0.04, beacons: false },
    },
  },

  // ---------------------------------------------------------------- Foundry
  // An industrial map for Demolition (80 m) with real height. West: a long pipe alley. Middle: a walled hall with a
  // catwalk you climb from either end, covering both door lines. East: a maze of stacked containers. Furnace (A) in
  // the west, Dock (B) in the east.
  {
    id: 'foundry', name: 'Foundry', tag: 'Dark industrial plant. Catwalk high ground, long pipe alley, container maze.',
    size: 80, wallHeight: 9,
    boxes: [
      // Central hall (x +-14, z -10..14): side walls with doors, a north wall with a wide gap, catwalk across the middle
      wall(-14, 14, -14, 9, 5, STEEL_P, undefined, 'steel'), wall(-14, 3, -14, -3, 5, STEEL_P, undefined, 'steel'), wall(-14, -8, -14, -10, 5, STEEL_P, undefined, 'steel'),
      wall(14, 14, 14, 8, 5, STEEL_P, undefined, 'steel'), wall(14, 2, 14, -4, 5, STEEL_P, undefined, 'steel'), wall(14, -8, 14, -10, 5, STEEL_P, undefined, 'steel'),
      wall(-14, -10, -5, -10, 5, STEEL_P, ORANGE, 'steel'), wall(5, -10, 14, -10, 5, STEEL_P, ORANGE, 'steel'),
      { x: 0, y: 2.6, z: 2, w: 19, h: 0.4, d: 3, t: 'steel', p: 0xb8c0ce },                      // catwalk deck (top at 3.0)
      { x: 0, y: 3.0, z: 0.6, w: 19, h: 0.9, d: 0.15, t: 'steel', p: 0xb8c0ce },                  // railings
      { x: 0, y: 3.0, z: 3.4, w: 19, h: 0.9, d: 0.15, t: 'steel', p: 0xb8c0ce },
      ...mx({ x: -12.4, y: 0, z: 2, w: 2, h: 1.2, d: 3, t: 'crate' }), ...mx({ x: -10.4, y: 0, z: 2, w: 2, h: 2.4, d: 3, t: 'steel', p: 0xb8c0ce }), // stairs at both ends
      ...mx({ x: -5, y: 0, z: 2, w: 1, h: 2.6, d: 1, t: 'steel', p: 0xb8c0ce }),                 // supports
      { x: 0, y: 0, z: -5.5, w: 4, h: 2.4, d: 3.5, t: 'steel', p: 0xe0905a, c: ORANGE },         // turbine
      ...mx({ x: -8, y: 0, z: 12, w: 1.4, h: 5, d: 1.4, t: 'steel', p: 0xb8c0ce }),
      // West: machine shop (two blocks, 3 m cut) with a pipe alley on the outside
      { x: -22, y: 0, z: 17, w: 8, h: 4.5, d: 10, t: 'steel', p: 0xdde2ea, c: ORANGE, bld: true },
      { x: -22, y: 0, z: 4.5, w: 8, h: 4.5, d: 9, t: 'steel', p: 0xdde2ea, bld: true },
      { x: -36, y: 0, z: 10, w: 1, h: 1.1, d: 10, t: 'barrier' }, { x: -38, y: 0, z: 19, w: 2.5, h: 2.5, d: 2.5, t: 'crate' },
      box6(-37, 0, 'z', RUST), { x: -31, y: 0, z: -6, w: 5, h: 1.2, d: 1, t: 'barrier' }, { x: -32, y: 0, z: 14, w: 2.5, h: 1.25, d: 2.5, t: 'crate' },
      // East: a container maze, with stacks you can climb using step crates
      box6(24, 17, 'x', RUST), box6(24, 17, 'x', RUST, 1),
      box6(34, 14, 'z', BLUE), box6(34, 6, 'z', 0x8a8f96),
      box6(25, 6, 'z', DGREEN), box6(30, -1, 'x', RUST), box6(20, -3, 'x', BLUE), box6(37, -4, 'z', DGREEN),
      { x: 28, y: 0, z: 13, w: 2, h: 1.2, d: 2, t: 'crate' }, { x: 17, y: 0, z: -3, w: 2, h: 1.2, d: 2, t: 'crate' },
      // Furnace (A, west) and Dock (B, east) rooms
      wall(-40, -14, -34, -14, 5, STEEL_P, undefined, 'steel'), wall(-24, -14, -16, -14, 5, STEEL_P, ORANGE, 'steel'),
      wall(-16, -40, -16, -30, 5, STEEL_P, undefined, 'steel'), wall(-16, -22, -16, -14, 5, STEEL_P, undefined, 'steel'),
      wall(40, -14, 34, -14, 5, STEEL_P, undefined, 'steel'), wall(26, -14, 16, -14, 5, STEEL_P, CYAN, 'steel'),
      wall(16, -40, 16, -32, 5, STEEL_P, undefined, 'steel'), wall(16, -24, 16, -14, 5, STEEL_P, undefined, 'steel'),
      { x: -36, y: 0, z: -35, w: 6, h: 3, d: 6, t: 'steel', p: 0xe0905a, c: ORANGE },            // furnace (climb the step to hold it)
      { x: -30.5, y: 0, z: -31, w: 2, h: 1.2, d: 2, t: 'crate' }, { x: -32.5, y: 0, z: -31, w: 2, h: 2.4, d: 2, t: 'steel', p: 0xb8c0ce },
      { x: -22, y: 0, z: -26, w: 2.5, h: 2.5, d: 2.5, t: 'crate' }, { x: -30, y: 0, z: -19, w: 5, h: 1.2, d: 1, t: 'barrier' },
      { x: -22, y: 0, z: -36, w: 1.2, h: 1.2, d: 6, t: 'barrier' },
      box6(34, -35, 'x', RUST), { x: 34, y: 0, z: -32.6, w: 2, h: 1.2, d: 2, t: 'crate' },
      { x: 24, y: 0, z: -24, w: 2.5, h: 2.5, d: 2.5, t: 'crate' }, box6(36, -22, 'z', BLUE), { x: 29, y: 0, z: -19, w: 1, h: 1.2, d: 5, t: 'barrier' },
      // Courtyard and attacker plaza cover
      { x: 0, y: 0, z: -22, w: 2, h: 4.5, d: 2, t: 'steel', p: 0xb8c0ce, c: ORANGE },
      ...mx({ x: -8, y: 0, z: -18, w: 4, h: 1.2, d: 1, t: 'barrier' }),
      { x: 0, y: 0, z: 28, w: 2.5, h: 2.5, d: 2.5, t: 'crate' }, ...mx({ x: -16, y: 0, z: 30, w: 4, h: 1.2, d: 1, t: 'barrier' }),
    ],
    props: [
      ['barrel', -34, -22, 0, 0x8a3a2a], ['barrel', -33.2, -22.6, 0, 0x8a3a2a], ['barrel', 20, -30, 0, 0x2a6a8a], ['barrel', 21, -29.5, 0, 0x2a6a8a],
      ['barrel', -18, 4, 0, 0xb08a2a], ['barrel', 18, 12, 0, 0xb08a2a], ['barrel', -38, 6, 0, 0x8a3a2a], ['barrel', 8, 20, 0, 0xb08a2a],
      ['car', 10, 31, 0, 0x9a9a9a], ['car', -28, 34, 0, 0xb08a2a],
      ['vending', -13.2, 11, Math.PI / 2], ['vending', 13.2, 12, -Math.PI / 2],
      ['post', -12, 34], ['post', 12, 34], ['post', -30, 24], ['post', 38, 24], ['post', -6, -14], ['post', 6, -14],
      ['bench', 0, 36, Math.PI], ['bench', -6, -26, 0], ['bench', 6, -26, 0],
    ],
    spawns: [
      [-34, 0, 34], [30, 0, 34], [0, 0, 38], [-30, 0, -24], [30, 0, -24], [0, 0, -38], [-8, 0, 8], [8, 0, -4],
    ],
    teamSpawns: {
      a: [[-10, 0, 38], [-5, 0, 38], [0, 0, 38], [5, 0, 38], [10, 0, 38]],
      b: [[-10, 0, -38], [-5, 0, -38], [0, 0, -38], [5, 0, -38], [10, 0, -38]],
    },
    sites: [{ name: 'A', x: -27, z: -28, r: 4.5 }, { name: 'B', x: 27, z: -29, r: 4.5 }],
    callouts: [
      { name: 'Furnace (A)', x: -27, z: -29 }, { name: 'Dock (B)', x: 27, z: -29 }, { name: 'A Main', x: -29, z: -17 }, { name: 'B Main', x: 30, z: -17 },
      { name: 'A Door', x: -18, z: -26 }, { name: 'B Door', x: 18, z: -28 }, { name: 'Courtyard', x: 0, z: -24 }, { name: 'Defender Spawn', x: 0, z: -37 },
      { name: 'Hall', x: 0, z: 6 }, { name: 'Catwalk', x: 0, z: 2 }, { name: 'Hall North', x: 0, z: -10 }, { name: 'West Door', x: -16, z: 6 },
      { name: 'Pipe Alley', x: -35, z: 8 }, { name: 'Shop Cut', x: -22, z: 10.5 }, { name: 'Container Maze', x: 28, z: 6 }, { name: 'Maze Back', x: 28, z: -6 },
      { name: 'Plaza', x: 0, z: 28 }, { name: 'Attacker Spawn', x: 0, z: 38 },
    ],
    pickups: [
      { t: 'hp', x: 0, z: -16 }, { t: 'hp', x: 0, z: 34 }, { t: 'hp', x: -8, z: 7 }, { t: 'hp', x: 38, z: 20 },
      { t: 'ammo', x: 0, z: 10 }, { t: 'ammo', x: -34, z: 24 }, { t: 'ammo', x: -24, z: -22 }, { t: 'ammo', x: 22, z: -22 }, { t: 'ammo', x: 30, z: 4 },
    ],
    env: {
      sky: {
        top: [0.012, 0.02, 0.04], mid: [0.05, 0.07, 0.11], hor: [0.34, 0.2, 0.1], horSun: [0.34, 0.2, 0.1],
        sunDir: [0, -1, 0], sunGlow: [0, 0, 0], cloudDark: [0.05, 0.06, 0.09], cloudLit: [0.2, 0.15, 0.1],
        below: [0.03, 0.03, 0.04], clouds: 0.5,
      },
      fog: { color: [0.07, 0.06, 0.07], density: 0.015 },
      exposure: 1.1, bloom: 0.45,
      hemi: { sky: 0x8090a8, ground: 0x3a2a20, intensity: 1.05 },
      sun: { color: 0xffa860, intensity: 0.6, pos: [-30, 40, -20] },
      floor: 'asphalt', wall: 'panel', wallLight: ORANGE,
      lamps: [[-10, 24, ORANGE], [10, 24, ORANGE], [0, -4, ORANGE], [-30, 2, ORANGE], [30, 2, ORANGE], [-8, -26, ORANGE], [8, -26, ORANGE]],
      wallSigns: [['FOUNDRY 9', ORANGE, 'N', 0, 9], ['HOT WORK', 0xff5a2a, 'S', -16, 6], ['FURNACE', ORANGE, 'N', -27, 5], ['DOCK', CYAN, 'N', 27, 5]],
      rain: false, hologram: false, centerLight: ORANGE,
      skyline: { color: 0x14161c, windows: 0.3, beacons: true },
    },
  },

  // ---------------------------------------------------------------- Facility
  // A fully indoor map: rooms, doorways and halls under a low roof. Walls reach the ceiling, so only the rooms you
  // can actually see are drawn. Attackers start south, the two bombsites are the tall north-west and north-east halls.
  {
    id: 'facility', name: 'Facility', tag: 'Indoor rooms and doorways under one roof. Close fights, feels big.',
    size: 80, wallHeight: 5,
    boxes: [
      ...roomWalls(
        ['DOOD', 'DSSD', 'SDDS', 'DSSD', 'DOOD'],
        ['ODDDO', 'DSDSD', 'DSDSD', 'DDDDD'],
        5, [0xb8c4d4, 0xcdbfa8, 0xa8bcb0],
      ),
      ...roomCover(),
      // Site A (west) and Site B (east)
      { x: -33, y: 0, z: -35, w: 6, h: 1.2, d: 4, t: 'concrete', p: OCHRE, c: CYAN },
      { x: -28, y: 0, z: -20, w: 2.5, h: 2.5, d: 2.5, t: 'crate' }, { x: -36, y: 0, z: -18, w: 4, h: 1.2, d: 1, t: 'barrier' },
      { x: 33, y: 0, z: -35, w: 6, h: 1.2, d: 4, t: 'concrete', p: OCHRE, c: PINK },
      { x: 28, y: 0, z: -22, w: 2.5, h: 2.5, d: 2.5, t: 'crate' }, { x: 36, y: 0, z: -18, w: 4, h: 1.2, d: 1, t: 'barrier' },
    ],
    spawns: [[-36, 0, 36], [36, 0, 36], [0, 0, 36], [-36, 0, -12], [36, 0, -12], [0, 0, -36], [-16, 0, 0], [16, 0, 0]],
    teamSpawns: {
      a: [[-8, 0, 36], [-4, 0, 36], [0, 0, 36], [4, 0, 36], [8, 0, 36]],
      b: [[-8, 0, -36], [-4, 0, -36], [0, 0, -36], [4, 0, -36], [8, 0, -36]],
    },
    sites: [{ name: 'A', x: -32, z: -28, r: 4.5 }, { name: 'B', x: 32, z: -28, r: 4.5 }],
    callouts: [
      { name: 'A Site', x: -32, z: -28 }, { name: 'B Site', x: 32, z: -28 }, { name: 'Defender Spawn', x: 0, z: -32 }, { name: 'Attacker Spawn', x: 0, z: 32 },
      { name: 'A Link', x: -16, z: -16 }, { name: 'B Link', x: 16, z: -16 }, { name: 'North Hall', x: 0, z: -16 }, { name: 'Mid', x: 0, z: 0 },
      { name: 'West Wing', x: -32, z: 0 }, { name: 'East Wing', x: 32, z: 0 }, { name: 'A Lower', x: -32, z: 16 }, { name: 'B Lower', x: 32, z: 16 },
      { name: 'South Hall', x: 0, z: 16 },
    ],
    pickups: [
      { t: 'hp', x: 0, z: 0 }, { t: 'hp', x: -32, z: 16 }, { t: 'hp', x: 32, z: 16 }, { t: 'hp', x: 0, z: -16 },
      { t: 'ammo', x: -16, z: 0 }, { t: 'ammo', x: 16, z: 0 }, { t: 'ammo', x: -32, z: 32 }, { t: 'ammo', x: 32, z: 32 },
    ],
    env: {
      sky: DUSK_SKY,
      fog: { color: [0.05, 0.06, 0.09], density: 0.012 },
      exposure: 1.1, bloom: 0.35,
      hemi: { sky: 0xc8d8f0, ground: 0x605850, intensity: 1.1 },
      sun: { color: 0xfff0dc, intensity: 0.8, pos: [-20, 50, 15] },
      floor: 'dock', wall: 'wall', wallLight: CYAN,
      lamps: [], wallSigns: [['FACILITY', CYAN, 'S', 0, 7], ['A', ORANGE, 'N', -32, 4], ['B', PINK, 'N', 32, 4]],
      rain: false, hologram: false,
      skyline: { color: 0x1c1e26, windows: 0, beacons: false },
    },
  },
  {
    id: 'transit', name: 'Neon Transit', tag: 'Asymmetric subway station. Ticket hall CQB vs train platform.',
    env: {
      sky: DUSK_SKY, fog: { color: [0.05, 0.06, 0.1], density: 0.012 }, exposure: 1.05, bloom: 0.4,
      hemi: { sky: 0x90b0e0, ground: 0x2a2430, intensity: 1.05 }, sun: { color: 0xd0e4ff, intensity: 0.7, pos: [-20, 45, 20] },
      floor: 'asphalt', wall: 'panel', wallLight: CYAN, wallSigns: [], rain: false, hologram: false,
      skyline: { color: 0x14161e, windows: 0, beacons: false },
    },
  },
  {
    id: 'rooftop', name: 'Skyline Rooftop', tag: 'Open-air helipad & penthouse. Two-tier perches and skybridge.',
    env: {
      sky: DUSK_SKY, fog: { color: [0.22, 0.16, 0.24], density: 0.008 }, exposure: 1.05, bloom: 0.35,
      hemi: { sky: 0x9ab0e8, ground: 0x3a2a24, intensity: 1.1 }, sun: { color: 0xffb27a, intensity: 2.1, pos: [-40, 26, -30] },
      floor: 'asphalt', wall: 'concrete', wallLight: PINK, openSky: true,
      lamps: [[18, 18, PINK], [-18, -18, CYAN], [18, -18, ORANGE], [-18, 18, CYAN]],
      wallSigns: [], rain: false, hologram: false, skyline: { color: 0x181a24, windows: 0.55, beacons: true },
    },
  },
  {
    id: 'vault', name: 'Data Vault', tag: 'Concentric ring around a 4-window server core.',
    env: {
      sky: DUSK_SKY, fog: { color: [0.04, 0.06, 0.1], density: 0.012 }, exposure: 1.1, bloom: 0.4,
      hemi: { sky: 0xb0d0f0, ground: 0x303844, intensity: 1.1 }, sun: { color: 0xe0f0ff, intensity: 0.8, pos: [20, 50, -15] },
      floor: 'dock', wall: 'panel', wallLight: CYAN, wallSigns: [], rain: false, hologram: false,
      skyline: { color: 0x141820, windows: 0, beacons: false },
    },
  },
  {
    id: 'canal', name: 'Canal District', tag: 'Tight west market vs long east canal with footbridge.',
    env: {
      sky: DUSK_SKY, fog: { color: [0.16, 0.14, 0.18], density: 0.011 }, exposure: 1.05, bloom: 0.3,
      hemi: { sky: 0xaac0e0, ground: 0x4a3a2a, intensity: 1.1 }, sun: { color: 0xffd2a0, intensity: 1.4, pos: [-30, 35, 20] },
      floor: 'asphalt', wall: 'brick', wallLight: ORANGE, wallSigns: [], rain: false, hologram: false,
      skyline: { color: 0x1c1e26, windows: 0.25, beacons: false },
    },
  },
];
// Every map uses a hand-designed room layout (see layouts.js): 80 m, a 5 m ceiling (Harbor stays open-air).
const LOOK = {
  // themes: what each furnished room becomes, in order (see interiors.js)
  yard: { wall: 'concrete', color: 0x9a948c, accent: PINK, themes: ['storage', 'office', 'lounge', 'storage', 'restaurant', 'office', 'factory'] },
  alley: { wall: 'brick', color: 0xa0786a, accent: PINK, themes: ['market', 'restaurant', 'storage', 'arcade', 'lounge', 'restaurant'] },
  academy: { wall: 'panel', color: SCHOOL_WALL, accent: CYAN, themes: ['office', 'library', 'lab', 'classroom', 'classroom', 'lounge', 'classroom', 'classroom'] },
  split: { wall: 'concrete', color: 0xc4ae90, accent: ORANGE, themes: ['storage', 'office', 'conference', 'lounge', 'restaurant', 'office'] },
  bazaar: { wall: 'concrete', color: SAND2, accent: ORANGE, themes: ['market', 'market', 'restaurant', 'lounge', 'market', 'library', 'restaurant'] },
  foundry: { wall: 'steel', color: STEEL_P, accent: ORANGE, themes: ['storage', 'factory', 'factory', 'office', 'storage', 'factory'] },
  facility: { wall: 'panel', color: 0xb8c4d4, accent: CYAN, themes: ['lounge', 'server', 'office', 'lab', 'storage', 'office', 'conference', 'lounge', 'conference'] }, harbor: { wall: 'container', color: RUST, height: 4.8 },
  transit: { wall: 'panel', color: 0xa8b4c4, accent: CYAN, themes: ['office', 'lounge', 'arcade', 'restaurant', 'storage', 'office'] },
  rooftop: { wall: 'concrete', color: 0x969aa4, accent: PINK, height: 8 },
  vault: { wall: 'panel', color: 0x9aa8bc, accent: CYAN, themes: ['office', 'office', 'server', 'lab', 'storage', 'conference', 'server'] },
  canal: { wall: 'brick', color: 0xa67c6a, accent: ORANGE, themes: ['market', 'restaurant', 'arcade', 'market', 'lounge'] },
};
for (const m of MAPS) {
  const spec = LAYOUTS[m.id];
  if (!spec) continue;
  const look = LOOK[m.id];
  const height = look.height || 5;
  const L = buildLayout(spec, { ...look, height });
  Object.assign(m, { size: 80, wallHeight: spec.open ? 8 : height, boxes: L.boxes, spawns: L.spawns, teamSpawns: L.teamSpawns,
    sites: L.sites, pickups: L.pickups, props: L.props, callouts: L.callouts, grid: L.grid, interiors: L.interiors, reserved: L.reserved });
  m.env = { ...m.env, signs: [], lamps: spec.open ? m.env.lamps : [] };
}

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
