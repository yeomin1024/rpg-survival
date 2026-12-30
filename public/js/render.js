// VERSION: v8.5.0 — 2026-12-30 — 효과를 js/fx.js 로 새로 만듦, 사거리 원, 전리품 강조, 레벨별 배 크기
import * as THREE from '../vendor/three.module.min.js';
import { hasSlot, topMat, mesh, merge, bake, simple, geo, partMat, hotMat, PART_MODEL, MOB_MODEL, DROP_MODEL, OBJ_MODEL, AVATAR, bodyGeo } from './models.js';
import { Fx, F } from './fx.js';
import { ARMS } from './arms.js';
import { OBJS, BUNDLE, TIERS, bundleRec, bundleCap, sizeAt, LV_COLORS, BOXES, ITEMS, ITEM_KEYS, SAFE, LOUNGE, PART_KEYS, PARTS, MOBS, MOB_KEYS, PICKUPS, RULES, PLAYER_COLORS, fmtTime, wd } from '../shared/data.js';
import { key, whyNot, cellsOf } from '../shared/build.js';
import { log } from '../shared/log.js';
import { tx } from './text.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
export const Y0 = 1.5;                                                  // 부품 칸 y = 0 의 화면 높이
const O = new THREE.Object3D(), C = new THREE.Color(), SPAN = RULES.half * 2, near0 = (v) => v - Math.round(v / SPAN) * SPAN, MAXP = 1400, FW = V(0, 0, 1), AX = V(1, 0, 0), Q1 = new THREE.Quaternion();

// 화면 품질. pr 해상도 배율 상한, shadow 그림자, fog 안개 시작·끝, obj 먼 꾸러미, mob 먼 몬스터, lod 기지를 한 덩어리로 그리는 거리, parts 입자 수, simple 먼 몬스터를 간단히
export const QUALITY = [
  { name: 'low', pr: 1, shadow: 0, fog: [70, 180], obj: 120, mob: 130, lod: 26, parts: 450, simple: 1 },
  { name: 'mid', pr: 1.5, shadow: 0, fog: [95, 240], obj: 190, mob: 210, lod: 44, parts: 800, simple: 1 },
  { name: 'high', pr: 2, shadow: 1, fog: [120, 316], obj: 330, mob: 330, lod: 62, parts: MAXP, simple: 0 },
];

// 전리품의 빛 색: 부품은 등급 색, 나머지는 종류마다 다르다
export const dropColor = (t, d) => (t === 'part' ? LV_COLORS[(d[6] || 1) - 1] : { coin: '#ffd440', box: '#ffa630', ibox: '#4fc4ff', hbox: '#c070ff', hibox: '#3affc8', heal: '#6aff90', magnet: '#ff6a9a', bomb: '#ff7a3a' }[t] || '#5affd8');
export class View {
  constructor(canvas, over, touch) {
    this.touch = touch; this.Q = QUALITY[this.ql = touch ? 1 : 2]; this.auto = true; this.gy = 0; this.over = over; this.x2 = over.getContext('2d');
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: !touch, powerPreference: 'high-performance' })); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.s = new THREE.Scene(); this.s.background = new THREE.Color('#e9b98a'); this.s.fog = new THREE.Fog('#e9b98a', ...this.Q.fog);
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.4, 480); this.yaw = Math.PI; this.pitch = 0.36; this.zoom = 1; this.ct = 1; this.behind = true; this.follow = false; this.dragT = 0; this.orbit = { yaw: 0.7, pitch: 0.65, d: 11 }; this.look = V(0, 0, 0);
    this.hemi = new THREE.HemisphereLight('#fff2dc', '#8a7ca0', 1.9); this.sun = new THREE.DirectionalLight('#ffe6bd', 2.6); this.sun.castShadow = true; this.sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
    const c = this.sun.shadow.camera; c.left = c.bottom = -32; c.right = c.top = 32; c.far = 90; this.sun.shadow.bias = -0.0012; this.sun.shadow.normalBias = 0.04; this.s.add(this.hemi, this.sun, this.sun.target);
    this.cars = new Map(); this.snaps = []; this.parts = []; this.rings = []; this.nums = []; this.objs = new Map(); this.avs = new Map(); this.shake = 0; this.K = []; this.F = []; this.names = []; this.build = null; this.U = null; this.pickL = []; this.mouse = null;
    this.world(); this.lounge(); this.pools(); this.fx = new Fx(this); this.setLevel(this.ql, 'start');
  }
  // 품질: auto 는 실제 프레임을 재며 오르내리고, 나머지는 고정한다
  setQuality(q) { const i = QUALITY.findIndex((o) => o.name === q); this.auto = i < 0; this.tu = null; this.setLevel(this.auto ? (this.touch ? 1 : 2) : i, q); }
  setLevel(i, why) {
    const Q = (this.Q = QUALITY[i]), from = this.ql; this.ql = i; this.sun.castShadow = !!Q.shadow; this.s.fog.near = Q.fog[0]; this.s.fog.far = Q.fog[1];
    this.far.forEach((q, j) => { const k = MOB_KEYS[j], s = Q.simple ? 1 : 0; q.geometry = this.farG[j][s] ??= mesh(s ? simple(MOB_MODEL[k]) : MOB_MODEL[k]); }); this.resize();
    log.info('RENDER', { event: 'quality', level: Q.name, before: QUALITY[from].name, why, dpr: this.r.getPixelRatio() });
  }
  // 자동 품질: 2초 평균 프레임이 42 미만이면 한 단계 낮춘다. 낮춰도 나아지지 않으면(절전 모드의 30프레임 제한 등) 되돌리고 고정한다
  tune(now) {
    const d = now - (this.pt || now); this.pt = now; if (!this.auto || d <= 0 || d > 400 || document.hidden) { if (d > 400) this.tu = null; return; }
    const T = (this.tu ||= { n: 0, t: 0, wait: 1500 }); if (T.wait > 0) { T.wait -= d; return; } T.n++; T.t += d; if (T.t < 2000) return;
    const fps = (T.n * 1000) / T.t; T.n = T.t = 0; this.fps = fps;
    if (T.was) { const ok = fps > T.was * 1.08; if (!ok) { this.auto = false; this.setLevel(this.ql + 1, `no_gain ${fps.toFixed(0)}fps`); return; } T.was = 0; T.down = now; }
    if (fps < 42 && this.ql > 0) { T.was = fps; T.wait = 800; this.setLevel(this.ql - 1, `${fps.toFixed(0)}fps`); }
  }
  resize() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, this.Q.pr); this.r.setPixelRatio(d); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 72 : 60; this.cam.updateProjectionMatrix(); this.dpr = Math.min(devicePixelRatio || 1, this.touch ? 1.5 : 2); this.over.width = w * this.dpr; this.over.height = h * this.dpr; this.W = w; this.H = h; }
  reset() { this.snaps = []; for (const c of this.cars.values()) this.s.remove(c.g); this.cars.clear(); for (const o of this.objs.values()) this.s.remove(o); this.objs.clear(); for (const a of this.avs.values()) this.s.remove(a.g); this.avs.clear(); this.K = []; this.F = []; this.parts.length = 0; this.fx.clear(); this.nums = []; for (const q of this.rings) this.s.remove(q.m); this.rings = []; this.first = true; this.U = null; this.pickL = []; }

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
    LOUNGE.pads.forEach(([x, z], i) => L.push([x, 0.1, z, 7, 0.2, 8, '#5c6472'], [x, 0.22, z, 6.4, 0.06, 7.4, '#7d879c'], [x, 0.27, z + 3.4, 6.4, 0.06, 0.4, PLAYER_COLORS[i]], [x, 0.27, z - 3.4, 6.4, 0.06, 0.4, PLAYER_COLORS[i]], [x + Math.sign(x) * 3.8, 2, z, 0.4, 4, 0.6, '#ffc040'], [x + Math.sign(x) * 2.6, 4, z, 2.8, 0.4, 0.6, '#ffc040']));
    for (const [x, z] of [[-9, -20], [9, -20], [-9, 12], [-9, 20], [9, 20]]) L.push([x, 0.5, z, 1.6, 1, 1.6, '#9a6a40'], [x, 2, z, 0.5, 2.4, 0.5, '#6b4a2a'], [x, 3.8, z, 2.6, 1.8, 2.6, '#5fa04a'], [x, 5, z, 1.6, 1, 1.6, '#76b85c']);
    const m = new THREE.Mesh(mesh(L), partMat); m.castShadow = m.receiveShadow = true; g.add(m);
    const npc = this.avatar('archer', '#d8433a'); npc.g.position.set(sx, 0, sz + 1.5); npc.g.rotation.y = Math.PI; g.add(npc.g); g.position.x = LOUNGE.cx; g.visible = false; this.s.add(g);
  }
  avatar(cls, c) { const M = AVATAR(cls, c), g = new THREE.Group(), add = (L, x, y) => { const m = new THREE.Mesh(mesh(L), partMat); m.position.set(x, y, 0); m.castShadow = true; g.add(m); return m; }; add(M.torso, 0, 0); return { g, a: [add(M.arm, 0.74, 1.78), add(M.arm, -0.74, 1.78)], l: [add(M.leg, 0.26, 0.86), add(M.leg, -0.26, 0.86)], w: 0, t: 0 }; }
  syncObjs(L) {
    const ids = new Set(); for (const [id, t, x, z, r, own] of L) {
      ids.add(id); { const g = this.objs.get(id); if (g) { g.position.x = x; g.position.z = z; continue; } } const k = OBJS[t], g = new THREE.Group(), m = new THREE.Mesh(((this.objG ??= {})[k] ??= mesh(OBJ_MODEL[k])), partMat); m.castShadow = true; g.add(m); g.k = k; g.m = m;
      const disc = (c, o, s, y = 0.07) => { const d = new THREE.Mesh(this.discG, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); d.scale.setScalar(s); d.position.y = y + this.gy; g.add(d); return d; };
      if (k === 'lava') { disc('#5a2018', 0.9, r + 0.5, 0.05); g.hot = disc('#ff5a18', 0.95, r, 0.08); disc('#ffb030', 0.7, r * 0.55, 0.1); } else if (k === 'mine') disc(own >= 0 ? PLAYER_COLORS[own] : '#ff4030', 0.3, 1.6); else if (k === 'tower') disc('#8ae4ff', 0.12, r); else if (k === 'mid' || k === 'boss') disc(k === 'boss' ? '#c040ff' : '#5fb0ff', 0.3, k === 'boss' ? 3.6 : 2.4);
      if (k === 'safe') { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12, 0, 6.3, 0, 1.57), new THREE.MeshBasicMaterial({ color: '#6fffb0', transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })); g.add(b); disc('#6fffb0', 0.25, r); }
      g.position.set(x, 0, z); this.s.add(g); this.objs.set(id, g);
    }
    for (const [id, g] of this.objs) if (!ids.has(id)) { this.s.remove(g); for (const m of g.children) if (m.material !== partMat) m.material.dispose(); this.objs.delete(id); }
  }
  pools() {
    const inst = (g, n, m = partMat, sh = true) => { const q = new THREE.InstancedMesh(g, m, n); q.count = 0; q.castShadow = sh; q.frustumCulled = false; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.s.add(q); return q; };
    this.mobs = MOB_KEYS.map((k) => { const q = inst(mesh(MOB_MODEL[k]), MOBS[k].boss ? 16 : 420); q.setColorAt(0, C.set('#fff')); return q; });
    this.farG = MOB_KEYS.map(() => []); this.far = MOB_KEYS.map((k) => { const q = inst(this.discG0 ??= new THREE.BufferGeometry(), MOBS[k].boss ? 16 : 900, partMat, false); q.setColorAt(0, C.set('#fff')); return q; });   // 먼 몬스터: 그림자 없음, 초당 2번 갱신
    this.drop = Object.fromEntries(Object.keys(DROP_MODEL).map((k) => [k, inst(mesh(DROP_MODEL[k]), k === 'coin' ? 400 : 120, partMat, k !== 'coin')]));
    this.pm = inst(new THREE.BoxGeometry(1, 1, 1), MAXP, new THREE.MeshBasicMaterial({ toneMapped: false }), false); this.pm.setColorAt(0, C.set('#fff'));
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(1.03, 1.03, 1.03), new THREE.MeshBasicMaterial({ color: '#60ff90', transparent: true, opacity: 0.45, depthWrite: false })); this.ghost.visible = false; this.s.add(this.ghost);
    this.ringG = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2); this.discG = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
  }

  // ── 받은 상태
  onSnap(s) {
    s.at = performance.now(); s.m = new Map(s.M.map((m) => [m[0], m])); s.p = new Map(s.P.map((p) => [p[0], p])); this.snaps.push(s); if (this.snaps.length > 6) this.snaps.shift();
    this.unwrap(s); for (const [id, c] of this.cars) if (!s.p.has(id)) this.dropCar(id, c);   // 테스트 설정에서 뺀 상대
    if (s.names) this.names = s.names; if (s.K) this.K = s.K; if (s.F) this.F = s.F; if (s.F || s.at - (this.farAt || 0) > 200) { this.farAt = s.at; this.syncFar(); }
    const v = s.p.get(s.cam); this.syncObjs(v[7] ? [] : [...s.O, ...this.K.filter((o) => { const a = Math.abs(wd(o[2] - v[1])), b = Math.abs(wd(o[3] - v[2])), m = Math.max(a, b); return m >= 58 && m < (BUNDLE[OBJS[o[1]]] ? this.Q.obj : Math.min(130, this.Q.obj)); }).map((o) => { const c = o.slice(); c[2] = this.nx(o[2]); c[3] = this.nz(o[3]); return c; })]);
    if (s.names) this.ship = !!s.ship; for (const [id, , L, body] of s.B) this.setCar(id, L, body, s.p.get(id)?.[12] || 1);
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
  dropCar(id, c) { this.s.remove(c.g); c.stat?.geometry.dispose(); c.lod?.geometry.dispose(); this.cars.delete(id); const a = this.avs.get(id); if (a) { this.s.remove(a.g); this.avs.delete(id); } }
  // 바다판이 바꾸는 지점: 선체 모양, 깃발, 물결에 뜨는 높이(기울기), 물보라
  hull(cells, color) { return ((this.bodyG ??= {})[`${cells.length}/${color}`] ??= bodyGeo(cells, color)); }
  flag(color) { return [[0, 0.9, 0, 0.07, 1.8, 0.07, '#5a3a20'], [0.42, 1.5, 0, 0.8, 0.5, 0.05, color]]; }
  floatAt() { return 0; }
  waveGLSL() { return '0.0'; }
  sway() { return null; }
  wake(c, x, z, vx, vz, f, dt) { if (f > 2 && Math.random() < dt * (4 + f * 2)) { const w = Math.random() * 6.28, r = 1 + (c.hl || 1); this.p(x + Math.sin(w) * r, 0.2, z + Math.cos(w) * r, Math.sin(w) * 4 - vx * 0.2, 0.8, Math.cos(w) * 4 - vz * 0.2, 0.5, 0.32, '#cbb488', { g: 1 }); } }
  spot(c, k, x, y, z) { return [x, y, z]; }                              // 부품이 보이는 자리(바다판: 부력통은 뱃전, 충각은 뱃머리)
  trim() {}                                                             // 기지를 새로 만든 뒤 덧붙이는 장식(바다판: 돛)
  bob() { return 0; }                                                   // 맵 요소가 물결에 뜨는 높이
  setCar(id, L, body = 0, lv = 1) {
    let c = this.cars.get(id); if (!c) { c = { g: new THREE.Group(), vis: new THREE.Group(), tilt: 0, roll: 0, f: 0, spin: 0 }; c.g.add(c.vis); this.s.add(c.g); this.cars.set(id, c); }
    c.vis.clear(); c.tops = new Map(); c.spins = []; c.balls = []; c.bq ??= new THREE.Quaternion(); c.map = new Map(); c.map.body = body; c.map.ship = this.ship; c.lv = lv; c.sz = this.ship ? sizeAt(lv - 1) : 1; c.by = []; c.low = ''; const color = PLAYER_COLORS[id]; let top = 1;
    const add = (g, x, y, z, M = partMat) => { const m = new THREE.Mesh(g, M); m.mat0 = M; m.position.set(x, y + Y0, z); m.castShadow = m.receiveShadow = true; c.vis.add(m); return m; };
    const cl = cellsOf(c.map); c.stat?.geometry.dispose(); const fix = [[this.hull(cl, color, lv), 0, Y0, 0]]; c.base = []; c.hots = []; c.hl = Math.max(...cl.map((q) => Math.abs(q[1]))); this.fit?.(c, cl, color, lv); if (c.lod) { c.g.remove(c.lod); c.lod.geometry.dispose(); c.lod = null; }
    for (const [px, py, pz, ki, lv, evo] of L) {
      const k = PART_KEYS[ki], M = PART_MODEL[k], [x, y, z] = this.spot(c, k, px, py, pz); const from = c.vis.children.length; top = Math.max(top, py); c.map.set(key(px, py, pz), { x: px, y: py, z: pz, k, lv, evo, at: [x, y, z] });
      const b0 = hasSlot(k, 'base') ? [geo(k, 'base', lv, evo), x, y + Y0, z] : null; c.base.push(b0); if (b0) fix.push(b0);
      if (M.ball) { const m = add(geo(k, 'ball'), x, y - 0.02, z); m.quaternion.copy(c.bq); c.balls.push(m); }
      if (hasSlot(k, 'top')) { const m = add(geo(k, 'top'), x, y, z, topMat(k)); m.at0 = [x, y + Y0, z]; m.scale.setScalar(1 + (lv - 1) * 0.07); m.rotation.order = 'YXZ'; c.tops.set(key(px, py, pz), { m, a: 0, k }); }
      if (hasSlot(k, 'spin')) { const m = add(geo(k, 'spin'), x, y, z, topMat(k)); m.scale.setScalar(1 + (lv - 1) * 0.07); c.spins.push([m, k === 'saw' ? 22 : 2]); }
      c.by.push(c.vis.children.slice(from));
    }
    c.top = top; fix.push([((this.flagG ??= {})[color] ??= mesh(this.flag(color))), -0.42, top + 0.4 + Y0, -0.42]);
    c.stat = new THREE.Mesh(bake(fix), partMat); c.stat.castShadow = c.stat.receiveShadow = true; c.vis.add(c.stat);   // 고정된 부분은 한 덩어리
    this.trim(c);
  }
  // 먼 기지는 부품을 한 덩어리로 합쳐 그린다(그리기 횟수 절약)
  makeLod(c) { const L = []; for (const m of c.vis.children) L.push(m.geometry.clone().applyMatrix4(O.matrix.compose(m.position, m.quaternion, m.scale))); c.lod = new THREE.Mesh(merge(L), partMat); for (const g of L) g.dispose(); c.g.add(c.lod); }
  syncFar() {
    const n = new Array(MOB_KEYS.length).fill(0), F = this.F; for (let i = 0; i < F.length; i += 3) { const el = F[i] >= 50, t = F[i] % 50, q = this.far[t], R = this.Q.mob; if (this.U && (Math.abs(F[i + 1] - this.U[0]) > R || Math.abs(F[i + 2] - this.U[1]) > R)) continue; if (n[t] >= q.instanceMatrix.count || (this.U && Math.abs(F[i + 1] - this.U[0]) < 56 && Math.abs(F[i + 2] - this.U[1]) < 56)) continue; O.position.set(F[i + 1], MOBS[MOB_KEYS[t]].fly || 0, F[i + 2]); O.rotation.set(0, (F[i + 1] * 7 + F[i + 2] * 3) % 6.28, 0); O.scale.setScalar(el ? 1.65 : 1); O.updateMatrix(); q.setMatrixAt(n[t], O.matrix); q.setColorAt(n[t]++, C.set(el ? '#ffb0a0' : '#ffffff')); }
    this.far.forEach((q, i) => this.up(q, n[i]));
  }
  // 쓰는 만큼만 그래픽 메모리로 보낸다
  up(q, n) { q.count = n; q.visible = n > 0; if (!n) return; for (const [a, s] of [[q.instanceMatrix, 16], [q.instanceColor, 3]]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * s); a.needsUpdate = true; } }

  // ── 효과
  p(x, y, z, vx, vy, vz, life, size, color, o = {}) { if (this.parts.length < this.Q.parts) this.parts.push({ x, y, z, vx, vy, vz, t: life, life, s: size, c: color, g: 14, ...o }); }
  burst(x, y, z, n, sp, color, size = 0.25, life = 0.6) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, u = Math.random() * sp; this.p(x, y, z, Math.cos(a) * u, Math.random() * sp * 0.9 + 1, Math.sin(a) * u, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random()), Array.isArray(color) ? color[i % color.length] : color); } }
  ring(x, z, r, color, life = 0.45, fill = false, o = {}) { if (this.rings.length > 70) return; const m = new THREE.Mesh(fill ? this.discG : this.ringG, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, opacity: 0.7 })); m.position.set(x, 0.14 + this.gy + Math.random() * 0.05, z); this.s.add(m); this.rings.push({ m, r, t: life, life, fill, ...o }); }
  bolt(x0, y0, z0, x1, y1, z1, sp, w, len, color) { const d = V(x1 - x0, y1 - y0, z1 - z0), L = d.length() || 1; d.divideScalar(L); this.p(x0, y0, z0, d.x * sp, d.y * sp, d.z * sp, L / sp, w, color, { g: 0, len, dir: d, solid: true }); }
  seg(a, b, w, color, life) { const d = b.clone().sub(a), L = d.length() || 1; this.p((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 0, 0, 0, life, w, color, { g: 0, len: L, dir: d.divideScalar(L), solid: true }); }
  // 포구가 지금 화면에서 있는 자리와 겨눈 방향 [자리, 방향, 배율]
  muzzle(e) {
    const c = this.cars.get(e.who), T = c?.tops?.get(e.i), dx = e.tx - e.x, dz = e.tz - e.z, L = Math.hypot(dx, dz) || 1, d = [dx / L, dz / L]; if (T) { T.to = Math.atan2(dx, dz); T.kick = 1; }
    const q = !T && c?.map.get(e.i), tip = ARMS[T?.k || q?.k]?.tip || [0, 0.2, 0.6], sz = c?.sz || 1, s = (T?.m.scale.x || 1) * sz, o = T ? V(0, 0, 0).applyMatrix4(T.m.matrixWorld) : q ? V(q.at[0], q.at[1] + Y0, q.at[2]).applyMatrix4(c.vis.matrixWorld) : V(e.x, (e.y ?? 0.4) + 1.1, e.z);
    return [[o.x + d[0] * tip[2] * s, o.y + tip[1] * s, o.z + d[1] * tip[2] * s], d, sz];
  }
  // 돌진: 고물에서 뿜는 물보라(육지는 불꽃)와 옆을 스치는 바람 줄기
  jet(c, x, z, vx, vz, dt) {
    const f = this.fx, v = Math.hypot(vx, vz); if (v < 2) return; const ux = vx / v, uz = vz / v, sea = f.sea, L = (sea && c.L ? c.L.hl * 0.95 : (c.hl || 1) + 0.6) * c.sz, W = (sea && c.L ? c.L.B : (c.hl || 1) + 0.5) * c.sz, y = this.floatAt(x, z) + this.gy; c.jt = (c.jt || 0) + dt * 42 * [0.5, 0.75, 1][this.ql];
    for (; c.jt > 1; c.jt--) {
      const s = (Math.random() - 0.5) * W * 1.3, bx = x - ux * L - uz * s, bz = z - uz * L + ux * s;
      f.add({ x: bx, y: y + 0.2, z: bz, vx: -ux * 5 + (Math.random() - 0.5) * 4, vy: sea ? 3 + Math.random() * 3 : 1, vz: -uz * 5 + (Math.random() - 0.5) * 4, g: sea ? 9 : 0, drag: 1.5, s: [0.7 * c.sz, 2 * c.sz], c: sea ? ['#ffffff', '#dff6fb', '#9fd8e4'] : ['#fff0c0', '#ff9a30', '#7a4a3a'], life: 0.6, a: 0.75, add: sea ? 0.15 : 0.7, er: 0.8, vr: 1 });
      if (Math.random() < 0.45) { const w = (Math.random() < 0.5 ? 1 : -1) * W * (1.1 + Math.random() * 0.8); f.add({ x: x + ux * L * Math.random() - uz * w, y: y + 0.6 + Math.random() * 3 * c.sz, z: z + uz * L * Math.random() + ux * w, vx: ux * 0.5, vy: 0, vz: uz * 0.5, s: [0.12, 0.05], len: 3.4 * c.sz, c: ['#ffffff'], life: 0.24, a: 0.6, add: 1, f: F.beam }); }
    }
  }
  // 배마다 가장 멀리 닿는 무기의 사거리를 점선 하나로 보여 준다
  reach(B, S, zone, now) {
    const L = []; if (!zone && !this.build) for (const b of B.P) { const c = this.cars.get(b[0]); if (!b[4] || b[7] || !b[15] || !c?.g.visible) continue; const p = c.g.position, d = Math.hypot(p.x - this.look.x, p.z - this.look.z), me = b[0] === S.cam; if (d < 75) L.push([p.x, p.z, b[15], me ? '#ffffff' : PLAYER_COLORS[b[0]], me ? 0.7 : 0.6 * Math.min(1, (75 - d) / 20), me ? -1 : d]); }
    this.fx.setReach(L.sort((a, b) => a[5] - b[5]), now / 1000);
  }
  // 가까운 전리품의 이름
  dropNames(S, txt) {
    const L = []; for (const d of S.D) { const t = PICKUPS[d[1]]; if (t === 'coin') continue; const r = Math.hypot(d[2] - this.look.x, d[3] - this.look.z); if (r < 30) L.push([r, t, d]); } L.sort((a, b) => a[0] - b[0]);
    for (const [, t, d] of L.slice(0, this.touch ? 5 : 8)) { const p = this.at(d[2], 2.7, d[3]); if (!p) continue; const n = t === 'part' ? `${PARTS[PART_KEYS[d[4]]]?.name || '부품'}${d[6] > 1 ? ` ${d[6]}등급` : ''}` : t === 'item' ? ITEMS[ITEM_KEYS[d[4]]]?.name || '아이템' : BOXES[t]?.name || { heal: '수리 상자', magnet: '자석', bomb: '폭탄' }[t] || '아이템'; txt(tx(n), p[0], p[1], 13, dropColor(t, d), 3); }
  }
  events(L, sfx) {
    const me = this.camId, f = this.fx, W = (x, z) => this.floatAt(x, z) + this.gy;
    for (const e of L) {
      const own = e.who === me;
      switch (e.e) {
        case 'hit': if (this.nums.length < 70) this.nums.push({ x: e.x + Math.random() - 0.5, y: e.h + 0.6, z: e.z, v: e.v, t: 0.7, c: e.c ? '#ffd23a' : '#fff', s: e.c ? 21 : 14, dim: e.by !== me }); if (Math.random() < 0.45) { f.glow(e.x, 1, e.z, e.c ? 2.4 : 1.4, e.c ? '#ffd23a' : '#fff0c8', 0.1, 0.8); f.sparks(e.x, 1, e.z, e.c ? 5 : 2, 6, '#ffe0a0', { life: 0.25, len: 0.5 }); } if (e.by === me) sfx('hit'); break;
        case 'hurt': f.sparks(e.x, e.y + 1, e.z, 4, 6, '#ffb060', { life: 0.35, len: 0.6 }); f.smoke(e.x, e.y + 1, e.z, 1, 0.8, ['#c8a888', '#6a5a54'], { life: 0.5 }); if (e.who === me) { this.nums.push({ x: e.x, y: e.y + 2, z: e.z, v: e.v, t: 0.8, c: '#ff6a5a', s: 16 }); this.shake = Math.max(this.shake, 0.12); sfx('hurt'); } break;
        case 'shot': {
          const [P, d, sz] = this.muzzle(e), k = e.k, D = Math.max(1, Math.hypot(e.tx - P[0], e.tz - P[2])), Y = W(e.tx, e.tz) + 0.6, to = [e.tx, Y, e.tz], hot = e.v ? '#ff8ae8' : null, a = Math.atan2(d[0], d[1]);
          if (k === 'mg') { f.shot(P, to, D / 78, { c: hot || '#ffe08a', tr: 'tracer', s: 0.85 * sz, end: (q) => { if (Math.random() < 0.5) f.sparks(q.x, q.y, q.z, 2, 4, '#ffd890', { life: 0.2, len: 0.35 }); } }); f.glow(...P, 1.3 * sz, hot || '#ffc060', 0.05); if (Math.random() < 0.5) f.add({ x: P[0], y: P[1], z: P[2], s: [0.9 * sz, 1.2 * sz], c: ['#fff0c0'], life: 0.05, add: 1, f: F.star }); if (Math.random() < 0.2) f.smoke(...P, 1, 0.6, ['#d8d4cc', '#a8a4a0'], { life: 0.45, a: 0.3 }); if (own) sfx('stab'); }
          else if (k === 'ballista') { f.shot(P, to, D / 55, { kind: 'spear', tr: 'spear', c: hot || '#c8fff0', s: 1.05 * sz }); f.glow(...P, 1.6 * sz, hot || '#c8fff0', 0.09, 0.7); f.smoke(...P, 2, 0.7 * sz, ['#f0ece4', '#c8c4bc'], { life: 0.4, a: 0.35, vx: d[0] * 3, vz: d[1] * 3 }); if (own) sfx('fire'); }
          else if (k === 'cannon' || k === 'mortar') { const m = k === 'mortar'; f.muzzle(P, d, (m ? 1.35 : 1.1) * sz, hot || '#ffb040'); f.shot(P, to, e.t, { kind: 'ball', tr: 'shell', arc: 1, c: hot || '#ff9a40', s: (m ? 0.95 : 0.7) * (e.v ? 1.3 : 1) * sz }); if (own) { this.shake = Math.max(this.shake, m ? 0.16 : 0.09); sfx('boom'); } }
          else if (k === 'missile') { f.muzzle(P, [-d[0], -d[1]], 0.5 * sz, '#ffb060', { clean: 1 }); f.shot([P[0] + (Math.random() - 0.5) * 0.7 * sz, P[1], P[2] + (Math.random() - 0.5) * 0.7 * sz], to, e.t, { kind: 'rocket', tr: 'rocket', arc: 1, c: hot || '#ffa040', s: 0.8 * sz }); if (own) sfx('dash'); }
          else if (k === 'shotgun') { f.muzzle(P, d, 1.35 * sz, hot || '#ffb850'); for (let i = 0; i < 9; i++) { const b = a + (i / 8 - 0.5) * 0.95, r = e.r * (0.75 + Math.random() * 0.25); f.shot(P, [P[0] + Math.sin(b) * r, Y, P[2] + Math.cos(b) * r], r / 52, { tr: 'tracer', c: hot || '#ffd070', s: 0.6 * sz, end: (q) => f.sparks(q.x, q.y, q.z, 1, 3, '#ffd890', { life: 0.2, len: 0.3 }) }); } if (own) { this.shake = Math.max(this.shake, 0.1); sfx('slam'); } }
          else if (k === 'laser') { const c = hot || (f.sea ? '#ffd860' : '#ff4a70'); f.beam(P, to, 0.13 * sz, c, 0.13); f.glow(...P, 1.7 * sz, c, 0.12); f.glow(...to, 1.5, c, 0.12); if (Math.random() < 0.4) f.sparks(...to, 2, 5, c, { life: 0.25, len: 0.4 }); }
          else if (k === 'rail') { const c = hot || '#5fd0ff'; f.beam(P, to, 0.34 * sz, c, 0.42); f.beam(P, to, 0.12 * sz, '#ffffff', 0.55, null); f.glow(...P, 4.4 * sz, c, 0.22); f.glow(...to, 3, c, 0.3); f.add({ x: P[0], y: P[1], z: P[2], s: [2.6 * sz, 3.6 * sz], c: ['#ffffff', c], life: 0.12, add: 1, f: F.star }); f.sparks(...P, 9, 9, c, { life: 0.4 }); const n = Math.min(14, D / 2) | 0; for (let i = 1; i < n; i++) { const u = i / n, w = i * 1.9; f.add({ x: P[0] + d[0] * D * u + d[1] * Math.cos(w) * 0.4, y: P[1] + (Y - P[1]) * u + Math.sin(w) * 0.4, z: P[2] + d[1] * D * u - d[0] * Math.cos(w) * 0.4, vx: d[1] * Math.cos(w) * 1.4, vy: Math.sin(w) * 1.4, vz: -d[0] * Math.cos(w) * 1.4, s: [0.55, 0.1], c: ['#ffffff', c], life: 0.5, add: 1, f: F.glow }); } if (own) { this.shake = Math.max(this.shake, 0.22); sfx('meteor'); } }
          else if (k === 'poison' || k === 'gravity') { const p = k === 'poison', c = p ? '#9af040' : '#a060ff'; f.glow(...P, 2 * sz, c, 0.14); f.smoke(...P, 2, 0.8 * sz, [c, p ? '#4a8a20' : '#4a2a8a'], { life: 0.4, a: 0.5, vx: d[0] * 3, vz: d[1] * 3 }); f.shot(P, to, e.t, { tr: 'orb', arc: 1, c, s: (p ? 0.8 : 1.15) * sz, dim: p }); if (own) sfx('dash'); }
          else if (k === 'drone') { f.shot(P, [e.tx, Y + 0.3, e.tz], Math.max(0.12, e.t), f.sea ? { kind: 'gull', tr: 'gull', c: '#ffffff', s: 0.95 * sz } : { kind: 'ball', tr: 'tracer', c: '#8ae0ff', s: 0.4 * sz }); if (own && Math.random() < 0.4) sfx('stab'); }
          else if (k === 'lance') { const c = hot || '#dff6ff'; f.beam(P, to, 0.1 * sz, c, 0.16); f.add({ x: P[0] + d[0] * D * 0.5, y: P[1], z: P[2] + d[1] * D * 0.5, vx: d[0] * 14, vy: 0, vz: d[1] * 14, s: [1.1 * sz, 0.4], len: D * 0.9, c: ['#ffffff', c], life: 0.16, add: 1, f: F.streak }); f.sparks(...to, 5, 7, c, { life: 0.3 }); if (own) sfx('slash'); }
          else if (k === 'blade') { f.slash(P[0] - d[0] * 1.6 * sz, P[1], P[2] - d[1] * 1.6 * sz, a, e.r + 1.4 * sz, 1.35, e.v ? '#ff4a60' : '#7fc8ff', 0.28, { in: 0.62 }); f.sparks(e.tx, Y + 0.4, e.tz, 5, 7, e.v ? '#ff7a80' : '#dff4ff', { life: 0.3 }); if (own) sfx('slash'); }
          else if (k === 'fist') { const [x, y, z] = to; f.glow(x, y + 0.5, z, 4, '#ffd060', 0.14); f.add({ x, y: y + 0.5, z, s: [2, 4.2], c: ['#ffffff', '#ffd060'], life: 0.16, add: 1, f: F.star }); f.flat(x, z, [0.8, 5.5], '#fff0c0', 0.3); f.sparks(x, y + 0.5, z, 9, 11, '#ffe080'); f.splash(x, z, 0.8); if (own) { this.shake = Math.max(this.shake, 0.18); sfx('slam'); } }
          else if (k === 'drill') { f.sparks(e.tx, Y + 0.4, e.tz, 4, 8, '#ffc050', { life: 0.35, len: 0.6 }); f.glow(e.tx, Y + 0.4, e.tz, 1.3, '#ffb040', 0.07); if (own && Math.random() < 0.3) sfx('slash'); }
          else if (k === 'flame') { const c = e.v ? ['#ffffff', '#ff90e8', '#b040ff', '#3a1a4a'] : ['#fff6c0', '#ffb030', '#f0501a', '#48201a']; f.glow(...P, 1.8 * sz, c[1], 0.1, 0.8); for (let i = f.k(4, P[0], P[2]); i > 0; i--) { const b = a + (Math.random() - 0.5) * 0.7, u = e.r * (2.1 + Math.random() * 0.7); f.add({ x: P[0], y: P[1] - 0.05, z: P[2], vx: Math.sin(b) * u, vy: (Math.random() - 0.35) * 2.2, vz: Math.cos(b) * u, drag: 1.7, g: -2, s: [0.45 * sz, (1.9 + Math.random() * 1.1) * sz], c, life: 0.5 + Math.random() * 0.15, a: 0.95, add: 0.85, er: 0.8, vr: (Math.random() - 0.5) * 8 }); } if (Math.random() < 0.3) f.smoke(P[0] + d[0] * e.r * 0.8, P[1] + 0.6, P[2] + d[1] * e.r * 0.8, 1, 1.3, ['#6a5a54', '#3a3436'], { life: 0.8, a: 0.35 }); }
        } break;
        case 'bolt': { const [P] = this.muzzle({ ...e, tx: e.pts[0], tz: e.pts[1] }); let a = P; f.glow(...P, 2.6, '#7fd8ff', 0.16); for (let i = 0; i < e.pts.length; i += 2) { const b = [e.pts[i], W(e.pts[i], e.pts[i + 1]) + 0.7, e.pts[i + 1]]; f.bolt(a, b); a = b; } if (own) sfx('frost'); } break;
        case 'boom': f.boom(e.x, W(e.x, e.z), e.z, e.r); { const q = Math.hypot(e.x - this.look.x, e.z - this.look.z); if (q < 14) this.shake = Math.max(this.shake, Math.min(0.3, e.r * 0.05) * (1 - q / 14)); } break;
        case 'star': { const y = W(e.x, e.z); f.beam([e.x + 3, y + 15, e.z], [e.x, y, e.z], 0.4, '#b08aff', 0.3); f.glow(e.x, y + 0.6, e.z, e.r * 2.2, '#b08aff', 0.2); f.flat(e.x, e.z, [1, e.r * 2.4], '#c8a8ff', 0.45); f.sparks(e.x, y + 0.4, e.z, 6, 8, '#d8c0ff'); f.splash(e.x, e.z, 0.7); } break;
        case 'quake': f.flat(e.x, e.z, [1, e.r * 2.5], '#ffe8b8', 0.4, F.ring, 1); f.flat(e.x, e.z, [e.r, e.r * 2.2], '#ffb860', 0.25, F.glow, 0.7); f.splash(e.x, e.z, Math.min(2.6, e.r * 0.5)); f.sparks(e.x, W(e.x, e.z) + 0.3, e.z, 9, 10, '#ffd890'); { const q = Math.hypot(e.x - this.look.x, e.z - this.look.z); if (q < 14) this.shake = Math.max(this.shake, 0.22 * (1 - q / 14)); } sfx('slam'); break;
        case 'warp': f.flat(e.x, e.z, [2, 13], '#8fe8ff', 0.8); f.add({ x: e.x, y: 5, z: e.z, dx: 0, dy: 1, dz: 0, fix: 1, len: 11, s: [6, 1.5], c: ['#dffaff', '#7fdcff'], life: 0.8, add: 1, f: F.pillar }); if (own) sfx('open'); break;
        case 'frost': f.flat(e.x, e.z, [1.5, e.r * 2.4], '#c8f4ff', 0.5); f.flat(e.x, e.z, [e.r, e.r * 2], '#6fd0ff', 0.45, F.glow, 0.6); for (let i = f.k(12, e.x, e.z); i > 0; i--) { const a = Math.random() * 6.28, u = e.r * (1.6 + Math.random()); f.add({ x: e.x, y: W(e.x, e.z) + 0.6, z: e.z, vx: Math.sin(a) * u, vy: 0.8 + Math.random(), vz: Math.cos(a) * u, drag: 2.6, s: [0.5, 2.1], c: ['#ffffff', '#c8f0ff', '#8fcfe8'], life: 0.65, a: 0.6, add: 0.4, er: 0.8, vr: 2 }); } f.sparks(e.x, 1, e.z, 9, e.r * 1.7, '#bff0ff', { g: 5, len: 0.6, w: 0.22 }); break;
        case 'cloud': for (let i = f.k(4, e.x, e.z); i > 0; i--) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * e.r; f.add({ x: e.x + Math.cos(a) * r, y: W(e.x, e.z) + 0.4, z: e.z + Math.sin(a) * r, vx: (Math.random() - 0.5) * 0.8, vy: 0.55, vz: (Math.random() - 0.5) * 0.8, s: [1.2, 3], c: ['#c8ff70', '#7ac838', '#3f7a2a'], life: 1.1, a: 0.5, er: 0.75, vr: Math.random() - 0.5 }); } if (Math.random() < 0.6) f.flat(e.x, e.z, [e.r * 1.6, e.r * 2.1], '#8ae040', 0.7, F.glow, 0.35); break;
        case 'hole': { const y = W(e.x, e.z); f.flat(e.x, e.z, [e.r * 2.3, e.r * 0.5], '#9a5aff', 0.6, F.swirl, 1, { vr: 9 }); f.flat(e.x, e.z, [e.r * 2.2, e.r * 0.4], '#e0c8ff', 0.5); f.add({ x: e.x, y: y + 1, z: e.z, s: [1.2, 2.6], c: ['#1a0a30', '#10061c'], life: 0.55, a: 1, f: F.glow }); f.glow(e.x, y + 1, e.z, 4.2, '#8a40ff', 0.5, 0.7); for (let i = f.k(16, e.x, e.z); i > 0; i--) { const a = Math.random() * 6.28, r = e.r * (0.6 + Math.random() * 0.4), u = r * 2.3; f.add({ x: e.x + Math.cos(a) * r, y: y + 0.4 + Math.random() * 1.6, z: e.z + Math.sin(a) * r, vx: -Math.cos(a) * u - Math.sin(a) * u * 0.6, vy: 0, vz: -Math.sin(a) * u + Math.cos(a) * u * 0.6, s: [0.2, 0.06], len: 1.4, c: ['#c890ff', '#ffffff'], life: 0.42, add: 1, f: F.streak }); } } break;
        case 'spin': if (e.q) { if (Math.random() < 0.5) f.slash(e.x, W(e.x, e.z) + 1.4, e.z, Math.random() * 6.28, e.r, 1.5, '#a8c8e0', 0.24, { in: 0.6 }); break; } { const a = Math.random() * 6.28, y = W(e.x, e.z); f.slash(e.x, y + 1.2, e.z, a, e.r, 2.6, '#ffb060', 0.3, { in: 0.5 }); f.slash(e.x, y + 2, e.z, a + 3, e.r * 0.85, 2.4, '#ffe0a0', 0.26, { in: 0.6 }); f.flat(e.x, e.z, [e.r, e.r * 2.3], '#ffd8a0', 0.3); f.sparks(e.x, y + 1, e.z, 5, e.r * 2, '#ffc070'); } sfx('spin'); break;
        case 'meteor': { const y = W(e.x, e.z); f.beam([e.x + 7, y + 30, e.z - 4], [e.x, y, e.z], 1.2, '#ff8a30', 0.4); f.boom(e.x, y, e.z, e.r); f.flat(e.x, e.z, [2, e.r * 3], '#ffd890', 0.7); f.smoke(e.x, y + 1, e.z, 6, 5, ['#8a6a58', '#40383a'], { sp: 5, up: 4, life: 1.8, at: 3 }); this.shake = Math.max(this.shake, 0.7); sfx('meteor'); } break;
        case 'spark': f.sparks(e.x, e.y, e.z, 4, 8, '#ffd070', { life: 0.3, len: 0.6 }); f.glow(e.x, e.y, e.z, 1.1, '#ffc060', 0.06); if (Math.random() < 0.3) sfx('slash'); break;
        case 'ram': f.sparks(e.x, 1.2, e.z, e.big ? 16 : 5, e.big ? 13 : 7, '#ffd890'); if (e.big) { f.glow(e.x, 1.4, e.z, 5, '#ffe0a0', 0.14); f.flat(e.x, e.z, [1, 7], '#ffffff', 0.35, F.ring, 0.7); f.splash(e.x, e.z, 1.6); this.burst(e.x, 1.2, e.z, 8, 9, ['#9a6334', '#6e4322', '#c89a62'], 0.3, 0.8); this.shake = Math.max(this.shake, 0.4); } sfx('slam'); break;
        case 'die': { const m = MOB_MODEL[e.k], big = e.k === 'king' || MOBS[e.k].boss, n = Math.ceil((e.k === 'king' ? 90 : big ? 36 : e.el ? 18 : 7) * [0.5, 0.8, 1][this.ql]), y = W(e.x, e.z); for (let i = 0; i < n; i++) { const b = m[i % m.length], a = Math.random() * 6.28, u = 2 + Math.random() * 6; this.p(e.x + b[0], b[1] + 0.2, e.z + b[2], Math.cos(a) * u, 3 + Math.random() * 6, Math.sin(a) * u, 0.7 + Math.random() * 0.4, 0.2 + Math.random() * 0.2 + (big ? 0.3 : 0), b[6]); } if (big) { f.boom(e.x, y + 1, e.z, 6); this.shake = Math.max(this.shake, 0.4); } else { f.glow(e.x, y + 0.6, e.z, e.el ? 4 : 2.2, '#ffe8c0', 0.12, 0.7); f.splash(e.x, e.z, e.el ? 1.2 : 0.55); } sfx('die'); } break;
        case 'break': case 'loose': { const b = PART_MODEL[e.k].base[0], c = b ? b[6] : '#33363f', y = (e.y || 0) + 1; this.burst(e.x, y, e.z, 9, 8, [c, '#6b5038', '#9a7a50'], 0.38, 1); f.glow(e.x, y, e.z, 2.6, '#ffb050', 0.12, 0.8); f.sparks(e.x, y, e.z, 7, 9, '#ffc060'); f.smoke(e.x, y, e.z, 3, 1.5, ['#a89888', '#5a524e'], { life: 0.9, sp: 1.6 }); if (own) { this.shake = Math.max(this.shake, 0.35); sfx('fail'); } } break;
        case 'warn': this.ring(e.x, e.z, e.r, '#8ae4ff', e.t, true, { warn: true }); break;
        case 'lob': { const q = e.t, c = e.k === 'skeleton' ? '#ffe0a0' : e.k === 'king' ? '#c060ff' : '#ff7040', y = MOBS[e.k].r * 1.6 + 0.6; this.ring(e.tx, e.tz, e.r, '#ff4030', q, true, { warn: true }); f.glow(e.x, y, e.z, 1.6, c, 0.1); f.shot([e.x, y, e.z], [e.tx, W(e.tx, e.tz), e.tz], q, e.k === 'skeleton' ? { kind: 'ball', tr: 'shell', arc: 1, c, s: 0.4 } : { tr: 'orb', arc: 1, c, s: 0.95 }); } break;
        case 'bite': { const h = this.bites || (this.bites = new Map()); h.set(e.id, 0.25); } break;
        case 'level': case 'portal': f.flat(e.x, e.z, [2, 13], '#8fe8ff', 0.8); f.add({ x: e.x, y: 5, z: e.z, dx: 0, dy: 1, dz: 0, fix: 1, len: 11, s: [8, 3], c: ['#fff6c8', '#ffd860', '#8fe8ff'], life: 1.1, add: 1, f: F.pillar }); f.sparks(e.x, 1, e.z, 16, 9, '#ffe890', { g: 4, life: 0.9, up: 1.6 }); sfx(e.e === 'portal' ? 'open' : 'level'); break;
        case 'boost': f.flat(e.x, e.z, [2, 9], '#ffffff', 0.35, F.ring, 0.6); if (own) sfx('dash'); break;
        case 'place': sfx('build'); break;
        case 'shield': f.flat(e.x, e.z, [5, 8], '#6fc0ff', 0.25, F.ring, 0.6); break;
      }
    }
  }

  // ── 한 프레임
  frame(now, dt) {
    this.tune(now);
    const L = this.snaps, S = L.at(-1); if (!S) { this.r.render(this.s, this.cam); return; }
    const gap = L.length > 1 ? Math.max(0.02, (S.time - L[0].time) / (L.length - 1)) : 0.05, late = S.time + (now - S.at) / 1000 - gap * 1.25; this.rt = this.rt === undefined || Math.abs(late - this.rt) > 0.4 ? late : lerp(this.rt + dt, late, 0.08);
    let A = L[0], B = L[0]; for (const s of L) { if (s.time <= this.rt) A = s; B = s; if (s.time > this.rt) break; } const k = B.time > A.time ? Math.min(1, Math.max(0, (this.rt - A.time) / (B.time - A.time))) : 1;
    this.camId = S.cam; const me = S.p.get(S.cam), zone = me[7], hall = zone === SAFE; this.hall = hall; this.lg.visible = hall;
    // 차량
    let cx = 0, cz = 0, cy = 0, my = 0; const hv = 0.5 + 0.5 * Math.sin(now / 90); hotMat.color.setRGB(1, 1 - hv * 0.75, 1 - hv * 0.75); hotMat.emissive.setRGB(hv * 0.9, 0, 0);
    for (const b of B.P) {
      const a = A.p.get(b[0]) || b, c = this.cars.get(b[0]); if (!c) continue; const vis = b[4] && b[7] === zone; c.g.visible = !!vis; if (!vis && b[0] !== S.cam) continue;
      const far = Math.hypot(b[1] - a[1], b[2] - a[2]) > 8, x = far ? b[1] : lerp(a[1], b[1], k), z = far ? b[2] : lerp(a[2], b[2], k), an = a[3] + wrap(b[3] - a[3]) * k, f = b[9], da = wrap(b[3] - a[3]) / Math.max(0.02, B.time - A.time);
      const lw = b[13] || 0, lh = lw ? lw.join() : ''; if (lh !== c.low) { c.low = lh; for (const m of c.hots) c.vis.remove(m); c.hots = []; c.by.forEach((L, i) => { const hot = lw && lw.includes(i); for (const m of L) m.material = hot ? hotMat : m.mat0; const q = c.base[i]; if (hot && q) { const m = new THREE.Mesh(q[0], hotMat); m.position.set(q[1], q[2], q[3]); m.scale.setScalar(1.015); c.vis.add(m); c.hots.push(m); } }); }
      if (b[0] === S.cam) { my = an; }
      const foot = b[8] & 32; let av = this.avs.get(b[0]); if (av) av.g.visible = !!(foot && vis);
      if (foot) {                                                // 안전구역: 아바타가 걷고, 기지는 정비대에 선다
        if (!av && this.names[b[0]]) { av = this.avatar(this.names[b[0]].cls, PLAYER_COLORS[b[0]]); this.s.add(av.g); this.avs.set(b[0], av); }
        const [qx, qz] = LOUNGE.pads[b[0]]; c.g.position.set(LOUNGE.cx + qx, 0.25 + (c.dock || 0), qz); c.g.scale.setScalar(this.build && b[0] === S.cam ? 1 : c.fitS || 1); c.g.rotation.y = Math.PI; c.vis.rotation.set(0, 0, 0); c.vis.position.y = 0; c.f = 0; for (const [m, v] of c.spins) m.rotation.y += v * dt * 0.1;
        if (av) { const y = lerp(a[9], b[9], k), v = Math.hypot(x - (av.x ?? x), z - (av.z ?? z)) / Math.max(dt, 0.005); av.x = x; av.z = z; av.w = lerp(av.w, Math.min(1, v / 7), Math.min(1, dt * 10)); av.t += dt * 11; av.g.position.set(x, y, z); av.g.rotation.y = an; const s = y > 0.1 ? 1.1 : Math.sin(av.t) * av.w * 0.9; av.a[0].rotation.x = y > 0.1 ? -2.6 : s; av.a[1].rotation.x = y > 0.1 ? -2.6 : -s; av.l[0].rotation.x = -s; av.l[1].rotation.x = s; }
        if (b[0] === S.cam) { cx = this.build ? LOUNGE.cx + qx : x; cz = this.build ? qz : z; cy = this.build ? c.top : 1; } continue;
      }
      const lod = !this.build && Math.hypot(x - this.cam.position.x, z - this.cam.position.z) > this.Q.lod; if (lod && !c.lod) this.makeLod(c); c.vis.visible = !lod; if (c.lod) c.lod.visible = lod;
      const vx = (b[1] - a[1]) / Math.max(0.02, B.time - A.time), vz = (b[2] - a[2]) / Math.max(0.02, B.time - A.time), fw = far ? 0 : vx * Math.sin(an) + vz * Math.cos(an), sd = far ? 0 : vx * Math.cos(an) - vz * Math.sin(an);
      const sw = this.sway(x, z, an, c, b[0] === S.cam); c.g.scale.setScalar(c.sz); c.g.position.set(x, sw ? sw[0] : 0, z); c.g.rotation.y = an; c.f = f; c.tilt = lerp(c.tilt, Math.max(-0.16, Math.min(0.16, fw * 0.009)), Math.min(1, dt * 6)); c.roll = lerp(c.roll, Math.max(-0.16, Math.min(0.16, -sd * 0.009)), Math.min(1, dt * 6));   // 가는 쪽으로 기운다
      c.vis.rotation.set(c.tilt + (sw ? sw[1] : 0), 0, c.roll + (sw ? sw[2] : 0)); c.vis.position.y = Math.abs(Math.sin(now / 55 + b[0])) * 0.03 * Math.min(1, Math.abs(f) / 6);
      // 안전구역으로 이동: 3초 동안 떠올라 돌다가 빛과 함께 작아져 사라진다
      if (b[8] & 128) {
        c.wt = Math.min(RULES.warpT, (c.wt || 0) + dt); const e = c.wt / RULES.warpT, r = (2 + (c.hl || 1)) * c.sz; c.vis.position.y += e * e * 3.2; c.vis.rotation.y = e * e * 11; c.vis.scale.setScalar(e > 0.85 ? Math.max(0.05, (1 - e) / 0.15) : 1);
        for (let i = 0; i < 2; i++) { const w = now / 180 + i * 3.14, q = r * (1.2 - e * 0.5); this.p(x + Math.cos(w) * q, 0.3 + e * 3, z + Math.sin(w) * q, 0, 3 + e * 7, 0, 0.7, 0.28, i ? '#8fe8ff' : '#fff', { g: 0 }); } if ((c.wr = (c.wr || 0) - dt) < 0) { c.wr = 0.5; this.ring(x, z, r * 1.5, '#8fe8ff', 0.6); }
      } else if (c.wt) { c.wt = c.wr = 0; c.vis.scale.setScalar(1); }
      { const v = Math.hypot(fw, sd); if (v > 0.2 && !lod) { Q1.setFromAxisAngle(AX.set(fw / v, 0, -sd / v), (v * dt) / 0.46); c.bq.premultiply(Q1); for (const w of c.balls) w.quaternion.copy(c.bq); } }   // 공 바퀴는 가는 방향으로 구른다
      for (const [m, v] of c.spins) m.rotation.y += v * dt;
      for (const T of c.tops.values()) { if (T.to !== undefined) { T.a += wrap(T.to - an - T.a) * Math.min(1, dt * 16); T.m.rotation.y = T.a; } const w = PARTS[T.k].mel; T.kick = Math.max(0, (T.kick || 0) - dt * (w ? 4 : 6)); T.m.scale.z = T.m.scale.x * (1 + T.kick * (T.k === 'lance' ? 1.1 : T.k === 'fist' ? 1.6 : T.k === 'drill' ? 0.2 : w && T.k !== 'shotgun' && T.k !== 'flame' ? 0.3 : -0.06)); if (!w || T.k === 'shotgun') { const r = -T.kick * T.kick * (T.k === 'mg' ? 0.08 : 0.34), [q, v, u] = T.m.at0; T.m.position.set(q + Math.sin(T.a) * r, v, u + Math.cos(T.a) * r); }   /* 반동: 포신이 뒤로 밀렸다 돌아온다 */ if (T.k === 'blade') T.m.rotation.y = T.a + (T.kick - 0.5) * 2.6 * (T.kick > 0 ? 1 : 0); else if (T.k === 'mace') T.m.rotation.x = -T.kick * 1.2; }
      if (!lod) this.wake(c, x, z, vx, vz, f, dt);
      if (b[8] & 1 && !far) this.jet(c, x, z, vx, vz, dt);
      if (b[8] & 2) this.p(x + (Math.random() - 0.5) * 5, 0.3, z + (Math.random() - 0.5) * 5, 0, 7, 0, 0.6, 0.3, '#ffe070', { g: 0 });
      if (b[5] < 0.5 && Math.random() < dt * 14) this.fx.smoke(x, (1.2 + c.top) * c.sz, z, 1, 1.5 * c.sz, b[5] < 0.25 ? ['#ff9a40', '#5a4a48', '#38343a'] : ['#8a8488', '#5a5458'], { up: 2.6, life: 1.6, at: 1 });
      if (b[0] === S.cam) { cx = x; cz = z; cy = c.top * c.sz; }
    }
    // 카메라
    const Bd = this.build, port = this.W < this.H; let tx = cx, tz = cz, pos;
    if (Bd) { const o = this.orbit, low = this.H < 480 && !port, ty = 1.9 + cy * 0.4 - (low ? 1.5 : 0);   // 가로로 쥔 휴대폰: 아래 부품 줄에 가리지 않게 배를 위로 올린다
      this.look.lerp(V(tx, ty, tz), this.first ? 1 : Math.min(1, dt * 10)); const d = o.d * (port ? 1.45 : low ? 1.25 : 1) * (hall ? 1 : this.cars.get(S.cam)?.sz || 1); pos = this.look.clone().add(V(Math.sin(o.yaw) * Math.cos(o.pitch) * d, Math.sin(o.pitch) * d, Math.cos(o.yaw) * Math.cos(o.pitch) * d)); this.look.y = ty; }
    else {
      // 기지 앞과 뒤가 함께 보이게 조금 위에서 본다. 높이는 거리(스크롤)로만 정해지고, 커서는 좌우 회전만 맡는다
      this.zs = this.first ? this.zoom : lerp(this.zs ?? this.zoom, this.zoom, Math.min(1, dt * 10)); this.pitch = 0.46 + 0.25 * Math.log(this.zs);
      if (this.behind) { this.yaw = my + Math.PI; this.behind = false; }
      const ty = hall ? 2.4 : 2.8 + cy * 0.55, d = (hall ? 12 : 15 + cy * 0.7 + (this.cars.get(S.cam)?.hl || 1) * (this.cars.get(S.cam)?.sz || 1)) * this.zs * (port ? 1.2 : 1); if (Math.hypot(this.look.x - tx, this.look.z - tz) > 30) this.first = true;
      this.look.lerp(V(tx, ty, tz), this.first ? 1 : Math.min(1, dt * 14)); const o = V(Math.sin(this.yaw) * Math.cos(this.pitch) * d, Math.sin(this.pitch) * d, Math.cos(this.yaw) * Math.cos(this.pitch) * d);
      const free = (x, y, z) => y > 0.5 && (hall ? Math.abs(x - LOUNGE.cx) < LOUNGE.hx - 0.6 && Math.abs(z) < LOUNGE.hz - 0.6 : true);
      let t = 0.12; for (let i = 0.12; i <= 1.001; i += 0.055) { if (!free(this.look.x + o.x * i, this.look.y + o.y * i, this.look.z + o.z * i)) break; t = i; }    // 벽·기둥에 가리면 앞으로 당긴다
      this.ct = this.first || t < this.ct ? t : lerp(this.ct, t, Math.min(1, dt * 5)); pos = this.look.clone().addScaledVector(o, this.ct); pos.y += (1 - this.ct) * d * 0.7;   // 당겨진 만큼 위로 올라가 내려다본다
    }
    this.first = false; this.shake = Math.max(0, this.shake - dt * 1.6); const sh = this.shake * 0.7; pos.x += (Math.random() - 0.5) * sh; pos.y += (Math.random() - 0.5) * sh; this.cam.position.copy(pos); this.cam.lookAt(this.look.x, this.look.y, this.look.z);
    this.cp = { x: cx, z: cz };
    this.env(S, now, dt, cx, cz, hall, zone);
    this.pickL.length = 0; for (const b of B.P) if (b[4] && !b[7] && b[0] !== S.cam && !zone) { const c = this.cars.get(b[0]); if (c?.g.visible) this.pickL.push(['car', b[0], c.g.position.x, (1.5 + c.top * 0.5) * c.sz, c.g.position.z, 1.6 + (c.pr ?? c.hl ?? 1) * c.sz, (c.top + 3.2) * c.sz]); }
    // 몬스터
    const n = new Array(MOB_KEYS.length).fill(0), px = cx, pz = cz; this.bars = []; if (this.bites) for (const [i, t] of this.bites) { if (t <= dt) this.bites.delete(i); else this.bites.set(i, t - dt); }
    for (const b of B.M) {
      if (Math.hypot(b[2] - this.cam.position.x, b[3] - this.cam.position.z) < 3 + MOBS[MOB_KEYS[b[1]]].r && this.cam.position.y < 6) continue;   // 카메라 바로 앞을 가리는 몬스터는 숨긴다
      const a = A.m.get(b[0]) || b, q = this.mobs[b[1]], i = n[b[1]]; if (i >= q.instanceMatrix.count) continue; n[b[1]]++;
      const d = MOBS[MOB_KEYS[b[1]]], x = lerp(a[2], b[2], k), z = lerp(a[3], b[3], k), el = b[5] & 1, t = now / 1000 + b[0], up = b[6] > 0 ? Math.sin(Math.PI * (1 - b[6] / 0.6)) * 2.6 : 0, bite = this.bites?.get(b[0]) || 0, hop = b[5] & 4 ? 0 : Math.abs(Math.sin(t * (d.spd * 1.7))) * (d.boss ? 0.2 : 0.28);
      O.position.set(x, (d.fly || 0) + (d.fly ? Math.sin(t * 5) * 0.25 : hop) + up + this.floatAt(x, z), z); O.rotation.set(b[6] > 0 ? b[6] * 9 : bite * 1.6, Math.atan2(px - x, pz - z), d.fly ? 0 : Math.sin(t * d.spd * 1.7) * 0.09); const s = el ? 1.65 : 1; O.scale.set(s, MOB_KEYS[b[1]] === 'slime' ? s * (0.85 + hop) : s, s); O.updateMatrix(); q.setMatrixAt(i, O.matrix); q.setColorAt(i, C.set(b[5] & 2 ? '#8ac8ff' : el ? '#ffb0a0' : '#ffffff'));
      this.pickL.push(['mob', b[0], x, d.r + (d.fly || 0), z, d.r * (el ? 1.6 : 1) + 0.3, d.r * (el ? 3.4 : 2.4) + (d.fly || 0)]);
      if (el || d.boss) Math.hypot(x - cx, z - cz) < 45 && this.bars.push([x, d.boss ? (d.r > 2.5 ? 8 : 5.4) : 3, z, b[4], d.name, el]);
    }
    this.mobs.forEach((q, i) => this.up(q, n[i]));
    // 전리품
    const dn = {}; for (const d of S.D) { const t = PICKUPS[d[1]], key2 = t === 'coin' && d[4] ? 'big' : t, q = this.drop[key2], i = dn[key2] || 0; if (i >= q.instanceMatrix.count) continue; dn[key2] = i + 1; const big = key2 !== 'coin', y = this.floatAt(d[2], d[3]) + this.gy * 0.5; O.position.set(d[2], Math.sin(now / 300 + d[0]) * 0.18 + (big ? 0.55 : 0.15) + y, d[3]); O.rotation.set(0, now / (big ? 550 : 260) + d[0], 0); O.scale.setScalar(big ? 1.5 : 1.15); O.updateMatrix(); q.setMatrixAt(i, O.matrix); this.fx.loot(d[2], y, d[3], dropColor(t, d), now / 1000, big); } for (const h in this.drop) this.up(this.drop[h], dn[h] || 0);
    // 입자
    let m = 0; const P = this.parts;
    for (let i = 0; i < P.length; i++) { const q = P[i]; q.t -= dt; if (q.t <= 0) continue; q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.1 && !q.solid) { q.y = 0.1; q.vy *= -0.4; q.vx *= 0.7; q.vz *= 0.7; } if (q.trail && Math.random() < 0.6) this.p(q.x, q.y, q.z, 0, 0.5, 0, 0.35, 0.3, q.trail, { g: 0 }); P[m++] = q; }
    P.length = m; for (let i = 0; i < m; i++) { const q = P[i], s = q.solid ? q.s : q.s * Math.min(1, (q.t / q.life) * 1.6); O.position.set(q.x, q.y, q.z); if (q.dir) { O.quaternion.setFromUnitVectors(FW, q.dir); O.scale.set(s, s, q.len); } else { O.rotation.set(q.t * 5, q.t * 7, 0); O.scale.setScalar(s); } O.updateMatrix(); this.pm.setMatrixAt(i, O.matrix); this.pm.setColorAt(i, C.set(q.c)); } this.up(this.pm, m);
    this.rings = this.rings.filter((q) => { q.t -= dt; const u = 1 - q.t / q.life; q.m.scale.setScalar(q.warn ? q.r : q.r * (0.3 + 0.7 * Math.sqrt(Math.max(0, u)))); q.m.material.opacity = q.warn ? 0.18 + 0.4 * u : 0.8 * (1 - u); if (q.t <= 0) { this.s.remove(q.m); q.m.material.dispose(); return false; } return true; });
    for (const g of this.objs.values()) { g.position.y = this.bob(g); if (g.hot) g.hot.material.opacity = 0.75 + Math.sin(now / 200) * 0.2; if (!this.still && (g.k === 'mid' || g.k === 'boss')) { g.m.rotation.y = Math.sin(now / 500) * 0.12; g.m.scale.y = 1 + Math.sin(now / 160) * 0.03; } if (g.hot && Math.random() < dt * 6) this.p(g.position.x + (Math.random() - 0.5) * 6, 0.2, g.position.z + (Math.random() - 0.5) * 6, 0, 3, 0, 0.6, 0.3, '#ffb030', { g: 2 }); }
    this.reach(B, S, zone, now); this.fx.frame(dt, now / 1000); this.ghostUpdate(); this.r.render(this.s, this.cam); this.overlay(S, B, zone, now, dt);
  }

  // 하늘·빛·땅
  env(S, now, dt, cx, cz, hall, zone) {
    const night = hall ? 0 : zone ? 1 : 0.5 - 0.5 * Math.cos((S.time / 720) * Math.PI * 2); C.set(hall ? '#a8dcf0' : zone ? '#2a2236' : '#e9b98a').lerp(new THREE.Color('#4a2a52'), zone ? 0 : night * 0.85); this.s.background.copy(C); this.s.fog.color.copy(C); this.hemi.intensity = hall ? 2 : zone ? 1.5 : 1.9 - night * 0.6; this.sun.intensity = hall ? 2.4 : zone ? 1.7 : 2.6 - night * 0.7;
    const fx = this.look.x - Math.sin(this.yaw) * 14, fz = this.look.z - Math.cos(this.yaw) * 14; this.sun.position.set(fx + 18, 34, fz - 14); this.sun.target.position.set(fx, 0, fz);
    this.s.fog.near = hall ? 40 : this.Q.fog[0]; this.s.fog.far = hall ? 90 : this.Q.fog[1]; for (const q of this.far) q.visible = !hall && q.count > 0;
    this.ground.position.set(Math.round(cx / 10) * 10, 0, Math.round(cz / 10) * 10); this.ground.visible = !hall; for (const g of this.deco) g.visible = !hall; if (!hall) this.uC.value.set(cx, cz);
  }

  // ── 글자·막대는 위에 겹친 2D 캔버스에 그린다
  at(x, y, z) { const v = V(x, y, z).project(this.cam); return v.z > 1 ? null : [(v.x + 1) * this.W / 2, (1 - v.y) * this.H / 2]; }
  overlay(S, B, zone, now, dt) {
    const x = this.x2; x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); x.clearRect(0, 0, this.W, this.H); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const txt = (t, a, b, s, c, w = 4) => { x.font = `700 ${s}px Galmuri11,sans-serif`; x.lineWidth = w; x.strokeStyle = '#2a1426'; x.strokeText(t, a, b); x.fillStyle = c; x.fillText(t, a, b); };
    const bar = (a, b, w, v, c) => { x.fillStyle = '#2a1426'; x.fillRect(a - w / 2 - 2, b - 4, w + 4, 8); x.fillStyle = c; x.fillRect(a - w / 2, b - 2, w * Math.max(0, v), 4); };
    this.nums = this.nums.filter((q) => { q.t -= dt; if (q.t <= 0) return false; q.y += dt * 2.2; const p = this.at(q.x, q.y, q.z); if (p && !this.build) { x.globalAlpha = Math.min(1, q.t * 3) * (q.dim ? 0.45 : 1); txt(q.v, p[0], p[1], q.s, q.c, 3); x.globalAlpha = 1; } return true; });
    if (this.build) { this.drawBuild(x, bar); return; }
    for (const [a, b, c, v, n, el] of this.bars) { const p = this.at(a, b, c); if (p) { bar(p[0], p[1], el ? 50 : 90, v, '#ff5a48'); txt(tx(el ? `${n} 대장` : n), p[0], p[1] - 14, 13, '#ffd0a0'); } }
    if (this.hall) {
      for (const [id, v] of this.avs) if (v.g.visible) { const p = this.at(v.g.position.x, v.g.position.y + 3.9, v.g.position.z); if (p) txt(this.names[id]?.name || '', p[0], p[1], 14, id === S.cam ? '#fff' : PLAYER_COLORS[id]); }
      const [sx, sz] = LOUNGE.shop, [px, pz] = LOUNGE.pads[S.cam]; for (const [a, b, h, t] of [[sx, sz, 5.2, '상점'], [px, pz, 5, tx('내 정비대')]]) { const p = this.at(LOUNGE.cx + a, h, b); if (p) txt(t, p[0], p[1], 17, '#ffe08a'); } return;
    }
    if (!zone) for (const o of S.O) { const k = OBJS[o[1]]; if (BUNDLE[k]) { if (Math.hypot(o[2] - this.look.x, o[3] - this.look.z) > 52) continue; const p = this.at(o[2], k === 'boss' ? 5.4 : 3.8, o[3]), r = bundleRec(k, o[8]), cap = bundleCap(k, o[8]), pw = S.P[S.cam][6]; if (p) { txt(tx(`${o[8] + 1}단계 ${BUNDLE[k].name}: ${MOBS[MOB_KEYS[o[6]]].name}`), p[0], p[1], 14, k === 'boss' ? '#e0a0ff' : '#a8d8ff'); txt(pw > cap ? `제한: 전투력 ${cap}까지` : `권장 전투력 ${r}`, p[0], p[1] + 18, 13, pw > cap ? '#b8b0b8' : pw >= r ? '#a8f0a0' : '#ff9a88'); } } else if (o[7]) { const p = this.at(o[2], k === 'safe' ? 3 : 2, o[3]); if (p) txt(`${o[7]}초`, p[0], p[1], 13, '#fff'); } }
    if (!zone) this.dropNames(S, txt);
    for (const q of B.P) { const c = this.cars.get(q[0]); if (!c?.g.visible || !q[4]) continue; const p = this.at(c.g.position.x, (c.top + 4.4) * c.sz, c.g.position.z); if (!p) continue; const nr = Math.hypot(q[1] - this.look.x, q[2] - this.look.z) < 110; if (nr) { bar(p[0], p[1], 56, q[5], q[0] === S.cam ? '#6fe070' : '#ff7a60'); if (q[0] === S.cam && S.my.bg < 100) bar(p[0], p[1] - 10, 70, S.my.bg / 100, S.my.bg < RULES.boostMin ? '#ff8a60' : '#6fe8ff'); if (q[14] >= 0.01) { bar(p[0], p[1] + 8, 56, q[14], '#ffa030'); txt(`파괴 ${Math.round(q[14] * 100)}%`, p[0], p[1] + 21, 12, '#ffc070', 3); } } if (!nr) { txt(this.names[q[0]]?.name || '', p[0], p[1], 12, PLAYER_COLORS[q[0]], 3); continue; } if (q[0] !== S.cam) txt(`${this.names[q[0]]?.name || ''}  Lv.${q[12]}  전투력 ${q[6]}`, p[0], p[1] - 15, 13, PLAYER_COLORS[q[0]]); }
    this.marks(S, x, txt);
    // 화면 밖 위협 화살표: 폐허의 왕과 가장 가까운 상대 3명
    const arrow = (tx, tz, c, t) => { const a = tx - this.look.x, b = tz - this.look.z, d = Math.hypot(a, b); if (d < 24) return; const y = this.yaw, r = a * Math.cos(y) - b * Math.sin(y), f = -a * Math.sin(y) - b * Math.cos(y), L = Math.hypot(r, f) || 1, R = Math.min(this.W, this.H) * 0.36, X = this.W / 2 + (r / L) * R, Y2 = this.H / 2 - (f / L) * R; x.save(); x.translate(X, Y2); x.rotate(Math.atan2(r, f)); x.fillStyle = c; x.strokeStyle = '#2a1426'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -11); x.lineTo(9, 7); x.lineTo(-9, 7); x.closePath(); x.stroke(); x.fill(); x.restore(); if (t) txt(t, X, Y2 + 19, 12, c, 3); };
    if (!zone) { if (S.king) arrow(S.king[0], S.king[1], '#d080ff', tx('폐허의 왕')); const dist = (q) => Math.hypot(q[1] - this.look.x, q[2] - this.look.z); for (const q of S.P.filter((o) => o[0] !== S.cam && o[4] && !o[7]).sort((a, b) => dist(a) - dist(b)).slice(0, 3)) arrow(q[1], q[2], PLAYER_COLORS[q[0]], `${Math.round(Math.hypot(q[1] - this.look.x, q[2] - this.look.z))}칸`); }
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
  get mm() { return ['#7c9a42', '#8a6a3a', '#8a3ac0']; }   // 미니맵 색: 바탕, 중간몹, 보스
  // 미니맵: 맵이 이어져 있으므로 늘 내가 가운데에 온다
  minimap(cv, S) {
    const x = cv.getContext('2d'), W = cv.width, me = S.P[S.cam], c = me[7] ? [0, 0] : [me[1], me[2]], q = (v) => W / 2 - (near0(v) / SPAN) * W, dot = (a, b, r, k) => { const X = q(a - c[0]), Y = q(b - c[1]); x.fillStyle = '#2a1426'; x.fillRect(X - r - 2, Y - r - 2, r * 2 + 4, r * 2 + 4); x.fillStyle = k; x.fillRect(X - r, Y - r, r * 2, r * 2); };
    const mm = this.mm; x.fillStyle = mm[0]; x.fillRect(0, 0, W, W); for (const [, t, a, b] of this.K) if (BUNDLE[OBJS[t]]) { const o = OBJS[t] === 'boss', r = o ? 3 : 2; x.fillStyle = o ? mm[2] : mm[1]; x.fillRect(q(a - c[0]) - r, q(b - c[1]) - r, r * 2, r * 2); }
    for (const d of S.D) { const t = PICKUPS[d[1]]; if (t !== 'coin') dot(d[2], d[3], 3, dropColor(t, d)); } if (S.king) dot(S.king[0], S.king[1], 8, '#c050ff'); for (const p of S.P) if (p[4] && !p[7]) dot(p[1], p[2], p[0] === S.cam ? 8 : 5, PLAYER_COLORS[p[0]]);
  }

  // ── 조립: 화면의 점에서 맞은 부품과 붙일 칸을 찾는다
  rayCell(px, py) {
    const c = this.cars.get(this.camId); if (!c) return null; const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((px / this.W) * 2 - 1, 1 - (py / this.H) * 2), this.cam); c.g.updateMatrixWorld(); const R = ray.ray.clone().applyMatrix4(c.g.matrixWorld.clone().invert());
    let best = null, bd = 1e9; const box = new THREE.Box3(), h = V(0, 0, 0);
    const cells = [...c.map.values()]; for (const [i, j] of cellsOf(c.map)) cells.push({ x: i, y: 0, z: j, k: 'body' });
    for (const q of cells) { const [qx, qy, qz] = q.at || [q.x, q.y, q.z]; box.setFromCenterAndSize(V(qx, qy + Y0, qz), V(1, 1, 1)); if (R.intersectBox(box, h)) { const d = h.distanceTo(R.origin); if (d < bd) { bd = d; const l = [h.x - qx, h.y - qy - Y0, h.z - qz], i = l.map(Math.abs).indexOf(Math.max(...l.map(Math.abs))), n = [0, 0, 0]; n[i] = Math.sign(l[i]); best = { on: q, to: [q.x + n[0], q.y + n[1], q.z + n[2]] }; } } }
    return best;
  }
  // 붙일 칸: 바퀴는 누른 칸 바로 아래 본체 밑면, 나머지는 누른 면
  target(h, k) { return PARTS[k].type === 'lift' ? [h.on.x, -1, h.on.z] : h.to; }
  ghostUpdate() {
    const B = this.build, c = this.cars.get(this.camId); this.ghost.visible = false; if (!B || !c || !B.at) return; const h = B.at; let p, col2;
    if (B.tool === 'remove') { if (h.on.k === 'body') return; p = [h.on.x, h.on.y, h.on.z]; col2 = '#ff5040'; }
    else if (B.sel) { const f = h.on.k === B.sel.k && h.on.lv === B.sel.lv && ['weapon', 'util'].includes(PARTS[B.sel.k].type) && B.sel.lv < RULES.maxLv; p = f ? [h.on.x, h.on.y, h.on.z] : this.target(h, B.sel.k); col2 = f ? '#60c0ff' : whyNot(c.map, B.sel.k, ...p) ? '#ff5040' : '#60ff90'; } else return;
    p = this.spot(c, B.tool === 'remove' ? h.on.k : B.sel.k, ...p); const v = V(p[0], p[1] + Y0, p[2]).applyMatrix4(c.g.matrixWorld); this.ghost.position.copy(v); this.ghost.scale.setScalar(c.g.scale.x); this.ghost.rotation.y = c.g.rotation.y; this.ghost.material.color.set(col2); this.ghost.visible = true;
  }
  drawBuild(x, bar) { const c = this.cars.get(this.camId), H = this.build.hp; if (!c || !H) return; let i = 0; for (const q of c.map.values()) { const v = H[i++]; if (v === undefined || v > 97) continue; const p = V(q.at[0], q.at[1] + Y0 + 0.2, q.at[2]).applyMatrix4(c.g.matrixWorld), s = this.at(p.x, p.y, p.z); if (s) bar(s[0], s[1], 30, v / 100, v < 35 ? '#ff5a48' : '#ffc040'); } }
}
