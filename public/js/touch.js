// VERSION: v13.0.0 — 2027-01-01 — 패드를 바깥까지 밀면 돌진(push)
// 화면 입력만 다룬다. 게임 규칙에는 영향이 없다.
import { log } from '../shared/log.js';

export const STICK = { R: 54, dash: [76, 64], dead: 8, zone: 104, x: 92, y: 96 };                   // 끝까지 미는 거리, 돌진이 시작되고 끝나는 거리, 반응하지 않는 거리, 패드로 받는 범위, 화면 오른쪽·아래에서 가운데까지(px)
export const SENS = { slow: 0.65, mid: 1, fast: 1.5 };
const MOVED = 9, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 스틱 중심에서 벗어난 거리 → 이동 [오른쪽, 앞]. 손끝 떨림은 무시하고 그 뒤로 0 부터 1 까지 고르게 커진다
export function stickVec(a, b) { const L = Math.hypot(a, b); if (L <= STICK.dead) return [0, 0]; const m = Math.min(1, (L - STICK.dead) / (STICK.R - STICK.dead)); return [(a / L) * m, (-b / L) * m]; }
// 옆으로 밀 때 시점이 따라 도는 빠르기(라디안/초). 앞으로 밀 때의 작은 흔들림에는 돌지 않는다
export function followRate(mx) { const m = Math.abs(mx); return m < 0.3 ? 0 : Math.sign(mx) * ((m - 0.3) / 0.7) * 1.15; }
// 패드(가운데 cx, cy) 둘레를 누르면 이동, 나머지는 시점
export const inStick = (x, y, cx, cy) => Math.hypot(x - cx, y - cy) < STICK.zone;

export class Touch {
  // o: { view, el 스틱 요소, opt() 설정값, zoom(k), dash(on) 패드 바깥까지 밀면 돌진 }
  constructor(o) { Object.assign(this, o); this.look = new Map(); this.stick = null; this.mx = this.my = 0; this.v = this.f = 0; this.lookT = -1e9; this.draw(); }
  size() { return [innerWidth, innerHeight]; }
  // 패드의 가운데. 화면에 놓인 자리를 그대로 읽는다(가장자리 여백은 CSS 가 정한다)
  pad() { const r = this.el.getBoundingClientRect?.(); if (r?.width) return [r.left + r.width / 2, r.top + r.height / 2]; const [W, H] = this.size(); return [W - STICK.x, H - STICK.y]; }
  steer(s, e) { s.x = e.clientX; s.y = e.clientY; [this.mx, this.my] = stickVec(s.x - s.bx, s.y - s.by); this.push(Math.hypot(s.x - s.bx, s.y - s.by) > STICK.dash[+!!this.far]); this.draw(); }
  push(on) { if (on === !!this.far) return; this.far = on; this.el.classList.toggle('dash', on); this.dash?.(on); }
  down(e) {
    const [cx, cy] = this.pad(), q = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: e.timeStamp, moved: false, axis: '' };
    if (!this.stick && inStick(q.x, q.y, cx, cy)) { this.stick = q; q.id = e.pointerId; q.bx = cx; q.by = cy; this.steer(q, e); } else { this.look.set(e.pointerId, q); this.v = 0; }
  }
  move(e) {
    const s = this.stick;
    if (s?.id === e.pointerId) { this.steer(s, e); return; }
    const q = this.look.get(e.pointerId); if (!q) return; const [W, H] = this.size(), dx = e.clientX - q.x, dy = e.clientY - q.y;
    if (this.look.size >= 2) { const p = [...this.look].find(([i]) => i !== e.pointerId)[1]; this.zoom(Math.hypot(q.x - p.x, q.y - p.y) / Math.max(1, Math.hypot(e.clientX - p.x, e.clientY - p.y))); for (const k of this.look.values()) { k.moved = true; k.axis = 'x'; } this.v = 0; }
    else {
      const a = Math.abs(e.clientX - q.sx), b = Math.abs(e.clientY - q.sy); if (!q.moved) { if (Math.hypot(a, b) <= MOVED) return; q.moved = true; q.axis = b > a * 1.8 ? 'y' : 'x'; q.x = e.clientX; q.y = e.clientY; q.t = e.timeStamp; this.lookT = performance.now(); return; }
      if (q.axis === 'y' && a > 30 && a > b * 1.2) q.axis = 'x';
      if (q.axis === 'x') { const r = -dx * (3.2 / Math.min(W, H)) * (SENS[this.opt().sens] || 1), dt = clamp((e.timeStamp - q.t) / 1000, 0.004, 0.1); this.view.yaw += r; this.v += (r / dt - this.v) * 0.45; } else this.zoom(Math.exp((dy / H) * 1.8));
    }
    q.x = e.clientX; q.y = e.clientY; q.t = e.timeStamp; this.lookT = performance.now();
  }
  // 짧게 누른 것이면 true (대상 고르기)
  up(e) {
    const s = this.stick; if (s?.id === e.pointerId) { this.stick = null; this.mx = this.my = 0; this.push(false); this.draw(); return false; }
    const q = this.look.get(e.pointerId); if (!q) return false; this.look.delete(e.pointerId); if (e.timeStamp - q.t > 60 || q.axis !== 'x') this.v = 0; this.v = clamp(this.v, -7, 7); return !q.moved && e.type === 'pointerup' && e.timeStamp - q.t < 400 && this.look.size === 0;
  }
  // 손을 떼면 돌던 시점이 부드럽게 멈추고, 옆으로 이동하면 시점이 천천히 따라온다
  frame(dt, now) {
    if (this.look.size) { this.f = 0; return; } if (this.v) { this.view.yaw += this.v * dt; this.v *= Math.exp(-dt * 7); if (Math.abs(this.v) < 0.03) this.v = 0; }
    const w = this.opt().follow === 'on' && !this.view.top && now - this.lookT > 500 ? followRate(this.mx) : 0; this.f += (w - this.f) * Math.min(1, dt * 5); if (Math.abs(this.f) > 0.002) this.view.yaw -= this.f * dt;
  }
  reset() { this.push(false); this.stick = null; this.look.clear(); this.mx = this.my = this.v = this.f = 0; this.draw(); }
  draw() { const s = this.stick, e = this.el; e.classList.toggle('idle', !s); let a = 0, b = 0; if (s) { a = s.x - s.bx; b = s.y - s.by; const k = Math.min(1, (this.far ? STICK.dash[1] : STICK.R) / (Math.hypot(a, b) || 1)); a *= k; b *= k; } e.firstElementChild.style.translate = s ? `${a}px ${b}px` : ''; }
}

// 버튼. click 은 다른 손가락이 화면에 닿아 있으면 생기지 않을 수 있어 터치를 직접 받는다. 마우스와 키보드는 onclick 그대로
// now: 누르는 순간 실행(돌진, 필살기, 아이템). 아니면 뗄 때 실행(창을 여는 버튼. 열린 창이 같은 손가락에 눌리지 않게 click 을 막는다)
export function press(el, fn, now) {
  const off = () => { for (const b of el.querySelectorAll('.hit')) b.classList.remove('hit'); el.classList.remove('hit'); };
  el.addEventListener('touchstart', (e) => { (e.target.closest('button') || el).classList.add('hit'); if (now) { e.preventDefault(); fn(e); } }, { passive: false });
  el.addEventListener('touchend', (e) => { off(); e.preventDefault(); if (now) return; const t = e.changedTouches[0], u = document.elementFromPoint(t.clientX, t.clientY); if (u && el.contains(u)) fn(e); }, { passive: false });
  el.addEventListener('touchcancel', off);
}

// 앱이나 브라우저의 줄이 페이지 일부를 자르면 위아래로 가려진 길이를 알려 준다. 스크롤로 크게 벗어난 것은 잘림이 아니므로 0
export function hidden(box, seen, max = 130) { const f = (v) => (v > 1 && v <= max ? Math.round(v) : 0); return seen.width && seen.height ? [f(seen.top - box.top), f(box.bottom - seen.bottom)] : [0, 0]; }
export function watchEdges(el, set) {
  if (!globalThis.IntersectionObserver) return; let was = '0,0'; const T = Array.from({ length: 101 }, (_, i) => i / 100);
  const io = new IntersectionObserver((L) => { const e = L[L.length - 1], h = hidden(e.boundingClientRect, e.intersectionRect), k = h.join(); if (k === was) return; log.info('RENDER', { event: 'edges', before: was, after: k }); was = k; set(...h); }, { threshold: T });
  io.observe(el); addEventListener('resize', () => { io.unobserve(el); io.observe(el); });
}
