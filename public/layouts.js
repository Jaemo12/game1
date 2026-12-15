// Hand-designed map layouts. Each map is drawn on a 32 x 32 grid of 3 m cells (96 m across), the way level
// designers block out maps: the whole area starts solid, and rooms, halls and doorways are carved out of it.
// Attackers start at the bottom (south), defenders at the top (north), bombsite A is west and B is east.
//
//   rooms:   [x0, z0, x1, z1] cell rectangles carved into floor (inclusive). Overlapping or touching ones connect.
//   solid:   rectangles put back as wall after carving (pillars, container stacks).
//   windows: single cells that become a window: a low sill and a lintel, open between 1.0 m and 2.4 m.
//   arches:  single cells that become a doorway arch: open from 0 m to 2.8 m, with a lintel above.
//   decks:   [x0, z0, x1, z1, topY = 1.25, underpass = false] raised platforms (or catwalks when underpass = true).
//   stairs:  [x, z, dir, y0 = 0, y1 = 1.25] one cell of steps climbing towards dir ('N' 'S' 'E' 'W') from y0 to y1.
//            Two cells in a row (0 to 1.25, then 1.25 to 2.5) reach a balcony.
//   roofs:   [x0, z0, x1, z1] covered passages on open-air maps (a roof only, no furniture).
//   signs:   [text, x, z, face, color] a neon sign on wall cell (x, z), on the side facing 'N' 'S' 'E' or 'W'.
//   lamps:   [x, z, color] street lamps (open-air maps).
//   items:   [kind, x, z]. A / B = bombsite centres, a / d = attacker / defender spawns, f = free-for-all spawn,
//            + = medkit, = = ammo, c = crate, C = tall crate, h / v = low wall (horizontal / vertical),
//            and props: barrel, planter, bench, vending, stall, car.
//   callouts: [name, x, z] for the minimap and chat.
//   interiors: [x0, z0, x1, z1, theme] rooms that get a themed floor, wall paint and furniture (see interiors.js).
//             On open-air maps these rooms also get a roof, so you move between streets and buildings.
//
// Design rules every layout follows (checked with a script while designing):
//   - three lanes: an A main, a mid and a B main, with one or two links between neighbouring lanes
//   - each site has three ways in: the attackers' main, a link from mid, and the defenders' side
//   - doors are offset from each other, so no hallway lets you see across the map; one longer lane per map for snipers
//   - the two spawns never see each other; defenders reach a site a few seconds before attackers reach its door

const CELL = 3, N = 32, HALF = (CELL * N) / 2;
const cx = (x) => -HALF + (x + 0.5) * CELL;
const PROPS = new Set(['barrel', 'planter', 'bench', 'vending', 'stall', 'car']);

export function buildLayout(spec, { height = 5, wall = 'concrete', color = 0xb8b0a0, accent, roofs = false } = {}) {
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
    if (spec.waterfront && x===N-1) {
      boxes.push({ x: HALF-.24, z: cx(z), y:0, w:.48, h:.95, d:CELL, t:wall, p:color });
      continue;
    }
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
    for (let z=z0; z<=z1; z++) for (let x=x0; x<=x1; x++) {
      if (g[z][x] !== '.') throw new Error(`${spec.name}: deck intersects wall at ${x},${z}`);
    }
    const w = (x1 - x0 + 1) * CELL, d = (z1 - z0 + 1) * CELL;
    const bx = cx(x0) + (w - CELL) / 2, bz = cx(z0) + (d - CELL) / 2;
    if (underpass && topY >= 2.2) {
      boxes.push({ x: bx, z: bz, y: topY - 0.4, w, h: 0.4, d, t: 'steel', p: 0x9aa4b4 });
    } else {
      boxes.push({ x: bx, z: bz, y: 0, w, h: topY, d, t: wall, p: color });
    }
  }

  for (const [x, z, dir, y0 = 0, y1 = 1.25] of spec.stairs || []) { // four steps per cell, each low enough to walk up
    if (g[z]?.[x] !== '.') throw new Error(`${spec.name}: stairs at ${x},${z} are not on the floor`);
    const dx = dir === 'E' ? 1 : dir === 'W' ? -1 : 0, dz = dir === 'S' ? 1 : dir === 'N' ? -1 : 0, n = 4, t = CELL / n;
    // Against a wall, allow room to enter the first tread sideways and turn.
    const landing = g[z-dz]?.[x-dx] === '#' ? CELL*.4 : t;
    const tread = (CELL-landing)/(n-1);
    for (let i = 0; i < n; i++) {
      const depth = i===0 ? landing : tread;
      const off = -CELL / 2 + (i===0 ? landing/2 : landing+(i-.5)*tread);
      boxes.push({ x: cx(x) + dx * off, z: cx(z) + dz * off, y: 0, w: dx ? depth : CELL, h: y0 + ((i + 1) * (y1 - y0)) / n, d: dz ? depth : CELL, t: wall, p: color });
    }
  }

  const out = { boxes, spawns: [], teamSpawns: { a: [], b: [] }, sites: [], pickups: [], props: [], callouts: [], signs: [], lamps: [] };
  const FACE = { N: [0, -1, Math.PI], S: [0, 1, 0], E: [1, 0, Math.PI / 2], W: [-1, 0, -Math.PI / 2] };
  for (const [text, x, z, face, c = accent || 0x00e5ff] of spec.signs || []) {
    const [fx, fz, rot] = FACE[face];
    if (g[z][x] !== '#' || g[z + fz]?.[x + fx] === '#') throw new Error(`${spec.name}: sign "${text}" at ${x},${z} needs a wall with open floor to the ${face}`);
    out.signs.push([text, c, cx(x) + fx * (CELL / 2 + 0.06), Math.min(height - 1.3, 3.6), cx(z) + fz * (CELL / 2 + 0.06), rot, Math.min(4.2, 0.9 + text.length * 0.42)]);
  }
  for (const [x, z, c = 0xffb070] of spec.lamps || []) {
    if (g[z]?.[x] !== '.') throw new Error(`${spec.name}: lamp at ${x},${z} is not on the floor`);
    out.lamps.push([cx(x) - CELL / 2 + 0.5, cx(z) - CELL / 2 + 0.5, c]); // tucked into the cell's corner
  }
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
  for (const [x0, z0, x1, z1] of spec.decks || []) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) reserved.add(x + ',' + z);
  for (const [x, z] of spec.stairs || []) reserved.add(x + ',' + z);
  out.reserved = reserved;
  out.interiors = (spec.interiors || []).map(([x0, z0, x1, z1, theme]) => ({ x0, z0, x1, z1, theme }));
  if (roofs) for (const [x0, z0, x1, z1] of [...(spec.interiors || []), ...(spec.roofs || [])]) { // a roof slab over each building and covered passage on open-air maps
    const w = (x1 - x0 + 1) * CELL, d = (z1 - z0 + 1) * CELL;
    boxes.push({ x: cx(x0) + (w - CELL) / 2, z: cx(z0) + (d - CELL) / 2, y: height - 0.3, w: w + 0.1, h: 0.3, d: d + 0.1, t: wall, p: color, roof: true });
  }
  out.callouts = out.callouts.concat(spec.callouts).map(([name, x, z]) => ({ name, x: cx(x), z: cx(z) }));
  if (!out.spawns.length) out.spawns = [...out.teamSpawns.a, ...out.teamSpawns.b];
  out.size = N * CELL;
  out.grid = g.map((r) => r.join(''));
  return out;
}

// ------------------------------------------------------------------ the layouts
const row = (xs, z, k) => xs.map((x) => [k, x, z]);
const CYAN = 0x00e5ff, PINK = 0xff2bd6, ORANGE = 0xff8a00, GREEN = 0x7cff4f, WARM = 0xffb070;
export const LAYOUTS = {
  forest: {
    name: 'Pinewatch',
    rooms: [
      // Ridge camp, logging yard and ranger station.
      [11,1,20,4],[7,3,10,4],[2,4,8,10],[19,4,23,5],[23,3,29,9],
      [14,5,15,6],[12,6,13,8],[12,8,19,12],[9,8,11,9],[19,7,20,9],[21,7,22,7],
      // A stream trail wraps the lodge. A raised lookout overlooks the fork.
      [3,11,4,12],[2,13,9,17],[9,14,12,15],[11,12,12,13],
      [14,13,18,18],[11,17,14,18],[12,19,17,22],[17,20,21,21],
      [26,10,28,11],[22,11,29,14],[22,15,24,20],[20,12,21,12],
      [25,18,28,19],[26,20,29,25],[21,24,25,25],
      // Two exits from the lodge and an offset climb out of camp.
      [7,18,8,21],[3,21,9,25],[8,26,12,27],[10,27,21,30],
      [14,23,15,26],[20,22,21,26],[18,25,19,26],
    ],
    solid: [[17,3,17,4],[6,4,6,5],[5,9,6,10],[25,5,26,5],[23,8,24,9],[15,10,16,12],
      [16,14,17,15],[14,18,14,19],[5,14,6,14],[23,13,25,13],[27,22,27,23],[6,22,6,23]],
    arches: [[9,8],[9,9],[7,18],[8,18],[20,12],[21,12],[26,18]],
    windows: [[10,13],[22,9],[10,23]],
    decks: [[17,16,18,17,1.25],[3,7,3,9,1.25],[28,3,29,4,1.25]],
    stairs: [[16,16,'E'],[4,8,'W'],[28,5,'N']],
    interiors: [[2,13,9,17,'lounge'],[26,20,29,25,'storage'],[19,4,22,5,'office']],
    roofs: [[22,15,24,17],[14,5,15,6],[12,6,13,7],[9,8,11,9]],
    signs: [['LODGE',5,18,'N',WARM],['RIDGE',16,5,'N',GREEN],['MILL',25,23,'E',WARM]],
    items: [
      ['A',5,7],['B',26,7],...row([12,14,16,18,19],2,'d'),...row([11,13,15,17,20],29,'a'),
      ['f',2,6],['f',29,8],['f',17,9],['f',8,16],['f',13,21],['f',4,24],['f',23,18],['f',28,24],
      ['C',7,7],['c',7,8],['h',3,5],['barrel',8,10],['v',24,6],['C',28,8],['c',28,7],
      ['c',12,4],['C',13,10],['c',18,11],['h',15,15],['C',16,21],['c',15,21],
      ['barrel',4,16],['bench',9,17],['C',8,23],['h',4,22],['C',27,13],['c',26,13],
      ['v',23,16],['barrel',29,21],['c',22,24],['h',18,28],['c',12,27],
      ['+',2,17],['+',29,12],['+',18,8],['=',8,25],['=',20,20],['=',4,9],['=',29,6],
    ],
    callouts: [['Lodge',6,16],['Switchback',7,22],['Lookout',17,17],['Mill',28,23],['Ridge',15,3],['Camp',16,29],['Fork',15,10],['Creek',23,15]],
  },
  coast: {
    name: 'Porto Azul',
    rooms: [
      // Terraced west plaza, customs house, seafront arcade.
      [10,1,19,3],[8,2,9,6],[2,6,8,12],[3,3,6,5],[12,4,13,6],
      [20,2,26,3],[24,4,25,6],[23,6,30,11],[17,5,21,10],[18,4,18,4],[22,9,22,10],
      [10,7,15,10],[16,8,16,9],[9,9,9,10],[12,11,13,14],
      [3,13,4,16],[2,16,6,22],[7,19,10,20],[9,15,14,18],[9,18,10,19],
      [14,13,20,16],[18,11,19,12],[16,17,17,21],[13,20,20,23],
      [21,14,24,15],[23,12,24,13],[25,14,26,17],[27,13,30,19],[29,12,30,12],
      [22,18,24,22],[25,19,26,19],[21,21,21,22],[23,23,27,26],[27,24,29,28],
      [5,23,6,25],[6,24,12,26],[11,27,22,30],[18,24,19,26],[22,26,24,27],
    ],
    solid: [[5,7,6,8],[7,11,8,12],[26,8,27,9],[28,11,28,11],[20,7,21,7],
      [13,9,14,9],[11,16,12,16],[13,17,13,18],[16,13,17,14],[18,16,19,16],[4,17,5,17],[4,18,4,19],
      [15,21,16,22],[28,16,29,16],[24,24,25,24],[10,24,10,24]],
    arches: [[3,14],[4,14],[16,8],[16,9],[19,12],[23,13],[24,13],[25,19],[12,26]],
    waterfront: true,
    windows: [[31,7],[31,8],[31,9],[31,10],[31,13],[31,14],[31,15],[31,16],[31,17],[31,18],[7,17],[15,11]],
    decks: [[2,9,2,11,1.25],[20,5,21,6,1.25],[28,18,30,19,1.25]],
    stairs: [[3,10,'W'],[19,6,'E'],[27,18,'E']],
    interiors: [[17,5,21,10,'conference'],[22,18,24,22,'restaurant'],[6,24,12,26,'market']],
    roofs: [[3,13,4,15],[12,11,13,13],[29,12,30,14],[21,14,22,15]],
    signs: [['PLAZA',5,13,'N',WARM],['PORTO',27,5,'S',CYAN],['CAFE',21,20,'E',WARM],['MERCADO',8,23,'S',ORANGE]],
    items: [
      ['A',5,10],['B',26,7],...row([11,12,14,16,18],2,'d'),...row([12,14,16,19,21],29,'a'),
      ['f',4,4],['f',29,9],['f',11,8],['f',3,20],['f',10,17],['f',19,22],['f',30,17],['f',28,26],
      ['c',7,9],['C',4,6],['planter',6,12],['h',24,9],['C',29,7],['c',29,8],['barrel',27,11],
      ['c',20,3],['C',11,9],['C',15,8],['planter',19,8],['v',14,15],['c',18,14],['bench',2,17],
      ['C',6,21],['c',5,21],['planter',10,15],['c',14,20],['h',19,21],['stall',7,25],
      ['C',25,15],['c',30,14],['barrel',24,20],['h',27,25],['c',15,27],['planter',22,28],
      ['+',2,22],['+',20,15],['+',28,28],['=',8,6],['=',30,10],['=',13,23],['=',23,18],
    ],
    callouts: [['Customs',19,7],['Market',9,25],['Promenade',29,17],['Cafe',23,21],['Steps',3,15],['Crossroads',16,15],['Courtyard',17,22],['Gate',16,28]],
  },
  // Sunset Split. Tram crossing, arcade and a raised platform.
  split: {
    name: 'split',
    rooms: [
      // The old straight cross street doglegs through the tram island.
      [3,15,4,19], [7,18,10,20], [10,19,13,20], [11,21,13,23],
      [18,17,21,21], [21,18,23,19], [20,14,21,17], [26,12,28,13],
      [3,10,5,11], [14,14,14,17], [12,24,15,25], [17,25,20,27],
      [9, 13, 11, 16],
      [12, 1, 19, 3], [10, 3, 11, 6], [9, 6, 9, 6], [2, 3, 8, 9], [9, 8, 9, 9], [10, 8, 11, 11], [12, 11, 12, 11],
      [13, 7, 18, 13], [15, 4, 16, 6], [20, 2, 21, 6], [22, 6, 22, 6], [23, 4, 29, 10],
      [22, 9, 22, 10], [20, 9, 21, 13], [19, 12, 19, 13], [13, 14, 13, 17], [17, 15, 19, 16], [17, 14, 17, 14], [19, 17, 19, 18],
      [13, 18, 18, 22], [7, 18, 8, 18], [5, 14, 7, 21], [2, 11, 7, 13], [2, 10, 3, 10], [2, 22, 8, 26], [8, 27, 9, 28],
      [10, 27, 21, 30], [15, 23, 16, 26], [19, 22, 22, 22], [23, 16, 26, 22], [27, 17, 29, 18], [28, 12, 29, 16], [28, 11, 29, 11],
      [24, 23, 25, 23], [23, 24, 29, 26], [22, 26, 22, 27],
    ],
    solid: [
      [14,12,14,12],
      [12,21,12,21], [19,27,19,27],
      [4,11,5,11], [13,14,13,14], [18,19,18,19],
      [11,19,11,19], [8,20,9,20], [21,19,21,20], [5,13,6,13], [6,19,6,19],
      [9,18,12,18], [19,20,20,22], [14,16,14,16], [4,16,4,17], [18,18,19,18], [28,13,28,14], [5,10,5,10], [6,8,6,9], [25,5,25,6], [15,24,15,24],
      [15, 9, 16, 11], [12, 28, 12, 28], [19, 28, 19, 28]],
    windows: [[12, 8]],
    arches: [
      [10,19], [10,20], [22,18], [22,19], [13,23], [16,25],
      [8, 14], [12, 16], [15, 4], [16, 4], [15, 23], [16, 23], [9, 8], [9, 9], [12, 11], [22, 9], [22, 10], [19, 12], [19, 13], [17, 14], [19, 17], [9, 6], [22, 6], [24, 23], [25, 23]],
    decks: [
      [11,22,12,23,1.25],
      [2, 3, 5, 4, 2.5], [17, 7, 18, 8, 1.25], [28, 4, 29, 6, 2.5]],
    stairs: [
      [13,22,'W'],
      [7, 3, 'W', 0, 1.25], [6, 3, 'W', 1.25, 2.5], [17, 9, 'N'], [29, 8, 'N', 0, 1.25], [29, 7, 'N', 1.25, 2.5]],
    roofs: [
      [20,14,21,17], [10,19,12,20],
      [10, 8, 11, 11], [20, 9, 21, 13], [17, 15, 19, 16], [13, 14, 13, 17], [19, 22, 22, 22], [7, 18, 8, 18]],
    interiors: [[9, 13, 11, 16, 'arcade'], [23, 16, 26, 22, 'storage'], [2, 22, 8, 26, 'restaurant']],
    signs: [
      ['TRAM',19,20,'N',WARM], ['PLATFORM',10,22,'E',CYAN],
      ['A SITE', 9, 7, 'W', CYAN], ['B SITE', 22, 7, 'E', PINK], ['MID', 15, 11, 'S'], ['GARAGE', 24, 15, 'S'], ['MAIL', 18, 14, 'N', GREEN],
      ['A MAIN', 4, 17, 'E', CYAN], ['B MAIN', 28, 14, 'E', PINK], ['CAFE', 3, 21, 'S', GREEN]],
    lamps: [[14, 22, WARM], [2, 13, WARM], [29, 24, WARM], [13, 7, WARM], [10, 30, WARM]],
    items: [
      ['car',20,17], ['vending',3,19], ['planter',12,25], ['h',20,26],
      ['A', 5, 7], ['B', 25, 7], ...row([13, 15, 16, 18], 2, 'd'), ['d', 14, 3], ...row([11, 13, 15, 17, 20], 28, 'a'),
      ['f', 7, 8], ['f', 27, 5], ['f', 15, 12], ['f', 3, 24], ['f', 25, 24], ['f', 14, 21], ['f', 24, 19], ['f', 6, 16],
      ['C', 7, 6], ['c', 6, 6], ['h', 4, 9], ['c', 3, 6], ['h', 3, 4], ['C', 24, 9], ['c', 25, 9], ['h', 26, 5], ['c', 27, 9], ['v', 28, 5],
      ['c', 13, 10], ['c', 17, 12], ['C', 15, 20], ['c', 16, 20], ['C', 6, 17], ['c', 5, 17], ['h', 5, 12],
      ['c', 4, 24], ['barrel', 7, 23], ['C', 24, 18], ['c', 25, 20], ['c', 29, 14], ['car', 27, 25, Math.PI / 2],
      ['+', 14, 8], ['+', 2, 26], ['+', 29, 26], ['=', 10, 10], ['=', 20, 12], ['=', 6, 20], ['=', 24, 21],
      ['planter', 21, 30], ['bench', 17, 19], ['stall', 18, 21, -Math.PI / 2], ['barrel', 7, 13], ['planter', 12, 1], ['planter', 19, 1],
      ['barrel', 23, 10], ['vending', 26, 16], ['bench', 2, 22], ['barrel', 29, 18], ['planter', 13, 13],
    ],
    callouts: [
      ['Tram Island',20,18], ['Platform',12,22],
      ['Arcade', 10, 14],
      ['Defender Spawn', 15, 2], ['Attacker Spawn', 15, 29], ['Mid Top', 14, 10], ['Vent', 13, 16], ['Mail', 18, 15], ['Mid Bottom', 15, 20],
      ['A Tower', 10, 10], ['B Tower', 20, 12], ['A Main', 6, 17], ['A Ramp', 4, 12], ['A Lobby', 5, 24], ['A Link', 10, 19],
      ['B Garage', 24, 19], ['B Main', 29, 14], ['B Lobby', 26, 25], ['B Link', 22, 19], ['A Back', 10, 5], ['B Back', 21, 4],
      ['A Balcony', 3, 3], ['B Balcony', 28, 5],
    ],
  },

  // Dune Bazaar. Two terraces link the souk to the outer roads.
  bazaar: {
    name: 'bazaar',
    rooms: [
      // A two-level caravan court connects the western road to the souk.
      [5,13,7,15], [6,14,11,18], [9,18,10,20], [11,17,14,18],
      [11,21,14,23], [8,22,10,23], [18,15,21,16], [19,12,21,15],
      [25,14,26,15], [24,10,25,13], [7,9,8,11], [17,22,20,24],
      [21, 13, 24, 15], [25, 13, 26, 13],
      [12, 1, 19, 3], [11, 3, 11, 5], [9, 5, 10, 5], [2, 3, 8, 8], [5, 9, 7, 12], [2, 12, 4, 22], [5, 21, 5, 22], [6, 19, 8, 26], [8, 27, 9, 28],
      [9, 7, 11, 8], [10, 9, 11, 11], [10, 12, 13, 13], [13, 6, 18, 10], [13, 4, 14, 5], [15, 11, 16, 12], [14, 13, 17, 22],
      [13, 23, 18, 25], [15, 26, 16, 26], [10, 27, 21, 30], [20, 2, 25, 3], [23, 4, 29, 11], [19, 8, 21, 9], [22, 8, 22, 9],
      [20, 6, 21, 7], [27, 12, 28, 17], [22, 17, 26, 22], [18, 19, 21, 20], [22, 23, 23, 23], [22, 24, 27, 27],
    ],
    solid: [
      [5,12,5,12], [20,19,20,19],
      [7,14,7,14], [7,23,7,23],
      [6,14,6,15], [8,20,8,21], [15,14,15,14],
      [8,16,9,16], [10,18,10,18], [12,17,12,17], [11,21,11,22], [19,15,19,15], [24,12,24,12], [7,9,7,10], [16,22,17,23], [26,5,26,5], [3,15,4,15],
      [15, 16, 16, 17], [12, 27, 12, 28], [19, 27, 19, 28]],
    windows: [[22, 6]],
    arches: [
      [5,13], [5,14], [13,18], [18,16], [25,12], [9,22],
      [26, 13], [22, 16], [13, 4], [14, 4], [15, 11], [16, 11], [15, 12], [16, 12], [5, 21], [5, 22], [22, 8], [22, 9], [22, 23], [23, 23], [15, 26], [16, 26]],
    decks: [
      [6,17,7,18,1.25], [19,23,20,24,1.25],
      [2, 3, 4, 5, 1.25], [28, 4, 29, 6, 2.5]],
    stairs: [
      [7,16,'S'], [18,24,'E'],
      [5, 3, 'W'], [29, 8, 'N', 0, 1.25], [29, 7, 'N', 1.25, 2.5]],
    roofs: [
      [5,13,7,14], [11,17,13,18], [19,12,20,14],
      [18, 19, 21, 20], [27, 12, 28, 17], [19, 6, 21, 9], [9, 7, 11, 13], [5, 21, 5, 22], [15, 11, 16, 12], [22, 23, 23, 23]],
    interiors: [[21, 13, 24, 15, 'market'], [22, 17, 26, 22, 'storage']],
    signs: [
      ['CARAVAN',8,16,'S',WARM], ['DYES',19,15,'N',CYAN],
      ['A SITE', 9, 6, 'W', CYAN], ['B SITE', 22, 7, 'E', PINK], ['LONG', 5, 17, 'W', CYAN], ['MID', 15, 17, 'S'], ['TUNNELS', 24, 23, 'S', PINK],
      ['SHORT', 12, 11, 'S', CYAN], ['BAZAAR', 14, 26, 'S'], ['TEA', 19, 7, 'W', GREEN]],
    lamps: [[6, 19, WARM], [13, 25, WARM], [29, 11, WARM], [18, 6, WARM], [2, 22, WARM]],
    items: [
      ['stall',10,14], ['planter',6,16], ['stall',20,13], ['barrel',18,22], ['bench',12,21],
      ['A', 6, 6], ['B', 26, 7], ...row([13, 15, 16, 18], 2, 'd'), ['d', 14, 3], ...row([11, 13, 15, 17, 20], 28, 'a'),
      ['f', 7, 4], ['f', 28, 9], ['f', 15, 8], ['f', 3, 19], ['f', 24, 20], ['f', 17, 15], ['f', 7, 24], ['f', 25, 26],
      ['C', 4, 7], ['c', 3, 7], ['c', 7, 3], ['h', 3, 5], ['C', 25, 9], ['c', 26, 9], ['c', 27, 4], ['h', 27, 10], ['stall', 24, 11, Math.PI], ['v', 28, 5],
      ['C', 2, 17], ['c', 2, 16], ['c', 4, 13], ['car', 7, 21, 0], ['h', 6, 10], ['barrel', 2, 13],
      ['c', 14, 18], ['c', 14, 21], ['stall', 17, 21, -Math.PI / 2], ['stall', 13, 24, Math.PI / 2], ['c', 14, 8], ['C', 17, 7],
      ['c', 23, 20], ['C', 25, 18], ['c', 28, 15], ['barrel', 26, 27], ['c', 24, 25],
      ['+', 15, 20], ['+', 6, 26], ['+', 27, 25], ['=', 11, 10], ['=', 20, 7], ['=', 14, 24], ['=', 27, 16],
      ['planter', 10, 30], ['planter', 21, 30], ['bench', 18, 10], ['stall', 8, 24, -Math.PI / 2], ['planter', 12, 1], ['planter', 19, 1],
      ['barrel', 17, 13], ['bench', 13, 13], ['barrel', 23, 4], ['planter', 22, 27], ['barrel', 8, 8],
    ],
    callouts: [
      ['Caravan Court',8,17], ['Dyers',20,14], ['Terrace',19,24],
      ['Spice Hall', 23, 14],
      ['Defender Spawn', 15, 2], ['Attacker Spawn', 15, 29], ['Long', 3, 17], ['Long Doors', 5, 21], ['Outside Long', 6, 23], ['A Ramp', 6, 10],
      ['Short', 10, 10], ['Mid', 15, 18], ['Mid Doors', 15, 11], ['Top Mid', 15, 24], ['Defender Mid', 15, 8], ['B Doors', 20, 9], ['Window', 20, 6],
      ['Upper Tunnels', 24, 19], ['Lower Tunnel', 19, 19], ['B Tunnel', 27, 14], ['Outside Tunnels', 25, 26], ['A Back', 10, 5], ['B Back', 23, 2],
      ['A Platform', 3, 4], ['B Balcony', 28, 5],
    ],
  },

  // Foundry. A transfer bridge spans the rolling line above a separate ground route.
  foundry: {
    name: 'foundry',
    rooms: [
      // A high transfer bridge crosses the rolling line. Ground routes go beneath it.
      [7,20,10,24], [10,21,12,22], [3,14,4,17], [7,10,8,13],
      [18,18,21,22], [20,20,24,21], [24,19,27,20], [23,10,24,14],
      [9,7,12,8], [12,8,15,8], [17,6,19,7], [20,8,22,9],
      [22, 17, 26, 19],
      [13, 1, 18, 3], [10, 2, 12, 3], [10, 4, 10, 5], [2, 4, 9, 10], [19, 2, 20, 3], [20, 4, 20, 6], [21, 6, 21, 6], [22, 4, 29, 10],
      [15, 4, 16, 10], [13, 10, 14, 11], [12, 12, 19, 18], [10, 10, 10, 10], [10, 11, 11, 13], [20, 12, 22, 12], [22, 11, 22, 11],
      [2, 11, 3, 11], [2, 12, 7, 13], [5, 14, 7, 21], [2, 22, 6, 27], [7, 26, 8, 27], [9, 27, 9, 28], [8, 16, 11, 17],
      [25, 11, 26, 11], [25, 12, 29, 12], [28, 13, 29, 22], [23, 21, 27, 26], [22, 27, 23, 28], [20, 14, 27, 15],
      [12, 20, 19, 25], [17, 19, 18, 19], [13, 26, 14, 26], [10, 27, 21, 30],
    ],
    solid: [
      [10,13,10,13],
      [13,22,14,22], [24,21,24,21],
      [10,23,10,23], [18,20,18,20],
      [7,16,7,17], [14,18,14,18], [21,20,21,20], [10,12,10,12], [8,10,8,10],
      [8,21,8,22], [20,19,20,20], [23,20,23,20], [11,7,11,7], [24,12,24,13], [4,17,4,17], [7,11,7,11], [17,7,18,7], [27,8,27,9], [15,24,16,25],
      [15, 16, 16, 17], [17, 13, 17, 15], [12, 27, 12, 28], [20, 27, 20, 28]],
    arches: [
      [10,22], [23,21], [12,8], [8,11], [23,11],
      [23, 16], [26, 20], [15, 4], [16, 4], [13, 11], [14, 11], [17, 19], [18, 19], [13, 26], [14, 26], [2, 11], [3, 11], [25, 11], [26, 11], [10, 10]],
    decks: [
      [12,21,18,21,2.6,true],
      [2, 4, 3, 6, 2.5], [28, 4, 29, 5, 1.25], [12, 13, 15, 13, 2.4, true]],
    stairs: [
      [10,21,'E',0,1.3], [11,21,'E',1.3,2.6], [20,21,'W',0,1.3], [19,21,'W',1.3,2.6],
      [5, 4, 'W', 0, 1.25], [4, 4, 'W', 1.25, 2.5], [27, 4, 'E'], [12, 15, 'N', 0, 1.2], [12, 14, 'N', 1.2, 2.4]],
    interiors: [[22, 17, 26, 19, 'server'], [2, 4, 9, 10, 'factory'], [22, 4, 29, 10, 'storage'], [12, 12, 19, 18, 'factory'], [23, 21, 27, 26, 'office'], [2, 22, 6, 27, 'storage'], [12, 20, 19, 25, 'storage']],
    signs: [
      ['ROLLING LINE',16,24,'N',ORANGE], ['PRESS',8,22,'S',CYAN],
      ['FURNACE A', 10, 6, 'W', ORANGE], ['DOCK B', 21, 7, 'E', CYAN], ['TURBINE', 15, 16, 'N', ORANGE], ['TRUCK BAY', 4, 28, 'N', GREEN], ['SUNROOM', 23, 20, 'S', GREEN],
      ['A MAIN', 4, 17, 'E', ORANGE], ['B MAIN', 27, 18, 'E', CYAN], ['YARD', 15, 19, 'S']],
    items: [
      ['barrel',7,22], ['h',20,22], ['c',10,7], ['C',23,13],
      ['A', 5, 7], ['B', 25, 7], ...row([14, 15, 16, 17], 2, 'd'), ['d', 15, 3], ...row([11, 13, 15, 17, 19], 28, 'a'),
      ['f', 6, 6], ['f', 28, 7], ['f', 16, 14], ['f', 6, 20], ['f', 28, 17], ['f', 14, 23], ['f', 4, 24], ['f', 25, 25],
      ['C', 7, 8], ['c', 6, 8], ['c', 8, 5], ['h', 4, 9], ['v', 3, 6], ['C', 24, 8], ['c', 25, 9], ['c', 27, 6], ['h', 25, 5], ['C', 28, 9],
      ['C', 15, 8], ['c', 16, 6], ['c', 14, 14], ['c', 18, 16], ['c', 16, 12], ['h', 13, 17],
      ['C', 6, 18], ['c', 5, 15], ['c', 6, 12], ['C', 3, 25], ['c', 4, 25], ['barrel', 5, 23],
      ['c', 29, 18], ['C', 29, 20], ['c', 25, 23], ['c', 24, 15], ['C', 15, 22], ['c', 16, 22], ['c', 13, 24], ['barrel', 18, 23],
      ['+', 14, 15], ['+', 2, 26], ['+', 26, 22], ['=', 9, 16], ['=', 22, 14], ['=', 16, 9], ['=', 12, 22],
      ['barrel', 2, 13], ['barrel', 29, 12], ['vending', 26, 26, Math.PI], ['barrel', 19, 12], ['barrel', 19, 18], ['bench', 27, 24], ['barrel', 9, 10],
      ['barrel', 12, 20], ['barrel', 22, 10], ['planter', 10, 30], ['planter', 21, 30],
    ],
    callouts: [
      ['Transfer',16,21], ['Press',9,23],
      ['Relay', 24, 18],
      ['Defender Spawn', 15, 2], ['Attacker Spawn', 15, 29], ['Furnace', 5, 7], ['Dock', 25, 7], ['Turbine Hall', 15, 14], ['Garage', 15, 8],
      ['Squeaky', 10, 11], ['Vent', 21, 12], ['A Main', 6, 17], ['A Door', 4, 12], ['Truck Bay', 4, 25], ['A Cross', 9, 16],
      ['B Main', 28, 17], ['B Halls', 28, 12], ['Sunroom', 25, 23], ['B Cross', 23, 14], ['Lower Yard', 15, 22], ['Highway', 11, 3], ['B Back', 20, 4],
      ['Catwalk', 14, 13], ['A Ledge', 3, 5],
    ],
  },

  // Facility. Gallery and garden wrap around a central planetarium.
  facility: {
    name: 'facility',
    rooms: [
      // The gallery loops around a planted atrium. East and west have offset doors.
      [10,15,13,17], [11,17,12,19], [18,12,21,14], [21,13,24,14],
      [18,18,20,21], [19,19,21,20], [7,21,9,23], [21,24,24,26],
      [19,25,21,26], [6,11,7,13], [26,11,27,13], [15,16,17,19],
      [7, 23, 10, 25], [11, 23, 12, 23],
      [13, 1, 18, 3], [9, 2, 12, 3], [9, 4, 10, 4], [3, 5, 11, 11], [19, 2, 22, 3], [21, 4, 22, 4], [20, 5, 28, 11],
      [13, 6, 18, 10], [15, 4, 16, 5], [12, 10, 12, 10], [19, 6, 19, 6], [15, 11, 16, 11], [13, 12, 18, 17],
      [3, 13, 10, 14], [9, 12, 10, 12], [11, 13, 12, 13], [21, 15, 28, 16], [19, 16, 20, 16], [24, 12, 25, 14],
      [3, 16, 10, 21], [4, 15, 5, 15], [13, 19, 18, 23], [13, 18, 14, 18], [21, 18, 28, 23], [23, 17, 23, 17],
      [11, 19, 12, 19], [19, 23, 20, 23], [4, 28, 9, 29], [4, 23, 5, 27], [4, 22, 5, 22],
      [12, 25, 19, 26], [15, 27, 16, 27], [17, 24, 18, 24], [22, 28, 27, 29], [26, 25, 27, 27], [26, 24, 27, 24], [10, 28, 21, 30],
    ],
    solid: [
      [16,19,16,20],
      [18,15,18,15], [21,15,21,15],
      [9,16,9,16], [8,20,8,20],
      [10,18,10,18], [14,20,14,20], [19,21,20,21], [10,23,10,23], [24,16,24,16],
      [11,16,11,17], [20,13,20,14], [18,19,19,19], [22,24,23,25], [7,22,7,22], [6,12,6,12], [25,13,25,14], [15,17,16,18], [16,12,16,12], [6,7,6,7], [23,6,23,7], [17,22,17,23],
      [15, 14, 16, 15], [15, 7, 16, 9], [12, 28, 12, 29], [19, 28, 19, 29]],
    windows: [[12, 8], [19, 8], [8, 15], [14, 24]],
    arches: [
      [7,12], [27,12], [12,16], [21,14], [19,20], [8,22], [20,25],
      [6, 23], [12, 23], [15, 4], [16, 4], [12, 10], [19, 6], [15, 11], [16, 11], [9, 12], [10, 12], [4, 15], [5, 15], [13, 18], [14, 18], [23, 17], [4, 22], [5, 22],
      [17, 24], [18, 24], [26, 24], [27, 24], [15, 27], [16, 27], [11, 13], [12, 13], [19, 16], [20, 16], [11, 19], [12, 19], [19, 23], [20, 23]],
    decks: [[3, 5, 5, 6, 1.25], [26, 5, 28, 6, 1.25], [21, 18, 22, 19, 2.5]],
    stairs: [[6, 5, 'W'], [25, 5, 'E'], [22, 21, 'N', 0, 1.25], [22, 20, 'N', 1.25, 2.5]],
    interiors: [
      [19,25,21,26,'lounge'], [21,13,23,14,'lab'],
      [7, 23, 10, 25, 'classroom'], [3, 5, 11, 11, 'server'], [20, 5, 28, 11, 'lab'], [13, 6, 18, 10, 'conference'], [13, 12, 18, 17, 'lounge'], [3, 16, 10, 21, 'library'],
      [13, 19, 18, 23, 'restaurant'], [21, 18, 28, 23, 'factory'], [12, 25, 19, 26, 'office']],
    signs: [
      ['GALLERY',20,14,'E',WARM], ['ORBIT',23,25,'S',CYAN],
      ['SERVERS A', 12, 6, 'W', CYAN], ['LABS B', 19, 10, 'E', PINK], ['CONTROL', 15, 9, 'S'], ['ARCHIVE', 6, 15, 'S', GREEN], ['CAFE', 15, 18, 'S', ORANGE],
      ['WORKSHOP', 25, 17, 'S', ORANGE], ['RECEPTION', 14, 27, 'N'], ['ATRIUM', 15, 14, 'N', GREEN]],
    items: [
      ['planter',12,17], ['planter',18,14], ['bench',22,26], ['planter',21,13],
      ['A', 7, 8], ['B', 24, 8], ...row([14, 15, 16, 17], 2, 'd'), ['d', 15, 3], ...row([11, 13, 15, 17, 20], 29, 'a'),
      ['f', 4, 10], ['f', 27, 8], ['f', 14, 9], ['f', 4, 14], ['f', 27, 16], ['f', 15, 22], ['f', 5, 19], ['f', 26, 21],
      ['C', 9, 7], ['c', 5, 10], ['h', 7, 10], ['h', 4, 6], ['C', 22, 9], ['h', 24, 10], ['c', 27, 10], ['h', 27, 6],
      ['c', 17, 10], ['c', 13, 6], ['c', 13, 16], ['planter', 18, 12], ['vending', 13, 12, Math.PI / 2], ['C', 7, 14], ['C', 23, 15],
      ['C', 7, 18], ['c', 8, 18], ['c', 15, 21], ['h', 16, 21], ['C', 24, 20], ['c', 25, 20], ['c', 24, 22], ['v', 22, 19],
      ['bench', 13, 26], ['c', 7, 29], ['c', 24, 28],
      ['+', 15, 13], ['+', 9, 20], ['+', 25, 19], ['=', 10, 6], ['=', 21, 10], ['=', 13, 20], ['=', 9, 13],
      ['planter', 10, 30], ['planter', 21, 30], ['planter', 18, 17], ['planter', 12, 26], ['vending', 28, 15, -Math.PI / 2], ['bench', 5, 25],
      ['planter', 13, 1], ['planter', 18, 1], ['barrel', 26, 29], ['planter', 3, 13],
    ],
    callouts: [
      ['Gallery',22,14], ['Winter Garden',19,20], ['Orbit',23,26],
      ['Studio', 8, 24],
      ['Defender Spawn', 15, 2], ['Attacker Spawn', 15, 29], ['Server Room', 7, 8], ['Labs', 24, 8], ['Control Room', 17, 8], ['Atrium', 15, 13],
      ['West Hall', 6, 13], ['East Hall', 25, 15], ['Archive', 6, 18], ['Break Room', 15, 21], ['Workshop', 24, 21], ['Reception', 15, 25],
      ['West Entry', 4, 25], ['East Entry', 26, 26], ['Lab Hall', 24, 13], ['A Back', 9, 3], ['B Back', 22, 3], ['Workshop Balcony', 21, 19],
    ],
  },
  sakura: {
    name:'sakura',
    rooms:[
      // Gatehouse and two back passages.
      [11,1,20,4],[7,3,10,3],[7,4,8,5],[21,2,24,3],[23,4,24,6],
      [2,5,9,11],[22,6,29,12],[14,5,15,8],
      // Bell court and lantern court connect through a staggered shrine.
      [12,8,18,12],[10,9,11,10],[18,10,21,11],[20,8,22,9],
      [16,13,17,15],[12,15,19,19],[12,13,13,14],
      // Teahouse, west garden and veranda.
      [3,12,4,14],[1,14,7,18],[6,19,7,23],[3,22,8,26],
      [8,16,10,17],[10,17,12,18],[9,24,11,25],[10,26,11,28],
      // Paper shop, covered east lane and entry plaza.
      [26,13,28,14],[23,14,28,17],[22,17,24,22],[20,16,22,17],
      [25,21,29,25],[22,24,24,25],[20,24,21,28],
      [14,20,15,22],[12,22,17,25],[16,26,17,28],[10,28,21,30],
    ],
    solid:[[15,3,16,3],[18,10,18,10],[12,9,12,9],[19,17,19,17],[7,16,7,16],[6,7,6,8],[3,10,3,10],[26,9,27,9],
      [14,10,15,11],[16,16,16,17],[13,18,13,18],[4,16,4,17],
      [6,23,6,24],[25,15,25,16],[23,19,23,19],[27,22,27,23],
      [15,23,15,24],[13,28,13,28],[18,29,18,29]],
    arches:[[7,4],[8,4],[14,6],[15,6],[23,5],[24,5],[10,9],[10,10],
      [3,13],[4,13],[9,16],[9,17],[20,16],[20,17],[6,20],[7,20],[26,13],[27,13],[16,26],[17,26]],
    decks:[[1,15,2,17,1.25],[28,6,29,8,2.5],[18,18,19,19,1.25]],
    stairs:[[3,17,'W'],[26,6,'E'],[27,6,'E',1.25,2.5],[18,17,'S']],
    interiors:[[3,22,8,26,'restaurant'],[23,14,28,17,'market'],[12,8,18,12,'library']],
    roofs:[[6,19,7,21],[8,16,10,17],[20,8,21,11],[22,17,24,20],[12,2,19,3]],
    signs:[['BELL',1,7,'E',WARM],['LANTERN',30,10,'W',PINK],['TEA',4,21,'S',WARM],
      ['SHRINE',15,14,'S',WARM],['PAPER',28,18,'N',PINK],['GARDEN',15,24,'S',GREEN]],
    items:[
      ['A',5,9],['B',25,8], ...row([12,14,15,17,19],2,'d'), ...row([11,13,15,17,20],29,'a'),
      ['f',3,6],['f',28,11],['f',17,9],['f',3,15],['f',13,17],['f',24,16],['f',7,25],['f',28,24],
      ['C',8,10],['h',4,7],['planter',2,11],['c',23,10],['v',28,10],['C',24,11],
      ['bench',17,12],['c',12,11],['planter',14,16],['h',17,18],['bench',5,15],
      ['v',7,17],['c',3,23],['planter',8,26],['C',12,23],['c',17,24],
      ['stall',27,15],['bench',22,21],['c',26,23],['planter',29,25],
      ['planter',10,30],['planter',21,30],['+',5,18],['+',18,16],['+',25,22],['=',13,9],['=',14,25],
    ],
    callouts:[['Bell Court',5,7],['Shrine',16,10],['Lanterns',27,11],['Veranda',2,16],
      ['Tea House',5,24],['Paper Shop',26,16],['East Walk',23,21],['Garden',15,17],
      ['Gatehouse',15,2],['South Gate',15,29],['Orchard',14,23],['Steps',18,18]],
  },
  frost: {
    name:'frost',
    rooms:[
      // Observatory spine, dish to the west and an east freight terminal.
      [11,1,19,3],[8,2,10,5],[3,4,8,10],[2,7,5,12],
      [20,2,23,3],[22,4,23,7],[21,7,29,12],[26,5,29,6],
      [16,4,17,7],[12,6,16,10],[9,7,11,8],[17,9,21,10],
      // Split-level crossing. Service road continues below the bridge.
      [13,11,14,14],[10,14,21,18],[19,11,20,13],[7,15,9,16],[22,16,24,17],
      [2,13,3,15],[2,15,7,19],[5,20,6,24],[3,24,11,26],
      [26,13,27,15],[24,15,29,20],[27,21,28,23],[22,23,28,26],
      // Cargo apron and an offset route from base camp to the lower road.
      [14,19,16,21],[11,21,19,23],[17,24,19,27],[9,27,10,29],
      [21,26,22,29],[10,28,21,30],[11,24,12,24],[20,22,23,23],
    ],
    solid:[[13,2,13,2],[20,11,20,12],[18,10,18,10],[7,16,7,16],[23,16,23,16],[6,6,6,7],[4,10,4,11],[14,8,15,8],[24,9,25,10],[28,8,28,8],
      [11,14,12,15],[17,14,18,14],[14,17,15,17],[19,17,19,18],
      [4,16,4,17],[26,17,27,18],[6,25,7,25],[15,22,15,23],
      [24,24,24,25],[12,28,12,28],[17,28,17,28]],
    arches:[[9,7],[9,8],[16,4],[17,4],[22,5],[23,5],[13,12],[14,12],[26,13],[27,13],
      [5,21],[6,21],[27,21],[28,21],[18,25],[19,25],[21,22],[21,23],[9,27],[10,27]],
    decks:[[11,16,19,16,2.6,true],[2,8,3,9,1.25],[27,5,29,6,1.25]],
    stairs:[[9,16,'E',0,1.3],[10,16,'E',1.3,2.6],[21,16,'W',0,1.3],[20,16,'W',1.3,2.6],
      [2,10,'N'],[28,7,'N']],
    interiors:[[12,6,16,10,'server'],[24,15,29,20,'storage'],[3,24,8,26,'lounge'],[22,23,28,26,'factory']],
    roofs:[[5,20,6,23],[19,11,20,13],[8,2,10,5],[18,24,19,26],[26,13,27,14]],
    signs:[['RADAR',2,6,'E',CYAN],['FREIGHT',30,10,'W',ORANGE],['UPLINK',14,8,'S',CYAN],
      ['DEPOT',28,14,'S',ORANGE],['BASE',13,27,'S',WARM],['RIDGE',5,14,'S',CYAN]],
    items:[
      ['A',5,8],['B',26,9],...row([11,12,14,16,18],2,'d'),...row([11,13,15,17,19],29,'a'),
      ['f',4,5],['f',28,11],['f',13,7],['f',3,18],['f',18,15],['f',25,19],['f',7,26],['f',26,24],
      ['c',7,9],['h',4,6],['barrel',3,12],['C',22,9],['v',28,10],['c',25,12],
      ['c',10,7],['c',15,10],['h',16,15],['v',12,17],['C',17,18],
      ['C',6,17],['c',3,16],['bench',4,25],['barrel',8,24],['h',12,22],
      ['c',17,21],['C',23,25],['c',27,24],['C',25,17],['barrel',29,19],
      ['+',7,18],['+',18,17],['+',26,20],['=',12,9],['=',13,23],['=',22,11],
    ],
    callouts:[['Dish',5,7],['Freight',26,11],['Uplink',13,9],['Bridge',15,16],['Ridge',5,18],
      ['Depot',28,16],['Lodge',5,25],['Apron',14,22],['Workshop',26,25],['Base Camp',15,29],['Pass',15,2]],
  },
};
