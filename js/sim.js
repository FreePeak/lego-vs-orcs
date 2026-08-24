import * as THREE from 'three';
import { makeMinifig, makeOrc, debrisChunk } from './units.js';
import { floatText, studBurst, addShake } from './fx.js';
import { clack, scream } from './audio.js';
import { LANE_X, BASE_Z } from './world.js';

export const TAUNTS_ORC = ['MY STUDDDD', 'GIMME BRICKS', 'SNAP SNAP BOYS', 'STUDS ARE MINE'];
export const TAUNT_KILL = ['BRICKED HIM', 'ONE STUD DOWN', 'CLICK CLACK, ORC SNACK'];
export const pick = a => a[(Math.random() * a.length) | 0];

// Unit types for the player
export const UNIT_TYPES = [
  { name: 'Grunt', cost: 20, hp: 30, dmg: 10, speed: 3.2, range: 1.1, cd: 0.7,
    colors: ['#e53935', '#b71c1c', '#ffd23f'], scale: 1 },
  { name: 'Knight', cost: 50, hp: 80, dmg: 16, speed: 2.1, range: 1.2, cd: 0.9,
    colors: ['#90a4ae', '#37474f', '#cfd8dc'], scale: 1.25 },
  { name: 'Sprinter', cost: 35, hp: 18, dmg: 7, speed: 5.2, range: 1.0, cd: 0.45,
    colors: ['#43a047', '#1b5e20', '#ffd23f'], scale: 0.85 },
];

const rand = (a, b) => a + Math.random() * (b - a);

export class Unit {
  constructor(type, lane, team, waveScale = 1) {
    this.type = type; this.lane = lane; this.team = team; // 'p' | 'o'
    this.hp = Math.round(type.hp * waveScale);
    this.maxHp = this.hp;
    this.dmg = type.dmg * (team === 'o' ? waveScale : 1);
    this.speed = type.speed;
    this.range = type.range;
    this.cd = type.cd;
    this.cool = 0;
    this.dead = false;
    this.spawnT = 0;
    this.wobble = Math.random() * 6;
    this.x = LANE_X[lane] + rand(-0.9, 0.9);
    this.z = team === 'p' ? BASE_Z - 1 : -BASE_Z + 1;
    this.dirZ = team === 'p' ? -1 : 1; // march direction
    if (team === 'p') {
      this.mesh = makeMinifig(type.colors[0], type.colors[1], type.colors[2]);
      this.mesh.scale.setScalar(type.scale);
      this.mesh.rotation.y = Math.PI; // face orcs (-z)
    } else {
      this.mesh = makeOrc(type.scale || 1);
    }
    this.mesh.position.set(this.x, 0, this.z);
  }
  update(dt, foes, game) {
    this.spawnT += dt;
    // spawn squash/stretch pop-in
    const st = Math.min(1, this.spawnT / 0.35);
    const pop = 1 + Math.sin(st * Math.PI) * 0.45;
    this.mesh.scale.setScalar((this.type.scale || 1) * (this.team === 'o' ? 1 : 1) * (st < 1 ? pop : 1));
    this.cool -= dt;
    // find nearest foe in same-ish lane
    let target = null, best = 1e9;
    for (const f of foes) {
      if (f.dead) continue;
      const dx = f.x - this.x, dz = f.z - this.z;
      const d = Math.hypot(dx, dz);
      if (d < best) { best = d; target = f; }
    }
    const baseZ = this.team === 'p' ? -BASE_Z : BASE_Z;
    if (target && best <= this.range) {
      // fight: bump attack with knockback
      this.mesh.rotation.y = Math.atan2(target.x - this.x, target.z - this.z);
      if (this.cool <= 0) {
        this.cool = this.cd;
        game.hit(this, target);
        lunge(this, target);
      }
    } else {
      // march toward enemy base, drift toward lane center slightly
      const cz = LANE_X[this.lane];
      this.x += Math.sign(cz - this.x) * Math.min(Math.abs(cz - this.x), this.speed * 0.4 * dt);
      this.z += this.dirZ * this.speed * dt;
      this.mesh.rotation.y += (Math.atan2(0, this.dirZ) - this.mesh.rotation.y) * dt * 6;
      if ((this.team === 'o' && this.z >= BASE_Z - 0.5) ||
          (this.team === 'p' && this.z <= -BASE_Z + 0.5)) {
        game.reachBase(this);
        return;
      }
      // waddle wobble
      this.wobble += dt * this.speed * 3;
      this.mesh.rotation.z = Math.sin(this.wobble) * 0.12;
      const L = this.mesh.userData.limbs;
      if (L) {
        L.legL.rotation.x = Math.sin(this.wobble) * 0.55;
        L.legR.rotation.x = -Math.sin(this.wobble) * 0.55;
        L.armL.rotation.x = -Math.sin(this.wobble) * 0.4;
        L.armR.rotation.x = Math.sin(this.wobble) * 0.4;
      }
    }
    this.mesh.position.set(this.x, 0, this.z);
  }
}

function lunge(u, t) {
  u.mesh.position.y = 0.25; // little hop handled by decay below via mesh y reset next frame
  const kb = 0.9;
  t.x += Math.sign(t.x - u.x) * kb * 0.15;
  t.z += Math.sign(t.z - u.z) * kb * 0.3;
  u.z -= Math.sign(t.z - u.z) * kb * 0.12;
}

// Physics-lite ragdoll: limbs fly off as boxes with velocity/spin, bounce, persist then fade.
export function ragdollDeath(unit, scene, debrisList) {
  const p = unit.mesh.position;
  const col = unit.team === 'o'
    ? ['#4caf50', '#66bb6a', '#388e3c', '#eeeeee']
    : [unit.type.colors[0], unit.type.colors[1], unit.type.colors[2], '#ffdb5c'];
  const n = unit.type.scale > 1 ? 9 : 7;
  for (let i = 0; i < n; i++) {
    const s = rand(0.18, 0.42) * (unit.type.scale || 1);
    const m = debrisChunk(col[i % col.length], [s, s * 0.6, s], p);
    m.position.y += rand(0.4, 1.5);
    scene.add(m);
    debrisList.push({
      m,
      vx: rand(-4, 4), vy: rand(3, 8), vz: rand(-3, 3) - (unit.team === 'o' ? 2 : -2),
      rx: rand(-9, 9), ry: rand(-9, 9), rz: rand(-9, 9),
      t: 0, life: rand(2.6, 3.6), settled: false,
    });
  }
  studBurst(p, unit.champion ? 24 : 14);
  // tiered screenshake by size: grunt small, brute/med, champion huge
  addShake(unit.champion ? 0.3 : unit.type.scale > 1 ? (unit.team === 'o' ? 0.16 : 0.22) : 0.07);
  clack();
  if (unit.team === 'o' && !unit.champion) floatText(pick(TAUNTS_ORC), p.clone().setY(2), '#ff8a65');
  else floatText('NOOO MY BRICKS', p.clone().setY(2), '#ffd23f');
}

export function updateDebris(dt, scene, list) {
  for (let i = list.length - 1; i >= 0; i--) {
    const d = list[i];
    d.t += dt;
    if (d.t >= d.life) {
      scene.remove(d.m); list.splice(i, 1); continue;
    }
    if (!d.settled) {
      d.vy -= 22 * dt;
      d.m.position.x += d.vx * dt;
      d.m.position.y += d.vy * dt;
      d.m.position.z += d.vz * dt;
      d.vx *= 1 - 1.5 * dt; d.vz *= 1 - 1.5 * dt;
      d.m.rotation.x += d.rx * dt;
      d.m.rotation.y += d.ry * dt;
      d.m.rotation.z += d.rz * dt;
      const floor = d.m.scale.x * 0.3;
      if (d.m.position.y <= floor) {
        d.m.position.y = floor;
        if (Math.abs(d.vy) > 1.2) { d.vy *= -0.35; clack(); }
        else { d.settled = true; d.m.rotation.set(rand(-0.3, 0.3), rand(0, 6), 0); }
      }
    }
    // fade out at end of life
    if (d.life - d.t < 0.6) d.m.material.transparent = true,
      d.m.material.opacity = Math.max(0, (d.life - d.t) / 0.6);
  }
}
