// VERSION: v8.0.0 — 2026-12-29 — 장벽 피해 감소(coverOf), 장벽에 가리는 사거리(occOf), 사선을 막지 않는 자동 장착
// 부품 지도: Map<"x,y,z", { x, y, z, k, lv, hp }>, 지도의 body = 늘어난 본체 칸 수. +z 가 앞.
// 본체는 y=0 층의 판이다. 체력이 없어 부서지지 않으며 블록은 윗면·옆면에, 전방향 바퀴는 밑면(y=-1)에 붙는다.
import { PARTS, RULES, isFrame, direct } from './data.js';

export const key = (x, y, z) => `${x},${y},${z}`;
export const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
// 본체 칸이 늘어나는 순서: 3×3 에서 시작해 한 겹씩, 겹 안에서는 변의 가운데부터 좌우 짝으로 채운다
export const CELLS = (() => { const L = []; for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) L.push([x, z]); const r = ([x, z]) => Math.max(1, Math.abs(x), Math.abs(z)), m = ([x, z]) => Math.abs(x) + Math.abs(z); return L.sort((a, b) => r(a) - r(b) || m(a) - m(b) || Math.abs(b[0]) - Math.abs(a[0]) || b[1] - a[1] || a[0] - b[0]); })();
const CI = new Map(CELLS.map(([x, z], i) => [`${x},${z}`, i]));
export const bodyN = (parts) => 9 + (parts.body || 0);
export const cellsOf = (parts) => CELLS.slice(0, bodyN(parts));
export const bodyOf = (parts) => { const n = bodyN(parts), r = n > 81 ? 5 : n > 49 ? 4 : n > 25 ? 3 : n > 9 ? 2 : 1; return [r, r]; };   // 가운데에서 가장 먼 칸까지
export const bodyName = (n) => `${9 + n}칸`;
export const inBody = (parts, x, y, z) => y === 0 && (CI.get(`${x},${z}`) ?? 1e9) < bodyN(parts);
export const frameAt = (parts, x, y, z) => { if (inBody(parts, x, y, z)) return true; const q = parts.get(key(x, y, z)); return !!q && isFrame(q.k); };
export const coreOf = (parts) => { for (const q of parts.values()) if (q.k === 'core') return q; return null; };
// 코어를 감싸는 기본 블록과 전방향 바퀴 4개
export function baseOf(parts) {
  const c = coreOf(parts) || { x: 0, y: 1, z: 0 }, L = [];
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) L.push(['frame', c.x + x, c.y, c.z + z]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) L.push(['hover', x, -1, z]);
  return L;
}
// 코어는 본체 크기의 정육면체 안에만 둘 수 있다
export function whyNotCore(parts, x, y, z) {
  const [a] = bodyOf(parts); if (![x, y, z].every(Number.isInteger)) return '둘 수 없는 자리입니다';
  if (!inBody(parts, x, 0, z) || y < 1 || y > a * 2 + 1) return `코어는 본체(${bodyName(parts.body || 0)}) 위 정육면체 범위 안에만 둘 수 있습니다`;
  const o = parts.get(key(x, y, z)); if (o) return o.k === 'core' ? '이미 코어가 있는 자리입니다' : '이미 부품이 있습니다';
  return DIRS.some(([p, q, r]) => { const n = parts.get(key(x + p, y + q, z + r)); return n?.k !== 'core' && frameAt(parts, x + p, y + q, z + r); }) ? null : '블록이나 본체에 붙여야 합니다';
}
// 놓을 수 없는 이유를 돌려준다. null 이면 가능
export function whyNot(parts, k, x, y, z) {
  const d = Object.hasOwn(PARTS, k) && PARTS[k], [a, b] = bodyOf(parts);
  if (k === 'core') return whyNotCore(parts, x, y, z);
  if (!d) return '달 수 없는 부품입니다';
  if (![x, y, z].every(Number.isInteger) || Math.abs(x) > a + 2 || y < -1 || y > RULES.maxY || Math.abs(z) > b + 3) return '기지 크기를 벗어났습니다';
  if (inBody(parts, x, y, z) || parts.has(key(x, y, z))) return '이미 부품이 있습니다';
  if (parts.size >= RULES.maxParts) return `부품은 ${RULES.maxParts}개까지입니다`;
  if (d.type === 'lift') return y === -1 && inBody(parts, x, 0, z) ? null : '전방향 바퀴는 본체 밑면에 답니다';
  if (y < 0) return '본체 밑면에는 전방향 바퀴만 답니다';
  if (k === 'ram') return y <= 1 && frameAt(parts, x, y, z - 1) ? null : '충각은 블록이나 본체 앞면에 답니다';
  return DIRS.some(([p, q, r]) => frameAt(parts, x + p, y + q, z + r)) ? null : '블록이나 본체에 붙여야 합니다';
}

// 코어에서 출발해 블록과 본체를 타고 닿지 않는 부품 목록. body=false 면 코어 덩어리가 본체에서 떨어진 상태
export function linked(parts) {
  const c = coreOf(parts), ok = new Set(), q = []; let body = false; if (!c) return { off: [], body: true, ok };
  const push = (x, y, z) => {
    if (inBody(parts, x, y, z)) { if (!body) { body = true; for (const [i, j] of cellsOf(parts)) q.push([i, 0, j]); } return; }
    const h = key(x, y, z), n = parts.get(h); if (!n || ok.has(h)) return; ok.add(h); if (isFrame(n.k)) q.push([x, y, z]);
  };
  push(c.x, c.y, c.z);
  while (q.length) { const [x, y, z] = q.pop(); for (const [a, b, d] of DIRS) push(x + a, y + b, z + d); }
  return { off: [...parts.values()].filter((n) => !ok.has(key(n.x, n.y, n.z)) && !(PARTS[n.k].type === 'lift')), body, ok };
}
export const loose = (parts) => linked(parts).off;

// 무기를 둘러싼 26칸(상하좌우앞뒤와 대각선)에 있는 장벽(블록) 수와, 그만큼 줄어드는 피해 비율
export function coverOf(parts, q) { let n = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (a || b || c) { const o = parts.get(key(q.x + a, q.y + b, q.z + c)); if (o && PARTS[o.k].type === 'block') n++; } return n; }
export const coverCut = (n) => Math.min(RULES.coverMax, n * RULES.cover);
// 둘레를 32방향으로 나눠, 같은 높이의 장벽에 가려 쏠 수 없는 방향을 비트로 돌려준다. 방향 i 의 가운데 각도 = (i + 0.5) × 11.25°, 0° = 앞(+z)
export const SECT = 32; const TAU = Math.PI * 2, wr = (a) => a - Math.round(a / TAU) * TAU;
export const sector = (a) => Math.floor((((a % TAU) + TAU) % TAU) / TAU * SECT) % SECT;
export function occOf(parts, q) {
  let m = 0; if (!direct(q.k)) return 0;
  for (const o of parts.values()) {
    if (o.y !== q.y || PARTS[o.k].type !== 'block') continue; const dx = o.x - q.x, dz = o.z - q.z, A = Math.atan2(dx, dz); let h = 0;
    for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) h = Math.max(h, Math.abs(wr(Math.atan2(dx + a, dz + b) - A)));
    for (let i = 0; i < SECT; i++) if (Math.abs(wr(((i + 0.5) / SECT) * TAU - A)) <= h) m |= 1 << i;
  }
  return m >>> 0;
}
export const openRate = (m) => { let n = 0; for (let i = 0; i < SECT; i++) if (!((m >>> i) & 1)) n++; return n / SECT; };

// 자동 장착 위치. 블록은 코어를 감싸고, 무기는 위쪽 가운데, 톱날은 옆면, 유틸은 짝이 되는 무기 옆을 고른다
export function autoSpot(parts, k) {
  const d = PARTS[k], c = coreOf(parts), seen = new Set(), from = [], [ha] = bodyOf(parts); let best = null, bs = -Infinity;
  for (const p of parts.values()) if (isFrame(p.k)) from.push([p.x, p.y, p.z]);
  for (const [i, j] of cellsOf(parts)) from.push([i, 0, j]);
  const guns = d.type === 'block' ? [...parts.values()].filter((q) => direct(q.k)) : [], lines = (x, y, z) => { let n = 0; for (const q of guns) if (q.y === y && Math.max(Math.abs(q.x - x), Math.abs(q.z - z)) < 3) n += 2.5; return n; };   // 블록이 무기 사선을 막지 않게
  for (const [px, py, pz] of from) for (const [a, b, e] of DIRS) {
    const x = px + a, y = py + b, z = pz + e, h = key(x, y, z);
    if (seen.has(h)) continue; seen.add(h);
    if (whyNot(parts, k, x, y, z)) continue;
    let s = -Math.hypot(x, z) - y * 0.6;
    if (d.type === 'block') s = -Math.abs(x - c.x) - Math.abs(z - c.z) - Math.abs(y - c.y) * 1.2 - (y === 0 ? 20 : 0) - (Math.abs(x) > ha ? 4 : 0) - lines(x, y, z);
    else if (d.type === 'lift') s = Math.hypot(x, z) + (parts.has(key(-x, -1, -z)) ? 4 : 0) + (parts.has(key(-x, -1, z)) ? 2 : 0);   // 짝이 맞게 바깥부터
    else if (d.mel && k !== 'ram' && d.range < 7.6) s = (y === 0 ? 8 : 0) + z * 0.5 - y * 2;
    else if (k === 'ram') s = z * 2 - Math.abs(x) - y * 3;
    else {
      if (y === 0) s -= 2.5;
      for (const q of parts.values()) {
        if (Math.max(Math.abs(q.x - x), Math.abs(q.y - y), Math.abs(q.z - z)) !== 1) continue;
        if (PARTS[q.k].evo === k || d.evo === q.k) s += 2.5; else if (k === 'crew' && PARTS[q.k].type === 'weapon') s += 0.7;
      }
    }
    if (s > bs - 6 && direct(k) && k !== 'ram') s -= 9 * (1 - openRate(occOf(parts, { x, y, z, k })));
    if (s > bs) { bs = s; best = [x, y, z]; }
  }
  return best;
}
