// VERSION: v1.0.0 — 2026-12-22 — 최초 작성
// AI 4명 자동 대전으로 밸런스와 안정성을 점검한다: npm run simulate [판수] [난이도] [시작시드]
import { Game } from '../public/shared/sim.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel(process.env.LOG_LEVEL || 'WARN');
const n = +process.argv[2] || 5, difficulty = process.argv[3] || 'normal', from = +process.argv[4] || 1;
const cls = ['warrior', 'mage', 'archer'], wins = {};
for (let s = from; s < from + n; s++) {
  const g = new Game([0, 1, 2, 3].map((i) => ({ name: `B${i}`, cls: cls[(i + s) % 3], bot: true })), { seed: s * 7919, difficulty });
  const t0 = performance.now(); let worst = 0;
  while (!g.over && g.time < 3600) { const a = performance.now(); g.step(); for (let i = 0; i < 4; i++) if (g.tick % 2 === 0) g.snapshot(i); g.flushEvents(); worst = Math.max(worst, performance.now() - a); }
  const w = g.over ? g.players[g.over.winner] : null;
  if (w) wins[w.cls] = (wins[w.cls] || 0) + 1;
  console.log(`seed=${g.seed} time=${g.time.toFixed(0)}s wave=${g.wave} msPerTick=${((performance.now() - t0) / g.tick).toFixed(3)} worst=${worst.toFixed(1)}ms winner=${w ? w.cls : '-'} | ${g.players.map((p) => `${p.cls[0]}:L${p.lv} k${p.kills} pk${p.pk} out@${p.outWave ?? '-'} w${p.w?.t ?? 0}+${p.w?.p ?? 0}`).join(' | ')}`);
}
console.log('wins', wins);
