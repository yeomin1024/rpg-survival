// VERSION: v18.0.0 — 2027-01-02 — 스킬 쿨타임과 늦은 해금, 아이템 한 칸, 무기별 사거리 모양에 맞춤
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { docked } from './dock.js';
import { key, autoDir, dirOf, coreOf, usedN } from '../public/shared/build.js';
import { WALLS, PARTS, WEAPONS, RULES, DRAWS, ITEM_KEYS, reachAt, peakOf, allRound, partHp, upCost, maxLvOf, rollMix, mixOf, ptsOf, slotsOf, partName, parseKey, wd } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');
const mk = (n = 2, o = {}) => { const g = new Game(Array.from({ length: n }, (_, i) => ({ name: `P${i}` })), { seed: 7, hull: 'ship', ...o }); g.mobs = []; g.objs = []; g.spawn = g.fillMap = () => {}; g.players.forEach((p, i) => { p.x = i * 70; p.z = p.a = 0; for (const [h, q] of p.parts) if (!['core', 'lift'].includes(PARTS[q.k].type)) p.parts.delete(h); p.inv = {}; p.auto = false; g.recalc(p); }); return [g, ...g.players]; };
const run = (g, s, f) => { for (let i = 0; i < s * 30; i++) { f?.(); g.step(); g.flushEvents(); } };
const put = (g, p, k, x, z, o = {}) => { const q = { x, y: 1, z, k, lv: 1, mx: '', xp: 0, hp: 1, ...o }; p.parts.set(key(x, 1, z), q); g.recalc(p); q.hp = q.mhp; return q; };
const dummy = (g, x, z) => { const m = g.addMob('orc', x, z, 0); m.hp = m.mhp = 1e7; m.atk = 0; m.d = { ...m.d, spd: 0, boss: true, shoot: 0 }; return m; };
const hpOf = (p) => [...p.parts.values()].reduce((a, q) => a + q.hp, 0);

test('정비: 다른 유저에게 공격받은 지 5초가 지나야 시작되고, 몬스터에게 맞은 것은 상관없다', () => {
  const [g, p, q] = mk(), on = () => g.cmd(0, { c: 'build', on: true }); g.time = 50; assert.equal(RULES.calm, 5); g.hitCar(p, p.x, p.z, 1, q); assert.equal(on(), false); assert.ok(g.events.some((e) => e.e === 'msg' && /5초/.test(e.m))); assert.equal(g.snapshot(0).my.dw, 5); run(g, 4.8); assert.equal(on(), false); run(g, 0.3);
  g.hitCar(p, p.x, p.z, 1, null); assert.ok(on()); assert.ok(p.build && p.safe); assert.ok(g.cmd(0, { c: 'build', on: false }) !== false && !p.build); g.hitCar(q, q.x, q.z, 1, p); assert.ok(on(), '내가 때린 것은 막지 않는다');
});
test('정비 밖에서는 부품·강화·상점 명령을 받지 않는다', () => {
  const [g, p] = mk(); p.gold = 5000; p.sp = 3; p.inv = { 'wall:1': 2 }; for (const m of [{ c: 'buy', k: 'p1' }, { c: 'stat', k: 'dmg' }, { c: 'abil', k: 'dome' }, { c: 'sell', k: 'wall', lv: 1 }, { c: 'up', a: { k: 'wall', lv: 1 } }, { c: 'turn', x: 0, y: 1, z: 0, a: 9 }, { c: 'place', k: 'wall', lv: 1, x: 1, y: 1, z: 1 }, { c: 'mountAll' }, { c: 'remove', x: 0, y: 1, z: 0 }]) assert.equal(g.cmd(0, m), false, m.c); assert.equal(p.gold, 5000); assert.ok(g.cmd(0, { c: 'build', on: true })); assert.ok(g.cmd(0, { c: 'buy', k: 'p1' })); assert.ok(g.cmd(0, { c: 'place', k: 'wall', lv: 1, x: 1, y: 1, z: 1 }));
});
test('방벽: 안에서는 다치지도 쏘지도 않고, 다른 배와 몬스터는 들어오지 못하며, 고치고 나오면 다시 싸운다', () => {
  const [g, p, q] = mk(); put(g, p, 'mg', 0, 1); put(g, p, 'wall', 1, 1); const c = coreOf(p.parts); c.hp = c.mhp * 0.4; q.x = 16; p.gold = 999; assert.ok(g.cmd(0, { c: 'build', on: true })); const R = g.dockR(p), m = dummy(g, 3, 2), x = p.x, h = hpOf(p); g.hitCar(p, p.x, p.z, 500, q); assert.equal(hpOf(p), h);
  let shots = 0; run(g, 4, () => { g.setInput(1, { mx: -1, mz: 0 }); g.setInput(0, { mx: 1, mz: 0 }); shots += m.hp < 1e7 ? 1 : 0; }); assert.equal(p.x, x, '제자리'); assert.equal(shots, 0); assert.ok(g.edge(q, p.x, p.z) >= R - 0.9, `${g.edge(q, p.x, p.z)} ${R}`); assert.ok(Math.hypot(wd(m.x - p.x), wd(m.z - p.z)) >= R); assert.ok(Math.abs(c.hp - c.mhp * 0.4) < 1e-6, '저절로 낫지 않는다'); assert.equal(g.snapshot(1).P[0][17], Math.round(R * 10) / 10);
  q.x = 60; g.setInput(1, { mx: 0, mz: 0 }); g.cmd(0, { c: 'build', on: false }); m.x = m.wx = 0; m.z = m.wz = 9; run(g, 2); assert.ok(m.hp < 1e7); g.hitCar(p, p.x, p.z, 30, q); assert.ok(hpOf(p) < h * 3 && p.struckT > 0);
});
test('사람이 여럿인 판에서는 정비에 제한 시간이 있고, 혼자 하는 판에는 없다', () => {
  const [g, p] = mk(2); g.cmd(0, { c: 'build', on: true }); assert.ok(g.snapshot(0).my.dt > 100); run(g, RULES.dockT + 1); assert.ok(!p.build); const [h, a] = mk(1); h.cmd(0, { c: 'build', on: true }); assert.equal(h.snapshot(0).my.dt, 0); run(h, RULES.dockT + 1); assert.ok(a.build);
});
test('상점: 등급별 부품 뽑기와 아이템 뽑기만 팔고, 레벨 범위를 지키며, 돈이 모자라면 아무것도 바뀌지 않는다', () => {
  const [g, p] = mk(1); docked(g); assert.deepEqual(Object.values(DRAWS).map((d) => d.t), ['part', 'part', 'part', 'item', 'item', 'item']);
  for (const [k, d] of Object.entries(DRAWS)) { p.gold = d.cost - 1; assert.equal(g.cmd(0, { c: 'buy', k }), false); assert.equal(p.gold, d.cost - 1); const T = new Set(), L = new Set(); for (let i = 0; i < 300; i++) { p.gold = d.cost; p.inv = {}; p.items = {}; assert.ok(g.cmd(0, { c: 'buy', k })); assert.equal(p.gold, 0);
    if (d.t === 'item') { const K = Object.keys(p.items); assert.equal(K.length, d.n); for (const o of K) { assert.ok(ITEM_KEYS.includes(o) && d.from.includes(o)); T.add(o); } } else { const [h] = Object.keys(p.inv), o = parseKey(h), t = PARTS[o.k].type; T.add(t); L.add(o.lv); assert.ok(t === 'util' ? o.lv <= d.u : o.lv >= d.lv[0] && o.lv <= d.lv[1], h); if (t === 'block') assert.equal(o.k, 'wall'); if (t === 'weapon') assert.equal(ptsOf(o.k, o.lv, o.mx), 0); } }
    assert.equal(T.size, d.t === 'item' ? d.from.length : 3, k); }
  for (const m of [{ s: 'item', k: 'mine' }, { s: 'part', i: 0 }, { k: 'constructor' }, {}]) { p.gold = 9999; assert.equal(g.cmd(0, { c: 'buy', ...m }), false); assert.equal(p.gold, 9999); } assert.equal(g.cmd(0, { c: 'sell', k: 'mg', lv: 1 }), false, '없는 것은 못 판다'); assert.equal(g.cmd(0, { c: 'warp' }), false);
});
test('레벨이 붙어 나온 무기: 타고난 특성은 그대로, 나머지는 무작위이며 규칙을 지키고, 같은 시드는 같은 결과', () => {
  const R = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647, seen = new Set(); for (const k of WEAPONS) for (const lv of [1, 2, 7, 12, 20]) for (let i = 1; i < 30; i++) { const mx = rollMix(k, lv, R(i * 99)); assert.equal(mx[0], PARTS[k].el); assert.equal(mixOf(k, lv, mx), mx); assert.equal(ptsOf(k, lv, mx), 0); assert.ok(new Set(mx).size <= slotsOf(lv)); assert.equal(mx, rollMix(k, lv, R(i * 99))); if (k === 'mg' && lv === 7) seen.add(mx); } assert.ok(seen.size > 10);
  const [g, p] = mk(1); let n = 0; for (let i = 0; i < 400; i++) { const o = g.rollPart(p, 'weapon', 2); assert.equal(ptsOf(o.k, o.lv, o.mx), 0); if (o.lv > 2 && new Set(o.mx).size > 1) n++; } assert.ok(n > 100); const w = put(g, p, 'mg', 0, 1); docked(g); p.gold = 1e6; g.cmd(0, { c: 'up', a: { x: 0, y: 1, z: 1 } }); assert.ok(w.lv === 2 && ptsOf('mg', w.lv, w.mx) === w.lv - 1, '직접 올린 레벨은 고른다');
});
test('벽도 무기처럼 돈으로 20레벨까지 오르고 체력이 는다', () => {
  const [g, p] = mk(1); docked(g); p.gold = 1e6; const w = put(g, p, 'wall', 1, 1), h = w.mhp, a = { x: 1, y: 1, z: 1 }; assert.equal(maxLvOf('wall'), RULES.gunLv); assert.ok(upCost('wall', 3) < upCost('mg', 3)); assert.ok(g.cmd(0, { c: 'up', a })); assert.equal(w.lv, 2); assert.ok(Math.abs(w.mhp / h - partHp('wall', 2) / partHp('wall', 1)) < 0.01);
  assert.equal(g.cmd(0, { c: 'trait', a, e: 'p' }), false); for (let i = 2; i < 20; i++) assert.ok(g.cmd(0, { c: 'up', a })); assert.equal(w.lv, RULES.gunLv); assert.equal(g.cmd(0, { c: 'up', a }), false); assert.ok(g.cmd(0, { c: 'remove', ...a })); assert.ok(p.inv['wall:20']); assert.equal(partName('wall', 20), `${WALLS.at(-1).name} Lv.20`); assert.equal(partName('mg', 3).includes('Lv.3'), true);
});
test('방향별 사거리: 무기 자리에서 재고, 바라보는 쪽만 멀며, 벗어나면 짧다. 사방 무기는 같다', () => {
  for (const k of WEAPONS) { const d = PARTS[k], f = reachAt(k, 1, 0), b = reachAt(k, 1, Math.PI); assert.ok(f > 0); assert.ok(allRound(k) ? f === b : Math.abs(b / f - d.shape.at(-1)[1] / d.shape[0][1]) < 1e-9, k); for (let a = 0; a < 3.1; a += 0.05) assert.ok(reachAt(k, 1, a) <= reachAt(k, 1, (peakOf(k) * Math.PI) / 180) + 1e-9 && reachAt(k, 1, -a) === reachAt(k, 1, a), k); } assert.ok(new Set(WEAPONS.map((k) => `${JSON.stringify(PARTS[k].shape)},${PARTS[k].min || 0}`)).size === WEAPONS.length, '무기마다 다르다');
  const fire = (k, x, z, f) => { const [g, p] = mk(1); p.st.crit = 0; const q = put(g, p, k, 0, 1, f === undefined ? {} : { f }), m = dummy(g, x, z); run(g, 5); return [m.hp < 1e7, q.dir]; }, far = 18; assert.deepEqual(fire('cannon', 0, far), [true, 0], '앞'); assert.equal(fire('cannon', 0, -far)[0], false, '뒤는 짧다'); assert.equal(fire('cannon', 0, -far, 180)[0], true, '뒤로 돌리면 닿는다'); assert.equal(fire('cannon', far, 0)[0], false); assert.equal(fire('cannon', far, 0, 90)[0], true); assert.ok(fire('mg', 0, -12)[0]);
  assert.equal(fire('mortar', 0, 4)[0], false, '박격포는 너무 가까우면 못 쏜다'); assert.ok(fire('mortar', 0, 12)[0]);
  const [g, p] = mk(1); g.growBody(p, 20); p.a = Math.PI / 2; const q = put(g, p, 'cannon', 0, 1), m = dummy(g, far, 0); run(g, 5); assert.ok(m.hp < 1e7, '배가 돌면 범위도 돈다'); assert.equal(q.dir, 0);
});
test('무기가 저절로 바라보는 쪽과 직접 돌리기', () => {
  const [g, p] = mk(1); docked(g); g.growBody(p, 30); const C = [...p.parts.body ? g.players[0].parts.keys() : []]; assert.ok(C.length); const d = (x, z) => autoDir(p.parts, { k: 'cannon', lv: 1, x, z }); assert.equal(d(0, 3), 0); assert.equal(d(0, -4), 180); assert.equal(d(3, 0), 90); assert.equal(d(-3, 0), 270); const q = put(g, p, 'cannon', 0, 2), a = { x: 0, y: 1, z: 2 };
  for (const [v, w] of [[270, 270], [37, 37], [359.6, 0], [-45, 315], [725, 5]]) { assert.ok(g.cmd(0, { c: 'turn', ...a, a: v }), `${v}`); assert.equal(q.dir, w); assert.equal(dirOf(p.parts, q), w); assert.equal(g.snapshot(0, true).me.parts.find((o) => o[3] === 'cannon')[8], w); } for (const v of [undefined, 'x', NaN, null]) assert.equal(g.cmd(0, { c: 'turn', ...a, a: v }), false, `${v}`); assert.equal(q.dir, 5); put(g, p, 'mg', 1, 2); assert.equal(g.cmd(0, { c: 'turn', x: 1, y: 1, z: 2, a: 90 }), false); assert.equal(g.cmd(0, { c: 'turn', x: 0, y: 1, z: 0, a: 90 }), false);
});
test('체력이 절반 이하인 부품은 번호와 남은 %가 가까운 사람에게 전달된다', () => {
  const [g, p, q] = mk(); q.x = 20; const w = put(g, p, 'wall', 1, 1), i = [...p.parts.values()].indexOf(w); assert.equal(g.snapshot(1).P[0][18], 0); w.hp = w.mhp * 0.49; assert.deepEqual(g.snapshot(1).P[0][18], [i, 49]); assert.equal(g.snapshot(1).P[0][13], 0); q.x = 120; assert.equal(g.snapshot(1).P[0][18], 0, '멀면 보내지 않는다');
});
test('무게와 동력원이 없다: 무기 수는 칸으로만 정해진다', () => {
  const [g, p] = mk(1); docked(g); for (const k in PARTS) assert.ok(!('m' in PARTS[k]) && !('load' in PARTS[k]), k); assert.ok(!PARTS.gen); p.inv = { 'mg:1:s': 99 }; g.cmd(0, { c: 'mountAll' }); assert.equal(p.guns.length, 21 - 4); assert.equal(p.st.cells, 21); assert.equal(usedN(p.parts), 21); assert.equal(p.st.light, 0);
});

test('정비까지 남은 시간은 올림으로 보낸다: 0 이면 반드시 열린다', () => {
  const g = new Game([{ name: 'a', cls: 'warrior' }, { name: 'b', cls: 'mage', bot: true }], { seed: 5 }), p = g.players[0]; g.objs = []; g.mobs = []; g.spawn = g.fillMap = () => {}; g.time = 50; p.struckT = 50 - RULES.calm + 0.03;
  assert.ok(g.snapshot(0, true).my.dw > 0); assert.notEqual(g.dock(p), true); p.struckT = 50 - RULES.calm; assert.equal(g.snapshot(0, true).my.dw, 0); assert.equal(g.dock(p), true);
});
