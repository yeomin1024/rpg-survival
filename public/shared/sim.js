// VERSION: v2.1.0 — 2026-12-27 — 무쌍 전투: 무리 생성, 3연격, 띄우기, 무쌍난무, 격파 보상, 잠든 몬스터 최적화
// 권위 있는 게임 시뮬레이션. DOM/네트워크를 모르며 서버와 브라우저(솔로)에서 똑같이 돈다.
import {
  TILE, MAP_N as N, TICK, RULES, CLASSES, WEAPON_ATK, ARMOR_DEF, ARMOR_HP, OPTIONS, ITEMS, UNITS, UNIT_KEYS, UNIT_MUL, THEMES, TIERS,
  plusMul, enhCost, enhChance, fuseCost, dismantle, weaponPower, armyPower, MOBS, mobHp, mobAtk, needPower, dungeonStr, fieldStr, gearName, josa, RANK, BUFFS, MUSOU,
} from './data.js';
import { generateZone, rng, idx, inMap, solidAt, solidObj, moveBox } from './map.js';
import { think } from './bot.js';
import { log } from './log.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const tileOf = (v) => Math.floor(v / TILE);
const mid = (t) => t * TILE + TILE / 2;
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const FAR = 65535;
const tierUp = (r, up, down) => (r < up ? 1 : r > 1 - down ? -1 : 0);

export class Game {
  // slots: [{name, cls, bot}], opts: {seed, difficulty}
  constructor(slots, opts = {}) {
    this.seed = (opts.seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
    this.R = rng(this.seed ^ 0x9e3779b9);
    this.difficulty = opts.difficulty || 'normal';
    this.time = 0; this.tick = 0; this.nextId = 1;
    this.players = []; this.mobs = []; this.units = []; this.shots = []; this.drops = []; this.areas = []; this.events = [];
    this.zones = new Map(); this.gates = []; this.fields = new Map(); this.over = null;
    this.addZone({ k: 'field', seed: this.seed }, 0);
    log.info('LOAD', { seed: this.seed, field: `${N}x${N}`, terrain: 'none' });
    const c = 14, f = N - 15, at = [[c, c], [f, f], [f, c], [c, f]];
    slots.slice(0, RULES.maxPlayers).forEach((s, i) => this.addPlayer(i, s, at[i]));
    this.fillDungeons();
    for (let i = 0; i < 60 && this.fieldCount() < RULES.fieldMobs; i++) this.spawnField();
    log.info('MATCH', { event: 'start', players: this.players.length, dungeons: this.gates.filter((q) => q.k === 'dungeon').map((q) => q.grade).join('/'), safeSeconds: RULES.safe });
  }

  // ---------- 구역과 입구 ----------
  addZone(desc, id = this.nextId++) {
    const z = { id, desc, map: generateZone(desc), opened: new Set() };
    this.zones.set(id, z);
    return z;
  }
  startOf(zid) { const s = this.zones.get(zid).map.start; return { x: mid(s.x), y: mid(s.y) }; }
  gateOf(zid) { return this.gates.find((q) => q.zone === zid); }

  // 맵 중앙까지의 거리(타일)
  centerDist(x, y) { return Math.hypot(x / TILE - N / 2, y / TILE - N / 2); }
  // 등급이 높을수록 중앙 가까이에 연다
  freeSpot(grade) {
    let best = null, bs = 1e9; const want = 36 - (grade - 1) * 8;
    for (let i = 0; i < 40; i++) {
      const x = 5 + Math.floor(this.R() * (N - 10)), y = 6 + Math.floor(this.R() * (N - 11)), off = Math.abs(Math.hypot(x - N / 2, y - N / 2) - want);
      if (off < bs && this.gates.every((q) => Math.hypot(q.tx - x, q.ty - y) >= RULES.gateGap)) { bs = off; best = [x, y]; }
    }
    return best;
  }
  fillDungeons() {                                 // 부족한 등급의 입구를 채운다
    RULES.dungeons.forEach((n, i) => { for (let k = this.gates.filter((q) => q.grade === i + 1).length; k < n; k++) this.spawnDungeon(i + 1); });
  }

  spawnDungeon(grade) {
    const at = this.freeSpot(grade);
    if (!at) return null;
    const theme = Math.floor(this.R() * THEMES.length);
    const z = this.addZone({ k: 'dungeon', seed: Math.floor(this.R() * 2 ** 31), theme, grade }), s = dungeonStr(grade);
    const gate = { id: this.nextId++, k: 'dungeon', zone: z.id, tx: at[0], ty: at[1], x: mid(at[0]), y: mid(at[1]), grade, theme, cleared: 0 };
    this.gates.push(gate);
    z.map.spots.forEach((q, i) => this.addPack(this.pickMob(s, THEMES[theme].mobs), mid(q.x), mid(q.y), z.id, i % 3 ? 3 : 5, () => s, i % 3 === 0));
    const b = z.map.boss, strong = grade >= 3;       // 1~2등급은 정예 몬스터, 3등급부터 오우거 군주가 우두머리
    const m = this.addMob(strong ? 'ogre' : 'orc', mid(b.x), mid(b.y), z.id, s, { chief: true });
    if (!strong) { m.mhp = m.hp = Math.round(m.hp * RANK.chief.hp); }
    log.debug('DUNGEON', { event: 'open', grade, theme: THEMES[theme].name, x: at[0], y: at[1], need: needPower(s), mobs: this.mobs.filter((q) => q.z === z.id).length });
    return gate;
  }
  removeGate(gate) {
    for (const p of this.players) if (p.z === gate.zone) this.leaveZone(p, gate);
    this.gates.splice(this.gates.indexOf(gate), 1);
    this.zones.delete(gate.zone);
    for (const k of ['mobs', 'shots', 'drops', 'areas']) this[k] = this[k].filter((e) => e.z !== gate.zone);
    for (const k of [...this.fields.keys()]) if (k.startsWith(`${gate.zone}:`)) this.fields.delete(k);
  }

  addBase(p, tx, ty) {
    const z = this.addZone({ k: 'base', seed: Math.floor(this.R() * 2 ** 31) }), c = z.map.core, hp = RULES.coreHp;
    const gate = { id: this.nextId++, k: 'base', zone: z.id, own: p.id, tx, ty, x: mid(tx), y: mid(ty) };
    gate.core = { id: this.nextId++, isCore: true, own: p.id, z: z.id, x: mid(c.x), y: mid(c.y), hp, mhp: hp, hitT: -99, alarm: 0 };
    this.gates.push(gate); p.dirty = true;
    this.fx('level', gate.x, gate.y, 0);
    log.info('BASE', { action: 'build', player: p.name, x: tx, y: ty, coreHp: hp });
    return gate;
  }
  campCost(p) { return RULES.campCost * 2 ** p.camps; }
  base(pid) { return this.gates.find((q) => q.k === 'base' && q.own === pid) || null; }

  moveTo(p, zid, x, y) {
    p.z = zid; p.x = x; p.y = y; p.dash = null; p.solid = null; p.inv = Math.max(p.inv, 1.2); p.dirty = true;
    this.placeSquad(p);
  }
  placeSquad(p) {
    this.squad(p).forEach((u, i) => { u.z = p.z; u.solid = null; const s = this.slot(p, i); const ok = !this.blocked(p.z, s.x, s.y); u.x = ok ? s.x : p.x; u.y = ok ? s.y : p.y; });
  }
  leaveZone(p, gate) { this.moveTo(p, 0, gate.x, gate.y + 22); }
  blocked(z, x, y) { const m = this.zones.get(z).map; return [[-5, -5], [5, -5], [-5, 5], [5, 5]].some(([a, b]) => solidAt(m, tileOf(x + a), tileOf(y + b))); }

  // ---------- 플레이어 ----------
  addPlayer(id, s, at) {
    const cls = Object.hasOwn(CLASSES, s.cls) ? s.cls : 'warrior';
    const p = {
      id, name: String(s.name || `유저${id + 1}`).slice(0, 10), cls, bot: !!s.bot, z: 0, x: mid(at[0]), y: mid(at[1]) + 26, face: Math.PI / 2,
      gold: 50, items: { hp: 2 }, gear: [], army: [], w: this.makeGear('w', 1, cls), a: this.makeGear('a', 1),
      state: 'alive', respawn: 0, inp: { mx: 0, my: 0, aim: null, atk: false }, cd: 0, skillCd: [0, 0, 0], potCd: 0,
      slow: 0, stun: 0, buff: 0, inv: 0, dash: null, hitT: -9, kills: 0, pk: 0, camps: 0, combo: 0, comboT: 0, hits: 0, hitsT: 0, ko: 0, koT: 0, koBest: 0, mu: 0, musou: 0, musouN: 0, cleared: 0, dirty: true, swing: 0, brain: {},
    };
    this.players.push(p);
    this.calc(p); p.hp = p.st.hp; p.mp = p.st.mp;
    this.addBase(p, at[0], at[1]);
    log.info('SPAWN', { player: p.name, cls, bot: p.bot, power: this.power(p) });
  }

  makeGear(slot, tier, cls) {
    const o = [], keys = Object.keys(OPTIONS);
    for (let i = 0; i < (tier >= 4 ? 2 : tier >= 2 ? 1 : 0); i++) {
      const k = keys.splice(Math.floor(this.R() * keys.length), 1)[0];
      o.push([k, Math.max(1, Math.round(OPTIONS[k][2] * tier * (0.7 + this.R() * 0.6)))]);
    }
    return { id: this.nextId++, s: slot, c: slot === 'w' ? cls : null, t: tier, p: 0, o };
  }

  calc(p) {
    const c = CLASSES[p.cls], st = { hp: c.hp, mp: c.mp, atk: c.atk, def: c.def, spd: c.spd, crit: c.crit, ls: 0 };
    let spd = 0;
    for (const g of [p.w, p.a]) {
      if (!g) continue;
      const m = plusMul(g.p);
      if (g.s === 'w') st.atk += WEAPON_ATK[g.t] * m * c.wm; else { st.def += ARMOR_DEF[g.t] * m; st.hp += ARMOR_HP[g.t] * m; }
      for (const [k, v] of g.o) if (k === 'spd') spd += v; else st[k] += v;
    }
    st.spd *= 1 + Math.min(30, spd) / 100;
    for (const k of ['hp', 'mp', 'atk', 'def', 'spd']) st[k] = Math.round(st[k]);
    const r = p.st ? p.hp / p.st.hp : 1;
    p.st = st; p.hp = Math.min(st.hp, st.hp * r); p.mp = Math.min(st.mp, p.mp ?? st.mp); p.dirty = true;
  }

  // ---------- 병사 ----------
  squad(p) { return p.army.filter((u) => !u.guard); }
  guards(p) { return p.army.filter((u) => u.guard); }
  power(p) { return weaponPower(p.w) + armyPower(p.army); }                 // 전체 전투력 = 무기 + 모든 병사
  force(p) { return weaponPower(p.w) + armyPower(this.squad(p).filter((u) => u.down <= 0)); }  // 지금 데리고 다니는 전력

  addUnit(p, k, t) {
    const sq = this.squad(p).length < RULES.maxSquad;
    if (!sq && (this.guards(p).length >= RULES.maxGuard || !this.base(p.id))) return null;
    const hp = Math.round(UNITS[k].hp * UNIT_MUL[t] * (p.cls === 'warrior' ? 1.1 : 1));
    const u = { id: this.nextId++, isUnit: true, own: p.id, k, t, hp, mhp: hp, atk: UNITS[k].atk * UNIT_MUL[t] * (p.cls === 'mage' ? 1.25 : 1), z: p.z, x: p.x, y: p.y, face: Math.PI / 2, guard: null, cd: 0, down: 0, slow: 0, stun: 0, swing: 0, hitT: -9 };
    p.army.push(u); p.dirty = true;
    if (!sq) this.setGuard(p, u);
    return u;
  }
  // 기지 배치. 좌표가 없으면 코어 앞쪽 빈 자리를 고른다
  setGuard(p, u, tx, ty) {
    const b = this.base(p.id);
    if (!b) return '기지가 없습니다';
    if (!u.guard && this.guards(p).length >= RULES.maxGuard) return `기지에는 최대 ${RULES.maxGuard}명까지 배치합니다`;
    const map = this.zones.get(b.zone).map, used = (x, y) => p.army.some((q) => q !== u && q.guard && q.guard.x === x && q.guard.y === y), bad = (x, y) => !inMap(x, y) || solidAt(map, x, y) || used(x, y) || (x === map.core.x && y === map.core.y);
    if (tx === undefined) {
      const c = map.core, ring = UNITS[u.k].range > 50 ? 1.6 : 3.2; let best = null, bs = 1e9;
      for (let y = c.y - 3; y <= c.y + 6; y++) for (let x = c.x - 5; x <= c.x + 5; x++) { if (bad(x, y)) continue; const s = Math.abs(Math.hypot(x - c.x, (y - c.y) * 0.9 - 0.8) - ring) + Math.abs(x - c.x) * 0.05; if (s < bs) { bs = s; best = [x, y]; } }
      if (!best) return '빈 자리가 없습니다';
      [tx, ty] = best;
    } else if (!Number.isInteger(tx) || !Number.isInteger(ty) || bad(tx, ty)) return '배치할 수 없는 자리입니다';
    const was = u.guard; u.guard = { x: tx, y: ty };
    if (!was || u.z !== b.zone) { u.z = b.zone; u.x = mid(tx); u.y = mid(ty); u.solid = null; }
    p.dirty = true;
    return null;
  }
  slot(p, i) { const a = p.face + Math.PI + (i % 3 - 1) * 0.75, r = 22 + Math.floor(i / 3) * 17; return { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r }; }

  get pvpOn() { return this.time >= RULES.safe; }
  msg(p, text, c = '') { this.events.push({ e: 'msg', to: p ? p.id : -1, text, c }); }
  fx(k, x, y, z, extra) { this.events.push({ e: 'fx', k, x: Math.round(x), y: Math.round(y), z, ...extra }); }

  setInput(pid, i) {
    const p = this.players[pid];
    if (!p) return;
    const n = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
    p.inp = { mx: n(i.mx), my: n(i.my), aim: Number.isFinite(i.aim) ? i.aim : null, atk: !!i.atk };
  }
  watch(pid, id) { const p = this.players[pid]; if (p && this.players[id]) p.watch = id; }
  setBot(pid, on) { const p = this.players[pid]; if (p) { p.bot = on; p.inp = { mx: 0, my: 0, aim: null, atk: false }; p.brain = {}; p.dirty = true; } }

  // ---------- 명령 (모든 값은 신뢰하지 않고 검증) ----------
  cmd(pid, m) {
    const p = this.players[pid];
    if (!p || this.over || p.state !== 'alive' || !m || typeof m !== 'object') return false;
    const fn = typeof m.c === 'string' && Object.hasOwn(COMMANDS, m.c) ? COMMANDS[m.c] : null;
    if (!fn) { log.warn('CMD', { player: p.name, unknown: String(m.c).slice(0, 20) }); return false; }
    const ok = fn(this, p, m);
    if (ok) p.dirty = true;
    return !!ok;
  }
  has(p, need) { return Object.entries(need).every(([k, v]) => (k === 'gold' ? p.gold : p.items[k] || 0) >= v); }
  pay(p, need) {
    if (!this.has(p, need)) { this.msg(p, '골드나 재료가 부족합니다', 'bad'); return false; }
    for (const [k, v] of Object.entries(need)) this.give(p, k, -v);
    return true;
  }
  give(p, k, n) {
    if (k === 'gold') p.gold += n;
    else { p.items[k] = (p.items[k] || 0) + n; if (p.items[k] <= 0) delete p.items[k]; }
    p.dirty = true;
  }

  // ---------- 드롭 ----------
  dropAt(z, x, y, d) {
    const map = this.zones.get(z)?.map;
    if (!map) return;
    let px = x, py = y;
    for (let i = 0; i < 8; i++) {
      const a = this.R() * 6.28, r = 6 + this.R() * 18, qx = x + Math.cos(a) * r, qy = y + Math.sin(a) * r;
      if (!solidAt(map, tileOf(qx), tileOf(qy))) { px = qx; py = qy; break; }
    }
    this.drops.push({ id: this.nextId++, z, x: px, y: py, ttl: 60, wait: 0.35, ...d });
  }
  clampTier(t) { return Math.max(1, Math.min(5, t)); }
  lootTier(m) {                                    // 던전은 등급, 필드는 몬스터 세기가 전리품 등급을 정한다
    const g = this.gateOf(m.z)?.grade ?? Math.min(3, 1 + Math.floor((m.s - 1) / 3));
    return this.clampTier(g + tierUp(this.R(), 0.12, 0.3));
  }
  randomWeapon(p, t) { const cs = Object.keys(CLASSES); return this.makeGear('w', t, p && this.R() < 0.7 ? p.cls : cs[Math.floor(this.R() * 3)]); }
  randomGear(p, t) { return this.R() < 0.65 ? this.randomWeapon(p, t) : this.makeGear('a', t); }

  mobLoot(m, p) {
    const d = MOBS[m.k], luck = p?.cls === 'archer' ? 1.2 : 1, gm = 1 + 0.12 * (m.s - 1), roll = (c) => this.R() < c * luck, drop = (q) => this.dropAt(m.z, m.x, m.y, q);
    // 졸병은 수가 많아 확률이 낮고, 무리 대장이 좋은 전리품을 준다
    const [G, H, E, W, K, M, A, C] = m.lead || m.chief ? [1, 0.2, 0.4, 0.2, 0.12, 0.4, 0.3, 0.05] : [0.25, 0.02, 0.015, 0.006, 0.003, 0.035, 0.012, 0.003];
    if (roll(G)) drop({ gold: Math.ceil(d.gold * gm * (0.7 + this.R() * 0.6) * (m.lead ? 2 : 1)) });
    if (roll(H)) drop({ k: this.R() < 0.65 ? 'hp' : 'mp', n: 1 });
    if (roll(E)) drop({ k: 'enh', n: 1 });
    if (roll(W)) drop({ g: this.randomGear(p, this.lootTier(m)) });
    if (roll(K)) drop({ k: `tk${this.lootTier(m)}`, n: 1 });
    if (roll(M)) drop({ k: 'meat', n: 1 });
    if (roll(A)) drop({ k: 'rage', n: 1 });
    if (roll(C)) drop({ k: 'recall', n: 1 });
    if (!m.chief) return;
    const g = this.gateOf(m.z).grade;
    drop({ g: this.randomWeapon(p, g) }); drop({ k: `tk${this.clampTier(g + (this.R() < 0.15 ? 1 : 0))}`, n: 1 });   // 우두머리: 무기와 병사 선택권 확정
    if (roll(0.5)) drop({ g: this.makeGear('a', g) });
    drop({ k: 'enh', n: 1 + g }); drop({ gold: 40 * g }); drop({ k: 'hp', n: 1 });
  }

  openCrate(p, z, i) {
    const c = z.map.crates[i], x = mid(c.x), y = mid(c.y), drop = (q) => this.dropAt(z.id, x, y, q), luck = p.cls === 'archer' ? 1.2 : 1, b = c.big ? 1.6 : 1;
    z.opened.add(i); this.fx('open', x, y, z.id);
    drop({ gold: Math.round((12 + this.R() * 18) * (1 + 0.5 * (z.desc.grade - 1)) * b) });
    const r = this.R(); drop(r < 0.4 ? { k: 'enh', n: 1 + (z.desc.grade > 2 ? 1 : 0) } : r < 0.8 ? { k: 'hp', n: 1 } : r < 0.95 ? { k: 'mp', n: 1 } : { k: 'recall', n: 1 });
    if (this.R() < 0.24 * luck * b) drop({ g: this.randomGear(p, this.lootTier({ z: z.id })) });
    if (this.R() < 0.17 * luck * b) drop({ k: `tk${this.lootTier({ z: z.id })}`, n: 1 });
  }

  pickup(p) {
    for (const d of this.drops) {
      if (d.z === p.z && d.wait <= 0 && d.ttl > 0 && !(d.g && p.gear.length >= RULES.maxGear)) {   // 가까운 전리품은 끌려온다
        const q = dist(d, p); if (q < 62 && q > 4) { const k = Math.min(1, 6 / q); d.x += (p.x - d.x) * k; d.y += (p.y - d.y) * k; }
      }
      if (d.z !== p.z || d.wait > 0 || d.ttl <= 0 || Math.abs(d.x - p.x) > RULES.pickupRadius || Math.abs(d.y - p.y) > RULES.pickupRadius) continue;
      if (d.g && p.gear.length >= RULES.maxGear) {
        if ((p.fullMsg || 0) < this.time) { p.fullMsg = this.time + 4; this.msg(p, '장비 가방이 가득 찼습니다', 'bad'); }
        continue;
      }
      d.ttl = 0;
      if (Object.hasOwn(BUFFS, d.k || '')) {
        if (d.k === 'meat') p.hp = Math.min(p.st.hp, p.hp + p.st.hp * 0.2); else p.buff = Math.max(p.buff, 6);
        this.fx('potion', p.x, p.y, p.z, { k2: d.k === 'meat' ? 'hp' : 'mp' }); this.msg(p, BUFFS[d.k], 'good');
        continue;
      }
      if (d.gold) p.gold += d.gold; else if (d.g) p.gear.push(d.g); else this.give(p, d.k, d.n);
      p.dirty = true;
      this.events.push({ e: 'get', to: p.id, gold: d.gold, k: d.k, n: d.n, g: d.g });
    }
  }

  // ---------- 전투 ----------
  // 공격자 src: 플레이어 진영 id(0~3) 또는 -1(몬스터). 병사와 코어는 주인의 진영을 따른다
  hostile(src, e) {
    if (e.isMob) return src >= 0;
    const own = e.own ?? e.id;
    if (src === own || (e.own === undefined && e.state !== 'alive')) return false;
    return src === -1 || this.pvpOn;
  }
  // 구역별 몬스터 목록. 같은 틱 안에서는 다시 만들지 않는다
  mobsIn(z) {
    const c = this.mobIdx;
    if (!c || c.tick !== this.tick || c.src !== this.mobs || c.n !== this.mobs.length) {
      const map = new Map();
      for (const m of this.mobs) { const L = map.get(m.z); if (L) L.push(m); else map.set(m.z, [m]); }
      this.mobIdx = { tick: this.tick, src: this.mobs, n: this.mobs.length, map };
    }
    return this.mobIdx.map.get(z) || [];
  }
  fieldCount() { return this.mobsIn(0).length; }
  *targets(src, z) {
    if (src >= 0) for (const m of this.mobsIn(z)) if (!m.dead) yield m;
    for (const p of this.players) if (p.z === z && this.hostile(src, p)) yield p;
    for (const u of this.units) if (u.z === z && u.hp > 0 && this.hostile(src, u)) yield u;
    for (const q of this.gates) if (q.core && q.zone === z && this.hostile(src, q.core)) yield q.core;
  }
  rad(e) { return e.isMob ? MOBS[e.k].r : e.isCore ? 12 : 7; }

  damage(e, raw, src, o = {}) {
    if (e.hp <= 0) return 0;
    let v = raw, crit = false;
    const sp = src >= 0 && !o.unit ? this.players[src] : null, ch = !e.isMob && !e.isCore;
    if (sp) {
      if (this.R() * 100 < sp.st.crit) { crit = true; v *= 1.7; }
      if (sp.buff > 0) v *= 1.3;
      if (sp.cls === 'archer' && dist(sp, e) < 30) v *= 0.65;
    }
    if (src >= 0 && this.players[src].bot) v *= { easy: 0.75, normal: 0.95, hard: 1.1 }[this.difficulty] || 1;
    v *= 0.9 + this.R() * 0.2;
    if (!e.isMob && src >= 0) v *= RULES.pvpMul * (o.mu ? 0.5 : 1);   // 무쌍난무는 유저 상대로 위력 절반
    if (e.isMob) {
      const boss = MOBS[e.k].boss, light = !boss && !e.chief;
      if (o.stun && !boss) e.stun = Math.max(e.stun, o.stun);
      if (sp && light && !e.lead) e.stun = Math.max(e.stun, 0.22);      // 졸병은 맞으면 움찔한다
      if (o.air && light) { e.air = 0.55; e.stun = Math.max(e.stun, 0.65); }
      if (o.kb && light) { e.kx = Math.cos(o.ka) * o.kb * 9; e.ky = Math.sin(o.ka) * o.kb * 9; }
      if (sp) {
        if (e.aggroT <= 0) for (const m of this.mobsIn(e.z)) if (m.aggroT <= 0 && Math.abs(m.x - e.x) < 110 && Math.abs(m.y - e.y) < 110) { m.aggro = src; m.aggroT = 6; }   // 무리가 함께 반응
        e.aggro = src; e.aggroT = 6;
      }
    } else if (e.isCore) {
      e.hitT = this.time;
      if (e.alarm < this.time) { e.alarm = this.time + 12; this.msg(this.players[e.own], '기지 코어가 공격받고 있습니다!', 'bad'); this.events.push({ e: 'fx', k: 'alarm', to: e.own, x: 0, y: 0 }); }
    } else if (e.isUnit) { if (e.k === 'sword') v *= 0.75; e.hitT = this.time; if (o.stun) e.stun = Math.max(e.stun, o.stun * 0.7); }
    else {
      if (e.inv > 0) return 0;
      v *= 60 / (60 + e.st.def);
      if (e.buff > 0) v *= 0.65;
      if (o.stun) e.stun = Math.max(e.stun, o.stun * 0.5);
      e.hitT = this.time; if (src >= 0 || !(this.time - e.lastByT < 5)) { e.lastBy = src; e.lastByT = this.time; }
    }
    if (o.slow && !e.isCore) e.slow = Math.max(e.slow, o.slow * (e.isMob ? 1 : 0.6));
    v = Math.max(1, Math.round(v));
    e.hp -= v;
    if (sp) { sp.hits = this.time < sp.hitsT ? sp.hits + 1 : 1; sp.hitsT = this.time + RULES.hitWait; if (sp.musou <= 0) sp.mu = Math.min(100, sp.mu + (e.isMob ? 0.55 : 2)); }
    if (e.st) e.mu = Math.min(100, e.mu + (v / e.st.hp) * 50);
    if (sp && sp.st.ls && sp.hp > 0) sp.hp = Math.min(sp.st.hp, sp.hp + (v * sp.st.ls) / 100);
    this.events.push({ e: 'dmg', z: e.z, x: Math.round(e.x), y: Math.round(e.y - 14), v, c: crit ? 1 : 0, p: e.isMob ? 0 : ch && !e.isUnit ? 1 : 2 });
    if (o.kb && !e.isCore && !e.isMob) this.move(e, Math.cos(o.ka) * o.kb, Math.sin(o.ka) * o.kb);
    if (e.hp <= 0) { e.hp = 0; if (e.isMob) this.killMob(e, src); else if (e.isCore) this.fallBase(e, src); else if (e.isUnit) this.downUnit(e); else this.killPlayer(e, src); }
    return v;
  }
  aoe(z, x, y, r, dmg, src, o = {}) {
    for (const e of [...this.targets(src, z)]) if (e.hp > 0 && Math.hypot(e.x - x, e.y - y) <= r + this.rad(e)) this.damage(e, dmg, src, { ...o, ka: Math.atan2(e.y - y, e.x - x) });
  }

  downUnit(u) { u.down = RULES.unitDown; this.fx('die', u.x, u.y, u.z, { m: 'unit' }); this.players[u.own].dirty = true; }

  killMob(m, src) {
    m.dead = true; this.fx('die', m.x, m.y, m.z, { m: m.k });
    const p = src >= 0 ? this.players[src] : null;
    if (p) { p.kills++; p.dirty = true; this.addKo(p, m); }
    this.mobLoot(m, p);
    const gate = m.chief ? this.gateOf(m.z) : null;
    if (gate) {
      gate.cleared = Math.max(this.time, 0.01);
      if (p) p.cleared++;
      this.msg(null, `${p ? josa(p.name, '이', '가') : '누군가'} ${TIERS[gate.grade]} 던전 ‘${THEMES[gate.theme].name}’ 정복!`, 'good');
      log.info('DUNGEON', { event: 'cleared', by: p ? p.name : 'none', grade: gate.grade, time: this.time, power: p ? this.power(p) : 0 });
    }
  }

  // 연속 격파: 일정 수마다 보상
  addKo(p, m) {
    p.ko = this.time < p.koT ? p.ko + 1 : 1; p.koT = this.time + RULES.koWait; p.koBest = Math.max(p.koBest, p.ko);
    if (p.ko % RULES.koStep) return;
    const big = p.ko % (RULES.koStep * 2) === 0;
    p.hp = Math.min(p.st.hp, p.hp + p.st.hp * 0.25); p.mu = Math.min(100, p.mu + 25);
    this.dropAt(p.z, p.x, p.y, big ? { k: `tk${this.lootTier(m)}`, n: 1 } : { k: 'enh', n: 2 });
    this.msg(p, `${p.ko}명 연속 격파! ${big ? '병사 선택권' : '강화석 2개'} 획득`, 'warn');
    log.info('COMBAT', { event: 'ko_reward', player: p.name, ko: p.ko, reward: big ? 'ticket' : 'enh' });
  }

  killPlayer(p, src) {
    // 몬스터에게 마무리되어도 5초 안에 때린 유저가 있으면 그 유저의 승리로 본다
    if (src < 0 && p.lastBy >= 0 && this.time - p.lastByT < 5) src = p.lastBy;
    const killer = src >= 0 && src !== p.id ? this.players[src] : null, final = !this.base(p.id), drop = (d) => this.dropAt(p.z, p.x, p.y, d);
    this.fx('pdie', p.x, p.y, p.z);
    if (killer || final) {                          // 패배한 유저의 소지품이 바닥에 떨어진다
      for (const [k, n] of Object.entries(p.items)) drop({ k, n });
      for (const g of p.gear) drop({ g });
      const gold = final ? p.gold : Math.floor(p.gold * 0.5);
      if (gold) drop({ gold });
      p.gold -= gold; p.items = {}; p.gear = [];
      if (final) {                                  // 탈락: 착용 장비와 병사(선택권)까지
        for (const g of [p.w, p.a]) if (g) drop({ g });
        for (const u of p.army) drop({ k: `tk${u.t}`, n: 1 });
      }
    } else p.gold = Math.floor(p.gold * 0.9);
    if (killer) { killer.pk++; killer.dirty = true; this.msg(null, `${josa(killer.name, '이', '가')} ${josa(p.name, '을', '를')} 쓰러뜨렸습니다!`, 'warn'); this.msg(killer, '전리품을 챙기세요!', 'good'); }
    p.hp = 0; p.dash = null; p.musou = p.combo = p.hits = p.ko = 0; p.buff = p.slow = p.stun = 0; p.dirty = true;
    log.info('DEATH', { player: p.name, by: killer ? killer.name : 'monster', time: this.time, hasBase: !final, power: this.power(p) });
    if (final) return this.eliminate(p);
    p.state = 'dead'; p.respawn = RULES.respawn;
  }

  eliminate(p) {
    p.state = 'out'; p.outTime = this.time; p.outPower = this.power(p); p.army = []; p.dirty = true;
    this.msg(null, `${p.name} 탈락 — 기지 없이 쓰러졌습니다`, 'warn');
    const alive = this.players.filter((q) => q.state !== 'out');
    p.rank = alive.length + 1;
    log.info('GAMEOVER', { player: p.name, rank: p.rank, time: this.time });
    if (alive.length <= 1 && this.players.length > 1) {
      const w = alive[0];
      if (w) { w.rank = 1; this.msg(null, `${w.name} 최후의 생존자!`, 'good'); }
      this.over = { winner: w ? w.id : -1, time: this.time };
      for (const q of this.players) q.dirty = true;
      log.info('GAMEOVER', { winner: w ? w.name : 'none', time: this.time });
    }
  }

  fallBase(core, src) {                            // 기지는 다른 유저만 함락할 수 있다
    const p = this.players[core.own], gate = this.base(core.own), k = this.players[src], taken = this.guards(p);
    this.removeGate(gate);                          // 안에 있던 모두가 입구 자리로 밀려난다
    this.fx('boom', gate.x, gate.y, 0, { r: 60 });
    this.dropAt(0, gate.x, gate.y, { gold: 200 }); this.dropAt(0, gate.x, gate.y, { k: 'enh', n: 3 });
    for (const u of taken) this.dropAt(0, gate.x, gate.y, { k: `tk${u.t}`, n: 1 });   // 배치 병사를 빼앗긴다
    p.army = p.army.filter((u) => !u.guard);
    p.dirty = true;
    this.msg(null, `${p.name}의 기지가 ${k.name}에게 함락되었습니다!`, 'warn'); this.msg(p, '기지가 없습니다! 지금 죽으면 게임 오버', 'bad');
    log.info('BASE', { action: 'destroyed', owner: p.name, by: k.name, time: this.time, captured: taken.length });
  }

  // ---------- 조준·공격 ----------
  autoAim(e, range, src = e.id) {
    let best = null, bd = range;
    for (const t of this.targets(src, e.z)) {
      const d = dist(e, t) - this.rad(t) + (t.isCore ? 40 : 0);    // 코어보다 움직이는 적 우선
      if (t.hp > 0 && d < bd && this.los(e, t)) { bd = d; best = t; }
    }
    return best;
  }
  los(a, b) {
    if (a.z === 0) return true;
    const o = this.zones.get(a.z).map.o, n = Math.ceil(dist(a, b) / 8);
    for (let i = 1; i < n; i++) {
      const x = tileOf(a.x + ((b.x - a.x) * i) / n), y = tileOf(a.y + ((b.y - a.y) * i) / n);
      if (!inMap(x, y) || solidObj(o[idx(x, y)])) return false;
    }
    return true;
  }
  aimOf(p, range) {
    if (p.inp.aim !== null) return p.inp.aim;
    const t = this.autoAim(p, range);
    return t ? Math.atan2(t.y - p.y, t.x - p.x) : p.face;
  }
  shoot(src, e, a, o) {
    this.shots.push({ id: this.nextId++, src, z: e.z, x: e.x, y: e.y - 4, a, vx: Math.cos(a) * o.spd, vy: Math.sin(a) * o.spd, life: o.range / o.spd, dmg: o.dmg, k: o.k, r: o.r || 3, aoe: o.aoe || 0, pierce: o.pierce || 0, hit: o.pierce ? new Set() : null, o: o.o || {} });
  }
  // 3연격: 연달아 치면 1 → 2 → 3타로 이어지고, 3타는 적을 띄운다
  attack(p) {
    if (this.time > p.comboT) p.combo = 0;
    const c = CLASSES[p.cls], n = p.combo, fin = n === 2, a = this.aimOf(p, c.range + 10), atk = p.st.atk;
    p.combo = (n + 1) % 3; p.face = a; p.cd = c.cd * (fin ? 1.25 : 0.8); p.comboT = this.time + p.cd + RULES.comboWait; p.swing = 0.25;
    this.fx(c.melee ? 'slash' : 'fire', p.x, p.y, p.z, { a: +a.toFixed(2), who: p.id, n });
    const shot = (da, mul, q) => this.shoot(p.id, p, a + da, { spd: 300, range: c.range, k: 'arrow', ...q, dmg: atk * mul });
    if (p.cls === 'warrior') {
      this.move(p, Math.cos(a) * (fin ? 12 : 6), Math.sin(a) * (fin ? 12 : 6));
      const r = c.range + [4, 10, 18][n], arc = [1.2, 1.7, 3.2][n], mul = [1, 1.15, 1.9][n];
      if (fin) this.fx('finish', p.x, p.y, p.z, { r: r + 6 });
      for (const e of [...this.targets(p.id, p.z)]) {
        const d = dist(p, e) - this.rad(e), b = Math.atan2(e.y - p.y, e.x - p.x);
        if (e.hp > 0 && d < r && (d < 4 || angDiff(b, a) < arc)) this.damage(e, atk * mul, p.id, { kb: fin ? 20 : 7, ka: b, air: fin, stun: fin ? 0.4 : 0 });
      }
    } else if (p.cls === 'mage') {
      const q = { spd: 210, k: 'bolt', aoe: 20, o: { kb: 5 } };
      if (n === 0) shot(0, 1, q); else if (n === 1) { shot(-0.14, 0.7, q); shot(0.14, 0.7, q); } else shot(0, 1.7, { spd: 190, k: 'fireball', r: 5, aoe: 44, o: { kb: 16, air: true, stun: 0.3 } });
    } else if (n === 0) shot(0, 1, { pierce: 2, o: { kb: 4 } });
    else if (n === 1) { shot(-0.07, 0.65, { pierce: 2, o: { kb: 4 } }); shot(0.07, 0.65, { pierce: 2, o: { kb: 4 } }); }
    else for (let i = -2; i <= 2; i++) shot(i * 0.13, 0.6, { pierce: 6, o: { kb: 13, air: true } });
  }

  // 무쌍난무: 게이지가 가득 차면 잠시 무적이 되어 주위를 휩쓴다
  stepMusou(p, dt) {
    if ((p.musou -= dt) <= 0) {
      p.musou = 0; this.fx('meteor', p.x, p.y, p.z, { r: 105 });
      this.aoe(p.z, p.x, p.y, 105, p.st.atk * 3.5, p.id, { kb: 24, air: true, stun: 0.8, mu: true });
      return;
    }
    p.inv = Math.max(p.inv, 0.2);
    if ((p.musouN -= dt) > 0) return;
    p.musouN = 0.18; p.swing = 0.1;
    const atk = p.st.atk, o = { kb: 6, mu: true };
    if (p.cls === 'warrior') { this.fx('spin', p.x, p.y, p.z, { r: 70 }); this.aoe(p.z, p.x, p.y, 66, atk * 0.8, p.id, o); }
    else if (p.cls === 'mage') {
      for (let i = 0; i < 3; i++) { const b = this.R() * 6.28, r = 20 + this.R() * 75; this.fx('boom', p.x + Math.cos(b) * r, p.y + Math.sin(b) * r, p.z, { r: 34 }); }
      this.aoe(p.z, p.x, p.y, 95, atk * 0.6, p.id, o);
    } else { const b = this.R(); for (let i = 0; i < 10; i++) this.shoot(p.id, p, b + (i * Math.PI) / 5, { spd: 320, range: 150, dmg: atk * 0.55, k: 'arrow', pierce: 5, o }); }
  }

  skill(p, i) {
    const s = Number.isInteger(i) ? CLASSES[p.cls].skills[i] : null;
    if (!s) return false;
    if ((p.w?.t || 0) < s.t) { this.msg(p, `${TIERS[s.t]} 등급 이상 무기를 들면 쓸 수 있습니다`, 'bad'); return false; }
    if (p.skillCd[i] > 0 || p.stun > 0 || p.dash) return false;
    if (p.mp < s.mp) { this.msg(p, 'MP가 부족합니다', 'bad'); return false; }
    p.mp -= s.mp; p.skillCd[i] = s.cd; p.swing = 0.3;
    const atk = p.st.atk, A = this.aimOf(p, p.cls === 'warrior' ? 90 : 170), mv = p.inp.mx || p.inp.my ? Math.atan2(p.inp.my, p.inp.mx) : null;
    const spot = (r) => { const t = this.autoAim(p, r); return t ? { x: t.x, y: t.y } : { x: p.x + Math.cos(A) * r * 0.6, y: p.y + Math.sin(A) * r * 0.6 }; };
    const fx = (k, e) => this.fx(k, p.x, p.y, p.z, e), area = (q) => this.areas.push({ id: this.nextId++, z: p.z, src: p.id, ...q });
    switch (`${p.cls}${i}`) {
      case 'warrior0': fx('spin', { r: 54 }); this.aoe(p.z, p.x, p.y, 50, atk * 1.8, p.id, { kb: 16, air: true }); break;
      case 'warrior1': p.face = mv ?? A; p.dash = { a: p.face, t: 0.24, v: 380, hit: new Set(), dmg: atk * 1.5 }; fx('dash'); break;
      case 'warrior2': p.buff = 8; fx('buff'); break;
      case 'mage0': p.face = A; this.shoot(p.id, p, A, { spd: 180, range: 170, dmg: atk * 2, k: 'fireball', r: 5, aoe: 44, o: { kb: 12, air: true } }); fx('fire', { a: A }); break;
      case 'mage1': fx('frost', { r: 70 }); this.aoe(p.z, p.x, p.y, 66, atk * 1.3, p.id, { slow: 3, kb: 6 }); break;
      case 'mage2': area({ k: 'meteor', ...spot(160), r: 58, t: 0.9, dmg: atk * 3.6 }); break;
      case 'archer0': p.face = A; for (let j = -2; j <= 2; j++) this.shoot(p.id, p, A + j * 0.16, { spd: 300, range: 170, dmg: atk * 0.95, k: 'arrow', pierce: 3, o: { kb: 6 } }); fx('fire', { a: A }); break;
      case 'archer1': p.dash = { a: mv ?? A + Math.PI, t: 0.26, v: 320, hit: null }; p.inv = 0.4; fx('dash'); break;
      case 'archer2': area({ k: 'rain', ...spot(180), r: 48, t: 3, dmg: atk * 0.6, tick: 0.3, next: 0 }); break;
    }
    log.debug('SKILL', { player: p.name, skill: s.name, mp: p.mp });
    return true;
  }

  // ---------- 이동/길찾기 ----------
  move(e, dx, dy) {
    const map = this.zones.get(e.z).map;
    moveBox(e, dx, dy, (x, y) => solidAt(map, x, y));
  }
  // 구역 안에서 목표까지의 거리장(BFS). 목표 칸이 같으면 재사용, 바뀌어도 0.4초에 한 번만 계산
  field(z, key, tx, ty) {
    const k = `${z}:${key}`, f = this.fields.get(k);
    if (f && ((f.tx === tx && f.ty === ty) || this.time - f.at < 0.4)) return f.d;
    const map = this.zones.get(z).map, d = new Uint16Array(N * N).fill(FAR), q = [idx(tx, ty)];
    d[q[0]] = 0;
    for (let h = 0; h < q.length; h++) for (const s of [1, -1, N, -N]) { const i = q[h], j = i + s; if (d[j] === FAR && map.g[j] !== 2 && !solidObj(map.o[j])) { d[j] = d[i] + 1; q.push(j); } }
    this.fields.set(k, { tx, ty, at: this.time, d });
    return d;
  }
  // e 를 목표 쪽으로 한 걸음. 필드(평지)와 시야가 트인 곳은 직선, 아니면 거리장을 따라간다
  go(e, t, step, key) {
    const gap = dist(e, t);
    if (gap < 1) return;
    let a = Math.atan2(t.y - e.y, t.x - e.x);
    if (e.z !== 0 && !(gap < 120 && this.clearWalk(e, t))) {
      const map = this.zones.get(e.z).map, d = this.field(e.z, key, tileOf(t.x), tileOf(t.y)), tx = tileOf(e.x), ty = tileOf(e.y);
      let best = d[idx(tx, ty)], bx = tx, by = ty;
      for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        if ((!b && !c) || !inMap(tx + c, ty + b)) continue;
        const v = d[idx(tx + c, ty + b)];
        if (v >= best || (b && c && (solidAt(map, tx + c, ty) || solidAt(map, tx, ty + b)))) continue;
        best = v; bx = tx + c; by = ty + b;
      }
      a = Math.atan2(mid(by) - e.y, mid(bx) - e.x);
    }
    step = Math.min(step, gap);
    this.move(e, Math.cos(a) * step, Math.sin(a) * step); e.face = a;
  }
  clearWalk(a, b) {                                 // 몸 폭까지 고려한 직선 통행 가능 여부
    const n = Math.ceil(dist(a, b) / 8);
    for (let i = 1; i <= n; i++) if (this.blocked(a.z, a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n)) return false;
    return true;
  }

  // ---------- 몬스터 ----------
  addMob(k, x, y, z, s, extra = {}) {
    const hp = mobHp(k, s), m = { id: this.nextId++, isMob: true, k, s, z, x, y, hx: x, hy: y, hp, mhp: hp, face: 0, cd: 0, slow: 0, stun: 0, aggro: -1, aggroT: 0, wander: 0, wa: null, swing: 0, air: 0, kx: 0, ky: 0, ...extra };
    this.mobs.push(m);
    return m;
  }
  pickMob(s, pool = Object.keys(MOBS)) { const ks = pool.filter((k) => MOBS[k].from <= s + 1 && !MOBS[k].boss); return ks[Math.floor(this.R() * ks.length)] || 'slime'; }
  // 무리 하나: 대장 1명과 졸병들. 원거리 몬스터는 일부만 섞는다
  addPack(k, x, y, z, n, strAt, led) {
    let head = null; const lim = N * TILE - 24;
    for (let i = 0; i < n; i++) {
      const a = this.R() * 6.28, r = i ? (z ? 14 : 16 + this.R() * 38) : 0;
      let px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (!z) { px = Math.max(24, Math.min(lim, px)); py = Math.max(24, Math.min(lim, py)); } else if (this.blocked(z, px, py)) { px = x; py = y; }
      const m = this.addMob(i && MOBS[k].ranged && i % 4 ? 'goblin' : k, px, py, z, strAt(px, py));
      if (!i) { head = m; if (led) { m.lead = true; m.hp = m.mhp = Math.round(m.mhp * RANK.lead.hp); } }
    }
    return head;
  }
  spawnField() {
    for (let i = 0; i < 20; i++) {
      const q = { x: 40 + this.R() * (N * TILE - 80), y: 40 + this.R() * (N * TILE - 80) };
      if (this.players.some((p) => p.state !== 'out' && p.z === 0 && dist(p, q) < (this.time ? 260 : 120)) || this.gates.some((b) => dist(b, q) < 60)) continue;
      const at = (x, y) => fieldStr(this.centerDist(x, y)), [lo, hi] = RULES.pack;
      return this.addPack(this.pickMob(at(q.x, q.y)), q.x, q.y, 0, lo + Math.floor(this.R() * (hi - lo + 1)), at, true);
    }
    return null;
  }

  // 근처에 유저가 없는 몬스터는 재워 두고, 깨어 있는 몬스터끼리는 겹치지 않게 밀어낸다
  stepMobs(dt) {
    const cells = new Map(), live = this.players.filter((p) => p.state === 'alive');
    for (const m of [...this.mobs]) {
      if (m.dead || !this.zones.has(m.z) || !live.some((p) => p.z === m.z && (m.z || (Math.abs(p.x - m.x) < 460 && Math.abs(p.y - m.y) < 400)))) continue;
      this.stepMob(m, dt);
      const key = m.z * 1e6 + Math.floor(m.y / 13) * 1000 + Math.floor(m.x / 13), o = cells.get(key);
      if (!o) { cells.set(key, m); continue; }
      const a = Math.abs(m.x - o.x) + Math.abs(m.y - o.y) > 0.5 ? Math.atan2(m.y - o.y, m.x - o.x) : (m.id * 2.4) % 6.28;
      this.move(m, Math.cos(a) * 0.9, Math.sin(a) * 0.9);
    }
  }

  stepMob(m, dt) {
    const d = MOBS[m.k];
    m.cd -= dt; m.swing -= dt; m.slow -= dt; m.aggroT -= dt;
    m.air = Math.max(0, m.air - dt);
    if (Math.abs(m.kx) + Math.abs(m.ky) > 6) { this.move(m, m.kx * dt, m.ky * dt); const f = Math.exp(-9 * dt); m.kx *= f; m.ky *= f; }   // 밀려나는 관성
    if (m.stun > 0) { m.stun -= dt; return; }
    const step = d.spd * (m.slow > 0 ? 0.45 : 1) * dt;
    let t = null, bd = m.z ? 105 : 80;
    for (const e of this.targets(-1, m.z)) {
      if (e.hp <= 0 || e.isCore) continue;
      const q = dist(m, e) - (e.own === undefined && e.id === m.aggro && m.aggroT > 0 ? 60 : 0);
      if (q < bd && this.los(m, e)) { bd = q; t = e; }
    }
    if (!t && m.aggroT > 0) { const p = this.players[m.aggro]; if (p?.state === 'alive' && p.z === m.z && dist(m, p) < 280) t = p; }
    if (t) {
      const q = dist(m, t) - this.rad(t);
      if (q < d.range && (!d.ranged || this.los(m, t))) {
        m.face = Math.atan2(t.y - m.y, t.x - m.x);
        if (m.cd > 0) return;
        m.cd = d.cd; m.swing = 0.25;
        const atk = mobAtk(m.k, m.s) * (d.boss ? 1 : m.chief ? RANK.chief.atk : m.lead ? RANK.lead.atk : 1);
        if (d.ranged) this.shoot(-1, m, m.face, { spd: 150, range: d.range + 30, dmg: atk, k: m.k === 'imp' ? 'ember' : 'bone', aoe: m.k === 'imp' ? 16 : 0 });
        else if (d.boss) { this.fx('slam', m.x, m.y, m.z, { r: 46 }); this.aoe(m.z, m.x, m.y, 42, atk, -1, { kb: 16 }); }
        else this.damage(t, atk, -1, { kb: 3, ka: m.face });
        return;
      }
      this.go(m, t, step, t.isUnit ? `u${t.id}` : `p${t.id}`);
      return;
    }
    m.wander -= dt;                              // 배회: 던전 몬스터는 자기 방을 벗어나지 않는다
    if (m.wander <= 0) { m.wander = 1 + this.R() * 3; m.wa = this.R() < 0.4 ? null : m.z && Math.hypot(m.x - m.hx, m.y - m.hy) > 36 ? Math.atan2(m.hy - m.y, m.hx - m.x) : this.R() * 6.28; }
    if (m.wa !== null) { this.move(m, Math.cos(m.wa) * step * 0.5, Math.sin(m.wa) * step * 0.5); m.face = m.wa; }
  }

  // ---------- 병사 행동 ----------
  stepUnit(u, dt) {
    const p = this.players[u.own], d = UNITS[u.k], post = u.guard && { x: mid(u.guard.x), y: mid(u.guard.y) };
    u.cd -= dt; u.swing -= dt; u.slow -= dt;
    if (this.time - u.hitT > 6) u.hp = Math.min(u.mhp, u.hp + u.mhp * 0.04 * dt);
    if (u.stun > 0) { u.stun -= dt; return; }
    const step = d.spd * (u.slow > 0 ? 0.55 : 1) * dt, hub = post || p, i = post ? 0 : this.squad(p).indexOf(u), home = post || this.slot(p, i);
    if (!post && (u.z !== p.z || dist(u, p) > 300)) { u.z = p.z; u.x = p.x; u.y = p.y; return; }
    if (u.k === 'heal') {
      let t = null, low = 0.92;
      for (const e of [p, ...this.units]) if ((e === p ? p.state === 'alive' : e.own === u.own) && e.z === u.z && e.hp > 0 && dist(u, e) < d.range) { const r = e.hp / (e.mhp ?? e.st.hp); if (r < low) { low = r; t = e; } }
      if (t && u.cd <= 0) { u.cd = d.cd; u.swing = 0.3; const m = t.mhp ?? t.st.hp; t.hp = Math.min(m, t.hp + u.atk * 1.4 + m * 0.015); this.fx('healed', t.x, t.y, u.z); }
      if (dist(u, home) > 8) this.go(u, home, step, `h${u.id}`);
      return;
    }
    let t = null, bd = post ? 150 : 120;
    for (const e of this.targets(u.own, u.z)) { if (e.hp <= 0) continue; const q = dist(hub, e) * 0.5 + dist(u, e) * 0.5 + (e.isCore ? 30 : 0); if (q < bd && this.los(u, e)) { bd = q; t = e; } }
    if (t && dist(u, hub) < (post ? 190 : 210)) {
      const q = dist(u, t) - this.rad(t), a = Math.atan2(t.y - u.y, t.x - u.x);
      if (q > d.range * 0.9) return this.go(u, t, step, `u${u.id}`);
      u.face = a;
      if (u.cd > 0) return;
      u.cd = d.cd; u.swing = 0.25;
      if (u.k === 'sword') { this.fx('stab', u.x, u.y, u.z, { a: +a.toFixed(2) }); this.damage(t, u.atk, u.own, { unit: true, kb: 2, ka: a }); }
      else this.shoot(u.own, u, a, { spd: u.k === 'bow' ? 270 : 190, range: d.range + 30, dmg: u.atk, k: u.k === 'bow' ? 'arrow' : 'bolt', aoe: d.aoe || 0, o: { unit: true } });
      return;
    }
    if (dist(u, home) > 7) this.go(u, home, step * (dist(u, home) > 60 ? 1.35 : 1), `h${u.id}`); else if (post) u.face = Math.PI / 2;
  }

  // ---------- 틱 ----------
  step(dt = TICK) {
    this.time += dt; this.tick++;
    if (this.time >= RULES.safe && this.time - dt < RULES.safe) { this.msg(null, '보호 시간 종료! 이제 다른 유저와 싸우고 상대 기지를 공격할 수 있습니다', 'warn'); this.events.push({ e: 'fx', k: 'horn', to: -1, x: 0, y: 0 }); log.info('MATCH', { event: 'pvp_on', powers: this.players.map((p) => this.power(p)).join('/') }); }
    this.units = [];
    for (const p of this.players) for (const u of p.army) {
      if (u.down > 0) { if ((u.down -= dt) <= 0) { u.hp = u.mhp; p.dirty = true; if (u.guard) { u.z = this.base(p.id).zone; u.x = mid(u.guard.x); u.y = mid(u.guard.y); } else { u.z = p.z; u.x = p.x; u.y = p.y; } } continue; }
      if (u.guard || p.state === 'alive') this.units.push(u);
    }
    for (const p of this.players) this.stepPlayer(p, dt);
    for (const u of [...this.units]) if (u.hp > 0 && this.zones.has(u.z)) this.stepUnit(u, dt);
    this.stepMobs(dt);
    this.stepShots(dt); this.stepAreas(dt);
    for (const g of [...this.gates]) {
      if (g.core && this.time - g.core.hitT > 8) g.core.hp = Math.min(g.core.mhp, g.core.hp + g.core.mhp * 0.008 * dt);
      if (g.cleared && this.time - g.cleared > 8 && !this.players.some((p) => p.z === g.zone)) { this.removeGate(g); this.fillDungeons(); }   // 정복된 던전 입구는 닫히고 다른 곳에 열린다
    }
    for (const d of this.drops) { d.ttl -= dt; d.wait -= dt; }
    this.drops = this.drops.filter((d) => d.ttl > 0);
    this.mobs = this.mobs.filter((m) => !m.dead);
    if (this.tick % 30 === 0) { if (this.fieldCount() < RULES.fieldMobs) this.spawnField(); }
  }

  stepPlayer(p, dt) {
    if (p.state === 'out') return;
    if (p.state === 'dead') {
      if ((p.respawn -= dt) > 0) return;
      const b = this.base(p.id);
      if (!b) return this.eliminate(p);          // 부활 대기 중 기지 함락
      p.state = 'alive'; p.hp = p.st.hp; p.mp = p.st.mp; p.lastBy = undefined;
      this.moveTo(p, b.zone, b.core.x, b.core.y + 26); p.inv = 2.5; this.fx('level', p.x, p.y, p.z);
      log.info('SPAWN', { player: p.name, reason: 'respawn' });
      return;
    }
    if (p.bot && !this.over) think(this, p, dt);
    p.cd -= dt; p.potCd -= dt; p.slow -= dt; p.inv -= dt; p.swing -= dt; p.buff -= dt;
    if (p.musou > 0) this.stepMusou(p, dt);
    for (let i = 0; i < 3; i++) p.skillCd[i] -= dt;
    const home = this.base(p.id)?.zone === p.z, calm = this.time - p.hitT > 5;
    p.hp = Math.min(p.st.hp, p.hp + p.st.hp * dt * (home ? (calm ? 0.08 : 0.015) : calm ? 0.015 : 0));
    p.mp = Math.min(p.st.mp, p.mp + p.st.mp * dt * (home ? 0.05 : 0.028));
    if (p.dash) {
      const D = p.dash;
      this.move(p, Math.cos(D.a) * D.v * dt, Math.sin(D.a) * D.v * dt);
      if (D.hit) for (const e of [...this.targets(p.id, p.z)]) if (e.hp > 0 && !D.hit.has(e) && dist(p, e) < 18 + this.rad(e)) { D.hit.add(e); this.damage(e, D.dmg, p.id, { stun: 1.2, kb: 10, ka: D.a }); }
      if ((D.t -= dt) <= 0) p.dash = null;
    } else if (p.stun > 0) p.stun -= dt;
    else {
      const { mx, my } = p.inp, l = Math.hypot(mx, my);
      if (l > 0.1) {
        const k = (p.st.spd * (p.slow > 0 ? 0.55 : 1) * (p.swing > 0 ? 0.6 : 1) * dt) / Math.max(1, l);
        this.move(p, mx * k, my * k);
        if (p.swing <= 0) p.face = Math.atan2(my, mx);
      }
      if (p.inp.atk && p.cd <= 0 && p.musou <= 0) this.attack(p);
    }
    if (p.state === 'alive') this.pickup(p);
  }

  stepShots(dt) {
    for (const s of [...this.shots]) {
      const map = this.zones.get(s.z)?.map;
      s.life -= dt;
      if (!map) { s.life = 0; continue; }
      const n = Math.ceil((Math.hypot(s.vx, s.vy) * dt) / 6);
      for (let i = 0; i < n && s.life > 0; i++) {
        s.x += (s.vx * dt) / n; s.y += (s.vy * dt) / n;
        const tx = tileOf(s.x), ty = tileOf(s.y + 3), stop = !inMap(tx, ty) || solidObj(map.o[idx(tx, ty)]);
        let hit = null;
        if (!stop) for (const e of this.targets(s.src, s.z)) if (e.hp > 0 && !s.hit?.has(e) && Math.abs(e.x - s.x) < this.rad(e) + s.r && Math.abs(e.y - 4 - s.y) < this.rad(e) + s.r + 2) { hit = e; break; }
        if (!hit && !stop) continue;
        if (hit && s.pierce > 0) { s.pierce--; s.hit.add(hit); this.damage(hit, s.dmg, s.src, { ...s.o, ka: s.a }); continue; }
        s.life = 0;
        if (s.aoe) { this.fx('boom', s.x, s.y, s.z, { r: s.aoe }); this.aoe(s.z, s.x, s.y, s.aoe, s.dmg, s.src, s.o); }
        else if (hit) this.damage(hit, s.dmg, s.src, { ...s.o, ka: s.a });
        else this.fx('tick', s.x, s.y, s.z);
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
  }
  stepAreas(dt) {
    for (const a of [...this.areas]) {
      a.t -= dt;
      if (!this.zones.has(a.z)) { a.t = 0; continue; }
      if (a.k === 'meteor' && a.t <= 0) { this.fx('meteor', a.x, a.y, a.z, { r: a.r }); this.aoe(a.z, a.x, a.y, a.r, a.dmg, a.src, { kb: 18, stun: 0.6, air: true }); }
      if (a.k === 'rain' && (a.next -= dt) <= 0) { a.next = a.tick; this.aoe(a.z, a.x, a.y, a.r, a.dmg, a.src, { slow: 0.5 }); }
    }
    this.areas = this.areas.filter((a) => a.t > 0);
  }

  // ---------- 스냅샷 ----------
  // 같은 구역의 화면 주변만 담는다. 입구 정보(E)는 전원에게 공개. 개인 정보(me)는 바뀐 경우에만 포함.
  snapshot(pid, full = false) {
    const p = this.players[pid], out = p.state === 'out';
    let v = p;
    if (out) { const w = this.players[p.watch]; v = w && w.state !== 'out' ? w : this.players.find((q) => q.state !== 'out') || p; }
    const zid = this.zones.has(v.z) ? v.z : 0, see = (e) => e.z === zid && Math.abs(e.x - v.x) < 400 && Math.abs(e.y - v.y) < 360, r1 = (n) => Math.round(n * 10) / 10, r2 = (n) => Math.round(n * 100) / 100;
    if (p.seenZone !== zid) { p.seenZone = zid; full = true; }
    const z = this.zones.get(zid), gate = this.gateOf(zid), fl = (e) => (e.swing > 0 ? 1 : 0) | (e.slow > 0 ? 4 : 0) | (e.stun > 0 ? 8 : 0);
    const s = {
      t: 'snap', now: r2(this.time), ph: this.time - v.hitT < 5 || this.time - (this.base(v.id)?.core.hitT ?? -99) < 6 ? 'fight' : 'calm', safe: Math.max(0, Math.ceil(RULES.safe - this.time)), pvp: this.pvpOn, v: v.id, over: this.over,
      z: { id: zid, ...z.desc, own: gate?.own, need: gate?.grade ? needPower(dungeonStr(gate.grade)) : 0, done: !!gate?.cleared },
      P: this.players.filter((q) => q.state === 'alive' && see(q)).map((q) => [q.id, r1(q.x), r1(q.y), r2(q.face), Math.ceil(q.hp), q.st.hp, this.power(q), fl(q) | (q.buff > 0 ? 2 : 0) | (q.inv > 0 ? 16 : 0) | (q.dash ? 32 : 0) | (q.musou > 0 ? 64 : 0), q.w?.t || 1, q.a?.t || 1]),
      M: this.mobs.filter((m) => !m.dead && see(m)).map((m) => [m.id, r1(m.x), r1(m.y), r2(m.face), m.hp, m.mhp, r2(m.air), fl(m) | (m.chief ? 128 : 0) | (m.lead ? 256 : 0), m.k]),
      U: this.units.filter((u) => u.hp > 0 && see(u)).map((u) => [u.id, r1(u.x), r1(u.y), r2(u.face), Math.ceil(u.hp), u.mhp, u.t, fl(u), u.k, u.own]),
      J: this.shots.filter(see).map((q) => [q.id, r1(q.x), r1(q.y), r2(q.a), q.k]),
      D: this.drops.filter(see).map((d) => [d.id, Math.round(d.x), Math.round(d.y), d.gold ? 'gold' : d.g ? `g${d.g.t}${d.g.s}${d.g.c || ''}` : d.k]),
      A: this.areas.filter(see).map((a) => [a.id, a.k, Math.round(a.x), Math.round(a.y), a.r, r2(a.t)]),
      C: gate?.core ? [gate.own, gate.core.x, gate.core.y, Math.ceil(gate.core.hp), gate.core.mhp] : null,
      ev: this.events.filter((e) => (e.to === undefined ? see(e) : e.to === -1 || e.to === pid)),
    };
    if (full || this.tick % 15 < 2) {
      s.o = [...z.opened];
      s.S = this.players.map((q) => { const c = this.base(q.id)?.core; return { id: q.id, name: q.name, cls: q.cls, pw: this.power(q), bot: q.bot, st: q.state, k: q.kills, pk: q.pk, rank: q.rank, c: c ? Math.ceil((c.hp / c.mhp) * 100) : null }; });
      const cnt = new Map(); for (const m of this.mobs) cnt.set(m.z, (cnt.get(m.z) || 0) + 1);
      s.E = this.gates.map((g) => {
        const e = { id: g.id, k: g.k, tx: g.tx, ty: g.ty, in: this.players.filter((q) => q.state === 'alive' && q.z === g.zone).map((q) => q.id), mobs: cnt.get(g.zone) || 0 };
        if (g.k === 'dungeon') return Object.assign(e, { grade: g.grade, theme: g.theme, need: needPower(dungeonStr(g.grade)), crates: this.zones.get(g.zone).map.crates.length - this.zones.get(g.zone).opened.size, done: !!g.cleared });
        const gs = this.guards(this.players[g.own]).filter((u) => u.down <= 0);
        return Object.assign(e, { own: g.own, need: armyPower(gs), guards: gs.length, core: Math.ceil((g.core.hp / g.core.mhp) * 100) });
      });
    }
    s.my = { hp: Math.ceil(p.hp), mp: Math.floor(p.mp), cd: p.skillCd.map((x) => Math.max(0, r1(x))), pot: Math.max(0, r1(p.potCd)), st: p.state, rs: Math.ceil(p.respawn), mu: Math.floor(p.mu), hits: this.time < p.hitsT ? p.hits : 0, ko: this.time < p.koT ? p.ko : 0 };
    if (full || p.dirty) {
      s.me = {
        id: pid, cls: p.cls, gold: p.gold, items: p.items, gear: p.gear, w: p.w, a: p.a, st: p.st, base: !!this.base(pid), camp: this.campCost(p), rank: p.rank, outTime: p.outTime, kills: p.kills, pk: p.pk, cleared: p.cleared, koBest: p.koBest,
        pw: out ? p.outPower : this.power(p), wp: weaponPower(p.w), force: this.force(p), army: p.army.map((u) => ({ id: u.id, k: u.k, t: u.t, g: u.guard, hurt: u.down > 0, mhp: u.mhp, atk: Math.round(u.atk) })),
      };
      p.dirty = false;
    }
    return s;
  }
  flushEvents() { this.events = []; }
}

// ---------- 명령 처리기 ----------
const findGear = (p, id) => (p.w?.id === id ? p.w : p.a?.id === id ? p.a : p.gear.find((g) => g.id === id));
const dropGear = (p, id) => { const i = p.gear.findIndex((g) => g.id === id); return i < 0 ? null : p.gear.splice(i, 1)[0]; };
const unit = (p, id) => p.army.find((u) => u.id === id);
const forge = (g, p, ok, text) => g.events.push({ e: 'forge', to: p.id, ok, text });

const COMMANDS = {
  skill: (g, p, m) => g.skill(p, m.i),
  musou(g, p) {
    if (p.mu < 100 || p.musou > 0) return false;
    p.mu = 0; p.musou = RULES.musouTime; p.musouN = 0; p.stun = p.slow = 0; p.dash = null;
    g.fx('level', p.x, p.y, p.z); g.msg(p, `무쌍난무 — ${MUSOU[p.cls]}!`, 'warn');
    log.info('COMBAT', { event: 'musou', player: p.name, time: g.time, hits: p.hits, ko: p.ko });
    return true;
  },
  pot(g, p, m) {
    if (!['hp', 'mp'].includes(m.k) || p.potCd > 0) return false;
    if (!p.items[m.k]) { g.msg(p, `${ITEMS[m.k].name}이 없습니다`, 'bad'); return false; }
    if (m.k === 'hp' ? p.hp >= p.st.hp : p.mp >= p.st.mp) return false;
    g.give(p, m.k, -1); p.potCd = 4;
    if (m.k === 'hp') p.hp = Math.min(p.st.hp, p.hp + p.st.hp * 0.45); else p.mp = Math.min(p.st.mp, p.mp + p.st.mp * 0.6);
    g.fx('potion', p.x, p.y, p.z, { k2: m.k });
    return true;
  },
  recall(g, p) {
    const b = g.base(p.id);
    if (!b || !p.items.recall) { g.msg(p, b ? '귀환석이 없습니다' : '돌아갈 기지가 없습니다', 'bad'); return false; }
    if (g.time - p.hitT < 3) { g.msg(p, '전투 중에는 쓸 수 없습니다', 'bad'); return false; }
    g.give(p, 'recall', -1); g.fx('spawn', p.x, p.y, p.z); g.moveTo(p, b.zone, b.core.x, b.core.y + 26); g.fx('level', p.x, p.y, p.z);
    return true;
  },
  enter(g, p, m) {                                 // 필드의 입구로 들어가기
    const gate = g.gates.find((q) => q.id === m.id);
    if (!gate || p.z !== 0 || dist(gate, p) > RULES.useRadius) return false;
    if (gate.k === 'base' && gate.own !== p.id) {
      if (!g.pvpOn) { g.msg(p, '보호 시간에는 상대 기지에 들어갈 수 없습니다', 'bad'); return false; }
      g.msg(g.players[gate.own], `${josa(p.name, '이', '가')} 기지에 침입했습니다!`, 'bad');
    }
    const s = g.startOf(gate.zone); g.moveTo(p, gate.zone, s.x, s.y);
    log.info('ZONE', { player: p.name, enter: gate.k, grade: gate.grade ?? '-', owner: gate.own ?? '-', force: g.force(p), need: gate.k === 'dungeon' ? needPower(dungeonStr(gate.grade)) : armyPower(g.guards(g.players[gate.own])) });
    return true;
  },
  exit(g, p) {
    const gate = g.gateOf(p.z);
    if (!gate || dist(g.startOf(p.z), p) > RULES.useRadius) return false;
    g.leaveZone(p, gate);
    return true;
  },
  open(g, p) {
    const z = g.zones.get(p.z); let best = -1, bd = RULES.useRadius;
    z.map.crates.forEach((c, i) => { const d = Math.hypot(mid(c.x) - p.x, mid(c.y) - p.y); if (!z.opened.has(i) && d < bd) { bd = d; best = i; } });
    if (best < 0) return false;
    g.openCrate(p, z, best);
    return true;
  },
  camp(g, p) {                                     // 함락된 기지를 현재 위치에 다시 세우기
    if (g.base(p.id)) return false;
    if (p.z !== 0) { g.msg(p, '필드에서만 기지를 세울 수 있습니다', 'bad'); return false; }
    const tx = Math.max(4, Math.min(N - 5, tileOf(p.x))), ty = Math.max(5, Math.min(N - 6, tileOf(p.y)));
    if (g.gates.some((q) => Math.hypot(q.tx - tx, q.ty - ty) < 5)) { g.msg(p, '다른 입구와 너무 가깝습니다', 'bad'); return false; }
    if (!g.pay(p, { gold: g.campCost(p) })) return false;
    p.camps++;
    g.addBase(p, tx, ty); g.msg(p, '기지 완성! 이제 죽어도 여기서 부활합니다', 'good');
    return true;
  },
  recruit(g, p, m) {                               // 병사 선택권 사용: 원하는 병과를 고른다
    const t = m.tier, k = `tk${t}`;
    if (!Number.isInteger(t) || !UNIT_KEYS.includes(m.k) || !p.items[k]) return false;
    const u = g.addUnit(p, m.k, t);
    if (!u) { g.msg(p, `병사가 가득 찼습니다 (부대 ${RULES.maxSquad} + 기지 ${RULES.maxGuard})`, 'bad'); return false; }
    g.give(p, k, -1); g.fx('level', p.x, p.y, p.z);
    forge(g, p, true, `${TIERS[t]} ${UNITS[m.k].name} 합류! (${u.guard ? '기지 배치' : '부대 동행'})`);
    log.info('ARMY', { action: 'recruit', player: p.name, unit: m.k, tier: t, power: g.power(p) });
    return true;
  },
  guard(g, p, m) {                                 // 기지 배치. x,y 를 주면 그 칸에(기지 안에 있을 때만)
    const u = unit(p, m.id);
    if (!u) return false;
    const at = m.x !== undefined || m.y !== undefined;
    if (at && p.z !== g.base(p.id)?.zone) { g.msg(p, '내 기지 안에서만 자리를 정할 수 있습니다', 'bad'); return false; }
    const err = at ? g.setGuard(p, u, Number.isInteger(m.x) ? m.x : NaN, m.y) : g.setGuard(p, u);
    if (err) { g.msg(p, err, 'bad'); return false; }
    log.debug('ARMY', { action: 'guard', player: p.name, unit: u.k, x: u.guard.x, y: u.guard.y });
    return true;
  },
  follow(g, p, m) {
    const u = unit(p, m.id);
    if (!u?.guard) return false;
    if (g.squad(p).length >= RULES.maxSquad) { g.msg(p, `부대는 최대 ${RULES.maxSquad}명입니다`, 'bad'); return false; }
    u.guard = null; u.z = p.z; u.x = p.x; u.y = p.y;
    return true;
  },
  merge(g, p, m) {                                 // 같은 병과·등급 병사 2명 → 상위 등급 1명
    const a = unit(p, m.id), b = a && p.army.find((u) => u !== a && u.k === a.k && u.t === a.t);
    if (!b || a.t >= 5) { g.msg(p, '같은 병과·같은 등급 병사가 2명 필요합니다', 'bad'); return false; }
    if (!g.pay(p, { gold: fuseCost(a.t) })) return false;
    const old = a.guard; p.army = p.army.filter((u) => u !== a && u !== b); g.units = g.units.filter((u) => u !== a && u !== b);
    const u = g.addUnit(p, a.k, a.t + 1);
    if (old) g.setGuard(p, u, old.x, old.y); else if (u.guard) g.msg(p, '새 병사는 기지에 배치되었습니다');
    forge(g, p, true, `병사 승급! ${TIERS[u.t]} ${UNITS[u.k].name}`);
    log.info('ARMY', { action: 'merge', player: p.name, unit: u.k, tier: u.t, power: g.power(p) });
    return true;
  },
  tfuse(g, p, m) {                                 // 선택권 2장 → 상위 선택권 1장
    if (!Number.isInteger(m.tier) || m.tier < 1 || m.tier > 4 || (p.items[`tk${m.tier}`] || 0) < 2 || !g.pay(p, { gold: fuseCost(m.tier) })) return false;
    g.give(p, `tk${m.tier}`, -2); g.give(p, `tk${m.tier + 1}`, 1);
    forge(g, p, true, `${TIERS[m.tier + 1]} 병사 선택권으로 합성!`);
    return true;
  },
  equip(g, p, m) {
    const it = p.gear.find((q) => q.id === m.id);
    if (!it) return false;
    if (it.s === 'w' && it.c !== p.cls) { g.msg(p, `${CLASSES[it.c].name} 전용 무기입니다`, 'bad'); return false; }
    dropGear(p, it.id);
    if (p[it.s]) p.gear.push(p[it.s]);
    p[it.s] = it; g.calc(p);
    log.debug('EQUIP', { player: p.name, item: gearName(it), power: g.power(p) });
    return true;
  },
  enh(g, p, m) {
    const it = findGear(p, m.id);
    if (!it || it.p >= RULES.maxPlus || !g.pay(p, enhCost(it.p))) return false;
    const before = it.p, from = g.power(p), ok = g.R() < enhChance(it.p);
    if (ok) { it.p++; g.calc(p); }
    forge(g, p, ok, ok ? `강화 성공! ${gearName(it)}` : `강화 실패… ${gearName(it)} (장비는 유지)`);
    log.info('CRAFT', { action: 'enhance', player: p.name, item: gearName(it), before, after: it.p, chance: enhChance(before), powerBefore: from, powerAfter: g.power(p) });
    return true;
  },
  fuse(g, p, m) {
    const a = findGear(p, m.a), b = p.gear.find((q) => q.id === m.b);
    if (!a || !b || a === b || a.s !== b.s || a.t !== b.t || a.t >= 5) { g.msg(p, '같은 종류·같은 등급 장비 2개가 필요합니다', 'bad'); return false; }
    if (!g.pay(p, { gold: fuseCost(a.t) })) return false;
    dropGear(p, b.id);
    const r = g.makeGear(a.s, a.t + 1, a.s === 'w' ? p.cls : null);
    r.p = Math.max(a.p, b.p) >> 1;
    if (p[a.s] === a) { p[a.s] = r; g.calc(p); } else p.gear[p.gear.indexOf(a)] = r;   // 결과는 재료 자리에 그대로
    forge(g, p, true, `합성 성공! [${TIERS[r.t]}] ${gearName(r)}`);
    log.info('CRAFT', { action: 'fuse', player: p.name, from: a.t, to: r.t, item: gearName(r), power: g.power(p) });
    return true;
  },
  dis(g, p, m) {
    const it = dropGear(p, m.id);
    if (!it) return false;
    for (const [k, n] of Object.entries(dismantle(it))) { g.give(p, k, n); g.events.push(k === 'gold' ? { e: 'get', to: p.id, gold: n } : { e: 'get', to: p.id, k, n }); }
    return true;
  },
};
