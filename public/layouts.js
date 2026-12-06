// Hand-designed map layouts. Each map is drawn on a 32 x 32 grid of 2.5 m cells (80 m across), the way level
// designers block out maps: the whole area starts solid, and rooms, halls and doorways are carved out of it.
// Attackers start at the bottom (south), defenders at the top (north), bombsite A is west and B is east.
//
//   rooms:   [x0, z0, x1, z1] cell rectangles carved into floor (inclusive). Overlapping or touching ones connect.
//   solid:   rectangles put back as wall after carving (pillars, container stacks).
//   windows: single cells that become a window: a low sill and a lintel, open between 1.0 m and 2.4 m.
//   arches:  single cells that become a doorway arch: open from 0 m to 2.8 m, with a lintel above.
//   decks:   [x0, z0, x1, z1, topY = 1.25, underpass = false] raised platforms (or catwalks when underpass = true).
//   items:   [kind, x, z]. A / B = bombsite centres, a / d = attacker / defender spawns, f = free-for-all spawn,
//            + = medkit, = = ammo, c = crate, C = tall crate, h / v = low wall (horizontal / vertical),
//            and props: barrel, planter, bench, vending, stall, car.
//   callouts: [name, x, z] for the minimap and chat.

const CELL = 2.5, N = 32, HALF = (CELL * N) / 2;
const cx = (x) => -HALF + (x + 0.5) * CELL;
const PROPS = new Set(['barrel', 'planter', 'bench', 'vending', 'stall', 'car']);

export function buildLayout(spec, { height = 5, wall = 'concrete', color = 0xb8b0a0, accent, themes = [] } = {}) {
  const g = Array.from({ length: N }, () => Array(N).fill('#'));
  const fill = ([x0, z0, x1, z1], ch) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) g[z][x] = ch; };
  for (const r of spec.rooms) fill(r, '.');
  for (const r of spec.solid || []) fill(r, '#');
  for (const [x, z] of spec.windows || []) g[z][x] = 'w';
  for (const [x, z] of spec.arches || []) g[z][x] = '.';

  // Merge wall cells into as few boxes as possible: runs along each row, then stack identical runs.
  const boxes = [];
  const used = Array.from({ length: N }, () => Array(N).fill(false));
  for (let z = 0; z < N; z++) {
    for (let x = 0; x < N; x++) {
      if (g[z][x] !== '#' || used[z][x]) continue;
      let x1 = x;
      while (x1 + 1 < N && g[z][x1 + 1] === '#' && !used[z][x1 + 1]) x1++;
      let z1 = z;
      const rowFree = (zz) => { for (let i = x; i <= x1; i++) if (g[zz][i] !== '#' || used[zz][i]) return false; return true; };
      while (z1 + 1 < N && rowFree(z1 + 1)) z1++;
      for (let zz = z; zz <= z1; zz++) for (let i = x; i <= x1; i++) used[zz][i] = true;
      const w = (x1 - x + 1) * CELL, d = (z1 - z + 1) * CELL;
      const thin = Math.min(w, d) <= CELL && Math.max(w, d) >= 5;
      boxes.push({ x: cx(x) + (w - CELL) / 2, z: cx(z) + (d - CELL) / 2, y: 0, w, h: height, d, t: wall, p: color, ...(accent && thin && Math.max(w, d) >= 10 ? { c: accent } : {}) });
    }
  }
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    if (g[z][x] !== 'w') continue;
    boxes.push({ x: cx(x), z: cx(z), y: 0, w: CELL, h: 1.0, d: CELL, t: wall, p: color });
    boxes.push({ x: cx(x), z: cx(z), y: 2.4, w: CELL, h: height - 2.4, d: CELL, t: wall, p: color });
  }
  for (const [x, z] of spec.arches || []) {
    if (height > 2.8) boxes.push({ x: cx(x), z: cx(z), y: 2.8, w: CELL, h: height - 2.8, d: CELL, t: wall, p: color });
  }
  const deckAt = (x, z) => {
    let top = 0;
    for (const [x0, z0, x1, z1, topY = 1.25] of spec.decks || []) {
      if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && topY > top) top = topY;
    }
    return top;
  };
  for (const [x0, z0, x1, z1, topY = 1.25, underpass = false] of spec.decks || []) {
    const w = (x1 - x0 + 1) * CELL, d = (z1 - z0 + 1) * CELL;
    const bx = cx(x0) + (w - CELL) / 2, bz = cx(z0) + (d - CELL) / 2;
    if (underpass && topY >= 2.2) {
      boxes.push({ x: bx, z: bz, y: topY - 0.4, w, h: 0.4, d, t: 'steel', p: 0x9aa4b4 });
    } else {
      boxes.push({ x: bx, z: bz, y: 0, w, h: topY, d, t: wall, p: color });
    }
  }

  const out = { boxes, spawns: [], teamSpawns: { a: [], b: [] }, sites: [], pickups: [], props: [], callouts: [] };
  for (const [kind, x, z, rot] of spec.items) {
    const px = cx(x), pz = cx(z), py = deckAt(x, z);
    if (g[z]?.[x] !== '.') throw new Error(`${spec.name}: ${kind} at ${x},${z} is not on the floor`);
    if (kind === 'A' || kind === 'B') { out.sites.push({ name: kind, x: px, z: pz, r: 4.5 }); out.callouts.push([`${kind} Site`, x, z]); }
    else if (kind === 'a') out.teamSpawns.a.push([px, py, pz]);
    else if (kind === 'd') out.teamSpawns.b.push([px, py, pz]);
    else if (kind === 'f') out.spawns.push([px, py, pz]);
    else if (kind === '+') out.pickups.push({ t: 'hp', x: px, y: py, z: pz });
    else if (kind === '=') out.pickups.push({ t: 'ammo', x: px, y: py, z: pz });
    else if (kind === 'c') out.boxes.push({ x: px, z: pz, y: py, w: 2.2, h: 1.25, d: 2.2, t: 'crate' });
    else if (kind === 'C') out.boxes.push({ x: px, z: pz, y: py, w: 2.3, h: 2.5, d: 2.3, t: 'crate' });
    else if (kind === 'h') out.boxes.push({ x: px, z: pz, y: py, w: CELL, h: 1.1, d: 0.8, t: 'barrier' });
    else if (kind === 'v') out.boxes.push({ x: px, z: pz, y: py, w: 0.8, h: 1.1, d: CELL, t: 'barrier' });
    else if (PROPS.has(kind)) out.props.push([kind, px, pz, rot || 0]);
    else throw new Error(`${spec.name}: unknown item ${kind}`);
  }
  // Rooms big enough to furnish get a theme from this map's list (in order, so the same room always looks the same).
  const reserved = new Set();
  for (const [kind, x, z] of spec.items) {
    const r = kind === 'A' || kind === 'B' ? 2 : kind === 'a' || kind === 'd' || kind === 'f' ? 1 : 0;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) reserved.add((x + dx) + ',' + (z + dz));
  }
  out.reserved = reserved;
  out.interiors = themes.length ? spec.rooms.filter(([x0, z0, x1, z1]) => Math.min(x1 - x0, z1 - z0) >= 2 && (x1 - x0 + 1) * (z1 - z0 + 1) >= 12 && !(x0 === 0 && z0 === 0 && x1 === 31))
    .map(([x0, z0, x1, z1], i) => ({ x0, z0, x1, z1, theme: (spec.themes && spec.themes[i]) || themes[i % themes.length] })) : [];
  out.callouts = out.callouts.concat(spec.callouts).map(([name, x, z]) => ({ name, x: cx(x), z: cx(z) }));
  if (!out.spawns.length) out.spawns = [...out.teamSpawns.a, ...out.teamSpawns.b];
  out.grid = g.map((r) => r.join(''));
  return out;
}

// ------------------------------------------------------------------ the layouts
export const LAYOUTS = {
  // Dusk Yard: the classic three lanes. A Main and B Main on the outside, a market room in the middle that links
  // to both, a courtyard in front of the defender spawn, and a lobby / garage room before each main.
  yard: {
    name: 'yard',
    rooms: [
      [12, 1, 19, 4], [5, 2, 11, 3], [20, 2, 26, 3], [2, 2, 9, 10], [22, 2, 29, 10], [15, 5, 16, 5], [12, 6, 19, 10],
      [10, 8, 11, 9], [20, 7, 21, 8], [14, 11, 17, 12], [11, 13, 20, 17], [14, 18, 17, 19], [15, 20, 16, 25],
      [3, 11, 4, 11], [2, 12, 5, 24], [6, 15, 10, 16], [27, 11, 28, 11], [26, 12, 29, 24], [21, 14, 25, 15],
      [2, 22, 9, 27], [10, 26, 10, 27], [22, 22, 29, 27], [21, 26, 21, 27], [11, 26, 20, 30],
    ],
    windows: [[11, 5], [20, 5]],
    arches: [[15, 5], [16, 5], [15, 20], [16, 20], [3, 11], [4, 11], [27, 11], [28, 11]],
    decks: [[13, 14, 18, 16, 1.25]],
    items: [
      ['A', 5, 6], ['B', 26, 6], ...[13, 15, 17, 19, 14].map((x, i) => ['d', x, i < 4 ? 2 : 3]), ...[12, 14, 16, 18, 20].map((x) => ['a', x, 28]),
      ['f', 3, 3], ['f', 28, 3], ['f', 13, 9], ['f', 3, 18], ['f', 28, 18], ['f', 18, 15], ['f', 5, 26], ['f', 26, 26],
      ['C', 7, 4], ['c', 6, 4], ['c', 3, 8], ['c', 8, 7], ['C', 24, 4], ['c', 25, 4], ['c', 28, 8], ['c', 23, 7],
      ['h', 13, 8], ['c', 18, 7], ['C', 15, 12], ['c', 12, 14], ['c', 19, 16], ['C', 16, 18],
      ['c', 3, 16], ['h', 4, 20], ['c', 28, 15], ['h', 27, 19], ['c', 7, 24], ['car', 25, 25, Math.PI / 2],
      ['+', 15, 14], ['+', 3, 23], ['+', 28, 23], ['=', 8, 16], ['=', 23, 15], ['=', 12, 9], ['=', 19, 9],
      ['barrel', 13, 16], ['barrel', 18, 6], ['planter', 12, 26], ['planter', 20, 26], ['bench', 4, 26],
    ],
    callouts: [
      ['Defender Spawn', 15, 2], ['Attacker Spawn', 15, 28], ['Courtyard', 15, 8], ['A Link', 10, 8], ['B Link', 21, 7],
      ['Market', 15, 15], ['Mid', 15, 22], ['A Main', 3, 17], ['B Main', 27, 17], ['A Short', 8, 15], ['B Short', 23, 14],
      ['A Lobby', 6, 24], ['B Garage', 25, 24],
    ],
  },

  // Neon Alley: narrow streets between shops. Two shops you can cut through (Noodle Shop, Arcade), staggered
  // cover in every long street so you can't see down it, and an alley into each plaza site.
  alley: {
    name: 'alley',
    rooms: [
      [12, 1, 19, 3], [3, 1, 28, 2], [2, 3, 10, 10], [21, 3, 29, 9], [2, 11, 3, 28], [15, 6, 16, 28], [28, 10, 29, 28],
      [4, 14, 14, 15], [17, 19, 27, 20], [4, 24, 27, 25], [6, 17, 11, 21], [12, 19, 14, 19], [4, 18, 5, 18],
      [19, 12, 25, 16], [17, 13, 18, 13], [26, 15, 27, 15], [22, 10, 23, 11], [11, 7, 14, 8], [10, 27, 21, 30], [14, 26, 17, 26],
    ],
    windows: [[11, 9], [20, 6]],
    arches: [[4, 18], [5, 18], [12, 19], [17, 13], [26, 15]],
    items: [
      ['A', 6, 6], ['B', 25, 6], ...[13, 15, 17, 19, 16].map((x, i) => ['d', x, i < 4 ? 2 : 3]), ...[11, 13, 15, 17, 19].map((x) => ['a', x, 29]),
      ['f', 3, 4], ['f', 28, 4], ['f', 3, 20], ['f', 28, 22], ['f', 9, 19], ['f', 22, 14], ['f', 15, 10], ['f', 24, 24],
      ['C', 2, 17], ['c', 2, 16], ['C', 3, 22], ['h', 2, 24], ['C', 15, 11], ['c', 15, 12], ['C', 16, 22], ['C', 29, 14], ['c', 29, 13], ['C', 28, 21], ['h', 29, 25],
      ['c', 4, 5], ['C', 8, 8], ['c', 9, 4], ['c', 23, 4], ['C', 27, 7], ['h', 22, 8],
      ['c', 8, 19], ['stall', 10, 18], ['c', 21, 14], ['vending', 25, 13], ['c', 7, 14], ['h', 22, 20], ['c', 10, 24], ['c', 22, 24],
      ['+', 9, 20], ['+', 23, 15], ['+', 15, 13], ['=', 3, 26], ['=', 28, 26], ['=', 12, 7], ['=', 18, 25],
      ['barrel', 14, 24], ['barrel', 5, 3], ['barrel', 26, 3], ['planter', 12, 29], ['planter', 19, 29],
    ],
    callouts: [
      ['Defender Spawn', 15, 2], ['Attacker Spawn', 15, 28], ['North Street', 6, 1], ['A Long', 2, 20], ['B Long', 29, 20],
      ['Mid Street', 15, 17], ['Noodle Shop', 8, 19], ['Arcade', 22, 14], ['A Alley', 12, 7], ['South Street', 20, 24], ['East Cross', 22, 19],
      ['West Cross', 9, 14],
    ],
  },

  // Neon Academy: a school. Four hallways around the building, classrooms and an atrium in the middle, the Library
  // (A) and the Lab (B) on the sides, each with two hallway doors, a window and a yard door.
  academy: {
    name: 'academy',
    rooms: [
      [13, 1, 18, 3], [15, 4, 16, 4], [7, 5, 24, 6], [7, 5, 8, 26], [23, 5, 24, 26], [7, 25, 24, 26], [11, 28, 20, 30], [15, 27, 16, 27],
      [1, 8, 5, 17], [6, 10, 6, 11], [6, 15, 6, 15], [26, 8, 30, 17], [25, 9, 25, 10], [25, 16, 25, 16],
      [10, 8, 14, 13], [9, 10, 9, 10], [12, 7, 12, 7], [17, 8, 21, 13], [22, 11, 22, 11], [19, 7, 19, 7],
      [10, 15, 21, 19], [9, 17, 9, 17], [22, 17, 22, 17], [12, 14, 12, 14], [19, 14, 19, 14],
      [10, 21, 14, 23], [12, 24, 12, 24], [12, 20, 12, 20], [17, 21, 21, 23], [19, 24, 19, 24], [19, 20, 19, 20], [15, 20, 16, 24],
      [1, 19, 5, 26], [6, 22, 6, 23], [3, 18, 3, 18], [26, 19, 30, 26], [25, 22, 25, 23], [28, 18, 28, 18],
      [1, 27, 10, 28], [21, 27, 30, 28],
    ],
    windows: [[6, 13], [25, 13], [15, 14], [16, 14]],
    arches: [[15, 4], [16, 4], [15, 27], [16, 27], [6, 10], [25, 10], [9, 17], [22, 17]],
    decks: [[13, 16, 18, 18, 1.25]],
    items: [
      ['A', 3, 12], ['B', 28, 12], ...[14, 15, 16, 17, 15].map((x, i) => ['d', x, i < 4 ? 2 : 3]), ...[12, 14, 16, 18, 20].map((x) => ['a', x, 29]),
      ['f', 3, 9], ['f', 28, 9], ['f', 12, 10], ['f', 19, 10], ['f', 15, 17], ['f', 3, 23], ['f', 28, 23], ['f', 15, 22],
      ['C', 7, 12], ['c', 7, 11], ['C', 8, 20], ['C', 24, 12], ['c', 24, 11], ['C', 23, 20], ['C', 11, 5], ['C', 20, 6], ['C', 12, 25], ['C', 19, 26],
      ['c', 2, 10], ['h', 4, 15], ['c', 5, 9], ['c', 29, 10], ['h', 27, 15], ['c', 26, 9],
      ['c', 11, 9], ['c', 13, 11], ['c', 18, 9], ['c', 20, 11], ['h', 13, 17], ['h', 18, 17], ['c', 11, 22], ['c', 20, 22],
      ['+', 15, 16], ['+', 3, 22], ['+', 28, 22], ['=', 12, 12], ['=', 19, 12], ['=', 8, 8], ['=', 23, 8],
      ['planter', 2, 25], ['planter', 29, 25], ['vending', 10, 16], ['bench', 4, 20], ['bench', 27, 20],
    ],
    callouts: [
      ['Defender Spawn', 15, 2], ['Attacker Spawn', 15, 29], ['North Hall', 15, 5], ['West Hall', 7, 16], ['East Hall', 24, 16],
      ['South Hall', 15, 25], ['Atrium', 15, 17], ['Class 1', 12, 10], ['Class 2', 19, 10], ['Class 3', 12, 22], ['Class 4', 19, 22],
      ['West Yard', 3, 22], ['East Yard', 28, 22],
    ],
  },

  // Sunset Split: a split mid. Mid Bottom and Mid Top are joined only by a narrow vent, so mid is a real fight;
  // each site has a long main, a door from mid and a defender rotate.
  split: {
    name: 'split',
    rooms: [
      [12, 1, 19, 4], [11, 2, 11, 3], [20, 3, 20, 4], [2, 2, 10, 9], [21, 2, 29, 8], [15, 5, 16, 8], [13, 9, 18, 12], [13, 13, 14, 15],
      [13, 16, 18, 20], [9, 10, 12, 11], [19, 9, 22, 10], [2, 14, 5, 30], [4, 10, 5, 13], [6, 20, 10, 26], [11, 22, 12, 22],
      [25, 13, 28, 30], [26, 9, 27, 12], [20, 21, 23, 26], [24, 23, 24, 24], [19, 21, 19, 22], [15, 21, 16, 27], [6, 28, 25, 30],
    ],
    windows: [[11, 14], [12, 6], [19, 6]],
    arches: [[15, 5], [16, 5], [15, 21], [16, 21]],
    decks: [[9, 10, 12, 11, 1.25], [19, 9, 22, 10, 1.25]],
    items: [
      ['A', 6, 5], ['B', 25, 5], ...[13, 15, 17, 19, 14].map((x, i) => ['d', x, i < 4 ? 2 : 4]), ...[9, 12, 15, 18, 21].map((x) => ['a', x, 29]),
      ['f', 3, 3], ['f', 28, 3], ['f', 16, 10], ['f', 3, 20], ['f', 27, 20], ['f', 15, 18], ['f', 8, 24], ['f', 22, 24],
      ['C', 8, 3], ['c', 7, 3], ['c', 3, 7], ['c', 9, 7], ['C', 23, 3], ['c', 24, 3], ['c', 28, 6], ['h', 22, 7],
      ['C', 17, 10], ['c', 14, 11], ['C', 15, 17], ['c', 18, 19], ['h', 3, 19], ['c', 4, 25], ['h', 26, 18], ['c', 27, 24],
      ['c', 8, 22], ['c', 21, 23], ['C', 12, 29], ['C', 19, 29],
      ['+', 16, 19], ['+', 3, 27], ['+', 28, 27], ['=', 14, 14], ['=', 10, 11], ['=', 21, 10], ['=', 22, 22],
      ['barrel', 7, 25], ['barrel', 23, 21], ['planter', 9, 29], ['planter', 22, 29], ['vending', 18, 9],
    ],
    callouts: [
      ['Defender Spawn', 15, 2], ['Attacker Spawn', 15, 29], ['Mid Top', 16, 10], ['Vent', 13, 14], ['Mid Bottom', 15, 18],
      ['A Rafters', 10, 10], ['B Link', 20, 9], ['A Main', 3, 20], ['B Main', 26, 20], ['A Lobby', 8, 23], ['B Lobby', 21, 24],
    ],
  },

  // Dune Bazaar: winding market streets. A covered spice hall behind the sites for defenders, a two-room souk in
  // the middle with an offset doorway, a carpet shop and a tea house linking mid to the sites.
  bazaar: {
    name: 'bazaar',
    rooms: [
      [12, 1, 19, 3], [15, 4, 16, 4], [10, 5, 21, 6], [1, 4, 9, 11], [22, 4, 30, 11], [15, 7, 15, 8], [14, 9, 17, 12],
      [16, 13, 17, 14], [12, 15, 19, 19], [5, 14, 9, 18], [10, 16, 11, 16], [6, 12, 7, 13], [22, 14, 26, 18], [20, 17, 21, 17],
      [24, 12, 25, 13], [1, 12, 3, 24], [1, 22, 8, 24], [28, 12, 30, 24], [23, 22, 30, 24], [8, 24, 10, 26], [21, 24, 23, 26],
      [10, 26, 21, 30], [15, 20, 16, 21], [13, 22, 16, 23], [13, 24, 14, 25],
    ],
    windows: [[10, 9], [21, 9], [11, 18], [20, 15]],
    arches: [[15, 4], [16, 4], [15, 7], [16, 13], [15, 20], [16, 20]],
    decks: [[14, 9, 17, 11, 1.25]],
    items: [
      ['A', 5, 7], ['B', 26, 7], ...[13, 15, 17, 19, 16].map((x, i) => ['d', x, i < 4 ? 2 : 3]), ...[11, 13, 15, 17, 19].map((x) => ['a', x, 29]),
      ['f', 2, 5], ['f', 29, 5], ['f', 15, 10], ['f', 2, 18], ['f', 29, 18], ['f', 13, 17], ['f', 24, 16], ['f', 7, 16],
      ['stall', 3, 9], ['C', 7, 5], ['c', 7, 4], ['c', 8, 9], ['stall', 28, 9], ['C', 24, 5], ['c', 24, 4], ['c', 23, 9],
      ['stall', 12, 5, Math.PI], ['stall', 19, 6, Math.PI], ['c', 16, 11], ['stall', 14, 17], ['C', 18, 16], ['c', 7, 17],
      ['c', 24, 15], ['C', 2, 15], ['c', 2, 20], ['C', 29, 15], ['c', 29, 20], ['c', 5, 23], ['c', 26, 23],
      ['+', 15, 16], ['+', 2, 23], ['+', 29, 23], ['=', 8, 15], ['=', 23, 17], ['=', 11, 6], ['=', 20, 5],
      ['planter', 12, 29], ['planter', 19, 29], ['barrel', 14, 23], ['bench', 17, 9], ['car', 20, 28, 0],
    ],
    callouts: [
      ['Defender Spawn', 15, 2], ['Attacker Spawn', 15, 28], ['Spice Hall', 15, 5], ['Souk North', 15, 10], ['Souk South', 15, 17],
      ['Carpet Shop', 7, 16], ['Tea House', 24, 16], ['A Street', 2, 18], ['B Street', 29, 18], ['A Corner', 5, 23], ['B Corner', 26, 23],
      ['Steps', 14, 23],
    ],
  },

  // Foundry: big industrial halls. Furnace Hall (A) and Dock Hall (B) at the top, a turbine hall in the middle,
  // narrow tunnels up each side and a lower yard with pillars you have to fight across.
  foundry: {
    name: 'foundry',
    rooms: [
      [12, 1, 19, 4], [10, 1, 11, 2], [20, 1, 21, 2], [1, 2, 9, 12], [22, 2, 30, 12], [15, 5, 16, 8], [11, 9, 20, 17],
      [10, 11, 10, 12], [21, 10, 21, 11], [3, 13, 4, 24], [27, 13, 28, 24], [5, 19, 26, 22], [15, 18, 16, 18],
      [9, 26, 22, 30], [10, 23, 11, 25], [20, 23, 21, 25], [1, 23, 2, 30], [1, 28, 8, 30], [29, 23, 30, 30], [23, 28, 30, 30],
    ],
    solid: [[13, 11, 13, 12], [18, 14, 18, 15], [10, 20, 10, 21], [21, 20, 21, 21], [15, 20, 16, 20]],
    windows: [[10, 7], [21, 7], [5, 15], [26, 15]],
    arches: [[15, 5], [16, 5], [15, 18], [16, 18]],
    decks: [[12, 12, 19, 13, 2.4, true]],
    items: [
      ['A', 5, 7], ['B', 26, 7], ...[13, 15, 17, 19, 14].map((x, i) => ['d', x, i < 4 ? 2 : 4]), ...[10, 13, 16, 19, 21].map((x) => ['a', x, 29]),
      ['f', 2, 3], ['f', 29, 3], ['f', 12, 16], ['f', 19, 10], ['f', 4, 18], ['f', 27, 18], ['f', 7, 21], ['f', 24, 21],
      ['C', 3, 4], ['c', 4, 4], ['C', 7, 10], ['c', 8, 4], ['h', 2, 9], ['C', 28, 4], ['c', 27, 4], ['C', 24, 10], ['c', 23, 4], ['h', 29, 9],
      ['c', 11, 12], ['c', 20, 12], ['c', 15, 10], ['c', 12, 15], ['c', 19, 16], ['h', 6, 21], ['h', 25, 20], ['c', 13, 21], ['c', 18, 22],
      ['c', 1, 26], ['c', 30, 26], ['C', 12, 28], ['C', 19, 28],
      ['+', 16, 13], ['+', 2, 29], ['+', 29, 29], ['=', 4, 20], ['=', 27, 20], ['=', 15, 22], ['=', 12, 2],
      ['barrel', 9, 9], ['barrel', 22, 9], ['barrel', 6, 19], ['barrel', 25, 22], ['vending', 20, 12, -Math.PI / 2],
    ],
    callouts: [
      ['Defender Spawn', 15, 2], ['Attacker Spawn', 15, 28], ['Furnace Hall', 5, 7], ['Dock Hall', 26, 7], ['Turbine Hall', 15, 13],
      ['A Tunnel', 3, 18], ['B Tunnel', 28, 18], ['Lower Yard', 15, 21], ['A Pipes', 2, 26], ['B Pipes', 29, 26],
    ],
  },

  // Facility: an office building in the Rainbow Six style. A hallway loop, offices with two or three doors each,
  // the Server Room (A) and the Labs (B), and windows between rooms to shoot through.
  facility: {
    name: 'facility',
    rooms: [
      [13, 1, 18, 3], [15, 4, 16, 4], [3, 5, 28, 5], [3, 5, 3, 26], [28, 5, 28, 26], [3, 26, 28, 26],
      [5, 7, 11, 13], [4, 9, 4, 9], [8, 6, 8, 6], [5, 15, 11, 19], [4, 17, 4, 17], [8, 14, 8, 14], [12, 17, 12, 17],
      [20, 7, 26, 13], [27, 9, 27, 9], [23, 6, 23, 6], [20, 15, 26, 19], [27, 17, 27, 17], [23, 14, 23, 14], [19, 17, 19, 17],
      [13, 8, 18, 19], [15, 6, 16, 7], [15, 20, 16, 25], [5, 21, 11, 24], [4, 22, 4, 22], [8, 25, 8, 25], [20, 21, 26, 24],
      [27, 22, 27, 22], [23, 25, 23, 25], [9, 28, 22, 30], [15, 27, 16, 27], [3, 27, 8, 28], [23, 27, 28, 28], [1, 1, 11, 3],
      [20, 1, 30, 3], [12, 2, 12, 2], [19, 2, 19, 2], [3, 4, 3, 4], [28, 4, 28, 4],
    ],
    windows: [[12, 10], [12, 11], [19, 10], [19, 11], [8, 20], [23, 20]],
    arches: [[15, 4], [16, 4], [4, 9], [27, 9], [4, 17], [27, 17], [15, 27], [16, 27]],
    items: [
      ['A', 8, 10], ['B', 23, 10], ...[14, 15, 16, 17, 15].map((x, i) => ['d', x, i < 4 ? 2 : 1]), ...[11, 13, 15, 17, 20].map((x) => ['a', x, 29]),
      ['f', 2, 2], ['f', 29, 2], ['f', 15, 13], ['f', 8, 17], ['f', 23, 17], ['f', 8, 22], ['f', 23, 22], ['f', 3, 15],
      ['c', 6, 8], ['C', 10, 12], ['c', 9, 12], ['h', 6, 12], ['c', 25, 8], ['C', 21, 12], ['c', 22, 12], ['h', 25, 12],
      ['c', 14, 10], ['c', 17, 12], ['h', 15, 11], ['h', 15, 15], ['C', 16, 17], ['c', 7, 16], ['c', 10, 18], ['c', 21, 16], ['c', 24, 18],
      ['c', 6, 23], ['c', 25, 23], ['C', 3, 12], ['C', 28, 19], ['C', 10, 5], ['C', 21, 5], ['C', 9, 26], ['C', 22, 26],
      ['+', 15, 12], ['+', 6, 22], ['+', 25, 22], ['=', 9, 16], ['=', 22, 16], ['=', 3, 20], ['=', 28, 12],
      ['vending', 13, 18, Math.PI / 2], ['planter', 10, 29], ['planter', 21, 29], ['bench', 6, 1], ['bench', 25, 1],
    ],
    callouts: [
      ['Defender Spawn', 15, 2], ['Attacker Spawn', 15, 29], ['Server Room', 8, 10], ['Labs', 23, 10], ['Open Office', 15, 13],
      ['Archive', 8, 17], ['Storage', 23, 17], ['Break Room', 8, 22], ['Conference', 23, 22], ['West Hall', 3, 15],
      ['East Hall', 28, 15], ['North Hall', 15, 5], ['South Hall', 15, 26], ['A Loading', 6, 2], ['B Loading', 25, 2],
    ],
  },

  // Harbor stays open-air: a container yard. Stacks of containers make lanes instead of walls.
  harbor: {
    name: 'harbor',
    rooms: [[0, 0, 31, 31]],
    solid: [
      [11, 4, 11, 7], [20, 4, 20, 7], [5, 12, 9, 13], [12, 11, 13, 15], [18, 11, 19, 15], [22, 12, 26, 13],
      [2, 17, 6, 18], [9, 17, 10, 20], [14, 19, 17, 20], [21, 17, 22, 20], [25, 17, 29, 18], [6, 23, 9, 24], [22, 23, 25, 24],
      [13, 24, 13, 26], [18, 24, 18, 26], [1, 9, 3, 9], [28, 9, 30, 9],
    ],
    decks: [[14, 13, 17, 14, 2.4, true]],
    items: [
      ['A', 5, 5], ['B', 26, 5], ...[13, 15, 17, 19, 16].map((x, i) => ['d', x, i < 4 ? 1 : 3]), ...[11, 13, 15, 17, 20].map((x) => ['a', x, 28]),
      ['f', 2, 2], ['f', 29, 2], ['f', 15, 9], ['f', 3, 14], ['f', 28, 14], ['f', 15, 16], ['f', 4, 26], ['f', 27, 26],
      ['C', 3, 6], ['c', 3, 5], ['c', 7, 3], ['C', 8, 8], ['C', 28, 6], ['c', 28, 5], ['c', 24, 3], ['C', 23, 8],
      ['c', 14, 12], ['c', 17, 12], ['h', 15, 15], ['c', 15, 7], ['h', 16, 13], ['c', 7, 15], ['c', 24, 15], ['c', 15, 22], ['c', 4, 21], ['c', 27, 21], ['C', 10, 27], ['C', 21, 27],
      ['+', 15, 11], ['+', 2, 22], ['+', 29, 22], ['=', 9, 10], ['=', 22, 10], ['=', 15, 25], ['=', 15, 4],
      ['barrel', 12, 9], ['barrel', 19, 9], ['car', 6, 28, 0], ['car', 25, 28, 0],
    ],
    callouts: [
      ['Defender Spawn', 15, 2], ['Attacker Spawn', 15, 28], ['Mid Stacks', 15, 13], ['A Yard', 5, 5], ['B Yard', 26, 5],
      ['A Lane', 4, 15], ['B Lane', 27, 15], ['South Lot', 15, 23],
    ],
    open: true,
  },

  // Neon Transit: asymmetric diagonal flow. Attackers start SW, Defenders NE. Ticket Hall (A) is tight indoor CQB,
  // Train Platform (B) is long-range cover between subway cars, and Concourse has raised ticket kiosks.
  transit: {
    name: 'transit',
    rooms: [
      [2, 24, 8, 29], [23, 2, 29, 7], [2, 3, 10, 11], [19, 20, 29, 29], [11, 11, 20, 20],
      [3, 12, 5, 23], [9, 21, 12, 26], [9, 27, 18, 28], [11, 4, 22, 5], [19, 6, 22, 11], [26, 8, 28, 19],
    ],
    solid: [[13, 13, 14, 14], [17, 17, 18, 18], [21, 22, 23, 23], [26, 26, 28, 27]],
    windows: [[10, 8], [11, 15], [20, 16]],
    arches: [[4, 12], [15, 10], [16, 10], [15, 21], [16, 21], [27, 19]],
    decks: [[15, 14, 16, 17, 1.25]],
    items: [
      ['A', 6, 7], ['B', 24, 25],
      ...[3, 4, 5, 6, 7].map((x) => ['a', x, 28]),
      ...[24, 25, 26, 27, 28].map((x) => ['d', x, 3]),
      ['f', 3, 5], ['f', 27, 5], ['f', 15, 12], ['f', 15, 19], ['f', 4, 18], ['f', 27, 14], ['f', 21, 27], ['f', 6, 26],
      ['C', 4, 9], ['c', 4, 8], ['h', 8, 5], ['C', 22, 26], ['c', 22, 25], ['h', 25, 22], ['c', 28, 23],
      ['c', 12, 16], ['c', 19, 14], ['h', 14, 27], ['h', 16, 4], ['c', 4, 15], ['c', 27, 12],
      ['+', 15, 15], ['+', 4, 21], ['+', 27, 10], ['=', 8, 10], ['=', 20, 21], ['=', 12, 23], ['=', 20, 8],
      ['vending', 9, 3], ['vending', 20, 29], ['bench', 7, 25], ['bench', 24, 6], ['barrel', 12, 12],
    ],
    callouts: [
      ['Attacker Spawn', 5, 27], ['Defender Spawn', 26, 4], ['Ticket Hall', 6, 7], ['Train Platform', 24, 25],
      ['Concourse', 15, 15], ['West Tunnel', 4, 18], ['East Tunnel', 27, 14], ['North Track', 16, 4], ['South Track', 14, 27],
    ],
  },

  // Skyline Rooftop: open-air two-tier rooftop. Helipad (A) on the west, windowed Penthouse (B) on the east,
  // and an underpass Skybridge in the center. Climb c -> C perches for high-ground angles.
  rooftop: {
    name: 'rooftop',
    rooms: [[0, 0, 31, 31]],
    solid: [
      [21, 4, 21, 6], [21, 8, 21, 8], [21, 10, 21, 12], [22, 4, 24, 4], [26, 4, 29, 4], [29, 4, 29, 12], [22, 12, 23, 12], [25, 12, 29, 12],
      [11, 6, 12, 8], [11, 22, 12, 24], [19, 22, 20, 24], [4, 17, 6, 18], [25, 17, 27, 18],
    ],
    windows: [[21, 7], [21, 9], [26, 12]],
    decks: [
      [3, 4, 7, 10, 1.25], [13, 14, 18, 16, 2.4, true], [19, 6, 20, 7, 1.25],
    ],
    items: [
      ['A', 9, 7], ['B', 25, 8],
      ...[12, 14, 16, 18, 20].map((x) => ['a', x, 29]),
      ...[13, 15, 17, 19, 14].map((x, i) => ['d', x, i < 4 ? 2 : 3]),
      ['f', 3, 2], ['f', 28, 2], ['f', 15, 10], ['f', 3, 20], ['f', 28, 20], ['f', 15, 20], ['f', 6, 27], ['f', 25, 27],
      ['h', 6, 5], ['v', 9, 7], ['C', 3, 13], ['c', 4, 13], ['c', 12, 15], ['c', 19, 15], ['h', 15, 15],
      ['c', 23, 7], ['C', 27, 6], ['c', 27, 7], ['h', 25, 10], ['c', 8, 21], ['c', 23, 21], ['h', 15, 25],
      ['+', 16, 15], ['+', 3, 24], ['+', 28, 24], ['=', 10, 12], ['=', 21, 14], ['=', 15, 5], ['=', 15, 27],
      ['planter', 12, 28], ['planter', 19, 28], ['bench', 2, 28], ['bench', 29, 28], ['barrel', 14, 7],
    ],
    callouts: [
      ['Defender Spawn', 16, 2], ['Attacker Spawn', 16, 29], ['Helipad', 6, 7], ['Penthouse', 25, 8],
      ['Skybridge', 15, 15], ['AC Perch', 19, 6], ['West Deck', 4, 21], ['East Deck', 27, 21],
    ],
    open: true,
  },

  // Data Vault: concentric ring hallway around a raised 4-window Server Core.
  vault: {
    name: 'vault',
    rooms: [
      [12, 1, 19, 3], [15, 4, 16, 4], [12, 28, 19, 30], [15, 27, 16, 27],
      [4, 4, 27, 6], [4, 25, 27, 27], [4, 4, 6, 27], [25, 4, 27, 27],
      [12, 12, 19, 19],
      [12, 7, 13, 11], [15, 7, 16, 10], [18, 20, 19, 24], [15, 21, 16, 24],
      [7, 18, 11, 19], [7, 15, 10, 16], [20, 12, 24, 13], [21, 15, 24, 16],
      [1, 13, 6, 18], [25, 13, 30, 18],
    ],
    windows: [[15, 11], [16, 20], [11, 15], [20, 16]],
    arches: [[15, 4], [16, 4], [15, 27], [16, 27], [12, 11], [19, 20], [11, 19], [20, 12]],
    decks: [[14, 14, 17, 17, 1.25]],
    items: [
      ['A', 3, 15], ['B', 28, 15],
      ...[13, 15, 17, 19, 16].map((x, i) => ['d', x, i < 4 ? 2 : 1]),
      ...[13, 15, 17, 19, 16].map((x, i) => ['a', x, i < 4 ? 29 : 30]),
      ['f', 5, 5], ['f', 26, 5], ['f', 5, 26], ['f', 26, 26], ['f', 15, 15], ['f', 16, 16], ['f', 5, 15], ['f', 26, 15],
      ['h', 15, 14], ['h', 16, 17], ['c', 2, 14], ['C', 2, 17], ['c', 2, 16], ['c', 29, 14], ['C', 29, 17], ['c', 29, 16],
      ['c', 9, 5], ['c', 22, 5], ['c', 9, 26], ['c', 22, 26], ['v', 5, 10], ['v', 26, 10], ['v', 5, 21], ['v', 26, 21],
      ['+', 15, 15], ['+', 5, 9], ['+', 26, 22], ['=', 5, 22], ['=', 26, 9], ['=', 13, 13], ['=', 18, 18],
      ['vending', 13, 2], ['vending', 18, 29], ['planter', 5, 6], ['planter', 26, 25],
    ],
    callouts: [
      ['Defender Spawn', 15, 2], ['Attacker Spawn', 15, 29], ['Vault Core', 15, 15],
      ['North Ring', 15, 5], ['South Ring', 15, 26], ['West Ring', 5, 15], ['East Ring', 26, 15],
    ],
  },

  // Canal District: split-range map. Tight market rooms on the west (SMG/Shotgun) vs long open canal on the east (Rifle/Sniper).
  canal: {
    name: 'canal',
    rooms: [
      [11, 1, 20, 4], [11, 26, 20, 30], [5, 4, 10, 4], [21, 4, 26, 4], [5, 26, 10, 26], [21, 26, 26, 26],
      [2, 5, 9, 10], [4, 11, 5, 11], [2, 12, 8, 17], [6, 18, 7, 18], [2, 19, 9, 25],
      [21, 5, 29, 25], [9, 14, 20, 16], [10, 13, 10, 13], [20, 17, 20, 17],
    ],
    solid: [[25, 9, 25, 12], [25, 18, 25, 21], [5, 7, 5, 7]],
    windows: [[10, 13], [20, 17]],
    arches: [[4, 11], [5, 11], [6, 18], [7, 18], [9, 15], [20, 15]],
    decks: [[13, 14, 17, 16, 2.4, true], [22, 13, 28, 14, 1.25], [22, 22, 28, 23, 1.25]],
    items: [
      ['A', 3, 7], ['B', 26, 7],
      ...[12, 14, 16, 18, 15].map((x, i) => ['d', x, i < 4 ? 2 : 3]),
      ...[12, 14, 16, 18, 15].map((x, i) => ['a', x, i < 4 ? 29 : 28]),
      ['f', 3, 9], ['f', 28, 6], ['f', 4, 15], ['f', 28, 16], ['f', 3, 23], ['f', 28, 24], ['f', 11, 15], ['f', 22, 10],
      ['stall', 7, 8], ['c', 3, 14], ['stall', 6, 22], ['C', 8, 20], ['c', 8, 21],
      ['h', 23, 9], ['h', 27, 10], ['C', 23, 18], ['c', 23, 19], ['h', 27, 19], ['c', 15, 15],
      ['+', 15, 14], ['+', 3, 16], ['+', 27, 16], ['=', 7, 14], ['=', 23, 7], ['=', 23, 24], ['=', 7, 24],
      ['car', 23, 20, 0], ['planter', 12, 2], ['planter', 19, 29], ['bench', 22, 6],
    ],
    callouts: [
      ['Defender Spawn', 15, 2], ['Attacker Spawn', 15, 29], ['Market Square', 5, 7], ['Canal Lock', 26, 7],
      ['Footbridge', 15, 15], ['Mid Market', 5, 15], ['South Market', 5, 22], ['North Canal', 25, 10], ['South Canal', 25, 20],
    ],
  },
};
