// VERSION: v17.1.0 — 2027-01-02 — 상점은 한 창에서 뽑기와 판매, 보관함 작은 칸·필터 팝업·NEW, 스탯의 추가는 특성만, 스킬 보기 시점
// 조작: 부품을 끌면 옮기고, 오른쪽 끝으로 끌면 뗀다. 보관함에서 누르면 배 위에 미리 뜨고(B.put), 끌어서 맞춘 뒤 한 번 더 누르면 단다. 고른 무기의 빨간 화살표를 끌면 쏘는 쪽이 돈다. 빈 곳을 끌면 화면이 움직인다.
// 자리: 왼쪽 위 정보(bhead)·사거리창(bwide), 왼쪽 아래 아이템창(bitem)·스킬창(bskill)과 고르는 줄(bpick), 오른쪽 위 완료(bok), 오른쪽 아래 조작 버튼(bdock), 오른쪽 창(bbag): 보관함 또는 고른 부품. 그 옆에 뜨는 필터(bflt). 가운데 팝업(bsheet): 강화·특성 선택·조합·기지 레벨업·상점
import { ITEMS, ITEM_KEYS, PARTS, DRAWS, TIERS, WALLS, wallTier, isWall, bodyGain, levelFx, ultOpen, SHIP_AT, SHIP_NAMES, inTier, RULES, lvColor, isGun, maxLvOf, partName, partHp, fixCost, footOf, footStep, trN, trKeys, canTrait, mustPick, addEl, ownOf, slotsOf, SLOT_AT, traitFx, gunStat, gunDmg, mixWhy, mixCost, mixIn, STAT_TXT, formOf, FORMS, ultOf, ultStat, ULT_END, upCost, sellOf, sellItem, canUp, invKey, EL, EL_KEYS, allRound, midOf, sizeAt, fmtTime } from '../shared/data.js';
import { key, whyNot, autoSpot, partAt, cellsOf, autoDir, hullLines, boxOf, touching } from '../shared/build.js';
import { gunShape, carShape, gunDps, NA } from './reach.js';
import { $, si, traits, TRAIT, WRENCH } from './ui.js';
import { sfx } from './audio.js';
import { tx } from './text.js';
import { log } from '../shared/log.js';

const ICON = {                                                          // 버튼 그림(48×48)
  mix: 'M17 3h14v5h-2v11l13 20a4 4 0 0 1-3 6H9a4 4 0 0 1-3-6l13-20V8h-2zM16 33h16l-6-9h-4z', up: 'M24 5 42 24H31v18H17V24H6z', off: 'M8 26h32v16H8zM21 4h6v10h7L24 24 14 14h7z', fix: WRENCH, all: 'M5 5h17v17H5zM26 5h17v17H26zM5 26h17v17H5zM26 26h17v17H26z', wall: 'M3 9h12v9H3zM18 9h12v9H18zM33 9h12v9H33zM3 21h20v9H3zM26 21h19v9H26zM3 33h12v9H3zM18 33h12v9H18zM33 33h12v9H33z',
  weapon: 'M5 20h9l20-9 5 9-18 13v9H7V32a8 8 0 0 1-2-12zM36 7l7 11 3-2-7-11z', util: 'M20 2h8l1 7 5 2 6-4 5 6-4 5 2 5 5 1v8l-5 1-2 5 4 5-5 6-6-4-5 2-1 7h-8l-1-7-5-2-6 4-5-6 4-5-2-5-5-1v-8l5-1 2-5-4-5 5-6 6 4 5-2zM24 16a8 8 0 1 0 .1 0z',
  bag: 'M17 11V9a7 7 0 0 1 14 0v2h9l3 32H5l3-32zM21 11h6V9a3 3 0 0 0-6 0zM13 20v5h22v-5z', item: 'M18 3h12v5h-2v8l11 20a6 6 0 0 1-5 9H14a6 6 0 0 1-5-9l11-20V8h-2zM17 30h14l-4-8h-6z', info: 'M24 3a21 21 0 1 0 .1 0zM21 20h7v17h-7zM21 10h7v6h-7z', filter: 'M4 6h40L29 25v17l-10-6V25z', play: 'M10 4l32 20-32 20z',
  shop: 'M6 6h36l4 13a6 6 0 0 1-4 5v18H6V24a6 6 0 0 1-4-5zM12 26v10h10V26zM27 26v16h9V26z',
};
const TABS = { all: '전체', weapon: '무기', block: '벽', util: '유틸', item: '1회용' }, VIEWS = { stat: '스탯', trait: '특성', skill: '스킬' }, TYPE_IC = { weapon: 'weapon', block: 'wall', util: 'util', item: 'item' };
const f1 = (v) => (v < 10 ? +v.toFixed(1) : Math.round(v));
const ic = (k) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${ICON[k]}" fill="currentColor" fill-rule="evenodd"/></svg>`;
const MOVE = { mouse: 5, touch: 9 };                                       // 이만큼(px) 움직이면 끌기로 본다

export class Dock {
  // o: { ui, view, cmd, onClose }
  constructor(o) {
    Object.assign(this, o); this.B = null; this.flat = !this.view.deck; this.P = new Map(); const e = $('build'); e.classList.toggle('flat', this.flat); this.fl = new Set(); this.vt = 'stat'; this.dr = 'p1'; this.ss = '';
    e.innerHTML = '<div id="bmap"></div><header id="bhead"></header><button data-b="wide" id="bwide" title="공격 범위 크게 보기" aria-label="공격 범위 크게 보기"><canvas id="brad"></canvas></button><section id="bpick" hidden></section><section id="bitem" class="slots" aria-label="아이템"></section><section id="bskill" class="slots" aria-label="스킬"></section><button data-b="close" id="bok">완료</button><section id="bbag"></section><section id="bflt" hidden></section><section id="bdock"></section><section id="bsheet" hidden></section><p id="bmsg" role="status"></p>'; e.innerHTML = tx(e.innerHTML); e.onclick = (q) => this.click(q);
    $('bbag').addEventListener('pointerdown', (q) => this.tileDown(q)); for (const t of ['pointermove', 'pointerup', 'pointercancel']) addEventListener(t, (q) => this.tileMove(q)); addEventListener('resize', () => { if (this.B) this.measure(); });
  }
  // 엔진이 정비를 시작했을 때(me.build) main.js 가 부른다. 방벽은 이미 서 있다
  open(snap) {
    const me = this.ui.me, m = snap.my; this.B = { sel: null, panel: '', put: null, cur: null, info: false, turn: null, show: null, sheet: '', drag: null, gold: m.gold, my: m, hp: m.hp, parts: me.parts, range: me.st.range, got: '', pick: null, lv: me.n + 1, wall: snap.P[this.ui.you]?.[17] || 0, pad: [0, 0, 0, 0] }; this.bh = {}; this.arm = null; this.P.clear(); this.pinch = 0;
    $('build').hidden = false; this.view.build = this.B; this.refresh(); this.view.deck?.open(); sfx('open');
  }
  // send: 내가 끝냈으면 엔진에 알린다. 엔진이 끝낸 경우(시간 초과, 침몰)에는 화면만 닫는다
  close(send = true) { if (!this.B) return; this.endDrag(false); this.cancelPut(); this.stopShow(); this.seen(); this.B = null; this.view.build = null; this.view.deck?.close(); $('build').hidden = true; if (send) this.cmd({ c: 'build', on: false }); this.onClose(); }
  // 새 상태를 받았을 때
  sync(m) { const B = this.B, t = B.my.dt, x = B.my.fx; B.my = m.my; B.hp = m.my.hp; B.wall = m.P[this.ui.you]?.[17] || 0; const g = m.my.gold; if (m.me || B.gold !== g || t !== m.my.dt || x !== m.my.fx) { B.gold = g; this.refresh(); } else if (this.flat) this.hpBars(); }
  // 정비 화면이 맡은 알림이면 true
  event(e) { const B = this.B; if (!B) return false; if ((e.e === 'feed' || e.e === 'trait') && e.at) B.sel = { x: e.at[0], y: e.at[1], z: e.at[2] }; if (e.e === 'loot' && B.sheet === 'shop') { B.got = this.ui.row(e.L); this.gn = (this.gn || 0) + 1; sfx('forge'); this.refresh(); return true; } return false; }
  // ── 상태 읽기
  sel() { const s = this.B.sel, q = s && this.ui.me.parts.find((q) => q[0] === s.x && q[1] === s.y && q[2] === s.z); return q ? { x: q[0], y: q[1], z: q[2], k: q[3], lv: q[4], mx: q[6] || '', dir: q[8] || 0 } : null; }
  grid() { const me = this.ui.me, m = new Map(); m.body = me.body; m.ship = this.ui.ship; for (const [x, y, z, k, lv, , mx, , dir] of me.parts) m.set(key(x, y, z), { x, y, z, k, lv, mx, dir }); return m; }
  // ── 그리기
  put(id, html, keep) { if (this.bh[id] === html) return; const e = $(id), L = [...e.querySelectorAll('.scroll')].map((n) => [n.scrollLeft, n.scrollTop]); this.bh[id] = html; e.innerHTML = tx(html); if (keep !== false) e.querySelectorAll('.scroll').forEach((n, i) => { if (L[i]) [n.scrollLeft, n.scrollTop] = L[i]; }); }
  refresh() {
    const B = this.B, me = this.ui.me; if (!B || !me) return; B.parts = me.parts; B.range = me.st.range; B.lv = me.n + 1; if (B.drag || B.turn) return;       // 끄는 동안에는 버튼을 바꾸지 않는다
    const q = this.sel(), my = B.my, st = me.st; if (!q) { B.sel = null; if (B.sheet !== 'shop') B.sheet = ''; } else if ((B.sheet === 'up' && !this.canUp(q)) || (B.sheet === 'mix' && !isGun(q.k))) B.sheet = '';
    // 정해진 레벨에 닿은 무기는 특성을 골라야 강화와 조합으로 돌아간다
    const pick = q && mustPick(q.k, q.lv, q.mx); if (pick && (B.sheet === 'up' || B.sheet === 'mix')) { B.sheet = 'trait'; this.te = ''; log.info('BUILD', { event: 'trait_popup', part: q.k, lv: q.lv, traits: q.mx }); } else if (!pick && B.sheet === 'trait') B.sheet = 'up'; if (B.sheet !== 'mix') this.mx = '';
    if (B.next && me.parts.length > B.next.n) { const o = B.next.q; B.next = null; if (this.have(o) && autoSpot(this.grid(), o.k, o.lv)) return this.add(o); }   // 벽은 이어서 놓는다
    if (q || B.sheet) this.cancelPut(); if (B.cur && !this.have(B.cur)) { B.cur = null; B.info = false; this.cancelPut(); } if (B.put) this.fitPut(); if (B.show && !((q || (B.info && B.cur?.k)) && this.vt === 'skill' && !B.sheet)) this.stopShow();
    this.put('bhead', `${si('gold', B.gold, '돈')}${si('lv', `Lv.${me.n + 1}`, '기지 레벨')}${si('cell', `${st.cells}/${st.body}`, '쓴 칸 / 본체 칸')}${si('pow', me.power, '전투력')}${my.dt ? si('time', fmtTime(my.dt), '방벽이 사라질 때까지', my.dt <= 15 ? ' warn' : '') : ''}`);
    const o = q || (B.panel && B.info && B.cur), h = o ? (o.item ? this.itemInfo(o.item) : this.stat(o)) : B.panel ? this.tray() : '', t = o ? `${o.item || o.k}${o.x ?? ''},${o.z ?? ''}${this.vt}` : [...this.fl].join();
    $('build').classList.toggle('open', !!h); this.put('bbag', `${h}<p class="drop">여기에 놓으면 떼어집니다</p>`, this.bt === t); this.bt = t; if (B.flt && (o || !B.panel)) B.flt = false; $('bflt').hidden = !B.flt; if (B.flt) this.put('bflt', this.filter());
    this.put('bdock', q ? this.bar(q) : B.panel ? this.bagBar() : this.menu(), false); this.put('bitem', this.ui.itemsRow('data-p')); this.put('bskill', this.ui.skills('data-p')); for (const id of ['bitem', 'bskill']) [...$(id).children].forEach((e, i) => e.setAttribute('aria-pressed', B.pick?.i === i && (B.pick.s === 'ult') === (id === 'bskill')));
    this.picker(); this.sheet(q); if (this.flat) this.map(q); this.radar(); this.measure();
  }
  // 배가 버튼에 가리지 않게 비워 둘 자리
  measure() { const a = $('bskill').getBoundingClientRect(), s = $('bdock').getBoundingClientRect(), w = innerWidth - s.left + 8; this.B.pad = [a.right + 8, 6, $('build').classList.contains('open') ? w : w * 0.5, 8]; }
  hpOf(q) { const i = q.x === undefined ? -1 : this.ui.me.parts.findIndex((o) => o[0] === q.x && o[1] === q.y && o[2] === q.z); return (this.B.hp?.[i] ?? 100) / 100; }
  canUp(q) { return q.k === 'core' || canUp(q.k); }
  have(o) { const me = this.ui.me; return o.item ? me.items[o.item] || 0 : me.inv[invKey(o.k, o.lv, o.mx)] || 0; }
  // 사거리창: 위가 뱃머리. 무기마다 초당 피해에 비례한 투명도로 겹쳐 칠해, 공격력이 모이는 곳일수록 진한 빨강이 된다. 고른 무기는 노란 테두리
  radar() {
    const B = this.B, me = this.ui.me, e = $('brad'), w = e.clientWidth || 110, h = e.clientHeight || 110, d = Math.min(2, devicePixelRatio || 1), x = e.getContext('2d'), g = this.grid(), D = B.drag || B.put, s = D ? (D.seen ? D : null) : this.sel(), sz = this.ui.ship ? sizeAt(me.n) : 1; if (e.width !== Math.round(w * d)) { e.width = Math.round(w * d); e.height = Math.round(h * d); }
    if (B.turn && s && !D) { s.dir = B.turn.dir; const o = g.get(key(s.x, s.y, s.z)); if (o) o.dir = s.dir; } if (D?.from) g.delete(key(...D.from)); if (D?.seen) g.set('drag', D); const all = carShape(g, B.range, sz), sel = s && isGun(s.k) ? gunShape(s.k, B.range, s.dir || 0) : null, R = Math.max(10, ...all) * 1.06, u = Math.min(w, h) / 2 / R;
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); x.translate(w / 2, h / 2); const P = (q, ox, oz) => { x.beginPath(); for (let i = 0; i < NA; i++) { const a = (i / NA) * 6.28319; x.lineTo(-(ox + Math.sin(a) * q[i]) * u, -(oz + Math.cos(a) * q[i]) * u); } x.closePath(); if (q[NA]) { x.moveTo((-ox + q[NA]) * u, -oz * u); x.arc(-ox * u, -oz * u, q[NA] * u, 0, 7); } };
    const G = [...g.values()].filter((q) => isGun(q.k)), T = G.reduce((a, q) => a + gunDps(q.k, q.lv, q.mx), 0), K = Math.min(2.3, 0.45 * G.length); x.fillStyle = '#e00d0d';
    for (const q of G) { const [a, b] = midOf(q); P(gunShape(q.k, B.range, q.dir || 0), a * sz, b * sz); x.globalAlpha = 1 - Math.exp((-K * gunDps(q.k, q.lv, q.mx)) / T); x.fill('evenodd'); } x.globalAlpha = 1;
    if (sel) { const [a, b] = midOf(s); P(sel, a * sz, b * sz); x.fillStyle = 'rgba(255,226,90,.16)'; x.fill('evenodd'); x.lineWidth = 1.5; x.strokeStyle = '#ffe25a'; x.stroke(); }
    x.beginPath(); if (this.ui.ship) for (const [a, b] of hullLines(cellsOf(g).length, me.n + 1).poly) x.lineTo(-a * sz * u, -b * sz * u); else { const [a, b, c, e2] = boxOf(g); x.rect(a * u, c * u, (b - a) * u, (e2 - c) * u); } x.closePath(); x.fillStyle = '#b97a42'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#4a2a14'; x.stroke();
    if (sel) { const [a, b] = midOf(s); x.beginPath(); x.arc(-a * sz * u, -b * sz * u, 3, 0, 7); x.fillStyle = '#ffe060'; x.fill(); } $('bwide').classList.toggle('on', !!B.wide);
  }
  btn(act, icon, name, sub = '', dot = false, no = false, c = '') { return `<button class="bb ${c}" data-b="${act}" ${no ? 'disabled' : ''}>${ic(icon)}<b>${name}</b>${sub !== '' ? `<small>${sub}</small>` : ''}${dot ? '<i class="dot"></i>' : ''}</button>`; }
  // 조작 버튼: 첫 화면
  menu() { const B = this.B, me = this.ui.me, n = Object.values(me.inv).reduce((a, b) => a + b, 0) + Object.values(me.items).reduce((a, b) => a + b, 0), c = B.my.fx; return this.btn('sheet:shop', 'shop', '상점', '', false, false, 'gold') + this.btn('bag', 'bag', '보관함', n || '', me.fresh.length > 0) + this.btn('fix', 'fix', '모두 수리', c || '', false, !c || B.gold < 1, c ? 'go' : ''); }
  // 조작 버튼: 보관함
  bagBar() { const B = this.B, me = this.ui.me, on = me.parts.filter((q) => q[1] === 1).length > 1; return this.btn('strip', 'off', this.arm === 'strip' ? '한 번 더' : '모두 해제', '', false, !on, this.arm === 'strip' ? 'arm' : '') + this.btn('cmd:mountAll', 'off', '모두 달기', '', false, !Object.keys(me.inv).length, 'flip') + this.btn('info', 'info', '정보', '', false, !B.cur, B.info ? 'go' : ''); }
  // 조작 버튼: 고른 부품
  bar(q) {
    const B = this.B, me = this.ui.me, core = q.k === 'core', pts = mustPick(q.k, q.lv, q.mx), c = q.y === 1 ? Math.ceil(fixCost(q.k, q.lv, me.n, this.hpOf(q)) - 1e-6) : 0, L = [];
    if (this.canUp(q)) L.push(this.btn('sheet:up', 'up', '강화', '', pts, false, 'go')); if (isGun(q.k)) L.push(this.btn('sheet:mix', 'mix', '조합', '', false, false, 'mix')); if (q.y === 1 && !core) L.push(this.btn('off', 'off', '떼기')); L.push(this.btn('fix:one', 'fix', '수리', c || '', false, !c || B.gold < 1, c ? 'gold' : '')); return L.join('');
  }
  x(act) { return `<button data-b="${act}" class="x" aria-label="닫기">✕</button>`; }
  // 보관함: 필터와 닫기 버튼, 그 아래 칸마다 그림·레벨·종류·개수. 위아래로 넘기고, 왼쪽으로 끌면 배에 바로 가져간다
  tray() {
    const B = this.B, A = this.things(), L = this.fl.size ? A.filter((o) => this.fl.has(o.t)) : A, c = B.cur && (B.cur.item ? `i:${B.cur.item}` : invKey(B.cur.k, B.cur.lv, B.cur.mx));
    return `<header class="bh"><button data-b="filter" class="fb${this.fl.size ? ' set' : ''}" aria-expanded="${!!B.flt}">${ic('filter')}<b>${this.fl.size === 1 ? TABS[[...this.fl][0]] : this.fl.size ? `필터 ${this.fl.size}` : '필터'}</b></button>${this.x('bag')}</header><div class="scroll tiles">${L.length ? L.map((o) => this.tile(o, `${o.item ? `data-i="${o.item}"` : this.ui.ref(o)} data-h="${o.h}"`, o.h === c)).join('') : `<p>${A.length ? '고른 종류가 보관함에 없습니다.' : '보관함이 비어 있습니다. 상점에서 뽑을 수 있습니다.'}</p>`}</div>`;
  }
  itemInfo(k) { const d = ITEMS[k]; return `<header class="bh"><h3>${d.name}</h3>${this.x('info')}</header><div class="scroll st"><img class="big" src="${this.ui.th[`i_${k}`]}" alt=""><p class="d">${d.d}.</p><p>가진 개수<b>${this.ui.me.items[k]}개</b></p><p>판매 값<b>${sellItem(k)}</b></p></div>`; }
  // 물건 한 칸: 그림, 레벨(아이템은 그림만), 종류, 개수, 새로 얻었으면 NEW
  things() { const me = this.ui.me, F = new Set(me.fresh); return [...this.ui.inv().map((q) => { const h = invKey(q.k, q.lv, q.mx); return { ...q, h, t: PARTS[q.k].type, nw: F.has(h), v: sellOf(q.k, q.lv), name: partName(q.k, q.lv, q.mx) }; }), ...ITEM_KEYS.filter((k) => me.items[k]).map((k) => ({ item: k, h: `i:${k}`, t: 'item', n: me.items[k], nw: F.has(`i:${k}`), v: sellItem(k), name: ITEMS[k].name }))]; }
  tile(o, at, on, price) { return `<button class="tl bg${o.item ? ' it' : ''}" ${at} aria-pressed="${!!on}" style="--c:${o.item ? '#7fd0c0' : lvColor(o.k, o.lv)}" title="${o.name}"><img src="${o.item ? this.ui.th[`i_${o.item}`] : this.ui.img(o.k, o.lv, o.mx)}" alt="${o.name}" draggable="false">${o.item ? '' : `<b>Lv.${o.lv}</b>`}<i class="ty">${ic(TYPE_IC[o.t])}</i>${o.n > 1 ? `<sup>${o.n}</sup>` : ''}${o.nw ? '<u class="new">NEW</u>' : ''}${price ? `<small>${this.coin()}${o.v}</small>` : ''}</button>`; }
  // 필터: 보관함 옆에 뜨는 작은 팝업. 여러 종류를 함께 고를 수 있고, 아무것도 고르지 않으면 전체
  filter() { const row = (k, t) => `<button data-b="tab:${k}" aria-pressed="${k === 'all' ? !this.fl.size : this.fl.has(k)}">${ic(k === 'all' ? 'bag' : TYPE_IC[k])}<b>${t}</b><i></i></button>`; return `<header class="bh"><h3>필터</h3>${this.x('filter')}</header><div class="opts">${Object.entries(TABS).map(([k, t]) => row(k, t)).join('')}</div>`; }
  // 보관함을 닫으면 새것 표시를 지운다
  seen() { if (this.B?.panel && this.ui.me?.fresh.length) this.cmd({ c: 'seen' }); }
  // 포수석처럼 맞닿은 병사 숙소가 올려 주는 발사 속도(엔진 recalc 과 같은 식)
  crew(q) { let c = 0; if (q.x !== undefined) for (const u of this.grid().values()) if (u.k === 'crew' && touching(u, q)) c += PARTS.crew.v * (1 + (u.lv - 1) * 0.5); return Math.min(1 + c, 2); }
  // 무기의 기본 스탯 6가지. 기본: 무기 레벨(강화)과 기지·유틸까지 오른 값, 추가: 특성(변형 포함)이 더한 값, 최종: 둘의 합
  six(q, mx = q.mx, lv = q.lv) {
    const st = this.ui.me.st, g = gunStat(q.k, mx), g0 = gunStat(q.k, ''), cr = st.rate * this.crew(q), T = STAT_TXT, pc = (v) => `${Math.round(v)}%`, n = (v) => `${Math.round(v)}`, r = (v) => `${v.toFixed(1)}/초`, c = (v) => `${v}개`;
    return [['dmg', gunDmg(q.k, lv, '') * st.dmg, gunDmg(q.k, lv, mx) * st.dmg, n], ['hp', partHp(q.k, lv, '') * st.hull, partHp(q.k, lv, mx) * st.hull, n], ['area', g0.area * st.area, g.area * st.area, pc], ['vel', g0.pv, g.pv, pc], ['rate', g0.rate * cr, g.rate * cr, r], ['hits', g0.hits, g.hits, c]].map(([k, a, b, F]) => { const e = parseFloat(F(b)) - parseFloat(F(a)); return { k, name: T[k], base: F(a), add: e > 0.01 ? `+${F(e)}` : '', end: F(b) }; });   // 추가는 보이는 두 수의 차이라 언제나 맞아떨어진다
  }
  // 특성을 mx 로 바꾸거나 레벨을 올렸을 때 달라지는 수치
  gainOf(q, mx, lv = q.lv) { const a = this.six(q), b = this.six(q, mx, lv); return a.map((o, i) => (o.end === b[i].end ? '' : `<small>${o.name} ${o.end}<u></u><b>${b[i].end}</b></small>`)).join(''); }
  // 오른쪽 창: 고른 부품. 무기는 스탯·특성·스킬 탭
  stat(q) {
    const d = PARTS[q.k], me = this.ui.me, B = this.B, st = me.st, gun = isGun(q.k), core = q.k === 'core', lift = d.type === 'lift', f = this.hpOf(q), hp = Math.round(partHp(q.k, q.lv, q.mx) * st.hull), v = gun ? this.vt : 'stat', row = (t, x) => `<p>${t}<b>${x}</b></p>`, out = q.x === undefined;
    let h = ''; if (v === 'trait') h = this.traitList(q); else if (v === 'skill') h = this.skillInfo(q); else {
      if (!lift && !out) h += `<div class="hpb${f <= 0.5 ? ' low' : ''}"><i style="width:${f * 100}%"></i><span>체력 ${core ? this.ui.core : `${Math.round(hp * f)} / ${hp}`}</span></div>`;
      if (core) { const V = levelFx(me.n + 1), pc = (x) => `${Math.round(x * 100)}%`; h += `<div class="hpb xpq"><i style="width:${Math.min(100, (B.my.xp / B.my.xn) * 100)}%"></i><span>경험치 ${B.my.xp} / ${B.my.xn}</span></div>${row('배 모습', SHIP_NAMES[V.stage])}${row('무기 피해', pc(st.dmg))}${row('부품 체력', pc(st.hull))}${row('전체 방어막', st.shield || '없음')}${row('스킬 칸', `${V.slots} / ${RULES.ultSlots}`)}${row('사거리', pc(st.range))}`; }
      else if (gun) h += `<table class="six"><tr><th></th><th>기본</th><th>추가</th><th>최종</th></tr>${this.six(q).map((o) => `<tr><th>${o.name}</th><td>${o.base}</td><td class="ad">${o.add}</td><td class="en">${o.end}</td></tr>`).join('')}</table>`;
      else if (!lift) h += `<table class="six"><tr><th></th><th>기본</th><th>추가</th><th>최종</th></tr><tr><th>내구도</th><td>${hp}</td><td class="ad"></td><td class="en">${hp}</td></tr></table>`;
      if (!gun) h += `<p class="d">${isWall(q.k) ? WALLS[wallTier(q.lv)].d : d.d}.</p>`; if (out) h += row('판매 값', sellOf(q.k, q.lv));
    }
    return `<header class="bh">${gun ? `<nav class="vt">${Object.entries(VIEWS).map(([k, t]) => `<button data-b="view:${k}" aria-pressed="${v === k}">${t}</button>`).join('')}</nav>` : '<span></span>'}${this.x(out ? 'info' : 'unsel')}</header><div class="scroll st"><header><img src="${this.ui.img(q.k, q.lv, q.mx)}" alt=""><h3>${partName(q.k, 0, q.mx)}<em>${core ? `Lv.${me.n + 1}` : canUp(q.k) ? `Lv.${q.lv}` : ''}</em></h3></header>${h}</div>`;
  }
  // 특성: 레벨과 지금 효과, 아직 열리지 않은 자리
  traitList(q) {
    const K = trKeys(q.mx), f = formOf(q.mx), fx = (e, n) => traitFx(q.k, e, n).map(([t, v]) => `<small>${t} <b>${v}</b></small>`).join('');
    return `<ul class="trl">${K.map((e) => `<li style="--c:${EL[e].c}">${this.ti(e)}<b>${EL[e].name}</b><em>Lv.${trN(q.mx, e)}</em><span>${fx(e, trN(q.mx, e))}</span></li>`).join('')}${Array.from({ length: Math.max(0, RULES.traitKinds - K.length) }, (_, i) => { const at = SLOT_AT[K.length + i]; return `<li class="no"><i class="ti"></i><b>빈 자리</b><em>${q.lv >= at ? '열림' : `Lv.${at}`}</em></li>`; }).join('')}</ul>${f ? `<p class="d"><b>${FORMS[f].name}</b> 모습: 공격력 +25%, 스킬이 ${FORMS[f].ult}(으)로 바뀜</p>` : ''}`;
  }
  // 스킬: 쓸 때의 피해와 범위. 움직임은 배 둘레에서 실제 효과로 보여 준다(deck.play)
  skillInfo(q) {
    const me = this.ui.me, f = formOf(q.mx), u = ultOf(q.k, f), S = ultStat(q.k, f, me.power, me.st.dmg), row = (t, v) => `<p>${t}<b>${v}</b></p>`;
    return `<h4>${u.name}${this.flat ? '' : `<button class="play" data-b="play">${ic('play')}${this.B.show ? '보는 중' : '보기'}</button>`}</h4><p class="d">${u.d}.</p>${S.x ? row('발사 속도', `모든 무기 ×${S.x}`) : `${row('피해', `${S.hit}`)}${row('횟수', `${S.n > 1 ? `${S.n}개씩 ` : ''}초당 ${S.per}번`)}${row('범위', `${S.R}칸`)}${S.r ? row('폭발 크기', `${S.r}칸`) : ''}`}${S.heal ? row('수리', `한 번에 ${Math.round(S.heal * 100)}%`) : ''}${row('마지막 폭발', `${S.end} (${ULT_END.R}칸)`)}${row('지속', `${RULES.ultTime}초, 무적`)}`;
  }
  play(q) { const f = formOf(q.mx), S = ultStat(q.k, f, this.ui.me.power); this.stopShow(); this.B.wide = false; this.B.show = { r: S.R || 18 }; this.view.deck?.play(this.B, q.k, f, this.ui.me.power, () => { if (this.B) { this.B.show = null; this.refresh(); } }); log.info('BUILD', { event: 'skill_preview', skill: q.k, form: f || 'none', range: S.R }); }
  stopShow() { if (this.B?.show) { this.B.show = null; this.view.deck?.stop(); } }
  ti(e) { return `<i class="ti" style="--c:${EL[e].c}"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="${TRAIT[e]}" fill="currentColor" fill-rule="evenodd"/></svg></i>`; }
  // 아이템창·스킬창의 칸을 누르면 그 위에 고를 것이 나온다
  picker() {
    const P = this.B.pick, me = this.ui.me, e = $('bpick'); e.hidden = !P; if (!P) return void (this.bh.bpick = ''); const ult = P.s === 'ult', L = ult ? [...new Set(me.parts.filter((q) => isGun(q[3])).map((q) => q[3]))] : ITEM_KEYS.filter((k) => me.items[k]), on = ult ? me.us[P.i]?.[0] : me.its[P.i];
    this.put('bpick', `<h4>${ult ? '스킬' : '아이템'} ${P.i + 1}번 칸</h4><div class="scroll">${L.map((k) => { const q = ult && this.ui.best(k), d = ult ? ultOf(k, me.us.find((u) => u && u[0] === k)?.[1] ?? formOf(q[6] || '')) : ITEMS[k]; return `<button data-pick="${k}" aria-pressed="${on === k}"><img src="${ult ? this.ui.img(k, q[4], q[6]) : this.ui.th[`i_${k}`]}" alt=""><span><b>${d.name}</b><small>${d.d}</small></span></button>`; }).join('') || `<p>${ult ? '무기를 달면 스킬이 생깁니다.' : '가진 아이템이 없습니다. 상점에서 뽑을 수 있습니다.'}</p>`}</div>`);
  }
  // ── 팝업: 강화(부품, 선원실), 상점
  sheet(q) {
    const B = this.B, e = $('bsheet'), t = B.sheet; e.hidden = !t; e.classList.toggle('full', t === 'shop'); if (!t) { this.bh.bsheet = ''; return; }
    this.put('bsheet', t === 'shop' ? this.shopSheet() : t === 'trait' ? this.traitSheet(q) : t === 'mix' ? this.mixSheet(q) : q.k === 'core' ? this.coreSheet() : this.upSheet(q), this.st === t); this.st = t;
  }
  top(title, right = '') { return `<header><h3>${title}</h3>${right}<button data-b="sheet:" class="x" aria-label="닫기">✕</button></header>`; }
  // 막대: 지금 값(진한 초록)과 다음 레벨에 오를 값(옅은 초록)
  gain(name, a, b, max) { return `<div class="gn"><i style="width:${Math.min(100, (b / max) * 100)}%"></i><i style="width:${Math.min(100, (a / max) * 100)}%"></i><span>${name}</span><b>${f1(a)}${b > a ? ` <em>+${f1(b - a)}</em>` : ''}</b></div>`; }
  foot(act, label, c, no) { return `<footer class="ft"><button class="lvb" data-b="${act}" ${no ? 'disabled' : ''}>${label}${c ? `<b>${this.coin()}${c}</b>` : ''}</button></footer>`; }
  // 부품 강화: 왼쪽에 그림과 오를 능력치, 오른쪽에 특성(벽은 모습)이 열리는 레벨과 팔 것, 가운데 아래에 강화 버튼. 돈으로만 올린다
  upSheet(q) {
    const B = this.B, me = this.ui.me, st = me.st, gun = isGun(q.k), wall = isWall(q.k), end = maxLvOf(q.k), top = q.lv >= end, n = Math.min(end, q.lv + 1), hp = (l) => partHp(q.k, l, q.mx) * st.hull, atk = (l) => gunDmg(q.k, l, q.mx) * st.dmg, c = top ? 0 : upCost(q.k, q.lv), grow = gun && footStep(q.k, n) !== footStep(q.k, q.lv);
    const left = `<div class="lf"><div class="pic"><img src="${this.ui.img(q.k, q.lv, q.mx)}" alt="">${top ? '' : `<u></u><img src="${this.ui.img(q.k, n, q.mx)}" alt="">`}</div>${gun ? this.gain('공격력', atk(q.lv), atk(n), atk(end)) : ''}${this.gain('내구도', hp(q.lv), hp(n), wall ? hp(Math.min(end, q.lv + 4)) : hp(end))}${grow ? '<p class="nx">다음 레벨부터 4칸(2×2)을 차지하고 공격력과 내구도가 크게 오릅니다</p>' : ''}</div>`;
    return `${this.top(`${partName(q.k, 0, q.mx)} <em>Lv.${q.lv}${top ? '' : ` → ${n}`}</em>`, `<p class="pts">돈 <b>${B.gold}</b></p>`)}<div class="scroll up">${left}<div class="rt">${gun ? this.track(q) : wall ? this.wallTrack(q) : ''}${this.sellBox()}</div></div>${this.foot('up', top ? '최고 레벨' : gun && n % RULES.pickEvery === 0 ? '강화하고 특성 선택' : '강화', c, top || B.gold < c)}`;
  }
  // 특성을 고르는 레벨: 지난 것은 고른 특성, 다음 것은 강조. 새 특성 자리가 열리는 레벨도 표시한다
  track(q) {
    const P = RULES.pickEvery, got = ownOf(q.mx).slice(1), nx = (Math.floor(q.lv / P) + 1) * P, L = []; for (let l = P, i = 0; l <= RULES.gunLv; l += P, i++) L.push(`<li class="${l <= q.lv ? 'ok' : l === nx ? 'nxt' : ''}">${got[i] && l <= q.lv ? this.ti(got[i]) : `<i class="ti q">${l <= q.lv ? '!' : '+'}</i>`}<b>Lv.${l}</b>${SLOT_AT.includes(l) ? '<small>새 자리</small>' : ''}</li>`);
    return `<h4>특성이 열리는 레벨<span>자리 ${slotsOf(q.lv)} / ${RULES.traitKinds}</span></h4><ol class="trk">${L.join('')}</ol><p class="tipl${nx === q.lv + 1 ? ' hot' : ''}">${nx > RULES.gunLv ? '특성을 모두 골랐습니다' : nx === q.lv + 1 ? `<strong>다음 강화(Lv.${nx})에서 특성을 고릅니다</strong>` : `Lv.${nx}에서 특성을 고릅니다. ${nx - q.lv}레벨 남음`}</p>`;
  }
  wallTrack(q) { const t = wallTier(q.lv), m = WALLS[t + 1]; return `<h4>벽이 바뀌는 레벨</h4><ol class="trk w">${WALLS.map((w, i) => `<li class="${i <= t ? 'ok' : i === t + 1 ? 'nxt' : ''}"><img src="${this.ui.img('wall', w.at)}" alt=""><b>Lv.${w.at}</b></li>`).join('')}</ol><p class="tipl${m && m.at === q.lv + 1 ? ' hot' : ''}">${m ? `Lv.${m.at} <strong>${m.name}</strong>: ${m.d}` : '가장 좋은 벽입니다'}</p>`; }
  // 판매: 보관함의 부품과 아이템. 실수로 팔지 않게 처음에는 두 번 누른다
  sellBox() {
    const cell = (o) => `<button class="tl sl2${o.item ? ' it' : ''}${this.arm === o.h ? ' arm' : ''}" data-sell='${JSON.stringify(o.item ? { item: o.item } : { k: o.k, lv: o.lv, mx: o.mx })}' data-h="${o.h}" title="${o.name}" style="--c:${o.item ? '#7fd0c0' : lvColor(o.k, o.lv)}"><img src="${o.item ? this.ui.th[`i_${o.item}`] : this.ui.img(o.k, o.lv, o.mx)}" alt="${o.name}">${this.arm === o.h ? '<b>판매?</b>' : o.item ? '' : `<b>Lv.${o.lv}</b>`}${o.n > 1 ? `<sup>${o.n}</sup>` : ''}<small>${this.coin()}${o.v}</small></button>`;
    return `<h4>팔아서 돈 마련<span>보관함에 있는 것을 두 번 누르면 팝니다</span></h4><div class="mats">${this.things().map(cell).join('') || '<p>보관함이 비어 있습니다.</p>'}</div>`;
  }
  coin() { return `<img src="${this.ui.th.coin}" alt="돈">`; }
  // 특성 선택: 정해진 레벨마다 저절로 뜬다. 닫는 버튼이 없고, 하나를 골라야 강화로 돌아간다
  traitSheet(q) {
    const e = this.te && canTrait(q.k, q.lv, q.mx, this.te) ? this.te : (this.te = ''), f = formOf(q.mx), m = e && formOf(addEl(q.mx, e));
    const card = (k) => { const n = trN(q.mx, k), ok = canTrait(q.k, q.lv, q.mx, k); return `<button data-b="trait:${k}" class="${n ? 'own' : ''}${ok ? ' can' : ''}${e === k ? ' arm' : ''}" style="--c:${EL[k].c}" ${ok ? '' : 'disabled'}>${this.ti(k)}<b>${EL[k].name}</b><em>${ok ? `Lv.${n + 1}` : n ? `Lv.${n}` : ''}</em><span>${ok ? this.gainOf(q, addEl(q.mx, k)) : `<small>${n >= RULES.traitMax ? '끝까지 올림' : '자리 없음'}</small>`}</span></button>`; };
    return `<header><img src="${this.ui.img(q.k, q.lv, q.mx)}" alt=""><h3>${partName(q.k, 0, q.mx)} <em>Lv.${q.lv}</em> 특성 선택</h3></header><div class="scroll pk"><div class="trs">${EL_KEYS.map(card).join('')}</div>${m && m !== f ? `<p class="tipl hot"><strong>${FORMS[m].name} 모습으로 변형됩니다</strong></p>` : ''}</div>${this.foot('pick', e ? `${EL[e].name} Lv.${trN(q.mx, e) + 1} 선택` : '올릴 특성을 고르세요', 0, !e)}`;
  }
  // 조합: 재료 무기의 특성 하나를 그 단계 그대로 옮긴다. 레벨은 오르지 않는다
  mixSheet(q) {
    const B = this.B, L = []; for (const o of this.ui.inv()) if (isGun(o.k)) for (const e of trKeys(o.mx)) if (!mixWhy(q, o, e)) L.push({ o, e, c: mixCost(q, o, e), x: JSON.stringify({ k: o.k, lv: o.lv, mx: o.mx, e }) });
    const s = L.find((t) => t.x === this.mx), mx = s ? mixIn(q, s.o, s.e) : q.mx, m = s && formOf(mx);
    const left = `<div class="lf"><div class="pic"><img src="${this.ui.img(q.k, q.lv, q.mx)}" alt="">${s ? `<u></u><img src="${this.ui.img(q.k, q.lv, mx)}" alt="">` : ''}</div><p class="own">${trKeys(q.mx).map((e) => `<span>${this.ti(e)}${trN(q.mx, e)}</span>`).join('')}</p>${s ? `<p class="nx"><b>${EL[s.e].name} Lv.${trN(mx, s.e)}</b>${this.gainOf(q, mx)}${m && m !== formOf(q.mx) ? `<strong>${FORMS[m].name} 모습으로 변형됩니다</strong>` : ''}</p>` : ''}</div>`;
    const card = ({ o, e, c, x }) => `<button class="mx${x === this.mx ? ' arm' : ''}${B.gold < c ? ' poor' : ''}" data-x='${x}' style="--c:${EL[e].c}"><img src="${this.ui.img(o.k, o.lv, o.mx)}" alt=""><span><small>${partName(o.k, 0, o.mx)} Lv.${o.lv}</small><b>${this.ti(e)}${EL[e].name} Lv.${trN(o.mx, e)}</b><em>돈 ${c}</em></span></button>`;
    return `${this.top(`${partName(q.k, 0, q.mx)} <em>Lv.${q.lv}</em> 조합`)}<div class="scroll up">${left}<div class="rt"><h4>가져올 특성<span>재료 무기는 사라지고 레벨은 그대로입니다</span></h4>${L.length ? `<div class="mxs">${L.map(card).join('')}</div>` : `<p>쓸 수 있는 재료가 없습니다. 보관함에 Lv.${q.lv} 이상이고 이 무기에 없는(또는 레벨이 더 높은) 특성을 가진 무기가 있어야 합니다.</p>`}</div></div>${this.foot('mix', s ? '조합' : '가져올 특성을 고르세요', s?.c, !s || B.gold < s.c)}`;
  }
  // 기지 경험치로 바꿀 부품과 아이템. 2레벨부터의 장비는 실수로 잃지 않게 한 번 더 누른다
  matBox() {
    const me = this.ui.me, xp = (v) => Math.max(1, Math.round(v * RULES.shipMat)), cell = (d, h, c, img, v, n, lv, name) => `<button class="tl sl2${lv ? '' : ' it'}${this.arm === h ? ' arm' : ''}" title="${name || ''}" data-m='${JSON.stringify(d)}' data-h="${h}" data-lv="${lv}" style="--c:${c}"><img src="${img}" alt="">${lv ? `<b>${this.arm === h ? '한 번 더' : `Lv.${lv}`}</b>` : ''}${n > 1 ? `<sup>${n}</sup>` : ''}<small>+${v}</small></button>`;
    const M = [...this.ui.inv().map((o) => cell({ k: o.k, lv: o.lv, mx: o.mx }, invKey(o.k, o.lv, o.mx), lvColor(o.k, o.lv), this.ui.img(o.k, o.lv, o.mx), xp(sellOf(o.k, o.lv)), o.n, o.lv)), ...ITEM_KEYS.filter((k) => me.items[k]).map((k) => cell({ item: k }, `i:${k}`, '#7fd0c0', this.ui.th[`i_${k}`], xp(sellItem(k)), me.items[k], 0, ITEMS[k].name))];
    return `<h4>재료<span>부품과 아이템을 기지 경험치로 바꿉니다</span></h4><div class="mats">${M.join('') || '<p>보관함이 비어 있습니다.</p>'}</div>`;
  }
  // 선원실 강화 = 기지 레벨업: 다음 레벨에 달라지는 것을 모두 보여 주고, 부품·아이템·돈으로 올린다
  coreSheet() {
    const me = this.ui.me, B = this.B, my = B.my, c = my.lc, lv = me.n + 1, a = levelFx(lv), b = levelFx(lv + 1), up = (v) => `+${Math.round((v - 1) * 100)}%`, pc = (v) => `${Math.round(v * 100)}%`, at = (L) => L.find((v) => v > lv), tier = (l) => { const T = TIERS.map((_, i) => i).filter((i) => inTier(i, l)); return T.length > 1 ? `${T[0] + 1}~${T.at(-1) + 1}단계` : `${T[0] + 1}단계`; }, wait = (L, t) => { const n = at(L); return n ? `Lv.${n}에 ${t}` : '끝까지 올렸습니다'; };
    // [이름, 지금, 다음, 나빠지면 1, 다음 레벨에 그대로일 때 언제 바뀌는지]
    const R = [['칸', me.st.body, me.st.body + bodyGain(lv)], ['무기 피해', up(a.dmg), up(b.dmg)], ['부품 체력', up(a.hull), up(b.hull)], ['스킬 칸', `${a.slots}칸`, `${b.slots}칸`, 0, wait(RULES.ultLv, `${a.slots + 1}번째 칸`)], ['전체 방어막', a.dome || '없음', b.dome, 0, wait(SHIP_AT, `+${RULES.lvlDome}`)], ['모습', SHIP_NAMES[a.stage], SHIP_NAMES[b.stage], 0, wait(SHIP_AT, SHIP_NAMES[a.stage + 1])], ['크기', pc(a.size), pc(b.size)], ['칠 수 있는 꾸러미', tier(lv), tier(lv + 1)], ['이동 속도', pc(a.top / levelFx(1).top), pc(b.top / levelFx(1).top), 1], ['사거리', pc(a.range / levelFx(1).range), pc(b.range / levelFx(1).range), 1]];
    const row = ([t, x, y, bad, w]) => `<li class="${String(x) === String(y) || (x === '없음' && !y) ? 'same' : bad ? 'bad' : ''}"><span>${t}</span><b>${x}${String(x) === String(y) || (x === '없음' && !y) ? '' : ` <i></i> <em>${y}</em>`}</b>${w && (x === y || (x === '없음' && !y)) ? `<small>${w}</small>` : ''}</li>`;
    const left = `<div class="lf"><div class="pic"><img src="${this.ui.coreImg(lv)}" alt="">${a.stage !== b.stage && this.ui.ship ? `<u></u><img src="${this.ui.coreImg(lv + 1)}" alt="">` : ''}</div><div class="xpb"><i style="width:${Math.min(100, (my.xp / my.xn) * 100)}%"></i><span>경험치 ${my.xp} / ${my.xn}</span></div><button class="wide" data-b="auto" aria-pressed="${me.auto}">주운 부품 자동 장착 ${me.auto ? '켬' : '끔'}</button></div>`;
    return `${this.top(`선원실 <em>기지 Lv.${lv} → ${lv + 1}</em>`)}<div class="scroll up">${left}<div class="rt"><h4>레벨업 효과</h4><ul class="fxs">${R.map(row).join('')}</ul>${this.matBox()}</div></div>${this.foot('cmd:level', '레벨업', c, B.gold < c)}`;
  }
  // 상점: 왼쪽에서 뽑을 것을, 오른쪽에서 팔 것을 고르고 그 아래 버튼으로 뽑거나 판다. 탭이 없어 뽑은 것을 바로 팔 수 있다
  shopSheet() {
    const B = this.B, im = { p1: 'box', p2: 'box', p3: 'hbox', i1: 'ibox', i2: 'ibox', i3: 'hibox' }, d = DRAWS[this.dr], A = this.things(), o = A.find((q) => q.h === this.ss);
    const card = (k) => `<button data-b="dr:${k}" class="dw g${k[1]}" aria-pressed="${this.dr === k}"><img src="${this.ui.th[im[k]]}" alt=""><b>${DRAWS[k].name.replace(' 뽑기', '')}</b><em class="${B.gold < DRAWS[k].cost ? 'poor' : ''}">${this.coin()}${DRAWS[k].cost}</em></button>`;
    const buy = `<section><h4>뽑기</h4><div class="scroll dws">${['p1', 'i1', 'p2', 'i2', 'p3', 'i3'].map(card).join('')}</div><div class="inf${B.got ? ' got' : ''}" data-n="${B.got ? this.gn : ''}">${B.got || `<span>${d.d}</span>`}</div></section>`;
    const sell = `<section><h4>내 보관함<span>고른 뒤 판매</span></h4><div class="scroll tiles">${A.length ? A.map((q) => this.tile(q, `data-s="${q.h}" data-h="${q.h}"`, q === o, true)).join('') : '<p>보관함이 비어 있습니다.</p>'}</div><div class="inf">${o ? `<span>${o.name}</span><b>${o.n}개</b>` : '<span>팔 물건을 고르세요</span>'}</div></section>`;
    const b = (act, t, c, no, k) => `<button class="lvb ${k}" data-b="${act}" ${no ? 'disabled' : ''}>${t}${c ? `<b>${this.coin()}${c}</b>` : ''}</button>`;
    return `${this.top('상점', `<p class="pts">돈 <b>${B.gold}</b></p>`)}<div class="shp">${buy}${sell}</div><footer class="ft two"><div>${b(`buy:${this.dr}`, '뽑기', d.cost, B.gold < d.cost, '')}</div><div>${b('sell:one', '판매', o?.v, !o, 'org')}${o?.n > 1 ? b('sell:all', '모두 판매', o.v * o.n, false, 'org') : ''}</div></footer>`;
  }
  say(m) { this.ui.event({ e: 'msg', m, k: 'bad' }); sfx('deny'); }
  // ── 버튼
  click(e) {
    const B = this.B, b = e.target.closest('button'); if (!B) return; if (this.noClick) { this.noClick = false; return; }
    if (!b || b.disabled) { if (this.flat && !b && e.target.id === 'bmap') { B.sel = null; this.refresh(); } return; } if (B.sheet === 'trait' && !b.closest('#bsheet')) return this.say('특성을 먼저 고르세요'); sfx('ui'); if (b.dataset.at || b.dataset.cell) return this.flatClick(b.dataset);
    if (b.dataset.m) { const h = b.dataset.h, o = JSON.parse(b.dataset.m); if (o.lv > 1 && this.arm !== h) { this.arm = h; return this.refresh(); } this.arm = null; this.cmd({ c: 'feed', b: o }); return this.refresh(); }
    if (b.dataset.sell) { const h = b.dataset.h; if (this.arm !== h) { this.arm = h; return this.refresh(); } this.cmd({ c: 'sell', ...JSON.parse(b.dataset.sell) }); return this.refresh(); }
    if (b.dataset.h && this.ui.me.fresh.includes(b.dataset.h)) this.cmd({ c: 'seen', h: b.dataset.h });
    if (b.dataset.s) { this.ss = b.dataset.s; return this.refresh(); }
    if (b.dataset.i) { this.cancelPut(); B.flt = false; B.cur = { item: b.dataset.i }; return this.refresh(); }
    if (b.dataset.k) { B.flt = false; return this.add(b.dataset); }
    if (b.dataset.p) { const [s, i] = b.dataset.p.split(':'), P = B.pick; if (s === 'ult' && +i >= ultOpen(this.ui.me.n + 1)) return this.say(`기지 Lv.${RULES.ultLv[i]}에 열리는 스킬 칸입니다`); B.pick = P && P.s === s && P.i === +i ? null : { s, i: +i }; B.sheet = ''; B.wide = false; return this.refresh(); }
    if (b.dataset.pick) { this.cmd({ c: 'skill', s: B.pick.s, i: B.pick.i, k: b.dataset.pick }); B.pick = null; return this.refresh(); }
    if (b.dataset.x) { this.mx = this.mx === b.dataset.x ? '' : b.dataset.x; return this.refresh(); }
    const [a, v] = (b.dataset.b || '').split(':'), armed = this.arm; this.arm = null; B.pick = null;
    if (a !== 'wide') B.wide = false; if (a !== 'filter' && a !== 'tab') B.flt = false; if (a === 'close') return this.close(); if (a === 'wide') { this.stopShow(); B.wide = !B.wide; } else if (a === 'filter') B.flt = !B.flt; else if (a === 'tab') { if (v === 'all') this.fl.clear(); else if (!this.fl.delete(v)) this.fl.add(v); if (this.fl.size === Object.keys(TYPE_IC).length) this.fl.clear(); } else if (a === 'bag') { this.seen(); B.panel = B.panel ? '' : 'bag'; B.cur = null; B.info = false; B.sel = null; this.cancelPut(); } else if (a === 'info') B.info = !B.info; else if (a === 'unsel') B.sel = null; else if (a === 'dr') { this.dr = v; B.got = ''; } else if (a === 'sell') { const o = this.things().find((o) => o.h === this.ss); if (o) this.cmd({ c: 'sell', ...(o.item ? { item: o.item } : { k: o.k, lv: o.lv, mx: o.mx }), n: v === 'all' ? o.n : 1 }); }
    else if (a === 'view') { this.vt = v; B.sheet = ''; if (v === 'skill') { const q = this.sel() || B.cur; if (q && !q.item) this.play(q); } else this.stopShow(); } else if (a === 'play') { const q = this.sel() || B.cur; if (q && !q.item) this.play(q); }
    else if (a === 'sheet') { B.sheet = B.sheet === v ? '' : v; if (v === 'shop') { B.sel = null; B.got = ''; this.ss = ''; } } else if (a === 'cmd') this.cmd({ c: v }); else if (a === 'up') this.cmd({ c: 'up', a: B.sel });
    else if (a === 'strip') { if (armed === 'strip') this.cmd({ c: 'strip' }); else this.arm = 'strip'; } else if (a === 'fix') this.cmd(v ? { c: 'fix', x: B.sel.x, z: B.sel.z } : { c: 'fix' });
    else if (a === 'trait') this.te = v; else if (a === 'pick') { const e = this.te; this.te = ''; if (e) this.cmd({ c: 'trait', a: B.sel, e }); } else if (a === 'mix') { const o = this.mx && JSON.parse(this.mx); this.mx = ''; if (o) this.cmd({ c: 'combine', a: B.sel, b: o, e: o.e }); } else if (a === 'buy') this.cmd({ c: 'buy', k: v }); else if (a === 'off') this.off(B.sel); else if (a === 'auto') this.cmd({ c: 'auto', on: !this.ui.me.auto }); this.refresh();
  }
  off(s) { const n = this.ui.me.parts.length; this.B.sheet = ''; this.cmd({ c: 'remove', x: s.x, y: s.y, z: s.z }); if (this.ui.me.parts.length < n) this.B.sel = null; }
  // 보관함에서 누르기: 배 위의 알맞은 자리에 미리 띄운다. 끌거나 다른 칸을 눌러 맞추고, 떠 있는 부품을 한 번 더 누르면 단다
  add(d) {
    const B = this.B, q = { k: d.k, lv: +d.lv, mx: d.mx || '' }, g = this.grid(), s = autoSpot(g, q.k, q.lv); this.cancelPut(); B.cur = { ...q }; B.sheet = '';
    if (this.flat) { if (s) this.place(q, s); else this.say('빈칸이 없습니다. 기지 레벨을 올리면 칸이 늘어납니다'); return this.refresh(); }
    const F = footStep(q.k, q.lv) * 0.5, [x, , z] = s || [0, 1, 1]; B.put = { ...q, from: null, x, y: 1, z, seen: true, grab: [F, F] }; this.fitPut(); this.view.deck.lift(q); if (!s) this.say(footOf(q).length > 1 ? `${footOf(q).length}칸을 차지합니다. 부품을 옮겨 2×2칸을 비우세요` : '빈칸이 없습니다. 기지 레벨을 올리면 칸이 늘어납니다'); this.refresh();
  }
  // 미리 띄운 부품을 놓을 수 있는지 다시 본다
  fitPut() { const D = this.B.put, g = this.grid(); D.why = whyNot(g, D.k, D.x, 1, D.z, D.lv); D.ok = !D.why; if (isGun(D.k)) D.dir = autoDir(g, D); }
  cancelPut() { const B = this.B; if (!B?.put) return; B.put = null; this.view.deck?.lift(null); }
  // 떠 있는 부품을 단다. 벽은 잇달아 놓을 수 있게 다음 것을 다시 띄운다
  confirm() { const B = this.B, D = B.put; if (!D.ok) return this.say(D.why); const q = { k: D.k, lv: D.lv, mx: D.mx }; this.cancelPut(); if (PARTS[q.k].type === 'block') B.next = { q, n: this.ui.me.parts.length }; this.place(q, [D.x, 1, D.z]); }
  place(q, [x, y, z]) { this.cmd({ c: 'place', k: q.k, lv: q.lv, mx: q.mx, x, y, z }); if (!this.have(q)) this.B.cur = null; this.refresh(); }
  // ── 끌기
  startDrag(q, from, px, py, grab = [0, 0]) {
    const B = this.B, F = footStep(q.k, q.lv) * 0.5; B.sheet = ''; B.pick = null; B.wide = false; { const g = this.grid(), o = from && g.get(key(...from)); if (o && isGun(q.k) && o.dir !== autoDir(g, o)) q.keep = o.dir; }   /* 직접 돌려 둔 무기는 옮겨도 그쪽을 본다 */ this.cancelPut(); this.stopShow(); B.drag = { ...q, from, seen: !!from, ok: !!from, grab: [grab[0] + F, grab[1] + F] }; $('build').classList.add('drag'); $('build').classList.toggle('from', !!from); this.view.deck.lift(q, from); sfx('ui'); this.dragTo(px, py); log.debug('BUILD', { event: 'drag', part: q.k, lv: q.lv, from: from ? from.join() : 'bag' });
  }
  dragTo(px, py) {
    const D = this.B.drag, bag = $('bbag').getBoundingClientRect(), p = this.view.deck.at(px, py), g = this.grid(); D.over = !!D.from && px > bag.left - 4; $('build').classList.toggle('over', D.over); if (!p) return;
    const x = Math.round(p[0] - D.grab[0]), z = Math.round(p[1] - D.grab[1]), base = D.from ? g.get(key(...D.from)) : null; if (x === D.x && z === D.z && D.seen !== D.over) return;
    const C = cellsOf(g), near = C.some(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - z)) <= 2); D.x = x; D.y = 1; D.z = z; D.seen = near && !D.over; D.why = near ? whyNot(g, D.k, x, 1, z, D.lv, base) : '본체를 벗어났습니다'; D.ok = !D.why; D.swap = null;
    if (!D.ok && base) { const o = partAt(g, x, 1, z); if (o && o !== base && footStep(o.k, o.lv) === footStep(D.k, D.lv)) { D.swap = o; D.ok = true; D.x = o.x; D.z = o.z; } }   // 같은 크기의 부품 위에 놓으면 자리를 바꾼다
    if (isGun(D.k)) { D.dir = D.keep ?? autoDir(g, D); this.radar(); }
  }
  endDrag(drop) {
    const B = this.B, D = B?.drag; if (!D) return; B.drag = null; $('build').classList.remove('drag', 'over', 'from'); if (D.from || !D.seen || !drop) this.view.deck.lift(null);
    if (drop && D.over) this.off({ x: D.from[0], y: 1, z: D.from[2] });
    else if (drop && D.seen && D.from && (D.x !== D.from[0] || D.z !== D.from[2])) { if (D.ok) { this.cmd({ c: 'move', x: D.from[0], y: 1, z: D.from[2], tx: D.x, tz: D.z }); B.sel = { x: D.x, y: 1, z: D.z }; if (!this.sel()) B.sel = null; } else this.say(D.why); }
    else if (drop && D.seen && !D.from) { B.put = D; B.cur = { k: D.k, lv: D.lv, mx: D.mx }; B.sel = null; }   // 놓은 자리에 띄워 둔다. 한 번 더 눌러야 달린다
    this.refresh();
  }
  // 보관함의 부품을 왼쪽으로 끌면 배로 옮긴다. 위아래로 끌면 목록이 넘어간다(터치는 CSS touch-action 이 가른다)
  tileDown(e) { const b = e.target.closest('.tl'); this.noClick = false; if (!b || !b.dataset.k || b.dataset.m || b.dataset.sell || this.flat || (e.button ?? 0) > 0) return; this.tp = { id: e.pointerId, x: e.clientX, y: e.clientY, q: { k: b.dataset.k, lv: +b.dataset.lv, mx: b.dataset.mx || '' }, m: e.pointerType === 'mouse' ? MOVE.mouse : MOVE.touch }; }
  tileMove(e) {
    const t = this.tp; if (!t || t.id !== e.pointerId || !this.B) return; if (e.type !== 'pointermove') { this.tp = null; if (t.on) { this.endDrag(e.type === 'pointerup'); this.noClick = true; setTimeout(() => { this.noClick = false; }, 60); } return; }
    if (!t.on && Math.hypot(e.clientX - t.x, e.clientY - t.y) > t.m) { t.on = true; this.startDrag(t.q, null, e.clientX, e.clientY); } if (t.on) this.dragTo(e.clientX, e.clientY);
  }
  // 배 위의 손가락·마우스(캔버스). 부품 위면 끌기, 빈 곳이면 화면 밀기, 두 손가락이면 확대
  down(e) {
    if (this.B.sheet === 'trait') return this.say('특성을 먼저 고르세요'); if (this.B.flt) { this.B.flt = false; return this.refresh(); } if (this.B.turn || this.flat || (e.button ?? 0) > 0) return; const dk = this.view.deck; this.P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.P.size === 2) { this.endDrag(false); this.c = null; this.pinch = this.span(); return; } if (this.P.size > 2) return;
    const turn = dk.onAim(e.clientX, e.clientY), up = this.B.put && dk.hitBox(e.clientX, e.clientY, this.B.put), q = up ? null : dk.hit(e.clientX, e.clientY), p = dk.at(e.clientX, e.clientY); this.stopShow(); this.c = { turn, up, id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, q, p, m: e.pointerType === 'mouse' ? MOVE.mouse : MOVE.touch };
  }
  span() { const [a, b] = [...this.P.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; }
  move(e) {
    const o = this.P.get(e.pointerId), c = this.c, dk = this.view.deck; if (!o) { if (dk && e.pointerType === 'mouse') $('game').style.cursor = dk.hit(e.clientX, e.clientY)?.y === 1 ? 'grab' : 'default'; return; } o.x = e.clientX; o.y = e.clientY; if (this.P.size === 2 && this.pinch) { const s = this.span(); this.zoom(s / this.pinch); this.pinch = s; return; }
    if (!c || c.id !== e.pointerId) return; if (!c.on) { if (Math.hypot(e.clientX - c.x, e.clientY - c.y) <= c.m) return; c.on = c.turn ? 'turn' : c.up ? 'put' : c.q && c.q.y === 1 ? 'part' : 'pan'; if (c.on === 'turn') this.B.turn = { dir: this.sel().dir }; if (c.on === 'put') { const D = this.B.put; this.B.put = null; const F = footStep(D.k, D.lv) * 0.5; D.grab = c.p ? [c.p[0] - D.x, c.p[1] - D.z] : [F, F]; this.B.drag = D; $('build').classList.add('drag'); } if (c.on === 'part') { const q = this.ui.me.parts.find((u) => u[0] === c.q.x && u[1] === 1 && u[2] === c.q.z); if (!q) { c.on = 'pan'; } else { this.B.sel = { x: q[0], y: 1, z: q[2] }; this.startDrag({ k: q[3], lv: q[4], mx: q[6] || '' }, [q[0], 1, q[2]], e.clientX, e.clientY, this.grab(c, q)); } } }
    if (c.on === 'turn') this.turnTo(e.clientX, e.clientY); else if (c.on === 'part' || c.on === 'put') this.dragTo(e.clientX, e.clientY); else { dk.pan[0] -= (e.clientX - c.lx) / dk.unit; dk.pan[1] += (e.clientY - c.ly) / dk.unit; } c.lx = e.clientX; c.ly = e.clientY;
  }
  // 빨간 화살표를 끌면 무기가 손끝을 바라본다. 15도에 가까우면 붙는다
  turnTo(px, py) { const q = this.sel(), p = this.view.deck.at(px, py); if (!q || !p) return; const [x, z] = midOf(q), a = Math.atan2(p[0] - x, p[1] - z) * 180 / Math.PI, s = Math.round(a / 15) * 15, d = ((Math.round(Math.abs(a - s) < 3 ? s : a) % 360) + 360) % 360; if (d !== this.B.turn.dir) { this.B.turn.dir = d; this.radar(); } }
  endTurn(ok) { const T = this.B.turn, q = this.sel(); this.B.turn = null; if (ok && q && T.dir !== q.dir) this.cmd({ c: 'turn', x: q.x, y: 1, z: q.z, a: T.dir }); this.refresh(); }
  // 부품의 가운데에서 얼마나 떨어진 곳을 잡았는지. 높은 부품의 윗부분을 잡아도 손끝을 따라오게 한다
  grab(c, q) { const f = footStep(q[3], q[4]) * 0.5; return c.p ? [c.p[0] - q[0] - f, c.p[1] - q[2] - f] : [0, 0]; }
  up(e) {
    const c = this.c; this.P.delete(e.pointerId); if (this.P.size < 2) this.pinch = 0; if (!c || c.id !== e.pointerId) return; this.c = null; const ok = e.type === 'pointerup'; if (c.on === 'turn') return this.endTurn(ok); if (c.on === 'part' || c.on === 'put') return this.endDrag(ok || c.on === 'put'); if (c.on || !ok) return;
    const B = this.B, q = c.q, s = B.sel; if (B.put) { if (c.up) return this.confirm(); const D = B.put, F = footStep(D.k, D.lv) * 0.5, x = c.p && Math.round(c.p[0] - F), z = c.p && Math.round(c.p[1] - F); if (!q && c.p && cellsOf(this.grid()).some(([a, b]) => a === Math.round(c.p[0]) && b === Math.round(c.p[1]))) { D.x = x; D.z = z; sfx('ui'); return this.refresh(); } this.cancelPut(); B.cur = null; if (!q) return this.refresh(); }
    B.sheet = ''; B.flt = false; B.pick = null; B.wide = false; this.arm = null; B.sel = q && !(s && s.x === q.x && s.y === q.y && s.z === q.z) ? { x: q.x, y: q.y, z: q.z } : null; sfx('ui'); this.refresh();
  }
  zoom(k) { const d = this.view.deck; if (d) d.zoom = Math.max(0.6, Math.min(3, d.zoom * k)); }
  esc() { const B = this.B; if (B.sheet === 'trait') return this.say('특성을 먼저 고르세요'); if (B.drag) this.endDrag(false); else if (B.sheet || B.pick) { B.sheet = ''; B.pick = null; this.refresh(); } else if (B.put || B.sel || B.info) { this.cancelPut(); B.sel = null; B.info = false; this.refresh(); } else if (B.flt) { B.flt = false; this.refresh(); } else if (B.panel) { this.seen(); B.panel = ''; B.cur = null; this.refresh(); } else this.close(); }
  // ── 2D 화면(이전 버전): 3D 배가 없으므로 단순한 격자로 고르고, 고른 뒤 빈칸을 누르면 옮긴다
  map(s) {
    const g = this.grid(), C = cellsOf(g), xs = C.map((c) => c[0]), zs = C.map((c) => c[1]), x1 = Math.max(...xs), z1 = Math.max(...zs), used = new Set(), at = (x, z, a = 1) => `style="grid-area:${z1 - z + 1}/${x1 - x + 1}/span ${a}/span ${a}`; let o = '';
    this.ui.me.parts.forEach(([x, y, z, k, lv, , mx], i) => { if (y !== 1) return; const n = footOf({ k, lv }).length > 1 ? 2 : 1; for (const [a, b] of footOf({ k, lv })) used.add(key(x + a, 1, z + b)); o += `<button class="t" data-at="${x},${y},${z}" data-i="${i}" aria-pressed="${s?.x === x && s?.z === z && s?.y === 1}" title="${partName(k, lv, mx || '')}" ${at(x + n - 1, z + n - 1, n)};--c:${lvColor(k, lv)}"><img src="${this.ui.img(k, lv, mx || '')}" alt=""><i></i></button>`; });
    const base = s && g.get(key(s.x, s.y, s.z)); for (const [x, z] of C) if (!used.has(key(x, 1, z))) o += `<button class="c${s?.y === 1 && !whyNot(g, s.k, x, 1, z, s.lv, base) ? ' go' : ''}" data-cell="${x},${z}" aria-label="빈칸" ${at(x, z)}"></button>`;
    $('bmap').style.setProperty('--n', x1 - Math.min(...xs) + 1); $('bmap').style.setProperty('--m', z1 - Math.min(...zs) + 1); this.put('bmap', o); this.hpBars();
  }
  hpBars() { for (const e of $('bmap').querySelectorAll('.t')) { const v = this.B.hp?.[e.dataset.i] ?? 100; e.classList.toggle('hurt', v < 97); e.lastElementChild.style.transform = `scaleX(${v / 100})`; } }
  flatClick(d) { const B = this.B, s = this.sel(); if (d.at) { const [x, y, z] = d.at.split(',').map(Number); B.sel = s?.x === x && s?.z === z ? null : { x, y, z }; } else if (s) { const [x, z] = d.cell.split(',').map(Number); this.cmd({ c: 'move', ...B.sel, tx: x, tz: z }); B.sel = { x, y: 1, z }; } this.refresh(); }
}
