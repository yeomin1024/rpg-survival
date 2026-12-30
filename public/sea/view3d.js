// VERSION: v8.1.0 — 2026-12-30 — 바다 3D판 화면(신규). 3D판 View 를 물려받아 물결·하늘·배·항구만 바꾼다
// 조작·카메라·효과·조립 규칙은 js/render.js 와 같다. 물결은 화면 효과일 뿐이며 이동·충돌·사거리에는 영향이 없다.
import * as THREE from '../vendor/three.module.min.js';
import { View as Base, QUALITY } from '../js/render.js';
import { mesh, partMat } from '../js/models.js';
import { LOUNGE } from '../shared/data.js';
import { shipBoxes, flagBoxes, harborBoxes } from './models3d.js';
import { log } from '../shared/log.js';

// 물결 높이: 화면(셰이더)과 배·괴물(자바스크립트)이 같은 식을 쓴다. [x계수, z계수, 빠르기, 높이]
const WAVES = [[0.2, 0.07, 1.1, 0.17], [-0.09, 0.29, 0.9, 0.12], [0.41, 0.38, 1.7, 0.05]];
export const waveAt = (x, z, t) => { let h = 0; for (const [a, b, s, m] of WAVES) h += Math.sin(x * a + z * b + t * s) * m; return h; };
const GLSL = WAVES.map(([a, b, s, m]) => `sin(w.x * ${a.toFixed(3)} + w.y * ${b.toFixed(3)} + uT * ${s.toFixed(3)}) * ${m.toFixed(3)}`).join(' + ');
const DRAFT = 0.42, LOW = -0.36;                                    // 배가 잠기는 깊이, 먼바다(평평한 물)의 높이
const DAY = { hor: '#bfe4ea', top: '#4a9cd8' }, DUSK = { hor: '#3a3a62', top: '#141c3c' };
const cA = new THREE.Color(), cB = new THREE.Color();

export class View extends Base {
  constructor(canvas, over, touch) {
    super(canvas, over, touch); this.gy = 0.3; this.orbit.pitch = 0.7;
    log.info('RENDER', { event: 'sea3d_ready', w: this.W, h: this.H, quality: this.Q.name, dpr: this.r.getPixelRatio() });
  }
  get mm() { return ['#1c6a90', '#f0d898', '#c060e0']; }
  hull(cells, color) { return mesh(shipBoxes(cells, color)); }
  flag(color) { return flagBoxes(color); }
  floatAt(x, z) { return waveAt(x, z, this.wt || 0); }
  // 배가 물결을 타는 높이와 앞뒤·좌우 기울기. 배가 길수록 덜 흔들린다. 조립 중인 내 배는 누르기 쉽게 거의 멈춘다
  sway(x, z, a, c, mine) {
    const r = 1.2 + (c.hl || 1), s = Math.sin(a) * r, k = Math.cos(a) * r, t = this.wt || 0, f = mine && this.build ? 0.15 : 1;
    const F = waveAt(x + s, z + k, t), B = waveAt(x - s, z - k, t), R = waveAt(x + k, z - s, t), L = waveAt(x - k, z + s, t);
    return [((F + B + R + L) / 4) * f - DRAFT, (Math.atan2(B - F, r * 2)) * f, (Math.atan2(R - L, r * 2)) * f];
  }
  // 뱃머리 양옆의 물살과 뒤로 남는 거품
  wake(c, x, z, vx, vz, f, dt) {
    if (f < 1.5) return; const v = Math.hypot(vx, vz); if (v < 1) return; const ux = vx / v, uz = vz / v, r = 0.8 + (c.hl || 1), n = dt * (6 + f * 1.8) * (this.ql ? 1 : 0.6);
    for (let i = Math.floor(n + Math.random()); i > 0; i--) {
      const s = Math.random() < 0.5 ? 1 : -1, q = 0.4 + Math.random() * 0.6;
      if (Math.random() < 0.55) this.p(x + ux * r + uz * s * r * q, 0.15, z + uz * r - ux * s * r * q, uz * s * (2 + f * 0.14) + ux, 1.6 + Math.random() * f * 0.1, -ux * s * (2 + f * 0.14) + uz, 0.55, 0.3, Math.random() < 0.6 ? '#ffffff' : '#c8f0ff', { g: 7 });
      else this.p(x - ux * r * 1.1 + uz * s * r * q * 0.9, 0.24, z - uz * r * 1.1 - ux * s * r * q * 0.9, uz * s * 0.5, 0, -ux * s * 0.5, 1.5, 0.42, '#e8fbff', { g: 0 });
    }
  }

  world() {
    // 거품 무늬: 이음매 없이 되풀이되는 흰 물결선
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); let sd = 11; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
    for (let i = 0; i < 40; i++) { const x = R() * N, y = R() * N, w = 9 + R() * 15, a = 0.25 + R() * 0.6, k = R() * 0.5 - 0.25; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.save(); g.translate(x + ox, y + oy); g.rotate(k); g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 2; g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(-w / 2, -7, 0, 0); g.quadraticCurveTo(w / 2, 7, w, 0); g.stroke(); g.restore(); } }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    this.u = { uT: { value: 0 }, uF: { value: t }, uS: { value: 90 }, uK: { value: 0.5 }, uC: { value: new THREE.Vector2() } };
    const m = (this.seaMat = new THREE.MeshPhongMaterial({ color: '#ffffff', flatShading: true, shininess: 90, specular: '#2c4650' }));
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = `uniform float uT, uS; uniform vec2 uC; varying vec3 vSea;\n${s.vertexShader}`.replace('#include <begin_vertex>', `vec3 transformed = vec3(position); vec2 w = (modelMatrix * vec4(transformed, 1.0)).xz;
        vec2 e = abs(w - uC); float h = mix(${GLSL}, ${LOW.toFixed(2)}, smoothstep(uS * 0.72, uS * 0.97, max(e.x, e.y))); transformed.y += h; vSea = vec3(w, h);`);
      s.fragmentShader = `uniform float uT, uK; uniform sampler2D uF; varying vec3 vSea;\n${s.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
        float a = texture2D(uF, vSea.xy / 13.0 + vec2(uT * 0.012, uT * 0.007)).r, b = texture2D(uF, vSea.yx / 21.0 - vec2(uT * 0.009, uT * 0.011)).r;
        vec3 sea = mix(vec3(0.010, 0.120, 0.235), vec3(0.030, 0.330, 0.430), smoothstep(-0.34, 0.34, vSea.z));
        diffuseColor.rgb = mix(sea, vec3(0.72, 0.93, 0.98), clamp(a * 0.42 + b * 0.24 + smoothstep(0.2, 0.36, vSea.z) * a * 0.6, 0.0, 1.0) * uK);`);
    };
    this.ground = new THREE.Mesh(new THREE.BufferGeometry(), m); this.ground.receiveShadow = true; this.ground.frustumCulled = false;
    this.ocean = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: '#1a6f8c', shininess: 60, specular: '#1c2c34' })); this.ocean.position.y = LOW - 0.03; this.ocean.renderOrder = 1; this.s.add(this.ground, this.ocean); this.deco = [];
    // 하늘: 수평선과 꼭대기 색을 섞은 돔, 블록 구름
    this.skyU = { a: { value: new THREE.Color(DAY.hor) }, b: { value: new THREE.Color(DAY.top) } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(440, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), new THREE.ShaderMaterial({ uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform vec3 a, b; varying float h; void main(){ gl_FragColor = vec4(mix(a, b, smoothstep(0.02, 0.55, h)), 1.0);\n#include <colorspace_fragment>\n}' })); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.s.add(this.sky);
    const L = []; for (let i = 0; i < 17; i++) { const a = (i / 17) * 6.283 + R() * 0.2, d = 250 + R() * 110, y = 62 + R() * 60, s = 9 + R() * 12, x = Math.sin(a) * d, z = Math.cos(a) * d; for (let j = 0; j < 4; j++) L.push([x + (R() - 0.5) * s * 3, y + (R() - 0.5) * 5, z + (R() - 0.5) * s * 3, s * (1 + R()), 4 + R() * 6, s * (1 + R()), j ? '#ffffff' : '#e8f4fa']); }
    this.cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.85, depthWrite: false }); this.clouds = new THREE.Mesh(mesh(L), this.cloudMat); this.clouds.frustumCulled = false; this.clouds.renderOrder = -9; this.s.add(this.clouds);
  }
  // 물결 격자의 촘촘함도 품질을 따른다
  setLevel(i, why) {
    const n = [34, 52, 72][i], size = [150, 180, 200][i]; this.cell = size / n; this.u.uS.value = size / 2;
    if (this.seaN !== n) { this.seaN = n; this.ground.geometry.dispose(); const g = new THREE.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2); g.deleteAttribute('uv'); this.ground.geometry = g; }
    super.setLevel(i, why); this.clouds.visible = this.sky.visible = true;
  }
  lounge() {
    const g = (this.lg = new THREE.Group()), m = new THREE.Mesh(mesh(harborBoxes()), partMat), [sx, sz] = LOUNGE.shop; m.castShadow = m.receiveShadow = true; g.add(m);
    const npc = this.avatar('archer', '#2f8fb0'); npc.g.position.set(sx, 0, sz + 1.5); npc.g.rotation.y = Math.PI; g.add(npc.g); g.position.x = LOUNGE.cx; g.visible = false; this.s.add(g);
  }
  env(S, now, dt, cx, cz, hall) {
    this.wt = (now / 1000) % 100000; this.u.uT.value = this.wt;
    const night = hall ? 0 : 0.5 - 0.5 * Math.cos((S.time / 720) * Math.PI * 2), n = night * 0.85;
    cA.set(DAY.hor).lerp(cB.set(DUSK.hor), n); this.skyU.a.value.copy(cA); this.s.background.copy(cA); this.s.fog.color.copy(cA); this.skyU.b.value.set(DAY.top).lerp(cB.set(DUSK.top), n); this.cloudMat.color.setRGB(1 - n * 0.6, 1 - n * 0.55, 1 - n * 0.35);
    this.hemi.color.set('#f2fbff'); this.hemi.groundColor.set('#6f9db0'); this.hemi.intensity = 2 - night * 0.7; this.sun.intensity = 2.5 - night * 0.9;
    const fx = this.look.x - Math.sin(this.yaw) * 14, fz = this.look.z - Math.cos(this.yaw) * 14; this.sun.position.set(fx + 18, 34, fz - 14); this.sun.target.position.set(fx, 0, fz);
    const Q = this.Q.fog; this.s.fog.near = hall ? 60 : Q[0]; this.s.fog.far = hall ? 190 : Q[1]; for (const q of this.far) q.visible = !hall && q.count > 0;
    // 격자 한 칸 단위로만 옮겨 물결이 미끄러지지 않게 한다
    const k = this.cell, gx = Math.round(cx / k) * k, gz = Math.round(cz / k) * k, y = hall ? -1.4 : 0; this.ground.position.set(gx, y, gz); this.u.uC.value.set(gx, gz); this.ocean.position.set(cx, LOW - 0.03 + y, cz);
    this.sky.position.set(this.cam.position.x, 0, this.cam.position.z); this.clouds.position.copy(this.sky.position); this.clouds.rotation.y = this.wt * 0.002;
  }
}
export { QUALITY };
