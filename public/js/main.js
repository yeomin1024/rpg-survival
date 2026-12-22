// VERSION: v1.0.0 — 2026-12-22 — 최초 작성
// 화면 전환, 입력, 예측 이동, 메인 루프
import { VERSION, TILE, CLASSES, CLASS_KEYS, RULES, PLAYER_COLORS, baseRadius } from '../shared/data.js';
import { solidAt, moveBox, idx } from '../shared/map.js';
import { log, setLogLevel } from '../shared/log.js';
import { LocalConn, WsConn, hasServer } from './net.js';
import { Renderer } from './render.js';
import { UI, $, esc, heroImg } from './ui.js';
import * as audio from './audio.js';

const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* 저장소 없음 */ } } };
setLogLevel(store.get('logLevel') || 'INFO');
log.info('LOAD', { client: VERSION });

let conn = null, R = null, play = false, multi = false, you = 0, names = [], self = null, over = false, last = 0, demo = null, solo = null;
let cls = CLASSES[store.get('cls')] ? store.get('cls') : 'warrior';
const cv = $('game'), keys = new Set(), mouse = { x: 0, y: 0, down: false, on: false }, stick = { x: 0, y: 0 };
let padAtk = false, sent = '', sentAt = 0;
const ui = new UI((m) => { if (!conn || !play) return; if (m.c === 'skill') sendInput(true); conn.send(m); });

// ---------- 타이틀 ----------
function classCard(k) {
  const c = CLASSES[k], bar = (n, v, m) => `<div class="st">${n}<i style="--p:${Math.round((v / m) * 100)}%"></i></div>`;
  return `<button class="cls" role="radio" data-c="${k}" aria-checked="${k === cls}"><img alt="" src="${heroImg(k, CLASS_KEYS.indexOf(k))}"><b>${c.name}</b><div>${bar('체력', c.hp + c.per.hp * 9, 310)}${bar('공격', c.atk + c.per.atk * 9, 54)}${bar('사거리', c.range, 170)}${bar('속도', c.spd, 90)}</div><ul>${c.pros.map((t) => `<li>${t}</li>`).join('')}${c.cons.map((t) => `<li class="con">${t}</li>`).join('')}</ul></button>`;
}
function title() {
  play = false; over = false; conn?.close(); conn = null; ui.close(); ui.setBuild(null); closeModal();
  $('hud').hidden = true; $('lobby').hidden = true; $('title').hidden = false; $('err').textContent = '';
  $('classes').innerHTML = CLASS_KEYS.map(classCard).join('');
  audio.setMode('prep');
  startDemo();
}
function startDemo() {                              // 타이틀 배경: 실제 엔진으로 AI끼리 싸우는 장면
  setLogLevel('SILENT');
  demo = new LocalConn((m) => { if (m.t === 'start') R = new Renderer(cv, m.seed, 0.05); else { if (m.S) names = m.S; m.ev = m.ev.filter((e) => e.e !== 'msg'); R.push(m); } }, { name: '', cls: 'warrior', allBots: true, difficulty: 'normal' });
  setLogLevel(store.get('logLevel') || 'INFO');
}
$('classes').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) { cls = b.dataset.c; store.set('cls', cls); $('classes').querySelectorAll('.cls').forEach((q) => q.setAttribute('aria-checked', q === b)); audio.sfx('ui'); } };
$('nick').value = store.get('nick') || '';
const nick = () => { const n = $('nick').value.trim() || '모험가'; store.set('nick', n); return n; };
const startSolo = () => { demo = null; conn?.close(); solo = { name: nick(), cls, difficulty: $('diff').value }; conn = new LocalConn(onMsg, solo); };
$('solo').onclick = startSolo;
const connect = (m) => { $('err').textContent = ''; conn?.close(); conn = new WsConn(onMsg, onNet); conn.send(m); };
$('create').onclick = () => connect({ t: 'create', name: nick(), cls, diff: $('diff').value });
$('join').onclick = () => { const code = $('code').value.trim(); if (!/^\d{4}$/.test(code)) { $('err').textContent = '방 번호 4자리를 입력하세요'; return; } connect({ t: 'join', name: nick(), cls, code }); };
$('code').onkeydown = (e) => { if (e.key === 'Enter') $('join').click(); };
$('help1').onclick = help;
hasServer().then((ok) => { $('online').hidden = !ok; $('offline').hidden = ok; });

function onNet(s) {
  if (s === 'retry') ui.feed('연결이 끊겨 다시 접속하는 중…', 'bad', true);
  if (s === 'lost') { const m = '서버와 연결이 끊겼습니다'; title(); $('err').textContent = m; }
}

// ---------- 로비 ----------
function lobby(m) {
  play = false; over = false; closeModal(); $('hud').hidden = true; $('title').hidden = true; $('lobby').hidden = false;
  if (!demo) startDemo();
  $('lcode').textContent = m.code;
  $('slots').innerHTML = Array.from({ length: RULES.maxPlayers }, (_, i) => { const s = m.slots[i]; return `<li>${s ? `<img alt="" src="${heroImg(s.cls, i)}"><b style="color:${PLAYER_COLORS[i]}">${esc(s.name)}</b> ${CLASSES[s.cls].name}${i === 0 ? ' · 방장' : ''}${i === m.you ? ' · 나' : ''}` : '빈자리 (AI가 참가)'}</li>`; }).join('');
  $('lclass').innerHTML = CLASS_KEYS.map((k) => `<button data-c="${k}" ${m.slots[m.you].cls === k ? 'disabled' : ''}>${CLASSES[k].name}</button>`).join('');
  $('lstart').hidden = m.you !== 0; $('lwait').hidden = m.you === 0;
}
$('lclass').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) conn.send({ t: 'cls', cls: b.dataset.c }); };
$('lstart').onclick = () => conn.send({ t: 'start' });
$('lleave').onclick = title;

// ---------- 메시지 ----------
function onMsg(m) {
  if (m.t === 'err') { $('err').textContent = m.m; if (!play) { conn?.close(); conn = null; } else { title(); $('err').textContent = m.m; } return; }
  if (m.t === 'lobby') return lobby(m);
  if (m.t === 'start') {
    demo = null; multi = m.multi; you = m.you; play = true; over = false; self = null; names = []; keys.clear(); mouse.down = false; padAtk = false;
    R = new Renderer(cv, m.seed, multi ? 0.11 : 0.045);
    $('title').hidden = $('lobby').hidden = true; $('hud').hidden = false; closeModal();
    ui.start(names, you); sent = '';
    if (!store.get('helped')) { store.set('helped', '1'); help(); }
    return;
  }
  if (m.t !== 'snap' || !play) return;
  if (m.S) names = m.S;
  R.push(m); ui.update(m);
  for (const e of m.ev) if (e.e !== 'fx' && e.e !== 'dmg') ui.event(e);
  audio.setMode(m.ph);
  if (!over && (m.over || m.my.st === 'out') && ui.me && ui.score) { if (m.over || over !== 'out') gameOver(m); }
  else if (over === 'out' && m.over) gameOver(m);
}

function gameOver(m) {
  const win = m.over && m.over.winner === you, first = !over;
  over = m.over ? 'end' : 'out';
  ui.close(); ui.setBuild(null);
  if (first) audio.sfx(win ? 'level' : 'pdie');
  const best = Math.max(+store.get('best') || 0, ui.me.outWave || m.w); store.set('best', best);
  const w = m.over && ui.score[m.over.winner];
  modal(`<h2>${win ? '최후의 생존자!' : 'GAME OVER'}</h2>
    <p>${win ? '모든 경쟁자를 물리치고 폐허의 왕관을 차지했습니다.' : `거점 없이 쓰러졌습니다. ${w ? `승자는 ${esc(w.name)}입니다.` : '다시 도전하면 웨이브 1부터 시작합니다.'}`}</p>
    <table><tr><th>도달 웨이브</th><td>${ui.me.outWave || m.w} (최고 기록 ${best})</td></tr><tr><th>레벨</th><td>${ui.me.lv}</td></tr><tr><th>몬스터 처치</th><td>${ui.me.kills}</td></tr><tr><th>유저 처치</th><td>${ui.me.pk}</td></tr><tr><th>순위</th><td>${win ? 1 : ui.me.rank || '-'} / ${ui.score.length}</td></tr></table>
    <div class="row">${multi ? (m.over ? '<button class="big" data-m="again">같은 방에서 다시</button>' : '') : '<button class="big" data-m="retry">웨이브 1부터 다시</button>'}${m.over ? '' : '<button data-m="close">남은 유저 관전</button>'}<button data-m="title">타이틀로</button></div>`);
}

// ---------- 모달 ----------
function modal(html, pause) { $('modal').firstElementChild.innerHTML = html; $('modal').hidden = false; if (pause && conn?.local) conn.paused = true; keys.clear(); mouse.down = false; }
function closeModal() { $('modal').hidden = true; if (conn?.local) conn.paused = false; }
$('modal').onclick = (e) => {
  const a = e.target.closest('[data-m]')?.dataset.m;
  if (!a) return;
  audio.unlock(); audio.sfx('ui');
  if (a === 'close') closeModal(); else if (a === 'title') title(); else if (a === 'retry') { conn?.close(); conn = new LocalConn(onMsg, solo); } else if (a === 'again') conn.send({ t: 'again' });
  else if (a === 'help') help(); else if (a === 'sound') { audio.toggle(); menu(); }
};
function help() {
  modal(`<h2>조작법과 규칙</h2><table>
    <tr><th>이동 / 공격</th><td>WASD·방향키 / Space(자동 조준) 또는 마우스 클릭</td></tr>
    <tr><th>기술 / 물약</th><td>1 2 3 / Q(HP) E(MP), T 귀환석</td></tr>
    <tr><th>조사</th><td>F — 상자 열기, 상점, 내 건물 강화</td></tr>
    <tr><th>창</th><td>I 가방·합성·제작, B 건설, M 지도, Esc 메뉴</td></tr>
    <tr><th>거점</th><td>폐허 안에 B로 코어를 세우세요. 코어가 있으면 죽어도 부활하고, 없으면 게임 오버입니다.</td></tr>
    <tr><th>성장</th><td>같은 등급 장비 2개를 합성하면 상위 등급이 되고, 강화석으로 +10까지 강화합니다.</td></tr>
    <tr><th>습격</th><td>정비 시간이 끝나면 몬스터가 몰려옵니다. 웨이브마다 모든 몬스터 레벨이 오르고 5웨이브마다 보스가 나옵니다.</td></tr>
    <tr><th>유저 대전</th><td>첫 습격부터 가능합니다. 이기면 상대 소지품이 떨어지고, 코어를 부수면 부활을 막습니다. 마지막 한 명이 승리합니다.</td></tr></table>
    <div class="row"><button class="big" data-m="close">알겠습니다</button></div>`, true);
}
function menu() { modal(`<h2>${multi ? '메뉴' : '일시 정지'}</h2><div class="row"><button class="big" data-m="close">계속하기</button><button data-m="help">조작법과 규칙</button><button data-m="sound">소리 ${audio.isOn() ? '끄기' : '켜기'}</button><button data-m="title">포기하고 나가기</button></div><p class="note">${VERSION}</p>`, true); }
function bigMap() {
  modal(`<canvas id="bigmap" width="672" height="672"></canvas><div class="map"><span><i style="background:#ffe060"></i>상점</span><span><i style="background:#ffb060"></i>상자</span><span><i style="background:${PLAYER_COLORS[you]}"></i>거점 (유저 색)</span><span><i style="background:#c03050"></i>몬스터</span><span><i style="background:#5a4a68"></i>폐허 벽</span></div><div class="row"><button class="big" data-m="close">닫기</button></div>`);
  R.drawMini($('bigmap'), ui.score, you, true);
}

// ---------- 입력 ----------
const ACT = { Digit1: () => ui.quick('0'), Digit2: () => ui.quick('1'), Digit3: () => ui.quick('2'), KeyQ: () => ui.quick('hp'), KeyE: () => ui.quick('mp'), KeyT: () => ui.quick('recall'), KeyF: use, KeyI: () => ui.toggle('bag'), Tab: () => ui.toggle('bag'), KeyC: () => ui.toggle('craft'), KeyB: () => { ui.close(); ui.openBuild(); }, KeyM: bigMap, Escape: esc_ };
function esc_() { if (ui.tab) ui.close(); else if (ui.building) ui.setBuild(null); else menu(); }
addEventListener('keydown', (e) => {
  audio.unlock();
  if (!play || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('modal').hidden) { if (['Escape', 'KeyM'].includes(e.code) && !over) { closeModal(); e.preventDefault(); } return; }
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Space' || e.code === 'KeyJ') { mouse.on = false; if (ui.building) place(); }
  ACT[e.code]?.();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouse.down = false; padAtk = false; });
addEventListener('pointerdown', (e) => { audio.unlock(); if (e.pointerType === 'touch') document.body.classList.add('touch'); }, true);
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
cv.addEventListener('pointerdown', (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (!play || (e.pointerType !== 'touch' && e.button !== 0)) return;
  if (ui.tab) ui.close();
  if (ui.building) { mouse.on = true; const g = ghost(); if (g) place(g); mouse.on = e.pointerType !== 'touch'; return; }
  if (e.pointerType !== 'touch') { mouse.on = true; mouse.down = true; }
});
addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; mouse.x = e.clientX; mouse.y = e.clientY; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) mouse.on = true; });
addEventListener('pointerup', (e) => { if (e.pointerType !== 'touch') mouse.down = false; });
cv.addEventListener('contextmenu', (e) => e.preventDefault());
const st = $('stick');
let stickId = null;
const moveStick = (e) => { const r = st.firstElementChild.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2, l = Math.hypot(dx, dy), m = Math.min(1, l / 46); stick.x = l > 9 ? (dx / l) * m : 0; stick.y = l > 9 ? (dy / l) * m : 0; st.style.setProperty('--x', `${stick.x * 42}px`); st.style.setProperty('--y', `${stick.y * 42}px`); };
st.addEventListener('pointerdown', (e) => { stickId = e.pointerId; st.setPointerCapture(e.pointerId); mouse.on = false; moveStick(e); });
st.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
for (const t of ['pointerup', 'pointercancel']) st.addEventListener(t, (e) => { if (e.pointerId !== stickId) return; stickId = null; stick.x = stick.y = 0; st.style.setProperty('--x', '0px'); st.style.setProperty('--y', '0px'); });
$('patk').addEventListener('pointerdown', (e) => { $('patk').setPointerCapture(e.pointerId); mouse.on = false; if (ui.building) place(); else padAtk = true; });
for (const t of ['pointerup', 'pointercancel']) $('patk').addEventListener(t, () => { padAtk = false; });
$('puse').onclick = use;
$('corner').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) { ACT[b.dataset.k](); b.blur(); } else if (e.target.id === 'mini') bigMap(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && play && conn?.local && !over && $('modal').hidden) menu(); });

function moveVec() {
  let x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0), y = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  if (!x && !y) return [stick.x, stick.y];
  const l = Math.hypot(x, y); x /= l; y /= l;
  return [x, y];
}
function sendInput(force) {
  const blocked = !$('modal').hidden && multi === false, [mx, my] = blocked ? [0, 0] : moveVec();
  let aim = null;
  if (mouse.on && self && R.cam) { const w = R.toWorld(mouse.x, mouse.y); aim = Math.atan2(w.y - self.y, w.x - self.x); }
  const atk = !ui.building && (mouse.down || padAtk || keys.has('Space') || keys.has('KeyJ'));
  const m = { t: 'in', mx: +mx.toFixed(2), my: +my.toFixed(2), aim: aim === null ? null : +aim.toFixed(2), atk };
  const s = JSON.stringify(m), now = performance.now(), core = `${m.mx},${m.my},${atk}`;
  if (!force && (s === sent || (core === sendInput.core && now - sentAt < 50))) return;
  sendInput.core = core; sent = s; sentAt = now; conn.send(m);
}

// ---------- 조사/건설 ----------
function target() {                                 // 가장 가까운 상호작용 대상
  if (!self || !R) return null;
  const s = ui.snap, near = (tx, ty) => Math.hypot(tx * TILE + 8 - self.x, ty * TILE + 8 - self.y);
  let best = null, bd = RULES.useRadius;
  R.map.crates.forEach((c, i) => { const d = near(c.x, c.y); if (!R.opened.has(i) && d < bd) { bd = d; best = { t: 'crate', x: c.x, y: c.y, text: '상자 열기' }; } });
  if (best) return best;
  const shop = R.map.shops.find((q) => near(q.x, q.y) < RULES.shopRadius);
  if (shop) return { t: 'shop', x: shop.x, y: shop.y - 2, text: '상점' };
  for (const b of s.B) if (b[2] === you) { const d = near(b[3], b[4]); if (d < bd) { bd = d; best = { t: 'bld', id: b[0], x: b[3], y: b[4] - (b[1] === 'core' ? 3.4 : 2), text: '건물 관리' }; } }
  return best;
}
function use() {
  if (!play || ui.snap?.my.st !== 'alive') return;
  if (ui.tab) return ui.close();
  const t = target();
  if (!t) return ui.feed('가까이에 조사할 것이 없습니다');
  if (t.t === 'crate') ui.cmd({ c: 'open' }); else if (t.t === 'shop') ui.open('shop'); else ui.open('bld', t.id);
}
function ghost() {
  if (!ui.building || !self || !ui.build) return null;
  let x, y;
  if (mouse.on) { const w = R.toWorld(mouse.x, mouse.y); x = Math.floor(w.x / TILE); y = Math.floor(w.y / TILE); }
  else { const f = self.face ?? Math.PI / 2; x = Math.floor((self.x + Math.cos(f) * 20) / TILE); y = Math.floor((self.y + Math.sin(f) * 20) / TILE); }
  const k = ui.build, s = ui.snap, core = s.B.find((b) => b[1] === 'core' && b[2] === you);
  const ok = !solidAt(R.map, x, y) && !s.B.some((b) => b[3] === x && b[4] === y) && Math.hypot(x * TILE + 8 - self.x, y * TILE + 8 - self.y) < 6 * TILE
    && !R.map.crates.some((c, i) => c.x === x && c.y === y && !R.opened.has(i)) && !R.map.shops.some((q) => Math.hypot(q.x - x, q.y - y) < RULES.shopGap)
    && (k === 'core' ? !core && !ui.score?.some((p) => p.c && Math.hypot(p.c[0] - x, p.c[1] - y) < RULES.baseGap) : !!core && Math.hypot(core[3] - x, core[4] - y) <= baseRadius(core[5]));
  return { k, x, y, ok };
}
function place(g = ghost()) { if (g) ui.cmd({ c: 'build', k: g.k, x: g.x, y: g.y }); }

function objective() {
  const s = ui.snap, me = ui.me, key = document.body.classList.contains('touch') ? '건설 버튼으' : 'B 키';
  if (!s || !me || s.my.st !== 'alive') return '';
  if (!me.core) return me.free ? `폐허로 들어가 ${key}로 거점 코어를 세우세요. 거점이 없으면 죽는 순간 끝입니다` : `거점을 잃었습니다! 재료를 모아 ${key}로 다시 세우세요 (나무 15, 돌 15, 철 4)`;
  if (s.ph === 'raid') return s.my.base ? '몰려오는 몬스터로부터 코어를 지키세요' : '거점으로 돌아가 코어를 지키세요';
  if (s.left < 20) return '곧 습격입니다. 거점으로 돌아가세요';
  if (!me.towers) return '상자를 열어 재료를 모으고, 화살탑을 만들어 거점에 세우세요';
  return s.w >= 3 ? '다른 유저의 거점을 노리거나 다음 습격을 준비하세요' : '';
}

// ---------- 메인 루프 ----------
function predict(dt) {                              // 내 캐릭터는 즉시 움직이고 서버 위치로 부드럽게 수렴
  const s = R.snaps[R.snaps.length - 1], p = s?.P.find((q) => q[0] === you);
  if (!p || s.v !== you) { self = null; return; }
  if (!self) self = { id: you, x: p[1], y: p[2], face: null };
  const busy = p[7] & 40, [mx, my] = moveVec(), l = Math.hypot(mx, my), paused = conn.paused;
  if (l > 0.1 && !busy && !paused && ui.me) {
    const B = new Set(s.B.filter((b) => b[2] !== you && b[1] !== 'trap').map((b) => idx(b[3], b[4]))), k = ui.me.st.spd * (p[7] & 4 ? 0.55 : 1) * (p[7] & 1 ? 0.6 : 1) * dt;
    moveBox(self, mx * k, my * k, (x, y) => solidAt(R.map, x, y) || B.has(idx(x, y)));
  }
  const d = Math.hypot(p[1] - self.x, p[2] - self.y), c = d > 60 ? 1 : 1 - Math.exp(-dt * (busy ? 25 : l > 0.1 ? 3 : 10));
  self.x += (p[1] - self.x) * c; self.y += (p[2] - self.y) * c;
  self.face = p[7] & 1 ? p[3] : l > 0.1 ? Math.atan2(my, mx) : p[3];
}
let slow = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (t - last) / 1000 || 0); last = t;
  if (demo) { demo.update(dt); if (demo.game.over) startDemo(); }
  if (play) {
    conn.update(dt);
    if (!play || !R.snaps.length) return;
    predict(dt); if (ui.me && ui.snap.my.st !== 'out') sendInput();
    const tg = target();
    R.draw(dt, { self, ghost: ghost(), names, myId: you, hint: tg && !ui.building && ui.snap.my.st === 'alive' ? { x: tg.x * TILE + 8, y: tg.y * TILE - 10, text: `${document.body.classList.contains('touch') ? '조사' : 'F'} ${tg.text}` } : null });
    if ((slow += dt) > 0.2) { slow = 0; R.drawMini($('mini'), ui.score, you); $('goal').textContent = objective(); if (ui.near && !(tg?.t === 'shop') && !R.map.shops.some((q) => self && Math.hypot(q.x * TILE + 8 - self.x, q.y * TILE + 8 - self.y) < RULES.shopRadius)) ui.close(); }
  } else if (R?.snaps.length) R.draw(dt, { names, myId: -1 });
}
title();
requestAnimationFrame(frame);
window.__game = () => ({ conn, ui, R, self, demo });   // 디버그/자동화 테스트용
