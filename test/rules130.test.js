// VERSION: v13.0.0 — 2027-01-01 — 방벽 크기, 돈 수리, 모두 해제, 스킬·아이템 4칸, 벽 한 종류와 대각선 이음새
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { docked } from './dock.js';
import { key, wallMask, coreOf } from '../public/shared/build.js';
import { PARTS, WEAPONS, RULES, WALLS, wallTier, fixCost, partHp, partName, matXp, DIFF, ITEM_KEYS, bodyGain, isWall, PART_KEYS, wd } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');
const mk = (n = 1, o = {}) => { const g = new Game(Array.from({ length: n }, (_, i) => ({ name: `P${i}`, cls: 'archer' })), { seed: 7, hull: 'ship', ...o }); g.mobs = []; g.objs = []; g.spawn = g.fillMap = () => {}; g.players.forEach((p, i) => { p.x = i * 70; p.z = p.a = 0; for (const [h, q] of p.parts) if (!['core', 'lift'].includes(PARTS[q.k].type)) p.parts.delete(h); p.inv = {}; p.auto = false; g.recalc(p); p.lost = 0; }); return [g, ...g.players]; };
const run = (g, s, f) => { for (let i = 0; i < s * 30; i++) { f?.(); g.step(); g.flushEvents(); } };
const put = (g, p, k, x, z, o = {}) => { const q = { x, y: 1, z, k, lv: 1, mx: '', xp: 0, hp: 1, ...o }; p.parts.set(key(x, 1, z), q); g.recalc(p); q.hp = q.mhp; return q; };

test('방벽은 가장 멀리 닿는 사거리보다 넓다', () => {
  for (const k of WEAPONS) for (const lv of [1, 6, 15]) { const [g, p] = mk(); for (let i = 1; i < lv; i++) { p.n++; g.growBody(p, bodyGain(i)); } const q = put(g, p, k, 0, 2), R = g.dockR(p); assert.ok(R >= p.reach + 1 && R >= p.br + RULES.dockGap, k); const [x, z] = g.world(p, ...g.gunAt(p, q)); for (let a = -3.1; a < 3.2; a += 0.1) { const r = g.gunReach(p, q, a); assert.ok(Math.hypot(wd(x + Math.sin(a) * r - p.x), wd(z + Math.cos(a) * r - p.z)) < R, `${k} ${lv}`); } g.cmd(0, { c: 'build', on: true }); assert.equal(g.snapshot(0).P[0][17], R); }
});
test('수리: 정비에서 저절로 낫지 않고 돈을 낸 만큼만 낫는다. 값은 잃은 체력에 비례한다', () => {
  const [g, p] = mk(), q = put(g, p, 'cannon', 0, 2), c = coreOf(p.parts), d = { c: 'build', on: true }; assert.equal(g.cmd(0, { c: 'fix' }), false, '정비 밖'); assert.ok(g.cmd(0, d)); assert.equal(g.cmd(0, { c: 'fix' }), false, '고칠 것이 없다');
  q.hp = q.mhp * 0.5; c.hp = c.mhp * 0.25; const h = [q.hp, c.hp]; run(g, 5); assert.deepEqual([q.hp, c.hp], h); const all = Math.ceil(fixCost('cannon', 1, 0, 0.5) + fixCost('core', 1, 0, 0.25)); assert.equal(g.snapshot(0).my.fx, all); assert.ok(fixCost('cannon', 1, 0, 0.5) === fixCost('cannon', 1, 0, 0) / 2 && fixCost('cannon', 9, 0, 0) > fixCost('cannon', 1, 0, 0));
  p.gold = 100; assert.ok(g.cmd(0, { c: 'fix', x: 0, z: 2 })); assert.equal(p.gold, 100 - Math.ceil(fixCost('cannon', 1, 0, 0.5))); assert.equal(q.hp, q.mhp); assert.equal(c.hp, h[1]); const rest = g.fixAll(p); p.gold = Math.floor(rest / 3); const f = p.gold / rest; assert.ok(g.cmd(0, { c: 'fix' })); assert.ok(Math.abs(c.hp - (h[1] + (c.mhp - h[1]) * f)) < 1e-6, '낸 만큼만'); assert.equal(p.gold, 0); assert.equal(g.cmd(0, { c: 'fix' }), false); assert.equal(g.cmd(0, { c: 'fix', x: 9, z: 9 }), false);
});
test('모두 해제: 선원실만 남고, 상한 부품을 떼었다 달아도 공짜로 낫지 않는다', () => {
  const [g, p] = mk(); put(g, p, 'cannon', 0, 2, { lv: 3, xp: 5 }); const a = put(g, p, 'mg', 1, 1), b = put(g, p, 'mg', -1, 1); put(g, p, 'wall', 2, 0, { lv: 8 }); put(g, p, 'engine', -2, 0); a.hp = a.mhp * 0.2; assert.equal(g.cmd(0, { c: 'strip' }), false, '정비 밖'); g.cmd(0, { c: 'build', on: true });
  const n = [...p.parts.values()].filter((q) => q.y === 1).length - 1; assert.ok(g.cmd(0, { c: 'strip' })); assert.deepEqual([...p.parts.values()].filter((q) => q.y === 1).map((q) => q.k), ['core']); assert.equal(Object.values(p.inv).reduce((x, y) => x + y, 0), n); assert.equal(g.cmd(0, { c: 'strip' }), false); assert.equal(p.us.filter(Boolean).length, 0);
  assert.ok(g.cmd(0, { c: 'mountAll' }) !== false); assert.deepEqual(p.inv, {}); assert.deepEqual(p.wear, {}); const M = p.guns.filter((q) => q.k === 'mg').map((q) => +(q.hp / q.mhp).toFixed(3)).sort(); assert.deepEqual(M, [0.2, 1]); assert.ok([...p.parts.values()].some((q) => q.k === 'cannon' && q.xp === 5)); assert.ok(b);
});
test('스킬 4칸: 무기 종류마다 한 칸, 한 번에 한 칸씩 차고, 이어 쓸 때 사이를 둔다', () => {
  const [g, p] = mk(); g.time = 50; g.growBody(p, 20); ['mg', 'cannon', 'rail', 'tesla', 'laser'].forEach((k, i) => put(g, p, k, i - 2, 2, { lv: 1 + i })); put(g, p, 'mg', 0, 1); assert.equal(RULES.ultSlots, 4); assert.deepEqual(p.us.map((u) => u.k), ['laser', 'tesla', 'rail', 'cannon'], '레벨이 높은 것부터');
  assert.ok(g.cmd(0, { c: 'skill', s: 'ult', i: 1, k: 'mg' })); assert.deepEqual(p.us.map((u) => u.k), ['laser', 'mg', 'rail', 'cannon']); assert.ok(g.cmd(0, { c: 'skill', s: 'ult', i: 0, k: 'rail' })); assert.deepEqual(p.us.map((u) => u.k), ['rail', 'mg', 'laser', 'cannon'], '서로 바꾼다'); for (const m of [{ i: 4, k: 'mg' }, { i: -1, k: 'mg' }, { i: 0, k: 'mortar' }, { i: 0, k: '__proto__' }, { k: 'mg' }]) assert.equal(g.cmd(0, { c: 'skill', s: 'ult', ...m }), false);
  const sum = () => p.us.reduce((a, u) => a + (p.uc[u.k] || 0), 0); for (let i = 0; i < 25; i++) g.charge(p, 10); assert.equal(sum(), 250, '총량은 그대로'); assert.deepEqual(g.snapshot(0).my.ult, [100, 100, 50, 0]);
  assert.equal(g.cmd(0, { c: 'ult', i: 2 }), false); assert.ok(g.cmd(0, { c: 'ult', i: 1 }) !== false); assert.equal(p.ultS, 'mg'); assert.equal(g.cmd(0, { c: 'ult', i: 0 }), false, '쓰는 중'); g.charge(p, 50); assert.equal(sum(), 150); run(g, RULES.ultTime + 0.2); assert.equal(p.ultOn, 0); assert.equal(g.cmd(0, { c: 'ult', i: 0 }), false, '사이'); assert.ok(g.snapshot(0).my.uw > 0); run(g, RULES.ultGap); assert.ok(g.cmd(0, { c: 'ult' }) !== false); assert.equal(p.ultS, 'rail', '번호가 없으면 첫 칸부터'); run(g, 8);
for (let i = 0; i < 15; i++) g.charge(p, 10); assert.equal(p.uc.cannon, 100); assert.equal(p.uc.mg, 0, '쓴 칸은 나중에 찬다');
});
test('아이템 4칸: 얻은 순서로 차고, 고른 칸끼리 바뀌며, 다 쓴 칸은 칸에 없던 아이템이 잇는다', () => {
  const [g, p] = mk(); assert.deepEqual(p.its, ['safe', 'mine', null, null]); g.addItem(p, 'lava'); g.addItem(p, 'turret', 2); g.addItem(p, 'repair'); assert.deepEqual(p.its, ['safe', 'mine', 'lava', 'turret']); assert.equal(p.items.repair, 1); assert.ok(g.cmd(0, { c: 'skill', s: 'item', i: 0, k: 'repair' })); assert.ok(g.cmd(0, { c: 'skill', s: 'item', i: 1, k: 'turret' })); assert.deepEqual(p.its, ['repair', 'turret', 'lava', 'mine']); for (const m of [{ i: 4, k: 'mine' }, { i: 0, k: 'x' }, { i: 'a', k: 'mine' }]) assert.equal(g.cmd(0, { c: 'skill', s: 'item', ...m }), false);
  g.cmd(0, { c: 'item', k: 'lava' }); assert.equal(p.items.lava, undefined); assert.equal(p.its[2], 'safe', '칸에 없던 아이템이 잇는다'); p.items = {}; p.its = ['mine', null, null, null]; g.addItem(p, 'bundle'); assert.deepEqual(p.its, ['mine', 'bundle', null, null], '빈 칸부터 쓴다'); p.its = ['mine', 'lava', 'safe', 'turret']; g.addItem(p, 'repair'); assert.equal(p.its[0], 'repair', '빈 칸이 없으면 다 쓴 칸을 쓴다'); for (const k of ITEM_KEYS) g.addItem(p, k); assert.equal(new Set(p.its).size, 4);
});
test('벽은 한 종류이고 레벨이 오를수록 더 좋은 벽이 된다', () => {
  assert.deepEqual(PART_KEYS.filter(isWall), ['wall']); let hp = 0; for (let lv = 1; lv <= RULES.gunLv; lv++) { const h = partHp('wall', lv); assert.ok(h > hp); hp = h; assert.ok(partName('wall', lv).startsWith(WALLS[wallTier(lv)].name)); assert.equal(wallTier(lv), WALLS.filter((w) => lv >= w.at).length - 1); } assert.equal(wallTier(1), 0); assert.equal(new Set(WALLS.map((w) => w.name)).size, WALLS.length); for (let i = 1; i < WALLS.length; i++) for (const a of ['spike', 'regrow', 'boom']) if (WALLS[i - 1][a]) assert.ok(WALLS[i][a], '얻은 능력은 남는다'); assert.ok(matXp('wall', 5) > matXp('wall', 1));
  const bite = (lv) => { const [g, p] = mk(), w = put(g, p, 'wall', 2, 0, { lv }), m = g.addMob('orc', 3, 0, 0); m.hp = m.mhp = 1e6; g.R = () => 0; g.hitCar(p, ...g.world(p, 2, 0), 5, null, { m }); return [1e6 - m.hp, w]; }; assert.equal(bite(9)[0], 0); assert.ok(bite(10)[0] > 0, '10레벨부터 반격');
  for (const [lv, grow] of [[12, false], [13, true]]) { const [g, p] = mk(), w = put(g, p, 'wall', 2, 0, { lv }); w.hp = w.mhp / 2; const h = w.hp; run(g, 1, () => { p.hurtT = g.time; }); assert.equal(w.hp > h + 1, grow, `${lv}`); }
});
test('벽 이음새: 대각선끼리도 이어지고, 사이 칸에 다른 부품이 있으면 모서리까지만 뻗는다', async () => {
  const has = (...L) => (x, z) => L.includes(`${x},${z}`), out = () => false; assert.equal(wallMask(has('1,1'), out, 0, 0), '1'); assert.equal(wallMask(has('-1,1', '1,-1'), out, 0, 0), '23'); assert.equal(wallMask(has('1,1', '1,0'), out, 0, 0), 'rl', '곧게 이어진 쪽은 대각선을 긋지 않는다'); assert.equal(wallMask(has('1,0', '-1,-1'), out, 0, 0), 'r4'); assert.equal(wallMask(has('1,1'), out, 0, 0, has('1,0')), '5'); assert.equal(wallMask(has(), out, 0, 0), 'rl');
  const { geo } = await import('../public/js/models.js'), box = (m, lv) => { const P = geo('wall', 'base', lv, 0, m).attributes.position.array; let a = 0; for (let i = 0; i < P.length; i += 3) a = Math.max(a, Math.abs(P[i]), Math.abs(P[i + 2])); return a; }, far = (m) => { const P = geo('wall', 'base', 1, 0, m).attributes.position.array; let a = 0; for (let i = 0; i < P.length; i += 3) a = Math.max(a, (P[i] + P[i + 2]) * Math.SQRT1_2); return a; };
  for (const w of WALLS) for (const m of ['rlfb', '5678', 'rl5']) assert.ok(box(m, w.at) <= 0.5 + 1e-3, `${w.name} ${m} ${box(m, w.at)}`); assert.ok(far('1') >= Math.SQRT1_2, '대각선 보는 모서리까지 닿는다'); assert.ok(far('5') >= Math.SQRT1_2 - 1e-3);
});
test('AI 는 정비에서 돈으로 고친다', () => {
  const g = new Game(Array.from({ length: 6 }, (_, i) => ({ name: `B${i}`, bot: true })), { seed: 3, hull: 'ship' }); let n = 0; const f = g.fix.bind(g); g.fix = (p, q) => { const a = g.wreck(p), r = f(p, q); if (r === true && g.wreck(p) < a) n++; return r; }; run(g, 150); assert.ok(n > 0); assert.ok(g.players.every((p) => p.gold >= 0)); assert.ok(DIFF.normal);
});
test('사거리 층: 무기가 겹칠수록 안쪽에 진한 층이 생기고, 하나뿐이면 바깥선만 있다', async () => {
  const { heat, NA, gunDps } = await import('../public/js/reach.js'), M = (...L) => new Map(L.map((q, i) => [i, { y: 1, lv: 1, mx: '', dir: 0, ...q }])), a = { k: 'mg', x: 0, z: 0 }, b = { k: 'cannon', x: 1, z: 0 }; assert.equal(heat(M(a), 1, 1).length, 1); const L = heat(M(a, b), 1, 1); assert.ok(L.length > 1);
  for (let j = 1; j < L.length; j++) for (let i = 0; i < NA; i++) assert.ok(L[j][i] <= L[j - 1][i] + 1e-4, '안쪽 층은 바깥 층을 넘지 않는다'); assert.ok(gunDps('mg', 5) > gunDps('mg', 1));
});
test('방향패드: 끝까지 밀면 돌진이 켜지고, 안쪽으로 돌아오거나 놓으면 꺼진다', async () => {
  const { Touch, STICK } = await import('../public/js/touch.js'), L = [], el = { style: {}, classList: { toggle() {} }, firstElementChild: { style: {} } }, t = new Touch({ view: { yaw: 0 }, el, opt: () => ({}), zoom() {}, dash: (on) => L.push(on) }); t.size = () => [820, 380]; const [x, y] = t.pad(), e = (dx, type = 'pointermove') => ({ pointerId: 1, clientX: x + dx, clientY: y, type, timeStamp: 1 });
  t.down(e(10, 'pointerdown')); t.move(e(STICK.dash[0] - 4)); assert.deepEqual(L, []); t.move(e(STICK.dash[0] + 2)); assert.deepEqual(L, [true]); t.move(e(STICK.dash[1] + 4)); assert.deepEqual(L, [true], '경계에서 깜박이지 않는다'); t.move(e(STICK.dash[1] - 4)); assert.deepEqual(L, [true, false]); t.move(e(120)); t.up(e(120, 'pointerup')); assert.deepEqual(L, [true, false, true, false]); assert.equal(t.mx, 0);
});
