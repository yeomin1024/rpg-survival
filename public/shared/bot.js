// VERSION: v5.0.0 — 2026-12-28 — 끝나지 않는 세계에서 생존 시간에 맞춰 행동
import { PARTS, GRADES, RULES, BUNDLE, LOUNGE, partCost } from './data.js';

// 안전구역: 상점까지 걸어가 사고, 출구로 나온다
function shop(g, p, A) {
  const go = ([x, z]) => { const a = LOUNGE.cx + x - p.x, b = z - p.z, d = Math.hypot(a, b) || 1; p.inp = { mx: a / d, mz: b / d }; return d; };
  if (A.shop > 0) {
    if (go(LOUNGE.shop) > 5) return;
    A.shop--; const i = p.stock.findIndex((q) => q && partCost(q.k, q.lv) <= p.gold);
    if (i >= 0) g.cmd(p.id, { c: 'buy', s: 'part', i }); else if (p.gold > 420) g.cmd(p.id, { c: 'buy', s: 'box', k: 'hbox' }); else if (p.gold > 150) g.cmd(p.id, { c: 'buy', s: g.R() < 0.6 ? 'box' : 'item', k: g.R() < 0.6 ? 'box' : 'repair' }); else A.shop = 0;
    if (A.shop <= 0) { for (let n = 0; n < 6 && p.gold > 60; n++) { p.gold -= PARTS.iron.cost; g.give(p, 'iron', 1); } g.cmd(p.id, { c: 'mountAll' }); }
  } else if (go(LOUNGE.exit) < 3.5) { A.cool = g.time + 100; g.cmd(p.id, { c: 'use' }); }
}

// 0.2초마다 방향을 정한다: 사거리에 맞춰 몬스터 무리에 다가가 돈을 줍고, 약한 상대나 알맞은 던전으로 간다
export function think(g, p, dt) {
  const A = p.ai; A.t = (A.t || 0) - dt; if (A.t > 0) return; A.t = 0.2;
  if (p.foot) return shop(g, p, A);
  if ((A.fix = (A.fix || 0) - 0.2) <= 0) { A.fix = 4; if (p.parts.size < RULES.maxParts) { g.cmd(p.id, { c: 'rebuild', quiet: true }); } }
  const core = g.core(p), hurt = core.hp / core.mhp < 0.55; let x = 0, z = 0, n = 0, close = 0;
  for (const [m, e] of g.near(p.x, p.z, 13)) { const w = (m.d.boss ? 5 : m.elite ? 2.5 : 1) / (e + 1.5); x += ((p.x - m.x) / (e + 1)) * w; z += ((p.z - m.z) / (e + 1)) * w; n++; if (e < 5) close++; }
  const reach = p.guns.reduce((r, q) => Math.max(r, PARTS[q.k].range), 3) * p.st.range, melee = reach < 9; if (melee && !hurt) { x *= 0.15; z *= 0.15; }
  const go = (tx, tz, w) => { const a = tx - p.x, b = tz - p.z, d = Math.hypot(a, b) || 1; x += (a / d) * w; z += (b / d) * w; return d; };
  const gate = p.zone && g.gates.find((q) => q.id === p.zone);
  if (!hurt && !gate?.cleared) { let t = null, td = 80; for (const m of g.mobs) if (!m.dead && m.zone === p.zone && m.k !== 'king') { const d = Math.hypot(m.x - p.x, m.z - p.z) + (m.d.boss && p.power < 150 ? 60 : 0); if (d < td) { td = d; t = m; } } if (t && td > (melee ? 1 : reach * 0.7)) go(t.x, t.z, melee ? 2.2 : 1.4); }
  if (gate) {
    for (const [a, b, r] of gate.pillars) { const u = p.x - a, v = p.z - b, d = Math.hypot(u, v); if (d < r + 5.5) { const w = 5 / Math.max(0.5, d - r); x += (u / d + v / d) * w; z += (v / d - u / d) * w; } }
    if (gate.cleared) { if (go(gate.cx, -RULES.arenaR + 5, 6) < 5) g.cmd(p.id, { c: 'use' }); }
    else { const a = Math.atan2(p.x - gate.cx, p.z) + 0.6; go(gate.cx + Math.sin(a) * 20, Math.cos(a) * 20, 2.5); }
  } else {
    let best = null, bd = 25; for (const d of g.drops) { if (d.own === p.id && g.time < d.lock) continue; const q = Math.hypot(d.x - p.x, d.z - p.z) - (d.t === 'coin' ? 0 : 12); if (q < bd) { bd = q; best = d; } }
    if (best) go(best.x, best.z, hurt ? 0.5 : 1.6);
    for (const o of g.objs) if (o.own !== p.id && (o.t === 'mine' || o.t === 'lava' || o.t === 'tower')) { const u = p.x - o.x, v = p.z - o.z, d = Math.hypot(u, v), r = (o.t === 'mine' ? 2.5 : o.r) + p.rad; if (d < r + 3) { const w = 4 / Math.max(0.6, d - r + 2); x += (u / d + (v / d) * 0.7) * w; z += (v / d - (u / d) * 0.7) * w; } }
    const min = g.age(p), B = !hurt && g.objs.find((o) => BUNDLE[o.t] && Math.hypot(o.x - p.x, o.z - p.z) < 45 && p.power > BUNDLE[o.t].rec(min) * (o.t === 'mid' ? 0.8 : 1.1)); if (B && n < 25 && go(B.x, B.z, 1.8) < 5 + p.rad) g.cmd(p.id, { c: 'use' });
    if (min > 1 && g.time > (A.cool || 0) && (p.gold > 280 + min * 25 || (p.gold > 90 && p.parts.size < 11))) { if (go(0, 0, 3) < 6) { A.shop = 14; g.cmd(p.id, { c: 'use' }); return; } }
    const foe = g.players.filter((q) => q !== p && q.state === 'alive' && !q.zone && q.power * Math.max(1.1, 2 - min / 15) < p.power && q.power > p.power * 0.2 && min > 1).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    const big = g.players.find((q) => q !== p && q.state === 'alive' && q.zone === p.zone && q.power > p.power * 1.3 && Math.hypot(q.x - p.x, q.z - p.z) < 26);
    if (big) go(big.x, big.z, -2.5);
    if (g.king && !hurt && p.power > 1500) { const d = Math.hypot(g.king.x - p.x, g.king.z - p.z); go(g.king.x, g.king.z, d > 16 ? 3 : -1.5); }
    else if (foe && !hurt && Math.hypot(foe.x - p.x, foe.z - p.z) < 70) { const d = go(foe.x, foe.z, 1.6); if (d < 10 && d > 4 && p.st.mass >= RULES.ramMass) g.cmd(p.id, { c: 'boost' }); }
    else { const q = !hurt && g.gates.find((k) => !k.cleared && p.power > GRADES[k.grade].rec * 1.15 && Math.hypot(k.x - p.x, k.z - p.z) < 60); if (q && go(q.x, q.z, 2.2) < 5) g.cmd(p.id, { c: 'use' }); }
    const h = RULES.half - 16; if (Math.abs(p.x) > h) x -= Math.sign(p.x) * 4; if (Math.abs(p.z) > h) z -= Math.sign(p.z) * 4;
  }
  A.w = (A.w || g.R() * 6) + 0.05; x += Math.sin(A.w) * 0.7; z += Math.cos(A.w) * 0.7;
  const L = Math.hypot(x, z) || 1; p.inp = { mx: x / L, mz: z / L };
  if (close > 7 || (hurt && n > 5)) g.cmd(p.id, { c: 'boost' });
  if (hurt && n > 4) g.cmd(p.id, { c: 'item', k: p.items.repair ? 'repair' : 'safe' }); else if (close > 6 && g.R() < 0.1) for (const k of ['turret', 'lava', 'mine']) if (p.items[k]) { g.cmd(p.id, { c: 'item', k }); break; }
  if (p.ult >= 100 && (n > 12 || hurt)) g.cmd(p.id, { c: 'ult' });
}
