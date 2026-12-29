// VERSION: v0.1.0 — 2026-12-29 — 시드 난수 (같은 시드면 같은 판)
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const between = (R, [lo, hi]) => lo + R() * (hi - lo);
export const pickOne = (R, list) => list[Math.floor(R() * list.length)];
export function shuffle(R, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
