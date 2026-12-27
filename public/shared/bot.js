// VERSION: v3.0.0 — 2026-12-27 — 차량 운전·조립 AI (전면 재작성)
import { PARTS, GRADES, RULES } from './data.js';

const score = (g, p, c) => {
  if (c.t === 'relic') return ({ dmg: 5, rate: 5, hull: 4, armor: 4, mend: 3 }[c.k] || 2) + g.R();
  const d = PARTS[c.k], own = [...p.parts.values()].filter((q) => q.k === c.k && q.lv === c.lv).length;
  return (d.type === 'weapon' ? (c.k === 'ram' ? 2 : 6) : d.type === 'util' ? 4 : 3) + c.lv * 2 + own * 2 + g.R() * 2;
};

// 0.2초마다 방향을 정한다: 몬스터 무리를 피해 돌며 고철을 줍고, 약한 상대나 알맞은 던전으로 간다
export function think(g, p, dt) {
  const A = p.ai; A.t = (A.t || 0) - dt; if (A.t > 0) return; A.t = 0.2;
  if (p.cards) { let b = 0; p.cards.forEach((c, i) => { if (score(g, p, c) > score(g, p, p.cards[b])) b = i; }); g.cmd(p.id, { c: 'pick', i: b }); }
  if ((A.fix = (A.fix || 0) - 0.2) <= 0) { A.fix = 4; if (p.parts.size < RULES.maxParts) { g.cmd(p.id, { c: 'rebuild', quiet: true }); if (p.scrap > 160 && p.parts.size < 45) { p.scrap -= 48; g.give(p, 'iron', 1, 2); } } }
  const core = g.core(p), hurt = core.hp / core.mhp < 0.55; let x = 0, z = 0, n = 0, close = 0;
  for (const [m, e] of g.near(p.x, p.z, 13)) { const w = (m.d.boss ? 5 : m.elite ? 2.5 : 1) / (e + 1.5); x += ((p.x - m.x) / (e + 1)) * w; z += ((p.z - m.z) / (e + 1)) * w; n++; if (e < 5) close++; }
  const go = (tx, tz, w) => { const a = tx - p.x, b = tz - p.z, d = Math.hypot(a, b) || 1; x += (a / d) * w; z += (b / d) * w; return d; };
  const gate = p.zone && g.gates.find((q) => q.id === p.zone);
  if (gate) {
    for (const [a, b, r] of gate.pillars) { const u = p.x - a, v = p.z - b, d = Math.hypot(u, v); if (d < r + 5.5) { const w = 5 / Math.max(0.5, d - r); x += (u / d + v / d) * w; z += (v / d - u / d) * w; } }
    if (gate.cleared) { if (go(gate.cx, -RULES.arenaR + 5, 6) < 5) g.cmd(p.id, { c: 'enter' }); }
    else { const a = Math.atan2(p.x - gate.cx, p.z) + 0.6; go(gate.cx + Math.sin(a) * 20, Math.cos(a) * 20, 2.5); }
  } else {
    let best = null, bd = 25; for (const d of g.drops) { const q = Math.hypot(d.x - p.x, d.z - p.z) - (d.t === 'scrap' ? 0 : 12); if (q < bd) { bd = q; best = d; } }
    if (best) go(best.x, best.z, hurt ? 0.5 : 1.6);
    const foe = g.pvp && g.players.filter((q) => q !== p && q.state === 'alive' && !q.zone && q.power * (1.35 - g.time / 1800) < p.power).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    const big = g.pvp && g.players.find((q) => q !== p && q.state === 'alive' && q.zone === p.zone && q.power > p.power * 1.3 && Math.hypot(q.x - p.x, q.z - p.z) < 26);
    if (big && !g.king) go(big.x, big.z, -2.5);
    if (g.king && !hurt) { const d = Math.hypot(g.king.x - p.x, g.king.z - p.z); go(g.king.x, g.king.z, d > 16 ? 3 : -1.5); }
    else if (foe && !hurt && Math.hypot(foe.x - p.x, foe.z - p.z) < 70) { const d = go(foe.x, foe.z, 1.6); if (d < 10 && d > 4) g.cmd(p.id, { c: 'boost' }); }
    else { const q = !hurt && g.gates.find((k) => !k.cleared && p.power > GRADES[k.grade].rec * 1.15 && Math.hypot(k.x - p.x, k.z - p.z) < 60); if (q && go(q.x, q.z, 2.2) < 5) g.cmd(p.id, { c: 'enter' }); }
    const h = RULES.half - 16; if (Math.abs(p.x) > h) x -= Math.sign(p.x) * 4; if (Math.abs(p.z) > h) z -= Math.sign(p.z) * 4;
  }
  A.w = (A.w || g.R() * 6) + 0.05; x += Math.sin(A.w) * 0.7; z += Math.cos(A.w) * 0.7;
  const L = Math.hypot(x, z) || 1; p.inp = { mx: x / L, mz: z / L };
  if (close > 7 || (hurt && n > 5)) g.cmd(p.id, { c: 'boost' });
  if (p.ult >= 100 && (n > 12 || hurt)) g.cmd(p.id, { c: 'ult' });
}
