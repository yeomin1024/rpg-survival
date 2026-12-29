// VERSION: v8.0.0 — 2026-12-29 — 정비 때 기지가 작아지던 버그 수정, 발사체 효과, 무기별 사거리 표시, 레벨별 크기·외형, 커서 조준점
import * as THREE from '../vendor/three.module.min.js';
import { mesh, merge, geo, partMat, hotMat, PART_MODEL, MOB_MODEL, DROP_MODEL, OBJ_MODEL, AVATAR, bodyGeo, decoGeo } from './models.js';
import { OBJS, BUNDLE, SAFE, LOUNGE, PART_KEYS, PARTS, MOBS, MOB_KEYS, PICKUPS, RULES, PLAYER_COLORS, LV_COLORS, ST, lookAt, gunRange, wd } from '../shared/data.js';
import { key, whyNot, cellsOf, occOf, SECT } from '../shared/build.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
const O = new THREE.Object3D(), C = new THREE.Color(), Y0 = 1.5, FOG = [120, 316], SPAN = RULES.half * 2, near0 = (v) => v - Math.round(v / SPAN) * SPAN, MAXP = 2400, FW = V(0, 0, 1), AX = V(1, 0, 0), Q1 = new THREE.Quaternion();

export class View {
  constructor(canvas, over, touch) {
    this.touch = touch; this.over = over; this.x2 = over.getContext('2d');
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: !touch, powerPreference: 'high-performance' })); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.s = new THREE.Scene(); this.s.background = new THREE.Color('#e9b98a'); this.s.fog = new THREE.Fog('#e9b98a', ...FOG);
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.4, 480); this.yaw = Math.PI; this.pitch = 0.36; this.zoom = 1; this.ct = 1; this.behind = true; this.follow = false; this.dragT = 0; this.orbit = { yaw: 0.7, pitch: 0.65, d: 11 }; this.look = V(0, 0, 0);
    this.hemi = new THREE.HemisphereLight('#fff2dc', '#8a7ca0', 1.9); this.sun = new THREE.DirectionalLight('#ffe6bd', 2.6); this.sun.castShadow = true; this.sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
    const c = this.sun.shadow.camera; c.left = c.bottom = -32; c.right = c.top = 32; c.far = 90; this.sun.shadow.bias = -0.0012; this.sun.shadow.normalBias = 0.04; this.s.add(this.hemi, this.sun, this.sun.target);
    this.cars = new Map(); this.snaps = []; this.parts = []; this.rings = []; this.nums = []; this.objs = new Map(); this.avs = new Map(); this.shake = 0; this.K = []; this.F = []; this.names = []; this.build = null; this.U = null; this.pickL = []; this.mouse = null; this.fly = new Map(); this.rg = new THREE.Group(); this.s.add(this.rg);
    this.world(); this.lounge(); this.pools(); this.resize();
  }
  resize() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, this.touch ? 1.5 : 2); this.r.setPixelRatio(d); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 72 : 60; this.cam.updateProjectionMatrix(); this.dpr = Math.min(devicePixelRatio || 1, 2); this.over.width = w * this.dpr; this.over.height = h * this.dpr; this.W = w; this.H = h; }
  reset() { this.snaps = []; for (const c of this.cars.values()) this.s.remove(c.g); this.cars.clear(); for (const o of this.objs.values()) this.s.remove(o); this.objs.clear(); for (const a of this.avs.values()) this.s.remove(a.g); this.avs.clear(); this.K = []; this.F = []; this.parts.length = 0; this.fly.clear(); this.nums = []; for (const q of this.rings) this.s.remove(q.m); this.rings = []; this.first = true; this.U = null; this.pickL = []; }

  world() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) { const q = R(); x.fillStyle = q < 0.08 ? '#7d9150' : q < 0.16 ? '#6b8044' : q < 0.17 ? '#9fa868' : '#738a4a'; x.fillRect(i, j, 1, 1); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(100, 100); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const g = (this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), new THREE.MeshLambertMaterial({ map: t }))); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; this.s.add(g);
    // 풀·꽃·돌: 카메라 둘레 200칸 안에서 되풀이해 어디로 가도 끊기지 않는다. 멀면 작아져 사라진다
    const P = 200, m0 = partMat.clone(); this.uC = { value: new THREE.Vector2() }; m0.onBeforeCompile = (s) => { s.uniforms.uC = this.uC; s.vertexShader = `uniform vec2 uC;\n${s.vertexShader}`.replace('#include <project_vertex>', `vec2 o0 = instanceMatrix[3].xz, o1 = mod(o0 - uC + ${P / 2}.0, ${P}.0) - ${P / 2}.0 + uC; transformed *= 1.0 - smoothstep(${P * 0.32}.0, ${P * 0.48}.0, distance(o1, uC));
      vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0); mvPosition.xz += o1 - o0; mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`); };
    this.deco = []; const inst = (L, n, s) => { const m = new THREE.InstancedMesh(mesh(L), m0, n); for (let i = 0; i < n; i++) { O.position.set(R() * P, 0, R() * P); O.rotation.set(0, R() * 6, 0); O.scale.setScalar(s * (0.7 + R() * 0.7)); O.updateMatrix(); m.setMatrixAt(i, O.matrix); } m.frustumCulled = false; this.deco.push(m); this.s.add(m); };
    inst([[0, 0.2, 0, 0.09, 0.44, 0.09, '#5c7d2f'], [0.16, 0.14, 0.06, 0.08, 0.3, 0.08, '#6d9038'], [-0.14, 0.16, 0.05, 0.08, 0.34, 0.08, '#6d9038']], 1200, 1);
    inst([[0, 0.16, 0, 0.06, 0.34, 0.06, '#5c7d2f'], [0, 0.36, 0, 0.24, 0.12, 0.24, '#f2e6d0'], [0, 0.4, 0, 0.1, 0.12, 0.1, '#f0b030']], 340, 1);
    inst([[0, 0.02, 0, 1.2, 0.06, 0.9, '#a49a84'], [0.8, 0.01, 0.5, 0.6, 0.05, 0.6, '#948a76']], 220, 1.4);
  }
  // 안전구역: 필드와 떨어진 별도 공간. 광장, 상점, 정비대 20곳
  lounge() {
    const g = (this.lg = new THREE.Group()), L = [], X = LOUNGE.hx + 1.5, Z = LOUNGE.hz + 1.5, wood = '#8a5a34';
    const nx = (LOUNGE.hx + 1) >> 1, nz = (LOUNGE.hz + 1) >> 1; for (let i = -nx; i <= nx; i++) for (let j = -nz; j <= nz; j++) L.push([i * 2, -0.1, j * 2, 1.96, 0.2, 1.96, (i + j) & 1 ? '#d9c39a' : '#cdb487']);
    for (let i = -nx; i <= nx; i++) for (const z of [-Z, Z]) L.push([i * 2, 1.2, z, 1.96, 2.4, 1, i & 1 ? '#7a8aa8' : '#8a9ab8']); for (let j = -nz; j <= nz; j++) for (const x of [-X, X]) L.push([x, 1.2, j * 2, 1, 2.4, 1.96, j & 1 ? '#7a8aa8' : '#8a9ab8']);
    const [sx, sz] = LOUNGE.shop; L.push([sx, 0.6, sz, 5.4, 1.2, 1.4, wood], [sx, 1.25, sz, 5.8, 0.16, 1.8, '#b8854e'], [sx - 2.6, 2, sz + 1.4, 0.3, 4, 0.3, wood], [sx + 2.6, 2, sz + 1.4, 0.3, 4, 0.3, wood], [sx - 2.6, 2, sz - 0.7, 0.3, 4, 0.3, wood], [sx + 2.6, 2, sz - 0.7, 0.3, 4, 0.3, wood]); for (let i = 0; i < 6; i++) L.push([sx - 2.5 + i, 4.1, sz + 0.3, 0.98, 0.3, 3, i & 1 ? '#f4efe0' : '#d8433a']);
    L.push([sx - 1.6, 1.6, sz, 0.6, 0.6, 0.6, '#d8433a'], [sx, 1.55, sz, 0.5, 0.5, 0.5, '#ffd440'], [sx + 1.6, 1.6, sz, 0.6, 0.6, 0.6, '#5fb0ff']);
    LOUNGE.pads.forEach(([x, z], i) => L.push([x, 0.1, z, 14, 0.2, 15, '#5c6472'], [x, 0.22, z, 13.4, 0.06, 14.4, '#7d879c'], [x, 0.27, z + 6.9, 13.4, 0.06, 0.4, PLAYER_COLORS[i]], [x, 0.27, z - 6.9, 13.4, 0.06, 0.4, PLAYER_COLORS[i]], [x + Math.sign(x) * 7.4, 3, z, 0.4, 6, 0.6, '#ffc040'], [x + Math.sign(x) * 6, 6, z, 3.2, 0.4, 0.6, '#ffc040']));
    for (const [x, z] of [[-9, -20], [9, -20], [-9, 12], [-9, 20], [9, 20]]) L.push([x, 0.5, z, 1.6, 1, 1.6, '#9a6a40'], [x, 2, z, 0.5, 2.4, 0.5, '#6b4a2a'], [x, 3.8, z, 2.6, 1.8, 2.6, '#5fa04a'], [x, 5, z, 1.6, 1, 1.6, '#76b85c']);
    const m = new THREE.Mesh(mesh(L), partMat); m.castShadow = m.receiveShadow = true; g.add(m);
    const npc = this.avatar(2, '#d8433a'); npc.g.position.set(sx, 0, sz + 1.5); npc.g.rotation.y = Math.PI; g.add(npc.g); g.position.x = LOUNGE.cx; g.visible = false; this.s.add(g);
  }
  avatar(hat, c) { const M = AVATAR(hat, c), g = new THREE.Group(), add = (L, x, y) => { const m = new THREE.Mesh(mesh(L), partMat); m.position.set(x, y, 0); m.castShadow = true; g.add(m); return m; }; add(M.torso, 0, 0); return { g, a: [add(M.arm, 0.74, 1.78), add(M.arm, -0.74, 1.78)], l: [add(M.leg, 0.26, 0.86), add(M.leg, -0.26, 0.86)], w: 0, t: 0 }; }
  syncObjs(L) {
    const ids = new Set(); for (const [id, t, x, z, r, own] of L) {
      ids.add(id); { const g = this.objs.get(id); if (g) { g.position.x = x; g.position.z = z; continue; } } const k = OBJS[t], g = new THREE.Group(), m = new THREE.Mesh(mesh(OBJ_MODEL[k]), partMat); m.castShadow = true; g.add(m); g.k = k; g.m = m;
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
    this.unwrap(s);
    if (s.names) this.names = s.names; if (s.K) this.K = s.K; if (s.F) this.F = s.F; if (s.F || s.at - (this.farAt || 0) > 200) { this.farAt = s.at; this.syncFar(); }
    const v = s.p.get(s.cam); this.syncObjs(v[7] ? [] : [...s.O, ...this.K.filter((o) => Math.abs(wd(o[2] - v[1])) >= 58 || Math.abs(wd(o[3] - v[2])) >= 58).map((o) => { const c = o.slice(); c[2] = this.nx(o[2]); c[3] = this.nz(o[3]); return c; })]);
    for (const [id, , L, body] of s.B) this.setCar(id, L, body, lookAt(s.p.get(id)?.[12] || 1));
  }
  // 맵의 양쪽 끝이 이어져 있으므로, 받은 좌표를 모두 '보고 있는 기지에서 가까운 쪽'으로 옮겨 끊김 없이 그린다
  nx(x) { return this.U ? this.U[0] + near0(x - this.U[0]) : x; }
  nz(z) { return this.U ? this.U[1] + near0(z - this.U[1]) : z; }
  unwrap(s) {
    const v = s.p.get(s.cam); if (v[7]) return;
    this.U = this.U ? [this.nx(v[1]), this.nz(v[2])] : [v[1], v[2]]; const X = (o, i) => { o[i] = this.nx(o[i]); o[i + 1] = this.nz(o[i + 1]); };
    for (const p of s.P) if (!p[7]) X(p, 1); for (const o of [s.M, s.D, s.O]) for (const q of o) X(q, 2); if (s.king) X(s.king, 0); if (s.F) for (let i = 0; i < s.F.length; i += 3) X(s.F, i + 1);
    for (const e of s.ev) if (e.x !== undefined && (e.zone === undefined || !e.zone)) { e.x = this.nx(e.x); e.z = this.nz(e.z); if (e.tx !== undefined) { e.tx = this.nx(e.tx); e.tz = this.nz(e.tz); } if (e.pts) for (let i = 0; i < e.pts.length; i += 2) X(e.pts, i); }
  }
  setCar(id, L, body = 0, look = 0) {
    let c = this.cars.get(id); if (!c) { c = { g: new THREE.Group(), vis: new THREE.Group(), tilt: 0, roll: 0, f: 0, spin: 0, sc: 1 }; c.g.add(c.vis); this.s.add(c.g); this.cars.set(id, c); }
    c.vis.clear(); c.tops = new Map(); c.spins = []; c.balls = []; c.bq ??= new THREE.Quaternion(); c.map = new Map(); c.map.body = body; c.by = []; c.low = ''; const color = PLAYER_COLORS[id]; let top = 1;
    const add = (g, x, y, z) => { const m = new THREE.Mesh(g, partMat); m.position.set(x, y + Y0, z); m.castShadow = m.receiveShadow = true; c.vis.add(m); return m; };
    const cl = cellsOf(c.map), h0 = `${body}/${color}/${look}`; this.bodyG ??= {}; add((this.bodyG[h0] ??= bodyGeo(cl, color, look)), 0, 0, 0); c.deco?.dispose(); { const U = new Set(); for (const q of L) if (q[1] >= 0) U.add(`${q[0]},${q[2]}`); c.deco = decoGeo(cl, color, look, (x, z) => U.has(`${x},${z}`)); if (c.deco) add(c.deco, 0, 0, 0); } c.hl = Math.max(...cl.map((q) => Math.abs(q[1]))); if (c.lod) { c.g.remove(c.lod); c.lod.geometry.dispose(); c.lod = null; }
    for (const [x, y, z, ki, lv, evo] of L) {
      const k = PART_KEYS[ki], M = PART_MODEL[k]; const from = c.vis.children.length; top = Math.max(top, y); c.map.set(key(x, y, z), { x, y, z, k, lv, evo });
      if (M.base.length) add(geo(k, 'base', lv, evo), x, y, z);
      if (M.ball) { const m = add(geo(k, 'ball'), x, y - 0.02, z); m.quaternion.copy(c.bq); c.balls.push(m); }
      if (M.top) { const m = add(geo(k, 'top'), x, y, z); m.scale.setScalar(1 + (lv - 1) * 0.07); m.rotation.order = 'YXZ'; c.tops.set(key(x, y, z), { m, a: 0, k }); }
      if (M.spin) { const m = add(geo(k, 'spin'), x, y, z); m.scale.setScalar(1 + (lv - 1) * 0.07); c.spins.push([m, k === 'saw' ? 22 : 2]); }
      c.by.push(c.vis.children.slice(from));
    }
    c.top = top; const pole = add(mesh([[0, 0.9, 0, 0.07, 1.8, 0.07, '#5a3a20'], [0.42, 1.5, 0, 0.8, 0.5, 0.05, color]]), -0.42, top + 0.4, -0.42); c.flag = pole;
  }
  // 먼 기지는 부품을 한 덩어리로 합쳐 그린다(그리기 횟수 절약)
  makeLod(c) { const L = []; for (const m of c.vis.children) L.push(m.geometry.clone().applyMatrix4(O.matrix.compose(m.position, m.quaternion, m.scale))); c.lod = new THREE.Mesh(merge(L), partMat); for (const g of L) g.dispose(); c.g.add(c.lod); }
  syncFar() {
    const n = new Array(MOB_KEYS.length).fill(0), F = this.F; for (let i = 0; i < F.length; i += 3) { const el = F[i] >= 50, t = F[i] % 50, q = this.far[t]; if (n[t] >= q.instanceMatrix.count || (this.U && Math.abs(F[i + 1] - this.U[0]) < 56 && Math.abs(F[i + 2] - this.U[1]) < 56)) continue; O.position.set(F[i + 1], MOBS[MOB_KEYS[t]].fly || 0, F[i + 2]); O.rotation.set(0, (F[i + 1] * 7 + F[i + 2] * 3) % 6.28, 0); O.scale.setScalar(el ? 1.65 : 1); O.updateMatrix(); q.setMatrixAt(n[t], O.matrix); q.setColorAt(n[t]++, C.set(el ? '#ffb0a0' : '#ffffff')); }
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
          if (e.k === 'mg') { const p0 = V(e.x, y, e.z), p1 = V(e.tx, 0.9, e.tz); this.seg(p0, p1, 0.07, e.v ? '#ff9af0' : '#fff2b0', 0.07); this.burst(e.x, y, e.z, 1, 2, '#ffd080', 0.24, 0.12); if (own) sfx('stab'); }
          else if (e.k === 'laser' || e.k === 'rail') { const r = e.k === 'rail', p0 = V(e.x, y, e.z), p1 = V(e.tx, 0.9, e.tz); this.seg(p0, p1, r ? 0.34 : 0.13, e.v ? '#ff9af0' : r ? '#8ae8ff' : '#ff5a7a', r ? 0.28 : 0.12); this.seg(p0, p1, r ? 0.14 : 0.05, '#fff', r ? 0.34 : 0.12); if (r) { this.burst(e.x, y, e.z, 10, 6, ['#8ae8ff', '#fff'], 0.2, 0.4); if (own) sfx('meteor'); } }
          else if (e.k === 'lance') { const p0 = V(e.x, y, e.z); this.seg(p0, V(e.tx, 0.9, e.tz), 0.16, e.v ? '#ff9af0' : '#fff', 0.12); if (own) sfx('slash'); }
          else if (e.k === 'blade') { const a = Math.atan2(e.tx - e.x, e.tz - e.z); for (let i = 0; i < 14; i++) { const b = a + (i / 13 - 0.5) * 2.6, D = e.r * 0.85; this.p(e.x + Math.sin(b) * D, 1, e.z + Math.cos(b) * D, Math.cos(b) * 8, 0, -Math.sin(b) * 8, 0.16 + i * 0.01, 0.34, e.v ? '#ff6a7a' : i % 2 ? '#fff' : '#bcd4f0', { g: 0 }); } if (own) sfx('slash'); }
          else if (e.k === 'fist') { this.burst(e.tx, 1.1, e.tz, 12, 9, ['#fff', '#ffd860'], 0.26, 0.3); if (own) sfx('slam'); }
          else if (e.k === 'drill') { this.burst(e.tx, 1, e.tz, 4, 7, ['#ffe070', '#fff', '#ff9a30'], 0.13, 0.3); if (own && Math.random() < 0.3) sfx('slash'); }
          else if (e.k === 'flame') { const a = Math.atan2(e.tx - e.x, e.tz - e.z); for (let i = 0; i < 5; i++) { const b = a + (Math.random() - 0.5) * 0.8, s = e.r * 2.2; this.p(e.x + Math.sin(a), y - 0.2, e.z + Math.cos(a), Math.sin(b) * s, Math.random() * 1.5, Math.cos(b) * s, 0.42, 0.5 + Math.random() * 0.4, ['#ff6a20', '#ffb030', '#ffe070', '#ff4a50'][i % 4], { g: -2 }); } }
        } break;
        // 발사체: 엔진과 같은 속도로 날아가고, 'pe'(부딪힘)가 오면 그 자리에서 사라진다. 상대가 쏜 탄은 붉은빛
        case 'pj': {
          const c = this.cars.get(e.who), T = c?.tops?.get(e.i); if (T) { T.to = e.a; T.kick = 1; } const y = e.y + 0.6, M = { cannon: [0.6, '#3a3440'], ballista: [0.2, '#c8ffd8', 2.2], shotgun: [0.17, '#ffd890', 0.7], missile: [0.32, '#ff9040', 0.9, '#e8e0d8'], drone: [0.42, '#e8ecf4', 0.5], mortar: [0.8, '#2c3028'], poison: [0.5, '#9ae040'], gravity: [0.6, '#8a4ad8', 0, '#b070ff'] }[e.k], col = e.v ? '#ff9af0' : own ? M[1] : e.k === 'cannon' || e.k === 'mortar' ? '#7a2a30' : '#ff7a6a';
          for (const [id, vx, vz, t] of e.L) { const d = V(vx, 0, vz).normalize(), o = { solid: true, g: id ? 0 : 14, ...(M[2] ? { len: M[2], dir: d } : {}), ...(M[3] ? { trail: M[3] } : {}) }; if (this.parts.length >= MAXP) break; this.p(e.x, y, e.z, vx, id ? (1 - y) / t : 7 * t - y / t, vz, t, M[0], col, o); if (id) this.fly.set(id, this.parts.at(-1)); }
          this.burst(e.x, y, e.z, e.k === 'cannon' || e.k === 'shotgun' ? 5 : 2, 3, '#ffd080', 0.28, 0.25); if (own) sfx({ cannon: 'boom', mortar: 'boom', shotgun: 'slam', ballista: 'fire', drone: 'stab' }[e.k] || 'dash');
        } break;
        case 'pe': { const q = this.fly.get(e.id); if (q) { q.t = 0; this.fly.delete(e.id); } this.burst(e.x, 1, e.z, 3, 5, ['#ffe0a0', '#fff'], 0.16, 0.25); } break;
        case 'evolve': this.ring(e.x, e.z, e.r * 3, '#ffe070', 0.9); this.ring(e.x, e.z, e.r * 2, '#fff', 0.6); for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.28; this.p(e.x + Math.cos(a) * e.r, 0.3, e.z + Math.sin(a) * e.r, 0, 9 + Math.random() * 6, 0, 1.2, 0.35, i % 2 ? '#ffe070' : '#fff', { g: 6 }); } if (own) sfx('meteor'); break;
        case 'bolt': { let a = V(e.x, e.y + 0.8, e.z); for (let i = 0; i < e.pts.length; i += 2) { const b = V(e.pts[i], 0.9, e.pts[i + 1]); let q = a; for (let j = 1; j <= 4; j++) { const n = a.clone().lerp(b, j / 4); if (j < 4) n.add(V((Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 1.1)); this.seg(q, n, 0.12, j % 2 ? '#c8f0ff' : '#fff', 0.14); q = n; } a = b; } if (e.who === me) sfx('frost'); } break;
        case 'boom': this.ring(e.x, e.z, e.r, '#ffc060', 0.35); this.burst(e.x, 0.6, e.z, 14, e.r * 3, ['#ff8a30', '#ffd860', '#6a5a58'], 0.42, 0.5); break;
        case 'quake': this.ring(e.x, e.z, e.r, '#e8c890', 0.4); this.burst(e.x, 0.4, e.z, 14, 8, ['#a89070', '#7c6a50', '#fff'], 0.34, 0.5); sfx('slam'); break;
        case 'warp': this.ring(e.x, e.z, 5, '#8fe8ff', 0.8); if (own) sfx('open'); break;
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
    this.camId = S.cam; const me = S.p.get(S.cam), zone = me[7], hall = zone === SAFE; this.hall = hall; this.lg.visible = hall;
    // 차량
    let cx = 0, cz = 0, cy = 0, my = 0; const hv = 0.5 + 0.5 * Math.sin(now / 90); hotMat.color.setRGB(1, 1 - hv * 0.75, 1 - hv * 0.75); hotMat.emissive.setRGB(hv * 0.9, 0, 0);
    for (const b of B.P) {
      const a = A.p.get(b[0]) || b, c = this.cars.get(b[0]); if (!c) continue; const vis = b[4] && b[7] === zone; c.g.visible = !!vis; if (!vis && b[0] !== S.cam) continue;
      const far = Math.hypot(b[1] - a[1], b[2] - a[2]) > 8, x = far ? b[1] : lerp(a[1], b[1], k), z = far ? b[2] : lerp(a[2], b[2], k), an = a[3] + wrap(b[3] - a[3]) * k, f = b[9], da = wrap(b[3] - a[3]) / Math.max(0.02, B.time - A.time);
      const lw = b[13] || 0, lh = lw ? lw.join() : ''; if (lh !== c.low) { c.low = lh; c.by.forEach((L, i) => { const M = lw && lw.includes(i) ? hotMat : partMat; for (const m of L) m.material = M; }); }
      if (b[0] === S.cam) { my = an; } c.sc = lerp(c.sc, b[15] || 1, Math.min(1, dt * 3)); c.g.scale.setScalar(c.sc); c.H = c.top * c.sc; c.R = (c.hl || 1) * c.sc;
      const foot = b[8] & 32; let av = this.avs.get(b[0]); if (av) av.g.visible = !!(foot && vis);
      if (foot) {                                                // 안전구역: 아바타가 걷고, 기지는 정비대에 선다
        if (!av && this.names[b[0]]) { av = this.avatar(b[0], PLAYER_COLORS[b[0]]); this.s.add(av.g); this.avs.set(b[0], av); }
        const [qx, qz] = LOUNGE.pads[b[0]]; c.g.position.set(LOUNGE.cx + qx, 0.25, qz); c.g.rotation.y = Math.PI; c.vis.rotation.set(0, 0, 0); c.vis.position.y = 0; c.vis.scale.setScalar(1); c.wt = c.wr = 0; c.f = 0; if (c.lod) c.lod.visible = false; c.vis.visible = true; for (const [m, v] of c.spins) m.rotation.y += v * dt * 0.1;
        if (av) { const y = lerp(a[9], b[9], k), v = Math.hypot(x - (av.x ?? x), z - (av.z ?? z)) / Math.max(dt, 0.005); av.x = x; av.z = z; av.w = lerp(av.w, Math.min(1, v / 7), Math.min(1, dt * 10)); av.t += dt * 11; av.g.position.set(x, y, z); av.g.rotation.y = an; const s = y > 0.1 ? 1.1 : Math.sin(av.t) * av.w * 0.9; av.a[0].rotation.x = y > 0.1 ? -2.6 : s; av.a[1].rotation.x = y > 0.1 ? -2.6 : -s; av.l[0].rotation.x = -s; av.l[1].rotation.x = s; }
        if (b[0] === S.cam) { cx = this.build ? LOUNGE.cx + qx : x; cz = this.build ? qz : z; cy = this.build ? c.H : 1; } continue;
      }
      const lod = !this.build && Math.hypot(x - this.cam.position.x, z - this.cam.position.z) > 62; if (lod && !c.lod) this.makeLod(c); c.vis.visible = !lod; if (c.lod) c.lod.visible = lod;
      const vx = (b[1] - a[1]) / Math.max(0.02, B.time - A.time), vz = (b[2] - a[2]) / Math.max(0.02, B.time - A.time), fw = far ? 0 : vx * Math.sin(an) + vz * Math.cos(an), sd = far ? 0 : vx * Math.cos(an) - vz * Math.sin(an);
      c.g.position.set(x, 0, z); c.g.rotation.y = an; c.f = f; c.tilt = lerp(c.tilt, Math.max(-0.16, Math.min(0.16, fw * 0.009)), Math.min(1, dt * 6)); c.roll = lerp(c.roll, Math.max(-0.16, Math.min(0.16, -sd * 0.009)), Math.min(1, dt * 6));   // 가는 쪽으로 기운다
      c.vis.rotation.set(c.tilt, 0, c.roll); c.vis.position.y = Math.abs(Math.sin(now / 55 + b[0])) * 0.03 * Math.min(1, Math.abs(f) / 6);
      // 안전구역으로 이동: 3초 동안 떠올라 돌다가 빛과 함께 작아져 사라진다
      if (b[8] & 128) {
        c.wt = Math.min(RULES.warpT, (c.wt || 0) + dt); const e = c.wt / RULES.warpT, r = 2 + c.R; c.vis.position.y += e * e * 3.2; c.vis.rotation.y = e * e * 11; c.vis.scale.setScalar(e > 0.85 ? Math.max(0.05, (1 - e) / 0.15) : 1);
        for (let i = 0; i < 2; i++) { const w = now / 180 + i * 3.14, q = r * (1.2 - e * 0.5); this.p(x + Math.cos(w) * q, 0.3 + e * 3, z + Math.sin(w) * q, 0, 3 + e * 7, 0, 0.7, 0.28, i ? '#8fe8ff' : '#fff', { g: 0 }); } if ((c.wr = (c.wr || 0) - dt) < 0) { c.wr = 0.5; this.ring(x, z, r * 1.5, '#8fe8ff', 0.6); }
      } else if (c.wt) { c.wt = c.wr = 0; c.vis.scale.setScalar(1); }
      { const v = Math.hypot(fw, sd); if (v > 0.2 && !lod) { Q1.setFromAxisAngle(AX.set(fw / v, 0, -sd / v), (v * dt) / 0.46); c.bq.premultiply(Q1); for (const w of c.balls) w.quaternion.copy(c.bq); } }   // 공 바퀴는 가는 방향으로 구른다
      for (const [m, v] of c.spins) m.rotation.y += v * dt;
      for (const T of c.tops.values()) { if (T.to !== undefined) { T.a += wrap(T.to - an - T.a) * Math.min(1, dt * 16); T.m.rotation.y = T.a; } const w = PARTS[T.k].mel; T.kick = Math.max(0, (T.kick || 0) - dt * (w ? 4 : 7)); T.m.scale.z = T.m.scale.x * (1 + T.kick * (T.k === 'lance' ? 1.1 : T.k === 'fist' ? 1.6 : T.k === 'drill' ? 0.2 : w ? 0.3 : -0.15)); if (T.k === 'blade') T.m.rotation.y = T.a + (T.kick - 0.5) * 2.6 * (T.kick > 0 ? 1 : 0); else if (T.k === 'mace') T.m.rotation.x = -T.kick * 1.2; }
      if (!lod && f > 2 && Math.random() < dt * (4 + f * 2)) { const w = Math.random() * 6.28, r = 1 + c.R; this.p(x + Math.sin(w) * r, 0.2, z + Math.cos(w) * r, Math.sin(w) * 4 - vx * 0.2, 0.8, Math.cos(w) * 4 - vz * 0.2, 0.5, 0.32, '#cbb488', { g: 1 }); }
      if (b[8] & 1) for (let i = 0; i < 2; i++) this.p(x - vx * 0.12, 1, z - vz * 0.12, -vx * 0.4 + Math.random() * 3, 1, -vz * 0.4 + Math.random() * 3, 0.35, 0.6, i ? '#ffb040' : '#ff6a30', { g: 0 });
      if (b[8] & 2 && Math.random() < dt * 30) this.p(x + (Math.random() - 0.5) * 5, 1, z + (Math.random() - 0.5) * 5, 0, 4, 0, 0.8, 0.4, '#e02a3a', { g: 0 });
      if (b[5] < 0.5 && Math.random() < dt * 14) this.p(x, 1.6 + c.H, z, 0, 3, 0, 1, 0.5, b[5] < 0.25 ? '#ff7a30' : '#4a4450', { g: -1 });
      if (b[0] === S.cam) { cx = x; cz = z; cy = c.H; }
    }
    // 카메라
    const Bd = this.build, port = this.W < this.H; let tx = cx, tz = cz, pos;
    if (Bd) { const o = this.orbit, ty = 1.9 + cy * 0.4; this.look.lerp(V(tx, ty, tz), this.first ? 1 : Math.min(1, dt * 10)); const d = o.d * (port ? 1.45 : 1); pos = this.look.clone().add(V(Math.sin(o.yaw) * Math.cos(o.pitch) * d, Math.sin(o.pitch) * d, Math.cos(o.yaw) * Math.cos(o.pitch) * d)); this.look.y = ty; }
    else {
      // 기지 앞과 뒤가 함께 보이게 조금 위에서 본다. 높이는 거리(스크롤)로만 정해지고, 커서는 좌우 회전만 맡는다
      this.zs = this.first ? this.zoom : lerp(this.zs ?? this.zoom, this.zoom, Math.min(1, dt * 10)); this.pitch = 0.46 + 0.25 * Math.log(this.zs);
      if (this.behind) { this.yaw = my + Math.PI; this.behind = false; }
      const ty = hall ? 2.4 : 2.8 + cy * 0.55, d = (hall ? 12 : 13.5 + cy * 0.7 + (this.cars.get(S.cam)?.R || 1) * 2.2) * this.zs * (port ? 1.2 : 1); if (Math.hypot(this.look.x - tx, this.look.z - tz) > 30) this.first = true;
      this.look.lerp(V(tx, ty, tz), this.first ? 1 : Math.min(1, dt * 14)); const o = V(Math.sin(this.yaw) * Math.cos(this.pitch) * d, Math.sin(this.pitch) * d, Math.cos(this.yaw) * Math.cos(this.pitch) * d);
      const free = (x, y, z) => y > 0.5 && (hall ? Math.abs(x - LOUNGE.cx) < LOUNGE.hx - 0.6 && Math.abs(z) < LOUNGE.hz - 0.6 : true);
      let t = 0.12; for (let i = 0.12; i <= 1.001; i += 0.055) { if (!free(this.look.x + o.x * i, this.look.y + o.y * i, this.look.z + o.z * i)) break; t = i; }    // 벽·기둥에 가리면 앞으로 당긴다
      this.ct = this.first || t < this.ct ? t : lerp(this.ct, t, Math.min(1, dt * 5)); pos = this.look.clone().addScaledVector(o, this.ct); pos.y += (1 - this.ct) * d * 0.7;   // 당겨진 만큼 위로 올라가 내려다본다
    }
    this.first = false; this.shake = Math.max(0, this.shake - dt * 1.6); const sh = this.shake * 0.7; pos.x += (Math.random() - 0.5) * sh; pos.y += (Math.random() - 0.5) * sh; this.cam.position.copy(pos); this.cam.lookAt(this.look.x, this.look.y, this.look.z);
    this.cp = { x: cx, z: cz };
    const night = hall ? 0 : zone ? 1 : 0.5 - 0.5 * Math.cos((S.time / 720) * Math.PI * 2); C.set(hall ? '#a8dcf0' : zone ? '#2a2236' : '#e9b98a').lerp(new THREE.Color('#4a2a52'), zone ? 0 : night * 0.85); this.s.background.copy(C); this.s.fog.color.copy(C); this.hemi.intensity = hall ? 2 : zone ? 1.5 : 1.9 - night * 0.6; this.sun.intensity = hall ? 2.4 : zone ? 1.7 : 2.6 - night * 0.7;
    const fx = this.look.x - Math.sin(this.yaw) * 14, fz = this.look.z - Math.cos(this.yaw) * 14; this.sun.position.set(fx + 18, 34, fz - 14); this.sun.target.position.set(fx, 0, fz);
    this.s.fog.near = hall ? 40 : FOG[0]; this.s.fog.far = hall ? 90 : FOG[1]; for (const q of this.far) q.visible = !hall;
    this.ground.position.set(Math.round(cx / 10) * 10, 0, Math.round(cz / 10) * 10); this.ground.visible = !hall; for (const g of this.deco) g.visible = !hall; if (!hall) this.uC.value.set(cx, cz);
    this.pickL.length = 0; for (const b of B.P) if (b[4] && !b[7] && b[0] !== S.cam && !zone) { const c = this.cars.get(b[0]); if (c?.g.visible) this.pickL.push(['car', b[0], c.g.position.x, 1.5 + c.H * 0.5, c.g.position.z, 1.6 + c.R, c.H + 3.2]); }
    // 몬스터
    const n = new Array(MOB_KEYS.length).fill(0), px = cx, pz = cz; this.bars = []; if (this.bites) for (const [i, t] of this.bites) { if (t <= dt) this.bites.delete(i); else this.bites.set(i, t - dt); }
    for (const b of B.M) {
      if (Math.hypot(b[2] - this.cam.position.x, b[3] - this.cam.position.z) < 3 + MOBS[MOB_KEYS[b[1]]].r && this.cam.position.y < 6) continue;   // 카메라 바로 앞을 가리는 몬스터는 숨긴다
      const a = A.m.get(b[0]) || b, q = this.mobs[b[1]], i = n[b[1]]; if (i >= q.instanceMatrix.count) continue; n[b[1]]++;
      const d = MOBS[MOB_KEYS[b[1]]], x = lerp(a[2], b[2], k), z = lerp(a[3], b[3], k), el = b[5] & 1, t = now / 1000 + b[0], up = b[6] > 0 ? Math.sin(Math.PI * (1 - b[6] / 0.6)) * 2.6 : 0, bite = this.bites?.get(b[0]) || 0, hop = b[5] & 4 ? 0 : Math.abs(Math.sin(t * (d.spd * 1.7))) * (d.boss ? 0.2 : 0.28);
      O.position.set(x, (d.fly || 0) + (d.fly ? Math.sin(t * 5) * 0.25 : hop) + up, z); O.rotation.set(b[6] > 0 ? b[6] * 9 : bite * 1.6, Math.atan2(px - x, pz - z), d.fly ? 0 : Math.sin(t * d.spd * 1.7) * 0.09); const s = el ? 1.65 : 1; O.scale.set(s, MOB_KEYS[b[1]] === 'slime' ? s * (0.85 + hop) : s, s); O.updateMatrix(); q.setMatrixAt(i, O.matrix); q.setColorAt(i, C.set(b[5] & 2 ? '#8ac8ff' : el ? '#ffb0a0' : '#ffffff'));
      this.pickL.push(['mob', b[0], x, d.r + (d.fly || 0), z, d.r * (el ? 1.6 : 1) + 0.3, d.r * (el ? 3.4 : 2.4) + (d.fly || 0)]);
      if (el || d.boss) Math.hypot(x - cx, z - cz) < 45 && this.bars.push([x, d.boss ? (d.r > 2.5 ? 8 : 5.4) : 3, z, b[4], d.name, el]);
    }
    this.mobs.forEach((q, i) => { q.count = n[i]; q.instanceMatrix.needsUpdate = true; if (q.instanceColor) q.instanceColor.needsUpdate = true; });
    // 전리품
    const dn = {}; for (const d of S.D) { const t = PICKUPS[d[1]], key2 = t === 'coin' && d[4] ? 'big' : t, q = this.drop[key2], i = dn[key2] || 0; if (i >= q.instanceMatrix.count) continue; dn[key2] = i + 1; O.position.set(d[2], Math.sin(now / 300 + d[0]) * 0.12 + 0.1, d[3]); O.rotation.set(0, now / 700 + d[0], 0); O.scale.setScalar(1); O.updateMatrix(); q.setMatrixAt(i, O.matrix); } for (const h in this.drop) { this.drop[h].count = dn[h] || 0; this.drop[h].instanceMatrix.needsUpdate = true; }
    // 입자
    let m = 0; const P = this.parts;
    for (let i = 0; i < P.length; i++) { const q = P[i]; q.t -= dt; if (q.t <= 0) continue; q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.1 && !q.solid) { q.y = 0.1; q.vy *= -0.4; q.vx *= 0.7; q.vz *= 0.7; } if (q.trail && Math.random() < 0.6) this.p(q.x, q.y, q.z, 0, 0.5, 0, 0.35, 0.3, q.trail, { g: 0 }); P[m++] = q; }
    P.length = m; if (this.fly.size > 400) for (const [i, q] of this.fly) if (q.t <= 0) this.fly.delete(i); for (let i = 0; i < m; i++) { const q = P[i], s = q.solid ? q.s : q.s * Math.min(1, (q.t / q.life) * 1.6); O.position.set(q.x, q.y, q.z); if (q.dir) { O.quaternion.setFromUnitVectors(FW, q.dir); O.scale.set(s, s, q.len); } else { O.rotation.set(q.t * 5, q.t * 7, 0); O.scale.setScalar(s); } O.updateMatrix(); this.pm.setMatrixAt(i, O.matrix); this.pm.setColorAt(i, C.set(q.c)); } this.pm.count = m; this.pm.instanceMatrix.needsUpdate = true; this.pm.instanceColor.needsUpdate = true;
    this.rings = this.rings.filter((q) => { q.t -= dt; const u = 1 - q.t / q.life; q.m.scale.setScalar(q.warn ? q.r : q.r * (0.3 + 0.7 * Math.sqrt(Math.max(0, u)))); q.m.material.opacity = q.warn ? 0.18 + 0.4 * u : 0.8 * (1 - u); if (q.t <= 0) { this.s.remove(q.m); q.m.material.dispose(); return false; } return true; });
    for (const g of this.objs.values()) { if (g.hot) g.hot.material.opacity = 0.75 + Math.sin(now / 200) * 0.2; if (g.k === 'mid' || g.k === 'boss') { g.m.rotation.y = Math.sin(now / 500) * 0.12; g.m.scale.y = 1 + Math.sin(now / 160) * 0.03; } if (g.hot && Math.random() < dt * 6) this.p(g.position.x + (Math.random() - 0.5) * 6, 0.2, g.position.z + (Math.random() - 0.5) * 6, 0, 3, 0, 0.6, 0.3, '#ffb030', { g: 2 }); }
    this.ghostUpdate(); this.ranges(); this.r.render(this.s, this.cam); this.overlay(S, B, zone, now, dt);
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
      const [sx, sz] = LOUNGE.shop, [px, pz] = LOUNGE.pads[S.cam]; for (const [a, b, h, t] of [[sx, sz, 5.2, '상점'], [px, pz, 5, '내 정비대']]) { const p = this.at(LOUNGE.cx + a, h, b); if (p) txt(t, p[0], p[1], 17, '#ffe08a'); } return;
    }
    if (!zone) for (const o of S.O) { const k = OBJS[o[1]]; if (BUNDLE[k]) { if (Math.hypot(o[2] - this.look.x, o[3] - this.look.z) > 52) continue; const p = this.at(o[2], k === 'boss' ? 5.4 : 3.8, o[3]), g = o[8], lv = S.P[S.cam][12], ok = lv >= ST.bLo[g] && lv <= ST.bHi[g], r = BUNDLE[k].rec(ST.bMin[g]); if (p) { txt(`${g + 1}단계 ${BUNDLE[k].name}: ${MOBS[MOB_KEYS[o[6]]].name}`, p[0], p[1], 14, LV_COLORS[g]); txt(ok ? `권장 전투력 ${r}` : `레벨 ${ST.bLo[g]}${ST.bHi[g] > 900 ? '부터' : `~${ST.bHi[g]}만`} 풀 수 있음`, p[0], p[1] + 18, 13, ok && S.P[S.cam][6] >= r ? '#a8f0a0' : '#ff9a88'); } } else if (o[7]) { const p = this.at(o[2], k === 'safe' ? 3 : 2, o[3]); if (p) txt(`${o[7]}초`, p[0], p[1], 13, '#fff'); } }
    for (const q of B.P) { const c = this.cars.get(q[0]); if (!c?.g.visible || !q[4]) continue; const p = this.at(c.g.position.x, c.H + 3.4 + c.sc, c.g.position.z); if (!p) continue; const nr = Math.hypot(q[1] - this.look.x, q[2] - this.look.z) < 110; if (nr) { bar(p[0], p[1], 56, q[5], q[0] === S.cam ? '#6fe070' : '#ff7a60'); if (q[14] >= 0.01) { bar(p[0], p[1] + 8, 56, q[14], '#ffa030'); txt(`파괴 ${Math.round(q[14] * 100)}%`, p[0], p[1] + 21, 12, '#ffc070', 3); } } if (!nr) { txt(this.names[q[0]]?.name || '', p[0], p[1], 12, PLAYER_COLORS[q[0]], 3); continue; } if (q[0] !== S.cam) txt(`${q[8] & 2 ? '[약탈자] ' : ''}${this.names[q[0]]?.name || ''}  Lv.${q[12]}  전투력 ${q[6]}`, p[0], p[1] - 15, 13, q[8] & 2 ? '#ff5a5a' : PLAYER_COLORS[q[0]]); }
    this.marks(S, x, txt);
    // 화면 밖 위협 화살표: 폐허의 왕과 가장 가까운 상대 3명
    const arrow = (tx, tz, c, t) => { const a = tx - this.look.x, b = tz - this.look.z, d = Math.hypot(a, b); if (d < 24) return; const y = this.yaw, r = a * Math.cos(y) - b * Math.sin(y), f = -a * Math.sin(y) - b * Math.cos(y), L = Math.hypot(r, f) || 1, R = Math.min(this.W, this.H) * 0.36, X = this.W / 2 + (r / L) * R, Y2 = this.H / 2 - (f / L) * R; x.save(); x.translate(X, Y2); x.rotate(Math.atan2(r, f)); x.fillStyle = c; x.strokeStyle = '#2a1426'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -11); x.lineTo(9, 7); x.lineTo(-9, 7); x.closePath(); x.stroke(); x.fill(); x.restore(); if (t) txt(t, X, Y2 + 19, 12, c, 3); };
    if (!zone) { if (S.king) arrow(S.king[0], S.king[1], '#d080ff', '폐허의 왕'); const dist = (q) => Math.hypot(q[1] - this.look.x, q[2] - this.look.z); for (const q of S.P.filter((o) => o[0] !== S.cam && o[4] && !o[7]).sort((a, b) => dist(a) - dist(b)).slice(0, 3)) arrow(q[1], q[2], PLAYER_COLORS[q[0]], `${Math.round(Math.hypot(q[1] - this.look.x, q[2] - this.look.z))}칸`); }
  }
  // 커서가 가리키는 땅 위의 점(내 기지 기준). 몬스터나 상대 기지 위에 있으면 그 대상의 자리
  aimAt(px, py) {
    const c = this.cars.get(this.camId); if (!c) return null; const h = this.pick(px, py, 2), o = c.g.position; if (h) return [h[2] - o.x, h[4] - o.z];
    const d = V((px / this.W) * 2 - 1, 1 - (py / this.H) * 2, 0.5).unproject(this.cam).sub(this.cam.position).normalize(), t = d.y < -0.02 ? (1 - this.cam.position.y) / d.y : 90, x = this.cam.position.x + d.x * t - o.x, z = this.cam.position.z + d.z * t - o.z, L = Math.hypot(x, z), k = L > RULES.aimMax ? RULES.aimMax / L : 1; return [x * k, z * k];
  }
  // 정비 화면의 무기별 사거리: 바닥에 부채꼴로 그리고, 장벽에 가린 방향은 비운다. 가리키는 무기는 진하게
  ranges() {
    const B = this.build, c = this.cars.get(this.camId), on = B && B.range !== false && B.st && c; this.rg.visible = !!on; if (!on) { this.rh = ''; return; }
    const G = [...c.map.values()].filter((q) => PARTS[q.k].dmg), sel = B.at?.on && PARTS[B.at.on.k]?.dmg ? key(B.at.on.x, B.at.on.y, B.at.on.z) : '', L = G.map((q) => ({ q, r: gunRange(q.k, B.st, q.evo), hot: sel === key(q.x, q.y, q.z) }));
    if (!sel && B.tool === 'place' && B.sel && PARTS[B.sel.k].dmg && B.at) { const [x, y, z] = this.target(B.at, B.sel.k); if (!whyNot(c.map, B.sel.k, x, y, z)) L.push({ q: { k: B.sel.k, x, y, z }, r: gunRange(B.sel.k, B.st, 0), hot: true }); }
    const any = L.some((e) => e.hot), o = c.g.position, h = L.map((e) => `${e.q.k}${e.q.x},${e.q.y},${e.q.z},${e.r.toFixed(1)}${e.hot ? '*' : ''}`).join('|') + `${c.map.size}/${o.x.toFixed(1)},${o.z.toFixed(1)}/${c.g.rotation.y.toFixed(2)}`; if (h === this.rh) return; this.rh = h;
    for (const m of this.rg.children) { m.geometry.dispose(); m.material.dispose(); } this.rg.clear();
    L.forEach(({ q, r, hot }, i) => {
      const occ = occOf(c.map, q), P = [], E = [], N = 4, p = V(q.x, 0, q.z).applyMatrix4(c.g.matrixWorld), col = hot ? '#fff2a0' : PLAYER_COLORS[i % PLAYER_COLORS.length], y = 0.34 + i * 0.012, pt = (a, R) => [Math.sin(a) * R, 0, Math.cos(a) * R];
      for (let s = 0; s < SECT; s++) { if ((occ >>> s) & 1) continue; for (let j = 0; j < N; j++) { const a = ((s + j / N) / SECT) * Math.PI * 2, b = ((s + (j + 1) / N) / SECT) * Math.PI * 2; P.push(0, 0, 0, ...pt(a, r), ...pt(b, r)); E.push(...pt(a, r), ...pt(b, r)); } if ((occ >>> ((s + SECT - 1) % SECT)) & 1) E.push(0, 0, 0, ...pt((s / SECT) * Math.PI * 2, r)); if ((occ >>> ((s + 1) % SECT)) & 1) E.push(0, 0, 0, ...pt(((s + 1) / SECT) * Math.PI * 2, r)); }
      const add = (C, A) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); const m = new C(g, C === THREE.Mesh ? new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: hot ? 0.34 : any ? 0.03 : 0.08, depthWrite: false, side: THREE.DoubleSide }) : new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: hot || !any ? 0.95 : 0.35 })); m.position.set(p.x, y, p.z); m.rotation.y = c.g.rotation.y; m.frustumCulled = false; this.rg.add(m); };
      if (P.length) { add(THREE.Mesh, P); add(THREE.LineSegments, E); }
    });
  }
  // 화면의 점에서 가장 가까운 공격 대상(몬스터, 상대 기지)
  pick(px, py, pad = 16) {
    let best = null, bv = 1; const f = this.H / 2 / Math.tan((this.cam.fov * Math.PI) / 360);
    for (const q of this.pickL) { const p = this.at(q[2], q[3], q[4]); if (!p) continue; const D = Math.hypot(q[2] - this.cam.position.x, q[3] - this.cam.position.y, q[4] - this.cam.position.z), v = Math.hypot(p[0] - px, p[1] - py) / ((q[5] * f) / D + pad); if (D < RULES.focusR + 20 && v < bv) { bv = v; best = q; } }
    return best;
  }
  marks(S, x, txt) {
    const T = S.my?.tg, box = (q, c, w, t) => { const p = this.at(q[2], q[3], q[4]); if (!p) return; const D = Math.hypot(q[2] - this.cam.position.x, q[3] - this.cam.position.y, q[4] - this.cam.position.z), r = Math.max(15, (q[5] * 1.15 * (this.H / 2 / Math.tan((this.cam.fov * Math.PI) / 360))) / D), k = r * 0.45; for (const [lw, lc] of [[w + 3, '#2a1426'], [w, c]]) { x.lineWidth = lw; x.strokeStyle = lc; x.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.moveTo(p[0] + a * r, p[1] + b * (r - k)); x.lineTo(p[0] + a * r, p[1] + b * r); x.lineTo(p[0] + a * (r - k), p[1] + b * r); } x.stroke(); } if (t) txt(t, p[0], p[1] + r + 13, 13, c); };
    const id = (q) => T && q[0] === (T[0] ? 'car' : 'mob') && q[1] === T[1], h = this.mouse && this.pick(...this.mouse);
    if (h && !id(h)) box(h, '#fff6e0', 2); const t = this.pickL.find(id); if (t) box(t, '#ff4a3a', 4, '집중 공격');
  }
  // 미니맵: 맵이 이어져 있으므로 늘 내가 가운데에 온다
  minimap(cv, S) {
    const x = cv.getContext('2d'), W = cv.width, me = S.P[S.cam], c = me[7] ? [0, 0] : [me[1], me[2]], q = (v) => W / 2 - (near0(v) / SPAN) * W, dot = (a, b, r, k) => { const X = q(a - c[0]), Y = q(b - c[1]); x.fillStyle = '#2a1426'; x.fillRect(X - r - 2, Y - r - 2, r * 2 + 4, r * 2 + 4); x.fillStyle = k; x.fillRect(X - r, Y - r, r * 2, r * 2); };
    x.fillStyle = '#7c9a42'; x.fillRect(0, 0, W, W); const lv = me[12]; for (const [, t, a, b, , , g] of this.K) if (BUNDLE[OBJS[t]]) { const o = OBJS[t] === 'boss', on = lv >= ST.bLo[g] && lv <= ST.bHi[g], r = o ? 3 : 2; if (!on && g) continue; x.fillStyle = !on ? '#6a7a40' : o ? '#8a3ac0' : '#8a4a1a'; x.fillRect(q(a - c[0]) - r, q(b - c[1]) - r, r * 2, r * 2); }
    if (S.king) dot(S.king[0], S.king[1], 8, '#c050ff'); for (const p of S.P) if (p[4] && !p[7]) p[8] & 2 ? dot(p[1], p[2], 9, '#ff2030') : dot(p[1], p[2], p[0] === S.cam ? 8 : 5, PLAYER_COLORS[p[0]]);
  }

  // ── 조립: 화면의 점에서 맞은 부품과 붙일 칸을 찾는다
  rayCell(px, py) {
    const c = this.cars.get(this.camId); if (!c) return null; const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((px / this.W) * 2 - 1, 1 - (py / this.H) * 2), this.cam); c.g.updateMatrixWorld(); const R = ray.ray.clone().applyMatrix4(c.g.matrixWorld.clone().invert());
    let best = null, bd = 1e9; const box = new THREE.Box3(), h = V(0, 0, 0);
    const cells = [...c.map.values()]; for (const [i, j] of cellsOf(c.map)) cells.push({ x: i, y: 0, z: j, k: 'body' });
    for (const q of cells) { box.setFromCenterAndSize(V(q.x, q.y + Y0, q.z), V(1, 1, 1)); if (R.intersectBox(box, h)) { const d = h.distanceTo(R.origin); if (d < bd) { bd = d; const l = [h.x - q.x, h.y - q.y - Y0, h.z - q.z], i = l.map(Math.abs).indexOf(Math.max(...l.map(Math.abs))), n = [0, 0, 0]; n[i] = Math.sign(l[i]); best = { on: q, to: [q.x + n[0], q.y + n[1], q.z + n[2]] }; } } }
    return best;
  }
  // 붙일 칸: 바퀴는 누른 칸 바로 아래 본체 밑면, 나머지는 누른 면
  target(h, k) { return PARTS[k].type === 'lift' ? [h.on.x, -1, h.on.z] : h.to; }
  ghostUpdate() {
    const B = this.build, c = this.cars.get(this.camId); this.ghost.visible = false; if (!B || !c || !B.at) return; const h = B.at; let p, col2;
    if (B.tool === 'remove') { if (h.on.k === 'body') return; p = [h.on.x, h.on.y, h.on.z]; col2 = '#ff5040'; }
    else if (B.sel) { const f = h.on.k === B.sel.k && h.on.lv === B.sel.lv && ['weapon', 'util'].includes(PARTS[B.sel.k].type) && B.sel.lv < RULES.maxLv; p = f ? [h.on.x, h.on.y, h.on.z] : this.target(h, B.sel.k); col2 = f ? '#60c0ff' : whyNot(c.map, B.sel.k, ...p) ? '#ff5040' : '#60ff90'; } else return;
    const v = V(p[0], p[1] + Y0, p[2]).applyMatrix4(c.g.matrixWorld); this.ghost.position.copy(v); this.ghost.rotation.y = c.g.rotation.y; this.ghost.scale.setScalar(c.sc); this.ghost.material.color.set(col2); this.ghost.visible = true;
  }
  drawBuild(x, bar) { const c = this.cars.get(this.camId), H = this.build.hp; if (!c || !H) return; let i = 0; for (const q of c.map.values()) { const v = H[i++]; if (v === undefined || v > 97) continue; const p = V(q.x, q.y + Y0 + 0.2, q.z).applyMatrix4(c.g.matrixWorld), s = this.at(p.x, p.y, p.z); if (s) bar(s[0], s[1], 30, v / 100, v < 35 ? '#ff5a48' : '#ffc040'); } }
}
