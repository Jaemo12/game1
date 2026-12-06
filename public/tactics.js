// Demolition team tactics for bots. Everything here is worked out once per map from the bot navigation grid:
// where attackers come into each site from (entrances), where they gather before going in together (staging),
// and where defenders stand to hold a site (holds, each facing an entrance). Spots for after a plant and for a
// retake are picked when they are needed.
import { lineFree } from './nav.js';

const clampI = (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);
const cell = (nav, x, z) => [clampI(Math.floor(x + nav.half), nav.N), clampI(Math.floor(z + nav.half), nav.N)];
const isFree = (nav, gx, gz) => gx >= 0 && gz >= 0 && gx < nav.N && gz < nav.N && !nav.blocked[gz * nav.N + gx];
const centre = (nav, gx, gz) => ({ x: gx - nav.half + 0.5, z: gz - nav.half + 0.5 });

// Closest walkable cell to a point.
export function nearestFree(nav, x, z) {
  const [gx, gz] = cell(nav, x, z);
  if (isFree(nav, gx, gz)) return centre(nav, gx, gz);
  for (let r = 1; r < 8; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      if (isFree(nav, gx + dx, gz + dz)) return centre(nav, gx + dx, gz + dz);
    }
  }
  return { x, z };
}

// Walking distance (in cells) from one point to every cell. -1 = unreachable.
export function bfs(nav, x, z) {
  const { N } = nav;
  const d = new Int32Array(N * N).fill(-1);
  const s = nearestFree(nav, x, z);
  const [sx, sz] = cell(nav, s.x, s.z);
  const q = new Int32Array(N * N);
  let head = 0, tail = 0;
  d[sz * N + sx] = 0; q[tail++] = sz * N + sx;
  while (head < tail) {
    const i = q[head++], gx = i % N, gz = (i / N) | 0;
    for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = gx + ox, nz = gz + oz;
      if (!isFree(nav, nx, nz)) continue;
      const j = nz * N + nx;
      if (d[j] >= 0) continue;
      d[j] = d[i] + 1; q[tail++] = j;
    }
  }
  return d;
}
const distAt = (nav, d, x, z) => { const [gx, gz] = cell(nav, x, z); return d[gz * nav.N + gx]; };
const centroid = (pts) => ({ x: pts.reduce((t, p) => t + p[0], 0) / pts.length, z: pts.reduce((t, p) => t + p[2], 0) / pts.length });

export function analyzeSites(nav, map) {
  const atk = centroid(map.teamSpawns.a), def = centroid(map.teamSpawns.b);
  const dA = bfs(nav, atk.x, atk.z), dD = bfs(nav, def.x, def.z);
  const { N } = nav;
  const sites = map.sites.map((site) => {
    const dS = bfs(nav, site.x, site.z);
    const sA = Math.max(1, distAt(nav, dA, site.x, site.z));
    // Entrances: walkable cells on a ring around the site that attackers reach before the site itself.
    const bins = Array.from({ length: 16 }, () => ({ n: 0, best: null, bestD: Infinity }));
    const rIn = site.r + 4, rOut = site.r + 8;
    for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
      const i = gz * N + gx;
      if (dA[i] < 0 || dS[i] < 0) continue;
      const p = centre(nav, gx, gz), dx = p.x - site.x, dz = p.z - site.z, r = Math.hypot(dx, dz);
      if (r < rIn || r > rOut || dA[i] >= sA - 2 || dS[i] > r * 1.6) continue;
      const b = bins[Math.floor(((Math.atan2(dz, dx) + Math.PI) / (Math.PI * 2)) * 16) % 16];
      b.n++;
      if (dA[i] < b.bestD) { b.bestD = dA[i]; b.best = p; }
    }
    // merge neighbouring bins into entrances
    const entrances = [];
    for (let k = 0; k < 16; k++) {
      const b = bins[k];
      if (!b.n) continue;
      const prev = entrances[entrances.length - 1];
      if (prev && prev.lastBin === k - 1) { prev.n += b.n; if (b.bestD < prev.bestD) { prev.bestD = b.bestD; prev.x = b.best.x; prev.z = b.best.z; } prev.lastBin = k; }
      else entrances.push({ n: b.n, bestD: b.bestD, x: b.best.x, z: b.best.z, lastBin: k });
    }
    if (entrances.length > 1 && entrances[0].lastBin === 0 && entrances[entrances.length - 1].lastBin === 15) { // wrap around
      const last = entrances.pop();
      entrances[0].n += last.n;
    }
    entrances.sort((a, b) => b.n - a.n);
    const ents = entrances.slice(0, 3).map((e) => ({ x: e.x, z: e.z }));
    if (!ents.length) ents.push({ x: atk.x, z: atk.z });

    // Staging: about 16 m before the site on the attackers' best way in.
    let staging = null, bestScore = Infinity;
    for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
      const i = gz * N + gx;
      if (dA[i] < 0 || dS[i] < 13 || dS[i] > 20 || dA[i] >= sA) continue;
      const detour = dA[i] + dS[i] - sA;
      if (detour > 6) continue;
      const score = Math.abs(dS[i] - 16) + detour * 0.7;
      if (score < bestScore) { bestScore = score; staging = centre(nav, gx, gz); }
    }
    staging = staging || nearestFree(nav, (site.x + atk.x) / 2, (site.z + atk.z) / 2);

    // Holds: inside the site, on the far side from an entrance, looking at it.
    const holds = ents.slice(0, 2).map((e) => {
      const dx = site.x - e.x, dz = site.z - e.z, l = Math.hypot(dx, dz) || 1;
      const p = nearestFree(nav, site.x + (dx / l) * 3.5, site.z + (dz / l) * 3.5);
      return { x: p.x, z: p.z, face: { x: e.x, z: e.z } };
    });
    return { name: site.name, x: site.x, z: site.z, r: site.r, entrances: ents, staging, holds, dS };
  });
  // A spot between the sites, a little towards the attackers, for a defender who rotates.
  const mid = nearestFree(nav, (sites[0].x + sites[sites.length - 1].x) / 2 + (atk.x - def.x) * 0.15, (sites[0].z + sites[sites.length - 1].z) / 2 + (atk.z - def.z) * 0.15);
  return { sites, mid, dA, dD, atk, def };
}

// Spots on a ring around (cx, cz) that can see it, spread at least `gap` apart, closest to `prefer` first.
export function spotsAround(nav, cx, cz, rMin, rMax, prefer, n = 3, gap = 4) {
  const out = [];
  const cand = [];
  for (let a = 0; a < 24; a++) for (const r of [rMin, (rMin + rMax) / 2, rMax]) {
    const ang = (a / 24) * Math.PI * 2;
    const p = nearestFree(nav, cx + Math.cos(ang) * r, cz + Math.sin(ang) * r);
    const d = Math.hypot(p.x - cx, p.z - cz);
    if (d < rMin - 1 || d > rMax + 1 || !lineFree(nav, p.x, p.z, cx, cz)) continue;
    cand.push({ x: p.x, z: p.z, s: prefer ? Math.hypot(p.x - prefer.x, p.z - prefer.z) : Math.random() });
  }
  cand.sort((a, b) => a.s - b.s);
  for (const c of cand) {
    if (out.every((o) => Math.hypot(o.x - c.x, o.z - c.z) >= gap)) out.push({ x: c.x, z: c.z });
    if (out.length >= n) break;
  }
  if (!out.length) out.push(nearestFree(nav, cx + rMin, cz));
  return out;
}
