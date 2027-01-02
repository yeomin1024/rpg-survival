// VERSION: v18.0.0 — 2027-01-02 — 스킬 쿨타임 초, 최근 쓴 아이템 한 칸과 목록, 얻은 것 그림 표시, 레벨업 버튼
import { ITEMS, ITEM_KEYS, BOXES, DRAWS, PARTS, PART_KEYS, RULES, SHIP_AT, shipStage, ultOpen, isWall, wallTier, lvColor, PLAYER_COLORS, isGun, partName, trN, trKeys, mustPick, EL, formOf, ultOf, parseKey, mixOf } from '../shared/data.js';
import { gunDps } from './reach.js';
import { sfx } from './audio.js';
import { tx } from './text.js';
import { log } from '../shared/log.js';

export const $ = (i) => document.getElementById(i);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// 상태줄 아이콘: 전투력, 돈, 배 레벨, 칸 수, 남은 시간
const SI = { pow: 'M43 3 45 5 43 16 25 33l5 5-4 4-6-5-9 9-7-7 9-9-5-6 4-4 5 5L32 7z', gold: 'M24 5a19 19 0 1 0 .1 0zM24 12a12 12 0 1 1-.1 0zM21 17h6v14h-6z', lv: 'M24 3l6 14 15 1-11 10 3 15-13-8-13 8 3-15L3 18l15-1z', cell: 'M5 5h17v17H5zM26 5h17v17H26zM5 26h17v17H5zM26 26h17v17H26z', time: 'M24 4a20 20 0 1 0 .1 0zM24 10a14 14 0 1 1-.1 0zM22 14h4v9l7 5-3 3-8-6z' };
export const si = (k, v, t, c = '') => `<span class="${k}${c}" title="${t}"><svg viewBox="0 0 48 48" aria-label="${t}"><path d="${SI[k]}" fill="currentColor" fill-rule="evenodd"/></svg>${v}</span>`;
// 특성 그림(48×48): 공격력 칼, 내구도 방패, 범위 과녁, 탄 빠르기 화살, 공격속도 겹화살표, 피격 개수 탄환 셋
export const TRAIT = {
  p: 'M40 3 45 8 25 28l5 5-4 4-6-5-10 12-6-6 12-10-5-6 4-4 5 5z', h: 'M24 3 42 9v13c0 12-8 19-18 23C14 41 6 34 6 22V9z',
  a: 'M24 3a21 21 0 1 0 .1 0zM24 9a15 15 0 1 1-.1 0zM24 16a8 8 0 1 0 .1 0z', b: 'M4 20a6 6 0 0 1 12 0v22H4zM18 11a6 6 0 0 1 12 0v31H18zM32 20a6 6 0 0 1 12 0v22H32z', s: 'M5 6h11l17 18-17 18H5l16-18zM24 6h6l17 18-17 18h-6l16-18z', r: 'M2 19h24V7l20 17-20 17V29H2z',
};
// 특성 줄: 작은 그림마다 단계 수. one 이면 단계가 1 이어도 쓴다
export const traits = (mx, num = true) => `<span class="tis">${trKeys(mx).map((e) => { const n = trN(mx, e); return `<i class="ti" style="--c:${EL[e].c}" title="${EL[e].name} Lv.${n}"><svg viewBox="0 0 48 48" aria-label="${EL[e].name} Lv.${n}"><path d="${TRAIT[e]}" fill="currentColor" fill-rule="evenodd"/></svg>${num && n > 1 ? `<b>${n}</b>` : ''}</i>`; }).join('')}</span>`;
// 렌치: 정비, 수리, 고칠 부품
export const WRENCH = 'M31 3a13 13 0 0 0-12 17L4 35a6 6 0 0 0 9 9l15-15A13 13 0 0 0 44 13l-8 7-7-1-1-7 7-8a13 13 0 0 0-4-1z';
export const LOCK = 'M14 21v-6a10 10 0 0 1 20 0v6h3v22H11V21zM19 21h10v-6a5 5 0 0 0-10 0z';
const ORD = { weapon: 0, util: 1, block: 2, lift: 3, core: 4 };

export class UI {
  constructor(cmd) { this.cmd = cmd; this.th = {}; this.feedN = 0; this.io = false; this.gets = new Map(); this.thumb = null; }
  // 부품 그림: 등급과 조합에 따라 다른 모습. 벽은 구간마다 다르다. 그릴 수 없는 화면(2D판)은 기본 그림
  img(k, lv = 1, mx = '') { if (k === 'core') return this.coreImg(); return (((isGun(k) && (mx || lv >= RULES.wideLv)) || (isWall(k) && wallTier(lv))) && this.thumb?.(k, lv, mx)) || this.th[k]; }
  // 선원실 그림: 배의 단계마다 다르다
  coreImg(lv = (this.me?.n ?? 0) + 1) { return (this.ship && this.thumb?.('core', SHIP_AT[shipStage(lv)])) || this.th.core; }
  // 스킬 칸. 잠긴 스킬 칸에는 열리는 배 레벨을 쓴다. 싸우는 화면과 정비 화면이 같이 쓴다. act: 버튼에 붙일 이름표
  skills(act, kbd = '') { const n = ultOpen(this.me.n + 1); return this.me.us.map((u, i) => { if (i >= n) return `<button ${act}="ult:${i}" class="sl none lock" title="기지 Lv.${RULES.ultLv[i]}에 열립니다"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="${LOCK}" fill="currentColor" fill-rule="evenodd"/></svg><em>Lv.${RULES.ultLv[i]}</em></button>`; const d = u && ultOf(u[0], u[1]), q = u && this.best(u[0]); return `<button ${act}="ult:${i}" class="sl${u ? '' : ' none'}" title="${u ? `${d.name}: ${d.d}` : '빈 스킬 칸'}">${u ? `<img src="${this.img(u[0], q?.[4], q?.[6])}" alt="${d.name}"><i></i><em class="cd"></em>` : ''}${kbd ? `<kbd>${i + 1}</kbd>` : ''}</button>`; }).join(''); }
  // 아이템 칸은 하나: 마지막으로 쓴 것(없으면 가진 것 가운데 첫 번째)을 보여 주고, 누르면 옆으로 목록이 펼쳐진다. 목록에서 누르면 바로 쓴다. fix: 정비 중이라 수리 자재만 쓸 수 있다
  owned() { return ITEM_KEYS.filter((k) => this.me.items[k] > 0); }
  itemsRow(act, kbd = '', fix = false) {
    const me = this.me, L = this.owned(), k = me.items[me.itm] > 0 ? me.itm : L[0], n = (o) => `<img src="${this.th[`i_${o}`]}" alt="${ITEMS[o].name}"><sup>${me.items[o]}</sup>`; if (!L.length) this.io = false;
    return `<button ${act}="items:" class="sl${k ? '' : ' none'}${this.io ? ' open' : ''}" aria-expanded="${this.io}" title="${k ? '아이템 목록' : '가진 아이템이 없습니다'}">${k ? n(k) : ''}${kbd ? '<kbd>5</kbd>' : ''}</button>${this.io ? `<div class="ilist">${L.map((o, i) => `<button ${act}="use:${o}" class="sl" ${fix && o !== 'repair' ? 'disabled' : ''} title="${ITEMS[o].name}: ${ITEMS[o].d}">${n(o)}${kbd ? `<kbd>${i + 1}</kbd>` : ''}</button>`).join('')}</div>` : ''}`;
  }
  // 목록을 여닫는다. on 을 주지 않으면 뒤집는다
  items(on = !this.io) { if (!this.me || on === this.io) return; this.io = on && this.owned().length > 0; this.put('it', this.itemsRow('data-s', 'k')); }
  // 같은 종류 가운데 레벨이 가장 높은 무기
  best(k) { return this.me.parts.filter((q) => q[3] === k).sort((a, b) => b[4] - a[4])[0]; }
  reset() { this.me = null; $('feed').innerHTML = ''; $('banner').className = ''; $('loot').innerHTML = ''; for (const k of ['sk', 'it', 'broke']) $(k).innerHTML = ''; this.io = false; this.gets = new Map(); this.hk = {}; this.st = this.sk = this.gt = ''; }
  // 정비 화면에서 할 일의 수: 보관함 부품 + 쓰지 않은 특성 점수
  todo() { const me = this.me; return Object.values(me.inv).reduce((a, b) => a + b, 0) + me.parts.reduce((a, q) => a + (mustPick(q[3], q[4], q[6]) ? 1 : 0), 0); }
  full(me, names) { this.me = me; if (names) this.names = names; this.put('sk', this.skills('data-s', 'k')); this.put('it', this.itemsRow('data-s', 'k')); }
  put(id, h) { if (this.hk[id] !== h) { this.hk[id] = h; $(id).innerHTML = tx(h); } }
  // 체력이 절반 이하인 부품: 선원실, 초당 피해가 큰 무기, 유틸, 벽 차례로 최대 n개
  broke(hp, n = RULES.brokeN) {
    const w = (q) => isGun(q[3]) ? 1e6 + gunDps(q[3], q[4], q[6]) : ({ core: 1e9, util: 1e3 + q[4], block: q[4] })[PARTS[q[3]].type] || 0;
    return this.me.parts.map((q, i) => [q, hp[i] ?? 100, w(q)]).filter((o) => o[1] <= 50 && o[2]).sort((a, b) => b[2] - a[2]).slice(0, n);
  }
  update(s) {
    if (s.names) this.ship = !!s.ship; const m = s.my, me = this.me; this.core = `${m.cr} / ${m.cm}`; if (!me) return; const bar = (q, v, t) => { const b = document.querySelector(q); b.firstElementChild.style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; b.lastElementChild.textContent = tx(t); };
    const can = m.gold >= m.lc, lv = $('lvb'); bar('#xp', m.xp / m.xn, `Lv.${me.n + 1}  경험치 ${m.xp} / ${m.xn}`); if (lv.disabled === can) lv.disabled = !can; if (lv.lastElementChild.textContent !== `${m.lc}`) lv.lastElementChild.textContent = m.lc;   // 돈이 모이면 정비 버튼 옆의 레벨업 버튼이 켜진다
    { const h = si('pow', me.power, '전투력') + si('gold', m.gold, '돈'); if (h !== this.st) $('stat').innerHTML = tx(this.st = h); }
    const sk = s.P.map((p) => [p[4], p[6], p[7], p[12]].join()).join('|'); if (sk !== this.sk) { this.sk = sk; const L = [...s.P].sort((a, b) => b[4] - a[4] || b[6] - a[6]), top = L.slice(0, 3), rank = new Map(L.map((p, i) => [p[0], i + 1])); if (!top.some((p) => p[0] === this.you)) top[3] = s.P[this.you]; $('score').innerHTML = `<li class="n"><span>${tx('생존')}</span><b>${L.filter((p) => p[4]).length} / ${L.length}</b></li>` + top.map((p) => `<li class="${p[4] ? '' : 'dead'}${p[0] === this.you ? ' me' : ''}" style="--c:${PLAYER_COLORS[p[0]]}"><em>${rank.get(p[0])}</em><i></i><span>${esc(this.names[p[0]]?.name || '')}${p[0] === this.you ? ' (나)' : ''}</span><b>Lv.${p[12]} ${p[6]}</b></li>`).join(''); }
    const inv = this.todo(), sup = document.querySelector('#fix sup'); if (sup.hidden !== !inv || +sup.textContent !== inv) { sup.hidden = !inv; sup.textContent = inv; }
    // 스킬 칸: 남은 쿨타임만큼 어둡고 초를 쓴다. 쓸 수 있으면 빛난다
    me.us.forEach((u, i) => { const b = $('sk').children[i]; if (!u || !b) return; const v = m.ult[i] || 0, t = v > 0 ? `${Math.ceil(v)}` : '', e = b.querySelector('.cd'); b.querySelector('i').style.transform = `scaleY(${Math.min(1, v / m.uw)})`; if (e.textContent !== t) e.textContent = t; b.classList.toggle('on', !v); });
    this.put('broke', this.broke(m.hp).map(([q, v]) => `<li title="${partName(q[3], q[4], q[6])} ${v}%"><img src="${this.img(q[3], q[4], q[6])}" alt=""><b>${v}%</b><i style="width:${v}%"></i></li>`).join(''));
  }
  // 가운데 아래 버튼: 정비를 기다리는 시간(누르면 취소)
  gate(s, wait = 0) { const t = s.P[this.you][4] && wait > 0 ? `기지 정비까지 ${Math.ceil(wait)}초, 누르면 취소` : ''; if (t !== this.gt) { this.gt = t; $('gate').hidden = !t; $('gate').textContent = tx(t); } }
  event(e) {
    if (e.e === 'loot') return this.loot(e); if (e.e === 'get' && e.L) this.got(e.L);
    if (e.e === 'lvup' && !$('build').hidden) { sfx('level'); return this.event({ e: 'msg', k: 'good', m: `Lv.${e.n}! ${this.ups(e).join(', ')}` }); }
    if (e.e === 'lvup') return this.pop('up', `<b>Lv.${e.n}</b><p>${this.ups(e).map((t) => `<span style="--c:#ffe08a">${t}</span>`).join('')}</p>`, 'level');
    if (e.e === 'msg') {
      const text = tx(e.m);
      if (!$('build').hidden) { const b = $('bmsg'); b.textContent = text; b.className = `${e.k} on`; clearTimeout(this.mt); this.mt = setTimeout(() => { b.className = ''; }, 2400); return; }
      if (e.k === 'info') return;                                       // 알아두면 좋은 정도의 말은 싸우는 화면에 띄우지 않는다
      const li = document.createElement('li'); li.className = e.k; li.textContent = text; $('feed').append(li); while ($('feed').children.length > 2) $('feed').firstChild.remove(); setTimeout(() => li.remove(), 3500);
      if (e.k === 'big' || e.k === 'warn') { const b = $('banner'); b.textContent = text; b.className = 'on'; clearTimeout(this.bt); this.bt = setTimeout(() => { b.className = ''; }, 2600); if (e.k === 'warn') sfx('horn'); }
    } else if (e.e === 'feed') sfx(e.up ? 'forge' : 'gear'); else if (e.e === 'sell') sfx('gold'); else if (e.e === 'trait') sfx(e.form ? 'level' : 'forge'); else if (e.e === 'get') sfx(e.k === 'coin' ? 'gold' : 'gear'); else if (e.e === 'deny') sfx('deny');
  }
  // 레벨업으로 좋아진 것
  ups(e) { const L = [`칸 +${e.b}`, `피해 +${Math.round(RULES.lvlDmg * 100)}%`, `체력 +${Math.round(RULES.lvlHull * 100)}%`]; if (e.dome > 0) L.push(`방어막 +${e.dome}`); if (e.slot) L.push(`스킬 ${e.slot}번 칸 열림`); if (e.deck) L.push('갑판이 사방으로 넓어짐'); return L; }
  // 상자와 뽑기 결과
  row(L) { return L.map((q) => (q.t === 'part' ? `<span style="--c:${lvColor(q.k, q.lv)}"><img src="${this.img(q.k, q.lv, q.mx || '')}" alt="">${partName(q.k, q.lv, q.mx || '')}${q.n > 1 ? ` ×${q.n}` : ''}${isGun(q.k) ? traits(mixOf(q.k, q.lv, q.mx || '')) : ''}</span>` : q.t === 'item' ? `<span style="--c:#7fd0c0"><img src="${this.th[`i_${q.k}`]}" alt="">${ITEMS[q.k].name}${q.n > 1 ? ` ×${q.n}` : ''}</span>` : `<span style="--c:#ffd860"><img src="${this.th.coin}" alt="">돈 ${q.n}</span>`)).join(''); }
  loot(e) { this.got(e.L, (BOXES[e.box] ?? DRAWS[e.box]).hi); sfx('forge'); }
  // 싸우는 화면에서 얻은 것: 이름 없이 그림, 레벨, 개수만 잠깐 보여 준다. 같은 것을 잇달아 얻으면 개수를 더한다
  got(L, hi = false) {
    const box = $('loot'); let w = box.querySelector('.gets'); if (!w) { w = document.createElement('div'); w.className = 'gets'; box.append(w); }
    for (const q of L) {
      const h = `${q.t}${q.k}:${q.lv || ''}:${q.mx || ''}`; let c = this.gets.get(h); if (!c?.d.isConnected) { const d = document.createElement('span'), part = q.t === 'part'; d.title = tx(part ? partName(q.k, q.lv, q.mx || '') : ITEMS[q.k]?.name || '돈'); d.style.setProperty('--c', part ? lvColor(q.k, q.lv) : '#7fd0c0'); if (hi) d.className = 'hi'; d.innerHTML = `<img src="${part ? this.img(q.k, q.lv, q.mx || '') : this.th[`i_${q.k}`] || this.th.coin}" alt="${d.title}">${part ? `<b>Lv.${q.lv}</b>` : ''}<sup></sup>`; w.append(d); this.gets.set(h, (c = { d, n: 0 })); while (w.children.length > 7) w.firstChild.remove(); }
      c.n += q.n || 1; c.d.lastElementChild.textContent = c.n > 1 ? c.n : ''; clearTimeout(c.t); c.t = setTimeout(() => { c.d.remove(); this.gets.delete(h); if (!w.children.length) w.remove(); }, 3600);
    }
    log.debug('PICK', { event: 'show_got', n: L.length });
  }
  pop(cls, html, snd) { const d = document.createElement('div'); d.className = cls; d.innerHTML = tx(html); $('loot').prepend(d); while ($('loot').children.length > 3) $('loot').children[2].remove(); setTimeout(() => d.remove(), 3600); sfx(snd); }
  // 보관함: 무기, 유틸, 벽 순서. 같은 종류는 레벨 높은 것부터
  inv() { return Object.entries(this.me.inv).map(([h, n]) => ({ ...parseKey(h), n })).sort((a, b) => ORD[PARTS[a.k].type] - ORD[PARTS[b.k].type] || b.lv - a.lv || PART_KEYS.indexOf(a.k) - PART_KEYS.indexOf(b.k)); }
  ref(q) { return `data-k="${q.k}" data-lv="${q.lv}" data-mx="${q.mx || ''}"`; }
}
