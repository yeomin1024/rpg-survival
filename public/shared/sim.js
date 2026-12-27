// VERSION: v3.0.0 — 2026-12-27 — 이동 기지 전투, 부품 파괴·분리, 보급 카드, 폐허의 왕 (전면 재작성)
// 게임 규칙 엔진. 화면·통신을 모르며 서버와 브라우저(혼자 하기)가 같은 코드를 돌린다. 모든 난수는 시드에서 나온다.
import { TICK, RULES, PARTS, WEAPONS, UTILS, PART_KEYS, RELICS, RELIC_KEYS, CLASSES, MOBS, MOB_KEYS, GRADES, THEMES, PICKUPS, DIFF, need, mobHpMul, mobAtkMul, mobCount, isFrame, lvMul, partHp, josa } from './data.js';
import { key, whyNot, loose, autoSpot, BASE } from './build.js';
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
    this.time = 0; this.tick = 0; this.over = null; this.nid = 1; this.pvp = false; this.king = null;
    this.mobs = []; this.drops = []; this.later = []; this.events = []; this.gates = []; this.grid = new Map();
    const c = RULES.half * 0.62, at = [[-c, -c], [c, c], [c, -c], [-c, c]];
    this.players = slots.slice(0, RULES.maxPlayers).map((s, i) => this.addPlayer(i, s, at[i]));
    for (let i = 0; i < RULES.dungeons; i++) this.addGate([0, 0, 1, 1, 2][i]);
    log.info('INIT', { event: 'game_start', seed, difficulty: this.diff, players: this.players.map((p) => `${p.name}/${p.cls}${p.bot ? '/AI' : ''}`).join(','), dungeons: this.gates.length });
  }

  // ───────────── 유저와 차량
  addPlayer(id, s, [x, z]) {
    const cls = CLASSES[s.cls] ? s.cls : 'warrior';
    const p = { id, name: s.name, cls, bot: !!s.bot, state: 'alive', zone: 0, x, z, a: Math.atan2(-x, -z), vx: 0, vz: 0, inp: { mx: 0, mz: 0 },
      parts: new Map(), inv: {}, relics: {}, auto: true, build: false, scrap: 30, xp: 0, n: 0, picks: 0, rare: 0, cards: null, wasRare: false,
      shield: 0, hurtT: -99, inv0: 0, boost: 0, boostCd: 0, ult: 0, ultOn: 0, ultN: 0, hits: 0, hitsT: 0, ko: 0, koT: 0, koBest: 0, kills: 0, pk: 0, cleared: 0, dealt: 0,
      ver: 0, dirty: true, seen: {}, ai: {}, watch: id, back: null };
    p.parts.set(key(0, 0, 0), { x: 0, y: 0, z: 0, k: 'core', lv: 1, hp: 1 });
    for (const [k, a, b, c] of BASE) p.parts.set(key(a, b, c), { x: a, y: b, z: c, k, lv: 1, hp: 1 });
    this.recalc(p);
    for (const k of CLASSES[cls].start) this.give(p, k, 1);
    for (const q of p.parts.values()) q.hp = q.mhp;
    p.shield = p.st.shield;
    return p;
  }
  rel(p, k) { return (p.relics[k] || 0) * RELICS[k].v + (CLASSES[p.cls].mod[k] || 0); }

  // 조립이 바뀔 때만 부른다: 떨어진 부품 분리, 무게·출력·무기 목록 재계산
  recalc(p) {
    for (const q of loose(p.parts)) {
      p.parts.delete(key(q.x, q.y, q.z));
      const [wx, wz] = this.world(p, q.x, q.z);
      this.drop({ t: 'part', k: q.k, lv: q.lv }, wx, wz, 1.2); this.fx('loose', wx, wz, { k: q.k });
    }
    let mass = 0, cx = 0, pw = 20, load = 0, L = 0, W = 0, val = 0;
    const st = { range: 1 + this.rel(p, 'range'), rate: 1 + this.rel(p, 'rate'), dmg: 1 + this.rel(p, 'dmg'), area: 1 + this.rel(p, 'area'), ram: 1 + this.rel(p, 'ram'), shield: 0, repair: 0, magnet: 3.2, boost: 0, ultGain: 1 };
    const hull = 1 + this.rel(p, 'hull'), b = { x0: 0, x1: 0, z0: 0, z1: 0, y1: 0 };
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
  core(p) { return p.parts.get('0,0,0'); }

  // 부품 획득: 자동 장착이면 같은 등급과 합성하거나 알맞은 자리에 단다
  give(p, k, lv, n = 1) {
    for (let i = 0; i < n; i++) if (!(p.auto && this.mount(p, k, lv))) this.stock(p, k, lv, 1);
    p.dirty = true;
  }
  stock(p, k, lv, n) { const h = `${k}:${lv}`; p.inv[h] = (p.inv[h] || 0) + n; if (p.inv[h] <= 0) delete p.inv[h]; p.dirty = true; }
  canFuse(k, lv) { const t = PARTS[k].type; return lv < RULES.maxLv && (t === 'weapon' || t === 'util'); }
  mount(p, k, lv) {
    if (this.canFuse(k, lv)) {
      const q = [...p.parts.values()].find((u) => u.k === k && u.lv === lv);
      if (q) { this.levelUp(p, q); return true; }
    }
    // 바퀴가 버티는 무게를 넘으면 고철로 바퀴부터 늘린다. 그래도 무거우면 보관함에 둔다
    const d = PARTS[k], cap = d.type === 'block' ? 0.95 : 1.1;
    if (d.type !== 'wheel') {
      for (let i = 0; i < 3 && p.st.mass + d.m > p.st.load * (cap - 0.1) && p.scrap >= PARTS.wheel.cost; i++) { const w = autoSpot(p.parts, 'wheel'); if (!w) break; p.scrap -= PARTS.wheel.cost; p.parts.set(key(...w), { x: w[0], y: w[1], z: w[2], k: 'wheel', lv: 1, hp: 0.8 }); this.recalc(p); }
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
  enter(p) {
    if (p.zone) {
      const g = this.gates.find((q) => q.id === p.zone);
      if (g && Math.hypot(p.x - g.cx, p.z + RULES.arenaR - 5) > 6) return false;
      p.zone = 0; [p.x, p.z] = p.back; p.vx = p.vz = 0; p.inv0 = 2;
    } else {
      const g = this.gates.find((q) => !q.cleared && Math.hypot(q.x - p.x, q.z - p.z) < 6);
      if (!g) return false;
      p.back = [g.x, g.z + 5]; p.zone = g.id; p.x = g.cx; p.z = -RULES.arenaR + 5; p.a = 0; p.vx = p.vz = 0; p.inv0 = 2;
      log.info('WORLD', { event: 'gate_enter', player: p.name, id: g.id, power: p.power, rec: GRADES[g.grade].rec });
    }
    this.fx('portal', p.x, p.z); return true;
  }

  // ───────────── 몬스터
  addMob(k, x, z, min, o = {}) {
    const d = MOBS[k], el = o.elite ? 9 : 1, hp = Math.round(d.hp * mobHpMul(min) * this.D.mob * el);
    const m = { id: this.nid++, k, d, x, z, hp, mhp: hp, atk: d.atk * mobAtkMul(min) * this.D.mob * (o.elite ? 1.8 : 1), r: d.r * (o.elite ? 1.6 : 1), zone: o.zone || 0, elite: !!o.elite, cd: 0.5 + this.R(), slow: 0, stun: 0, air: 0, kx: 0, kz: 0, ramT: 0, dm: null, tg: null, seed: this.R(), min };
    this.mobs.push(m); return m;
  }
  pickMob(min) {
    let sum = 0; const L = MOB_KEYS.filter((k) => !MOBS[k].boss && MOBS[k].from <= min);
    for (const k of L) sum += MOBS[k].w; let r = this.R() * sum;
    for (const k of L) if ((r -= MOBS[k].w) < 0) return k; return L[0];
  }
  spawn() {
    const min = this.time / 60, alive = this.players.filter((p) => p.state === 'alive' && !p.zone), lim = RULES.half - 1;
    for (const p of alive) {
      let n = 0; for (const m of this.mobs) if (!m.zone && Math.abs(m.x - p.x) < 45 && Math.abs(m.z - p.z) < 45) n++;
      const lack = Math.min(14, Math.ceil(mobCount(min)) - n);
      if (lack > 0) {
        const a = Math.atan2(p.vx, p.vz) + (this.R() - 0.5) * 4, k = this.pickMob(min);   // 진행 방향에서 더 자주, 무리로 나온다
        for (let i = 0; i < lack; i++) { const q = a + (this.R() - 0.5) * 0.7, r = 24 + this.R() * 8; this.addMob(this.R() < 0.7 ? k : this.pickMob(min), clamp(p.x + Math.sin(q) * r, -lim, lim), clamp(p.z + Math.cos(q) * r, -lim, lim), min); }
      }
      p.eliteT = (p.eliteT ?? 40) - 0.5;
      if (p.eliteT <= 0) { p.eliteT = 45; const q = this.R() * TAU, big = min > 3 && this.R() < 0.4; this.addMob(big ? 'ogre' : this.pickMob(min), clamp(p.x + Math.sin(q) * 28, -lim, lim), clamp(p.z + Math.cos(q) * 28, -lim, lim), min * (big ? 0.8 : 1), { elite: !big }); }
    }
    for (const m of this.mobs) if (!m.zone && m.k !== 'king' && !alive.some((p) => Math.abs(p.x - m.x) < 60 && Math.abs(p.z - m.z) < 60)) m.dead = true;   // 아무도 없는 곳은 정리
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
    const big = m.elite || m.d.boss, xp = Math.max(1, Math.round(m.d.xp * (m.elite ? 8 : 1)));
    if (p) {
      p.kills++; p.ko = this.time < p.koT ? p.ko + 1 : 1; p.koT = this.time + RULES.koWait; p.koBest = Math.max(p.koBest, p.ko);
      const mend = this.rel(p, 'mend'); if (mend > 0) this.mend(p, mend);
      if (p.ko % RULES.koStep === 0) { this.drop({ t: 'chest' }, p.x + 3, p.z); this.msg(p, `${p.ko}마리 연속 격파! 보급 상자 획득`, 'big'); log.info('COMBAT', { event: 'ko_reward', player: p.name, ko: p.ko }); }
    }
    this.drop({ t: 'scrap', v: xp }, m.x, m.z, big ? 1 : 0);
    if (big) this.drop({ t: 'chest' }, m.x, m.z, 1);
    else { const q = this.R(); if (q < 0.006) this.drop({ t: 'heal' }, m.x, m.z); else if (q < 0.0085) this.drop({ t: 'magnet' }, m.x, m.z); else if (q < 0.0115) this.drop({ t: 'bomb' }, m.x, m.z); }
    if (m.k === 'king') this.crown(m);
    const g = m.zone && this.gates.find((q) => q.boss === m);
    if (g) {
      g.cleared = Math.max(this.time, 0.01); for (const o of this.mobs) if (o.zone === g.id && !o.dead) { o.dead = true; this.fx('die', o.x, o.z, { k: o.k }); this.drop({ t: 'scrap', v: o.d.xp }, o.x, o.z); }
      for (const q of this.players) if (q.zone === g.id && q.state === 'alive') { q.cleared++; q.rare += 1 + (g.grade > 1 ? 1 : 0); q.picks += 1 + (g.grade > 1 ? 1 : 0); this.deal(q); this.msg(q, '던전 정복! 고급 부품을 고르세요. 입구로 돌아가면 나갈 수 있습니다', 'big'); }
      log.info('WORLD', { event: 'gate_clear', id: g.id, by: p?.name || '-', time: this.time });
    }
  }
  mend(p, v) { let w = null; for (const q of p.parts.values()) if (q.hp < q.mhp && (!w || q.hp / q.mhp < w.hp / w.mhp)) w = q; if (w) w.hp = Math.min(w.mhp, w.hp + v); }

  // 차량이 맞으면 맞은 지점에서 가장 가까운 부품이 피해를 받는다
  hitCar(p, x, z, dmg, src, o = {}) {
    if (p.state !== 'alive' || p.inv0 > 0 || p.ultOn > 0) return;
    if (src) { if (!this.pvp || src === p) return; dmg *= RULES.pvpMul * src.st.dmg * (src.bot ? this.D.bot : 1) * (o.ult ? RULES.ultPvp : 1); src.ult = Math.min(100, src.ult + 0.4); p.last = src; p.lastT = this.time; }
    dmg *= Math.max(0.3, 1 - this.rel(p, 'armor')) * (p.build ? 0.5 : 1);
    p.hurtT = this.time; p.ult = p.ultOn > 0 ? p.ult : Math.min(100, p.ult + dmg * 0.04);
    if (p.shield > 0) { const a = Math.min(p.shield, dmg); p.shield -= a; dmg -= a; this.fx('shield', p.x, p.z, { who: p.id }); if (dmg <= 0) return; }
    const [lx, lz] = this.local(p, x, z); let w = null, bd = 1e9;
    for (const q of p.parts.values()) { const d = Math.hypot(q.x - lx, q.z - lz) + this.R() * 0.8 + (q.k === 'core' ? 1.2 : 0) + q.y * 0.15; if (d < bd) { bd = d; w = q; } }
    if (!w) return;
    w.hp -= dmg; const [wx, wz] = this.world(p, w.x, w.z);
    this.events.push({ e: 'hurt', x: r1(wx), z: r1(wz), y: w.y, v: Math.max(1, Math.round(dmg)), who: p.id, zone: p.zone, by: src ? src.id : -1 });
    if (w.hp > 0) return;
    if (w.k === 'core') return this.killCar(p, src || (this.time - (p.lastT ?? -99) < 8 ? p.last : null));
    p.parts.delete(key(w.x, w.y, w.z)); this.fx('break', wx, wz, { y: w.y, k: w.k, who: p.id });
    if (PARTS[w.k].type !== 'block') this.msg(p, `${josa(PARTS[w.k].name, '이', '가')} 부서졌습니다`, 'bad');
    this.recalc(p);
  }
  killCar(p, by) {
    p.state = 'dead'; p.cards = null; p.build = false; p.ultOn = 0; p.place = this.players.filter((q) => q.state === 'alive').length + 1;
    let n = 0;
    for (const q of p.parts.values()) if (q.k !== 'core' && this.R() < RULES.lootKeep) { n++; this.drop({ t: 'part', k: q.k, lv: q.lv }, p.x, p.z, 4); }
    for (const [h, c] of Object.entries(p.inv)) { const [k, lv] = h.split(':'); for (let i = 0; i < Math.min(c, 6); i++) { n++; this.drop({ t: 'part', k, lv: +lv }, p.x, p.z, 4); } }
    this.drop({ t: 'scrap', v: Math.max(10, Math.round(p.scrap * 0.5)) }, p.x, p.z, 2); this.drop({ t: 'chest' }, p.x, p.z, 2);
    this.fx('meteor', p.x, p.z, { r: 8 });
    if (by && by !== p) { by.pk++; by.dirty = true; }
    this.msg(null, by && by !== p ? `${by.name}, ${josa(p.name, '을', '를')} 격파! 부품이 쏟아졌습니다` : `${p.name}의 코어가 파괴되었습니다`, 'warn');
    p.watch = this.players.find((q) => q.state === 'alive')?.id ?? p.id; p.dirty = true;
    log.info('COMBAT', { event: 'vehicle_destroyed', player: p.name, by: by?.name || 'monster', time: this.time, power: p.power, kills: p.kills, dropped: n });
    const L = this.players.filter((q) => q.state === 'alive'); if (L.length === 1 && this.players.length > 1) this.end(L[0], 'last'); else if (!L.length) this.end(null, 'none');
    this.recalcWatch(p);
  }
  recalcWatch(d) { for (const q of this.players) if (q.state !== 'alive' && q.watch === d.id) q.watch = this.players.find((o) => o.state === 'alive')?.id ?? q.id; }
  crown(m) { let b = null; for (const p of this.players) if (p.state === 'alive' && (!b || (m.dm?.[p.id] || 0) > (m.dm?.[b.id] || 0))) b = p; this.end(b, 'king'); }
  end(w, why) {
    if (this.over) return;
    this.over = { id: w ? w.id : -1, why }; if (w) w.place = 1;
    for (const p of this.players) p.dirty = true;
    log.info('RESULT', { event: 'game_over', winner: w?.name || '-', cls: w?.cls || '-', why, time: this.time, power: this.players.map((p) => p.power).join('/'), seed: this.seed });
  }

  // ───────────── 전리품과 보급 카드
  drop(o, x, z, sp = 0) {
    if (sp) { const a = this.R() * TAU, r = this.R() * sp; x += Math.cos(a) * r; z += Math.sin(a) * r; }
    if (o.t === 'scrap' && this.drops.length > 260) { const q = this.drops.find((d) => d.t === 'scrap' && Math.hypot(d.x - x, d.z - z) < 12); if (q) { q.v += o.v; return; } }
    this.drops.push({ ...o, id: this.nid++, x, z, ttl: o.t === 'scrap' ? 60 : 120, wait: 0.4, to: null });
  }
  collect(p, d) {
    if (d.t === 'scrap') { const v = d.v * (1 + this.rel(p, 'scrap')); p.scrap += v; p.xp += v; while (p.xp >= need(p.n)) { p.xp -= need(p.n); p.n++; p.picks++; this.deal(p); } this.toMe(p, { e: 'get', k: 'scrap' }); return; }
    if (d.t === 'part') { this.give(p, d.k, d.lv); this.msg(p, `+ ${PARTS[d.k].name}${d.lv > 1 ? ` ${d.lv}등급` : ''}`, 'good'); }
    else if (d.t === 'heal') { for (const q of p.parts.values()) q.hp = Math.min(q.mhp, q.hp + q.mhp * 0.3); this.msg(p, '수리 키트! 모든 부품 30% 수리', 'good'); }
    else if (d.t === 'magnet') { for (const q of this.drops) if (q.t === 'scrap' && !q.to && Math.abs(q.x - p.x) < 60 && Math.abs(q.z - p.z) < 60) q.to = p; this.msg(p, '대형 자석! 고철을 모두 끌어옵니다', 'good'); }
    else if (d.t === 'bomb') { this.fx('meteor', p.x, p.z, { r: 22 }); this.blast(p, p.x, p.z, 22, 60 * mobHpMul(this.time / 60), { kb: 14, air: true }); this.msg(p, '폭탄! 주위를 날려 버립니다', 'good'); }
    else if (d.t === 'chest') { p.picks++; if (this.R() < 0.35) p.rare++; this.deal(p); }
    this.toMe(p, { e: 'get', k: d.t });
  }
  deal(p) { if (!p.cards && p.picks > 0) { p.picks--; p.wasRare = p.rare > 0; if (p.wasRare) p.rare--; p.cards = this.genCards(p, p.wasRare); } p.dirty = true; }
  genCards(p, rare) {
    const out = [], own = new Set([...p.parts.values()].map((q) => q.k)), lk = this.rel(p, 'luck') + this.time / 60 * 0.035;
    const pick = (L, f) => { let s = 0; for (const k of L) s += f(k); let r = this.R() * s; for (const k of L) if ((r -= f(k)) < 0) return k; return L[0]; };
    for (let g = 0; out.length < 3 && g < 40; g++) {
      const q = this.R(); let c;
      if (q < 0.5 || (rare && q < 0.75)) c = { t: 'part', k: pick(WEAPONS, (k) => (own.has(k) ? 3 : 1)), n: 1 };
      else if (q < 0.72) c = { t: 'part', k: pick(UTILS, (k) => (WEAPONS.some((w) => own.has(w) && PARTS[w].evo === k) ? 2 : 1)), n: 1 };
      else if (q < 0.82) { const k = this.R() < 0.25 + lk ? (this.R() < lk ? 'steel' : 'iron') : 'frame'; c = this.R() < 0.2 ? { t: 'part', k: 'tread', n: 2 } : { t: 'part', k, n: k === 'frame' ? 6 : 4 }; }
      else c = { t: 'relic', k: pick(RELIC_KEYS, () => 1) };
      if (c.t === 'part') { c.lv = 1; if (this.canFuse(c.k, 1)) { if (rare) c.lv++; if (this.R() < 0.06 + lk) c.lv++; if (this.R() < lk * 0.5) c.lv++; } }
      if (!out.some((o) => o.k === c.k)) out.push(c);
    }
    return out;
  }

  // ───────────── 무기
  blast(p, x, z, r, dmg, o = {}) {
    for (const [m, e] of [...this.near(x, z, r)]) { const a = Math.atan2(m.x - x, m.z - z); this.hitMob(m, dmg * (e > r * 0.6 ? 0.75 : 1), p, { ...o, dx: Math.sin(a), dz: Math.cos(a) }); }
    if (this.pvp) for (const q of this.players) if (q !== p && q.state === 'alive' && this.edge(q, x, z) < r) for (let i = 0; i < 2; i++) this.hitCar(q, x, z, dmg * 0.5, p, o);
  }
  target(p, x, z, r) {
    let b = null, bd = r;
    for (const [m, e] of this.near(x, z, r)) if (e < bd) { bd = e; b = m; }
    if (this.pvp) for (const q of this.players) if (q !== p && q.state === 'alive' && q.zone === p.zone) { const e = Math.max(0, this.edge(q, x, z)); if (e < r && e - 5 < bd) { bd = e - 5; b = q; } }
    return b;
  }
  after(t, f) { this.later.push({ t: this.time + t, f }); }
  strike(p, t, dmg, o) { if (t.parts) this.hitCar(t, o.x, o.z, dmg, p, o); else this.hitMob(t, dmg, p, o); }
  fire(p, q) {
    const d = PARTS[q.k], st = p.st, ev = q.evo ? 1.5 : 1, dmg = d.dmg * lvMul(q.lv) * ev, ar = st.area * (q.evo ? 1.2 : 1), [x, z] = this.world(p, q.x, q.z), y = q.y + 1.2;
    const short = q.k === 'saw' || q.k === 'frost' || q.k === 'flame', range = d.range * (short ? ar : st.range);
    if (q.k === 'saw') {
      let hit = false;
      for (const [m] of [...this.near(x, z, range)]) { const a = Math.atan2(m.x - p.x, m.z - p.z); this.hitMob(m, dmg, p, { kb: 2.5, dx: Math.sin(a), dz: Math.cos(a) }); hit = true; }
      if (this.pvp) for (const o of this.players) if (o !== p && o.state === 'alive' && this.edge(o, x, z) < range) { this.hitCar(o, x, z, dmg, p); hit = true; }
      if (hit) this.fx('spark', x, z, { y });
      return true;
    }
    const t = this.target(p, x, z, range); if (!t) return false;
    const dx = t.x - x, dz = t.z - z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, o = { dx: ux, dz: uz, x, z }; q.aim = Math.atan2(ux, uz);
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
      for (let i = 0; c && i < d.n + Math.floor((q.lv - 1) / 2) + (q.evo ? 5 : 0); i++) {
        seen.add(c); pts.push(r1(c.x), r1(c.z)); this.strike(p, c, dmg * 0.9 ** i, o); cx = c.x; cz = c.z; c = null; let bd = 6.5 * ar;
        for (const [m, e] of this.near(cx, cz, bd)) if (!seen.has(m) && e < bd) { bd = e; c = m; }
      }
      this.fx('bolt', x, z, { y: r1(y), pts, i: key(q.x, q.y, q.z), who: p.id });
    } else if (q.k === 'missile') {
      const L2 = [...this.near(x, z, range)].map((e) => e[0]), n = d.n + (q.lv > 2 ? 1 : 0) + (q.evo ? 4 : 0);
      for (let i = 0; i < n; i++) { const m = t.parts && i % 2 === 0 ? t : L2.length ? L2[Math.floor(this.R() * L2.length)] : t, f = 0.5 + i * 0.07 + Math.hypot(m.x - x, m.z - z) / 40, tx = m.x, tz = m.z; shot('missile', tx, tz, { t: r2(f) }); this.after(f, () => { this.fx('boom', tx, tz, { r: r1(d.r * ar) }); this.blast(p, tx, tz, d.r * ar, dmg, { kb: 5 }); }); }
    } else if (q.k === 'frost') { this.fx('frost', x, z, { r: r1(range) }); this.blast(p, x, z, range, dmg, { slow: q.evo ? 3.2 : 1.8 }); }
    return true;
  }
  stepUlt(p, dt) {
    const base = 9 + p.power * 0.14; p.inv0 = Math.max(p.inv0, 0.1);
    if ((p.ultOn -= dt) <= 0) { p.ultOn = 0; this.fx('meteor', p.x, p.z, { r: 15 }); this.blast(p, p.x, p.z, 15, base * 4, { kb: 16, air: true, ult: true }); return; }
    if ((p.ultN -= dt) > 0) return; p.ultN = 0.15;
    const o = { kb: 5, ult: true };
    if (p.cls === 'warrior') { this.fx('spin', p.x, p.z, { r: 9, who: p.id }); this.blast(p, p.x, p.z, 9, base, o); }
    else if (p.cls === 'mage') { for (let i = 0; i < 3; i++) { const a = this.R() * TAU, r = this.R() * 14, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; this.fx('star', x, z, { r: 4 }); this.after(0.3, () => this.blast(p, x, z, 4, base * 1.1, o)); } }
    else { const a = this.R() * TAU; for (let i = 0; i < 8; i++) { const b = a + (i * TAU) / 8, ux = Math.sin(b), uz = Math.cos(b); this.fx('shot', p.x, p.z, { k: 'ballista', y: 1.6, tx: r1(p.x + ux * 20), tz: r1(p.z + uz * 20), who: p.id, i: '', v: 1 }); for (const [m] of [...this.near(p.x + ux * 10, p.z + uz * 10, 10)]) { const s = Math.abs((m.x - p.x) * uz - (m.z - p.z) * ux); if (s < m.r + 1) this.hitMob(m, base * 1.2, p, { ...o, dx: ux, dz: uz }); } } if (this.pvp) this.blast(p, p.x, p.z, 0.1, 0.1, o); }
  }

  // ───────────── 한 틱
  step(dt = TICK) {
    if (this.over) return;
    this.tick++; this.time += dt;
    if (!this.pvp && this.time >= RULES.safe) { this.pvp = true; this.msg(null, '보호 시간 종료! 다른 차량을 공격할 수 있습니다', 'warn'); log.info('WORLD', { event: 'pvp_on', time: this.time }); }
    if (!this.king && this.time >= RULES.kingAt) { this.king = this.addMob('king', 0, 0, RULES.kingAt / 60); this.king.mhp = this.king.hp = Math.round(MOBS.king.hp * this.D.mob * 14); this.msg(null, '맵 중앙에 폐허의 왕이 깨어났습니다! 가장 큰 피해를 준 사람이 왕관을 얻습니다', 'big'); log.info('WORLD', { event: 'king', hp: this.king.hp }); }
    this.grid.clear(); for (const m of this.mobs) { const h = ck(m.x, m.z), L = this.grid.get(h); if (L) L.push(m); else this.grid.set(h, [m]); }
    for (const p of this.players) if (p.state === 'alive') this.stepCar(p, dt);
    this.bump();
    for (const m of this.mobs) if (!m.dead) this.stepMob(m, dt);
    if (this.later.length) { const now = this.later.filter((l) => l.t <= this.time); if (now.length) { this.later = this.later.filter((l) => l.t > this.time); for (const l of now) l.f(); } }
    this.stepDrops(dt);
    if (this.tick % 15 === 0) { this.spawn(); this.gateTick(); }
    this.mobs = this.mobs.filter((m) => !m.dead);
  }
  gateTick() {
    for (const g of [...this.gates]) {
      if (g.cleared && this.time - g.cleared > 40) for (const p of this.players) if (p.zone === g.id && p.state === 'alive') { p.x = g.cx; p.z = -RULES.arenaR + 5; this.enter(p); this.msg(p, '던전이 무너져 밖으로 나왔습니다', 'info'); }
      if (!g.cleared || this.time - g.cleared < 8 || this.players.some((p) => p.zone === g.id && p.state === 'alive')) continue;
      this.gates.splice(this.gates.indexOf(g), 1); this.drops = this.drops.filter((d) => Math.abs(d.x - g.cx) > 100);
      this.addGate(clamp(Math.floor(this.time / 60 / 3.2) + (this.R() < 0.4 ? 1 : 0) - (this.R() < 0.4 ? 1 : 0), 0, 3));
    }
  }
  stepCar(p, dt) {
    const st = p.st;
    if (p.bot) think(this, p, dt);
    p.inv0 -= dt; p.boost -= dt; p.boostCd -= dt;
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
    // 충돌: 밀어내고 속도에 비례한 피해
    const sp = Math.hypot(p.vx, p.vz), B = p.b;
    for (const [m] of [...this.near(p.x, p.z, p.rad + 1)]) {
      const [a, b] = this.local(p, m.x, m.z), x0 = B.x0 - 0.5 - m.r * 0.8, x1 = B.x1 + 0.5 + m.r * 0.8, z0 = B.z0 - 0.5 - m.r * 0.8, z1 = B.z1 + 0.5 + m.r * 0.8;
      if (a < x0 || a > x1 || b < z0 || b > z1) continue;
      if (sp > 5 && this.time > m.ramT) {
        m.ramT = this.time + 0.35; const q = Math.atan2(m.x - p.x, m.z - p.z);
        this.hitMob(m, sp * 1.7 * st.ram * Math.sqrt(st.mass / 20) * (p.boost > 0 ? 1.8 : 1) * (1 + p.n * 0.06), p, { kb: sp * 1.1, dx: Math.sin(q), dz: Math.cos(q), air: sp > 10 }); this.fx('ram', m.x, m.z);
        if (m.d.boss) { p.vx *= 0.6; p.vz *= 0.6; }
      }
      let [na, nb] = [a, b]; const e = [a - x0, x1 - a, b - z0, z1 - b], i = e.indexOf(Math.min(...e)); if (i === 0) na = x0; else if (i === 1) na = x1; else if (i === 2) nb = z0; else nb = z1;
      if (m.d.boss) { const [wx, wz] = this.world(p, na, nb); p.x += (m.x - wx) * 0.5; p.z += (m.z - wz) * 0.5; } else [m.x, m.z] = this.world(p, na, nb);
    }
    if (p.ultOn > 0) this.stepUlt(p, dt);
    for (const q of p.guns) { if ((q.cd -= dt * st.rate * q.rate) > 0) continue; q.cd = this.fire(p, q) ? PARTS[q.k].cd : 0.12; if (p.state !== 'alive') return; }
  }
  bump() {
    const L = this.players.filter((p) => p.state === 'alive');
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], R = Math.min(a.rad, 3) + Math.min(b.rad, 3), d = Math.hypot(a.x - b.x, a.z - b.z) || 0.01; if (d > R || a.zone !== b.zone) continue;
      const ux = (b.x - a.x) / d, uz = (b.z - a.z) / d, v = (a.vx - b.vx) * ux + (a.vz - b.vz) * uz, k = b.st.mass / (a.st.mass + b.st.mass), o = R - d;
      a.x -= ux * o * k; a.z -= uz * o * k; b.x += ux * o * (1 - k); b.z += uz * o * (1 - k);
      if (v > 3) {
        const hit = (p, q, m) => this.hitCar(q, p.x, p.z, v * 7 * p.st.ram * m * (p.boost > 0 ? 1.8 : 1), p);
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
  stepMob(m, dt) {
    if (!m.tg || m.tg.state !== 'alive' || m.tg.zone !== m.zone || (this.tick + m.id) % 30 === 0) {
      m.tg = null; let bd = m.zone ? 24 : 1e9; if (m.hp < m.mhp) bd = 1e9;
      for (const p of this.players) if (p.state === 'alive' && p.zone === m.zone) { const d = Math.hypot(p.x - m.x, p.z - m.z); if (d < bd) { bd = d; m.tg = p; } }
    }
    m.air = Math.max(0, m.air - dt); m.slow -= dt;
    if (Math.abs(m.kx) + Math.abs(m.kz) > 0.4) { const n = Math.hypot(m.kx, m.kz); if (n > 22) { m.kx *= 22 / n; m.kz *= 22 / n; } m.x += m.kx * dt; m.z += m.kz * dt; const f = Math.exp(-6 * dt); m.kx *= f; m.kz *= f; }
    if (m.stun > 0) { m.stun -= dt; this.wall(m, m.zone, m.r); return; }
    const p = m.tg; if (!p) return;
    m.cd -= dt; const dx = p.x - m.x, dz = p.z - m.z, L = Math.hypot(dx, dz) || 1, e = L > 14 ? L - 3 : this.edge(p, m.x, m.z), v = m.d.spd * (m.slow > 0 ? 0.4 : 1) * (0.88 + m.seed * 0.24);
    const shoot = m.d.shoot;
    if (e > (shoot ? shoot * 0.75 : m.r * 0.8 + 0.1)) { let a = 0, b = 0; for (const o of this.grid.get(ck(m.x, m.z)) || []) if (o !== m) { const u = m.x - o.x, w = m.z - o.z, q = u * u + w * w, R = m.r + o.r; if (q < R * R && q > 1e-4) { const t = 0.7 / Math.sqrt(q); a += u * t; b += w * t; } } m.x += (dx / L * v + clamp(a, -3, 3)) * dt; m.z += (dz / L * v + clamp(b, -3, 3)) * dt; this.wall(m, m.zone, m.r); }
    if (m.cd > 0) return;
    if (m.k === 'king' || (m.k === 'ogre' && e > 3)) return this.bossAct(m, p, e);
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
    if (king && q < 0.35) { const a = this.R() * TAU; for (let i = 0; i < 14; i++) for (const r of [7, 13]) this.lob(m, m.x + Math.sin(a + i * TAU / 14 + r) * r, m.z + Math.cos(a + i * TAU / 14 + r) * r, 2, m.atk, 11); }
    else if (king && q < 0.55) for (let i = 0; i < 8; i++) this.addMob(this.pickMob(9), m.x + Math.sin(i) * 5, m.z + Math.cos(i) * 5, 10);
    else for (let i = 0; i < (king ? 5 : 2); i++) this.lob(m, p.x + p.vx * 0.6 + (this.R() - 0.5) * i * 5, p.z + p.vz * 0.6 + (this.R() - 0.5) * i * 5, king ? 3 : 2.4, m.atk, 15);
  }
  stepDrops(dt) {
    for (const d of this.drops) {
      d.ttl -= dt; d.wait -= dt; if (d.wait > 0) continue;
      if (d.to && d.to.state !== 'alive') d.to = null;
      if (!d.to) for (const p of this.players) if (p.state === 'alive' && Math.abs(p.x - d.x) < 30) { const q = Math.hypot(p.x - d.x, p.z - d.z); if (q < p.st.magnet + 1.5) { d.to = p; d.v0 = 8; break; } }
      if (d.to) { const p = d.to, a = p.x - d.x, b = p.z - d.z, q = Math.hypot(a, b); d.v0 = (d.v0 || 10) + 60 * dt; if (q < 1.6 || q < d.v0 * dt) { d.ttl = 0; this.collect(p, d); } else { d.x += (a / q) * d.v0 * dt; d.z += (b / q) * d.v0 * dt; } }
    }
    this.drops = this.drops.filter((d) => d.ttl > 0);
  }

  // ───────────── 입력
  setInput(id, m) { const p = this.players[id]; if (!p || p.bot) return; const f = (v) => (Number.isFinite(v) ? clamp(v, -1, 1) : 0); p.inp = { mx: f(m.mx), mz: f(m.mz) }; }
  setBot(id, on) { const p = this.players[id]; if (p) { p.bot = on; p.build = false; p.inp = { mx: 0, mz: 0 }; p.dirty = true; } }
  watch(id, t) { const p = this.players[id]; if (p && p.state !== 'alive' && this.players[t]?.state === 'alive') p.watch = t; }
  cmd(id, m) {
    const p = this.players[id];
    if (!p || p.state !== 'alive' || this.over || !Object.hasOwn(COMMANDS, String(m.c))) return false;
    const r = COMMANDS[m.c](this, p, m);
    if (typeof r === 'string') { this.msg(p, r, 'bad'); this.toMe(p, { e: 'deny' }); log.debug('BUILD', { event: 'rejected', player: p.name, cmd: m.c, reason: r }); return false; }
    p.dirty = true; return r !== false;
  }

  // ───────────── 사건과 스냅샷
  fx(e, x, z, o = {}) { this.events.push({ e, x: r1(x), z: r1(z), ...o }); }
  msg(p, m, k = 'info') { this.events.push({ e: 'msg', m, k, to: p ? p.id : -1 }); }
  toMe(p, o) { this.events.push({ ...o, to: p.id }); }
  flushEvents() { this.events.length = 0; }
  snapshot(id, full) {
    const me = this.players[id], v = me.state === 'alive' ? me : this.players[me.watch] || me, X = v.x, Z = v.z, inR = (o, r) => Math.abs(o.x - X) < r && Math.abs(o.z - Z) < r;
    if (full) me.seen = {};
    const s = { t: 'snap', time: r2(this.time), cam: v.id, pvp: this.pvp, over: this.over, P: [], M: [], D: [], B: [], ev: [] };
    for (const p of this.players) {
      const near = p.state === 'alive' && p.zone === v.zone && inR(p, 60), c = this.core(p);
      s.P.push([p.id, r2(p.x), r2(p.z), r2(p.a), p.state === 'alive' ? 1 : 0, r2(Math.max(0, c.hp / c.mhp)), p.power, p.zone, (p.boost > 0 ? 1 : 0) | (p.ultOn > 0 ? 2 : 0) | (p.shield > 1 ? 4 : 0) | (p.build ? 8 : 0) | (p.inv0 > 0 ? 16 : 0), r1(p.f || 0), p.ver, p.kills]);
      if (near && me.seen[p.id] !== p.ver) { me.seen[p.id] = p.ver; s.B.push([p.id, p.ver, [...p.parts.values()].map((q) => [q.x, q.y, q.z, PART_KEYS.indexOf(q.k), q.lv, q.evo ? 1 : 0])]); }
    }
    for (const m of this.mobs) if (m.zone === v.zone && inR(m, 42)) s.M.push([m.id, MOB_KEYS.indexOf(m.k), r1(m.x), r1(m.z), r2(m.hp / m.mhp), (m.elite ? 1 : 0) | (m.slow > 0 ? 2 : 0) | (m.stun > 0 ? 4 : 0), r2(m.air)]);
    for (const d of this.drops) if (inR(d, 40)) s.D.push([d.id, PICKUPS.indexOf(d.t), r1(d.x), r1(d.z), d.t === 'part' ? PART_KEYS.indexOf(d.k) : d.v > 3 ? 1 : 0]);
    let n = 0; for (const e of this.events) if (e.to === undefined ? (!e.zone && e.zone !== 0 ? true : e.zone === v.zone) && inR(e, 45) && (e.e !== 'hit' || n++ < 50) : e.to === id || e.to < 0) s.ev.push(e);
    s.my = { cr: Math.round(this.core(me).hp), cm: Math.round(this.core(me).mhp), sh: Math.round(me.shield), sm: Math.round(me.st.shield), xp: r2(me.xp / need(me.n)), scrap: Math.floor(me.scrap), ult: Math.floor(me.ult), bc: r1(Math.max(0, me.boostCd)), hits: this.time < me.hitsT ? me.hits : 0, ko: this.time < me.koT ? me.ko : 0, hp: [...me.parts.values()].map((q) => Math.round((q.hp / q.mhp) * 100)) };
    if (this.king && !this.king.dead) s.king = [r1(this.king.x), r1(this.king.z), r2(this.king.hp / this.king.mhp)];
    if (full || this.tick % 15 < 2) s.G = this.gates.map((g) => ({ id: g.id, x: r1(g.x), z: r1(g.z), g: g.grade, th: g.theme, n: this.mobs.reduce((a, m) => a + (m.zone === g.id ? 1 : 0), 0), c: g.cleared ? 1 : 0, cx: g.cx, pl: g.pillars, who: this.players.filter((p) => p.zone === g.id && p.state === 'alive').map((p) => p.id) }));
    if (full || me.dirty) {
      me.dirty = false; const st = me.st;
      s.me = { cls: me.cls, state: me.state, n: me.n, power: me.power, inv: me.inv, relics: me.relics, cards: me.cards, rare: me.wasRare, picks: me.picks, auto: me.auto, build: me.build, parts: [...me.parts.values()].map((q) => [q.x, q.y, q.z, q.k, q.lv, q.evo ? 1 : 0]),
        st: { mass: r1(st.mass), load: st.load, top: r1(st.top), pull: r2(st.pull), over: r2(st.over), dmg: r2(st.dmg), rate: r2(st.rate), range: r2(st.range), area: r2(st.area) }, kills: me.kills, pk: me.pk, cleared: me.cleared, koBest: me.koBest, place: me.place || 0, dealt: Math.round(me.dealt) };
      s.names = this.players.map((p) => ({ name: p.name, cls: p.cls, bot: p.bot }));
    }
    return s;
  }
}

const take = (g, p, k, lv) => { const h = `${k}:${lv}`; if ((p.inv[h] || 0) > 0) { g.stock(p, k, lv, -1); return true; } const c = Object.hasOwn(PARTS, k) && lv === 1 && PARTS[k].cost; if (c && p.scrap >= c) { p.scrap -= c; return true; } return false; };
const COMMANDS = {
  boost(g, p) { if (p.boostCd > 0 || p.build) return false; p.boost = 0.7; p.boostCd = 5 * Math.max(0.35, 1 - p.st.boost); g.fx('boost', p.x, p.z, { who: p.id }); },
  ult(g, p) { if (p.ult < 100 || p.ultOn > 0 || p.build) return false; p.ult = 0; p.ultOn = RULES.ultTime; p.ultN = 0; g.msg(p, `${CLASSES[p.cls].ult}!`, 'big'); g.fx('level', p.x, p.z); log.info('COMBAT', { event: 'ultimate', player: p.name, time: g.time, power: p.power }); },
  enter: (g, p) => g.enter(p) || '가까운 입구가 없습니다',
  build(g, p, m) { p.build = !!m.on; p.vx *= 0.3; p.vz *= 0.3; },
  auto(g, p, m) { p.auto = !!m.on; },
  pick(g, p, m) {
    const c = p.cards?.[m.i]; if (!c) return false;
    p.cards = null;
    if (c.t === 'relic') { p.relics[c.k] = (p.relics[c.k] || 0) + 1; g.recalc(p); } else g.give(p, c.k, c.lv, c.n);
    log.info('PICK', { player: p.name, time: g.time, type: c.t, item: c.k, lv: c.lv || '-', n: p.n, power: p.power }); g.deal(p);
  },
  reroll(g, p) { if (!p.cards) return false; if (p.scrap < RULES.rerollCost) return `고철 ${RULES.rerollCost}이 필요합니다`; p.scrap -= RULES.rerollCost; p.cards = g.genCards(p, p.wasRare); },
  place(g, p, m) {
    const { k, x, y, z } = m, lv = Number(m.lv) || 1; if (!Object.hasOwn(PARTS, String(k)) || lv < 1 || lv > RULES.maxLv) return '알 수 없는 부품입니다';
    const on = p.parts.get(key(x, y, z));
    if (on && on.k === k && on.lv === lv && g.canFuse(k, lv)) { if (!take(g, p, k, lv)) return '부품이 부족합니다'; const a = p.auto; p.auto = false; g.levelUp(p, on); p.auto = a; return true; }
    const why = whyNot(p.parts, k, x, y, z); if (why) return why;
    if (!take(g, p, k, lv)) return PARTS[k].cost ? '고철이 부족합니다' : '보관함에 없는 부품입니다';
    p.parts.set(key(x, y, z), { x, y, z, k, lv, hp: RULES.placeHp }); g.recalc(p); g.fx('place', p.x, p.z);
  },
  remove(g, p, m) {
    const h = key(m.x, m.y, m.z), q = p.parts.get(h); if (!q || q.k === 'core') return q ? '코어는 뗄 수 없습니다' : false;
    if (q.hp < q.mhp * 0.35) return '많이 부서진 부품은 수리된 뒤에 뗄 수 있습니다';
    p.parts.delete(h); const off = loose(p.parts); g.stock(p, q.k, q.lv, 1);
    for (const o of off) { p.parts.delete(key(o.x, o.y, o.z)); g.stock(p, o.k, o.lv, 1); }
    g.recalc(p); if (off.length) g.msg(p, `이어진 부품 ${off.length}개도 보관함으로 옮겼습니다`, 'info');
  },
  // 보관함 부품을 모두 알맞은 자리에
  mountAll(g, p) {
    let n = 0; const ord = { block: 0, wheel: 1, weapon: 2, util: 3 };
    for (const h of Object.keys(p.inv).sort((a, b) => ord[PARTS[a.split(':')[0]].type] - ord[PARTS[b.split(':')[0]].type])) { const [k, lv] = h.split(':'); while ((p.inv[h] || 0) > 0 && g.mount(p, k, +lv)) { g.stock(p, k, +lv, -1); n++; } }
    g.msg(p, n ? `부품 ${n}개를 달았습니다` : '달 수 있는 자리가 없습니다', n ? 'good' : 'bad');
  },
  // 부서진 기본 차체(블록·바퀴)를 고철로 복구
  rebuild(g, p, m) {
    let n = 0; for (let r = 0; r < 3; r++) for (const [k, x, y, z] of BASE) if (!whyNot(p.parts, k, x, y, z) && take(g, p, k, 1)) { p.parts.set(key(x, y, z), { x, y, z, k, lv: 1, hp: RULES.placeHp }); n++; }
    if (n) g.recalc(p); if (!m.quiet) g.msg(p, n ? `차체 ${n}칸을 복구했습니다` : '복구할 곳이 없거나 고철이 부족합니다', n ? 'good' : 'info'); return n > 0;
  },
};
export { isFrame };
