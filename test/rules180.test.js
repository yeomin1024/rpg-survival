// VERSION: v18.0.0 — 2027-01-02 — 스킬 쿨타임, 최근 아이템, 갑판과 쓸 수 있는 칸, 무기 자리에서 잰 사거리, 얻은 것 알림
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { docked } from './dock.js';
import { key, cellsOf, deckOf, deckN, locked, hullLines, gunArc, arcAt, farOf, whyNot, autoSpot, NA, NO_REACH, SHIP_CELLS } from '../public/shared/build.js';
import { PARTS, WEAPONS, RULES, bodyGain, rangeAt, sizeAt, reachCap, midOf, isGun, wd } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');
const mk = (n = 1, o = {}) => { const g = new Game(Array.from({ length: n }, (_, i) => ({ name: `P${i}`, cls: 'archer' })), { seed: 7, hull: 'ship', ...o }); g.mobs = []; g.objs = []; g.spawn = g.fillMap = () => {}; g.players.forEach((p, i) => { p.x = i * 70; p.z = p.a = 0; for (const [h, q] of p.parts) if (!['core', 'lift'].includes(PARTS[q.k].type)) p.parts.delete(h); p.inv = {}; p.auto = false; g.recalc(p); p.lost = 0; }); return [g, ...g.players]; };
const run = (g, s) => { for (let i = 0; i < s * 30; i++) { g.step(); g.flushEvents(); } };
const put = (g, p, k, x, z, o = {}) => { const q = { x, y: 1, z, k, lv: 1, mx: '', hp: 1, ...o }; p.parts.set(key(x, 1, z), q); g.recalc(p); q.hp = q.mhp; return q; };
const grown = (lv) => { const [g, p] = mk(); for (let i = 1; i < lv; i++) g.levelUp(p, 'test'); g.recalc(p); return [g, p]; };

test('스킬: 달자마자 쓸 수 있고, 쓰면 스킬마다 쿨타임이 돌며, 떼었다 달아도 줄지 않는다', () => {
  const [g, p] = mk(); p.n = RULES.ultLv[1] - 1; p.god = true; put(g, p, 'cannon', 0, 2); assert.deepEqual(g.snapshot(0).my.ult, [0, 0, 0, 0]); assert.ok(g.cmd(0, { c: 'ult', i: 0 }), '바로 쓴다');
  run(g, RULES.ultTime + 0.2); assert.equal(g.cmd(0, { c: 'ult', i: 0 }), false); const s = g.snapshot(0).my, cd = RULES.ultCd; assert.ok(s.ult[0] > cd - 5 && s.ult[0] < cd - 2, `${s.ult[0]}`); assert.equal(s.uw, cd);
  put(g, p, 'mg', 1, 2); const i = p.us.findIndex((u) => u.k === 'mg'); assert.ok(g.snapshot(0).my.ult[i] <= RULES.ultGap, '새로 단 스킬은 이어 쓰는 간격만 기다린다'); run(g, RULES.ultGap); assert.equal(g.coolOf(p, i), 0); assert.ok(g.cmd(0, { c: 'ult', i })); assert.equal(p.ultS, 'mg');
  const q = p.parts.get('0,1,2'); p.parts.delete('0,1,2'); g.recalc(p); p.parts.set('0,1,2', q); g.recalc(p); assert.ok(g.coolOf(p, p.us.findIndex((u) => u.k === 'cannon')) > 30, '떼었다 달아도 그대로'); run(g, cd); assert.equal(g.coolOf(p, 0), 0); put(g, p, 'battery', -1, 2); assert.ok(g.ultCd(p) < cd, '축전지는 쿨타임을 줄인다');
});

test('아이템: 마지막으로 쓴 것을 기억하고, 칸 배정 명령은 없다', () => {
  const [g, p] = mk(); assert.equal('its' in p, false); g.addItem(p, 'lava', 2); assert.ok(g.cmd(0, { c: 'item', k: 'lava' })); assert.equal(p.itm, 'lava'); assert.equal(p.items.lava, 1); assert.equal(g.snapshot(0, true).me.itm, 'lava'); assert.equal(g.cmd(0, { c: 'item', k: 'turret' }), false); assert.equal(p.itm, 'lava'); assert.equal(g.cmd(0, { c: 'skill', s: 'item', i: 0, k: 'lava' }), false);
});

test('갑판: 먼저 사방으로 넓어지고, 쓸 수 있는 칸은 조금씩 늘며, 다 차면 다시 넓어진다', () => {
  let n = RULES.baseBody, was = deckN(n), grew = 0; assert.equal(was, n, '시작은 모두 쓴다');
  for (let lv = 2; lv <= 60 && n < RULES.maxBody; lv++) {
    const full = n === was; n = Math.min(RULES.maxBody, n + bodyGain(lv - 1)); const d = deckN(n); assert.ok(d >= n && d >= was);
    if (d > was) { grew++; const b = (m) => { const L = SHIP_CELLS.slice(0, m); return [Math.max(...L.map((c) => c[0])), -Math.min(...L.map((c) => c[1])), Math.max(...L.map((c) => c[1]))]; }, A = b(was), B = b(d); assert.ok(B.every((v, i) => v > A[i]), `${was} → ${d}: 좌우와 앞뒤가 모두 넓어진다`); } else assert.ok(!full, '다 찼으면 넓어진다'); was = d;
  }
  assert.ok(grew >= 4); const [g, p] = grown(2), L = cellsOf(p.parts), D = deckOf(p.parts); assert.ok(D.length > L.length); const [x, z] = D.at(-1); assert.ok(locked(p.parts, x, z) && !locked(p.parts, 0, 0)); assert.match(whyNot(p.parts, 'wall', x, 1, z), /열리지 않은/); docked(g); g.stockUp(p, 'wall', 1, 1); assert.equal(g.cmd(0, { c: 'place', k: 'wall', lv: 1, x, y: 1, z }), false); assert.ok(hullLines(L.length, 2).B >= Math.max(...D.map((c) => c[0])) + 0.5, '선체는 잠긴 칸도 품는다');
});

test('사거리: 가운데는 무기이고, 배를 넘지 못하는 쪽은 0 이며 쏘지 못한다', () => {
  for (const lv of [1, 8, 15]) { const [, p] = grown(lv), far = farOf(p.parts, lv, rangeAt(lv - 1)); for (const k of WEAPONS) for (const [x, z] of [[0, 2], [-2, 0], [2, 1]]) { const r = gunArc(k, 90, x, z, far); for (let i = 0; i < NA; i++) if (r[i]) { const a = (i / NA) * 6.283185, X = x + (Math.sin(a) * r[i]) / far.sz, Z = z + (Math.cos(a) * r[i]) / far.sz; let c = false; const P = far.poly; for (let m = 0, n = P.length - 1; m < P.length; n = m++) if (P[m][1] > Z !== P[n][1] > Z && X < ((P[n][0] - P[m][0]) * (Z - P[m][1])) / (P[n][1] - P[m][1]) + P[m][0]) c = !c; assert.ok(!c, `${k} ${lv} 끝점은 배 밖`); } } }
  const [g, p] = grown(15), q = put(g, p, 'rail', 2, 0, { f: 90 }); assert.ok(arcAt(q.arc, Math.PI / 2) > 0, '바깥쪽은 쏜다'); assert.equal(arcAt(q.arc, 0), 0, '앞쪽은 배에 막힌다'); assert.equal(g.gunReach(p, q, p.a), 0); assert.ok(Math.abs(q.far - reachCap(PARTS.rail.range * p.st.range)) < 1e-3);
});

test('사거리가 어느 쪽으로도 배를 넘지 못하는 자리에는 달 수도, 옮길 수도, 돌릴 수도 없다', () => {
  const [g, p] = grown(8); docked(g); p.st.range = 0.1; p.parts.far = farOf(p.parts, 8, 0.25); const edge = cellsOf(p.parts).filter(([x, z]) => !whyNot(p.parts, 'mg', x, 1, z)), free = cellsOf(p.parts).filter(([x, z]) => !whyNot(p.parts, 'wall', x, 1, z)), shut = free.filter(([x, z]) => whyNot(p.parts, 'mg', x, 1, z) === NO_REACH);
  assert.ok(edge.length && shut.length, `${edge.length} / ${shut.length}`); g.stockUp(p, 'mg', 1, 2); const go = (c, o) => g.cmd(0, { c, k: 'mg', lv: 1, y: 1, x: o[0], z: o[1] }); g.events = []; assert.equal(go('place', shut[0]), false); assert.ok(g.events.some((e) => e.m?.includes('사거리'))); const s = autoSpot(p.parts, 'mg'); assert.ok(!s || !whyNot(p.parts, 'mg', ...s), '저절로 찾은 자리도 규칙을 따른다');
  const [h, u] = grown(15); docked(h); put(h, u, 'rail', 2, 0, { f: 90 }); let bad = 0; for (let a = 0; a < 360; a += 30) if (h.cmd(0, { c: 'turn', x: 2, y: 1, z: 0, a }) === false) bad++; else assert.ok(u.guns.every((q) => q.far > 0)); assert.ok(bad < 12);
});

test('어느 레벨에서나 모든 무기를 달 자리가 있고, 저절로 단 무기는 쏠 수 있다', () => {
  for (const lv of [1, 2, 5, 8, 12, 15, 20, 30]) { const [g, p] = grown(lv); for (const k of WEAPONS) for (const l of [1, 10]) { const s = autoSpot(p.parts, k, l); assert.ok(s, `Lv.${lv} ${k} ${l}`); const q = { x: s[0], y: 1, z: s[2], k, lv: l, mx: '', hp: 1 }; p.parts.set(key(...s), q); g.recalc(p); assert.ok(q.far > 0); p.parts.delete(key(...s)); g.recalc(p); } }
});

test('재료로 기지를 올리는 명령은 없고, 얻은 물건은 화면에 알린다', () => {
  const [g, p] = mk(); docked(g); p.inv = { 'mg:1:s': 2 }; const s = [p.n, p.xp]; assert.equal(g.cmd(0, { c: 'feed', b: { k: 'mg', lv: 1 } }), false); assert.deepEqual([p.n, p.xp, p.inv['mg:1:s']], [...s, 2]); assert.equal(RULES.shipMat, undefined); g.undock(p);
  g.events = []; g.drop({ t: 'part', k: 'cannon', lv: 4, mx: 'pp' }, p.x, p.z); g.drop({ t: 'item', k: 'mine' }, p.x, p.z); for (let i = 0; i < 40; i++) g.step(); const L = g.events.filter((e) => e.e === 'get' && e.L).flatMap((e) => e.L); assert.deepEqual(L.map((q) => q.k).sort(), ['cannon', 'mine']); assert.equal(L.find((q) => q.k === 'cannon').lv, 4);
});
