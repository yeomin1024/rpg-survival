// VERSION: v11.0.0 — 2026-12-31 — 정비 화면을 dock.js 로 옮김
import { SAFE, ITEMS, ITEM_KEYS, BOXES, BUNDLE, bundleCap, shopCd, OBJS, LOUNGE, partCost, PARTS, PART_KEYS, baseCost, RULES, lvColor, PLAYER_COLORS, fmtTime, isGun, gunMul, partMass, partName, partHp, footOf, trN, ptsOf, formOf, FORM_MUL, ultOf, parseKey, DASHES } from '../shared/data.js';
import { sfx } from './audio.js';
import { tx } from './text.js';

export const $ = (i) => document.getElementById(i);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// 상태줄 아이콘: 무기 수, 전투력, 돈, 무게 초과, 남은 시간
const SI = { gun: 'M4 20h26v-6h6v6h8v8h-8v4H22l-4 10H8l3-12H4z', pow: 'M30 4 14 26h9l-5 18 18-24H26z', gold: 'M24 5a19 19 0 1 0 .1 0zM24 12a12 12 0 1 1-.1 0zM21 17h6v14h-6z', load: 'M24 4a7 7 0 0 0-6.7 9H11L5 42h38l-6-29h-6.300A7 7 0 0 0 24 4zM24 8a3 3 0 1 1-.1 0z', time: 'M24 4a20 20 0 1 0 .1 0zM24 10a14 14 0 1 1-.1 0zM22 14h4v9l7 5-3 3-8-6z' };
export const si = (k, v, t, c = '') => `<span class="${k}${c}" title="${t}"><svg viewBox="0 0 48 48" aria-label="${t}"><path d="${SI[k]}" fill="currentColor" fill-rule="evenodd"/></svg>${v}</span>`;
export const BUY = PART_KEYS.filter((k) => PARTS[k].cost);

export class UI {
  constructor(cmd) {
    this.cmd = cmd; this.th = {}; this.feedN = 0; this.thumb = null;
    $('items').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) { this.cmd({ c: 'item', k: b.dataset.k }); this.bag(false); } };
  }
  // 부품 그림: 등급과 조합에 따라 다른 모습. 그릴 수 없는 화면(2D판)은 기본 그림
  img(k, lv = 1, mx = '') { return (isGun(k) && (mx || lv >= RULES.wideLv) && this.thumb?.(k, lv, mx)) || this.th[k]; }
  // 아이템 창: 버튼 하나로 열고, 고르면 쓰고 닫힌다
  bag(on = $('items').hidden) { $('items').hidden = !on; $('qitem').setAttribute('aria-expanded', on); if (on) sfx('ui'); }
  reset() { this.me = null; $('feed').innerHTML = ''; $('banner').className = ''; $('loot').innerHTML = ''; $('shop').hidden = true; $('items').hidden = true; this.hk = this.ik = this.st = this.skk = ''; this.bh = {}; }
  partText(k, lv, mx = '') {
    const d = PARTS[k]; if (!isGun(k)) return `${d.d}. 무게 ${d.m}${DASHES[k] ? `. 돌진 스킬 ${DASHES[k].name}: ${DASHES[k].d}` : ''}`;
    const q = { k, lv, mx }, f = formOf(mx), dmg = this.dmg(q), foot = footOf(q).length, u = ultOf(k, f);
    return `${d.d}. 피해 ${dmg < 10 ? dmg.toFixed(1) : Math.round(dmg)}, 초당 ${((1 + 0.08 * trN(mx, 's')) / d.cd).toFixed(1)}회, 체력 ${Math.round(partHp(k, lv, mx))}, 무게 ${partMass(k, lv).toFixed(1)}${foot > 1 ? `, ${foot}칸` : ''}. 필살기 ${u.name}: ${u.d}`;
  }
  dmg(q) { return PARTS[q.k].dmg * gunMul(q.lv, q.mx) * (formOf(q.mx) ? FORM_MUL : 1); }
  // 정비 화면에서 할 일의 수: 보관함 부품 + 쓰지 않은 점수
  todo() { const me = this.me; return Object.values(me.inv).reduce((a, b) => a + b, 0) + me.sp + me.parts.reduce((a, q) => a + ptsOf(q[3], q[4], q[6]), 0); }
  full(me, names) { this.me = me; if (names) this.names = names; this.items(); if (!$('shop').hidden) this.shop(); }
  items() {
    const L = ITEM_KEYS.filter((k) => this.me.items[k]), h = JSON.stringify(this.me.items); if (h === this.ik) return; this.ik = h; this.itemList = L; const n = L.reduce((a, k) => a + this.me.items[k], 0), sup = document.querySelector('#qitem sup'); sup.hidden = !n; sup.textContent = n; $('qitem').querySelector('img').src = this.th[`i_${L[0] || ITEM_KEYS[0]}`]; $('qitem').classList.toggle('none', !n);
    $('items').innerHTML = tx(L.length ? L.map((k, i) => `<button data-k="${k}" title="${ITEMS[k].d}"><img src="${this.th[`i_${k}`]}" alt=""><b>${ITEMS[k].name}</b><sup>${this.me.items[k]}</sup><kbd>${i + 1}</kbd></button>`).join('') : '<p>가진 아이템이 없습니다. 상자와 상점에서 얻습니다.</p>');
  }
  useItem(i) { const k = this.itemList?.[i]; if (k) { this.cmd({ c: 'item', k }); this.bag(false); } }
  update(s) {
    if (s.names) this.ship = !!s.ship; const m = s.my, me = this.me; this.core = `${m.cr} / ${m.cm}`; if (!me) return; const bar = (q, v, t) => { const b = document.querySelector(q); b.firstElementChild.style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; b.lastElementChild.textContent = tx(t); };
    bar('#xp', m.xp, m.xp >= 1 ? `레벨 ${me.n + 1}, 눌러서 레벨업` : `레벨 ${me.n + 1}, 돈 ${m.gold} / ${baseCost(me.n + 1)}`); $('xp').classList.toggle('on', m.xp >= 1); const hall = s.P[this.you][7] === SAFE, st = me.st;
    { const h = si('pow', me.power, '전투력') + si('gold', m.gold, '돈') + (st.over > 0 ? si('load', '초과', `무게 ${Math.floor(st.mass)} / ${st.load}. 바퀴를 늘리세요`, ' warn') : '') + (hall && m.lt > 0 ? si('time', fmtTime(m.lt), '안전구역에 머물 수 있는 시간') : ''); if (h !== this.st) $('stat').innerHTML = tx(this.st = h); }
    const sk = s.P.map((p) => [p[4], p[6], p[7], p[12]].join()).join('|'); if (sk !== this.sk) { this.sk = sk; const L = [...s.P].sort((a, b) => b[4] - a[4] || b[6] - a[6]), top = L.slice(0, 3); if (!top.some((p) => p[0] === this.you)) top[3] = s.P[this.you]; $('score').innerHTML = `<li class="n"><span>${tx('생존')}</span><b>${L.filter((p) => p[4]).length} / ${L.length}</b></li>` + top.map((p) => `<li class="${p[4] ? '' : 'dead'}${p[0] === this.you ? ' me' : ''}" style="--c:${PLAYER_COLORS[p[0]]}"><i></i><span>${esc(this.names[p[0]]?.name || '')}${p[0] === this.you ? ' (나)' : ''}</span><b>${!p[4] || !p[7] ? '' : tx('안전구역 ')}Lv.${p[12]} ${p[6]}</b></li>`).join(''); }
    const inv = this.todo(), sup = document.querySelector('#menu sup'); if (sup.hidden !== !inv || +sup.textContent !== inv) { sup.hidden = !inv; sup.textContent = inv; }
    { const q = $('qwarp'), cd = hall ? 0 : Math.max(m.cw, m.sc), t = tx(hall ? '나가기' : m.sc > 0 ? `안전구역 ${Math.ceil(m.sc)}초` : '안전구역'), b = q.querySelector('b'); if (b.textContent !== t) b.textContent = t; q.firstElementChild.style.transform = `scaleX(${m.wp > 0 ? m.wp / RULES.warpT : cd ? Math.min(1, Math.max(m.cw / RULES.calm, m.sc / (shopCd(me.n) || 1))) : 0})`; }
    // 스킬 버튼: 단 부품에 따라 그림과 이름이 바뀐다
    const kk = `${me.sk}/${me.sf}/${me.dk}/${hall}`; if (kk !== this.skk) { this.skk = kk; const put = (id, k, d, dk) => { const b = $(id), im = b.querySelector('img'); im.hidden = !k; if (k) im.src = this.th[k]; b.querySelector('b').textContent = tx(d.name); b.title = tx(`${d.name}: ${d.d}${dk}`); }; put('qult', me.sk, ultOf(me.sk, me.sf), ' (R)'); put('qboost', hall || me.dk === 'base' ? '' : me.dk, hall ? { name: '점프', d: '뛰어오른다' } : DASHES[me.dk], ' (Space)'); }
    $('qult').hidden = $('qitem').hidden = hall; if (hall && !$('items').hidden) this.bag(false); $('qult').firstElementChild.style.transform = `scaleY(${1 - m.ult / 100})`; $('qult').classList.toggle('on', m.ult >= 100); { const g = hall ? 100 : m.bg; $('qboost').firstElementChild.style.transform = `scaleY(${1 - g / 100})`; $('qboost').classList.toggle('low', g < RULES.boostMin); }
  }
  gate(s) {
    const p = s.P[this.you], z = p[7]; let t = '', no = 0; if (p[4]) { if (z === SAFE) { const at = ([x, y], r) => Math.hypot(p[1] - LOUNGE.cx - x, p[2] - y) < r; t = at(LOUNGE.shop, 5.5) ? '상점 열기' : at(LOUNGE.pads[this.you], 6) ? '기지 정비하기' : ''; } else if (s.my.wp > 0) t = `안전구역으로 이동 중 ${Math.ceil(s.my.wp)}초, 누르면 취소`; else { const o = s.my.bu && s.O.find((q) => q[0] === s.my.bu[0]); if (o) { const b = OBJS[o[1]]; t = s.my.bu[1] ? `전투력 ${bundleCap(b, o[8])}까지만 풀 수 있음` : `${o[8] + 1}단계 ${BUNDLE[b].name} 풀기`; no = s.my.bu[1]; } } }
    if (t !== this.gt) { this.gt = t; $('gate').hidden = !t; $('gate').classList.toggle('no', !!no); $('gate').textContent = tx(t && !no && !matchMedia('(pointer:coarse)').matches ? `${s.my.wp > 0 ? 'T' : 'F'}  ${t}` : t); }
  }
  event(e) {
    if (e.e === 'loot') return this.loot(e);
    if (e.e === 'lvup' && !$('build').hidden) { sfx('level'); return this.event({ e: 'msg', k: 'good', m: `레벨 ${e.n}! 칸 +${e.b}, 능력치 점수 +1${e.g ? ', 동력원 +1' : ''}` }); }
    if (e.e === 'lvup') return this.pop('up', `<b>레벨 ${e.n}</b><p><span style="--c:#ffe08a">칸 +${e.b}</span><span style="--c:#ffe08a">능력치 점수 +1</span>${e.g ? `<span style="--c:#8ff0ff"><img src="${this.th.gen}" alt="">동력원 +1</span>` : ''}</p>`, 'level');
    if (e.e === 'msg') {
      const text = tx(e.m);
      if (!$('build').hidden) { const b = $('bmsg'); b.textContent = text; b.className = `${e.k} on`; clearTimeout(this.mt); this.mt = setTimeout(() => { b.className = ''; }, 2400); return; }
      if (e.k === 'info') return;                                       // 알아두면 좋은 정도의 말은 싸우는 화면에 띄우지 않는다
      const li = document.createElement('li'); li.className = e.k; li.textContent = text; $('feed').append(li); while ($('feed').children.length > 2) $('feed').firstChild.remove(); setTimeout(() => li.remove(), 3500);
      if (e.k === 'big' || e.k === 'warn') { const b = $('banner'); b.textContent = text; b.className = 'on'; clearTimeout(this.bt); this.bt = setTimeout(() => { b.className = ''; }, 2600); if (e.k === 'warn') sfx('horn'); }
    } else if (e.e === 'feed') sfx(e.up ? 'forge' : 'gear'); else if (e.e === 'trait') sfx(e.form ? 'level' : 'forge'); else if (e.e === 'get') sfx(e.k === 'coin' ? 'gold' : 'gear'); else if (e.e === 'deny') sfx('deny');
  }
  // 랜덤상자 결과
  loot(e) {
    this.pop(BOXES[e.box].hi ? 'hi' : '', `<p>${e.L.map((q) => (q.t === 'part' ? `<span style="--c:${lvColor(q.k, q.lv)}"><img src="${this.img(q.k, q.lv)}" alt="">${partName(q.k, q.lv)}${q.n > 1 ? ` ×${q.n}` : ''}</span>` : q.t === 'item' ? `<span style="--c:#7fd0c0"><img src="${this.th[`i_${q.k}`]}" alt="">${ITEMS[q.k].name}${q.n > 1 ? ` ×${q.n}` : ''}</span>` : `<span style="--c:#ffd860"><img src="${this.th.coin}" alt="">돈 ${q.n}</span>`)).join('')}</p>`, 'forge');
  }
  pop(cls, html, snd) { const d = document.createElement('div'); d.className = cls; d.innerHTML = tx(html); $('loot').prepend(d); while ($('loot').children.length > 2) $('loot').lastChild.remove(); setTimeout(() => d.remove(), 3600); sfx(snd); }
  shop() {
    const me = this.me, g = this.gold ?? 0, row = (a, img, n, d, c) => `<button ${a} ${g < c ? 'class="no"' : ''}><img src="${img}" alt=""><b>${n}</b><small>${d}</small><em>${c}</em></button>`, sc = $('shop').firstElementChild?.scrollTop || 0;
    $('shop').innerHTML = tx(`<section class="frame"><header><h2>상점</h2><b>돈 ${g}</b><button data-s="close" class="big">닫기</button></header>
<h3>오늘의 부품</h3><div>${me.stock.map((q, i) => (q ? row(`data-s="part" data-i="${i}"`, this.img(q.k, q.lv), partName(q.k, q.lv), this.partText(q.k, q.lv), partCost(q.k, q.lv)) : '<p class="sold">팔림</p>')).join('')}</div>
<h3>상자와 1회용 아이템</h3><div>${Object.keys(BOXES).map((k) => row(`data-s="box" data-k="${k}"`, this.th[k], BOXES[k].name, BOXES[k].d, BOXES[k].cost)).join('')}${ITEM_KEYS.map((k) => row(`data-s="item" data-k="${k}"`, this.th[`i_${k}`], `${ITEMS[k].name}${me.items[k] ? ` (${me.items[k]})` : ''}`, ITEMS[k].d, ITEMS[k].cost)).join('')}</div>
<h3>재료</h3><div>${BUY.map((k) => row(`data-s="mat" data-k="${k}"`, this.th[k], `${PARTS[k].name} (${me.inv[`${k}:1`] || 0})`, PARTS[k].d, PARTS[k].cost)).join('')}</div>
${this.inv().length ? `<h3>보관함 팔기</h3><div>${this.inv().filter((q) => q.k !== 'gen').map((q) => `<button data-s="sell" ${this.ref(q)}><img src="${this.img(q.k, q.lv, q.mx)}" alt=""><b>${partName(q.k, q.lv, q.mx)} (${q.n})</b><small>한 개 팔기</small><em>+${Math.floor(partCost(q.k, q.lv, q.xp) * RULES.sell)}</em></button>`).join('')}</div>` : ''}</section>`); $('shop').firstElementChild.scrollTop = sc;
  }
  // 보관함: 동력원, 레벨 높은 것부터
  inv() { return Object.entries(this.me.inv).map(([h, n]) => ({ ...parseKey(h), n })).sort((a, b) => (b.k === 'gen') - (a.k === 'gen') || b.lv - a.lv || PART_KEYS.indexOf(a.k) - PART_KEYS.indexOf(b.k)); }
  ref(q) { return `data-k="${q.k}" data-lv="${q.lv}" data-mx="${q.mx || ''}" data-xp="${q.xp || 0}"`; }
}
