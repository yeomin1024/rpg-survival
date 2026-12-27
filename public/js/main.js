// VERSION: v2.1.0 — 2026-12-27 — 무쌍난무 입력, 도움말
// 화면 전환, 입력, 예측 이동, 메인 루프
import { VERSION, TILE, CLASSES, CLASS_KEYS, RULES, PLAYER_COLORS, TIER_COLORS, COMBO } from '../shared/data.js';
import { solidAt, moveBox } from '../shared/map.js';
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
  return `<button class="cls" role="radio" data-c="${k}" aria-checked="${k === cls}"><img alt="" src="${heroImg(k, CLASS_KEYS.indexOf(k))}"><b>${c.name}</b><div>${bar('체력', c.hp, 175)}${bar('공격', c.atk, 20)}${bar('사거리', c.range, 170)}${bar('속도', c.spd, 90)}</div><ul>${c.pros.map((t) => `<li>${t}</li>`).join('')}${c.cons.map((t) => `<li class="con">${t}</li>`).join('')}</ul></button>`;
}
function title() {
  play = false; over = false; conn?.close(); conn = null; ui.close(); ui.setPlace(null); closeModal();
  $('hud').hidden = true; $('lobby').hidden = true; $('title').hidden = false; $('err').textContent = '';
  $('classes').innerHTML = CLASS_KEYS.map(classCard).join('');
  audio.setMode('calm');
  startDemo();
}
function startDemo() {                              // 타이틀 배경: 실제 엔진으로 AI끼리 싸우는 장면
  setLogLevel('SILENT');
  demo = new LocalConn((m) => { if (m.t === 'start') R = new Renderer(cv, 0.05); else { if (m.S) names = m.S; m.ev = m.ev.filter((e) => e.e !== 'msg'); R.push(m); } }, { name: '', cls: 'warrior', allBots: true, difficulty: 'normal' });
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
    R = new Renderer(cv, multi ? 0.11 : 0.045);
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
  ui.close(); ui.setPlace(null);
  if (first) audio.sfx(win ? 'level' : 'pdie');
  const t = Math.floor(ui.me.outTime ?? m.now), mmss = (n) => `${Math.floor(n / 60)}분 ${n % 60}초`, best = Math.max(+store.get('bestTime') || 0, t); store.set('bestTime', best);
  const w = m.over && ui.score[m.over.winner];
  modal(`<h2>${win ? '최후의 생존자!' : 'GAME OVER'}</h2>
    <p>${win ? '모든 경쟁자를 물리치고 폐허의 왕관을 차지했습니다.' : `기지 없이 쓰러졌습니다. ${w ? `승자는 ${esc(w.name)}입니다.` : '다시 도전하면 처음부터 시작합니다.'}`}</p>
    <table><tr><th>생존 시간</th><td>${mmss(t)} (최고 기록 ${mmss(best)})</td></tr><tr><th>전투력</th><td>${ui.me.pw}</td></tr><tr><th>정복한 던전</th><td>${ui.me.cleared}</td></tr><tr><th>몬스터 처치</th><td>${ui.me.kills} (최다 연속 ${ui.me.koBest})</td></tr><tr><th>유저 처치</th><td>${ui.me.pk}</td></tr><tr><th>순위</th><td>${win ? 1 : ui.me.rank || '-'} / ${ui.score.length}</td></tr></table>
    <div class="row">${multi ? (m.over ? '<button class="big" data-m="again">같은 방에서 다시</button>' : '') : '<button class="big" data-m="retry">처음부터 다시</button>'}${m.over ? '' : '<button data-m="close">남은 유저 관전</button>'}<button data-m="title">타이틀로</button></div>`);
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
    <tr><th>3연격</th><td>공격을 이어 가면 3타째에 적을 띄웁니다. ${CLASS_KEYS.map((k) => `${CLASSES[k].name}: ${COMBO[k]}`).join('<br>')}</td></tr>
    <tr><th>무쌍난무</th><td>R — 때리거나 맞으면 게이지가 찹니다. 가득 차면 ${RULES.musouTime}초간 무적으로 주위를 휩씁니다. ${RULES.koStep}명 연속 격파마다 보상을 받습니다.</td></tr>
    <tr><th>들어가기</th><td>F — 던전·기지 입구 출입, 상자 열기. 입구에 다가가면 권장 전투력과 보상이 보입니다</td></tr>
    <tr><th>창</th><td>I 가방, B 병사, M 지도, Esc 메뉴</td></tr>
    <tr><th>전투력</th><td>레벨은 없습니다. 무기와 병사가 전투력을 정합니다. 무기 등급이 오르면 기술도 열립니다.</td></tr>
    <tr><th>전리품</th><td>몬스터와 던전에서 무기, 방어구, 병사 선택권이 나옵니다. 같은 등급끼리 합성하면 상위 등급이 됩니다.</td></tr>
    <tr><th>병사</th><td>최대 ${RULES.maxSquad}명은 나를 따라다니고, ${RULES.maxGuard}명은 기지를 지킵니다. 쓰러져도 ${RULES.unitDown}초 뒤 돌아옵니다.</td></tr>
    <tr><th>몬스터</th><td>맵 중앙으로 갈수록 몬스터와 던전이 강해지고 전리품도 좋아집니다.</td></tr>
    <tr><th>유저 대전</th><td>보호 시간 ${RULES.safe}초가 지나면 가능합니다. 이기면 상대 소지품을, 기지를 함락하면 배치된 병사까지 얻습니다. 기지 없이 죽으면 게임 오버, 마지막 한 명이 승리합니다.</td></tr></table>
    <div class="row"><button class="big" data-m="close">알겠습니다</button></div>`, true);
}
function menu() { modal(`<h2>${multi ? '메뉴' : '일시 정지'}</h2><div class="row"><button class="big" data-m="close">계속하기</button><button data-m="help">조작법과 규칙</button><button data-m="sound">소리 ${audio.isOn() ? '끄기' : '켜기'}</button><button data-m="title">포기하고 나가기</button></div><p class="note">${VERSION}</p>`, true); }
function bigMap() {
  modal(`<canvas id="bigmap" width="672" height="672"></canvas><div class="map">${ui.snap.z.k === 'field' ? `<span><i style="background:${PLAYER_COLORS[you]};border-color:#fff"></i>기지 입구 (유저 색)</span><span><i style="background:${TIER_COLORS[2]}"></i>던전 입구 (등급 색, 숫자는 권장 전투력)</span>` : '<span><i style="background:#8fe0ff"></i>나가는 곳</span><span><i style="background:#ffb060"></i>상자</span>'}<span><i style="background:#c03050"></i>몬스터</span></div><div class="row"><button class="big" data-m="close">닫기</button></div>`);
  R.drawMini($('bigmap'), you, true);
}

// ---------- 입력 ----------
const ACT = { Digit1: () => ui.quick('0'), Digit2: () => ui.quick('1'), Digit3: () => ui.quick('2'), KeyQ: () => ui.quick('hp'), KeyE: () => ui.quick('mp'), KeyR: () => ui.quick('musou'), KeyT: () => ui.quick('recall'), KeyF: use, KeyI: () => ui.toggle('bag'), Tab: () => ui.toggle('bag'), KeyB: () => ui.toggle('army'), KeyM: bigMap, Escape: esc_ };
function esc_() { if (ui.tab) ui.close(); else if (ui.placing !== null) ui.setPlace(null); else menu(); }
addEventListener('keydown', (e) => {
  audio.unlock();
  if (!play || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('modal').hidden) { if (['Escape', 'KeyM'].includes(e.code) && !over) { closeModal(); e.preventDefault(); } return; }
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Space' || e.code === 'KeyJ') { mouse.on = false; if (ui.placing !== null) place(); }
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
  if (ui.placing !== null) { mouse.on = true; const g = ghost(); if (g) place(g); mouse.on = e.pointerType !== 'touch'; return; }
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
$('patk').addEventListener('pointerdown', (e) => { $('patk').setPointerCapture(e.pointerId); mouse.on = false; if (ui.placing !== null) place(); else padAtk = true; });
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
  const atk = ui.placing === null && (mouse.down || padAtk || keys.has('Space') || keys.has('KeyJ'));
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
  if (s.z.k !== 'field') return near(R.map.start.x, R.map.start.y) < RULES.useRadius ? { t: 'exit', x: R.map.start.x, y: R.map.start.y - 1, text: '밖으로 나가기' } : null;
  for (const g of R.gates) { const d = near(g.tx, g.ty); if (d < bd) { bd = d; best = { t: 'gate', g }; } }
  return best;
}
function use() {
  if (!play || ui.snap?.my.st !== 'alive') return;
  if (ui.tab) return ui.close();
  const t = target();
  if (!t) return ui.me && !ui.me.base && ui.snap.z.k === 'field' ? ui.cmd({ c: 'camp' }) : ui.feed('가까이에 들어갈 입구나 상자가 없습니다');
  if (t.t === 'crate') ui.cmd({ c: 'open' }); else if (t.t === 'exit') ui.cmd({ c: 'exit' }); else ui.cmd({ c: 'enter', id: t.g.id });
}
function ghost() {
  const u = ui.placing !== null && ui.me?.army.find((q) => q.id === ui.placing);
  if (!u || !self || ui.snap.z.own !== you) return null;
  let x, y;
  if (mouse.on) { const w = R.toWorld(mouse.x, mouse.y); x = Math.floor(w.x / TILE); y = Math.floor(w.y / TILE); }
  else { const f = self.face ?? Math.PI / 2; x = Math.floor((self.x + Math.cos(f) * 20) / TILE); y = Math.floor((self.y + Math.sin(f) * 20) / TILE); }
  const c = R.map.core, ok = x >= 0 && y >= 0 && x < R.map.w && y < R.map.h && !solidAt(R.map, x, y) && !(x === c.x && y === c.y) && !ui.me.army.some((q) => q !== u && q.g && q.g.x === x && q.g.y === y);
  return { id: u.id, k: u.k, t: u.t, x, y, ok };
}
function place(g = ghost()) { if (g) ui.cmd({ c: 'guard', id: g.id, x: g.x, y: g.y }); }

function objective() {
  const s = ui.snap, me = ui.me, touch = document.body.classList.contains('touch');
  if (!s || !me || s.my.st !== 'alive') return '';
  const home = s.z.own === you, tk = Object.keys(me.items).some((k) => k.startsWith('tk'));
  if (!me.base) return me.gold >= me.camp ? `기지가 없습니다! 필드 빈 곳에서 ${touch ? '들어가기 버튼' : 'F'}으로 다시 세우세요 (골드 ${me.camp})` : `기지가 없습니다! 골드 ${me.camp}을 모아 다시 세우세요. 지금 죽으면 끝입니다`;
  if (home && s.P.some((p) => p[0] !== you)) return '침입자를 물리치고 코어를 지키세요';
  if (tk && me.army.length < RULES.maxSquad + RULES.maxGuard) return `병사 선택권이 있습니다. ${touch ? '병사 버튼' : 'B'}을 눌러 병사를 고르세요`;
  if (s.z.k === 'dungeon') return s.z.done ? '던전 정복! 남은 상자를 챙겨 나가세요' : '우두머리를 쓰러뜨리면 무기와 병사 선택권을 얻습니다';
  if (home) return me.army.some((u) => u.g) ? '' : me.army.length ? '병사 창에서 기지를 지킬 병사를 배치하세요' : '아래 푸른 문으로 나가 던전을 찾으세요';
  if (!me.army.length) return '몬스터를 잡고, 권장 전투력이 맞는 던전 입구를 찾아 들어가세요';
  if (!me.army.some((u) => u.g)) return '병사 일부를 기지에 배치해 다른 유저의 침입에 대비하세요';
  return s.safe ? '' : me.force >= 300 ? '상대 기지의 방어 전투력을 보고 공격할 곳을 고르세요' : '전투력을 올려 더 높은 등급의 던전에 도전하세요';
}

// ---------- 메인 루프 ----------
function predict(dt) {                              // 내 캐릭터는 즉시 움직이고 서버 위치로 부드럽게 수렴
  const s = R.snaps[R.snaps.length - 1], p = s?.P.find((q) => q[0] === you);
  if (!p || s.v !== you) { self = null; return; }
  if (self && self.z !== s.z.id) self = null;
  if (!self) self = { z: s.z.id, id: you, x: p[1], y: p[2], face: null };
  const busy = p[7] & 40, [mx, my] = moveVec(), l = Math.hypot(mx, my), paused = conn.paused;
  if (l > 0.1 && !busy && !paused && ui.me) {
    const k = ui.me.st.spd * (p[7] & 4 ? 0.55 : 1) * (p[7] & 1 ? 0.6 : 1) * dt;
    moveBox(self, mx * k, my * k, (x, y) => solidAt(R.map, x, y));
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
    R.draw(dt, { self, ghost: ghost(), names, myId: you, force: ui.me?.force, hint: tg && tg.t !== 'gate' && ui.placing === null && ui.snap.my.st === 'alive' ? { x: tg.x * TILE + 8, y: tg.y * TILE - 10, text: `${document.body.classList.contains('touch') ? '' : 'F '}${tg.text}` } : null });
    if ((slow += dt) > 0.2) { slow = 0; R.drawMini($('mini'), you); $('goal').textContent = objective(); ui.gate(tg?.t === 'gate' && ui.snap.my.st === 'alive' ? tg.g : null); if (ui.placing !== null && ui.snap.z.own !== you) ui.setPlace(null); }
  } else if (R?.snaps.length) R.draw(dt, { names, myId: -1 });
}
title();
requestAnimationFrame(frame);
window.__game = () => ({ conn, ui, R, self, demo });   // 디버그/자동화 테스트용
