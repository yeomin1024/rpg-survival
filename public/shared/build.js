// VERSION: v9.0.0 — 2026-12-31 — 여러 칸을 차지하는 무기(partAt), 충각·근거리 규칙 삭제
// 부품 지도: Map<"x,y,z", { x, y, z, k, lv, mx, hp }>. 여러 칸짜리 무기는 뒤·왼쪽 칸이 열쇠이고 나머지 칸은 partAt 으로 찾는다.
// 지도의 body = 늘어난 본체 칸 수. +z 가 앞.
// 본체는 y=0 층의 판이다. 체력이 없어 부서지지 않으며 블록은 윗면·옆면에, 전방향 바퀴는 밑면(y=-1)에 붙는다.
import { PARTS, RULES, SHIP_AT, shipStage, isFrame, FOOT, footStep, footOf } from './data.js';

export const key = (x, y, z) => `${x},${y},${z}`;
// 그 칸을 차지한 부품. 큰 무기(앞뒤 2칸, 2×2 칸)의 나머지 칸도 찾는다
export function partAt(parts, x, y, z) {
  const q = parts.get(key(x, y, z)); if (q) return q;
  for (const [a, b] of [[0, 1], [1, 0], [1, 1]]) { const o = parts.get(key(x - a, y, z - b)); if (o && (o.lv || 1) > 3) { const f = footStep(o.k, o.lv); if (f > 1 || (f && !a)) return o; } }
}
export const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
// 본체 칸이 늘어나는 순서: 3×3 에서 시작해 한 겹씩, 겹 안에서는 변의 가운데부터 좌우 짝으로 채운다
export const CELLS = (() => { const L = []; for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) L.push([x, z]); const r = ([x, z]) => Math.max(1, Math.abs(x), Math.abs(z)), m = ([x, z]) => Math.abs(x) + Math.abs(z); return L.sort((a, b) => r(a) - r(b) || m(a) - m(b) || Math.abs(b[0]) - Math.abs(a[0]) || b[1] - a[1] || a[0] - b[0]); })();
const index = (L) => new Map(L.map(([x, z], i) => [`${x},${z}`, i])), CI = index(CELLS);
// 배 모양 본체(parts.ship): 좁고 길며 앞이 뾰족하다. 단계별 갑판 [반폭, 뒤끝, 앞끝, 그 앞줄들의 반폭] 을 차례로 채운다. 칸 수는 네모 본체와 같다
export const SHIP_CELLS = (() => {
  const L = [], has = new Set();
  for (const [w, z0, z1, tip] of [[1, -1, 1, []], [1, -2, 2, [0]], [1, -3, 3, [0]], [2, -4, 2, [1, 1, 0]], [2, -5, 4, [1, 1, 0]], [3, -5, 4, [2, 2, 1, 0]], [4, -6, 4, [3, 3, 2, 1]]]) {
    const N = [], row = (z, r) => { for (let x = -r; x <= r; x++) if (!has.has(`${x},${z}`)) N.push([x, z]); };
    for (let z = z0; z <= z1; z++) row(z, w); tip.forEach((r, i) => row(z1 + 1 + i, r));
    const d = ([x, z]) => x * x + (z * z) / 4; N.sort((a, b) => d(a) - d(b) || Math.abs(a[0]) - Math.abs(b[0]) || b[1] - a[1] || a[0] - b[0]); for (const c of N) { has.add(c.join()); L.push(c); }
  }
  return L;
})();
const SI = index(SHIP_CELLS), SBOX = (() => { let x = 0, a = 0, b = 0; return SHIP_CELLS.map(([i, j]) => [x = Math.max(x, Math.abs(i)), a = Math.min(a, j), b = Math.max(b, j)]); })();
// 선체 외곽선(배 모양 본체): 갑판 칸을 모두 품는 가장 날씬한 모양. 충돌 규칙과 화면(sea/ship3d.js)이 같은 선을 쓴다
// HULL = 단계별 [고물 길이, 뱃머리 길이]. 단계 사이 레벨에서는 다음 단계 쪽으로 조금씩 늘어난다
const HULL = [[0.8, 1.2], [1.2, 1.8], [1.8, 2.4], [2.4, 3], [3.1, 3.7], [3.9, 4.6]], T0 = 0.42, lineC = new Map();
export const shape = (t) => (t <= 0 ? 0.84 : t >= 1 ? 0 : t < T0 ? 1 - 0.16 * ((T0 - t) / T0) ** 2 : 1 - ((t - T0) / (1 - T0)) ** 2.4);
export const stageMix = (lv) => { const s = shipStage(lv); return [s, s < 5 ? Math.min(1, (lv - SHIP_AT[s]) / (SHIP_AT[s + 1] - SHIP_AT[s])) : 0]; };
export function hullLines(n, lv) {
  const [stage, f] = stageMix(lv), h = `${n}/${stage}/${f}`; if (lineC.has(h)) return lineC.get(h);
  const cells = SHIP_CELLS.slice(0, n), up = HULL[Math.min(5, stage + 1)], st = HULL[stage][0] + (up[0] - HULL[stage][0]) * f, bw = HULL[stage][1] + (up[1] - HULL[stage][1]) * f;
  const x1 = Math.max(...cells.map((c) => Math.abs(c[0]))), z0 = Math.min(...cells.map((c) => c[1])), z1 = Math.max(...cells.map((c) => c[1])), zs = z0 - 0.5 - st; let best = null, bs = 1e9;
  for (let e = 0; e <= 5; e += 0.2) for (let w = 0.12; w <= 0.95; w += 0.06) {
    if (e + w * 4 >= bs) break; const zb = z1 + 0.5 + bw + e, B = x1 + 0.5 + w, at = (z) => B * shape((z - zs) / (zb - zs));
    if (cells.every(([x, z]) => Math.min(at(z - 0.5), at(z + 0.5)) >= Math.abs(x) + 0.55)) { bs = e + w * 4; best = { B, zb }; }
  }
  const { B, zb } = best || { B: x1 + 1.5, zb: z1 + 6 + bw }, at = (z) => B * shape((z - zs) / (zb - zs)), len = zb - zs;
  const tab = Float32Array.from({ length: 33 }, (_, i) => at(zs + (len * i) / 32)), half = (z) => { const q = ((z - zs) / len) * 32; return q <= 0 ? tab[0] : q >= 32 ? 0 : tab[q | 0] + (tab[(q | 0) + 1] - tab[q | 0]) * (q % 1); };   // half: at 을 표로 빠르게
  const side = [0, 0.2, T0, 0.62, 0.8, 0.92].map((t) => [B * shape(t), zs + len * t]), poly = [...side, [0, zb], ...side.map(([x, z]) => [-x, z]).reverse()];
  const o = { B, zs, zb, z0, z1, x1, st, bw, stage, f, at, half, poly, hl: len / 2, mid: (zs + zb) / 2 }; lineC.set(h, o); return o;
}
export const bodyN = (parts) => 9 + (parts.body || 0);
export const cellsOf = (parts) => (parts.ship ? SHIP_CELLS : CELLS).slice(0, bodyN(parts));
export const bodyOf = (parts) => { const n = bodyN(parts); if (parts.ship) { const [x, a, b] = SBOX[n - 1]; return [x, Math.max(-a, b)]; } const r = n > 81 ? 5 : n > 49 ? 4 : n > 25 ? 3 : n > 9 ? 2 : 1; return [r, r]; };   // 가운데에서 가장 먼 칸까지
// 부딪히는 범위 [x0, x1, z0, z1]. 배는 칸 밖으로 나온 뱃머리와 고물까지 한 칸씩 더 잡는다
export const boxOf = (parts) => { if (parts.ship) { const [x, a, b] = SBOX[bodyN(parts) - 1]; return [-x, x, a - 1, b + 1]; } const [r] = bodyOf(parts); return [-r, r, -r, r]; };
export const bodyName = (n) => `${9 + n}칸`;
export const inBody = (parts, x, y, z) => y === 0 && ((parts.ship ? SI : CI).get(`${x},${z}`) ?? 1e9) < bodyN(parts);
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
  const o = partAt(parts, x, y, z); if (o) return o.k === 'core' ? '이미 코어가 있는 자리입니다' : '이미 부품이 있습니다';
  return DIRS.some(([p, q, r]) => { const n = parts.get(key(x + p, y + q, z + r)); return n?.k !== 'core' && frameAt(parts, x + p, y + q, z + r); }) ? null : '블록이나 본체에 붙여야 합니다';
}
// 놓을 수 없는 이유를 돌려준다. null 이면 가능. skip: 없는 셈 칠 부품(강화로 커지는 무기 자신)
export function whyNot(parts, k, x, y, z, lv = 1, skip = null) {
  const d = Object.hasOwn(PARTS, k) && PARTS[k], [a, b] = bodyOf(parts);
  if (k === 'core') return whyNotCore(parts, x, y, z);
  if (!d) return '달 수 없는 부품입니다';
  if (![x, y, z].every(Number.isInteger)) return '기지 크기를 벗어났습니다';
  const C = FOOT[footStep(k, lv)]; let hold = false;
  for (const [i, j] of C) {
    const u = x + i, w = z + j, o = partAt(parts, u, y, w);
    if (Math.abs(u) > a + 2 || y < -1 || y > RULES.maxY || Math.abs(w) > b + 3) return '기지 크기를 벗어났습니다';
    if (inBody(parts, u, y, w) || (o && o !== skip)) return C.length > 1 ? `${C.length}칸을 차지하는 무기입니다. 빈 칸이 모자랍니다` : '이미 부품이 있습니다';
    if (d.type !== 'lift' && y >= 0 && parts.ship && !inBody(parts, u, 0, w)) return '본체 위에만 답니다';                 // 배: 부품은 갑판 위에만
    hold ||= DIRS.some(([p, q, r]) => frameAt(parts, u + p, y + q, w + r));
  }
  if (!skip && parts.size >= RULES.maxParts) return `부품은 ${RULES.maxParts}개까지입니다`;
  if (d.type === 'lift') return y === -1 && inBody(parts, x, 0, z) ? null : '전방향 바퀴는 본체 밑면에 답니다';
  if (y < 0) return '본체 밑면에는 전방향 바퀴만 답니다';
  return hold ? null : '블록이나 본체에 붙여야 합니다';
}
// 강화로 커질 무기의 새 자리: 지금 칸을 품는 자리부터, 없으면 다른 빈자리. 없으면 null
export function growSpot(parts, q, lv) {
  if (footStep(q.k, lv) === footStep(q.k, q.lv)) return [q.x, q.y, q.z];
  for (const [a, b] of [[0, 0], [0, -1], [-1, 0], [-1, -1]]) if (!whyNot(parts, q.k, q.x + a, q.y, q.z + b, lv, q)) return [q.x + a, q.y, q.z + b];
  return autoSpot(parts, q.k, lv, q);
}

// 코어에서 출발해 블록과 본체를 타고 닿지 않는 부품 목록. body=false 면 코어 덩어리가 본체에서 떨어진 상태
export function linked(parts) {
  const c = coreOf(parts), ok = new Set(), q = []; let body = false; if (!c) return { off: [], body: true, ok };
  const push = (x, y, z) => {
    if (inBody(parts, x, y, z)) { if (!body) { body = true; for (const [i, j] of cellsOf(parts)) q.push([i, 0, j]); } return; }
    const n = partAt(parts, x, y, z); if (!n) return; const h = key(n.x, n.y, n.z); if (ok.has(h)) return; ok.add(h); if (isFrame(n.k)) q.push([x, y, z]);
  };
  push(c.x, c.y, c.z);
  while (q.length) { const [x, y, z] = q.pop(); for (const [a, b, d] of DIRS) push(x + a, y + b, z + d); }
  return { off: [...parts.values()].filter((n) => !ok.has(key(n.x, n.y, n.z)) && !(PARTS[n.k].type === 'lift')), body, ok };
}
export const loose = (parts) => linked(parts).off;

// 두 부품이 맞닿았는지(대각선 포함)
export const touching = (a, b) => Math.abs(a.y - b.y) < 2 && footOf(a).some(([i, j]) => footOf(b).some(([u, w]) => Math.max(Math.abs(a.x + i - b.x - u), Math.abs(a.z + j - b.z - w)) <= 1));
// 자동 장착 위치. 블록은 코어를 감싸고, 무기는 위쪽 가운데, 유틸은 짝이 되는 무기 옆을 고른다
export function autoSpot(parts, k, lv = 1, skip = null) {
  const d = PARTS[k], c = coreOf(parts), seen = new Set(), from = [], [ha] = bodyOf(parts); let best = null, bs = -Infinity;
  for (const p of parts.values()) if (isFrame(p.k)) from.push([p.x, p.y, p.z]);
  for (const [i, j] of cellsOf(parts)) from.push([i, 0, j]);
  for (const [px, py, pz] of from) for (const [a, b, e] of DIRS) {
    const x = px + a, y = py + b, z = pz + e, h = key(x, y, z);
    if (seen.has(h)) continue; seen.add(h);
    if (whyNot(parts, k, x, y, z, lv, skip)) continue;
    let s = -Math.hypot(x, z) - y * 0.6;
    if (d.type === 'block') s = -Math.abs(x - c.x) - Math.abs(z - c.z) - Math.abs(y - c.y) * 1.2 - (y === 0 ? 20 : 0) - (Math.abs(x) > ha ? 4 : 0);
    else if (d.type === 'lift') s = Math.hypot(x, z) + (parts.has(key(-x, -1, -z)) ? 4 : 0) + (parts.has(key(-x, -1, z)) ? 2 : 0);   // 짝이 맞게 바깥부터
    else {
      if (y === 0) s -= 2.5;
      for (const q of parts.values()) {
        if (!touching(q, { k, lv, x, y, z })) continue;
        if (PARTS[q.k].evo === k || d.evo === q.k) s += 2.5; else if (k === 'crew' && PARTS[q.k].type === 'weapon') s += 0.7;
      }
    }
    if (s > bs) { bs = s; best = [x, y, z]; }
  }
  return best;
}
