// VERSION: v17.1.0 — 2027-01-02 — 새로 얻은 물건 표시
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../public/shared/sim.js';
import { docked } from './dock.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');
test('새로 얻은 것만 표시하고, 보거나 다 쓰면 지운다. 떼어 넣은 부품은 새것이 아니다', () => {
  const g = new Game([{ name: 'a', cls: 'archer' }], { seed: 5, hull: 'ship' }), p = g.players[0], F = () => g.snapshot(0, true).me.fresh.slice().sort(); g.mobs = []; g.objs = []; p.auto = false; assert.deepEqual(F(), [], '처음 가진 것은 표시하지 않는다');
  docked(g); assert.ok(g.cmd(0, { c: 'strip' })); assert.deepEqual(F(), []);
  g.give(p, 'rail', 3, 1, 'ps'); g.addItem(p, 'lava', 2); assert.deepEqual(F(), ['i:lava', 'rail:3:ps']); p.gold = 950; assert.ok(g.cmd(0, { c: 'buy', k: 'p3' })); assert.equal(F().length, 3);
  assert.ok(g.cmd(0, { c: 'seen', h: 'rail:3:ps' })); assert.ok(!F().includes('rail:3:ps')); for (const h of ['__proto__', 'x', 5, null]) assert.equal(g.cmd(0, { c: 'seen', h }), false);
  assert.ok(g.cmd(0, { c: 'sell', item: 'lava', n: 2 })); assert.ok(!F().includes('i:lava'), '다 팔면 표시도 사라진다'); assert.ok(g.cmd(0, { c: 'seen' })); assert.deepEqual(F(), []);
});
