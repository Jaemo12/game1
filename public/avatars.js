// Neon Arena operators. Stylized-realistic soldiers built from rounded shapes: proper human proportions (about 1.78 m),
// a plate carrier and gear, two-bone IK legs and arms, a real walk / run / crouch cycle, and a held weapon that matches
// what the player carries. The glowing trims and shoulder patch use the team / avatar color.
//
// To add an avatar: add an entry to AVATARS and a look in LOOKS (and, for a new head type, a case in buildHead).
import { idlePose, settle } from './stance.js';
import { cadence } from './movement.js';
import * as THREE from 'three';
import { ripstop, carrierPanel } from './operator-fabric.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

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
  kaze:   { head: 'ninja',   skin: 0xf0cdb4, suit: 0x1c202c, vest: 0x2a3042, pants: 0x1a1d28, boots: 0x121318, gloves: 0x121318, hair: 0xdfe4f0, cloth: 0xd8263a, bulk: 1.0, body: 'male' },
  mango:  { head: 'helmet',  skin: 0xd9a47a, suit: 0x3b3f2c, vest: 0x56593f, pants: 0x34382a, boots: 0x1a1a14, gloves: 0x23231a, cloth: 0xffb020, bulk: 1.16, pads: true, body: 'male' },
  glitch: { head: 'visor',   skin: 0xdadee6, suit: 0xc9ced8, vest: 0x39404f, pants: 0x2c313d, boots: 0x15171c, gloves: 0x23262d, cloth: 0x7cff4f, bulk: 1.0, pack: true, body: 'female' },
  nyx:    { head: 'hood',    skin: 0xf0c8b8, suit: 0x2b1f45, vest: 0x1d1530, pants: 0x161222, boots: 0x100d18, gloves: 0x100d18, cloth: 0xff2bd6, bulk: 0.96, body: 'female' },
  gull:   { head: 'riot',    skin: 0xe2b896, suit: 0x1d2a44, vest: 0x26385e, pants: 0x18233a, boots: 0x0e121c, gloves: 0x0e121c, cloth: 0xb08cff, bulk: 1.08, pads: true, body: 'male', beard: true, hairColor: 0x3a2a20 },
  oni:    { head: 'oni',     skin: 0xc2282f, suit: 0x15151c, vest: 0x2a1a22, pants: 0x14141a, boots: 0x0c0c10, gloves: 0x0c0c10, hair: 0xf2f2f6, cloth: 0xc02030, bulk: 1.04, pads: true, body: 'male' },
  fox:    { head: 'goggles', skin: 0xf0c4a8, suit: 0x1f6f78, vest: 0x2f3a46, pants: 0x262d38, boots: 0x14161a, gloves: 0x14161a, hair: 0xd9621e, cloth: 0xf6c23a, bulk: 0.94, body: 'female', hairStyle: 'buns', hairColor: 0xd9621e },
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
  const uRim = { value: hdr(accent, 0.23) };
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
const sph = (r, ws=10, hs=7, ...arc) => cached(['sp',r,ws,hs,...arc].join(','), () => new THREE.SphereGeometry(r,ws,hs,...arc));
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
  } else if (id === 'bow') { // held upright: the right hand draws the string, the left holds the riser
    const lit = glow(color, 1.8);
    add(rbox(0.03, 0.16, 0.04), dark, 0, 0, -0.4);
    add(rbox(0.022, 0.38, 0.03), poly, 0, 0.235, -0.32, 0.45); add(rbox(0.022, 0.38, 0.03), poly, 0, -0.235, -0.32, -0.45);
    add(rbox(0.004, 0.47, 0.004), lit.clone(), 0, 0.2, -0.12, -0.54); add(rbox(0.004, 0.47, 0.004), lit.clone(), 0, -0.2, -0.12, 0.54);
    tube(0.006, 0.56, 0, 0, -0.28, lit.clone());
    grip = [0, 0, 0.0]; fore = [0, -0.01, -0.4]; muzzle = -0.56;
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
  bow: { p: [0.09, 0.42, -0.08], yaw: 0.08 },
  pistol: { p: [0.06, 0.44, -0.26], yaw: 0.03 }, cannon: { p: [0.06, 0.44, -0.27], yaw: 0.03 }, knife: { p: [0.2, 0.28, -0.22], yaw: -0.2 },
};

// ------------------------------------------------------------------ heads
function buildHead(kind, look, kit, accent, parts, real = false) { // real: there is a modelled head underneath
  const { mat, glow } = kit;
  const head = parts.head;
  const skin = mat(look.skin, { rough: 0.65 });
  const face = put(head, sph(0.105), skin, { scale: [0.92, 1.08, 1.0], outline: true, shadow: true });
  const eyeY = 0.015;
  const eyes = () => { if (real) return; for (const s of [-1, 1]) put(head, sph(0.013), mat(0x111114, { rough: 0.3 }), { pos: [s * 0.04, eyeY, -0.098] }); };
  const dark = mat(0x16171d, { rough: 0.55, metal: 0.4 });
  const extra = {};
  if (real && (kind === 'riot' || kind === 'goggles' || kind === 'hood')) face.visible = false; // these show the real face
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
    put(head, rbox(0.209, 0.07, 0.073, 0.023), mat(0x141c29, { rough: 0.17, metal: 0.6 }), { pos: [0, 0.022, -0.101] });
    put(head, rbox(0.168, 0.021, 0.012, 0.005), glow(accent, 1.45), { pos: [0, 0.024, -0.137] });
    put(head, rbox(0.15, 0.05, 0.08), dark, { pos: [0, -0.06, -0.085] });
    put(head, rbox(0.02, 0.06, 0.18), mat(look.suit, { rough: 0.6 }), { pos: [0, 0.14, 0] }); // top rail
    for (const s of [-1, 1]) put(head, rbox(0.03, 0.07, 0.06), dark, { pos: [s * 0.125, 0.0, 0.0] }); // ear comms
  } else if (kind === 'visor') { // smooth white faceplate with an LED visor band and an antenna
    face.material = mat(0xe6e9ef, { rough: 0.35, metal: 0.2 });
    if (real) {
      // Cover the crown and the base of the skull without pushing the visor forward.
      face.scale.set(1.05, 1.22, 1.13);
      face.position.z = 0.016;
      put(head, rbox(0.17, 0.035, 0.06), dark, { pos: [0, -0.021, 0.098] });
      put(head, rbox(0.107, 0.01, 0.02, 0.004), glow(accent, 1.15), { pos: [0, -0.02, 0.125] });
    }
    put(head, rbox(0.17, 0.07, 0.05), mat(0x0c0e14, { rough: 0.15, metal: 0.8 }), { pos: [0, 0.02, -0.1] });
    put(head, rbox(0.15, 0.022, 0.012), glow(accent, 2.6), { pos: [0, 0.02, -0.126], outline: false });
    put(head, cyl(0.006, 0.006, 0.18), dark, { pos: [0.08, 0.16, 0.02], rot: [0, 0, -0.1] });
    extra.led = put(head, sph(0.014), glow(accent, 3), { pos: [0.084, 0.25, 0.02] });
    for (const s of [-1, 1]) put(head, cyl(0.04, 0.04, 0.03), dark, { pos: [s * 0.105, 0.0, 0.0], rot: [0, 0, Math.PI / 2] });
  } else if (kind === 'hood') { // hood with cat ears, covered lower face, glowing lenses
    if (real) {
      const balaclava=mat(0x281f39,{rough:.94});
      balaclava.map=ripstop();
      put(head,sph(.112,24,14),balaclava,{pos:[0,.006,.048],scale:[1,1.1,.84]});
    }
    put(head, sph(0.125, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), mat(look.suit, { rough: 0.9 }), { pos: [0, 0.03, 0.02], rot: [0.34, 0, 0], outline: true });
    put(head, sph(0.108, 22, 10, 0, Math.PI * 2, Math.PI * 0.54, Math.PI * 0.46), mat(0x0d0b14, { rough: 0.9 }), { pos: [0, 0.01, -0.005] });
    for (const s of [-1, 1]) {
      aim(put(head, cone(0.045, 0.1), mat(look.suit, { rough: 0.9 }), { pos: [s * 0.075, 0.15, 0.02], outline: true }), [s * 0.25, 1, 0]);
      aim(put(head, cone(0.02, 0.06), glow(accent, 1.8), { pos: [s * 0.072, 0.14, -0.01] }), [s * 0.25, 1, 0]);
      if (!real) put(head, sph(0.026, 8, 6), glow(accent, 2.8), { pos: [s * 0.045, 0.025, -0.098], scale: [1.3, 0.5, 0.4] });
    }
  } else if (kind === 'riot') { // riot helmet with a clear visor and a chin guard
    put(head, sph(0.123, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.49), mat(look.suit, { rough: 0.4, metal: 0.3 }), { pos: [0, 0.035, 0.005], outline: true });
    put(head, rbox(0.22, 0.09, 0.03), new THREE.MeshStandardMaterial({ color: 0x7fb8ff, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.21, depthWrite:false }), { pos: [0, 0.02, -0.11] });
    for(const s of [-1,1]) {
      put(head,rbox(.022,.137,.027,.009),dark,{pos:[s*.083,-.032,-.029],rot:[.74,0,s*.2]});
      put(head,cyl(.042,.042,.028,14),dark,{pos:[s*.099,.005,.012],rot:[0,0,Math.PI/2]});
    }
    put(head, rbox(0.163, 0.028, 0.05), dark, { pos: [0, -0.091, -0.075] });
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
    if (!real) put(head, sph(0.115, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(look.hair, { rough: 0.8 }), { pos: [0, 0.035, 0.01], outline: true });
    for (const s of [-1, 1]) {
      put(head, cyl(0.036, 0.036, 0.03, 12), dark, { pos: [s * 0.05, 0.07, -0.095], rot: [Math.PI / 2 - 0.15, 0, 0] });
      put(head, cyl(0.028, 0.028, 0.012, 20), mat(0x245962,{rough:.16,metal:.47}), { pos: [s * 0.05, 0.07, -0.113], rot: [Math.PI / 2 - 0.15, 0, 0] });
    }
    put(head, rbox(0.22, 0.02, 0.02), dark, { pos: [0, 0.07, -0.05], rot: [0, 0, 0] });
    if (!real) extra.pony = aim(put(head, cone(0.05, 0.26), mat(look.hair, { rough: 0.8 }), { pos: [0, 0.02, 0.2], outline: true }), [0, -0.5, 1]);
    if (!real) put(head, rbox(0.17, 0.05, 0.08), mat(look.suit, { rough: 0.9 }), { pos: [0, -0.065, -0.07] });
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
  const m = new THREE.Mesh(cached('operator-shadow', () => new THREE.PlaneGeometry(1.1, 1.1)), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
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

function buildProcedural(id, accent) {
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
  const hitBody = new THREE.Mesh(cached('operator-body', () => new THREE.CapsuleGeometry(0.34, 0.75, 4, 8)), hitMat);
  hitBody.position.y = 0.72;
  const hitHead = new THREE.Mesh(sph(0.22, 10, 8), hitMat);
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
    phase += Math.PI*2*cadence(speed,crouchAmt)*dt;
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
    revive() { vx = vz = crouchAmt = sprintAmt = 0; shadow.material.opacity = 1; dying = false; dieT = 0; group.visible = true; body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); firstFrame = true; },
    get dying() { return dying; },
  };
}

// ------------------------------------------------------------------ rigged operators
// Real skinned bodies and motion-captured style animation from Quaternius's "Universal Base Characters" and
// "Universal Animation Library" (both CC0, quaternius.itch.io). The body is repainted per operator (suit, trousers,
// boots, gloves), the old head gear and plate carrier are bolted onto its bones, and the hands are placed on the gun
// with two-bone IK after the animation has run. If the files fail to load, the block-built operators are used.
const BODY_FILES = ['male', 'female'];
const HAIR_FILES = ['hair_buzzed', 'hair_buzzedf', 'hair_long', 'hair_buns', 'hair_parted', 'hair_beard'];
const CLIPS = { idle: 'Idle_Loop', walk: 'Walk_Loop', jog: 'Jog_Fwd_Loop', sprint: 'Sprint_Loop', crouchIdle: 'Crouch_Idle_Loop', crouchFwd: 'Crouch_Fwd_Loop', death: 'Death01' };
// Align the forward foot in each clip before blending at a shared cadence.
const PHASE0 = { walk: 0, jog: -0.05, sprint: -0.15, crouchFwd: 0 };
const GAIT = [0, 2.5, 6.35, 9.55]; // speeds (m/s) at which idle, walk, jog and sprint are each shown on their own
const REGION = [[/^(Head|neck)/, null], [/^(hand|index|middle|pinky|ring|thumb)/, 3], [/^(foot|ball)/, 2], [/^(pelvis|thigh|calf)/, 1], [/./, 0]];

const _fitP = new THREE.Vector3();
async function loadRig() {
  const loader = new GLTFLoader();
  const get = (n) => loader.loadAsync('./models/chars/' + n);
  const [anims, ...rest] = await Promise.all([get('anims.glb'), ...BODY_FILES.map((n) => get(n + '.gltf')), ...HAIR_FILES.map((n) => get(n + '.gltf'))]);
  const clips = {};
  for (const [k, name] of Object.entries(CLIPS)) { clips[k] = anims.animations.find((c) => c.name === name); if (!clips[k]) throw new Error('clip ' + name); }
  const animPelvis = anims.scene.getObjectByName('pelvis').position.length();
  const bodies = {};
  BODY_FILES.forEach((n, i) => {
    const scene = rest[i].scene;
    let mesh = null, brows = null, eyes = null;
    scene.traverse((o) => { if (!o.isSkinnedMesh) return; const m = o.material.name; if (/Hair/.test(m)) brows = o; else if (/Eyes/.test(m)) eyes = o; else mesh = o; });
    // which part of the outfit each vertex belongs to (from the bone that moves it most)
    const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, region = new Float32Array(si.count * 4);
    for (let v = 0; v < si.count; v++) {
      let best = 0, bw = -1;
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(v, k); if (w > bw) { bw = w; best = si.getComponent(v, k); } }
      const name = mesh.skeleton.bones[best].name, r = REGION.find(([re]) => re.test(name))[1];
      if (r !== null) region[v * 4 + r] = 1;
    }
    g.setAttribute('region', new THREE.BufferAttribute(region, 4));
    // sizes of the head, chest, waist, shin and foot (in the model's own space), so the gear fits either body
    const fit = {}, pos = g.attributes.position;
    const PARTS = { head: /^Head/, chest: /^spine_0[23]/, waist: /^(spine_01|pelvis)/, shin: /^calf_l/, foot: /^(foot|ball)_l/ };
    for (const key of Object.keys(PARTS)) fit[key] = new THREE.Box3();
    for (let v = 0; v < si.count; v++) {
      let best = 0, bw = -1;
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(v, k); if (w > bw) { bw = w; best = si.getComponent(v, k); } }
      const name = mesh.skeleton.bones[best].name;
      for (const [key, re] of Object.entries(PARTS)) if (re.test(name)) fit[key].expandByPoint(_fitP.fromBufferAttribute(pos, v));
    }
    mesh.material.map.anisotropy = 4;
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    const k = scene.getObjectByName('pelvis').position.length() / animPelvis;
    const scaled = {};
    for (const [key, clip] of Object.entries(clips)) { // hips travel scaled to this body's leg length
      const c = clip.clone();
      for (const t of c.tracks) if (t.name.endsWith('.position')) t.values = t.values.map((x) => x * k);
      scaled[key] = c;
    }
    bodies[n] = { scene, fit, height: box.max.y, clips: scaled, meshName: mesh.name, browsName: brows?.name, eyesName: eyes?.name, map: mesh.material.map, normalMap: mesh.material.normalMap };
  });
  const hair = {};
  HAIR_FILES.forEach((n, i) => {
    const scene = rest[BODY_FILES.length + i].scene; scene.updateMatrixWorld(true);
    let m = null; scene.traverse((o) => { if (o.isSkinnedMesh) m = o; });
    const hi = m.skeleton.bones.findIndex((b) => b.name === 'Head');
    // the hair only follows the head, so it becomes a plain mesh fixed to the head bone
    hair[n] = { geometry: m.geometry, map: m.material.map, local: m.skeleton.boneInverses[hi].clone().multiply(m.bindMatrix) };
  });
  return { bodies, hair };
}
let RIG = null;
try { RIG = await loadRig(); } catch (e) { console.warn('Rigged operators unavailable, using the built-in ones:', e); }

const _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3(), _cur = new THREE.Vector3(), _des = new THREE.Vector3();
const _dq = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _yq = new THREE.Quaternion();
// Turn a bone (in world space) so that its child points at target.
function aimBone(bone, child, target) {
  bone.getWorldPosition(_p0); child.getWorldPosition(_p1);
  _cur.copy(_p1).sub(_p0).normalize(); _des.copy(target).sub(_p0).normalize();
  _dq.setFromUnitVectors(_cur, _des);
  bone.getWorldQuaternion(_wq).premultiply(_dq);
  bone.parent.getWorldQuaternion(_pq);
  bone.quaternion.copy(_pq.invert().multiply(_wq));
  bone.updateWorldMatrix(false, true);
}
function turnBone(bone, angle, lean) {
  bone.getWorldQuaternion(_wq).premultiply(_yq.setFromAxisAngle(UP, angle)).premultiply(lean);
  bone.parent.getWorldQuaternion(_pq);
  bone.quaternion.copy(_pq.invert().multiply(_wq));
  bone.updateWorldMatrix(false, true);
}

const HAIR_FOR = { ninja: null, helmet: null, visor: null, hood: null, riot: 'hair_buzzed', oni: null, goggles: 'hair_buns' };
function bodyMaterial(B, look, kit, accent) {
  const m = new THREE.MeshStandardMaterial({ map: B.map, normalMap: B.normalMap, roughness: 0.78, metalness: 0.02, color: new THREE.Color(look.skin).lerp(new THREE.Color(0xffffff), 0.55) });
  const cols = [look.suit, look.pants, look.boots, look.gloves].map((c) => new THREE.Color(c));
  const uRim = { value: hdr(accent, 0.17) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uCloth: { value: ripstop() }, uEyeY:{value:look.body==='female'?1.656:1.699}, uFlash: kit.uFlash, uRim, uSuit: { value: cols[0] }, uPants: { value: cols[1] }, uBoots: { value: cols[2] }, uGloves: { value: cols[3] } });
    sh.vertexShader = 'attribute vec4 region;\nvarying vec4 vRegion; varying vec3 vRest;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRegion = region; vRest = position;\n  float loose = region.x*.012+region.y*.015+region.w*.002;\n  float crease = sin(position.y*110.+position.z*21.)*sin(position.x*46.+position.z*16.);\n  transformed += normal*loose*(1.+.28*crease);');
    sh.fragmentShader = 'uniform sampler2D uCloth; uniform float uEyeY;\nuniform float uFlash;\nuniform vec3 uRim, uSuit, uPants, uBoots, uGloves; varying vec3 vRest;\nvarying vec4 vRegion;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  float opShade = 0.8 + 0.5 * dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2)); // keep a little of the painted shading
  float weave = texture2D(uCloth, vMapUv * 4.0).r;
  float fabric = clamp(vRegion.x+vRegion.y,0.,1.);
  float skin = 1.-clamp(dot(vRegion,vec4(1.)),0.,1.);
  float fold = texture2D(uCloth, vMapUv*1.7).g;
  // Bind-space tailoring follows the limbs through crouches and slides.
  float seam = abs(abs(vRest.x)-.159);
  float welt = 1.-smoothstep(.002,.005+fwidth(seam),seam);
  float wrinkle = sin(94.*vRest.y + 7.*sin(vRest.z*15.) + 8.*vRest.x);
  float nearDetail = 1.-smoothstep(4.,17.,length(vViewPosition));
  float knees = 1.-smoothstep(.03,.14,abs(vRest.y-.49));
  opShade *= (.68+.68*weave)*(.92+.17*fold);
  opShade *= 1.+fabric*nearDetail*(.07*wrinkle+.18*welt)-.24*knees*vRegion.y;
  // Shape the brow, cheek and lower lip relative to the two rig heights.
  vec3 faceP = vec3(abs(vRest.x),vRest.y-uEyeY,vRest.z);
  vec3 cheek = (faceP-vec3(.046,-.029,.075))*vec3(33.,49.,24.);
  vec3 socket = (faceP-vec3(.033,.006,.077))*vec3(38.,68.,34.);
  vec3 lips = (faceP-vec3(0.,-.058,.09))*vec3(49.,140.,37.);
  diffuseColor.rgb *= 1.-.23*skin*exp(-dot(socket,socket));
  diffuseColor.rgb *= mix(vec3(1.),vec3(1.04,.69,.73),skin*exp(-dot(lips,lips)));
  // Soft jacket folds at elbows, reinforced knees and stitched glove panels.
  float panel = smoothstep(.14,.18,abs(vRest.x))*vRegion.y;
  float quilt = sin(vRest.y*154.+sin(vRest.z*54.)*1.6);
  float elbow = 1.-smoothstep(.015,.115,abs(abs(vRest.x)-.48));
  opShade *= 1.+nearDetail*(.115*quilt*(knees*vRegion.y+elbow*vRegion.x)+.16*panel);
  opShade *= 1.+vRegion.w*(.36*fold+.18*weave+.22*smoothstep(.71,.78,abs(vRest.x)));
  diffuseColor.rgb *= mix(vec3(1.),vec3(1.12,.925,.91),skin*exp(-dot(cheek,cheek)));
  diffuseColor.rgb *= mix(vec3(1.),vec3(1.08,.99,.94),skin);
  diffuseColor.rgb += skin*vec3(.026,.010,.008)*smoothstep(.09,.36,opShade-.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, uSuit * opShade, vRegion.x);
  diffuseColor.rgb = mix(diffuseColor.rgb, uPants * opShade, vRegion.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, uBoots * opShade, vRegion.z);
  diffuseColor.rgb = mix(diffuseColor.rgb, uGloves * opShade, vRegion.w);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(.62-.16*vRegion.w, .76+.14*weave+.06*fold, fabric);
  roughnessFactor = mix(roughnessFactor,.54+.12*fold,skin);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float rim = pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
  totalEmissiveRadiance += mix(uRim,vec3(.13,.053,.037),skin)*rim+vec3(uFlash);`);
  };
  m.customProgramCacheKey = () => 'op-body-v5';
  return m;
}

function buildRigged(id, accent) {
  const look = LOOKS[id] || LOOKS.kaze;
  const B = RIG.bodies[look.body] || RIG.bodies.male;
  const kit = materialKit(accent);
  const { mat, glow } = kit;
  const group = new THREE.Group();
  const model = cloneSkinned(B.scene);
  model.rotation.y = Math.PI; // the pack's characters face +z, ours face -z
  group.add(model);
  group.updateMatrixWorld(true);
  const bone = (n) => model.getObjectByName(n);
  const body = model.getObjectByName(B.meshName), brows = B.browsName && model.getObjectByName(B.browsName);
  body.material = bodyMaterial(B, look, kit, accent);
  body.castShadow = true;
  model.traverse((o) => { if (o.isSkinnedMesh) o.frustumCulled = false; });
  const hairMat = (map) => new THREE.MeshStandardMaterial({ map, color: look.hairColor ?? look.hair ?? 0x2a2018, roughness: 0.85, side: THREE.DoubleSide });
  if (brows) brows.material = hairMat(brows.material.map);
  const eyes = B.eyesName && model.getObjectByName(B.eyesName);
  if (eyes) {
    eyes.material = eyes.material.clone();
    eyes.material.roughness = .23;
    eyes.material.envMapIntensity = 1.24;
  }

  // ---- gear, built in the operator's own space (forward -z) and then fixed to the bones at their bind pose
  const bulk = 1 + (look.bulk - 1) * 0.7, F = B.fit;
  const gear = new THREE.Group(); group.add(gear);
  const bones = body.skeleton.bones, toModel = new THREE.Matrix4().makeRotationY(-Math.PI), _m = new THREE.Matrix4();
  const fix = (boneName, obj) => { // obj sits directly in gear (operator space); move it under the bone without changing where it is
    const i = bones.findIndex((x) => x.name === boneName);
    obj.updateMatrix();
    _m.copy(body.skeleton.boneInverses[i]).multiply(body.bindMatrix).multiply(toModel).multiply(obj.matrix);
    bones[i].add(obj);
    _m.decompose(obj.position, obj.quaternion, obj.scale);
    return obj;
  };
  const on = (boneName, g, material, opts) => fix(boneName, put(gear, g, material, opts));
  const vestM = mat(look.vest, { rough: 0.68, metal: 0.12 }), darkM = mat(0x1a1c22, { rough: 0.6, metal: 0.3 }), patch = glow(accent, 2.4), bootM = mat(look.boots, { rough: 0.55, metal: 0.1 });
  vestM.map = ripstop();
  vestM.color.multiplyScalar(1.75);
  // model space -> ours: x and z change sign
  const cHW = F.chest.max.x, cFront = -F.chest.max.z, cBack = -F.chest.min.z, cY = (F.chest.min.y + F.chest.max.y) / 2 - 0.02;
  const wHW = F.waist.max.x, wFront = -F.waist.max.z, wBack = -F.waist.min.z, wTop = F.waist.max.y;
  on('spine_03', rbox(cHW * 2 * bulk + 0.02, 0.3, cBack - cFront + 0.05, 0.05), vestM, { pos: [0, cY, (cFront + cBack) / 2], shadow: true });
  for (const x of [-0.1, 0, 0.1]) on('spine_02', rbox(0.075, 0.09, 0.05, 0.015), darkM, { pos: [x, wTop - 0.02, wFront - 0.03] });
  const number = AVATARS.findIndex(a => a.id === id);
  const plate = mat(0xf2f4ff, { rough: 0.84 });
  plate.map = carrierPanel(number);
  const badge = cached('carrier-label', () => new THREE.PlaneGeometry(0.185, 0.177));
  on('spine_03', badge, plate, { pos: [0, cY, cFront - 0.027], rot: [0, Math.PI, 0] });
  on('spine_03', badge, plate, { pos: [0, cY + (look.pack ? 0 : 0.02), cBack + (look.pack ? 0.147 : 0.097)] });
  for (const side of [-1, 1]) {
    on('spine_03', rbox(0.043, 0.27, 0.036), darkM, { pos: [side * (cHW - 0.044), cY + 0.014, cFront - 0.019], rot: [0, 0, -side * 0.105] });
  }
  on('spine_03', rbox(0.15, 0.022, 0.012, 0.005), patch, { pos: [0, cY + 0.111, cFront - 0.031] });
  on('pelvis', rbox(wHW * 2 + 0.03, 0.05, wBack - wFront + 0.03, 0.015), darkM, { pos: [0, wTop - 0.17, (wFront + wBack) / 2] });
  on('pelvis', rbox(0.07, 0.12, 0.08, 0.015), darkM, { pos: [wHW + 0.035, wTop - 0.23, 0] });
  if (look.pack) on('spine_03', rbox(0.27, 0.32, 0.13, 0.03), darkM, { pos: [0, cY, cBack + 0.08], shadow: true });
  else on('spine_03', rbox(0.22, 0.22, 0.08, 0.03), darkM, { pos: [0, cY + 0.02, cBack + 0.055] });
  const cuff=mat(look.gloves,{rough:.59});
  if (id!=='kaze') on('neck_01',cyl(.095,.121,.09,16),vestM,{pos:[0,F.head.min.y-.026,.015]});
  for (const s of [-1, 1]) {
    const sd = s < 0 ? '_l' : '_r'; // the model's left side is at -x once it has been turned to face -z
    on('spine_03', rbox(0.05, 0.012, 0.09, 0.005), patch, { pos: [s * (cHW - 0.06), cY + 0.156, (cFront + cBack) / 2] }); // shoulder strap marker
    if (look.pads) {
      on('clavicle' + sd, sph(0.085, 12, 8), vestM, { pos: [s * (cHW + 0.01), F.chest.max.y - 0.02, 0.01], scale: [1.15, 0.7, 1.2] });
      on('calf' + sd, rbox(0.1, 0.11, 0.05, 0.02), vestM, { pos: [s * (F.shin.min.x + F.shin.max.x) / 2, F.shin.max.y - 0.06, -F.shin.max.z] });
    }
    const wrist=group.worldToLocal(bone('hand'+sd).getWorldPosition(new THREE.Vector3()));
    on('lowerarm'+sd,cyl(.052,.049,.054,12),cuff,{pos:[wrist.x-s*.024,wrist.y,wrist.z],rot:[0,0,s*Math.PI/2]});
    const hip=group.worldToLocal(bone('thigh'+sd).getWorldPosition(new THREE.Vector3()));
    on('thigh'+sd,rbox(.056,.175,.144,.018),vestM,{pos:[hip.x+s*.096,hip.y-.194,hip.z]});
    // boots over the bare feet
    const fx = s * (F.foot.min.x + F.foot.max.x) / 2;
    on('foot' + sd, rbox(0.115, 0.1, F.foot.max.z - F.foot.min.z + 0.02, 0.035), bootM, { pos: [fx, 0.05, -(F.foot.min.z + F.foot.max.z) / 2], shadow: true });
    // The cuff overlaps the ankle pivot even with a fully flexed foot.
    const pivot = group.worldToLocal(bone('foot'+sd).getWorldPosition(new THREE.Vector3()));
    on('calf' + sd, rbox(.109,.187,.122,.036), bootM, {pos:[pivot.x,pivot.y+.062,pivot.z-.009]});
  }
  // head gear from the block-built operators, around the real head
  const headG = new THREE.Group(), hc = F.head.getCenter(new THREE.Vector3());
  headG.position.set(-hc.x, hc.y, -hc.z - 0.006); headG.scale.setScalar(1.13 * (F.head.max.y - F.head.min.y) / 0.23);
  gear.add(headG);
  const extra = buildHead(look.head, look, kit, accent, { head: headG }, true);
  fix('Head', headG);
  const hairName = look.hairStyle ? 'hair_' + look.hairStyle : HAIR_FOR[look.head];
  const headBone = bone('Head');
  const addHair = (n) => { const h = RIG.hair[n]; const m = new THREE.Mesh(h.geometry, hairMat(h.map)); m.matrixAutoUpdate = false; m.matrix.copy(h.local); headBone.add(m); };
  if (hairName && RIG.hair[hairName]) addHair(hairName);
  if (look.beard) addHair('hair_beard');
  if (id === 'kaze') on('neck_01', rbox(0.2, 0.06, 0.2, 0.02), mat(0xd8263a, { rough: 0.8 }), { pos: [0, F.head.min.y - 0.02, 0.02] });
  if (id === 'oni') {
    on('pelvis', rbox(wHW * 2 + 0.05, 0.05, wBack - wFront + 0.05, 0.012), mat(0xc02030, { rough: 0.7 }), { pos: [0, wTop - 0.12, (wFront + wBack) / 2] });
    const k = new THREE.Group(); k.position.set(0, cY, cBack + 0.11); k.rotation.z = 0.7; gear.add(k);
    put(k, rbox(0.022, 0.8, 0.01, 0.004), mat(0xc8ccd6, { rough: 0.25, metal: 0.9 }), {});
    put(k, rbox(0.03, 0.2, 0.024, 0.008), darkM, { pos: [0, -0.48, 0] });
    fix('spine_03', k);
  }
  // Keep the skeleton uniformly scaled so world-space joint rotations
  // remain orthogonal. Put differences in build into the garment shell.

  // fingers: the clips do not move them, so curl them once around the grips
  for (const side of ['l', 'r']) for (const f of ['index', 'middle', 'ring', 'pinky']) for (const j of ['01', '02', '03']) {
    const b = bone(f + '_' + j + '_' + side); if (b) b.rotateZ(j === '01' ? -0.75 : -0.9);
  }

  // ---- weapon and the bones the hands use
  let gun = null, gunId = 'rifle', gunColor = accent;
  const gunHolder = new THREE.Group();
  group.add(gunHolder);
  function setWeapon(wid, color) {
    gunId = HOLD[wid] ? wid : 'rifle';
    gunColor = color ?? accent;
    if (gun) gunHolder.remove(gun.group);
    gun = buildGun(gunId, gunColor, kit);
    gunHolder.add(gun.group);
  }
  setWeapon('rifle', accent);
  const chest = bone('spine_03'), spineBones = [bone('spine_01'), bone('spine_02'), bone('spine_03')];
  const arms = ['l', 'r'].map((s) => { // index 0 = our left hand (support), 1 = our right hand (trigger)
    const up = bone('upperarm_' + s), lo = bone('lowerarm_' + s), hand = bone('hand_' + s);
    return { up, lo, hand, palm: bone('middle_01_' + s), l1: lo.position.length(), l2: hand.position.length() };
  });
  // which of the model's arms is on our left? (after the half turn the names may be swapped)
  arms[0].up.getWorldPosition(_p0); group.worldToLocal(_p0);
  if (_p0.x > 0) arms.reverse();
  chest.getWorldPosition(_p0); group.worldToLocal(_p0);
  const chestRest = _p0.clone();

  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitBody = new THREE.Mesh(cached('operator-body', () => new THREE.CapsuleGeometry(0.34, 0.75, 4, 8)), hitMat);
  hitBody.position.y = 0.72;
  const hitHead = new THREE.Mesh(sph(0.22, 10, 8), hitMat);
  hitHead.position.y = 1.6;
  hitBody.userData.part = 'body';
  hitHead.userData.part = 'head';
  group.add(hitBody, hitHead);
  const shadow = blobShadow();
  group.add(shadow);

  // ---- animation
  const mixer = new THREE.AnimationMixer(model);
  const act = {};
  for (const [k, clip] of Object.entries(B.clips)) { const a = mixer.clipAction(clip); a.play(); a.setEffectiveWeight(0); a.setEffectiveTimeScale(0); act[k] = a; }
  const setW = (k, w) => act[k].setEffectiveWeight(w);
  const setT = (k, ph) => { const d = act[k].getClip().duration; act[k].time = (((ph % 1) + 1) % 1) * d; };
  let t = Math.random() * 10, phase = Math.random(), kick = 0, flash = false, hitT = 0, crouchAmt = 0, sprintAmt = 0, dying = false, dieT = 0, legYaw = 0, gait = 0;
  const last = new THREE.Vector3(NaN, 0, 0);
  let vx = 0, vz = 0, firstFrame = true;
  const tmpSh = new THREE.Vector3(), tmpHand = new THREE.Vector3(), tmpEl = new THREE.Vector3();
  const poleLeft = new THREE.Vector3(-0.6, -0.8, 0.5), poleRight = new THREE.Vector3(0.6, -0.8, 0.5);
  const wristR = new THREE.Vector3(0.015, -0.03, 0.075), wristL = new THREE.Vector3(-0.035, -0.038, 0.065);
  const tri = (x, a, b, c) => clamp(x <= b ? (x - a) / (b - a) : (c - x) / (c - b), 0, 1);

  const legs = ['l','r'].map(side => {
    const hip = bone('thigh_' + side), knee = bone('calf_' + side), ankle = bone('foot_' + side);
    hip.getWorldPosition(tmpSh);
    const sole = ankle.getWorldPosition(new THREE.Vector3()).y;
    return { hip, knee, ankle, sole, point:new THREE.Vector3(), floor:NaN, anchor:new THREE.Vector3(NaN,0,0), side: Math.sign(group.worldToLocal(tmpSh).x), rest: ankle.getWorldQuaternion(new THREE.Quaternion()) };
  });
  const idle={}, stance={value:0,velocity:0}, pelvisDrop={value:0,velocity:0};
  // The mixer skips writes for unchanged tracks. Restore the sampled rotation
  // before mixing so additive lean and IK never build up on held frames.
  const corrected=[...spineBones,headBone,...legs.flatMap(l=>[l.hip,l.knee,l.ankle]),
    ...arms.flatMap(a=>[a.up,a.lo,a.hand])].map(b=>({b,q:b.quaternion.clone()}));
  let slideAmt = 0, leanSide = 0, leanForward = 0, direction = 1;
  let airborne = 0, landing = 0, previousY = 0;
  const lean = new THREE.Quaternion(), leanAxis = new THREE.Vector3();
  const kneePole = new THREE.Vector3(), slideTarget = new THREE.Vector3(), footQ = new THREE.Quaternion();
  function poseSlide(yaw) {
    // Extend one foot and tuck the other. Blend back toward the
    // level boot orientation from the bind pose as the heels plant.
    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    for (const { hip, knee, ankle, side, rest } of legs) {
      hip.getWorldPosition(tmpSh); group.worldToLocal(tmpSh);
      ankle.getWorldPosition(tmpHand); group.worldToLocal(tmpHand);
      ankle.getWorldQuaternion(footQ);
      group.getWorldQuaternion(_wq).multiply(_yq.setFromAxisAngle(UP, -yaw)).multiply(rest);
      footQ.slerp(_wq, slideAmt);
      const reach = side > 0 ? .72 : .21;
      tmpHand.lerp(slideTarget.set(sn * reach + cs * side * .18, .115, -cs * reach + sn * side * .18), slideAmt);
      kneePole.set(sn + side * .38 * cs, 1, -cs + side * .38 * sn);
      ik(tmpSh, tmpHand, knee.position.length(), ankle.position.length(), kneePole, tmpEl);
      aimBone(hip, knee, group.localToWorld(tmpEl));
      aimBone(knee, ankle, group.localToWorld(tmpHand));
      knee.getWorldQuaternion(_pq);
      ankle.quaternion.copy(_pq.invert().multiply(footQ));
    }
  }

  function animate(dt, speedIn = 0, crouching = false, sliding = false, grounded = true, vertical = 0, groundAt = null, floorY = group.position.y) {
    dt = Math.min(dt, .125);
    t += dt;
    if (Number.isNaN(last.x) || firstFrame) { last.copy(group.position); firstFrame = false; }
    const dx = (group.position.x - last.x) / Math.max(dt, 1e-4), dz = (group.position.z - last.z) / Math.max(dt, 1e-4);
    last.copy(group.position);
    const yaw = group.rotation.y, cs = Math.cos(yaw), sn = Math.sin(yaw);
    const lvx = dx * cs - dz * sn, lvz = dx * sn + dz * cs; // right, back (in body space)
    const previousSide=vx;
    const k = 1 - Math.exp(-32 * dt);
    vx += (clamp(lvx, -14, 14) - vx) * k; vz += (clamp(lvz, -14, 14) - vz) * k;
    const speed = Math.hypot(vx, vz);
    group.updateWorldMatrix(true, false);

    for(const {b,q} of corrected) b.quaternion.copy(q);
    if (dying) { // play the fall once, then lie there
      dieT += dt;
      for (const key of Object.keys(act)) setW(key, key === 'death' ? 1 : 0);
      const d = act.death.getClip().duration;
      act.death.time = Math.min(dieT * 1.35, d - 0.02);
      mixer.update(0);
      shadow.material.opacity = 1 - sstep(0, 0.8, dieT) * 0.6;
      if (dieT > 3.2) group.visible = false;
      return;
    }

    if (grounded && airborne>.1 && previousY < -3) landing=clamp(-previousY/9,0,1);
    previousY=grounded ? 0 : vertical;
    landing*=Math.exp(-12*dt);
    airborne+=((grounded ? 0 : 1)-airborne)*(1-Math.exp(-16*dt));
    const oldCrouch=crouchAmt;
    slideAmt += (Number(sliding)-slideAmt)*(1-Math.exp(-(sliding?24:15)*dt));
    crouchAmt=settle(stance,crouching || sliding ? 1 : 0,sliding ? 40 : 28,dt);
    const motion = Math.min(14,Math.hypot(dx,dz));
    gait += (motion-gait)*(1-Math.exp(-23*dt));
    const sprinting = sstep(7.3,9.6,gait)*(1-crouchAmt);
    sprintAmt += (sprinting-sprintAmt)*(1-Math.exp(-13*dt));
    // The legs line up with the direction of travel, give or take half a turn: running backwards or changing strafe
    // side plays the same cycle the other way instead of spinning the hips round. The hips turn at most 60 degrees.
    if (speed > 0.35) {
      let want = Math.atan2(vx, -vz);
      if (want > Math.PI / 2) want -= Math.PI; else if (want < -Math.PI / 2) want += Math.PI;
      // Near a pure strafe, tiny changes in velocity can flip the chosen
      // axis by 180 degrees. Keep the planted side until travel is clear.
      if (Math.abs(vz) < speed * .16 && Math.abs(legYaw) > .5) want = Math.sign(legYaw) * 1.05;
      legYaw += (clamp(want, -1.05, 1.05) - legYaw) * (1 - Math.exp(-20 * dt));
    } else legYaw *= Math.exp(-10 * dt);
    const hipYaw = clamp(legYaw, -1.05, 1.05);
    const along = vx * Math.sin(hipYaw) - vz * Math.cos(hipYaw); // speed along the way the legs point (negative = backwards)
    // blend: idle - walk - jog - sprint by speed, and the crouched pair
    const wIdle = clamp(1 - gait / GAIT[1], 0, 1), wWalk = tri(gait, GAIT[0], GAIT[1], GAIT[2]), wJog = tri(gait, GAIT[1], GAIT[2], GAIT[3]), wSprint = clamp((gait - GAIT[2]) / (GAIT[3] - GAIT[2]), 0, 1);
    const sum = wIdle + wWalk + wJog + wSprint || 1, st = (1 - crouchAmt) / sum;
    const cMove = sstep(.05,1.65,gait) * (1 - slideAmt);
    setW('idle', wIdle * st); setW('walk', wWalk * st); setW('jog', wJog * st); setW('sprint', wSprint * st);
    setW('crouchIdle', crouchAmt * (1 - cMove)); setW('crouchFwd', crouchAmt * cMove); setW('death', 0);
    // Advance by distance travelled even when the hips are still catching
    // up with a turn. Freeze the stride while gliding.
    if (Math.abs(along)>.15) direction = Math.sign(along);
    const travel = Math.min(motion,gait+2.5);
    phase += direction*cadence(travel,crouchAmt)*(1-slideAmt)*(1-.94*airborne)*dt;
    for (const key of ['walk', 'jog', 'sprint', 'crouchFwd']) setT(key, phase + PHASE0[key]);
    setT('idle', t / act.idle.getClip().duration); setT('crouchIdle', t / act.crouchIdle.getClip().duration);
    model.rotation.y = Math.PI - hipYaw;
    const quiet=(1-sstep(.06,1.5,gait))*(1-airborne)*(1-slideAmt)*(1-.68*crouchAmt);
    idlePose(id,t,quiet,idle);
    model.position.set(idle.shift,idle.rise-.125*slideAmt-.062*landing,0);
    mixer.update(0);
    for(const {b,q} of corrected) q.copy(b.quaternion);
    if (slideAmt > .005) poseSlide(hipYaw);
    // Work in world space for support sampling. Keep a swinging foot high
    // above the tread, and move the pelvis down when one leg needs more reach.
    const terrain=groundAt && grounded && slideAmt<.05;
    const forward=Math.sin(hipYaw), front=Math.cos(hipYaw);
    let drop=0;
    for(const leg of legs) {
      if(!terrain) { leg.floor=leg.anchor.x=NaN; continue; }
      const p=leg.ankle.getWorldPosition(leg.point);
      // Settle each foot in world space once stationary. Release the
      // contact during a turn or stance change to avoid twisting knees.
      const anchor=leg.anchor;
      if(gait>.35 || Math.abs(stance.velocity)>.32 || airborne>.08 || slideAmt>.01) anchor.x=NaN;
      else {
        if(!Number.isFinite(anchor.x) || Math.hypot(anchor.x-p.x,anchor.z-p.z)>.085) anchor.copy(p);
        p.x=anchor.x; p.z=anchor.z;
      }
      const floor=groundAt(p.x,p.z,floorY);
      if(!Number.isFinite(leg.floor) || Math.abs(leg.floor-floor)>.65) leg.floor=floor;
      // Clear a rising edge quickly, lower the heel more gradually on descent.
      leg.floor+=(floor-leg.floor)*(1-Math.exp(-(floor>leg.floor ? 56 : 24)*dt));
      const gap=p.y-group.position.y-leg.sole-model.position.y;
      leg.plant=1-sstep(.025,.145,gap);
      leg.offset=leg.floor-group.position.y;
      drop=Math.min(drop,leg.offset*leg.plant);
    }
    const sink=settle(pelvisDrop,Math.max(-.32,drop)*(1-airborne),32,dt);
    model.position.y+=sink;
    if ((terrain || airborne>.01 || landing>.01) && slideAmt<.05) {
      const lift=sstep(-7,3,vertical);
      for(const leg of legs) {
        const {hip,knee,ankle,side,rest,sole}=leg;
        hip.getWorldPosition(tmpSh); group.worldToLocal(tmpSh);
        ankle.getWorldPosition(tmpHand); group.worldToLocal(tmpHand);
        const reach=side*(.1+.19*lift);
        slideTarget.set(forward*reach+front*side*.13,sole+lift*(side>0?.24:.15),-front*reach+forward*side*.13);
        ankle.getWorldQuaternion(footQ);
        let flatten=airborne*(1-.6*lift);
        if(terrain) {
          if(Number.isFinite(leg.anchor.x)) {
            group.worldToLocal(leg.point);
            tmpHand.x=leg.point.x; tmpHand.z=leg.point.z;
          }
          const plant=leg.plant;
          const base=sole+leg.offset;
          const swing=Math.max(0,tmpHand.y-sole-model.position.y);
          tmpHand.y=base+(1-plant)*swing;
          flatten+=plant*(1-airborne);
        }
        tmpHand.lerp(slideTarget,airborne);
        kneePole.set(forward+side*.14*front,.45,-front+side*.14*forward);
        group.getWorldQuaternion(_wq).multiply(_yq.setFromAxisAngle(UP,-hipYaw)).multiply(rest);
        footQ.slerp(_wq,flatten);
        ik(tmpSh,tmpHand,knee.position.length(),ankle.position.length(),kneePole,tmpEl);
        aimBone(hip,knee,group.localToWorld(tmpEl));
        aimBone(knee,ankle,group.localToWorld(tmpHand));
        knee.getWorldQuaternion(_pq);
        ankle.quaternion.copy(_pq.invert().multiply(footQ));
      }
    }
    // Transfer weight into a start, brake or side step without tilting the
    // feet. Spread the upper-body motion over the spine after the clip blend.
    const beat = Math.sin(phase * 2 * Math.PI);
    const weight = sstep(.2,3,gait)*(1-slideAmt);
    const shift = clamp((crouchAmt-oldCrouch)/Math.max(dt,.001),-6,6);
    const cut=clamp((vx-previousSide)/Math.max(dt,.001)/48,-1,1);
    const balance = (clamp(vx/7,-1,1)*.16 + cut*.095)*(1-.6*airborne)*(1-.55*crouchAmt)
      + beat*weight*(.022+.022*crouchAmt) - idle.shift*1.3;
    const drive = clamp(-vz/8,-1,1)*.07 + clamp((speedIn-gait)/7,-1,1)*.075
      + .04*sprintAmt + shift*.012 - .15*slideAmt + landing*.115 - .065*crouchAmt;
    leanSide += (balance-leanSide)*(1-Math.exp(-14*dt));
    leanForward += (drive-leanForward)*(1-Math.exp(-16*dt));
    leanAxis.set(-leanForward*cs-leanSide*sn,0,leanForward*sn-leanSide*cs);
    const amount=leanAxis.length();
    lean.setFromAxisAngle(leanAxis.normalize(),amount/3);
    if (Math.abs(hipYaw)>.001 || amount>.001)
      for (const sb of spineBones) turnBone(sb,hipYaw/3,lean);

    if (quiet>.001 || Math.abs(leanSide)>.001 || crouchAmt>.001) {
      // Counterbalance the torso; keep the gaze steadier through a strafe.
      const roll=idle.roll+.45*leanSide;
      const pitch=idle.pitch+.24*crouchAmt*(1-slideAmt);
      leanAxis.set(pitch*cs+roll*sn,0,-pitch*sn+roll*cs);
      const angle=leanAxis.length();
      lean.setFromAxisAngle(leanAxis.normalize(),angle);
      turnBone(headBone,idle.yaw,lean);
    }

    // gun: carried in front of the chest (so it follows the body's bob and crouch), lowered when sprinting, kicks when firing
    hitT = Math.max(0, hitT - dt * 4);
    kick = Math.max(0, kick - dt * 9);
    const hold = HOLD[gunId];
    chest.getWorldPosition(_p0); group.worldToLocal(_p0);
    const cx = _p0.x * 0.8, cy = _p0.y - chestRest.y, cz = _p0.z - chestRest.z;
    gunHolder.position.set(hold.p[0] + 0.06 + cx, hold.p[1] + 0.85 + cy - sprintAmt * 0.13 - hitT * 0.03, hold.p[2] - 0.02 + cz + kick * 0.05 + sprintAmt * 0.06);
    gunHolder.rotation.set(-sprintAmt * 0.55 + kick * 0.08 + Math.sin(t * 1.8) * 0.004, hold.yaw + sprintAmt * 0.35, 0);
    gunHolder.updateMatrix();
    for (let i = 0; i < 2; i++) {
      const A = arms[i];
      A.up.getWorldPosition(tmpSh); group.worldToLocal(tmpSh);
      if (i === 0 && gun.hands === 1) tmpHand.set(-0.22, chestRest.y - 0.25 + cy, -0.1);
      else tmpHand.copy(i ? gun.grip : gun.fore).add(i ? wristR : wristL).applyMatrix4(gunHolder.matrix); // the wrist sits just behind / under the grip
      ik(tmpSh, tmpHand, A.l1, A.l2, i ? poleRight : poleLeft, tmpEl);
      aimBone(A.up, A.lo, group.localToWorld(tmpEl));
      aimBone(A.lo, A.hand, group.localToWorld(tmpHand));
      if (A.palm && (i || gun.hands === 2)) {
        tmpHand.copy(i ? gun.grip : gun.fore).applyMatrix4(gunHolder.matrix);
        aimBone(A.hand, A.palm, group.localToWorld(tmpHand));
      }
    }
    if (extra.tails) extra.tails.forEach((m, i) => { m.rotation.x = -0.2 - clamp(speed / 6, 0, 1) * 0.45 + Math.sin(t * 8 + i * 1.7) * 0.15; m.rotation.y = Math.sin(t * 5 + i) * 0.12; });
    if (extra.led) extra.led.scale.setScalar(0.8 + Math.sin(t * 5) * 0.3);
  }

  return {
    group, hitBody, hitHead, gunMesh: gunHolder, gunStrip: { scale: { x: 1 }, material: { color: { set() { return { multiplyScalar() {} }; } } } },
    animate,
    setFlash(on) { if (on && !flash) hitT = 1; flash = on; kit.uFlash.value = on ? 0.5 : 0; },
    kick() { kick = 1; },
    setWeapon,
    die() { if (dying) return; model.position.set(0,0,0); dying = true; dieT = 0; group.visible = true; gunHolder.visible = false; },
    revive() {
      stance.value=stance.velocity=pelvisDrop.value=pelvisDrop.velocity=0;
      for(const l of legs) l.floor=l.anchor.x=NaN;
      direction=1;
      airborne=landing=previousY=leanSide=leanForward=0;
      slideAmt = vx = vz = gait = legYaw = crouchAmt = sprintAmt = 0;
      shadow.material.opacity = 1;
      dying = false; dieT = 0; group.visible = true; gunHolder.visible = true; firstFrame = true;
    },
    get dying() { return dying; },
  };
}

export function buildAvatar(id, accent) {
  if (RIG) { try { return buildRigged(id, accent); } catch (e) { console.warn('rigged operator failed', e); RIG = null; } }
  return buildProcedural(id, accent);
}
