// VERSION: v10.0.0 — 2026-12-31 — 기지 레벨·능력·능력치 탭(homeInfo), 무기 경험치 넣기(feedInfo)와 특성(traitRow), 동력원 범위 표시
import { SAFE, ITEMS, ITEM_KEYS, BOXES, BUNDLE, bundleCap, shopCd, OBJS, LOUNGE, partCost, PARTS, PART_KEYS, STATS, ABIL, abilCost, baseCost, gensAt, bodyGain, CLASSES, RULES, lvColor, PLAYER_COLORS, fmtTime, isGun, gunMul, maxLvOf, partMass, partName, partHp, footOf, trN, trKeys, ptsOf, slotsOf, SLOT_AT, canTrait, formOf, formNeed, FORMS, FORM_MUL, ultOf, needXp, matXp, itemXp, addXp, canFeed, invKey, parseKey, EL, EL_KEYS, DASHES } from '../shared/data.js';
import { key, whyNot, autoSpot, cellsOf, gensOf, gunCap, inPower } from '../shared/build.js';
import { sfx } from './audio.js';
import { tx } from './text.js';

export const $ = (i) => document.getElementById(i);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// 상태줄 아이콘: 무기 수, 전투력, 돈, 무게 초과, 남은 시간
const SI = { gun: 'M4 20h26v-6h6v6h8v8h-8v4H22l-4 10H8l3-12H4z', pow: 'M30 4 14 26h9l-5 18 18-24H26z', gold: 'M24 5a19 19 0 1 0 .1 0zM24 12a12 12 0 1 1-.1 0zM21 17h6v14h-6z', load: 'M24 4a7 7 0 0 0-6.7 9H11L5 42h38l-6-29h-6.300A7 7 0 0 0 24 4zM24 8a3 3 0 1 1-.1 0z', time: 'M24 4a20 20 0 1 0 .1 0zM24 10a14 14 0 1 1-.1 0zM22 14h4v9l7 5-3 3-8-6z' };
const si = (k, v, t, c = '') => `<span class="${k}${c}" title="${t}"><svg viewBox="0 0 48 48" aria-label="${t}"><path d="${SI[k]}" fill="currentColor" fill-rule="evenodd"/></svg>${v}</span>`;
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
  // ── 정비: 위에서 본 배치도. 칸을 누르면 능력치와 할 일이 나온다
  // B.sel: { x, y, z } 단 부품 | { k, lv, mx, xp } 보관함 부품 | { cell: [x, z] } 빈칸 | null. B.mode: '' | 'feed' 경험치 넣기 | 'move' 옮길 칸 고르기. B.mat: 고른 재료. B.tab: 아무것도 고르지 않았을 때 보이는 탭
  pick(r) {
    const me = this.me; if (!r) return null;
    if (r.x !== undefined) { const q = me.parts.find((q) => q[0] === r.x && q[1] === r.y && q[2] === r.z); return q ? { k: q[3], lv: q[4], off: q[5], mx: q[6] || '', xp: q[7] || 0, x: q[0], y: q[1], z: q[2], on: 1, i: me.parts.indexOf(q) } : null; }
    const n = r.k && me.inv[invKey(r.k, r.lv, r.mx, r.xp)]; return n ? { ...r, n } : null;
  }
  inv() { return Object.entries(this.me.inv).map(([h, n]) => ({ ...parseKey(h), n })).sort((a, b) => (b.k === 'gen') - (a.k === 'gen') || b.lv - a.lv || PART_KEYS.indexOf(a.k) - PART_KEYS.indexOf(b.k)); }
  grid() { const m = new Map(); m.body = this.me.body; m.ship = this.ship; for (const [x, y, z, k, lv] of this.me.parts) m.set(key(x, y, z), { x, y, z, k, lv }); return m; }
  build(B) {
    const me = this.me; if (!me) return; if (B.sel && !B.sel.cell && !this.pick(B.sel)) B.sel = null; if (!B.sel || B.sel.cell) B.mode = ''; if (B.mode !== 'feed') B.mat = null;
    this.head(B); this.map(B); const s = this.pick(B.sel), at = `${JSON.stringify(B.sel)}/${B.mode}/${B.tab}`; this.keep = at === this.at; this.at = at; this.put('bpanel', s ? (B.mode === 'feed' ? this.feedInfo(B, s) : this.partInfo(B, s)) : B.sel ? this.cellInfo(B) : this.homeInfo(B)); this.hp(B);
  }
  put(id, html) { this.bh ??= {}; if (this.bh[id] === html && $(id).firstChild) return; const L = $(id).querySelector('.list'), y = L?.scrollTop || 0, p = this.keep ? $(id).scrollTop : 0; this.bh[id] = html; $(id).innerHTML = tx(html); const n = $(id).querySelector('.list'); if (n) n.scrollTop = y; if (id === 'bpanel') $(id).scrollTop = p; }
  head(B) { const st = this.me.st; this.put('bhead', `<h2>기지 정비</h2><p id="bstat">${si('pow', this.me.power, '전투력')}${si('gold', B.gold, '돈')}${si('gun', `${this.me.parts.filter((q) => isGun(q[3])).length}/${gunCap(this.grid())}`, '무기 / 동력원이 감당하는 수')}${si('load', `${Math.round(st.mass)}/${st.load}`, st.over > 0 ? '무게 초과. 바퀴를 더 달거나 부품을 떼세요' : '무게 / 버티는 무게', st.over > 0 ? ' warn' : '')}</p><button data-b="close" class="big">완료</button>`); }
  // 배치도: 위가 앞쪽. 부품은 차지한 칸만큼 크게 그린다
  map(B) {
    const g = this.grid(), C = cellsOf(g), xs = C.map((c) => c[0]), zs = C.map((c) => c[1]), x1 = Math.max(...xs), z1 = Math.max(...zs), w = x1 - Math.min(...xs) + 1, h = z1 - Math.min(...zs) + 1, s = this.pick(B.sel), G = gensOf(g), used = new Set(), at = (x, z, a = 1, b = 1) => `style="grid-area:${z1 - z + 1}/${x1 - x + 1}/span ${b}/span ${a}`;
    const base = s?.on ? g.get(key(s.x, s.y, s.z)) : null, go = s && PARTS[s.k].type !== 'lift' && (B.mode === 'move' || !s.on); let o = '';
    // 놓을 수 있는 칸: 부품이 차지할 칸 어디를 눌러도 되게 한다
    const spot = (x, z) => { for (const [i, j] of footOf(s)) if (!whyNot(g, s.k, x - i, 1, z - j, s.lv, base)) return [x - i, z - j]; return null; }; B.go = new Map();
    this.me.parts.forEach(([x, y, z, k, lv, off, mx], i) => {
      if (y !== 1) return; const F = footOf({ k, lv }); for (const [a, b] of F) used.add(key(x + a, 1, z + b)); const fx = Math.max(...F.map((f) => f[0])), fz = Math.max(...F.map((f) => f[1])), a = fx - Math.min(...F.map((f) => f[0])) + 1, me = s?.on && s.x === x && s.z === z, name = partName(k, lv, mx || '');
      o += `<button class="t ${PARTS[k].type}${off ? ' off' : ''}${formOf(mx || '') ? ' form' : ''}${ptsOf(k, lv, mx) > 0 ? ' pts' : ''}" data-at="${x},${y},${z}" data-i="${i}" aria-pressed="${!!me}" title="${name}" aria-label="${name}${off ? ', 동력 끊김' : ''}" ${at(x + fx, z + fz, a, fz + 1)};--c:${lvColor(k, lv)}"><img src="${this.img(k, lv, mx || '')}" alt="">${lv > 1 ? `<b>${lv}</b>` : ''}<i></i></button>`;
    });
    for (const [x, z] of C) { const free = !used.has(key(x, 1, z)), p = go && spot(x, z); if (p) B.go.set(`${x},${z}`, p); if (free) o += `<button class="c${p ? ' go' : ''}${inPower(g, 'gen', 1, x, z, G) ? ' pw' : ''}" data-cell="${x},${z}" aria-pressed="${B.sel?.cell?.[0] === x && B.sel?.cell?.[1] === z}" aria-label="빈칸" ${at(x, z)}"></button>`; }
    $('bmap').style.setProperty('--n', w); $('bmap').style.setProperty('--m', h); this.put('bmap', o);
  }
  // 그 칸을 포함해 놓을 수 있는 자리 [x, z], 바퀴를 달 자리
  spot(q, [x, z]) { const g = this.grid(); for (const [i, j] of footOf(q)) if (!whyNot(g, q.k, x - i, 1, z - j, q.lv)) return [x - i, z - j]; return null; }
  liftSpot(k) { return autoSpot(this.grid(), k); }
  // 체력은 자주 바뀌므로 칸을 다시 만들지 않고 막대만 고친다
  hp(B) { for (const e of $('bmap').querySelectorAll('.t')) { const v = B.hp?.[e.dataset.i] ?? 100; e.classList.toggle('hurt', v < 97); e.classList.toggle('low', v < 35); e.lastElementChild.style.transform = `scaleX(${v / 100})`; } }
  tile(q, a, sup = '', c = '') { return `<button class="pt ${c}" ${a} style="--c:${lvColor(q.k, q.lv)}"><img src="${this.img(q.k, q.lv, q.mx || '')}" alt="">${partName(q.k, 1, q.mx || '')}${sup !== '' ? `<sup>${sup}</sup>` : ''}${q.lv > 1 ? `<i class="lv">${q.lv}</i>` : ''}</button>`; }
  ref(q) { return `data-k="${q.k}" data-lv="${q.lv}" data-mx="${q.mx || ''}" data-xp="${q.xp || 0}"`; }
  // 능력치 줄. n 을 주면 바뀐 뒤의 값도 함께 보인다
  stats(q, n) {
    const d = PARTS[q.k], st = this.me.st, f = (v) => (v < 10 ? +v.toFixed(1) : Math.round(v)), L = []; const row = (t, F) => { const a = F(q), b = n && F(n); L.push(`<p>${t}<b>${a}${b !== undefined && b !== a ? ` <em>→ ${b}</em>` : ''}</b></p>`); };
    if (isGun(q.k)) { row('피해', (o) => f(this.dmg(o) * st.dmg)); row('초당 발사', (o) => f(((1 + 0.08 * trN(o.mx, 's')) / d.cd) * st.rate)); row('사거리', () => f(d.range * st.range)); }
    if (d.load) row('버티는 무게', () => d.load); if (d.type !== 'lift') row('체력', (o) => (o.k === 'core' ? this.core : Math.round(partHp(o.k, o.lv, o.mx) * (1 + (this.me.pt.hull || 0) * STATS.hull.v)))); row('무게', (o) => f(partMass(o.k, o.lv))); if (footOf(q).length > 1 || (n && footOf(n).length > 1)) row('차지하는 칸', (o) => footOf(o).length); return `<div class="stats">${L.join('')}</div>`;
  }
  top(q, sub) { return `<header><img src="${this.img(q.k, q.lv, q.mx)}" alt=""><h3>${partName(q.k, q.lv, q.mx)}</h3><small>${sub}</small></header>`; }
  xpBar(q, add = 0) { const n = needXp(q.k, q.lv), full = q.lv >= maxLvOf(q.k); return `<div class="xpb"><i style="width:${full ? 100 : Math.min(100, (q.xp / n) * 100)}%"></i>${add && !full ? `<u style="width:${Math.min(100, ((q.xp + add) / n) * 100)}%"></u>` : ''}<span>${full ? '최고 레벨' : `경험치 ${q.xp}${add ? ` + ${add}` : ''} / ${n}`}</span></div>`; }
  // 특성 줄: 열린 자리 4개와 단계. 점수가 있으면 올릴 특성을 바로 고른다
  traitRow(q) {
    const K = trKeys(q.mx), open = slotsOf(q.lv), pts = ptsOf(q.k, q.lv, q.mx), f = formOf(q.mx), pip = (e) => `<i style="--c:${EL[e].c}">${'●'.repeat(trN(q.mx, e))}${'○'.repeat(RULES.traitMax - trN(q.mx, e))}</i>`, can = EL_KEYS.filter((e) => canTrait(q.k, q.lv, q.mx, e));
    const hint = (e) => { const m = formOf(q.mx + e); return m !== f ? `<em>${FORMS[m].name}(으)로 변형</em>`.replace('(으)로', ' 모습으로') : ''; };
    return `<h4>특성 ${K.length} / ${SLOT_AT.length}${f ? `, ${FORMS[f].name}: ${FORMS[f].ult}` : ''}</h4><div class="slots">${SLOT_AT.map((lv, i) => (K[i] ? `<span title="${EL[K[i]].d}">${EL[K[i]].name}${pip(K[i])}</span>` : `<span class="none">${i < open ? '비어 있음' : `${lv}레벨에 열림`}</span>`)).join('')}</div>
${pts > 0 && can.length ? `<p class="hint">특성 점수 ${pts}. 올릴 특성을 누르세요.</p><div class="traits">${can.map((e) => `<button data-tr="${e}" style="--c:${EL[e].c}"><b>${EL[e].name} ${trN(q.mx, e) + 1}단계</b><small>${EL[e].d}</small>${hint(e)}</button>`).join('')}</div>` : pts > 0 ? '<p class="hint">열린 특성을 모두 끝까지 올렸습니다. 레벨을 올리면 자리가 더 열립니다.</p>' : ''}`;
  }
  partInfo(B, q) {
    const d = PARTS[q.k], me = this.me, up = canFeed(q.k) && q.lv < maxLvOf(q.k), gun = isGun(q.k), u = gun && ultOf(q.k, formOf(q.mx)), sk = q.on && !q.off && (gun ? ['ult', u, me.sk, '필살기'] : DASHES[q.k] ? ['dash', DASHES[q.k], me.dk, '돌진'] : null);
    if (B.mode === 'move') return `${this.top(q, B.go?.size ? '초록 칸을 누르면 옮깁니다. 같은 크기의 부품을 누르면 자리를 바꿉니다.' : '옮길 빈칸이 없습니다. 기지 레벨을 올려 칸을 늘리거나 막고 있는 부품을 먼저 옮기세요.')}<div class="acts"><button data-b="back">취소</button></div>`; if (q.k === 'core') return `${this.top(q, `${d.d}.`)}${this.stats(q)}<div class="acts"><button data-b="move">옮기기</button><button data-b="base" class="big">기지 강화</button></div>`;
    const lift = d.type === 'lift', pts = gun && ptsOf(q.k, q.lv, q.mx) > 0 && EL_KEYS.some((e) => canTrait(q.k, q.lv, q.mx, e));   // 쓸 점수가 있으면 특성을 위에 보인다
    return `${this.top(q, `${q.off ? '동력이 끊겨 쏘지 못합니다. 동력원 둘레로 옮기세요. ' : ''}${d.d}.`)}${canFeed(q.k) ? this.xpBar(q) : ''}${pts ? this.traitRow(q) : ''}${this.stats(q)}<div class="acts">${up ? '<button data-b="feed" class="big">경험치 넣기</button>' : ''}${q.on && !lift ? '<button data-b="move">옮기기</button>' : ''}${q.on ? '<button data-b="remove">떼기</button>' : ''}${!q.on && lift ? '<button data-b="lift" class="big">달기</button>' : ''}${sk ? `<button data-b="skill" data-s="${sk[0]}" aria-pressed="${sk[2] === q.k}" title="${sk[1].d}">${sk[2] === q.k ? `${sk[3]} 사용 중` : `${sk[3]}${sk[3] === '돌진' ? '으로' : '로'} 쓰기`}<small>${sk[1].name}</small></button>` : ''}</div>${q.on || lift ? '' : `<p class="hint">${B.go?.size ? '초록 칸을 누르면 놓습니다.' : gun ? '놓을 곳이 없습니다. 동력원 둘레의 빈칸과 무기 수를 확인하세요.' : '빈칸이 없습니다.'}</p>`}${gun && !pts ? this.traitRow(q) : ''}`;
  }
  // 경험치 넣기: 돈 버튼은 바로, 재료는 하나 고른 뒤 넣는다. 넣고 남은 경험치는 다음 레벨로 넘어간다
  feedInfo(B, a) {
    const id = (r) => (r.item ? `i:${r.item}` : r.x !== undefined ? `${r.x},${r.y},${r.z}` : invKey(r.k, r.lv, r.mx, r.xp)), me = this.me, need = Math.ceil((needXp(a.k, a.lv) - a.xp) / RULES.goldXp), pay = Math.min(need, B.gold), top = a.lv >= maxLvOf(a.k);
    const L = [...this.inv().filter((q) => q.k !== 'gen'), ...ITEM_KEYS.filter((k) => me.items[k]).map((k) => ({ item: k, n: me.items[k] })), ...me.parts.filter((q) => ['weapon', 'util', 'block'].includes(PARTS[q[3]].type)).map(([x, y, z, k, lv, , mx, xp]) => ({ x, y, z, k, lv, mx: mx || '', xp: xp || 0 }))].filter((q) => id(q) !== id(B.sel) || q.n > 1), val = (q) => (q.item ? itemXp(q.item) : matXp(q.k, q.lv, q.xp));
    const b = B.mat && L.find((q) => id(q) === id(B.mat)); if (!b) B.mat = null; const v = b ? val(b) : 0, [lv] = b ? addXp(a.k, a.lv, a.xp, v) : [a.lv], raw = (q) => (q.item ? { item: q.item } : q.x !== undefined ? { x: q.x, y: q.y, z: q.z } : { k: q.k, lv: q.lv, mx: q.mx, xp: q.xp });
    const tile = (q) => { const x = `data-r='${JSON.stringify(raw(q))}' aria-pressed="${!!b && id(q) === id(b)}"`, sup = `+${val(q)}`; return q.item ? `<button class="pt" ${x} style="--c:#7fd0c0"><img src="${this.th[`i_${q.item}`]}" alt="">${ITEMS[q.item].name}<sup>${sup}</sup><i class="lv">${q.n}개</i></button>` : this.tile(q, x, sup).replace('</button>', `${q.x !== undefined ? '<em>장착 중</em>' : q.n > 1 ? `<em>${q.n}개</em>` : ''}</button>`); };
    return `${this.top(a, top ? '최고 레벨입니다.' : '돈이나 재료를 넣습니다. 재료가 돈보다 효율이 좋고, 좋은 장비일수록 많이 오릅니다.')}${this.xpBar(a, v)}
<div class="acts">${top ? '' : `<button data-b="pay" data-n="${pay}" class="big" ${pay * RULES.goldXp < 1 ? 'disabled' : ''}>${pay < need ? '돈 모두 넣기' : '돈으로 레벨업'} (${pay})</button><button data-b="go" class="big" ${b ? '' : 'disabled'}>재료 넣기${b ? ` +${v}` : ''}</button>${b?.n > 1 && !b.item ? '<button data-b="goAll">모두 넣기</button>' : ''}`}<button data-b="back">뒤로</button></div>${b?.x !== undefined ? '<p class="hint">달려 있는 부품입니다. 넣으면 사라집니다.</p>' : ''}${b && lv > a.lv ? this.stats(a, { ...a, lv }) : ''}<div class="list">${L.map(tile).join('')}</div>`;
  }
  // 빈칸: 놓을 것을 바로 고른다. 벽은 돈으로 산다
  cellInfo(B) {
    const [x, z] = B.sel.cell, me = this.me, g = this.grid(), can = (q) => this.spot(q, [x, z]), L = this.inv().filter((q) => PARTS[q.k].type !== 'lift' && can(q)), buy = BUY.filter((k) => PARTS[k].type === 'block' && !me.inv[`${k}:1`]), lack = !me.inv['gen:1'] && gensOf(g).length < gensAt(me.n), full = me.parts.filter((q) => isGun(q[3])).length >= gunCap(g), pw = inPower(g, 'gen', 1, x, z);
    return `<header class="t0"><h3>빈칸</h3><small>${pw ? (full ? '무기 수가 가득 찼습니다. 동력원을 늘리면 더 답니다.' : '무기를 둘 수 있는 칸입니다.') : '동력원 범위 밖이라 무기는 둘 수 없습니다.'}</small></header><div class="list">${lack ? this.tile({ k: 'gen', lv: 1 }, `data-put ${this.ref({ k: 'gen', lv: 1 })}`, `돈 ${RULES.genCost}`, B.gold < RULES.genCost ? 'no' : '') : ''}${L.map((q) => this.tile(q, `data-put ${this.ref(q)}`, q.n)).join('')}${buy.map((k) => this.tile({ k, lv: 1 }, `data-put ${this.ref({ k, lv: 1 })}`, `돈 ${PARTS[k].cost}`, B.gold < PARTS[k].cost ? 'no' : '')).join('')}</div>`;
  }
  // 아무것도 고르지 않았을 때: 기지(레벨과 능력) / 능력치(점수) / 보관함
  homeInfo(B) {
    const me = this.me, inv = this.inv(), tab = (B.tab ||= me.sp ? 'stat' : 'base'), T = [['base', '기지'], ['stat', `능력치${me.sp ? ` (${me.sp})` : ''}`], ['bag', `보관함${inv.length ? ` (${inv.reduce((a, q) => a + q.n, 0)})` : ''}`]];
    return `<div class="seg tabs" role="group">${T.map(([k, t]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${t}</button>`).join('')}</div>${tab === 'base' ? this.baseTab(B) : tab === 'stat' ? this.statTab() : this.bagTab(B, inv)}`;
  }
  row(a, n, d, lv, btn, no) { return `<button class="up" ${a} ${no ? 'disabled' : ''}><b>${n}${lv ? ` ${lv}` : ''}</b><small>${d}</small><em>${btn}</em></button>`; }
  baseTab(B) {
    const me = this.me, c = baseCost(me.n + 1), g = gensAt(me.n + 1) - gensAt(me.n);
    return `<button data-b="level" class="big lvb" ${B.gold < c ? 'disabled' : ''}>레벨 ${me.n + 2}로 올리기 (돈 ${c})<small>칸 +${bodyGain(me.n + 1)}, 능력치 점수 +1${g ? ', 동력원 +1' : ''}</small></button>${Object.keys(ABIL).map((k) => { const n = me.ab[k] || 0, max = n >= (ABIL[k].max ?? Infinity), c = abilCost(k, n); return this.row(`data-ab="${k}"`, ABIL[k].name, ABIL[k].d, n || '', max ? '끝' : `돈 ${c}`, max || B.gold < c); }).join('')}`;
  }
  statTab() {
    const me = this.me, c = CLASSES[me.cls]; return `<p class="hint">${me.sp ? `점수 ${me.sp}. 올릴 능력치를 누르세요.` : '기지 레벨을 올리면 점수를 1점 받습니다.'}</p>${Object.keys(STATS).map((k) => { const n = me.pt[k] || 0, max = n >= (STATS[k].max ?? Infinity); return this.row(`data-st="${k}"`, STATS[k].name, STATS[k].d, n || '', max ? '끝' : '+1', max || !me.sp); }).join('')}<p class="hint">${c.name}: ${c.pro.join(', ')}, ${c.con}</p>`;
  }
  bagTab(B, L) {
    const me = this.me, n = me.parts.filter((q) => PARTS[q[3]].type === 'lift').length, lifts = BUY.filter((k) => PARTS[k].type === 'lift');
    return `<p class="hint">${me.st.over > 0 ? '무게를 넘어 느려졌습니다. 바퀴를 더 다세요.' : `바퀴 ${n}개, 동력원 ${me.parts.filter((q) => q[3] === 'gen').length} / ${gensAt(me.n)}개${L.length ? '' : '. 보관함은 비어 있습니다'}`}</p>
<div class="acts"><button data-b="arrange">자동 배치</button><button data-b="mountAll">모두 장착</button><button data-b="rebuild">부품 복구</button><button data-b="auto" aria-pressed="${me.auto}">자동 장착 ${me.auto ? '켬' : '끔'}</button></div>
<div class="list">${lifts.filter((k) => !me.inv[`${k}:1`]).map((k) => this.tile({ k, lv: 1 }, `data-lift ${this.ref({ k, lv: 1 })}`, `돈 ${PARTS[k].cost}`, B.gold < PARTS[k].cost ? 'no' : '')).join('')}${L.map((q) => this.tile(q, `data-bag ${this.ref(q)}`, q.n)).join('')}</div>`;
  }
}
