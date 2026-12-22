// WebGL2 렌더러: 인스턴싱 + 실시간 그림자(PCF) + 부위 애니메이션 + 지형/물 전용 셰이딩.
//
// 정점(10 float): pos(3) nrm(3) col(3) part(1)
//   col 이 (1,0,1) 이면 인스턴스 색(팀 색)으로 바뀜
//   part: 0 고정, 1 왼다리, 2 오른다리, 3 왼팔, 4 오른팔, 6 잎 흔들림, 7 깃발 펄럭
// 인스턴스(12 float): a = x,y,z,회전Y  b = r,g,b,크기  c = 애니 위상, 세기, 동작(0 걷기 1 도끼질), 0
// uMode: 0 일반, 1 물, 2 그림자원판, 4 지형

const COMMON = `
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
`;

const ANIM = `
vec3 rotX(vec3 p, float a, float py){ p.y -= py; float c=cos(a), s=sin(a); return vec3(p.x, c*p.y - s*p.z, s*p.y + c*p.z) + vec3(0.0, py, 0.0); }
float limbAngle(int part, vec4 c, out float piv){
  float ph = c.x, amp = c.y, a = 0.0;
  if (c.z > 1.5) { piv = part <= 2 ? 0.46 : 0.88; return part <= 2 ? -1.45 : -0.45; }   // 앉은 자세
  if (part <= 2) { piv = 0.46; a = sin(ph) * amp * (part == 1 ? 1.0 : -1.0); }
  else {
    piv = 0.88;
    if (c.z > 0.5) a = (part == 4) ? (-2.0 + max(sin(ph), -0.3) * 1.6) : (-1.3 + max(sin(ph), -0.3) * 0.9);
    else a = sin(ph) * amp * (part == 3 ? -0.9 : 0.9);
  }
  return a;
}
// 기계 돌아가는 부품: 10 = 세로축(Y) 회전, 11 = 앞뒤축(Z) 회전 (톱날). 속도 c.x(라디안/초), 축 위치 x=c.z, y=c.y
vec3 spinPart(int part, vec3 p, vec4 c, float t){
  float a = t * c.x, cs = cos(a), sn = sin(a);
  if (part == 10) { p.x -= c.z; p = vec3(cs*p.x + sn*p.z, p.y, -sn*p.x + cs*p.z); p.x += c.z; }
  else { p.x -= c.z; p.y -= c.y; p = vec3(cs*p.x - sn*p.y, sn*p.x + cs*p.y, p.z); p.x += c.z; p.y += c.y; }
  return p;
}
`;

// lite(밸런스 모드): 해상도·모델·색은 그대로 두고, 같은 결과를 더 싸게 계산한다
//  - 그림자 가장자리: 9번 대신 4번 (하드웨어 보간이 겹쳐 부드러움은 비슷)
//  - 땅의 큰 얼룩 무늬: 픽셀마다 대신 꼭짓점마다 (무늬가 3타일보다 커서 차이가 거의 없음)
const VS = (lite) => `#version 300 es
${lite ? '#define LITE' : ''}
precision highp float;
precision highp int;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec3 aCol;
layout(location=3) in float aPart;
layout(location=4) in vec4 iA;
layout(location=5) in vec4 iB;
layout(location=6) in vec4 iC;
uniform mat4 uVP;
uniform mat4 uLVP;
uniform float uTime;
uniform int uMode;
out vec3 vCol;
out vec3 vNrm;
out vec3 vWorld;
out vec4 vLight;
out float vLocalY;
out vec3 vLoc;
flat out int vPart;
#ifdef LITE
out vec2 vNz;
${COMMON}
#endif
${ANIM}
void main(){
  vec3 p = aPos;
  vec3 n = aNrm;
  int part = int(aPart + 0.5);
  if (part >= 1 && part <= 4) {
    float piv;
    float a = limbAngle(part, iC, piv);
    p = rotX(p, a, piv); n = rotX(n, a, 0.0);
  }
  if (part == 10 || part == 11) { vec4 z0 = vec4(iC.x, iC.y, iC.z, 0.0); p = spinPart(part, p, z0, uTime); n = spinPart(part, n, vec4(iC.x, 0.0, 0.0, 0.0), uTime); }
  float c = cos(iA.w), s = sin(iA.w);
  p *= iB.w;
  p = vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z);
  n = vec3(c*n.x + s*n.z, n.y, -s*n.x + c*n.z);
  vec3 w = p + iA.xyz;
  if (iC.w > 0.0) { float hk = clamp(aPos.y * 0.5, 0.0, 1.0) + 0.12; w.x += sin(uTime * 55.0) * iC.w * 0.1 * hk; w.z += cos(uTime * 47.0) * iC.w * 0.08 * hk; w.y -= iC.w * 0.03 * aPos.y; }
  if (part == 6) { float k = max(aPos.y - 0.5, 0.0); w.x += sin(uTime*1.6 + iA.x*0.7 + iA.z*0.4) * 0.045 * k; w.z += cos(uTime*1.3 + iA.x*0.3) * 0.03 * k; }
  if (part == 7) { float k = max(aPos.x, 0.0); w.z += sin(uTime*5.0 - aPos.x*6.0 + iA.x) * 0.09 * k; }
  if (uMode == 1) { w.y += sin(w.x*0.8 + uTime*1.2)*0.02 + cos(w.z*0.7 + uTime)*0.02; }
  bool team = aCol.g < 0.004 && aCol.r > 0.3 && abs(aCol.r - aCol.b) < 0.004;
  vCol = team ? iB.rgb * aCol.r : aCol;
  vPart = part;
  vNrm = n;
  vWorld = w;
  vLocalY = aPos.y;
  vLoc = aPos;
#ifdef LITE
  vNz = uMode == 4 ? vec2(vnoise(w.xz * 0.3), vnoise(w.xz * 0.09 + 7.0)) : vec2(0.0);
#endif
  vLight = uLVP * vec4(w + normalize(n) * 0.05, 1.0);
  gl_Position = uVP * vec4(w, 1.0);
}`;

const FS = (lite) => `#version 300 es
${lite ? '#define LITE' : ''}
precision highp float;
precision highp int;
precision highp sampler2DShadow;
in vec3 vCol;
in vec3 vNrm;
in vec3 vWorld;
in vec4 vLight;
in float vLocalY;
in vec3 vLoc;
flat in int vPart;
uniform float uNight;
uniform vec3 uSun;
uniform vec3 uSunCol;
uniform vec3 uSky;
uniform vec3 uGround;
uniform vec3 uFog;
uniform vec3 uCam;
uniform vec3 uView;
uniform float uFogR;
uniform float uTime;
uniform int uMode;
uniform float uAlpha;
uniform float uShadowSize;
uniform int uShadows;
uniform sampler2DShadow uShadow;
out vec4 o;
#ifdef LITE
in vec2 vNz;
#endif
${COMMON}
float shadow(){
  if (uShadows == 0) return 1.0;
  vec3 l = vLight.xyz / vLight.w * 0.5 + 0.5;
  if (l.x < 0.0 || l.x > 1.0 || l.y < 0.0 || l.y > 1.0 || l.z > 1.0) return 1.0;
  float t = 1.0 / uShadowSize, s = 0.0;
#ifdef LITE
  for (int i = 0; i < 4; i++) s += texture(uShadow, vec3(l.xy + vec2(float(i & 1) - 0.5, float(i >> 1) - 0.5) * t * 1.7, l.z - 0.0012));
  return s * 0.25;
#endif
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += texture(uShadow, vec3(l.xy + vec2(x, y) * t * 1.2, l.z - 0.0012));
  return s / 9.0;
}
vec3 grade(vec3 c){
  c = c / (1.0 + c * 0.3) * 1.22;
  float g = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(g), c, 1.04);
  return max(c, 0.0);
}
// 재질 무늬 (part 12~18). 무늬가 화면 점보다 잘아지면 서서히 없앤다 → 멀리서 자글거리거나 깜빡이지 않는다
float fadeTo(vec2 q){ vec2 w = fwidth(q); return 1.0 - smoothstep(0.3, 0.8, max(w.x, w.y)); }
vec3 material(vec3 c, int m){
  vec3 p = vLoc, g0 = abs(cross(dFdx(p), dFdy(p)));
  vec2 face = g0.y > max(g0.x, g0.z) ? p.xz : g0.x > g0.z ? p.zy : p.xy;   // 이 면 위의 좌표 (무늬가 비스듬히 늘어나지 않게)
  if (m <= 14) {                                  // 나무: 결 방향으로 길게 늘인 무늬 + 가는 결
    vec3 q = m == 12 ? p.yzx : m == 13 ? p.xzy : p.xyz;   // q.z = 결 방향
    vec2 a = vec2(q.x * 9.0 + q.y * 7.0, q.z * 0.9 + q.y * 0.6);
    float rings = vnoise(a) * 2.6;
    float g = 0.5 + 0.5 * sin((rings + q.x * 3.0 + q.y * 2.0) * 6.2831);
    vec2 f = vec2(q.x * 95.0 + q.y * 80.0, q.z * 5.0);
    float fine = mix(0.5, vnoise(f), fadeTo(f));
    return c * (1.0 + (g - 0.5) * 0.17 * fadeTo(a * 3.0) + (fine - 0.5) * 0.22);
  }
  if (m == 15) {                                  // 천: 씨실·날실
    vec2 a = face * 58.0;
    float f = fadeTo(a), w = 0.5 + 0.25 * sin(a.x * 6.2831) + 0.25 * sin(a.y * 6.2831);
    vec2 b = face * 5.0;
    return c * (1.0 + (w - 0.5) * 0.16 * f + (vnoise(b) - 0.5) * 0.13);
  }
  if (m == 17) {                                  // 돌: 얼룩과 알갱이
    vec2 a = face, b = a * 42.0;
    return c * (1.0 + (vnoise(a * 4.5) - 0.5) * 0.26 + (vnoise(b) - 0.5) * 0.2 * fadeTo(b));
  }
  return c;
}
void main(){
  if (uMode == 2) { o = vec4(0.0, 0.0, 0.0, uAlpha); return; }
  vec3 n = normalize(vNrm);
  if (!gl_FrontFacing && vPart != 6) n = -n;
  vec3 base = vCol;
  bool mtl = uMode == 0 && vPart >= 12;
  if (mtl) base = material(base, vPart);
  if (uMode == 4) {
#ifdef LITE
    float n1 = vNz.x, n2 = vNz.y;
#else
    float n1 = vnoise(vWorld.xz * 0.3), n2 = vnoise(vWorld.xz * 0.09 + 7.0);
#endif
    float nz = n1 * 0.55 + vnoise(vWorld.xz * 1.6) * 0.3 + vnoise(vWorld.xz * 6.0) * 0.15;
    base *= 0.8 + nz * 0.36;
    base = mix(base, base * vec3(0.82, 0.95, 0.78), smoothstep(0.55, 0.75, n2));
    float steep = 1.0 - smoothstep(0.6, 0.85, n.y);
    base = mix(base, vec3(0.5, 0.47, 0.43) * (0.85 + nz * 0.3), steep);
  }
  float sh = shadow();
  float d = max(dot(n, uSun), 0.0) * sh;
  float hemi = n.y * 0.5 + 0.5;
  vec3 amb = mix(uGround, uSky, hemi);
  float ao = (uMode == 0 && (vPart == 0 || vPart >= 12)) ? mix(0.68, 1.0, smoothstep(0.0, 0.6, vLocalY)) : 1.0;
  if (vPart == 6) ao = mix(0.8, 1.0, smoothstep(0.0, 0.35, vLocalY));
  vec3 col = base * (amb * ao + uSunCol * d);
  if (vPart == 8) col = base * (1.05 + uNight * 0.5);
  if (vPart == 9) col = mix(col, vec3(1.0, 0.78, 0.42) * 1.1, uNight * 0.85);
  // 윤기: 금속은 세게, 도자기·칠은 또렷하게, 나무·천은 은은하게
  if (mtl) {
    vec3 hv = normalize(uSun + uView);
    float nh = max(dot(n, hv), 0.0), fr = pow(1.0 - max(dot(n, uView), 0.0), 2.0);
    if (vPart == 16) col = col * 0.82 + base * (pow(nh, 26.0) * 1.5 * (0.35 + 0.65 * sh) + smoothstep(0.1, 0.9, n.y) * 0.18) * (uSunCol + uSky * 0.4) + base * uSky * fr * 0.7;
    else if (vPart == 18) col += (uSunCol * pow(nh, 60.0) * 0.55 * (0.4 + 0.6 * sh) + uSky * fr * 0.16);
    else if (vPart <= 14) col += uSunCol * pow(nh, 18.0) * 0.07 + base * uSky * fr * 0.12;
    else if (vPart == 15) col += base * uSky * fr * 0.3;
  }
  // 가장자리 빛 (윤곽이 살아나게)
  if (uMode == 0) { float rim = pow(1.0 - max(dot(n, uView), 0.0), 3.0); col += uSky * rim * 0.12; }
  float a = 1.0;
  if (uMode == 1) {
    float depth = clamp(vCol.r, 0.0, 1.0);
    vec3 shallow = vec3(0.30, 0.70, 0.70), deep = vec3(0.09, 0.30, 0.52);
    vec3 wc = mix(shallow, deep, smoothstep(0.0, 0.75, depth));
    float w1 = vnoise(vWorld.xz * 1.2 + vec2(uTime * 0.22, uTime * 0.15));
    float w2 = vnoise(vWorld.zx * 1.7 - vec2(uTime * 0.18, -uTime * 0.12));
    vec3 wn = normalize(vec3((w1 - 0.5) * 0.7, 1.0, (w2 - 0.5) * 0.7));
    vec3 h = normalize(uSun + uView);
    float spec = pow(max(dot(wn, h), 0.0), 80.0) * 1.2 * sh;
    float foamBand = vCol.g;
    float foam = foamBand * smoothstep(0.45, 0.8, vnoise(vWorld.xz * 3.0 + uTime * 0.5) * 0.6 + 0.4 * (0.5 + 0.5 * sin(uTime * 1.4 - depth * 30.0)));
    col = wc * (uSky * 0.75 + uSunCol * 0.5 * sh) * (0.9 + w1 * 0.2) + spec * vec3(1.0, 0.96, 0.85);
    col = mix(col, vec3(0.95), foam * 0.8);
    a = mix(0.62, 0.93, smoothstep(0.0, 0.45, depth));
    a = max(a, foam);
  }
  col = grade(col);
  float dist = length(vWorld.xz - uCam.xz);
  float f = smoothstep(uFogR * 0.72, uFogR * 1.2, dist);
  o = vec4(mix(col, uFog, f), a * uAlpha);
}`;

const SVS = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 aPos;
layout(location=3) in float aPart;
layout(location=4) in vec4 iA;
layout(location=5) in vec4 iB;
layout(location=6) in vec4 iC;
uniform mat4 uVP;
uniform float uTime;
${ANIM}
void main(){
  vec3 p = aPos;
  int part = int(aPart + 0.5);
  if (part >= 1 && part <= 4) { float piv; float a = limbAngle(part, iC, piv); p = rotX(p, a, piv); }
  if (part == 10 || part == 11) p = spinPart(part, p, iC, uTime);
  float c = cos(iA.w), s = sin(iA.w);
  p *= iB.w;
  p = vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z);
  vec3 w = p + iA.xyz;
  if (iC.w > 0.0) { float hk = clamp(aPos.y * 0.5, 0.0, 1.0) + 0.12; w.x += sin(uTime * 55.0) * iC.w * 0.1 * hk; w.z += cos(uTime * 47.0) * iC.w * 0.08 * hk; w.y -= iC.w * 0.03 * aPos.y; }
  if (part == 6) { float k = max(aPos.y - 0.5, 0.0); w.x += sin(uTime*1.6 + iA.x*0.7 + iA.z*0.4) * 0.045 * k; }
  gl_Position = uVP * vec4(w, 1.0);
}`;
const SFS = `#version 300 es
precision highp float;
out vec4 o;
void main(){ o = vec4(1.0); }`;

export const STRIDE = 10;

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.canvas = canvas;
    this.sprog = this.program(SVS, SFS);
    this.progs = {};
    this.setLite(false);
    this.su = { uVP: gl.getUniformLocation(this.sprog, 'uVP'), uTime: gl.getUniformLocation(this.sprog, 'uTime') };
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    this.maxDpr = 8; // 해상도는 절대 낮추지 않는다 (기기 픽셀 그대로)
    this.shadows = true;
    this.setShadowSize(2048);
    this.light = { sun: [0.5, 0.8, 0.3], sunCol: [0.85, 0.8, 0.7], sky: [0.55, 0.6, 0.68], ground: [0.32, 0.3, 0.26], fog: [0.62, 0.72, 0.8], clear: [0.62, 0.72, 0.8] };
    this.lvp = new Float32Array(16);
  }

  // 본 셰이더 고르기 (쓸 때 한 번만 만든다)
  setLite(on) {
    const gl = this.gl, k = on ? 'lite' : 'full';
    if (!this.progs[k]) {
      const prog = this.program(VS(on), FS(on)), u = {};
      for (const n of ['uVP', 'uLVP', 'uTime', 'uMode', 'uSun', 'uSunCol', 'uSky', 'uGround', 'uFog', 'uCam', 'uView', 'uFogR', 'uAlpha', 'uShadowSize', 'uShadows', 'uShadow', 'uNight']) u[n] = gl.getUniformLocation(prog, n);
      this.progs[k] = { prog, u };
    }
    this.lite = on;
    this.prog = this.progs[k].prog; this.u = this.progs[k].u;
  }

  setShadowSize(size) {
    if (this.ssize === size) return;
    const gl = this.gl;
    for (const q of [this.smain, this.sstat]) if (q) { gl.deleteTexture(q.tex); gl.deleteFramebuffer(q.fb); }
    this.ssize = size;
    this.smain = this.shadowTarget(size); this.sstat = null;   // sstat: 안 움직이는 것만 그려 둔 그림자 (밸런스 모드에서 처음 쓸 때 만든다)
    this.stex = this.smain.tex; this.sfb = this.smain.fb;
    this.shadowGen = (this.shadowGen || 0) + 1;
  }
  shadowTarget(size) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fb };
  }

  program(vs, fs) {
    const gl = this.gl;
    const mk = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  mesh(geo, maxInstances = 1) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, geo, gl.STATIC_DRAW);
    const F = STRIDE * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, F, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, F, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, F, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, F, 36);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ib);
    const cap = Math.max(1, maxInstances);
    gl.bufferData(gl.ARRAY_BUFFER, cap * 48, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(4 + i);
      gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 48, i * 16);
      gl.vertexAttribDivisor(4 + i, 1);
    }
    gl.bindVertexArray(null);
    return { vao, vb, ib, verts: geo.length / STRIDE, cap, count: 0, data: new Float32Array(cap * 12), gpuCap: cap };
  }

  begin(m) { m.count = 0; }
  add(m, x, y, z, rot, r, g, b, s, c0 = 0, c1 = 0, c2 = 0, c3 = 0) {
    if (m.count >= m.cap) {
      m.cap *= 2;
      const nd = new Float32Array(m.cap * 12); nd.set(m.data); m.data = nd;
    }
    const o = m.count * 12, d = m.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = rot;
    d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = s;
    d[o + 8] = c0; d[o + 9] = c1; d[o + 10] = c2; d[o + 11] = c3;
    m.count++;
  }
  upload(m) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, m.ib);
    if (m.gpuCap < m.cap) { gl.bufferData(gl.ARRAY_BUFFER, m.cap * 48, gl.DYNAMIC_DRAW); m.gpuCap = m.cap; }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.data, 0, m.count * 12);
  }
  single(m) { this.begin(m); this.add(m, 0, 0, 0, 0, 1, 1, 1, 1); this.upload(m); }
  free(m) { const gl = this.gl; gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); gl.deleteVertexArray(m.vao); }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    const w = Math.floor(this.canvas.clientWidth * dpr), h = Math.floor(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  shadowBegin(cam, time, still = false) {
    const gl = this.gl;
    const sun = this.light.sun;
    const R = cam.fogR * 0.8 + 3;
    const texel = (2 * R) / this.ssize;
    const right = norm(cross([0, 1, 0], sun));
    const up = cross(sun, right);
    let tx = cam.tx, tz = cam.tz;
    const pr = tx * right[0] + tz * right[2], pu = tx * up[0] + tz * up[2];
    const sr = Math.round(pr / texel) * texel - pr, su = Math.round(pu / texel) * texel - pu;
    tx += right[0] * sr + up[0] * su; tz += right[2] * sr + up[2] * su;
    const eye = [tx + sun[0] * 70, sun[1] * 70, tz + sun[2] * 70];
    mul(this.lvp, ortho(-R, R, -R, R, 1, 170), lookAt(eye, [tx, 0, tz], [0, 1, 0]));
    if (still && !this.sstat) this.sstat = this.shadowTarget(this.ssize);
    this.shadowPass(still ? this.sstat.fb : this.sfb, time);
    gl.clear(gl.DEPTH_BUFFER_BIT);
  }
  // 그려 둔 안 움직이는 그림자를 복사하고, 그 위에 움직이는 것만 더 그린다
  shadowResume(time) {
    const gl = this.gl, n = this.ssize;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.sstat.fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.sfb);
    gl.blitFramebuffer(0, 0, n, n, 0, 0, n, n, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    this.shadowPass(this.sfb, time);
  }
  shadowPass(fb, time) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, this.ssize, this.ssize);
    gl.useProgram(this.sprog);
    gl.uniformMatrix4fv(this.su.uVP, false, this.lvp);
    gl.uniform1f(this.su.uTime, time);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    gl.disable(gl.CULL_FACE);
  }
  shadowDraw(m) {
    if (!m || !m.count) return;
    const gl = this.gl;
    gl.bindVertexArray(m.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, m.verts, m.count);
  }
  shadowEnd() {
    const gl = this.gl;
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.enable(gl.CULL_FACE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  frame(cam, time) {
    const gl = this.gl;
    const L = this.light;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(L.clear[0], L.clear[1], L.clear[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.u.uVP, false, cam.vp);
    gl.uniformMatrix4fv(this.u.uLVP, false, this.lvp);
    gl.uniform1f(this.u.uTime, time);
    gl.uniform3fv(this.u.uSun, L.sun);
    gl.uniform3fv(this.u.uSunCol, L.sunCol);
    gl.uniform3fv(this.u.uSky, L.sky);
    gl.uniform3fv(this.u.uGround, L.ground);
    gl.uniform3fv(this.u.uFog, L.fog);
    gl.uniform3f(this.u.uCam, cam.tx, 0, cam.tz);
    gl.uniform3fv(this.u.uView, cam.dir());
    gl.uniform1f(this.u.uFogR, cam.fogR);
    gl.uniform1f(this.u.uAlpha, 1);
    gl.uniform1i(this.u.uMode, 0);
    gl.uniform1f(this.u.uShadowSize, this.ssize);
    gl.uniform1i(this.u.uShadows, this.shadows ? 1 : 0);
    gl.uniform1f(this.u.uNight, L.night || 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.stex);
    gl.uniform1i(this.u.uShadow, 0);
  }

  // 같은 화면 안에서 빛만 바꾸기 (바깥을 그린 뒤 건물 안을 실내 빛으로)
  useLight(L, cam, shadows) {
    const gl = this.gl;
    gl.uniform3fv(this.u.uSun, L.sun);
    gl.uniform3fv(this.u.uSunCol, L.sunCol);
    gl.uniform3fv(this.u.uSky, L.sky);
    gl.uniform3fv(this.u.uGround, L.ground);
    gl.uniform3fv(this.u.uFog, L.fog);
    gl.uniform1f(this.u.uNight, L.night || 0);
    gl.uniform1i(this.u.uShadows, shadows ? 1 : 0);
    if (cam) { gl.uniform3f(this.u.uCam, cam.tx, 0, cam.tz); gl.uniform1f(this.u.uFogR, cam.fogR); }
  }

  draw(m, mode = 0, alpha = 1, cull = true, lift = false) {
    if (!m || !m.count) return;
    const gl = this.gl;
    gl.uniform1i(this.u.uMode, mode);
    gl.uniform1f(this.u.uAlpha, alpha);
    const blend = mode === 1 || mode === 2 || alpha < 1;
    if (blend) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); }
    if (mode === 2 || lift) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -24); }
    if (!cull) gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(m.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, m.verts, m.count);
    if (!cull) gl.enable(gl.CULL_FACE);
    if (mode === 2 || lift) gl.disable(gl.POLYGON_OFFSET_FILL);
    if (blend) { gl.disable(gl.BLEND); gl.depthMask(true); }
  }
}

// ---------- 카메라 (등각 직교) ----------
export class Camera {
  constructor() {
    this.tx = 256; this.tz = 256; this.ty = 0;
    this.zoom = 9;
    this.yaw = Math.PI / 4;
    this.pitch = 0.74;
    this.vp = new Float32Array(16);
    this.aspect = 1;
    this.fogR = 40;
  }
  dir() {
    const cp = Math.cos(this.pitch);
    return [Math.cos(this.yaw) * cp, Math.sin(this.pitch), Math.sin(this.yaw) * cp];
  }
  update(w, h) {
    this.aspect = w / h;
    const d = this.dir();
    const dist = 80;
    const eye = [this.tx + d[0] * dist, this.ty + d[1] * dist, this.tz + d[2] * dist];
    const view = lookAt(eye, [this.tx, this.ty, this.tz], [0, 1, 0]);
    const hh = this.zoom, hw = hh * this.aspect;
    mul(this.vp, ortho(-hw, hw, -hh, hh, 1, 220), view);
    this.eye = eye;
    this.fogR = Math.hypot(hw, hh) * 1.3 + 6;
  }
  pick(px, py, w, h, groundY = 0) {
    const nx = (px / w) * 2 - 1, ny = 1 - (py / h) * 2;
    const d = this.dir();
    const f = [-d[0], -d[1], -d[2]];
    const right = norm(cross(f, [0, 1, 0]));
    const up = cross(right, f);
    const hh = this.zoom, hw = hh * this.aspect;
    const o = [
      this.eye[0] + right[0] * nx * hw + up[0] * ny * hh,
      this.eye[1] + right[1] * nx * hw + up[1] * ny * hh,
      this.eye[2] + right[2] * nx * hw + up[2] * ny * hh,
    ];
    const t = (groundY - o[1]) / f[1];
    return { x: o[0] + f[0] * t, z: o[2] + f[2] * t };
  }
  project(x, y, z, w, h) {
    const m = this.vp;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    return { x: (cx / cw * 0.5 + 0.5) * w, y: (1 - (cy / cw * 0.5 + 0.5)) * h };
  }
}

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
export function lookAt(eye, at, up) {
  const z = norm(sub(eye, at)), x = norm(cross(up, z)), y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}
function ortho(l, r, b, t, n, f) {
  return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]);
}
export function mul(out, a, b) {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k];
    out[i * 4 + j] = s;
  }
  return out;
}
