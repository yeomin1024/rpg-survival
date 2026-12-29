// VERSION: v8.0.0 — 2026-12-29 — 단계별 사망·레벨·경험치 요약. 사용: node test/simulate.js [분] [난이도] [시드] [시작 레벨]
import { Game } from '../public/shared/sim.js';
import { need, stageOf } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel(process.env.LOG_LEVEL || 'SILENT');
const [mins = 20, diff = 'normal', s0 = 1, lv0 = 1] = process.argv.slice(2), seed = +s0;
const g = new Game(Array.from({ length: 20 }, (_, j) => ({ name: `B${j}`, bot: true })), { seed, difficulty: diff }), t = performance.now(), T = [];
// 시작 레벨을 주면 그 레벨의 강화·본체와, 단계에 맞는 상자를 받고 시작한다(정상 성장한 기지보다 약할 수 있다)
if (+lv0 > 1) for (const p of g.players) { p.gold = 1500 * stageOf(+lv0); for (let i = 1; i < +lv0; i++) { p.n++; p.ups = 1; g.levelBonus(p); if (i % 3 === 0) { g.openBox(p, 'hbox'); for (const k of ['iron', 'steel', 'iron']) g.give(p, k, 1); } } g.cmd(p.id, { c: 'mountAll' }); for (const q of p.parts.values()) q.hp = q.mhp; p.born = -60 * +lv0; }
const died = [0, 0, 0, 0, 0], byUser = [0, 0, 0, 0, 0], reach = {}, xp = [0, 0, 0, 0, 0], tm = [0, 0, 0, 0, 0]; let crowns = 0, worst = 0, kk = 60, low = 0, unarmed = 0, samples = 0;
const kill = g.killCar.bind(g); g.killCar = (p, b) => { const s = stageOf(p.n + 1); died[s]++; if (b && b !== p) { byUser[s]++; if (b.n - p.n >= 10) low++; } kill(p, b); };
const cr = g.crown.bind(g); g.crown = (m) => { crowns++; cr(m); }; const gx = g.gainXp.bind(g); g.gainXp = (p, v) => { xp[stageOf(p.n + 1)] += v; const n = p.n; gx(p, v); for (const L of [6, 11, 21, 41, 66]) if (n + 1 < L && p.n + 1 >= L) (reach[L] ||= []).push(g.age(p) - (+lv0 > 1 ? +lv0 : 0)); };
while (g.time < mins * 60) {
  const a = performance.now(); g.step(); if (g.tick % 6 === 0) g.snapshot(g.tick % 20); g.flushEvents(); worst = Math.max(worst, performance.now() - a);
  if (g.tick % 30 === 0) for (const p of g.players) if (p.state === 'alive') { tm[stageOf(p.n + 1)]++; samples++; if (!p.guns.length) unarmed++; }
  if (g.time >= kk) { kk += Math.max(60, mins * 12); const A = g.players.filter((p) => p.state === 'alive'), P = A.map((p) => p.power).sort((a, b) => a - b), N = A.map((p) => p.n + 1).sort((a, b) => a - b), at = (L, q) => L[Math.floor((L.length - 1) * q)]; T.push(`${(g.time / 60).toFixed(0)}분:${A.length}명/레벨 ${at(N, 0.25)}·${at(N, 0.5)}·${at(N, 1)}/전투력 ${at(P, 0.5)}·${at(P, 1)}`); }
}
const med = (L) => (L ? [...L].sort((a, b) => a - b)[L.length >> 1].toFixed(1) : '-');
console.log(`seed=${seed} ${T.join(' ')}\n  단계별 사망=${died.join('/')} 유저에게=${byUser.join('/')} 10레벨 이상 높은 유저에게=${low} | 도달(중앙값, 분, 명) ${Object.entries(reach).map(([L, a]) => `L${L}:${med(a)}(${a.length})`).join(' ')}\n  분당 경험치=${xp.map((v, i) => (tm[i] > 60 ? Math.round(v / (tm[i] / 60)) : '-')).join('/')} 머문 분=${tm.map((v) => Math.round(v / 60)).join('/')} 무기 없음=${((unarmed / samples) * 100).toFixed(1)}% 왕격파=${crowns}\n  mobs=${g.mobs.length} shots=${g.shots.length} drops=${g.drops.length} ms/tick=${((performance.now() - t) / g.tick).toFixed(2)} worst=${worst.toFixed(0)}`);
