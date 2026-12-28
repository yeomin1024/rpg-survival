// VERSION: v4.0.0 — 2026-12-28 — 본체(3×3부터)·코어 범위·코어 기준 연결 판정
// 부품 지도: Map<"x,y,z", { x, y, z, k, lv, hp }>, 지도의 body = 본체 단계. +z 가 앞.
// 본체는 y=0 층의 판이다. 체력이 없어 부서지지 않으며 바퀴와 블록이 여기에 붙는다.
import { PARTS, RULES, isFrame } from './data.js';

export const key = (x, y, z) => `${x},${y},${z}`;
export const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export const BODY = [[1, 1], [1, 2], [2, 2], [2, 3], [3, 3]];          // 단계별 반너비·반길이 → 3×3, 3×5, 5×5, 5×7, 7×7
export const bodyOf = (parts) => BODY[parts.body || 0];
export const bodyName = (n) => BODY[n].map((v) => v * 2 + 1).join('×');
export const inBody = (parts, x, y, z) => { const [a, b] = bodyOf(parts); return y === 0 && Math.abs(x) <= a && Math.abs(z) <= b; };
export const frameAt = (parts, x, y, z) => { if (inBody(parts, x, y, z)) return true; const q = parts.get(key(x, y, z)); return !!q && isFrame(q.k); };
export const coreOf = (parts) => { for (const q of parts.values()) if (q.k === 'core') return q; return null; };
// 코어를 감싸는 기본 블록과 바퀴 4개
export function baseOf(parts) {
  const [a, b] = bodyOf(parts), c = coreOf(parts) || { x: 0, y: 1, z: 0 }, L = [];
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) L.push(['frame', c.x + x, c.y, c.z + z]);
  for (const x of [-a - 1, a + 1]) for (const z of [-b, b]) L.push(['wheel', x, 0, z]);
  return L;
}
// 코어는 본체 크기의 정육면체 안에만 둘 수 있다
export function whyNotCore(parts, x, y, z) {
  const [a, b] = bodyOf(parts); if (![x, y, z].every(Number.isInteger)) return '둘 수 없는 자리입니다';
  if (Math.abs(x) > a || Math.abs(z) > b || y < 1 || y > b * 2 + 1) return `코어는 본체(${bodyName(parts.body || 0)}) 위 정육면체 범위 안에만 둘 수 있습니다`;
  const o = parts.get(key(x, y, z)); if (o) return o.k === 'core' ? '이미 코어가 있는 자리입니다' : '이미 부품이 있습니다';
  return DIRS.some(([p, q, r]) => { const n = parts.get(key(x + p, y + q, z + r)); return n?.k !== 'core' && frameAt(parts, x + p, y + q, z + r); }) ? null : '블록이나 본체에 붙여야 합니다';
}
// 놓을 수 없는 이유를 돌려준다. null 이면 가능
export function whyNot(parts, k, x, y, z) {
  const d = Object.hasOwn(PARTS, k) && PARTS[k], [a, b] = bodyOf(parts);
  if (k === 'core') return whyNotCore(parts, x, y, z);
  if (!d) return '달 수 없는 부품입니다';
  if (![x, y, z].every(Number.isInteger) || Math.abs(x) > a + 2 || y < 0 || y > RULES.maxY || Math.abs(z) > b + 3) return '기지 크기를 벗어났습니다';
  if (inBody(parts, x, y, z) || parts.has(key(x, y, z))) return '이미 부품이 있습니다';
  if (parts.size >= RULES.maxParts) return `부품은 ${RULES.maxParts}개까지입니다`;
  if (d.type === 'wheel') return y === 0 && Math.abs(x) === a + 1 && Math.abs(z) <= b ? null : '바퀴는 본체 옆면에 답니다';
  if (k === 'ram') return y <= 1 && frameAt(parts, x, y, z - 1) ? null : '충각은 블록이나 본체 앞면에 답니다';
  return DIRS.some(([p, q, r]) => frameAt(parts, x + p, y + q, z + r)) ? null : '블록이나 본체에 붙여야 합니다';
}

// 코어에서 출발해 블록과 본체를 타고 닿지 않는 부품 목록. body=false 면 코어 덩어리가 본체에서 떨어진 상태
export function linked(parts) {
  const c = coreOf(parts), ok = new Set(), q = []; let body = false; if (!c) return { off: [], body: true, ok };
  const push = (x, y, z) => {
    if (inBody(parts, x, y, z)) { if (!body) { body = true; const [a, b] = bodyOf(parts); for (let i = -a; i <= a; i++) for (let j = -b; j <= b; j++) q.push([i, 0, j]); } return; }
    const h = key(x, y, z), n = parts.get(h); if (!n || ok.has(h)) return; ok.add(h); if (isFrame(n.k)) q.push([x, y, z]);
  };
  push(c.x, c.y, c.z);
  while (q.length) { const [x, y, z] = q.pop(); for (const [a, b, d] of DIRS) push(x + a, y + b, z + d); }
  return { off: [...parts.values()].filter((n) => !ok.has(key(n.x, n.y, n.z)) && !(PARTS[n.k].type === 'wheel')), body, ok };
}
export const loose = (parts) => linked(parts).off;

// 자동 장착 위치. 블록은 코어를 감싸고, 무기는 위쪽 가운데, 톱날은 옆면, 유틸은 짝이 되는 무기 옆을 고른다
export function autoSpot(parts, k) {
  const d = PARTS[k], c = coreOf(parts), seen = new Set(), from = [], [ha, hb] = bodyOf(parts); let best = null, bs = -Infinity;
  for (const p of parts.values()) if (isFrame(p.k)) from.push([p.x, p.y, p.z]);
  for (let i = -ha; i <= ha; i++) for (let j = -hb; j <= hb; j++) from.push([i, 0, j]);
  for (const [px, py, pz] of from) for (const [a, b, e] of DIRS) {
    const x = px + a, y = py + b, z = pz + e, h = key(x, y, z);
    if (seen.has(h)) continue; seen.add(h);
    if (whyNot(parts, k, x, y, z)) continue;
    let s = -Math.hypot(x, z) - y * 0.6;
    if (d.type === 'block') s = -Math.abs(x - c.x) - Math.abs(z - c.z) - Math.abs(y - c.y) * 1.2 - (y === 0 ? 20 : 0) - (Math.abs(x) > ha ? 4 : 0);
    else if (d.type === 'wheel') { let side = 0; for (const q of parts.values()) if (PARTS[q.k].type === 'wheel') side += Math.sign(q.x); s = -Math.abs(z) - Math.sign(x) * side * 3; }
    else if (k === 'saw') s = (y === 0 ? 8 : 0) + z * 0.5 - y * 2;
    else if (k === 'ram') s = z * 2 - Math.abs(x) - y * 3;
    else {
      if (y === 0) s -= 2.5;
      for (const q of parts.values()) {
        if (Math.max(Math.abs(q.x - x), Math.abs(q.y - y), Math.abs(q.z - z)) !== 1) continue;
        if (PARTS[q.k].evo === k || d.evo === q.k) s += 2.5; else if (k === 'crew' && PARTS[q.k].type === 'weapon') s += 0.7;
      }
    }
    if (s > bs) { bs = s; best = [x, y, z]; }
  }
  return best;
}
