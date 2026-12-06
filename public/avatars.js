// Neon Arena operators. Stylized-realistic soldiers built from rounded shapes: proper human proportions (about 1.78 m),
// a plate carrier and gear, two-bone IK legs and arms, a real walk / run / crouch cycle, and a held weapon that matches
// what the player carries. The glowing trims and shoulder patch use the team / avatar color.
//
// To add an avatar: add an entry to AVATARS and a look in LOOKS (and, for a new head type, a case in buildHead).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const AVATARS = [
  { id: 'kaze', name: 'Kaze', color: 0x00e5ff, tag: 'Silent blade. Quiet steps.' },
  { id: 'mango', name: 'Bulwark', color: 0xffb020, tag: 'Heavy armor. Walks through fire.' },
  { id: 'glitch', name: 'Cipher', color: 0x7cff4f, tag: 'Hacker. Sees more than you think.' },
  { id: 'nyx', name: 'Nyx', color: 0xff2bd6, tag: 'Infiltrator. Nine lives.' },
  { id: 'gull', name: 'Warden', color: 0xb08cff, tag: 'Riot-trained. Keeps the peace.' },
  { id: 'oni', name: 'Oni', color: 0xff3b5c, tag: 'Demon-masked samurai.' },
  { id: 'fox', name: 'Ember', color: 0x4dffd2, tag: 'Fast hands, faster feet.' },
];
export const avatarById = (id) => AVATARS.find((a) => a.id === id) || AVATARS[0];

const UP = new THREE.Vector3(0, 1, 0);
const hdr = (c, k) => new THREE.Color(c).multiplyScalar(k);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ looks
const LOOKS = {
  kaze:   { head: 'ninja',   skin: 0xf0cdb4, suit: 0x1c202c, vest: 0x2a3042, pants: 0x1a1d28, boots: 0x121318, gloves: 0x121318, hair: 0xdfe4f0, cloth: 0xd8263a, bulk: 1.0 },
  mango:  { head: 'helmet',  skin: 0xd9a47a, suit: 0x3b3f2c, vest: 0x56593f, pants: 0x34382a, boots: 0x1a1a14, gloves: 0x23231a, cloth: 0xffb020, bulk: 1.16, pads: true },
  glitch: { head: 'visor',   skin: 0xdadee6, suit: 0xc9ced8, vest: 0x39404f, pants: 0x2c313d, boots: 0x15171c, gloves: 0x23262d, cloth: 0x7cff4f, bulk: 1.0, pack: true },
  nyx:    { head: 'hood',    skin: 0xf0c8b8, suit: 0x2b1f45, vest: 0x1d1530, pants: 0x161222, boots: 0x100d18, gloves: 0x100d18, cloth: 0xff2bd6, bulk: 0.96 },
  gull:   { head: 'riot',    skin: 0xe2b896, suit: 0x1d2a44, vest: 0x26385e, pants: 0x18233a, boots: 0x0e121c, gloves: 0x0e121c, cloth: 0xb08cff, bulk: 1.08, pads: true },
  oni:    { head: 'oni',     skin: 0xc2282f, suit: 0x15151c, vest: 0x2a1a22, pants: 0x14141a, boots: 0x0c0c10, gloves: 0x0c0c10, hair: 0xf2f2f6, cloth: 0xc02030, bulk: 1.04, pads: true },
  fox:    { head: 'goggles', skin: 0xf0c4a8, suit: 0x1f6f78, vest: 0x2f3a46, pants: 0x262d38, boots: 0x14161a, gloves: 0x14161a, hair: 0xd9621e, cloth: 0xf6c23a, bulk: 0.94 },
};

// ------------------------------------------------------------------ materials
const OUTLINE = 0.006;
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x07040d, side: THREE.BackSide });
outlineMat.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${OUTLINE.toFixed(4)};`);
};
outlineMat.customProgramCacheKey = () => 'outline-push-v2';

// Per-character materials: lit fabric / armor + a rim light in the accent color + a white hit flash.
function materialKit(accent) {
  const uFlash = { value: 0 };
  const uRim = { value: hdr(accent, 0.55) };
  const cache = new Map();
  const mat = (color, { rough = 0.8, metal = 0.05 } = {}) => {
    const key = color + ':' + rough + ':' + metal;
    if (cache.has(key)) return cache.get(key);
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uFlash = uFlash;
      sh.uniforms.uRim = uRim;
      sh.fragmentShader = 'uniform float uFlash;\nuniform vec3 uRim;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += uRim * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) + vec3(uFlash);`);
    };
    m.customProgramCacheKey = () => 'op-rim-v1';
    cache.set(key, m);
    return m;
  };
  const glow = (color, k = 2.5) => new THREE.MeshBasicMaterial({ color: hdr(color, k) });
  return { mat, glow, uFlash };
}

// ------------------------------------------------------------------ geometry helpers
const geoCache = new Map();
const cached = (key, make) => { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); };
const rbox = (w, h, d, r = 0.012) => cached(`rb${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)));
const sph = (r, ws = 10, hs = 7) => cached(`sp${r},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs));
const cyl = (rt, rb, h, s = 10) => cached(`cy${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
const cone = (r, h, s = 8) => cached(`co${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));

// Add a mesh. opts: pos, rot, scale, outline (default false), shadow.
function put(parent, g, material, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], outline = false, shadow = false } = {}) {
  const m = new THREE.Mesh(g, material);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.scale.set(...scale);
  m.castShadow = shadow;
  if (outline) m.add(new THREE.Mesh(g, outlineMat));
  parent.add(m);
  return m;
}
function aim(mesh, dir) { mesh.quaternion.setFromUnitVectors(UP, new THREE.Vector3(...dir).normalize()); return mesh; }

// ------------------------------------------------------------------ weapons held by the operators
// Gun space: forward is -Z, the origin is the pistol grip. grip = where the shooting hand goes, fore = the support hand.
function buildGun(id, color, kit) {
  const { mat, glow } = kit;
  const g = new THREE.Group();
  const dark = mat(0x23262e, { rough: 0.5, metal: 0.6 }), poly = mat(0x31343c, { rough: 0.7, metal: 0.1 }), steel = mat(0x8a8f99, { rough: 0.35, metal: 0.9 }), wood = mat(0x6b4a2b, { rough: 0.7 });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => put(g, geo, m, { pos: [x, y, z], rot: [rx, ry, rz], shadow: false });
  const tube = (r, len, x, y, z, m = dark) => add(cyl(r, r, len, 8), m, x, y, z, Math.PI / 2);
  const strip = glow(color, 2.2);
  let grip = [0, -0.07, 0.07], fore = [0, -0.03, -0.34], hands = 2, muzzle = -0.7;
  if (id === 'rifle') {
    add(rbox(0.046, 0.07, 0.3), dark, 0, 0.025, -0.07); add(rbox(0.052, 0.056, 0.26), poly, 0, 0.015, -0.36);
    tube(0.009, 0.22, 0, 0.02, -0.6, steel); add(rbox(0.04, 0.08, 0.2), poly, 0, 0.0, 0.22);
    add(rbox(0.032, 0.15, 0.045), poly, 0, -0.11, -0.04, 0.15); add(rbox(0.032, 0.1, 0.04), poly, 0, -0.07, 0.075, -0.3);
    add(rbox(0.03, 0.022, 0.12), dark, 0, 0.075, -0.1); add(rbox(0.005, 0.012, 0.22), strip.clone(), 0.027, 0.02, -0.36);
  } else if (id === 'smg') {
    add(rbox(0.046, 0.065, 0.26), dark, 0, 0.02, -0.06); add(rbox(0.05, 0.05, 0.16), poly, 0, 0.015, -0.28);
    tube(0.019, 0.2, 0, 0.018, -0.46, dark); add(rbox(0.03, 0.17, 0.04), poly, 0, -0.12, -0.05);
    add(rbox(0.03, 0.1, 0.04), poly, 0, -0.07, 0.07, -0.3); add(rbox(0.028, 0.09, 0.034), poly, 0, -0.06, -0.26);
    add(rbox(0.025, 0.025, 0.14), dark, 0, 0.0, 0.2); add(rbox(0.005, 0.012, 0.16), strip.clone(), 0.026, 0.02, -0.28);
    grip = [0, -0.07, 0.07]; fore = [0, -0.1, -0.26]; muzzle = -0.56;
  } else if (id === 'burst') {
    add(rbox(0.048, 0.075, 0.32), dark, 0, 0.025, -0.07); add(rbox(0.054, 0.06, 0.24), poly, 0, 0.015, -0.34);
    for (const [x, y] of [[0, 0.03], [-0.016, 0.005], [0.016, 0.005]]) tube(0.007, 0.22, x, y, -0.56, steel);
    add(rbox(0.04, 0.08, 0.18), poly, 0, 0.0, 0.22); add(rbox(0.032, 0.12, 0.045), poly, 0, -0.09, -0.04, 0.18);
    add(rbox(0.032, 0.1, 0.04), poly, 0, -0.07, 0.075, -0.3); add(rbox(0.005, 0.012, 0.2), strip.clone(), 0.028, 0.02, -0.34);
    fore = [0, -0.02, -0.34]; muzzle = -0.68;
  } else if (id === 'shotgun') {
    add(rbox(0.05, 0.075, 0.28), dark, 0, 0.02, -0.05); tube(0.02, 0.6, 0, 0.03, -0.44, steel); tube(0.017, 0.46, 0, -0.01, -0.38, dark);
    add(rbox(0.056, 0.05, 0.18), wood, 0, -0.01, -0.38); add(rbox(0.04, 0.09, 0.3), wood, 0, -0.01, 0.26, 0.04);
    add(rbox(0.032, 0.1, 0.04), wood, 0, -0.07, 0.065, -0.3); add(rbox(0.005, 0.012, 0.2), strip.clone(), 0.026, 0.03, -0.1);
    fore = [0, -0.01, -0.38]; muzzle = -0.74;
  } else if (id === 'sniper') {
    add(rbox(0.05, 0.07, 0.42), poly, 0, 0.0, -0.12); tube(0.012, 0.6, 0, 0.02, -0.55, steel); add(rbox(0.04, 0.05, 0.08), dark, 0, 0.02, -0.88);
    add(rbox(0.044, 0.1, 0.34), poly, 0, -0.01, 0.28); tube(0.024, 0.28, 0, 0.09, -0.08, dark); tube(0.032, 0.07, 0, 0.09, -0.24, dark);
    add(rbox(0.04, 0.07, 0.05), dark, 0, -0.07, -0.05); add(rbox(0.032, 0.1, 0.04), poly, 0, -0.07, 0.075, -0.3);
    add(rbox(0.005, 0.012, 0.3), strip.clone(), 0.028, 0.02, -0.2);
    fore = [0, -0.04, -0.3]; muzzle = -0.92;
  } else if (id === 'pistol') {
    add(rbox(0.03, 0.045, 0.19), dark, 0, 0.02, -0.04); add(rbox(0.028, 0.095, 0.04), poly, 0, -0.04, 0.045, -0.2);
    add(rbox(0.004, 0.01, 0.12), strip.clone(), 0.017, 0.02, -0.04);
    grip = [0, -0.05, 0.05]; fore = [0.02, -0.07, 0.04]; muzzle = -0.15;
  } else if (id === 'cannon') {
    add(rbox(0.045, 0.06, 0.26), dark, 0, 0.02, -0.07); add(rbox(0.04, 0.045, 0.1), steel, 0, 0.01, -0.22);
    add(rbox(0.036, 0.11, 0.05), poly, 0, -0.045, 0.05, -0.2); add(rbox(0.006, 0.012, 0.18), strip.clone(), 0.024, 0.025, -0.07);
    grip = [0, -0.06, 0.05]; fore = [0.02, -0.08, 0.04]; muzzle = -0.28;
  } else { // knife
    add(rbox(0.026, 0.026, 0.11), mat(0x15151a, { rough: 0.8 }), 0, 0, 0.0); add(rbox(0.07, 0.014, 0.014), dark, 0, 0, -0.07);
    const blade = add(rbox(0.012, 0.03, 0.26), glow(color, 1.6), 0, 0.0, -0.21); blade.scale.set(1, 1, 1);
    grip = [0, 0, 0]; fore = [-0.2, -0.3, 0.08]; hands = 1; muzzle = -0.36;
  }
  return { group: g, grip: new THREE.Vector3(...grip), fore: new THREE.Vector3(...fore), hands, muzzle };
}
// Where each weapon is held (in upper-body space, origin at the waist), and a little yaw so it points at the middle.
const HOLD = {
  rifle: { p: [0.07, 0.40, -0.14], yaw: 0.06 }, smg: { p: [0.07, 0.40, -0.14], yaw: 0.06 }, burst: { p: [0.07, 0.40, -0.14], yaw: 0.06 },
  shotgun: { p: [0.08, 0.38, -0.13], yaw: 0.05 }, sniper: { p: [0.08, 0.40, -0.11], yaw: 0.04 },
  pistol: { p: [0.06, 0.44, -0.26], yaw: 0.03 }, cannon: { p: [0.06, 0.44, -0.27], yaw: 0.03 }, knife: { p: [0.2, 0.28, -0.22], yaw: -0.2 },
};

// ------------------------------------------------------------------ heads
function buildHead(kind, look, kit, accent, parts) {
  const { mat, glow } = kit;
  const head = parts.head;
  const skin = mat(look.skin, { rough: 0.65 });
  const face = put(head, sph(0.105), skin, { scale: [0.92, 1.08, 1.0], outline: true, shadow: true });
  const eyeY = 0.015;
  const eyes = () => { for (const s of [-1, 1]) put(head, sph(0.013), mat(0x111114, { rough: 0.3 }), { pos: [s * 0.04, eyeY, -0.098] }); };
  const dark = mat(0x16171d, { rough: 0.55, metal: 0.4 });
  const extra = {};
  if (kind === 'ninja') { // black hood and mask, eye slit that glows, silver hair tuft, red cloth tails
    face.material = mat(0x14161e, { rough: 0.8 });
    put(head, rbox(0.17, 0.035, 0.03), glow(accent, 2.4), { pos: [0, 0.022, -0.1], outline: false });
    put(head, sph(0.112, 12, 8), mat(0x14161e), { pos: [0, 0.01, 0.01], scale: [0.95, 1.02, 1.0] });
    put(head, rbox(0.21, 0.035, 0.21), mat(0xd8263a, { rough: 0.7 }), { pos: [0, 0.07, -0.005] }); // headband
    for (let i = 0; i < 5; i++) aim(put(head, cone(0.03, 0.12), mat(look.hair, { rough: 0.6 }), { pos: [(i - 2) * 0.035, 0.13, 0.0] }), [(i - 2) * 0.25, 1, 0.3]);
    extra.tails = [0, 1].map((i) => put(head, rbox(0.03, 0.01, 0.26), mat(0xd8263a, { rough: 0.8 }), { pos: [i ? 0.025 : -0.025, 0.07, 0.2] }));
  } else if (kind === 'helmet') { // full tactical helmet, dark visor, chin guard
    face.material = mat(0x24262a, { rough: 0.5, metal: 0.4 });
    put(head, sph(0.125, 14, 10), mat(look.vest, { rough: 0.55, metal: 0.3 }), { pos: [0, 0.03, 0.005], scale: [0.98, 0.95, 1.05], outline: true });
    put(head, rbox(0.2, 0.06, 0.07), glow(accent, 2.0), { pos: [0, 0.02, -0.105], outline: false });
    put(head, rbox(0.15, 0.05, 0.08), dark, { pos: [0, -0.06, -0.085] });
    put(head, rbox(0.02, 0.06, 0.18), mat(look.suit, { rough: 0.6 }), { pos: [0, 0.14, 0] }); // top rail
    for (const s of [-1, 1]) put(head, rbox(0.03, 0.07, 0.06), dark, { pos: [s * 0.125, 0.0, 0.0] }); // ear comms
  } else if (kind === 'visor') { // smooth white faceplate with an LED visor band and an antenna
    face.material = mat(0xe6e9ef, { rough: 0.35, metal: 0.2 });
    put(head, rbox(0.17, 0.07, 0.05), mat(0x0c0e14, { rough: 0.15, metal: 0.8 }), { pos: [0, 0.02, -0.1] });
    put(head, rbox(0.15, 0.022, 0.012), glow(accent, 2.6), { pos: [0, 0.02, -0.126], outline: false });
    put(head, cyl(0.006, 0.006, 0.18), dark, { pos: [0.08, 0.16, 0.02], rot: [0, 0, -0.1] });
    extra.led = put(head, sph(0.014), glow(accent, 3), { pos: [0.084, 0.25, 0.02] });
    for (const s of [-1, 1]) put(head, cyl(0.04, 0.04, 0.03), dark, { pos: [s * 0.105, 0.0, 0.0], rot: [0, 0, Math.PI / 2] });
  } else if (kind === 'hood') { // hood with cat ears, covered lower face, glowing lenses
    put(head, sph(0.125, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), mat(look.suit, { rough: 0.9 }), { pos: [0, 0.03, 0.02], rot: [-0.3, 0, 0], outline: true });
    put(head, sph(0.108, 12, 8, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48), mat(0x0d0b14, { rough: 0.9 }), { pos: [0, 0.01, -0.005] });
    for (const s of [-1, 1]) {
      aim(put(head, cone(0.045, 0.1), mat(look.suit, { rough: 0.9 }), { pos: [s * 0.075, 0.15, 0.02], outline: true }), [s * 0.25, 1, 0]);
      aim(put(head, cone(0.02, 0.06), glow(accent, 1.8), { pos: [s * 0.072, 0.14, -0.01] }), [s * 0.25, 1, 0]);
      put(head, sph(0.026, 8, 6), glow(accent, 2.8), { pos: [s * 0.045, 0.025, -0.098], scale: [1.3, 0.5, 0.4] });
    }
  } else if (kind === 'riot') { // riot helmet with a clear visor and a chin guard
    put(head, sph(0.123, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(look.suit, { rough: 0.4, metal: 0.3 }), { pos: [0, 0.035, 0.005], outline: true });
    put(head, rbox(0.22, 0.09, 0.03), new THREE.MeshStandardMaterial({ color: 0x7fb8ff, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.45 }), { pos: [0, 0.02, -0.11] });
    put(head, rbox(0.17, 0.05, 0.07), dark, { pos: [0, -0.06, -0.075] });
    put(head, rbox(0.03, 0.02, 0.01), glow(accent, 2.6), { pos: [0, 0.095, -0.1] });  // badge
    eyes();
  } else if (kind === 'oni') { // red demon mask, horns, tusks, glowing eyes, white hair
    face.material = mat(0xc2282f, { rough: 0.55 });
    for (const s of [-1, 1]) {
      aim(put(head, cone(0.03, 0.15), mat(0xf1e6c8, { rough: 0.5 }), { pos: [s * 0.075, 0.15, -0.02], outline: true }), [s * 0.3, 1, -0.15]);
      put(head, rbox(0.055, 0.02, 0.012), glow(0xffe14a, 2.6), { pos: [s * 0.04, 0.025, -0.1], rot: [0, 0, s * -0.3], outline: false });
      put(head, rbox(0.06, 0.016, 0.02), mat(0x2a0d10), { pos: [s * 0.045, 0.06, -0.095], rot: [0, 0, s * 0.45] });
      aim(put(head, cone(0.012, 0.05), mat(0xffffff, { rough: 0.4 }), { pos: [s * 0.04, -0.06, -0.09] }), [0, 1, -0.2]);
    }
    put(head, rbox(0.1, 0.018, 0.012), mat(0x2a0d10), { pos: [0, -0.045, -0.1] });
    put(head, sph(0.014), glow(accent, 2.6), { pos: [0, 0.09, -0.1] });
    for (let i = 0; i < 6; i++) aim(put(head, cone(0.035, 0.22), mat(look.hair, { rough: 0.8 }), { pos: [(i - 2.5) * 0.04, 0.05, 0.1], outline: false }), [(i - 2.5) * 0.18, 0.1, 1]);
  } else if (kind === 'goggles') { // ginger hair and ponytail, goggles on the forehead, teal neck gaiter
    put(head, sph(0.115, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(look.hair, { rough: 0.8 }), { pos: [0, 0.035, 0.01], outline: true });
    for (const s of [-1, 1]) {
      put(head, cyl(0.036, 0.036, 0.03, 12), dark, { pos: [s * 0.05, 0.07, -0.095], rot: [Math.PI / 2 - 0.15, 0, 0] });
      put(head, cyl(0.028, 0.028, 0.012, 12), glow(accent, 1.6), { pos: [s * 0.05, 0.07, -0.113], rot: [Math.PI / 2 - 0.15, 0, 0] });
    }
    put(head, rbox(0.22, 0.02, 0.02), dark, { pos: [0, 0.07, -0.05], rot: [0, 0, 0] });
    extra.pony = aim(put(head, cone(0.05, 0.26), mat(look.hair, { rough: 0.8 }), { pos: [0, 0.02, 0.2], outline: true }), [0, -0.5, 1]);
    put(head, rbox(0.17, 0.05, 0.08), mat(look.suit, { rough: 0.9 }), { pos: [0, -0.065, -0.07] });
    eyes();
  }
  return extra;
}

// Soft round shadow under each character, so they sit on the ground.
let blobTex = null;
function blobShadow() {
  if (!blobTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    blobTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.025;
  m.renderOrder = 1;
  return m;
}

// ------------------------------------------------------------------ the operator
const SHOULDER = 0.2, HIP = 0.095;
const L_UP = 0.29, L_LO = 0.27;       // arm segments
const L_TH = 0.45, L_SH = 0.44;       // leg segments
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();

// Two-bone IK: given a root and a target, find the middle joint. The end point is clamped to what the limb can reach.
function ik(root, target, l1, l2, pole, out) {
  _d.copy(target).sub(root);
  let d = _d.length();
  const reach = l1 + l2 - 1e-3;
  if (d > reach) { _d.multiplyScalar(reach / d); d = reach; target.copy(root).add(_d); }
  if (d < 0.06) d = 0.06;
  _d.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  _c.copy(pole).addScaledVector(_d, -pole.dot(_d));
  if (_c.lengthSq() < 1e-6) _c.set(0, 0, -1);
  _c.normalize();
  out.copy(root).addScaledVector(_d, a).addScaledVector(_c, h);
}
function seg(mesh, from, to) {
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  _a.copy(to).sub(from);
  const len = _a.length();
  mesh.quaternion.setFromUnitVectors(UP, _a.multiplyScalar(1 / (len || 1)));
  mesh.scale.y = len;
}

export function buildAvatar(id, accent) {
  const look = LOOKS[id] || LOOKS.kaze;
  const kit = materialKit(accent);
  const { mat, glow } = kit;
  const bulk = look.bulk;

  const group = new THREE.Group();     // the game moves and turns this one
  const body = new THREE.Group();      // we tilt this one when the operator dies
  group.add(body);
  const hips = new THREE.Group();
  body.add(hips);
  const upper = new THREE.Group();     // everything above the waist (origin at the waist)
  hips.add(upper);
  const head = new THREE.Group();
  head.position.set(0, 0.7, 0);
  upper.add(head);

  const suit = mat(look.suit, { rough: 0.85 }), vestM = mat(look.vest, { rough: 0.6, metal: 0.2 }), pantsM = mat(look.pants, { rough: 0.85 });
  const bootM = mat(look.boots, { rough: 0.6, metal: 0.1 }), glove = mat(look.gloves, { rough: 0.7 }), darkM = mat(0x1a1c22, { rough: 0.6, metal: 0.3 });
  const patch = glow(accent, 2.4);

  // Torso: abdomen, chest, plate carrier with pouches, neck, shoulders
  put(upper, rbox(0.3 * bulk, 0.22, 0.19, 0.04), suit, { pos: [0, 0.1, 0], outline: true, shadow: true });
  put(upper, rbox(0.37 * bulk, 0.3, 0.21, 0.05), suit, { pos: [0, 0.36, 0], outline: true, shadow: true });
  put(upper, rbox(0.385 * bulk, 0.3, 0.245, 0.045), vestM, { pos: [0, 0.36, -0.005], outline: true });
  for (const x of [-0.1, 0, 0.1]) put(upper, rbox(0.07, 0.08, 0.05, 0.015), darkM, { pos: [x * bulk, 0.26, -0.15] });
  put(upper, rbox(0.14, 0.05, 0.012, 0.006), patch, { pos: [0, 0.43, -0.13] });
  put(upper, rbox(0.34 * bulk, 0.045, 0.21, 0.015), darkM, { pos: [0, 0.01, 0] }); // belt
  put(upper, cyl(0.045, 0.05, 0.09, 8), mat(look.skin, { rough: 0.7 }), { pos: [0, 0.57, 0] });
  put(upper, rbox(0.1, 0.045, 0.05, 0.015), vestM, { pos: [-0.105, 0.52, 0], rot: [0, 0, 0.35] });
  if (look.pack) put(upper, rbox(0.26, 0.3, 0.12, 0.03), darkM, { pos: [0, 0.34, 0.17], outline: true });
  else put(upper, rbox(0.22, 0.22, 0.09, 0.03), darkM, { pos: [0, 0.34, 0.15], outline: true });
  if (look.pads) for (const s of [-1, 1]) put(upper, sph(0.095, 12, 8), vestM, { pos: [s * SHOULDER * bulk, 0.51, 0], scale: [1, 0.75, 1.05], outline: true });
  // team / avatar patch on the upper arms
  for (const s of [-1, 1]) put(upper, rbox(0.045, 0.06, 0.07, 0.012), patch, { pos: [s * (SHOULDER * bulk + 0.075), 0.44, 0] });

  const extra = buildHead(look.head, look, kit, accent, { head });
  // Scarf / cloth (kaze, others): a flapping strip behind the neck
  let cloth = null;
  if (id === 'kaze') {
    put(upper, rbox(0.2, 0.06, 0.2, 0.02), mat(0xd8263a, { rough: 0.8 }), { pos: [0, 0.56, -0.01], outline: true });
    cloth = new THREE.Group(); cloth.position.set(0.04, 0.56, 0.1); upper.add(cloth);
    put(cloth, rbox(0.09, 0.012, 0.46, 0.005), mat(0xd8263a, { rough: 0.8 }), { pos: [0, 0, 0.23] });
  }
  if (id === 'oni') { // sash and a small katana on the back
    put(upper, rbox(0.4 * bulk, 0.05, 0.25, 0.012), mat(0xc02030, { rough: 0.7 }), { pos: [0, 0.02, 0] });
    const k = new THREE.Group(); k.position.set(0, 0.34, 0.2); k.rotation.z = 0.7; upper.add(k);
    put(k, rbox(0.022, 0.8, 0.01, 0.004), mat(0xc8ccd6, { rough: 0.25, metal: 0.9 }), {});
    put(k, rbox(0.03, 0.2, 0.024, 0.008), darkM, { pos: [0, -0.48, 0] });
  }

  // Limbs: tapered cylinders placed between joints every frame, plus joint balls
  const limb = (parent, r1, r2, material) => put(parent, cyl(r2, r1, 1, 10), material, { outline: true, shadow: true });
  const joint = (parent, r, material) => put(parent, sph(r, 8, 6), material, { outline: false });
  const legs = [0, 1].map(() => ({
    th: limb(hips, 0.085 * bulk, 0.065 * bulk, pantsM), sh: limb(hips, 0.062 * bulk, 0.047 * bulk, pantsM), knee: joint(hips, 0.066 * bulk, pantsM),
    boot: put(hips, rbox(0.11, 0.1, 0.27, 0.03), bootM, { outline: true }), pad: put(hips, rbox(0.1, 0.1, 0.06, 0.02), vestM, {}),
    knee3: new THREE.Vector3(), ankle: new THREE.Vector3(), hipP: new THREE.Vector3(),
  }));
  const arms = [0, 1].map(() => ({
    up: limb(upper, 0.056 * bulk, 0.046, suit), lo: limb(upper, 0.046, 0.04, suit), elbow: joint(upper, 0.048, suit), hand: put(upper, sph(0.05, 8, 6), glove, { outline: true }),
    el3: new THREE.Vector3(), hand3: new THREE.Vector3(), sh3: new THREE.Vector3(),
  }));

  // Weapon
  let gun = null, gunId = 'rifle', gunColor = accent;
  const gunHolder = new THREE.Group();
  upper.add(gunHolder);
  function setWeapon(wid, color) {
    gunId = HOLD[wid] ? wid : 'rifle';
    gunColor = color ?? accent;
    if (gun) gunHolder.remove(gun.group);
    gun = buildGun(gunId, gunColor, kit);
    gunHolder.add(gun.group);
  }
  setWeapon('rifle', accent);

  // Hit boxes: the same for every operator so it is fair
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.75, 4, 8), hitMat);
  hitBody.position.y = 0.72;
  const hitHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), hitMat);
  hitHead.position.y = 1.6;
  hitBody.userData.part = 'body';
  hitHead.userData.part = 'head';
  group.add(hitBody, hitHead);
  const shadow = blobShadow();
  group.add(shadow);

  // ---- animation state
  let t = Math.random() * 10, phase = 0, kick = 0, flash = false, hitT = 0, crouchAmt = 0, sprintAmt = 0, dying = false, dieT = 0;
  const last = new THREE.Vector3(NaN, 0, 0);
  let vx = 0, vz = 0, firstFrame = true;
  const footBase = [new THREE.Vector3(-HIP - 0.02, 0, 0), new THREE.Vector3(HIP + 0.02, 0, 0)];
  const tmpHip = new THREE.Vector3(), tmpFoot = new THREE.Vector3(), tmpSh = new THREE.Vector3(), tmpHand = new THREE.Vector3(), tmpPole = new THREE.Vector3();
  const poleKnee = new THREE.Vector3(0, 0, -1), poleLeft = new THREE.Vector3(-0.6, -0.8, 0.5), poleRight = new THREE.Vector3(0.6, -0.8, 0.5);

  function animate(dt, speedIn = 0, crouching = false) {
    dt = Math.min(dt, 0.05);
    t += dt;
    // Local velocity from how far the group moved (the game moves it just before calling us)
    if (Number.isNaN(last.x) || firstFrame) { last.copy(group.position); firstFrame = false; }
    const dx = (group.position.x - last.x) / Math.max(dt, 1e-4), dz = (group.position.z - last.z) / Math.max(dt, 1e-4);
    last.copy(group.position);
    const yaw = group.rotation.y, cs = Math.cos(yaw), sn = Math.sin(yaw);
    const lvx = dx * cs - dz * sn, lvz = dx * sn + dz * cs; // right, back (in body space)
    const k = 1 - Math.exp(-12 * dt);
    vx += (clamp(lvx, -9, 9) - vx) * k; vz += (clamp(lvz, -9, 9) - vz) * k;
    const speed = Math.max(Math.hypot(vx, vz), 0);

    if (dying) { // collapse backwards, then lie there
      dieT += dt;
      const f = sstep(0, 0.55, dieT);
      body.rotation.x = f * 1.45;
      body.position.set(0, 0.1 * f, -0.35 * f);
      hips.position.y = 0.85 - f * 0.45;
      upper.rotation.set(-0.4 * f, 0, 0);
      head.rotation.set(0.35 * f, 0, 0);
      shadow.material.opacity = 1 - f * 0.6;
      if (dieT > 3) group.visible = false;
      return;
    }

    crouchAmt += ((crouching ? 1 : 0) - crouchAmt) * (1 - Math.exp(-12 * dt));
    const sprinting = speed > 6.3 && !crouching;
    sprintAmt += ((sprinting ? 1 : 0) - sprintAmt) * (1 - Math.exp(-8 * dt));
    const amt = clamp(speed / 1.2, 0, 1);
    phase += (Math.PI * 2 * speed / 1.15) * dt;
    const A = (0.05 + clamp(speed / 6.5, 0, 1) * 0.31) * (1 - crouchAmt * 0.45);
    const lift = 0.05 + clamp(speed / 6.5, 0, 1) * 0.13;
    const hipY = 0.85 - crouchAmt * 0.36 - Math.abs(Math.sin(phase)) * 0.028 * amt;
    hips.position.set(0, hipY, 0);
    body.position.set(0, 0, 0); body.rotation.set(0, 0, 0);

    // Direction of travel in body space (forward is -z)
    const dirX = speed > 0.05 ? vx / speed : 0, dirZ = speed > 0.05 ? vz / speed : -1; // body-space unit vector of travel (z negative = forward)

    // Legs
    for (let i = 0; i < 2; i++) {
      const L = legs[i], side = i ? 1 : -1, ph = phase + (i ? Math.PI : 0);
      const c = Math.cos(ph), s = Math.sin(ph);
      const liftNow = Math.max(0, -s) * lift;
      tmpFoot.set(side * (HIP + 0.02 + crouchAmt * 0.05) + dirX * A * c * amt, 0.045 + liftNow, dirZ * A * c * amt - (crouchAmt * 0.06));
      tmpHip.set(side * HIP, 0, 0);
      const foot = tmpFoot.sub(hips.position); // into hip space
      ik(tmpHip, foot, L_TH, L_SH, poleKnee, L.knee3);
      seg(L.th, tmpHip, L.knee3); seg(L.sh, L.knee3, foot);
      L.knee.position.copy(L.knee3); L.pad.position.copy(L.knee3).add(_a.set(0, 0.0, -0.05)); L.pad.visible = true;
      L.boot.position.set(foot.x, foot.y - 0.03, foot.z - 0.05);
      L.boot.rotation.x = 0.05 - liftNow * 2.2;
    }
    // Upper body: lean into the run, twist with the stride, breathe, flinch when hit
    hitT = Math.max(0, hitT - dt * 4);
    kick = Math.max(0, kick - dt * 9);
    const lean = 0.05 + clamp(speed / 7, 0, 1) * 0.12 + crouchAmt * 0.22 + sprintAmt * 0.12;
    upper.rotation.set(lean - hitT * 0.45 + Math.sin(t * 1.8) * 0.006, Math.sin(phase) * 0.07 * amt, Math.sin(phase * 1) * 0.02 * amt);
    upper.position.set(0, Math.sin(t * 1.8) * 0.003, 0);
    head.rotation.set(-lean * 0.8 + Math.sin(t * 0.9) * 0.02, -upper.rotation.y * 0.5, 0);

    // Gun: held across the chest, lowered when sprinting, kicks back when firing
    const hold = HOLD[gunId];
    gunHolder.position.set(hold.p[0], hold.p[1] - sprintAmt * 0.13 - crouchAmt * 0.02 + Math.sin(phase * 2) * 0.006 * amt, hold.p[2] + kick * 0.05 + sprintAmt * 0.06);
    gunHolder.rotation.set(-sprintAmt * 0.55 + kick * 0.08 + Math.sin(t * 1.8) * 0.004, hold.yaw + sprintAmt * 0.35, Math.sin(phase) * 0.012 * amt);
    gunHolder.updateMatrix();

    // Arms: hands go to the gun's grips (two bones of IK)
    for (let i = 0; i < 2; i++) {
      const A2 = arms[i], side = i ? 1 : -1;
      tmpSh.set(side * SHOULDER * bulk, 0.51, 0);
      const gripPt = i ? gun.grip : gun.fore; // right hand shoots, left hand supports
      if (i === 0 && gun.hands === 1) tmpHand.set(-0.2, 0.26, -0.08).add(_a.set(0, Math.sin(phase) * 0.02 * amt, 0));
      else tmpHand.copy(gripPt).applyMatrix4(gunHolder.matrix);
      tmpPole.copy(i ? poleRight : poleLeft);
      ik(tmpSh, tmpHand, L_UP, L_LO, tmpPole, A2.el3);
      seg(A2.up, tmpSh, A2.el3); seg(A2.lo, A2.el3, tmpHand);
      A2.elbow.position.copy(A2.el3); A2.hand.position.copy(tmpHand);
    }
    // extras
    if (cloth) cloth.rotation.x = -0.25 - amt * 0.5 + Math.sin(t * 9) * 0.1 * (0.3 + amt);
    if (extra.tails) extra.tails.forEach((m, i) => { m.rotation.x = -0.2 - amt * 0.45 + Math.sin(t * 8 + i * 1.7) * 0.15 * (0.3 + amt); m.rotation.y = Math.sin(t * 5 + i) * 0.12; });
    if (extra.pony) extra.pony.rotation.z = Math.sin(t * 6) * 0.1 * (0.3 + amt);
    if (extra.led) extra.led.scale.setScalar(0.8 + Math.sin(t * 5) * 0.3);
  }

  return {
    group, hitBody, hitHead, gunMesh: gunHolder, gunStrip: { scale: { x: 1 }, material: { color: { set() { return { multiplyScalar() {} }; } } } },
    animate,
    setFlash(on) { if (on && !flash) hitT = 1; flash = on; kit.uFlash.value = on ? 0.5 : 0; },
    kick() { kick = 1; },
    setWeapon,
    die() { if (dying) return; dying = true; dieT = 0; group.visible = true; },
    revive() { shadow.material.opacity = 1; dying = false; dieT = 0; group.visible = true; body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); firstFrame = true; },
    get dying() { return dying; },
  };
}
