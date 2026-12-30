// VERSION: v8.4.0 — 2026-12-30 — 전체 화면: 켜고 끄기, 거절, 안내, 홈 화면 앱 파일(신규)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { canFull, isFull, setFull, howTo } from '../public/js/full.js';
import { Settings } from '../public/js/settings.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');
const doc = (o = {}) => { const d = { fullscreenEnabled: true, fullscreenElement: null, exitFullscreen: async () => { d.fullscreenElement = null; }, ...o }; d.documentElement = { requestFullscreen: async () => { if (o.deny) throw new Error('denied'); d.fullscreenElement = d.documentElement; }, ...o.el }; return d; };

test('전체 화면: 켜고 끄며, 지원하지 않거나 거절돼도 오류 없이 false', async () => {
  const d = doc(); assert.ok(canFull(d)); assert.equal(await setFull(true, d), true); assert.ok(isFull(d)); assert.equal(await setFull(true, d), true); assert.equal(await setFull(false, d), true); assert.ok(!isFull(d));
  assert.equal(await setFull(true, doc({ deny: true })), false); assert.equal(await setFull(true, doc({ fullscreenEnabled: false })), false);
  const w = { webkitFullscreenEnabled: true, webkitFullscreenElement: null, documentElement: { webkitRequestFullscreen() { w.webkitFullscreenElement = this; } }, webkitExitFullscreen() { w.webkitFullscreenElement = null; } }; assert.equal(await setFull(true, w), true, '아이패드 방식'); assert.ok(isFull(w)); await setFull(false, w); assert.ok(!isFull(w));
});

test('안내와 설정: 상황에 맞는 방법을 보여 주고, 켤 수 있는 휴대폰에서만 설정이 나온다', () => {
  assert.match(howTo({ framed: true }), /다른 앱 안/); assert.match(howTo({ ios: true }), /Safari/); assert.match(howTo({}), /앱 설치/);
  const s = new Settings({ get: () => '{}', set() {} }); assert.equal(s.v.full, 'on'); assert.match(s.html({ touch: true, full: true, th: {} }), /data-set="full"/); assert.ok(!/data-set="full"/.test(s.html({ touch: true, th: {} }))); assert.ok(s.normal);
});

test('홈 화면 앱: 두 판의 설정 파일이 올바르고 아이콘 크기가 맞는다', () => {
  for (const d of ['public/', 'public/sea/']) {
    const u = (f) => new URL(`../${d}${f}`, import.meta.url), m = JSON.parse(readFileSync(u('manifest.webmanifest'), 'utf8')); assert.equal(m.display, 'fullscreen'); assert.ok(existsSync(u(m.start_url))); assert.match(readFileSync(u('index.html'), 'utf8'), /rel="manifest"/);
    for (const i of m.icons) { const b = readFileSync(u(i.src)); assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, i.sizes); }
  }
});
