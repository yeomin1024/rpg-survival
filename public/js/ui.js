// VERSION: v14.0.0 — 2027-01-01 — 잠긴 스킬 칸, 배 단계별 선원실 그림(coreImg), 부품 경험치(xpOf), 순위 번호, 레벨업 효과(ups), 돌진·능력치 삭제
import { ITEMS, BOXES, DRAWS, PARTS, PART_KEYS, RULES, SHIP_AT, shipStage, ultOpen, needXp, maxLvOf, isWall, wallTier, lvColor, PLAYER_COLORS, isGun, gunMul, partName, trN, trKeys, ptsOf, EL, formOf, FORM_MUL, ultOf, parseKey, mixOf } from '../shared/data.js';
import { gunDps } from './reach.js';
import { sfx } from './audio.js';
import { tx } from './text.js';

export const $ = (i) => document.getElementById(i);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// 상태줄 아이콘: 전투력, 돈, 배 레벨, 칸 수, 남은 시간
const SI = { pow: 'M43 3 45 5 43 16 25 33l5 5-4 4-6-5-9 9-7-7 9-9-5-6 4-4 5 5L32 7z', gold: 'M24 5a19 19 0 1 0 .1 0zM24 12a12 12 0 1 1-.1 0zM21 17h6v14h-6z', lv: 'M24 3l6 14 15 1-11 10 3 15-13-8-13 8 3-15L3 18l15-1z', cell: 'M5 5h17v17H5zM26 5h17v17H26zM5 26h17v17H5zM26 26h17v17H26z', time: 'M24 4a20 20 0 1 0 .1 0zM24 10a14 14 0 1 1-.1 0zM22 14h4v9l7 5-3 3-8-6z' };
export const si = (k, v, t, c = '') => `<span class="${k}${c}" title="${t}"><svg viewBox="0 0 48 48" aria-label="${t}"><path d="${SI[k]}" fill="currentColor" fill-rule="evenodd"/></svg>${v}</span>`;
// 특성 그림(48×48): 공격력 칼, 내구도 방패, 둔화 모래시계, 지속 불꽃, 범위 과녁, 탄 개수 탄환 셋, 공격속도 겹화살표, 관통 화살, 무력화 금지
export const TRAIT = {
  p: 'M40 3 45 8 25 28l5 5-4 4-6-5-10 12-6-6 12-10-5-6 4-4 5 5z', h: 'M24 3 42 9v13c0 12-8 19-18 23C14 41 6 34 6 22V9z', c: 'M9 3h30v8L28 24l11 13v8H9v-8l11-13L9 11z', f: 'M24 2c3 11 15 16 15 28a15 15 0 0 1-30 0c0-7 4-10 6-15 2 3 3 5 4 8 3-6 5-12 5-21z',
  a: 'M24 3a21 21 0 1 0 .1 0zM24 9a15 15 0 1 1-.1 0zM24 16a8 8 0 1 0 .1 0z', b: 'M4 20a6 6 0 0 1 12 0v22H4zM18 11a6 6 0 0 1 12 0v31H18zM32 20a6 6 0 0 1 12 0v22H32z', s: 'M5 6h11l17 18-17 18H5l16-18zM24 6h6l17 18-17 18h-6l16-18z', r: 'M2 19h24V7l20 17-20 17V29H2z', d: 'M24 2a22 22 0 1 0 .1 0zM24 10a14 14 0 0 1 11 22L16 13a14 14 0 0 1 8-3zM13 16l19 19a14 14 0 0 1-19-19z',
};
// 특성 줄: 작은 그림마다 단계 수. one 이면 단계가 1 이어도 쓴다
export const traits = (mx, num = true) => `<span class="tis">${trKeys(mx).map((e) => { const n = trN(mx, e); return `<i class="ti" style="--c:${EL[e].c}" title="${EL[e].name} ${n}단계"><svg viewBox="0 0 48 48" aria-label="${EL[e].name} ${n}단계"><path d="${TRAIT[e]}" fill="currentColor" fill-rule="evenodd"/></svg>${num && n > 1 ? `<b>${n}</b>` : ''}</i>`; }).join('')}</span>`;
// 렌치: 정비, 수리, 고칠 부품
export const WRENCH = 'M31 3a13 13 0 0 0-12 17L4 35a6 6 0 0 0 9 9l15-15A13 13 0 0 0 44 13l-8 7-7-1-1-7 7-8a13 13 0 0 0-4-1z';
const LOCK = 'M14 21v-6a10 10 0 0 1 20 0v6h3v22H11V21zM19 21h10v-6a5 5 0 0 0-10 0z';
const ORD = { weapon: 0, util: 1, block: 2, lift: 3, core: 4 };

export class UI {
  constructor(cmd) { this.cmd = cmd; this.th = {}; this.feedN = 0; this.thumb = null; }
  // 부품 그림: 등급과 조합에 따라 다른 모습. 벽은 구간마다 다르다. 그릴 수 없는 화면(2D판)은 기본 그림
  img(k, lv = 1, mx = '') { if (k === 'core') return this.coreImg(); return (((isGun(k) && (mx || lv >= RULES.wideLv)) || (isWall(k) && wallTier(lv))) && this.thumb?.(k, lv, mx)) || this.th[k]; }
  // 선원실 그림: 배의 단계마다 다르다
  coreImg(lv = (this.me?.n ?? 0) + 1) { return (this.ship && this.thumb?.('core', SHIP_AT[shipStage(lv)])) || this.th.core; }
  // 부품 경험치 [지금, 다음 레벨까지 필요한 양]. 끝까지 올렸거나 강화하지 않는 부품은 null
  xpOf(q) { return q.lv < maxLvOf(q.k) ? [q.xp || 0, needXp(q.k, q.lv)] : null; }
  // 스킬 칸과 아이템 칸. 잠긴 스킬 칸에는 열리는 배 레벨을 쓴다. 싸우는 화면과 정비 화면이 같이 쓴다. act: 버튼에 붙일 이름표
  skills(act, kbd = '') { const n = ultOpen(this.me.n + 1); return this.me.us.map((u, i) => { if (i >= n) return `<button ${act}="ult:${i}" class="sl none lock" title="기지 Lv.${RULES.ultLv[i]}에 열립니다"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="${LOCK}" fill="currentColor" fill-rule="evenodd"/></svg><em>Lv.${RULES.ultLv[i]}</em></button>`; const d = u && ultOf(u[0], u[1]), q = u && this.best(u[0]); return `<button ${act}="ult:${i}" class="sl${u ? '' : ' none'}" title="${u ? `${d.name}: ${d.d}` : '빈 스킬 칸'}">${u ? `<img src="${this.img(u[0], q?.[4], q?.[6])}" alt="${d.name}"><i></i>` : ''}${kbd ? `<kbd>${i + 1}</kbd>` : ''}</button>`; }).join(''); }
  itemsRow(act, kbd = '') { const me = this.me; return me.its.map((k, i) => { const n = (k && me.items[k]) || 0; return `<button ${act}="item:${i}" class="sl${n ? '' : ' none'}" title="${n ? `${ITEMS[k].name}: ${ITEMS[k].d}` : '빈 아이템 칸'}">${n ? `<img src="${this.th[`i_${k}`]}" alt="${ITEMS[k].name}"><sup>${n}</sup>` : ''}${kbd ? `<kbd>${i + 5}</kbd>` : ''}</button>`; }).join(''); }
  // 같은 종류 가운데 레벨이 가장 높은 무기
  best(k) { return this.me.parts.filter((q) => q[3] === k).sort((a, b) => b[4] - a[4])[0]; }
  reset() { this.me = null; $('feed').innerHTML = ''; $('banner').className = ''; $('loot').innerHTML = ''; for (const k of ['sk', 'it', 'broke']) $(k).innerHTML = ''; this.hk = {}; this.st = this.sk = this.gt = ''; }
  dmg(q) { return PARTS[q.k].dmg * gunMul(q.lv, q.mx) * (formOf(q.mx) ? FORM_MUL : 1); }
  // 정비 화면에서 할 일의 수: 보관함 부품 + 쓰지 않은 특성 점수
  todo() { const me = this.me; return Object.values(me.inv).reduce((a, b) => a + b, 0) + me.parts.reduce((a, q) => a + ptsOf(q[3], q[4], q[6]), 0); }
  full(me, names) { this.me = me; if (names) this.names = names; this.put('sk', this.skills('data-s', 'k')); this.put('it', this.itemsRow('data-s', 'k')); }
  put(id, h) { if (this.hk[id] !== h) { this.hk[id] = h; $(id).innerHTML = tx(h); } }
  // 체력이 절반 이하인 부품: 선원실, 초당 피해가 큰 무기, 유틸, 벽 차례로 최대 n개
  broke(hp, n = RULES.brokeN) {
    const w = (q) => ({ core: 1e9, weapon: 1e6 + gunDps(q[3], q[4], q[6]), util: 1e3 + q[4], block: q[4] })[PARTS[q[3]].type] || 0;
    return this.me.parts.map((q, i) => [q, hp[i] ?? 100, w(q)]).filter((o) => o[1] <= 50 && o[2]).sort((a, b) => b[2] - a[2]).slice(0, n);
  }
  update(s) {
    if (s.names) this.ship = !!s.ship; const m = s.my, me = this.me; this.core = `${m.cr} / ${m.cm}`; if (!me) return; const bar = (q, v, t) => { const b = document.querySelector(q); b.firstElementChild.style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; b.lastElementChild.textContent = tx(t); };
    const can = m.gold >= m.lc; bar('#xp', m.xp / m.xn, can ? `Lv.${me.n + 1}  돈 ${m.lc} 내고 바로 레벨업` : `Lv.${me.n + 1}  경험치 ${m.xp} / ${m.xn}`); $('xp').classList.toggle('on', can);
    { const h = si('pow', me.power, '전투력') + si('gold', m.gold, '돈'); if (h !== this.st) $('stat').innerHTML = tx(this.st = h); }
    const sk = s.P.map((p) => [p[4], p[6], p[7], p[12]].join()).join('|'); if (sk !== this.sk) { this.sk = sk; const L = [...s.P].sort((a, b) => b[4] - a[4] || b[6] - a[6]), top = L.slice(0, 3), rank = new Map(L.map((p, i) => [p[0], i + 1])); if (!top.some((p) => p[0] === this.you)) top[3] = s.P[this.you]; $('score').innerHTML = `<li class="n"><span>${tx('생존')}</span><b>${L.filter((p) => p[4]).length} / ${L.length}</b></li>` + top.map((p) => `<li class="${p[4] ? '' : 'dead'}${p[0] === this.you ? ' me' : ''}" style="--c:${PLAYER_COLORS[p[0]]}"><em>${rank.get(p[0])}</em><i></i><span>${esc(this.names[p[0]]?.name || '')}${p[0] === this.you ? ' (나)' : ''}</span><b>Lv.${p[12]} ${p[6]}</b></li>`).join(''); }
    const inv = this.todo(), sup = document.querySelector('#fix sup'); if (sup.hidden !== !inv || +sup.textContent !== inv) { sup.hidden = !inv; sup.textContent = inv; }
    // 스킬 칸: 찬 만큼 어둠이 걷히고, 쓸 수 있으면 빛난다
    me.us.forEach((u, i) => { const b = $('sk').children[i]; if (!u || !b) return; const v = m.ult[i] || 0; b.querySelector('i').style.transform = `scaleY(${1 - v / 100})`; b.classList.toggle('on', v >= 100 && !m.uw); b.classList.toggle('wait', v >= 100 && m.uw > 0); });
    this.put('broke', this.broke(m.hp).map(([q, v]) => `<li title="${partName(q[3], q[4], q[6])} ${v}%"><img src="${this.img(q[3], q[4], q[6])}" alt=""><b>${v}%</b><i style="width:${v}%"></i></li>`).join(''));
  }
  // 가운데 아래 버튼: 정비를 기다리는 시간(누르면 취소)
  gate(s, wait = 0) { const t = s.P[this.you][4] && wait > 0 ? `기지 정비까지 ${Math.ceil(wait)}초, 누르면 취소` : ''; if (t !== this.gt) { this.gt = t; $('gate').hidden = !t; $('gate').textContent = tx(t); } }
  event(e) {
    if (e.e === 'loot') return this.loot(e);
    if (e.e === 'lvup' && !$('build').hidden) { sfx('level'); return this.event({ e: 'msg', k: 'good', m: `Lv.${e.n}! ${this.ups(e).join(', ')}` }); }
    if (e.e === 'lvup') return this.pop('up', `<b>Lv.${e.n}</b><p>${this.ups(e).map((t) => `<span style="--c:#ffe08a">${t}</span>`).join('')}</p>`, 'level');
    if (e.e === 'msg') {
      const text = tx(e.m);
      if (!$('build').hidden) { const b = $('bmsg'); b.textContent = text; b.className = `${e.k} on`; clearTimeout(this.mt); this.mt = setTimeout(() => { b.className = ''; }, 2400); return; }
      if (e.k === 'info') return;                                       // 알아두면 좋은 정도의 말은 싸우는 화면에 띄우지 않는다
      const li = document.createElement('li'); li.className = e.k; li.textContent = text; $('feed').append(li); while ($('feed').children.length > 2) $('feed').firstChild.remove(); setTimeout(() => li.remove(), 3500);
      if (e.k === 'big' || e.k === 'warn') { const b = $('banner'); b.textContent = text; b.className = 'on'; clearTimeout(this.bt); this.bt = setTimeout(() => { b.className = ''; }, 2600); if (e.k === 'warn') sfx('horn'); }
    } else if (e.e === 'feed') sfx(e.up ? 'forge' : 'gear'); else if (e.e === 'trait') sfx(e.form ? 'level' : 'forge'); else if (e.e === 'get') sfx(e.k === 'coin' ? 'gold' : 'gear'); else if (e.e === 'deny') sfx('deny');
  }
  // 레벨업으로 좋아진 것
  ups(e) { const L = [`칸 +${e.b}`, `피해 +${Math.round(RULES.lvlDmg * 100)}%`, `체력 +${Math.round(RULES.lvlHull * 100)}%`]; if (e.dome > 0) L.push(`방어막 +${e.dome}`); if (e.slot) L.push(`스킬 ${e.slot}번 칸 열림`); return L; }
  // 상자와 뽑기 결과
  row(L) { return L.map((q) => (q.t === 'part' ? `<span style="--c:${lvColor(q.k, q.lv)}"><img src="${this.img(q.k, q.lv, q.mx || '')}" alt="">${partName(q.k, q.lv, q.mx || '')}${q.n > 1 ? ` ×${q.n}` : ''}${isGun(q.k) ? traits(mixOf(q.k, q.lv, q.mx || '')) : ''}</span>` : q.t === 'item' ? `<span style="--c:#7fd0c0"><img src="${this.th[`i_${q.k}`]}" alt="">${ITEMS[q.k].name}${q.n > 1 ? ` ×${q.n}` : ''}</span>` : `<span style="--c:#ffd860"><img src="${this.th.coin}" alt="">돈 ${q.n}</span>`)).join(''); }
  loot(e) { this.pop((BOXES[e.box] ?? DRAWS[e.box]).hi ? 'hi' : '', `<p>${this.row(e.L)}</p>`, 'forge'); }
  pop(cls, html, snd) { const d = document.createElement('div'); d.className = cls; d.innerHTML = tx(html); $('loot').prepend(d); while ($('loot').children.length > 2) $('loot').lastChild.remove(); setTimeout(() => d.remove(), 3600); sfx(snd); }
  // 보관함: 무기, 유틸, 벽 순서. 같은 종류는 레벨 높은 것부터
  inv() { return Object.entries(this.me.inv).map(([h, n]) => ({ ...parseKey(h), n })).sort((a, b) => ORD[PARTS[a.k].type] - ORD[PARTS[b.k].type] || b.lv - a.lv || PART_KEYS.indexOf(a.k) - PART_KEYS.indexOf(b.k)); }
  ref(q) { return `data-k="${q.k}" data-lv="${q.lv}" data-mx="${q.mx || ''}" data-xp="${q.xp || 0}"`; }
}
