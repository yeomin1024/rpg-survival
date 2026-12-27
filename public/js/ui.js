// VERSION: v2.1.0 — 2026-12-27 — 무쌍 게이지, 연속 타격·격파 표시
// HUD와 창(가방·병사), 입구 정보 카드. 상태는 서버가 준 me 만 믿고 다시 그린다.
import {
  CLASSES, ITEMS, TIERS, TIER_COLORS, THEMES, UNITS, UNIT_KEYS, OPTIONS, PLAYER_COLORS, WEAPON_ATK, ARMOR_DEF, ARMOR_HP, RULES,
  gearName, gearScore, dismantle, enhCost, enhChance, fuseCost, plusMul, weaponPower, unitPower, armyPower, josa, MUSOU,
} from '../shared/data.js';
import { icon, gearIcon, heroSprite, unitSprite, url } from './sprites.js';
import { sfx } from './audio.js';

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const img = (k) => `<img alt="" src="${url(icon(k))}">`;
const gimg = (g) => `<img alt="" src="${url(gearIcon(g.s, g.c, g.t))}">`;
export const heroImg = (cls, pid = 0, t = 1) => url(heroSprite(cls, pid, t, Math.PI / 2, 0));
const uimg = (u, pid) => `<img alt="" src="${url(unitSprite(u.k, pid, u.t, Math.PI / 2, 0))}">`;
const nameOf = (k) => (k === 'gold' ? '골드' : ITEMS[k].name);

export class UI {
  constructor(send) { this.send = send; this.me = null; this.tab = null; this.sel = null; this.snap = null; this.placing = null; this.usel = null; this.wire(); }
  cmd(m) { this.send({ ...m, t: 'cmd' }); }

  wire() {
    document.querySelectorAll('[data-i]').forEach((e) => { e.src = url(icon(e.dataset.i)); });
    $('panel').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      const { act, id, k, n } = b.dataset;
      sfx('ui');
      const A = {
        close: () => this.close(), tab: () => this.open(k), sel: () => { this.sel = +id; this.draw(); },
        equip: () => this.cmd({ c: 'equip', id: +id }), enh: () => this.cmd({ c: 'enh', id: +id }), dis: () => this.cmd({ c: 'dis', id: +id }), fuse: () => this.cmd({ c: 'fuse', a: +id, b: +n }),
        pot: () => this.cmd({ c: 'pot', k }), recall: () => { this.cmd({ c: 'recall' }); this.close(); }, army: () => this.open('army'),
        usel: () => { this.usel = +id; this.draw(); }, recruit: () => this.cmd({ c: 'recruit', k, tier: +n }), tfuse: () => this.cmd({ c: 'tfuse', tier: +n }), merge: () => this.cmd({ c: 'merge', id: +id }),
        guard: () => this.cmd({ c: 'guard', id: +id }), follow: () => this.cmd({ c: 'follow', id: +id }), place: () => { this.close(); this.setPlace(+id); },
      };
      A[act]?.();
    });
    $('bbar').addEventListener('click', (e) => { const b = e.target.closest('[data-b]'); if (b) this.setPlace(b.dataset.b === 'x' ? null : +b.dataset.b); });
    $('quick').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-q]'); if (b) { e.preventDefault(); this.quick(b.dataset.q); } });
  }
  quick(q) { if (+q < 3) this.cmd({ c: 'skill', i: +q }); else if (q === 'musou') this.cmd({ c: 'musou' }); else if (q === 'recall') this.cmd({ c: 'recall' }); else this.cmd({ c: 'pot', k: q }); }

  start(names, you) {
    this.names = names; this.you = you; this.me = null; this.sel = null; this.usel = null; this.close(); this.setPlace(null); this.gate(null); $('feed').textContent = ''; $('quick').textContent = '';
  }

  // ---------- 매 스냅샷 ----------
  update(s) {
    this.snap = s;
    if (s.S) { this.score = s.S; this.drawScore(); }
    if (s.me) { this.me = s.me; if (!$('quick').children.length) this.drawQuick(); $('gold').textContent = `골드 ${s.me.gold.toLocaleString()}`; $('pow').innerHTML = `전투력 <b>${s.me.pw.toLocaleString()}</b>`; $('split').textContent = `무기 ${s.me.wp} + 병사 ${s.me.pw - s.me.wp}`; const tk = Object.entries(s.me.items).reduce((a, [k, n]) => a + (ITEMS[k].ticket ? n : 0), 0); $('tkn').textContent = tk || ''; if (this.tab) this.draw(); if (this.placing) this.drawPlace(); }
    const me = this.me;
    if (!me) return;
    const set = (c, v, m, t) => { const e = document.querySelector(`#status .${c}`); e.firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, v / m))})`; if (t) e.lastChild.textContent = `${v} / ${m}`; };
    set('hp', s.my.hp, me.st.hp, 1); set('mp', s.my.mp, me.st.mp, 1);
    $('who').textContent = CLASSES[me.cls].name;
    const w = $('clock'), n = s.safe || Math.floor(s.now);
    w.className = s.ph === 'fight' ? 'fight' : ''; w.firstChild.textContent = s.safe ? '보호 시간' : `생존 ${this.score?.filter((q) => q.st !== 'out').length ?? 4}명`; w.lastChild.textContent = `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
    for (const b of $('quick').children) {
      if (b.dataset.q === 'musou') { b.querySelector('s').style.height = `${100 - s.my.mu}%`; b.querySelector('u').textContent = s.my.mu < 100 ? `${s.my.mu}` : ''; b.classList.toggle('ready', s.my.mu >= 100); continue; }
      const q = b.dataset.q, sk = +q < 3 ? CLASSES[me.cls].skills[q] : null, cd = sk ? s.my.cd[q] : q === 'recall' ? 0 : s.my.pot, max = sk ? sk.cd : 4;
      b.querySelector('s').style.height = `${Math.min(100, (cd / max) * 100)}%`; b.querySelector('u').textContent = cd > 0 ? Math.ceil(cd) : '';
      b.classList.toggle('off', sk ? (me.w?.t || 0) < sk.t || s.my.mp < sk.mp : !me.items[q]);
      if (!sk) b.querySelector('em').textContent = me.items[q] || 0;
    }
    const H = $('hits'), hot = s.my.hits > 4 || s.my.ko > 4; H.hidden = !hot;
    if (hot) { const key = `${s.my.hits}/${s.my.ko}`; if (key !== this.hk) { this.hk = key; H.innerHTML = `${s.my.hits > 4 ? `<b>${s.my.hits}</b> HIT` : ''}<span>${s.my.ko} 연속 격파</span>`; H.style.setProperty('--h', Math.min(1.5, 1 + s.my.hits / 300)); } }
    const d = $('dead');
    d.hidden = s.my.st !== 'dead'; if (!d.hidden) d.textContent = `쓰러졌습니다. ${s.my.rs}초 뒤 기지에서 부활`;
  }
  drawScore() {
    const out = this.score[this.you]?.st === 'out';
    $('score').innerHTML = this.score.map((p) => `<li class="${p.st === 'out' ? 'out' : ''}" style="--c:${PLAYER_COLORS[p.id]}"><span>${esc(p.name)}${p.id === this.you ? ' (나)' : p.bot ? ' AI' : ''} <small>${p.pw}</small></span>${out && p.st !== 'out' ? `<button data-w="${p.id}">관전</button>` : `<b>${p.st === 'out' ? '탈락' : p.c !== null ? `기지 ${p.c}%` : '기지 없음'}</b>`}</li>`).join('');
    for (const b of $('score').querySelectorAll('[data-w]')) b.onpointerdown = () => this.cmd({ c: 'watch', id: +b.dataset.w });
  }
  drawQuick() {
    const me = this.me, f = $('face').getContext('2d'); f.clearRect(0, 0, 22, 22); f.drawImage(heroSprite(me.cls, me.id, me.a?.t || 1, Math.PI / 2, 0), -2, -4);
    $('quick').innerHTML = [...CLASSES[me.cls].skills.map((s, i) => [i, `${me.cls}${i}`, i + 1, `${s.name} (${TIERS[s.t]} 무기부터, MP ${s.mp}): ${s.desc}`]), ['musou', 'musou', 'R', `무쌍난무 ${MUSOU[me.cls]}: 적을 때려 게이지를 채우면 3초간 무적으로 휩쓴다`], ['hp', 'hp', 'Q', 'HP 물약'], ['mp', 'mp', 'E', 'MP 물약'], ['recall', 'recall', 'T', '귀환석: 기지로 이동']]
      .map(([q, ic, key, t]) => `<button class="slot" data-q="${q}" title="${t}" aria-label="${t}">${img(ic)}<s></s><u></u><kbd>${key}</kbd><em></em></button>`).join('');
  }

  feed(text, c = '', big = false) {
    const f = $('feed'), li = document.createElement('li'); li.textContent = text; li.className = c; f.append(li);
    while (f.children.length > 6) f.firstChild.remove();
    setTimeout(() => li.remove(), 6000);
    if (big) { const b = $('banner'); b.textContent = text; b.className = c; void b.offsetWidth; b.classList.add('on'); }
  }
  event(e) {
    if (e.e === 'msg') this.feed(e.text, e.c, /보호 시간 종료|연속 격파|무쌍난무|함락|탈락|생존자|기지 완성|게임 오버|침입/.test(e.text));
    else if (e.e === 'get') { if (!e.gold) this.feed(`+ ${e.gold ? `${e.gold} 골드` : e.g ? `[${TIERS[e.g.t]}] ${gearName(e.g)}` : `${nameOf(e.k)} ${e.n}`}`, e.g && e.g.t > 2 ? 'warn' : ''); sfx(e.gold ? 'gold' : e.g ? 'gear' : 'item'); }
    else if (e.e === 'forge') { this.feed(e.text, e.ok ? 'good' : 'bad'); sfx(e.ok ? 'forge' : 'fail'); }
  }

  // ---------- 입구 정보 카드 ----------
  gate(g) {
    const el = $('gate'), me = this.me;
    el.hidden = !g || !me || this.placing !== null || !!this.tab; if (el.hidden) { this.gkey = ''; return; }
    const key = JSON.stringify([g, me.force, this.snap.pvp]); if (key === this.gkey) return; this.gkey = key;
    const base = g.k === 'base', mine = g.own === this.you, who = g.in.map((i) => esc(this.score?.[i]?.name ?? '')).join(', '), ratio = g.need ? me.force / g.need : 9;
    const [cls, word] = ratio >= 1.3 ? ['good', '여유'] : ratio >= 0.9 ? ['good', '적정'] : ratio >= 0.6 ? ['warn', '어려움'] : ['bad', '매우 위험'];
    const lock = base && !mine && !this.snap.pvp;
    el.innerHTML = `<b style="color:${base ? PLAYER_COLORS[g.own] : TIER_COLORS[g.grade]}">${base ? (mine ? '내 기지' : `${esc(this.score?.[g.own]?.name ?? '')}의 기지`) : `${TIERS[g.grade]} 던전 · ${THEMES[g.theme].name}`}</b>
      <dl>${base ? `<dt>코어</dt><dd>${g.core}%</dd><dt>배치 병사</dt><dd>${g.guards}명</dd><dt>방어 전투력</dt><dd>${g.need}</dd>` : `<dt>권장 전투력</dt><dd>${g.need}</dd><dt>남은 적 / 상자</dt><dd>${g.mobs} / ${g.crates}</dd><dt>우두머리 보상</dt><dd>${g.done ? '획득 완료' : `${TIERS[g.grade]} 무기 + 병사 선택권`}</dd>`}
      ${mine ? '' : `<dt>내 부대 전투력</dt><dd class="${cls}">${me.force} (${word})</dd>`}${who ? `<dt>안에 있는 유저</dt><dd>${who}</dd>` : ''}</dl>
      <button class="big" data-g="${g.id}" ${lock ? 'disabled' : ''}>${lock ? '보호 시간이 끝나면 입장 가능' : '들어가기 (F)'}</button>`;
    el.querySelector('button').onclick = () => this.cmd({ c: 'enter', id: g.id });
  }

  // ---------- 병사 배치 모드(내 기지 안에서만) ----------
  setPlace(id) {
    if (id === undefined) id = (this.me?.army.find((u) => !u.g) || this.me?.army[0])?.id ?? null;
    this.placing = id; $('bbar').hidden = id === null; if (id !== null) this.drawPlace();
  }
  drawPlace() {
    const me = this.me, u = me.army.find((q) => q.id === this.placing);
    if (!u || !me.base) return this.setPlace(null);
    $('bbar').innerHTML = `<p>${TIERS[u.t]} ${josa(UNITS[u.k].name, '이', '가')} 지킬 자리를 고르고 클릭(터치)하세요 · 배치 ${me.army.filter((q) => q.g).length}/${RULES.maxGuard}</p>${me.army.map((q) => `<button class="slot ${q === u ? 'sel' : ''}" data-b="${q.id}" aria-label="${UNITS[q.k].name}">${uimg(q, me.id)}<em>${q.g ? '배치' : ''}</em></button>`).join('')}<button data-b="x">끝내기</button>`;
  }

  // ---------- 창 ----------
  open(tab) { if (!this.me || this.snap?.my.st === 'out') return; this.setPlace(null); this.tab = tab; $('panel').hidden = false; this.draw(); $('panel').querySelector('.body').scrollTop = 0; }
  toggle(tab) { if (this.tab === tab) this.close(); else this.open(tab); }
  close() { this.tab = null; $('panel').hidden = true; }

  draw() {
    const P = $('panel'), tabs = [['bag', '가방'], ['army', `병사 ${this.me.army.length}`]];
    P.querySelector('nav').innerHTML = tabs.map(([k, n]) => `<button data-act="tab" data-k="${k}" aria-selected="${k === this.tab}">${n}</button>`).join('');
    P.querySelector('.body').innerHTML = this[`v_${this.tab}`]();
  }
  cost(need) { const me = this.me; return Object.entries(need).map(([k, n]) => { const h = k === 'gold' ? me.gold : me.items[k] || 0; return `<span class="${h < n ? 'lack' : ''}">${nameOf(k)} ${h}/${n}</span>`; }).join(' · '); }
  can(need) { return Object.entries(need).every(([k, n]) => (k === 'gold' ? this.me.gold : this.me.items[k] || 0) >= n); }
  desc(g) {
    const m = plusMul(g.p);
    return [g.s === 'w' ? `전투력 ${weaponPower(g)} · 공격력 +${Math.round(WEAPON_ATK[g.t] * m * CLASSES[g.c].wm)}` : `방어력 +${Math.round(ARMOR_DEF[g.t] * m)}, 최대 HP +${Math.round(ARMOR_HP[g.t] * m)}`, ...g.o.map(([k, v]) => `${OPTIONS[k][0]} +${v}${OPTIONS[k][1]}`)].join('<br>');
  }

  v_bag() {
    const me = this.me, all = [me.w, me.a, ...me.gear].filter(Boolean), s = all.find((g) => g.id === this.sel) || all[0], st = me.st;
    const eq = (g, n) => (g ? `<button class="it eq" data-act="sel" data-id="${g.id}" style="--c:${TIER_COLORS[g.t]}" aria-pressed="${g === s}">${gimg(g)}<span>${n}<br><b style="color:${TIER_COLORS[g.t]}">${gearName(g)}</b></span></button>` : `<div class="note">${n} 없음</div>`);
    let card = '';
    if (s) {
      const worn = s === me.w || s === me.a, cur = s.s === 'w' ? me.w : me.a, d = Math.round(gearScore(s) - (cur ? gearScore(cur) : 0)), ec = enhCost(s.p);
      const mate = me.gear.filter((g) => g !== s && g.s === s.s && g.t === s.t).sort((a, b) => gearScore(a) - gearScore(b))[0], wrong = s.s === 'w' && s.c !== me.cls;
      card = `<div class="card"><b style="color:${TIER_COLORS[s.t]}">[${TIERS[s.t]}] ${gearName(s)}</b><br>${s.s === 'w' ? `${CLASSES[s.c].name} 무기` : '공용 방어구'}${worn ? ' · 착용 중' : wrong ? ' · 내 직업은 착용 불가' : ` · 현재 장비 대비 ${d >= 0 ? '+' : ''}${d}`}<br>${this.desc(s)}
        ${worn || wrong ? '' : `<button class="big" data-act="equip" data-id="${s.id}">장착</button>`}
        ${s.p < RULES.maxPlus ? `<button data-act="enh" data-id="${s.id}" ${this.can(ec) ? '' : 'disabled'}>강화 +${s.p + 1} (성공 ${Math.round(enhChance(s.p) * 100)}%)<br>${this.cost(ec)}</button>` : ''}
        ${s.t < 5 ? (mate ? `<button data-act="fuse" data-id="${s.id}" data-n="${mate.id}" ${me.gold >= fuseCost(s.t) ? '' : 'disabled'}>${gearName(mate)}와 합성 → ${TIERS[s.t + 1]}<br>${this.cost({ gold: fuseCost(s.t) })}</button>` : `<p class="note">합성: ${TIERS[s.t]} ${s.s === 'w' ? '무기' : '방어구'}가 하나 더 있으면 ${TIERS[s.t + 1]} 등급이 됩니다</p>`) : ''}
        ${worn ? '' : `<button data-act="dis" data-id="${s.id}">분해 → ${Object.entries(dismantle(s)).map(([k, n]) => `${nameOf(k)} ${n}`).join(', ')}</button>`}</div>`;
    }
    const use = { hp: 'pot', mp: 'pot', recall: 'recall' };
    return `<div class="cols"><div>${eq(me.w, '무기')}${eq(me.a, '방어구')}<h3>장비 ${me.gear.length}/${RULES.maxGear}</h3><div class="grid">${me.gear.map((g) => `<button class="it ${g.s === 'w' && g.c !== me.cls ? 'no' : ''}" data-act="sel" data-id="${g.id}" title="${gearName(g)}" style="--c:${TIER_COLORS[g.t]}" aria-pressed="${g === s}">${gimg(g)}${g.p ? `<em>+${g.p}</em>` : ''}${(g.s === 'a' || g.c === me.cls) && gearScore(g) > gearScore((g.s === 'w' ? me.w : me.a) || { s: g.s, t: 0, p: 0, o: [] }) ? '<small>UP</small>' : ''}</button>`).join('') || '<span class="note" style="grid-column:1/-1">던전 상자와 몬스터에게서 장비를 얻으세요</span>'}</div>
      <h3>소지품</h3><div class="grid">${Object.entries(me.items).map(([k, n]) => `<button class="it" ${use[k] ? `data-act="${use[k]}" data-k="${k}"` : ITEMS[k].ticket ? 'data-act="army"' : 'data-act="none"'} title="${ITEMS[k].name}: ${ITEMS[k].desc}">${img(k)}<em>${n}</em></button>`).join('')}</div></div>
      <div>${card}<div class="stats"><span>공격 ${st.atk}</span><span>방어 ${st.def}</span><span>이동 ${st.spd}</span><span>치명 ${st.crit}%</span><span>흡혈 ${st.ls}%</span><span>처치 ${me.kills}</span></div></div></div>`;
  }
  v_army() {
    const me = this.me, sq = me.army.filter((u) => !u.g), gd = me.army.filter((u) => u.g), s = me.army.find((u) => u.id === this.usel) || me.army[0], inBase = this.snap.z.own === this.you;
    const row = (L) => L.map((u) => `<button class="it" data-act="usel" data-id="${u.id}" title="${TIERS[u.t]} ${UNITS[u.k].name}" style="--c:${TIER_COLORS[u.t]}" aria-pressed="${u === s}">${uimg(u, me.id)}${u.hurt ? '<small class="bad">부상</small>' : ''}</button>`).join('');
    const tk = [5, 4, 3, 2, 1].filter((t) => me.items[`tk${t}`]);
    let card = '<p class="note">병사 선택권을 쓰면 원하는 병사를 고를 수 있습니다</p>';
    if (s) {
      const mate = me.army.find((u) => u !== s && u.k === s.k && u.t === s.t), c = { gold: fuseCost(s.t) };
      card = `<div class="card"><b style="color:${TIER_COLORS[s.t]}">[${TIERS[s.t]}] ${UNITS[s.k].name}</b><br>${UNITS[s.k].desc}<br>전투력 ${unitPower(s)} · HP ${s.mhp} · ${s.k === 'heal' ? '치유' : '공격'} ${s.atk}<br>${s.hurt ? '부상 — 잠시 뒤 복귀' : s.g ? '기지를 지키는 중' : '나와 함께 이동 중'}
        ${s.g ? `<button data-act="follow" data-id="${s.id}" ${sq.length < RULES.maxSquad ? '' : 'disabled'}>부대로 데려가기</button>` : `<button data-act="guard" data-id="${s.id}" ${me.base && gd.length < RULES.maxGuard ? '' : 'disabled'}>기지에 배치 (자동 자리)</button>`}
        ${me.base ? `<button data-act="place" data-id="${s.id}" ${inBase && (s.g || gd.length < RULES.maxGuard) ? '' : 'disabled'}>${inBase ? '자리 직접 지정' : '자리 지정은 내 기지 안에서'}</button>` : ''}
        ${s.t < 5 ? (mate ? `<button data-act="merge" data-id="${s.id}" ${this.can(c) ? '' : 'disabled'}>같은 병사와 승급 → ${TIERS[s.t + 1]}<br>${this.cost(c)}</button>` : `<p class="note">승급: ${TIERS[s.t]} ${josa(UNITS[s.k].name, '이', '가')} 한 명 더 필요합니다</p>`) : ''}</div>`;
    }
    return `<div class="cols"><div>${tk.map((t) => `<div class="tk" style="--c:${TIER_COLORS[t]}"><b>${img(`tk${t}`)}${TIERS[t]} 병사 선택권 ${me.items[`tk${t}`]}장</b><div>${UNIT_KEYS.map((k) => `<button data-act="recruit" data-k="${k}" data-n="${t}" title="${UNITS[k].desc}">${uimg({ k, t }, me.id)}${UNITS[k].name}</button>`).join('')}</div>${t < 5 && me.items[`tk${t}`] > 1 ? `<button data-act="tfuse" data-n="${t}" ${me.gold >= fuseCost(t) ? '' : 'disabled'}>2장 합성 → ${TIERS[t + 1]} 선택권 (골드 ${fuseCost(t)})</button>` : ''}</div>`).join('')}
      <h3>내 부대 ${sq.length}/${RULES.maxSquad} · 전투력 ${armyPower(sq)}</h3><div class="grid">${row(sq) || '<span class="note" style="grid-column:1/-1">동행하는 병사가 없습니다</span>'}</div>
      <h3>기지 배치 ${gd.length}/${RULES.maxGuard} · 전투력 ${armyPower(gd)}</h3><div class="grid">${row(gd) || '<span class="note" style="grid-column:1/-1">침입자를 막을 병사를 기지에 배치하세요</span>'}</div></div><div>${card}</div></div>`;
  }
}
