// VERSION: v3.0.0 — 2026-12-27 — HUD, 보급 카드, 조립 화면 (전면 재작성)
import { PARTS, PART_KEYS, RELICS, CLASSES, RULES, LV_COLORS, PLAYER_COLORS, GRADES, THEMES, need, lvMul, fmtTime } from '../shared/data.js';
import { sfx } from './audio.js';

export const $ = (i) => document.getElementById(i);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const RI = { dmg: 'M8 40 24 8l16 32z', rate: 'M8 12h20l-8 12h20L16 44l6-14H8z', area: 'M24 6a18 18 0 1 0 .1 0zM24 16a8 8 0 1 1-.1 0z', range: 'M6 20h24v-8l14 12-14 12v-8H6z', hull: 'M8 8h32v32H8zM16 16v16h16V16z', armor: 'M24 5 42 12v14L24 44 6 26V12z', crit: 'M21 4h6v12h-6zM21 32h6v12h-6zM4 21h12v6H4zM32 21h12v6H32z', power: 'M24 6a18 18 0 0 1 18 18H24zM24 42A18 18 0 0 1 6 24h18z', ram: 'M6 8 44 24 6 40l8-16z', scrap: 'M18 4h12v8h8v24h-8v8H18v-8h-8V12h8z', mend: 'M18 6h12v12h12v12H30v12H18V30H6V18h12z', luck: 'M24 4l6 14 15 1-12 10 4 15-13-8-13 8 4-15L3 19l15-1z' };
const relicSvg = (k) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${RI[k]}" fill="#54283a" fill-rule="evenodd" transform="translate(9 9) scale(.62)"/></svg>`;
export const BUY = PART_KEYS.filter((k) => PARTS[k].cost);

export class UI {
  constructor(cmd) {
    this.cmd = cmd; this.th = {}; this.feedN = 0;
    $('cards').onclick = (e) => { const b = e.target.closest('button'); if (!b || performance.now() - this.cardAt < 350) return; if (b.dataset.re) this.cmd({ c: 'reroll' }); else this.pick(+b.dataset.i); };
  }
  reset() { this.me = null; this.cardKey = ''; $('feed').innerHTML = ''; $('cards').hidden = true; $('banner').className = ''; this.hk = ''; }
  pick(i) { if (!this.me?.cards?.[i] || performance.now() - this.cardAt < 350) return; sfx('item'); this.cmd({ c: 'pick', i }); }
  partText(k, lv) {
    const d = PARTS[k], n = d.type === 'weapon' && d.dmg ? `피해 ${Math.round(d.dmg * lvMul(lv))}, 초당 ${(1 / d.cd).toFixed(1)}회. ` : '';
    return `${d.d}. ${n}무게 ${d.m}${d.evo ? `. 3등급부터 ${PARTS[d.evo].name} 옆에 두면 ${d.evoName}(으)로 각성` : ''}`.replace(/(.)\(으\)로/, (m, c) => { const j = (c.charCodeAt(0) - 0xac00) % 28; return c + (j && j !== 8 ? '으로' : '로'); });
  }
  full(me, names) { this.me = me; if (names) this.names = names; this.cards(); }
  cards() {
    const c = this.me.state === 'alive' && this.me.cards, box = $('cards'), key = c ? JSON.stringify(c) + this.me.picks : ''; if (key === this.cardKey) return; const fresh = !this.cardKey; this.cardKey = key; box.hidden = !c; if (!c) return;
    this.cardAt = fresh ? performance.now() : 0; box.className = this.solo ? '' : 'live'; if (fresh) sfx('level');
    const own = new Map(); for (const p of this.me.parts) own.set(`${p[3]}:${p[4]}`, 1);
    box.innerHTML = `<h2>${this.me.rare ? '고급 보급품을 고르세요' : '보급품을 고르세요'}${this.me.picks ? ` (${this.me.picks}번 더)` : ''}</h2><div>${c.map((q, i) => { const r = q.t === 'relic', d = r ? RELICS[q.k] : PARTS[q.k], n = r ? this.me.relics[q.k] || 0 : 0, fuse = !r && ['weapon', 'util'].includes(d.type) && own.has(`${q.k}:${q.lv}`) && q.lv < RULES.maxLv;
      return `<button class="card" data-i="${i}" style="--c:${r ? '#e08a5a' : LV_COLORS[q.lv - 1]}">${r ? relicSvg(q.k) : `<img src="${this.th[q.k]}" alt="">`}<b>${d.name}${q.n > 1 ? ` ×${q.n}` : ''}</b><em>${r ? `강화${n ? `, 현재 ${n}개` : ''}` : fuse ? `합성: ${q.lv + 1}등급이 됩니다` : q.lv > 1 ? `${q.lv}등급 ${{ weapon: '무기', util: '유틸' }[d.type]}` : { weapon: '무기', util: '유틸', wheel: '바퀴', block: '블록' }[d.type]}</em><small>${r ? d.d : this.partText(q.k, q.lv)}</small></button>`; }).join('')}</div>${this.solo ? `<button class="re" data-re="1">다시 뽑기 (고철 ${RULES.rerollCost})</button>` : ''}`;
  }
  update(s) {
    const m = s.my, me = this.me; if (!me) return; const set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; }, bar = (q, v, t) => { const b = document.querySelector(q); b.firstElementChild.style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; b.lastElementChild.textContent = t; };
    bar('#xp', m.xp, `다음 보급 ${Math.floor(m.xp * need(me.n))} / ${need(me.n)}`); bar('.bar.hp', m.cr / m.cm, `코어 ${Math.max(0, m.cr)} / ${m.cm}`); document.querySelector('.bar.sh').hidden = !m.sm; if (m.sm) bar('.bar.sh', m.sh / m.sm, `보호막 ${m.sh}`);
    set('who', `${this.names[this.you]?.name || ''} (${CLASSES[me.cls].name})`); const pw = `전투력 <b>${me.power}</b>, 고철 ${m.scrap}`; if (this.pw !== pw) $('pow').innerHTML = this.pw = pw;
    const st = me.st; set('load', st.over > 0 ? '무게 초과! 바퀴를 늘리세요' : `무게 ${st.mass} / ${st.load}, 최고 속도 ${st.top}`); $('load').className = st.over > 0 ? 'warn' : '';
    document.querySelector('#clock b').textContent = fmtTime(s.time); document.querySelector('#clock span').textContent = s.king ? `폐허의 왕 체력 ${Math.ceil(s.king[2] * 100)}%` : !s.pvp ? `보호 시간 ${fmtTime(RULES.safe - s.time)}` : `폐허의 왕까지 ${fmtTime(RULES.kingAt - s.time)}`;
    const sk = s.P.map((p) => [p[4], p[6], p[7] > 0].join()).join('|'); if (sk !== this.sk) { this.sk = sk; $('score').innerHTML = [...s.P].sort((a, b) => b[4] - a[4] || b[6] - a[6]).map((p) => `<li class="${p[4] ? '' : 'dead'}" style="--c:${PLAYER_COLORS[p[0]]}"><i></i><span>${esc(this.names[p[0]]?.name || '')}${p[0] === this.you ? ' (나)' : ''}</span><b>${p[7] && p[4] ? '던전 ' : ''}${p[6]}</b></li>`).join(''); }
    const inv = Object.values(me.inv).reduce((a, b) => a + b, 0), sup = document.querySelector('#qbuild sup'); sup.hidden = !inv; sup.textContent = inv;
    $('qult').firstElementChild.style.transform = `scaleY(${1 - m.ult / 100})`; $('qult').classList.toggle('on', m.ult >= 100); $('qboost').firstElementChild.style.transform = `scaleY(${Math.min(1, m.bc / 5)})`;
    const hot = m.hits > 9 || m.ko > 9; $('hits').hidden = !hot; if (hot) { const h = `${m.hits > 9 ? `<b>${m.hits}</b> 연타` : ''}<span>${m.ko}마리 연속 격파</span>`; if (h !== this.hk) $('hits').innerHTML = this.hk = h; }
  }
  gate(s, G) {
    const p = s.P[this.you], z = p[7]; let t = ''; if (p[4]) { if (z) { const g = G.find((q) => q.id === z); if (g && Math.hypot(p[1] - g.cx, p[2] + RULES.arenaR - 5) < 6) t = '밖으로 나가기'; } else { const g = G.find((q) => !q.c && Math.hypot(q.x - p[1], q.z - p[2]) < 6); if (g) t = `${GRADES[g.g].name} ${THEMES[g.th].name} 들어가기: 몬스터 ${g.n}, 보상 고급 부품${g.g > 1 ? ' 2개' : ''}${g.who.length ? `, 안에 ${g.who.map((i) => this.names[i]?.name).join(', ')}` : ''}`; } }
    if (t !== this.gt) { this.gt = t; $('gate').hidden = !t; $('gate').textContent = t && !matchMedia('(pointer:coarse)').matches ? `F  ${t}` : t; }
  }
  event(e) {
    if (e.e === 'msg') {
      if (!$('build').hidden) { $('binfo').textContent = e.m; return; }
      const li = document.createElement('li'); li.className = e.k; li.textContent = e.m; $('feed').append(li); while ($('feed').children.length > 5) $('feed').firstChild.remove(); setTimeout(() => li.remove(), 5000);
      if (e.k === 'big' || e.k === 'warn') { const b = $('banner'); b.textContent = e.m; b.className = 'on'; clearTimeout(this.bt); this.bt = setTimeout(() => { b.className = ''; }, 2600); if (e.k === 'warn') sfx('horn'); }
    } else if (e.e === 'get') sfx(e.k === 'scrap' ? 'gold' : 'gear'); else if (e.e === 'deny') sfx('deny');
  }
  // ── 조립 화면
  build(B) {
    const me = this.me, st = me.st; if (!me) return;
    $('bstat').innerHTML = `<h2>이동 기지 조립</h2><p>전투력<b>${me.power}</b></p><p>무게<b>${st.mass} / ${st.load}</b></p><p>최고 속도<b>${st.top}</b></p><p>무기 피해<b>×${st.dmg}</b></p><p>발사 속도<b>×${st.rate}</b></p><p>사거리<b>×${st.range}</b></p><p>고철<b>${B.scrap}</b></p>${st.over > 0 ? '<p class="w">바퀴가 버티는 무게를 넘어 느려집니다. 바퀴를 더 달아 주세요.</p>' : ''}${Math.abs(st.pull) > 0.05 ? `<p class="w">${st.pull > 0 ? '왼쪽' : '오른쪽'}으로 쏠립니다. 양쪽 바퀴 수와 무게를 맞추세요.</p>` : ''}`;
    $('btools').innerHTML = `<button data-b="close" class="big">완료</button><button data-b="remove" aria-pressed="${B.tool === 'remove'}">부품 떼기</button><button data-b="mountAll">모두 자동 장착</button><button data-b="rebuild">기본 차체 복구</button><button data-b="auto" aria-pressed="${me.auto}">자동 장착 ${me.auto ? '켬' : '끔'}</button>`;
    const L = Object.entries(me.inv).map(([h, n]) => { const [k, lv] = h.split(':'); return { k, lv: +lv, n }; }).sort((a, b) => b.lv - a.lv || PART_KEYS.indexOf(a.k) - PART_KEYS.indexOf(b.k)); for (const k of BUY) if (!me.inv[`${k}:1`]) L.push({ k, lv: 1, n: 0, cost: PARTS[k].cost });
    if (!B.sel || !L.some((q) => q.k === B.sel.k && q.lv === B.sel.lv)) B.sel = L[0]; const s = B.sel, sc = $('bparts').scrollLeft;
    $('binfo').textContent = B.tool === 'remove' ? '떼어낼 부품을 누르세요. 뗀 부품은 보관함으로 갑니다.' : `${PARTS[s.k].name}${s.lv > 1 ? ` ${s.lv}등급` : ''}: ${this.partText(s.k, s.lv)}`;
    $('bparts').innerHTML = L.map((q) => `<button class="pt${q.cost && B.scrap < q.cost ? ' no' : ''}" data-k="${q.k}" data-lv="${q.lv}" aria-pressed="${q.k === s.k && q.lv === s.lv && B.tool !== 'remove'}" style="--c:${LV_COLORS[q.lv - 1]}"><img src="${this.th[q.k]}" alt="">${PARTS[q.k].name}<sup>${q.cost ? `고철 ${q.cost}` : q.n}</sup></button>`).join(''); $('bparts').scrollLeft = sc;
  }
}
