// VERSION: v15.0.0 — 2027-01-01 — 여러 부품이 함께 맞아도 가장 가까운 부품이 가장 많이 맞는지 확인
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { key, autoSpot, whyNot } from '../public/shared/build.js';
import { PARTS, WEAPONS, RULES, levelFx, ultOpen, shipStage, SHIP_AT, baseXp, matXp, itemXp, partHp, footOf, midOf } from '../public/shared/data.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');
const mk = (n = 1, o = {}) => { const g = new Game(Array.from({ length: n }, (_, i) => ({ name: `P${i}`, cls: 'archer' })), { seed: 7, hull: 'ship', ...o }); g.mobs = []; g.objs = []; g.spawn = g.fillMap = () => {}; g.players.forEach((p, i) => { p.x = i * 70; p.z = p.a = 0; for (const [h, q] of p.parts) if (!['core', 'lift'].includes(PARTS[q.k].type)) p.parts.delete(h); p.inv = {}; p.auto = false; g.recalc(p); p.lost = 0; }); return [g, ...g.players]; };
const run = (g, s, f) => { for (let i = 0; i < s * 30; i++) { f?.(); g.step(); g.flushEvents(); } };
const put = (g, p, k, x, z, o = {}) => { const q = { x, y: 1, z, k, lv: 1, mx: '', xp: 0, hp: 1, ...o }; p.parts.set(key(x, 1, z), q); g.recalc(p); q.hp = q.mhp; return q; };

test('스킬 칸은 정해진 기지 레벨에 하나씩 차례로 열리고, 잠긴 칸은 채우거나 쓰지 못한다', () => {
  assert.equal(RULES.ultLv.length, RULES.ultSlots); for (let i = 1; i < 4; i++) assert.ok(RULES.ultLv[i] > RULES.ultLv[i - 1]);
  const [g, p] = mk(); p.gold = 1e9; g.growBody(p, 20); ['mg', 'cannon', 'rail', 'tesla', 'laser'].forEach((k, i) => put(g, p, k, i - 2, 2)); g.time = 50;
  for (let lv = 1; lv <= 14; lv++) {
    const n = RULES.ultLv.filter((v) => v <= lv).length; assert.equal(ultOpen(lv), n); assert.equal(p.us.filter(Boolean).length, n, `Lv.${lv}`); assert.ok(p.us.every((u, i) => !!u === i < n), '앞 칸부터');
    if (n < 4) { g.events = []; assert.equal(g.cmd(0, { c: 'skill', s: 'ult', i: n, k: 'mg' }), false); assert.ok(g.events.some((e) => e.e === 'msg' && e.m.includes(`Lv.${RULES.ultLv[n]}`))); }
    if (!n) { g.charge(p, 500); assert.equal(g.ready(p), -1); assert.deepEqual(g.snapshot(0).my.ult, [0, 0, 0, 0]); }
    g.events = []; assert.ok(g.cmd(0, { c: 'level' })); const up = g.events.find((e) => e.e === 'lvup'); assert.equal(up.slot, RULES.ultLv.includes(lv + 1) ? RULES.ultLv.indexOf(lv + 1) + 1 : 0);
  }
});
test('기지 레벨 효과: 모습이 커지는 레벨마다 전체 보호막이 늘고, 피해와 체력은 레벨마다 오른다', () => {
  const [g, p] = mk(); p.gold = 1e9; const q = put(g, p, 'cannon', 0, 2); for (let lv = 2; lv <= 18; lv++) { const b = { ...p.st }, h = q.mhp; g.cmd(0, { c: 'level' }); assert.ok(Math.abs(p.st.dmg - b.dmg - RULES.lvlDmg) < 1e-9); assert.ok(q.mhp > h && Math.abs(q.mhp - q.hp) < 1e-6, '다치지 않은 부품은 가득 찬 채로 오른다'); assert.equal(p.st.shield - b.shield, SHIP_AT.includes(lv) ? RULES.lvlDome : 0); assert.equal(p.shield, p.st.shield, '늘어난 만큼 바로 찬다'); assert.equal(levelFx(lv).stage, shipStage(lv)); }
});
test('모든 무기는 자기 자신에게 가장 가까운 상대 부품부터 맞힌다', () => {
  for (const k of WEAPONS) for (const side of [0, Math.PI / 2, Math.PI]) {
    const [g, p, q] = mk(2); g.growBody(q, 30); for (const o of [p, q]) o.god = false; const gun = put(g, p, k, 0, 1, { lv: 9, mx: PARTS[k].el }); for (const [x, z] of [[0, 3], [0, -4], [2, 0], [-2, 0], [1, 1], [-1, -2]]) put(g, q, 'wall', x, z, { lv: 6 });
    p.x = p.z = p.a = 0; gun.f = 0; g.recalc(p); p.st.crit = 0; q.a = side; q.x = 0; q.z = (k === 'mortar' ? 9 : 4) + p.br + q.br * 0.6; const [gx, gz] = g.world(p, ...midOf(gun));
    const want = [...q.parts.values()].filter((o) => o.y === 1).map((o) => { const [x, z] = g.local(q, gx, gz), [mx, mz] = midOf(o), h = 0.5 * footOf(o).length ** 0.5; return [Math.hypot(Math.max(0, Math.abs(mx - x) - h), Math.max(0, Math.abs(mz - z) - h)), o]; }).sort((a, b) => a[0] - b[0]), near = want.filter((w) => w[0] < want[0][0] + 1e-6).map((w) => w[1]); assert.ok(near.includes(g.closest(q, gx, gz)), k);
    const pos = [q.x, q.z], f = { ...p.inp }; let hit = null; for (let i = 0; i < 240 && !hit; i++) { p.focus = q; [q.x, q.z] = pos; p.x = p.z = p.vx = p.vz = q.vx = q.vz = 0; p.a = 0; q.a = side; p.inp = f; q.guns = []; g.step(); g.flushEvents(); hit = [...q.parts.values()].filter((o) => o.hp < o.mhp - 1e-6).sort((a, b) => b.mhp - b.hp - a.mhp + a.hp)[0]; } assert.ok(hit, `${k} 맞힘`); assert.ok(near.includes(hit), `${k} ${side.toFixed(1)}: ${hit.k} ${hit.x},${hit.z} / ${near.map((o) => `${o.x},${o.z}`)}`);
  }
});
test('벽은 안쪽 부품을 지킨다: 앞을 막은 벽이 다 부서지기 전에는 뒤의 무기가 다치지 않는다', () => {
  assert.ok(partHp('wall', 1) > Math.max(...WEAPONS.map((k) => partHp(k, 1))) * 2, '벽은 같은 레벨의 무기보다 두 배 넘게 단단하다');
  const [g, p, q] = mk(2), gun = put(g, q, 'cannon', 0, 1), wall = put(g, q, 'wall', 0, 2); q.x = 0; q.z = 20; q.a = Math.PI; let n = 0; while (q.parts.has('0,1,2') && n++ < 500) { assert.equal(gun.hp, gun.mhp); g.hitCar(q, 0, q.z, 40, p, { gx: 0, gz: 0 }); } assert.ok(wall.hp <= 0 && n > 10); g.hitCar(q, 0, q.z, 40, p, { gx: 0, gz: 0 }); assert.ok(gun.hp < gun.mhp, '벽이 없어지면 무기가 맞는다');
  const [h, a] = mk(1), b = put(h, a, 'mg', 0, 0), w = put(h, a, 'wall', 0, 2); a.x = a.z = a.a = 0; h.lob({ x: 0, z: 12, k: 'skeleton' }, a.x, a.z, 1.3, 10, 16); run(h, 1.5); assert.ok(w.hp < w.mhp && b.hp === b.mhp, '포물선으로 날아온 것도 바깥 벽이 막는다');
});
test('자동 배치: 자리가 넉넉하면 부품을 한 칸씩 띄우고, 모자라면 붙여 놓는다', () => {
  const [g, p] = mk(); p.auto = true; g.growBody(p, 20); const L = ['cannon', 'mg', 'rail', 'engine'], touch = (a, b) => footOf(a).some(([i, j]) => footOf(b).some(([u, w]) => Math.abs(a.x + i - b.x - u) + Math.abs(a.z + j - b.z - w) === 1)); for (const k of L) assert.ok(g.mount(p, k, 1)); const P = [...p.parts.values()].filter((q) => q.y === 1); for (const a of P) for (const b of P) if (a !== b) assert.ok(!touch(a, b), `${a.k} ${b.k}`);
  let n = 0; while (n < 200 && g.mount(p, 'mg', 1)) n++; assert.ok(n > 20); assert.equal(autoSpot(p.parts, 'mg', 1), null, '꽉 찰 때까지 놓인다'); assert.ok(whyNot(p.parts, 'mg', 0, 1, 0));
  const [h, q] = mk(); q.auto = true; h.mount(q, 'mg', 1); const gun = q.guns[0]; h.mount(q, 'crew', 1); const c = [...q.parts.values()].find((o) => o.k === 'crew'); assert.ok(Math.max(Math.abs(c.x - gun.x), Math.abs(c.z - gun.z)) <= 1, '포수석은 무기 옆에');
});
test('부품과 아이템을 선원실에 넣으면 기지 경험치가 된다', () => {
  const [g, p] = mk(), c = g.core(p), a = { x: c.x, y: 1, z: c.z }, feed = (b, all) => g.cmd(0, { c: 'feed', a, b, all }); p.inv = { 'mg:1:s': 3, 'wall:1': 4, 'rail:9:p': 1 }; p.items = { mine: 1 }; assert.equal(feed({ k: 'mg', lv: 1 }), false, '정비 밖'); g.cmd(0, { c: 'build', on: true });
  assert.ok(feed({ k: 'mg', lv: 1 })); assert.equal(p.xp, Math.round(matXp('mg', 1) * RULES.shipMat)); assert.equal(p.inv['mg:1:s'], 2); const x = p.xp; assert.ok(feed({ item: 'mine' })); assert.equal(p.xp, x + Math.round(itemXp('mine') * RULES.shipMat)); assert.ok(!p.items.mine); assert.ok(feed({ k: 'wall', lv: 1 }, true)); assert.ok(!p.inv['wall:1']);
  const n = p.n; assert.ok(feed({ k: 'rail', lv: 9, mx: 'p' })); assert.ok(p.n > n, '가득 차면 레벨이 오른다'); assert.ok(p.xp < baseXp(p.n + 1)); const s = [p.n, p.xp, JSON.stringify(p.inv)]; for (const b of [{ k: 'rail', lv: 9, mx: 'p' }, { item: 'mine' }, { item: '__proto__' }, a, {}, null]) assert.equal(feed(b), false, JSON.stringify(b)); assert.deepEqual([p.n, p.xp, JSON.stringify(p.inv)], s, '거절하면 아무것도 쓰지 않는다'); const q = put(g, p, 'cannon', 0, 2); assert.ok(feed({ x: 0, y: 1, z: 2 })); assert.ok(!p.parts.get('0,1,2') && !p.guns.includes(q), '단 부품도 넣을 수 있다');
});
test('모델: 선원실은 배의 단계마다 다르고 2×2칸 안에 들어가며, 벽을 뺀 부품은 옆 부품과 틈을 둔다', async () => {
  const M = await import('../public/js/models.js'), { armGeo, ARMS } = await import('../public/js/arms.js'), { applyModels } = await import('../public/sea/models3d.js'), wide = (g) => { const P = g.attributes.position.array; let a = 0; for (let i = 0; i < P.length; i += 3) a = Math.max(a, Math.abs(P[i]), Math.abs(P[i + 2])); return a; };
  applyModels(); const C = SHIP_AT.map((lv) => M.geo('core', 'base', 1, shipStage(lv))); assert.equal(new Set(C.map((g) => g.attributes.position.array.join())).size, SHIP_AT.length); for (const g of C) assert.ok(wide(g) <= 0.9 + 1e-3); for (let i = 1; i < 5; i++) assert.ok(M.coreTall(i) > M.coreTall(i - 1), '커질수록 높다');
  for (const k of Object.keys(PARTS)) { if (['core', 'wall'].includes(k) || PARTS[k].type === 'lift') continue; for (const s of ['base', 'top', 'spin']) if (M.hasSlot(k, s)) assert.ok(wide(ARMS[k] ? armGeo(k, s, 9, '') : M.geo(k, s, 3)) <= 0.43 + 1e-3, `${k} ${s}`); }
  assert.ok(wide(M.geo('wall', 'base', 1, 0, 'rl')) >= 0.5 - 1e-3, '벽은 끝까지 이어진다');
});
