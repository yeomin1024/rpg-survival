// VERSION: v8.5.0 — 2026-12-30 — 사거리 원, 레벨별 배 크기, 꾸러미 단계, 전리품 강조
// 위에서 내려다본 바다. 화면 x = 바다 x, 화면 아래 = 바다 +z. 서버·엔진이 보낸 스냅샷만 그리며 앞일을 미리 계산하지 않는다(두 스냅샷 사이 보간만).
import { OBJS, BUNDLE, bundleRec, bundleCap, sizeAt, LV_COLORS, SAFE, LOUNGE, PART_KEYS, PARTS, MOBS, MOB_KEYS, PICKUPS, RULES, PLAYER_COLORS, wd } from '../shared/data.js';
import { key, whyNot, cellsOf } from '../shared/build.js';
import { log } from '../shared/log.js';
import { drawPart, drawDrop, island, disc, oval, MOB_ART } from './art.js';

const TAU = Math.PI * 2, SPAN = RULES.half * 2, near0 = (v) => v - Math.round(v / SPAN) * SPAN, lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => a - Math.round(a / TAU) * TAU;
const MAXP = 700, VIEW_R = 54;          // 스냅샷이 몬스터를 보내는 거리(56)보다 넓게 보이지 않게 한다

export class View {
  constructor(canvas, over, touch) {
    this.cv = canvas; this.g = canvas.getContext('2d'); if (!this.g) throw new Error('2d context'); over.hidden = true; this.touch = touch; this.top = true;
    this.zoom = 1; this.behind = false; this.dragT = 0; this.orbit = { yaw: 0, pitch: 0, d: 11 }; this.mouse = null; this.build = null; this.first = true;
    this.names = []; this.reset(); this.sea = this.makeSea(); this.resize();
    log.info('RENDER', { event: 'view2d_ready', w: this.W, h: this.H, dpr: this.dpr });
  }
  get yaw() { return 0; } set yaw(v) { /* 위에서 보는 화면은 돌리지 않는다 */ }
  setQuality(q) { this.pr = { low: 1, mid: 1.5, high: 2 }[q] ?? (this.touch ? 1.5 : 2); this.resize(); }
  resize() { this.W = innerWidth; this.H = innerHeight; this.dpr = Math.min(devicePixelRatio || 1, this.pr ?? (this.touch ? 1.5 : 2)); this.cv.width = this.W * this.dpr; this.cv.height = this.H * this.dpr; }
  reset() { this.snaps = []; this.cars = new Map(); this.parts = []; this.fxs = []; this.nums = []; this.K = []; this.U = null; this.pickL = []; this.shake = 0; this.first = true; this.rt = undefined; this.cx = 0; this.cz = 0; this.s = 0; }

  // ── 받은 상태
  onSnap(s) {
    s.at = performance.now(); s.m = new Map(s.M.map((m) => [m[0], m])); s.p = new Map(s.P.map((p) => [p[0], p])); this.snaps.push(s); if (this.snaps.length > 6) this.snaps.shift();
    for (const id of this.cars.keys()) if (!s.p.has(id)) this.cars.delete(id);
    this.unwrap(s); if (s.names) this.ship = !!s.ship; if (s.names) this.names = s.names; if (s.K) this.K = s.K;
    this.lvOf = new Map(s.P.map((p) => [p[0], p[12]])); for (const [id, , L, body] of s.B) this.setCar(id, L, body);
  }
  // 이어진 바다: 받은 좌표를 보고 있는 배에서 가까운 쪽으로 옮겨 끊김 없이 그린다
  nx(x) { return this.U ? this.U[0] + near0(x - this.U[0]) : x; }
  nz(z) { return this.U ? this.U[1] + near0(z - this.U[1]) : z; }
  unwrap(s) {
    const v = s.p.get(s.cam); if (v[7]) return;
    this.U = this.U ? [this.nx(v[1]), this.nz(v[2])] : [v[1], v[2]]; const X = (o, i) => { o[i] = this.nx(o[i]); o[i + 1] = this.nz(o[i + 1]); };
    for (const p of s.P) if (!p[7]) X(p, 1); for (const o of [s.M, s.D, s.O]) for (const q of o) X(q, 2); if (s.king) X(s.king, 0);
    for (const e of s.ev) if (e.x !== undefined && !e.zone) { e.x = this.nx(e.x); e.z = this.nz(e.z); if (e.tx !== undefined) { e.tx = this.nx(e.tx); e.tz = this.nz(e.tz); } if (e.pts) for (let i = 0; i < e.pts.length; i += 2) X(e.pts, i); }
  }
  setCar(id, L, body = 0) {
    const old = this.cars.get(id), map = new Map(); map.body = body; map.ship = this.ship;
    for (const [x, y, z, ki, lv, evo] of L) { const k = PART_KEYS[ki], h = key(x, y, z), o = old?.map.get(h); map.set(h, { x, y, z, k, lv, evo, aim: o?.k === k ? o.aim : 0, to: o?.k === k ? o.to : undefined, kick: 0 }); }
    const cells = cellsOf(map), rows = new Map(); for (const [x, z] of cells) { const r = rows.get(z) || [x, x]; rows.set(z, [Math.min(r[0], x), Math.max(r[1], x)]); }
    const c = { sz: this.ship ? sizeAt((this.lvOf?.get(id) || 1) - 1) : 1, map, cells, rows, order: [...map.values()].sort((a, b) => a.y - b.y), low: old?.low || [], x: old?.x ?? 0, z: old?.z ?? 0, a: old?.a ?? 0 };
    c.hl = Math.max(...cells.map((q) => Math.max(Math.abs(q[0]), Math.abs(q[1])))) * c.sz; this.cars.set(id, c);
  }

  // ── 효과
  p(x, z, vx, vz, life, size, color) { if (this.parts.length < MAXP) this.parts.push({ x, z, vx, vz, t: life, life, s: size, c: color }); }
  burst(x, z, n, sp, color, size = 0.25, life = 0.6) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, u = Math.random() * sp; this.p(x, z, Math.cos(a) * u, Math.sin(a) * u, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random()), Array.isArray(color) ? color[i % color.length] : color); } }
  fx(o) { if (this.fxs.length < 220) { o.life = o.t; this.fxs.push(o); } }
  ring(x, z, r, c, t = 0.45, fill = false) { this.fx({ k: 'ring', x, z, r, c, t, fill }); }
  line(pts, c, w, t) { this.fx({ k: 'line', pts, c, w, t }); }
  ball(x, z, tx, tz, t, r, c, arc = 1) { this.fx({ k: 'ball', x, z, tx, tz, t, r, c, arc }); }
  events(L, sfx) {
    const me = this.camId;
    for (const e of L) {
      const own = e.who === me;
      switch (e.e) {
        case 'hit': if (this.nums.length < 70) this.nums.push({ x: e.x + Math.random() - 0.5, z: e.z - e.h * 0.4, v: e.v, t: 0.7, c: e.c ? '#ffd23a' : '#fff', s: e.c ? 20 : 13, dim: e.by !== me }); if (e.by === me) sfx('hit'); break;
        case 'hurt': this.burst(e.x, e.z, 3, 5, ['#ff7a4a', '#ffd060'], 0.18, 0.4); if (own) { this.nums.push({ x: e.x, z: e.z, v: e.v, t: 0.8, c: '#ff6a5a', s: 16 }); this.shake = Math.max(this.shake, 0.12); sfx('hurt'); } break;
        case 'shot': {
          const q = this.cars.get(e.who), T = q?.map.get(e.i); if (T) { T.to = Math.atan2(e.tx - e.x, e.tz - e.z); T.kick = 1; }
          const k = e.k, pts = [e.x, e.z, e.tx, e.tz], a = Math.atan2(e.tx - e.x, e.tz - e.z), D = Math.hypot(e.tx - e.x, e.tz - e.z), snd = (s) => { if (own) sfx(s); };
          if (k === 'mg') { this.ball(e.x, e.z, e.tx, e.tz, D / 60, 0.17, e.v ? '#ff9af0' : '#fff0a0', 0); snd('stab'); }
          else if (k === 'ballista') { this.ball(e.x, e.z, e.tx, e.tz, D / 55, 0.24, e.v ? '#ff9af0' : '#e8fff0', 0); this.line(pts, 'rgba(230,255,240,.45)', 0.1, 0.12); snd('fire'); }
          else if (k === 'cannon' || k === 'mortar' || k === 'poison' || k === 'gravity') { this.ball(e.x, e.z, e.tx, e.tz, e.t, k === 'mortar' ? 0.55 : 0.36, { cannon: '#20242c', mortar: '#1a1c18', poison: '#9ae040', gravity: '#8a4ad8' }[k]); snd(k === 'cannon' || k === 'mortar' ? 'boom' : 'dash'); }
          else if (k === 'missile') { this.ball(e.x, e.z, e.tx, e.tz, e.t, 0.27, '#ff7040', 0.5); snd('dash'); }
          else if (k === 'drone') { this.ball(e.x, e.z, e.tx, e.tz, e.t, 0.26, '#ffffff', 0.4); if (Math.random() < 0.4) snd('stab'); }
          else if (k === 'shotgun') { for (let i = 0; i < 7; i++) { const b = a + (i / 6 - 0.5) * 0.95, R = e.r * (0.7 + Math.random() * 0.3); this.ball(e.x, e.z, e.x + Math.sin(b) * R, e.z + Math.cos(b) * R, R / 45, 0.16, '#ffd890', 0); } snd('slam'); }
          else if (k === 'laser' || k === 'rail') { const r = k === 'rail'; this.line(pts, e.v ? '#ff9af0' : r ? '#8ae8ff' : '#ff5a7a', r ? 0.6 : 0.24, r ? 0.28 : 0.12); this.line(pts, '#fff', r ? 0.2 : 0.08, r ? 0.3 : 0.12); if (r) snd('meteor'); }
          else if (k === 'lance') { this.line(pts, e.v ? '#ff9af0' : '#fff', 0.26, 0.12); snd('slash'); }
          else if (k === 'blade') { this.fx({ k: 'arc', x: e.x, z: e.z, r: e.r * 0.85, a, half: 1.3, c: e.v ? '#ff6a7a' : '#eaf4ff', t: 0.18 }); snd('slash'); }
          else if (k === 'fist') { this.line(pts, '#d0668a', 0.45, 0.14); this.burst(e.tx, e.tz, 10, 9, ['#fff', '#ffd860'], 0.26, 0.3); snd('slam'); }
          else if (k === 'drill') { this.burst(e.tx, e.tz, 3, 7, ['#ffe070', '#fff'], 0.13, 0.25); if (Math.random() < 0.3) snd('slash'); }
          else if (k === 'flame') { for (let i = 0; i < 4; i++) { const b = a + (Math.random() - 0.5) * 0.8, s = e.r * 2.2; this.p(e.x, e.z, Math.sin(b) * s, Math.cos(b) * s, 0.4, 0.45 + Math.random() * 0.35, ['#ff6a20', '#ffb030', '#ffe070', '#ff4a50'][i]); } }
        } break;
        case 'bolt': { let ax = e.x, az = e.z; const pts = [ax, az]; for (let i = 0; i < e.pts.length; i += 2) { const bx = e.pts[i], bz = e.pts[i + 1]; for (let j = 1; j <= 3; j++) pts.push(lerp(ax, bx, j / 3) + (j < 3 ? (Math.random() - 0.5) * 1.1 : 0), lerp(az, bz, j / 3) + (j < 3 ? (Math.random() - 0.5) * 1.1 : 0)); ax = bx; az = bz; } this.line(pts, '#c8f8ff', 0.17, 0.14); if (own) sfx('frost'); } break;
        case 'boom': this.ring(e.x, e.z, e.r, '#ffc060', 0.35, true); this.burst(e.x, e.z, 12, e.r * 3, ['#ff8a30', '#ffd860', '#ffffff'], 0.4, 0.45); break;
        case 'star': this.ball(e.x + 6, e.z - 8, e.x, e.z, 0.3, 0.5, '#e0c0ff', 0); this.ring(e.x, e.z, e.r, '#c89aff', 0.6); break;
        case 'quake': this.ring(e.x, e.z, e.r, '#ffffff', 0.4); this.burst(e.x, e.z, 14, 8, ['#dff4ff', '#fff'], 0.34, 0.5); sfx('slam'); break;
        case 'warp': this.ring(e.x, e.z, 5, '#8fe8ff', 0.8); if (own) sfx('open'); break;
        case 'frost': this.ring(e.x, e.z, e.r, '#d8f8ff', 0.6, true); this.burst(e.x, e.z, 10, e.r * 1.8, ['#fff', '#8adcff'], 0.25, 0.6); break;
        case 'cloud': this.fx({ k: 'cloud', x: e.x, z: e.z, r: e.r, t: 0.6 }); break;
        case 'hole': this.ring(e.x, e.z, e.r, '#b070ff', 0.6); for (let i = 0; i < 20; i++) { const a = Math.random() * TAU, r = e.r * (0.6 + Math.random() * 0.4); this.p(e.x + Math.cos(a) * r, e.z + Math.sin(a) * r, -Math.cos(a) * r * 2.4, -Math.sin(a) * r * 2.4, 0.4, 0.3, i % 2 ? '#b070ff' : '#2a1040'); } break;
        case 'spin': this.ring(e.x, e.z, e.r, e.q ? '#e4e9f0' : '#ffe0a0', 0.24); if (!e.q) sfx('spin'); break;
        case 'meteor': this.ring(e.x, e.z, e.r, '#ffb050', 0.6, true); this.ring(e.x, e.z, e.r * 0.6, '#fff', 0.4); this.burst(e.x, e.z, 40, e.r * 1.6, ['#ff8a30', '#ffe070', '#fff'], 0.55, 0.9); this.shake = Math.max(this.shake, 0.7); sfx('meteor'); break;
        case 'spark': this.burst(e.x, e.z, 3, 7, ['#ffe070', '#fff'], 0.12, 0.3); if (Math.random() < 0.3) sfx('slash'); break;
        case 'ram': this.burst(e.x, e.z, e.big ? 20 : 5, e.big ? 12 : 8, ['#fff', '#bfe8ff'], 0.22, 0.4); if (e.big) this.shake = Math.max(this.shake, 0.5); sfx('slam'); break;
        case 'die': this.ring(e.x, e.z, e.k === 'king' ? 9 : MOBS[e.k].boss ? 5 : e.el ? 2.6 : 1.4, '#ffffff', 0.35); this.burst(e.x, e.z, MOBS[e.k].boss ? 30 : 7, 7, ['#dff4ff', '#8ad0f0', '#ffffff'], 0.26, 0.55); sfx('die'); break;
        case 'break': case 'loose': this.burst(e.x, e.z, 14, 8, ['#8a5a30', '#c8945a', '#ffb040'], 0.4, 0.9); if (own) { this.shake = Math.max(this.shake, 0.4); sfx('fail'); } break;
        case 'warn': this.fx({ k: 'warn', x: e.x, z: e.z, r: e.r, t: e.t }); break;
        case 'lob': this.fx({ k: 'warn', x: e.tx, z: e.tz, r: e.r, t: e.t }); this.ball(e.x, e.z, e.tx, e.tz, e.t, e.k === 'skeleton' ? 0.25 : 0.55, e.k === 'skeleton' ? '#e8dcc0' : e.k === 'king' ? '#c060ff' : '#ff7040'); break;
        case 'level': case 'portal': this.ring(e.x, e.z, 5, '#8fe8ff', 0.7); this.burst(e.x, e.z, 22, 8, ['#8fe8ff', '#fff', '#ffe070'], 0.25, 0.9); sfx(e.e === 'portal' ? 'open' : 'level'); break;
        case 'boost': this.ring(e.x, e.z, 3, '#ffffff', 0.3); if (own) sfx('dash'); break;
        case 'place': sfx('build'); break;
        case 'shield': this.ring(e.x, e.z, 3.4, '#6fc0ff', 0.25); break;
      }
    }
  }

  // ── 그리기 도구: 바다 좌표 → 화면
  sx(x) { return this.W / 2 + (x - this.cx) * this.s; }
  sy(z) { return this.H / 2 + (z - this.cz) * this.s; }
  // 바다 좌표 (x,z)에 원점을 두고 1 = size 칸, a 만큼 돌린 좌표계(+y 가 앞)
  place(x, z, size = 1, a = 0) { const k = this.s * size * this.dpr, c = Math.cos(a) * k, s = Math.sin(a) * k; this.g.setTransform(c, -s, s, c, this.sx(x) * this.dpr, this.sy(z) * this.dpr); }
  screen() { this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); }
  text(t, x, y, size, color, w = 4) { const g = this.g; g.font = `700 ${size}px Galmuri11,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = '#0a2236'; g.strokeText(t, x, y); g.fillStyle = color; g.fillText(t, x, y); }
  bar(x, y, w, v, c) { const g = this.g; g.fillStyle = '#0a2236'; g.fillRect(x - w / 2 - 2, y - 4, w + 4, 8); g.fillStyle = c; g.fillRect(x - w / 2, y - 2, w * Math.max(0, Math.min(1, v)), 4); }
  makeSea() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); let sd = 11; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    g.lineCap = 'round'; for (let i = 0; i < 46; i++) { const x = 20 + R() * 200, y = 14 + R() * 230, w = 6 + R() * 12; g.strokeStyle = `rgba(200,240,255,${0.1 + R() * 0.2})`; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 5, x + w, y); g.quadraticCurveTo(x + w * 1.5, y + 5, x + w * 2, y); g.stroke(); }
    return c;
  }
  drawSea(now, night) {
    const g = this.g; this.screen(); g.fillStyle = `rgb(${lerp(34, 16, night)},${lerp(128, 42, night)},${lerp(176, 84, night)})`; g.fillRect(0, 0, this.W, this.H);
    const T = 18 * this.s; for (const [spd, a, sc] of [[0.00025, 1, 1], [-0.00014, 0.55, 1.7]]) { const size = T * sc, ox = (((-this.cx * this.s + now * spd * T) % size) + size) % size, oz = (((-this.cz * this.s + now * spd * T * 0.5) % size) + size) % size; g.globalAlpha = a; for (let x = ox - size; x < this.W; x += size) for (let y = oz - size; y < this.H; y += size) g.drawImage(this.sea, x, y, size, size); }
    g.globalAlpha = 1;
  }

  // ── 배
  hullPath(c, grow) {
    const g = this.g, Z = [...c.rows.keys()].sort((a, b) => a - b), first = c.rows.get(Z[0]), last = c.rows.get(Z.at(-1)), h = 0.5 + grow;
    g.beginPath(); g.moveTo(first[0] - h, Z[0] - h);
    for (const z of Z) { const r = c.rows.get(z); g.lineTo(r[1] + h, z - 0.5); g.lineTo(r[1] + h, z + 0.5); }
    g.quadraticCurveTo(last[1] + h, Z.at(-1) + 1.3 + grow, (last[0] + last[1]) / 2, Z.at(-1) + 2.1 + grow * 1.6); g.quadraticCurveTo(last[0] - h, Z.at(-1) + 1.3 + grow, last[0] - h, Z.at(-1) + 0.5);
    for (let i = Z.length - 1; i >= 0; i--) { const r = c.rows.get(Z[i]); g.lineTo(r[0] - h, Z[i] + 0.5); g.lineTo(r[0] - h, Z[i] - 0.5); }
    g.quadraticCurveTo((first[0] + first[1]) / 2, Z[0] - 1.1 - grow, first[1] + h, Z[0] - h); g.closePath();
  }
  drawShip(id, c, x, z, a, o = {}) {
    const g = this.g, color = PLAYER_COLORS[id];
    this.place(x, z, o.size || 1, a);
    g.save(); g.translate(0.25, -0.35); this.hullPath(c, 0.35); g.fillStyle = 'rgba(5,30,50,0.3)'; g.fill(); g.restore();
    // 부력통: 갑판 밑에 달리므로 뱃전 밖으로 삐죽 나와 보인다
    for (const q of c.order) if (q.y < 0) { const r = c.rows.get(q.z) || [q.x, q.x], side = q.x <= (r[0] + r[1]) / 2 ? -1 : 1, edge = side < 0 ? r[0] : r[1]; g.save(); g.translate(q.x === edge ? edge + side * 0.55 : q.x, q.z); drawPart(g, q.k); g.restore(); }
    this.hullPath(c, 0.3); g.fillStyle = '#6a3f20'; g.fill(); g.lineWidth = 0.14; g.strokeStyle = '#2a1608'; g.stroke();
    this.hullPath(c, 0.06); g.fillStyle = '#c99c62'; g.fill(); g.lineWidth = 0.24; g.strokeStyle = color; g.stroke();
    g.strokeStyle = 'rgba(90,55,25,0.45)'; g.lineWidth = 0.05; g.beginPath(); for (const [i, j] of c.cells) g.rect(i - 0.48, j - 0.48, 0.96, 0.96); g.stroke();
    let n = 0; const low = new Set(c.low);
    const idx = new Map([...c.map.values()].map((q) => [q, n++]));
    for (const q of c.order) {
      if (q.y < 0) continue; g.save(); g.translate(q.x, q.z); const lift = Math.max(0, q.y - 1) * 0.16; if (lift) { g.fillStyle = 'rgba(30,15,5,0.35)'; g.fillRect(-0.42, -0.42, 0.9, 0.9); g.translate(-lift, -lift); }
      drawPart(g, q.k, q.lv, { aim: q.aim, kick: q.kick, evo: q.evo, spin: q.k === 'saw' ? o.now / 60 : q.k === 'orbit' ? o.now / 240 : 0 });
      if (low.has(idx.get(q))) { g.globalAlpha = 0.35 + 0.35 * Math.sin(o.now / 90); g.fillStyle = '#ff2a20'; g.fillRect(-0.48, -0.48, 0.96, 0.96); g.globalAlpha = 1; }
      g.restore();
    }
    // 뱃머리 깃발
    const bow = Math.max(...c.rows.keys()) + 1.25, w = Math.sin(o.now / 140 + id) * 0.14; g.fillStyle = color; g.strokeStyle = '#10283c'; g.lineWidth = 0.07; g.beginPath(); g.moveTo(0, bow + 0.35); g.lineTo(-0.75, bow + 0.1 + w); g.lineTo(0, bow - 0.15); g.closePath(); g.fill(); g.stroke(); disc(g, 0, bow + 0.35, 0.13, '#f0e0c0');
  }

  // ── 한 프레임
  frame(now, dt) {
    const L = this.snaps, S = L.at(-1); if (!S) { this.screen(); this.s = this.s || 16; this.drawSea(now, 0); return; }
    const gap = L.length > 1 ? Math.max(0.02, (S.time - L[0].time) / (L.length - 1)) : 0.05, late = S.time + (now - S.at) / 1000 - gap * 1.25; this.rt = this.rt === undefined || Math.abs(late - this.rt) > 0.4 ? late : lerp(this.rt + dt, late, 0.08);
    let A = L[0], B = L[0]; for (const s of L) { if (s.time <= this.rt) A = s; B = s; if (s.time > this.rt) break; } const k = B.time > A.time ? Math.min(1, Math.max(0, (this.rt - A.time) / (B.time - A.time))) : 1;
    this.camId = S.cam; const zone = S.p.get(S.cam)[7], hall = zone === SAFE, Bd = this.build;
    // 배 위치 보간
    for (const b of B.P) {
      const a = A.p.get(b[0]) || b, c = this.cars.get(b[0]); if (!c) continue; const jump = Math.hypot(b[1] - a[1], b[2] - a[2]) > 8;
      c.x = jump ? b[1] : lerp(a[1], b[1], k); c.z = jump ? b[2] : lerp(a[2], b[2], k); c.a = a[3] + wrap(b[3] - a[3]) * k; c.low = b[13] || []; c.st = b; c.vis = b[4] && b[7] === zone;
      for (const q of c.order) { if (q.to !== undefined) q.aim += wrap(q.to - c.a - q.aim) * Math.min(1, dt * 16); q.kick = Math.max(0, q.kick - dt * (PARTS[q.k].mel ? 4 : 7)); }
    }
    const me = this.cars.get(S.cam), meb = S.p.get(S.cam);
    // 카메라: 배를 따라간다. 확대 범위는 스냅샷이 오는 거리 안으로 제한
    if (hall) this.zs = 1; const z = Math.max(0.6, Math.min(1.75, this.zoom)), base = Math.max(this.W, this.H) / 62, want = Math.max(Math.max(this.W, this.H) / (VIEW_R * 2), base / z);
    if (Bd && me) {   // 정비: 위쪽 패널과 아래 부품 목록 사이의 빈 곳에 배 전체가 들어오게 맞춘다
      const narrow = this.W <= 760, top = narrow ? document.getElementById('bstat').getBoundingClientRect().bottom + 6 : 10, bot = document.getElementById('btray').getBoundingClientRect().top - 6, span = me.hl * 2 + 5;
      this.s = Math.max(16, Math.min(72, (this.W - (narrow ? 20 : 500)) / span, (bot - top) / (span + 1.5))); this.cx = 0; this.cz = -0.6 - ((top + bot) / 2 - this.H / 2) / this.s;
    }
    else {
      this.s = this.first || !this.s || this.wasBuild ? want : lerp(this.s, want, Math.min(1, dt * 10));
      const tx = hall ? meb[1] : me?.x ?? meb[1], tz = hall ? meb[2] : me?.z ?? meb[2], far = Math.hypot(this.cx - tx, this.cz - tz) > 30, u = this.first || far || this.wasBuild ? 1 : Math.min(1, dt * 12); this.cx = lerp(this.cx, tx, u); this.cz = lerp(this.cz, tz, u);
    }
    this.first = false; this.wasBuild = !!Bd; this.shake = Math.max(0, this.shake - dt * 1.6);
    const ox = this.cx, oz = this.cz; this.cx += (Math.random() - 0.5) * this.shake * 0.7; this.cz += (Math.random() - 0.5) * this.shake * 0.7;
    if (Bd && me) this.drawBuild(now, me, S.cam); else if (hall) this.drawHarbor(now, dt, S, A, B, k); else this.drawField(now, dt, S, A, B, k);
    this.cx = ox; this.cz = oz;
  }

  drawField(now, dt, S, A, B, k) {
    const g = this.g, t = now / 1000, night = 0.5 - 0.5 * Math.cos((S.time / 720) * Math.PI * 2);
    this.drawSea(now, night * 0.85);
    const vw = this.W / 2 / this.s + 6, vh = this.H / 2 / this.s + 6, seen = (x, z, r = 0) => Math.abs(x - this.cx) < vw + r && Math.abs(z - this.cz) < vh + r;
    this.pickL.length = 0; const bars = [];
    // 섬과 함정
    const objs = S.O.slice(); for (const o of this.K) if (Math.abs(wd(o[2] - this.cx)) >= 56 || Math.abs(wd(o[3] - this.cz)) >= 56) objs.push([o[0], o[1], this.nx(o[2]), this.nz(o[3]), o[4], o[5], -1, 0, o[8]]);
    for (const o of objs) {
      const [id, ti, x, z, r, own, mob, ttl, tier = 0] = o, kind = OBJS[ti]; if (!seen(x, z, r)) continue;
      this.place(x, z);
      if (kind === 'mid' || kind === 'boss') { island(g, kind === 'boss', t + id); if (mob >= 0) { g.save(); g.translate(-0.2, -0.45 + Math.sin(t * 2 + id) * 0.08); g.scale(0.55, 0.55); MOB_ART[MOB_KEYS[mob]](g, t + id); g.restore(); } }
      else if (kind === 'mine') { disc(g, 0, 0, 1.4, 'rgba(255,70,50,0.16)', own >= 0 ? PLAYER_COLORS[own] : '#ff5040', 0.08); g.translate(0, Math.sin(t * 2 + id) * 0.1); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.strokeStyle = '#10181f'; g.lineWidth = 0.16; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 0.95, Math.sin(a) * 0.95); g.stroke(); } disc(g, 0, 0, 0.62, '#26323c'); disc(g, -0.16, -0.18, 0.17, '#8a98a6', null); }
      else if (kind === 'lava') { oval(g, 0, 0, r, r * 0.9, 'rgba(40,20,10,0.75)', null); for (let i = 0; i < 9; i++) { const a = i * 2.4 + id, q = r * (0.2 + (i % 4) * 0.19), f = 0.6 + 0.4 * Math.sin(t * 6 + i); disc(g, Math.cos(a) * q, Math.sin(a) * q * 0.85, 0.75 * f, i % 3 ? '#ff7a18' : '#ffc030', null); } }
      else if (kind === 'tower') { disc(g, 0, 0, r, 'rgba(150,230,255,0.08)', 'rgba(150,230,255,0.45)', 0.1); disc(g, 0, 0, 1.1, '#3a4a58'); disc(g, 0, 0, 0.6, Math.sin(t * 7 + id) > 0 ? '#aef4ff' : '#5a90b0'); g.strokeStyle = '#ffe070'; g.lineWidth = 0.2; g.beginPath(); g.moveTo(0.15, -1); g.lineTo(-0.25, -0.1); g.lineTo(0.2, -0.05); g.lineTo(-0.15, 0.9); g.stroke(); }
      else if (kind === 'safe') { disc(g, 0, 0, r, 'rgba(120,255,200,0.2)', 'rgba(150,255,220,0.8)', 0.18); disc(g, 0, 0, r * (0.3 + 0.6 * ((t * 0.5) % 1)), null, 'rgba(200,255,230,0.5)', 0.1); disc(g, 0, 0, 0.6, '#e0483c'); disc(g, 0, 0, 0.25, '#fff'); }
      else if (kind === 'turret') { disc(g, 0, 0, 1.1, own >= 0 ? PLAYER_COLORS[own] : '#e0483c'); g.save(); g.rotate(t * 2); g.scale(1.6, 1.6); drawPart(g, 'mg'); g.restore(); }
      this.screen();
      const px = this.sx(x), py = this.sy(z);
      if (BUNDLE[kind] && mob >= 0) { const rec = bundleRec(kind, tier), cap = bundleCap(kind, tier), pw = S.P[S.cam][6]; this.text(`${tier + 1}단계 ${BUNDLE[kind].name}: ${MOBS[MOB_KEYS[mob]].name}`, px, py - 2.3 * this.s - 16, 13, kind === 'boss' ? '#f0b8ff' : '#fff0b8'); this.text(pw > cap ? `제한: 전투력 ${cap}까지` : `권장 전투력 ${rec}`, px, py - 2.3 * this.s, 12, pw > cap ? '#c8c0c8' : pw >= rec ? '#a8f0a0' : '#ffb0a0'); } else if (ttl) this.text(`${ttl}초`, px, py - this.s, 12, '#fff');
    }
    // 표류물
    for (const d of S.D) { const [id, ti, x, z, extra] = d; if (!seen(x, z)) continue; const kind = PICKUPS[ti], big = kind !== 'coin'; if (big) { const c = kind === 'part' ? LV_COLORS[(d[6] || 1) - 1] : '#ffd860', u = (t * 0.8 + id * 0.37) % 1; this.place(x, z); g.globalAlpha = 0.3; disc(g, 0, 0, 1.25, c, null); g.globalAlpha = 1 - u; disc(g, 0, 0, 0.8 + u * 1.5, null, c, 0.14); g.globalAlpha = 1; } this.place(x, z + Math.sin(t * 3 + id) * 0.12, big ? 1.5 : 1.15); drawDrop(g, kind, extra); }
    // 바다 생물
    const px0 = this.cars.get(S.cam)?.x ?? this.cx, pz0 = this.cars.get(S.cam)?.z ?? this.cz;
    for (const b of B.M) {
      const a = A.m.get(b[0]) || b, name = MOB_KEYS[b[1]], d = MOBS[name], x = lerp(a[2], b[2], k), z = lerp(a[3], b[3], k), el = b[5] & 1, r = d.r * (el ? 1.6 : 1); if (!seen(x, z, r)) continue;
      const up = b[6] > 0 ? Math.sin(Math.PI * (1 - b[6] / 0.6)) : 0, face = Math.atan2(px0 - x, pz0 - z);
      this.place(x, z, r); oval(g, 0.12, 0.18, 0.9, 0.9, 'rgba(5,30,50,0.25)', null);
      this.place(x, z - up * 2, r * (1.15 + up * 0.25), face + (b[6] > 0 ? b[6] * 9 : 0)); MOB_ART[name](g, t + b[0]);
      if (b[5] & 2) disc(g, 0, 0, 1, 'rgba(150,220,255,0.45)', null);
      if (el) disc(g, 0, 0, 1.45, null, 'rgba(255,120,90,0.9)', 0.1);
      this.pickL.push(['mob', b[0], x, z, r + 0.35]); if (el || d.boss) bars.push([x, z - r * 1.5, b[4], d.name, el]);
    }
    // 배
    for (const b of B.P) {
      const c = this.cars.get(b[0]); if (!c?.vis || !seen(c.x, c.z, c.hl + 3)) continue;
      const a = A.p.get(b[0]) || b, dtS = Math.max(0.02, B.time - A.time), vx = (b[1] - a[1]) / dtS, vz = (b[2] - a[2]) / dtS, v = Math.hypot(vx, vz);
      if (v > 1.5 && v < 90) for (const side of [-1, 1]) if (Math.random() < dt * (5 + v * 1.5)) { const nx = -vz / v, nz = vx / v, w = (c.hl + 0.6) * side; this.p(c.x + nx * w - (vx / v) * c.hl, c.z + nz * w - (vz / v) * c.hl, nx * side * 1.6, nz * side * 1.6, 0.9, 0.45, 'rgba(235,250,255,0.8)'); }
      if (b[8] & 1) this.p(c.x - vx * 0.12, c.z - vz * 0.12, -vx * 0.3 + Math.random() * 3 - 1.5, -vz * 0.3 + Math.random() * 3 - 1.5, 0.45, 0.8, '#ffffff');
      if (b[5] < 0.5 && Math.random() < dt * 12) this.p(c.x, c.z, Math.random() - 0.5, -2, 1, 0.55, b[5] < 0.25 ? '#ff7a30' : '#4a4450');
    }
    this.drawParts(dt, false);
    for (const b of B.P) {
      const c = this.cars.get(b[0]); if (!c?.vis || !seen(c.x, c.z, c.hl + 3)) continue;
      const e = b[8] & 128 ? Math.min(1, (c.wt = (c.wt || 0) + dt) / RULES.warpT) : (c.wt = 0);
      this.drawShip(b[0], c, c.x, c.z, c.a + e * e * 9, { now, size: (1 - e * 0.6) * c.sz });
      if (b[15] && !this.build) { this.place(c.x, c.z); g.setLineDash([1.1, 0.8]); disc(g, 0, 0, b[15], null, b[0] === S.cam ? 'rgba(255,255,255,0.6)' : `${PLAYER_COLORS[b[0]]}90`, 0.12); g.setLineDash([]); }
      if (b[8] & 4) { this.place(c.x, c.z); disc(g, 0, 0, c.hl + 2.2, null, 'rgba(120,200,255,0.55)', 0.16); }
      if (b[8] & 2) { this.place(c.x, c.z); disc(g, 0, 0, c.hl + 2.8, null, `rgba(255,224,112,${0.5 + 0.4 * Math.sin(now / 70)})`, 0.35); }
      if (b[8] & 128) { this.place(c.x, c.z); disc(g, 0, 0, (c.hl + 3) * (1 - e * 0.5), null, '#aef4ff', 0.2); }
      if (b[0] !== S.cam) this.pickL.push(['car', b[0], c.x, c.z, c.hl + 1.6]);
    }
    if (S.king) { this.screen(); this.text(MOBS.king.name, this.sx(S.king[0]), this.sy(S.king[1]) - 5 * this.s, 16, '#f0a8ff'); }
    this.drawFx(dt, now); this.drawParts(dt, true);
    this.overlay(S, B, bars, dt);
  }
  drawParts(dt, move) {
    const g = this.g; let m = 0; const P = this.parts;
    if (move) { for (const q of P) { q.t -= dt; if (q.t <= 0) continue; q.x += q.vx * dt; q.z += q.vz * dt; q.vx *= 0.94; q.vz *= 0.94; P[m++] = q; } P.length = m; }
    // 물보라(반투명)는 배 아래, 불꽃·파편은 배 위
    for (const q of P) { if (q.c.startsWith('rgba') === move) continue; const u = Math.min(1, (q.t / q.life) * 1.6); this.place(q.x, q.z); g.globalAlpha = u; g.fillStyle = q.c; g.beginPath(); g.arc(0, 0, q.s * 0.6, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
  }
  drawFx(dt, now) {
    const g = this.g;
    this.fxs = this.fxs.filter((q) => {
      q.t -= dt; if (q.t <= 0) return false; const u = 1 - q.t / q.life;
      if (q.k === 'line') { this.place(0, 0); g.globalAlpha = Math.min(1, q.t / q.life * 1.5); g.strokeStyle = q.c; g.lineWidth = q.w; g.lineCap = 'round'; g.beginPath(); g.moveTo(q.pts[0], q.pts[1]); for (let i = 2; i < q.pts.length; i += 2) g.lineTo(q.pts[i], q.pts[i + 1]); g.stroke(); }
      else if (q.k === 'ball') { const x = lerp(q.x, q.tx, u), z = lerp(q.z, q.tz, u), h = Math.sin(Math.PI * u) * q.arc; this.place(x, z); if (h) disc(g, 0, 0, q.r * 0.8, 'rgba(5,30,50,0.3)', null); this.place(x, z - h * 2.5); disc(g, 0, 0, q.r * (1 + h * 0.5), q.c, '#10283c', 0.07); }
      else if (q.k === 'ring') { this.place(q.x, q.z); const r = q.r * (0.3 + 0.7 * Math.sqrt(u)); g.globalAlpha = 0.8 * (1 - u); if (q.fill) { g.globalAlpha *= 0.4; disc(g, 0, 0, r, q.c, null); g.globalAlpha = 0.8 * (1 - u); } disc(g, 0, 0, r, null, q.c, 0.22); }
      else if (q.k === 'warn') { this.place(q.x, q.z); disc(g, 0, 0, q.r, `rgba(255,60,40,${0.14 + 0.3 * u})`, 'rgba(255,90,60,0.95)', 0.14); disc(g, 0, 0, q.r * u, null, 'rgba(255,200,120,0.9)', 0.1); }
      else if (q.k === 'cloud') { this.place(q.x, q.z); g.globalAlpha = 0.45 * (q.t / q.life); for (let i = 0; i < 5; i++) { const a = i * 2.5 + now / 900; disc(g, Math.cos(a) * q.r * 0.5, Math.sin(a) * q.r * 0.5, q.r * 0.5, '#8ad040', null); } }
      else if (q.k === 'arc') { this.place(q.x, q.z); g.globalAlpha = q.t / q.life; g.strokeStyle = q.c; g.lineWidth = 0.7; g.beginPath(); const mid = Math.PI / 2 - q.a; g.arc(0, 0, q.r, mid - q.half, mid + q.half); g.stroke(); }
      g.globalAlpha = 1; return true;
    });
  }
  overlay(S, B, bars, dt) {
    const g = this.g; this.screen();
    this.nums = this.nums.filter((q) => { q.t -= dt; if (q.t <= 0) return false; q.z -= dt * 2.2; g.globalAlpha = Math.min(1, q.t * 3) * (q.dim ? 0.45 : 1); this.text(q.v, this.sx(q.x), this.sy(q.z), q.s, q.c, 3); g.globalAlpha = 1; return true; });
    for (const [x, z, v, n, el] of bars) { this.bar(this.sx(x), this.sy(z), el ? 50 : 90, v, '#ff5a48'); this.text(el ? `${n} 두목` : n, this.sx(x), this.sy(z) - 13, 12, '#ffd8b0'); }
    for (const q of B.P) {
      const c = this.cars.get(q[0]); if (!c?.vis) continue; const x = this.sx(c.x), y = this.sy(c.z) - (c.hl + 2.6) * this.s; if (x < -40 || x > this.W + 40 || y < -40 || y > this.H + 40) continue;
      this.bar(x, y, 56, q[5], q[0] === S.cam ? '#6fe070' : '#ff7a60'); if (q[0] === S.cam && S.my.bg < 100) this.bar(x, y - 9, 56, S.my.bg / 100, S.my.bg < RULES.boostMin ? '#ff8a60' : '#6fe8ff'); if (q[14] >= 0.01) { this.bar(x, y + 8, 56, q[14], '#ffa030'); this.text(`파손 ${Math.round(q[14] * 100)}%`, x, y + 20, 11, '#ffc890', 3); }
      if (q[0] !== S.cam) this.text(`${this.names[q[0]]?.name || ''}  Lv.${q[12]}  전투력 ${q[6]}`, x, y - 13, 12, PLAYER_COLORS[q[0]]);
    }
    // 지정한 대상
    const T = S.my?.tg, mark = (q, c, w, label) => { const x = this.sx(q[2]), y = this.sy(q[3]), r = Math.max(14, q[4] * this.s * 1.1), k = r * 0.45; for (const [lw, lc] of [[w + 3, '#0a2236'], [w, c]]) { g.lineWidth = lw; g.strokeStyle = lc; g.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(x + a * r, y + b * (r - k)); g.lineTo(x + a * r, y + b * r); g.lineTo(x + a * (r - k), y + b * r); } g.stroke(); } if (label) this.text(label, x, y + r + 12, 12, c); };
    const is = (q) => T && q[0] === (T[0] ? 'car' : 'mob') && q[1] === T[1], h = this.mouse && this.pick(...this.mouse); if (h && !is(h)) mark(h, '#ffffff', 2); const t = this.pickL.find(is); if (t) mark(t, '#ff4a3a', 4, '집중 공격');
    // 화면 밖 방향 화살표: 크라켄과 가까운 상대 3척
    const arrow = (tx, tz, c, label) => { const a = tx - this.cx, b = tz - this.cz, d = Math.hypot(a, b); if (Math.abs(a * this.s) < this.W / 2 - 20 && Math.abs(b * this.s) < this.H / 2 - 20) return; const R = Math.min(this.W, this.H) * 0.38, X = this.W / 2 + (a / d) * R, Y = this.H / 2 + (b / d) * R; g.save(); g.translate(X, Y); g.rotate(Math.atan2(b, a) + Math.PI / 2); g.fillStyle = c; g.strokeStyle = '#0a2236'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -11); g.lineTo(9, 7); g.lineTo(-9, 7); g.closePath(); g.stroke(); g.fill(); g.restore(); this.text(label, X, Y + 19, 12, c, 3); };
    if (S.king) arrow(S.king[0], S.king[1], '#f0a8ff', MOBS.king.name);
    const dist = (q) => Math.hypot(q[1] - this.cx, q[2] - this.cz); for (const q of S.P.filter((o) => o[0] !== S.cam && o[4] && !o[7]).sort((a, b) => dist(a) - dist(b)).slice(0, 3)) arrow(q[1], q[2], PLAYER_COLORS[q[0]], `${Math.round(dist(q))}칸`);
  }

  // ── 항구(안전구역): 부두 위를 선원이 걷는다
  drawHarbor(now, dt, S, A, B, k) {
    const g = this.g, t = now / 1000; this.pickL.length = 0; this.drawSea(now, 0); const X = LOUNGE.cx, hx = LOUNGE.hx, hz = LOUNGE.hz;
    this.place(X, 0); g.fillStyle = '#7a5030'; g.fillRect(-hx - 1.6, -hz - 1.6, hx * 2 + 3.2, hz * 2 + 3.2); g.fillStyle = '#b98a55'; g.fillRect(-hx - 0.6, -hz - 0.6, hx * 2 + 1.2, hz * 2 + 1.2);
    g.strokeStyle = 'rgba(80,45,20,0.35)'; g.lineWidth = 0.1; g.beginPath(); for (let z = -hz; z <= hz; z += 2) { g.moveTo(-hx - 0.6, z); g.lineTo(hx + 0.6, z); } g.stroke();
    for (let x = -hx; x <= hx; x += 8) for (const z of [-hz - 1.1, hz + 1.1]) { this.place(X + x, z); disc(g, 0, 0, 0.65, '#5a3a20'); }
    LOUNGE.pads.forEach(([x, z], i) => { this.place(X + x, z); g.fillStyle = '#2a6f90'; g.fillRect(-3.4, -4, 6.8, 8); g.strokeStyle = PLAYER_COLORS[i]; g.lineWidth = 0.3; g.strokeRect(-3.4, -4, 6.8, 8); });
    const [sx, sz] = LOUNGE.shop; this.place(X + sx, sz); g.fillStyle = '#8a5a30'; g.fillRect(-3, -1.6, 6, 3.2); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#f4efe0' : '#d8433a'; g.fillRect(-3 + i, -2.4, 1, 2.2); } drawDrop(g, 'box'); g.translate(1.8, 0.9); drawDrop(g, 'coin', 1);
    for (const b of B.P) {
      const c = this.cars.get(b[0]); if (!c || !b[4] || b[7] !== SAFE) continue; const [qx, qz] = LOUNGE.pads[b[0]], size = Math.min(0.85, 7.4 / (c.hl * 2 + 5));
      this.drawShip(b[0], c, X + qx, qz, Math.PI, { now, size });
      const a = A.p.get(b[0]) || b, x = lerp(a[1], b[1], k), z = lerp(a[2], b[2], k), y = lerp(a[9], b[9], k), an = a[3] + wrap(b[3] - a[3]) * k;
      this.place(x, z); oval(g, 0, 0.1, 0.8, 0.6, 'rgba(0,0,0,0.3)', null); this.place(x, z - y * 0.7, 1 + y * 0.15, an); const w = Math.sin(t * 11) * Math.min(1, Math.hypot(b[1] - a[1], b[2] - a[2]) * 5) * 0.35;
      for (const d of [-1, 1]) oval(g, d * 0.34, d * w, 0.22, 0.32, '#2a3850'); oval(g, 0, 0, 0.82, 0.5, PLAYER_COLORS[b[0]]); disc(g, 0, 0.08, 0.46, '#f0c8a0'); disc(g, 0, -0.08, 0.48, this.names[b[0]]?.cls === 'mage' ? '#4a3090' : this.names[b[0]]?.cls === 'archer' ? '#2f7048' : '#a82a24'); disc(g, -0.14, 0.42, 0.06, '#10283c', null); disc(g, 0.14, 0.42, 0.06, '#10283c', null);
      this.screen(); this.text(this.names[b[0]]?.name || '', this.sx(x), this.sy(z) - 1.6 * this.s, 13, b[0] === S.cam ? '#fff' : PLAYER_COLORS[b[0]]);
    }
    this.screen(); const [px, pz] = LOUNGE.pads[S.cam]; this.text('항구 상점', this.sx(X + sx), this.sy(sz) - 3.4 * this.s, 16, '#ffe08a'); this.text('내 조선대', this.sx(X + px), this.sy(pz) - 4.8 * this.s, 15, '#ffe08a');
    this.drawFx(dt, now); this.drawParts(dt, true);
  }

  // ── 조립: 뱃머리를 위로 놓고 큰 칸으로 그린다
  drawBuild(now, c, id) {
    const g = this.g, B = this.build; this.drawSea(now, 0.35); this.pickL.length = 0;
    this.drawShip(id, c, 0, 0, Math.PI, { now });
    this.place(0, 0, 1, Math.PI); g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 0.035; g.beginPath(); for (let x = -c.hl - 2; x <= c.hl + 2; x++) for (let z = -c.hl - 2; z <= c.hl + 3; z++) g.rect(x - 0.5, z - 0.5, 1, 1); g.stroke();
    // 층 수와 체력
    this.screen(); const top = new Map(); for (const q of c.order) if (q.y >= 1) top.set(`${q.x},${q.z}`, q);
    for (const q of top.values()) if (q.y > 1) this.text(`${q.y}층`, this.sx(-q.x) + this.s * 0.25, this.sy(-q.z) - this.s * 0.3, 11, '#fff', 3);
    let i = 0; const H = B.hp; if (H) for (const q of c.map.values()) { const v = H[i++]; if (v === undefined || v > 97 || (q.y >= 0 && top.get(`${q.x},${q.z}`) && top.get(`${q.x},${q.z}`) !== q)) continue; this.bar(this.sx(-q.x), this.sy(-q.z) + this.s * 0.36, this.s * 0.7, v / 100, v < 35 ? '#ff5a48' : '#ffc040'); }
    this.text('▲ 뱃머리', this.W / 2, this.sy(-(Math.max(...c.rows.keys()) + 3.2)), 13, '#fff0c0');
    // 놓을 자리 미리보기
    const h = B.at; if (!h) return; let p, col;
    if (B.tool === 'remove') { if (h.on.k === 'body') return; p = [h.on.x, h.on.y, h.on.z]; col = '255,80,64'; }
    else if (B.sel) { const f = h.on.k === B.sel.k && h.on.lv === B.sel.lv && ['weapon', 'util'].includes(PARTS[B.sel.k].type) && B.sel.lv < RULES.maxLv; p = f ? [h.on.x, h.on.y, h.on.z] : this.target(h, B.sel.k); col = f ? '96,192,255' : whyNot(c.map, B.sel.k, ...p) ? '255,80,64' : '96,255,144'; } else return;
    this.place(0, 0, 1, Math.PI); g.fillStyle = `rgba(${col},0.45)`; g.strokeStyle = `rgb(${col})`; g.lineWidth = 0.1; g.fillRect(p[0] - 0.5, p[2] - 0.5, 1, 1); g.strokeRect(p[0] - 0.5, p[2] - 0.5, 1, 1);
  }
  // 화면의 점 → 누른 칸. on = 그 칸의 맨 위 부품(없으면 빈 갑판)
  rayCell(px, py) {
    const c = this.cars.get(this.camId); if (!c || !this.s) return null;
    const x = Math.round(-((px - this.W / 2) / this.s + this.cx)) + 0, z = Math.round(-((py - this.H / 2) / this.s + this.cz)) + 0;
    if (Math.abs(x) > c.hl + 3 || Math.abs(z) > c.hl + 4) return null;
    let on = null; for (const q of c.order) if (q.x === x && q.z === z) on = on && q.y < on.y ? on : q;
    return { on: on ? { x: on.x, y: on.y, z: on.z, k: on.k, lv: on.lv } : { x, y: 0, z, k: 'body' }, col: [x, z] };
  }
  // 붙일 칸: 부력통은 갑판 밑, 나머지는 그 칸에서 아래층부터 처음으로 놓을 수 있는 곳
  target(h, k) {
    const [x, z] = h.col, map = this.cars.get(this.camId).map; if (PARTS[k].type === 'lift') return [x, -1, z];
    for (let y = 0; y <= RULES.maxY; y++) if (!whyNot(map, k, x, y, z)) return [x, y, z];
    return [x, Math.min(RULES.maxY, Math.max(1, h.on.y + 1)), z];
  }

  pick(px, py, pad = 16) {
    let best = null, bv = 1; for (const q of this.pickL) { const v = Math.hypot(this.sx(q[2]) - px, this.sy(q[3]) - py) / (q[4] * this.s + pad); if (v < bv) { bv = v; best = q; } } return best;
  }
  // 해도: 늘 내가 가운데
  minimap(cv, S) {
    const x = cv.getContext('2d'), W = cv.width, me = S.P[S.cam], c = me[7] ? [0, 0] : [me[1], me[2]], q = (v) => W / 2 + (near0(v) / SPAN) * W, dot = (a, b, r, k) => { const X = q(a - c[0]), Y = q(b - c[1]); x.fillStyle = '#0a2236'; x.fillRect(X - r - 2, Y - r - 2, r * 2 + 4, r * 2 + 4); x.fillStyle = k; x.fillRect(X - r, Y - r, r * 2, r * 2); };
    x.fillStyle = '#1c6a90'; x.fillRect(0, 0, W, W); for (const [, t, a, b] of this.K) if (BUNDLE[OBJS[t]]) { const o = OBJS[t] === 'boss', r = o ? 3 : 2; x.fillStyle = o ? '#c060e0' : '#f0d898'; x.fillRect(q(a - c[0]) - r, q(b - c[1]) - r, r * 2, r * 2); }
    if (S.king) dot(S.king[0], S.king[1], 8, '#f060ff'); for (const p of S.P) if (p[4] && !p[7]) dot(p[1], p[2], p[0] === S.cam ? 8 : 5, PLAYER_COLORS[p[0]]);
  }
}
