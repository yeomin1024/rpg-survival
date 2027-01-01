// VERSION: v12.0.0 — 2027-01-01 — 왼쪽 보관함과 오른쪽 버튼, 상점 메뉴(shopSheet), 돌리기, 공격 범위 그림(radar), Lv. 과 특성 그림
// 조작: 부품을 끌면 옮기고, 왼쪽 보관함으로 끌면 떼고, 보관함에서 배로 끌면 단다(누르면 알맞은 자리에 바로 단다). 빈 곳을 끌면 화면이 움직인다.
// 자리: 왼쪽 보관함(bbag), 가운데 배, 오른쪽 완료·공격 범위 그림(brad)·고른 부품의 버튼(bdock), 가운데 작은 창(bsheet)
import { ITEMS, ITEM_KEYS, PARTS, DRAWS, STATS, ABIL, abilCost, bodyGain, RULES, lvColor, isGun, maxLvOf, partName, partHp, footOf, footStep, trN, trKeys, ptsOf, slotsOf, SLOT_AT, canTrait, formOf, FORMS, ultOf, needXp, matXp, itemXp, canFeed, invKey, EL, EL_KEYS, DASHES, DIRS, allRound, reachAt, midOf, sizeAt, fmtTime } from '../shared/data.js';
import { key, whyNot, autoSpot, partAt, cellsOf, autoDir, hullLines, boxOf } from '../shared/build.js';
import { gunShape, carShape, NA } from './reach.js';
import { $, si, traits, TRAIT } from './ui.js';
import { sfx } from './audio.js';
import { tx } from './text.js';
import { log } from '../shared/log.js';

const ICON = {                                                          // 버튼 그림(48×48)
  up: 'M24 5 42 24H31v18H17V24H6z', mat: 'M6 20 24 10l18 10v18L24 46 6 38zM24 2l5 6h-10z', trait: 'M24 3l6 14 15 1-11 10 3 15-13-8-13 8 3-15L3 18l15-1z', info: 'M24 3a21 21 0 1 0 .1 0zM21 12h6v6h-6zM21 21h6v15h-6z', off: 'M8 26h32v16H8zM21 4h6v10h7L24 24 14 14h7z',
  ship: 'M22 4h4v5l12 14H26v5h18l-6 14H10L4 28h18V4z', auto: 'M6 6h15v15H6zM27 6h15v15H27zM6 27h15v15H6zM27 27h15v15H27z', turn: 'M24 6a18 18 0 0 1 17 12l5-2-5 14-13-7 6-2a11 11 0 0 0-21 3H6A18 18 0 0 1 24 6zM7 30h8a11 11 0 0 0 18 5l5 6A18 18 0 0 1 7 30z', shop: 'M6 6h36l4 13a6 6 0 0 1-4 5v18H6V24a6 6 0 0 1-4-5zM12 26v10h10V26zM27 26v16h9V26z',
};
const ic = (k) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${ICON[k]}" fill="currentColor" fill-rule="evenodd"/></svg>`;
const MOVE = { mouse: 5, touch: 9 };                                       // 이만큼(px) 움직이면 끌기로 본다

export class Dock {
  // o: { ui, view, cmd, onClose }
  constructor(o) {
    Object.assign(this, o); this.B = null; this.flat = !this.view.deck; this.P = new Map(); const e = $('build'); e.classList.toggle('flat', this.flat);
    e.innerHTML = '<div id="bmap"></div><header id="bhead"></header><section id="bbag"></section><aside id="bside"><button data-b="close" class="ok">완료</button><button data-b="wide" id="bwide" title="공격 범위 크게 보기" aria-label="공격 범위 크게 보기"><canvas id="brad"></canvas></button><section id="bdock"></section></aside><section id="bsheet" hidden></section><p id="bmsg" role="status"></p>'; e.innerHTML = tx(e.innerHTML); e.onclick = (q) => this.click(q);
    $('bbag').addEventListener('pointerdown', (q) => this.tileDown(q)); for (const t of ['pointermove', 'pointerup', 'pointercancel']) addEventListener(t, (q) => this.tileMove(q)); addEventListener('resize', () => { if (this.B) this.measure(); });
  }
  // 엔진이 정비를 시작했을 때(me.build) main.js 가 부른다. 방벽은 이미 서 있다
  open(snap) {
    const me = this.ui.me, m = snap.my; this.B = { sel: null, sheet: '', drag: null, gold: m.gold, my: m, hp: m.hp, parts: me.parts, range: me.st.range, got: '', pad: [0, 0, 0, 0] }; this.bh = {}; this.arm = null; this.P.clear(); this.pinch = 0;
    $('build').hidden = false; this.view.build = this.B; this.refresh(); this.view.deck?.open(); sfx('open');
  }
  // send: 내가 끝냈으면 엔진에 알린다. 엔진이 끝낸 경우(시간 초과, 침몰)에는 화면만 닫는다
  close(send = true) { if (!this.B) return; this.endDrag(false); this.B = null; this.view.build = null; this.view.deck?.close(); $('build').hidden = true; if (send) this.cmd({ c: 'build', on: false }); this.onClose(); }
  // 새 상태를 받았을 때
  sync(m) { const B = this.B, t = B.my.dt; B.my = m.my; B.hp = m.my.hp; const g = m.my.gold; if (m.me || B.gold !== g || t !== m.my.dt) { B.gold = g; this.refresh(); } else if (this.flat) this.hpBars(); }
  // 정비 화면이 맡은 알림이면 true
  event(e) { const B = this.B; if (!B) return false; if ((e.e === 'feed' || e.e === 'trait') && e.at) B.sel = { x: e.at[0], y: e.at[1], z: e.at[2] }; if (e.e === 'loot' && B.sheet === 'shop') { B.got = this.ui.row(e.L); this.gn = (this.gn || 0) + 1; sfx('forge'); this.refresh(); return true; } return false; }
  // ── 상태 읽기
  sel() { const s = this.B.sel, q = s && this.ui.me.parts.find((q) => q[0] === s.x && q[1] === s.y && q[2] === s.z); return q ? { x: q[0], y: q[1], z: q[2], k: q[3], lv: q[4], mx: q[6] || '', xp: q[7] || 0, dir: q[8] || 0 } : null; }
  grid() { const me = this.ui.me, m = new Map(); m.body = me.body; m.ship = this.ui.ship; for (const [x, y, z, k, lv, , mx, , dir] of me.parts) m.set(key(x, y, z), { x, y, z, k, lv, mx, dir }); return m; }
  // ── 그리기
  put(id, html, keep) { if (this.bh[id] === html) return; const e = $(id), L = e.querySelector('.scroll'), a = L?.scrollLeft || 0, b = L?.scrollTop || 0; this.bh[id] = html; e.innerHTML = tx(html); const n = keep !== false && e.querySelector('.scroll'); if (n) { n.scrollLeft = a; n.scrollTop = b; } }
  refresh() {
    const B = this.B, me = this.ui.me; if (!B || !me) return; B.parts = me.parts; B.range = me.st.range; if (B.drag) return;       // 끄는 동안에는 버튼을 바꾸지 않는다
    const q = this.sel(), my = B.my, st = me.st; if (!q) { B.sel = null; if (B.sheet !== 'ship' && B.sheet !== 'shop') B.sheet = ''; }
    this.put('bhead', `${si('gold', B.gold, '돈')}${si('lv', `Lv.${me.n + 1}`, '기지 레벨')}${si('cell', `${st.cells}/${st.body}`, '쓴 칸 / 본체 칸')}${si('pow', me.power, '전투력')}${my.dt ? si('time', fmtTime(my.dt), '방벽이 사라질 때까지', my.dt <= 15 ? ' warn' : '') : ''}`);
    this.put('bbag', this.tray()); this.put('bdock', q ? this.bar(q) : this.menu(B.gold >= my.lc || me.sp > 0), false); this.sheet(q); if (this.flat) this.map(q); this.radar(); this.measure();
  }
  // 배가 버튼에 가리지 않게 비워 둘 자리
  measure() { const a = $('bbag').getBoundingClientRect(), s = $('bside').getBoundingClientRect(); this.B.pad = [a.right + 8, 8, innerWidth - s.left + 8, 10]; }
  // 공격 범위 그림: 위가 뱃머리. 모든 무기의 범위는 옅게, 고른 무기는 노랗게
  radar() {
    const B = this.B, me = this.ui.me, e = $('brad'), w = e.clientWidth || 110, h = e.clientHeight || 110, d = Math.min(2, devicePixelRatio || 1), x = e.getContext('2d'), g = this.grid(), D = B.drag, s = D ? (D.seen ? D : null) : this.sel(), sz = this.ui.ship ? sizeAt(me.n) : 1; if (e.width !== Math.round(w * d)) { e.width = Math.round(w * d); e.height = Math.round(h * d); }
    if (D?.from) g.delete(key(...D.from)); if (D?.seen) g.set('drag', D); const all = carShape(g, B.range, sz), sel = s && isGun(s.k) ? gunShape(s.k, B.range, s.dir || 0) : null, R = Math.max(10, ...all) * 1.06, u = Math.min(w, h) / 2 / R;
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); x.translate(w / 2, h / 2); const P = (q, ox, oz) => { x.beginPath(); for (let i = 0; i < NA; i++) { const a = (i / NA) * 6.28319; x.lineTo(-(ox + Math.sin(a) * q[i]) * u, -(oz + Math.cos(a) * q[i]) * u); } x.closePath(); if (q[NA]) { x.moveTo((-ox + q[NA]) * u, -oz * u); x.arc(-ox * u, -oz * u, q[NA] * u, 0, 7); } };
    for (const q of g.values()) if (isGun(q.k)) { const [a, b] = midOf(q); P(gunShape(q.k, B.range, q.dir || 0), a * sz, b * sz); x.fillStyle = 'rgba(255,255,255,.17)'; x.fill('evenodd'); }
    if (sel) { const [a, b] = midOf(s); P(sel, a * sz, b * sz); x.fillStyle = 'rgba(255,222,90,.62)'; x.fill('evenodd'); }
    x.beginPath(); if (this.ui.ship) for (const [a, b] of hullLines(cellsOf(g).length, me.n + 1).poly) x.lineTo(-a * sz * u, -b * sz * u); else { const [a, b, c, e2] = boxOf(g); x.rect(a * u, c * u, (b - a) * u, (e2 - c) * u); } x.closePath(); x.fillStyle = '#b97a42'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#4a2a14'; x.stroke();
    if (sel) { const [a, b] = midOf(s); x.beginPath(); x.arc(-a * sz * u, -b * sz * u, 3, 0, 7); x.fillStyle = '#ffe060'; x.fill(); } $('bwide').classList.toggle('on', !!B.wide);
  }
  btn(act, icon, name, sub = '', dot = false, no = false, c = '') { return `<button class="bb ${c}" data-b="${act}" ${no ? 'disabled' : ''}>${ic(icon)}<b>${name}</b>${sub !== '' ? `<small>${sub}</small>` : ''}${dot ? '<i class="dot"></i>' : ''}</button>`; }
  menu(dot) { return `<div class="btns two">${this.btn('sheet:shop', 'shop', '상점', '', false, false, 'gold')}${this.btn('sheet:ship', 'ship', '기지 강화', '', dot)}${this.btn('cmd:arrange', 'auto', '자동 배치')}${this.btn('cmd:mountAll', 'off', '모두 달기', '', false, !Object.keys(this.ui.me.inv).length, 'flip')}</div><p class="tip">부품을 누르거나 끄세요</p>`; }
  // 고른 부품의 버튼
  bar(q) {
    const B = this.B, gun = isGun(q.k), feed = canFeed(q.k) && q.lv < maxLvOf(q.k), c = feed ? Math.max(1, Math.ceil((needXp(q.k, q.lv) - q.xp) / RULES.goldXp)) : 0, pts = gun ? ptsOf(q.k, q.lv, q.mx) : 0, L = [];
    if (q.k === 'core') L.push(this.btn('sheet:ship', 'ship', '기지 강화', '', false, false, 'go')); if (feed) L.push(this.btn(`pay:${c}`, 'up', '레벨업', `${c}`, false, B.gold < c, 'go'), this.btn('sheet:mat', 'mat', '재료')); if (gun) L.push(this.btn('sheet:trait', 'trait', '특성', pts > 0 ? `+${pts}` : '', pts > 0)); if (gun && !allRound(q.k)) L.push(this.btn('turn', 'turn', '돌리기')); L.push(this.btn('sheet:info', 'info', '정보')); if (q.k !== 'core') L.push(this.btn('off', 'off', '떼기'));
    return `<h3>${partName(q.k, q.lv, q.mx)}</h3>${gun ? traits(q.mx) : ''}<div class="btns${L.length < 5 ? ' two' : ''}">${L.join('')}</div>`;
  }
  lvTag(k, lv) { return canFeed(k) ? `<i class="lv" style="--c:${lvColor(k, lv)}">Lv.${lv}</i>` : ''; }
  tile(q, sup) { return `<button class="tl" ${this.ui.ref(q)} style="--c:${lvColor(q.k, q.lv)}" title="${partName(q.k, q.lv, q.mx || '')}"><img src="${this.ui.img(q.k, q.lv, q.mx || '')}" alt="" draggable="false"><b>${partName(q.k, 0, q.mx || '')}</b>${sup !== '' ? `<sup>${sup}</sup>` : ''}${this.lvTag(q.k, q.lv)}${isGun(q.k) ? traits(q.mx, false) : ''}</button>`; }
  // 보관함: 위아래로 넘기고, 오른쪽으로 끌면 배에 단다
  tray() { const L = this.ui.inv(), n = L.reduce((a, q) => a + q.n, 0); return `<h3>보관함 ${n}</h3><div class="scroll">${L.length ? L.map((q) => this.tile(q, q.n > 1 ? q.n : '')).join('') : '<p>비어 있습니다. 상점에서 뽑거나, 배의 부품을 여기로 끌어 떼세요.</p>'}</div><p class="drop">여기에 놓으면 떼어집니다</p>`; }
  // ── 작은 창: 정보, 재료, 특성, 기지 강화, 상점
  sheet(q) {
    const B = this.B, e = $('bsheet'), t = B.sheet; e.hidden = !t; if (!t) { this.bh.bsheet = ''; return; }
    this.put('bsheet', `${t === 'ship' ? this.shipSheet() : t === 'shop' ? this.shopSheet() : t === 'mat' ? this.matSheet(q) : t === 'trait' ? this.traitSheet(q) : this.infoSheet(q)}`, this.st === t); this.st = t;
  }
  top(q, right = '') { return `<header><img src="${this.ui.img(q.k, q.lv, q.mx)}" alt=""><h3>${partName(q.k, q.lv, q.mx)}${isGun(q.k) ? traits(q.mx) : ''}</h3>${right}<button data-b="sheet:" class="x" aria-label="닫기">✕</button></header>`; }
  xpBar(q) { const n = needXp(q.k, q.lv), top = q.lv >= maxLvOf(q.k); return `<div class="xpb"><i style="width:${top ? 100 : Math.min(100, (q.xp / n) * 100)}%"></i><span>${top ? '최고 레벨' : `${q.xp} / ${n}`}</span></div>`; }
  infoSheet(q) {
    const d = PARTS[q.k], me = this.ui.me, st = me.st, f = (v) => (v < 10 ? +v.toFixed(1) : Math.round(v)), gun = isGun(q.k), L = [], row = (t, v) => L.push(`<p>${t}<b>${v}</b></p>`), i = me.parts.findIndex((o) => o[0] === q.x && o[1] === q.y && o[2] === q.z), hp = Math.round(partHp(q.k, q.lv, q.mx) * (1 + (me.pt.hull || 0) * STATS.hull.v));
    if (gun) { row('쏘는 쪽', allRound(q.k) ? '사방' : DIRS[q.dir]); row('피해', f(this.ui.dmg(q) * st.dmg)); row('초당 발사', f(((1 + 0.08 * trN(q.mx, 's')) / d.cd) * st.rate)); const a = reachAt(q.k, st.range, 0), o = reachAt(q.k, st.range, Math.PI); row('사거리', allRound(q.k) ? f(a) : `${f(a)} (옆과 뒤 ${f(o)})`); } row('체력', q.k === 'core' ? this.ui.core : `${Math.round((hp * (this.B.hp?.[i] ?? 100)) / 100)} / ${hp}`); row('칸', `${footOf(q).length}칸`);
    const sk = (gun ? ['ult', ultOf(q.k, formOf(q.mx)), me.sk, '필살기'] : DASHES[q.k] ? ['dash', DASHES[q.k], me.dk, '돌진 스킬'] : null);
    return `${this.top(q)}<div class="scroll"><p class="d">${d.d}.</p><div class="stats">${L.join('')}</div>${sk ? `<div class="sk"><p><b>${sk[3]}: ${sk[1].name}</b><small>${sk[1].d}</small></p><button data-b="skill:${sk[0]}" class="${sk[2] === q.k ? '' : 'big'}" ${sk[2] === q.k ? 'disabled' : ''}>${sk[2] === q.k ? '사용 중' : '사용하기'}</button></div>` : ''}</div>`;
  }
  // 재료: 누르면 바로 넣는다. 2레벨부터의 장비는 실수로 잃지 않게 한 번 더 누른다. 벽은 묶음째 넣는다
  matSheet(q) {
    const me = this.ui.me, B = this.B, L = this.ui.inv(), need = Math.ceil((needXp(q.k, q.lv) - q.xp) / RULES.goldXp), pay = Math.min(need, B.gold), top = q.lv >= maxLvOf(q.k), many = (o) => PARTS[o.k].type === 'block';
    const cell = (a, c, img, name, xp, n, lv, armed) => `<button class="tl${armed ? ' arm' : ''}" ${a} style="--c:${c}"><img src="${img}" alt=""><b>${armed ? '한 번 더' : name}</b>${n > 1 ? `<sup>${n}</sup>` : ''}${lv ? this.lvTag(...lv) : ''}<small>+${xp}</small></button>`;
    const M = [...L.map((o) => { const h = invKey(o.k, o.lv, o.mx, o.xp); return cell(`data-m='${JSON.stringify({ k: o.k, lv: o.lv, mx: o.mx, xp: o.xp, all: many(o) })}' data-h="${h}"`, lvColor(o.k, o.lv), this.ui.img(o.k, o.lv, o.mx), partName(o.k, 0, o.mx), matXp(o.k, o.lv, o.xp) * (many(o) ? o.n : 1), o.n, [o.k, o.lv], this.arm === h); }), ...ITEM_KEYS.filter((k) => me.items[k]).map((k) => cell(`data-m='${JSON.stringify({ item: k })}' data-h="i:${k}"`, '#7fd0c0', this.ui.th[`i_${k}`], ITEMS[k].name, itemXp(k), me.items[k], null, this.arm === `i:${k}`))];
    return `${this.top(q, this.xpBar(q))}<div class="scroll">${top ? '<p class="d">최고 레벨입니다.</p>' : `<div class="tiles"><button class="tl gold" data-b="pay:${pay}" ${pay * RULES.goldXp < 1 ? 'disabled' : ''}><img src="${this.ui.th.coin}" alt=""><b>돈 ${pay}</b><small>+${Math.floor(pay * RULES.goldXp)}</small></button>${M.join('')}</div>${M.length ? '' : '<p class="d">보관함이 비어 있습니다. 안 쓰는 부품을 떼면 재료로 넣을 수 있습니다.</p>'}`}</div>`;
  }
  traitSheet(q) {
    const f = formOf(q.mx), K = trKeys(q.mx), open = slotsOf(q.lv), pts = ptsOf(q.k, q.lv, q.mx), next = SLOT_AT.find((v) => v > q.lv);
    return `${this.top(q, `<p class="pts">점수 <b>${pts}</b>, 자리 <b>${K.length}/${open}</b>${next ? ` (다음 Lv.${next})` : ''}</p>`)}<div class="scroll">${pts > 0 ? '' : '<p class="d">무기를 레벨업할 때마다 점수를 1점 받아 직접 고릅니다. 레벨이 붙은 채로 얻은 무기는 기본 특성 말고는 무작위로 정해져 있습니다.</p>'}<div class="trs">${EL_KEYS.map((e) => { const n = trN(q.mx, e), can = canTrait(q.k, q.lv, q.mx, e), m = can && formOf(q.mx + e); return `<button data-b="trait:${e}" class="${n ? 'own' : ''}${can ? ' can' : ''}" style="--c:${EL[e].c}" ${can ? '' : 'disabled'}><b><i class="ti" style="--c:${EL[e].c}"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="${TRAIT[e]}" fill="currentColor" fill-rule="evenodd"/></svg></i>${EL[e].name}${e === PARTS[q.k].el ? '<em>기본</em>' : ''}</b><u>${Array.from({ length: RULES.traitMax }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</u><small>${m && m !== f ? `<strong>${FORMS[m].name} 모습으로 변형!</strong>` : EL[e].d}</small></button>`; }).join('')}</div></div>`;
  }
  shipSheet() {
    const me = this.ui.me, B = this.B, my = B.my, c = my.lc, card = (a, o, n, btn, no) => `<button data-b="${a}" ${no ? 'disabled' : ''} title="${o.d}"><b>${o.name}${n ? ` ${n}` : ''}</b><small>${o.d}</small><em>${btn}</em></button>`;
    return `<header><img src="${this.ui.th.core}" alt=""><h3>기지 Lv.${me.n + 1}</h3><div class="xpb"><i style="width:${Math.min(100, (my.xp / my.xn) * 100)}%"></i><span>경험치 ${my.xp} / ${my.xn}</span></div><button data-b="cmd:level" class="big lvb" ${B.gold < c ? 'disabled' : ''}>레벨업 <b>돈 ${c}</b><small>칸 +${bodyGain(me.n + 1)}, 점수 +1</small></button><button data-b="sheet:" class="x" aria-label="닫기">✕</button></header>
<div class="scroll"><p class="d">경험치는 몬스터와 상대를 잡으면 오릅니다. 모자란 만큼은 돈으로 낼 수 있습니다.</p><h4>능력치 <span class="${me.sp ? 'hot' : ''}">점수 ${me.sp}</span></h4><div class="cards">${Object.keys(STATS).map((k) => { const n = me.pt[k] || 0, max = n >= (STATS[k].max ?? Infinity); return card(`stat:${k}`, STATS[k], n, max ? '끝' : '+1', max || !me.sp); }).join('')}</div>
<h4>기지 능력</h4><div class="cards">${Object.keys(ABIL).map((k) => { const n = me.ab[k] || 0, max = n >= (ABIL[k].max ?? Infinity), c = abilCost(k, n); return card(`abil:${k}`, ABIL[k], n, max ? '끝' : `돈 ${c}`, max || B.gold < c); }).join('')}</div>
<div class="opt"><button data-b="auto" aria-pressed="${me.auto}">주운 부품 자동 장착 ${me.auto ? '켬' : '끔'}</button></div></div>`;
  }
  // 상점: 등급별 부품 뽑기와 아이템 뽑기
  shopSheet() {
    const B = this.B, im = { p1: 'box', p2: 'box', p3: 'hbox', i1: 'ibox', i2: 'ibox', i3: 'hibox' }, card = (k) => { const d = DRAWS[k], no = B.gold < d.cost; return `<button data-b="buy:${k}" class="dr g${k[1]}" ${no ? 'disabled' : ''}><img src="${this.ui.th[im[k]]}" alt=""><b>${d.name}</b><small>${d.d}</small><em>돈 ${d.cost}</em></button>`; };
    return `<header><h3>상점</h3><p class="pts">돈 <b>${B.gold}</b></p><button data-b="sheet:" class="x" aria-label="닫기">✕</button></header><div class="scroll">${B.got ? `<p class="got" data-n="${this.gn}">${B.got}</p>` : ''}<div class="cards three">${Object.keys(DRAWS).map(card).join('')}</div></div>`;
  }
  say(m) { this.ui.event({ e: 'msg', m, k: 'bad' }); sfx('deny'); }
  // ── 버튼
  click(e) {
    const B = this.B, b = e.target.closest('button'); if (!B) return; if (this.noClick) { this.noClick = false; return; }
    if (!b || b.disabled) { if (this.flat && !b && e.target.id === 'bmap') { B.sel = null; this.refresh(); } return; } sfx('ui'); if (b.dataset.at || b.dataset.cell) return this.flatClick(b.dataset);
    if (b.dataset.m) { const h = b.dataset.h, o = JSON.parse(b.dataset.m); if (o.lv > 1 && this.arm !== h) { this.arm = h; return this.refresh(); } this.arm = null; this.cmd({ c: 'feed', a: B.sel, b: o, all: !!o.all }); return this.refresh(); }
    if (b.dataset.k) return this.add(b.dataset);
    const [a, v] = (b.dataset.b || '').split(':'); this.arm = null;
    if (a !== 'wide') B.wide = false; if (a === 'close') return this.close(); if (a === 'wide') B.wide = !B.wide; if (a === 'sheet') { B.sheet = B.sheet === v ? '' : v; if (v === 'ship' || v === 'shop') { B.sel = null; B.got = ''; } } else if (a === 'cmd') { if (v === 'arrange') B.sel = null; this.cmd({ c: v }); } else if (a === 'pay') this.cmd({ c: 'feed', a: B.sel, b: { gold: +v } });
    else if (a === 'trait') this.cmd({ c: 'trait', a: B.sel, e: v }); else if (a === 'stat' || a === 'abil') this.cmd({ c: a, k: v }); else if (a === 'buy') this.cmd({ c: 'buy', k: v }); else if (a === 'turn') this.cmd({ c: 'turn', ...B.sel }); else if (a === 'skill') this.cmd({ c: 'skill', s: v, k: this.sel().k }); else if (a === 'off') this.off(B.sel); else if (a === 'auto') this.cmd({ c: 'auto', on: !this.ui.me.auto }); this.refresh();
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
    const B = this.B, F = footStep(q.k, q.lv) * 0.5; B.sheet = ''; B.wide = false; { const g = this.grid(), o = from && g.get(key(...from)); if (o && isGun(q.k) && o.dir !== autoDir(g, o)) q.keep = o.dir; }   /* 직접 돌려 둔 무기는 옮겨도 그쪽을 본다 */ B.drag = { ...q, from, seen: !!from, ok: !!from, grab: [grab[0] + F, grab[1] + F] }; $('build').classList.add('drag'); this.view.deck.lift(q, from); sfx('ui'); this.dragTo(px, py); log.debug('BUILD', { event: 'drag', part: q.k, lv: q.lv, from: from ? from.join() : 'bag' });
  }
  dragTo(px, py) {
    const D = this.B.drag, bag = $('bbag').getBoundingClientRect(), p = this.view.deck.at(px, py), g = this.grid(); D.over = !!D.from && px < bag.right + 4; $('build').classList.toggle('over', D.over); if (!p) return;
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
  // 보관함의 부품을 오른쪽으로 끌면 배로 옮긴다. 위아래로 끌면 목록이 넘어간다(터치는 CSS touch-action 이 가른다)
  tileDown(e) { const b = e.target.closest('.tl'); this.noClick = false; if (!b || this.flat || (e.button ?? 0) > 0) return; this.tp = { id: e.pointerId, x: e.clientX, y: e.clientY, q: { k: b.dataset.k, lv: +b.dataset.lv, mx: b.dataset.mx || '', xp: +b.dataset.xp || 0 }, m: e.pointerType === 'mouse' ? MOVE.mouse : MOVE.touch }; }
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
    const B = this.B, q = c.q, s = B.sel; B.sheet = ''; B.wide = false; this.arm = null; B.sel = q && !(s && s.x === q.x && s.y === q.y && s.z === q.z) ? { x: q.x, y: q.y, z: q.z } : null; sfx('ui'); this.refresh();
  }
  zoom(k) { const d = this.view.deck; if (d) d.zoom = Math.max(0.6, Math.min(3, d.zoom * k)); }
  esc() { const B = this.B; if (B.drag) this.endDrag(false); else if (B.sheet) { B.sheet = ''; this.refresh(); } else if (B.sel) { B.sel = null; this.refresh(); } else this.close(); }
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
