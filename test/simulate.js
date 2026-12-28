// VERSION: v3.0.0 — 2026-12-27 — AI 4인 대전 요약. 사용: node test/simulate.js [판수] [난이도] [시작시드]
import { Game } from '../public/shared/sim.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel(process.env.LOG_LEVEL || 'SILENT');
const [n = 1, diff = 'normal', s0 = 1] = process.argv.slice(2), C = ['warrior', 'mage', 'archer'];
for (let i = 0; i < +n; i++) {
  const seed = +s0 + i, g = new Game([0, 1, 2, 3].map((j) => ({ name: `B${j}`, cls: C[(j + seed) % 3], bot: true })), { seed, difficulty: diff }), t = performance.now(); let k = 0, w = 0, mm = 0;
  while (!g.over && g.time < 1500) {
    const a = performance.now(); g.step(); if (g.tick % 2 === 0) for (let j = 0; j < 4; j++) g.snapshot(j); g.flushEvents(); w = Math.max(w, performance.now() - a); mm = Math.max(mm, g.mobs.length);
    if (process.env.V && g.time >= k) { k += 90; console.log(g.time.toFixed(0), g.players.map((p) => `${p.cls[0]}:pw${p.power} L${p.n+1} g${p.gold|0} k${p.kills} core${(g.core(p).hp / g.core(p).mhp * 100) | 0}% parts${p.parts.size} v${p.st.top.toFixed(0)} ${p.state === 'dead' ? 'DEAD' : p.foot ? "SAFE" : p.zone ? "dun" : ''}`).join(' | ')); }
  }
  console.log(`seed=${seed} winner=${g.over ? g.players[g.over.id]?.cls : 'none'} why=${g.over?.why} min=${(g.time / 60).toFixed(1)} pk=${g.players.map((p) => p.pk).join('')} dun=${g.players.map((p) => p.cleared).join('')} power=${g.players.map((p) => p.cls[0] + p.power).join('/')} mobs=${mm} ms/tick=${((performance.now() - t) / g.tick).toFixed(2)} worst=${w.toFixed(0)}`);
}
