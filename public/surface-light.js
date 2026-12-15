import * as THREE from 'three';

// Sample once on static surfaces, in world coordinates so adjacent tiles agree.
export function makeSurfaceLight(map) {
  const { env, wallHeight, size } = map;
  const indoor = !env.openSky && !env.openSide;
  const spill = env.signs.map(([, color, x, y, z]) => ({ x, y, z, color: new THREE.Color(color) }));
  for (const [x,z,color] of env.lamps || []) spill.push({x,y:3.75,z,color:new THREE.Color(color).multiplyScalar(.72)});
  const cover = map.boxes.filter(b=>b.roof);
  const panelPitch = (size + 2) / (size / 4.8);
  const panel = (v) => Math.cos(2 * Math.PI * ((v + size / 2 + 1) / panelPitch - 0.25));
  const tint = new THREE.Color();
  const materials = new Map();

  return function shade(mesh) {
    const geo = mesh.geometry;
    const p = geo.attributes.position;
    const colors = new Float32Array(3 * p.count);
    const point = new THREE.Vector3();
    mesh.updateMatrix();
    for (let i = 0; i < p.count; i++) {
      const { x, y, z } = point.fromBufferAttribute(p, i).applyMatrix4(mesh.matrix);
      const base = geo.type === 'PlaneGeometry' ? 1 : 1 - 0.34 * Math.exp(-Math.abs(y) / 0.8);
      tint.setScalar(base);
      if (!indoor && y < 1) {
        for (const b of cover) {
          const gap = Math.max(Math.abs(x-b.x)-b.w/2, Math.abs(z-b.z)-b.d/2);
          if (gap >= 1.3) continue;
          const shade = 1-THREE.MathUtils.smoothstep(gap,-.65,1.3);
          tint.multiplyScalar(1-.24*shade);
          tint.b += .03*shade;
          break;
        }
      }
      if (indoor) {
        // Plane faces down, so the lit quarter of the ceiling texture is at +Z.
        const pool = (1 + panel(x)) * (1 + panel(-z)) * 0.25;
        const falloff = 1 - 0.25 * Math.exp(-Math.abs(wallHeight - y) / 0.65);
        tint.multiplyScalar((0.91 + 0.4 * pool) * falloff);
      }
      for (const light of spill) {
        const d2 = (x - light.x) ** 2 + (z - light.z) ** 2 + (y - light.y) ** 2;
        if (d2 >= 36) continue;
        const k = 1.65 * (1 - d2 / 36) ** 2 / (1 + 0.2 * d2);
        tint.r += light.color.r * k;
        tint.g += light.color.g * k;
        tint.b += light.color.b * k;
      }
      tint.toArray(colors, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    // Some wall materials are also used by unsubdivided props.
    const mat = mesh.material;
    if (!materials.has(mat)) {
      const lit = mat.clone();
      lit.vertexColors = true;
      materials.set(mat, lit);
    }
    mesh.material = materials.get(mat);
  };
}
