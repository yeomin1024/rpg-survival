// VERSION: v9.0.0 — 2026-12-31 — 오른쪽 아래 고정 패드
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Touch, stickVec, followRate, inStick, hidden, STICK } from '../public/js/touch.js';
import { Settings } from '../public/js/settings.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');
const mk = (opt = {}, W = 390, H = 700) => {
  const c = new Set(), el = { style: {}, classList: { toggle: (k, on) => (on ? c.add(k) : c.delete(k)) }, firstElementChild: { style: {} } }, view = { yaw: 0 }, z = { k: 1 };
  const t = new Touch({ view, el, opt: () => ({ sens: 'mid', follow: 'on', ...opt }), zoom: (k) => (z.k *= k) }); t.size = () => [W, H]; let now = 1000;
  const ev = (id, x, y, type = 'pointermove', dt = 16) => ({ pointerId: id, clientX: x, clientY: y, type, timeStamp: (now += dt) }); return { t, view, z, c, ev };
};
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, `${m ?? ''} ${a} ≠ ${b}`);

const PX = 390 - STICK.x, PY = 700 - STICK.y;                                // 패드 가운데
test('고정 패드: 떨림은 무시하고 끝까지 고르게 커지며, 어디를 눌러도 패드 가운데가 기준이다', () => {
  assert.deepEqual(stickVec(3, 4), [0, 0]); near(Math.hypot(...stickVec(STICK.R, 0)), 1); near(stickVec(0, -200)[1], 1, '위로 밀면 앞'); let old = 0; for (let r = 9; r <= STICK.R; r++) { const v = stickVec(r, 0)[0]; assert.ok(v > old); old = v; }
  const { t, c, ev } = mk(); assert.ok(c.has('idle')); t.down(ev(1, PX + 40, PY)); assert.ok(!c.has('idle')); assert.ok(t.mx > 0.6, '누르는 순간 그 방향'); near(t.my, 0); t.move(ev(1, PX + 200, PY)); near(t.mx, 1); t.move(ev(1, PX - 60, PY)); near(t.mx, -1, '중심이 움직이지 않는다'); t.up(ev(1, PX, PY, 'pointerup')); assert.deepEqual([t.mx, t.my], [0, 0]); assert.ok(c.has('idle'));
});

test('시점: 이동하는 손가락과 따로 돌고, 관성은 곧 멈추고, 세로로 끌면 거리만 바뀐다', () => {
  const { t, view, z, ev } = mk(); t.down(ev(1, PX, PY)); t.move(ev(1, PX, PY - 60)); t.down(ev(2, 300, 300)); for (let x = 300; x >= 200; x -= 10) t.move(ev(2, x, 300)); near(t.my, 1, '이동은 그대로'); assert.ok(view.yaw > 0.5 && view.yaw < 1, `${view.yaw}`); near(z.k, 1);
  const y0 = view.yaw; assert.equal(t.up(ev(2, 200, 300, 'pointerup', 5)), false); for (let i = 0; i < 90; i++) t.frame(1 / 60, 0); assert.ok(view.yaw > y0 && view.yaw - y0 < 1.05, `관성 ${view.yaw - y0}`); assert.equal(t.v, 0);
  const y1 = view.yaw; t.down(ev(3, 300, 300)); for (let y = 300; y <= 400; y += 10) t.move(ev(3, 302, y)); near(view.yaw, y1); assert.ok(z.k > 1.1, '아래로 끌면 멀리'); t.up(ev(3, 302, 400, 'pointerup'));
  const slow = mk({ sens: 'slow' }), fast = mk({ sens: 'fast' }); for (const q of [slow, fast]) { q.t.down(q.ev(1, 300, 300)); for (let x = 300; x >= 200; x -= 10) q.t.move(q.ev(1, x, 300)); } assert.ok(fast.view.yaw > slow.view.yaw * 2);
});

test('두 손가락 확대, 짧게 누르기만 대상 고르기', () => {
  const { t, view, z, ev } = mk(); t.down(ev(1, 150, 100)); t.down(ev(2, 250, 100)); assert.equal(t.stick, null, '패드 밖은 이동이 아니다'); t.move(ev(1, 100, 100)); t.move(ev(2, 300, 100)); near(z.k, 0.5, '벌리면 가까이'); near(view.yaw, 0); assert.equal(t.up(ev(1, 100, 100, 'pointerup')), false); assert.equal(t.up(ev(2, 300, 100, 'pointerup')), false);
  t.down(ev(3, 300, 300)); assert.equal(t.up(ev(3, 303, 302, 'pointerup', 90)), true); t.down(ev(4, PX, PY)); assert.equal(t.up(ev(4, PX, PY, 'pointerup', 90)), false, '패드는 대상 고르기가 아니다'); t.down(ev(5, 300, 300)); assert.equal(t.up(ev(5, 300, 300, 'pointerup', 900)), false); t.down(ev(6, 300, 300)); assert.equal(t.up(ev(6, 300, 300, 'pointercancel', 50)), false);
  assert.ok(inStick(PX, PY, PX, PY) && inStick(PX + 90, PY, PX, PY) && !inStick(60, 600, PX, PY) && !inStick(300, 300, PX, PY));
});

test('시점 따라가기: 옆으로 밀 때만 미는 쪽으로 돌고, 끄거나 위에서 보는 화면이면 돌지 않는다', () => {
  assert.equal(followRate(0.2), 0); assert.ok(followRate(1) > 0 && followRate(-1) < 0);
  const run = (opt, dx, dy, top) => { const q = mk(opt); q.view.top = top; q.t.down(q.ev(1, PX, PY)); q.t.move(q.ev(1, PX + dx, PY + dy)); for (let i = 0; i < 60; i++) q.t.frame(1 / 60, 1e6); return q.view.yaw; };
  const r = run({}, 60, 0); assert.ok(r < -0.7 && r > -1.2, `${r}`); assert.ok(run({}, -60, 0) > 0.7); assert.equal(run({}, 0, -60), 0); assert.equal(run({ follow: 'off' }, 60, 0), 0); assert.equal(run({}, 60, 0, true), 0);
});

test('가려진 가장자리: 잘린 만큼만 비키고, 안전 여백을 못 받는 앱에서 상단 줄 밑에 깔리지 않는다', () => {
  const R = (top, bottom) => ({ top, bottom, width: 390, height: bottom - top }); assert.deepEqual(hidden(R(0, 700), R(0, 700)), [0, 0]); assert.deepEqual(hidden(R(0, 700), R(56, 660)), [56, 40]); assert.deepEqual(hidden(R(0, 700), R(400, 700)), [0, 0], '스크롤로 벗어난 것은 제외'); assert.deepEqual(hidden(R(0, 700), { top: 0, bottom: 0, width: 0, height: 0 }), [0, 0]);
  for (const f of ['public/index.html', 'public/sea/index.html']) assert.ok(!readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').includes('viewport-fit'), f);
  const m = {}, s = new Settings({ get: () => '{"sens":"x","q":"low"}', set: (k, v) => (m[k] = v) }); assert.equal(s.v.sens, 'mid'); assert.equal(s.v.top, '0'); assert.equal(s.v.q, 'low', '예전 설정은 그대로'); s.set('top', '40'); assert.equal(JSON.parse(m.settings).top, '40'); assert.ok(s.normal, '조작 설정은 테스트 설정이 아니다');
  assert.match(s.html({ touch: true, solo: true, th: {} }), /data-set="top"/); assert.ok(!/data-set="(top|sens)"/.test(s.html({ solo: true, th: {} })));
});
