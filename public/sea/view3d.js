// VERSION: v8.5.0 — 2026-12-30 — 레벨별 배 크기 배율, 새 효과(js/fx.js)의 물보라
// 조작·카메라·효과·조립 규칙은 js/render.js 와 같다. 물결은 화면 효과일 뿐이며 이동·충돌·사거리에는 영향이 없다.
import * as THREE from '../vendor/three.module.min.js';
import { View as Base, QUALITY, Y0 } from '../js/render.js';
import { mesh, partMat } from '../js/models.js';
import { LOUNGE, OBJS, PARTS, SHIP_NAMES } from '../shared/data.js';
import { cellsOf, inBody } from '../shared/build.js';
import { harborBoxes } from './models3d.js';
import { ship, spot } from './ship3d.js';
import { waterMaterial, setWater, disk, heightAt, waveGLSL, NS, NO } from './water.js';
import { log } from '../shared/log.js';

const DAY = { hor: '#c4e3ea', top: '#2f7fc4' }, DUSK = { hor: '#6a5a78', top: '#141c3c' }, SUN = new THREE.Vector3(0.52, 0.5, -0.7).normalize();
const cA = new THREE.Color(), cB = new THREE.Color(), lerp = (a, b, t) => a + (b - a) * t;
const SHORE = { mid: 2.75, boss: 3.5, tower: 0.85, safe: 0.85, mine: 0.6, turret: 1.05 };   // 물가 거품 반지름

export class View extends Base {
  constructor(canvas, over, touch) {
    super(canvas, over, touch); this.gy = 0.3; this.fx.sea = true; this.still = true; this.orbit.pitch = 0.7; this.orbit.d = 15;
    log.info('RENDER', { event: 'sea3d_ready', w: this.W, h: this.H, quality: this.Q.name, dpr: this.r.getPixelRatio() });
  }
  get mm() { return ['#1c6a90', '#f0d898', '#c060e0']; }
  // ── 배
  hull(cells, color, lv) { return ship(cells, color, lv).geo; }
  flag() { return []; }                                                 // 깃발은 돛대와 고물에 있다
  fit(c, cells, color, lv) {
    const L = (c.L = ship(cells, color, lv)); c.hl = L.hl * 0.86; c.pr = Math.min(L.hl * 0.7, L.B + 1.6); c.dock = Math.max(0, L.fb + L.dr - 2); c.fitS = Math.min(1, 9.5 / (L.hl * 2));
    if (c.st !== undefined && c.st < L.stage) log.info('RENDER', { event: 'ship_shape', size: c.sz, before: SHIP_NAMES[c.st], after: SHIP_NAMES[L.stage], cells: cells.length, length: +(L.hl * 2).toFixed(1), beam: +(L.B * 2).toFixed(1) }); c.st = L.stage;
  }
  spot(c, k, x, y, z) { return c.L && c.map.ship ? spot(c.L, k === 'ram' ? k : PARTS[k].type, x, y, z) : [x, y, z]; }
  trim(c) { const m = (c.rig = new THREE.Mesh(c.L.rig, partMat)); m.position.y = Y0; m.castShadow = true; c.vis.add(m); }
  // 충각은 어느 갑판 칸을 눌러도 그 줄의 맨 앞에 붙는다
  target(h, k) { if (k !== 'ram' || h.on.k !== 'body') return super.target(h, k); const M = this.cars.get(this.camId).map; let z = h.on.z; while (inBody(M, h.on.x, 0, z)) z++; return [h.on.x, 0, z]; }
  bob(g) { return g.k === 'mine' || g.k === 'tower' || g.k === 'safe' || g.k === 'turret' ? this.floatAt(g.position.x, g.position.z) : 0; }
  waveGLSL() { return waveGLSL('p', 'w'); }                               // 사거리 원이 물결을 따라 눕게 한다
  floatAt(x, z) { return heightAt(x, z, this.wt || 0); }
  // 선체 밑 다섯 곳의 물 높이로 떠 있는 높이와 앞뒤·좌우 기울기를 정한다. 달리면 뱃머리가 들린다. 조립 중인 내 배는 누르기 쉽게 거의 멈춘다
  sway(x, z, a, c, mine) {
    const L = c.L, r = L.hl * 0.62 * c.sz, b = L.B * 0.9 * c.sz, s = Math.sin(a), k = Math.cos(a), t = this.wt || 0, f = mine && this.build ? 0.12 : 1, H = (u, v) => heightAt(x + s * v + k * u, z + k * v - s * u, t), F = H(0, r), K = H(0, -r), R = H(b, 0), P = H(-b, 0), i = c.g.id;
    const y = ((F + K + R + P + H(0, 0) * 2) / 6) * f, pitch = Math.atan2(K - F, r * 2) * 1.15 * f + Math.sin(t * 0.9 + i) * 0.012 * f, roll = Math.atan2(R - P, b * 2) * 0.8 * f + Math.sin(t * 1.15 + i * 2) * 0.03 * f;
    return [y - (Y0 + L.wl) * c.sz, pitch - c.tilt * 1.55, roll];
  }
  // 물살과 항적은 셰이더가 그린다. 여기서는 속도를 부드럽게 넘기고, 빠를 때 뱃머리에서 튀는 물방울만 만든다
  wake(c, x, z, vx, vz, f, dt) {
    const e = Math.min(1, dt * 2.2), far = Math.hypot(vx, vz) > 60; c.wx = lerp(c.wx || 0, far ? 0 : vx, e); c.wz = lerp(c.wz || 0, far ? 0 : vz, e); const v = Math.hypot(c.wx, c.wz); if (v < 5) return;
    const L = c.L, a = c.g.rotation.y, s = Math.sin(a), k = Math.cos(a), w = this.floatAt(x, z), n = dt * v * (this.ql ? 1.5 : 0.7);
    for (let i = Math.floor(n + Math.random()); i > 0; i--) { const q = Math.random() < 0.5 ? 1 : -1, u0 = L.zb - (L.zb - L.z1) * (0.45 + Math.random() * 0.5), o = L.at(u0) * 0.9 * q * c.sz, u = u0 * c.sz; this.p(x + s * u + k * o, w + 0.15, z + k * u - s * o, k * q * (1.5 + v * 0.16) + vx * 0.5, 1.6 + Math.random() * v * 0.16, -s * q * (1.5 + v * 0.16) + vz * 0.5, 0.6, 0.1 + Math.random() * 0.13, Math.random() < 0.7 ? '#ffffff' : '#c4eef4', { g: 9 }); }
  }

  // ── 바다와 하늘
  world() {
    this.water = waterMaterial(); this.u = this.water.uniforms; this.u.uSun.value.copy(SUN);
    this.ground = new THREE.Mesh(new THREE.BufferGeometry(), this.water); this.ground.frustumCulled = false; this.ground.renderOrder = -5; this.s.add(this.ground); this.deco = [];
    this.skyU = { a: { value: new THREE.Color(DAY.hor) }, b: { value: new THREE.Color(DAY.top) }, s: { value: SUN }, d: { value: 1 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(440, 32, 20), new THREE.ShaderMaterial({ uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform vec3 a, b, s; uniform float d; varying vec3 v;
      void main(){ vec3 n = normalize(v); float k = max(dot(n, s), 0.0); vec3 c = mix(a, b, smoothstep(0.02, 0.5, n.y)); c += vec3(1.0, 0.85, 0.6) * (pow(k, 700.0) * 4.0 + pow(k, 14.0) * 0.22) * d; c = mix(vec3(0.004, 0.05, 0.11) * (0.3 + 0.7 * d), c, smoothstep(-0.05, -0.01, n.y)); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}` })); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.s.add(this.sky);
    let sd = 11; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, L = []; for (let i = 0; i < 17; i++) { const a = (i / 17) * 6.283 + R() * 0.2, d = 250 + R() * 110, y = 62 + R() * 60, s = 9 + R() * 12, x = Math.sin(a) * d, z = Math.cos(a) * d; for (let j = 0; j < 4; j++) L.push([x + (R() - 0.5) * s * 3, y + (R() - 0.5) * 5, z + (R() - 0.5) * s * 3, s * (1 + R()), 4 + R() * 6, s * (1 + R()), j ? '#ffffff' : '#e8f4fa']); }
    this.cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.85, depthWrite: false }); this.clouds = new THREE.Mesh(mesh(L), this.cloudMat); this.clouds.frustumCulled = false; this.clouds.renderOrder = -9; this.s.add(this.clouds);
  }
  // 물 원판의 촘촘함도 품질을 따른다
  setLevel(i, why) { if (this.seaN !== i) { this.seaN = i; this.ground.geometry.dispose(); this.ground.geometry = disk(...[[46, 76], [58, 108], [68, 144]][i]); setWater(this.water, i); } super.setLevel(i, why); }
  lounge() {
    const g = (this.lg = new THREE.Group()), m = new THREE.Mesh(mesh(harborBoxes()), partMat), [sx, sz] = LOUNGE.shop; m.castShadow = m.receiveShadow = true; g.add(m);
    const npc = this.avatar('archer', '#2f8fb0'); npc.g.position.set(sx, 0, sz + 1.5); npc.g.rotation.y = Math.PI; g.add(npc.g); g.position.x = LOUNGE.cx; g.visible = false; this.s.add(g);
  }
  env(S, now, dt, cx, cz, hall) {
    this.wt = (now / 1000) % 7200; const U = this.u, night = hall ? 0 : 0.5 - 0.5 * Math.cos((S.time / 720) * Math.PI * 2), n = night * 0.85, day = 1 - night * 0.55;
    cA.set(DAY.hor).lerp(cB.set(DUSK.hor), n); this.skyU.a.value.copy(cA); this.s.background.copy(cA); this.s.fog.color.copy(cA); U.uHor.value.copy(cA); this.skyU.b.value.set(DAY.top).lerp(cB.set(DUSK.top), n); U.uTop.value.copy(this.skyU.b.value); U.uDay.value = this.skyU.d.value = day; U.uT.value = this.wt; this.cloudMat.color.setRGB(1 - n * 0.55, 1 - n * 0.6, 1 - n * 0.4);
    this.hemi.color.set('#f2fbff'); this.hemi.groundColor.set('#6f9db0'); this.hemi.intensity = 2 - night * 0.7; this.sun.intensity = 2.5 - night * 0.9;
    const fx = this.look.x - Math.sin(this.yaw) * 14, fz = this.look.z - Math.cos(this.yaw) * 14; this.sun.position.set(fx + 18, 34, fz - 14); this.sun.target.position.set(fx, 0, fz);
    const Q = this.Q.fog; this.s.fog.near = hall ? 60 : Q[0]; this.s.fog.far = hall ? 190 : Q[1]; U.uFog.value.set(this.s.fog.near, this.s.fog.far); for (const q of this.far) q.visible = !hall && q.count > 0;
    this.ground.position.set(cx, hall ? -1.6 : 0, cz); this.sky.position.copy(this.cam.position); this.clouds.position.set(this.cam.position.x, 0, this.cam.position.z); this.clouds.rotation.y = this.wt * 0.002;
    // 가까운 배와 맵 요소를 물 셰이더에 넘긴다
    const A = U.uA.value, B = U.uB.value, V = U.uV.value, O = U.uO.value, near = (L) => L.filter((q) => q.d < 80).sort((a, b) => a.d - b.d), D = (p) => Math.hypot(p.x - cx, p.z - cz);
    const C = hall ? [] : near([...this.cars.values()].filter((c) => c.g.visible && c.L).map((c) => ({ c, d: D(c.g.position) }))), G = hall ? [] : near([...this.objs.values()].filter((g) => SHORE[g.k]).map((g) => ({ g, d: D(g.position) }))), { NS: ns, NO: no } = this.water.defines;
    for (let i = 0; i < NS; i++) { const c = i < ns && C[i]?.c; if (!c) { B[i].x = 0; continue; } const L = c.L, a = c.g.rotation.y, s = Math.sin(a), k = Math.cos(a), m = (L.mid - L.zb * 0.04) * c.sz, hl = L.hl * c.sz, bm = L.B * c.sz, v = Math.hypot(c.wx || 0, c.wz || 0), ux = v > 0.1 ? c.wx / v : s, uz = v > 0.1 ? c.wz / v : k; A[i].set(c.g.position.x + s * m, c.g.position.z + k * m, s, k); B[i].set(hl * 0.9, bm * 0.98, 0, Math.abs(ux * s + uz * k) * hl * 0.86 + Math.abs(ux * k - uz * s) * bm); V[i].set(ux, uz, v, 0); }
    for (let i = 0; i < NO; i++) { const g = i < no && G[i]?.g; if (!g) { O[i].z = 0; continue; } O[i].set(g.position.x, g.position.z, SHORE[g.k], g.k === 'mid' || g.k === 'boss' ? 1 : 0.6); }
    this.deckGrid();
  }
  // 정비 중: 돛을 내리고 부품을 놓을 수 있는 갑판 칸을 금빛 칸으로 보여 준다
  deckGrid() {
    const c = this.cars.get(this.camId), on = !!(this.build && c); for (const q of this.cars.values()) if (q.rig) q.rig.visible = !(on && q === c);
    const h = on ? `${c.map.body}/${this.camId}` : ''; if (h === this.gridK && (!on || this.gridL?.parent === c.g)) return; this.gridK = h; if (this.gridL) { this.gridL.removeFromParent(); this.gridL.geometry.dispose(); this.gridL = null; } if (!on) return;
    const P = [], y = Y0 + 0.53, e = 0.46; for (const [x, z] of cellsOf(c.map)) for (const [a, b, i, j] of [[-e, -e, e, -e], [e, -e, e, e], [e, e, -e, e], [-e, e, -e, -e]]) P.push(x + a, y, z + b, x + i, y, z + j);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); this.gridL = new THREE.LineSegments(g, (this.gridM ??= new THREE.LineBasicMaterial({ color: '#ffe89a', transparent: true, opacity: 0.8, fog: false }))); c.g.add(this.gridL);
  }
}
export { QUALITY };
