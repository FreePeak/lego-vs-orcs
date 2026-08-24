import * as THREE from 'three';
import { geoCache } from './units.js';

export function motionReduced() {
  try { return localStorage.getItem('reducedMotion') === '1'; } catch (e) { return false; }
}

// Floating HTML text anchored to 3D positions
const texts = [];
const v = new THREE.Vector3();
export function floatText(text, pos, color = '#ffd23f', life = 1.1) {
  const el = document.createElement('div');
  el.textContent = text;
  el.style.cssText = `position:fixed;pointer-events:none;z-index:9;font-weight:bold;color:${color};` +
    `text-shadow:2px 2px 0 #000;font-size:${text.length > 9 ? 20 : 24}px;transform:translate(-50%,-50%);white-space:nowrap;`;
  document.body.appendChild(el);
  texts.push({ el, pos: pos.clone(), t: 0, life });
}
export function updateTexts(dt, camera, w, h) {
  for (let i = texts.length - 1; i >= 0; i--) {
    const f = texts[i];
    f.t += dt;
    if (f.t >= f.life) { f.el.remove(); texts.splice(i, 1); continue; }
    v.copy(f.pos); v.y += f.t * 1.6; v.project(camera);
    f.el.style.left = ((v.x * 0.5 + 0.5) * w) + 'px';
    f.el.style.top = ((-v.y * 0.5 + 0.5) * h) + 'px';
    // scale pop: 0 -> 1.15 -> 1 over first 180ms (skipped for reduced motion)
    let sc = '';
    if (!motionReduced() && f.t < 0.18) {
      sc = f.t < 0.08
        ? (f.t / 0.08) * 1.15
        : 1.15 - ((f.t - 0.08) / 0.10) * 0.15;
      f.el.style.transform = `translate(-50%,-50%) scale(${Math.max(0.01, sc).toFixed(3)})`;
    } else if (f.el.style.transform !== 'translate(-50%,-50%)') {
      f.el.style.transform = 'translate(-50%,-50%)';
    }
    f.el.style.opacity = String(1 - Math.max(0, (f.t / f.life - 0.6)) * 2.5);
  }
}
export function clearTexts() { texts.forEach(f => f.el.remove()); texts.length = 0; }

// Stud particle burst: little yellow cylinders with fake gravity
const parts = [];
const studGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.06, 8);
const studMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
const MAXP = 220;
export function studBurst(pos, n = 12) {
  for (let i = 0; i < n && parts.length < MAXP; i++) {
    const m = new THREE.Mesh(studGeo, studMat);
    m.position.copy(pos);
    m.position.y += 0.6;
    scene_add(m);
    parts.push({
      m,
      vx: (Math.random() - 0.5) * 7,
      vy: 4 + Math.random() * 5,
      vz: (Math.random() - 0.5) * 7,
      rs: (Math.random() - 0.5) * 14,
      t: 0,
      life: 0.8 + Math.random() * 0.4,
    });
  }
}
let _scene = null;
export function bindScene(s) { _scene = s; }
function scene_add(m) { if (_scene) _scene.add(m); }
export function updateParticles(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.t += dt;
    if (p.t >= p.life) { _scene.remove(p.m); parts.splice(i, 1); continue; }
    p.vy -= 18 * dt;
    p.m.position.x += p.vx * dt;
    p.m.position.y += p.vy * dt;
    p.m.position.z += p.vz * dt;
    p.m.rotation.x += p.rs * dt;
    p.m.rotation.z += p.rs * dt;
    if (p.m.position.y < 0.05) { p.m.position.y = 0.05; p.vy *= -0.4; }
  }
}

// Screenshake
let shake = 0;
export function addShake(a) { if (motionReduced()) return; shake = Math.min(0.9, shake + a); }
export function applyShake(camera, dt) {
  if (shake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
    camera.position.z += (Math.random() - 0.5) * shake;
    shake *= Math.pow(0.0015, dt);
  } else shake = 0;
}
