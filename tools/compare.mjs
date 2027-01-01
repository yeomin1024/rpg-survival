// VERSION: v14.0.0 — 2027-01-01 — 돌진 비율 삭제, 레벨과 벽 수 표시
const [dir, mins, seed] = process.argv.slice(2); const { Game } = await import(`${dir}/public/shared/sim.js`), D = await import(`${dir}/public/shared/data.js`); (await import(`${dir}/public/shared/log.js`)).setLogLevel('SILENT');
const C = ['warrior', 'mage', 'archer'], g = new Game(Array.from({ length: 20 }, (_, j) => ({ name: `B${j}`, cls: C[j % 3], bot: true })), { seed: +seed, hull: 'ship' });
let died = { warrior: 0, mage: 0, archer: 0 }, pk = 0, open = {}, dock = 0; const k = g.killCar.bind(g); g.killCar = (p, b) => { died[p.cls]++; if (b && b !== p) pk++; k(p, b); };
const ob = g.openBundle.bind(g); g.openBundle = (p, o) => { const r = ob(p, o); if (r && typeof r !== 'string') { const h = o.t + (o.lv ?? ''); open[h] = (open[h] || 0) + 1; } return r; }; const DK = g.dock ? 'dock' : 'enterLounge', el = g[DK].bind(g); g[DK] = (p) => { const r = el(p); if (r === true) dock++; return r; };   // v12 부터 정비, 그 전에는 항구
const by = {}; const t = performance.now(); let nx = 60;
while (g.time < mins * 60) { g.step(); if (g.tick % 6 === 0) g.snapshot(g.tick % 20); g.flushEvents(); 
  if (g.time > nx) { nx += 60; for (const p of g.players) if (p.state === 'alive') { const L = p.n + 1, q = (by[L] ||= { n: 0, pw: 0, ms: 0, body: 0, top: 0, parts: 0 }); q.n++; q.pw += p.power; q.ms += p.st.cells ?? p.st.mass; q.top += p.st.top; q.parts += p.parts.size; } } }
console.log(dir.split('/').pop(), 'seed', seed, 'died', JSON.stringify(died), 'pk', pk, 'open', JSON.stringify(open), 'dock', dock, 'ms/tick', ((performance.now() - t) / g.tick).toFixed(2));
if (process.argv[5]) for (const L in by) { const q = by[L]; console.log(`L${L} n${q.n} pw${(q.pw / q.n) | 0} cells${(q.ms / q.n).toFixed(0)} top${(q.top / q.n).toFixed(1)} parts${(q.parts / q.n) | 0}`); }
const P = g.players.filter((p) => p.state === 'alive').map((p) => p.power).sort((a, b) => a - b); console.log('power', P.join(' '), 'level', g.players.map((p) => p.n + 1).sort((a, b) => a - b).join(' '), 'walls', g.players.reduce((n, p) => n + [...p.parts.values()].filter((q) => q.k === 'wall').length, 0));
