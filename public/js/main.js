// Empire Online 클라이언트 진입점
import { rideView, riderSpot, walkCar, trainTick, inCar } from './trainride.js';
import { SEATS } from '../shared/rail.js';
import './nozoom.js';
import { layoutUI, overlaps } from './layout.js';
import { WORLD, PLAYER, USAGE, BUILD_MOVE } from '../shared/data.js';
import { tileAt, T, posAt, clipMove, setBlocker, CENTER, parcelIndex, parcelOrigin, PARCELS_PER_ROW } from '../shared/world.js';
import { isWalkin, walkinGeo, headOf } from '../shared/interior.js';
import { unpackBlock, regionOrigin } from '../shared/freebuild.js';
import { WALKIN, FREEBUILD, BUILDINGS } from '../shared/data.js';
import { lookAt, mul } from './gl.js';
import { Renderer, Camera } from './gl.js';
import { Scene, setFpPoly } from './scene.js';
import { Net } from './net.js';
import { S, apply, now } from './state.js';
import { UI, applyQuality } from './ui.js';
import { banner } from './fx.js';
import { groundH } from './terrain.js';
import { Interior } from './interior.js';
import { stepMove } from './walk.js';
import { speedAt } from '../shared/travel.js';
import { FreeBuild } from './fbedit.js';

const $ = (id) => document.getElementById(id);
const canvas = $('c');
let r;
try { r = new Renderer(canvas); } catch (e) {
  console.error(e);
  document.body.innerHTML = '<p style="padding:30px;color:#fff">이 브라우저는 WebGL2를 지원하지 않아요. 최신 Chrome·Edge·Safari로 열어 주세요.</p>';
  throw e;
}
setBlocker(S.parcels);   // 건물은 통과할 수 없다 (서버와 같은 규칙)
const cam = new Camera();
const OUT = r.light;   // 바깥 빛 (실내에 있어도 계속 시간에 따라 바뀜)
const q = new URLSearchParams(location.search);

cam.tx = CENTER.x; cam.tz = CENTER.y + 6;
const scene = new Scene(r);
scene.setBalance(localStorage.getItem('eo_balance') === '1');
scene.r = r;
cam.canvasSize = { w: 1, h: 1 };
cam.pan = { x: 0, y: 0 };
cam.panTo = (x, y) => {
  const me = S.players.get(S.you);
  const p = me && me.mv ? posAt(me.mv, now()) : { x: cam.tx, y: cam.tz };
  cam.pan.x = x - p.x; cam.pan.y = y - p.y;
};

let inter = null, fb = null;
const busy = () => (inter && inter.active) || (fb && fb.active);
const net = new Net((m) => { apply(m); ui.onMsg(m); if (inter) inter.onMsg(m); if (fb) fb.onMsg(m); }, (st) => {
  const el = $('conn');
  const txt = { connecting: '연결 중…', closed: '연결이 끊겼어요. 다시 연결하는 중…', paused: '잠시 쉬는 중 (탭으로 돌아오면 다시 연결)', replaced: '다른 창에서 접속해서 이 창은 끊겼어요.', full: '오늘 서버 사용량 한도에 가까워 입장이 잠시 막혔어요. 한국 시간 오전 9시에 풀려요.' }[st];
  el.textContent = txt || '';
  el.classList.toggle('hidden', st === 'open' || st === 'connecting' && !S.you);
});
const ui = new UI(net, scene, cam);
// 다른 탭에 가 있어도 끊으면 안 되는 일: 채집, 저장 전인 자유 건축·꾸미기, 건설·공장 만들기
net.busy = () => { const me = S.players.get(S.you); return !!((me && me.g != null) || (fb && fb.active) || (inter && inter.ed) || ui.bm.active || ui.fxe.active || ui.pm.active); };
ui.facing = () => { const Y = moveYaw(); return { dx: +(-Math.cos(Y)).toFixed(3), dy: +(-Math.sin(Y)).toFixed(3) }; };   // 묘목 심기: 바라보는 쪽
applyQuality(r);   // 화질 설정 (기본: 부드럽게)

// 미니맵 바탕 (타일 색)
const MINI = { [T.WATER]: [52, 104, 150], [T.SAND]: [222, 205, 150], [T.GRASS]: [120, 176, 86], [T.FOREST]: [62, 118, 52], [T.TOWN]: [230, 220, 190], [T.ROCKY]: [160, 152, 130], [T.MOUNT]: [120, 112, 104] };
setTimeout(() => ui.buildMiniBase((x, y) => MINI[tileAt(x, y)]), 50);

// ---------- 로그인 ----------
// 저장된 토큰이 있으면 자동 로그인, 없거나 만료면 이름·비밀번호 입력
const savedToken = () => { const t = localStorage.getItem('eo_session'); return t && /^[a-f0-9]{32}$/.test(t) ? t : null; };
function showLogin(err) {
  $('intro').classList.remove('hidden');
  $('introerr').textContent = err || '';
  $('startbtn').disabled = false;
  setTimeout(() => ($('nameinput').value ? $('pwinput') : $('nameinput')).focus(), 50);
}
$('nameinput').value = localStorage.getItem('eo_name') || '';
function login() {
  const name = $('nameinput').value.trim().slice(0, PLAYER.nameMax);
  const pw = $('pwinput').value;
  if (name.length < 2) return showLogin('이름은 2글자 이상이에요.');
  if (pw.length < 4) return showLogin('비밀번호는 4글자 이상이에요.');
  localStorage.setItem('eo_name', name);
  $('startbtn').disabled = true;
  $('introerr').textContent = '';
  net.pendingLogin = { t: 'login', name, pw };
  if (net.ws && net.ws.readyState === 1) net.send(net.pendingLogin);
  else net.connect({ t: 'hello', token: savedToken() || '0'.repeat(32) });
}
$('loginform').addEventListener('submit', (e) => { e.preventDefault(); login(); });
for (const id of ['nameinput', 'pwinput']) $(id).addEventListener('keydown', (e) => e.stopPropagation());
net.onAuth = (m) => {
  // 서버가 로그인 요청: 입력 대기 중이면 보내고, 아니면 화면 띄움
  if (net.pendingLogin && !m.err) { net.send(net.pendingLogin); return; }
  net.pendingLogin = null;
  showLogin(m.err);
};
net.onSession = (m) => {
  localStorage.setItem('eo_session', m.token);
  net.hello = { t: 'hello', token: m.token };
  net.pendingLogin = null;
  $('pwinput').value = '';
  $('intro').classList.add('hidden');
};
net.onDeleted = () => { localStorage.removeItem('eo_session'); };
ui.logout = () => {
  net.send({ t: 'logout', token: savedToken() });
  localStorage.removeItem('eo_session');
  net.hello = { t: 'hello', token: '0'.repeat(32) };
  setTimeout(() => location.reload(), 300);
};
if (savedToken()) { $('intro').classList.add('hidden'); net.connect({ t: 'hello', token: savedToken() }); }
else showLogin();
const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (TOUCH) { document.body.classList.add('touch'); $('keyhelp').textContent = '이동: 왼쪽 아래 조이스틱 · 화면 끌기: 둘러보기 · 두 손가락: 확대'; }

// ---------- 입력 ----------
const pointers = new Map();
let drag = null, pinch = null, hold = 0;
// 화면의 점 → 땅 위치 (땅 높이를 반영해 두 번 보정)
function groundPick(cx, cy) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  let p = cam.pick(cx, cy, w, h, 0);
  for (let i = 0; i < 2; i++) p = cam.pick(cx, cy, w, h, groundH(p.x, p.z));
  return p;
}
// 상점·군사 건물을 꾹 누르면 들어 올린다
function startHold(e) {
  clearTimeout(hold);
  if (fp.on || ui.pm.active || ui.bm.active || ui.cmd.active) return;
  const d = drag;
  hold = setTimeout(() => {
    if (drag !== d || d.moved || pointers.size !== 1) return;
    // 공장 기계를 꾹 누르면 들어서 옮긴다 (공장 화면 밖에서는 화면부터 연다)
    const p = groundPick(e.clientX, e.clientY);
    if ((ui.fxe.active || (!ui.mover.active && ui.tapMachine(p.x, p.z))) && ui.fxe.lift(p.x, p.z)) { d.belt = true; d.moved = d.carry = true; return; }
    if (ui.fxe.active) return;
    if (drag === d && !d.moved && pointers.size === 1 && ui.mover.lift(e.clientX, e.clientY, cam, canvas.clientWidth, canvas.clientHeight)) d.lifted = true;
  }, BUILD_MOVE.holdMs);
}
canvas.addEventListener('pointerdown', (e) => {
  if (busy()) return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) { drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; startHold(e);
    if (!fp.on && ui.fxe.canDrag()) { const p = groundPick(e.clientX, e.clientY); drag.belt = ui.fxe.dragStart(p.x, p.z); } }
  else if (drag && drag.belt) { ui.fxe.dragEnd(false); drag.belt = false; }   // 두 손가락이면 깔기 취소
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: cam.zoom };
    drag = null;
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (busy()) return;
  // 공장 만들기: 마우스가 가리키는 칸에 미리보기
  if ((ui.pm.active || ui.fxe.active || ui.bm.active) && !pointers.size) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    let p = cam.pick(e.clientX, e.clientY, w, h, 0);
    for (let i = 0; i < 2; i++) p = cam.pick(e.clientX, e.clientY, w, h, groundH(p.x, p.z));
    if (ui.pm.active) ui.pm.hover(p.x, p.z); else if (ui.fxe.active) ui.fxe.hover(p.x, p.z); else ui.bm.hover(p.x, p.z);
  }
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    cam.zoom = Math.max(6, Math.min(30, pinch.zoom * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y))));
    return;
  }
  if (!drag) return;
  if (drag.belt) {   // 컨베이어 끌어서 깔기: 화면은 그대로
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) { drag.moved = true; const p = groundPick(e.clientX, e.clientY); ui.fxe.dragTo(p.x, p.z); }
    return;
  }
  if (drag.lifted) {   // 든 채로 끌기: 화면은 그대로, 놓을 자리만 따라온다
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) { const p = groundPick(e.clientX, e.clientY); ui.mover.aim(p.x, p.z); }
    return;
  }
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true;
  if (drag.moved && fp.on) {
    fp.yaw += (e.clientX - drag.x) * 0.0045;
    fp.pitch = Math.max(-1.2, Math.min(1.1, fp.pitch - (e.clientY - drag.y) * 0.0045));
    drag.x = e.clientX; drag.y = e.clientY;
    return;
  }
  if (drag.moved) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const a = cam.pick(drag.x, drag.y, w, h), b = cam.pick(e.clientX, e.clientY, w, h);
    cam.pan.x -= b.x - a.x; cam.pan.y -= b.z - a.z;
    drag.x = e.clientX; drag.y = e.clientY;
  }
});
const endPointer = (e) => {
  if (!pointers.has(e.pointerId)) return;
  clearTimeout(hold);
  // 한 칸에서 떼면 그냥 누르기로 처리
  if (drag && drag.belt) { const laid = ui.fxe.dragEnd(e.type === 'pointerup'); if (!laid && !drag.carry && e.type === 'pointerup') drag.moved = false; drag.belt = false; }
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (drag && !drag.moved && !drag.lifted && e.type === 'pointerup' && S.you && document.pointerLockElement !== canvas) {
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
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (busy()) return; cam.zoom = Math.max(6, Math.min(30, cam.zoom * Math.exp(e.deltaY * 0.0012))); }, { passive: false });

const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === 'tab') { e.preventDefault(); if (!e.repeat) ui.showTab(true); return; }
  keys.add(k);
  if (k === 'b' || k === 'i') ui.open('bag');
  else if (k === 'n') ui.open('nation');
  else if (k === 'm') ui.open('army');
  else if (k === 'enter') { ui.open('chat'); e.preventDefault(); }
  else if (k === 'escape') ui.close();
  else if (k === ' ') { if (S.players.get(S.you)?.g != null) net.send({ t: 'stop' }); }
});
window.addEventListener('keyup', (e) => { if (e.key === 'Tab') ui.showTab(false); keys.delete(e.key.toLowerCase()); });
window.addEventListener('blur', () => { keys.clear(); ui.showTab(false); });
// ---------- 방향 이동 (WASD / 조이스틱) ----------
// 방향이 바뀔 때만 멀리 있는 목표를 보낸다 → 메시지가 아주 적다 (서버 한도 절약)
const joy = { x: 0, y: 0, on: false };
let sentDir = null, sentYaw = 0, lastSteer = 0;
let self = null, lastT = 0, sentHead = 0;   // 걷는 동안의 내 위치 {x,y} (프레임마다 직접 옮김)
function dirVec(d) {
  const sa = d * (Math.PI / 8), sx = Math.cos(sa), sy = Math.sin(sa);
  const Y = moveYaw();
  const fwd = [-Math.cos(Y), -Math.sin(Y)], right = [Math.sin(Y), -Math.cos(Y)];
  return [fwd[0] * -sy + right[0] * sx, fwd[1] * -sy + right[1] * sx];
}
function wantedDir() {
  let fx = 0, fy = 0;
  if (keys.has('w') || keys.has('arrowup')) fy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) fy += 1;
  if (keys.has('a') || keys.has('arrowleft')) fx -= 1;
  if (keys.has('d') || keys.has('arrowright')) fx += 1;
  if (joy.on && Math.hypot(joy.x, joy.y) > 0.28) { fx = joy.x; fy = joy.y; }
  if (!fx && !fy) return null;
  const sa = Math.atan2(fy, fx);
  return Math.round(sa / (Math.PI / 8)) & 15;   // 16방향
}
// 이동은 브라우저가 바로 처리한다(입력 즉시 움직임). 서버에는 방향이 바뀔 때와
// 움직이는 동안 1초마다 현재 위치(px,py)를 보내 검증·저장한다.
function steer(t) {
  const me = S.players.get(S.you);
  const dt = Math.min(0.1, Math.max(0, (t - lastT) / 1000));   // 화면이 그려지는 시각 기준 → 걸음이 고르다
  lastT = t;
  if (!me || !me.mv) return;
  let d = wantedDir();
  const tn = now();
  if (me.tr) { self = null; sentDir = null; S.self = null; walkCar(ui, d === null ? null : dirVec(d), dt); return; }   // 기차 타는 중: 객차 안에서 걷기
  if (me.mv.sh && posAt(me.mv, tn).moving) { self = null; sentDir = null; S.self = null; return; }   // 배 타고 가는 중
  if (self && me.mv !== self.mv) self = null;   // 서버가 자리를 바로잡았거나 순간이동 → 거기서부터
  const p = self || posAt(me.mv, tn);
  S.self = null;
  const sp = S.me && S.me.rd && S.me.rd.on ? speedAt(S.me.rd.k, p.x, p.y, S.you, S.me.n, S.parcels, S.nations) : PLAYER.speed;   // 말 타면 빠르게
  const holdMs = 1500;   // 이 시간 동안은 서버가 되돌려 보내는 내 이동을 무시
  if (d === null) {
    if (sentDir === null && !self) return;
    // 입력이 끝남 → 그 자리에서 바로 멈추고 위치를 저장
    me.mv = { fx: p.x, fy: p.y, tx: p.x, ty: p.y, t0: tn, sp };
    net.send({ t: 'move', x: +p.x.toFixed(2), y: +p.y.toFixed(2), px: +p.x.toFixed(2), py: +p.y.toFixed(2), stop: 1 });
    sentDir = null; self = null; lastSteer = t;
    S.steerUntil = performance.now() + holdMs;
    return;
  }
  const [dx, dz] = dirVec(d);
  const to = stepMove(p.x, p.y, dx, dz, sp * (self ? dt : Math.min(dt, 0.02)), !!(S.me && S.me.boat));
  const moved = Math.hypot(to.x - p.x, to.y - p.y);
  // 실제로 가는 방향 (벽을 따라 갈 때는 누른 방향과 다르다)
  const hx = moved > 1e-4 ? (to.x - p.x) / moved : dx, hz = moved > 1e-4 ? (to.y - p.y) / moved : dz;
  const head = Math.atan2(hz, hx);
  me.mv = { fx: to.x, fy: to.y, tx: to.x + hx * 0.5, ty: to.y + hz * 0.5, t0: tn, sp };
  self = { x: to.x, y: to.y, mv: me.mv };
  S.self = { x: to.x, y: to.y, moving: moved > 1e-4 };
  if (sentDir === null) { cam.pan.x *= 0.3; cam.pan.y *= 0.3; }
  me.g = null;
  ui.pending = null;
  S.steerUntil = performance.now() + holdMs;
  // 서버에 알리기: 누른 방향이나 가는 방향이 바뀌면 곧, 그대로면 1초마다
  const changed = d !== sentDir || Math.abs(moveYaw() - sentYaw) > 0.12 || Math.abs(Math.atan2(Math.sin(head - sentHead), Math.cos(head - sentHead))) > 0.5;
  const gap = S.slow ? USAGE.moveMinMsSlow : changed ? USAGE.moveMinMs + 100 : PLAYER.syncMs;
  if (t - lastSteer < gap) return;
  lastSteer = t; sentDir = d; sentYaw = moveYaw(); sentHead = head;
  net.send({ t: 'move', x: +(to.x + hx * 40).toFixed(2), y: +(to.y + hz * 40).toFixed(2), px: +to.x.toFixed(2), py: +to.y.toFixed(2) });
}
// 조이스틱 (터치 기기)
if (TOUCH) {
  const el = $('joy'), knob = $('joyknob');
  el.classList.remove('hidden');
  let id = null;
  const upd = (e) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
    let x = (e.clientX - cx) / R, y = (e.clientY - cy) / R;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    joy.x = x; joy.y = y;
    knob.style.transform = `translate(${x * R * 0.6}px, ${y * R * 0.6}px)`;
  };
  el.addEventListener('pointerdown', (e) => { id = e.pointerId; el.setPointerCapture(id); joy.on = true; upd(e); e.preventDefault(); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === id) upd(e); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; joy.on = false; joy.x = joy.y = 0; knob.style.transform = ''; };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

// ---------- 낮과 밤 (20분 주기) ----------
function lighting(t) {
  const ph = window.__phase !== undefined ? window.__phase : (Date.now() / 1000 / 1200) % 1;
  const ps = window.__phase !== undefined ? ph : (Math.floor(Date.now() / 4000) * 4 / 1200) % 1;   // 해의 방향은 4초마다: 매 프레임 돌면 그림자 가장자리가 계속 떨려 깜빡여 보인다
  const day = 0.5 + 0.5 * Math.cos((ph - 0.25) * Math.PI * 2); // 1=정오
  const k = Math.max(0.25, Math.min(1, day * 1.3));
  const warm = Math.max(0, 1 - Math.abs(day - 0.35) * 4); // 해질녘 노을
  const L = OUT;
  const az = Math.PI * 1.08 + Math.sin(ps * Math.PI * 2) * 0.45; // 하루 동안 조금 돌아감
  const el = 0.5 + 0.55 * Math.max(0.25, Math.min(1, (0.5 + 0.5 * Math.cos((ps - 0.25) * Math.PI * 2)) * 1.3));
  const sun = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
  const sl = Math.hypot(...sun); L.sun = sun.map((v) => v / sl);
  L.sunCol = [0.68 * k + warm * 0.22, 0.62 * k + warm * 0.07, 0.52 * k];
  L.sky = [0.3 + 0.14 * k, 0.33 + 0.14 * k, 0.42 + 0.1 * k];
  L.ground = [0.2 * k + 0.08, 0.19 * k + 0.08, 0.17 * k + 0.12];
  const fog = [0.5 + 0.2 * k + warm * 0.15, 0.58 + 0.17 * k + warm * 0.03, 0.72 + 0.1 * k];
  L.fog = fog; L.clear = fog;
  L.night = Math.max(0, Math.min(1, (0.55 - day) * 2.2));
}

inter = new Interior(r, scene, net, ui, () => ({ keys, joy }));
window.__inter = inter;
fb = new FreeBuild(r, scene, net, ui);
ui.fb = fb;
window.__fb = fb;
window.__overlaps = overlaps;

// ---------- 문 앞에 서면 「들어가기」 버튼 (눌러야 들어감) ----------
let enterWait = 0, doorAt = null;
const doorBtn = document.createElement('button');
doorBtn.id = 'doorbtn'; doorBtn.className = 'btn primary hidden';
document.body.appendChild(doorBtn);
const goIn = () => { if (doorAt && performance.now() > enterWait) { net.send({ t: 'enter', i: doorAt.i, s: doorAt.s }); enterWait = performance.now() + 1500; } };
doorBtn.addEventListener('click', goIn);
ui.goIn = goIn;   // 들어가기는 행동 바(E)가 맡음
// ---------- 건물 밖에서도 1인칭 (👁 버튼 / V키) ----------
const eyeBtn = document.createElement('button');
eyeBtn.id = 'eyebtn'; eyeBtn.className = 'btn'; eyeBtn.textContent = '👁'; eyeBtn.title = '1인칭 보기 (V)';
document.body.appendChild(eyeBtn);
const toggleFp = () => { const p = S.players.get(S.you); if (p && p.tr) { fp.trainOut = !fp.trainOut; fp.head = null; ui.toast(fp.trainOut ? '밖에서 보기 (👁 로 객차 안)' : '객차 안'); return; } fp.manual = !fp.manual; if (fp.manual) { fp.on = true; requestLock(); } eyeBtn.classList.toggle('on', fp.manual); ui.toast(fp.manual ? '1인칭 보기 (V로 되돌리기)' : '쿼터뷰로 돌아왔어요'); };
eyeBtn.addEventListener('click', toggleFp);
window.addEventListener('keydown', (e) => { if ((e.key === 'v' || e.key === 'V') && !e.ctrlKey && !e.metaKey && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA' && !(inter && inter.active) && !fb.active) toggleFp(); });
function doorPrompt() {
  let found = null;
  const me = S.players.get(S.you);
  if (me && me.mv && !(fb && fb.active)) {
    const p = posAt(me.mv, now());
    const i0 = parcelIndex(p.x, p.y);
    for (const i of [i0, i0 - PARCELS_PER_ROW, i0 - 1, i0 + 1, i0 - PARCELS_PER_ROW - 1, i0 - PARCELS_PER_ROW + 1]) {
      const v = S.parcels.get(i);
      if (!v) continue;
      for (let s = 0; s < 4; s++) {
        const b = v.b[s];
        if (!isWalkin(b) || b.done > now()) continue;
        const g = walkinGeo(i, s, b), dy = p.y - g.door.y;
        if (Math.abs(p.x - g.door.x) < g.doorHalf + 0.4 && dy > -0.1 && dy < 1.6) { found = { i, s, name: BUILDINGS[b.k].name }; break; }
      }
      if (found) break;
    }
  }
  if ((doorAt && doorAt.i + ':' + doorAt.s) !== (found && found.i + ':' + found.s)) { ui.doorAt = found; ui.lastCtx = ''; }
  doorAt = found;
  doorBtn.classList.toggle('hidden', !found);
  if (found) { const t = `🚪 ${found.name} 들어가기`; if (doorBtn.textContent !== t) doorBtn.textContent = t; }
}

// ---------- 1인칭 마우스 잠금 (PC): 화면을 누르면 마우스가 잠기고 움직이는 대로 둘러봄, Esc로 풀기 ----------
// 터치 화면이 달린 PC도 있으니 '기기'가 아니라 '마지막으로 쓴 입력'으로 판단 (마우스·키보드면 잠금)
let lastPtr = TOUCH ? 'touch' : 'mouse';
window.addEventListener('pointerdown', (e) => { lastPtr = e.pointerType || 'mouse'; }, true);
window.addEventListener('keydown', () => { if (lastPtr !== 'touch') lastPtr = 'mouse'; }, true);
const lockable = () => lastPtr === 'mouse' && (fp.on || (inter.active && inter.st && !inter.st.edit)) && !(fb && fb.active) && !ui.panel;
function requestLock() {
  if (!lockable() || document.pointerLockElement === canvas) return;
  try { const r0 = canvas.requestPointerLock({ unadjustedMovement: true }); if (r0 && r0.catch) r0.catch(() => { try { const r1 = canvas.requestPointerLock(); if (r1 && r1.catch) r1.catch(() => {}); } catch {} }); }
  catch { try { canvas.requestPointerLock(); } catch {} }
}
canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') requestLock(); });
// 1인칭이 켜지는 순간 자동으로 잠금 (V·👁·들어가기 직후). 브라우저가 거절하면 화면 한 번 클릭으로 잠김.
let wasLockable = false;
setInterval(() => { const l = lockable(); if (l && !wasLockable) requestLock(); wasLockable = l; }, 120);
document.addEventListener('pointerlockchange', () => {
  const on = document.pointerLockElement === canvas;
  document.body.classList.toggle('locked', on);
  if (on && !lockHinted) { lockHinted = true; ui.toast('🖱 마우스 잠금: 움직여서 둘러보기 · Esc 풀기', 'ok'); }
});
let lockHinted = false;
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  const k = 0.0022, dx = e.movementX || 0, dy = e.movementY || 0;
  if (Math.abs(dx) > 300 || Math.abs(dy) > 300) return;   // 잠기는 순간 튀는 값 무시
  if (inter.active && inter.pl) { inter.pl.yaw += dx * k; inter.pl.pitch = Math.max(-1.25, Math.min(1.2, inter.pl.pitch - dy * k)); }
  else if (fp.on) { fp.yaw += dx * k; fp.pitch = Math.max(-1.2, Math.min(1.1, fp.pitch - dy * k)); }
});
// 1인칭이 끝나면 잠금 풀기
setInterval(() => { if (document.pointerLockElement === canvas && !lockable()) document.exitPointerLock(); }, 300);

// ---------- 자유 건축 지붕 아래에서는 1인칭 ----------
const fp = { k: 0, on: false, manual: false, yaw: 0, pitch: -0.05, roofs: new WeakMap() };
const FP_VIEW = 38;   // 1인칭 시야 거리 (안개로 가림)
const fpCam = { vp: new Float32Array(16), proj: new Float32Array(16), tx: 0, tz: 0, ty: 0, fogR: 44, zoom: 9, box: 44, dv: [0, 1, 0], dir() { return this.dv; } };
function moveYaw() { return fp.on ? fp.yaw + Math.PI / 2 : cam.yaw; }
function underRoof(x, y) {
  const i = parcelIndex(x, y), v = S.parcels.get(i);
  if (!v) return false;
  const o = parcelOrigin(i), half = WORLD.parcel / 2;
  const slot = Math.min(1, Math.floor((x - o.x) / half)) + 2 * Math.min(1, Math.floor((y - o.y) / half));
  const h = headOf(v, slot);
  if (!h || h.b.k !== 'custom' || !h.b.cb) return false;
  let roof = fp.roofs.get(h.b.cb);
  if (!roof) { roof = new Set(); for (const q of h.b.cb.v) { const u = unpackBlock(q); if (u.y >= FREEBUILD.walkH) roof.add(u.x * 32 + u.z); } fp.roofs.set(h.b.cb, roof); }
  const org = regionOrigin(o, h.b.cb.sz, h.s), C = FREEBUILD.cell;
  return roof.has(Math.floor((x - org.x) / C) * 32 + Math.floor((y - org.y) / C));
}
function fpFrame(dt, ts) {
  const me = S.players.get(S.you);
  if (!me || me.sx === undefined) { fp.on = false; fp.k = 0; return false; }
  // 기차에 타면 객차 안에 앉은 1인칭 (👁 로 밖에서 보기)
  const ride = me.tr ? rideView(me.tr) : null;
  if (!me.tr) { fp.trainOut = false; fp.head = null; }
  const want = ride ? !fp.trainOut : fp.manual || underRoof(me.sx, me.sy);
  if (want && !fp.on && fp.k === 0) {
    // 들어온 방향을 바라보며 시작
    const dx = me.mv.tx - me.mv.fx, dz = me.mv.ty - me.mv.fy;
    fp.yaw = dx || dz ? Math.atan2(dx, -dz) : -Math.PI / 4; fp.pitch = -0.05;
    if (fp.manual) { const d = cam.dir(); fp.yaw = Math.atan2(-d[0], d[2]); }
  }
  fp.on = want;
  fp.k = Math.max(0, Math.min(1, fp.k + (want ? dt : -dt) * 1.6));
  scene.hideMe = fp.k > 0.6 || (inter && inter.active);
  if (fp.k === 0) return false;
  const e = fp.k * fp.k * (3 - 2 * fp.k);
  let px = me.sx, pz = me.sy, eyeY = groundH(px, pz) + 1.62 * WALKIN.scale;
  if (ride) {
    const h = Math.PI - ride.ang;   // 가는 방향. 기차가 돌면 함께 돈다
    if (fp.head === null || fp.head === undefined) { fp.head = h; fp.yaw = h; fp.pitch = -0.14; fp.seat = null; }
    fp.yaw += Math.atan2(Math.sin(h - fp.head), Math.cos(h - fp.head));
    fp.head = h;
    if (me.seat != null) { inCar.x = 0; inCar.z = SEATS[me.seat].z; }
    const at = riderSpot(me);
    // 막 앉았으면 맞은편 창을 바라본다
    if (fp.seat !== (me.seat ?? null)) {
      fp.seat = me.seat ?? null;
      if (at.sit) { fp.yaw = Math.atan2(Math.sin(at.rot), -Math.cos(at.rot)); fp.pitch = -0.08; }
    }
    px = at.x; pz = at.y;
    eyeY = groundH(ride.x, ride.y) + 0.06 + (at.sit ? 0.92 : 1.14);
  }
  const cp = Math.cos(fp.pitch);
  const fe = [px, eyeY, pz], ft = [px + Math.sin(fp.yaw) * cp, eyeY + Math.sin(fp.pitch), pz - Math.cos(fp.yaw) * cp];
  const d = cam.dir(), D0 = 70, it = [cam.tx, cam.ty || 0, cam.tz];
  const ie = [it[0] + d[0] * D0, it[1] + d[1] * D0, it[2] + d[2] * D0], ifov = 2 * Math.atan(cam.zoom / D0);
  const L = (a, b) => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
  const eye = L(ie, fe), tgt = L(it, ft), fov = ifov + (70 * Math.PI / 180 - ifov) * e;
  const w = canvas.width, h = canvas.height;
  const f = 1 / Math.tan(fov / 2), P = fpCam.proj;
  P.fill(0); P[0] = f / (w / h); P[5] = f; P[10] = (260 + 0.03) / (0.03 - 260); P[11] = -1; P[14] = (2 * 260 * 0.03) / (0.03 - 260);
  mul(fpCam.vp, P, lookAt(eye, tgt, [0, 1, 0]));
  const dd = [eye[0] - tgt[0], eye[1] - tgt[1], eye[2] - tgt[2]], l = Math.hypot(...dd) || 1;
  fpCam.dv = [dd[0] / l, dd[1] / l, dd[2] / l];
  fpCam.tx = eye[0]; fpCam.tz = eye[2]; fpCam.ty = eye[1];
  // 다 내려왔으면 보는 쪽 사다리꼴만 그린다 (뒤·옆 먼 곳은 안 그림 → 그릴 것이 1/4 정도)
  if (e > 0.98) {
    const R = FP_VIEW;
    setFpPoly(fpCam, fe[0], fe[2], fp.yaw, fov, w / h, R);
    fpCam.fogR = R - 6; fpCam.decorR = 20;
  } else { fpCam.poly = null; fpCam.polyKey = ''; fpCam.fogR = 44; fpCam.decorR = 0; }
  scene.render(fpCam, ts / 1000, dt);
  return true;
}

// ---------- 성능: 느리면 밸런스 모드를 저절로 켠다 (해상도는 안 낮춤) ----------
// 들어온 뒤 4초는 준비 시간이라 빼고, 3초씩 재서 두 번 이어서 느리면(초당 50장 아래) 켠다. 직접 고른 적이 있으면 건드리지 않는다
const perf = { t: 0, n: 0, slow: 0, wait: 4, done: false };
function perfCheck(dt) {
  if (perf.done || !S.you || document.hidden) return;
  if (scene.balance || localStorage.getItem('eo_balance') !== null) { perf.done = true; return; }
  if (perf.wait > 0) { perf.wait -= dt; return; }
  perf.t += dt; perf.n++;
  if (perf.t < 3) return;
  perf.slow = perf.n / perf.t < 50 ? perf.slow + 1 : 0;
  perf.t = 0; perf.n = 0;
  if (perf.slow >= 2) { perf.done = true; scene.setBalance(true); ui.toast('밸런스 모드를 켰어요 (해상도는 그대로). 내 정보에서 끌 수 있어요.'); }
}

// ---------- 루프 ----------
let last = performance.now();
let uiTimer = 0, miniTimer = 0, uiStep = 0;
const UI_STEPS = [() => ui.updateHud(), () => layoutUI(), () => ui.renderCtx(), () => { if (ui.panel) ui.renderPanel(false); }, () => ui.fxe.render(false), () => ui.pm.render(), () => ui.ride.render(), () => ui.bm.render(false), () => ui.hud.tick(), () => { scene.excList = ui.excArm && ui.excArm.list.length ? ui.excArm.list : null; }, () => trainTick(ui), () => ui.cmd.render(false), () => ui.goal.render()];
function loop(ts) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (ts - last) / 1000);
  last = ts;
  perfCheck(dt);
  r.resize();
  const w = canvas.width, h = canvas.height;
  cam.canvasSize = { w: canvas.clientWidth, h: canvas.clientHeight };
  if (inter.active || fb.active) {
    S.self = null; self = null;
    doorBtn.classList.add('hidden');
    // 건물 안: 1인칭 실내 (걸어 들어가는 건물은 바깥도 함께) / 자유 건축 편집기
    lighting(ts);
    if (fb.active) fb.frame(dt, ts / 1000); else inter.frame(dt, ts / 1000);
    ui.tick();
    uiTimer += dt;
    if (uiTimer > 0.1) { uiTimer = 0; ui.updateHud(); ui.hud.tick(); layoutUI(); ui.renderCtx(); if (ui.panel) ui.renderPanel(false); }
    return;
  }
  steer(ts);
  doorPrompt();
  const me = S.players.get(S.you);
  if (me && me.sx !== undefined) {
    const pos = posAt(me.mv, now());
    if (pos.moving) { cam.pan.x *= 1 - Math.min(1, dt * 2); cam.pan.y *= 1 - Math.min(1, dt * 2); }
    const tx = me.sx + cam.pan.x, tz = me.sy + cam.pan.y;
    const k = Math.min(1, dt * 6);
    cam.tx += (tx - cam.tx) * k; cam.tz += (tz - cam.tz) * k;
    cam.ty += ((me.wy || 0) - cam.ty) * Math.min(1, dt * 3);
  } else if (!S.you) {
    cam.tx = CENTER.x + Math.sin(ts / 9000) * 30; cam.tz = CENTER.y + Math.cos(ts / 9000) * 30;
  }
  cam.tx = Math.max(0, Math.min(WORLD.size, cam.tx)); cam.tz = Math.max(0, Math.min(WORLD.size, cam.tz));
  // 입장 연출: 하늘에서 내려오기
  if (ui.intro) {
    const k = Math.min(1, (performance.now() - ui.intro) / 2400);
    const e = 1 - Math.pow(1 - k, 3);
    cam.zoom = 30 + (9 - 30) * e;
    cam.pitch = 1.25 + (0.74 - 1.25) * e;
    if (k === 0 || !ui.introShown) { ui.introShown = true; banner('Empire Online', `${S.me ? S.me.name : ''}님, 환영해요!`); }
    if (k >= 1) ui.intro = null;
  }
  cam.update(w, h);
  lighting(ts);
  if (!fpFrame(dt, ts)) scene.render(cam, ts / 1000, dt);
  if (S.you) {
    try { ui.tick(); ui.updateLabels(); } catch (e) { if (!loop.warned) { loop.warned = 1; console.error(e); } }
    miniTimer += dt;
    // UI 일은 프레임마다 나눠서 (0.1초마다 한꺼번에 하면 그 프레임만 늦어 걸음이 튄다)
    // 한 부분이 오류가 나도 나머지 화면·그림은 계속
    // 한 바퀴는 어느 속도의 기기에서도 0.1초 안 (60프레임이면 프레임당 2개)
    for (let k = Math.min(UI_STEPS.length, Math.ceil(UI_STEPS.length * dt / 0.1)); k > 0; k--) {
      const f = UI_STEPS[uiStep = (uiStep + 1) % UI_STEPS.length];
      try { f(); } catch (e) { if (!f.warned) { f.warned = 1; console.error(e); } }
    }
    if (miniTimer > 0.2) { miniTimer = 0; ui.drawMini(); }
  }
}
requestAnimationFrame(loop);
window.__eo = { S, cam, scene, ui, net };
