// First-person gun models. Three sets, picked in the menu ("Gun set"):
//   tactical (default) realistic guns made in Blender (the weapon pack in BlenderEnviornments/WeaponPack, re-exported
//            small by tools/blender/shrink_weapons.py into models/guns3): VX4 carbine, KR47 rifle, MX9 SMG, LR7
//            sniper, P9 pistol and a combat knife, each rigged with fire / reload / inspect animations. Guns the
//            pack has no model for (shotgun, hand cannon) use the classic ones.
//   classic  Quaternius's "Ultimate Gun Pack" (CC0, https://quaternius.itch.io), wearing the game's own textured
//            gunmetal, steel, polymer and wood, with a thin light strip in the weapon's colour.
//   future   niko-3d-models' "Free futuristic weapon assets" (https://niko-3d-models.itch.io): armour panels, a dark
//            frame and glowing strips.
// Each model is scaled and placed to match the procedural gun it replaces, and reports where its sights are (for
// aiming down sights) and where the muzzle is. Gun skins recolour both sets.
import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const draco = new DRACOLoader().setDecoderPath(import.meta.resolve ? import.meta.resolve('three/addons/libs/draco/gltf/') : '/three/examples/jsm/libs/draco/gltf/');

export const GUN_STYLES = [{ id: 'tactical', name: 'Tactical' }, { id: 'classic', name: 'Classic' }, { id: 'future', name: 'Futuristic' }];

// optic: a red-dot ring on top (classic) / an on-screen dot while aiming. flip: the model faces backwards in its pack.
// wood: the dark furniture of this gun is wood.
const PACKS = {
  tactical: { rifle: { thick: 1.4 }, burst: { thick: 1.4 }, smg: { optic: true, thick: 1.4 }, sniper: { thick: 1.35 }, pistol: { thick: 1.25 }, knife: { thick: 1.2 } },
  classic: {
    rifle: { file: 'AssaultRifle2_1', optic: true }, burst: { file: 'AssaultRifle2_3', optic: true },
    smg: { file: 'SubmachineGun_3', optic: true }, shotgun: { file: 'Shotgun_1', wood: true },
    sniper: { file: 'SniperRifle_1' }, pistol: { file: 'Pistol_5' }, cannon: { file: 'Pistol_4' },
  },
  future: {
    rifle: { optic: true }, burst: { optic: true }, smg: { optic: true },
    shotgun: {}, sniper: {}, pistol: { flip: true }, cannon: { flip: true },
  },
};
// Which of the game's gun materials each of the classic pack's materials becomes.
const CLASSIC_MATS = {
  Black: 'poly', Main: 'poly', Green: 'poly', MainDark: 'dark', DarkMetal: 'dark',
  MainLight: 'metal', Metal: 'metal', Grey: 'metal', LightMetal: 'steel', Glass: 'glass',
};

const PANEL = 0x8a919d;
const frameMat = new THREE.MeshStandardMaterial({ color: 0x1b1d23, roughness: 0.5, metalness: 0.55 });
const vmPanel = new THREE.MeshStandardMaterial({ color: PANEL, roughness: 0.42, metalness: 0.5 });
const vmGlow = {}; // id -> { m, c }: the futuristic set's light strips
const glowMat = (c, k = 1.5) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });

const files = {};
const loadFile = (style, id) => (files[style + id] ??= style === 'classic'
  ? new OBJLoader().loadAsync(`./models/guns/${PACKS.classic[id].file}.obj`)
  : style === 'tactical' ? new GLTFLoader().setDRACOLoader(draco).loadAsync(`./models/guns3/${id}.glb`)
  : new GLTFLoader().loadAsync(`./models/guns2/${id}.glb`).then((g) => g.scene));

// Texture coordinates for a model that has none: each face is projected along the axis it faces most (like wrapping
// a box), at `perUnit` texture repeats per unit, so the grain keeps its real size on every part.
function boxProject(geo, perUnit) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.subVectors(b, a).cross(c.clone().sub(a));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? a : k === 1 ? b : c;
      const [s, t] = ax >= ay && ax >= az ? [v.z, v.y] : ay >= az ? [v.x, v.z] : [v.x, v.y];
      uv[(i + k) * 2] = s * perUnit; uv[(i + k) * 2 + 1] = t * perUnit;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals(); // per face (not indexed), so the low-poly shapes stay crisp
  return g;
}

// Scale and move `holder` so it is as long as `box`, centred sideways, with the same top and the same back end.
function fit(holder, box) {
  holder.updateMatrixWorld(true);
  let nb = new THREE.Box3().setFromObject(holder, true);
  holder.scale.multiplyScalar((box.max.z - box.min.z) / (nb.max.z - nb.min.z));
  holder.updateMatrixWorld(true);
  nb = new THREE.Box3().setFromObject(holder, true);
  holder.position.x += -(nb.min.x + nb.max.x) / 2;
  holder.position.y += box.max.y - nb.max.y;
  holder.position.z += box.max.z - nb.max.z;
  holder.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(holder, true);
}
// The box of a procedural gun in its own space (it may be hidden or sitting somewhere in the scene).
function ownBox(old) {
  const keep = [old.parent, old.position.clone(), old.quaternion.clone(), old.scale.clone(), old.visible];
  if (old.parent) old.parent.remove(old);
  old.position.set(0, 0, 0); old.quaternion.identity(); old.scale.setScalar(1); old.visible = true;
  old.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(old, true);
  old.position.copy(keep[1]); old.quaternion.copy(keep[2]); old.scale.copy(keep[3]); old.visible = keep[4];
  if (keep[0]) keep[0].add(old);
  return b;
}

// old: the procedural gun being replaced. ctx: { colors, mats: { metal, dark, steel, poly, wood, glass }, accent(color) }.
async function loadOne(style, id, old, ctx) {
  const def = PACKS[style][id];
  const file = await loadFile(style, id);
  const obj = style === 'tactical' ? file.scene : file.clone(true); // a skinned gun is used as loaded (loaded once per set)
  const group = new THREE.Group(), holder = new THREE.Group();
  holder.add(obj); group.add(holder);
  if (style === 'classic') holder.rotation.y = Math.PI / 2; // this pack's guns point along +x; ours point along -z
  if (def.flip) holder.rotation.y = Math.PI;
  const s = old.scale.x, ob = ownBox(old);
  ob.min.multiplyScalar(s); ob.max.multiplyScalar(s); // some procedural guns are scaled as a whole
  let nb = fit(holder, ob);
  if (def.thick) { // the real-proportioned guns look skinny at the slot's length: fatten the cross-section
    holder.scale.x *= def.thick; holder.scale.y *= def.thick;
    nb = fit(holder, ob);
  }
  const len = nb.max.z - nb.min.z;

  if (style === 'classic') {
    const M = ctx.mats, perUnit = 1 / (0.12 * holder.scale.x);
    obj.traverse((m) => {
      if (!m.isMesh) return;
      const names = Array.isArray(m.material) ? m.material.map((x) => x.name) : [m.material.name];
      const pick = (n) => (def.wood && n === 'Black' ? M.wood : M[CLASSIC_MATS[n] || 'metal']);
      m.geometry = boxProject(m.geometry, perUnit);
      m.material = Array.isArray(m.material) ? names.map(pick) : pick(names[0]);
    });
  } else if (style === 'tactical') { // keep its own textures; play its animations
    obj.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; m.castShadow = false; } });
    const mixer = new THREE.AnimationMixer(obj), actions = {};
    for (const clip of file.animations) actions[clip.name.split('_').slice(1).join('_').toLowerCase()] = mixer.clipAction(clip);
    group.userData.anim = { mixer, actions };
  } else {
    vmGlow[id] ??= { m: glowMat(ctx.colors[id]), c: ctx.colors[id] };
    obj.traverse((m) => {
      if (m.isMesh) m.material = m.material.name === 'lights' ? vmGlow[id].m : m.material.name === 'dark' ? frameMat : vmPanel;
    });
  }

  // Sight line: just over the highest point along the centre line, so the gun never blocks the view when aiming.
  // Also measure how wide the body is around the middle, for the light strip.
  const v = new THREE.Vector3();
  let top = -Infinity, side = 0;
  const z0 = nb.max.z - len * 0.62, z1 = nb.max.z - len * 0.4, yMid = nb.max.y - (nb.max.y - nb.min.y) * 0.3;
  obj.traverse((m) => {
    if (!m.isMesh) return;
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      if (v.z < nb.max.z - len * 0.25 && Math.abs(v.x) < 0.015 && v.y > top) top = v.y; // ignore the stock
      if (v.z > z0 - 0.05 && v.z < z1 + 0.05 && Math.abs(v.y - yMid) < 0.03) side = Math.max(side, Math.abs(v.x));
    }
  });
  if (!Number.isFinite(top) || style === 'future') top = nb.max.y; // the futuristic guns are tallest at the back
  let sightY = top + (style === 'future' ? 0.02 : 0.005); // the chunky futuristic guns sit a little lower when aiming

  if (style === 'classic') {
    if (side > 0.005) { // a thin light strip down each side, in the weapon's colour (gun skins recolour it)
      const strip = new THREE.BoxGeometry(0.002, 0.005, z1 - z0), mat = ctx.accent(ctx.colors[id]);
      for (const sx of [-1, 1]) { const m = new THREE.Mesh(strip, mat); m.position.set(sx * (side + 0.0005), yMid, (z0 + z1) / 2); group.add(m); }
    }
    if (def.optic) { // a compact red-dot sight on the top rail: an open ring you look through
      const r = 0.024, z = nb.max.z - len * 0.42;
      const ringMat = ctx.mats.dark.clone(); ringMat.side = THREE.DoubleSide;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.05, 20, 1, true), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, top + 0.012 + r, z);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.016, 0.05), ctx.mats.dark);
      base.position.set(0, top + 0.006, z);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(r * 0.95, 20), new THREE.MeshStandardMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.2, depthWrite: false }));
      lens.position.set(0, top + 0.012 + r, z - 0.024);
      group.add(ring, base, lens);
      sightY = top + 0.012 + r;
    }
  }
  group.userData.muzzle = nb.min.z;
  return { group, sightY, optic: !!def.optic };
}

const packs = {};
// Returns { id: { group, sightY, optic } } for one set. Loaded once; asking again gives the same objects.
export function loadGunPack(style, models, ctx) {
  if (!PACKS[style]) style = 'tactical';
  return (packs[style] ??= (async () => {
    const out = style === 'tactical' ? { ...(await loadGunPack('classic', models, ctx)) } : {}; // classic fills the gaps
    await Promise.all(Object.keys(PACKS[style]).map(async (id) => {
      if (!models[id]) return;
      try { out[id] = await loadOne(style, id, models[id], ctx); } catch (err) { console.warn('gun pack: could not load', style, id, err); }
    }));
    return out;
  })());
}

// Skins on the futuristic set: c = glow colour for every gun (default: each gun's own colour), panel = armour tint.
export function tintGunPack(c, panel) {
  for (const g of Object.values(vmGlow)) g.m.color.set(c ?? g.c).multiplyScalar(1.5);
  vmPanel.color.set(panel ?? PANEL);
}
