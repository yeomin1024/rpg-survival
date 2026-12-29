// VERSION: v0.1.0 — 2026-12-29 — 데모 규칙 테스트
import test from 'node:test';
import assert from 'node:assert/strict';
import { setLevel } from '../js/log.js';
import { GoldMine } from '../js/goldmine.js';
import { Doomsday, DISASTERS, HINTS } from '../js/doomsday.js';
import { Mimic } from '../js/mimic.js';
import { MINE, DOOM } from '../js/config.js';
setLevel('SILENT');

const run = (g, sec, dt = 0.05) => { for (let t = 0; t < sec && !g.over; t += dt) g.step(dt); };

test('금광: 징조 전에 나가면 가방 가치를 그대로 얻는다', () => {
  const g = new GoldMine(1);
  assert.ok(g.act('dig'));
  const v = g.value;
  g.act('out'); run(g, 2);
  assert.deepEqual([g.result.ok, g.result.score], [true, v]);
});

test('금광: 안 나가면 매몰, 부활이 있으면 한 번 산다', () => {
  const a = new GoldMine(2); a.act('dig'); run(a, 200);
  assert.equal(a.result.ok, false);
  assert.equal(a.result.score, 0);
  const b = new GoldMine(2, { revive: true }); b.act('dig'); run(b, 200);
  assert.equal(b.result.ok, true);
});

test('금광: 배낭이 차면 가장 싼 광석을 버린다', () => {
  const g = new GoldMine(3);
  for (let i = 0; i < 30; i++) { g.act('dig'); g.step(MINE.digSec + 0.01); }
  assert.equal(g.me.bag.length, MINE.bag);
});

test('금광: 붕괴 뒤에 출발하면 2층까지만 살 수 있다', () => {
  assert.ok(MINE.upSec * 2 < MINE.collapseSec);
  assert.ok(MINE.upSec * 3 > MINE.collapseSec);
});

const reveal = g => { while (!g.revealed) g.step(0.05); };

test('멸망: 벙커는 공개 뒤에만 열리고 바로 달리면 산다', () => {
  const a = new Doomsday(1);
  assert.equal(a.act('bunker'), false);
  reveal(a); assert.ok(a.act('bunker')); run(a, 60);
  assert.equal(a.result.ok, true);
  const b = new Doomsday(1); run(b, 60);
  assert.equal(b.result.ok, false);
});

test('멸망: 공개 뒤에는 상점이 닫힌다', () => {
  const g = new Doomsday(2); reveal(g);
  assert.equal(g.act('grab', 'tube'), false);
});

test('멸망: 어떤 힌트도 가방 하나로 두 재난을 모두 대비할 수 없다', () => {
  for (const h of HINTS) assert.ok(new Set(h.of.flatMap(k => DISASTERS[k].need)).size > DOOM.bag, h.text);
});

test('멸망: 필요한 물건 둘을 챙기면 벙커 밖에서도 산다', () => {
  const g = new Doomsday(4);
  for (const i of DISASTERS[g.kind].need) { g.act('grab', i); run(g, DOOM.grabSec + 0.1); }
  run(g, 60);
  assert.equal(g.result.ok, true);
  assert.equal(g.result.hit.length, 2);
});

test('상자: 빈손 철수는 성공이 아니다', () => {
  const g = new Mimic(3); g.act('bank');
  assert.deepEqual([g.result.ok, g.result.eaten], [false, false]);
});

test('상자: AI 위험 판단은 상자 속을 보지 않는다', () => {
  const g = new Mimic(5);
  const unknown = g.boxes.map((_, i) => i).filter(i => !g.players[1].knows[i]);
  const before = unknown.map(i => g.risk(1, i));
  for (const i of unknown) g.boxes[i].kind = g.boxes[i].kind === 'mimic' ? 'coin' : 'mimic';
  assert.deepEqual(unknown.map(i => g.risk(1, i)), before);
});

test('상자: 거짓말은 열리면 들통난다', () => {
  const g = new Mimic(6);
  const i = g.boxes.findIndex(b => b.kind === 'coin' && !g.claims.some(c => c.box === g.boxes.indexOf(b)));
  g.say(i, false); g.act('open', i);
  assert.equal(g.me.lies, 1);
});

test('상자: 입력이 없어도 판이 끝난다', () => {
  for (let s = 1; s <= 50; s++) { const g = new Mimic(s); run(g, 300, 0.2); assert.ok(g.over, `seed ${s}`); }
});

test('같은 시드는 같은 결과', () => {
  const play = () => { const g = new Mimic(9); run(g, 300, 0.2); return JSON.stringify(g.result) + g.boxes.map(b => b.kind); };
  assert.equal(play(), play());
});
