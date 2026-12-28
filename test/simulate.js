// VERSION: v5.0.0 — 2026-12-28 — 무한 모드 AI 10인 요약. 사용: node test/simulate.js [분] [난이도] [시드]
import { Game } from '../public/shared/sim.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel(process.env.LOG_LEVEL || 'SILENT');
const [mins = 20, diff = 'normal', s0 = 1] = process.argv.slice(2), seed = +s0, C = ['warrior', 'mage', 'archer'];
const g = new Game(Array.from({ length: 10 }, (_, j) => ({ name: `B${j}`, cls: C[(j + seed) % 3], bot: true })), { seed, difficulty: diff }), t = performance.now(), T = [], died = { warrior: [], mage: [], archer: [] };
const kill = g.killCar.bind(g); let by = 0, crowns = 0, worst = 0, kk = 60; g.killCar = (p, b) => { died[p.cls].push(g.age(p)); if (b && b !== p) by++; kill(p, b); }; const cr = g.crown.bind(g); g.crown = (m) => { crowns++; cr(m); };
while (g.time < mins * 60) {
  const a = performance.now(); g.step(); if (g.tick % 6 === 0) g.snapshot(g.tick % 10); g.flushEvents(); worst = Math.max(worst, performance.now() - a);
  if (g.time >= kk) { kk += 180; const A = g.players.filter((p) => p.state === 'alive').sort((a, b) => a.power - b.power), m = A[A.length >> 1]; T.push(`${(g.time / 60).toFixed(0)}m:${A.length}명/중앙${m?.power}/L${m ? m.n + 1 : 0}/최고${A.at(-1)?.power}`); }
}
console.log(`seed=${seed} ${T.join(' ')} | 사망 ${Object.entries(died).map(([k, L]) => `${k}:${L.length}회/평균${(L.reduce((a, b) => a + b, 0) / (L.length || 1)).toFixed(1)}분`).join(' ')} 유저격파=${by} 왕격파=${crowns} mobs=${g.mobs.length} drops=${g.drops.length} ms/tick=${((performance.now() - t) / g.tick).toFixed(2)} worst=${worst.toFixed(0)}`);
