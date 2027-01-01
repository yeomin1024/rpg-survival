// VERSION: v12.0.0 — 2027-01-01 — 무게 대신 칸 수, 정비 중 명령, 벽 레벨
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { docked } from './dock.js';
import { key, whyNot, autoSpot, partAt, cellsOf, coreOf, inBody, wallMask } from '../public/shared/build.js';
import { PARTS, WEAPONS, UTILS, RULES, CLASS_KEYS, EL, footOf, maxLvOf, bodyGain, needXp, FORMS } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');
const mk = (n = 1, o = {}) => { const g = new Game(Array.from({ length: n }, (_, i) => ({ name: `P${i}` })), { seed: 7, hull: 'ship', ...o }); g.mobs = []; g.objs = []; g.spawn = g.fillMap = () => {}; docked(g); return [g, g.players[0]]; };
// 모든 부품이 본체 안에 있고 한 칸을 둘이 쓰지 않는다
const clean = (p, say = '') => { const S = new Set(); for (const q of p.parts.values()) { const lift = PARTS[q.k].type === 'lift'; assert.equal(q.y, lift ? -1 : 1, `${say} ${q.k}`); for (const [i, j] of footOf(q)) { const h = key(q.x + i, q.y, q.z + j); assert.ok(!S.has(h), `${say} 겹침 ${q.k} ${h}`); assert.ok(inBody(p.parts, q.x + i, 0, q.z + j), `${say} 밖 ${q.k} ${h}`); S.add(h); } } };
const total = (p) => p.parts.size + Object.values(p.inv).reduce((a, b) => a + b, 0);

test('시작: 고르지 않아도 직업과 서로 다른 무기 3개가 무작위로 정해지고, 같은 시드는 같은 결과', () => {
  const seen = new Set(), cls = new Set(); for (const hull of ['land', 'ship']) for (let seed = 1; seed <= 12; seed++) { const g = new Game(Array.from({ length: 20 }, (_, i) => ({ name: `P${i}`, bot: i > 0 })), { seed, hull }); for (const p of g.players) { const G = [...p.parts.values()].filter((q) => PARTS[q.k].type === 'weapon').map((q) => q.k); assert.equal(G.length, RULES.startGuns); assert.equal(new Set(G).size, RULES.startGuns); G.forEach((k) => seen.add(k)); cls.add(p.cls); clean(p, `시드 ${seed}`); } }
  assert.equal(seen.size, WEAPONS.length); assert.equal(cls.size, CLASS_KEYS.length); const f = () => mk(6)[0].players.map((p) => [p.cls, [...p.parts.values()].map((q) => q.k)]); assert.deepEqual(f(), f());
});

test('무작위로 놓고 옮기고 떼고 강화해도 부품끼리 칸이 겹치지 않고, 부품이 사라지지 않는다', () => {
  for (const hull of ['land', 'ship']) for (let seed = 1; seed <= 3; seed++) {
    const [g, p] = mk(1, { seed, hull }); p.gold = 1e7; const K = [...WEAPONS, ...UTILS, 'iron', 'stone', 'boom'], r = (n) => Math.floor(g.R() * n); for (let i = 1; i < 9; i++) g.growBody(p, bodyGain(i));
    for (let i = 0; i < 400; i++) {
      const L = [...p.parts.values()], C = cellsOf(p.parts), c = C[r(C.length)], q = L[r(L.length)], k = K[r(K.length)], lv = PARTS[k].type !== 'util' ? 1 + r(12) : 1, n0 = total(p); let d = 0;
      switch (r(5)) { case 0: g.stockUp(p, k, lv, 1); g.cmd(0, { c: 'place', k, lv, x: c[0], y: 1, z: c[1] }); d = 1; break; case 1: case 2: g.cmd(0, { c: 'move', x: q.x, y: q.y, z: q.z, tx: c[0], tz: c[1] }); break; case 3: g.cmd(0, { c: 'remove', x: q.x, y: q.y, z: q.z }); break; default: { const a = L.find((o) => PARTS[o.k].type === 'weapon' && o.lv < 20); if (a) g.cmd(0, { c: 'feed', a: { x: a.x, y: a.y, z: a.z }, b: { gold: 900 } }); } }
      clean(p, `${hull} ${seed}/${i}`); assert.equal(total(p), n0 + d, `${i}`); assert.ok(coreOf(p.parts));
    }
    g.arrange(p); clean(p, '자동 배치'); assert.deepEqual([coreOf(p.parts).x, coreOf(p.parts).z], [0, -1]);
  }
});

test('선원실은 4칸(2×2)이고 체력을 지키며 옮겨진다. 막혔거나 갑판 밖이면 그대로다', () => {
  const [g, p] = mk(), c = coreOf(p.parts); assert.equal(footOf(c).length, 4); for (const [i, j] of footOf(c)) { assert.equal(partAt(p.parts, c.x + i, 1, c.z + j), c); assert.ok(whyNot(p.parts, 'mg', c.x + i, 1, c.z + j)); }
  for (const [h, q] of p.parts) if (q.y === 1 && q !== c) p.parts.delete(h); g.recalc(p); c.hp = c.mhp * 0.4; const hp = c.hp, from = { x: 1, y: 1, z: 0 };                // 어느 칸을 짚어도 된다
  assert.ok(g.cmd(0, { c: 'move', ...from, tx: 0, tz: 1 }) === true || c.z === 1); assert.equal(c.z, 1); assert.equal(c.hp, hp); assert.equal(p.parts.get('0,1,1'), c); assert.ok(!p.parts.has('0,1,-1')); assert.equal(g.cmd(0, { c: 'move', x: 0, y: 1, z: 1, tx: 2, tz: 0 }), false); assert.equal(c.x, 0);
  for (const m of [{ tx: 'a' }, { x: 9, y: 9, z: 9, tx: 0, tz: 0 }, { x: 0, y: -1, z: 1 }]) assert.equal(g.cmd(0, { c: 'move', ...m }), false);
});

test('10레벨이 되어 커질 때 막고 있는 부품을 다른 칸이나 보관함으로 옮긴다', () => {
  const [g, p] = mk(); p.auto = false; p.gold = 1e4; g.growBody(p, 11); const s = [...p.parts.values()].find((q) => PARTS[q.k].type === 'weapon'); s.lv = 9; s.xp = 0; g.recalc(p);
  p.inv = { 'frame:1': 99 }; for (const [x, z] of cellsOf(p.parts)) if (!partAt(p.parts, x, 1, z)) g.cmd(0, { c: 'place', k: 'frame', lv: 1, x, y: 1, z }); assert.ok(cellsOf(p.parts).every(([x, z]) => partAt(p.parts, x, 1, z)), '빈칸 없음'); p.inv = {}; const n = total(p);
  assert.ok(g.cmd(0, { c: 'feed', a: { x: s.x, y: s.y, z: s.z }, b: { gold: Math.ceil(needXp(s.k, 9) / RULES.goldXp) } })); assert.equal(s.lv, 10); assert.equal(footOf(s).length, 4); clean(p); assert.equal(total(p), n, '부품은 그대로');
});

test('부스터는 어떤 길로도 2레벨이 되지 않는다', () => {
  assert.equal(maxLvOf('booster'), 1); for (const k of UTILS) if (k !== 'booster') assert.equal(maxLvOf(k), RULES.maxLv, k); assert.equal(maxLvOf('iron'), RULES.gunLv); const [g, p] = mk(1, { sandbox: true }); p.auto = false; p.inv = { 'booster:1': 3 }; const b = { k: 'booster', lv: 1, mx: '' };
  assert.equal(g.cmd(0, { c: 'feed', a: b, b }), false); assert.equal(g.cmd(0, { c: 'feed', a: b, b: { gold: 50 } }), false); assert.deepEqual(p.inv, { 'booster:1': 3 }); p.pt.luck = 15; for (let i = 0; i < 6000; i++) { const q = g.rollPart(p, i % 2 ? 'util' : undefined, i % 3); assert.ok(q.lv <= maxLvOf(q.k), `${q.k} ${q.lv}`); }
  g.cmd(0, { c: 'test', a: 'part', k: 'booster', lv: 5 }); assert.ok(!Object.keys(p.inv).some((h) => h.startsWith('booster') && h !== 'booster:1')); assert.equal(g.cmd(0, { c: 'place', k: 'booster', lv: 2, x: 0, y: 1, z: 2 }), false);
});

test('벽: 자동 장착은 가장자리에 두르고, 이웃한 벽끼리 이어지는 모양을 고른다', () => {
  const [g, p] = mk(); for (let i = 0; i < 4; i++) { const s = autoSpot(p.parts, 'iron'); assert.ok(s); assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !inBody(p.parts, s[0] + a, 0, s[2] + b))); g.stockUp(p, 'iron', 1, 1); assert.notEqual(g.cmd(0, { c: 'place', k: 'iron', lv: 1, x: s[0], y: s[1], z: s[2] }), false); }
  const has = (L) => (x, z) => L.includes(`${x},${z}`), out = (x) => Math.abs(x) > 2; assert.equal(wallMask(has(['1,0', '0,1']), out, 0, 0), 'rf'); assert.equal(wallMask(has(['1,0']), out, 0, 0), 'rl'); assert.equal(wallMask(has([]), out, 2, 0), 'fb');
});

test('모델: 무기는 모든 레벨과 변형에서, 나머지 부품은 돌아가는 부분까지 차지한 칸 안에 들어간다', async () => {
  const { armGeo, ARMS } = await import('../public/js/arms.js'), M = await import('../public/js/models.js'), { applyModels } = await import('../public/sea/models3d.js');
  const size = (geo, turn) => { const P = geo.attributes.position.array; let m = 0; for (let i = 0; i < P.length; i += 3) m = Math.max(m, turn ? Math.hypot(P[i], P[i + 2]) : Math.max(Math.abs(P[i]), Math.abs(P[i + 2]))); return m; };
  for (const k of WEAPONS) for (const lv of [1, 6, 9, 10, 15, 20]) for (const e of lv < 2 ? [''] : lv < 10 ? Object.keys(EL) : ['', ...Object.keys(FORMS)]) for (const slot of ['base', 'top', 'spin']) if (ARMS[k][slot]) { const s = size(armGeo(k, slot, lv, [...e].map((c) => c.repeat(5)).join('')), slot !== 'base'); assert.ok(s <= (lv >= RULES.wideLv ? 1 : 0.5) + 1e-3, `${k} ${lv}${e} ${slot} ${s.toFixed(3)}`); }
  for (const sea of [0, 1]) { if (sea) applyModels(); for (const k of Object.keys(PARTS)) { if (WEAPONS.includes(k) || PARTS[k].type === 'lift') continue; for (const slot of ['base', 'top', 'spin']) { if (!M.hasSlot(k, slot)) continue; const P = M.geo(k, slot, 1).attributes.position.array, core = k === 'core'; for (let i = 0; i < P.length; i += 3) { assert.ok(Math.abs(P[i]) <= (core ? 1 : 0.5) + 1e-3 && Math.abs(P[i + 2]) <= (core ? 1 : 0.5) + 1e-3, `${k} ${slot} ${P[i]} ${P[i + 2]}`); if (slot !== 'base') assert.ok(Math.hypot(P[i], P[i + 2]) <= 0.5 + 1e-3, `${k} ${slot} 회전`); } } } }
});
