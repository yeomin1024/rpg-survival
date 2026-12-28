// VERSION: v6.0.0 — 2026-12-28 — 맵 끝까지 보이는 시야, 부양 이동, 파괴율 막대, 새 무기 효과, 던전 삭제
import * as THREE from '../vendor/three.module.min.js';
import { mesh, merge, geo, partMat, hotMat, PART_MODEL, MOB_MODEL, DROP_MODEL, OBJ_MODEL, AVATAR, bodyGeo } from './models.js';
import { OBJS, BUNDLE, SAFE, LOUNGE, PART_KEYS, PARTS, MOBS, MOB_KEYS, PICKUPS, RULES, PLAYER_COLORS, fmtTime } from '../shared/data.js';
import { key, whyNot, cellsOf } from '../shared/build.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
const O = new THREE.Object3D(), C = new THREE.Color(), Y0 = 1.5, FOG = [110, 430], MAXP = 1400, UP = V(0, 1, 0), FW = V(0, 0, 1);

export class View {
  constructor(canvas, over, touch) {
    this.touch = touch; this.over = over; this.x2 = over.getContext('2d');
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: !touch, powerPreference: 'high-performance' })); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.s = new THREE.Scene(); this.s.background = new THREE.Color('#e9b98a'); this.s.fog = new THREE.Fog('#e9b98a', ...FOG);
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.4, 620); this.yaw = Math.PI; this.pitch = 0.36; this.zoom = 1; this.ct = 1; this.behind = true; this.follow = false; this.dragT = 0; this.orbit = { yaw: 0.7, pitch: 0.65, d: 11 }; this.look = V(0, 0, 0);
    this.hemi = new THREE.HemisphereLight('#fff2dc', '#8a7ca0', 1.9); this.sun = new THREE.DirectionalLight('#ffe6bd', 2.6); this.sun.castShadow = true; this.sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
    const c = this.sun.shadow.camera; c.left = c.bottom = -32; c.right = c.top = 32; c.far = 90; this.sun.shadow.bias = -0.0012; this.sun.shadow.normalBias = 0.04; this.s.add(this.hemi, this.sun, this.sun.target);
    this.cars = new Map(); this.snaps = []; this.parts = []; this.rings = []; this.nums = []; this.objs = new Map(); this.avs = new Map(); this.shake = 0; this.K = []; this.F = []; this.names = []; this.build = null;
    this.world(); this.lounge(); this.pools(); this.resize();
  }
  resize() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, this.touch ? 1.5 : 2); this.r.setPixelRatio(d); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 72 : 60; this.cam.updateProjectionMatrix(); this.dpr = Math.min(devicePixelRatio || 1, 2); this.over.width = w * this.dpr; this.over.height = h * this.dpr; this.W = w; this.H = h; }
  reset() { this.snaps = []; for (const c of this.cars.values()) this.s.remove(c.g); this.cars.clear(); for (const o of this.objs.values()) this.s.remove(o); this.objs.clear(); for (const a of this.avs.values()) this.s.remove(a.g); this.avs.clear(); this.K = []; this.F = []; this.parts.length = 0; this.nums = []; for (const q of this.rings) this.s.remove(q.m); this.rings = []; this.first = true; }

  world() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) { const q = R(); x.fillStyle = q < 0.08 ? '#7d9150' : q < 0.16 ? '#6b8044' : q < 0.17 ? '#9fa868' : '#738a4a'; x.fillRect(i, j, 1, 1); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(37, 37); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const H = RULES.half, g = new THREE.Mesh(new THREE.PlaneGeometry(H * 2 + 6, H * 2 + 6), new THREE.MeshLambertMaterial({ map: t })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; this.s.add(g);
    const out = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1500), new THREE.MeshLambertMaterial({ color: '#a9875a' })); out.rotation.x = -Math.PI / 2; out.position.y = -0.4; this.s.add(out);
    const inst = (L, n, f, sh) => { const m = new THREE.InstancedMesh(mesh(L), partMat, n); for (let i = 0; i < n; i++) { f(i); O.updateMatrix(); m.setMatrixAt(i, O.matrix); } m.castShadow = sh; m.receiveShadow = sh; m.frustumCulled = false; this.s.add(m); return m; };
    const spot = (s) => () => { O.position.set((R() * 2 - 1) * H, 0, (R() * 2 - 1) * H); O.rotation.set(0, R() * 6, 0); O.scale.setScalar(s * (0.7 + R() * 0.7)); };
    inst([[0, 0.2, 0, 0.09, 0.44, 0.09, '#5c7d2f'], [0.16, 0.14, 0.06, 0.08, 0.3, 0.08, '#6d9038'], [-0.14, 0.16, 0.05, 0.08, 0.34, 0.08, '#6d9038']], 2800, spot(1), false);
    inst([[0, 0.16, 0, 0.06, 0.34, 0.06, '#5c7d2f'], [0, 0.36, 0, 0.24, 0.12, 0.24, '#f2e6d0'], [0, 0.4, 0, 0.1, 0.12, 0.1, '#f0b030']], 800, spot(1), false);
    inst([[0, 0.02, 0, 1.2, 0.06, 0.9, '#a49a84'], [0.8, 0.01, 0.5, 0.6, 0.05, 0.6, '#948a76']], 560, spot(1.4), false);
    inst([[0, 1.2, 0, 3.9, 2.4, 1.4, '#a0937e'], [0, 0.4, 0.1, 4, 0.8, 1.6, '#857a68'], [-1.2, 2.7, 0, 1, 0.7, 1.4, '#a0937e'], [0.9, 2.7, 0, 1, 0.7, 1.4, '#b0a38c']], H * 2, (i) => { const s = i % 4, a = -H + (i >> 2) * 4 + 2; O.position.set(s < 2 ? a : s === 2 ? H + 1 : -H - 1, R() * -0.9, s < 2 ? (s ? H + 1 : -H - 1) : a); O.rotation.set(0, s < 2 ? 0 : Math.PI / 2, 0); O.scale.setScalar(1); }, true);
  }
  // 안전구역: 필드와 떨어진 별도 공간. 광장, 상점, 정비대 10곳, 출구
  lounge() {
    const g = (this.lg = new THREE.Group()), L = [], X = LOUNGE.hx + 1.5, Z = LOUNGE.hz + 1.5, wood = '#8a5a34';
    const nx = (LOUNGE.hx + 1) >> 1, nz = (LOUNGE.hz + 1) >> 1; for (let i = -nx; i <= nx; i++) for (let j = -nz; j <= nz; j++) L.push([i * 2, -0.1, j * 2, 1.96, 0.2, 1.96, (i + j) & 1 ? '#d9c39a' : '#cdb487']);
    for (let i = -nx; i <= nx; i++) for (const z of [-Z, Z]) L.push([i * 2, 1.2, z, 1.96, 2.4, 1, i & 1 ? '#7a8aa8' : '#8a9ab8']); for (let j = -nz; j <= nz; j++) for (const x of [-X, X]) L.push([x, 1.2, j * 2, 1, 2.4, 1.96, j & 1 ? '#7a8aa8' : '#8a9ab8']);
    const [sx, sz] = LOUNGE.shop; L.push([sx, 0.6, sz, 5.4, 1.2, 1.4, wood], [sx, 1.25, sz, 5.8, 0.16, 1.8, '#b8854e'], [sx - 2.6, 2, sz + 1.4, 0.3, 4, 0.3, wood], [sx + 2.6, 2, sz + 1.4, 0.3, 4, 0.3, wood], [sx - 2.6, 2, sz - 0.7, 0.3, 4, 0.3, wood], [sx + 2.6, 2, sz - 0.7, 0.3, 4, 0.3, wood]); for (let i = 0; i < 6; i++) L.push([sx - 2.5 + i, 4.1, sz + 0.3, 0.98, 0.3, 3, i & 1 ? '#f4efe0' : '#d8433a']);
    L.push([sx - 1.6, 1.6, sz, 0.6, 0.6, 0.6, '#d8433a'], [sx, 1.55, sz, 0.5, 0.5, 0.5, '#ffd440'], [sx + 1.6, 1.6, sz, 0.6, 0.6, 0.6, '#5fb0ff']);
    LOUNGE.pads.forEach(([x, z], i) => L.push([x, 0.1, z, 7, 0.2, 8, '#5c6472'], [x, 0.22, z, 6.4, 0.06, 7.4, '#7d879c'], [x, 0.27, z + 3.4, 6.4, 0.06, 0.4, PLAYER_COLORS[i]], [x, 0.27, z - 3.4, 6.4, 0.06, 0.4, PLAYER_COLORS[i]], [x + Math.sign(x) * 3.8, 2, z, 0.4, 4, 0.6, '#ffc040'], [x + Math.sign(x) * 2.6, 4, z, 2.8, 0.4, 0.6, '#ffc040']));
    for (const [x, z] of [[-9, -20], [9, -20], [-9, 12], [-9, 20], [9, 20]]) L.push([x, 0.5, z, 1.6, 1, 1.6, '#9a6a40'], [x, 2, z, 0.5, 2.4, 0.5, '#6b4a2a'], [x, 3.8, z, 2.6, 1.8, 2.6, '#5fa04a'], [x, 5, z, 1.6, 1, 1.6, '#76b85c']);
    const m = new THREE.Mesh(mesh(L), partMat); m.castShadow = m.receiveShadow = true; g.add(m, this.portal(LOUNGE.exit[0], LOUNGE.exit[1] - 1, '#ffb060'));
    const npc = this.avatar('archer', '#d8433a'); npc.g.position.set(sx, 0, sz + 1.5); npc.g.rotation.y = Math.PI; g.add(npc.g); g.position.x = LOUNGE.cx; g.visible = false; this.s.add(g); this.hub = this.portal(0, 0, '#5fe0ff', 1.6); this.s.add(this.hub);
  }
  portal(x, z, c, s = 1) { const g = new THREE.Group(), L = []; for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; L.push([Math.cos(a) * 2.2, 2.5 + Math.sin(a) * 2.2, 0, 0.9, 0.9, 0.8, i & 1 ? '#5a5478' : '#77709a']); } L.push([0, 0.12, 0, 5.4, 0.24, 3, '#77709a']); const m = new THREE.Mesh(mesh(L), partMat); m.castShadow = true; const d = (g.disc = new THREE.Mesh(new THREE.CircleGeometry(2, 28), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, side: THREE.DoubleSide }))); d.position.y = 2.5; g.add(m, d); g.position.set(x, 0, z); g.scale.setScalar(s); return g; }
  avatar(cls, c) { const M = AVATAR(cls, c), g = new THREE.Group(), add = (L, x, y) => { const m = new THREE.Mesh(mesh(L), partMat); m.position.set(x, y, 0); m.castShadow = true; g.add(m); return m; }; add(M.torso, 0, 0); return { g, a: [add(M.arm, 0.74, 1.78), add(M.arm, -0.74, 1.78)], l: [add(M.leg, 0.26, 0.86), add(M.leg, -0.26, 0.86)], w: 0, t: 0 }; }
  syncObjs(L) {
    const ids = new Set(); for (const [id, t, x, z, r, own] of L) {
      ids.add(id); if (this.objs.has(id)) continue; const k = OBJS[t], g = new THREE.Group(), m = new THREE.Mesh(mesh(OBJ_MODEL[k]), partMat); m.castShadow = true; g.add(m); g.k = k; g.m = m;
      const disc = (c, o, s, y = 0.07) => { const d = new THREE.Mesh(this.discG, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); d.scale.setScalar(s); d.position.y = y; g.add(d); return d; };
      if (k === 'lava') { disc('#5a2018', 0.9, r + 0.5, 0.05); g.hot = disc('#ff5a18', 0.95, r, 0.08); disc('#ffb030', 0.7, r * 0.55, 0.1); } else if (k === 'mine') disc(own >= 0 ? PLAYER_COLORS[own] : '#ff4030', 0.3, 1.6); else if (k === 'tower') disc('#8ae4ff', 0.12, r); else if (k === 'mid' || k === 'boss') disc(k === 'boss' ? '#c040ff' : '#5fb0ff', 0.3, k === 'boss' ? 3.6 : 2.4);
      if (k === 'safe') { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12, 0, 6.3, 0, 1.57), new THREE.MeshBasicMaterial({ color: '#6fffb0', transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })); g.add(b); disc('#6fffb0', 0.25, r); }
      g.position.set(x, 0, z); this.s.add(g); this.objs.set(id, g);
    }
    for (const [id, g] of this.objs) if (!ids.has(id)) { this.s.remove(g); this.objs.delete(id); }
  }
  pools() {
    const inst = (g, n, m = partMat, sh = true) => { const q = new THREE.InstancedMesh(g, m, n); q.count = 0; q.castShadow = sh; q.frustumCulled = false; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.s.add(q); return q; };
    this.mobs = MOB_KEYS.map((k) => { const q = inst(mesh(MOB_MODEL[k]), MOBS[k].boss ? 16 : 420); q.setColorAt(0, C.set('#fff')); return q; });
    this.far = MOB_KEYS.map((k) => { const q = inst(mesh(MOB_MODEL[k]), MOBS[k].boss ? 16 : 900, partMat, false); q.setColorAt(0, C.set('#fff')); return q; });   // 먼 몬스터: 그림자 없음, 초당 2번 갱신
    this.drop = Object.fromEntries(Object.keys(DROP_MODEL).map((k) => [k, inst(mesh(DROP_MODEL[k]), k === 'coin' ? 400 : 120, partMat, k !== 'coin')]));
    this.pm = inst(new THREE.BoxGeometry(1, 1, 1), MAXP, new THREE.MeshBasicMaterial({ toneMapped: false }), false); this.pm.setColorAt(0, C.set('#fff'));
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(1.03, 1.03, 1.03), new THREE.MeshBasicMaterial({ color: '#60ff90', transparent: true, opacity: 0.45, depthWrite: false })); this.ghost.visible = false; this.s.add(this.ghost);
    this.ringG = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2); this.discG = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
  }

  // ── 받은 상태
  onSnap(s) {
    s.at = performance.now(); s.m = new Map(s.M.map((m) => [m[0], m])); s.p = new Map(s.P.map((p) => [p[0], p])); this.snaps.push(s); if (this.snaps.length > 6) this.snaps.shift();
    if (s.names) this.names = s.names; if (s.K) this.K = s.K; if (s.F) { this.F = s.F; this.syncFar(); }
    const v = s.p.get(s.cam); this.syncObjs(v[7] ? [] : [...s.O, ...this.K.filter((o) => Math.abs(o[2] - v[1]) >= 58 || Math.abs(o[3] - v[2]) >= 58)]);
    for (const [id, , L, body] of s.B) this.setCar(id, L, body);
  }
  setCar(id, L, body = 0) {
    let c = this.cars.get(id); if (!c) { c = { g: new THREE.Group(), vis: new THREE.Group(), tilt: 0, roll: 0, f: 0, spin: 0 }; c.g.add(c.vis); this.s.add(c.g); this.cars.set(id, c); }
    c.vis.clear(); c.tops = new Map(); c.spins = []; c.map = new Map(); c.map.body = body; c.by = []; c.low = ''; const color = PLAYER_COLORS[id]; let top = 1;
    const add = (g, x, y, z) => { const m = new THREE.Mesh(g, partMat); m.position.set(x, y + Y0, z); m.castShadow = m.receiveShadow = true; c.vis.add(m); return m; };
    const cl = cellsOf(c.map), h0 = `${body}/${color}`; this.bodyG ??= {}; add((this.bodyG[h0] ??= bodyGeo(cl, color)), 0, 0, 0); c.hl = Math.max(...cl.map((q) => Math.abs(q[1]))); if (c.lod) { c.g.remove(c.lod); c.lod.geometry.dispose(); c.lod = null; }
    for (const [x, y, z, ki, lv, evo] of L) {
      const k = PART_KEYS[ki], M = PART_MODEL[k]; const from = c.vis.children.length; top = Math.max(top, y); c.map.set(key(x, y, z), { x, y, z, k, lv, evo });
      if (M.base.length) add(geo(k, 'base', lv, evo), x, y, z);
      if (M.top) { const m = add(geo(k, 'top'), x, y, z); m.scale.setScalar(1 + (lv - 1) * 0.07); c.tops.set(key(x, y, z), { m, a: 0 }); }
      if (M.spin) { const m = add(geo(k, 'spin'), x, y, z); m.scale.setScalar(1 + (lv - 1) * 0.07); c.spins.push([m, k === 'saw' ? 22 : 2]); }
      c.by.push(c.vis.children.slice(from));
    }
    c.top = top; const pole = add(mesh([[0, 0.9, 0, 0.07, 1.8, 0.07, '#5a3a20'], [0.42, 1.5, 0, 0.8, 0.5, 0.05, color]]), -0.42, top + 0.4, -0.42); c.flag = pole;
  }
  // 먼 기지는 부품을 한 덩어리로 합쳐 그린다(그리기 횟수 절약)
  makeLod(c) { const L = []; for (const m of c.vis.children) L.push(m.geometry.clone().applyMatrix4(O.matrix.compose(m.position, m.quaternion, m.scale))); c.lod = new THREE.Mesh(merge(L), partMat); for (const g of L) g.dispose(); c.lod.position.y = 0.16; c.g.add(c.lod); }
  syncFar() {
    const n = new Array(MOB_KEYS.length).fill(0), F = this.F; for (let i = 0; i < F.length; i += 3) { const el = F[i] >= 50, t = F[i] % 50, q = this.far[t]; if (n[t] >= q.instanceMatrix.count) continue; O.position.set(F[i + 1], MOBS[MOB_KEYS[t]].fly || 0, F[i + 2]); O.rotation.set(0, (F[i + 1] * 7 + F[i + 2] * 3) % 6.28, 0); O.scale.setScalar(el ? 1.65 : 1); O.updateMatrix(); q.setMatrixAt(n[t], O.matrix); q.setColorAt(n[t]++, C.set(el ? '#ffb0a0' : '#ffffff')); }
    this.far.forEach((q, i) => { q.count = n[i]; q.instanceMatrix.needsUpdate = true; if (q.instanceColor) q.instanceColor.needsUpdate = true; });
  }

  // ── 효과
  p(x, y, z, vx, vy, vz, life, size, color, o = {}) { if (this.parts.length < MAXP) this.parts.push({ x, y, z, vx, vy, vz, t: life, life, s: size, c: color, g: 14, ...o }); }
  burst(x, y, z, n, sp, color, size = 0.25, life = 0.6) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, u = Math.random() * sp; this.p(x, y, z, Math.cos(a) * u, Math.random() * sp * 0.9 + 1, Math.sin(a) * u, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random()), Array.isArray(color) ? color[i % color.length] : color); } }
  ring(x, z, r, color, life = 0.45, fill = false, o = {}) { if (this.rings.length > 70) return; const m = new THREE.Mesh(fill ? this.discG : this.ringG, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, opacity: 0.7 })); m.position.set(x, 0.14 + Math.random() * 0.05, z); this.s.add(m); this.rings.push({ m, r, t: life, life, fill, ...o }); }
  bolt(x0, y0, z0, x1, y1, z1, sp, w, len, color) { const d = V(x1 - x0, y1 - y0, z1 - z0), L = d.length() || 1; d.divideScalar(L); this.p(x0, y0, z0, d.x * sp, d.y * sp, d.z * sp, L / sp, w, color, { g: 0, len, dir: d, solid: true }); }
  seg(a, b, w, color, life) { const d = b.clone().sub(a), L = d.length() || 1; this.p((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 0, 0, 0, life, w, color, { g: 0, len: L, dir: d.divideScalar(L), solid: true }); }
  events(L, sfx) {
    const me = this.camId;
    for (const e of L) {
      const own = e.who === me;
      switch (e.e) {
        case 'hit': if (this.nums.length < 70) this.nums.push({ x: e.x + Math.random() - 0.5, y: e.h + 0.6, z: e.z, v: e.v, t: 0.7, c: e.c ? '#ffd23a' : '#fff', s: e.c ? 21 : 14, dim: e.by !== me }); if (Math.random() < 0.4) this.burst(e.x, 1, e.z, 2, 4, '#fff', 0.14, 0.3); if (e.by === me) sfx('hit'); break;
        case 'hurt': this.burst(e.x, e.y + 1, e.z, 3, 5, ['#ff7a4a', '#ffd060'], 0.18, 0.4); if (e.who === me) { this.nums.push({ x: e.x, y: e.y + 2, z: e.z, v: e.v, t: 0.8, c: '#ff6a5a', s: 16 }); this.shake = Math.max(this.shake, 0.12); sfx('hurt'); } break;
        case 'shot': {
          const c = this.cars.get(e.who), T = c?.tops?.get(e.i); if (T) { T.to = Math.atan2(e.tx - e.x, e.tz - e.z); T.kick = 1; } const y = e.y + 1.1;
          if (e.k === 'mg') { this.bolt(e.x, y, e.z, e.tx, 0.8, e.tz, 60, 0.13, 1.3, e.v ? '#ff9af0' : '#ffe890'); if (own) sfx('stab'); }
          else if (e.k === 'ballista') { this.bolt(e.x, y, e.z, e.tx, 0.9, e.tz, 55, 0.2, 2.6, e.v ? '#ff9af0' : '#c8ffd8'); if (own) sfx('fire'); }
          else if (e.k === 'cannon') { this.p(e.x, y, e.z, (e.tx - e.x) / e.t, 7 * e.t - y / e.t, (e.tz - e.z) / e.t, e.t, e.v ? 0.9 : 0.55, '#3a3440', { solid: true }); this.burst(e.x, y, e.z, 5, 3, '#ffd080', 0.3, 0.3); if (own) sfx('boom'); }
          else if (e.k === 'missile') { this.p(e.x, y, e.z, (e.tx - e.x) / e.t, 7 * e.t + (0.5 - y) / e.t, (e.tz - e.z) / e.t, e.t, 0.32, '#ff7040', { solid: true, trail: '#e8e0d8' }); if (own) sfx('dash'); }
          else if (e.k === 'shotgun') { const a = Math.atan2(e.tx - e.x, e.tz - e.z); for (let i = 0; i < 8; i++) { const b = a + (i / 7 - 0.5) * 0.95, D = e.r * (0.7 + Math.random() * 0.3); this.bolt(e.x, y, e.z, e.x + Math.sin(b) * D, 0.7, e.z + Math.cos(b) * D, 48, 0.12, 0.7, e.v ? '#ff9af0' : '#ffd890'); } this.burst(e.x, y, e.z, 5, 4, '#ffd080', 0.3, 0.25); if (own) sfx('slam'); }
          else if (e.k === 'laser' || e.k === 'rail') { const r = e.k === 'rail', p0 = V(e.x, y, e.z), p1 = V(e.tx, 0.9, e.tz); this.seg(p0, p1, r ? 0.34 : 0.13, e.v ? '#ff9af0' : r ? '#8ae8ff' : '#ff5a7a', r ? 0.28 : 0.12); this.seg(p0, p1, r ? 0.14 : 0.05, '#fff', r ? 0.34 : 0.12); if (r) { this.burst(e.x, y, e.z, 10, 6, ['#8ae8ff', '#fff'], 0.2, 0.4); if (own) sfx('meteor'); } }
          else if (e.k === 'mortar' || e.k === 'poison' || e.k === 'gravity') { this.p(e.x, y, e.z, (e.tx - e.x) / e.t, 7 * e.t - y / e.t, (e.tz - e.z) / e.t, e.t, e.k === 'mortar' ? 0.8 : 0.5, { mortar: '#2c3028', poison: '#9ae040', gravity: '#8a4ad8' }[e.k], { solid: true }); if (own) sfx(e.k === 'mortar' ? 'boom' : 'dash'); }
          else if (e.k === 'drone') { this.bolt(e.x, y + 1, e.z, e.tx, 1.2, e.tz, Math.max(20, Math.hypot(e.tx - e.x, e.tz - e.z) / e.t), 0.34, 0.5, e.v ? '#ff9af0' : '#e8ecf4'); if (own && Math.random() < 0.4) sfx('stab'); }
          else if (e.k === 'flame') { const a = Math.atan2(e.tx - e.x, e.tz - e.z); for (let i = 0; i < 5; i++) { const b = a + (Math.random() - 0.5) * 0.8, s = e.r * 2.2; this.p(e.x + Math.sin(a), y - 0.2, e.z + Math.cos(a), Math.sin(b) * s, Math.random() * 1.5, Math.cos(b) * s, 0.42, 0.5 + Math.random() * 0.4, ['#ff6a20', '#ffb030', '#ffe070', '#ff4a50'][i % 4], { g: -2 }); } }
        } break;
        case 'bolt': { let a = V(e.x, e.y + 0.8, e.z); for (let i = 0; i < e.pts.length; i += 2) { const b = V(e.pts[i], 0.9, e.pts[i + 1]); let q = a; for (let j = 1; j <= 4; j++) { const n = a.clone().lerp(b, j / 4); if (j < 4) n.add(V((Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 1.1)); this.seg(q, n, 0.12, j % 2 ? '#c8f0ff' : '#fff', 0.14); q = n; } a = b; } if (e.who === me) sfx('frost'); } break;
        case 'boom': this.ring(e.x, e.z, e.r, '#ffc060', 0.35); this.burst(e.x, 0.6, e.z, 14, e.r * 3, ['#ff8a30', '#ffd860', '#6a5a58'], 0.42, 0.5); break;
        case 'star': for (let i = 0; i < 2; i++) this.p(e.x + 3, 14, e.z, -10, -44, 0, 0.3, 0.8, i ? '#fff' : '#c89aff', { g: 0, len: 3, dir: V(-0.22, -0.97, 0), solid: true }); this.ring(e.x, e.z, e.r, '#c89aff', 0.6); break;
        case 'frost': this.ring(e.x, e.z, e.r, '#a8ecff', 0.6); this.burst(e.x, 0.8, e.z, 14, e.r * 1.8, ['#dff8ff', '#8adcff'], 0.25, 0.6); break;
        case 'cloud': for (let i = 0; i < 7; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * e.r; this.p(e.x + Math.cos(a) * r, 0.4, e.z + Math.sin(a) * r, 0, 0.8, 0, 0.8, 0.8, i % 2 ? '#8ad040' : '#5a9a30', { g: 0 }); } break;
        case 'hole': this.ring(e.x, e.z, e.r, '#b070ff', 0.6); for (let i = 0; i < 22; i++) { const a = Math.random() * 6.28, r = e.r * (0.6 + Math.random() * 0.4); this.p(e.x + Math.cos(a) * r, 0.5 + Math.random() * 1.5, e.z + Math.sin(a) * r, -Math.cos(a) * r * 2.4, 0, -Math.sin(a) * r * 2.4, 0.4, 0.3, i % 2 ? '#b070ff' : '#2a1040', { g: 0 }); } break;
        case 'spin': if (e.q) { this.ring(e.x, e.z, e.r, '#e4e9f0', 0.22); break; } this.ring(e.x, e.z, e.r, '#ffe0a0', 0.28); { const a = Math.random() * 6.28; for (let i = 0; i < 10; i++) { const b = a + i * 0.25; this.p(e.x + Math.cos(b) * e.r * 0.8, 1 + Math.random(), e.z + Math.sin(b) * e.r * 0.8, -Math.sin(b) * 20, 0, Math.cos(b) * 20, 0.2, 0.35, i % 2 ? '#fff' : '#ff9a5a', { g: 0 }); } } sfx('spin'); break;
        case 'meteor': this.ring(e.x, e.z, e.r, '#ffb050', 0.6); this.ring(e.x, e.z, e.r * 0.6, '#fff', 0.4); this.burst(e.x, 1, e.z, 50, e.r * 1.6, ['#ff8a30', '#ffe070', '#fff', '#a04030'], 0.6, 0.9); this.shake = Math.max(this.shake, 0.7); sfx('meteor'); break;
        case 'spark': this.burst(e.x, e.y, e.z, 4, 7, ['#ffe070', '#fff'], 0.12, 0.3); if (Math.random() < 0.3) sfx('slash'); break;
        case 'ram': this.burst(e.x, 1, e.z, e.big ? 24 : 6, e.big ? 12 : 8, ['#fff', '#ffd860', '#a8a0a0'], 0.22, 0.4); if (e.big) this.shake = Math.max(this.shake, 0.5); sfx('slam'); break;
        case 'die': { const m = MOB_MODEL[e.k], n = e.k === 'king' ? 120 : MOBS[e.k].boss ? 40 : e.el ? 22 : 9; for (let i = 0; i < n; i++) { const b = m[i % m.length], a = Math.random() * 6.28, u = 2 + Math.random() * 6; this.p(e.x + b[0], b[1] + 0.2, e.z + b[2], Math.cos(a) * u, 3 + Math.random() * 6, Math.sin(a) * u, 0.7 + Math.random() * 0.4, 0.2 + Math.random() * 0.2 + (n > 30 ? 0.3 : 0), b[6]); } sfx('die'); } break;
        case 'break': case 'loose': { const b = PART_MODEL[e.k].base[0], c = b ? b[6] : '#33363f'; this.burst(e.x, (e.y || 0) + 1, e.z, 14, 8, [c, '#6b5038', '#ffb040'], 0.4, 1); if (own) { this.shake = Math.max(this.shake, 0.4); sfx('fail'); } } break;
        case 'warn': this.ring(e.x, e.z, e.r, '#8ae4ff', e.t, true, { warn: true }); break;
        case 'lob': { const q = e.t, c = e.k === 'skeleton' ? '#e8dcc0' : e.k === 'king' ? '#c060ff' : '#ff7040', y = MOBS[e.k].r * 1.6 + 0.6; this.ring(e.tx, e.tz, e.r, '#ff4030', q, true, { warn: true }); this.p(e.x, y, e.z, (e.tx - e.x) / q, 7 * q - y / q, (e.tz - e.z) / q, q, e.k === 'skeleton' ? 0.25 : 0.6, c, { solid: true }); } break;
        case 'bite': { const h = this.bites || (this.bites = new Map()); h.set(e.id, 0.25); } break;
        case 'level': case 'portal': this.ring(e.x, e.z, 5, '#8fe8ff', 0.7); this.burst(e.x, 0.5, e.z, 26, 8, ['#8fe8ff', '#fff', '#ffe070'], 0.25, 0.9); sfx(e.e === 'portal' ? 'open' : 'level'); break;
        case 'boost': this.ring(e.x, e.z, 3, '#ffd080', 0.3); if (own) sfx('dash'); break;
        case 'place': if (e.x === this.look.x || true) sfx('build'); break;
        case 'shield': this.ring(e.x, e.z, 3.4, '#6fc0ff', 0.25); break;
      }
    }
  }

  // ── 한 프레임
  frame(now, dt) {
    const L = this.snaps, S = L.at(-1); if (!S) { this.r.render(this.s, this.cam); return; }
    const gap = L.length > 1 ? Math.max(0.02, (S.time - L[0].time) / (L.length - 1)) : 0.05, late = S.time + (now - S.at) / 1000 - gap * 1.25; this.rt = this.rt === undefined || Math.abs(late - this.rt) > 0.4 ? late : lerp(this.rt + dt, late, 0.08);
    let A = L[0], B = L[0]; for (const s of L) { if (s.time <= this.rt) A = s; B = s; if (s.time > this.rt) break; } const k = B.time > A.time ? Math.min(1, Math.max(0, (this.rt - A.time) / (B.time - A.time))) : 1;
    this.camId = S.cam; const me = S.p.get(S.cam), zone = me[7], hall = zone === SAFE; this.hall = hall; this.lg.visible = hall; this.hub.visible = !zone;
    // 차량
    let cx = 0, cz = 0, cy = 0, my = 0; const hv = 0.5 + 0.5 * Math.sin(now / 90); hotMat.color.setRGB(1, 1 - hv * 0.75, 1 - hv * 0.75); hotMat.emissive.setRGB(hv * 0.9, 0, 0);
    for (const b of B.P) {
      const a = A.p.get(b[0]) || b, c = this.cars.get(b[0]); if (!c) continue; const vis = b[4] && b[7] === zone; c.g.visible = !!vis; if (!vis && b[0] !== S.cam) continue;
      const far = Math.hypot(b[1] - a[1], b[2] - a[2]) > 8, x = far ? b[1] : lerp(a[1], b[1], k), z = far ? b[2] : lerp(a[2], b[2], k), an = a[3] + wrap(b[3] - a[3]) * k, f = b[9], da = wrap(b[3] - a[3]) / Math.max(0.02, B.time - A.time);
      const lw = b[13] || 0, lh = lw ? lw.join() : ''; if (lh !== c.low) { c.low = lh; c.by.forEach((L, i) => { const M = lw && lw.includes(i) ? hotMat : partMat; for (const m of L) m.material = M; }); }
      if (b[0] === S.cam) { my = an; }
      const foot = b[8] & 32; let av = this.avs.get(b[0]); if (av) av.g.visible = !!(foot && vis);
      if (foot) {                                                // 안전구역: 아바타가 걷고, 기지는 정비대에 선다
        if (!av && this.names[b[0]]) { av = this.avatar(this.names[b[0]].cls, PLAYER_COLORS[b[0]]); this.s.add(av.g); this.avs.set(b[0], av); }
        const [qx, qz] = LOUNGE.pads[b[0]]; c.g.position.set(LOUNGE.cx + qx, 0.25, qz); c.g.rotation.y = Math.PI; c.vis.rotation.set(0, 0, 0); c.vis.position.y = 0; c.f = 0; for (const [m, v] of c.spins) m.rotation.y += v * dt * 0.1;
        if (av) { const y = lerp(a[9], b[9], k), v = Math.hypot(x - (av.x ?? x), z - (av.z ?? z)) / Math.max(dt, 0.005); av.x = x; av.z = z; av.w = lerp(av.w, Math.min(1, v / 7), Math.min(1, dt * 10)); av.t += dt * 11; av.g.position.set(x, y, z); av.g.rotation.y = an; const s = y > 0.1 ? 1.1 : Math.sin(av.t) * av.w * 0.9; av.a[0].rotation.x = y > 0.1 ? -2.6 : s; av.a[1].rotation.x = y > 0.1 ? -2.6 : -s; av.l[0].rotation.x = -s; av.l[1].rotation.x = s; }
        if (b[0] === S.cam) { cx = this.build ? LOUNGE.cx + qx : x; cz = this.build ? qz : z; cy = this.build ? c.top : 1; } continue;
      }
      const lod = !this.build && Math.hypot(x - this.cam.position.x, z - this.cam.position.z) > 62; if (lod && !c.lod) this.makeLod(c); c.vis.visible = !lod; if (c.lod) c.lod.visible = lod;
      const vx = (b[1] - a[1]) / Math.max(0.02, B.time - A.time), vz = (b[2] - a[2]) / Math.max(0.02, B.time - A.time), fw = far ? 0 : vx * Math.sin(an) + vz * Math.cos(an), sd = far ? 0 : vx * Math.cos(an) - vz * Math.sin(an), ph = now / 420 + b[0] * 2;
      c.g.position.set(x, 0, z); c.g.rotation.y = an; c.f = f; c.tilt = lerp(c.tilt, Math.max(-0.16, Math.min(0.16, fw * 0.009)), Math.min(1, dt * 6)); c.roll = lerp(c.roll, Math.max(-0.16, Math.min(0.16, -sd * 0.009)), Math.min(1, dt * 6));   // 가는 쪽으로 기운다
      c.vis.rotation.set(c.tilt, 0, c.roll); c.vis.position.y = 0.16 + Math.sin(ph) * 0.12; for (const [m, v] of c.spins) m.rotation.y += v * dt;
      for (const T of c.tops.values()) { if (T.to !== undefined) { T.a += wrap(T.to - an - T.a) * Math.min(1, dt * 16); T.m.rotation.y = T.a; } T.kick = Math.max(0, (T.kick || 0) - dt * 7); T.m.position.y = T.m.position.y; T.m.scale.z = T.m.scale.x * (1 - T.kick * 0.15); }
      if (!lod && Math.random() < dt * (8 + f * 2)) { const w = Math.random() * 6.28, r = 1 + (c.hl || 1); this.p(x + Math.sin(w) * r, 0.2, z + Math.cos(w) * r, Math.sin(w) * 4 - vx * 0.2, 0.8, Math.cos(w) * 4 - vz * 0.2, 0.5, 0.32, Math.random() < 0.4 ? '#8ae8ff' : '#cbb488', { g: 1 }); }
      if (b[8] & 1) for (let i = 0; i < 2; i++) this.p(x - vx * 0.12, 1, z - vz * 0.12, -vx * 0.4 + Math.random() * 3, 1, -vz * 0.4 + Math.random() * 3, 0.35, 0.6, i ? '#ffb040' : '#ff6a30', { g: 0 });
      if (b[8] & 2) this.p(x + (Math.random() - 0.5) * 5, 0.3, z + (Math.random() - 0.5) * 5, 0, 7, 0, 0.6, 0.3, '#ffe070', { g: 0 });
      if (b[5] < 0.5 && Math.random() < dt * 14) this.p(x, 1.6 + c.top, z, 0, 3, 0, 1, 0.5, b[5] < 0.25 ? '#ff7a30' : '#4a4450', { g: -1 });
      if (b[0] === S.cam) { cx = x; cz = z; cy = c.top; }
    }
    // 카메라
    const Bd = this.build, port = this.W < this.H; let tx = cx, tz = cz, pos;
    if (Bd) { const o = this.orbit, ty = 1.9 + cy * 0.4; this.look.lerp(V(tx, ty, tz), this.first ? 1 : Math.min(1, dt * 10)); const d = o.d * (port ? 1.45 : 1); pos = this.look.clone().add(V(Math.sin(o.yaw) * Math.cos(o.pitch) * d, Math.sin(o.pitch) * d, Math.cos(o.yaw) * Math.cos(o.pitch) * d)); this.look.y = ty; }
    else {
      // 로블록스식 시점: 캐릭터 뒤에서 어깨 너머로 본다. 끌면 상하좌우로 돌고, 기지의 앞면이 보는 방향을 따라온다
      if (this.behind) { this.yaw = my + Math.PI; this.pitch = 0.36; this.behind = false; }
      const ty = hall ? 2.4 : 2.8 + cy * 0.55, d = (hall ? 10 : 11 + cy * 0.7 + (this.cars.get(S.cam)?.hl || 1)) * this.zoom * (port ? 1.2 : 1); if (Math.hypot(this.look.x - tx, this.look.z - tz) > 30) this.first = true;
      this.look.lerp(V(tx, ty, tz), this.first ? 1 : Math.min(1, dt * 14)); const o = V(Math.sin(this.yaw) * Math.cos(this.pitch) * d, Math.sin(this.pitch) * d, Math.cos(this.yaw) * Math.cos(this.pitch) * d);
      const free = (x, y, z) => y > 0.5 && (hall ? Math.abs(x - LOUNGE.cx) < LOUNGE.hx - 0.6 && Math.abs(z) < LOUNGE.hz - 0.6 : Math.abs(x) < RULES.half && Math.abs(z) < RULES.half);
      let t = 0.12; for (let i = 0.12; i <= 1.001; i += 0.055) { if (!free(this.look.x + o.x * i, this.look.y + o.y * i, this.look.z + o.z * i)) break; t = i; }    // 벽·기둥에 가리면 앞으로 당긴다
      this.ct = this.first || t < this.ct ? t : lerp(this.ct, t, Math.min(1, dt * 5)); pos = this.look.clone().addScaledVector(o, this.ct); pos.y += (1 - this.ct) * d * 0.7;   // 당겨진 만큼 위로 올라가 내려다본다
    }
    this.first = false; this.shake = Math.max(0, this.shake - dt * 1.6); const sh = this.shake * 0.7; pos.x += (Math.random() - 0.5) * sh; pos.y += (Math.random() - 0.5) * sh; this.cam.position.copy(pos); this.cam.lookAt(this.look.x, this.look.y, this.look.z);
    this.cp = { x: cx, z: cz };
    const night = hall ? 0 : zone ? 1 : 0.5 - 0.5 * Math.cos((S.time / 720) * Math.PI * 2); C.set(hall ? '#a8dcf0' : zone ? '#2a2236' : '#e9b98a').lerp(new THREE.Color('#4a2a52'), zone ? 0 : night * 0.85); this.s.background.copy(C); this.s.fog.color.copy(C); this.hemi.intensity = hall ? 2 : zone ? 1.5 : 1.9 - night * 0.6; this.sun.intensity = hall ? 2.4 : zone ? 1.7 : 2.6 - night * 0.7;
    const fx = this.look.x - Math.sin(this.yaw) * 14, fz = this.look.z - Math.cos(this.yaw) * 14; this.sun.position.set(fx + 18, 34, fz - 14); this.sun.target.position.set(fx, 0, fz);
    this.s.fog.near = hall ? 40 : FOG[0]; this.s.fog.far = hall ? 90 : FOG[1]; for (const q of this.far) q.visible = !hall;
    // 몬스터
    const n = new Array(MOB_KEYS.length).fill(0), px = cx, pz = cz; this.bars = []; if (this.bites) for (const [i, t] of this.bites) { if (t <= dt) this.bites.delete(i); else this.bites.set(i, t - dt); }
    for (const b of B.M) {
      if (Math.hypot(b[2] - this.cam.position.x, b[3] - this.cam.position.z) < 3 + MOBS[MOB_KEYS[b[1]]].r && this.cam.position.y < 6) continue;   // 카메라 바로 앞을 가리는 몬스터는 숨긴다
      const a = A.m.get(b[0]) || b, q = this.mobs[b[1]], i = n[b[1]]; if (i >= q.instanceMatrix.count) continue; n[b[1]]++;
      const d = MOBS[MOB_KEYS[b[1]]], x = lerp(a[2], b[2], k), z = lerp(a[3], b[3], k), el = b[5] & 1, t = now / 1000 + b[0], up = b[6] > 0 ? Math.sin(Math.PI * (1 - b[6] / 0.6)) * 2.6 : 0, bite = this.bites?.get(b[0]) || 0, hop = b[5] & 4 ? 0 : Math.abs(Math.sin(t * (d.spd * 1.7))) * (d.boss ? 0.2 : 0.28);
      O.position.set(x, (d.fly || 0) + (d.fly ? Math.sin(t * 5) * 0.25 : hop) + up, z); O.rotation.set(b[6] > 0 ? b[6] * 9 : bite * 1.6, Math.atan2(px - x, pz - z), d.fly ? 0 : Math.sin(t * d.spd * 1.7) * 0.09); const s = el ? 1.65 : 1; O.scale.set(s, MOB_KEYS[b[1]] === 'slime' ? s * (0.85 + hop) : s, s); O.updateMatrix(); q.setMatrixAt(i, O.matrix); q.setColorAt(i, C.set(b[5] & 2 ? '#8ac8ff' : el ? '#ffb0a0' : '#ffffff'));
      if (el || d.boss) Math.hypot(x - cx, z - cz) < 45 && this.bars.push([x, d.boss ? (d.r > 2.5 ? 8 : 5.4) : 3, z, b[4], d.name, el]);
    }
    this.mobs.forEach((q, i) => { q.count = n[i]; q.instanceMatrix.needsUpdate = true; if (q.instanceColor) q.instanceColor.needsUpdate = true; });
    // 전리품
    const dn = {}; for (const d of S.D) { const t = PICKUPS[d[1]], key2 = t === 'coin' && d[4] ? 'big' : t, q = this.drop[key2], i = dn[key2] || 0; if (i >= q.instanceMatrix.count) continue; dn[key2] = i + 1; O.position.set(d[2], Math.sin(now / 300 + d[0]) * 0.12 + 0.1, d[3]); O.rotation.set(0, now / 700 + d[0], 0); O.scale.setScalar(1); O.updateMatrix(); q.setMatrixAt(i, O.matrix); } for (const h in this.drop) { this.drop[h].count = dn[h] || 0; this.drop[h].instanceMatrix.needsUpdate = true; }
    // 입자
    let m = 0; const P = this.parts;
    for (let i = 0; i < P.length; i++) { const q = P[i]; q.t -= dt; if (q.t <= 0) continue; q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.1 && !q.solid) { q.y = 0.1; q.vy *= -0.4; q.vx *= 0.7; q.vz *= 0.7; } if (q.trail && Math.random() < 0.6) this.p(q.x, q.y, q.z, 0, 0.5, 0, 0.35, 0.3, q.trail, { g: 0 }); P[m++] = q; }
    P.length = m; for (let i = 0; i < m; i++) { const q = P[i], s = q.solid ? q.s : q.s * Math.min(1, (q.t / q.life) * 1.6); O.position.set(q.x, q.y, q.z); if (q.dir) { O.quaternion.setFromUnitVectors(FW, q.dir); O.scale.set(s, s, q.len); } else { O.rotation.set(q.t * 5, q.t * 7, 0); O.scale.setScalar(s); } O.updateMatrix(); this.pm.setMatrixAt(i, O.matrix); this.pm.setColorAt(i, C.set(q.c)); } this.pm.count = m; this.pm.instanceMatrix.needsUpdate = true; this.pm.instanceColor.needsUpdate = true;
    this.rings = this.rings.filter((q) => { q.t -= dt; const u = 1 - q.t / q.life; q.m.scale.setScalar(q.warn ? q.r : q.r * (0.3 + 0.7 * Math.sqrt(Math.max(0, u)))); q.m.material.opacity = q.warn ? 0.18 + 0.4 * u : 0.8 * (1 - u); if (q.t <= 0) { this.s.remove(q.m); q.m.material.dispose(); return false; } return true; });
    this.hub.disc.scale.setScalar(1 + Math.sin(now / 250) * 0.05); for (const g of this.objs.values()) { if (g.hot) g.hot.material.opacity = 0.75 + Math.sin(now / 200) * 0.2; if (g.k === 'mid' || g.k === 'boss') { g.m.rotation.y = Math.sin(now / 500) * 0.12; g.m.scale.y = 1 + Math.sin(now / 160) * 0.03; } if (g.hot && Math.random() < dt * 6) this.p(g.position.x + (Math.random() - 0.5) * 6, 0.2, g.position.z + (Math.random() - 0.5) * 6, 0, 3, 0, 0.6, 0.3, '#ffb030', { g: 2 }); }
    this.ghostUpdate(); this.r.render(this.s, this.cam); this.overlay(S, B, zone, now, dt);
  }

  // ── 글자·막대는 위에 겹친 2D 캔버스에 그린다
  at(x, y, z) { const v = V(x, y, z).project(this.cam); return v.z > 1 ? null : [(v.x + 1) * this.W / 2, (1 - v.y) * this.H / 2]; }
  overlay(S, B, zone, now, dt) {
    const x = this.x2; x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); x.clearRect(0, 0, this.W, this.H); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const txt = (t, a, b, s, c, w = 4) => { x.font = `700 ${s}px Galmuri11,sans-serif`; x.lineWidth = w; x.strokeStyle = '#2a1426'; x.strokeText(t, a, b); x.fillStyle = c; x.fillText(t, a, b); };
    const bar = (a, b, w, v, c) => { x.fillStyle = '#2a1426'; x.fillRect(a - w / 2 - 2, b - 4, w + 4, 8); x.fillStyle = c; x.fillRect(a - w / 2, b - 2, w * Math.max(0, v), 4); };
    this.nums = this.nums.filter((q) => { q.t -= dt; if (q.t <= 0) return false; q.y += dt * 2.2; const p = this.at(q.x, q.y, q.z); if (p && !this.build) { x.globalAlpha = Math.min(1, q.t * 3) * (q.dim ? 0.45 : 1); txt(q.v, p[0], p[1], q.s, q.c, 3); x.globalAlpha = 1; } return true; });
    if (this.build) { this.drawBuild(x, bar); return; }
    for (const [a, b, c, v, n, el] of this.bars) { const p = this.at(a, b, c); if (p) { bar(p[0], p[1], el ? 50 : 90, v, '#ff5a48'); txt(el ? `${n} 대장` : n, p[0], p[1] - 14, 13, '#ffd0a0'); } }
    if (this.hall) {
      for (const [id, v] of this.avs) if (v.g.visible) { const p = this.at(v.g.position.x, v.g.position.y + 3.9, v.g.position.z); if (p) txt(this.names[id]?.name || '', p[0], p[1], 14, id === S.cam ? '#fff' : PLAYER_COLORS[id]); }
      const [sx, sz] = LOUNGE.shop, [px, pz] = LOUNGE.pads[S.cam], [ex, ez] = LOUNGE.exit; for (const [a, b, h, t] of [[sx, sz, 5.2, '상점'], [px, pz, 5, '내 정비대'], [ex, ez, 5.8, '필드로 나가기']]) { const p = this.at(LOUNGE.cx + a, h, b); if (p) txt(t, p[0], p[1], 17, '#ffe08a'); } return;
    }
    if (!zone) for (const o of S.O) { const k = OBJS[o[1]]; if (BUNDLE[k]) { if (Math.hypot(o[2] - this.look.x, o[3] - this.look.z) > 52) continue; const p = this.at(o[2], k === 'boss' ? 5.4 : 3.8, o[3]), r = BUNDLE[k].rec(S.my.life / 60); if (p) { txt(`${BUNDLE[k].name}: ${MOBS[MOB_KEYS[o[6]]].name}`, p[0], p[1], 14, k === 'boss' ? '#e0a0ff' : '#a8d8ff'); txt(`권장 전투력 ${r}`, p[0], p[1] + 18, 13, S.P[S.cam][6] >= r ? '#a8f0a0' : '#ff9a88'); } } else if (o[7]) { const p = this.at(o[2], k === 'safe' ? 3 : 2, o[3]); if (p) txt(`${o[7]}초`, p[0], p[1], 13, '#fff'); } }
    if (!zone && Math.hypot(this.look.x, this.look.z) < 120) { const p = this.at(0, 8.6, 0); if (p) txt('안전구역 포탈', p[0], p[1], 16, '#8fe8ff'); }
    for (const q of B.P) { const c = this.cars.get(q[0]); if (!c?.g.visible || !q[4]) continue; const p = this.at(c.g.position.x, c.top + 4.4, c.g.position.z); if (!p) continue; const nr = Math.hypot(q[1] - this.look.x, q[2] - this.look.z) < 110; if (nr) { bar(p[0], p[1], 56, q[5], q[0] === S.cam ? '#6fe070' : '#ff7a60'); if (q[14] >= 0.01) { bar(p[0], p[1] + 8, 56, q[14], '#ffa030'); txt(`파괴 ${Math.round(q[14] * 100)}%`, p[0], p[1] + 21, 12, '#ffc070', 3); } } if (!nr) { txt(this.names[q[0]]?.name || '', p[0], p[1], 12, PLAYER_COLORS[q[0]], 3); continue; } if (q[0] !== S.cam) txt(`${this.names[q[0]]?.name || ''}  Lv.${q[12]}  전투력 ${q[6]}`, p[0], p[1] - 15, 13, PLAYER_COLORS[q[0]]); }
    // 화면 밖 위협 화살표: 폐허의 왕과 가장 가까운 상대 3명
    const arrow = (tx, tz, c, t) => { const a = tx - this.look.x, b = tz - this.look.z, d = Math.hypot(a, b); if (d < 24) return; const y = this.yaw, r = a * Math.cos(y) - b * Math.sin(y), f = -a * Math.sin(y) - b * Math.cos(y), L = Math.hypot(r, f) || 1, R = Math.min(this.W, this.H) * 0.36, X = this.W / 2 + (r / L) * R, Y2 = this.H / 2 - (f / L) * R; x.save(); x.translate(X, Y2); x.rotate(Math.atan2(r, f)); x.fillStyle = c; x.strokeStyle = '#2a1426'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -11); x.lineTo(9, 7); x.lineTo(-9, 7); x.closePath(); x.stroke(); x.fill(); x.restore(); if (t) txt(t, X, Y2 + 19, 12, c, 3); };
    if (!zone) { if (S.king) arrow(S.king[0], S.king[1], '#d080ff', '폐허의 왕'); const dist = (q) => Math.hypot(q[1] - this.look.x, q[2] - this.look.z); for (const q of S.P.filter((o) => o[0] !== S.cam && o[4] && !o[7]).sort((a, b) => dist(a) - dist(b)).slice(0, 3)) arrow(q[1], q[2], PLAYER_COLORS[q[0]], `${Math.round(Math.hypot(q[1] - this.look.x, q[2] - this.look.z))}칸`); }
  }
  minimap(cv, S) {
    const x = cv.getContext('2d'), W = cv.width, H = RULES.half, q = (v) => ((v + H) / (H * 2)) * W, dot = (a, b, r, c) => { x.fillStyle = '#2a1426'; x.fillRect(W - q(a) - r - 2, W - q(b) - r - 2, r * 2 + 4, r * 2 + 4); x.fillStyle = c; x.fillRect(W - q(a) - r, W - q(b) - r, r * 2, r * 2); };
    x.fillStyle = '#7c9a42'; x.fillRect(0, 0, W, W); for (const [, t, a, b] of this.K) if (BUNDLE[OBJS[t]]) dot(a, b, OBJS[t] === 'boss' ? 5 : 3, OBJS[t] === 'boss' ? '#c040ff' : '#c08a4a'); dot(0, 0, 7, '#5fe0ff');
    if (S.king) dot(S.king[0], S.king[1], 8, '#c050ff'); for (const p of S.P) if (p[4] && !p[7]) dot(p[1], p[2], p[0] === S.cam ? 6 : 5, PLAYER_COLORS[p[0]]);
  }

  // ── 조립: 화면의 점에서 맞은 부품과 붙일 칸을 찾는다
  rayCell(px, py) {
    const c = this.cars.get(this.camId); if (!c) return null; const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((px / this.W) * 2 - 1, 1 - (py / this.H) * 2), this.cam); c.g.updateMatrixWorld(); const R = ray.ray.clone().applyMatrix4(c.g.matrixWorld.clone().invert());
    let best = null, bd = 1e9; const box = new THREE.Box3(), h = V(0, 0, 0);
    const cells = [...c.map.values()]; for (const [i, j] of cellsOf(c.map)) cells.push({ x: i, y: 0, z: j, k: 'body' });
    for (const q of cells) { box.setFromCenterAndSize(V(q.x, q.y + Y0, q.z), V(1, 1, 1)); if (R.intersectBox(box, h)) { const d = h.distanceTo(R.origin); if (d < bd) { bd = d; const l = [h.x - q.x, h.y - q.y - Y0, h.z - q.z], i = l.map(Math.abs).indexOf(Math.max(...l.map(Math.abs))), n = [0, 0, 0]; n[i] = Math.sign(l[i]); best = { on: q, to: [q.x + n[0], q.y + n[1], q.z + n[2]] }; } } }
    return best;
  }
  // 붙일 칸: 부양 장치는 누른 칸 바로 아래 본체 밑면, 나머지는 누른 면
  target(h, k) { return PARTS[k].type === 'lift' ? [h.on.x, -1, h.on.z] : h.to; }
  ghostUpdate() {
    const B = this.build, c = this.cars.get(this.camId); this.ghost.visible = false; if (!B || !c || !B.at) return; const h = B.at; let p, col2;
    if (B.tool === 'remove') { if (h.on.k === 'body') return; p = [h.on.x, h.on.y, h.on.z]; col2 = '#ff5040'; }
    else if (B.sel) { const f = h.on.k === B.sel.k && h.on.lv === B.sel.lv && ['weapon', 'util'].includes(PARTS[B.sel.k].type) && B.sel.lv < RULES.maxLv; p = f ? [h.on.x, h.on.y, h.on.z] : this.target(h, B.sel.k); col2 = f ? '#60c0ff' : whyNot(c.map, B.sel.k, ...p) ? '#ff5040' : '#60ff90'; } else return;
    const v = V(p[0], p[1] + Y0, p[2]).applyMatrix4(c.g.matrixWorld); this.ghost.position.copy(v); this.ghost.rotation.y = c.g.rotation.y; this.ghost.material.color.set(col2); this.ghost.visible = true;
  }
  drawBuild(x, bar) { const c = this.cars.get(this.camId), H = this.build.hp; if (!c || !H) return; let i = 0; for (const q of c.map.values()) { const v = H[i++]; if (v === undefined || v > 97) continue; const p = V(q.x, q.y + Y0 + 0.2, q.z).applyMatrix4(c.g.matrixWorld), s = this.at(p.x, p.y, p.z); if (s) bar(s[0], s[1], 30, v / 100, v < 35 ? '#ff5a48' : '#ffc040'); } }
}
