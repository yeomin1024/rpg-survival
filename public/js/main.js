// VERSION: v8.0.0 — 2026-12-29 — 직업 선택·필살기 삭제, 누르고 있는 부스터, 커서 조준, 정비 화면 사거리 표시
import { View } from './render.js';
import { thumbs } from './models.js';
import { UI, $, esc } from './ui.js';
import { LocalConn, WsConn, hasServer } from './net.js';
import * as audio from './audio.js';
import { BOXES, PARTS, PART_KEYS, ITEM_KEYS, SAFE, RULES, ST, LOOKS, FUSE, STAGE_AT, STAGE_NAMES, VERSION, fmtTime } from '../shared/data.js';
import { log, setLogLevel } from '../shared/log.js';

const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* 저장 불가 */ } } };
setLogLevel(store.get('logLevel') || 'WARN');
const touch = matchMedia('(pointer:coarse)').matches;
let conn = null, snap = null, you = 0, mode = 'title', B = null, menu = false, ended = false, view;
const keys = new Set(), stick = { id: null, x: 0, y: 0, mx: 0, my: 0 };
const cmd = (m) => conn?.send({ ...m, t: 'cmd' });
const ui = new UI(cmd);

try { view = new View($('game'), $('over'), touch); ui.th = thumbs(PART_KEYS, [...ITEM_KEYS, ...Object.keys(BOXES), 'coin']); } catch (e) { log.error('RENDER', { event: 'webgl_failed', error: e.message, next: '브라우저의 하드웨어 가속(WebGL)을 켜세요' }); $('err').textContent = '3D 화면을 열지 못했습니다. 브라우저에서 하드웨어 가속(WebGL)을 켠 뒤 새로고침해 주세요.'; $('solo').disabled = true; throw e; }

// ── 시작 화면
$('nick').value = store.get('nick') || ''; $('nick').oninput = () => store.set('nick', $('nick').value);
const nick = () => $('nick').value.trim() || '모험가';
function show(m) { mode = m; $('title').hidden = m !== 'title'; $('lobby').hidden = m !== 'lobby'; $('hud').hidden = m !== 'game'; if (m !== 'game') { $('build').hidden = true; $('shop').hidden = true; B = null; view.build = null; } }
function drop() { conn?.close(); conn = null; snap = null; ended = false; menu = false; ui.reset(); view.reset(); $('modal').hidden = true; }
function demo() { drop(); show('title'); audio.setMode('calm'); conn = new LocalConn(onMsg, { name: 'A', difficulty: 'easy', allBots: true }); for (let i = 0; i < 1500; i++) { conn.game.step(); conn.game.flushEvents(); } view.zoom = 1.5; }
function solo() { drop(); ui.solo = true; show('game'); audio.unlock(); audio.setMode('fight'); view.zoom = 1; view.behind = true; conn = new LocalConn(onMsg, { name: nick(), difficulty: $('diff').value }); }
$('solo').onclick = solo;
function online(first) {
  drop(); audio.unlock(); ui.solo = false; $('err').textContent = '';
  conn = new WsConn(onMsg, (s) => { if (s === 'lost') { demo(); $('err').textContent = '서버와 연결이 끊겼습니다. 다시 시도해 주세요.'; } else if (s === 'retry') ui.event({ e: 'msg', m: '연결이 끊겨 다시 접속하는 중입니다', k: 'warn' }); }); conn.send(first);
}
$('create').onclick = () => online({ t: 'create', name: nick(), diff: $('diff').value });
$('join').onclick = () => { if (!/^\d{4}$/.test($('code').value)) { $('err').textContent = '방 번호 4자리를 입력해 주세요.'; return; } online({ t: 'join', code: $('code').value, name: nick() }); };
$('lstart').onclick = () => conn.send({ t: 'start' }); $('lleave').onclick = () => demo();

function onMsg(m) {
  if (m.t === 'snap') {
    if (!conn) return; snap = m; view.onSnap(m); if (m.me) ui.full(m.me, m.names);
    view.events(m.ev, mode === 'game' ? audio.sfx : () => {});
    if (mode !== 'game') return;
    ui.gold = m.my.gold; for (const e of m.ev) { if (e.e === 'open') { if (e.k === 'shop') openShop(); else openBuild(); } ui.event(e); } ui.update(m); if (!$('shop').hidden && (m.P[you][7] !== SAFE || ui.lg !== ui.gold)) { ui.lg = ui.gold; if (m.P[you][7] === SAFE) ui.shop(); else $('shop').hidden = true; }
    audio.setMode(m.P[m.cam][7] === SAFE ? 'calm' : 'fight'); ui.gate(m); if (B) { view.build.hp = m.my.hp; B.wr = m.my.wr; if (m.me || B.gold !== m.my.gold) { B.gold = m.my.gold; B.st = ui.me.st; ui.build(B); } }
    if (ui.me && !ended && ui.me.state === 'dead') { ended = true; closeBuild(); $('shop').hidden = true; setTimeout(() => mode === 'game' && ended && result(), 1400); } else if (ended && ui.me.state === 'alive') { ended = false; $('modal').hidden = true; view.behind = true; }
  } else if (m.t === 'start') { you = m.you; ui.you = you; if (m.multi) { ui.solo = false; ended = false; view.reset(); ui.reset(); $('modal').hidden = true; show('game'); audio.setMode('fight'); view.zoom = 1; view.behind = true; } }
  else if (m.t === 'lobby') { show('lobby'); $('modal').hidden = true; $('lcode').textContent = m.code; $('slots').innerHTML = m.slots.map((s, i) => `<li><img src="${ui.th.core}" alt="" style="width:40px;height:40px"><b>${esc(s.name)}</b>${i === m.you ? ' (나)' : ''}</li>`).join(''); $('lstart').hidden = m.you !== 0; $('lwait').hidden = m.you === 0; }
  else if (m.t === 'err') { demo(); $('err').textContent = m.m; }
}

// ── 창
function modal(html) { $('modal').firstElementChild.innerHTML = html; $('modal').hidden = false; }
function help() {
  modal(`<h2>조작법과 규칙</h2><table>
<tr><th>운전</th><td>${touch ? '화면 왼쪽을 누른 채 밀기' : 'WASD 또는 방향키'}. 몸을 돌리지 않고 앞뒤좌우 어디로든 바로 움직입니다. 기지 앞면은 보는 방향을 향합니다</td></tr>
<tr><th>시점</th><td>${touch ? '화면 오른쪽을 좌우로 끌면 돌아가고, 두 손가락으로 거리와 높이를 조절합니다' : '커서를 좌우로 움직이면 돌아갑니다. 커서를 화면 양옆 끝에 두면 계속 돕니다. Q·E로도 돌립니다. 스크롤로 거리와 높이를 조절합니다'}.</td></tr>
<tr><th>공격</th><td>무기는 사거리 안에 적이 있으면 스스로 쏩니다. <b>히트스캔</b>(${PART_KEYS.filter((k) => PARTS[k].scan).map((k) => PARTS[k].name).join(', ')})과 근거리 무기는 쏘는 즉시 맞습니다. 적을 ${touch ? '누르면' : '클릭하면'} 그 대상만 공격하고, 빈 땅을 ${touch ? '누르면' : '클릭하면'} 풀립니다.<br><b>발사체</b>(${PART_KEYS.filter((k) => PARTS[k].pj).map((k) => PARTS[k].name).join(', ')})는 ${touch ? '화면 오른쪽을 누르고 있는 곳으로 날아가고(손을 떼면 가까운 적을 겨눕니다)' : '커서가 있는 곳으로 날아가고'} 부딪혀야 피해를 줍니다. 처음 부딪힌 상대가 맞습니다. ${touch ? '' : '마우스를 누르고 있으면 적이 없어도 쏩니다.'}</td></tr>
<tr><th>부스터${touch ? '' : ' (Space)'}</th><td>${touch ? '버튼을' : 'Space를'} 누르고 있는 동안 게이지를 쓰며 빨라집니다. 레벨이 낮을수록 게이지를 적게 쓰고 더 빠릅니다. 다 쓰면 조금 찰 때까지 쓸 수 없습니다. 기지 무게가 ${RULES.ramMass} 이상이면 들이받아 피해를 줍니다. 가벼우면 밀어내기만 합니다.</td></tr>
<tr><th>무기</th><td>무작위 무기 ${RULES.guns}개로 시작합니다. 무기가 모두 부서지면 ${RULES.rearm}초 뒤 무작위로 ${RULES.guns}개를 다시 받습니다. 레벨 20까지는 부서진 무기가 저절로 돌아옵니다.</td></tr>
<tr><th>성장</th><td>레벨이 오르면 강화가 하나씩 저절로 적용되고 기지가 커집니다. 10레벨마다 외형이 바뀝니다: ${LOOKS.join(', ')}. 낮은 레벨일수록 빠르고 사거리가 깁니다. 레벨마다 무게 한도가 있습니다. 단계는 ${STAGE_NAMES.map((n, i) => `${n} ${STAGE_AT[i]}${STAGE_AT[i + 1] ? `~${STAGE_AT[i + 1] - 1}` : '~'}`).join(', ')}입니다.</td></tr>
<tr><th>합성</th><td>같은 등급의 같은 무기·유틸을 모으면 등급이 오릅니다. 필요한 수는 ${[1, 2, 3, 4].map((l) => `${l}→${l + 1}등급 ${FUSE.n[l]}개${FUSE.gold[l] ? `(돈 ${FUSE.gold[l]})` : ''}`).join(', ')}이고, 레벨 10까지는 돈이 들지 않습니다. 등급이 오르면 피해와 함께 발사체의 탄속이 오르고, 3등급과 5등급에서 탄이 한 발씩 늘어납니다. 5등급 무기에 같은 무기 3등급을 겹치면 연마되어 피해가 ${RULES.polV * 100}%씩 오릅니다(최대 ${RULES.polMax}번).</td></tr>
<tr><th>꾸러미${touch ? '' : ' (F)'}</th><td>맵에 놓인 중간몹·보스 꾸러미를 풀면 몬스터가 나옵니다. 꾸러미마다 단계가 있어 레벨이 맞아야 풀 수 있고, 20초 동안은 푼 사람만 전리품을 줍습니다. 잡으면 랜덤상자를 줍니다. 상자는 부품이 나오는 기지 강화 상자와 아이템이 나오는 1회용 상자가 번갈아 나옵니다.</td></tr>
<tr><th>근거리 무기</th><td>${PART_KEYS.filter((k) => PARTS[k].mel).map((k) => PARTS[k].name).join(', ')}. 가까이 붙어야 하는 대신 원거리 무기보다 훨씬 튼튼하고 강합니다.</td></tr>
<tr><th>안전구역${touch ? '' : ' (T)'}</th><td>${touch ? '안전구역 버튼을' : 'T를'} 누르면 ${RULES.warpT}초 뒤에 이동합니다. 다른 유저를 공격하거나 공격받은 뒤 ${ST.calm[0]}~${ST.calm[4]}초(레벨이 높을수록 길어짐)가 지나야 하고, 이동하는 중에 싸움이 나면 취소됩니다. 몬스터와 싸우는 것은 괜찮습니다. 안에서는 아바타로 걸어 다니며 상점을 이용하고, 다시 누르면 떠났던 자리로 돌아갑니다. 한 번에 ${RULES.loungeT / 60}분까지 머물 수 있습니다.</td></tr>
<tr><th>함정</th><td>지뢰, 용암, 감전탑은 범위 피해를 줍니다. 몬스터를 끌어들여 맞힐 수도 있습니다.</td></tr>
<tr><th>아이템${touch ? '' : ' (1~6)'}</th><td>한 번 쓰면 사라집니다. 간이 안전구역 안에서는 공격받지 않습니다.</td></tr>
<tr><th>조립${touch ? '' : ' (B)'}</th><td>싸우는 중에도 어디서나 할 수 있습니다. ${ui.solo ? '조립하는 동안 게임이 멈춥니다.' : '조립하는 동안에도 공격받습니다.'} 부품을 고르고 차의 원하는 면을 누르면 붙습니다. 바퀴는 누른 칸 아래에 붙습니다. 본체와 바퀴는 부서지지 않고, 코어는 본체 크기의 정육면체 안에 둡니다. 코어와 연결이 끊긴 부분은 무너져 떨어집니다. 빨갛게 깜박이는 부품은 곧 부서집니다. 코어는 잠시 맞지 않으면 서서히 회복합니다. 무기를 둘러싼 26칸에 블록을 놓으면 한 칸마다 그 무기가 받는 피해가 ${RULES.cover * 100}% 줄지만(최대 ${RULES.coverMax * 100}%), 같은 높이의 블록은 그 방향의 사거리를 가립니다. 박격포 같은 곡사와 둘레 공격은 가리지 않습니다. 떨어진 부품은 나는 ${RULES.dropLock}초 뒤, 상대는 바로 주울 수 있습니다.</td></tr>
<tr><th>각성</th><td>${PART_KEYS.filter((k) => PARTS[k].evo).map((k) => `${PARTS[k].name}+${PARTS[PARTS[k].evo].name}=${PARTS[k].evoName}`).join(', ')}. 무기가 3등급 이상이고 두 부품이 맞닿아야 합니다.</td></tr>
<tr><th>무한 모드</th><td>맵의 양쪽 끝은 이어져 있어 한 방향으로 계속 갈 수 있습니다. 끝이 없습니다. 오래 살아남을수록 주위 몬스터가 강해집니다. 코어가 부서지면 모든 부품과 아이템을 떨어뜨리고 레벨 1부터 다시 시작합니다. ${RULES.kingAt / 60}분에 폐허의 왕이 깨어나고, 가장 큰 피해를 준 사람이 왕관과 보물을, 5% 넘게 피해를 준 사람은 고급 상자를 얻습니다. 다른 유저는 시작부터 언제든 공격할 수 있지만, 나보다 레벨이 낮은 상대에게는 피해가 줄어듭니다. ${RULES.lootGap}레벨 넘게 낮은 상대의 전리품은 주울 수 없고, 거듭 잡으면 약탈자로 표시되어 위치가 알려지고 현상금이 걸립니다. 안전구역 안에서만 서로 공격하지 못합니다.</td></tr>
</table><div class="row"><button data-m="close" class="big">닫기</button></div>`);
}
function openMenu() { if (mode !== 'game' || ended) return; menu = true; modal(`<h2>${ui.solo ? '일시 정지' : '메뉴'}</h2><p class="note">폐허의 왕관 ${VERSION}</p><div class="row"><button data-m="close" class="big">계속하기</button><button data-m="help">조작법과 규칙</button><button data-m="sound">소리 ${audio.isOn() ? '끄기' : '켜기'}</button><button data-m="quit">처음 화면으로</button></div>`); }
function result() {
  const m = ui.me, life = snap.my.life, best = Number(store.get('best')) || 0; closeBuild(); menu = false; if (life > best) store.set('best', life);
  modal(`<h2>코어가 파괴되었습니다</h2><p class="note">${life > best ? '최고 기록입니다! ' : `최고 기록 ${fmtTime(best)}. `}레벨 1, 기본 기지로 처음부터 다시 시작합니다.</p><table>
<tr><th>생존 시간</th><td>${fmtTime(life)}</td></tr><tr><th>격파</th><td>몬스터 ${m.kills}마리, 차량 ${m.pk}대, 최다 연속 ${m.koBest}마리</td></tr><tr><th>꾸러미 우두머리</th><td>${m.cleared}마리</td></tr><tr><th>왕관</th><td>${m.crowns}개</td></tr><tr><th>총 피해량</th><td>${m.dealt.toLocaleString()}</td></tr><tr><th>레벨</th><td>${m.n + 1}</td></tr></table>
<div class="row"><button data-m="${ui.solo ? 'retry' : 'respawn'}" class="big">처음부터 다시</button><button data-m="quit">처음 화면으로</button></div>`);
  audio.sfx('pdie');
}
$('modal').onclick = (e) => {
  const a = e.target.closest('[data-m]')?.dataset.m; if (!a) return; audio.sfx('ui');
  if (a === 'close') { $('modal').hidden = true; menu = false; } else if (a === 'help') help(); else if (a === 'sound') { audio.toggle(); openMenu(); } else if (a === 'quit') demo(); else if (a === 'retry') solo(); else if (a === 'respawn') cmd({ c: 'respawn' });
};
$('help1').onclick = help; $('menu').onclick = () => { if (ended) { $('modal').hidden = false; result(); } else openMenu(); };

// ── 조립
function openShop() { $('shop').hidden = false; ui.lg = ui.gold; ui.shop(); audio.sfx('open'); }
$('shop').onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; const q = b.dataset; if (q.s === 'close') { $('shop').hidden = true; return; } if (q.s === 'sell') cmd({ c: 'sell', k: q.k, lv: +q.lv }); else cmd({ c: 'buy', s: q.s, k: q.k, i: +q.i }); };
function openBuild() { if (mode !== 'game' || B || !ui.me || ui.me.state !== 'alive' || ended) return; $('shop').hidden = true; B = view.build = { sel: null, tool: 'place', at: null, gold: snap.my.gold, hp: snap.my.hp, wr: snap.my.wr, st: ui.me.st, range: true }; { const c = view.cars.get(you); view.orbit.d = Math.min(40, 8 + (c?.R || 1) * 2.4 + (c?.H || 1)); } view.orbit.yaw = (snap.P[you][7] === SAFE ? Math.PI : snap.P[you][3]) + 0.75; $('build').hidden = false; $('hud').hidden = true; cmd({ c: 'build', on: true }); ui.build(B); audio.sfx('open'); }
function closeBuild() { if (!B) return; B = view.build = null; view.first = true; $('build').hidden = true; if (mode === 'game') $('hud').hidden = false; cmd({ c: 'build', on: false }); }
$('btools').onclick = (e) => { const a = e.target.closest('[data-b]')?.dataset.b; if (!a) return; if (a === 'close') closeBuild(); else if (a === 'remove') { B.tool = B.tool === 'remove' ? 'place' : 'remove'; ui.build(B); } else if (a === 'range') { B.range = B.range === false; ui.build(B); } else if (a === 'auto') cmd({ c: 'auto', on: !ui.me.auto }); else cmd({ c: a }); };
$('bparts').onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; B.sel = { k: b.dataset.k, lv: +b.dataset.lv }; B.tool = 'place'; ui.build(B); audio.sfx('ui'); };
// 달린 부품을 가리키면 사거리·보호·합성 상태를 알려 준다
function hover() { const o = B.at?.on, h = o && o.k !== 'body' ? `${o.x},${o.y},${o.z}` : ''; if (h === B.hv) return; B.hv = h; if (h) $('binfo').textContent = ui.partInfo(o, view.cars.get(you).map); else ui.build(B); }
function buildTap(x, y, rm) {
  const h = (B.at = view.rayCell(x, y)); if (!h) return; if (touch) hover();
  if (rm || B.tool === 'remove') { if (h.on.k === 'body') return; audio.sfx('build'); return cmd({ c: 'remove', x: h.on.x, y: h.on.y, z: h.on.z }); }
  const s = B.sel, fuse = h.on.k === s.k && h.on.lv === s.lv && ['weapon', 'util'].includes(PARTS[s.k].type) && s.lv < RULES.maxLv || (h.on.k === s.k && h.on.lv === RULES.maxLv && s.lv === 3 && PARTS[s.k].dmg), [a, b, c] = fuse ? [h.on.x, h.on.y, h.on.z] : view.target(h, s.k); cmd({ c: 'place', k: s.k, lv: s.lv, x: a, y: b, z: c });
}
$('qbuild').onclick = openBuild; { const q = $('qboost'), up = () => { hold = false; }; q.onpointerdown = (e) => { q.setPointerCapture(e.pointerId); hold = true; cmd({ c: 'boost' }); }; q.onpointerup = q.onpointercancel = q.onlostpointercapture = up; } $('gate').onclick = () => cmd({ c: snap?.my.wp > 0 ? 'warp' : 'use' }); $('qwarp').onclick = () => cmd({ c: 'warp' });

// ── 입력
let hold = false;                                                // 부스터 버튼을 누르고 있는가
const ptr = new Map(), cv = $('game'); cv.oncontextmenu = (e) => e.preventDefault();
cv.onpointerdown = (e) => { audio.unlock(); document.activeElement?.blur?.(); if (mode !== 'game') return; cv.setPointerCapture(e.pointerId); const q = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, b: e.button, moved: false, t: e.pointerType }; ptr.set(e.pointerId, q); if (!B && e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.6 && stick.id === null) { stick.id = e.pointerId; stick.x = q.x; stick.y = q.y; stick.mx = stick.my = 0; const s = $('stick'); s.hidden = false; s.style.left = `${q.x}px`; s.style.top = `${q.y}px`; s.firstElementChild.style.translate = '0 0'; } };
cv.onpointermove = (e) => {
  const q = ptr.get(e.pointerId); if (e.pointerType === 'mouse' && !B) return; if (B && e.pointerType === 'mouse' && (!q || !q.moved)) { B.at = view.rayCell(e.clientX, e.clientY); hover(); } if (!q) return;
  const dx = e.clientX - q.x, dy = e.clientY - q.y; if (Math.hypot(e.clientX - q.sx, e.clientY - q.sy) > 7) q.moved = true;
  if (e.pointerId === stick.id) { const a = e.clientX - stick.x, b = e.clientY - stick.y, L = Math.hypot(a, b) || 1, m = Math.min(52, L); if (L > 8) q.moved = true; stick.mx = (a / L) * (m / 52); stick.my = (-b / L) * (m / 52); $('stick').firstElementChild.style.translate = `${(a / L) * m}px ${(b / L) * m}px`; q.x = e.clientX; q.y = e.clientY; return; }
  if (!q.moved) return; const o = view.orbit;
  if (B && ptr.size === 2) { const p = [...ptr.entries()].find(([i]) => i !== e.pointerId)[1], d0 = Math.hypot(q.x - p.x, q.y - p.y), d1 = Math.hypot(e.clientX - p.x, e.clientY - p.y); o.d = Math.max(6, Math.min(90, o.d * (d0 / Math.max(1, d1)))); }
  else if (B) { o.yaw -= dx * 0.008; o.pitch = Math.max(-0.8, Math.min(1.45, o.pitch + dy * 0.007)); } else if ([...ptr.keys()].filter((i) => i !== stick.id).length === 2) { const p = [...ptr.entries()].find(([i]) => i !== e.pointerId && i !== stick.id)[1]; zoomBy(Math.hypot(q.x - p.x, q.y - p.y) / Math.max(1, Math.hypot(e.clientX - p.x, e.clientY - p.y))); }
  else { view.yaw -= dx * 0.006; view.dragT = performance.now(); }
  q.x = e.clientX; q.y = e.clientY;
};
cv.onpointerup = cv.onpointercancel = (e) => { const q = ptr.get(e.pointerId); ptr.delete(e.pointerId); if (e.pointerId === stick.id) { stick.id = null; stick.mx = stick.my = 0; $('stick').hidden = true; } if (q && !q.moved && B && e.type === 'pointerup') buildTap(e.clientX, e.clientY, q.b === 2); else if (q && !B && mode === 'game' && e.type === 'pointerup' && q.b === 0 && (!q.moved || q.t === 'mouse')) aim(e.clientX, e.clientY, q.t !== 'mouse'); };
cv.onwheel = (e) => { e.preventDefault(); const k = e.deltaY > 0 ? 1.1 : 0.91; if (B) view.orbit.d = Math.max(6, Math.min(90, view.orbit.d * k)); else if (mode === 'game') zoomBy(k); };
// 클릭한 몬스터나 상대 기지만 공격. 빈 곳이면 풀린다
function aim(x, y, finger) { const h = view.pick(x, y, finger ? 26 : 16); if (h) { cmd({ c: 'target', k: h[0], id: h[1] }); audio.sfx('ui'); } else if (snap?.my.tg) cmd({ c: 'target', k: 'none' }); }
// 커서로 시점 회전: 좌우로 움직인 만큼 돌고(높이는 스크롤), 양옆 끝에 두면 계속 돈다. 버튼 위에서는 멈춘다
let mx0 = null, edge = 0; const looking = () => mode === 'game' && !B && !menu && !ended && $('modal').hidden && $('shop').hidden;
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return; const on = looking(), over = e.target === cv; view.mouse = on && over ? [e.clientX, e.clientY] : null; const u = (e.clientX / innerWidth) * 2 - 1; edge = on && over && Math.abs(u) > 0.8 ? Math.sign(u) * ((Math.abs(u) - 0.8) / 0.2) : 0;
  if (on && mx0) { view.yaw -= (clampD(e.clientX - mx0[0]) / innerWidth) * 2.6; } mx0 = [e.clientX, e.clientY];
});
const clampD = (v) => Math.max(-160, Math.min(160, v));
document.documentElement.addEventListener('pointerleave', () => { mx0 = null; edge = 0; view.mouse = null; });
function zoomBy(k) { view.zoom = Math.max(0.45, Math.min(4, view.zoom * k)); }
addEventListener('keydown', (e) => {
  if (/INPUT|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || mode !== 'game') return; const c = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c)) e.preventDefault(); if (e.repeat) return; audio.unlock(); keys.add(c);
  if (c === 'Escape') { if (!$('shop').hidden) $('shop').hidden = true; else if (B) closeBuild(); else if (menu) { $('modal').hidden = true; menu = false; } else openMenu(); return; }
  if (menu || !$('modal').hidden) return; if (c === 'KeyB') return B ? closeBuild() : openBuild(); if (B) { if (c === 'KeyX') { B.tool = B.tool === 'remove' ? 'place' : 'remove'; ui.build(B); } return; }
  if (c === 'Space') cmd({ c: 'boost' }); else if (c === 'KeyT') { $('shop').hidden = true; cmd({ c: 'warp' }); } else if (c === 'KeyF') { if ($('shop').hidden) cmd({ c: 'use' }); else $('shop').hidden = true; } else if (/^Digit[1-6]$/.test(c)) ui.useItem(c[5] - 1);
});
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); if (ui.solo && mode === 'game' && !B && !menu && !ended && conn?.local && !document.hasFocus() && document.hidden) openMenu(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && ui.solo && !B && !menu) openMenu(); });
addEventListener('resize', () => view.resize());

let last = performance.now(), li = '', lt = 0, mt = 0;
function input(now) {
  const k = (...a) => a.some((c) => keys.has(c)); let r = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0) || stick.mx, f = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0) || stick.my; const L = Math.hypot(r, f); if (L > 1) { r /= L; f /= L; } if (B) r = f = 0;
  // 조준점: 마우스는 커서, 휴대폰은 오른쪽을 누르고 있는 손가락. 없으면 엔진이 가까운 적을 겨눈다
  const fg = [...ptr.entries()].find(([i, q]) => i !== stick.id && (q.t !== 'mouse' || q.b === 0))?.[1], at = B || snap?.P[you]?.[7] === SAFE ? null : view.mouse || (fg && fg.t !== 'mouse' ? [fg.x, fg.y] : null), aimP = at && view.aimAt(...at);
  const y = view.yaw, s = Math.sin(y), c = Math.cos(y), m = { t: 'in', mx: +(r * c - f * s).toFixed(2), mz: +(-r * s - f * c).toFixed(2), a: +Math.atan2(-s, -c).toFixed(2), ...(aimP ? { ax: +aimP[0].toFixed(1), az: +aimP[1].toFixed(1) } : {}), ...((keys.has('Space') || hold) && !B ? { b: 1 } : {}), ...(fg && aimP ? { f: 1 } : {}) }, h = JSON.stringify(m); if (h !== li && now - lt > 45) { li = h; lt = now; conn.send(m); }
}
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (conn) { if (mode === 'game') { const t = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0); if (!B && t) view.yaw += t * dt * 2; if (edge && looking()) view.yaw -= edge * dt * 2.4; input(now); if (conn.local) conn.paused = !!(B || menu || !$('shop').hidden); } conn?.update(dt); }
  if (mode === 'title') view.yaw += dt * 0.05; view.frame(now, dt); if (mode === 'game' && snap && now - mt > 200) { mt = now; view.minimap($('mini'), snap); }
}
demo(); requestAnimationFrame(loop);
hasServer().then((ok) => { $('online').hidden = !ok; $('offline').hidden = ok; });
window.__game = () => ({ conn, ui, view, snap });
