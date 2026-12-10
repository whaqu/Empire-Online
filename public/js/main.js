// Empire Online 클라이언트 진입점
import { WORLD, PLAYER, USAGE } from '../shared/data.js';
import { tileAt, T, posAt, CENTER } from '../shared/world.js';
import { Renderer, Camera } from './gl.js';
import { Scene } from './scene.js';
import { Net } from './net.js';
import { S, apply, now } from './state.js';
import { UI } from './ui.js';
import { groundH } from './terrain.js';

const $ = (id) => document.getElementById(id);
const canvas = $('c');
let r;
try { r = new Renderer(canvas); } catch (e) {
  console.error(e);
  document.body.innerHTML = '<p style="padding:30px;color:#fff">이 브라우저는 WebGL2를 지원하지 않아요. 최신 Chrome·Edge·Safari로 열어 주세요.</p>';
  throw e;
}
const cam = new Camera();
const q = new URLSearchParams(location.search);
if (q.get('low') === '1') { r.shadows = false; r.maxDpr = 1; }
cam.tx = CENTER.x; cam.tz = CENTER.y + 6;
const scene = new Scene(r);
cam.canvasSize = { w: 1, h: 1 };
cam.pan = { x: 0, y: 0 };
cam.panTo = (x, y) => {
  const me = S.players.get(S.you);
  const p = me && me.mv ? posAt(me.mv, now()) : { x: cam.tx, y: cam.tz };
  cam.pan.x = x - p.x; cam.pan.y = y - p.y;
};

const net = new Net((m) => { apply(m); ui.onMsg(m); }, (st) => {
  const el = $('conn');
  const txt = { connecting: '연결 중…', closed: '연결이 끊겼어요. 다시 연결하는 중…', paused: '잠시 쉬는 중 (탭으로 돌아오면 다시 연결)', replaced: '다른 창에서 접속해서 이 창은 끊겼어요.', full: '오늘 서버 사용량 한도에 가까워 입장이 잠시 막혔어요. 한국 시간 오전 9시에 풀려요.' }[st];
  el.textContent = txt || '';
  el.classList.toggle('hidden', st === 'open' || st === 'connecting' && !S.you);
});
const ui = new UI(net, scene, cam);

// 미니맵 바탕 (타일 색)
const MINI = { [T.WATER]: [52, 104, 150], [T.SAND]: [222, 205, 150], [T.GRASS]: [120, 176, 86], [T.FOREST]: [62, 118, 52], [T.TOWN]: [230, 220, 190], [T.ROCKY]: [160, 152, 130], [T.MOUNT]: [120, 112, 104] };
setTimeout(() => ui.buildMiniBase((x, y) => MINI[tileAt(x, y)]), 50);

// ---------- 시작 ----------
function token() {
  let t = localStorage.getItem('eo_token');
  if (!t || !/^[a-f0-9]{32}$/.test(t)) {
    const b = new Uint8Array(16); crypto.getRandomValues(b);
    t = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    localStorage.setItem('eo_token', t);
  }
  return t;
}
$('nameinput').value = localStorage.getItem('eo_name') || '';
function start() {
  const name = $('nameinput').value.trim().slice(0, PLAYER.nameMax);
  if (!name) { $('introerr').textContent = '이름을 적어 주세요.'; return; }
  localStorage.setItem('eo_name', name);
  $('intro').classList.add('hidden');
  net.connect({ t: 'hello', token: token(), name });
}
$('startbtn').addEventListener('click', start);
$('nameinput').addEventListener('keydown', (e) => { if (e.key === 'Enter') start(); e.stopPropagation(); });
if (new URLSearchParams(location.search).has('auto') && $('nameinput').value) start();

// ---------- 입력 ----------
const pointers = new Map();
let drag = null, pinch = null;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: cam.zoom };
    drag = null;
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    cam.zoom = Math.max(6, Math.min(30, pinch.zoom * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y))));
    return;
  }
  if (!drag) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true;
  if (drag.moved) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const a = cam.pick(drag.x, drag.y, w, h), b = cam.pick(e.clientX, e.clientY, w, h);
    cam.pan.x -= b.x - a.x; cam.pan.y -= b.z - a.z;
    drag.x = e.clientX; drag.y = e.clientY;
  }
});
const endPointer = (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (drag && !drag.moved && e.type === 'pointerup' && S.you) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    // 땅 높이를 반영해 두 번 보정
    let p = cam.pick(e.clientX, e.clientY, w, h, 0);
    for (let i = 0; i < 2; i++) p = cam.pick(e.clientX, e.clientY, w, h, groundH(p.x, p.z));
    ui.tap(p.x, p.z);
    cam.pan.x *= 0.5; cam.pan.y *= 0.5;
  }
  drag = null;
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.zoom = Math.max(6, Math.min(30, cam.zoom * Math.exp(e.deltaY * 0.0012))); }, { passive: false });

const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  keys.add(k);
  if (k === 'b' || k === 'i') ui.open('bag');
  else if (k === 'n') ui.open('nation');
  else if (k === 'm') ui.open('army');
  else if (k === 'enter') { ui.open('chat'); e.preventDefault(); }
  else if (k === 'escape') ui.close();
  else if (k === ' ') { if (S.players.get(S.you)?.g != null) net.send({ t: 'stop' }); }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
let lastKeyMove = 0, keyMoving = false;
function keyMove(t) {
  let fx = 0, fy = 0;
  if (keys.has('w') || keys.has('arrowup')) fy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) fy += 1;
  if (keys.has('a') || keys.has('arrowleft')) fx -= 1;
  if (keys.has('d') || keys.has('arrowright')) fx += 1;
  const me = S.players.get(S.you);
  if (!me || !me.mv) return;
  const minMs = S.slow ? USAGE.moveMinMsSlow : 320;
  if (!fx && !fy) {
    if (keyMoving) { keyMoving = false; const p = posAt(me.mv, now()); net.send({ t: 'move', x: p.x, y: p.y }); }
    return;
  }
  if (t - lastKeyMove < minMs) return;
  lastKeyMove = t;
  keyMoving = true;
  // 화면 위쪽 = 카메라 앞쪽
  const fwd = [-Math.cos(cam.yaw), -Math.sin(cam.yaw)], right = [Math.sin(cam.yaw), -Math.cos(cam.yaw)];
  let dx = fwd[0] * -fy + right[0] * fx, dz = fwd[1] * -fy + right[1] * fx;
  const l = Math.hypot(dx, dz); dx /= l; dz /= l;
  const p = posAt(me.mv, now());
  const ahead = PLAYER.speed * (minMs / 1000) * 2.2 + 1;
  net.send({ t: 'move', x: p.x + dx * ahead, y: p.y + dz * ahead });
  cam.pan.x *= 0.5; cam.pan.y *= 0.5;
}

// ---------- 낮과 밤 (20분 주기) ----------
function lighting(t) {
  const ph = window.__phase !== undefined ? window.__phase : (Date.now() / 1000 / 1200) % 1;
  const day = 0.5 + 0.5 * Math.cos((ph - 0.25) * Math.PI * 2); // 1=정오
  const k = Math.max(0.25, Math.min(1, day * 1.3));
  const warm = Math.max(0, 1 - Math.abs(day - 0.35) * 4); // 해질녘 노을
  const L = r.light;
  const az = Math.PI * 1.08 + Math.sin(ph * Math.PI * 2) * 0.45; // 하루 동안 조금 돌아감
  const el = 0.5 + 0.55 * k;
  const sun = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
  const sl = Math.hypot(...sun); L.sun = sun.map((v) => v / sl);
  L.sunCol = [0.68 * k + warm * 0.22, 0.62 * k + warm * 0.07, 0.52 * k];
  L.sky = [0.3 + 0.14 * k, 0.33 + 0.14 * k, 0.42 + 0.1 * k];
  L.ground = [0.2 * k + 0.08, 0.19 * k + 0.08, 0.17 * k + 0.12];
  const fog = [0.5 + 0.2 * k + warm * 0.15, 0.58 + 0.17 * k + warm * 0.03, 0.72 + 0.1 * k];
  L.fog = fog; L.clear = fog;
  L.night = Math.max(0, Math.min(1, (0.55 - day) * 2.2));
}

// ---------- 성능: 느리면 해상도 낮춤 ----------
let frames = 0, slowFrames = 0, perfChecked = false;
r.maxDpr = Math.min(2, window.devicePixelRatio || 1);

// ---------- 루프 ----------
let last = performance.now();
let uiTimer = 0, miniTimer = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (ts - last) / 1000);
  last = ts;
  if (!perfChecked && S.you) {
    frames++;
    if (dt > 0.024) slowFrames++;
    if (frames === 120) { perfChecked = true; if (slowFrames > 50) { r.maxDpr = 1; r.setShadowSize(1024); } if (slowFrames > 90) { r.shadows = false; } }
  }
  r.resize();
  const w = canvas.width, h = canvas.height;
  cam.canvasSize = { w: canvas.clientWidth, h: canvas.clientHeight };
  keyMove(ts);
  const me = S.players.get(S.you);
  if (me && me.sx !== undefined) {
    const pos = posAt(me.mv, now());
    if (pos.moving) { cam.pan.x *= 1 - Math.min(1, dt * 2); cam.pan.y *= 1 - Math.min(1, dt * 2); }
    const tx = me.sx + cam.pan.x, tz = me.sy + cam.pan.y;
    const k = Math.min(1, dt * 6);
    cam.tx += (tx - cam.tx) * k; cam.tz += (tz - cam.tz) * k;
  } else if (!S.you) {
    cam.tx = CENTER.x + Math.sin(ts / 9000) * 30; cam.tz = CENTER.y + Math.cos(ts / 9000) * 30;
  }
  cam.tx = Math.max(0, Math.min(WORLD.size, cam.tx)); cam.tz = Math.max(0, Math.min(WORLD.size, cam.tz));
  cam.update(w, h);
  lighting(ts);
  scene.render(cam, ts / 1000, dt);
  if (S.you) {
    ui.tick();
    ui.updateLabels();
    uiTimer += dt; miniTimer += dt;
    if (uiTimer > 0.25) { uiTimer = 0; ui.updateHud(); ui.renderCtx(); if (ui.panel) ui.renderPanel(false); }
    if (miniTimer > 1) { miniTimer = 0; ui.drawMini(); }
  }
}
requestAnimationFrame(loop);
window.__eo = { S, cam, scene, ui, net };
