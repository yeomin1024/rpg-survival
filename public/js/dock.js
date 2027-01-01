// VERSION: v14.0.0 — 2027-01-01 — 기지 레벨업 창: 효과 모두 표시와 재료 넣기(coreSheet), 부품 경험치 게이지와 숫자, 잠긴 스킬 칸, 능력치·기지 능력·돌진 스킬 삭제
// 조작: 부품을 끌면 옮기고, 오른쪽 보관함으로 끌면 떼고, 보관함에서 배로 끌면 단다(누르면 알맞은 자리에 바로 단다). 빈 곳을 끌면 화면이 움직인다.
// 자리: 왼쪽 위 정보(bhead)·사거리창(bwide), 왼쪽 아래 아이템창(bitem)·스킬창(bskill)과 고르는 줄(bpick), 오른쪽 보관함 = 부품을 고르면 상태창(bbag), 조작 버튼(bdock), 강화·상점 팝업(bsheet)
import { ITEMS, ITEM_KEYS, PARTS, DRAWS, TIERS, WALLS, wallTier, isWall, bodyGain, levelFx, ultOpen, SHIP_AT, SHIP_NAMES, inTier, RULES, lvColor, isGun, maxLvOf, partName, partHp, fixCost, footOf, footStep, trN, trKeys, ptsOf, slotsOf, SLOT_AT, canTrait, formOf, FORMS, ultOf, needXp, matXp, itemXp, canFeed, invKey, EL, EL_KEYS, DIRS, allRound, reachAt, midOf, sizeAt, fmtTime } from '../shared/data.js';
import { key, whyNot, autoSpot, partAt, cellsOf, autoDir, hullLines, boxOf } from '../shared/build.js';
import { gunShape, carShape, gunDps, NA } from './reach.js';
import { $, si, traits, TRAIT, WRENCH } from './ui.js';
import { sfx } from './audio.js';
import { tx } from './text.js';
import { log } from '../shared/log.js';

const ICON = {                                                          // 버튼 그림(48×48)
  up: 'M24 5 42 24H31v18H17V24H6z', off: 'M8 26h32v16H8zM21 4h6v10h7L24 24 14 14h7z', fix: WRENCH, all: 'M5 5h17v17H5zM26 5h17v17H26zM5 26h17v17H5zM26 26h17v17H26z', wall: 'M3 9h12v9H3zM18 9h12v9H18zM33 9h12v9H33zM3 21h20v9H3zM26 21h19v9H26zM3 33h12v9H3zM18 33h12v9H18zM33 33h12v9H33z',
  weapon: 'M5 20h9l20-9 5 9-18 13v9H7V32a8 8 0 0 1-2-12zM36 7l7 11 3-2-7-11z', util: 'M20 2h8l1 7 5 2 6-4 5 6-4 5 2 5 5 1v8l-5 1-2 5 4 5-5 6-6-4-5 2-1 7h-8l-1-7-5-2-6 4-5-6 4-5-2-5-5-1v-8l5-1 2-5-4-5 5-6 6 4 5-2zM24 16a8 8 0 1 0 .1 0z',
  auto: 'M4 14h8a12 12 0 0 1 10 6l6 9a6 6 0 0 0 5 3h3v-7l10 11-10 11v-8h-3a12 12 0 0 1-10-6l-6-9a6 6 0 0 0-5-3H4zM36 1l10 11-10 11v-8h-3l-3 1-4-6a12 12 0 0 1 7-2h3z', turn: 'M24 6a18 18 0 0 1 17 12l5-2-5 14-13-7 6-2a11 11 0 0 0-21 3H6A18 18 0 0 1 24 6zM7 30h8a11 11 0 0 0 18 5l5 6A18 18 0 0 1 7 30z', shop: 'M6 6h36l4 13a6 6 0 0 1-4 5v18H6V24a6 6 0 0 1-4-5zM12 26v10h10V26zM27 26v16h9V26z',
};
const TABS = { all: '전체', weapon: '무기', util: '유틸', block: '벽' };
const f1 = (v) => (v < 10 ? +v.toFixed(1) : Math.round(v));
const ic = (k) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${ICON[k]}" fill="currentColor" fill-rule="evenodd"/></svg>`;
const MOVE = { mouse: 5, touch: 9 };                                       // 이만큼(px) 움직이면 끌기로 본다

export class Dock {
  // o: { ui, view, cmd, onClose }
  constructor(o) {
    Object.assign(this, o); this.B = null; this.flat = !this.view.deck; this.P = new Map(); const e = $('build'); e.classList.toggle('flat', this.flat); this.tab = 'all';
    e.innerHTML = '<div id="bmap"></div><header id="bhead"></header><button data-b="wide" id="bwide" title="공격 범위 크게 보기" aria-label="공격 범위 크게 보기"><canvas id="brad"></canvas></button><section id="bpick" hidden></section><section id="bitem" class="slots" aria-label="아이템"></section><section id="bskill" class="slots" aria-label="스킬"></section><button data-b="close" id="bok">완료</button><section id="bbag"></section><section id="bdock"></section><section id="bsheet" hidden></section><p id="bmsg" role="status"></p>'; e.innerHTML = tx(e.innerHTML); e.onclick = (q) => this.click(q);
    $('bbag').addEventListener('pointerdown', (q) => this.tileDown(q)); for (const t of ['pointermove', 'pointerup', 'pointercancel']) addEventListener(t, (q) => this.tileMove(q)); addEventListener('resize', () => { if (this.B) this.measure(); });
  }
  // 엔진이 정비를 시작했을 때(me.build) main.js 가 부른다. 방벽은 이미 서 있다
  open(snap) {
    const me = this.ui.me, m = snap.my; this.B = { sel: null, sheet: '', drag: null, gold: m.gold, my: m, hp: m.hp, parts: me.parts, range: me.st.range, got: '', pick: null, lv: me.n + 1, wall: snap.P[this.ui.you]?.[17] || 0, pad: [0, 0, 0, 0] }; this.bh = {}; this.arm = null; this.P.clear(); this.pinch = 0;
    $('build').hidden = false; this.view.build = this.B; this.refresh(); this.view.deck?.open(); sfx('open');
  }
  // send: 내가 끝냈으면 엔진에 알린다. 엔진이 끝낸 경우(시간 초과, 침몰)에는 화면만 닫는다
  close(send = true) { if (!this.B) return; this.endDrag(false); this.B = null; this.view.build = null; this.view.deck?.close(); $('build').hidden = true; if (send) this.cmd({ c: 'build', on: false }); this.onClose(); }
  // 새 상태를 받았을 때
  sync(m) { const B = this.B, t = B.my.dt, x = B.my.fx; B.my = m.my; B.hp = m.my.hp; B.wall = m.P[this.ui.you]?.[17] || 0; const g = m.my.gold; if (m.me || B.gold !== g || t !== m.my.dt || x !== m.my.fx) { B.gold = g; this.refresh(); } else if (this.flat) this.hpBars(); }
  // 정비 화면이 맡은 알림이면 true
  event(e) { const B = this.B; if (!B) return false; if ((e.e === 'feed' || e.e === 'trait') && e.at) B.sel = { x: e.at[0], y: e.at[1], z: e.at[2] }; if (e.e === 'loot' && B.sheet === 'shop') { B.got = this.ui.row(e.L); this.gn = (this.gn || 0) + 1; sfx('forge'); this.refresh(); return true; } return false; }
  // ── 상태 읽기
  sel() { const s = this.B.sel, q = s && this.ui.me.parts.find((q) => q[0] === s.x && q[1] === s.y && q[2] === s.z); return q ? { x: q[0], y: q[1], z: q[2], k: q[3], lv: q[4], mx: q[6] || '', xp: q[7] || 0, dir: q[8] || 0 } : null; }
  grid() { const me = this.ui.me, m = new Map(); m.body = me.body; m.ship = this.ui.ship; for (const [x, y, z, k, lv, , mx, , dir] of me.parts) m.set(key(x, y, z), { x, y, z, k, lv, mx, dir }); return m; }
  // ── 그리기
  put(id, html, keep) { if (this.bh[id] === html) return; const e = $(id), L = e.querySelector('.scroll'), a = L?.scrollLeft || 0, b = L?.scrollTop || 0; this.bh[id] = html; e.innerHTML = tx(html); const n = keep !== false && e.querySelector('.scroll'); if (n) { n.scrollLeft = a; n.scrollTop = b; } }
  refresh() {
    const B = this.B, me = this.ui.me; if (!B || !me) return; B.parts = me.parts; B.range = me.st.range; B.lv = me.n + 1; if (B.drag) return;       // 끄는 동안에는 버튼을 바꾸지 않는다
    const q = this.sel(), my = B.my, st = me.st; if (!q) { B.sel = null; if (B.sheet !== 'shop') B.sheet = ''; } else if (B.sheet === 'up' && !this.canUp(q)) B.sheet = '';
    this.put('bhead', `${si('gold', B.gold, '돈')}${si('lv', `Lv.${me.n + 1}`, '기지 레벨')}${si('cell', `${st.cells}/${st.body}`, '쓴 칸 / 본체 칸')}${si('pow', me.power, '전투력')}${my.dt ? si('time', fmtTime(my.dt), '방벽이 사라질 때까지', my.dt <= 15 ? ' warn' : '') : ''}`);
    this.put('bbag', `<nav>${Object.entries(TABS).map(([k, t]) => `<button data-b="tab:${k}" aria-pressed="${!q && this.tab === k}" title="${t}" aria-label="${t}">${ic(k === 'block' ? 'wall' : k)}</button>`).join('')}</nav>${q ? this.stat(q) : this.tray()}<p class="drop">여기에 놓으면 떼어집니다</p>`, this.bt === (q ? key(q.x, q.y, q.z) : this.tab)); this.bt = q ? key(q.x, q.y, q.z) : this.tab;
    this.put('bdock', q ? this.bar(q) : this.menu(), false); this.put('bitem', this.ui.itemsRow('data-p')); this.put('bskill', this.ui.skills('data-p')); for (const id of ['bitem', 'bskill']) [...$(id).children].forEach((e, i) => e.setAttribute('aria-pressed', B.pick?.i === i && (B.pick.s === 'ult') === (id === 'bskill')));
    this.picker(); this.sheet(q); if (this.flat) this.map(q); this.radar(); this.measure();
  }
  // 배가 버튼에 가리지 않게 비워 둘 자리
  measure() { const a = $('bskill').getBoundingClientRect(), s = $('bbag').getBoundingClientRect(); this.B.pad = [a.right + 8, 6, innerWidth - s.left + 8, 8]; }
  hpOf(q) { const i = this.ui.me.parts.findIndex((o) => o[0] === q.x && o[1] === q.y && o[2] === q.z); return (this.B.hp?.[i] ?? 100) / 100; }
  canUp(q) { return q.k === 'core' || canFeed(q.k); }
  // 사거리창: 위가 뱃머리. 무기마다 초당 피해에 비례한 투명도로 겹쳐 칠해, 공격력이 모이는 곳일수록 진한 빨강이 된다. 고른 무기는 노란 테두리
  radar() {
    const B = this.B, me = this.ui.me, e = $('brad'), w = e.clientWidth || 110, h = e.clientHeight || 110, d = Math.min(2, devicePixelRatio || 1), x = e.getContext('2d'), g = this.grid(), D = B.drag, s = D ? (D.seen ? D : null) : this.sel(), sz = this.ui.ship ? sizeAt(me.n) : 1; if (e.width !== Math.round(w * d)) { e.width = Math.round(w * d); e.height = Math.round(h * d); }
    if (D?.from) g.delete(key(...D.from)); if (D?.seen) g.set('drag', D); const all = carShape(g, B.range, sz), sel = s && isGun(s.k) ? gunShape(s.k, B.range, s.dir || 0) : null, R = Math.max(10, ...all) * 1.06, u = Math.min(w, h) / 2 / R;
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); x.translate(w / 2, h / 2); const P = (q, ox, oz) => { x.beginPath(); for (let i = 0; i < NA; i++) { const a = (i / NA) * 6.28319; x.lineTo(-(ox + Math.sin(a) * q[i]) * u, -(oz + Math.cos(a) * q[i]) * u); } x.closePath(); if (q[NA]) { x.moveTo((-ox + q[NA]) * u, -oz * u); x.arc(-ox * u, -oz * u, q[NA] * u, 0, 7); } };
    const G = [...g.values()].filter((q) => isGun(q.k)), T = G.reduce((a, q) => a + gunDps(q.k, q.lv, q.mx), 0), K = Math.min(2.3, 0.45 * G.length); x.fillStyle = '#e00d0d';
    for (const q of G) { const [a, b] = midOf(q); P(gunShape(q.k, B.range, q.dir || 0), a * sz, b * sz); x.globalAlpha = 1 - Math.exp((-K * gunDps(q.k, q.lv, q.mx)) / T); x.fill('evenodd'); } x.globalAlpha = 1;
    if (sel) { const [a, b] = midOf(s); P(sel, a * sz, b * sz); x.fillStyle = 'rgba(255,226,90,.16)'; x.fill('evenodd'); x.lineWidth = 1.5; x.strokeStyle = '#ffe25a'; x.stroke(); }
    x.beginPath(); if (this.ui.ship) for (const [a, b] of hullLines(cellsOf(g).length, me.n + 1).poly) x.lineTo(-a * sz * u, -b * sz * u); else { const [a, b, c, e2] = boxOf(g); x.rect(a * u, c * u, (b - a) * u, (e2 - c) * u); } x.closePath(); x.fillStyle = '#b97a42'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#4a2a14'; x.stroke();
    if (sel) { const [a, b] = midOf(s); x.beginPath(); x.arc(-a * sz * u, -b * sz * u, 3, 0, 7); x.fillStyle = '#ffe060'; x.fill(); } $('bwide').classList.toggle('on', !!B.wide);
  }
  btn(act, icon, name, sub = '', dot = false, no = false, c = '') { return `<button class="bb ${c}" data-b="${act}" ${no ? 'disabled' : ''}>${ic(icon)}<b>${name}</b>${sub !== '' ? `<small>${sub}</small>` : ''}${dot ? '<i class="dot"></i>' : ''}</button>`; }
  // 조작 버튼: 고르지 않았을 때
  menu() { const B = this.B, me = this.ui.me, on = me.parts.filter((q) => q[1] === 1).length > 1, c = B.my.fx; return this.btn('sheet:shop', 'shop', '상점', '', false, false, 'gold') + this.btn('cmd:arrange', 'auto', '자동 배치') + this.btn('cmd:mountAll', 'off', '모두 달기', '', false, !Object.keys(me.inv).length, 'flip') + this.btn('strip', 'off', this.arm === 'strip' ? '한 번 더' : '모두 해제', '', false, !on, this.arm === 'strip' ? 'arm' : '') + this.btn('fix', 'fix', '모두 수리', c || '', false, !c || B.gold < 1, c ? 'go' : ''); }
  // 조작 버튼: 고른 부품
  bar(q) {
    const B = this.B, me = this.ui.me, core = q.k === 'core', pts = isGun(q.k) ? ptsOf(q.k, q.lv, q.mx) : 0, c = q.y === 1 ? Math.ceil(fixCost(q.k, q.lv, me.n, this.hpOf(q)) - 1e-6) : 0, L = [];
    if (this.canUp(q)) L.push(this.btn('sheet:up', 'up', '강화', '', pts > 0, false, 'go')); if (isGun(q.k) && !allRound(q.k)) L.push(this.btn('turn', 'turn', '돌리기')); if (q.y === 1 && !core) L.push(this.btn('off', 'off', '떼기')); L.push(this.btn('fix:one', 'fix', '수리', c || '', false, !c || B.gold < 1, c ? 'gold' : '')); return L.join('');
  }
  lvTag(k, lv) { return canFeed(k) ? `<i class="lv" style="--c:${lvColor(k, lv)}">Lv.${lv}</i>` : ''; }
  tile(q, sup) { return `<button class="tl" ${this.ui.ref(q)} style="--c:${lvColor(q.k, q.lv)}" title="${partName(q.k, q.lv, q.mx || '')}"><img src="${this.ui.img(q.k, q.lv, q.mx || '')}" alt="" draggable="false"><b>${partName(q.k, 0, q.mx || '')}</b>${sup !== '' ? `<sup>${sup}</sup>` : ''}${this.lvTag(q.k, q.lv)}${isGun(q.k) ? traits(q.mx, false) : ''}${this.xpBar(q)}</button>`; }
  // 부품 경험치: 게이지와 숫자
  xpBar(q) { const x = this.ui.xpOf(q); return x ? `<u class="xg"><i style="width:${Math.min(100, (x[0] / x[1]) * 100)}%"></i><span>${x[0]}/${x[1]}</span></u>` : ''; }
  // 보관함: 위아래로 넘기고, 왼쪽으로 끌면 배에 단다
  tray() { const A = this.ui.inv(), L = this.tab === 'all' ? A : A.filter((q) => PARTS[q.k].type === this.tab); return `<div class="scroll tiles">${L.length ? L.map((q) => this.tile(q, q.n > 1 ? q.n : '')).join('') : `<p>${A.length ? `${TABS[this.tab]} 부품이 없습니다.` : '보관함이 비어 있습니다. 상점에서 뽑거나, 배의 부품을 여기로 끌어 떼세요.'}</p>`}</div>`; }
  // 상태창: 고른 부품의 능력치와 스킬
  stat(q) {
    const d = PARTS[q.k], me = this.ui.me, B = this.B, st = me.st, gun = isGun(q.k), L = [], row = (t, v) => L.push(`<p>${t}<b>${v}</b></p>`), lift = q.y !== 1, f = this.hpOf(q), hp = Math.round(partHp(q.k, q.lv, q.mx) * st.hull), core = q.k === 'core', x = core ? [B.my.xp, B.my.xn] : this.ui.xpOf(q), form = gun && formOf(q.mx);
    if (gun) { const a = reachAt(q.k, st.range, 0); row('초당 피해', f1(gunDps(q.k, q.lv, q.mx) * st.dmg * st.rate)); row('한 발 피해', f1(this.ui.dmg(q) * st.dmg)); row('초당 발사', f1(((1 + 0.08 * trN(q.mx, 's')) / d.cd) * st.rate)); row('사거리', f1(a)); if (!allRound(q.k)) row('옆과 뒤', f1(reachAt(q.k, st.range, Math.PI))); row('쏘는 쪽', allRound(q.k) ? '사방' : DIRS[q.dir]); }
    if (core) { const V = levelFx(me.n + 1), pc = (v) => `${Math.round(v * 100)}%`; row('배 모습', SHIP_NAMES[V.stage]); row('무기 피해', pc(st.dmg)); row('부품 체력', pc(st.hull)); row('전체 방어막', st.shield || '없음'); row('스킬 칸', `${V.slots} / ${RULES.ultSlots}`); row('사거리', pc(st.range)); } if (!lift && q.k !== 'core') row('칸', footOf(q).length);
    const sk = gun && ultOf(q.k, form), tr = gun ? trKeys(q.mx).map((e) => `<li style="--c:${EL[e].c}">${this.ti(e)}<b>${EL[e].name}</b><span>${trN(q.mx, e)}/${RULES.traitMax}</span></li>`).join('') : '';
    return `<div class="scroll st"><header><img src="${this.ui.img(q.k, q.lv, q.mx)}" alt=""><h3>${partName(q.k, core ? 0 : q.lv, q.mx)}${core ? ` Lv.${me.n + 1}` : ''}</h3></header>${lift ? '' : `<div class="hpb${f <= 0.5 ? ' low' : ''}"><i style="width:${f * 100}%"></i><span>체력 ${core ? this.ui.core : `${Math.round(hp * f)} / ${hp}`}</span></div>`}${x ? `<div class="hpb xpq"><i style="width:${Math.min(100, (x[0] / x[1]) * 100)}%"></i><span>경험치 ${x[0]} / ${x[1]}</span></div>` : canFeed(q.k) ? '<div class="hpb xpq"><i style="width:100%"></i><span>최고 레벨</span></div>' : ''}${L.join('')}${tr ? `<ul>${tr}</ul>` : ''}${sk ? `<p class="d"><b>${sk.name}</b> ${sk.d}</p>` : `<p class="d">${isWall(q.k) ? WALLS[wallTier(q.lv)].d : d.d}.</p>`}</div>`;
  }
  ti(e) { return `<i class="ti" style="--c:${EL[e].c}"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="${TRAIT[e]}" fill="currentColor" fill-rule="evenodd"/></svg></i>`; }
  // 아이템창·스킬창의 칸을 누르면 그 위에 고를 것이 나온다
  picker() {
    const P = this.B.pick, me = this.ui.me, e = $('bpick'); e.hidden = !P; if (!P) return void (this.bh.bpick = ''); const ult = P.s === 'ult', L = ult ? [...new Set(me.parts.filter((q) => isGun(q[3])).map((q) => q[3]))] : ITEM_KEYS.filter((k) => me.items[k]), on = ult ? me.us[P.i]?.[0] : me.its[P.i];
    this.put('bpick', `<h4>${ult ? '스킬' : '아이템'} ${P.i + 1}번 칸</h4><div class="scroll">${L.map((k) => { const q = ult && this.ui.best(k), d = ult ? ultOf(k, me.us.find((u) => u && u[0] === k)?.[1] ?? formOf(q[6] || '')) : ITEMS[k]; return `<button data-pick="${k}" aria-pressed="${on === k}"><img src="${ult ? this.ui.img(k, q[4], q[6]) : this.ui.th[`i_${k}`]}" alt=""><span><b>${d.name}</b><small>${d.d}</small></span></button>`; }).join('') || `<p>${ult ? '무기를 달면 스킬이 생깁니다.' : '가진 아이템이 없습니다. 상점에서 뽑을 수 있습니다.'}</p>`}</div>`);
  }
  // ── 팝업: 강화(부품, 선원실), 상점
  sheet(q) {
    const B = this.B, e = $('bsheet'), t = B.sheet; e.hidden = !t; if (!t) { this.bh.bsheet = ''; return; }
    this.put('bsheet', t === 'shop' ? this.shopSheet() : q.k === 'core' ? this.coreSheet() : this.upSheet(q), this.st === t); this.st = t;
  }
  top(title, right = '') { return `<header><h3>${title}</h3>${right}<button data-b="sheet:" class="x" aria-label="닫기">✕</button></header>`; }
  // 막대: 지금 값(진한 초록)과 다음 레벨에 오를 값(옅은 초록)
  gain(name, a, b, max) { return `<div class="gn"><i style="width:${Math.min(100, (b / max) * 100)}%"></i><i style="width:${Math.min(100, (a / max) * 100)}%"></i><span>${name}</span><b>${f1(a)}${b > a ? ` <em>+${f1(b - a)}</em>` : ''}</b></div>`; }
  // 부품 강화: 왼쪽에 그림·오를 능력치·레벨업, 오른쪽에 특성과 재료
  upSheet(q) {
    const B = this.B, me = this.ui.me, st = me.st, gun = isGun(q.k), wall = isWall(q.k), end = maxLvOf(q.k), top = q.lv >= end, n = Math.min(end, q.lv + 1), hull = st.hull, hp = (l) => partHp(q.k, l, q.mx) * hull, dps = (l) => gunDps(q.k, l, q.mx) * st.dmg * st.rate, need = needXp(q.k, q.lv), c = top ? 0 : Math.max(1, Math.ceil((need - q.xp) / RULES.goldXp)), nw = wall && WALLS[wallTier(n)], grow = gun && footStep(q.k, n) !== footStep(q.k, q.lv);
    const left = `<div class="lf"><div class="pic"><img src="${this.ui.img(q.k, q.lv, q.mx)}" alt="">${top ? '' : `<u></u><img src="${this.ui.img(q.k, n, q.mx)}" alt="">`}</div>${gun ? this.gain('초당 피해', dps(q.lv), dps(n), dps(end)) : ''}${this.gain('체력', hp(q.lv), hp(n), wall ? hp(Math.min(end, q.lv + 4)) : hp(end))}${top ? '' : `<div class="xpb"><i style="width:${Math.min(100, (q.xp / need) * 100)}%"></i><span>경험치 ${q.xp} / ${need}</span></div>`}${wall && nw !== WALLS[wallTier(q.lv)] ? `<p class="nx">다음 레벨: <b>${nw.name}</b>. ${nw.d}</p>` : grow ? `<p class="nx">다음 레벨부터 4칸(2×2)을 차지합니다</p>` : ''}<button class="lvb" data-b="pay:${c}" ${top || B.gold < c ? 'disabled' : ''}>${top ? '최고 레벨' : `레벨업<b>${this.coin()}${c}</b>`}</button></div>`;
    return `${this.top(`${partName(q.k, 0, q.mx)} <em>Lv.${q.lv}${top ? '' : ` → ${n}`}</em>`)}<div class="scroll up">${left}<div class="rt">${gun ? this.traitBox(q) : ''}${top ? '' : this.matBox(q)}</div></div>`;
  }
  coin() { return `<img src="${this.ui.th.coin}" alt="돈">`; }
  // 특성: 한 번 누르면 설명이 나오고, 한 번 더 누르면 올린다
  traitBox(q) {
    const f = formOf(q.mx), K = trKeys(q.mx), pts = ptsOf(q.k, q.lv, q.mx), open = slotsOf(q.lv), next = SLOT_AT.find((v) => v > q.lv), e = this.arm?.startsWith('t:') ? this.arm[2] : '', can = e && canTrait(q.k, q.lv, q.mx, e), m = can && formOf(q.mx + e), full = e && trN(q.mx, e) >= RULES.traitMax;
    const tip = e ? `<b>${EL[e].name}</b> ${EL[e].d}. ${can ? `<strong>${m && m !== f ? `올리면 ${FORMS[m].name} 모습으로 변형됩니다. ` : ''}한 번 더 누르면 올립니다</strong>` : full ? '끝까지 올렸습니다' : pts < 1 ? '레벨업하면 점수를 1점 받습니다' : `자리가 없습니다${next ? `. Lv.${next}에 하나 더 열립니다` : ''}`}` : `자리 ${K.length}/${open}${next ? `, Lv.${next}에 하나 더 열림` : ''}. 누르면 설명이 나옵니다`;
    return `<h4>특성<span class="${pts ? 'hot' : ''}">점수 ${pts}</span></h4><div class="trs">${EL_KEYS.map((k) => { const n = trN(q.mx, k), ok = canTrait(q.k, q.lv, q.mx, k); return `<button data-b="trait:${k}" class="${n ? 'own' : ''}${ok ? ' can' : ''}${e === k ? ' arm' : ''}" style="--c:${EL[k].c}">${this.ti(k)}<b>${EL[k].name}</b><u>${Array.from({ length: RULES.traitMax }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</u></button>`; }).join('')}</div><p class="tipl">${tip}</p>`;
  }
  // 재료: 누르면 바로 넣는다. 2레벨부터의 장비는 실수로 잃지 않게 한 번 더 누른다. 벽은 묶음째 넣는다
  matBox(q) {
    const me = this.ui.me, B = this.B, L = this.ui.inv(), core = q.k === 'core', need = core ? 0 : Math.ceil((needXp(q.k, q.lv) - q.xp) / RULES.goldXp), pay = Math.min(need, B.gold), val = (v) => (core ? Math.max(1, Math.round(v * RULES.shipMat)) : v), many = (o) => isWall(o.k);
    const cell = (a, c, img, name, xp, n, lv, armed) => `<button class="tl${armed ? ' arm' : ''}" ${a} style="--c:${c}"><img src="${img}" alt=""><b>${armed ? '한 번 더' : name}</b>${n > 1 ? `<sup>${n}</sup>` : ''}${lv ? this.lvTag(...lv) : ''}<small>+${xp}</small></button>`;
    const M = [...L.map((o) => { const h = invKey(o.k, o.lv, o.mx, o.xp); return cell(`data-m='${JSON.stringify({ k: o.k, lv: o.lv, mx: o.mx, xp: o.xp, all: many(o) })}' data-h="${h}"`, lvColor(o.k, o.lv), this.ui.img(o.k, o.lv, o.mx), partName(o.k, 0, o.mx), val(matXp(o.k, o.lv, o.xp) * (many(o) ? o.n : 1)), o.n, [o.k, o.lv], this.arm === h); }), ...ITEM_KEYS.filter((k) => me.items[k]).map((k) => cell(`data-m='${JSON.stringify({ item: k })}' data-h="i:${k}"`, '#7fd0c0', this.ui.th[`i_${k}`], ITEMS[k].name, val(itemXp(k)), me.items[k], null, this.arm === `i:${k}`))];
    return `<h4>재료<span>${core ? '부품과 아이템을 기지 경험치로 바꿉니다' : '넣으면 경험치가 오릅니다'}</span></h4><div class="mats${isGun(q.k) || core ? '' : ' wrap'}">${pay < need && pay * RULES.goldXp >= 1 ? `<button class="tl gold" data-b="pay:${pay}"><img src="${this.ui.th.coin}" alt=""><b>돈 ${pay}</b><small>+${Math.floor(pay * RULES.goldXp)}</small></button>` : ''}${M.join('') || '<p>보관함이 비어 있습니다. 안 쓰는 부품을 떼면 재료가 됩니다.</p>'}</div>`;
  }
  // 선원실 강화 = 기지 레벨업: 다음 레벨에 달라지는 것을 모두 보여 주고, 부품·아이템·돈으로 올린다
  coreSheet() {
    const me = this.ui.me, B = this.B, my = B.my, c = my.lc, lv = me.n + 1, a = levelFx(lv), b = levelFx(lv + 1), up = (v) => `+${Math.round((v - 1) * 100)}%`, pc = (v) => `${Math.round(v * 100)}%`, at = (L) => L.find((v) => v > lv), tier = (l) => { const T = TIERS.map((_, i) => i).filter((i) => inTier(i, l)); return T.length > 1 ? `${T[0] + 1}~${T.at(-1) + 1}단계` : `${T[0] + 1}단계`; }, wait = (L, t) => { const n = at(L); return n ? `Lv.${n}에 ${t}` : '끝까지 올렸습니다'; };
    // [이름, 지금, 다음, 나빠지면 1, 다음 레벨에 그대로일 때 언제 바뀌는지]
    const R = [['칸', me.st.body, me.st.body + bodyGain(lv)], ['무기 피해', up(a.dmg), up(b.dmg)], ['부품 체력', up(a.hull), up(b.hull)], ['스킬 칸', `${a.slots}칸`, `${b.slots}칸`, 0, wait(RULES.ultLv, `${a.slots + 1}번째 칸`)], ['전체 방어막', a.dome || '없음', b.dome, 0, wait(SHIP_AT, `+${RULES.lvlDome}`)], ['모습', SHIP_NAMES[a.stage], SHIP_NAMES[b.stage], 0, wait(SHIP_AT, SHIP_NAMES[a.stage + 1])], ['크기', pc(a.size), pc(b.size)], ['칠 수 있는 꾸러미', tier(lv), tier(lv + 1)], ['이동 속도', pc(a.top / levelFx(1).top), pc(b.top / levelFx(1).top), 1], ['사거리', pc(a.range / levelFx(1).range), pc(b.range / levelFx(1).range), 1]];
    const row = ([t, x, y, bad, w]) => `<li class="${String(x) === String(y) || (x === '없음' && !y) ? 'same' : bad ? 'bad' : ''}"><span>${t}</span><b>${x}${String(x) === String(y) || (x === '없음' && !y) ? '' : ` <i></i> <em>${y}</em>`}</b>${w && (x === y || (x === '없음' && !y)) ? `<small>${w}</small>` : ''}</li>`;
    const left = `<div class="lf"><div class="pic"><img src="${this.ui.coreImg(lv)}" alt="">${a.stage !== b.stage && this.ui.ship ? `<u></u><img src="${this.ui.coreImg(lv + 1)}" alt="">` : ''}</div><div class="xpb"><i style="width:${Math.min(100, (my.xp / my.xn) * 100)}%"></i><span>경험치 ${my.xp} / ${my.xn}</span></div><button class="lvb" data-b="cmd:level" ${B.gold < c ? 'disabled' : ''}>레벨업<b>${this.coin()}${c}</b></button><button class="wide" data-b="auto" aria-pressed="${me.auto}">주운 부품 자동 장착 ${me.auto ? '켬' : '끔'}</button></div>`;
    return `${this.top(`선원실 <em>기지 Lv.${lv} → ${lv + 1}</em>`)}<div class="scroll up">${left}<div class="rt"><h4>레벨업 효과</h4><ul class="fxs">${R.map(row).join('')}</ul>${this.matBox({ k: 'core', lv: 1, xp: 0 })}</div></div>`;
  }
  // 상점: 등급별 부품 뽑기와 아이템 뽑기
  shopSheet() {
    const B = this.B, im = { p1: 'box', p2: 'box', p3: 'hbox', i1: 'ibox', i2: 'ibox', i3: 'hibox' }, card = (k) => { const d = DRAWS[k], no = B.gold < d.cost; return `<button data-b="buy:${k}" class="dr g${k[1]}" ${no ? 'disabled' : ''}><img src="${this.ui.th[im[k]]}" alt=""><b>${d.name}</b><small>${d.d}</small><em>돈 ${d.cost}</em></button>`; };
    return `${this.top('상점', `<p class="pts">돈 <b>${B.gold}</b></p>`)}<div class="scroll">${B.got ? `<p class="got" data-n="${this.gn}">${B.got}</p>` : ''}<div class="cards three">${Object.keys(DRAWS).map(card).join('')}</div></div>`;
  }
  say(m) { this.ui.event({ e: 'msg', m, k: 'bad' }); sfx('deny'); }
  // ── 버튼
  click(e) {
    const B = this.B, b = e.target.closest('button'); if (!B) return; if (this.noClick) { this.noClick = false; return; }
    if (!b || b.disabled) { if (this.flat && !b && e.target.id === 'bmap') { B.sel = null; this.refresh(); } return; } sfx('ui'); if (b.dataset.at || b.dataset.cell) return this.flatClick(b.dataset);
    if (b.dataset.m) { const h = b.dataset.h, o = JSON.parse(b.dataset.m); if (o.lv > 1 && this.arm !== h) { this.arm = h; return this.refresh(); } this.arm = null; this.cmd({ c: 'feed', a: B.sel, b: o, all: !!o.all }); return this.refresh(); }
    if (b.dataset.k) return this.add(b.dataset);
    if (b.dataset.p) { const [s, i] = b.dataset.p.split(':'), P = B.pick; if (s === 'ult' && +i >= ultOpen(this.ui.me.n + 1)) return this.say(`기지 Lv.${RULES.ultLv[i]}에 열리는 스킬 칸입니다`); B.pick = P && P.s === s && P.i === +i ? null : { s, i: +i }; B.sheet = ''; B.wide = false; return this.refresh(); }
    if (b.dataset.pick) { this.cmd({ c: 'skill', s: B.pick.s, i: B.pick.i, k: b.dataset.pick }); B.pick = null; return this.refresh(); }
    const [a, v] = (b.dataset.b || '').split(':'), armed = this.arm; this.arm = null; B.pick = null;
    if (a !== 'wide') B.wide = false; if (a === 'close') return this.close(); if (a === 'wide') B.wide = !B.wide; if (a === 'tab') { this.tab = v; B.sel = null; B.sheet = ''; } else if (a === 'sheet') { B.sheet = B.sheet === v ? '' : v; if (v === 'shop') { B.sel = null; B.got = ''; } } else if (a === 'cmd') { if (v === 'arrange') B.sel = null; this.cmd({ c: v }); } else if (a === 'pay') this.cmd({ c: 'feed', a: B.sel, b: { gold: +v } });
    else if (a === 'strip') { if (armed === 'strip') this.cmd({ c: 'strip' }); else this.arm = 'strip'; } else if (a === 'fix') this.cmd(v ? { c: 'fix', x: B.sel.x, z: B.sel.z } : { c: 'fix' });
    else if (a === 'trait') { const q = this.sel(); if (armed === `t:${v}` && canTrait(q.k, q.lv, q.mx, v)) this.cmd({ c: 'trait', a: B.sel, e: v }); this.arm = `t:${v}`; } else if (a === 'buy') this.cmd({ c: 'buy', k: v }); else if (a === 'turn') this.cmd({ c: 'turn', ...B.sel }); else if (a === 'off') this.off(B.sel); else if (a === 'auto') this.cmd({ c: 'auto', on: !this.ui.me.auto }); this.refresh();
  }
  off(s) { const n = this.ui.me.parts.length; this.B.sheet = ''; this.cmd({ c: 'remove', x: s.x, y: s.y, z: s.z }); if (this.ui.me.parts.length < n) this.B.sel = null; }
  // 보관함에서 누르기: 알맞은 자리에 바로 단다. 빈칸이 없으면 까닭을 알린다
  add(d) {
    const q = { k: d.k, lv: +d.lv, mx: d.mx || '', xp: +d.xp || 0 }, g = this.grid(), s = autoSpot(g, q.k, q.lv); if (s) return this.place(q, s);
    this.say(footOf(q).length > 1 ? `${footOf(q).length}칸을 차지합니다. 부품을 옮겨 2×2칸을 비우세요` : '빈칸이 없습니다. 기지 레벨을 올리면 칸이 늘어납니다');
  }
  place(q, [x, y, z]) { const n = this.ui.me.parts.length; this.cmd({ c: 'place', ...q, x, y, z }); if (PARTS[q.k].type !== 'block' && this.ui.me.parts.length > n) this.B.sel = { x, y, z }; this.refresh(); }
  // ── 끌기
  startDrag(q, from, px, py, grab = [0, 0]) {
    const B = this.B, F = footStep(q.k, q.lv) * 0.5; B.sheet = ''; B.pick = null; B.wide = false; { const g = this.grid(), o = from && g.get(key(...from)); if (o && isGun(q.k) && o.dir !== autoDir(g, o)) q.keep = o.dir; }   /* 직접 돌려 둔 무기는 옮겨도 그쪽을 본다 */ B.drag = { ...q, from, seen: !!from, ok: !!from, grab: [grab[0] + F, grab[1] + F] }; $('build').classList.add('drag'); this.view.deck.lift(q, from); sfx('ui'); this.dragTo(px, py); log.debug('BUILD', { event: 'drag', part: q.k, lv: q.lv, from: from ? from.join() : 'bag' });
  }
  dragTo(px, py) {
    const D = this.B.drag, bag = $('bbag').getBoundingClientRect(), p = this.view.deck.at(px, py), g = this.grid(); D.over = !!D.from && px > bag.left - 4; $('build').classList.toggle('over', D.over); if (!p) return;
    const x = Math.round(p[0] - D.grab[0]), z = Math.round(p[1] - D.grab[1]), base = D.from ? g.get(key(...D.from)) : null; if (x === D.x && z === D.z && D.seen !== D.over) return;
    const C = cellsOf(g), near = C.some(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - z)) <= 2); D.x = x; D.y = 1; D.z = z; D.seen = near && !D.over; D.why = near ? whyNot(g, D.k, x, 1, z, D.lv, base) : '본체를 벗어났습니다'; D.ok = !D.why; D.swap = null;
    if (!D.ok && base) { const o = partAt(g, x, 1, z); if (o && o !== base && footStep(o.k, o.lv) === footStep(D.k, D.lv)) { D.swap = o; D.ok = true; D.x = o.x; D.z = o.z; } }   // 같은 크기의 부품 위에 놓으면 자리를 바꾼다
    if (isGun(D.k)) { D.dir = D.keep ?? autoDir(g, D); this.radar(); }
  }
  endDrag(drop) {
    const B = this.B, D = B?.drag; if (!D) return; B.drag = null; $('build').classList.remove('drag', 'over'); this.view.deck.lift(null);
    if (drop && D.over) this.off({ x: D.from[0], y: 1, z: D.from[2] });
    else if (drop && D.seen && D.from && (D.x !== D.from[0] || D.z !== D.from[2])) { if (D.ok) { this.cmd({ c: 'move', x: D.from[0], y: 1, z: D.from[2], tx: D.x, tz: D.z }); B.sel = { x: D.x, y: 1, z: D.z }; if (!this.sel()) B.sel = null; } else this.say(D.why); }
    else if (drop && D.seen && !D.from) { if (D.ok) this.place({ k: D.k, lv: D.lv, mx: D.mx, xp: D.xp }, [D.x, 1, D.z]); else this.say(D.why); }
    this.refresh();
  }
  // 보관함의 부품을 왼쪽으로 끌면 배로 옮긴다. 위아래로 끌면 목록이 넘어간다(터치는 CSS touch-action 이 가른다)
  tileDown(e) { const b = e.target.closest('.tl'); this.noClick = false; if (!b || !b.dataset.k || this.flat || (e.button ?? 0) > 0) return; this.tp = { id: e.pointerId, x: e.clientX, y: e.clientY, q: { k: b.dataset.k, lv: +b.dataset.lv, mx: b.dataset.mx || '', xp: +b.dataset.xp || 0 }, m: e.pointerType === 'mouse' ? MOVE.mouse : MOVE.touch }; }
  tileMove(e) {
    const t = this.tp; if (!t || t.id !== e.pointerId || !this.B) return; if (e.type !== 'pointermove') { this.tp = null; if (t.on) { this.endDrag(e.type === 'pointerup'); this.noClick = true; setTimeout(() => { this.noClick = false; }, 60); } return; }
    if (!t.on && Math.hypot(e.clientX - t.x, e.clientY - t.y) > t.m) { t.on = true; this.startDrag(t.q, null, e.clientX, e.clientY); } if (t.on) this.dragTo(e.clientX, e.clientY);
  }
  // 배 위의 손가락·마우스(캔버스). 부품 위면 끌기, 빈 곳이면 화면 밀기, 두 손가락이면 확대
  down(e) {
    if (this.flat || (e.button ?? 0) > 0) return; const dk = this.view.deck; this.P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.P.size === 2) { this.endDrag(false); this.c = null; this.pinch = this.span(); return; } if (this.P.size > 2) return;
    const q = dk.hit(e.clientX, e.clientY), p = dk.at(e.clientX, e.clientY); this.c = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, q, p, m: e.pointerType === 'mouse' ? MOVE.mouse : MOVE.touch };
  }
  span() { const [a, b] = [...this.P.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; }
  move(e) {
    const o = this.P.get(e.pointerId), c = this.c, dk = this.view.deck; if (!o) { if (dk && e.pointerType === 'mouse') $('game').style.cursor = dk.hit(e.clientX, e.clientY)?.y === 1 ? 'grab' : 'default'; return; } o.x = e.clientX; o.y = e.clientY; if (this.P.size === 2 && this.pinch) { const s = this.span(); this.zoom(s / this.pinch); this.pinch = s; return; }
    if (!c || c.id !== e.pointerId) return; if (!c.on) { if (Math.hypot(e.clientX - c.x, e.clientY - c.y) <= c.m) return; c.on = c.q && c.q.y === 1 ? 'part' : 'pan'; if (c.on === 'part') { const q = this.ui.me.parts.find((u) => u[0] === c.q.x && u[1] === 1 && u[2] === c.q.z); if (!q) { c.on = 'pan'; } else { this.B.sel = { x: q[0], y: 1, z: q[2] }; this.startDrag({ k: q[3], lv: q[4], mx: q[6] || '', xp: q[7] || 0 }, [q[0], 1, q[2]], e.clientX, e.clientY, this.grab(c, q)); } } }
    if (c.on === 'part') this.dragTo(e.clientX, e.clientY); else { dk.pan[0] -= (e.clientX - c.lx) / dk.unit; dk.pan[1] += (e.clientY - c.ly) / dk.unit; } c.lx = e.clientX; c.ly = e.clientY;
  }
  // 부품의 가운데에서 얼마나 떨어진 곳을 잡았는지. 높은 부품의 윗부분을 잡아도 손끝을 따라오게 한다
  grab(c, q) { const f = footStep(q[3], q[4]) * 0.5; return c.p ? [c.p[0] - q[0] - f, c.p[1] - q[2] - f] : [0, 0]; }
  up(e) {
    const c = this.c; this.P.delete(e.pointerId); if (this.P.size < 2) this.pinch = 0; if (!c || c.id !== e.pointerId) return; this.c = null; const ok = e.type === 'pointerup'; if (c.on === 'part') return this.endDrag(ok); if (c.on || !ok) return;
    const B = this.B, q = c.q, s = B.sel; B.sheet = ''; B.pick = null; B.wide = false; this.arm = null; B.sel = q && !(s && s.x === q.x && s.y === q.y && s.z === q.z) ? { x: q.x, y: q.y, z: q.z } : null; sfx('ui'); this.refresh();
  }
  zoom(k) { const d = this.view.deck; if (d) d.zoom = Math.max(0.6, Math.min(3, d.zoom * k)); }
  esc() { const B = this.B; if (B.drag) this.endDrag(false); else if (B.sheet || B.pick) { B.sheet = ''; B.pick = null; this.refresh(); } else if (B.sel) { B.sel = null; this.refresh(); } else this.close(); }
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
