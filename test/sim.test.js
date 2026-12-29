// VERSION: v8.0.0 — 2026-12-29 — 무작위 무기 지급, 부스터 게이지, 발사체, 장벽 보호·가림, 크기·외형, 단계별 꾸러미, 무게 한도, 합성, 약탈자 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { key, whyNot, whyNotCore, autoSpot, loose, coreOf, bodyOf, bodyN, cellsOf, coverOf, coverCut, occOf, openRate } from '../public/shared/build.js';
import { PARTS, PART_KEYS, RULES, WEAPONS, need, SAFE, ST, STAGE_AT, stageOf, LOOKS, lookAt, sizeAt, boostUse, boostMul, massCap, effCap, FUSE, fuseGold, START_GUNS, BUNDLE, gunRange, itemCost, offPrice, LOUNGE, ITEM_KEYS, partCost, RELICS, upgradeAt, speedAt, rangeAt, bodyGain, isFrame, wd, PLAYER_COLORS } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');

const mk = (n = 4, o = {}) => new Game(Array.from({ length: n }, (_, i) => ({ name: `P${i}` })), { seed: 5, ...o });
const quiet = (g) => { g.mobs = []; g.spawn = () => {}; g.fillMap = () => {}; g.objs = []; return g; };
const run = (g, s, f) => { for (let i = 0; i < s * 30; i++) { f?.(); g.step(); g.flushEvents(); } };
const clearDist = (g) => g.players.forEach((p, i) => { p.x = -80 + i * 50; p.z = 0; p.a = 0; p.focus = null; });
const strip = (p, g) => { for (const [h, q] of p.parts) if (['weapon', 'util'].includes(PARTS[q.k].type)) p.parts.delete(h); g.recalc(p); };

test('기본 기지는 코어와 바퀴 4개로 시작하고, 몸을 돌리지 않고 네 방향으로 움직인다', () => {
  const g = quiet(mk()); clearDist(g);
  for (const p of g.players) { assert.equal([...p.parts.values()].filter((q) => q.k === 'hover').length, 4); assert.equal(loose(p.parts).length, 0); }
  const p = g.players[0], x = p.x; g.setInput(0, { mx: 1, mz: 0 }); run(g, 2); assert.ok(p.x > x + 8, `${p.x - x}`);
  for (const [mx, mz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { p.x = p.z = p.vx = p.vz = 0; p.a = 0; g.setInput(0, { mx, mz, a: 0 }); run(g, 1); assert.ok(p.x * mx + p.z * mz > 6, `${mx},${mz}`); assert.ok(Math.abs(p.x * mz) + Math.abs(p.z * mx) < 0.5); assert.ok(Math.abs(p.a) < 0.01, '앞면은 그대로'); }
  g.setInput(0, { mx: NaN, mz: 1e9 }); assert.deepEqual(p.inp, { mx: 0, mz: 1 });
  g.setInput(0, { mx: 0, mz: 0, a: Infinity }); assert.equal(p.inp.a, undefined);
});

test('조립 규칙: 본체 3×3, 바퀴·충각·무기 자리, 코어 범위', () => {
  const g = quiet(mk()), p = g.players[0]; strip(p, g); p.inv = { 'mg:1': 2 }; p.gold = 100; const at = { c: 'place', k: 'mg', lv: 1, x: 1, y: 1, z: 1 };
  assert.deepEqual(bodyOf(p.parts), [1, 1]); assert.ok(whyNot(p.parts, 'frame', 0, 0, 0), '본체 칸에는 못 단다'); assert.ok(whyNot(p.parts, 'hover', 0, 1, 2)); assert.equal(whyNot(p.parts, 'hover', 0, -1, 0), null); assert.ok(whyNot(p.parts, 'frame', 0, -1, 0)); assert.ok(whyNot(p.parts, 'hover', 2, -1, 0)); assert.equal(whyNot(p.parts, 'ram', 0, 0, 2), null); assert.ok(whyNot(p.parts, 'mg', 0.5, 1, 0)); assert.ok(whyNot(p.parts, 'constructor', 0, 1, 0)); assert.ok(whyNot(p.parts, 'mg', 0, 6, 0));
  assert.ok(g.cmd(0, at)); assert.ok(g.cmd(0, at), '같은 등급 겹치면 합성'); assert.equal(p.parts.get('1,1,1').lv, 2); assert.deepEqual(p.inv, {}); assert.equal(g.cmd(0, { ...at, x: -1 }), false, '없는 무기');
  assert.ok(g.cmd(0, { c: 'place', k: 'frame', lv: 1, x: 0, y: 2, z: 0 })); assert.equal(p.gold, 100 - PARTS.frame.cost);
  assert.ok(whyNotCore(p.parts, 2, 1, 0)); assert.ok(whyNotCore(p.parts, 0, 4, 0)); assert.ok(g.cmd(0, { c: 'place', k: 'core', x: -1, y: 1, z: 1 })); assert.equal(coreOf(p.parts).x, -1); assert.equal(g.cmd(0, { c: 'remove', x: -1, y: 1, z: 1 }), false);
  for (const m of [{ c: 'place' }, { c: 'pick', i: 'x' }, { c: '__proto__' }, { ...at, lv: 99 }, { c: 'buy', s: 'item', k: '__proto__' }, { c: 'sell', k: 'mg', lv: 1 }, { c: 'item', k: 'x' }]) assert.equal(g.cmd(0, m), false);
});
test('코어와 끊긴 부분은 무너지고, 본인은 일정 시간 뒤, 상대는 바로 줍는다', () => {
  const g = quiet(mk()), [p, q] = g.players; clearDist(g); strip(p, g); for (const [x, y, z, k] of [[0, 1, 2, 'iron'], [0, 1, 3, 'iron'], [0, 2, 3, 'mg']]) p.parts.set(key(x, y, z), { x, y, z, k, lv: 1, hp: 1 }); g.recalc(p); assert.equal(loose(p.parts).length, 0);
  p.parts.delete('0,1,2'); g.recalc(p); assert.ok(!p.parts.has('0,1,3') && !p.parts.has('0,2,3')); const L = g.drops.filter((d) => d.own === 0); assert.equal(L.length, 2);
  for (const d of L) { d.x = p.x; d.z = p.z; } run(g, 2); assert.equal(g.drops.filter((d) => d.own === 0).length, 2, '본인은 아직'); q.x = p.x + 14; q.z = p.z; L[0].x = q.x; L[0].z = q.z; run(g, 1); assert.equal(g.drops.filter((d) => d.own === 0).length, 1, '상대는 바로'); q.x = 80; run(g, RULES.dropLock); assert.equal(g.drops.filter((d) => d.own === 0).length, 0, '시간이 지나면 본인도');
});
test('높이 올린 코어의 받침이 무너지면 본체 쪽 블록은 떨어지고 코어는 내려앉는다', () => {
  const g = quiet(mk()), p = g.players[0]; strip(p, g); for (const [h, q] of [...p.parts]) if (PARTS[q.k].type !== 'lift') p.parts.delete(h);
  for (const [x, y, z, k] of [[0, 1, 0, 'frame'], [0, 2, 0, 'frame'], [0, 3, 0, 'core'], [1, 3, 0, 'mg'], [1, 1, 1, 'frame']]) p.parts.set(key(x, y, z), { x, y, z, k, lv: 1, hp: 1 }); g.recalc(p); assert.equal(p.parts.size, 9);
  p.parts.delete('0,2,0'); g.recalc(p); const c = g.core(p); assert.deepEqual([c.x, c.y, c.z], [0, 1, 0]); assert.equal(p.parts.get('1,1,0')?.k, 'mg'); assert.ok(!p.parts.has('1,1,1')); assert.equal([...p.parts.values()].filter((q) => q.k === 'hover').length, 4);
});
test('본체 성장: 레벨마다 늘어나는 칸이 6에서 1까지 줄고, 부품을 잃지 않는다', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 50].map(bodyGain), [6, 5, 4, 3, 2, 1, 1, 1]); const g = quiet(mk()), p = g.players[0]; p.gold = 0; const cnt = () => p.parts.size + Object.values(p.inv).reduce((a, b) => a + b, 0), n = cnt();
  for (let i = 1; i <= 30; i++) { const b = bodyN(p.parts); g.growBody(p, bodyGain(i)); assert.equal(bodyN(p.parts), b + bodyGain(i)); assert.equal(loose(p.parts).length, 0); assert.equal(cnt(), n); const C = new Set(cellsOf(p.parts).map(String)); for (const c of cellsOf(p.parts)) if (String(c) !== '0,0') assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, d]) => C.has(`${c[0] + a},${c[1] + d}`)), '본체 칸은 이어져 있다'); }
  for (let i = 0; i < 200; i++) g.growBody(p, 1); assert.equal(bodyN(p.parts), RULES.maxBody);
});
test('이동 속도와 사거리는 레벨로만 정해지고 레벨이 오르면 줄어든다', () => {
  for (let n = 1; n < 60; n++) { assert.ok(speedAt(n) < speedAt(n - 1)); assert.ok(rangeAt(n) < rangeAt(n - 1)); } assert.ok(rangeAt(0) > 1.2 && rangeAt(60) >= 0.8);
  const g = quiet(mk()), p = g.players[1], v = p.st.top, r = p.st.range; for (const k of ['engine', 'radar']) { const c = autoSpot(p.parts, k); p.parts.set(key(...c), { x: c[0], y: c[1], z: c[2], k, lv: 5, hp: 1 }); } g.recalc(p); assert.equal(p.st.top, v); assert.equal(p.st.range, r); p.n = 20; g.recalc(p); assert.ok(p.st.top < v && p.st.range < r);
});
test('파괴율과 코어 회복', () => {
  const g = quiet(mk()), p = g.players[0], c = g.core(p); clearDist(g); strip(p, g); assert.equal(g.wreck(p), 0); const F = [...p.parts.values()].find((q) => q.k === 'frame'); p.parts.delete(key(F.x, F.y, F.z)); p.lost += F.mhp; g.recalc(p); const w = g.wreck(p); assert.ok(w > 0.03 && w < 0.6, `${w}`); assert.equal(g.snapshot(0, true).my.wr, Math.round(w * 100) / 100);
  p.parts.set(key(F.x, F.y, F.z), { x: F.x, y: F.y, z: F.z, k: 'frame', lv: 1, hp: 1 }); g.recalc(p); assert.ok(g.wreck(p) < 0.001, '다시 달면 내려간다');
  c.hp = c.mhp * 0.5; c.hitT = g.time; const h = c.hp; run(g, 3, () => { p.hurtT = 9; }); assert.ok(c.hp - h < c.mhp * 0.01, '맞은 직후에는 그대로'); run(g, 12); assert.ok(c.hp > h + c.mhp * 0.1);
});
test('새 블록과 유틸: 상자에서 나오고 효과가 있다', () => {
  const g = quiet(mk()), p = g.players[0]; clearDist(g); assert.ok(PART_KEYS.filter((k) => PARTS[k].type === 'block').length >= 9); assert.ok(WEAPONS.length >= 17); const seen = new Set(); p.relics.luck = 4; for (let i = 0; i < 4000; i++) seen.add(g.rollPart(p).k); for (const k of PART_KEYS) if (k !== 'core') assert.ok(seen.has(k), k); p.relics = {}; g.recalc(p);
  const put = (k) => { const c = autoSpot(p.parts, k); assert.ok(c, k); const q = { x: c[0], y: c[1], z: c[2], k, lv: 1, hp: 1 }; p.parts.set(key(...c), q); g.recalc(p); return q; }; const s0 = { ...p.st }, cm = g.core(p).mhp; for (const k of ['lens', 'plate', 'radar', 'heart', 'layer', 'mint', 'vamp']) put(k);
  assert.ok(p.st.dmg > s0.dmg && p.st.armor > s0.armor && p.st.crit > s0.crit && p.st.coin > s0.coin && p.st.vamp > s0.vamp && g.core(p).mhp > cm); run(g, 12); assert.ok(g.objs.some((o) => o.t === 'mine' && o.own === 0));
  const b = put('boom'), m = g.addMob('orc', ...g.world(p, b.x, b.z), 0); m.hp = m.mhp = 1e6; m.atk = 0; run(g, 0.1); const h = m.hp; b.hp = 1; for (let i = 0; i < 60 && p.parts.has(key(b.x, b.y, b.z)); i++) g.hitCar(p, ...g.world(p, b.x, b.z), 3, null); assert.ok(!p.parts.has(key(b.x, b.y, b.z)) && m.hp < h - 20, '폭발벽');
});
test('무게: 버티는 무게를 넘으면 느리다', () => {
  const g = quiet(mk()), p = g.players[0], v = p.st.top; for (let i = 0; i < 14; i++) { const s = autoSpot(p.parts, 'steel'); if (s) p.parts.set(key(...s), { x: s[0], y: s[1], z: s[2], k: 'steel', lv: 1, hp: 1 }); } g.recalc(p); assert.ok(p.st.over > 0 && p.st.top < v * 0.85);
});
test('모든 무기가 몬스터에게 피해를 주고, 3등급 무기는 짝 부품 옆에서 각성한다', () => {
  for (const k of WEAPONS.filter((w) => PARTS[w].dmg)) {
    const g = quiet(mk()), p = g.players[2]; clearDist(g); for (const o of g.players) strip(o, g); p.parts.set('1,2,0', { x: 1, y: 2, z: 0, k, lv: 3, hp: 1 }); p.a = 0; g.recalc(p); assert.equal(p.guns[0].evo, false);
    const m = g.addMob('orc', p.x + 3.3, p.z, 0); m.hp = m.mhp = 1e6; m.d = { ...m.d, spd: 0, boss: true }; run(g, 24); assert.ok(m.hp < 1e6, k); const d1 = 1e6 - m.hp;
    p.parts.set('1,1,1', { x: 1, y: 1, z: 1, k: PARTS[k].evo, lv: 1, hp: 1 }); g.recalc(p); assert.equal(p.guns[0].evo, true, k); m.hp = 1e6; run(g, 24); assert.ok(1e6 - m.hp > d1 * 1.2, `${k} ${d1} ${1e6 - m.hp}`);
  }
});

test('몬스터를 잡으면 돈과 경험치, 레벨이 오르면 선택 없이 강화가 순서대로 적용된다', () => {
  const g = quiet(mk()), p = g.players[1]; clearDist(g); const gold = p.gold; for (let i = 0; i < 45; i++) g.hitMob(g.addMob('goblin', p.x + 1, p.z + 3, 0), 1e6, p); run(g, 2); assert.ok(p.gold > gold + 8); assert.equal(p.n, 1); assert.deepEqual(p.relics, { dmg: 1 });
  let xp = 0; for (let i = 1; i < 7; i++) xp += need(i); g.gainXp(p, xp); run(g, 0.1); assert.equal(p.n, 7); assert.equal(p.st.proj, 1); assert.equal(p.parts.body, 6 + 5 + 4 + 3 + 2 + 1 + 1); assert.equal(Object.values(p.relics).reduce((a, b) => a + b, 0), 7); assert.equal(g.cmd(1, { c: 'pick', i: 0 }), false);
  const have = {}; for (let i = 1; i <= 200; i++) { const k = upgradeAt(i, have); have[k] = (have[k] || 0) + 1; } for (const k in RELICS) assert.ok(have[k] > 0 && have[k] <= (RELICS[k].max || 99), k);
});
test('돌진 피해는 기지 무게가 기준 이상일 때만', () => {
  for (const heavy of [false, true]) {
    const g = quiet(mk()), [p, q] = g.players; clearDist(g); strip(p, g); strip(q, g); p.gold = 0; for (let i = 0; heavy && p.st.mass < RULES.ramMass; i++) { const s = autoSpot(p.parts, 'steel'); p.parts.set(key(...s), { x: s[0], y: s[1], z: s[2], k: 'steel', lv: 1, hp: 1 }); g.recalc(p); }
    const m = g.addMob('orc', p.x, p.z + p.rad + 1.5, 0); m.hp = m.mhp = 1e6; m.d = { ...m.d, spd: 0 }; p.a = 0; p.vz = 14; run(g, 0.3); assert.equal(m.hp < 1e6, heavy);
    q.x = p.x; q.z = p.z + 4; p.vx = q.vx = q.vz = 0; p.vz = 14; const h = () => [...q.parts.values()].reduce((a, o) => a + o.hp, 0), h0 = h(); g.bump(); assert.equal(h() < h0, heavy);
  }
});
test('20인: 서로 떨어져 시작하고 정비대가 겹치지 않는다', () => {
  const g = new Game(Array.from({ length: 22 }, (_, i) => ({ name: `P${i}` })), { seed: 3 }); assert.equal(g.players.length, 20); assert.equal(LOUNGE.pads.length, 20); assert.equal(new Set(PLAYER_COLORS).size, 20);
  const far = (L, d) => L.every((a, i) => L.every((b, j) => i === j || Math.hypot(a[0] - b[0], a[1] - b[1]) >= d)); assert.ok(far(g.players.map((p) => [p.x, p.z]), 60)); assert.ok(far([...LOUNGE.pads, LOUNGE.shop], 8));
  for (const p of g.players) { g.enterLounge(p); p.x = LOUNGE.cx + LOUNGE.pads[p.id][0]; p.z = LOUNGE.pads[p.id][1]; assert.ok(g.cmd(p.id, { c: 'use' }), '내 정비대'); g.leaveLounge(p); } assert.ok(far(g.players.map((p) => [p.x, p.z]), 5));
});
test('발사탄수: 같은 시간에 더 많은 피해', () => {
  const dps = (n, k) => { const g = quiet(mk()), p = g.players[1]; clearDist(g); strip(p, g); p.relics.proj = n; p.parts.set('1,1,1', { x: 1, y: 1, z: 1, k, lv: 1, hp: 1 }); g.recalc(p); const L = [0, 1, 2, 3, 4, 5].map((i) => { const m = g.addMob('orc', p.x + 6, p.z - 5 + i * 2, 0); m.hp = 1e7; m.d = { ...m.d, spd: 0, boss: true }; return m; }); run(g, 4); return L.reduce((a, m) => a + 1e7 - m.hp, 0); };
  for (const k of ['mg', 'cannon', 'ballista', 'tesla', 'missile', 'flame', 'frost']) assert.ok(dps(3, k) > dps(0, k) * 1.2, k);
});
test('꾸러미: 풀면 몬스터가 나오고, 잡으면 상자가 떨어지며 줍는 즉시 열린다', () => {
  const g = quiet(mk()), p = g.players[0]; clearDist(g); for (const t of ['mid', 'boss']) { g.mobs = []; g.drops = []; const o = g.addObj(t, { x: p.x + 4, z: p.z }); assert.ok(g.cmd(0, { c: 'use' })); assert.ok(!g.objs.includes(o)); assert.ok(g.mobs.length >= 13); const m = g.mobs.find((q) => q.bundle === t); assert.ok(t === 'boss' ? m.d.boss : m.elite); g.hitMob(m, 1e9, p); assert.ok(g.drops.some((d) => (t === 'boss' ? ['hbox', 'hibox'] : ['box', 'ibox']).includes(d.t))); }
  g.events = []; g.openBox(p, 'hbox'); assert.equal(g.events.find((e) => e.e === 'loot').L.length, 3); for (let i = 0; i < 200; i++) g.openBox(p, 'box'); assert.ok(p.st.top > 3);
  const h = mk(); assert.equal(h.objs.filter((o) => o.t === 'mid').length, RULES.mids); assert.equal(h.objs.filter((o) => o.t === 'boss').length, RULES.bosses);
});
test('안전구역: 중앙 포탈로 들어가 걷고, 상점에서 사고팔고, 시간이 지나면 나온다', () => {
  const g = quiet(mk()), p = g.players[0]; clearDist(g); assert.equal(g.cmd(0, { c: 'buy', s: 'item', k: 'mine' }), false); g.enterLounge(p); assert.ok(p.foot); g.core(p).hp = 5; g.hitCar(p, p.x, p.z, 1e6, null); assert.equal(p.state, 'alive');
  g.setInput(0, { mx: 0, mz: 1 }); const z = p.z; run(g, 0.5); assert.ok(p.z > z + 2); g.cmd(0, { c: 'boost' }); run(g, 0.2); assert.ok(p.jy > 0.5); run(g, 4); g.setInput(0, { mx: 0, mz: 0 }); assert.ok(g.core(p).hp > 50, '자동 수리'); g.events = []; g.cmd(0, { c: 'use' }); assert.ok(g.events.some((e) => e.e === 'open' && e.k === 'shop'));
  p.gold = 5000; const it = p.items.mine || 0, q = p.stock[0], c = offPrice(partCost(q.k, q.lv), 1); assert.ok(g.cmd(0, { c: 'buy', s: 'part', i: 0 })); assert.equal(p.gold, 5000 - c); assert.equal(g.cmd(0, { c: 'buy', s: 'part', i: 0 }), false); assert.ok(g.cmd(0, { c: 'buy', s: 'item', k: 'mine' })); assert.equal(p.items.mine, it + 1); assert.ok(g.cmd(0, { c: 'buy', s: 'mat', k: 'iron' })); const b = p.gold; assert.ok(g.cmd(0, { c: 'sell', k: 'iron', lv: 1 })); assert.ok(p.gold > b);
  run(g, RULES.loungeT); assert.equal(p.zone, 0); assert.ok(!p.foot);
});
test('바퀴는 맞아도 부서지지 않고, 정비로도 4개 아래로 줄지 않는다', () => {
  const g = quiet(mk()), p = g.players[0], W = () => [...p.parts.values()].filter((q) => PARTS[q.k].type === 'lift'); clearDist(g); for (let i = 0; i < 400 && p.state === 'alive'; i++) { g.hitCar(p, p.x + Math.sin(i) * 3, p.z + Math.cos(i) * 3, 8, null); assert.equal(W().length, p.state === 'alive' ? 4 : 0); }
  const r = g.players[2]; r.gold = 100; assert.equal(g.cmd(2, { c: 'remove', x: 1, y: -1, z: 1 }), false); assert.ok(g.cmd(2, { c: 'place', k: 'hover', lv: 1, x: 0, y: -1, z: 0 })); assert.ok(g.cmd(2, { c: 'remove', x: 1, y: -1, z: 1 }));
});
test('안전구역 이동: 유저와 단계별 시간만큼 싸우지 않아야 하고, 3초 걸리며, 싸움이 나면 취소되고, 떠난 자리로 돌아온다', () => {
  const g = quiet(mk()), [p, q] = g.players, go = () => g.cmd(0, { c: 'warp' }); clearDist(g); q.x = p.x + 80; g.mobs = []; g.hitCar(p, p.x, p.z, 5, q); assert.equal(go(), false); assert.ok(g.snapshot(0).my.cw > ST.calm[0] - 1); g.time += ST.calm[0]; q.hurtT = p.hurtT = -99;
  assert.equal(go(), true); g.setInput(0, { mx: 1, mz: 0 }); run(g, 1); assert.equal(p.zone, 0); assert.ok(g.snapshot(0).P[0][8] & 128); assert.ok(Math.hypot(p.vx, p.vz) < 0.5, '제자리에서 이동'); g.hitCar(q, q.x, q.z, 5, p); assert.equal(p.warp, 0, '공격하면 취소'); assert.equal(go(), false);
  g.time += ST.calm[0]; g.hitCar(p, p.x, p.z, 5, null); assert.equal(go(), true, '몬스터에게 맞은 것은 괜찮다'); g.setInput(0, { mx: 0, mz: 0 }); const at = [p.x, p.z]; g.hitCar(p, p.x, p.z, 5, null); run(g, RULES.warpT + 0.1); assert.equal(p.zone, SAFE);
  assert.ok(g.cmd(0, { c: 'build', on: true })); g.cmd(0, { c: 'build', on: false }); g.objs = []; assert.equal(go(), true); assert.equal(p.zone, 0); assert.deepEqual([p.x, p.z], at);
  g.time = RULES.kingAt; assert.equal(go(), true); assert.equal(go(), true, '다시 누르면 취소'); assert.equal(p.warp, 0); q.x = p.x + 10; g.enterLounge(p); g.leaveLounge(p); assert.ok(Math.hypot(wd(p.x - q.x), wd(p.z - q.z)) >= 32, '상대가 있으면 비켜 나온다');
});
test('근거리 무기는 원거리보다 튼튼하고, 붙었을 때 더 강하다', () => {
  const gun = WEAPONS.filter((k) => PARTS[k].dmg), mel = gun.filter((k) => PARTS[k].mel), far = gun.filter((k) => !PARTS[k].mel), avg = (L) => L.reduce((a, b) => a + b, 0) / L.length; assert.ok(mel.length >= 10); assert.ok(Math.min(...mel.map((k) => PARTS[k].hp)) > Math.max(...far.map((k) => PARTS[k].hp)) * 2);
  const dps = (k) => { const g = quiet(mk()), p = g.players[0]; clearDist(g); g.players[1].x = p.x + 200; g.players[2].x = p.x + 230; strip(p, g); p.parts.set('2,1,0', { x: 2, y: 1, z: 0, k, lv: 1, hp: 1 }); g.recalc(p); p.st.crit = 0; for (const [a, b] of [[4.2, 0], [4.6, 1], [4.6, -1]]) { const m = g.addMob('orc', ...g.world(p, a, b), 0); m.hp = m.mhp = 1e7; m.atk = 0; m.d = { ...m.d, spd: 0, boss: true }; } run(g, 10); return g.mobs.reduce((a, m) => a + (m.mhp < 1e7 ? 0 : m.mhp - m.hp), 0) / 10; };
  const M = mel.map(dps), F = far.map(dps); assert.ok(M.every((v) => v > 0), mel.map((k, i) => `${k}:${M[i] | 0}`).join(' ')); assert.ok(avg(M) > avg(F) * 1.3, `${avg(M)} ${avg(F)}`);
});
test('상자: 기지 강화와 1회용이 같은 수로 나오고, 안의 종류도 고르다', () => {
  const g = quiet(mk()), p = g.players[0], n = {}; for (let i = 0; i < 600; i++) { const t = g.boxType(p, i % 5 === 0); n[t] = (n[t] || 0) + 1; } assert.equal(n.box + n.hbox, n.ibox + n.hibox);
  const c = {}, it = {}; for (let i = 0; i < 1500; i++) { g.events = []; g.openBox(p, 'box'); const o = g.events.find((e) => e.e === 'loot').L[0]; assert.equal(o.t, 'part'); const y = PARTS[o.k].type, t = y === 'lift' ? 'block' : y; c[t] = (c[t] || 0) + 1; p.parts.size > 60 && g.respawn(0, { force: true }); }
  for (const t of ['block', 'weapon', 'util']) assert.ok(Math.abs(c[t] / 1500 - 1 / 3) < 0.05, JSON.stringify(c)); for (let i = 0; i < 1800; i++) { g.events = []; g.openBox(p, 'ibox'); const k = g.events[0].L[0].k; it[k] = (it[k] || 0) + 1; } for (const k of ITEM_KEYS) assert.ok(Math.abs(it[k] / 1800 - 1 / ITEM_KEYS.length) < 0.04, JSON.stringify(it));
  g.events = []; g.openBox(p, 'hibox'); assert.equal(new Set(g.events.find((e) => e.e === 'loot').L.map((o) => o.k)).size, 3);
});
test('몬스터는 유저를 쫓지 않고, 닿을 만큼 가까운 유저만 공격한다', () => {
  const g = quiet(mk()), p = g.players[0]; clearDist(g); for (const o of g.players) strip(o, g); const L = ['goblin', 'wolf', 'orc', 'ogre', 'imp', 'skeleton'].map((k, i) => g.addMob(k, p.x + 20, i * 9 - 20, 0)); let top = 0; run(g, 20, () => { for (const m of L) top = Math.max(top, Math.hypot(m.x - m.hx, m.z - m.hz)); }); assert.ok(top > 2 && top < 9.5, `${top}`);
  g.mobs = [g.addMob('goblin', p.x, p.z + 3, 0)]; const h = () => [...p.parts.values()].reduce((a, q) => a + q.hp, 0), h0 = h(); g.mobs[0].hx = p.x; g.mobs[0].hz = g.mobs[0].wz = p.z; g.mobs[0].wx = p.x; g.mobs[0].wt = 99; let low = h0; run(g, 6, () => { low = Math.min(low, h()); }); assert.ok(low < h0, '붙으면 공격');
  const w = new Game([{ name: 'a' }, { name: 'b' }], { seed: 4 }), n = w.mobs.filter((m) => !m.zone); assert.ok(n.length >= 480); const u = w.players[0]; assert.ok(n.every((m) => Math.hypot(m.x - u.x, m.z - u.z) > 26)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) assert.ok(n.filter((m) => m.x * sx > 0 && m.z * sz > 0).length > 60, '네 구역에 고르게');
});
test('함정과 1회용 아이템', () => {
  const g = quiet(mk()), [p, q] = g.players; clearDist(g); for (const k of ITEM_KEYS) p.items[k] = 1;
  const hp = (c) => [...c.parts.values()].reduce((a, o) => a + o.hp, 0); let h = hp(p); g.addObj('mine', { x: p.x, z: p.z }); run(g, 0.1); assert.ok(hp(p) < h); assert.ok(!g.objs.length);
  h = hp(p); g.cmd(0, { c: 'item', k: 'repair' }); assert.ok(hp(p) > h); g.cmd(0, { c: 'item', k: 'mine' }); assert.equal(g.objs.filter((o) => o.t === 'mine').length, 3); h = hp(p); const m = g.objs[0]; p.x = m.x; p.z = m.z; run(g, 0.1); assert.ok(hp(p) >= h, '내 지뢰는 안전'); q.x = m.x; q.z = m.z + 1; p.x = -80; h = hp(q); run(g, 0.1); assert.ok(hp(q) < h, '상대는 피해');
  g.objs = []; g.cmd(0, { c: 'item', k: 'safe' }); run(g, 0.1); assert.ok(p.safe && g.cmd(0, { c: 'build', on: true })); g.cmd(0, { c: 'build', on: false }); g.addMob('goblin', p.x + 3, p.z, 0); run(g, 1); assert.ok(g.mobs.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > 7)); run(g, 20); assert.ok(!p.safe);
  g.mobs = []; g.cmd(0, { c: 'item', k: 'turret' }); g.cmd(0, { c: 'item', k: 'lava' }); assert.deepEqual(g.objs.map((o) => o.t), ['turret', 'lava']); assert.ok(g.cmd(0, { c: 'item', k: 'bundle' })); assert.ok(g.objs.some((o) => o.t === 'boss')); assert.deepEqual(p.items, {});
});
test('자동 장착은 과적으로 멈추지 않는다', () => { const g = quiet(mk()), p = g.players[0]; p.gold = 0; for (let i = 0; i < 120; i++) g.give(p, ['steel', 'cannon', 'steel', 'obsid'][i % 4], 1); assert.ok(p.st.top > 5, `${p.st.top}`); assert.ok(Object.keys(p.inv).length); });

test('유저 대전: 시작부터 피해를 주고, 격파하면 부품이 떨어진다', () => {
  const g = quiet(mk()), [a, b, c, d] = g.players; clearDist(g); a.x = b.x - 6; run(g, 3); assert.ok(a.hurtT > 0 && a.hurtT < 3, '보호 시간 없음'); const hp0 = g.core(b).hp; b.safe = true; g.hitCar(b, b.x, b.z, 50, a); assert.equal(g.core(b).hp, hp0, '안전구역은 예외'); b.safe = false;
  g.core(b).hp = 1; for (const q of [...b.parts.keys()]) if (q !== '0,1,0') b.parts.delete(q); g.recalc(b); g.give(b, 'iron', 1, 1); const left = [...b.parts.values()].filter((q) => q.k !== 'core').length; b.inv = { 'mg:2': 2 }; b.items = { lava: 3 }; b.gold = 200; g.drops = []; g.core(b).hp = 1; g.killCar(b, a);
  assert.equal(b.state, 'dead'); assert.equal(a.pk, 1); assert.equal(g.drops.filter((q) => q.t === 'part').length, left + 2, '모든 재료'); assert.equal(g.drops.filter((q) => q.t === 'item').length, 3); assert.equal(g.drops.filter((q) => q.t === 'coin').reduce((n, q) => n + q.v, 0), 200); assert.equal(g.cmd(1, { c: 'boost' }), false);
  g.killCar(c, null); g.killCar(d, a); const t = g.time; run(g, 1); assert.ok(g.time > t, '한 명만 남아도 세계는 이어진다');
});

test('무한 모드: 죽으면 레벨 1 기본 기지로 다시 시작하고, 주위 몬스터는 다시 약해진다', () => {
  const g = mk(), [p, q] = g.players; g.time = 1500; p.n = 9; p.xp = 5; p.relics = { dmg: 3 }; p.gold = 999; q.n = 45; assert.equal(g.respawn(0), false, '살아 있으면 불가'); g.killCar(p, q); const ver = p.ver, life = g.snapshot(0).my.life; run(g, 3); assert.equal(g.snapshot(0).my.life, life, '기록은 멈춘다'); assert.equal(p.state, 'dead'); assert.ok(g.respawn(0));
  assert.deepEqual([p.state, p.n, p.gold, p.pk, p.parts.size, Object.keys(p.relics).length], ['alive', 0, 60, 0, mk().players[0].parts.size, 0]); assert.ok(p.ver > ver); assert.ok(g.snapshot(1).P[0][4]); assert.equal(g.snapshot(0).my.life, 0);
  assert.ok(g.mobs.every((m) => m.dead || m.zone || m.bundle || Math.hypot(m.x - p.x, m.z - p.z) >= 40)); assert.ok(g.minAt(p.x, p.z) < 0.1 && g.minAt(q.x, q.z) > 20, '상대 쪽은 그대로');
  q.bot = true; g.killCar(q, null); run(g, RULES.botBack + 1); assert.equal(q.state, 'alive', 'AI는 스스로 돌아온다');
});

test('폐허의 왕: 쓰러뜨리면 왕관과 보물을 얻고, 더 강해져 돌아온다', () => {
  const g = quiet(mk()); clearDist(g); g.time = RULES.kingAt; run(g, 0.1); assert.ok(g.king); const hp = g.king.mhp, c = g.players[2]; g.king.dm = null; g.hitMob(g.king, 500, c); g.king.hp = 1; g.hitMob(g.king, 5, g.players[0]); assert.equal(c.crowns, 1); assert.ok(c.gold >= 500); assert.equal(g.king, null);
  g.time += RULES.kingEvery - 5; run(g, 1); assert.equal(g.king, null); g.time += 5; run(g, 0.1); assert.ok(g.king.mhp > hp * 2);
});

test('정비는 필드 어디서나, 곧 부서질 부품 번호는 모두에게 전달된다', () => {
  const g = quiet(mk()), [p, q] = g.players; clearDist(g); strip(p, g); q.x = p.x + 12; q.z = p.z; assert.ok(!p.safe && !p.foot); assert.ok(g.cmd(0, { c: 'build', on: true })); p.gold = 100; assert.ok(g.cmd(0, { c: 'place', k: 'frame', lv: 1, x: 0, y: 2, z: 0 })); assert.ok(g.cmd(0, { c: 'remove', x: 0, y: 2, z: 0 })); g.cmd(0, { c: 'build', on: false });
  assert.equal(g.snapshot(1).P[0][13], 0); const L = [...p.parts.values()], i = L.findIndex((o) => o.k === 'frame'); L[i].hp = L[i].mhp * 0.3; L.find((o) => o.k === 'hover').hp = 1; assert.deepEqual(g.snapshot(1).P[0][13], [i]);
});

test('같은 시드는 같은 결과, 스냅샷은 통신 가능한 크기', () => {
  const play = () => { const g = new Game(Array.from({ length: 10 }, (_, i) => ({ name: `B${i}`, bot: true })), { seed: 11 }); run(g, 40); return g; }, a = play(), b = play();
  assert.deepEqual(a.players.map((p) => [p.x, p.kills, p.power]), b.players.map((p) => [p.x, p.kills, p.power])); const s = JSON.stringify(a.snapshot(0)); assert.ok(s.length < 60000, `${s.length}`); assert.ok(JSON.parse(JSON.stringify(a.snapshot(0, true))).me);
});

test('이어진 맵: 끝을 넘으면 반대쪽이고, 끝을 사이에 둔 상대도 가깝다', () => {
  const g = quiet(mk()), [p, q] = g.players, H = RULES.half; clearDist(g); assert.equal(wd(H * 2 - 4), -4); assert.equal(wd(5000), 5000, '안전구역은 섞이지 않는다');
  p.x = H - 3; p.z = 100; q.x = -H + 6; q.z = 100; strip(p, g); strip(q, g); p.parts.set('1,1,1', { x: 1, y: 1, z: 1, k: 'mg', lv: 1, hp: 1 }); g.recalc(p); const m = g.addMob('orc', -H + 3, 92, 0); m.hp = m.mhp = 1e6; run(g, 0.1); assert.equal([...g.near(H - 3, 92, 8)].length, 1, '격자가 이어진다'); run(g, 3); assert.ok(m.hp < 1e6 || g.wreck(q) > 0, '끝 너머를 쏜다'); assert.ok(g.snapshot(0).M.length === 1);
  g.mobs = []; q.x = 0; g.setInput(0, { mx: 1, mz: 0 }); run(g, 2); assert.ok(p.x < -H + 40, `${p.x}`); const d = g.drops.length; g.drop({ t: 'coin', v: 1 }, H + 5, 0); assert.ok(g.drops[d].x < 0);
});
test('클릭한 대상만 공격하고, 쓰러지거나 빈 곳을 클릭하면 풀린다', () => {
  for (const k of WEAPONS.filter((w) => PARTS[w].dmg)) {
    const g = quiet(mk()), p = g.players[1]; clearDist(g); g.players[0].x = 200; g.players[2].x = 230; strip(p, g); p.relics.proj = 2; p.parts.set('1,2,0', { x: 1, y: 2, z: 0, k, lv: 3, hp: 1 }); g.recalc(p); const mob = (x, z) => { const m = g.addMob('orc', p.x + x, p.z + z, 0); m.hp = m.mhp = 1e7; m.atk = 0; m.d = { ...m.d, spd: 0, boss: true, shoot: 0 }; return m; }, a = mob(3.2, 0.6), b = mob(3.2, -1.2);
    assert.equal(g.cmd(1, { c: 'target', k: 'mob', id: a.id }), true); assert.deepEqual(g.snapshot(1).my.tg, [0, a.id]); run(g, 12); assert.ok(a.hp < 1e7, k); if (!PARTS[k].pj) assert.equal(b.hp, 1e7, `${k}: 다른 몬스터는 맞지 않는다`); b.hp = 1e7; g.shots = [];
    a.dead = true; run(g, 8); assert.equal(g.snapshot(1).my.tg, 0); assert.ok(b.hp < 1e7, `${k}: 다시 스스로 고른다`);
  }
  const g = quiet(mk()), [p, q] = g.players; clearDist(g); assert.ok(g.cmd(0, { c: 'target', k: 'car', id: 1 })); g.cmd(0, { c: 'target', k: 'none' }); assert.equal(p.focus, null); for (const m of [{ k: 'car', id: 0 }, { k: 'car', id: '__proto__' }, { k: 'mob', id: 'x' }, {}]) { g.cmd(0, { c: 'target', ...m }); assert.equal(p.focus, null); }
});
test('레벨이 낮은 상대에게는 피해가 줄고, 저레벨의 속도와 사거리가 넉넉하다', () => {
  const hit = (n) => { const g = quiet(mk()), [p, q] = g.players; clearDist(g); p.n = n; const h = () => [...q.parts.values()].reduce((a, o) => a + o.hp, 0), h0 = h(); g.hitCar(q, q.x, q.z, 100, p); return h0 - h(); };
  assert.ok(Math.abs(hit(5) / hit(0) - 0.7) < 0.01); assert.ok(Math.abs(hit(40) / hit(0) - RULES.gapMin) < 0.01); assert.ok(speedAt(0) >= 17 && rangeAt(0) >= 1.6 && speedAt(30) < 10 && rangeAt(30) < 1);
});

// ───────────── v8.0.0
const gun1 = (g, p, k, o = {}) => { strip(p, g); const q = { x: 1, y: 1, z: 1, k, lv: 1, hp: 1, ...o }; p.parts.set(key(q.x, q.y, q.z), q); g.recalc(p); return q; };
const dummy = (g, x, z) => { const m = g.addMob('orc', x, z, 0); m.hp = m.mhp = 1e7; m.atk = 0; m.d = { ...m.d, spd: 0, boss: true, shoot: 0 }; return m; };
const alone = (g) => { clearDist(g); g.players.forEach((p, i) => { if (i) { p.x = 250; p.z = -250 + i * 60; } }); return g.players[0]; };
test('시작 무기: 서로 다른 무작위 3개를 달고 시작하고, 근거리와 원거리가 섞인다', () => {
  const sets = new Set(); for (let seed = 1; seed <= 30; seed++) { const g = mk(2, { seed }), p = g.players[0], K = p.guns.map((q) => q.k); assert.equal(K.length, RULES.guns); assert.equal(new Set(K).size, RULES.guns); assert.ok(K.some((k) => PARTS[k].mel) && K.some((k) => !PARTS[k].mel)); assert.ok(K.every((k) => START_GUNS.includes(k))); assert.equal(loose(p.parts).length, 0); assert.ok(p.st.top > 15, `${K} ${p.st.top}`); sets.add(K.sort().join()); } assert.ok(sets.size > 20);
});
test('무기가 모두 부서지면 잠시 뒤 다시 받는다. 떼거나 팔아서는 받을 수 없다', () => {
  const g = quiet(mk()), p = alone(g); p.n = 25; p.auto = true; g.recalc(p); p.inv = {}; for (const q of [...p.guns]) for (let i = 0; i < 900 && p.parts.has(key(q.x, q.y, q.z)); i++) { g.core(p).hp = 1e6; q.hp = 0.01; g.hitCar(p, ...g.world(p, q.x, q.z), 1, null); }
  assert.equal(p.guns.length, 0); run(g, RULES.rearm - 0.5); assert.equal(p.guns.length, 0); run(g, 1); assert.equal(p.guns.length, RULES.guns); assert.ok(p.guns.every((q) => q.lv === ST.gunLv[2]));
  const r = g.players[1]; r.auto = false; for (const q of [...r.guns]) assert.ok(g.cmd(1, { c: 'remove', x: q.x, y: q.y, z: q.z })); run(g, RULES.rearm + 1); assert.equal(r.guns.length, 0, '직접 뗀 것은 다시 주지 않는다');
});
test('레벨 20까지는 부서진 무기가 절반 체력으로 돌아온다', () => {
  for (const [n, back] of [[0, true], [30, false]]) { const g = quiet(mk()), p = alone(g); p.n = n; g.recalc(p); const q = p.guns[0], k = q.k; for (let i = 0; i < 900 && p.parts.has(key(q.x, q.y, q.z)); i++) { g.core(p).hp = 1e6; q.hp = 0.01; g.hitCar(p, ...g.world(p, q.x, q.z), 1, null); } assert.ok(!p.guns.some((o) => o.k === k)); run(g, ST.fixT[0] + 1); assert.equal(p.guns.some((o) => o.k === k), back, `${n}`); }
});
test('부스터: 게이지를 쓰고, 낮은 레벨일수록 적게 쓰고 빠르다. 다 쓰면 쉰다', () => {
  for (let n = 1; n < 90; n++) { assert.ok(boostUse(n) >= boostUse(n - 1)); assert.ok(boostMul(n) < boostMul(n - 1)); }
  const go = (n) => { const g = quiet(mk()), p = alone(g); p.n = n; g.recalc(p); g.setInput(0, { mx: 0, mz: 1, b: 1 }); const z = p.z; run(g, 1.5); return [100 - p.bg, wd(p.z - z), g, p]; }, [u0, d0, g, p] = go(0), [u1, d1] = go(40); assert.ok(u0 < u1 * 0.7, `${u0} ${u1}`); assert.ok(d0 > d1 * 1.5, `${d0} ${d1}`);
  run(g, 8); assert.ok(p.out || p.bg < 30, '다 쓰면 잠긴다'); g.setInput(0, { mx: 0, mz: 0 }); assert.equal(g.snapshot(0).my.bg, Math.round(p.bg)); run(g, 10); assert.equal(p.bg, 100); assert.ok(g.cmd(0, { c: 'boost' })); assert.equal(g.cmd(0, { c: 'boost' }), false); run(g, 1); assert.ok(p.boost <= 0 && p.bg < 100);
});
test('발사체는 커서 쪽으로 날아가 부딪혀야 맞고, 히트스캔은 바로 맞는다', () => {
  for (const k of WEAPONS.filter((w) => PARTS[w].pj && !PARTS[w].pj.seek && PARTS[w].pj.lob === undefined)) {
    const g = quiet(mk()), p = alone(g); gun1(g, p, k); const a = dummy(g, p.x, p.z + 12), b = dummy(g, p.x + 12, p.z); g.setInput(0, { mx: 0, mz: 0, ax: 12, az: 0 }); let first = 0; run(g, 0.1); assert.equal(b.hp, 1e7, `${k}: 날아가는 중`); run(g, 6, () => { if (!first && b.hp < 1e7) first = g.time; }); assert.ok(b.hp < 1e7, `${k}: 커서 쪽`); assert.equal(a.hp, 1e7, `${k}: 다른 쪽은 안 맞는다`);
    const c = dummy(g, p.x + 6.5, p.z), h = b.hp; b.hp = 1e7; g.shots = []; run(g, 4); assert.ok(c.hp < 1e7, `${k}: 앞을 막은 적이 먼저 맞는다`); if (k === 'shotgun') assert.ok(1e7 - b.hp < 1e7 - c.hp); assert.ok(h);
  }
  const g = quiet(mk()), p = alone(g); gun1(g, p, 'mg'); const m = dummy(g, p.x, p.z + 12); g.setInput(0, { mx: 0, mz: 0, ax: 12, az: 0 }); run(g, 0.2); assert.ok(m.hp < 1e7, '히트스캔은 커서와 상관없이 즉시'); assert.equal(g.shots.length, 0);
  for (const k of WEAPONS.filter((w) => PARTS[w].dmg)) { const d = PARTS[k]; assert.ok(!(d.pj && d.scan) && (d.pj || d.scan || d.mel), `${k}: 발사체, 히트스캔, 근거리 중 하나`); }
  g.setInput(0, { mx: 0, mz: 0, ax: 1e9, az: NaN }); assert.equal(p.inp.ax, undefined); g.setInput(0, { mx: 0, mz: 0, ax: 1e9, az: 0 }); assert.equal(p.inp.ax, RULES.aimMax);
});
test('발사체는 맵 끝을 넘어가고, 다른 유저도 맞힌다', () => {
  const g = quiet(mk()), p = alone(g), q = g.players[1], H = RULES.half; p.x = H - 4; p.z = 0; q.x = -H + 10; q.z = 0; strip(q, g); gun1(g, p, 'cannon'); g.setInput(0, { mx: 0, mz: 0, ax: 14, az: 0 }); run(g, 5); assert.ok(g.wreck(q) > 0 && q.hurtT > 0);
});
test('탄막과 탄속 강화, 등급에 따라 탄이 늘고 빨라진다', () => {
  const vol = (r, lv) => { const g = quiet(mk()), p = alone(g); p.relics = r; gun1(g, p, 'cannon', { lv }); dummy(g, p.x + 15, p.z); g.step(); const s = g.shots; return [s.length, s[0].v]; };
  const [n0, v0] = vol({}, 1), [n1, v1] = vol({ proj: 2, pspd: 3 }, 1), [n2, v2] = vol({}, 5); assert.equal(n0, 1); assert.equal(n1, 3); assert.equal(n2, 3); assert.ok(v1 > v0 * 1.4 && v2 > v0 * 1.25);
});
test('장벽: 무기 둘레 26칸의 블록 수만큼 피해가 줄고, 같은 높이의 블록은 그 방향 사거리를 가린다', () => {
  const g = quiet(mk()), p = alone(g); strip(p, g); for (const [h, q] of [...p.parts]) if (PARTS[q.k].type === 'block') p.parts.delete(h); g.recalc(p); const q = gun1(g, p, 'mg', { y: 1 }); assert.equal(openRate(q.occ), 1); const n0 = q.cov;
  p.parts.set('1,1,0', { x: 1, y: 1, z: 0, k: 'iron', lv: 1, hp: 1 }); p.parts.set('0,2,0', { x: 0, y: 2, z: 0, k: 'iron', lv: 1, hp: 1 }); g.recalc(p); assert.equal(q.cov, n0 + 2, '옆과 대각선 위'); assert.equal(coverOf(p.parts, q), q.cov); assert.ok(openRate(q.occ) < 1 && openRate(q.occ) > 0.5);
  p.a = 0; const m = dummy(g, p.x + 1, p.z - 12); run(g, 2); assert.equal(m.hp, 1e7, '장벽 뒤는 못 쏜다'); const f = dummy(g, p.x + 1, p.z + 12); run(g, 2); assert.ok(f.hp < 1e7);
  assert.ok(coverCut(3) > coverCut(1) && coverCut(26) === RULES.coverMax); const cut = (c) => { q.cov = c; q.hp = q.mhp; const L = [...p.parts.values()].filter((o) => o !== q); for (const o of L) o.hp = o.mhp; let d = 0; for (let i = 0; i < 40; i++) { q.hp = q.mhp; g.hitCar(p, ...g.world(p, q.x + 3, q.z + 3), 1, null); d += q.mhp - q.hp; } return d; }, a = cut(0), b = cut(10); assert.ok(a > 0 && Math.abs(b / a - 0.6) < 0.2, `${a} ${b}`);
});
test('레벨이 오르면 커지고, 10레벨마다 외형이 바뀐다', () => {
  for (let n = 1; n < 75; n++) assert.ok(sizeAt(n) > sizeAt(n - 1)); assert.equal(lookAt(9), 0); for (let i = 1; i < LOOKS.length; i++) { assert.equal(lookAt(i * 10 - 1), i - 1); assert.equal(lookAt(i * 10), i); } assert.equal(new Set(LOOKS).size, LOOKS.length); assert.equal(lookAt(999), LOOKS.length - 1);
  const g = quiet(mk()), p = alone(g), r = p.rad; p.n = 40; g.recalc(p); assert.ok(p.rad > r * 1.25); assert.equal(g.snapshot(0).P[0][15], Math.round(sizeAt(40) * 100) / 100); const [x, z] = g.world(p, 2, 1), [a, b] = g.local(p, x, z); assert.ok(Math.abs(a - 2) < 1e-6 && Math.abs(b - 1) < 1e-6); p.n = 8; p.xp = 0; g.events = []; g.gainXp(p, need(8)); run(g, 0.04); assert.equal(p.n, 9); 
});
test('꾸러미: 단계마다 풀 수 있는 레벨이 있고, 레벨을 넘긴 유저는 경험치와 전리품을 못 얻는다', () => {
  assert.deepEqual([1, 10, 11, 20, 21, 40, 41, 65, 66].map(stageOf), [0, 0, 1, 1, 2, 2, 3, 3, 4]); assert.deepEqual(STAGE_AT, [1, 11, 21, 41, 66]);
  const g = quiet(mk()), p = alone(g); for (let s = 0; s < 5; s++) for (const [lv, ok] of [[ST.bLo[s] - 1, false], [ST.bLo[s], true], [Math.min(ST.bHi[s], 200), true], [ST.bHi[s] + 1, false]]) { if (lv < 1 || lv > 200) continue; g.objs = []; g.mobs = []; p.n = lv - 1; p.items = {}; g.addObj('mid', { x: p.x + 4, z: p.z, g: s }); assert.equal(g.cmd(0, { c: 'use' }), ok, `${s} ${lv}`); }
  g.objs = []; g.mobs = []; g.drops = []; p.n = 5; g.addObj('mid', { x: p.x + 4, z: p.z, g: 0 }); g.cmd(0, { c: 'use' }); const q = g.players[1], m = g.mobs.find((o) => o.bundle); q.n = 60; const xp = q.xp; g.hitMob(m, 1e9, q); assert.equal(q.xp, xp); const L = g.drops.filter((d) => d.lim !== undefined); assert.ok(L.length && L.every((d) => !g.canTake(q, d) && g.canTake(p, d))); const r = g.players[2]; r.n = 3; assert.ok(L.every((d) => !g.canTake(r, d)), '20초 동안은 푼 유저만'); g.time += 21; assert.ok(L.every((d) => g.canTake(r, d) && !g.canTake(q, d)));
  const w = mk(4, { seed: 9 }); const c = [0, 0, 0, 0, 0]; for (const o of w.objs) if (BUNDLE[o.t]) c[o.g]++; assert.ok(c[0] > c[1] * 2 && c.every((v) => v > 0), `${c}`);
});
test('무게 한도: 레벨마다 오르고, 넘으면 달 수 없다', () => {
  const g = quiet(mk()), p = alone(g); p.gold = 1e6; for (let i = 0; i < 60; i++) g.give(p, 'iron', 1); assert.ok(p.st.mass <= massCap(1), `${p.st.mass}`); const c = autoSpot(p.parts, 'steel'); if (p.st.mass + PARTS.steel.m > massCap(1)) assert.equal(g.cmd(0, { c: 'place', k: 'steel', lv: 1, x: c[0], y: c[1], z: c[2] }), false); assert.ok(massCap(30) > massCap(1) * 3);
});
test('합성: 등급이 높을수록 더 많이 모아야 하고 돈이 든다. 떼면 모은 수를 돌려받는다', () => {
  const g = quiet(mk()), p = alone(g); p.n = 30; g.recalc(p); p.auto = false; const q = gun1(g, p, 'mg', { lv: 3 }), at = { c: 'place', k: 'mg', lv: 3, x: 1, y: 1, z: 1 }; p.inv = { 'mg:3': 5 }; p.gold = 0;
  assert.ok(g.cmd(0, at)); assert.equal(q.lv, 3); assert.equal(q.f, 2); assert.equal(g.cmd(0, at), false, '돈이 없으면 완성되지 않는다'); assert.equal(p.inv['mg:3'], 4); assert.ok(g.cmd(0, { c: 'remove', x: 1, y: 1, z: 1 })); assert.equal(p.inv['mg:3'], 6);
  const o = gun1(g, p, 'mg', { lv: 3 }); p.gold = 1000; g.cmd(0, at); g.cmd(0, at); assert.equal(o.lv, 4); assert.equal(p.gold, 1000 - FUSE.gold[3]); assert.equal(fuseGold(10, 4), 0);
  o.lv = 5; o.mhp = 0; g.recalc(p); const d = g.polish(p, o); p.gold = 1e4; assert.ok(g.cmd(0, at)); assert.equal(p.pol.mg, 1); assert.ok(Math.abs(g.polish(p, o) / d - 1 - RULES.polV) < 1e-9); assert.equal(p.gold, 1e4 - RULES.polGold);
});
test('몬스터 세기: 맵 끝 너머의 가까운 유저를 기준으로 하고, 레벨 상한을 넘지 않는다', () => {
  const g = quiet(mk(2)), [p, q] = g.players, H = RULES.half; g.time = 3600; p.x = H - 5; p.z = 0; p.born = g.time - 30; q.x = H - 90; q.z = 0; q.n = 49; q.born = 0; assert.ok(g.minAt(-H + 5, 0) < 1, '이음새 너머'); g.enterLounge(q); assert.ok(g.minAt(0, 0) < 1, '안전구역 유저는 빼고'); p.born = 0; assert.equal(g.minAt(p.x, p.z), effCap(1));
});
test('약한 유저 학살 방지: 전리품을 못 줍고, 거듭 잡으면 약탈자가 된다', () => {
  const g = quiet(mk()), [a, b] = g.players; clearDist(g); a.n = 40; g.recalc(a); for (let i = 0; i < RULES.huntN; i++) { assert.ok(!(a.mark > g.time)); b.state = 'alive'; g.drops = []; g.killCar(b, a); assert.ok(g.drops.length && g.drops.every((d) => !g.canTake(a, d))); g.respawn(1, { force: true }); }
  assert.ok(a.mark > g.time); assert.ok(g.snapshot(1).P[0][8] & 2); const c = g.players[2]; c.n = 38; const xp = c.xp, gold = c.gold; g.killCar(a, c); assert.ok(c.xp > xp || c.n > 38); assert.equal(c.gold, gold + 300);
  const d = g.players[3]; d.gold = 0; assert.ok(itemCost('mine', 1) < itemCost('mine', 30)); assert.ok(offPrice(100, 1) < offPrice(100, 15) && offPrice(100, 15) < offPrice(100, 30));
});
test('AI는 10레벨 넘게 차이 나는 유저를 먼저 쏘지 않고, 노려지면 반격한다. 사람은 언제든 공격할 수 있다', () => {
  for (const bot of [true, false]) { const g = quiet(mk()), [a, b] = g.players; alone(g); a.n = 40; a.bot = bot; g.recalc(a); gun1(g, a, 'mg'); strip(b, g); b.x = a.x + 12; b.z = 0; const fire = () => { b.hurtT = -99; for (let i = 0; i < 30; i++) { a.focus = null; a.x = -80; a.z = 0; a.inp = { mx: 0, mz: 0 }; g.stepGuns ? g.stepGuns(a) : g.fireOne(a, a.guns[0], 0); } return b.hurtT > 0 || g.wreck(b) > 0; }; g.time = 20; assert.equal(fire(), !bot); if (bot) { g.hitCar(a, a.x, a.z, 1, b); assert.ok(!fire(), '스친 정도로는 반격하지 않는다'); b.focus = a; assert.ok(fire(), '노려지면 반격'); } }
});
