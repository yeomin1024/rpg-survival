// VERSION: v12.0.0 — 2027-01-01 — 경험치 막대, Lv. 표시, 특성 그림(TRAIT·traits). 항구 상점과 무게 삭제
import { ITEMS, ITEM_KEYS, BOXES, DRAWS, BUNDLE, bundleCap, OBJS, PARTS, PART_KEYS, RULES, lvColor, PLAYER_COLORS, isGun, gunMul, partName, trN, trKeys, ptsOf, EL, formOf, FORM_MUL, ultOf, parseKey, mixOf, DASHES } from '../shared/data.js';
import { sfx } from './audio.js';
import { tx } from './text.js';

export const $ = (i) => document.getElementById(i);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// 상태줄 아이콘: 전투력, 돈, 배 레벨, 칸 수, 남은 시간
const SI = { pow: 'M30 4 14 26h9l-5 18 18-24H26z', gold: 'M24 5a19 19 0 1 0 .1 0zM24 12a12 12 0 1 1-.1 0zM21 17h6v14h-6z', lv: 'M24 3l6 14 15 1-11 10 3 15-13-8-13 8 3-15L3 18l15-1z', cell: 'M5 5h17v17H5zM26 5h17v17H26zM5 26h17v17H5zM26 26h17v17H26z', time: 'M24 4a20 20 0 1 0 .1 0zM24 10a14 14 0 1 1-.1 0zM22 14h4v9l7 5-3 3-8-6z' };
export const si = (k, v, t, c = '') => `<span class="${k}${c}" title="${t}"><svg viewBox="0 0 48 48" aria-label="${t}"><path d="${SI[k]}" fill="currentColor" fill-rule="evenodd"/></svg>${v}</span>`;
// 특성 그림(48×48): 공격력 칼, 내구도 방패, 둔화 모래시계, 지속 불꽃, 범위 과녁, 탄 개수 탄환 셋, 공격속도 겹화살표, 관통 화살, 무력화 금지
export const TRAIT = {
  p: 'M40 3 45 8 25 28l5 5-4 4-6-5-10 12-6-6 12-10-5-6 4-4 5 5z', h: 'M24 3 42 9v13c0 12-8 19-18 23C14 41 6 34 6 22V9z', c: 'M9 3h30v8L28 24l11 13v8H9v-8l11-13L9 11z', f: 'M24 2c3 11 15 16 15 28a15 15 0 0 1-30 0c0-7 4-10 6-15 2 3 3 5 4 8 3-6 5-12 5-21z',
  a: 'M24 3a21 21 0 1 0 .1 0zM24 9a15 15 0 1 1-.1 0zM24 16a8 8 0 1 0 .1 0z', b: 'M4 20a6 6 0 0 1 12 0v22H4zM18 11a6 6 0 0 1 12 0v31H18zM32 20a6 6 0 0 1 12 0v22H32z', s: 'M5 6h11l17 18-17 18H5l16-18zM24 6h6l17 18-17 18h-6l16-18z', r: 'M2 19h24V7l20 17-20 17V29H2z', d: 'M24 2a22 22 0 1 0 .1 0zM24 10a14 14 0 0 1 11 22L16 13a14 14 0 0 1 8-3zM13 16l19 19a14 14 0 0 1-19-19z',
};
// 특성 줄: 작은 그림마다 단계 수. one 이면 단계가 1 이어도 쓴다
export const traits = (mx, num = true) => `<span class="tis">${trKeys(mx).map((e) => { const n = trN(mx, e); return `<i class="ti" style="--c:${EL[e].c}" title="${EL[e].name} ${n}단계"><svg viewBox="0 0 48 48" aria-label="${EL[e].name} ${n}단계"><path d="${TRAIT[e]}" fill="currentColor" fill-rule="evenodd"/></svg>${num && n > 1 ? `<b>${n}</b>` : ''}</i>`; }).join('')}</span>`;
const ORD = { weapon: 0, util: 1, block: 2, lift: 3, core: 4 };

export class UI {
  constructor(cmd) {
    this.cmd = cmd; this.th = {}; this.feedN = 0; this.thumb = null;
    $('items').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) { this.cmd({ c: 'item', k: b.dataset.k }); this.bag(false); } };
  }
  // 부품 그림: 등급과 조합에 따라 다른 모습. 그릴 수 없는 화면(2D판)은 기본 그림
  img(k, lv = 1, mx = '') { return (isGun(k) && (mx || lv >= RULES.wideLv) && this.thumb?.(k, lv, mx)) || this.th[k]; }
  // 아이템 창: 버튼 하나로 열고, 고르면 쓰고 닫힌다
  bag(on = $('items').hidden) { $('items').hidden = !on; $('qitem').setAttribute('aria-expanded', on); if (on) sfx('ui'); }
  reset() { this.me = null; $('feed').innerHTML = ''; $('banner').className = ''; $('loot').innerHTML = ''; $('items').hidden = true; this.hk = this.ik = this.st = this.skk = ''; this.bh = {}; }
  dmg(q) { return PARTS[q.k].dmg * gunMul(q.lv, q.mx) * (formOf(q.mx) ? FORM_MUL : 1); }
  // 정비 화면에서 할 일의 수: 보관함 부품 + 쓰지 않은 점수
  todo() { const me = this.me; return Object.values(me.inv).reduce((a, b) => a + b, 0) + me.sp + me.parts.reduce((a, q) => a + ptsOf(q[3], q[4], q[6]), 0); }
  full(me, names) { this.me = me; if (names) this.names = names; this.items(); }
  items() {
    const L = ITEM_KEYS.filter((k) => this.me.items[k]), h = JSON.stringify(this.me.items); if (h === this.ik) return; this.ik = h; this.itemList = L; const n = L.reduce((a, k) => a + this.me.items[k], 0), sup = document.querySelector('#qitem sup'); sup.hidden = !n; sup.textContent = n; $('qitem').querySelector('img').src = this.th[`i_${L[0] || ITEM_KEYS[0]}`]; $('qitem').classList.toggle('none', !n);
    $('items').innerHTML = tx(L.length ? L.map((k, i) => `<button data-k="${k}" title="${ITEMS[k].d}"><img src="${this.th[`i_${k}`]}" alt=""><b>${ITEMS[k].name}</b><sup>${this.me.items[k]}</sup><kbd>${i + 1}</kbd></button>`).join('') : '<p>가진 아이템이 없습니다. 상자와 정비 화면의 상점에서 얻습니다.</p>');
  }
  useItem(i) { const k = this.itemList?.[i]; if (k) { this.cmd({ c: 'item', k }); this.bag(false); } }
  update(s) {
    if (s.names) this.ship = !!s.ship; const m = s.my, me = this.me; this.core = `${m.cr} / ${m.cm}`; if (!me) return; const bar = (q, v, t) => { const b = document.querySelector(q); b.firstElementChild.style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; b.lastElementChild.textContent = tx(t); };
    const can = m.gold >= m.lc; bar('#xp', m.xp / m.xn, can ? `Lv.${me.n + 1}  돈 ${m.lc} 내고 바로 레벨업` : `Lv.${me.n + 1}  경험치 ${m.xp} / ${m.xn}`); $('xp').classList.toggle('on', can);
    { const h = si('pow', me.power, '전투력') + si('gold', m.gold, '돈'); if (h !== this.st) $('stat').innerHTML = tx(this.st = h); }
    const sk = s.P.map((p) => [p[4], p[6], p[7], p[12]].join()).join('|'); if (sk !== this.sk) { this.sk = sk; const L = [...s.P].sort((a, b) => b[4] - a[4] || b[6] - a[6]), top = L.slice(0, 3); if (!top.some((p) => p[0] === this.you)) top[3] = s.P[this.you]; $('score').innerHTML = `<li class="n"><span>${tx('생존')}</span><b>${L.filter((p) => p[4]).length} / ${L.length}</b></li>` + top.map((p) => `<li class="${p[4] ? '' : 'dead'}${p[0] === this.you ? ' me' : ''}" style="--c:${PLAYER_COLORS[p[0]]}"><i></i><span>${esc(this.names[p[0]]?.name || '')}${p[0] === this.you ? ' (나)' : ''}</span><b>Lv.${p[12]} ${p[6]}</b></li>`).join(''); }
    const inv = this.todo(), sup = document.querySelector('#menu sup'); if (sup.hidden !== !inv || +sup.textContent !== inv) { sup.hidden = !inv; sup.textContent = inv; }
    // 스킬 버튼: 단 부품에 따라 그림과 이름이 바뀐다
    const kk = `${me.sk}/${me.sf}/${me.dk}`; if (kk !== this.skk) { this.skk = kk; const put = (id, k, d, dk) => { const b = $(id), im = b.querySelector('img'); im.hidden = !k; if (k) im.src = this.th[k]; b.querySelector('b').textContent = tx(d.name); b.title = tx(`${d.name}: ${d.d}${dk}`); }; put('qult', me.sk, ultOf(me.sk, me.sf), ' (R)'); put('qboost', me.dk === 'base' ? '' : me.dk, DASHES[me.dk], ' (Space)'); }
    $('qult').firstElementChild.style.transform = `scaleY(${1 - m.ult / 100})`; $('qult').classList.toggle('on', m.ult >= 100); { const g = m.bg; $('qboost').firstElementChild.style.transform = `scaleY(${1 - g / 100})`; $('qboost').classList.toggle('low', g < RULES.boostMin); }
  }
  // 가운데 아래 버튼: 꾸러미 풀기, 또는 정비를 기다리는 시간(누르면 취소)
  gate(s, wait = 0) {
    const p = s.P[this.you]; let t = '', no = 0, key = 'F'; if (p[4]) { const o = s.my.bu && s.O.find((q) => q[0] === s.my.bu[0]); if (wait > 0) { t = `기지 정비까지 ${Math.ceil(wait)}초, 누르면 취소`; key = 'B'; } else if (o) { const b = OBJS[o[1]]; t = s.my.bu[1] ? `전투력 ${bundleCap(b, o[8])}까지만 풀 수 있음` : `${o[8] + 1}단계 ${BUNDLE[b].name} 풀기`; no = s.my.bu[1]; } }
    if (t !== this.gt) { this.gt = t; $('gate').hidden = !t; $('gate').classList.toggle('no', !!no); $('gate').textContent = tx(t && !no && !matchMedia('(pointer:coarse)').matches ? `${key}  ${t}` : t); }
  }
  event(e) {
    if (e.e === 'loot') return this.loot(e);
    if (e.e === 'lvup' && !$('build').hidden) { sfx('level'); return this.event({ e: 'msg', k: 'good', m: `Lv.${e.n}! 칸 +${e.b}, 능력치 점수 +1` }); }
    if (e.e === 'lvup') return this.pop('up', `<b>Lv.${e.n}</b><p><span style="--c:#ffe08a">칸 +${e.b}</span><span style="--c:#ffe08a">능력치 점수 +1</span></p>`, 'level');
    if (e.e === 'msg') {
      const text = tx(e.m);
      if (!$('build').hidden) { const b = $('bmsg'); b.textContent = text; b.className = `${e.k} on`; clearTimeout(this.mt); this.mt = setTimeout(() => { b.className = ''; }, 2400); return; }
      if (e.k === 'info') return;                                       // 알아두면 좋은 정도의 말은 싸우는 화면에 띄우지 않는다
      const li = document.createElement('li'); li.className = e.k; li.textContent = text; $('feed').append(li); while ($('feed').children.length > 2) $('feed').firstChild.remove(); setTimeout(() => li.remove(), 3500);
      if (e.k === 'big' || e.k === 'warn') { const b = $('banner'); b.textContent = text; b.className = 'on'; clearTimeout(this.bt); this.bt = setTimeout(() => { b.className = ''; }, 2600); if (e.k === 'warn') sfx('horn'); }
    } else if (e.e === 'feed') sfx(e.up ? 'forge' : 'gear'); else if (e.e === 'trait') sfx(e.form ? 'level' : 'forge'); else if (e.e === 'get') sfx(e.k === 'coin' ? 'gold' : 'gear'); else if (e.e === 'deny') sfx('deny');
  }
  // 상자와 뽑기 결과
  row(L) { return L.map((q) => (q.t === 'part' ? `<span style="--c:${lvColor(q.k, q.lv)}"><img src="${this.img(q.k, q.lv, q.mx || '')}" alt="">${partName(q.k, q.lv, q.mx || '')}${q.n > 1 ? ` ×${q.n}` : ''}${isGun(q.k) ? traits(mixOf(q.k, q.lv, q.mx || '')) : ''}</span>` : q.t === 'item' ? `<span style="--c:#7fd0c0"><img src="${this.th[`i_${q.k}`]}" alt="">${ITEMS[q.k].name}${q.n > 1 ? ` ×${q.n}` : ''}</span>` : `<span style="--c:#ffd860"><img src="${this.th.coin}" alt="">돈 ${q.n}</span>`)).join(''); }
  loot(e) { this.pop((BOXES[e.box] ?? DRAWS[e.box]).hi ? 'hi' : '', `<p>${this.row(e.L)}</p>`, 'forge'); }
  pop(cls, html, snd) { const d = document.createElement('div'); d.className = cls; d.innerHTML = tx(html); $('loot').prepend(d); while ($('loot').children.length > 2) $('loot').lastChild.remove(); setTimeout(() => d.remove(), 3600); sfx(snd); }
  // 보관함: 무기, 유틸, 벽 순서. 같은 종류는 레벨 높은 것부터
  inv() { return Object.entries(this.me.inv).map(([h, n]) => ({ ...parseKey(h), n })).sort((a, b) => ORD[PARTS[a.k].type] - ORD[PARTS[b.k].type] || b.lv - a.lv || PART_KEYS.indexOf(a.k) - PART_KEYS.indexOf(b.k)); }
  ref(q) { return `data-k="${q.k}" data-lv="${q.lv}" data-mx="${q.mx || ''}" data-xp="${q.xp || 0}"`; }
}
