// VERSION: v13.0.0 — 2027-01-01 — 벽 한 종류: 단계별 레벨 고르기
// 저장 값은 브라우저에만 남는다. 실제 처리는 엔진의 COMMANDS.test 가 하며, 온라인에서는 화면 품질만 보인다.
import { BOXES, ITEMS, ITEM_KEYS, PARTS, PART_KEYS, RULES, lvColor, WALLS, partName, FORMS, formNeed, maxLvOf } from '../shared/data.js';
import { log } from '../shared/log.js';

const MAX = RULES.maxPlayers - 1, OPT = { q: ['auto', 'low', 'mid', 'high'], foeMove: ['act', 'stop'], mobs: ['act', 'stop', 'none'], sens: ['mid', 'slow', 'fast'], follow: ['on', 'off'], top: ['0', '40', '80'], full: ['on', 'off'] };
const GUN_LV = [1, 3, 6, 9, 10, 15, 20];
const WALL_LV = WALLS.map((w) => w.at);
const KIND = { weapon: '무기', util: '유틸', body: '벽', item: '아이템과 상자' }, kindOf = (k) => (['weapon', 'util'].includes(PARTS[k].type) ? PARTS[k].type : 'body');

export class Settings {
  constructor(store) {
    this.store = store; this.lv = 1; this.mx = ''; this.kind = 'weapon'; this.say = ''; this.god = false; let o = {}; try { o = JSON.parse(store.get('settings') || '{}') || {}; } catch { /* 깨진 값은 기본값으로 */ }
    this.v = { foes: Number.isInteger(o.foes) && o.foes >= 0 && o.foes <= MAX ? o.foes : MAX }; for (const k in OPT) this.v[k] = OPT[k].includes(o[k]) ? o[k] : OPT[k][0];
  }
  get test() { return { foes: this.v.foes, foeMove: this.v.foeMove, mobs: this.v.mobs }; }
  get normal() { return this.v.foes === MAX && this.v.foeMove === 'act' && this.v.mobs === 'act'; }
  set(k, v) { const b = this.v[k]; if (b === v) return; this.v[k] = v; this.store.set('settings', JSON.stringify(this.v)); log.info('INIT', { event: 'setting', key: k, before: b, after: v }); }
  // o: { game 게임 중, solo 혼자 하기, touch 터치 기기, full 전체 화면을 켤 수 있는 기기, flat 위에서 보는 화면, th 그림, me 내 상태 }
  html(o) {
    const v = this.v, seg = (k, L) => `<div class="seg" role="group">${L.map(([a, t]) => `<button data-set="${k}" data-v="${a}" aria-pressed="${v[k] === a}">${t}</button>`).join('')}</div>`, act = (a, t, x = '') => `<button data-act="${a}" ${x}>${t}</button>`;
    let h = `<header><h2>설정</h2><button data-m="close" class="big">${o.game ? '계속하기' : '닫기'}</button></header>
<h3>화면 품질</h3>${seg('q', [['auto', '자동'], ['low', '낮음'], ['mid', '보통'], ['high', '높음']])}<p class="note">끊기면 낮음으로 바꾸세요. 자동은 프레임을 재서 스스로 조절합니다.</p>`;
    if (o.touch && o.full) h += `<h3>시작할 때 전체 화면</h3>${seg('full', [['on', '켬'], ['off', '끔']])}`;
    if (o.touch) h += `${o.flat ? '' : `<h3>시점</h3><h4>끄는 속도</h4>${seg('sens', [['slow', '느림'], ['mid', '보통'], ['fast', '빠름']])}<h4>옆으로 이동할 때 시점 따라가기</h4>${seg('follow', [['on', '켬'], ['off', '끔']])}`}<h3>위쪽 여백</h3>${seg('top', [['0', '자동'], ['40', '넓게'], ['80', '더 넓게']])}<p class="note">위쪽이 앱의 닫기, 공유 줄에 가려지면 넓히세요.</p>`;
    if (!o.solo) return `${h}<p class="note">테스트 설정은 혼자 하기에서만 쓸 수 있습니다.</p>`;
    h += `<h3>상대</h3><div class="num"><button data-foes="-1" aria-label="상대 줄이기">−</button><label>상대 수 <b id="foesN">${v.foes}</b>명<input id="foes" type="range" min="0" max="${MAX}" value="${v.foes}"></label><button data-foes="1" aria-label="상대 늘리기">+</button></div>
<h4>상대 움직임</h4>${seg('foeMove', [['act', '행동'], ['stop', '정지']])}<p class="note">정지한 상대는 움직이지도 쏘지도 않습니다.</p>
<h4>몬스터</h4>${seg('mobs', [['act', '행동'], ['stop', '정지'], ['none', '없음']])}`;
    if (!o.game) return `${h}<p class="note">부품과 아이템은 게임을 시작한 뒤 메뉴의 설정에서 얻을 수 있습니다. 테스트 설정을 쓴 판은 최고 기록에 남지 않습니다.</p>`;
    const inv = o.me?.inv || {}, cell = (a, img, n, c, s = '') => `<button class="pt" data-act="${a}" style="--c:${c}"><img src="${img}" alt="">${n}${s ? `<sup>${s}</sup>` : ''}</button>`, k = this.kind, lv = k === 'util' ? Math.min(this.lv, RULES.maxLv) : this.lv, own = (i) => Object.entries(inv).reduce((a, [h, n]) => a + (h === `${i}:${lv}` || h.startsWith(`${i}:${lv}:`) ? n : 0), 0) || '';
    h += `<div class="row acts">${act('gather', '상대 불러오기')}${act('god', `무적 ${this.god ? '끄기' : '켜기'}`, `aria-pressed="${this.god}"`)}${act('heal', '모두 수리')}${act('ult', '스킬 채우기')}${act('level', '레벨 +1')}${act('gold', '돈 +1000')}</div>
<h3>얻기</h3><p id="setsay" role="status">${this.say || '누르면 한 개씩 얻습니다. 자동 장착이 켜져 있으면 바로 달립니다.'}</p>
<div class="seg">${Object.entries(KIND).map(([a, t]) => `<button data-kind="${a}" aria-pressed="${k === a}">${t}</button>`).join('')}</div>
${k !== 'item' ? `<div class="seg lv">${(k === 'util' ? [1, 2, 3, 4, 5] : k === 'body' ? WALL_LV : GUN_LV).map((v) => `<button data-lv="${v}" aria-pressed="${lv === v}" style="--c:${lvColor(k === 'util' ? 'repair' : 'mg', v)}">Lv.${v}</button>`).join('')}</div>` : ''}
${k === 'weapon' && lv > 5 ? `<h4>특성과 변형</h4><div class="seg lv">${[['', '무작위 특성'], ...Object.keys(FORMS).filter((e) => lv > 6 || e.length < 2).map((e) => [e, FORMS[e].name])].map(([e, t]) => `<button data-mx="${e}" aria-pressed="${this.mx === e}" ${e ? `title="${formNeed(e)}"` : ''}>${t}</button>`).join('')}</div>` : ''}
<div class="grid">${k === 'item' ? ITEM_KEYS.map((i) => cell(`item:${i}`, o.th[`i_${i}`], ITEMS[i].name, '#7fd0c0', o.me?.items[i] || '')).join('') + Object.keys(BOXES).map((i) => cell(`box:${i}`, o.th[i], BOXES[i].name, '#ffd860')).join('') : PART_KEYS.filter((i) => i !== 'core' && PARTS[i].type !== 'lift' && kindOf(i) === k && lv <= maxLvOf(i)).map((i) => cell(`part:${i}`, (k === 'body' && o.thumb?.(i, lv)) || o.th[i], k === 'body' ? partName(i, lv) : PARTS[i].name, lvColor(i, lv), own(i))).join('')}</div>`;
    return h;
  }
}
