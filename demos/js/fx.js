// VERSION: v0.1.0 — 2026-12-29 — 입자, 배너, 화면 흔들림, 효과음
const canvas = document.getElementById('fx');
const ctx = canvas.getContext('2d');
let parts = [], raf = 0, audio = null;

export function burst(n, colors, chars) {
  canvas.width = innerWidth; canvas.height = innerHeight;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 9;   // 연출 전용 난수 (판 결과와 무관)
    parts.push({ x: innerWidth / 2, y: innerHeight * 0.4, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 4, life: 70 + Math.random() * 40,
      c: colors[i % colors.length], ch: chars?.[i % chars.length] });
  }
  if (!raf) raf = requestAnimationFrame(draw);
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  parts = parts.filter(p => --p.life > 0);
  for (const p of parts) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.25;
    ctx.fillStyle = p.c;
    if (p.ch) { ctx.font = '24px system-ui'; ctx.fillText(p.ch, p.x, p.y); }
    else ctx.fillRect(p.x, p.y, 7, 7);
  }
  raf = parts.length ? requestAnimationFrame(draw) : 0;
}

export function banner(text, color = '#fff') {
  const el = document.getElementById('banner');
  el.textContent = text; el.style.color = color;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}

export function beep(freq, dur = 0.12, type = 'square', vol = 0.05, delay = 0) {
  try {
    audio ??= new AudioContext();
    audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + delay;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
  } catch { /* 소리가 안 되면 조용히 진행 */ }
}
export const jingle = notes => notes.forEach((f, i) => beep(f, 0.18, 'triangle', 0.08, i * 0.09));
