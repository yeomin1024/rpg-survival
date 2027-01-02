// VERSION: v18.0.0 — 2027-01-02 — 정비 버튼 옆 레벨업 버튼, 아이템 목록에서 골라 쓰기
import { tx } from './text.js';
import { UI, $, esc } from './ui.js';
import { Dock } from './dock.js';
import { LocalConn, WsConn, hasServer } from './net.js';
import * as audio from './audio.js';
import { Settings } from './settings.js';
import { Touch, press, watchEdges } from './touch.js';
import { canFull, isFull, isApp, setFull, howTo, here, onFull } from './full.js';
import { BOXES, ITEMS, WALLS, TIERS, PART_KEYS, ITEM_KEYS, RULES, VERSION, fmtTime, EL, EL_KEYS, SHIP_AT, SLOT_AT, tierText, FORMS, FORM_PAIR, FORM_MUL, formNeed } from '../shared/data.js';
import { log, setLogLevel } from '../shared/log.js';

// 판 고르기: 바다판(sea/boot.js)은 화면·그림을 globalThis.__edition 에 넣고 이 파일을 부른다. 없으면 3D판
const ed = globalThis.__edition ?? { View: (await import('./render.js')).View, ...(({ thumbs, thumb }) => ({ thumbs, thumb }))(await import('./models.js')) };
const { View, thumbs } = ed;

const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* 저장 불가 */ } } };
setLogLevel(store.get('logLevel') || 'WARN');
const touch = matchMedia('(pointer:coarse)').matches;
let conn = null, snap = null, you = 0, mode = 'title', menu = false, ended = false, view;
const keys = new Set();
const cmd = (m) => conn?.send({ ...m, t: 'cmd' });
const ui = new UI(cmd), cfg = new Settings(store), every = touch ? 2 : 1;   // 휴대폰은 2틱마다 화면 정보를 만든다. 움직임은 보간하므로 똑같이 부드럽다

try { view = new View($('game'), $('over'), touch); ui.th = thumbs(PART_KEYS, [...ITEM_KEYS, ...Object.keys(BOXES), 'coin']); ui.thumb = ed.thumb; } catch (e) { log.error('RENDER', { event: 'webgl_failed', error: e.message, next: '브라우저의 하드웨어 가속(WebGL)을 켜세요' }); $('err').textContent = tx('화면을 열지 못했습니다. 브라우저에서 하드웨어 가속을 켠 뒤 새로고침해 주세요.'); $('solo').disabled = true; throw e; }
view.setQuality(cfg.v.q);
const dock = new Dock({ ui, view, cmd, onClose: () => { $('hud').hidden = mode !== 'game'; } });   // 정비 화면. 열려 있으면 dock.B 가 있다
// 위쪽 여백: 앱의 닫기·공유 줄에 가려진 만큼 자동으로 비키고, 설정에서 더 내릴 수 있다
const css = (k, v) => document.documentElement.style.setProperty(k, `${v}px`), topGap = () => css('--ut', cfg.v.top); topGap();
if (touch) watchEdges($('game'), (t, b) => { css('--ct', t); css('--cb', b); });

// ── 시작 화면
$('nick').value = store.get('nick') || ''; $('nick').oninput = () => store.set('nick', $('nick').value);
const nick = () => $('nick').value.trim() || tx('모험가');
function show(m) { mode = m; $('title').hidden = m !== 'title'; $('lobby').hidden = m !== 'lobby'; $('hud').hidden = m !== 'game'; if (m !== 'game') dock.close(false); }
function drop() { conn?.close(); conn = null; snap = null; ended = false; menu = false; want = 0; ui.reset(); view.reset(); tc.reset(); $('modal').hidden = true; setOn = false; }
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
    for (const e of m.ev) { if (e.e === 'msg' && setOn) { cfg.say = tx(esc(e.m)); const s = $('setsay'); if (s) s.innerHTML = cfg.say; } if (!dock.event(e)) ui.event(e); } ui.update(m); if (setOn && m.me) openSet();
    if (m.me) { if (m.me.build && !dock.B && m.me.state === 'alive') { want = 0; $('hud').hidden = true; tc.reset(); dock.open(m); } else if (!m.me.build && dock.B) dock.close(false); }   // 정비의 시작과 끝은 엔진이 정한다
    if (want && !dock.B) { if (performance.now() > want || ended) want = 0; else askDock(m.my.dw); }
    audio.setMode(dock.B ? 'calm' : 'fight'); ui.gate(m, want ? m.my.dw : 0); if (dock.B) dock.sync(m);
    if (ui.me && !ended && ui.me.state === 'dead') { ended = true; dock.close(false); setTimeout(() => mode === 'game' && ended && result(), 1400); } else if (ended && ui.me.state === 'alive') { ended = false; $('modal').hidden = true; view.behind = true; }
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
<tr><th>공격</th><td>무기는 스스로 쏩니다. 몬스터나 상대 기지를 ${touch ? '누르면' : '클릭하면'} 그 대상만 공격하고, 빈 땅을 ${touch ? '누르면' : '클릭하면'} 풀립니다. 대상이 쓰러지거나 멀어져도 풀립니다. 무기는 저마다 자기 자리에서 가장 가까운 상대 부품부터 맞힙니다. 그래서 바깥에 두른 벽이 안쪽 부품을 지켜 줍니다. 부딪히면 밀려나기만 합니다. 몬스터는 쫓아오지 않고 자기 자리에서 가까이 온 상대만 공격합니다. 잡으면 경험치와 돈을 얻고, 가끔 전리품이 나옵니다.</td></tr>
<tr><th>스킬${touch ? '' : ' (1~4)'}</th><td>왼쪽 아래 네 칸입니다. 단 무기마다 스킬이 다르고, 달면 바로 쓸 수 있습니다. 쓰고 나면 ${RULES.ultCd}초의 쿨타임이 지나야 다시 쓸 수 있고, 남은 초가 칸에 보입니다. 쓰는 3초 동안 무적이고, 다음 스킬은 ${RULES.ultGap}초 뒤부터 쓸 수 있습니다. 칸은 기지 레벨 ${RULES.ultLv.join(', ')}에 하나씩 차례로 열립니다. 칸에 넣을 스킬은 정비 화면의 왼쪽 아래에서 고릅니다.</td></tr>
<tr><th>기지 레벨</th><td>몬스터와 상대 기지를 잡으면 경험치가 오르고, 다 차면 레벨이 오릅니다. 모자란 만큼을 돈으로 내면 바로 오릅니다${touch ? '(정비 옆 화살표 버튼)' : '(L)'}. 한 레벨마다 쓸 수 있는 칸이 늘고(6, 5, 4, 3, 2칸, 이후 1칸씩) 무기 피해 ${RULES.lvlDmg * 100}%, 부품 체력 ${RULES.lvlHull * 100}%가 오릅니다. 레벨 ${SHIP_AT.slice(1).join(', ')}에는 모습이 커지고 전체 방어막이 ${RULES.lvlDome}씩 늘어납니다. 정비 화면에서 선원실을 눌러 강화하면 다음 레벨의 효과를 모두 볼 수 있습니다. 돈이 모자라면 그 창에서 안 쓰는 부품과 아이템을 팔면 됩니다. 이동 속도와 사거리는 레벨 1에서 가장 좋고 레벨이 오를수록 줄어듭니다. 빈칸이 많을수록 최대 25%까지 더 빨라집니다. 시작할 때 직업과 무기 ${RULES.startGuns}개가 무작위로 정해집니다.</td></tr>
<tr><th>사거리</th><td>사거리는 무기가 놓인 자리에서 재고, 모양이 무기마다 다릅니다. 사거리가 기지 밖으로 나가지 못하는 쪽으로는 쏘지 못하고, 모든 쪽이 그러면 그 자리에는 달 수 없습니다. 무기는 놓은 자리에 따라 바깥쪽을 보며, 정비 화면에서 무기를 누르면 나오는 빨간 화살표를 끌어 360도 어느 쪽으로든 돌립니다. 여러 무기가 겹쳐 공격력이 높은 곳일수록 진하게 보입니다.</td></tr>
<tr><th>꾸러미</th><td>맵에 놓인 중간몹·보스 꾸러미는 적힌 레벨 범위(${TIERS.map((_, i) => tierText(i)).join(', ')})에 내 기지 레벨이 들면 바로 공격할 수 있습니다. 맞는 순간 몬스터가 나오고, 범위 밖이면 공격이 닿지 않습니다. 잡으면 랜덤상자를 줍니다. 상자는 부품이 나오는 기지 강화 상자와 아이템이 나오는 1회용 상자가 번갈아 나옵니다.</td></tr>
<tr><th>무기 스탯</th><td>공격력, 내구도, 범위, 탄 빠르기, 공격속도, 피격 개수 여섯 가지이고, 모두 일정한 간격의 5단계로 정해져 있습니다. 모든 무기의 단계 합이 같아서 높은 것이 있으면 낮은 것도 있습니다. 정비 화면에서 기본, 추가(특성), 최종 수치를 함께 보여 줍니다. 한 번에 여럿을 맞히면 첫 대상은 100%, 나머지는 ${RULES.hitMore * 100}%의 피해를 받습니다.</td></tr>
<tr><th>무기 레벨</th><td>정비 화면에서 무기를 누르고 강화를 누릅니다. 강화는 돈으로만 합니다. 강화 창과 상점에서 보관함의 부품과 아이템을 팔아 돈을 마련할 수 있습니다. 레벨마다 공격력은 처음의 ${Math.round(RULES.gunUp * 100)}%, 내구도는 ${Math.round(RULES.gunHpUp * 100)}%씩 오르고, ${RULES.pickEvery}레벨마다 특성 선택 창이 떠서 하나를 골라야 넘어갑니다. Lv.${RULES.wideLv}부터 4칸(2×2)을 차지하고 최고 Lv.${RULES.gunLv}입니다. 벽은 한 종류이고 똑같이 Lv.${RULES.gunLv}까지 올립니다. 레벨마다 체력이 ${Math.round((RULES.wallHp - 1) * 100)}%씩 오르고 더 좋은 벽으로 바뀝니다(${WALLS.map((w) => `Lv.${w.at} ${w.name}`).join(', ')}). 유틸은 Lv.${RULES.maxLv}까지입니다.</td></tr>
<tr><th>특성</th><td>무기마다 타고난 특성이 하나 있고, Lv.${SLOT_AT.slice(1).join(', ')}에 하나씩 더 열어 최대 ${SLOT_AT.length}개를 가집니다. 특성마다 Lv.${RULES.traitMax}이 끝입니다. 특성은 무기 스탯과 똑같은 여섯 가지입니다. 레벨이 붙은 채로 얻은 무기는 타고난 특성 말고는 무작위로 정해져 있습니다. ${EL_KEYS.map((e) => EL[e].name).join(', ')}. 무기를 눌러 특성 탭을 보면 지금 효과가 수치로 나옵니다.</td></tr>
<tr><th>조합</th><td>강화 옆의 조합을 누르면 보관함에 있는 다른 무기의 특성 하나를 그 레벨 그대로 옮겨 옵니다. 재료는 대상과 레벨이 같거나 높아야 하고 사라집니다. 레벨은 오르지 않습니다. 돈이 많이 들고, 좋은 특성일수록 더 비쌉니다.</td></tr>
<tr><th>변형</th><td>두 특성을 Lv.${FORM_PAIR}까지 올리거나 한 특성을 끝까지 올리면 모습과 필살기가 바뀌고 피해가 ${Math.round((FORM_MUL - 1) * 100)}% 오릅니다. ${Object.keys(FORMS).map((k) => `${FORMS[k].name}(${formNeed(k)})`).join(', ')}.</td></tr>
<tr><th>보호막</th><td>전체 방어막은 기지 전체가 받는 피해를, 보호막 부품은 둘레 ${RULES.bubR}칸 안의 부품이 받는 피해를 정해진 양까지 막습니다. 깨지면 ${RULES.domeCd}초 뒤에 다시 켜집니다.</td></tr>
<tr><th>정비${touch ? '' : ' (B)'}</th><td>오른쪽 위 렌치 버튼을 누릅니다. 다른 유저에게 ${RULES.calm}초 동안 공격받지 않았을 때 어디서나 시작할 수 있습니다. 정비하는 동안에는 기지 둘레에 방벽이 서서 아무도 들어오지 못하고, 서로 피해를 주고받지 않습니다. 부서진 부품은 저절로 낫지 않으며 돈을 내고 수리합니다. 값은 잃은 체력에 비례합니다. ${ui.solo ? '' : `한 번에 ${RULES.dockT / 60}분까지 머물 수 있습니다.`}</td></tr>
<tr><th>상점</th><td>정비 화면에서 엽니다. 등급별 부품 뽑기와 아이템 뽑기를 팔고, 보관함의 부품과 아이템을 사 줍니다. 등급이 높을수록 레벨 높은 부품이 나옵니다.</td></tr>
<tr><th>설정${touch ? '' : ' (O)'}</th><td>메뉴의 설정에서 화면 품질을 바꿉니다. 혼자 하기에서는 상대 수와 움직임을 정하고 부품과 아이템을 마음대로 얻어 시험할 수 있습니다.</td></tr>
<tr><th>함정</th><td>지뢰, 용암, 감전탑은 범위 피해를 줍니다. 몬스터를 끌어들여 맞힐 수도 있습니다.</td></tr>
<tr><th>아이템${touch ? '' : ' (5)'}</th><td>스킬 윗줄의 한 칸입니다. 마지막으로 쓴 아이템이 보이고, 누르면 가진 아이템이 옆으로 펼쳐집니다. 고르면 바로 씁니다. ${ITEMS.safe.name} 안에서는 공격받지 않습니다.</td></tr>
<tr><th>배치</th><td>부품을 끌면 옮겨지고, 같은 크기의 부품 위에 놓으면 자리가 바뀝니다. 화면 오른쪽으로 끌면 떼어집니다. 보관함에서 부품을 누르면 배 위에 미리 뜹니다. 끌어서 자리를 맞추고 한 번 더 누르면 달립니다. 달린 부품을 누르면 오른쪽에 스탯, 특성, 스킬과 할 수 있는 일이 나옵니다. 선원실을 눌러 강화하면 기지 레벨을 올립니다. 왼쪽 위 그림은 공격 범위이며 누르면 크게 보입니다. 빈 곳을 끌면 화면이 움직이고, ${touch ? '두 손가락' : '스크롤'}으로 확대합니다. ${ed.help?.build ?? ''} 본체와 바퀴는 부서지지 않습니다. 체력이 절반 아래인 부품은 불이 붙고, 좋은 부품부터 오른쪽 위에 깜박이는 아이콘으로 나옵니다. 선원실은 ${RULES.coreWait}초 동안 맞지 않으면 서서히 회복합니다.</td></tr>
<tr><th>무한 모드</th><td>맵의 양쪽 끝은 이어져 있어 한 방향으로 계속 갈 수 있습니다. 끝이 없습니다. 오래 살아남을수록 주위 몬스터가 강해집니다. 선원실이 부서지면 모든 부품과 아이템을 떨어뜨리고 레벨 1부터 다시 시작합니다. ${RULES.kingAt / 60}분에 폐허의 왕이 깨어나고, 가장 큰 피해를 준 사람이 왕관과 보물을 얻습니다. 다른 유저는 시작부터 언제든 공격할 수 있지만, 나보다 레벨이 낮은 상대에게는 피해가 줄어듭니다. 정비 중인 상대는 공격할 수 없습니다.</td></tr>
</table><div class="row"><button data-m="close" class="big">닫기</button></div>`);
}
function openMenu() { if (mode !== 'game' || ended) return; menu = true; modal(`<h2>${ui.solo ? '일시 정지' : '메뉴'}</h2><p class="note">생존 ${fmtTime(snap?.my.life || 0)}, 폐허의 왕관 ${VERSION}${snap?.my && conn?.game?.tested ? ', 테스트 중' : ''}</p><div class="row"><button data-m="close" class="big">계속하기</button><button data-m="set">설정${ui.solo ? ', 테스트' : ''}</button><button data-m="help">조작법과 규칙</button>${isApp() ? '' : `<button data-m="full">전체 화면${isFull() ? ' 끄기' : ''}</button>`}<button data-m="sound">소리 ${audio.isOn() ? '끄기' : '켜기'}</button><button data-m="quit">처음 화면으로</button></div>`); }
// 설정: 첫 화면과 게임 중 메뉴(O 키)에서 연다. 누를 때마다 다시 그리되 보던 자리는 지킨다
function openSet() {
  const y = setOn ? $('modal').scrollTop : 0; if (mode === 'game') menu = true;
  modal(cfg.html({ game: mode === 'game', solo: mode === 'title' || ui.solo, touch, full: canFull() && !isApp(), flat: view.top, th: ui.th, thumb: ui.thumb, me: ui.me })); setOn = true; $('modal').firstElementChild.className = 'frame set'; $('modal').scrollTop = y;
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
  const m = ui.me, life = snap.my.life, best = Number(store.get('best')) || 0; dock.close(false); menu = false; const tested = !!conn?.game?.tested, rec = life > best && !tested; if (rec) store.set('best', life);
  modal(`<h2>선원실이 파괴되었습니다</h2><p class="note">${tested ? '테스트 설정을 쓴 판이라 기록에 남지 않습니다. ' : rec ? '최고 기록입니다! ' : `최고 기록 ${fmtTime(best)}. `}레벨 1, 기본 기지로 처음부터 다시 시작합니다.</p><table>
<tr><th>생존 시간</th><td>${fmtTime(life)}</td></tr><tr><th>격파</th><td>몬스터 ${m.kills}마리, 차량 ${m.pk}대, 최다 연속 ${m.koBest}마리</td></tr><tr><th>꾸러미 우두머리</th><td>${m.cleared}마리</td></tr><tr><th>왕관</th><td>${m.crowns}개</td></tr><tr><th>총 피해량</th><td>${m.dealt.toLocaleString()}</td></tr><tr><th>레벨</th><td>Lv.${m.n + 1}</td></tr></table>
<div class="row"><button data-m="${ui.solo ? 'retry' : 'respawn'}" class="big">처음부터 다시</button><button data-m="quit">처음 화면으로</button></div>`);
  audio.sfx('pdie');
}
$('modal').onclick = (e) => {
  if (setClick(e)) return;
  const a = e.target.closest('[data-m]')?.dataset.m; if (!a) return; audio.sfx('ui');
  if (a === 'close') { $('modal').hidden = true; menu = setOn = false; if (mode === 'game') autoFull(); } else if (a === 'set') openSet(); else if (a === 'help') help(); else if (a === 'sound') { audio.toggle(); openMenu(); } else if (a === 'full') fullClick(); else if (a === 'quit') demo(); else if (a === 'retry') solo(); else if (a === 'respawn') cmd({ c: 'respawn' });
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
// 정비 열기: 공격받은 지 얼마 안 됐으면 남은 시간을 보여 주며 기다렸다가 저절로 연다. 다시 누르면 취소
let want = 0, asked = 0;
function openBuild() { if (mode !== 'game' || dock.B || !ui.me || ui.me.state !== 'alive' || ended) return; if (want) { want = 0; return; } want = performance.now() + 20000; asked = 0; askDock(snap.my.dw); }
function askDock(w) { const t = performance.now(); if (w <= 0 && t - asked > 900) { asked = t; cmd({ c: 'build', on: true }); } }   // 거절되면(그 사이 맞았거나 필살기 중) 0.9초 뒤에 다시 청한다
function levelUp() { if (mode === 'game' && snap && snap.my.gold >= snap.my.lc) cmd({ c: 'level' }); }
// 스킬은 누르는 순간 쓴다. 아이템은 칸을 눌러 목록을 펴고, 목록에서 고르면 쓴다
function slot(e) { const [s, i] = e.target.closest('[data-s]')?.dataset.s.split(':') ?? []; if (!s) return; if (s === 'ult') cmd({ c: 'ult', i: +i }); else if (s === 'items') ui.items(); else useItem(i); }
function useItem(k) { if (k && ui.me?.items[k]) cmd({ c: 'item', k }); ui.items(false); }
$('quick').onclick = slot; press($('quick'), slot, true); $('fix').onclick = openBuild; $('gate').onclick = () => { want = 0; }; $('lvb').onclick = levelUp; for (const k of ['gate', 'menu', 'fix', 'lvb']) press($(k), (e) => $(k).onclick(e));   // 이동하면서도 눌린다

// ── 입력
const ptr = new Map(), cv = $('game'); cv.oncontextmenu = (e) => e.preventDefault();
// 게임 중 터치는 touch.js 가 맡고, 여기서는 마우스를 다룬다
const tc = new Touch({ view, el: $('stick'), opt: () => cfg.v, zoom: (k) => zoomBy(k) }), finger = (e) => e.pointerType !== 'mouse';
cv.addEventListener('touchstart', (e) => { if (mode === 'game') e.preventDefault(); }, { passive: false });      // 길게 누르기 메뉴, 확대, 스크롤 막기
cv.onpointerdown = (e) => { audio.unlock(); document.activeElement?.blur?.(); if (mode !== 'game') return; cv.setPointerCapture(e.pointerId); if (dock.B) return dock.down(e); ui.items(false); if (finger(e)) return tc.down(e); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, b: e.button }); };
cv.onpointermove = (e) => {
  if (dock.B) dock.move(e); else if (finger(e)) tc.move(e);
};
cv.onpointerup = cv.onpointercancel = (e) => {
  const q = ptr.get(e.pointerId), up = e.type === 'pointerup'; ptr.delete(e.pointerId); if (up) audio.unlock(); if (dock.B) return dock.up(e);
  if (finger(e)) { if (tc.up(e) && mode === 'game') aim(e.clientX, e.clientY, true); } else if (q && up && mode === 'game' && q.b === 0) aim(e.clientX, e.clientY, false);
};
cv.onwheel = (e) => { e.preventDefault(); const k = e.deltaY > 0 ? 1.1 : 0.91; if (dock.B) dock.zoom(1 / k); else if (mode === 'game') zoomBy(k); };
// 클릭한 몬스터나 상대 기지만 공격. 빈 곳이면 풀린다
function aim(x, y, finger) { const h = view.pick(x, y, finger ? 32 : 16); if (h) { cmd({ c: 'target', k: h[0], id: h[1] }); audio.sfx('ui'); } else if (snap?.my.tg) cmd({ c: 'target', k: 'none' }); }
// 커서로 시점 회전: 좌우로 움직인 만큼 돌고(높이는 스크롤), 양옆 끝에 두면 계속 돈다. 버튼 위에서는 멈춘다
let mx0 = null, edge = 0; const looking = () => mode === 'game' && !dock.B && !menu && !ended && $('modal').hidden;
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return; const on = looking(), over = e.target === cv; view.mouse = on && over ? [e.clientX, e.clientY] : null; const u = (e.clientX / innerWidth) * 2 - 1; edge = on && over && Math.abs(u) > 0.8 ? Math.sign(u) * ((Math.abs(u) - 0.8) / 0.2) : 0;
  if (on && mx0) { view.yaw -= (clampD(e.clientX - mx0[0]) / innerWidth) * 2.6; } mx0 = [e.clientX, e.clientY];
});
const clampD = (v) => Math.max(-160, Math.min(160, v));
document.documentElement.addEventListener('pointerleave', () => { mx0 = null; edge = 0; view.mouse = null; });
function zoomBy(k) { view.zoom = Math.max(0.45, Math.min(4, view.zoom * k)); }
addEventListener('keydown', (e) => {
  if (/INPUT|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || mode !== 'game') return; const c = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c)) e.preventDefault(); if (e.repeat) return; audio.unlock(); keys.add(c);
  if (c === 'Escape') { if (dock.B) dock.esc(); else if (menu) { $('modal').hidden = true; menu = setOn = false; } else openMenu(); return; }
  if (c === 'KeyO' && setOn) { $('modal').hidden = true; menu = setOn = false; return; } if (menu || !$('modal').hidden) return; if (c === 'KeyO' && !dock.B && !ended) return openSet(); if (c === 'KeyB') return dock.B ? dock.close() : openBuild(); if (dock.B) return;
  if (ui.io && /^Digit[1-6]$/.test(c)) useItem(ui.owned()[c[5] - 1]); else if (c === 'Digit5' || c === 'KeyQ') ui.items(); else if (c === 'KeyR') cmd({ c: 'ult' }); else if (c === 'KeyL') cmd({ c: 'level' }); else if (/^Digit[1-4]$/.test(c)) cmd({ c: 'ult', i: c[5] - 1 });
});
addEventListener('keyup', (e) => { keys.delete(e.code); }); addEventListener('blur', () => { keys.clear(); tc.reset(); if (ui.solo && mode === 'game' && !dock.B && !menu && !ended && conn?.local && !document.hasFocus() && document.hidden) openMenu(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && ui.solo && !dock.B && !menu) openMenu(); });
addEventListener('resize', () => view.resize()); if (globalThis.ResizeObserver) new ResizeObserver(() => { if (innerWidth !== view.W || innerHeight !== view.H) view.resize(); }).observe(cv);   // 앱의 줄이 나타나거나 휴대폰을 돌릴 때

let last = performance.now(), li = '', lt = 0;
function input(now) {
  const k = (...a) => a.some((c) => keys.has(c)); let r = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0) || tc.mx, f = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0) || tc.my; const L = Math.hypot(r, f); if (L > 1) { r /= L; f /= L; } if (dock.B) r = f = 0;
  const y = view.top ? 0 : view.yaw, s = Math.sin(y), c = Math.cos(y), m = { t: 'in', mx: +(r * c - f * s).toFixed(2), mz: +(-r * s - f * c).toFixed(2), a: +Math.atan2(-s, -c).toFixed(2) }; if (view.top) delete m.a;                 // 위에서 보는 화면: 뱃머리는 가는 쪽을 향한다
  const h = `${m.mx},${m.mz},${m.a}`; if (h !== li && now - lt > 45) { li = h; lt = now; conn.send(m); }
}
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (conn) { if (mode === 'game') { const t = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0); if (!dock.B && t) view.yaw += t * dt * 2; if (looking()) tc.frame(dt, now); if (edge && looking()) view.yaw -= edge * dt * 2.4; input(now); if (conn.local) conn.paused = menu;   /* 정비 중에도 시간은 흐른다. 방벽이 지켜 준다 */ } conn?.update(dt); }
  if (mode === 'title') view.yaw += dt * 0.05; view.frame(now, dt);
}
demo(); requestAnimationFrame(loop);
hasServer().then((ok) => { $('online').hidden = !ok; $('offline').hidden = ok; });
window.__game = () => ({ conn, ui, view, snap });
