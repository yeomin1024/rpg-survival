// VERSION: v2.1.0 — 2026-12-27 — 3연격 마무리 효과음
// WebAudio 칩튠 효과음과 짧은 배경음. 첫 조작 이후에만 소리가 난다.
let ac = null, master, music, on = true, timer = 0, step = 0, mode = 'calm', next = 0;
const last = {};
try { on = localStorage.getItem('sound') !== 'off'; } catch { /* 저장소 없음 */ }

export function unlock() {
  if (!on) return;
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    ac = new A(); master = ac.createGain(); master.gain.value = 0.22; master.connect(ac.destination);
    music = ac.createGain(); music.gain.value = 0.28; music.connect(master);
    next = ac.currentTime + 0.1; timer = setInterval(tune, 100);
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
}
export const isOn = () => on;
export function toggle() {
  on = !on;
  try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch { /* 무시 */ }
  if (on) unlock(); else ac?.suspend();
  return on;
}
export const setMode = (m) => { mode = m; };

function tone(f0, f1, dur, type = 'square', vol = 0.3, at = 0, out = master) {
  const t = Math.max(ac.currentTime, at || 0), o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
let buf;
function hiss(dur, freq, vol = 0.4) {
  if (!buf) { buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime;
  s.buffer = buf; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(80, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.4, dur + 0.02);
}
const S = {
  slash: () => hiss(0.12, 3500, 0.35), fire: () => tone(700, 260, 0.1, 'square', 0.12), hit: () => tone(220, 90, 0.08, 'square', 0.2), hurt: () => tone(180, 60, 0.16, 'sawtooth', 0.3),
  finish: () => { hiss(0.28, 1800, 0.7); tone(160, 50, 0.25, 'sine', 0.6); }, spin: () => hiss(0.3, 4500, 0.5), dash: () => hiss(0.2, 2500, 0.4), frost: () => tone(1400, 300, 0.35, 'triangle', 0.4), buff: () => tone(200, 600, 0.35, 'sawtooth', 0.2),
  boom: () => hiss(0.35, 1200, 0.6), meteor: () => { hiss(0.7, 900, 1); tone(120, 30, 0.6, 'sine', 0.8); }, slam: () => { hiss(0.4, 600, 0.8); }, die: () => tone(400, 60, 0.18, 'square', 0.15),
  pdie: () => tone(500, 50, 0.7, 'sawtooth', 0.35), level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.16, 'square', 0.22, ac.currentTime + i * 0.08)),
  gold: () => { tone(990, 990, 0.05, 'square', 0.14); tone(1320, 1320, 0.1, 'square', 0.14, ac.currentTime + 0.05); }, item: () => { tone(660, 880, 0.12, 'triangle', 0.35); }, gear: () => [660, 880, 1175].forEach((f, i) => tone(f, f, 0.1, 'triangle', 0.4, ac.currentTime + i * 0.06)),
  open: () => { tone(180, 320, 0.15, 'square', 0.18); }, build: () => { tone(160, 110, 0.08, 'square', 0.3); tone(200, 120, 0.08, 'square', 0.3, ac.currentTime + 0.1); }, potion: () => tone(400, 900, 0.2, 'sine', 0.4), deny: () => tone(160, 130, 0.14, 'square', 0.2),
  stab: () => hiss(0.07, 4200, 0.16), healed: () => tone(620, 820, 0.14, 'sine', 0.12), horn: () => { tone(147, 147, 0.7, 'sawtooth', 0.35); tone(220, 220, 0.9, 'sawtooth', 0.3, ac.currentTime + 0.35); }, alarm: () => [0, 0.2, 0.4].forEach((d) => tone(880, 660, 0.14, 'square', 0.25, ac.currentTime + d)),
  forge: () => [1200, 1500, 2000].forEach((f, i) => tone(f, f, 0.1, 'triangle', 0.4, ac.currentTime + i * 0.07)), fail: () => tone(300, 80, 0.4, 'sawtooth', 0.25), ui: () => tone(700, 900, 0.05, 'square', 0.1),
};
export function sfx(k) {
  if (!on || !ac || ac.state !== 'running' || !S[k]) return;
  const now = ac.currentTime;
  if (now - (last[k] ?? -1) < 0.05) return;         // 같은 소리 중첩 방지
  last[k] = now; S[k]();
}

// 16박 루프: 평시=장조 아르페지오, 전투=단조 빠른 박자
const CALM = [[0, 4, 7, 12, 7, 4, 7, 11], [9, 12, 16, 12, 9, 7, 4, 7], [5, 9, 12, 17, 12, 9, 12, 9], [7, 11, 14, 19, 14, 11, 7, 2]];
const FIGHT = [[0, 0, 12, 0, 3, 0, 7, 6], [0, 0, 12, 0, 8, 7, 3, 2], [-4, -4, 8, -4, 0, 3, 7, 3], [-2, -2, 10, -2, 5, 3, 2, -1]];
function tune() {
  if (!on || ac.state !== 'running') { next = ac.currentTime + 0.1; return; }
  if (next < ac.currentTime - 0.5) next = ac.currentTime;
  while (next < ac.currentTime + 0.25) {
    const fight = mode === 'fight', P = fight ? FIGHT : CALM, bar = P[(step >> 3) % 4], n = bar[step % 8], len = fight ? 0.15 : 0.23, f = (fight ? 220 : 262) * 2 ** (n / 12);
    tone(f, f, len * 1.6, fight ? 'square' : 'triangle', fight ? 0.2 : 0.5, next, music);
    if (step % 4 === 0) { const b = ((fight ? 220 : 262) * 2 ** (bar[0] / 12)) / 2; tone(b, b, len * 3, 'triangle', 0.55, next, music); }
    if (fight && step % 2 === 0) tone(110, 40, 0.08, 'sine', 0.8, next, music);
    next += len; step++;
  }
}
