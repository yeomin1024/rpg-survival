// VERSION: v3.0.0 — 2026-12-27 — 차량 조립 규칙(신규). 서버 판정과 화면 미리보기가 같은 함수를 쓴다
// 부품 지도: Map<"x,y,z", { x, y, z, k, lv, hp }>. +z 가 앞, y=0 이 바닥층.
import { PARTS, RULES, isFrame } from './data.js';

export const key = (x, y, z) => `${x},${y},${z}`;
export const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export const BASE = [];
for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) if (x || z) BASE.push(['frame', x, 0, z]);
BASE.push(['frame', 0, 0, 2], ['wheel', -2, 0, -1], ['wheel', 2, 0, -1], ['wheel', -2, 0, 1], ['wheel', 2, 0, 1]);

const frameAt = (parts, x, y, z) => { const q = parts.get(key(x, y, z)); return !!q && isFrame(q.k); };

// 놓을 수 없는 이유를 돌려준다. null 이면 가능
export function whyNot(parts, k, x, y, z) {
  const d = Object.hasOwn(PARTS, k) && PARTS[k], B = RULES.bound;
  if (!d || k === 'core') return '달 수 없는 부품입니다';
  if (![x, y, z].every(Number.isInteger) || Math.abs(x) > B.x || y < 0 || y > B.y || Math.abs(z) > B.z) return '차체 크기를 벗어났습니다';
  if (parts.has(key(x, y, z))) return '이미 부품이 있습니다';
  if (parts.size >= RULES.maxParts) return `부품은 ${RULES.maxParts}개까지입니다`;
  if (d.type === 'wheel') {
    if (y !== 0) return '바퀴는 바닥층에만 답니다';
    if (!frameAt(parts, x - Math.sign(x), y, z) || !x) return '바퀴는 블록 옆면에 답니다';
    return null;
  }
  if (k === 'ram') return y <= 1 && frameAt(parts, x, y, z - 1) ? null : '충각은 블록 앞면에 답니다';
  return DIRS.some(([a, b, c]) => frameAt(parts, x + a, y + b, z + c)) ? null : '블록에 붙여야 합니다';
}

// 코어에서 블록을 타고 닿지 않는 부품 목록
export function loose(parts) {
  const ok = new Set(), q = [[0, 0, 0]]; ok.add(key(0, 0, 0));
  while (q.length) {
    const [x, y, z] = q.pop();
    for (const [a, b, c] of DIRS) {
      const h = key(x + a, y + b, z + c), n = parts.get(h);
      if (!n || ok.has(h)) continue;
      ok.add(h); if (isFrame(n.k)) q.push([n.x, n.y, n.z]);
    }
  }
  return [...parts.values()].filter((q2) => !ok.has(key(q2.x, q2.y, q2.z)));
}

// 자동 장착 위치. 무기는 위쪽 가운데, 톱날은 옆면, 유틸은 짝이 되는 무기 옆을 고른다
export function autoSpot(parts, k) {
  const d = PARTS[k], seen = new Set(); let best = null, bs = -Infinity;
  for (const p of parts.values()) {
    if (!isFrame(p.k)) continue;
    for (const [a, b, c] of DIRS) {
      const x = p.x + a, y = p.y + b, z = p.z + c, h = key(x, y, z);
      if (seen.has(h)) continue; seen.add(h);
      if (whyNot(parts, k, x, y, z)) continue;
      let s = -Math.hypot(x, z) - y * 0.6;
      if (d.type === 'block') s = -Math.abs(x) * 2 - Math.abs(z) - y * 5 - (y === 0 && Math.abs(x) > 1 ? 30 : 0);
      else if (d.type === 'wheel') { let side = 0; for (const q of parts.values()) if (PARTS[q.k].type === 'wheel') side += Math.sign(q.x); s = -Math.abs(z) - Math.sign(x) * side * 3; }
      else if (k === 'saw') s = (y === 0 ? 8 : 0) + z * 0.5 - (y === 0 && Math.abs(x) < 1 && z < 0 ? 3 : 0);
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
  }
  return best;
}
