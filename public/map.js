// Shared between the browser and the server.
//
// MAPS: eight hand-designed maps. Their floor plans live in layouts.js (rooms, doors, cover, spawns, sites); this
// file gives each one its look (wall material and colour, sky, light, fog) and turns the plan into boxes.
// Each box: x/z = center, y = bottom, w/h/d = size,
//   t = material: concrete | barrier | crate | container | steel | brick | sand | corrugated | plaster | panel | locker
//   p = paint/tint color, c = small neon accent color (used sparingly).
import { LAYOUTS, buildLayout } from './layouts.js';

const CYAN = 0x00e5ff, ORANGE = 0xff8a00;

const DUSK_SKY = {
  top: [0.03, 0.045, 0.12], mid: [0.16, 0.13, 0.26], hor: [0.55, 0.28, 0.3], horSun: [1.1, 0.5, 0.22],
  sunDir: [-0.75, 0.25, -0.5], sunGlow: [1.2, 0.55, 0.25], cloudDark: [0.22, 0.17, 0.26], cloudLit: [0.8, 0.42, 0.3],
  below: [0.12, 0.1, 0.14], clouds: 0.7,
};

// look: wall material, wall colour, accent strip colour, wall height. Open-air maps (env.openSky) get taller walls
// and a roof over each building; indoor maps have one ceiling over everything.
const DEFS = [
  {
    id: 'split', name: 'Sunset Split', tag: 'Dusk in the tram district. Cross below the train or cut through the arcade.',
    look: { wall: 'brick', color: 0xedb498, accent: ORANGE, height: 6 },
    env: {
      sky: DUSK_SKY, fog: { color: [0.2, 0.16, 0.22], density: 0.006 },
      exposure: 1.0, bloom: 0.35, openSky: true,
      hemi: { sky: 0xb4ccff, ground: 0x4a3a34, intensity: 1.4 },
      sun: { color: 0xffb27a, intensity: 2.0, pos: [-45, 40, -30] },
      floor: 'street', wall: 'wall', wallLight: null,
      rain: false, hologram: false, centerLight: 0xffb070, sound: { floor: 'hard' },
      skyline: { color: 0x1c1e26, windows: 0.45, beacons: true },
    },
  },
  {
    id: 'bazaar', name: 'Dune Bazaar', tag: 'Sunlit market terraces. Follow the shaded souk or climb above Caravan Court.',
    look: { wall: 'sand', color: 0xffe3b9, accent: ORANGE, height: 6 },
    env: {
      sky: {
        top: [0.14, 0.3, 0.68], mid: [0.4, 0.58, 0.86], hor: [0.85, 0.8, 0.72], horSun: [1.2, 0.9, 0.6],
        sunDir: [0.55, 0.55, 0.25], sunGlow: [1.6, 1.2, 0.8], cloudDark: [0.8, 0.76, 0.74], cloudLit: [1.0, 0.95, 0.88],
        below: [0.5, 0.45, 0.4], clouds: 0.35,
      },
      fog: { color: [0.78, 0.68, 0.55], density: 0.0045 },
      exposure: 1.0, bloom: 0.15, openSky: true,
      hemi: { sky: 0xd8e4ff, ground: 0x9a7a52, intensity: 1.15 },
      sun: { color: 0xffe2b8, intensity: 2.5, pos: [40, 55, 10] },
      floor: 'dirt', wall: 'sand', wallLight: null, crates: ['crate_tarp'], barrier: 'sandbag_wall', sound: { floor: 'sand' },
      rain: false, hologram: false,
      skyline: { color: 0x8f7d68, windows: 0.04, beacons: false },
    },
  },
  {
    id: 'foundry', name: 'Foundry', tag: 'An active steel mill. Cross the transfer bridge or slip beneath it into the press hall.',
    look: { wall: 'corrugated', color: 0x889fa9, accent: ORANGE, height: 7 },
    env: {
      sky: DUSK_SKY, fog: { color: [0.09, 0.08, 0.085], density: 0.0075 },
      exposure: 1.05, bloom: 0.45,
      hemi: { sky: 0x99b8cf, ground: 0x3a2a20, intensity: 1.05 },
      sun: { color: 0xffa860, intensity: 0.7, pos: [-30, 40, -20] },
      floor: 'slab', wall: 'corrugated', wallLight: ORANGE, sound: { size: 1, metal: 1, floor: 'hard' },
      rain: false, hologram: false, centerLight: ORANGE,
      skyline: { color: 0x14161c, windows: 0.3, beacons: true },
    },
  },
  {
    id: 'facility', name: 'Facility', tag: 'An orbital research center. Loop through the gallery or cross the planetarium.',
    look: { wall: 'plaster', color: 0xe3f3ef, accent: CYAN, height: 6 },
    env: {
      sky: DUSK_SKY, fog: { color: [0.06, 0.07, 0.1], density: 0.007 },
      exposure: 1.1, bloom: 0.35,
      hemi: { sky: 0xc8d8f0, ground: 0x506560, intensity: 1.1 },
      sun: { color: 0xfff0dc, intensity: 0.85, pos: [-20, 50, 15] },
      floor: 'polished', wall: 'plaster', wallLight: CYAN, sound: { size: 0.3, floor: 'tile' },
      rain: false, hologram: false,
      skyline: { color: 0x1c1e26, windows: 0, beacons: false },
    },
  },
  {
    id: 'forest', name: 'Pinewatch', tag: 'A wooded ridge. Take the lodge shortcut or climb the lookout over the fork.',
    look: { wall:'timber', color:0xffffff, height:4.8 },
    env: {
      landscape: 'forest', openSky:true, wall:'timber', floor:'moss', crates:['crate_tarp'], barrier:'sandbag_wall',
      sky: {top:[.1,.26,.37],mid:[.43,.63,.68],hor:[.85,.87,.7],horSun:[1.3,1.03,.62],
        sunDir:[-.55,.35,.36],sunGlow:[1.6,1.25,.6],cloudDark:[.37,.49,.52],cloudLit:[1,.98,.8],below:[.17,.29,.26],clouds:.5},
      fog:{color:[.47,.62,.56],density:.0105}, exposure:1.06, bloom:.16,
      hemi:{sky:0xd7f2ff,ground:0x878864,intensity:1.33}, sun:{color:0xffdf9c,intensity:2.35,pos:[-46,42,33]},
      sound:{floor:'sand'},
    },
  },
  {
    id:'coast', name:'Porto Azul', tag:'A bright seaside village. Cross the market, cut through customs or follow the waterfront.',
    look:{wall:'limewash', color:0xfff6e8, height:5.1},
    env:{
      landscape:'coast', openSky:true, wall:'limewash', floor:'pavers',
      sky:{top:[.025,.22,.6],mid:[.18,.58,.91],hor:[.75,.92,.98],horSun:[1.1,1.07,.9],
        sunDir:[.6,.55,-.31],sunGlow:[1.4,1.18,.86],cloudDark:[.65,.78,.87],cloudLit:[1,1,.98],below:[.06,.41,.57],clouds:.2},
      fog:{color:[.6,.79,.89],density:.005}, exposure:1, bloom:.13,
      hemi:{sky:0xd1ebff,ground:0xb29a7c,intensity:1.22},sun:{color:0xffebc8,intensity:2.15,pos:[44,58,-28]},
      sound:{floor:'hard'},
    },
  },
  {
    id:'sakura', name:'Sakura Court', tag:'Follow the lanterns through the tea house or cross the garden to the shrine.',
    look:{wall:'limewash', color:0xffe8d7, height:4.8},
    env:{
      landscape:'sakura',openSky:true,wall:'timber',floor:'pavers',
      sky:{top:[.15,.16,.46],mid:[.59,.37,.67],hor:[1,.66,.49],horSun:[1.3,.8,.48],
        sunDir:[.32,.22,-.8],sunGlow:[1.4,.7,.48],cloudDark:[.45,.31,.53],cloudLit:[1,.75,.67],below:[.4,.23,.3],clouds:.43},
      fog:{color:[.68,.43,.54],density:.009}, exposure:1.06,bloom:.23,
      hemi:{sky:0xffe0ee,ground:0x95706e,intensity:1.32},sun:{color:0xffcb98,intensity:1.98,pos:[24,36,-43]},
      sound:{floor:'hard'},
    },
  },
  {
    id:'frost', name:'Frostline', tag:'Reach the mountain observatory by the high bridge or take the service road below.',
    look:{wall:'corrugated',color:0xc4e2f6,height:5.2},
    env:{
      landscape:'frost',openSky:true,wall:'steel',floor:'snow',crates:['crate_tarp'],
      sky:{top:[.04,.15,.39],mid:[.21,.51,.83],hor:[.85,.96,1],horSun:[1.1,1.17,1.25],
        sunDir:[-.48,.54,-.52],sunGlow:[1.4,1.3,1.2],cloudDark:[.6,.75,.91],cloudLit:[1,1,1],below:[.56,.72,.85],clouds:.32},
      fog:{color:[.69,.81,.95],density:.011},exposure:1,bloom:.1,
      hemi:{sky:0xd9eeff,ground:0x95aeca,intensity:1.25},sun:{color:0xfff4df,intensity:2.05,pos:[-34,55,-29]},
      sound:{floor:'sand'},
    },
  },
];

export const MAPS = DEFS.map(({ id, name, tag, look, env }) => {
  const L = buildLayout(LAYOUTS[id], { ...look, roofs: !!env.openSky });
  return {
    id, name, tag, size: L.size, wallHeight: look.height,
    boxes: L.boxes, props: L.props, spawns: L.spawns, teamSpawns: L.teamSpawns, sites: L.sites, callouts: L.callouts, pickups: L.pickups,
    grid: L.grid, interiors: L.interiors, reserved: L.reserved,
    env: { wallSigns: [], ...env, lamps: L.lamps, signs: L.signs },
  };
});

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
  // Bow: silent-ish energy arrows. Slow to fire, very accurate, hits hard; two body shots or one headshot.
  bow: {
    id: 'bow', slot: 9, name: 'Photon Bow', short: 'BOW', color: 0xff4f7a,
    body: 80, head: 160, interval: 850, mag: 8, reload: 1700, range: 140, auto: false, pellets: 1,
    spread: 0.0015, adsSpread: 0.3, moveSpread: 0.012, adsFov: 48, kick: 0.02, speed: 1.04, reserve: 24, price: 2000,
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
