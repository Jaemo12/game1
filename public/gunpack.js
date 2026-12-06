// First-person gun models from Quaternius's "Ultimate Gun Pack" (CC0, https://quaternius.itch.io/50-lowpoly-guns).
// Each model is scaled and placed to match the procedural gun it replaces, gets our own lit materials (the pack's
// colours are near-black), and reports where its sights are (for aiming down sights) and where the muzzle is.
import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

// Which pack model stands in for which of our guns. extraY / extraZ nudge the sight line if needed.
export const GUN_PACK = {
  rifle: { file: 'AssaultRifle2_1', optic: true },
  burst: { file: 'AssaultRifle2_3', optic: true },
  smg: { file: 'SubmachineGun_3', optic: true },
  shotgun: { file: 'Shotgun_1' },
  sniper: { file: 'SniperRifle_1' },
  pistol: { file: 'Pistol_5' },
  cannon: { file: 'Pistol_4' },
};

const MATS = {
  Black: { color: 0x26282d, roughness: 0.55, metalness: 0.45 },
  Main: { color: 0x2a2d33, roughness: 0.55, metalness: 0.45 },
  MainDark: { color: 0x1d1f24, roughness: 0.6, metalness: 0.4 },
  MainLight: { color: 0x41454d, roughness: 0.5, metalness: 0.5 },
  Grey: { color: 0x3e4148, roughness: 0.5, metalness: 0.55 },
  DarkMetal: { color: 0x3a3c40, roughness: 0.4, metalness: 0.8 },
  Metal: { color: 0x4a4d52, roughness: 0.4, metalness: 0.7 },
  LightMetal: { color: 0x6a6d74, roughness: 0.4, metalness: 0.7 },
  Glass: { color: 0x0c1424, roughness: 0.05, metalness: 0.9 },
  Green: { color: 0x4a5a3a, roughness: 0.7, metalness: 0.1 },
};
const matCache = {};
const matFor = (name) => (matCache[name] ??= new THREE.MeshStandardMaterial({ ...(MATS[name] || MATS.Main), flatShading: true }));

// old: the procedural gun group being replaced (used for size and placement). Returns { group, sightY, muzzle }.
async function loadOne(id, old) {
  const obj = await new OBJLoader().loadAsync(`./models/guns/${GUN_PACK[id].file}.obj`);
  const group = new THREE.Group();
  const holder = new THREE.Group();
  holder.add(obj);
  group.add(holder);
  obj.traverse((m) => {
    if (!m.isMesh) return;
    const names = Array.isArray(m.material) ? m.material.map((x) => x.name) : [m.material.name];
    m.material = Array.isArray(m.material) ? names.map(matFor) : matFor(names[0]);
  });
  holder.rotation.y = Math.PI / 2; // the pack's guns point along +x; ours point along -z
  // Size and place it like the old gun: same length, same back end, same top.
  old.updateMatrixWorld(true);
  const prevVisible = old.visible; old.visible = true;
  const ob = new THREE.Box3().setFromObject(old, true).applyMatrix4(old.matrixWorld.clone().invert()); // in the old gun's own space
  old.visible = prevVisible;
  group.updateMatrixWorld(true);
  let nb = new THREE.Box3().setFromObject(holder, true);
  const s = (ob.max.z - ob.min.z) / (nb.max.z - nb.min.z);
  holder.scale.setScalar(s);
  group.updateMatrixWorld(true);
  nb = new THREE.Box3().setFromObject(holder, true);
  holder.position.set(-(nb.min.x + nb.max.x) / 2, ob.max.y - nb.max.y, ob.max.z - nb.max.z);
  group.updateMatrixWorld(true);
  nb = new THREE.Box3().setFromObject(holder, true);
  // Sight line: just over the highest point along the centre line, so the gun never blocks the view when aiming.
  const len = nb.max.z - nb.min.z, v = new THREE.Vector3();
  let top = -Infinity;
  obj.traverse((m) => {
    if (!m.isMesh) return;
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      if (v.z < nb.max.z - len * 0.25 && Math.abs(v.x) < 0.015 && v.y > top) top = v.y; // ignore the stock
    }
  });
  if (!Number.isFinite(top)) top = nb.max.y;
  let sightY = top + 0.004;
  if (GUN_PACK[id].optic) { // a compact red-dot sight on the top rail: an open ring you look through
    const dark = matFor('MainDark'), r = 0.024, z = nb.max.z - len * 0.42;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.05, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, top + 0.012 + r, z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.016, 0.05), dark);
    base.position.set(0, top + 0.006, z);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(r * 0.95, 20), new THREE.MeshStandardMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.2, depthWrite: false }));
    lens.position.set(0, top + 0.012 + r, z - 0.024);
    group.add(ring, base, lens);
    sightY = top + 0.012 + r;
  }
  group.userData.muzzle = nb.min.z;
  return { group, sightY: sightY + (GUN_PACK[id].extraY || 0), optic: !!GUN_PACK[id].optic };
}

export async function loadGunPack(models) {
  const out = {};
  await Promise.all(Object.keys(GUN_PACK).map(async (id) => {
    if (!models[id]) return;
    try { out[id] = await loadOne(id, models[id]); } catch (err) { console.warn('gun pack: could not load', id, err); }
  }));
  return out;
}
