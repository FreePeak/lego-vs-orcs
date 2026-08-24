// Procedural WebAudio. Context created lazily on first user gesture.
let actx = null;
// persisted mute: every sfx checks this before making noise
export function isMuted() {
  try { return localStorage.getItem('legoMuted') === '1'; } catch (e) { return false; }
}
export function toggleMute() {
  const m = !isMuted();
  try { localStorage.setItem('legoMuted', m ? '1' : '0'); } catch (e) { /* ignore */ }
  return m;
}
export function initAudio() {
  if (actx) return;
  try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; }
}
function env(g, t, a, d, peak) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
// Silly synth orc scream: descending saw wobble
export function scream(pitch = 1) {
  if (!actx || isMuted()) return;
  const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(500 * pitch, t);
  o.frequency.exponentialRampToValueAtTime(120 * pitch, t + 0.45);
  const lfo = actx.createOscillator(), lg = actx.createGain();
  lfo.frequency.value = 28; lg.gain.value = 60 * pitch;
  lfo.connect(lg); lg.connect(o.frequency);
  env(g, t, 0.02, 0.5, 0.12);
  o.connect(g); g.connect(actx.destination);
  o.start(t); lfo.start(t); o.stop(t + 0.6); lfo.stop(t + 0.6);
}
// Plastic clack for bumps and debris
export function clack() {
  if (!actx || isMuted()) return;
  const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
  o.type = 'square';
  o.frequency.setValueAtTime(900 + Math.random() * 700, t);
  o.frequency.exponentialRampToValueAtTime(200, t + 0.07);
  env(g, t, 0.004, 0.08, 0.05);
  o.connect(g); g.connect(actx.destination);
  o.start(t); o.stop(t + 0.12);
}
// Boing for spawn
export function boing() {
  if (!actx || isMuted()) return;
  const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(180, t);
  o.frequency.exponentialRampToValueAtTime(640, t + 0.18);
  env(g, t, 0.01, 0.22, 0.12);
  o.connect(g); g.connect(actx.destination);
  o.start(t); o.stop(t + 0.3);
}
// Sad trombone-ish lose / happy arpeggio win
export function jingle(win) {
  if (!actx || isMuted()) return;
  const notes = win ? [392, 494, 587, 784] : [392, 349, 311, 262];
  notes.forEach((f, i) => {
    const t = actx.currentTime + i * 0.22, o = actx.createOscillator(), g = actx.createGain();
    o.type = win ? 'triangle' : 'sawtooth'; o.frequency.value = f;
    env(g, t, 0.01, 0.3, 0.1);
    o.connect(g); g.connect(actx.destination);
    o.start(t); o.stop(t + 0.4);
  });
}
