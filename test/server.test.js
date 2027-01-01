// VERSION: v12.0.0 — 2027-01-01 — 정비를 시작한 뒤 조립 명령
import test from 'node:test';
import { autoSpot } from '../public/shared/build.js';
import assert from 'node:assert/strict';
import http from 'node:http';
import WebSocket from 'ws';
import { createServer } from '../server/index.js';
import { setLogLevel } from '../public/shared/log.js';
setLogLevel('SILENT');

const client = (port) => new Promise((ok) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), box = [], wait = [];
  ws.on('message', (d) => { const m = JSON.parse(d); box.push(m); for (const w of [...wait]) if (w.f(m)) { wait.splice(wait.indexOf(w), 1); w.ok(m); } });
  ws.on('open', () => ok({ ws, box, send: (m) => ws.send(JSON.stringify(m)), next: (f) => new Promise((r, j) => { const h = box.find(f); if (h) return r(h); const t = setTimeout(() => j(new Error('timeout')), 4000); wait.push({ f, ok: (m) => { clearTimeout(t); r(m); } }); }) }));
});

test('20명이 한 방에서 만나 이동이 서로에게 전달되고, 끊겼다가 복귀한다', async () => {
  const { server, wss, rooms } = createServer();
  await new Promise((r) => server.listen(0, r));
  const { port } = server.address();
  try {
    const cs = await Promise.all(Array.from({ length: 21 }, () => client(port)));
    cs[0].send({ t: 'create', name: '<b>하나</b>' });
    const { code } = await cs[0].next((m) => m.t === 'lobby');
    for (let i = 1; i < 20; i++) { cs[i].send({ t: 'join', code, name: `P${i}` }); await cs[i].next((m) => m.t === 'lobby'); }
    cs[20].send({ t: 'join', code, name: 'late' }); assert.match((await cs[20].next((m) => m.t === 'err')).m, /가득/);
    cs[1].send({ t: 'start' }); await new Promise((r) => setTimeout(r, 100)); assert.equal(rooms.get(code).game, null, '방장만 시작 가능');
    cs[0].send({ t: 'start' });
    const starts = await Promise.all(cs.slice(0, 20).map((c) => c.next((m) => m.t === 'start')));
    assert.equal(new Set(starts.map((s) => s.seed)).size, 1); assert.deepEqual(starts.map((s) => s.you), Array.from({ length: 20 }, (_, i) => i));
    const g = rooms.get(code).game; assert.ok(g.players.every((p) => !p.bot)); assert.ok(!g.players[0].name.includes('<'));
    const z0 = g.players[0].z; cs[0].send({ t: 'in', mx: 0, mz: 1 });
    await cs[1].next((m) => m.t === 'snap' && m.P[0][2] > z0 + 2);
    const n0 = g.players[0].parts.size; g.players[0].x = g.players[0].z = 0; g.players[0].struckT = -99; g.players[0].inv = { 'frame:1': 1 }; cs[0].send({ t: 'cmd', c: 'build', on: true }); { const [x, y, z] = autoSpot(g.players[0].parts, 'frame'); cs[0].send({ t: 'cmd', c: 'place', k: 'frame', lv: 1, x, y, z }); } await new Promise((r) => setTimeout(r, 150)); assert.equal(g.players[0].parts.size, n0 + 1, '조립 명령 전달');
    cs[1].ws.send('not json'); cs[1].ws.send('null'); cs[1].send({ t: 'cmd', c: 'nope' });
    cs[2].ws.close(); await new Promise((r) => setTimeout(r, 150)); assert.equal(g.players[2].bot, true);
    const back = await client(port); back.send({ t: 'resume', code, token: starts[2].token });
    assert.equal((await back.next((m) => m.t === 'start')).you, 2); assert.equal(g.players[2].bot, false);
    assert.ok((await back.next((m) => m.t === 'snap')).me, '복귀 직후 전체 상태 수신');
    cs[3].send({ t: 'leave' }); await new Promise((r) => setTimeout(r, 100)); const late = await client(port); late.send({ t: 'join', code, name: '늦은이' });
    assert.equal((await late.next((m) => m.t === 'start')).you, 3); assert.deepEqual([g.players[3].name, g.players[3].bot, g.players[3].n], ['늦은이', false, 0]);
    g.killCar(g.players[3], null); late.send({ t: 'cmd', c: 'respawn' }); await new Promise((r) => setTimeout(r, 150)); assert.equal(g.players[3].state, 'alive'); late.ws.terminate();
    for (const c of [...cs, back]) c.ws.terminate();
  } finally { for (const c of wss.clients) c.terminate(); server.close(); }
});

test('정적 파일: 경로 탈출 차단', async () => {
  const { server } = createServer();
  await new Promise((r) => server.listen(0, r));
  const { port } = server.address(), get = (path) => new Promise((r) => http.get({ port, path }, (res) => { res.resume(); r(res.statusCode); }));
  try {
    assert.equal(await get('/'), 200); assert.equal(await get('/api/health'), 200); assert.equal(await get('/shared/sim.js'), 200);
    for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%2fserver/index.js', '/%zz']) assert.notEqual(await get(p), 200, p);
  } finally { server.close(); }
});

test('바다 2D판: /sea 는 /sea/ 로 돌리고 index.html 을 준다', async () => {
  const { server } = createServer();
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const a = await fetch(`${base}/sea`, { redirect: 'manual' }); assert.equal(a.status, 301); assert.equal(a.headers.get('location'), '/sea/');
    assert.match(await (await fetch(`${base}/sea/`)).text(), /심해의 왕관/);
    assert.equal((await fetch(`${base}/sea/boot.js`)).status, 200);
  } finally { server.close(); }
});
