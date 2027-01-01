// VERSION: v12.0.0 — 2027-01-01 — 버전 비교: AI 20명 대전의 사망·꾸러미·돌진 비율·전투력·정비 횟수·틱 시간. 사용: node tools/compare.mjs <public 이 든 폴더의 절대 경로> <분> <시드>
const [dir, mins, seed] = process.argv.slice(2); const { Game } = await import(`${dir}/public/shared/sim.js`), D = await import(`${dir}/public/shared/data.js`); (await import(`${dir}/public/shared/log.js`)).setLogLevel('SILENT');
const C = ['warrior', 'mage', 'archer'], g = new Game(Array.from({ length: 20 }, (_, j) => ({ name: `B${j}`, cls: C[j % 3], bot: true })), { seed: +seed, hull: 'ship' });
let died = { warrior: 0, mage: 0, archer: 0 }, pk = 0, open = {}, boost = 0, alive = 0, dock = 0, far = []; const k = g.killCar.bind(g); g.killCar = (p, b) => { died[p.cls]++; if (b && b !== p) pk++; k(p, b); };
const ob = g.openBundle.bind(g); g.openBundle = (p, o) => { const r = ob(p, o); if (r === true) { const h = o.t + (o.lv ?? ''); open[h] = (open[h] || 0) + 1; } return r; }; const DK = g.dock ? 'dock' : 'enterLounge', el = g[DK].bind(g); g[DK] = (p) => { const r = el(p); if (r === true) dock++; return r; };   // v12 부터 정비, 그 전에는 항구
const by = {}; const t = performance.now(); let nx = 60;
while (g.time < mins * 60) { g.step(); if (g.tick % 6 === 0) g.snapshot(g.tick % 20); g.flushEvents(); for (const p of g.players) if (p.state === 'alive') { alive++; if (p.boost > 0) boost++; }
  if (g.time > nx) { nx += 60; for (const p of g.players) if (p.state === 'alive') { const L = p.n + 1, q = (by[L] ||= { n: 0, pw: 0, ms: 0, body: 0, top: 0, parts: 0 }); q.n++; q.pw += p.power; q.ms += p.st.cells ?? p.st.mass; q.top += p.st.top; q.parts += p.parts.size; } } }
console.log(dir.split('/').pop(), 'seed', seed, 'died', JSON.stringify(died), 'pk', pk, 'open', JSON.stringify(open), 'boost%', (100 * boost / alive).toFixed(1), 'dock', dock, 'ms/tick', ((performance.now() - t) / g.tick).toFixed(2));
if (process.argv[5]) for (const L in by) { const q = by[L]; console.log(`L${L} n${q.n} pw${(q.pw / q.n) | 0} cells${(q.ms / q.n).toFixed(0)} top${(q.top / q.n).toFixed(1)} parts${(q.parts / q.n) | 0}`); }
const P = g.players.filter((p) => p.state === 'alive').map((p) => p.power).sort((a, b) => a - b); console.log('power', P.join(' '));
