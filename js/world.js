import * as THREE from 'three';
import { geoCache, part } from './units.js';

export const LANE_X = [-4, 0, 4];
export const FIELD_Z = 28;      // half-length of battlefield
export const BASE_Z = 24;       // player base line

export function buildWorld(scene) {
  // Baseplate: big green slab with rows of studs
  const plate = new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, FIELD_Z * 2),
    new THREE.MeshLambertMaterial({ color: 0x3d8b40 }));
  plate.position.y = -0.25;
  scene.add(plate);
  const studMat = new THREE.MeshLambertMaterial({ color: 0x4aa04e });
  const studG = new THREE.CylinderGeometry(0.22, 0.22, 0.12, 8);
  for (let x = -6; x <= 6; x += 1.5) {
    for (let z = -FIELD_Z + 1; z < FIELD_Z; z += 1.5) {
      const s = new THREE.Mesh(studG, studMat);
      s.position.set(x + ((Math.round(z * 10) % 30 === 15) ? 0 : 0), 0.06, z);
      scene.add(s);
    }
  }
  // Lane divider stripes
  for (const lx of [-2, 2]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, FIELD_Z * 2),
      new THREE.MeshBasicMaterial({ color: 0xdfefff }));
    stripe.position.set(lx, 0.02, 0);
    scene.add(stripe);
  }
  // Player base: brick fortress at bottom
  const base = new THREE.Group();
  const wallCols = ['#c62828', '#1565c0', '#f9a825'];
  let ci = 0;
  for (let r = 0; r < 4; r++) {
    for (let c = -3; c <= 3; c++) {
      if (Math.abs(c) === 1 && r < 2) continue; // gate
      const b = new THREE.Mesh(geoCache.box,
        new THREE.MeshLambertMaterial({ color: wallCols[(ci++) % 3] }));
      b.scale.set(1.05, 0.7, 0.7);
      b.position.set(c * 1.05, 0.35 + r * 0.7, BASE_Z + 1.4);
      base.add(b);
    }
  }
  // Base sign
  const sign = new THREE.Mesh(new THREE.BoxGeometry(3, 0.9, 0.3),
    new THREE.MeshLambertMaterial({ color: '#ffffff' }));
  sign.position.set(0, 3.4, BASE_Z + 1.4);
  base.add(sign);
  scene.add(base);

  // Orc camp at far end
  const camp = new THREE.Group();
  const tent = new THREE.Mesh(new THREE.ConeGeometry(1.6, 2.2, 5),
    new THREE.MeshLambertMaterial({ color: 0x5d4037 }));
  tent.position.y = 1.1;
  const totem = part('box', '#795548', 0.4, 3, 0.4, 3, 1.5, -1);
  const skull = part('box', '#eeeeee', 0.55, 0.45, 0.45, 3, 3.2, -1);
  camp.add(tent, totem, skull);
  scene.add(camp);

  return { base };
}

export function buildCamera(aspect) {
  const camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 200);
  placeCamera(camera);
  return camera;
}
export function placeCamera(camera) {
  const portrait = window.innerHeight > window.innerWidth;
  const d = portrait ? 30 : 24;
  camera.position.set(0, d * 1.02, FIELD_Z * 0.78 + d * 0.58);
  camera.lookAt(0, 0, -3);
}
