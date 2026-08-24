import * as THREE from 'three';
import { buildWorld, buildCamera, placeCamera, LANE_X, BASE_Z } from './world.js';
import { Unit, UNIT_TYPES, ragdollDeath, updateDebris, TAUNT_KILL, pick } from './sim.js';
import { floatText, studBurst, addShake, applyShake, updateParticles, updateTexts,
  bindScene, clearTexts } from './fx.js';
import { initAudio, boing, scream, jingle, clack, isMuted, toggleMute } from './audio.js';

const TOTAL_WAVES = 8;
const STORY = window.FPS_Story;
// "The Stud Wars" -- cold open slides (tap/space to skip)
const COLD_OPEN = [
  { title: 'THE STUD WARS', body: 'Episode IV: A NEW BRICK. The orcs heard your bricks are 90% off.' },
  { title: 'THE STUDS MUST FLOW.', body: 'Commander Brickface has been called away to an emergency seminar on baseplate ethics. You hold the base.' },
  { title: 'FIELD ORDERS', body: '"Do not let them take a single stud. If morale drops, scream MY STUDDDD and click harder." -- Cmnd. Brickface (via postcard)' },
];
// Wave banners become narrative beats from the absent Commander Brickface
const WAVE_BEATS = {
  1: 'RECON PARTY',
  2: 'THEY ARE COUNTING YOUR STUDS',
  3: 'HOLD THE LINE. THE LINE IS BRICKS.',
  4: 'THEY BROUGHT A LADDER',
  5: 'THE LADDER WAS DECORATIVE. NOW THEY HAVE TWO.',
  6: 'ANGRY CLICKING AUDIBLE IN THE DISTANCE',
  7: 'BRICKFACE WIRES YOU ONE (1) ENCOURAGEMENT',
  8: 'GNARL THE UNSTUDDED APPROACHES',
};
let renderer, scene, camera;
let units = [], debris = [], orcsPending = [];
let studs = 80, baseHp = 100, wave = 0, state = 'menu'; // menu|play|shop|win|lose
let incomeT = 0, spawnTimer = 0, selType = 0;
let hitstopT = 0, champ = null;
const tv3 = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const ndc = new THREE.Vector2();
let dragBtn = -1; // index of unit button being dragged from

const $ = id => document.getElementById(id);
const btnEls = [ $('b0'), $('b1'), $('b2') ];

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);
  bindScene(scene);
  const w = innerWidth, h = innerHeight;
  camera = buildCamera(w / h);
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  $('game').appendChild(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x335522, 1.15));
  const sun = new THREE.DirectionalLight(0xfff3d0, 1.4);
  sun.position.set(8, 18, 6);
  scene.add(sun);
  buildWorld(scene);

  // unit buttons content
  UNIT_TYPES.forEach((t, i) => {
    btnEls[i].innerHTML =
      `<div style="font-size:30px;line-height:1;color:${t.colors[0]}">&#9632;</div>` +
      `<div>${t.name}</div><div class="cost">${t.cost} studs</div>`;
    btnEls[i].addEventListener('pointerdown', e => {
      e.preventDefault();
      if (state !== 'play') return;
      initAudio();
      if (studs < t.cost) { floatText('NEED MORE STUDS', new THREE.Vector3(), '#ff8a80'); return; }
      dragBtn = i;
    });
  });
  addEventListener('resize', onResize);
  addEventListener('pointermove', onPointerMove);
  addEventListener('pointerup', onPointerUp);
  addEventListener('keydown', onKeyDown);
  $('startBtn').addEventListener('click', () => {
    initAudio();
    STORY.coldOpen(COLD_OPEN, () => startGame()); // skippable: tap / space
  });
  $('againBtn').addEventListener('click', () => { initAudio(); resetGame(); startGame(); });
  $('repairBtn').addEventListener('click', shopRepair);
  $('nextBtn').addEventListener('click', shopNext);
  // sound toggle (persisted via audio module)
  const sndBtn = $('sndBtn');
  const syncSnd = () => { sndBtn.textContent = 'SND ' + (isMuted() ? 'OFF' : 'ON'); };
  const flipSnd = () => { toggleMute(); syncSnd(); };
  sndBtn.addEventListener('click', flipSnd);
  addEventListener('keydown', e => { if (e.key === 'm' || e.key === 'M') flipSnd(); });
  syncSnd();
  updateHud();
  requestAnimationFrame(loop);
}

function onResize() {
  camera.aspect = innerWidth / innerHeight;
  placeCamera(camera);
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}

function screenToLane(clientX, clientY) {
  ndc.set((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const p = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(groundPlane, p)) return -1;
  let best = 0, bd = 1e9;
  LANE_X.forEach((lx, i) => {
    const d = Math.abs(lx - p.x);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}
function onPointerMove(e) {
  if (dragBtn >= 0) {
    // highlight lane under cursor via button outline
    btnEls[dragBtn].textContent && null;
  }
}
function onPointerUp(e) {
  if (dragBtn < 0 || state !== 'play') { dragBtn = -1; return; }
  const lane = screenToLane(e.clientX, e.clientY);
  trySpawn(dragBtn, lane);
  dragBtn = -1;
}
function onKeyDown(e) {
  if (state !== 'play') return;
  initAudio();
  if (e.key >= '1' && e.key <= '3') selType = +e.key - 1, syncSel();
  if ('asd'.includes(e.key.toLowerCase())) trySpawn(selType, 'asd'.indexOf(e.key.toLowerCase()));
}
function syncSel() {
  btnEls.forEach((b, i) => b.classList.toggle('sel', i === selType));
}
function trySpawn(ti, lane) {
  const t = UNIT_TYPES[ti];
  if (lane < 0) return;
  if (studs < t.cost) { floatText('NEED MORE STUDS', new THREE.Vector3(0, 2, BASE_Z), '#ff8a80'); return; }
  studs -= t.cost;
  units.push(new Unit(t, lane, 'p'));
  boing();
  floatText('GO GO GO', new THREE.Vector3(LANE_X[lane], 2, BASE_Z - 2), '#80d8ff');
  updateHud();
}

// Waves
function startWave() {
  wave++;
  const n = 4 + wave * 3;
  const wScale = 1 + (wave - 1) * 0.12;
  // orcs arrive as marching squads so an actual ARMY comes down the field
  const squadSize = Math.min(2 + Math.ceil(wave / 2), 5);
  for (let i = 0; i < n; i++) {
    const brute = Math.random() < Math.min(0.05 + wave * 0.04, 0.35);
    const t = brute
      ? { name: 'Brute', cost: 0, hp: 90, dmg: 20, speed: 1.7, range: 1.5, cd: 1.1, scale: 1.55 }
      : { name: 'Orc', cost: 0, hp: 26, dmg: 8, speed: 2.4 + Math.random() * 0.8, range: 1.1, cd: 0.75, scale: 1 };
    orcsPending.push({
      t,
      delay: Math.floor(i / squadSize) * 2.6 + (i % squadSize) * 0.3,
      scale: wScale,
    });
  }
  // allied reinforcements: lego men always take the field against them
  const allies = 2 + wave;
  for (let i = 0; i < allies; i++) {
    const type = UNIT_TYPES[i % 4 === 3 ? 1 : 0]; // every 4th is a knight
    units.push(new Unit(type, i % LANE_X.length, 'p'));
  }
  boing();
  // Wave 8 champion: bigger scale + name tag + unique death line
  if (wave === TOTAL_WAVES) {
    orcsPending.push({
      t: { name: 'Gnarl', hp: 420, dmg: 26, speed: 1.6, range: 1.6, cd: 0.85, scale: 2.6 },
      delay: Math.floor(n / squadSize) * 2.6 + (n % squadSize || squadSize) * 0.3 + 1.5,
      scale: wScale,
      champ: true,
    });
  }
  banner('WAVE ' + wave + (wave === TOTAL_WAVES ? ' -- FINAL' : '') +
    ' -- BRICKFACE: ' + WAVE_BEATS[wave], '#ffd23f');
  scream(0.7);
}
function banner(text, color) {
  const b = $('banner');
  b.textContent = text;
  b.style.color = color || '#ff6a5e';
  const rm = STORY.reducedMotion();
  b.style.transition = 'none'; b.style.opacity = '1';
  b.style.transform = rm ? 'none' : 'scale(1.7)'; // punch-in
  requestAnimationFrame(() => {
    b.style.transition = rm
      ? 'opacity 1.6s ease-in 0.8s'
      : 'opacity 1.6s ease-in 0.8s, transform .28s cubic-bezier(.34,1.56,.64,1)';
    b.style.opacity = '0'; b.style.transform = 'scale(1)';
  });
}

// Between-wave shop lite: repair the base or take a stud bonus for rushing.
function openShop() {
  state = 'shop';
  $('repairBtn').disabled = studs < 30;
  $('repairBtn').classList.toggle('poor', studs < 30);
  $('shopOv').classList.remove('hidden');
}
function closeShop() {
  $('shopOv').classList.add('hidden');
  state = 'play';
  startWave(); spawnTimer = 3; updateHud();
}
function shopRepair() {
  if (state !== 'shop' || studs < 30) return;
  studs -= 30; baseHp = Math.min(100, baseHp + 40);
  floatText('BASE REPAIRED +40 HP', new THREE.Vector3(0, 3, BASE_Z), '#69f0ae');
  closeShop();
}
function shopNext() {
  if (state !== 'shop') return;
  studs += 10;
  floatText('+10 STUD RUSH BONUS', new THREE.Vector3(0, 3, BASE_Z), '#ffd23f');
  closeShop();
}

function hit(src, tgt) {
  tgt.hp -= src.dmg;
  clack();
  studBurst(tgt.mesh.position, 4);
  if (tgt.hp <= 0 && !tgt.dead) kill(tgt);
}
function kill(u) {
  u.dead = true;
  hitstopT = 0.06; // ~60ms hitstop on unit deaths
  ragdollDeath(u, scene, debris);
  if (u.champion) {
    champ = null;
    $('bossTag').classList.add('hidden');
    studs += 40; updateHud();
    floatText('GNARL: "AT LEAST... I DIED... UNSTUDDDED..."',
      u.mesh.position.clone().setY(3.4), '#b388ff', 2.2);
    floatText('+40 CHAMPION STUDS', u.mesh.position.clone().setY(2.4), '#ffd23f');
  } else if (u.team === 'o') {
    studs += 6;
    updateHud();
    if (Math.random() < 0.25) floatText(pick(TAUNT_KILL), u.mesh.position.clone().setY(2.6), '#b9f6ca');
  }
}
function reachBase(u) {
  u.dead = true;
  scene.remove(u.mesh);
  if (u.team === 'p') return; // player unit reached orc camp: small reward
  baseHp -= Math.max(4, Math.round(u.type.dmg * 0.7));
  addShake(0.5);
  scream(0.9);
  floatText('BASE HIT!', new THREE.Vector3(0, 3, BASE_Z), '#ff5252');
  studBurst(new THREE.Vector3(u.x, 0.5, BASE_Z), 10);
  if (baseHp <= 0 && state === 'play') endGame(false);
}

function endGame(win) {
  state = win ? 'win' : 'lose';
  if (window.FPS_Meta) FPS_Meta.round('lego-vs-orcs', { won: !!win });
  jingle(win);
  clearTexts();
  $('bossTag').classList.add('hidden');
  $('shopOv').classList.add('hidden');
  champ = null;
  $('endTitle').textContent = win ? 'VICTORY: STUDS SECURED' : 'DEFEAT: BRICKS REPOSSESSED';
  $('endText').textContent = win
    ? 'The orcs retreated to reconsider their life choices. You kept every stud. Historians will call this The Great Click-Clack.'
    : 'The orcs took your studs and stepped on you barefoot. The worst fate known to brick-kind.';
  $('endOv').classList.remove('hidden');
}
function startGame() {
  $('startOv').classList.add('hidden');
  $('endOv').classList.add('hidden');
  state = 'play';
  wave = 0; spawnTimer = 2;
  banner('DEFEND THE BASE', '#80d8ff');
}
function resetGame() {
  units.forEach(u => scene.remove(u.mesh));
  debris.forEach(d => scene.remove(d.m));
  units = []; debris = []; orcsPending = [];
  studs = 80; baseHp = 100; hitstopT = 0;
  $('bossTag').classList.add('hidden');
  $('shopOv').classList.add('hidden');
  champ = null;
  clearTexts();
  updateHud();
}

function updateHud() {
  $('studs').textContent = 'Studs: ' + Math.floor(studs);
  $('wave').textContent = 'Wave ' + Math.max(wave, 1) + '/' + TOTAL_WAVES;
  $('hp').textContent = 'Base HP: ' + Math.max(baseHp, 0);
  btnEls.forEach((b, i) => b.classList.toggle('poor', studs < UNIT_TYPES[i].cost));
  syncSel();
}

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  // hitstop: briefly freeze sim on deaths (render keeps running)
  if (hitstopT > 0) { hitstopT -= dt; dt = 0; }
  updateBossTag();
  if (state === 'play') {
    incomeT += dt;
    if (incomeT >= 1) { incomeT -= 1; studs += 4; updateHud(); }
    spawnTimer -= dt;
    if (wave === 0 || (orcsPending.length === 0 && !units.some(u => u.team === 'o'))) {
      if (wave > 0) {
        studs += 25 + wave * 5; floatText('WAVE CLEAR BONUS', new THREE.Vector3(0, 3, 0), '#69f0ae');
        updateHud();
      }
      if (wave >= TOTAL_WAVES) { endGame(true); }
      else if (wave === 0) { startWave(); spawnTimer = 3; updateHud(); }
      else openShop();
    }
    for (let i = orcsPending.length - 1; i >= 0; i--) {
      orcsPending[i].delay -= dt;
      if (orcsPending[i].delay <= 0) {
        const o = orcsPending.splice(i, 1)[0];
        const nu = new Unit(o.t, (Math.random() * 3) | 0, 'o', o.scale || 1);
        if (o.champ) {
          nu.champion = true; champ = nu;
          $('bossTag').classList.remove('hidden');
        }
        units.push(nu);
        if (Math.random() < 0.5) {
          scream(0.9 + Math.random() * 0.4);
          floatText('MY STUDDDD', new THREE.Vector3(LANE_X[(Math.random() * 3) | 0], 2.5, -BASE_Z), '#ff8a65');
        }
      }
    }
    for (const u of units) {
      if (u.dead) continue;
      const foes = units.filter(f => !f.dead && f.team !== u.team);
      u.update(dt, foes, api());
    }
    // decay hop offsets
    for (const u of units) if (u.mesh.position.y > 0) u.mesh.position.y = Math.max(0, u.mesh.position.y - dt * 1.4);
  }
  units = units.filter(u => { if (u.dead) { scene.remove(u.mesh); return false; } return true; });
  updateDebris(dt, scene, debris);
  updateParticles(dt);
  applyShake(camera, dt);
  updateTexts(dt, camera, innerWidth, innerHeight);
  renderer.render(scene, camera);
}
function api() { return { hit, reachBase }; }

// Champion name tag follows Gnarl in world space
function updateBossTag() {
  if (!champ || champ.dead || state === 'win' || state === 'lose') return;
  tv3.copy(champ.mesh.position);
  tv3.y += 3.4 * (champ.type.scale || 1);
  tv3.project(camera);
  const el = $('bossTag');
  el.style.left = ((tv3.x * 0.5 + 0.5) * innerWidth) + 'px';
  el.style.top = ((-tv3.y * 0.5 + 0.5) * innerHeight) + 'px';
}

init();
