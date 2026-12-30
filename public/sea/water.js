// VERSION: v8.5.0 — 2026-12-30 — 물 높이 식을 다른 셰이더에 넘기는 waveGLSL
// 파도 높이 식은 셰이더와 heightAt 이 똑같다. 그래서 배와 괴물이 보이는 물 위에 정확히 뜬다. 화면 전용이며 규칙에는 영향이 없다.
import * as THREE from '../vendor/three.module.min.js';

// [진행 방향(라디안), 파장, 높이, 뾰족함]
const W = [[0.35, 31, 0.34, 0.75], [1.05, 18, 0.2, 0.8], [-0.35, 11, 0.115, 0.85], [1.75, 6.4, 0.055, 0.8]].map(([a, l, h, q]) => { const k = (Math.PI * 2) / l; return { x: Math.sin(a), z: Math.cos(a), k, w: Math.sqrt(9.8 * k) * 0.62, h, q: q / 1.6 }; });
export const NS = 6, NO = 6;                                               // 거품과 항적을 그리는 가까운 배, 맵 요소 수
export function heightAt(x, z, t) {
  let u = x, v = z, y = 0;
  for (let n = 0; n < 2; n++) { let a = 0, b = 0; y = 0; for (const w of W) { const p = w.k * (w.x * u + w.z * v) - w.w * t, c = Math.cos(p) * w.q * w.h * 1.6; a += w.x * c; b += w.z * c; y += Math.sin(p) * w.h; } u = x - a; v = z - b; }
  return y;
}
// 다른 셰이더가 같은 물 높이를 쓰게 하는 식(사거리 원)
export const waveGLSL = (p, t) => W.map((w) => `${f(w.h)} * sin(${f(w.k)} * (${f(w.x)} * ${p}.x + ${f(w.z)} * ${p}.y) - ${f(w.w)} * ${t})`).join(' + ');
const f = (n) => { const s = n.toFixed(5); return s.includes('.') ? s : `${s}.`; }, ph = (w) => `${f(w.k)} * (${f(w.x)} * p.x + ${f(w.z)} * p.y) - ${f(w.w)} * uT`;

// 이음매 없는 잔물결 무늬: RG 기울기, B 높이, A 거품 그물(보로노이 경계)
function ripples() {
  const N = 256, H = new Float32Array(N * N), D = new Uint8Array(N * N * 4), TAU = Math.PI * 2; let sd = 77; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, L = [];
  for (let i = 0; i < 26; i++) { const a = 0.6 + (R() - 0.5) * 2.6, m = 2 + R() * R() * 15, x = Math.round(Math.sin(a) * m), z = Math.round(Math.cos(a) * m); if (x || z) L.push([x, z, R() * TAU, 1 / Math.hypot(x, z) ** 0.9]); }
  const S = Float32Array.from({ length: N }, (_, i) => Math.sin((i / N) * TAU)), sn = (i) => S[((i % N) + N) % N];
  for (const [x, z, p, a] of L) { const o = Math.round((p / TAU) * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = sn(x * i + z * j + o); H[j * N + i] += a * (1 - Math.abs(v)) * (v > 0 ? 1 : 0.8); } }
  let lo = 1e9, hi = -1e9; for (const v of H) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const G = 13, Q = Array.from({ length: G * G }, () => [R(), R()]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = j * N + i, X = H[j * N + ((i + 1) % N)] - H[j * N + ((i + N - 1) % N)], Z = H[((j + 1) % N) * N + i] - H[((j + N - 1) % N) * N + i], cx = (i / N) * G, cz = (j / N) * G, gx = cx | 0, gz = cz | 0; let a = 9, b = 9;
    for (let q = -1; q <= 1; q++) for (let w = -1; w <= 1; w++) { const e = Q[((gz + q + G) % G) * G + ((gx + w + G) % G)], d = Math.hypot(gx + w + e[0] - cx, gz + q + e[1] - cz); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    D[o * 4] = 128 + Math.max(-127, Math.min(127, X * 210)); D[o * 4 + 1] = 128 + Math.max(-127, Math.min(127, Z * 210)); D[o * 4 + 2] = ((H[o] - lo) / (hi - lo)) * 255; D[o * 4 + 3] = 255 * Math.max(0, 1 - (b - a) * 2.6) ** 1.5;
  }
  const t = new THREE.DataTexture(D, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
// 가까울수록 촘촘한 원판. 배를 따라 움직여도 높이는 언제나 같은 식에서 나오므로 물결이 미끄러지지 않는다
export function disk(rings, seg, R = 470) {
  const P = [0, 0, 0], I = [], g = 1.055 + (64 - rings) * 0.0011, k = R / (g ** rings - 1);
  for (let i = 1; i <= rings; i++) for (let j = 0; j < seg; j++) { const a = ((j + (i & 1) * 0.5) / seg) * Math.PI * 2, r = k * (g ** i - 1); P.push(Math.sin(a) * r, 0, Math.cos(a) * r); }
  for (let j = 0; j < seg; j++) I.push(0, 1 + j, 1 + ((j + 1) % seg));
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < seg; j++) { const a = 1 + i * seg + j, b = 1 + i * seg + ((j + 1) % seg), c = a + seg, d = b + seg; if (i & 1) I.push(a, c, b, b, c, d); else I.push(a, c, d, a, d, b); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); q.setIndex(I); return q;
}

// 품질 단계를 바꾼다: 셰이더 갈래, 물살을 그리는 배와 섬 수, 비스듬한 무늬의 선명도
export const LEVEL = [{ LV: 0, NS: 2, NO: 2 }, { LV: 1, NS: 3, NO: 3 }, { LV: 2, NS, NO }];
export function setWater(m, i) { Object.assign(m.defines, LEVEL[i]); m.needsUpdate = true; const t = m.uniforms.uTex.value, a = [1, 1, 4][i]; if (t.anisotropy !== a) { t.anisotropy = a; t.needsUpdate = true; } }
export function waterMaterial() {
  const vec = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)) });
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,                                  // 물은 불투명한 것을 다 그린 뒤 덮는다: 잠긴 선체가 물빛으로 비쳐 보인다
    uniforms: { uT: { value: 0 }, uTex: { value: ripples() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uHor: { value: new THREE.Color() }, uTop: { value: new THREE.Color() }, uDay: { value: 1 }, uFog: { value: new THREE.Vector2(100, 300) }, uA: vec(NS), uB: vec(NS), uV: vec(NS), uO: vec(NO) },
    defines: { LV: 2, NS: 6, NO: 6 },                                      // 품질 단계. 낮을수록 무늬를 적게 읽고, 물결 기울기를 꼭짓점에서만 구한다
    vertexShader: `uniform float uT; varying vec3 vW; varying vec2 vP; varying vec4 vG;
      void main() {
        vec4 o = modelMatrix * vec4(position, 1.0); vec2 p = o.xz; vP = p; float fade = 1.0 - smoothstep(150.0, 330.0, length(position.xz)); vec3 d = vec3(0.0), g = vec3(0.0); float a, h = 0.0, s, c;
        ${W.map((w) => `a = ${ph(w)}; s = sin(a); c = cos(a); h += ${f(w.h)} * s; d += vec3(${f(w.x * w.q * w.h * 1.6)} * c, ${f(w.h)} * s, ${f(w.z * w.q * w.h * 1.6)} * c); g += vec3(${f(w.x * w.k * w.h)} * c, ${f(w.k * w.h * w.q * 1.6)} * s, ${f(w.z * w.k * w.h)} * c);`).join('\n        ')}
        o.xyz += d * fade; vW = o.xyz; vG = vec4(g, h); gl_Position = projectionMatrix * viewMatrix * o;
      }`,
    fragmentShader: `uniform float uT, uDay; uniform sampler2D uTex; uniform vec3 uSun, uHor, uTop; uniform vec2 uFog; uniform vec4 uA[${NS}], uB[${NS}], uV[${NS}], uO[${NO}]; varying vec3 vW; varying vec2 vP; varying vec4 vG;
      void main() {
        float dist = distance(cameraPosition, vW), h; vec3 g;
        #if LV > 1
        vec2 p = vP; float a; h = 0.0; g = vec3(0.0);
        ${W.map((w) => `a = ${ph(w)}; h += ${f(w.h)} * sin(a); g += vec3(${f(w.x * w.k * w.h)} * cos(a), ${f(w.k * w.h * w.q * 1.6)} * sin(a), ${f(w.z * w.k * w.h)} * cos(a));`).join('\n        ')}
        #else
        h = vG.w; g = vG.xyz;
        #endif
        // 잔물결: 크기와 방향이 다른 세 겹이 바람을 따라 흐른다
        vec2 q = vW.xz; float nr = 1.0 / (1.0 + dist * 0.022), fr = 1.0 - smoothstep(120.0, 330.0, dist);
        vec4 t1 = texture2D(uTex, q * 0.092 - vec2(0.030, 0.052) * uT), t2 = texture2D(uTex, q.yx * 0.043 + vec2(-0.021, 0.026) * uT + 0.37);
        vec2 r = (t1.rg - 0.502) * 0.62 * nr + (t2.rg - 0.502) * 0.55 * (nr * 0.7 + 0.3);
        #if LV > 0
        r += (texture2D(uTex, q * 0.0135 - vec2(0.0045, 0.0075) * uT + 0.71).rg - 0.502) * 0.34;
        #endif
        // 배와 섬 둘레: 뱃전 거품, 갈라지는 물살, 뒤로 남는 항적, 그늘
        float foam = 0.0, shade = 0.0, wake = 0.0;
        for (int i = 0; i < NS; i++) {
          vec4 A = uA[i], B = uB[i], V4 = uV[i]; if (B.x <= 0.0) continue; vec2 e = q - A.xy; float far = B.x * 1.5 + 34.0; if (dot(e, e) > far * far) continue;
          vec2 l = vec2(e.x * A.w - e.y * A.z, e.x * A.z + e.y * A.w); float u = l.y / B.x, m = min(abs(u), 1.0), pr = u > 0.0 ? 1.0 - pow(m, 2.4) : 1.0 - 0.16 * m * m, sd = abs(u) < 1.0 ? abs(l.x) - B.y * pr : length(vec2(max(abs(l.x) - B.y * (u < 0.0 ? 0.8 : 0.0), 0.0), (abs(u) - 1.0) * B.x));
          sd += (t1.b - 0.5) * 0.5; shade = max(shade, 1.0 - smoothstep(-0.4, 2.2, sd)); foam += (1.0 - smoothstep(0.05, 0.75 + V4.z * 0.045, sd)) * smoothstep(-0.9, -0.1, sd) * 0.95;
          float sp = V4.z; if (sp > 0.8) {
            float k = min(1.0, sp / 9.0), al = -dot(e, V4.xy) + B.w, ac = abs(dot(e, vec2(-V4.y, V4.x))), arm = B.y * 0.35 + al * 0.36, wd = 0.35 + al * 0.075, tail = al - B.w * 1.75;
            if (al > 0.0) { foam += k * exp(-al / (5.0 + sp * 1.1)) * exp(-pow((ac - arm) / wd, 2.0)) * 1.15; r += normalize(e + 0.001) * k * 0.4 * exp(-al * 0.07) * sin((ac - arm) * 2.6) * exp(-abs(ac - arm) * 0.45); }
            if (tail > -1.5) wake += k * exp(-max(tail, 0.0) / (4.0 + sp * 1.7)) * (1.0 - smoothstep(B.y * 0.55, B.y * 1.05 + max(tail, 0.0) * 0.09, ac)) * smoothstep(-1.5, 0.5, tail);
          }
        }
        for (int i = 0; i < NO; i++) { vec4 o = uO[i]; if (o.z <= 0.0) continue; float d = length(q - o.xy) - o.z + (t2.b - 0.5) * 1.3; if (d > 6.0) continue; foam += (1.0 - smoothstep(0.0, 0.85, abs(d - 0.25 - 0.3 * sin(uT * 1.3 + float(i)))))  * o.w; foam += (1.0 - smoothstep(0.0, 0.4, abs(d - 2.0 - 0.7 * sin(uT * 0.8)))) * 0.35 * o.w; shade = max(shade, -0.6 * (1.0 - smoothstep(0.0, 4.5, d)) * o.w); }
        vec3 N = normalize(vec3(-(g.x + r.x) * 1.15, 1.0 - g.y * 0.5, -(g.z + r.y) * 1.15)), V = normalize(cameraPosition - vW); float nv = max(dot(N, V), 0.0), F = 0.025 + 0.975 * pow(1.0 - nv, 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 sky = mix(uHor, uTop, smoothstep(0.0, 0.55, R.y));
        // 물빛: 골은 깊은 남색, 빛이 비치는 물마루는 청록
        float lit = max(dot(N, uSun), 0.0), thin = smoothstep(-0.35, 0.65, h + (t2.b - 0.5) * 0.3); vec3 deep = vec3(0.004, 0.045, 0.105), mid = vec3(0.006, 0.135, 0.205), top = vec3(0.020, 0.400, 0.400);
        vec3 c = mix(deep, mid, smoothstep(0.0, 0.62, thin)); c = mix(c, top, smoothstep(0.55, 1.0, thin) * 0.55 + pow(max(dot(V, -uSun) * 0.5 + 0.5, 0.0), 3.0) * thin * 0.4); c *= 0.55 + lit * 0.75; c = mix(c, vec3(0.03, 0.42, 0.42), max(-shade, 0.0)); c *= 1.0 - max(shade, 0.0) * 0.45;
        c = mix(c * uDay, sky, F * 0.9);
        float s = max(dot(R, uSun), 0.0); c += vec3(1.0, 0.92, 0.72) * (pow(s, 420.0) * 5.0 + pow(s, 60.0) * 0.28) * uDay * (1.0 - max(shade, 0.0));
        // 거품: 그물 무늬를 거품 양에 맞춰 드러낸다
        vec2 q4 = q + r * 1.6; float ff = texture2D(uTex, q4 * 0.21 - vec2(0.02, 0.035) * uT).a;
        #if LV > 1
        ff = ff * 0.55 + texture2D(uTex, q4.yx * 0.33 + vec2(0.03, -0.02) * uT).a * 0.45;
        #else
        ff = ff * 0.6 + t2.b * 0.3;
        #endif
        float fizz = clamp(ff + t1.b * 0.45 - 0.12, 0.0, 1.0), crest = smoothstep(0.36, 0.68, h + (t2.b - 0.5) * 0.42) * fr * 0.55, am = clamp(foam + wake * 0.8, 0.0, 1.35), fm = clamp(smoothstep(0.95 - am * 0.9, 1.3 - am * 0.7, fizz + 0.12) * smoothstep(0.02, 0.2, am) + am * am * 0.28 + max(am - 0.8, 0.0) * 0.8 + crest * smoothstep(0.3, 0.75, fizz), 0.0, 1.0);
        c = mix(c, vec3(0.86, 0.95, 0.97) * (0.35 + 0.65 * uDay) * (0.75 + lit * 0.25), fm * 0.92);
        float fg = smoothstep(uFog.x, uFog.y, dist); c = mix(c, uHor, fg);
        gl_FragColor = vec4(c, clamp(max(0.86 + F, fm) + fg, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
  });
}
