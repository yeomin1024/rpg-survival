// VERSION: v4.0.0 — 2026-12-28 — 안전구역·상점·아이템 입력, 정비 제한
import { View } from './render.js';
import { thumbs } from './models.js';
import { UI, $, esc } from './ui.js';
import { LocalConn, WsConn, hasServer } from './net.js';
import * as audio from './audio.js';
import { CLASSES, CLASS_KEYS, PARTS, PART_KEYS, ITEM_KEYS, SAFE, RULES, VERSION, fmtTime } from '../shared/data.js';
import { log, setLogLevel } from '../shared/log.js';

const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* 저장 불가 */ } } };
setLogLevel(store.get('logLevel') || 'WARN');
const touch = matchMedia('(pointer:coarse)').matches;
let conn = null, snap = null, you = 0, mode = 'title', cls = CLASSES[store.get('cls')] ? store.get('cls') : 'warrior', B = null, menu = false, ended = false, view;
const keys = new Set(), stick = { id: null, x: 0, y: 0, mx: 0, my: 0 };
const cmd = (m) => conn?.send({ ...m, t: 'cmd' });
const ui = new UI(cmd);

try { view = new View($('game'), $('over'), touch); ui.th = thumbs(PART_KEYS, [...ITEM_KEYS, 'box', 'hbox', 'coin']); } catch (e) { log.error('RENDER', { event: 'webgl_failed', error: e.message, next: '브라우저의 하드웨어 가속(WebGL)을 켜세요' }); $('err').textContent = '3D 화면을 열지 못했습니다. 브라우저에서 하드웨어 가속(WebGL)을 켠 뒤 새로고침해 주세요.'; $('solo').disabled = true; throw e; }

// ── 시작 화면
function drawClasses() {
  $('classes').innerHTML = CLASS_KEYS.map((k) => { const c = CLASSES[k]; return `<button class="cls" role="radio" aria-checked="${k === cls}" data-c="${k}"><img src="${ui.th[c.start[0]]}" alt=""><b>${c.name}</b><span>시작 부품: ${c.kit}<br>필살기: ${c.ult}</span><ul>${c.pro.map((p) => `<li>${p}</li>`).join('')}<li class="con">${c.con}</li></ul></button>`; }).join('');
}
$('classes').onclick = (e) => { const b = e.target.closest('[data-c]'); if (!b) return; cls = b.dataset.c; store.set('cls', cls); drawClasses(); audio.unlock(); audio.sfx('ui'); };
$('nick').value = store.get('nick') || ''; $('nick').oninput = () => store.set('nick', $('nick').value);
const nick = () => $('nick').value.trim() || '모험가';
function show(m) { mode = m; $('title').hidden = m !== 'title'; $('lobby').hidden = m !== 'lobby'; $('hud').hidden = m !== 'game'; if (m !== 'game') { $('build').hidden = true; $('shop').hidden = true; B = null; view.build = null; } }
function drop() { conn?.close(); conn = null; snap = null; ended = false; menu = false; ui.reset(); view.reset(); $('modal').hidden = true; }
function demo() { drop(); show('title'); audio.setMode('calm'); conn = new LocalConn(onMsg, { name: 'A', cls: CLASS_KEYS[(Math.random() * 3) | 0], difficulty: 'easy', allBots: true }); for (let i = 0; i < 1500; i++) { conn.game.step(); conn.game.flushEvents(); } view.zoom = 0.8; }
function solo() { drop(); ui.solo = true; show('game'); audio.unlock(); audio.setMode('fight'); view.zoom = 1; view.yaw = Math.PI; conn = new LocalConn(onMsg, { name: nick(), cls, difficulty: $('diff').value }); }
$('solo').onclick = solo;
function online(first) {
  drop(); audio.unlock(); ui.solo = false; $('err').textContent = '';
  conn = new WsConn(onMsg, (s) => { if (s === 'lost') { demo(); $('err').textContent = '서버와 연결이 끊겼습니다. 다시 시도해 주세요.'; } else if (s === 'retry') ui.event({ e: 'msg', m: '연결이 끊겨 다시 접속하는 중입니다', k: 'warn' }); }); conn.send(first);
}
$('create').onclick = () => online({ t: 'create', name: nick(), cls, diff: $('diff').value });
$('join').onclick = () => { if (!/^\d{4}$/.test($('code').value)) { $('err').textContent = '방 번호 4자리를 입력해 주세요.'; return; } online({ t: 'join', code: $('code').value, name: nick(), cls }); };
$('lstart').onclick = () => conn.send({ t: 'start' }); $('lleave').onclick = () => demo();
$('lclass').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) { cls = b.dataset.c; conn.send({ t: 'cls', cls }); } };

function onMsg(m) {
  if (m.t === 'snap') {
    if (!conn) return; snap = m; view.onSnap(m); if (m.me) ui.full(m.me, m.names);
    view.events(m.ev, mode === 'game' ? audio.sfx : () => {});
    if (mode !== 'game') return;
    ui.gold = m.my.gold; for (const e of m.ev) { if (e.e === 'open') { if (e.k === 'shop') openShop(); else openBuild(); } ui.event(e); } ui.update(m); if (!$('shop').hidden && (m.P[you][7] !== SAFE || ui.lg !== ui.gold)) { ui.lg = ui.gold; if (m.P[you][7] === SAFE) ui.shop(); else $('shop').hidden = true; } if (B && !m.my.safe) closeBuild();
    audio.setMode(m.P[m.cam][7] === SAFE ? 'calm' : 'fight'); ui.gate(m, view.G); if (B) { view.build.hp = m.my.hp; if (m.me || B.gold !== m.my.gold) { B.gold = m.my.gold; ui.build(B); } }
    if (ui.me && !ended && (m.over || ui.me.state === 'dead')) { ended = true; closeBuild(); $('shop').hidden = true; setTimeout(() => mode === 'game' && result(), 1400); } else if (ended && m.over && !$('modal').hidden && !$('modal').dataset.over) result();
  } else if (m.t === 'start') { you = m.you; ui.you = you; if (m.multi) { ui.solo = false; ended = false; view.reset(); ui.reset(); $('modal').hidden = true; show('game'); audio.setMode('fight'); view.zoom = 1; } }
  else if (m.t === 'lobby') { show('lobby'); $('modal').hidden = true; $('lcode').textContent = m.code; $('slots').innerHTML = m.slots.map((s, i) => `<li><img src="${ui.th[CLASSES[s.cls].start[0]]}" alt="" style="width:40px;height:40px"><b>${esc(s.name)}</b> ${CLASSES[s.cls].name}${i === m.you ? ' (나)' : ''}</li>`).join(''); $('lclass').innerHTML = CLASS_KEYS.map((k) => `<button data-c="${k}" aria-pressed="${m.slots[m.you].cls === k}" ${m.slots[m.you].cls === k ? 'class="big"' : ''}>${CLASSES[k].name}</button>`).join(''); $('lstart').hidden = m.you !== 0; $('lwait').hidden = m.you === 0; }
  else if (m.t === 'err') { demo(); $('err').textContent = m.m; }
}

// ── 창
function modal(html) { $('modal').firstElementChild.innerHTML = html; $('modal').hidden = false; delete $('modal').dataset.over; }
function help() {
  modal(`<h2>조작법과 규칙</h2><table>
<tr><th>운전</th><td>${touch ? '화면 왼쪽을 누른 채 밀기' : 'WASD 또는 방향키. 마우스로 끌거나 Q·E로 시점 회전, 휠로 확대'}</td></tr>
<tr><th>공격</th><td>무기는 스스로 쏩니다. 속도를 내서 들이받아도 피해를 줍니다. 몬스터를 잡으면 돈과 경험치를 얻고, 가끔 전리품이 나옵니다.</td></tr>
<tr><th>돌진, 필살기</th><td>${touch ? '오른쪽 아래 버튼' : 'Space, R'}. 필살기는 적을 때리거나 맞으면 차고, 3초간 무적입니다.</td></tr>
<tr><th>레벨</th><td>레벨이 오르면 공격력, 공격속도, 발사탄수, 본체 크기 같은 강화를 고릅니다. 부품은 전리품, 랜덤상자, 상점에서 얻고 같은 등급의 같은 무기·유틸 2개는 합성됩니다.</td></tr>
<tr><th>꾸러미${touch ? '' : ' (F)'}</th><td>맵에 놓인 중간몹·보스 꾸러미를 풀면 몬스터가 나옵니다. 잡으면 랜덤상자를 줍니다.</td></tr>
<tr><th>안전구역${touch ? '' : ' (F)'}</th><td>맵 중앙 포탈로 들어가 아바타로 걸어 다니며 기지 정비와 상점을 이용합니다. 한 번에 ${RULES.loungeT / 60}분까지 머물 수 있고, 폐허의 왕이 나오면 닫힙니다.</td></tr>
<tr><th>함정</th><td>지뢰, 용암, 감전탑은 범위 피해를 줍니다. 몬스터를 끌어들여 맞힐 수도 있습니다.</td></tr>
<tr><th>아이템${touch ? '' : ' (4~9)'}</th><td>한 번 쓰면 사라집니다. 간이 안전구역 안에서도 기지를 정비할 수 있습니다.</td></tr>
<tr><th>조립${touch ? '' : ' (B)'}</th><td>부품을 고르고 차의 원하는 면을 누르면 붙습니다. 본체는 부서지지 않고, 코어는 본체 크기의 정육면체 안에 둡니다. 코어와 연결이 끊긴 부분은 무너져 떨어지며, 나는 ${RULES.dropLock}초 뒤, 상대는 바로 주울 수 있습니다.</td></tr>
<tr><th>각성</th><td>${PART_KEYS.filter((k) => PARTS[k].evo).map((k) => `${PARTS[k].name}+${PARTS[PARTS[k].evo].name}=${PARTS[k].evoName}`).join(', ')}. 무기가 3등급 이상이고 두 부품이 맞닿아야 합니다.</td></tr>
<tr><th>던전${touch ? '' : ' (F)'}</th><td>무작위로 열리는 입구에 들어가 우두머리를 잡으면 고급 랜덤상자가 나옵니다.</td></tr>
<tr><th>승리</th><td>코어가 부서지면 모든 부품과 아이템을 떨어뜨리고 끝납니다. 마지막까지 남거나, ${RULES.kingAt / 60}분에 깨어나는 폐허의 왕에게 가장 큰 피해를 주고 쓰러뜨리면 왕관을 얻습니다. 유저 대전은 ${RULES.safe / 60}분 뒤 시작됩니다.</td></tr>
</table><div class="row"><button data-m="close" class="big">닫기</button></div>`);
}
function openMenu() { if (mode !== 'game' || ended) return; menu = true; modal(`<h2>${ui.solo ? '일시 정지' : '메뉴'}</h2><p class="note">폐허의 왕관 ${VERSION}</p><div class="row"><button data-m="close" class="big">계속하기</button><button data-m="help">조작법과 규칙</button><button data-m="sound">소리 ${audio.isOn() ? '끄기' : '켜기'}</button><button data-m="quit">처음 화면으로</button></div>`); }
function result() {
  const m = ui.me, o = snap.over, win = o && o.id === you; closeBuild(); menu = false;
  modal(`<h2>${win ? '왕관을 차지했습니다!' : m.state === 'dead' ? '코어가 파괴되었습니다' : '왕관을 놓쳤습니다'}</h2><p class="note">${o ? (o.id >= 0 ? `${esc(ui.names[o.id].name)}의 승리 (${o.why === 'king' ? '폐허의 왕 격파' : '마지막 생존'})` : '살아남은 차량이 없습니다') : `${m.place}위로 탈락했습니다. 다른 차량들은 아직 싸우고 있습니다.`}</p><table>
<tr><th>생존 시간</th><td>${fmtTime(snap.time)}</td></tr><tr><th>격파</th><td>몬스터 ${m.kills}마리, 차량 ${m.pk}대, 최다 연속 ${m.koBest}마리</td></tr><tr><th>던전 정복</th><td>${m.cleared}곳</td></tr><tr><th>총 피해량</th><td>${m.dealt.toLocaleString()}</td></tr><tr><th>레벨</th><td>${m.n + 1}</td></tr></table>
<div class="row">${ui.solo ? '<button data-m="retry" class="big">다시 도전</button>' : o ? '<button data-m="again" class="big">같은 방에서 다시</button>' : ''}${o ? '' : '<button data-m="watch">관전하기</button>'}<button data-m="quit">처음 화면으로</button></div>`);
  if (o) $('modal').dataset.over = 1; audio.sfx(win ? 'level' : 'pdie');
}
$('modal').onclick = (e) => {
  const a = e.target.closest('[data-m]')?.dataset.m; if (!a) return; audio.sfx('ui');
  if (a === 'close') { $('modal').hidden = true; menu = false; } else if (a === 'help') help(); else if (a === 'sound') { audio.toggle(); openMenu(); } else if (a === 'quit') demo(); else if (a === 'retry') solo(); else if (a === 'again') conn.send({ t: 'again' });
  else if (a === 'watch') { $('modal').hidden = true; ui.event({ e: 'msg', m: '관전 중입니다. 메뉴에서 처음 화면으로 돌아갈 수 있습니다', k: 'info' }); ended = 'watch'; }
};
$('help1').onclick = help; $('menu').onclick = () => { if (ended) { $('modal').hidden = false; result(); } else openMenu(); };

// ── 조립
function openShop() { $('shop').hidden = false; ui.lg = ui.gold; ui.shop(); audio.sfx('open'); }
$('shop').onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; const q = b.dataset; if (q.s === 'close') { $('shop').hidden = true; return; } if (q.s === 'sell') cmd({ c: 'sell', k: q.k, lv: +q.lv }); else cmd({ c: 'buy', s: q.s, k: q.k, i: +q.i }); };
function openBuild() { if (mode !== 'game' || B || !ui.me || ui.me.state !== 'alive' || ended || (ui.solo && ui.me.cards)) return; if (!snap.my.safe) { ui.event({ e: 'msg', m: '기지 정비는 맵 중앙의 안전구역이나 간이 안전구역 안에서 할 수 있습니다', k: 'bad' }); audio.sfx('deny'); return; } $('shop').hidden = true; B = view.build = { sel: null, tool: 'place', at: null, gold: snap.my.gold, hp: snap.my.hp }; view.orbit.yaw = (snap.P[you][7] === SAFE ? Math.PI : snap.P[you][3]) + 0.75; $('build').hidden = false; $('hud').hidden = true; cmd({ c: 'build', on: true }); ui.build(B); audio.sfx('open'); }
function closeBuild() { if (!B) return; B = view.build = null; view.first = true; $('build').hidden = true; if (mode === 'game') $('hud').hidden = false; cmd({ c: 'build', on: false }); }
$('btools').onclick = (e) => { const a = e.target.closest('[data-b]')?.dataset.b; if (!a) return; if (a === 'close') closeBuild(); else if (a === 'remove') { B.tool = B.tool === 'remove' ? 'place' : 'remove'; ui.build(B); } else if (a === 'auto') cmd({ c: 'auto', on: !ui.me.auto }); else cmd({ c: a }); };
$('bparts').onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; B.sel = { k: b.dataset.k, lv: +b.dataset.lv }; B.tool = 'place'; ui.build(B); audio.sfx('ui'); };
function buildTap(x, y, rm) {
  const h = (B.at = view.rayCell(x, y)); if (!h) return;
  if (rm || B.tool === 'remove') { if (h.on.k === 'body') return; audio.sfx('build'); return cmd({ c: 'remove', x: h.on.x, y: h.on.y, z: h.on.z }); }
  const s = B.sel, fuse = h.on.k === s.k && h.on.lv === s.lv && ['weapon', 'util'].includes(PARTS[s.k].type) && s.lv < RULES.maxLv, [a, b, c] = fuse ? [h.on.x, h.on.y, h.on.z] : h.to; cmd({ c: 'place', k: s.k, lv: s.lv, x: a, y: b, z: c });
}
$('qbuild').onclick = openBuild; $('qult').onclick = () => cmd({ c: 'ult' }); $('qboost').onclick = () => cmd({ c: 'boost' }); $('gate').onclick = () => cmd({ c: 'use' });

// ── 입력
const ptr = new Map(), cv = $('game'); cv.oncontextmenu = (e) => e.preventDefault();
cv.onpointerdown = (e) => { audio.unlock(); document.activeElement?.blur?.(); if (mode !== 'game') return; cv.setPointerCapture(e.pointerId); const q = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, b: e.button, moved: false, t: e.pointerType }; ptr.set(e.pointerId, q); if (!B && e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.6 && stick.id === null) { stick.id = e.pointerId; stick.x = q.x; stick.y = q.y; stick.mx = stick.my = 0; const s = $('stick'); s.hidden = false; s.style.left = `${q.x}px`; s.style.top = `${q.y}px`; s.firstElementChild.style.translate = '0 0'; } };
cv.onpointermove = (e) => {
  const q = ptr.get(e.pointerId); if (B && e.pointerType === 'mouse' && (!q || !q.moved)) B.at = view.rayCell(e.clientX, e.clientY); if (!q) return;
  const dx = e.clientX - q.x, dy = e.clientY - q.y; if (Math.hypot(e.clientX - q.sx, e.clientY - q.sy) > 7) q.moved = true;
  if (e.pointerId === stick.id) { const a = e.clientX - stick.x, b = e.clientY - stick.y, L = Math.hypot(a, b) || 1, m = Math.min(52, L); stick.mx = (a / L) * (m / 52); stick.my = (-b / L) * (m / 52); $('stick').firstElementChild.style.translate = `${(a / L) * m}px ${(b / L) * m}px`; q.x = e.clientX; q.y = e.clientY; return; }
  if (!q.moved) return; const o = view.orbit;
  if (B && ptr.size === 2) { const p = [...ptr.entries()].find(([i]) => i !== e.pointerId)[1], d0 = Math.hypot(q.x - p.x, q.y - p.y), d1 = Math.hypot(e.clientX - p.x, e.clientY - p.y); o.d = Math.max(6, Math.min(20, o.d * (d0 / Math.max(1, d1)))); }
  else if (B) { o.yaw -= dx * 0.008; o.pitch = Math.max(-0.05, Math.min(1.45, o.pitch + dy * 0.007)); } else view.yaw -= dx * 0.006;
  q.x = e.clientX; q.y = e.clientY;
};
cv.onpointerup = cv.onpointercancel = (e) => { const q = ptr.get(e.pointerId); ptr.delete(e.pointerId); if (e.pointerId === stick.id) { stick.id = null; stick.mx = stick.my = 0; $('stick').hidden = true; } if (q && !q.moved && B && e.type === 'pointerup') buildTap(e.clientX, e.clientY, q.b === 2); };
cv.onwheel = (e) => { e.preventDefault(); const k = e.deltaY > 0 ? 1.1 : 0.91; if (B) view.orbit.d = Math.max(6, Math.min(20, view.orbit.d * k)); else if (mode === 'game') view.zoom = Math.max(0.6, Math.min(1.45, view.zoom * k)); };
addEventListener('keydown', (e) => {
  if (/INPUT|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || mode !== 'game') return; const c = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c)) e.preventDefault(); if (e.repeat) return; audio.unlock(); keys.add(c);
  if (c === 'Escape') { if (!$('shop').hidden) $('shop').hidden = true; else if (B) closeBuild(); else if (menu) { $('modal').hidden = true; menu = false; } else openMenu(); return; }
  if (menu || !$('modal').hidden) return; if (c === 'KeyB') return B ? closeBuild() : openBuild(); if (B) { if (c === 'KeyX') { B.tool = B.tool === 'remove' ? 'place' : 'remove'; ui.build(B); } return; }
  const n = /^(?:Digit|Numpad)([1-3])$/.exec(c); if (n) ui.pick(n[1] - 1); else if (c === 'Space') cmd({ c: 'boost' }); else if (c === 'KeyR') cmd({ c: 'ult' }); else if (c === 'KeyF') { if ($('shop').hidden) cmd({ c: 'use' }); else $('shop').hidden = true; } else if (/^Digit[4-9]$/.test(c)) ui.useItem(c[5] - 4);
});
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); if (ui.solo && mode === 'game' && !B && !menu && !ended && conn?.local && !document.hasFocus() && document.hidden) openMenu(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && ui.solo && !B && !menu) openMenu(); });
addEventListener('resize', () => view.resize());

let last = performance.now(), li = '', lt = 0, mt = 0;
function input(now) {
  const k = (...a) => a.some((c) => keys.has(c)); let r = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0) || stick.mx, f = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0) || stick.my; const L = Math.hypot(r, f); if (L > 1) { r /= L; f /= L; } if (B) r = f = 0;
  const y = view.yaw, s = Math.sin(y), c = Math.cos(y), m = { t: 'in', mx: +(r * c - f * s).toFixed(2), mz: +(-r * s - f * c).toFixed(2) }, h = `${m.mx},${m.mz}`; if (h !== li && now - lt > 45) { li = h; lt = now; conn.send(m); }
}
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (conn) { if (mode === 'game') { if (!B) view.yaw += ((keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0)) * dt * 2; input(now); if (conn.local) conn.paused = !!(B || menu || !$('shop').hidden || (ui.me?.cards && ui.me.state === 'alive')); } conn?.update(dt); }
  if (mode === 'title') view.yaw += dt * 0.05; view.frame(now, dt); if (mode === 'game' && snap && now - mt > 200) { mt = now; view.minimap($('mini'), snap); }
}
drawClasses(); demo(); requestAnimationFrame(loop);
hasServer().then((ok) => { $('online').hidden = !ok; $('offline').hidden = ok; });
window.__game = () => ({ conn, ui, view, snap });
