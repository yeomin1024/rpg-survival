// VERSION: v5.0.0 — 2026-12-28 — 끝나지 않는 무한 모드(respawn), 어디서나 정비, 생존 시간 기준 난이도
// 게임 규칙 엔진. 화면·통신을 모르며 서버와 브라우저(혼자 하기)가 같은 코드를 돌린다. 모든 난수는 시드에서 나온다.
import { TICK, RULES, PARTS, WEAPONS, UTILS, PART_KEYS, RELICS, upgradeAt, ITEMS, ITEM_KEYS, BOXES, OBJS, BUNDLE, SAFE, LOUNGE, partCost, CLASSES, MOBS, MOB_KEYS, GRADES, THEMES, PICKUPS, DIFF, need, mobHpMul, mobAtkMul, mobTotal, isFrame, lvMul, partHp, josa } from './data.js';
import { key, whyNot, whyNotCore, linked, loose, autoSpot, baseOf, bodyOf, bodyName, coreOf, BODY } from './build.js';
import { think } from './bot.js';
import { log } from './log.js';

const TAU = Math.PI * 2, r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrap = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
const mulberry = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const CELL = 4, ck = (x, z) => (Math.floor(x / CELL) + 5000) * 10007 + Math.floor(z / CELL) + 5000;

export class Game {
  constructor(slots, { seed = (Math.random() * 1e9) | 0, difficulty = 'normal' } = {}) {
    this.seed = seed; this.R = mulberry(seed); this.diff = DIFF[difficulty] ? difficulty : 'normal'; this.D = DIFF[this.diff];
    this.time = 0; this.tick = 0; this.nid = 1; this.king = null; this.kingT = RULES.kingAt; this.kingN = 0;
    this.mobs = []; this.drops = []; this.later = []; this.events = []; this.gates = []; this.objs = []; this.grid = new Map();
    const N = Math.min(slots.length, RULES.maxPlayers), c = RULES.half * 0.72, at = Array.from({ length: N }, (_, i) => { const a = ((i + 0.5) / N) * TAU; return [r1(Math.sin(a) * c), r1(Math.cos(a) * c)]; });   // 원 둘레에 고르게
    this.players = slots.slice(0, RULES.maxPlayers).map((s, i) => this.addPlayer(i, s, at[i]));
    for (let i = 0; i < RULES.dungeons; i++) this.addGate([0, 0, 1, 1, 2][i % 5]);
    this.fillMap(); for (let i = 0; i < 12; i++) this.spawn();
    log.info('INIT', { event: 'game_start', seed, difficulty: this.diff, players: this.players.map((p) => `${p.name}/${p.cls}${p.bot ? '/AI' : ''}`).join(','), dungeons: this.gates.length });
  }

  // ───────────── 유저와 차량
  addPlayer(id, s, [x, z]) {
    const cls = CLASSES[s.cls] ? s.cls : 'warrior';
    const p = { id, name: s.name, cls, bot: !!s.bot, state: 'alive', zone: 0, x, z, a: Math.atan2(-x, -z), vx: 0, vz: 0, inp: { mx: 0, mz: 0 },
      parts: new Map(), inv: {}, relics: {}, items: { safe: 1, mine: 1 }, auto: true, build: false, gold: 60, xp: 0, n: 0, ups: 0, foot: false, jy: 0, jv: 0, safe: false, loungeT: 0, stock: [],
      shield: 0, hurtT: -99, boost: 0, boostCd: 0, ult: 0, ultOn: 0, ultN: 0, hits: 0, hitsT: 0, ko: 0, koT: 0, koBest: 0, kills: 0, pk: 0, cleared: 0, dealt: 0, crowns: 0, born: this.time, diedT: 0, last: null, lastT: -99,
      ver: 0, dirty: true, seen: {}, ai: {}, watch: id, back: null };
    p.parts.body = 0; p.parts.set(key(0, 1, 0), { x: 0, y: 1, z: 0, k: 'core', lv: 1, hp: 1 });
    for (const [k, a, b, c] of baseOf(p.parts)) p.parts.set(key(a, b, c), { x: a, y: b, z: c, k, lv: 1, hp: 1 });
    this.recalc(p);
    for (const k of CLASSES[cls].start) this.give(p, k, 1);
    for (const q of p.parts.values()) q.hp = q.mhp;
    p.shield = p.st.shield;
    return p;
  }
  // 난이도 기준: 유저마다 '이번 생에서 살아남은 분'. 다시 시작한 유저 곁에는 약한 몬스터가 나온다
  age(p) { return ((p.state === 'alive' ? this.time : p.diedT) - p.born) / 60; }
  minAt(x, z) { let b = null, bd = 1e9; for (const p of this.players) if (p.state === 'alive') { const [a, c] = p.zone ? p.back || [0, 0] : [p.x, p.z], d = Math.hypot(a - x, c - z); if (d < bd) { bd = d; b = p; } } return b ? this.age(b) : 0; }
  // 처음부터 다시: 같은 세계의 안전한 빈자리에서 레벨 1 기본 기지로. o 로 이름·직업을 바꿔 자리를 넘겨받을 수 있다
  respawn(id, o = {}) {
    const p = this.players[id]; if (!p || (p.state === 'alive' && !o.force)) return false;
    let x, z, n = 0; const lim = RULES.half - 25, far = (L, r) => L.every((q) => Math.hypot(q.x - x, q.z - z) > r);
    do { x = r1((this.R() * 2 - 1) * lim); z = r1((this.R() * 2 - 1) * lim); } while (++n < 80 && (Math.hypot(x, z) < 30 || !far(this.objs, 14) || !far(this.gates, 14) || !far(this.players.filter((q) => q !== p && q.state === 'alive' && !q.zone), n < 50 ? 60 : 35) || (this.king && !far([this.king], 60))));
    for (const m of this.mobs) if (!m.zone && m.k !== 'king' && !m.bundle && Math.hypot(m.x - x, m.z - z) < 40) m.dead = true;     // 이전 세기의 무리를 비워 새 기지에 맞는 무리가 들어오게 한다
    const lives = (p.lives || 0) + 1, ver = p.ver, f = this.addPlayer(id, { name: o.name || p.name, cls: o.cls || p.cls, bot: o.bot ?? p.bot }, [x, z]);
    Object.assign(p, f, { ver: ver + f.ver + 1, lives, dirty: true }); if (this.king?.dm) this.king.dm[id] = 0;
    for (const q of this.players) q.dirty = true;
    log.info('WORLD', { event: 'respawn', player: p.name, cls: p.cls, bot: p.bot, lives, x, z, time: this.time }); return true;
  }
  rel(p, k) { return (p.relics[k] || 0) * RELICS[k].v + (CLASSES[p.cls].mod[k] || 0); }

  // 조립이 바뀔 때만 부른다: 떨어진 부품 분리, 무게·출력·무기 목록 재계산
  recalc(p) {
    this.collapse(p);
    const [ha, hb] = bodyOf(p.parts);
    let mass = (ha * 2 + 1) * (hb * 2 + 1) * 0.6, cx = 0, pw = 20, load = 0, L = 0, W = 0, val = 0;
    const st = { range: 1 + this.rel(p, 'range'), rate: 1 + this.rel(p, 'rate'), dmg: 1 + this.rel(p, 'dmg'), area: 1 + this.rel(p, 'area'), ram: 1 + this.rel(p, 'ram'), shield: 0, repair: 0, magnet: 3.2, boost: 0, ultGain: 1, proj: Math.min(RULES.maxProj, this.rel(p, 'proj')) };
    const hull = 1 + this.rel(p, 'hull'), b = { x0: -ha, x1: ha, z0: -hb, z1: hb, y1: 1 };
    p.guns = []; const all = [...p.parts.values()];
    for (const q of all) {
      const d = PARTS[q.k], m = partHp(q.k, q.lv) * hull;
      if (q.mhp && q.mhp !== m) q.hp *= m / q.mhp; else if (!q.mhp) q.hp = m * (q.hp ?? 1);
      q.mhp = m; mass += d.m; cx += d.m * q.x;
      b.x0 = Math.min(b.x0, q.x); b.x1 = Math.max(b.x1, q.x); b.z0 = Math.min(b.z0, q.z); b.z1 = Math.max(b.z1, q.z); b.y1 = Math.max(b.y1, q.y);
      if (d.type === 'wheel') { load += d.load; pw += 1.5; W++; L += Math.sign(q.x); }
      else if (d.type === 'util') {
        const v = d.v * (1 + (q.lv - 1) * 0.7); val += 6 * lvMul(q.lv) ** 0.8;
        if (q.k === 'engine') pw += v; else if (q.k === 'radar') st.range += v; else if (q.k === 'battery') { st.rate += v; st.ultGain += 0.2 * q.lv; }
        else if (q.k === 'repair') st.repair += v; else if (q.k === 'shield') st.shield += v; else if (q.k === 'magnet') st.magnet += v; else if (q.k === 'booster') st.boost += v;
      } else if (d.type === 'weapon') {
        if (q.k === 'ram') st.ram += 0.6 * (1 + (q.lv - 1) * 0.6); else p.guns.push(q);
      } else val += d.hp / 120;
    }
    for (const q of p.guns) {
      let crew = 0, evo = false; const d = PARTS[q.k];
      for (const u of all) if (PARTS[u.k].type === 'util' && Math.max(Math.abs(u.x - q.x), Math.abs(u.y - q.y), Math.abs(u.z - q.z)) === 1) {
        if (u.k === 'crew') crew += PARTS.crew.v * (1 + (u.lv - 1) * 0.5);
        if (u.k === d.evo && q.lv >= 3) evo = true;
      }
      if (evo && !q.evo && p.ver) { this.msg(p, `${josa(d.name, '이', '가')} ${d.evoName}(으)로 각성했습니다!`.replace('(으)로', josa(d.evoName, '으로', '로').slice(d.evoName.length)), 'big'); log.info('BUILD', { event: 'evolve', player: p.name, part: q.k, lv: q.lv }); }
      q.evo = evo; q.rate = Math.min(1 + crew, 2) * (evo ? 1.35 : 1); q.cd ??= this.R() * d.cd;
      val += 20 * lvMul(q.lv) * q.rate * (evo ? 1.5 : 1);
    }
    pw *= 1 + this.rel(p, 'power');
    const over = W ? Math.max(0, mass / load - 1) : 0;
    st.mass = mass; st.load = load; st.pw = pw; st.over = over;
    st.top = W ? clamp(11 * Math.sqrt(pw / mass / 1.2), 4, 15) / (1 + over * 1.5) : 2.5;
    st.turn = clamp(3.4 * Math.sqrt(20 / mass), 1.3, 3.6) * (W >= 2 ? 1 : 0.6);
    st.pull = W ? (L / W) * 0.5 + (cx / mass) * 0.25 : 0;
    p.st = st; p.b = b; p.rad = Math.max(-b.x0, b.x1, -b.z0, b.z1) + 0.5; p.power = Math.round(val * st.dmg * st.rate);
    p.shield = Math.min(p.shield, st.shield); p.ver++; p.dirty = true;
  }
  world(p, x, z) { const s = Math.sin(p.a), c = Math.cos(p.a); return [p.x + c * x + s * z, p.z - s * x + c * z]; }
  local(p, x, z) { const s = Math.sin(p.a), c = Math.cos(p.a), a = x - p.x, b = z - p.z; return [c * a - s * b, s * a + c * b]; }
  edge(p, x, z) { const [a, b] = this.local(p, x, z), B = p.b; return Math.hypot(Math.max(B.x0 - 0.5 - a, 0, a - B.x1 - 0.5), Math.max(B.z0 - 0.5 - b, 0, b - B.z1 - 0.5)); }
  core(p) { return p.co && p.parts.get(key(p.co.x, p.co.y, p.co.z)) === p.co ? p.co : (p.co = coreOf(p.parts) || p.co); }
  // 코어와 연결이 끊긴 부분은 무너져 땅에 떨어진다. 상대는 바로, 본인은 dropLock 초 뒤에 주울 수 있다
  collapse(p) {
    const L = linked(p.parts); let n = 0;
    for (const q of L.off) {
      p.parts.delete(key(q.x, q.y, q.z)); n++;
      if (p.foot) { this.stockUp(p, q.k, q.lv, 1); continue; }
      const [wx, wz] = this.world(p, q.x, q.z);
      this.drop({ t: 'part', k: q.k, lv: q.lv, own: p.id, lock: this.time + RULES.dropLock }, wx, wz, 1.4); this.fx('loose', wx, wz, { k: q.k, y: q.y, who: p.id });
    }
    if (!L.body) {                                            // 받침이 사라진 코어 덩어리는 본체 위로 내려앉는다
      const G = [...p.parts.values()].filter((q) => L.ok.has(key(q.x, q.y, q.z))), [ha, hb] = bodyOf(p.parts); for (const q of G) p.parts.delete(key(q.x, q.y, q.z));
      const free = () => G.every((q) => q.y - 1 >= 0 && !p.parts.has(key(q.x, q.y - 1, q.z)) && !(q.y - 1 === 0 && Math.abs(q.x) <= ha && Math.abs(q.z) <= hb));
      while (free()) for (const q of G) q.y--;
      for (const q of G) p.parts.set(key(q.x, q.y, q.z), q);
      const c = coreOf(p.parts); if (c && p.ver) this.msg(p, '코어를 받치던 블록이 무너져 본체 위로 내려앉았습니다', 'bad');
    }
    if (n && p.ver) { if (!p.foot) this.msg(p, `연결이 끊긴 부품 ${n}개가 무너졌습니다. ${RULES.dropLock}초 뒤 다시 주울 수 있습니다`, 'bad'); log.info('COMBAT', { event: 'collapse', player: p.name, parts: n, time: this.time }); }
  }
  // 본체 확장: 바퀴는 바깥으로 밀고, 겹치는 부품은 다시 단다
  growBody(p) {
    const n = (p.parts.body || 0) + 1; if (n >= BODY.length) return;
    const [a0] = BODY[n - 1], [a, b] = BODY[n], back = []; p.parts.body = n;
    for (const [h, q] of [...p.parts]) if (q.y === 0) { const w = PARTS[q.k].type === 'wheel'; if (w && a > a0) { p.parts.delete(h); q.x += Math.sign(q.x) * (a - a0); back.push(q); } else if (Math.abs(q.x) <= a && Math.abs(q.z) <= b) { p.parts.delete(h); back.push(q); } }
    for (const q of back) if (!whyNot(p.parts, q.k, q.x, q.y, q.z)) p.parts.set(key(q.x, q.y, q.z), q); else q.lost = true;
    this.recalc(p); for (const q of back) if (q.lost) this.give(p, q.k, q.lv);
    this.msg(p, `본체가 ${bodyName(n)}(으)로 커졌습니다`.replace('(으)로', '로'), 'big'); log.info('BUILD', { event: 'body', player: p.name, size: bodyName(n) });
  }

  // 부품 획득: 자동 장착이면 같은 등급과 합성하거나 알맞은 자리에 단다
  give(p, k, lv, n = 1) {
    for (let i = 0; i < n; i++) if (!(p.auto && this.mount(p, k, lv))) this.stockUp(p, k, lv, 1);
    p.dirty = true;
  }
  stockUp(p, k, lv, n) { const h = `${k}:${lv}`; p.inv[h] = (p.inv[h] || 0) + n; if (p.inv[h] <= 0) delete p.inv[h]; p.dirty = true; }
  canFuse(k, lv) { const t = PARTS[k].type; return lv < RULES.maxLv && (t === 'weapon' || t === 'util'); }
  mount(p, k, lv) {
    if (this.canFuse(k, lv)) {
      const q = [...p.parts.values()].find((u) => u.k === k && u.lv === lv);
      if (q) { this.levelUp(p, q); return true; }
    }
    // 바퀴가 버티는 무게를 넘으면 돈으로 바퀴부터 늘린다. 그래도 무거우면 보관함에 둔다
    const d = PARTS[k], cap = d.type === 'block' ? 0.95 : 1.1;
    if (d.type !== 'wheel') {
      for (let i = 0; i < 3 && p.st.mass + d.m > p.st.load * (cap - 0.1) && p.gold >= PARTS.wheel.cost; i++) { const w = autoSpot(p.parts, 'wheel'); if (!w) break; p.gold -= PARTS.wheel.cost; p.parts.set(key(...w), { x: w[0], y: w[1], z: w[2], k: 'wheel', lv: 1, hp: 0.8 }); this.recalc(p); }
      if (p.st.mass + d.m > p.st.load * cap) { this.msg(p, `${josa(d.name, '은', '는')} 무게 초과로 보관함에 넣었습니다. 바퀴를 늘리세요`, 'info'); return false; }
    }
    const s = autoSpot(p.parts, k); if (!s) return false;
    p.parts.set(key(...s), { x: s[0], y: s[1], z: s[2], k, lv, hp: 0.8 }); this.recalc(p); return true;
  }
  levelUp(p, q) {
    q.lv++; q.mhp = 0; q.hp = 1;
    log.info('BUILD', { event: 'fuse', player: p.name, part: q.k, lv: q.lv });
    if (this.canFuse(q.k, q.lv)) { const o = [...p.parts.values()].find((u) => u !== q && u.k === q.k && u.lv === q.lv); if (o && p.auto) { p.parts.delete(key(o.x, o.y, o.z)); return this.levelUp(p, q); } }
    this.fx('level', p.x, p.z); this.recalc(p);
  }

  // ───────────── 던전 입구
  addGate(grade) {
    const used = new Set(this.gates.map((g) => g.id)); let id = 1; while (used.has(id)) id++;
    let x, z, n = 0; const lim = RULES.half - 14;
    do { x = (this.R() * 2 - 1) * lim; z = (this.R() * 2 - 1) * lim; } while (++n < 60 && (Math.hypot(x, z) < 18 || this.gates.some((g) => Math.hypot(g.x - x, g.z - z) < 30) || this.players?.some((p) => Math.hypot(p.x - x, p.z - z) < 22)));
    const g = { id, x, z, grade, theme: Math.floor(this.R() * THEMES.length), cx: id * 1000, cz: 0, pillars: [], cleared: 0, boss: null, left: 0 };
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + this.R() * 0.5, r = 11 + this.R() * 14; g.pillars.push([r1(g.cx + Math.cos(a) * r), r1(Math.sin(a) * r), r1(1.3 + this.R() * 1.2)]); }
    this.gates.push(g);
    for (let i = 0; i < 30 + grade * 8; i++) { const a = this.R() * TAU, r = 10 + this.R() * 20; this.addMob(THEMES[g.theme].mobs[this.R() < 0.65 ? 0 : 1], g.cx + Math.cos(a) * r, Math.sin(a) * r, GRADES[grade].min, { zone: id }); }
    g.boss = this.addMob('ogre', g.cx, 12, GRADES[grade].min, { zone: id });
    log.info('WORLD', { event: 'gate_open', id, grade: GRADES[grade].name, theme: THEMES[g.theme].name, x, z });
  }
  // F: 가까운 것을 쓴다 — 중앙 포탈, 던전 입구, 꾸러미, 안전구역 시설
  use(p) {
    if (p.foot) {
      const at = ([x, z], r) => Math.hypot(p.x - LOUNGE.cx - x, p.z - z) < r;
      if (at(LOUNGE.exit, 4)) return this.leaveLounge(p);
      if (at(LOUNGE.shop, 5.5)) { this.toMe(p, { e: 'open', k: 'shop' }); return true; }
      if (at(LOUNGE.pads[p.id], 6)) { this.toMe(p, { e: 'open', k: 'build' }); return true; }
      return '가까운 시설이 없습니다. 상점, 정비대, 출구 앞에서 누르세요';
    }
    if (!p.zone && Math.hypot(p.x, p.z) < 7) return this.enterLounge(p);
    if (!p.zone) { const o = this.objs.find((q) => (q.t === 'mid' || q.t === 'boss') && this.edge(p, q.x, q.z) < 4); if (o) return this.openBundle(p, o); }
    return this.enter(p) || '가까운 포탈, 입구, 꾸러미가 없습니다';
  }
  enterLounge(p) {
    p.zone = SAFE; p.foot = true; p.safe = true; p.loungeT = RULES.loungeT; p.x = LOUNGE.cx; p.z = 0; p.a = 0; p.vx = p.vz = p.jy = p.jv = 0; p.boost = 0; p.stock = this.rollShop(p); p.dirty = true;
    this.fx('portal', p.x, p.z); log.info('WORLD', { event: 'lounge_enter', player: p.name, gold: p.gold, time: this.time }); return true;
  }
  leaveLounge(p) {
    const a = ((p.id + 0.5) / RULES.maxPlayers) * TAU; p.zone = 0; p.foot = p.safe = p.build = false; p.x = Math.sin(a) * 9; p.z = Math.cos(a) * 9; p.a = a; p.vx = p.vz = 0; p.dirty = true;
    this.fx('portal', p.x, p.z); log.info('WORLD', { event: 'lounge_leave', player: p.name, gold: p.gold, power: p.power, time: this.time }); return true;
  }
  rollShop(p) { const L = []; for (let i = 0; i < 40 && L.length < 5; i++) { const q = this.rollPart(p, L.length < 3 ? 'weapon' : 'util'); if (!L.some((o) => o.k === q.k)) L.push({ k: q.k, lv: q.lv }); } return L; }

  // ───────────── 맵 요소: 꾸러미·함정·설치물
  addObj(t, o = {}) {
    let { x, z } = o, n = 0; const lim = RULES.half - 8;
    if (x === undefined) do { x = (this.R() * 2 - 1) * lim; z = (this.R() * 2 - 1) * lim; } while (++n < 40 && (Math.hypot(x, z) < 16 || this.objs.some((q) => Math.hypot(q.x - x, q.z - z) < 9) || this.gates.some((g) => Math.hypot(g.x - x, g.z - z) < 10) || this.players.some((p) => Math.hypot(p.x - x, p.z - z) < 16)));
    const q = { id: this.nid++, t, x: r1(clamp(x, -lim, lim)), z: r1(clamp(z, -lim, lim)), r: { mine: 5.5, lava: 4.5, tower: 8, safe: 8, turret: 15 }[t] || 2, own: -1, ttl: 1e9, cd: 2 + this.R() * 2, n: 0, ...(o.own === undefined ? {} : { own: o.own }), ...(o.ttl ? { ttl: o.ttl } : {}) };
    if (t === 'boss') q.k = o.k || ['ogre', 'gslime', 'lich'][Math.floor(this.R() * 3)]; if (t === 'mid') q.k = this.pickMob(this.minAt(q.x, q.z));
    this.objs.push(q); return q;
  }
  fillMap() { const c = {}; for (const o of this.objs) if (o.own < 0) c[o.t] = (c[o.t] || 0) + 1; for (const [t, n] of [['mid', RULES.mids], ['boss', RULES.bosses], ['mine', RULES.mines], ['lava', RULES.lavas], ['tower', RULES.towers]]) for (let i = c[t] || 0; i < n; i++) this.addObj(t); }
  openBundle(p, o) {
    this.objs.splice(this.objs.indexOf(o), 1); const min = this.age(p), boss = o.t === 'boss', n = boss ? 14 : 12, L = [];
    const m = this.addMob(o.k, o.x, o.z, min, { elite: !boss }); m.hp = m.mhp = Math.round(m.hp * (boss ? 1.3 : 1)); m.bundle = o.t; m.stun = 0.8;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, r = 5 + this.R() * 4; L.push(this.addMob(boss ? this.pickMob(min) : this.R() < 0.6 ? 'goblin' : o.k, o.x + Math.sin(a) * r, o.z + Math.cos(a) * r, min)); }
    for (const q of L) q.stun = 0.5; this.fx('meteor', o.x, o.z, { r: 7 }); this.msg(p, `${BUNDLE[o.t].name}를 풀었습니다! ${MOBS[o.k].name}${boss ? '' : ' 대장'} 등장`, boss ? 'big' : 'info');
    log.info('WORLD', { event: 'bundle_open', type: o.t, mob: o.k, player: p.name, power: p.power, rec: BUNDLE[o.t].rec(min), time: this.time }); return true;
  }
  stepObjs(dt) {
    for (const p of this.players) p.safe = p.foot;
    for (const o of this.objs) {
      if ((o.ttl -= dt) <= 0) { this.fx('die', o.x, o.z, { k: 'slime' }); continue; }
      if (o.t === 'mid' || o.t === 'boss') continue;
      const own = o.own >= 0 ? this.players[o.own] : null, min = own ? this.age(own) : this.minAt(o.x, o.z), cars = this.players.filter((p) => p.state === 'alive' && !p.zone && Math.abs(p.x - o.x) < o.r + 6 && Math.abs(p.z - o.z) < o.r + 6);
      if (o.t === 'safe') {
        for (const p of cars) if (Math.hypot(p.x - o.x, p.z - o.z) < o.r) p.safe = true;
        for (const [m] of this.near(o.x, o.z, o.r)) { const a = m.x - o.x, b = m.z - o.z, d = Math.hypot(a, b) || 1; m.x = o.x + (a / d) * (o.r + m.r); m.z = o.z + (b / d) * (o.r + m.r); }
      } else if (o.t === 'mine') {
        if (!cars.some((p) => p !== own && !p.safe && this.edge(p, o.x, o.z) < 0.9)) { if (!own || ![...this.near(o.x, o.z, 0.8)].length) continue; }
        o.ttl = 0; this.fx('meteor', o.x, o.z, { r: o.r }); this.areaHurt(own, o.x, o.z, o.r, 26 * mobAtkMul(min), 3, 70 * mobHpMul(min));
      } else if ((o.cd -= dt) <= 0) {
        if (o.t === 'lava') { o.cd = 0.5; for (const p of cars) if (p !== own && this.edge(p, o.x, o.z) < o.r - 1) this.hitCar(p, o.x, o.z, 6 * mobAtkMul(min), own); for (const [m] of [...this.near(o.x, o.z, o.r)]) if (own) this.hitMob(m, 10 * mobHpMul(min), own); }
        else if (o.t === 'tower') { o.cd = 3; if (!cars.some((p) => this.edge(p, o.x, o.z) < o.r)) { o.cd = 0.4; continue; } this.fx('warn', o.x, o.z, { r: o.r, t: 0.9 }); this.after(0.9, () => { if (!this.objs.includes(o)) return; this.fx('frost', o.x, o.z, { r: o.r }); this.areaHurt(null, o.x, o.z, o.r, 11 * mobAtkMul(min), 2, 30 * mobHpMul(min)); }); }
        else if (o.t === 'turret') { const q = own && this.target(own, o.x, o.z, o.r); o.cd = q ? 0.18 : 0.3; if (q) { this.fx('shot', o.x, o.z, { k: 'mg', y: 1.4, tx: r1(q.x), tz: r1(q.z), who: own.id, i: '', v: 0 }); this.strike(own, q, 5 * mobHpMul(min), { dx: 0, dz: 0, x: o.x, z: o.z }); } }
      }
    }
    if (this.objs.some((o) => o.ttl <= 0)) this.objs = this.objs.filter((o) => o.ttl > 0);
  }
  // 함정 폭발: 범위 안의 모든 차량과 몬스터에게 피해
  areaHurt(own, x, z, r, dmg, hits, mobDmg) {
    for (const p of this.players) if (p !== own && p.state === 'alive' && !p.zone && this.edge(p, x, z) < r) for (let i = 0; i < hits; i++) this.hitCar(p, x + (this.R() - 0.5) * 3, z + (this.R() - 0.5) * 3, dmg, own);
    for (const [m, e] of [...this.near(x, z, r)]) { const a = Math.atan2(m.x - x, m.z - z); this.hitMob(m, mobDmg * (e > r / 2 ? 0.7 : 1), own, { kb: 10, dx: Math.sin(a), dz: Math.cos(a), air: true }); }
  }
  enter(p) {
    if (p.zone) {
      const g = this.gates.find((q) => q.id === p.zone);
      if (g && Math.hypot(p.x - g.cx, p.z + RULES.arenaR - 5) > 6) return false;
      p.zone = 0; [p.x, p.z] = p.back; p.vx = p.vz = 0;
    } else {
      const g = this.gates.find((q) => !q.cleared && Math.hypot(q.x - p.x, q.z - p.z) < 6);
      if (!g) return false;
      p.back = [g.x, g.z + 5]; p.zone = g.id; p.x = g.cx; p.z = -RULES.arenaR + 5; p.a = 0; p.vx = p.vz = 0;
      log.info('WORLD', { event: 'gate_enter', player: p.name, id: g.id, power: p.power, rec: GRADES[g.grade].rec });
    }
    this.fx('portal', p.x, p.z); return true;
  }

  // ───────────── 몬스터
  addMob(k, x, z, min, o = {}) {
    const d = MOBS[k], el = o.elite ? 9 : 1, hp = Math.round(d.hp * mobHpMul(min) * this.D.mob * el);
    const m = { id: this.nid++, k, d, x, z, hp, mhp: hp, atk: d.atk * mobAtkMul(min) * this.D.mob * (o.elite ? 1.8 : 1), r: d.r * (o.elite ? 1.6 : 1), zone: o.zone || 0, elite: !!o.elite, cd: 0.5 + this.R(), slow: 0, stun: 0, air: 0, kx: 0, kz: 0, ramT: 0, dm: null, tg: null, seed: this.R(), min, hx: x, hz: z, wx: x, wz: z, wt: this.R() * 4, born: this.time };
    this.mobs.push(m); return m;
  }
  pickMob(min) {
    let sum = 0; const L = MOB_KEYS.filter((k) => !MOBS[k].boss && MOBS[k].from <= min);
    for (const k of L) sum += MOBS[k].w; let r = this.R() * sum;
    for (const k of L) if ((r -= MOBS[k].w) < 0) return k; return L[0];
  }
  // 필드 몬스터: 유저를 따라 생기지 않는다. 맵 아무 곳에나 무리로 자리 잡고, 화면에 보이는 곳에는 새로 나오지 않는다
  spawn() {
    const P = this.players.filter((p) => p.state === 'alive' && !p.zone), lim = RULES.half - 6; let n = 0;
    for (const m of this.mobs) if (!m.zone && m.k !== 'king') {
      if (this.time - m.born > 150 && !m.bundle && !P.some((p) => Math.hypot(p.x - m.x, p.z - m.z) < 55)) m.dead = true; else n++;   // 오래된 무리는 안 보일 때 지금 세기로 교체
    }
    for (let lack = Math.min(60, mobTotal(this.time / 60) - n); lack > 0;) {
      let x, z, t = 0; do { x = (this.R() * 2 - 1) * lim; z = (this.R() * 2 - 1) * lim; } while (++t < 12 && (Math.hypot(x, z) < 18 || P.some((p) => Math.hypot(p.x - x, p.z - z) < 34)));
      if (t >= 12) return;
      const min = this.minAt(x, z), k = this.pickMob(min), c = 6 + Math.floor(this.R() * 6); lack -= c;
      for (let i = 0; i < c; i++) { const a = this.R() * TAU, r = this.R() * 6; this.addMob(this.R() < 0.75 ? k : this.pickMob(min), clamp(x + Math.sin(a) * r, -lim, lim), clamp(z + Math.cos(a) * r, -lim, lim), min); }
    }
  }
  *near(x, z, r) {
    const a = Math.floor((x - r) / CELL), b = Math.floor((x + r) / CELL), c = Math.floor((z - r) / CELL), d = Math.floor((z + r) / CELL);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const L = this.grid.get((i + 5000) * 10007 + j + 5000); if (L) for (const m of L) if (!m.dead) { const e = Math.hypot(m.x - x, m.z - z) - m.r; if (e < r) yield [m, e]; } }
  }

  // ───────────── 피해
  hitMob(m, dmg, p, o = {}) {
    if (m.dead) return;
    let c = false;
    if (p) {
      dmg *= p.st.dmg * (p.bot ? this.D.bot : 1); if (this.R() < 0.05 + this.rel(p, 'crit')) { dmg *= 2; c = true; }
      p.hits = this.time < p.hitsT ? p.hits + 1 : 1; p.hitsT = this.time + RULES.hitWait;
      if (p.ultOn <= 0) p.ult = Math.min(100, p.ult + 0.14 * p.st.ultGain);
      (m.dm ??= {})[p.id] = (m.dm[p.id] || 0) + Math.min(dmg, m.hp); p.dealt += Math.min(dmg, m.hp);
    }
    dmg = Math.max(1, Math.round(dmg)); m.hp -= dmg;
    if (o.slow) m.slow = Math.max(m.slow, o.slow);
    if (!m.d.boss) { const q = m.elite ? 0.35 : 1; if (o.kb) { m.kx += o.dx * o.kb * q; m.kz += o.dz * o.kb * q; } if (o.air && !m.elite) { m.air = 0.6; m.stun = 0.7; } }
    this.events.push({ e: 'hit', x: r1(m.x), z: r1(m.z), v: dmg, c, zone: m.zone, by: p?.id ?? -1, h: r1(m.r * 2) });
    if (m.hp <= 0) this.killMob(m, p);
  }
  killMob(m, p) {
    m.dead = true; this.fx('die', m.x, m.z, { k: m.k, el: m.elite ? 1 : 0 });
    const big = m.elite || m.d.boss, xp = Math.max(1, Math.round(m.d.xp * (m.elite ? 8 : m.d.boss ? 1 : RULES.farm)));
    if (p) {
      p.kills++; p.ko = this.time < p.koT ? p.ko + 1 : 1; p.koT = this.time + RULES.koWait; p.koBest = Math.max(p.koBest, p.ko);
      const mend = this.rel(p, 'mend'); if (mend > 0) this.mend(p, mend);
      if (p.ko % RULES.koStep === 0) { this.drop({ t: 'box' }, p.x + 3, p.z); this.msg(p, `${p.ko}마리 연속 격파! 랜덤상자 획득`, 'big'); log.info('COMBAT', { event: 'ko_reward', player: p.name, ko: p.ko }); }
    }
    if (p) this.gainXp(p, xp);
    this.drop({ t: 'coin', v: xp }, m.x, m.z, big ? 1 : 0);
    const lk = 1 + (p ? this.rel(p, 'luck') : 0);
    if (m.d.boss) { this.drop({ t: 'hbox' }, m.x, m.z, 2); this.drop({ t: 'box' }, m.x, m.z, 2); for (let i = 0; i < 6; i++) this.drop({ t: 'coin', v: 10 }, m.x, m.z, 4); this.dropItem(m.x, m.z); }
    else if (m.elite) { this.drop({ t: 'box' }, m.x, m.z, 2); this.dropPart(p, m.x, m.z); if (this.R() < 0.4) this.dropItem(m.x, m.z); }
    else {
      const q = this.R() / lk / RULES.farm;                                 // 일반몹: 일정 확률로 전리품 하나
      if (q < 0.013) this.dropPart(p, m.x, m.z); else if (q < 0.019) this.drop({ t: 'box' }, m.x, m.z); else if (q < 0.026) this.dropItem(m.x, m.z);
      else if (q < 0.031) this.drop({ t: 'heal' }, m.x, m.z); else if (q < 0.033) this.drop({ t: 'magnet' }, m.x, m.z); else if (q < 0.036) this.drop({ t: 'bomb' }, m.x, m.z);
    }
    if (m.d.split) for (let i = 0; i < 10; i++) this.addMob(m.d.split, m.x + Math.sin(i) * 3, m.z + Math.cos(i) * 3, m.min, { zone: m.zone });
    if (m.k === 'king') this.crown(m);
    const g = m.zone && this.gates.find((q) => q.boss === m);
    if (g) {
      g.cleared = Math.max(this.time, 0.01); for (const o of this.mobs) if (o.zone === g.id && !o.dead) { o.dead = true; this.fx('die', o.x, o.z, { k: o.k }); this.drop({ t: 'coin', v: o.d.xp }, o.x, o.z); }
      for (const q of this.players) if (q.zone === g.id && q.state === 'alive') { q.cleared++; this.gainXp(q, 30 + g.grade * 30); this.msg(q, '던전 정복! 상자를 줍고 입구로 돌아가면 나갈 수 있습니다', 'big'); }
      log.info('WORLD', { event: 'gate_clear', id: g.id, by: p?.name || '-', time: this.time });
    }
  }
  mend(p, v) { let w = null; for (const q of p.parts.values()) if (q.hp < q.mhp && (!w || q.hp / q.mhp < w.hp / w.mhp)) w = q; if (w) w.hp = Math.min(w.mhp, w.hp + v); }

  // 차량이 맞으면 맞은 지점에서 가장 가까운 부품이 피해를 받는다
  hitCar(p, x, z, dmg, src, o = {}) {
    if (p.state !== 'alive' || p.ultOn > 0 || p.safe) return;
    if (src) { if (src === p || src.safe) return; dmg *= RULES.pvpMul * src.st.dmg * (src.bot ? this.D.bot : 1) * (o.ult ? RULES.ultPvp : 1); src.ult = Math.min(100, src.ult + 0.4); p.last = src; p.lastT = this.time; }
    dmg *= Math.max(0.3, 1 - this.rel(p, 'armor'));
    p.hurtT = this.time; p.ult = p.ultOn > 0 ? p.ult : Math.min(100, p.ult + dmg * 0.04);
    if (p.shield > 0) { const a = Math.min(p.shield, dmg); p.shield -= a; dmg -= a; this.fx('shield', p.x, p.z, { who: p.id }); if (dmg <= 0) return; }
    const [lx, lz] = this.local(p, x, z); let w = null, bd = 1e9;
    for (const q of p.parts.values()) { if (PARTS[q.k].type === 'wheel') continue; const d = Math.hypot(q.x - lx, q.z - lz) + this.R() * 0.8 + (q.k === 'core' ? 1.2 : 0) + q.y * 0.15; if (d < bd) { bd = d; w = q; } }
    if (!w) return;
    w.hp -= dmg; const [wx, wz] = this.world(p, w.x, w.z);
    this.events.push({ e: 'hurt', x: r1(wx), z: r1(wz), y: w.y, v: Math.max(1, Math.round(dmg)), who: p.id, zone: p.zone, by: src ? src.id : -1 });
    if (w.hp > 0) return;
    if (w.k === 'core') return this.killCar(p, src || (this.time - (p.lastT ?? -99) < 8 ? p.last : null));
    p.parts.delete(key(w.x, w.y, w.z)); this.fx('break', wx, wz, { y: w.y, k: w.k, who: p.id });
    if (PARTS[w.k].type !== 'block') this.msg(p, `${josa(PARTS[w.k].name, '이', '가')} 부서졌습니다`, 'bad');
    this.recalc(p);
  }
  // 기지가 파괴되면 모든 재료와 아이템, 돈을 떨어뜨린다
  killCar(p, by) {
    p.state = 'dead'; p.build = false; p.ultOn = 0; p.diedT = this.time;
    let n = 0;
    for (const q of p.parts.values()) if (q.k !== 'core') { n++; this.drop({ t: 'part', k: q.k, lv: q.lv }, p.x, p.z, 4); }
    for (const [h, c] of Object.entries(p.inv)) { const [k, lv] = h.split(':'); for (let i = 0; i < c; i++) { n++; this.drop({ t: 'part', k, lv: +lv }, p.x, p.z, 4); } }
    for (const [k, c] of Object.entries(p.items)) for (let i = 0; i < c; i++) { n++; this.drop({ t: 'item', k }, p.x, p.z, 5); }
    for (let i = 0, v = Math.ceil(p.gold / 10); i < 10 && p.gold > 0; i++) this.drop({ t: 'coin', v, raw: true }, p.x, p.z, 4);
    p.inv = {}; p.items = {}; p.gold = 0; for (const [h, q] of [...p.parts]) if (q.k !== 'core') p.parts.delete(h); p.ver++;
    this.fx('meteor', p.x, p.z, { r: 8 });
    if (by && by !== p) { by.pk++; by.dirty = true; }
    this.msg(null, by && by !== p ? `${by.name}, ${josa(p.name, '을', '를')} 격파! 모든 부품과 아이템이 쏟아졌습니다` : `${p.name}의 코어가 파괴되었습니다`, 'warn');
    p.watch = this.players.find((q) => q.state === 'alive')?.id ?? p.id; p.dirty = true;
    log.info('COMBAT', { event: 'vehicle_destroyed', player: p.name, by: by?.name || 'monster', time: this.time, power: p.power, kills: p.kills, dropped: n });
    this.recalcWatch(p);
  }
  recalcWatch(d) { for (const q of this.players) if (q.state !== 'alive' && q.watch === d.id) q.watch = this.players.find((o) => o.state === 'alive')?.id ?? q.id; }
  // 폐허의 왕을 쓰러뜨려도 세계는 이어진다. 가장 큰 피해를 준 유저가 왕관과 보물을 얻고, 왕은 더 강해져 돌아온다
  crown(m) {
    let b = null; for (const p of this.players) if (p.state === 'alive' && (!b || (m.dm?.[p.id] || 0) > (m.dm?.[b.id] || 0))) b = p;
    this.king = null; this.kingN++; this.kingT = this.time + RULES.kingEvery; if (!b) return;
    b.crowns++; b.gold += 500; b.dirty = true; for (let i = 0; i < 3; i++) this.openBox(b, 'hbox');
    this.msg(null, `${b.name}, 폐허의 왕을 쓰러뜨리고 왕관을 얻었습니다! 왕은 더 강해져 돌아옵니다`, 'big');
    log.info('WORLD', { event: 'king_down', by: b.name, cls: b.cls, crowns: b.crowns, next: this.kingT, time: this.time });
  }

  // ───────────── 전리품과 보급 카드
  drop(o, x, z, sp = 0) {
    if (sp) { const a = this.R() * TAU, r = this.R() * sp; x += Math.cos(a) * r; z += Math.sin(a) * r; }
    if (o.t === 'coin' && this.drops.length > 260) { const q = this.drops.find((d) => d.t === 'coin' && Math.hypot(d.x - x, d.z - z) < 12); if (q) { q.v += o.v; return; } }
    this.drops.push({ ...o, id: this.nid++, x, z, ttl: o.t === 'coin' ? 60 : 120, wait: 0.4, to: null });
  }
  collect(p, d) {
    if (d.t === 'coin') { p.gold += d.raw ? d.v : d.v * 0.8 * (1 + this.rel(p, 'luck')); this.toMe(p, { e: 'get', k: 'coin' }); return; }
    if (d.t === 'part') { this.give(p, d.k, d.lv); this.msg(p, `+ ${PARTS[d.k].name}${d.lv > 1 ? ` ${d.lv}등급` : ''}`, 'good'); }
    else if (d.t === 'heal') { for (const q of p.parts.values()) q.hp = Math.min(q.mhp, q.hp + q.mhp * 0.3); this.msg(p, '수리 키트! 모든 부품 30% 수리', 'good'); }
    else if (d.t === 'magnet') { for (const q of this.drops) if (q.t === 'coin' && !q.to && Math.abs(q.x - p.x) < 60 && Math.abs(q.z - p.z) < 60) q.to = p; this.msg(p, '대형 자석! 돈을 모두 끌어옵니다', 'good'); }
    else if (d.t === 'bomb') { this.fx('meteor', p.x, p.z, { r: 22 }); this.blast(p, p.x, p.z, 22, 60 * mobHpMul(this.age(p)), { kb: 14, air: true }); this.msg(p, '폭탄! 주위를 날려 버립니다', 'good'); }
    else if (d.t === 'item') { p.items[d.k] = (p.items[d.k] || 0) + 1; p.dirty = true; this.msg(p, `+ ${ITEMS[d.k].name}`, 'good'); }
    else if (d.t === 'box' || d.t === 'hbox') this.openBox(p, d.t);
    this.toMe(p, { e: 'get', k: d.t });
  }
  gainXp(p, v) { if (p.state !== 'alive') return; p.xp += v; while (p.xp >= need(p.n)) { p.xp -= need(p.n); p.n++; p.ups++; this.fx('level', p.x, p.z); log.info('PICK', { event: 'level_up', player: p.name, level: p.n + 1, time: this.time }); } }
  // 밀린 레벨 강화를 정해진 순서대로 적용하고 결과만 알린다
  levelBonus(p) {
    const k = upgradeAt(p.n - p.ups + 1, p.relics), w0 = p.power; p.ups--; p.relics[k] = (p.relics[k] || 0) + 1;
    if (k === 'body') this.growBody(p); else this.recalc(p);
    this.toMe(p, { e: 'lvup', n: p.n - p.ups + 1, k, c: p.relics[k] });
    log.info('PICK', { event: 'upgrade', player: p.name, time: this.time, item: k, count: p.relics[k], level: p.n - p.ups + 1, power_before: w0, power_after: p.power });
  }
  // 부품 하나를 뽑는다. 시간이 지나고 행운이 높을수록 높은 등급이 나온다
  rollPart(p, type, up = 0) {
    const lk = (p ? this.rel(p, 'luck') * 0.3 : 0) + Math.min(0.6, (p ? this.age(p) : 0) * 0.035), q = this.R(), t = type || (q < 0.36 ? 'block' : q < 0.44 ? 'wheel' : q < 0.76 ? 'weapon' : 'util'), any = (L) => L[Math.floor(this.R() * L.length)];
    if (t === 'block') { const k = this.R() < 0.25 + lk ? (this.R() < lk ? 'steel' : 'iron') : 'frame'; return { k, lv: 1, n: k === 'frame' ? 4 : 2 }; }
    if (t === 'wheel') return { k: this.R() < 0.3 + lk ? 'tread' : 'wheel', lv: 1, n: 2 };
    const L = t === 'weapon' ? WEAPONS : UTILS, own = p ? [...p.parts.values()].map((o) => o.k).filter((k) => L.includes(k)) : []; let lv = 1 + up; if (this.R() < 0.06 + lk) lv++; if (this.R() < lk * 0.5) lv++;
    return { k: own.length && this.R() < 0.4 ? any(own) : any(L), lv: Math.min(lv, 4), n: 1 };
  }
  rollItem() { let r = this.R() * ITEM_KEYS.reduce((a, k) => a + ITEMS[k].w, 0); for (const k of ITEM_KEYS) if ((r -= ITEMS[k].w) < 0) return k; return 'mine'; }
  dropPart(p, x, z) { const q = this.rollPart(p); for (let i = 0; i < q.n; i++) this.drop({ t: 'part', k: q.k, lv: q.lv }, x, z, 1.5); }
  dropItem(x, z) { this.drop({ t: 'item', k: this.rollItem() }, x, z, 1.5); }
  // 랜덤상자: 줍는 즉시 열리고 결과만 화면에 알린다
  openBox(p, t) {
    const hi = t === 'hbox', L = [];
    for (let i = 0; i < (hi ? 3 : 1); i++) {
      const q = this.R();
      if (q < 0.55) { const o = this.rollPart(p, hi && i === 0 ? 'weapon' : null, hi ? 1 : 0); this.give(p, o.k, o.lv, o.n); L.push({ t: 'part', ...o }); }
      else if (q < 0.75) { const k = this.rollItem(), n = hi ? 2 : 1; p.items[k] = (p.items[k] || 0) + n; L.push({ t: 'item', k, n }); }
      else if (q < 0.94) { const v = Math.round((30 + this.R() * 50) * (1 + this.age(p) * 0.15) * (hi ? 1.6 : 1)); p.gold += v; L.push({ t: 'gold', n: v }); }
      else { const v = Math.ceil(need(p.n) * 0.3); L.push({ t: 'xp', n: v }); this.gainXp(p, v); }
    }
    p.dirty = true; this.toMe(p, { e: 'loot', box: t, L }); log.info('PICK', { event: 'box', player: p.name, box: t, got: L.map((o) => `${o.k || o.t}${o.lv ? `:${o.lv}` : ''}x${o.n}`).join(','), time: this.time });
  }
  // ───────────── 무기
  blast(p, x, z, r, dmg, o = {}) {
    for (const [m, e] of [...this.near(x, z, r)]) { const a = Math.atan2(m.x - x, m.z - z); this.hitMob(m, dmg * (e > r * 0.6 ? 0.75 : 1), p, { ...o, dx: Math.sin(a), dz: Math.cos(a) }); }
    for (const q of this.players) if (q !== p && q.state === 'alive' && this.edge(q, x, z) < r) for (let i = 0; i < 2; i++) this.hitCar(q, x, z, dmg * 0.5, p, o);
  }
  target(p, x, z, r) {
    let b = null, bd = r;
    for (const [m, e] of this.near(x, z, r)) if (e < bd) { bd = e; b = m; }
    for (const q of this.players) if (q !== p && q.state === 'alive' && !q.safe && q.zone === p.zone) { const e = Math.max(0, this.edge(q, x, z)); if (e < r && e - 5 < bd) { bd = e - 5; b = q; } }
    return b;
  }
  after(t, f) { this.later.push({ t: this.time + t, f }); }
  strike(p, t, dmg, o) { if (t.parts) this.hitCar(t, o.x, o.z, dmg, p, o); else this.hitMob(t, dmg, p, o); }
  // 발사탄수 강화: 추가 탄은 다른 적을 고르거나 조금 벌려 쏜다(위력 70%)
  fire(p, q) {
    const ok = this.fireOne(p, q, 0), n = p.st.proj, k = q.k;
    if (ok && n > 0 && (k === 'mg' || k === 'cannon' || k === 'ballista')) for (let i = 1; i <= n; i++) this.fireOne(p, q, i);
    return ok;
  }
  fireOne(p, q, ex) {
    const d = PARTS[q.k], st = p.st, ev = q.evo ? 1.5 : 1, np = st.proj, dmg = d.dmg * lvMul(q.lv) * ev * (ex ? 0.7 : 1) * (q.k === 'flame' || q.k === 'saw' || q.k === 'frost' ? 1 + np * 0.25 : 1), ar = st.area * (q.evo ? 1.2 : 1), [x, z] = this.world(p, q.x, q.z), y = q.y + 1.2;
    const short = q.k === 'saw' || q.k === 'frost' || q.k === 'flame', range = d.range * (short ? ar : st.range);
    if (q.k === 'saw') {
      let hit = false;
      for (const [m] of [...this.near(x, z, range)]) { const a = Math.atan2(m.x - p.x, m.z - p.z); this.hitMob(m, dmg, p, { kb: 2.5, dx: Math.sin(a), dz: Math.cos(a) }); hit = true; }
      for (const o of this.players) if (o !== p && o.state === 'alive' && this.edge(o, x, z) < range) { this.hitCar(o, x, z, dmg, p); hit = true; }
      if (hit) this.fx('spark', x, z, { y });
      return true;
    }
    let t = this.target(p, x, z, range); if (!t) return false;
    if (ex && !t.parts) { const L0 = [...this.near(x, z, range)]; if (L0.length > 1) t = L0[Math.floor(this.R() * L0.length)][0]; }
    const fan = ex && q.k === 'ballista' ? (ex % 2 ? 1 : -1) * Math.ceil(ex / 2) * 0.16 : 0, D0 = Math.hypot(t.x - x, t.z - z), A0 = Math.atan2(t.x - x, t.z - z) + fan, dx = Math.sin(A0) * D0, dz = Math.cos(A0) * D0, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, o = { dx: ux, dz: uz, x, z }; q.aim = Math.atan2(ux, uz);
    const shot = (k, tx, tz, e = {}) => this.fx('shot', x, z, { k, y: r1(y), tx: r1(tx), tz: r1(tz), who: p.id, i: key(q.x, q.y, q.z), v: q.evo ? 1 : 0, ...e });
    if (q.k === 'mg') { shot('mg', t.x, t.z); this.after(L / 60, () => this.strike(p, t, dmg, { ...o, kb: 1.5 })); }
    else if (q.k === 'cannon') { const f = L / 26, tx = t.x + (t.vx || 0) * f, tz = t.z + (t.vz || 0) * f; shot('cannon', tx, tz, { t: r2(f) }); this.after(f, () => { this.fx('boom', tx, tz, { r: r1(d.r * ar) }); this.blast(p, tx, tz, d.r * ar, dmg, { kb: 9, air: true }); }); }
    else if (q.k === 'ballista') {
      const E = range; shot('ballista', x + ux * E, z + uz * E);
      for (const [m] of [...this.near(x + ux * E / 2, z + uz * E / 2, E / 2)]) { const a = m.x - x, b = m.z - z, f = a * ux + b * uz, s = Math.abs(a * uz - b * ux); if (f > 0 && f < E && s < m.r + 0.55 * ar) this.after(f / 55, () => this.hitMob(m, dmg, p, { ...o, kb: 6 })); }
      if (t.parts) this.after(L / 55, () => this.hitCar(t, x, z, dmg, p));
    } else if (q.k === 'flame') {
      shot('flame', x + ux * range, z + uz * range, { r: r1(range) });
      for (const [m, e] of [...this.near(x, z, range)]) if (e < 1 || Math.abs(wrap(Math.atan2(m.x - x, m.z - z) - q.aim)) < 0.5) this.hitMob(m, dmg, p, { ...o, kb: 0.8 });
      if (t.parts) this.hitCar(t, x, z, dmg, p);
    } else if (q.k === 'tesla') {
      const pts = [], seen = new Set(); let c = t, cx = x, cz = z;
      for (let i = 0; c && i < d.n + np * 2 + Math.floor((q.lv - 1) / 2) + (q.evo ? 5 : 0); i++) {
        seen.add(c); pts.push(r1(c.x), r1(c.z)); this.strike(p, c, dmg * 0.9 ** i, o); cx = c.x; cz = c.z; c = null; let bd = 6.5 * ar;
        for (const [m, e] of this.near(cx, cz, bd)) if (!seen.has(m) && e < bd) { bd = e; c = m; }
      }
      this.fx('bolt', x, z, { y: r1(y), pts, i: key(q.x, q.y, q.z), who: p.id });
    } else if (q.k === 'missile') {
      const L2 = [...this.near(x, z, range)].map((e) => e[0]), n = d.n + np + (q.lv > 2 ? 1 : 0) + (q.evo ? 4 : 0);
      for (let i = 0; i < n; i++) { const m = t.parts && i % 2 === 0 ? t : L2.length ? L2[Math.floor(this.R() * L2.length)] : t, f = 0.5 + i * 0.07 + Math.hypot(m.x - x, m.z - z) / 40, tx = m.x, tz = m.z; shot('missile', tx, tz, { t: r2(f) }); this.after(f, () => { this.fx('boom', tx, tz, { r: r1(d.r * ar) }); this.blast(p, tx, tz, d.r * ar, dmg, { kb: 5 }); }); }
    } else if (q.k === 'frost') { this.fx('frost', x, z, { r: r1(range) }); this.blast(p, x, z, range, dmg, { slow: q.evo ? 3.2 : 1.8 }); }
    return true;
  }
  stepUlt(p, dt) {
    const base = 9 + p.power * 0.14;
    if ((p.ultOn -= dt) <= 0) { p.ultOn = 0; this.fx('meteor', p.x, p.z, { r: 15 }); this.blast(p, p.x, p.z, 15, base * 4, { kb: 16, air: true, ult: true }); return; }
    if ((p.ultN -= dt) > 0) return; p.ultN = 0.15;
    const o = { kb: 5, ult: true };
    if (p.cls === 'warrior') { this.fx('spin', p.x, p.z, { r: 9, who: p.id }); this.blast(p, p.x, p.z, 9, base, o); }
    else if (p.cls === 'mage') { for (let i = 0; i < 3; i++) { const a = this.R() * TAU, r = this.R() * 14, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; this.fx('star', x, z, { r: 4 }); this.after(0.3, () => this.blast(p, x, z, 4, base * 1.1, o)); } }
    else { const a = this.R() * TAU; for (let i = 0; i < 8; i++) { const b = a + (i * TAU) / 8, ux = Math.sin(b), uz = Math.cos(b); this.fx('shot', p.x, p.z, { k: 'ballista', y: 1.6, tx: r1(p.x + ux * 20), tz: r1(p.z + uz * 20), who: p.id, i: '', v: 1 }); for (const [m] of [...this.near(p.x + ux * 10, p.z + uz * 10, 10)]) { const s = Math.abs((m.x - p.x) * uz - (m.z - p.z) * ux); if (s < m.r + 1) this.hitMob(m, base * 1.2, p, { ...o, dx: ux, dz: uz }); } } if (this.pvp) this.blast(p, p.x, p.z, 0.1, 0.1, o); }
  }

  // ───────────── 한 틱
  step(dt = TICK) {
    this.tick++; this.time += dt;
    for (const p of this.players) if (p.state !== 'alive' && p.bot && this.time - p.diedT > RULES.botBack) this.respawn(p.id);
    if (!this.king && this.time >= this.kingT) { this.king = this.addMob('king', 0, 45, RULES.kingAt / 60 + this.kingN * 8); this.king.mhp = this.king.hp = Math.round(MOBS.king.hp * this.D.mob * 30 * (1 + this.kingN * 1.5)); this.msg(null, '맵 중앙 부근에 폐허의 왕이 깨어났습니다! 가장 큰 피해를 준 사람이 왕관과 보물을 얻습니다', 'big'); log.info('WORLD', { event: 'king', hp: this.king.hp }); }
    this.grid.clear(); for (const m of this.mobs) { const h = ck(m.x, m.z), L = this.grid.get(h); if (L) L.push(m); else this.grid.set(h, [m]); }
    for (const p of this.players) if (p.state === 'alive') { while (p.ups > 0) this.levelBonus(p); this.stepCar(p, dt); }
    this.bump(); this.stepObjs(dt);
    for (const m of this.mobs) if (!m.dead) this.stepMob(m, dt);
    if (this.later.length) { const now = this.later.filter((l) => l.t <= this.time); if (now.length) { this.later = this.later.filter((l) => l.t > this.time); for (const l of now) l.f(); } }
    this.stepDrops(dt);
    if (this.tick % 15 === 0) { this.spawn(); this.gateTick(); if (this.tick % 300 === 0) this.fillMap(); }
    this.mobs = this.mobs.filter((m) => !m.dead);
  }
  gateTick() {
    for (const g of [...this.gates]) {
      if (g.cleared && this.time - g.cleared > 40) for (const p of this.players) if (p.zone === g.id && p.state === 'alive') { p.x = g.cx; p.z = -RULES.arenaR + 5; this.enter(p); this.msg(p, '던전이 무너져 밖으로 나왔습니다', 'info'); }
      if (!g.cleared || this.time - g.cleared < 8 || this.players.some((p) => p.zone === g.id && p.state === 'alive')) continue;
      this.gates.splice(this.gates.indexOf(g), 1); this.drops = this.drops.filter((d) => Math.abs(d.x - g.cx) > 100);
      this.addGate(Math.floor(this.R() * (1 + clamp(Math.floor(Math.max(0, ...this.players.filter((p) => p.state === 'alive').map((p) => this.age(p))) / 3.2), 0, 3))));   // 가장 오래 산 유저까지 모든 등급이 섞인다
    }
  }
  stepCar(p, dt) {
    const st = p.st;
    if (p.bot) think(this, p, dt);
    if (p.foot) return this.stepFoot(p, dt);
    p.boost -= dt; p.boostCd -= dt;
    if (this.time - p.hurtT > RULES.regenWait) { for (const q of p.parts.values()) if (q.hp < q.mhp) q.hp = Math.min(q.mhp, q.hp + q.mhp * RULES.regen * dt); p.shield = Math.min(st.shield, p.shield + st.shield * 0.25 * dt); }
    if (st.repair) this.mend(p, st.repair * dt);
    // 주행: 원하는 방향으로 차를 돌리고 앞바퀴 힘으로 나아간다. 옆 미끄러짐은 서서히 준다
    let { mx, mz } = p.inp; const mag = p.build ? 0 : Math.min(1, Math.hypot(mx, mz)), s = Math.sin(p.a), c = Math.cos(p.a);
    let f = p.vx * s + p.vz * c, l = p.vx * c - p.vz * s, want = 0; const top = st.top * (p.boost > 0 ? 1.9 + st.boost : 1);
    if (mag > 0.1) {
      const df = wrap(Math.atan2(mx, mz) - p.a); p.a = wrap(p.a + clamp(df, -st.turn * dt, st.turn * dt) + st.pull * dt * (Math.abs(f) / 10));
      want = top * mag * Math.max(0.3, Math.cos(df));
    }
    const acc = (p.boost > 0 ? 60 : want > f ? 16 : 22) * clamp(20 / st.mass, 0.5, 1.3); f += clamp(want - f, -acc * dt, acc * dt); l *= Math.exp(-6 * dt);
    const s2 = Math.sin(p.a), c2 = Math.cos(p.a); p.vx = s2 * f + c2 * l; p.vz = c2 * f - s2 * l; p.f = f;
    p.x += p.vx * dt; p.z += p.vz * dt; this.wall(p, p.zone, 2);
    // 충돌: 늘 밀어내지만, 피해는 무게가 ramMass 이상일 때만 속도와 무게에 비례해 준다
    const sp = Math.hypot(p.vx, p.vz), B = p.b, heavy = st.mass >= RULES.ramMass;
    for (const [m] of [...this.near(p.x, p.z, p.rad + 1)]) {
      const [a, b] = this.local(p, m.x, m.z), x0 = B.x0 - 0.5 - m.r * 0.8, x1 = B.x1 + 0.5 + m.r * 0.8, z0 = B.z0 - 0.5 - m.r * 0.8, z1 = B.z1 + 0.5 + m.r * 0.8;
      if (a < x0 || a > x1 || b < z0 || b > z1) continue;
      if (heavy && sp > 5 && this.time > m.ramT) {
        m.ramT = this.time + 0.35; const q = Math.atan2(m.x - p.x, m.z - p.z);
        this.hitMob(m, sp * 1.7 * st.ram * Math.sqrt(st.mass / 20) * (p.boost > 0 ? 1.8 : 1) * (1 + p.n * 0.06), p, { kb: sp * 1.1, dx: Math.sin(q), dz: Math.cos(q), air: sp > 10 }); this.fx('ram', m.x, m.z);
        if (m.d.boss) { p.vx *= 0.6; p.vz *= 0.6; }
      }
      let [na, nb] = [a, b]; const e = [a - x0, x1 - a, b - z0, z1 - b], i = e.indexOf(Math.min(...e)); if (i === 0) na = x0; else if (i === 1) na = x1; else if (i === 2) nb = z0; else nb = z1;
      if (m.d.boss) { const [wx, wz] = this.world(p, na, nb); p.x += (m.x - wx) * 0.5; p.z += (m.z - wz) * 0.5; } else [m.x, m.z] = this.world(p, na, nb);
    }
    if (p.ultOn > 0) this.stepUlt(p, dt);
    if (p.safe) { if (p.build || st.mass) for (const q of p.parts.values()) q.hp = Math.min(q.mhp, q.hp + q.mhp * 0.05 * dt); return; }   // 간이 안전구역 안에서는 서로 공격하지 못한다
    for (const q of p.guns) { if ((q.cd -= dt * st.rate * q.rate) > 0) continue; q.cd = this.fire(p, q) ? PARTS[q.k].cd : 0.12; if (p.state !== 'alive') return; }
  }
  // 안전구역: 아바타로 걷고 뛴다. 기지는 정비대에서 저절로 수리된다
  stepFoot(p, dt) {
    const { mx, mz } = p.inp, g = Math.min(1, Math.hypot(mx, mz)), on = !p.build && g > 0.1;
    if (on) p.a = wrap(p.a + clamp(wrap(Math.atan2(mx, mz) - p.a), -14 * dt, 14 * dt));
    p.vx += ((on ? mx * 8.5 : 0) - p.vx) * Math.min(1, dt * 14); p.vz += ((on ? mz * 8.5 : 0) - p.vz) * Math.min(1, dt * 14); p.x += p.vx * dt; p.z += p.vz * dt;
    if (p.jy > 0 || p.jv > 0) { p.jv -= 26 * dt; p.jy += p.jv * dt; if (p.jy <= 0) p.jy = p.jv = 0; }
    p.x = clamp(p.x, LOUNGE.cx - LOUNGE.hx, LOUNGE.cx + LOUNGE.hx); p.z = clamp(p.z, -LOUNGE.hz, LOUNGE.hz);
    for (const [x, z, r] of [[...LOUNGE.shop, 3.2], ...LOUNGE.pads.map((q) => [...q, 3.4])]) { const a = p.x - LOUNGE.cx - x, b = p.z - z, d = Math.hypot(a, b) || 0.01; if (d < r) { p.x = LOUNGE.cx + x + (a / d) * r; p.z = z + (b / d) * r; } }
    for (const q of p.parts.values()) if (q.hp < q.mhp) q.hp = Math.min(q.mhp, q.hp + q.mhp * 0.3 * dt); p.shield = p.st.shield;
    const t0 = p.loungeT; p.loungeT -= dt; if (t0 > 15 && p.loungeT <= 15) this.msg(p, '15초 뒤 안전구역에서 나갑니다', 'warn');
    if (p.loungeT <= 0) this.leaveLounge(p);
  }
  bump() {
    const L = this.players.filter((p) => p.state === 'alive');
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], R = Math.min(a.rad, 3) + Math.min(b.rad, 3), d = Math.hypot(a.x - b.x, a.z - b.z) || 0.01; if (d > R || a.zone !== b.zone || a.foot || b.foot) continue;
      const ux = (b.x - a.x) / d, uz = (b.z - a.z) / d, v = (a.vx - b.vx) * ux + (a.vz - b.vz) * uz, k = b.st.mass / (a.st.mass + b.st.mass), o = R - d;
      a.x -= ux * o * k; a.z -= uz * o * k; b.x += ux * o * (1 - k); b.z += uz * o * (1 - k);
      if (v > 3) {
        const hit = (p, q, m) => p.st.mass >= RULES.ramMass && this.hitCar(q, p.x, p.z, v * 7 * p.st.ram * m * (p.boost > 0 ? 1.8 : 1), p);
        hit(a, b, 1 - k); hit(b, a, k); a.vx -= ux * v * k * 1.3; a.vz -= uz * v * k * 1.3; b.vx += ux * v * (1 - k) * 1.3; b.vz += uz * v * (1 - k) * 1.3; this.fx('ram', (a.x + b.x) / 2, (a.z + b.z) / 2, { big: 1 });
      }
    }
  }
  wall(o, zone, r) {
    if (!zone) { const h = RULES.half - r; o.x = clamp(o.x, -h, h); o.z = clamp(o.z, -h, h); return; }
    const g = this.gates.find((q) => q.id === zone); if (!g) return;
    const a = o.x - g.cx, b = o.z - g.cz, d = Math.hypot(a, b), R = RULES.arenaR - r; if (d > R) { o.x = g.cx + (a / d) * R; o.z = g.cz + (b / d) * R; }
    for (const [x, z, q] of g.pillars) { const u = o.x - x, v = o.z - z, e = Math.hypot(u, v) || 0.01; if (e < q + r) { o.x = x + (u / e) * (q + r); o.z = z + (v / e) * (q + r); } }
  }
  // 몬스터는 유저를 쫓지 않는다. 태어난 자리 둘레(7칸)를 돌아다니고, 공격 범위에 들어온 유저만 공격한다
  stepMob(m, dt) {
    if (!m.tg || m.tg.state !== 'alive' || m.tg.zone !== m.zone || (this.tick + m.id) % 10 === 0) {
      m.tg = null; let bd = m.d.boss ? 22 : m.d.shoot ? m.d.shoot + 4 : 10, far = true;
      for (const p of this.players) if (p.state === 'alive' && p.zone === m.zone) { const d = Math.hypot(p.x - m.x, p.z - m.z); if (d < 60) far = false; if (d < bd) { bd = d; m.tg = p; } }
      m.far = far;
    }
    if (m.far && Math.abs(m.kx) + Math.abs(m.kz) < 0.4 && m.k !== 'king') return;                     // 아무도 못 보는 몬스터는 쉬게 해 계산을 줄인다
    m.air = Math.max(0, m.air - dt); m.slow -= dt;
    if (Math.abs(m.kx) + Math.abs(m.kz) > 0.4) { const n = Math.hypot(m.kx, m.kz); if (n > 22) { m.kx *= 22 / n; m.kz *= 22 / n; } m.x += m.kx * dt; m.z += m.kz * dt; const f = Math.exp(-6 * dt); m.kx *= f; m.kz *= f; }
    if (m.stun > 0) { m.stun -= dt; this.wall(m, m.zone, m.r); return; }
    m.cd -= dt; m.wt -= dt;
    if (m.wt <= 0) { m.wt = 2.5 + this.R() * 4; const a = this.R() * TAU, r = this.R() * 7; m.wx = m.hx + Math.sin(a) * r; m.wz = m.hz + Math.cos(a) * r; }
    const dx = m.wx - m.x, dz = m.wz - m.z, L = Math.hypot(dx, dz), v = L > 0.5 ? (m.d.spd * 0.45 * (m.slow > 0 ? 0.4 : 1) * (0.88 + m.seed * 0.24)) / L : 0; let a = 0, b = 0;
    for (const o of this.grid.get(ck(m.x, m.z)) || []) if (o !== m) { const u = m.x - o.x, w = m.z - o.z, q = u * u + w * w, R = m.r + o.r; if (q < R * R && q > 1e-4) { const t = 0.7 / Math.sqrt(q); a += u * t; b += w * t; } }
    m.x += (dx * v + clamp(a, -3, 3)) * dt; m.z += (dz * v + clamp(b, -3, 3)) * dt; this.wall(m, m.zone, m.r);
    const p = m.tg; if (!p) return; const e = this.edge(p, m.x, m.z), shoot = m.d.shoot;
    if (m.cd > 0) return;
    if (m.k === 'king' || (m.d.boss && (e > 3 || m.d.ring))) return this.bossAct(m, p, e);
    if (shoot ? e < shoot : e < m.r + 0.6) {
      m.cd = shoot ? 2.4 : 1.1;
      if (shoot) this.lob(m, p.x + p.vx * 0.5 + (this.R() - 0.5) * 2, p.z + p.vz * 0.5 + (this.R() - 0.5) * 2, 1.3, m.atk, 16);
      else { this.fx('bite', m.x, m.z, { id: m.id }); this.hitCar(p, m.x, m.z, m.atk, null); }
    }
  }
  lob(m, x, z, r, dmg, spd) {
    const t = Math.max(0.45, Math.hypot(x - m.x, z - m.z) / spd);
    this.fx('lob', m.x, m.z, { k: m.k, tx: r1(x), tz: r1(z), t: r2(t), r });
    this.after(t, () => { for (const p of this.players) if (p.state === 'alive' && p.zone === m.zone && this.edge(p, x, z) < r) this.hitCar(p, x, z, dmg, null); });
  }
  bossAct(m, p, e) {
    if (e > 34) { m.cd = 0.5; return; }
    const king = m.k === 'king'; m.cd = king ? 2 : 3.2; const q = this.R();
    if ((king && q < 0.35) || (m.d.ring && q < 0.5)) { const a = this.R() * TAU; for (let i = 0; i < 14; i++) for (const r of king ? [7, 13] : [8]) this.lob(m, m.x + Math.sin(a + i * TAU / 14 + r) * r, m.z + Math.cos(a + i * TAU / 14 + r) * r, 2, m.atk, 11); }
    else if (king && q < 0.55) for (let i = 0; i < 8; i++) this.addMob(this.pickMob(9), m.x + Math.sin(i) * 5, m.z + Math.cos(i) * 5, 10);
    else for (let i = 0; i < (king ? 5 : 2); i++) this.lob(m, p.x + p.vx * 0.6 + (this.R() - 0.5) * i * 5, p.z + p.vz * 0.6 + (this.R() - 0.5) * i * 5, king ? 3 : 2.4, m.atk, 15);
  }
  stepDrops(dt) {
    for (const d of this.drops) {
      d.ttl -= dt; d.wait -= dt; if (d.wait > 0) continue;
      if (d.to && d.to.state !== 'alive') d.to = null;
      if (!d.to) for (const p of this.players) if (p.state === 'alive' && !p.foot && Math.abs(p.x - d.x) < 30 && !(d.own === p.id && this.time < d.lock)) { const q = Math.hypot(p.x - d.x, p.z - d.z); if (q < p.st.magnet + 1.5) { d.to = p; d.v0 = 8; break; } }
      if (d.to) { const p = d.to, a = p.x - d.x, b = p.z - d.z, q = Math.hypot(a, b); d.v0 = (d.v0 || 10) + 60 * dt; if (q < 1.6 || q < d.v0 * dt) { d.ttl = 0; this.collect(p, d); } else { d.x += (a / q) * d.v0 * dt; d.z += (b / q) * d.v0 * dt; } }
    }
    this.drops = this.drops.filter((d) => d.ttl > 0);
  }

  // ───────────── 입력
  setInput(id, m) { const p = this.players[id]; if (!p || p.bot) return; const f = (v) => (Number.isFinite(v) ? clamp(v, -1, 1) : 0); p.inp = { mx: f(m.mx), mz: f(m.mz) }; }
  setBot(id, on) { const p = this.players[id]; if (p) { p.bot = on; p.build = false; p.inp = { mx: 0, mz: 0 }; p.dirty = true; } }
  watch(id, t) { const p = this.players[id]; if (p && p.state !== 'alive' && this.players[t]?.state === 'alive') p.watch = t; }
  shopBuy(p, m) {
    const pay = (c) => { if (p.gold < c) return false; p.gold -= c; return true; }, k = String(m.k);
    if (m.s === 'item' && Object.hasOwn(ITEMS, k)) { if (!pay(ITEMS[k].cost)) return '돈이 부족합니다'; p.items[k] = (p.items[k] || 0) + 1; }
    else if (m.s === 'box' && Object.hasOwn(BOXES, k)) { if (!pay(BOXES[k].cost)) return '돈이 부족합니다'; this.openBox(p, k); }
    else if (m.s === 'part') { const q = p.stock[m.i]; if (!q) return '이미 팔린 물건입니다'; if (!pay(partCost(q.k, q.lv))) return '돈이 부족합니다'; p.stock[m.i] = null; this.give(p, q.k, q.lv); }
    else if (m.s === 'mat' && Object.hasOwn(PARTS, k) && PARTS[k].cost) { if (!pay(PARTS[k].cost)) return '돈이 부족합니다'; this.stockUp(p, k, 1, 1); }
    else return '없는 물건입니다';
    log.info('SHOP', { event: 'buy', player: p.name, kind: m.s, item: k, left: p.gold }); return true;
  }
  cmd(id, m) {
    const p = this.players[id];
    if (!p || p.state !== 'alive' || !Object.hasOwn(COMMANDS, String(m.c))) return false;
    const r = COMMANDS[m.c](this, p, m);
    if (typeof r === 'string') { this.msg(p, r, 'bad'); this.toMe(p, { e: 'deny' }); log.debug('BUILD', { event: 'rejected', player: p.name, cmd: m.c, reason: r }); return false; }
    p.dirty = true; return r !== false;
  }

  // ───────────── 사건과 스냅샷
  fx(e, x, z, o = {}) { this.events.push({ e, x: r1(x), z: r1(z), ...o }); }
  msg(p, m, k = 'info') { this.events.push({ e: 'msg', m, k, to: p ? p.id : -1 }); }
  toMe(p, o) { this.events.push({ ...o, to: p.id }); }
  flushEvents() { this.events.length = 0; }
  // 곧 부서질 부품의 번호(차체 전송 순서). 없으면 0
  lowParts(p) { let L = 0, i = 0; for (const q of p.parts.values()) { if (q.hp < q.mhp * RULES.lowHp && PARTS[q.k].type !== 'wheel') (L ||= []).push(i); i++; } return L; }
  snapshot(id, full) {
    const me = this.players[id], v = me.state === 'alive' ? me : this.players[me.watch] || me, X = v.x, Z = v.z, inR = (o, r) => Math.abs(o.x - X) < r && Math.abs(o.z - Z) < r;
    if (full) me.seen = {};
    const s = { t: 'snap', time: r2(this.time), cam: v.id, kt: r1(this.kingT), P: [], M: [], D: [], B: [], ev: [] };
    for (const p of this.players) {
      const near = p.state === 'alive' && p.zone === v.zone && inR(p, 66), c = this.core(p);
      s.P.push([p.id, r2(p.x), r2(p.z), r2(p.a), p.state === 'alive' ? 1 : 0, r2(Math.max(0, c.hp / c.mhp)), p.power, p.zone, (p.boost > 0 ? 1 : 0) | (p.ultOn > 0 ? 2 : 0) | (p.shield > 1 ? 4 : 0) | (p.build ? 8 : 0) | (p.foot ? 32 : 0) | (p.safe ? 64 : 0), r1(p.foot ? p.jy : p.f || 0), p.ver, p.kills, p.n + 1, near ? this.lowParts(p) : 0]);
      if (near && me.seen[p.id] !== p.ver) { me.seen[p.id] = p.ver; s.B.push([p.id, p.ver, [...p.parts.values()].map((q) => [q.x, q.y, q.z, PART_KEYS.indexOf(q.k), q.lv, q.evo ? 1 : 0]), p.parts.body]); }
    }
    for (const m of this.mobs) if (m.zone === v.zone && inR(m, 56)) s.M.push([m.id, MOB_KEYS.indexOf(m.k), r1(m.x), r1(m.z), r2(m.hp / m.mhp), (m.elite ? 1 : 0) | (m.slow > 0 ? 2 : 0) | (m.stun > 0 ? 4 : 0), r2(m.air)]);
    for (const d of this.drops) if (inR(d, 46)) s.D.push([d.id, PICKUPS.indexOf(d.t), r1(d.x), r1(d.z), d.t === 'part' ? PART_KEYS.indexOf(d.k) : d.t === 'item' ? ITEM_KEYS.indexOf(d.k) : d.v > 3 ? 1 : 0, d.own === id && this.time < d.lock ? 1 : 0]);
    s.O = v.zone ? [] : this.objs.filter((o) => inR(o, 58)).map((o) => [o.id, OBJS.indexOf(o.t), o.x, o.z, o.r, o.own, o.k ? MOB_KEYS.indexOf(o.k) : -1, o.ttl < 1e6 ? Math.ceil(o.ttl) : 0]);
    let n = 0; for (const e of this.events) if (e.to === undefined ? (!e.zone && e.zone !== 0 ? true : e.zone === v.zone) && inR(e, 45) && (e.e !== 'hit' || n++ < 50) : e.to === id || e.to < 0) s.ev.push(e);
    s.my = { life: r1(this.age(me) * 60), cr: Math.round(this.core(me).hp), cm: Math.round(this.core(me).mhp), sh: Math.round(me.shield), sm: Math.round(me.st.shield), xp: r2(me.xp / need(me.n)), gold: Math.floor(me.gold), lt: Math.ceil(me.loungeT), safe: me.safe, ult: Math.floor(me.ult), bc: r1(Math.max(0, me.boostCd)), hits: this.time < me.hitsT ? me.hits : 0, ko: this.time < me.koT ? me.ko : 0, hp: [...me.parts.values()].map((q) => Math.round((q.hp / q.mhp) * 100)) };
    if (this.king && !this.king.dead) s.king = [r1(this.king.x), r1(this.king.z), r2(this.king.hp / this.king.mhp)];
    if (full || this.tick % 15 < 2) s.K = this.objs.filter((o) => o.t === 'mid' || o.t === 'boss').map((o) => [OBJS.indexOf(o.t), o.x, o.z]);
    if (full || this.tick % 15 < 2) s.G = this.gates.map((g) => ({ id: g.id, x: r1(g.x), z: r1(g.z), g: g.grade, th: g.theme, n: this.mobs.reduce((a, m) => a + (m.zone === g.id ? 1 : 0), 0), c: g.cleared ? 1 : 0, cx: g.cx, pl: g.pillars, who: this.players.filter((p) => p.zone === g.id && p.state === 'alive').map((p) => p.id) }));
    if (full || me.dirty) {
      me.dirty = false; const st = me.st;
      s.me = { cls: me.cls, state: me.state, n: me.n, power: me.power, inv: me.inv, relics: me.relics, items: me.items, stock: me.stock, body: me.parts.body, auto: me.auto, build: me.build, parts: [...me.parts.values()].map((q) => [q.x, q.y, q.z, q.k, q.lv, q.evo ? 1 : 0]),
        st: { mass: r1(st.mass), load: st.load, top: r1(st.top), pull: r2(st.pull), over: r2(st.over), dmg: r2(st.dmg), rate: r2(st.rate), range: r2(st.range), area: r2(st.area), proj: st.proj }, kills: me.kills, pk: me.pk, cleared: me.cleared, koBest: me.koBest, crowns: me.crowns, dealt: Math.round(me.dealt) };
      s.names = this.players.map((p) => ({ name: p.name, cls: p.cls, bot: p.bot }));
    }
    return s;
  }
}

const take = (g, p, k, lv) => { const h = `${k}:${lv}`; if ((p.inv[h] || 0) > 0) { g.stockUp(p, k, lv, -1); return true; } const c = Object.hasOwn(PARTS, k) && lv === 1 && PARTS[k].cost; if (c && p.gold >= c) { p.gold -= c; return true; } return false; };
const COMMANDS = {
  boost(g, p) { if (p.foot) { if (p.jy > 0) return false; p.jv = 9.5; return true; } if (p.boostCd > 0 || p.build) return false; p.boost = 0.7; p.boostCd = 5 * Math.max(0.35, 1 - p.st.boost); g.fx('boost', p.x, p.z, { who: p.id }); },
  ult(g, p) { if (p.ult < 100 || p.ultOn > 0 || p.build || p.safe) return false; p.ult = 0; p.ultOn = RULES.ultTime; p.ultN = 0; g.msg(p, `${CLASSES[p.cls].ult}!`, 'big'); g.fx('level', p.x, p.z); log.info('COMBAT', { event: 'ultimate', player: p.name, time: g.time, power: p.power }); },
  use: (g, p) => g.use(p),
  buy(g, p, m) { return p.foot ? g.shopBuy(p, m) : '상점은 안전구역에 있습니다'; },
  sell(g, p, m) { const h = `${m.k}:${Number(m.lv)}`; if (!p.foot || !Object.hasOwn(p.inv, h)) return false; const v = Math.floor(partCost(m.k, Number(m.lv)) * RULES.sell); g.stockUp(p, m.k, Number(m.lv), -1); p.gold += v; log.info('SHOP', { event: 'sell', player: p.name, item: h, gold: v }); return true; },
  item(g, p, m) {
    const k = String(m.k); if (!Object.hasOwn(ITEMS, k) || !(p.items[k] > 0)) return false;
    if (p.zone && k !== 'repair') return '필드에서만 쓸 수 있습니다';
    const at = (d) => { const s = Math.sin(p.a), c = Math.cos(p.a); return { x: p.x + s * d, z: p.z + c * d, own: p.id }; }, back = -(p.rad + 2.5);
    if (k === 'repair') { for (const q of p.parts.values()) q.hp = Math.min(q.mhp, q.hp + q.mhp * 0.4); g.fx('level', p.x, p.z); }
    else if (k === 'safe') g.addObj('safe', { ...at(0), ttl: 20 }); else if (k === 'lava') g.addObj('lava', { ...at(back - 3), ttl: 25 }); else if (k === 'turret') g.addObj('turret', { ...at(back), ttl: 30 });
    else if (k === 'mine') for (const d of [-0.5, 0, 0.5]) { const s = p.a + d; g.addObj('mine', { x: p.x + Math.sin(s) * back * 1.2, z: p.z + Math.cos(s) * back * 1.2, own: p.id, ttl: 90 }); }
    else if (k === 'bundle') { const o = at(p.rad + 5); g.addObj('boss', { x: o.x, z: o.z, own: p.id }); }
    if (--p.items[k] <= 0) delete p.items[k]; g.msg(p, `${ITEMS[k].name} 사용`, 'good'); log.info('ITEM', { event: 'use', player: p.name, item: k, x: p.x, z: p.z, time: g.time });
  },
  build(g, p, m) { p.build = !!m.on; p.vx *= 0.3; p.vz *= 0.3; },
  auto(g, p, m) { p.auto = !!m.on; },
  // 코어 옮기기: 본체 크기의 정육면체 안에서만
  place(g, p, m) {
    if (m.k === 'core') { const c = g.core(p), why = whyNotCore(p.parts, m.x, m.y, m.z); if (why) return why; p.parts.delete(key(c.x, c.y, c.z)); c.x = m.x; c.y = m.y; c.z = m.z; p.parts.set(key(c.x, c.y, c.z), c); for (const o of loose(p.parts)) { p.parts.delete(key(o.x, o.y, o.z)); g.stockUp(p, o.k, o.lv, 1); } g.recalc(p); g.fx('place', p.x, p.z); return true; }
    const { k, x, y, z } = m, lv = Number(m.lv) || 1; if (!Object.hasOwn(PARTS, String(k)) || lv < 1 || lv > RULES.maxLv) return '알 수 없는 부품입니다';
    const on = p.parts.get(key(x, y, z));
    if (on && on.k === k && on.lv === lv && g.canFuse(k, lv)) { if (!take(g, p, k, lv)) return '부품이 부족합니다'; const a = p.auto; p.auto = false; g.levelUp(p, on); p.auto = a; return true; }
    const why = whyNot(p.parts, k, x, y, z); if (why) return why;
    if (!take(g, p, k, lv)) return PARTS[k].cost ? '돈이 부족합니다' : '보관함에 없는 부품입니다';
    p.parts.set(key(x, y, z), { x, y, z, k, lv, hp: RULES.placeHp }); g.recalc(p); g.fx('place', p.x, p.z);
  },
  remove(g, p, m) {
    if (PARTS[p.parts.get(key(m.x, m.y, m.z))?.k]?.type === 'wheel' && [...p.parts.values()].filter((q) => PARTS[q.k].type === 'wheel').length <= 4) return '바퀴는 최소 4개가 있어야 합니다. 새 바퀴를 먼저 다세요';
    const h = key(m.x, m.y, m.z), q = p.parts.get(h); if (!q || q.k === 'core') return q ? '코어는 뗄 수 없습니다' : false;
    if (q.hp < q.mhp * 0.35) return '많이 부서진 부품은 수리된 뒤에 뗄 수 있습니다';
    p.parts.delete(h); const off = loose(p.parts); g.stockUp(p, q.k, q.lv, 1);
    for (const o of off) { p.parts.delete(key(o.x, o.y, o.z)); g.stockUp(p, o.k, o.lv, 1); }
    g.recalc(p); if (off.length) g.msg(p, `이어진 부품 ${off.length}개도 보관함으로 옮겼습니다`, 'info');
  },
  // 보관함 부품을 모두 알맞은 자리에
  mountAll(g, p) {
    let n = 0; const ord = { block: 0, wheel: 1, weapon: 2, util: 3 };
    for (const h of Object.keys(p.inv).sort((a, b) => ord[PARTS[a.split(':')[0]].type] - ord[PARTS[b.split(':')[0]].type])) { const [k, lv] = h.split(':'); while ((p.inv[h] || 0) > 0 && g.mount(p, k, +lv)) { g.stockUp(p, k, +lv, -1); n++; } }
    g.msg(p, n ? `부품 ${n}개를 달았습니다` : '달 수 있는 자리가 없습니다', n ? 'good' : 'bad');
  },
  // 부서진 기본 블록·바퀴를 돈으로 복구
  rebuild(g, p, m) {
    let n = 0; for (let r = 0; r < 3; r++) for (const [k, x, y, z] of baseOf(p.parts)) if (!whyNot(p.parts, k, x, y, z) && take(g, p, k, 1)) { p.parts.set(key(x, y, z), { x, y, z, k, lv: 1, hp: RULES.placeHp }); n++; }
    if (n) g.recalc(p); if (!m.quiet) g.msg(p, n ? `차체 ${n}칸을 복구했습니다` : '복구할 곳이 없거나 돈이 부족합니다', n ? 'good' : 'info'); return n > 0;
  },
};
export { isFrame };
