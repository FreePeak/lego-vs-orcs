import * as THREE from 'three';

const MAT = {};
function mat(color) {
  if (!MAT[color]) MAT[color] = new THREE.MeshLambertMaterial({ color });
  return MAT[color];
}
export const geoCache = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
};
export function part(geo, color, sx, sy, sz, x, y, z) {
  const m = new THREE.Mesh(geoCache[geo], mat(color));
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
}
// Blocky minifig-like soldier. Returns group with userData.limb refs for wobble.
export function makeMinifig(bodyColor, legColor, handColor) {
  const g = new THREE.Group();
  const torso = part('box', bodyColor, 0.62, 0.6, 0.36, 0, 0.92, 0);
  const head = part('cyl', '#ffdb5c', 0.42, 0.42, 0.42, 0, 1.44, 0);
  head.rotation.y = Math.PI / 4; // square-ish brick head
  const armL = part('box', bodyColor, 0.18, 0.52, 0.2, -0.44, 0.98, 0);
  const armR = part('box', bodyColor, 0.18, 0.52, 0.2, 0.44, 0.98, 0);
  armL.geometry = armR.geometry;
  const handL = part('cyl', handColor, 0.16, 0.16, 0.16, -0.44, 0.66, 0);
  const handR = part('cyl', handColor, 0.16, 0.16, 0.16, 0.44, 0.66, 0);
  const legL = part('box', legColor, 0.26, 0.62, 0.32, -0.17, 0.31, 0);
  const legR = part('box', legColor, 0.26, 0.62, 0.32, 0.17, 0.31, 0);
  g.add(torso, head, armL, armR, handL, handR, legL, legR);
  g.userData.limbs = { armL, armR, legL, legR };
  return g;
}
// Green wobbly orc: bulkier, angry brows, tiny brain
export function makeOrc(scale = 1) {
  const g = new THREE.Group();
  const s = scale;
  const torso = part('box', '#4caf50', 0.8 * s, 0.72 * s, 0.5 * s, 0, 1.02 * s, 0);
  const head = part('box', '#66bb6a', 0.55 * s, 0.48 * s, 0.5 * s, 0, 1.62 * s, 0);
  const brow = part('box', '#2e7d32', 0.56 * s, 0.1 * s, 0.1 * s, 0, 1.7 * s, 0.24 * s);
  const tuskL = part('box', '#ffffff', 0.07 * s, 0.14 * s, 0.07 * s, -0.15 * s, 1.46 * s, 0.22 * s);
  const tuskR = part('box', '#ffffff', 0.07 * s, 0.14 * s, 0.07 * s, 0.15 * s, 1.46 * s, 0.22 * s);
  const armL = part('box', '#4caf50', 0.24 * s, 0.58 * s, 0.26 * s, -0.55 * s, 1.05 * s, 0);
  const armR = part('box', '#4caf50', 0.24 * s, 0.58 * s, 0.26 * s, 0.55 * s, 1.05 * s, 0);
  const legL = part('box', '#388e3c', 0.3 * s, 0.66 * s, 0.34 * s, -0.2 * s, 0.33 * s, 0);
  const legR = part('box', '#388e3c', 0.3 * s, 0.66 * s, 0.34 * s, 0.2 * s, 0.33 * s, 0);
  g.add(torso, head, brow, tuskL, tuskR, armL, armR, legL, legR);
  g.userData.limbs = { armL, armR, legL, legR };
  return g;
}
// One flying debris chunk (limb or brick)
export function debrisChunk(color, size, pos) {
  // cloned material so per-chunk opacity fade does not affect siblings
  const m = new THREE.Mesh(geoCache.box, mat(color).clone());
  m.scale.set(size[0], size[1], size[2]);
  m.position.copy(pos);
  return m;
}
