// VERSION: v10.0.0 — 2026-12-31 — 기지 레벨업·능력·점수·경험치·특성 버튼, 도움말
import { tx } from './text.js';
import { UI, $, esc } from './ui.js';
import { LocalConn, WsConn, hasServer } from './net.js';
import * as audio from './audio.js';
import { Settings } from './settings.js';
import { Touch, press, watchEdges } from './touch.js';
import { canFull, isFull, isApp, setFull, howTo, here, onFull } from './full.js';
import { BOXES, PART_KEYS, ITEM_KEYS, SAFE, RULES, VERSION, fmtTime, EL, EL_KEYS, STATS, ABIL, SLOT_AT, FORMS, FORM_PAIR, FORM_MUL, formNeed } from '../shared/data.js';
import { log, setLogLevel } from '../shared/log.js';

// 판 고르기: 바다판(sea/boot.js)은 화면·그림을 globalThis.__edition 에 넣고 이 파일을 부른다. 없으면 3D판
const ed = globalThis.__edition ?? { View: (await import('./render.js')).View, ...(({ thumbs, thumb }) => ({ thumbs, thumb }))(await import('./models.js')) };
const { View, thumbs } = ed;

const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* 저장 불가 */ } } };
setLogLevel(store.get('logLevel') || 'WARN');
const touch = matchMedia('(pointer:coarse)').matches;
let conn = null, snap = null, you = 0, mode = 'title', B = null, menu = false, ended = false, view;
const keys = new Set();
const cmd = (m) => conn?.send({ ...m, t: 'cmd' });
const ui = new UI(cmd), cfg = new Settings(store), every = touch ? 2 : 1;   // 휴대폰은 2틱마다 화면 정보를 만든다. 움직임은 보간하므로 똑같이 부드럽다

try { view = new View($('game'), $('over'), touch); ui.th = thumbs(PART_KEYS, [...ITEM_KEYS, ...Object.keys(BOXES), 'coin']); ui.thumb = ed.thumb; } catch (e) { log.error('RENDER', { event: 'webgl_failed', error: e.message, next: '브라우저의 하드웨어 가속(WebGL)을 켜세요' }); $('err').textContent = tx('화면을 열지 못했습니다. 브라우저에서 하드웨어 가속을 켠 뒤 새로고침해 주세요.'); $('solo').disabled = true; throw e; }
view.setQuality(cfg.v.q);
// 위쪽 여백: 앱의 닫기·공유 줄에 가려진 만큼 자동으로 비키고, 설정에서 더 내릴 수 있다
const css = (k, v) => document.documentElement.style.setProperty(k, `${v}px`), topGap = () => css('--ut', cfg.v.top); topGap();
if (touch) watchEdges($('game'), (t, b) => { css('--ct', t); css('--cb', b); });

// ── 시작 화면
$('nick').value = store.get('nick') || ''; $('nick').oninput = () => store.set('nick', $('nick').value);
const nick = () => $('nick').value.trim() || tx('모험가');
function show(m) { mode = m; $('title').hidden = m !== 'title'; $('lobby').hidden = m !== 'lobby'; $('hud').hidden = m !== 'game'; if (m !== 'game') { $('build').hidden = true; $('shop').hidden = true; B = null; view.build = null; } }
function drop() { conn?.close(); conn = null; snap = null; ended = false; menu = false; ui.reset(); view.reset(); tc.reset(); $('modal').hidden = true; setOn = false; }
function demo() { drop(); show('title'); audio.setMode('calm'); conn = new LocalConn(onMsg, { name: 'A', difficulty: 'easy', allBots: true, every: 2, hull: ed.hull }); const g = conn.game, t = performance.now(); for (let i = 0; i < 900 && performance.now() - t < 220; i++) { g.step(); g.flushEvents(); } view.zoom = 1.5; }   // 미리 돌리는 시간을 0.22초로 제한
function solo() { drop(); ui.solo = true; cfg.god = false; cfg.say = ''; show('game'); audio.unlock(); audio.setMode('fight'); view.zoom = 1; view.behind = true; conn = new LocalConn(onMsg, { name: nick(), difficulty: $('diff').value, test: cfg.test, every, hull: ed.hull }); }
$('solo').onclick = () => { autoFull(); solo(); };
function online(first) {
  drop(); audio.unlock(); ui.solo = false; $('err').textContent = '';
  conn = new WsConn(onMsg, (s) => { if (s === 'lost') { demo(); $('err').textContent = tx('서버와 연결이 끊겼습니다. 다시 시도해 주세요.'); } else if (s === 'retry') ui.event({ e: 'msg', m: '연결이 끊겨 다시 접속하는 중입니다', k: 'warn' }); }); conn.send(first);
}
$('create').onclick = () => { autoFull(); online({ t: 'create', name: nick(), diff: $('diff').value, hull: ed.hull }); };
$('join').onclick = () => { if (!/^\d{4}$/.test($('code').value)) { $('err').textContent = tx('방 번호 4자리를 입력해 주세요.'); return; } autoFull(); online({ t: 'join', code: $('code').value, name: nick() }); };
$('lstart').onclick = () => conn.send({ t: 'start' }); $('lleave').onclick = () => demo();

function onMsg(m) {
  if (m.t === 'snap') {
    if (!conn) return; snap = m; view.onSnap(m); if (m.me) ui.full(m.me, m.names);
    view.events(m.ev, mode === 'game' ? audio.sfx : () => {});
    if (mode !== 'game') return;
    ui.gold = m.my.gold; for (const e of m.ev) { if (e.e === 'open') { if (e.k === 'shop') openShop(); else openBuild(); } if (e.e === 'msg' && setOn) { cfg.say = tx(esc(e.m)); const s = $('setsay'); if (s) s.innerHTML = cfg.say; } if ((e.e === 'feed' || e.e === 'trait') && B?.sel) { B.sel = e.at ? { x: e.at[0], y: e.at[1], z: e.at[2] } : { k: e.k, lv: e.lv, mx: e.mx, xp: e.xp }; if (e.up) B.mode = ''; } ui.event(e); } ui.update(m); if (setOn && m.me) openSet(); if (!$('shop').hidden && (m.P[you][7] !== SAFE || ui.lg !== ui.gold)) { ui.lg = ui.gold; if (m.P[you][7] === SAFE) ui.shop(); else $('shop').hidden = true; }
    audio.setMode(m.P[m.cam][7] === SAFE ? 'calm' : 'fight'); ui.gate(m); if (B) { B.hp = m.my.hp; if (m.me || B.gold !== m.my.gold) { B.gold = m.my.gold; ui.build(B); } else ui.hp(B); }
    if (ui.me && !ended && ui.me.state === 'dead') { ended = true; closeBuild(); $('shop').hidden = true; setTimeout(() => mode === 'game' && ended && result(), 1400); } else if (ended && ui.me.state === 'alive') { ended = false; $('modal').hidden = true; view.behind = true; }
  } else if (m.t === 'start') { you = m.you; ui.you = you; if (m.multi) { ui.solo = false; ended = false; view.reset(); ui.reset(); $('modal').hidden = true; show('game'); audio.setMode('fight'); view.zoom = 1; view.behind = true; } }
  else if (m.t === 'lobby') { show('lobby'); $('modal').hidden = true; $('lcode').textContent = m.code; $('slots').innerHTML = m.slots.map((s, i) => `<li><b>${esc(s.name)}</b>${i === m.you ? ' (나)' : ''}</li>`).join(''); $('lstart').hidden = m.you !== 0; $('lwait').hidden = m.you === 0; }
  else if (m.t === 'err') { demo(); $('err').textContent = tx(m.m); }
}

// ── 창
let setOn = false;                                                  // 설정 창이 열려 있는지
function modal(html) { setOn = false; $('modal').firstElementChild.className = 'frame'; $('modal').firstElementChild.innerHTML = tx(html); $('modal').hidden = false; }
function help() {
  modal(`<h2>조작법과 규칙</h2><table>
${ed.help?.drive ?? `<tr><th>운전</th><td>${touch ? '오른쪽 아래 방향패드' : 'WASD 또는 방향키'}. 몸을 돌리지 않고 앞뒤좌우 어디로든 바로 움직입니다. 기지 앞면은 보는 방향을 향합니다</td></tr>`}
${ed.help?.view ?? `<tr><th>시점</th><td>${touch ? '패드 밖의 화면을 좌우로 끌면 돌아가고, 위아래로 끌거나 두 손가락을 벌리고 오므리면 거리와 높이가 바뀝니다. 옆으로 이동하면 시점이 천천히 따라옵니다. 시점 속도와 따라가기는 설정에서 바꿉니다' : '커서를 좌우로 움직이면 돌아갑니다. 커서를 화면 양옆 끝에 두면 계속 돕니다. Q·E로도 돌립니다. 스크롤로 거리와 높이를 조절합니다'}.</td></tr>`}
<tr><th>공격</th><td>무기는 스스로 쏩니다. 몬스터나 상대 기지를 ${touch ? '누르면' : '클릭하면'} 그 대상만 공격하고, 빈 땅을 ${touch ? '누르면' : '클릭하면'} 풀립니다. 대상이 쓰러지거나 멀어져도 풀립니다. 기지 무게가 ${RULES.ramMass} 이상이면 들이받아도 피해를 줍니다. 가벼우면 밀어내기만 합니다. 몬스터는 쫓아오지 않고 자기 자리에서 가까이 온 상대만 공격합니다. 잡으면 돈을 얻고, 가끔 전리품이 나옵니다.</td></tr>
<tr><th>스킬</th><td>${touch ? '왼쪽 아래 버튼. 이동하면서도 누를 수 있습니다' : 'Space, R'}. 돌진은 누르고 있는 동안 움직이는 방향으로 빨라지고 게이지가 줄어듭니다. 손을 떼면 다시 찹니다. 가벼울수록, 부스터 부품이 많을수록 오래 씁니다. 돌진 효과는 단 유틸마다, 필살기는 단 무기마다 다릅니다. 정비 화면에서 부품을 눌러 고릅니다. 필살기는 적을 때리거나 맞으면 차고, 3초간 무적입니다.</td></tr>
<tr><th>기지 레벨</th><td>돈으로만 올립니다${touch ? '. 돈이 모이면 위쪽 막대를 누르세요' : '(L)'}. 한 레벨마다 칸이 늘고(6, 5, 4, 3, 2칸, 이후 1칸씩), 능력치 점수 1점과 동력원 1개(최대 ${RULES.genMax}개)를 받습니다. 점수로 ${Object.values(STATS).map((q) => q.name).join(', ')} 가운데 하나를 올립니다. 기지 능력(${Object.values(ABIL).map((q) => q.name).join(', ')})은 돈으로 따로 올립니다. 이동 속도와 사거리는 레벨 1에서 가장 좋고 레벨이 오를수록 줄어듭니다. 무게가 기준(레벨 1은 45, 레벨마다 +7)보다 가벼우면 최대 25%까지 더 빨라집니다. 시작할 때 직업과 무기 ${RULES.startGuns}개가 무작위로 정해집니다.</td></tr>
<tr><th>동력원</th><td>무기는 동력원 둘레 ${RULES.genR}칸 안에만 둘 수 있고, 동력원 하나가 무기 ${RULES.genGuns}개까지 감당합니다. 동력원이 부서지면 범위를 벗어난 무기는 멈춥니다. 돈 ${RULES.genCost}으로 다시 놓습니다.</td></tr>
<tr><th>꾸러미${touch ? '' : ' (F)'}</th><td>맵에 놓인 중간몹·보스 꾸러미를 풀면 몬스터가 나옵니다. 1~5단계가 있고, 전투력이 단계 제한보다 높으면 낮은 단계는 풀 수 없습니다. 5단계는 제한이 없습니다. 잡으면 랜덤상자를 줍니다. 상자는 부품이 나오는 기지 강화 상자와 아이템이 나오는 1회용 상자가 번갈아 나옵니다.</td></tr>
<tr><th>무기 레벨</th><td>정비 화면에서 무기를 누르고 경험치를 넣습니다. 돈, 다른 부품, 1회용 아이템을 모두 쓸 수 있습니다. 재료가 돈보다 효율이 좋고 좋은 장비일수록 많이 오릅니다. 레벨마다 피해와 체력이 오르고 특성 점수를 1점 받습니다. ${RULES.wideLv}레벨부터 4칸(2×2)을 차지하고 최고 ${RULES.gunLv}레벨입니다. 유틸은 ${RULES.maxLv}레벨까지입니다. 부스터는 강화되지 않습니다.</td></tr>
<tr><th>특성</th><td>무기 ${SLOT_AT.join(', ')}레벨에 하나씩, 최대 ${SLOT_AT.length}개까지 엽니다. 특성마다 ${RULES.traitMax}단계가 끝입니다. ${EL_KEYS.map((e) => `${EL[e].name}: ${EL[e].d}`).join('. ')}.</td></tr>
<tr><th>변형</th><td>두 특성을 ${FORM_PAIR}단계씩 올리거나 한 특성을 끝까지 올리면 모습과 필살기가 바뀌고 피해가 ${Math.round((FORM_MUL - 1) * 100)}% 오릅니다. ${Object.keys(FORMS).map((k) => `${FORMS[k].name}(${formNeed(k)})`).join(', ')}.</td></tr>
<tr><th>보호막</th><td>기지 보호막은 기지 전체가 받는 피해를, 보호막 부품은 둘레 ${RULES.bubR}칸 안의 부품이 받는 피해를 정해진 양까지 막습니다. 깨지면 ${RULES.domeCd}초 뒤에 다시 켜집니다.</td></tr>
<tr><th>안전구역${touch ? '' : ' (T)'}</th><td>${touch ? '안전구역 버튼을' : 'T를'} 누르면 ${RULES.warpT}초 뒤에 이동합니다. 다른 유저를 공격하거나 공격받은 뒤 ${RULES.calm}초가 지나야 하고, 이동하는 중에 싸움이 나면 취소됩니다. 몬스터와 싸우는 것은 괜찮습니다. 안에서는 아바타로 걸어 다니며 상점을 이용하고, 다시 누르면 떠났던 자리로 돌아갑니다. 한 번에 ${RULES.loungeT / 60}분까지 머물 수 있습니다. 나온 뒤 다시 들어가기까지 레벨 3까지는 대기가 없고, 이후 레벨마다 4초씩 늘어 최대 45초입니다.</td></tr>
<tr><th>설정${touch ? '' : ' (O)'}</th><td>메뉴의 설정에서 화면 품질을 바꿉니다. 혼자 하기에서는 상대 수와 움직임을 정하고 부품과 아이템을 마음대로 얻어 시험할 수 있습니다.</td></tr>
<tr><th>함정</th><td>지뢰, 용암, 감전탑은 범위 피해를 줍니다. 몬스터를 끌어들여 맞힐 수도 있습니다.</td></tr>
<tr><th>아이템${touch ? '' : ' (1~6)'}</th><td>아이템 버튼을 누르면 고르는 창이 열립니다. 한 번 쓰면 사라집니다. 간이 안전구역 안에서는 공격받지 않습니다.</td></tr>
<tr><th>조립${touch ? '' : ' (B)'}</th><td>메뉴의 기지 정비에서 합니다. 싸우는 중에도 어디서나 할 수 있습니다. ${ui.solo ? '조립하는 동안 게임이 멈춥니다.' : '조립하는 동안에도 공격받습니다.'} 위에서 본 배치도에서 부품을 누르면 능력치를 보고 강화하거나 옮기거나 뗄 수 있고, 빈칸을 누르면 놓을 부품을 고릅니다. 한 칸에는 부품 하나만 들어갑니다. ${ed.help?.build ?? ''} 본체와 바퀴는 부서지지 않습니다. 빨갛게 깜박이는 부품은 곧 부서집니다. 선원실은 ${RULES.coreWait}초 동안 맞지 않으면 서서히 회복합니다.</td></tr>
<tr><th>무한 모드</th><td>맵의 양쪽 끝은 이어져 있어 한 방향으로 계속 갈 수 있습니다. 끝이 없습니다. 오래 살아남을수록 주위 몬스터가 강해집니다. 선원실이 부서지면 모든 부품과 아이템을 떨어뜨리고 레벨 1부터 다시 시작합니다. ${RULES.kingAt / 60}분에 폐허의 왕이 깨어나고, 가장 큰 피해를 준 사람이 왕관과 보물을 얻습니다. 다른 유저는 시작부터 언제든 공격할 수 있지만, 나보다 레벨이 낮은 상대에게는 피해가 줄어듭니다. 안전구역 안에서만 서로 공격하지 못합니다.</td></tr>
</table><div class="row"><button data-m="close" class="big">닫기</button></div>`);
}
function openMenu() { if (mode !== 'game' || ended) return; menu = true; modal(`<h2>${ui.solo ? '일시 정지' : '메뉴'}</h2><p class="note">생존 ${fmtTime(snap?.my.life || 0)}, 폐허의 왕관 ${VERSION}${snap?.my && conn?.game?.tested ? ', 테스트 중' : ''}</p><div class="row"><button data-m="close" class="big">계속하기</button><button data-m="build" class="big">기지 정비</button><button data-m="set">설정${ui.solo ? ', 테스트' : ''}</button><button data-m="help">조작법과 규칙</button>${isApp() ? '' : `<button data-m="full">전체 화면${isFull() ? ' 끄기' : ''}</button>`}<button data-m="sound">소리 ${audio.isOn() ? '끄기' : '켜기'}</button><button data-m="quit">처음 화면으로</button></div>`); }
// 설정: 첫 화면과 게임 중 메뉴(O 키)에서 연다. 누를 때마다 다시 그리되 보던 자리는 지킨다
function openSet() {
  const y = setOn ? $('modal').scrollTop : 0; if (mode === 'game') menu = true;
  modal(cfg.html({ game: mode === 'game', solo: mode === 'title' || ui.solo, touch, full: canFull() && !isApp(), flat: view.top, th: ui.th, me: ui.me })); setOn = true; $('modal').firstElementChild.className = 'frame set'; $('modal').scrollTop = y;
}
function setClick(e) {
  const b = e.target.closest('button'); if (!b || !setOn) return false; const q = b.dataset, test = (o) => { if (mode === 'game') cmd({ c: 'test', ...o }); };
  if (q.set) { cfg.set(q.set, q.v); if (q.set === 'q') view.setQuality(q.v); else if (q.set === 'top') topGap(); else if (cfg.test[q.set] !== undefined) test({ a: q.set, v: q.v }); }
  else if (q.foes) setFoes(cfg.v.foes + Number(q.foes));
  else if (q.kind) cfg.kind = q.kind; else if (q.lv) cfg.lv = Number(q.lv); else if (q.mx !== undefined) cfg.mx = q.mx;
  else if (q.act) { const [a, k] = q.act.split(':'); if (a === 'god') cfg.god = !cfg.god; test({ a, k, lv: cfg.lv, mx: cfg.mx, on: cfg.god }); } else return false;
  audio.sfx('ui'); openSet(); return true;
}
function setFoes(n) { n = Math.max(0, Math.min(RULES.maxPlayers - 1, n)); if (n === cfg.v.foes) return; cfg.set('foes', n); if (mode === 'game') cmd({ c: 'test', a: 'foes', n }); }
$('modal').oninput = (e) => { if (e.target.id === 'foes') $('foesN').textContent = e.target.value; };                       // 끄는 동안은 숫자만, 놓으면 적용
$('modal').onchange = (e) => { if (e.target.id === 'foes') { setFoes(Number(e.target.value)); openSet(); } };
function result() {
  const m = ui.me, life = snap.my.life, best = Number(store.get('best')) || 0; closeBuild(); menu = false; const tested = !!conn?.game?.tested, rec = life > best && !tested; if (rec) store.set('best', life);
  modal(`<h2>선원실이 파괴되었습니다</h2><p class="note">${tested ? '테스트 설정을 쓴 판이라 기록에 남지 않습니다. ' : rec ? '최고 기록입니다! ' : `최고 기록 ${fmtTime(best)}. `}레벨 1, 기본 기지로 처음부터 다시 시작합니다.</p><table>
<tr><th>생존 시간</th><td>${fmtTime(life)}</td></tr><tr><th>격파</th><td>몬스터 ${m.kills}마리, 차량 ${m.pk}대, 최다 연속 ${m.koBest}마리</td></tr><tr><th>꾸러미 우두머리</th><td>${m.cleared}마리</td></tr><tr><th>왕관</th><td>${m.crowns}개</td></tr><tr><th>총 피해량</th><td>${m.dealt.toLocaleString()}</td></tr><tr><th>레벨</th><td>${m.n + 1}</td></tr></table>
<div class="row"><button data-m="${ui.solo ? 'retry' : 'respawn'}" class="big">처음부터 다시</button><button data-m="quit">처음 화면으로</button></div>`);
  audio.sfx('pdie');
}
$('modal').onclick = (e) => {
  if (setClick(e)) return;
  const a = e.target.closest('[data-m]')?.dataset.m; if (!a) return; audio.sfx('ui');
  if (a === 'close') { $('modal').hidden = true; menu = setOn = false; if (mode === 'game') autoFull(); } else if (a === 'build') { $('modal').hidden = true; menu = setOn = false; openBuild(); } else if (a === 'set') openSet(); else if (a === 'help') help(); else if (a === 'sound') { audio.toggle(); openMenu(); } else if (a === 'full') fullClick(); else if (a === 'quit') demo(); else if (a === 'retry') solo(); else if (a === 'respawn') cmd({ c: 'respawn' });
};
$('help1').onclick = help; $('set1').onclick = openSet; $('menu').onclick = () => { if (ended) { $('modal').hidden = false; result(); } else openMenu(); };

// ── 전체 화면: 휴대폰은 시작할 때 저절로 켠다(설정에서 끔). 앱이나 몸짓으로 풀리면 잠시 멈추고, 계속하기를 누르면 다시 켠다
function autoFull() { if (touch && cfg.v.full === 'on' && canFull() && !isFull() && !isApp()) setFull(true); }
async function fullClick() {
  const on = !isFull(), ok = await setFull(on); if (touch && ok) cfg.set('full', on ? 'on' : 'off'); if (ok) { if (menu && mode === 'game') openMenu(); return; }
  if (mode === 'game') menu = true; modal(`<h2>전체 화면</h2>${howTo(here())}<div class="row"><button data-m="close" class="big">${mode === 'game' ? '계속하기' : '닫기'}</button></div>`);
}
$('full1').onclick = fullClick; $('full1').hidden = isApp();
onFull((on) => { if (!on && touch && cfg.v.full === 'on' && ui.solo && mode === 'game' && looking()) openMenu(); });

// ── 조립
function openShop() { $('shop').hidden = false; ui.lg = ui.gold; ui.shop(); audio.sfx('open'); }
$('shop').onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; const q = b.dataset; if (q.s === 'close') { $('shop').hidden = true; return; } if (q.s === 'sell') cmd({ c: 'sell', k: q.k, lv: +q.lv, mx: q.mx, xp: +q.xp || 0 }); else cmd({ c: 'buy', s: q.s, k: q.k, i: +q.i }); };
function openBuild() { if (mode !== 'game' || B || !ui.me || ui.me.state !== 'alive' || ended) return; $('shop').hidden = true; B = { sel: null, mode: '', mat: null, gold: snap.my.gold, hp: snap.my.hp }; view.build = true; $('build').hidden = false; $('hud').hidden = true; tc.reset(); cmd({ c: 'build', on: true }); ui.build(B); audio.sfx('open'); }
function closeBuild() { if (!B) return; B = null; view.build = null; $('build').hidden = true; if (mode === 'game') $('hud').hidden = false; cmd({ c: 'build', on: false }); }
// 배치도에서 할 일: 부품을 누르면 고르고, 고른 부품이 갈 수 있는 칸을 누르면 놓거나 옮긴다
$('build').onclick = (e) => {
  const b = e.target.closest('button'); if (!B || b?.disabled) return; if (!b) { if (e.target.id === 'build' || e.target.id === 'bmap') { B.sel = null; ui.build(B); } return; }
  const q = b.dataset, s = B.sel, part = { k: q.k, lv: +q.lv, mx: q.mx || '', xp: +q.xp || 0 }, cell = q.cell?.split(',').map(Number), to = q.cell && B.go?.get(q.cell); audio.sfx('ui');
  if (q.at) {
    const [x, y, z] = q.at.split(',').map(Number); if (B.mode === 'move') { cmd({ c: 'move', ...s, tx: x, tz: z }); B.mode = ''; B.sel = null; }
    else if (B.mode === 'feed' && !(s.x === x && s.z === z) && b.matches('.weapon, .util, .block')) B.mat = { x, y, z };        // 경험치를 넣는 중에 다른 부품을 누르면 재료로 고른다
    else { B.sel = s?.x === x && s?.z === z && !B.mode ? null : { x, y, z }; B.mode = ''; }
  } else if (cell) {
    if (to && s.k) cmd({ c: 'place', ...s, x: to[0], y: 1, z: to[1] }); else if (to) { cmd({ c: 'move', ...s, tx: to[0], tz: to[1] }); B.sel = { x: to[0], y: 1, z: to[1] }; B.mode = ''; return; } else B.sel = s?.cell?.join() === q.cell ? null : { cell };
  } else if (q.put !== undefined) { const p = ui.spot(part, B.sel.cell); B.sel = null; if (p) cmd({ c: 'place', ...part, x: p[0], y: 1, z: p[1] }); }
  else if (q.lift !== undefined) lift(part); else if (q.bag !== undefined) B.sel = part; else if (q.r) B.mat = JSON.parse(q.r);
  else if (q.b === 'close') return closeBuild(); else if (q.tab) B.tab = q.tab; else if (q.ab) cmd({ c: 'abil', k: q.ab }); else if (q.st) cmd({ c: 'stat', k: q.st }); else if (q.tr) cmd({ c: 'trait', a: s, e: q.tr }); else if (q.b === 'base') { B.sel = null; B.tab = 'base'; } else if (q.b === 'feed' || q.b === 'move') B.mode = q.b; else if (q.b === 'back') B.mode = '';
  else if (q.b === 'go' || q.b === 'goAll') cmd({ c: 'feed', a: s, b: B.mat, all: q.b === 'goAll' }); else if (q.b === 'pay') cmd({ c: 'feed', a: s, b: { gold: +q.n } }); else if (q.b === 'remove') { cmd({ c: 'remove', ...s }); } else if (q.b === 'skill') cmd({ c: 'skill', s: q.s, k: ui.pick(s).k });
  else if (q.b === 'lift') lift(s); else if (q.b === 'auto') cmd({ c: 'auto', on: !ui.me.auto }); else if (q.b) cmd({ c: q.b });
  if (B) ui.build(B);
};
function lift(q) { const p = ui.liftSpot(q.k); cmd({ c: 'place', ...q, ...(p ? { x: p[0], y: p[1], z: p[2] } : { x: 0, y: -1, z: 0 }) }); }
press($('xp'), () => { if ($('xp').classList.contains('on')) cmd({ c: 'level' }); });   // 돈이 모이면 위쪽 막대를 눌러 바로 레벨업
$('qitem').onclick = () => ui.bag(); $('qult').onclick = () => cmd({ c: 'ult' }); const boost = (on) => { if (on !== boost.on) cmd({ c: 'boost', on: (boost.on = on) }); }; $('qboost').onclick = (e) => { if (!e.detail) cmd({ c: 'boost' }); };   // 누르는 동안 돌진. 키보드로 고른 버튼은 한 번 돌진
{ const q = $('qboost'), off = (e) => { e.preventDefault?.(); q.classList.remove('hit'); boost(false); }; q.addEventListener('touchstart', (e) => { e.preventDefault(); q.classList.add('hit'); boost(true); }, { passive: false }); q.addEventListener('touchend', off, { passive: false }); q.addEventListener('touchcancel', off); q.onpointerdown = (e) => { if (e.pointerType === 'mouse' && !e.button) { q.setPointerCapture(e.pointerId); boost(true); } }; q.onpointerup = q.onlostpointercapture = (e) => { if (e.pointerType === 'mouse') boost(false); }; }
 $('gate').onclick = () => cmd({ c: snap?.my.wp > 0 ? 'warp' : 'use' }); $('qwarp').onclick = () => cmd({ c: 'warp' });
for (const k of ['qult', 'qitem']) press($(k), (e) => $(k).onclick(e), true); for (const k of ['items', 'qwarp', 'gate', 'menu']) press($(k), (e) => $(k).onclick(e));   // 이동하면서도 눌린다

// ── 입력
const ptr = new Map(), cv = $('game'); cv.oncontextmenu = (e) => e.preventDefault();
// 게임 중 터치는 touch.js 가 맡고, 여기서는 마우스를 다룬다
const tc = new Touch({ view, el: $('stick'), opt: () => cfg.v, zoom: (k) => zoomBy(k) }), finger = (e) => e.pointerType !== 'mouse' && !B;
cv.addEventListener('touchstart', (e) => { if (mode === 'game') e.preventDefault(); }, { passive: false });      // 길게 누르기 메뉴, 확대, 스크롤 막기
cv.onpointerdown = (e) => { audio.unlock(); document.activeElement?.blur?.(); if (mode !== 'game') return; if (!$('items').hidden) ui.bag(false); cv.setPointerCapture(e.pointerId); if (finger(e)) return tc.down(e); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, b: e.button }); };
cv.onpointermove = (e) => {
  if (finger(e)) tc.move(e);
};
cv.onpointerup = cv.onpointercancel = (e) => {
  const q = ptr.get(e.pointerId), up = e.type === 'pointerup'; ptr.delete(e.pointerId); if (up) audio.unlock();
  if (finger(e)) { if (tc.up(e) && mode === 'game') aim(e.clientX, e.clientY, true); } else if (q && up && !B && mode === 'game' && q.b === 0) aim(e.clientX, e.clientY, false);
};
cv.onwheel = (e) => { e.preventDefault(); const k = e.deltaY > 0 ? 1.1 : 0.91; if (!B && mode === 'game') zoomBy(k); };
// 클릭한 몬스터나 상대 기지만 공격. 빈 곳이면 풀린다
function aim(x, y, finger) { const h = view.pick(x, y, finger ? 32 : 16); if (h) { cmd({ c: 'target', k: h[0], id: h[1] }); audio.sfx('ui'); } else if (snap?.my.tg) cmd({ c: 'target', k: 'none' }); }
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
  if (c === 'Escape') { if (!$('shop').hidden) $('shop').hidden = true; else if (B) { if (B.mode || B.sel) { if (B.mode) B.mode = ''; else B.sel = null; ui.build(B); } else closeBuild(); } else if (menu) { $('modal').hidden = true; menu = setOn = false; } else openMenu(); return; }
  if (c === 'KeyO' && setOn) { $('modal').hidden = true; menu = setOn = false; return; } if (menu || !$('modal').hidden) return; if (c === 'KeyO' && !B && !ended) { $('shop').hidden = true; return openSet(); } if (c === 'KeyB') return B ? closeBuild() : openBuild(); if (B) return;
  if (c === 'Space') boost(true); else if (c === 'KeyR') cmd({ c: 'ult' }); else if (c === 'KeyL') cmd({ c: 'level' }); else if (c === 'KeyT') { $('shop').hidden = true; cmd({ c: 'warp' }); } else if (c === 'KeyF') { if ($('shop').hidden) cmd({ c: 'use' }); else $('shop').hidden = true; } else if (/^Digit[1-6]$/.test(c)) ui.useItem(c[5] - 1);
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space') boost(false); }); addEventListener('blur', () => { keys.clear(); boost(false); tc.reset(); if (ui.solo && mode === 'game' && !B && !menu && !ended && conn?.local && !document.hasFocus() && document.hidden) openMenu(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && ui.solo && !B && !menu) openMenu(); });
addEventListener('resize', () => view.resize()); if (globalThis.ResizeObserver) new ResizeObserver(() => { if (innerWidth !== view.W || innerHeight !== view.H) view.resize(); }).observe(cv);   // 앱의 줄이 나타나거나 휴대폰을 돌릴 때

let last = performance.now(), li = '', lt = 0;
function input(now) {
  const k = (...a) => a.some((c) => keys.has(c)); let r = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0) || tc.mx, f = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0) || tc.my; const L = Math.hypot(r, f); if (L > 1) { r /= L; f /= L; } if (B) r = f = 0;
  const y = view.top ? 0 : view.yaw, s = Math.sin(y), c = Math.cos(y), m = { t: 'in', mx: +(r * c - f * s).toFixed(2), mz: +(-r * s - f * c).toFixed(2), a: +Math.atan2(-s, -c).toFixed(2) }; if (view.top) delete m.a;                 // 위에서 보는 화면: 뱃머리는 가는 쪽을 향한다
  const h = `${m.mx},${m.mz},${m.a}`; if (h !== li && now - lt > 45) { li = h; lt = now; conn.send(m); }
}
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (conn) { if (mode === 'game') { const t = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0); if (!B && t) view.yaw += t * dt * 2; if (looking()) tc.frame(dt, now); if (edge && looking()) view.yaw -= edge * dt * 2.4; input(now); if (conn.local) conn.paused = !!(B || menu || !$('shop').hidden); } conn?.update(dt); }
  if (mode === 'title') view.yaw += dt * 0.05; view.frame(now, dt);
}
demo(); requestAnimationFrame(loop);
hasServer().then((ok) => { $('online').hidden = !ok; $('offline').hidden = ok; });
window.__game = () => ({ conn, ui, view, snap });
