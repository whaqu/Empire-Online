// 건물 내부: 1인칭으로 걷기, 꾸미기(가구 배치·마감·증축), 작업, 가게 점원·손님, 침대 리스폰.
// 판정은 서버. 여기서는 보여주고 명령만 보낸다.
import { canStallHere } from './stall-ui.js';
import { lookAt, mul } from './gl.js';
import { INTERIOR, FURNITURE, FURN_KEYS, FURN_CATS, FURN_COLORS, WORK, SERVICE, BUILDINGS, HOUSING, FREEBUILD } from '../shared/data.js';
import { roomDims, stairsOf, checkLayout, walkBlocks, surfaceY, footprint, fixedOf, clerkSpotOf, workSpotOf, walkinGeo, isWalkin, growOptions } from '../shared/interior.js';
import { walkinFloorY, setFpPoly } from './scene.js';
import { groundH } from './terrain.js';
import { furnGeo, buildRoom, footGeo } from './furniture.js';
import { S } from './state.js';
import { hex } from './models.js';
import { sfx } from './fx.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EYE = 1.62, RAD = 0.28, SPEED = 2.7, FOV = 70 * Math.PI / 180;
const SNAP = 0.05;
const snap = (v) => Math.round(v / SNAP) * SNAP;
// 격자에 맞추되 범위를 넘지 않게
const snapIn = (v, lo, hi) => { let s = snap(Math.max(lo, Math.min(hi, v))); if (s > hi + 1e-9) s -= SNAP; if (s < lo - 1e-9) s += SNAP; return +s.toFixed(2); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const norm = (it) => (Array.isArray(it) ? { k: it[0], x: it[1], z: it[2], r: it[3] || 0, fl: it[4] || 0, c: it[5] || 0 } : { ...it });
const tup = (it) => [it.k, it.x, it.z, it.r, it.fl, it.c];
const inRect = (q, x, z, pad = 0) => Math.abs(x - q.x) <= q.w / 2 + pad && Math.abs(z - q.z) <= q.d / 2 + pad;
// 앉을 자리: [가구 기준 x, z, 앉는 높이]
const SEATS = { chair: [[0, 0.02, 0.47]], stool: [[0, 0, 0.54]], sofa: [[-0.45, 0.06, 0.46], [0.45, 0.06, 0.46]] };
const HIP = 0.575;   // 사람 모델 엉덩이 높이 (실내 크기)
const ACT_ITEMS = { bed: 1, clock: 1, wallclock: 1, piano: 1, bathtub: 1, mirror: 1, globe: 1, fireplace: 1 };

function persp(out, fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  out.fill(0);
  out[0] = f / aspect; out[5] = f; out[10] = (far + near) / (near - far); out[11] = -1; out[14] = (2 * far * near) / (near - far);
  return out;
}

export class Interior {
  constructor(r, scene, net, ui, input) {
    this.r = r; this.scene = scene; this.net = net; this.ui = ui; this.input = input;
    this.st = null;
    this.ppos = new Map();
    this.fm = {};            // 가구 종류별 메시 (한 번 만들어 계속 씀)
    this.foot = new Map();   // 꾸미기 표시용 테두리 메시
    this.cam = { vp: new Float32Array(16), tx: 0, tz: 0, ty: 0, fogR: 500, zoom: 9, box: 0, dv: [0, 0, 1], dir() { return this.dv; } };
    this.proj = new Float32Array(16);
    this.outLight = r.light;   // 바깥 빛 (main 의 lighting 이 계속 고친다)
    this.T = { x: 0, y: 0, z: 0, K: 1 };
    this.light = { sun: [0.3, 0.88, 0.37], sunCol: [0.5, 0.44, 0.36], sky: [0.68, 0.62, 0.54], ground: [0.42, 0.35, 0.28], fog: [0.1, 0.08, 0.07], clear: [0.1, 0.08, 0.07], night: 0 };
    const l = Math.hypot(...this.light.sun); this.light.sun = this.light.sun.map((v) => v / l);
    this.buildHud();
    this.bindInput();
  }
  get active() { return !!this.st; }

  // ---------- 서버 메시지 ----------
  onMsg(m) {
    if (m.t === 'resoffer') return this.showOffer(m.o);
    if (m.t === 'in') this.open(m);
    else if (m.t === 'out') { if (this.anim && this.anim.dir === 'out') this.anim.done = true; else this.close(); }
    else if (!this.st) return;
    else if (m.t === 'ifurn' && m.i === this.st.i && m.s === this.st.s) {
      const sizeChanged = JSON.stringify(m.x) !== JSON.stringify(this.st.x);
      this.st.f = m.f; this.st.x = m.x; if (m.rs) this.st.rs = m.rs; if (m.rq) this.st.rq = m.rq; this.st.rl = m.rl || null;
      if (sizeChanged) this.rebuildRoom();
      if (this.ed && this.ed.saving) this.endEdit();
      else if (this.ed && JSON.stringify(m.f) !== JSON.stringify(this.ed.base)) { this.ed.items = this.st.f.map(norm); this.ed.base = this.st.f; this.ed.sel = null; this.validate(); }
      else if (this.ed) this.validate();
      this.blocks = walkBlocks(this.st.k, this.st.x, this.st.f);
      this.dirty = true; this.renderHud(true);
    } else if (m.t === 'iwho') {
      this.st.who = m.who;
      for (const w of m.who) if (w.ip && !this.ppos.has(w.id)) this.ppos.set(w.id, { ...w.ip, dx: w.ip.x, dz: w.ip.z, dy: w.ip.y, walk: 0, amp: 0 });
      for (const id of [...this.ppos.keys()]) if (!m.who.some((w) => w.id === id)) this.ppos.delete(id);
      this.dirty = true; this.renderHud(true);
    } else if (m.t === 'ipos') {
      const q = this.ppos.get(m.id);
      if (q) Object.assign(q, { x: m.x, z: m.z, y: m.y, yw: m.yw, sit: m.sit });
      else this.ppos.set(m.id, { ...m, dx: m.x, dz: m.z, dy: m.y, walk: 0, amp: 0 });
    }
    else if (m.t === 'home') { this.st.home = m.home; this.renderHud(true); }
    else if (m.t === 'worked') { sfx.build(); this.flash(`작업 완료! 국고 +${Object.entries(m.out).map(([k, v]) => v).join('')}`); this.work = null; this.renderHud(true); }
    else if (m.t === 'ordered') { sfx.coin(); this.flash(`${SERVICE[this.st.k].items[m.item].name} 나왔어요!`); }
    else if (m.t === 'err' && this.ed) this.ed.saving = false;
  }

  open(m) {
    // 증축으로 방이 넓어진 경우: 그 자리 그대로 이어서
    if (this.st && m.shift && this.st.i === m.i && this.st.s === m.s) {
      Object.assign(this.st, { f: m.f || [], x: m.x || {}, lv: m.lv });
      this.pl.x += m.shift.dx; this.pl.z += m.shift.dz;
      this.setPlace(); this.rebuildRoom();
      this.blocks = walkBlocks(this.st.k, this.st.x, this.st.f);
      this.dirty = true; this.renderHud(true);
      return;
    }
    const fromCam = !this.st && !m.spawn ? this.isoPose() : null;
    if (this.st) this.freeRoom();
    this.st = { i: m.i, s: m.s, k: m.k, lv: m.lv, f: m.f || [], x: m.x || {}, edit: m.edit, who: m.who || [], home: m.home, own: m.own, owner: m.owner, rs: m.rs || [], rq: m.rq || [], rl: m.rl || null };
    this.ppos = new Map();
    for (const w of this.st.who) if (w.ip && w.id !== S.you) this.ppos.set(w.id, { ...w.ip, dx: w.ip.x, dz: w.ip.z, dy: w.ip.y, walk: 0, amp: 0 });
    this.lastSent = null;
    S.inside = this.st;
    this.setPlace();
    this.light.night = this.outLight.night || 0;
    this.prevShadows = this.r.shadows;
    if (!this.world) this.r.shadows = false;   // 옛 방식 실내는 바깥을 안 그림
    S.parcelVer++;                               // 내가 들어간 건물 바깥벽을 숨기게
    this.scene.hideMe = true;
    this.rebuildRoom();
    this.blocks = walkBlocks(this.st.k, this.st.x, this.st.f);
    const R = this.R;
    this.pl = { x: 0, z: R.D / 2 - (this.world ? 0.6 : 1.1), fl: 0, on: null, yaw: 0, pitch: -0.05, bob: 0 };
    // 문으로 걸어 들어온 경우: 위에서 보던 화면에서 눈높이로 그대로 내려온다
    this.anim = this.world && fromCam ? { dir: 'in', t0: performance.now(), dur: 750, from: fromCam } : null;
    if (m.spawn) {
      const sp = m.spawn;
      this.pl.fl = sp.fl || 0;
      const at = this.freeSpot(sp.x, sp.z, this.pl.fl);   // 침대 옆 빈자리 (가구·벽·계단에 끼지 않게)
      this.pl.x = at.x; this.pl.z = at.z;
      this.pl.yaw = Math.atan2(-this.pl.x, this.pl.z);   // 방 가운데를 바라보며 일어난다
      this.wake = performance.now();
    }
    this.ed = null; this.work = null; this.menu = null; this.leaving = false; this.sit = null;
    this.dirty = true;
    document.body.classList.add('inside');
    $('inview').classList.remove('hidden');
    this.renderHud(true);
    sfx.pop();
  }
  close() {
    if (!this.st) return;
    this.freeRoom();
    this.r.light = this.outLight;
    this.r.shadows = this.prevShadows !== undefined ? this.prevShadows : true;
    this.st = null; this.ed = null; this.work = null; this.menu = null; this.anim = null;
    S.inside = null;
    S.parcelVer++;
    this.scene.hideMe = false;
    this.world = false; this.T = { x: 0, y: 0, z: 0, K: 1 };
    document.body.classList.remove('inside', 'iedit');
    $('inview').classList.add('hidden');
    $('ilabels').innerHTML = '';
  }
  exit() {
    if (!this.st || this.leaving) return;
    this.leaving = true;
    this.net.send({ t: 'exit' });
    setTimeout(() => { this.leaving = false; }, 2000);
    if (this.world) {
      // 눈높이에서 위에서 보는 화면으로 그대로 올라간다 (문 앞에 선 모습)
      const d = this.T.door, gy = groundH(d.x, d.y + 0.45);
      this.anim = { dir: 'out', t0: performance.now(), dur: 700, from: this.curPose, to: this.isoPose({ x: d.x, y: gy, z: d.y + 0.45 }) };
      this.ed = null; this.menu = null; this.work = null;
    }
  }
  // 이 건물이 세상 어디에 있는지 (걸어 들어가는 건물이면 세상 안에서 그린다)
  setPlace() {
    const st = this.st;
    const b = { k: st.k, x: st.x, lv: st.lv };
    this.world = isWalkin(b);
    if (this.world) {
      const g = walkinGeo(st.i, st.s, b);
      this.T = { x: g.cx, y: walkinFloorY(g), z: g.cy, K: g.K, door: g.door };
    } else this.T = { x: 0, y: 0, z: 0, K: 1 };
  }
  // 바깥 화면(등각) 카메라와 같은 모양의 원근 카메라 자세
  isoPose(at) {
    const c = this.ui.cam, d = c.dir(), D0 = 70;
    const tgt = at ? [at.x, at.y, at.z] : [c.tx, c.ty || 0, c.tz];
    return { eye: [tgt[0] + d[0] * D0, tgt[1] + d[1] * D0, tgt[2] + d[2] * D0], tgt, fov: 2 * Math.atan((c.zoom || 9) / D0) };
  }
  // 안 좌표 → 세상 좌표
  W(x, y, z) { const T = this.T; return [T.x + x * T.K, T.y + y * T.K, T.z + z * T.K]; }

  rebuildRoom() {
    this.freeRoom();
    const g = buildRoom(this.st.k, this.st.x);
    const r = this.r;
    this.R = g.R;
    const tc = this.teamColor();
    const T = this.T, put = (m, c) => { r.begin(m); r.add(m, T.x, T.y, T.z, 0, c[0], c[1], c[2], T.K); r.upload(m); return m; };
    this.room = g.levels.map((v) => put(r.mesh(v, 1), tc));
    this.glass = g.glass.map((v) => r.mesh(v, 1));
    this.ceil = put(r.mesh(g.ceil, 1), [1, 1, 1]);
    this.tops = g.tops.map((v) => put(r.mesh(v, 1), [1, 1, 1]));
  }
  freeRoom() {
    const r = this.r;
    for (const m of this.room || []) r.free(m);
    for (const m of this.glass || []) r.free(m);
    if (this.ceil) r.free(this.ceil);
    for (const m of this.tops || []) r.free(m);
    this.room = this.glass = this.tops = null; this.ceil = null;
  }
  fmesh(k) { return this.fm[k] || (this.fm[k] = this.r.mesh(furnGeo(k), 8)); }
  footMesh(w, d, col) {
    const key = `${w.toFixed(2)}x${d.toFixed(2)}:${col}`;
    if (!this.foot.has(key)) { const m = this.r.mesh(footGeo(w, d, hex(col)), 1); this.r.single(m); this.foot.set(key, m); }
    return this.foot.get(key);
  }
  teamColor() {
    const pc = S.parcels.get(this.st.i);
    const nid = pc && pc.o.startsWith('n:') ? pc.o.slice(2) : (S.players.get(S.you) || {}).n;
    const n = nid && S.nations.get(nid);
    return n ? hex(n.color) : hex('#8a4b3a');
  }

  // ---------- 매 프레임 ----------
  frame(dt, t) {
    if (!this.st) return;
    const r = this.r, R = this.R, T = this.T;
    let pose;
    if (this.anim && this.anim.dir === 'out') pose = this.anim.from;
    else if (this.ed) pose = this.editPose();
    else { if (!this.anim) this.walk(dt); pose = this.walkPose(); this.sharePos(); }
    // 안 좌표 자세 → 세상 자세
    if (!pose.world) pose = { eye: this.W(...pose.eye), tgt: this.W(...pose.tgt), fov: pose.fov, up: pose.up, near: pose.near * T.K, world: true };
    this.curPose = pose;
    // 들어오고 나가는 연출: 두 자세 사이를 부드럽게
    if (this.anim) {
      const a = this.anim, k = Math.min(1, (performance.now() - a.t0) / a.dur), e = k * k * (3 - 2 * k);
      const A = a.dir === 'in' ? a.from : pose, B = a.dir === 'in' ? pose : a.to;
      const L = (u, v) => [u[0] + (v[0] - u[0]) * e, u[1] + (v[1] - u[1]) * e, u[2] + (v[2] - u[2]) * e];
      pose = { eye: L(A.eye, B.eye), tgt: L(A.tgt, B.tgt), fov: A.fov + (B.fov - A.fov) * e, near: 0.03 };
      if (k >= 1) {
        if (a.dir === 'in') this.anim = null;
        else if (a.done) { this.close(); return; }
      }
    }
    this.setCam(pose);
    const n = this.outLight.night || 0;
    this.light.night = n;
    if (this.world) {
      // 바깥 세상을 먼저 그리고 (문·창 너머로 보이게), 그 위에 실내를 실내 빛으로
      // 벽·바닥·가구를 먼저 그려 두면, 그 뒤에 가려진 바깥은 그래픽 카드가 건너뛴다 (그림은 똑같음)
      r.light = this.outLight;
      this.scene.render(this.cam, t, dt, () => { r.useLight(this.light, this.cam, false); this.drawRoom(n); r.useLight(this.outLight, this.cam, r.shadows); });
      r.useLight(this.light, this.cam, false);
    } else {
      r.light = this.light;
      r.frame(this.cam, t);
      this.drawRoom(n);
    }
    this.drawPeople(t);
    if (this.ed) this.drawEditMarks();
    this.updateLabels();
    if (this.work) this.tickWork(dt);
    this.hudTimer = (this.hudTimer || 0) + dt;
    if (this.hudTimer > 0.15) { this.hudTimer = 0; this.renderHud(false); }
  }
  // 벽·바닥·천장·창·가구
  drawRoom(n) {
    const r = this.r, R = this.R, T = this.T;
    const showTo = this.ed ? this.ed.fl : R.floors - 1;
    // 걷는 동안은 내 층과 바로 위아래 층만 (나머지는 천장·바닥에 가려 안 보인다)
    const near = (f) => this.ed || this.anim || Math.abs(f - (this.pl.on ? this.pl.on.f + 0.5 : this.pl.fl)) <= 1.5;
    for (let f = 0; f <= showTo; f++) if (near(f)) r.draw(this.room[f]);
    if (!this.ed) { r.draw(this.ceil); this.tops.forEach((m, f) => { if (near(f)) r.draw(m); }); }
    // 창 안쪽 유리: 하늘색 (낮·밤)
    const sky = [0.78 - 0.62 * n, 0.9 - 0.7 * n, 1.0 - 0.62 * n];
    for (let f = 0; f <= showTo; f++) { const g = this.glass[f]; r.begin(g); r.add(g, T.x, T.y, T.z, 0, sky[0], sky[1], sky[2], T.K); r.upload(g); r.draw(g); }
    if (this.dirty) this.fillFurniture();
    for (const k in this.fm) r.draw(this.fm[k]);
  }
  setCam(p) {
    const w = innerWidth, h = innerHeight, c = this.cam;
    persp(this.proj, p.fov, w / h, p.near || 0.04, 260);
    mul(c.vp, this.proj, lookAt(p.eye, p.tgt, p.up || [0, 1, 0]));
    const d = [p.eye[0] - p.tgt[0], p.eye[1] - p.tgt[1], p.eye[2] - p.tgt[2]], l = Math.hypot(...d) || 1;
    c.dv = [d[0] / l, d[1] / l, d[2] / l];
    c.tx = p.eye[0]; c.tz = p.eye[2]; c.ty = p.eye[1];
    // 바깥은 실제로 보이는 쪽만: 걷는 동안은 보는 방향, 꾸미기는 위에서 보이는 둘레, 들어오고 나갈 때만 넓게
    c.poly = null; c.polyKey = ''; c.decorR = 0;
    c.fogR = this.world ? 44 : 500; c.box = this.world ? 44 : 0;
    if (this.world && this.ed) { c.box = 24; c.polyKey = 'ed'; }
    else if (this.world && !this.anim) { setFpPoly(c, p.eye[0], p.eye[2], this.pl.yaw, p.fov, w / h, 38); c.fogR = 32; c.decorR = 14; }
  }

  items() { return this.ed ? this.ed.items : this.st.f.map(norm); }
  fillFurniture() {
    this.dirty = false;
    const r = this.r, list = this.items(), team = this.teamColor(), H = INTERIOR.height;
    for (const k in this.fm) r.begin(this.fm[k]);
    const maxF = this.ed ? this.ed.fl : 99;
    list.forEach((it, idx) => {
      if (!FURNITURE[it.k] || it.fl > maxF) return;
      const m = this.fmesh(it.k);
      const c = it.c ? hex(FURN_COLORS[it.c]) : team;
      const y = it.fl * H + (FURNITURE[it.k].small ? surfaceY(this.st.k, list, idx, this.st.x) : 0);
      const wp = this.W(it.x, y, it.z);
      r.add(m, wp[0], wp[1], wp[2], it.r * Math.PI / 2, c[0], c[1], c[2], this.T.K);
    });
    for (const k in this.fm) r.upload(this.fm[k]);
  }

  // 함께 있는 사람: 점원은 카운터 뒤, 손님은 카운터 앞, 그 밖엔 문 근처에 나란히
  peopleSpots() {
    const out = [], R = this.R, cs = clerkSpotOf(this.st.k, this.st.x);
    let n = 0;
    for (const w of this.st.who) {
      if (w.id === S.you) continue;
      if (w.clerk && cs) { out.push({ w, x: cs[0], z: cs[1], rot: 0 }); continue; }
      const fx = fixedOf(this.st.k, this.st.x)[0];
      const z = cs && fx ? fx.z + fx.d / 2 + 0.7 : R.D / 2 - 2.2;
      const x = (n % 2 ? 1 : -1) * (1.0 + Math.floor(n / 2) * 1.1) + (cs ? 0 : 1.6);
      n++;
      out.push({ w, x: clamp(x, -R.W / 2 + 0.6, R.W / 2 - 0.6), z, rot: cs ? Math.PI : Math.PI * 0.85 });
    }
    return out;
  }
  drawPeople(t) {
    const m = this.scene.m.person, r = this.r;
    if (!m) return;
    r.begin(m);
    const spots = this.peopleSpots();
    const dt = Math.min(0.1, t - (this.lastT || t)); this.lastT = t;
    this.spots = spots.map((p) => {
      const q = this.ppos.get(p.w.id);
      if (!q || p.w.clerk) return { ...p, y: 0 };
      // 받은 위치로 부드럽게 따라가며 걷는 모습
      const k = Math.min(1, dt * 10), ox = q.dx, oz = q.dz;
      q.dx += (q.x - q.dx) * k; q.dz += (q.z - q.dz) * k; q.dy += ((q.y || 0) - q.dy) * k;
      const sp = Math.hypot(q.dx - ox, q.dz - oz) / Math.max(dt, 1e-3);
      q.walk += Math.hypot(q.dx - ox, q.dz - oz) * 3.4;
      q.amp += ((sp > 0.3 ? 0.65 : 0) - q.amp) * Math.min(1, dt * 10);
      if (q.sit) { q.dx = q.x; q.dz = q.z; q.dy = q.y; }
      return { w: p.w, x: q.dx, z: q.dz, y: q.dy, rot: Math.PI - q.yw, walk: q.walk, amp: q.sit ? 0 : q.amp, sit: q.sit };
    });
    for (const p of this.spots) {
      const pl = S.players.get(p.w.id);
      const n = pl && pl.n && S.nations.get(pl.n);
      const col = n ? hex(n.color) : hex('#8f7f62');
      const wp = this.W(p.x, p.y + Math.abs(Math.sin(p.walk || 0)) * 0.04 * (p.amp || 0), p.z);
      r.add(m, wp[0], wp[1], wp[2], p.rot, col[0], col[1], col[2], 1.25 * this.T.K, p.walk || 0, p.amp || 0, p.sit ? 2 : 0);
    }
    r.upload(m);
    r.draw(m);
  }
  // 다른 사람이 함께 있을 때만 내 위치를 보낸다 (요청 수 절약)
  sharePos() {
    const st = this.st, p = this.pl;
    if (!st.who.some((w) => w.id !== S.you)) return;
    const nowMs = performance.now();
    const cur = { x: +p.x.toFixed(2), z: +p.z.toFixed(2), y: +(this.sit ? this.sit.y - HIP : this.feetY()).toFixed(2), yw: +p.yaw.toFixed(2), sit: this.sit ? 1 : 0 };
    const L = this.lastSent;
    const moved = !L || Math.hypot(cur.x - L.x, cur.z - L.z) > 0.05 || Math.abs(cur.yw - L.yw) > 0.25 || cur.sit !== L.sit;
    if (!moved || nowMs - (this.sentAt || 0) < HOUSING.iposSendMs) return;
    this.sentAt = nowMs; this.lastSent = cur;
    this.net.send({ t: 'ipos', ...cur });
  }
  project(x0, y0, z0) {
    const [x, y, z] = this.W(x0, y0, z0);
    const m = this.cam.vp, w = innerWidth, h = innerHeight;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.05) return null;
    return { x: (cx / cw * 0.5 + 0.5) * w, y: (1 - (cy / cw * 0.5 + 0.5)) * h };
  }
  updateLabels() {
    const el = $('ilabels');
    const spots = this.ed ? [] : this.spots || [];
    while (el.children.length < spots.length) el.appendChild(document.createElement('div'));
    [...el.children].forEach((d, i) => {
      const p = spots[i];
      const q = p && this.project(p.x, (p.y || 0) + 2.0, p.z);
      if (!q) { d.style.display = 'none'; return; }
      d.style.display = '';
      const txt = (p.w.clerk ? '🧑‍🍳 ' : '') + p.w.name;
      if (d.textContent !== txt) d.textContent = txt;
      d.style.transform = `translate(${q.x}px, ${q.y}px) translate(-50%, -100%)`;
    });
  }

  // ---------- 1인칭 이동 ----------
  feetY() {
    const p = this.pl, H = INTERIOR.height;
    if (p.on) return p.on.f * H + clamp((p.on.zb - p.z) / p.on.d, 0, 1) * H;
    return p.fl * H;
  }
  walk(dt) {
    const { keys, joy } = this.input();
    const p = this.pl;
    let fx = 0, fy = 0;
    if (keys.has('w') || keys.has('arrowup')) fy -= 1;
    if (keys.has('s') || keys.has('arrowdown')) fy += 1;
    if (keys.has('a')) fx -= 1;
    if (keys.has('d')) fx += 1;
    if (keys.has('arrowleft')) p.yaw -= dt * 2.2;
    if (keys.has('arrowright')) p.yaw += dt * 2.2;
    if (joy.on && Math.hypot(joy.x, joy.y) > 0.2) { fx = joy.x; fy = joy.y; }
    if (this.clerkLock) { fx = fy = 0; }
    if (this.sit) { if (Math.hypot(fx, fy) > 0.3) this.stand(); return; }   // 움직이면 일어남
    const l = Math.hypot(fx, fy);
    if (l > 0.01) {
      if (l > 1) { fx /= l; fy /= l; }
      const sp = SPEED * dt;
      const fw = [Math.sin(p.yaw), -Math.cos(p.yaw)], rt = [Math.cos(p.yaw), Math.sin(p.yaw)];
      const dx = (rt[0] * fx - fw[0] * fy) * sp, dz = (rt[1] * fx - fw[1] * fy) * sp;
      this.tryMove(p.x + dx, p.z);
      this.tryMove(p.x, p.z + dz);
      p.bob += dt * 9 * Math.min(1, l);
    }
    // 나가기는 문 앞에서 「나가기」 버튼(또는 E)으로
  }
  tryMove(x, z) {
    const p = this.pl, R = this.R, k = this.st.k, xs = this.st.x;
    // 문 앞은 밖으로 조금 더 나갈 수 있음 (나가기 판정)
    const doorOut = p.fl === 0 && !p.on && Math.abs(x) < INTERIOR.doorW / 2 - 0.25;
    if (Math.abs(x) > R.W / 2 - RAD || z < -R.D / 2 + RAD || z > R.D / 2 - (doorOut ? 0 : RAD)) return false;
    const rectOf = (s) => ({ x: s.x, z: s.z, w: s.w, d: s.d });
    if (p.on) {
      const s = p.on;
      if (Math.abs(x - s.x) > s.w / 2 - 0.15) return false;     // 계단 옆으로는 못 나감
      if (z > s.zb) { if (!this.freeAt(x, z, s.f)) return false; p.fl = s.f; p.on = null; }
      else if (z < s.zt) { if (!this.freeAt(x, z, s.f + 1)) return false; p.fl = s.f + 1; p.on = null; }
      p.x = x; p.z = z;
      return true;
    }
    const up = stairsOf(k, xs, p.fl), down = stairsOf(k, xs, p.fl - 1);
    if (up && inRect(rectOf(up), x, z)) {
      if (p.z >= up.zb - 0.02 && Math.abs(x - up.x) <= up.w / 2 - 0.15) { p.on = up; p.x = x; p.z = z; return true; }
      return false;
    }
    if (down && inRect(rectOf(down), x, z, RAD * 0.6)) {
      if (p.z <= down.zt + 0.02 && Math.abs(x - down.x) <= down.w / 2 - 0.15 && inRect(rectOf(down), x, z)) { p.on = down; p.x = x; p.z = z; return true; }
      return false;
    }
    if (!this.freeAt(x, z, p.fl) && this.freeAt(p.x, p.z, p.fl)) return false;   // 이미 끼어 있으면 빠져나갈 수 있게
    p.x = x; p.z = z;
    return true;
  }
  // (x,z) 가까이에서 서 있을 수 있는 빈자리
  freeSpot(x, z, fl) {
    const R = this.R, k = this.st.k, xs = this.st.x;
    const ok = (px, pz) => Math.abs(px) <= R.W / 2 - RAD - 0.02 && Math.abs(pz) <= R.D / 2 - RAD - 0.02 && this.freeAt(px, pz, fl)
      && ![stairsOf(k, xs, fl), stairsOf(k, xs, fl - 1)].some((s) => s && inRect({ x: s.x, z: s.z, w: s.w, d: s.d }, px, pz, RAD));
    for (let r = 0.9; r < Math.max(R.W, R.D); r += 0.25) {
      for (let a = 0; a < 16; a++) { const px = x + Math.cos(a / 16 * Math.PI * 2) * r, pz = z + Math.sin(a / 16 * Math.PI * 2) * r; if (ok(px, pz)) return { x: px, z: pz }; }
    }
    return { x: 0, z: R.D / 2 - 0.6 };
  }
  freeAt(x, z, fl) {
    for (const q of (this.blocks && this.blocks[fl]) || []) if (inRect(q, x, z, RAD)) return false;
    return true;
  }
  walkPose() {
    const p = this.pl;
    const y = this.sit ? this.sit.y + 0.8 : this.feetY() + EYE + Math.sin(p.bob) * 0.025;
    // 일어나는 연출 (침대에서 시작)
    let pitch = p.pitch;
    if (this.wake) { const k = (performance.now() - this.wake) / 1600; if (k >= 1) this.wake = null; else pitch = -1.1 + (p.pitch + 1.1) * (1 - Math.pow(1 - k, 3)); }
    const cp = Math.cos(pitch);
    const f = [Math.sin(p.yaw) * cp, Math.sin(pitch), -Math.cos(p.yaw) * cp];
    return { eye: [p.x, y, p.z], tgt: [p.x + f[0], y + f[1], p.z + f[2]], fov: FOV, near: 0.05 };
  }
  editPose() {
    const R = this.R, w = innerWidth, h = innerHeight, ed = this.ed;
    const tanH = Math.tan(FOV / 2), aspect = w / h;
    // 아래쪽 꾸미기 판을 피해 방 전체가 보이게
    const usable = 0.72;
    const hgt = Math.max((R.W + 1.5) / (2 * tanH * aspect), (R.D + 1.5) / (2 * tanH * usable)) * 1.18 + INTERIOR.height;
    const y0 = ed.fl * INTERIOR.height;
    const cz = (1 - usable) * tanH * hgt;   // 화면 위쪽으로 방을 올림
    ed.view = { hgt, tanH, aspect, cz };
    return { eye: [0, y0 + hgt, cz + 0.001], tgt: [0, y0, cz], fov: FOV, up: [0, 0, -1], near: 0.1 };
  }
  // 예전 이름 (테스트 스크립트 호환)
  editCamera() { this.setCam((({ eye, tgt, fov, up }) => ({ eye: this.W(...eye), tgt: this.W(...tgt), fov, up, near: 0.1 }))(this.editPose())); }
  // 꾸미기 화면에서 화면 좌표 → 바닥 좌표
  pickFloor(cx, cy) {
    const v = this.ed.view, w = innerWidth, h = innerHeight;
    const nx = (cx / w) * 2 - 1, ny = 1 - (cy / h) * 2;
    return { x: nx * v.tanH * v.aspect * v.hgt, z: v.cz - ny * v.tanH * v.hgt };
  }

  // ---------- 상호작용 ----------
  // 바라보는 쪽 가까운 대상
  target() {
    const p = this.pl, st = this.st, R = this.R;
    if (p.on) return null;
    const fw = [Math.sin(p.yaw), -Math.cos(p.yaw)];
    let best = null, bs = -1;
    const consider = (x, z, range, act) => {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d > range) return;
      const dot = d < 0.01 ? 1 : (dx * fw[0] + dz * fw[1]) / d;
      if (dot < 0.25 && d > 0.9) return;
      const sc = dot * 2 - d;
      if (sc > bs) { bs = sc; best = act; }
    };
    if (this.sit) return { kind: 'sitting' };
    st.f.forEach((raw, n) => {
      const it = norm(raw);
      if (it.fl === p.fl && SEATS[it.k]) consider(it.x, it.z, 1.5, { kind: 'seat', n, it });
      if (it.fl !== p.fl || !ACT_ITEMS[it.k]) return;
      consider(it.x, it.z, it.k === 'bed' ? 1.9 : 1.7, { kind: it.k, n, it });
    });
    if (p.fl === 0) {
      const ws = workSpotOf(st.k, st.x);
      if (ws && WORK.names[st.k]) consider(ws[0], ws[1] - 0.6, 2.0, { kind: 'work' });
      const fx = fixedOf(st.k, st.x)[0];
      if (SERVICE[st.k] && fx) consider(clamp(p.x, fx.x - fx.w / 2, fx.x + fx.w / 2), fx.z, 1.9, { kind: 'counter' });
      if (st.k === 'capital' && fx) consider(fx.x, fx.z, 2.4, { kind: 'throne' });
      consider(0, R.D / 2 - 0.2, 1.6, { kind: 'door' });
    }
    return best;
  }
  actions() {
    const tg = this.target(), st = this.st, me = S.me;
    if (!tg || !me) return [];
    const myClerk = st.who.some((w) => w.id === S.you && w.clerk);
    switch (tg.kind) {
      case 'bed': {
        if (st.k !== 'house') return [['nap', '🛏 잠깐 눕기']];
        const isHome = st.home && Math.hypot(st.home.x - tg.it.x, st.home.z - tg.it.z) < 0.3 && st.home.fl === tg.it.fl;
        return isHome ? [['unhome', '🛏 리스폰 해제'], ['nap', '😴 눕기']] : [['sethome', '🛏 여기서 시작하기', tg.n], ['nap', '😴 눕기']];
      }
      case 'clock': case 'wallclock': return [['clock', '🕰 시각 보기']];
      case 'piano': return [['piano', '🎹 연주하기']];
      case 'bathtub': return [['bath', '🛁 목욕하기']];
      case 'mirror': return [['mirror', '🪞 거울 보기']];
      case 'globe': return [['globe', '🌍 지구본 돌리기']];
      case 'fireplace': return [['fire', '🔥 불 쬐기']];
      case 'work': return [['work', `🛠 ${WORK.names[st.k]}`]];
      case 'counter': {
        const out = [];
        const pc = S.parcels.get(st.i);
        const member = pc && me.n && pc.o === 'n:' + me.n;
        if (!myClerk) out.push(['menu', st.k === 'tavern' ? '🍺 주문하기' : '🛒 주문하기']);
        out.push(['stall', '🏷 진열대']);
        if (member) out.push(myClerk ? ['clerkoff', '🧑‍🍳 점원 그만하기'] : ['clerkon', '🧑‍🍳 점원 서기']);
        return out;
      }
      case 'sitting': return [['stand', '🧍 일어나기']];
      case 'seat': return [['sit', '🪑 앉기', tg.n]];
      case 'throne': {
        const pc = S.parcels.get(st.i), n = me.n && S.nations.get(me.n);
        const emp = n && n.emp === S.you && pc && pc.o === 'n:' + n.id;
        return emp ? [['throne', '👑 옥좌에 앉기']] : [['thronelook', '👑 옥좌 살펴보기']];
      }
      case 'door': return [['exit', '🚪 나가기']];
    }
    return [];
  }
  act(a, arg) {
    const st = this.st, me = S.me;
    sfx.click();
    switch (a) {
      case 'exit': this.exit(); break;
      case 'sethome': this.net.send({ t: 'sethome', n: arg }); break;
      case 'unhome': this.net.send({ t: 'unhome' }); break;
      case 'nap': this.wake = performance.now(); this.flash('잠깐 누웠다 일어났어요. 개운해요!'); break;
      case 'clock': { const d = new Date(); sfx.chime ? sfx.chime() : sfx.quest(); this.flash(`지금은 ${d.getHours()}시 ${String(d.getMinutes()).padStart(2, '0')}분이에요.`); break; }
      case 'piano': this.playPiano(); break;
      case 'bath': sfx.pop(); this.flash('따뜻한 물에 몸을 담갔어요. 피로가 싹 풀려요!'); break;
      case 'mirror': { const n = me.n && S.nations.get(me.n); this.flash(`거울 속에는… ${me.name}${n ? ` (${n.name})` : ''}, 오늘도 멋져요!`); break; }
      case 'globe': this.flash(['세상은 넓어요. 바다 건너에도 나라가 있을까요?', '지구본이 빙글빙글 돌아요.', '언젠가 이 땅을 다 차지할 거예요!'][Math.floor(Math.random() * 3)]); break;
      case 'fire': this.flash('타닥타닥… 불이 따뜻해요.'); break;
      case 'thronelook': this.flash('나라의 옥좌예요. 황제만 앉을 수 있어요.'); break;
      case 'throne': { const q = fixedOf(st.k, st.x).find((f) => f.k === 'throne'); if (q) { this.sitAt(q.x, q.z + 0.05, 1.22, 0); this.flash('👑 옥좌에 앉았어요. 움직이면 일어나요.'); } break; }
      case 'sit': {
        const it = norm(st.f[arg]), seats = SEATS[it.k] || [], th = (it.r || 0) * Math.PI / 2, c = Math.cos(th), sn = Math.sin(th);
        let best = null, bd = 1e9;
        for (const [lx, lz, h] of seats) { const x = it.x + c * lx + sn * lz, z = it.z - sn * lx + c * lz, d = Math.hypot(x - this.pl.x, z - this.pl.z); if (d < bd) { bd = d; best = [x, z, h]; } }
        if (best) this.sitAt(best[0], best[1], best[2], th, it.fl);
        break;
      }
      case 'stand': this.stand(); break;
      case 'work': this.startWork(); break;
      case 'menu': this.menu = this.menu ? null : 'order'; break;
      case 'stall': this.ui.open('stall', `${st.i}:${st.s}`); break;
      case 'clerkon': this.net.send({ t: 'clerk', on: true }); { const cs = clerkSpotOf(st.k, st.x); if (cs) { this.pl.x = cs[0]; this.pl.z = cs[1]; this.pl.yaw = Math.PI; } } break;
      case 'clerkoff': this.net.send({ t: 'clerk', on: false }); break;
      case 'order': this.net.send({ t: 'order', item: arg }); break;
    }
    this.renderHud(true);
  }
  // 앉기: 자리 위로 옮기고 그 가구가 보는 쪽을 본다. 움직이면 일어난다.
  sitAt(x, z, h, th, fl) {
    const p = this.pl, f = fl !== undefined ? fl : p.fl;
    this.sit = { y: f * INTERIOR.height + h, back: { x: p.x, z: p.z } };
    p.x = x; p.z = z; p.yaw = Math.PI - th; p.pitch = -0.1;
    sfx.pop();
  }
  stand() {
    if (!this.sit) return;
    const b = this.sit.back;
    this.sit = null;
    this.pl.x = b.x; this.pl.z = b.z;
    this.renderHud(true);
  }
  playPiano() {
    const notes = [523, 587, 659, 698, 784, 880, 988, 1047];
    const tunes = [[0, 2, 4, 2, 0, 4, 7], [4, 3, 4, 3, 4, 1, 3, 2, 0], [0, 0, 4, 4, 5, 5, 4]];
    const tune = tunes[Math.floor(Math.random() * tunes.length)];
    tune.forEach((n, i) => setTimeout(() => sfx.note ? sfx.note(notes[n]) : sfx.pop(), i * 230));
    this.flash('🎵 띵똥띵똥~');
  }
  flash(text) { this.ui.toast(text); }

  // 작업 미니게임: 움직이는 표시가 가운데 칸에 있을 때 누르기 × 횟수
  startWork() {
    if (this.work) return;
    this.work = { hits: 0, t: 0, need: WORK.hits, done: false };
    this.renderHud(true);
  }
  tickWork(dt) {
    const w = this.work;
    if (w.done) return;
    w.t += dt;
    const pos = (Math.sin(w.t * 3.2) + 1) / 2;
    w.pos = pos;
    const mk = $('iworkmk');
    if (mk) mk.style.left = (pos * 100) + '%';
  }
  hitWork() {
    const w = this.work;
    if (!w || w.done) return;
    if (Math.abs(w.pos - 0.5) < 0.13) {
      w.hits++; sfx.chop();
      if (w.hits >= w.need) { w.done = true; this.net.send({ t: 'work' }); setTimeout(() => { if (this.work === w) { this.work = null; this.renderHud(true); } }, 1500); }
    } else { sfx.error(); }
    this.renderHud(true);
  }

  // ---------- 꾸미기 ----------
  startEdit() {
    if (!this.st.edit) return;
    this.stand();
    this.ed = { fl: this.pl.fl, items: this.st.f.map(norm), base: this.st.f, sel: null, pal: null, tab: 'live', chk: { items: [] }, saving: false };
    this.validate();
    this.dirty = true;
    this.renderHud(true);
  }
  endEdit() { this.ed = null; this.dirty = true; this.renderHud(true); }
  validate() {
    const ed = this.ed;
    ed.chk = checkLayout(this.st.k, ed.items.map(tup), this.st.x);
    // 비용 미리 계산 (서버와 같은 규칙)
    const cnt = (arr) => { const c = {}; for (const a of arr) c[a[0] || a.k] = (c[a[0] || a.k] || 0) + 1; return c; };
    const oldC = cnt(ed.base), newC = cnt(ed.items.map(tup));
    let cost = 0, refund = 0;
    for (const k of new Set([...Object.keys(oldC), ...Object.keys(newC)])) {
      const d = (newC[k] || 0) - (oldC[k] || 0);
      if (d > 0) cost += d * FURNITURE[k].price; else if (d < 0) refund += Math.floor(-d * FURNITURE[k].price * INTERIOR.refund);
    }
    ed.cost = cost; ed.refund = refund;
    this.dirty = true;
  }
  // 벽 장식은 가장 가까운 벽에 붙이고 방 안쪽을 보게 한다
  wallSnap(it) {
    const R = this.R, def = FURNITURE[it.k];
    const dists = [[R.D / 2 + it.z, 0], [R.W / 2 + it.x, 1], [R.D / 2 - it.z, 2], [R.W / 2 - it.x, 3]];
    dists.sort((a, b) => a[0] - b[0]);
    it.r = dists[0][1];
    const { w, d } = footprint(it.k, it.r);
    if (it.r === 0) it.z = -R.D / 2 + d / 2; else if (it.r === 2) it.z = R.D / 2 - d / 2;
    else if (it.r === 1) it.x = -R.W / 2 + w / 2; else it.x = R.W / 2 - w / 2;
    if (it.r % 2) it.z = clamp(it.z, -R.D / 2 + d / 2, R.D / 2 - d / 2); else it.x = clamp(it.x, -R.W / 2 + w / 2, R.W / 2 - w / 2);
    void def;
  }
  placeAt(it, x, z) {
    const R = this.R, { w, d } = footprint(it.k, it.r);
    it.x = snapIn(x, -R.W / 2 + w / 2, R.W / 2 - w / 2);
    it.z = snapIn(z, -R.D / 2 + d / 2, R.D / 2 - d / 2);
    if (FURNITURE[it.k].wall) {
      this.wallSnap(it);
      const f = footprint(it.k, it.r);
      it.x = snapIn(it.x, -R.W / 2 + f.w / 2, R.W / 2 - f.w / 2); it.z = snapIn(it.z, -R.D / 2 + f.d / 2, R.D / 2 - f.d / 2);
    }
  }
  itemAt(x, z) {
    const ed = this.ed;
    let best = -1, bp = -1;
    ed.items.forEach((it, i) => {
      if (it.fl !== ed.fl) return;
      const { w, d } = footprint(it.k, it.r);
      if (!inRect({ x: it.x, z: it.z, w: Math.max(w, 0.35), d: Math.max(d, 0.35) }, x, z)) return;
      const def = FURNITURE[it.k];
      const pri = def.small ? 4 : def.wall ? 3 : def.flat ? 1 : 2;
      if (pri > bp) { bp = pri; best = i; }
    });
    return best;
  }
  drawEditMarks() {
    const r = this.r, ed = this.ed, H = INTERIOR.height;
    const used = new Set();
    const mark = (it, col) => {
      const { w, d } = footprint(it.k, it.r);
      const m = this.footMesh(w + 0.06, d + 0.06, col);
      if (!used.has(m)) { r.begin(m); used.add(m); }
      const y = ed.fl * H + (FURNITURE[it.k].wall ? 0.02 : 0.01);
      const wp = this.W(it.x, y, it.z);
      r.add(m, wp[0], wp[1], wp[2], 0, 1, 1, 1, this.T.K);
    };
    const bad = ed.chk.err ? ed.chk.bad : -1;
    ed.items.forEach((it, i) => {
      if (it.fl !== ed.fl) return;
      if (i === bad) mark(it, '#ff4a3a');
      else if (i === ed.sel) mark(it, '#ffd23a');
    });
    for (const m of used) { r.upload(m); r.draw(m); }
  }

  // ---------- 입력 ----------
  bindInput() {
    const canvas = this.r.canvas;
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.st) return;
      canvas.setPointerCapture(e.pointerId);
      if (this.ed) {
        const p = this.pickFloor(e.clientX, e.clientY), ed = this.ed;
        let i = this.itemAt(p.x, p.z);
        // 소품은 가구 위에도 바로 놓는다
        if (ed.pal && FURNITURE[ed.pal].small && (i < 0 || !FURNITURE[ed.items[i].k].small)) i = -1;
        if (i < 0 && ed.pal) {
          const def = FURNITURE[ed.pal];
          if (ed.items.length >= INTERIOR.maxItems) { this.ui.toast(`가구는 최대 ${INTERIOR.maxItems}개까지예요.`, 'err'); return; }
          const it = { k: ed.pal, x: 0, z: 0, r: 0, fl: ed.fl, c: 0 };
          this.placeAt(it, p.x, p.z);
          ed.items.push(it); i = ed.items.length - 1;
          sfx.pop();
          if (!def.small && !def.wall) ed.pal = ed.pal;  // 같은 가구를 계속 놓을 수 있게 유지
          this.validate();
        }
        ed.sel = i >= 0 ? i : null;
        drag = i >= 0 ? { id: e.pointerId, i, ox: ed.items[i].x - p.x, oz: ed.items[i].z - p.z, moved: false } : null;
        this.dirty = true; this.renderHud(true);
      } else drag = { id: e.pointerId, x: e.clientX, y: e.clientY, look: true };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.st || !drag || drag.id !== undefined && drag.id !== e.pointerId) return;
      if (drag.look) {
        const k = 0.0045;
        this.pl.yaw += (e.clientX - drag.x) * k;
        this.pl.pitch = clamp(this.pl.pitch - (e.clientY - drag.y) * k, -1.25, 1.2);
        drag.x = e.clientX; drag.y = e.clientY;
      } else if (this.ed && drag.i != null) {
        const p = this.pickFloor(e.clientX, e.clientY), it = this.ed.items[drag.i];
        if (!it) return;
        this.placeAt(it, p.x + drag.ox, p.z + drag.oz);
        drag.moved = true;
        this.validate();
      }
    });
    const end = () => { drag = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    window.addEventListener('keydown', (e) => {
      if (!this.st || e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (this.ed) {
        if (k === 'r' && this.ed.sel != null) this.edAct('rot');
        else if ((k === 'delete' || k === 'backspace') && this.ed.sel != null) this.edAct('del');
        else if (k === 'escape') this.endEdit();
        return;
      }
      if (k === 'e' || k === ' ') {
        e.preventDefault();
        if (this.work) return this.hitWork();
        const a = this.actions()[0];
        if (a) this.act(a[0], a[2]);
      } else if (k === 'escape') { if (this.menu) { this.menu = null; this.renderHud(true); } }
    });
    $('inview').addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (!b || !this.st) return;
      const a = b.dataset.i, v = b.dataset.v;
      if (a === 'act') this.act(b.dataset.a, b.dataset.n != null ? +b.dataset.n : v);
      else if (a === 'hit') this.hitWork();
      else if (a === 'stopwork') { this.work = null; this.renderHud(true); }
      else if (a === 'stall') { this.topMore = false; this.ui.open('stall', `${this.st.i}:${this.st.s}`); }
      else if (a === 'topmore') { this.topMore = !this.topMore; this.renderHud(true); }
      else if (a === 'edit') { this.topMore = false; this.startEdit(); }
      else if (a === 'house') { this.topMore = false; this.menu = this.menu === 'house' ? null : 'house'; this.renderHud(true); }
      else if (a.startsWith('rs')) this.houseAct(a, b);
      else this.edAct(a, v);
    });
  }
  edAct(a, v) {
    const ed = this.ed, st = this.st;
    if (!ed) return;
    const it = ed.sel != null ? ed.items[ed.sel] : null;
    sfx.click();
    if (a === 'tab') { ed.tab = v; ed.pal = null; }
    else if (a === 'pal') { ed.pal = ed.pal === v ? null : v; ed.sel = null; }
    else if (a === 'floor') { ed.fl = +v; ed.sel = null; this.dirty = true; }
    else if (a === 'rot' && it) { it.r = (it.r + 1) % 4; if (FURNITURE[it.k].wall) this.wallSnap(it); this.placeAt(it, it.x, it.z); this.validate(); }
    else if (a === 'del' && it) { ed.items.splice(ed.sel, 1); ed.sel = null; this.validate(); }
    else if (a === 'dup' && it) {
      if (ed.items.length >= INTERIOR.maxItems) return;
      const c = { ...it }; this.placeAt(c, it.x + 0.6, it.z + 0.6); ed.items.push(c); ed.sel = ed.items.length - 1; this.validate();
    } else if (a === 'col' && it) { it.c = +v; this.validate(); }
    else if (a === 'save') {
      if (ed.chk.err) { this.ui.toast(ed.chk.err, 'err'); return; }
      ed.saving = true;
      this.net.send({ t: 'furnish', items: ed.items.map(tup) });
    } else if (a === 'cancel') { this.endEdit(); return; }
    else if (a === 'wc') this.net.send({ t: 'style', wc: +v, fc: st.x.fc != null ? st.x.fc : this.defaultFloor() });
    else if (a === 'fc') this.net.send({ t: 'style', wc: st.x.wc || 0, fc: +v });
    else if (a === 'expand') {
      if (!confirm(v === 'floor' ? '한 층을 더 올릴까요? (증축은 되돌릴 수 없어요)' : '방을 넓힐까요? (증축은 되돌릴 수 없어요)')) return;
      const [kind, to] = v.split(':');
      this.net.send({ t: 'expand', kind, to });
    }
    this.dirty = true;
    this.renderHud(true);
  }
  defaultFloor() { return { smelter: 2, sawmill: 1, workshop: 1, warehouse: 2, barracks: 2, tower: 2, tavern: 1, capital: 5 }[this.st.k] || 0; }

  // ---------- 화면 UI ----------
  buildHud() {
    const el = document.createElement('div');
    el.id = 'inview'; el.className = 'hidden';
    el.innerHTML = '<div id="ilabels"></div><div id="itop"></div><div id="icross"></div><div id="iact"></div><div id="ipanel"></div>';
    document.body.appendChild(el);
  }
  renderHud(force) {
    if (!this.st) return;
    const st = this.st, ed = this.ed, def = BUILDINGS[st.k], R = this.R;
    const floorTxt = R.floors > 1 ? ` · ${(this.ed ? ed.fl : this.pl.fl) + 1}층` : '';
    const top = `<div class="ibar"><b>${def.name}</b><small> Lv${st.lv}${floorTxt}</small>
      ${ed ? '' : (() => {
        const extra = [st.edit ? '<button class="mi" data-i="edit">🛋 꾸미기</button>' : '', st.k === 'house' && (st.owner || st.rs.some((r) => r.p === S.you)) ? '<button class="mi" data-i="house">👪 같이 살기</button>' : ''].join('');
        const hb = (S.parcels.get(st.i) || { b: [] }).b[st.s], nsl = (hb && hb.sl || []).length;
        const shopBtn = hb && (nsl || canStallHere(S.parcels.get(st.i), hb)) ? `<button class="btn small ${nsl ? 'primary' : ''}" data-i="stall">🛒 가게${nsl ? ` ${nsl}` : ''}</button>` : '';
        return `<button class="btn small" data-i="act" data-a="exit">🚪 나가기</button>${shopBtn}${extra ? `<button class="btn small ${this.topMore ? 'on' : ''}" data-i="topmore" aria-label="더 보기">⋯</button>` : ''}</div>${extra && this.topMore ? `<div class="itopmenu">${extra}</div>` : ''}`;
      })()}${ed ? '</div>' : ''}`;
    let act = '', panel = '';
    if (ed) {
      panel = this.editHtml();
    } else if (this.work) {
      const w = this.work;
      act = `<div class="iwork"><div class="iwt">${WORK.names[st.k]} <b>${w.hits}/${w.need}</b></div>
        <div class="iwbar"><i class="sweet"></i><i id="iworkmk"></i></div>
        <div class="row"><button class="btn primary" data-i="hit">${w.done ? '완료!' : '탕! (E)'}</button><button class="btn small" data-i="stopwork">그만</button></div></div>`;
    } else {
      const acts = this.actions();
      act = acts.map(([a, label, n]) => `<button class="btn primary" data-i="act" data-a="${a}" ${n != null ? `data-n="${n}"` : ''}>${label}${acts[0][0] === a ? ' <small>E</small>' : ''}</button>`).join('');
      if (this.menu === 'house') panel = this.houseHtml();
      if (this.menu === 'order' && SERVICE[st.k]) {
        const clerk = st.who.find((w) => w.clerk && w.id !== S.you);
        panel = `<div class="imenu"><h4>${st.k === 'tavern' ? '주점 메뉴' : '가게 물건'}</h4>
          ${clerk ? `<small>점원: ${esc(clerk.name)}</small>` : '<small>점원이 없어요. 나라 사람이 점원을 서야 주문할 수 있어요.</small>'}
          ${Object.entries(SERVICE[st.k].items).map(([k, it]) => `<div class="item"><div class="grow">${it.name}<small> · 경험치 +${it.xp}</small></div><button class="btn small primary" data-i="act" data-a="order" data-v="${k}" ${clerk ? '' : 'disabled'}>${it.price}골드</button></div>`).join('')}
          <button class="btn small" data-i="act" data-a="menu">닫기</button></div>`;
      }
    }
    const html = top + '|' + act + '|' + panel;
    if (!force && html === this.lastHud) return;
    // 입력 중인 버튼을 지우지 않게, 바뀐 부분만
    if (this.lastTop !== top) { $('itop').innerHTML = top; this.lastTop = top; }
    if (this.lastAct !== act) { $('iact').innerHTML = act; this.lastAct = act; }
    if (this.lastPanel !== panel) { $('ipanel').innerHTML = panel; this.lastPanel = panel; }
    $('icross').classList.toggle('hidden', !!ed);
    $('inview').classList.toggle('editing', !!ed);
    document.body.classList.toggle('iedit', !!ed);
    this.lastHud = html;
  }
  houseHtml() {
    const st = this.st;
    const per = (d) => (d === 1 ? '매일' : d === 7 ? '매주' : `${d}일마다`);
    const rows = st.rs.map((r) => `<div class="item"><div class="grow">${esc(r.pn)}<small> · ${r.k === 'tenant' ? `세입자 · ${per(r.per)} ${r.rent}골드` : '동거인'}</small></div>
      ${st.owner ? `<button class="btn small danger" data-i="rskick" data-p="${r.p}">내보내기</button>` : r.p === S.you ? '<button class="btn small danger" data-i="rsleave">이 집에서 나가기</button>' : ''}</div>`).join('') || '<div class="item desc">아직 함께 사는 사람이 없어요.</div>';
    const form = st.owner ? `<h4 style="margin:10px 0 4px">같이 살 사람 부르기</h4>
      <div class="irs"><input id="rsname" placeholder="플레이어 이름 (접속 중)" maxlength="16">
      <select id="rskind"><option value="mate">동거인 (무료)</option><option value="tenant">세입자 (월세)</option></select>
      <input id="rsrent" type="number" min="1" value="30" title="월세(골드)" style="width:70px">
      <select id="rsper">${HOUSING.periodsDays.map((d) => `<option value="${d}">${per(d)}</option>`).join('')}</select>
      <button class="btn small primary" data-i="rsinvite">제안 보내기</button></div>
      <small>상대가 수락하면 같이 들어오고 꾸미고, 침대에서 「여기서 시작하기」를 할 수 있어요. 월세는 주기마다 자동으로 받아요 (못 내면 계약 끝).</small>` : '';
    const reqs = st.owner && (st.rq || []).length ? `<h4 style="margin:10px 0 4px">📝 임대 신청</h4>${st.rq.map((q) => `<div class="item"><div class="grow">${esc(q.pn)}</div><button class="btn small primary" data-i="rsok" data-p="${q.p}">수락</button><button class="btn small" data-i="rsno" data-p="${q.p}">거절</button></div>`).join('')}` : '';
    return `<div class="imenu">${reqs}<h4>👪 같이 사는 사람 <small style="display:inline">(${st.rs.length}/${HOUSING.maxResidents})</small></h4>${rows}${form}
      <button class="btn small" data-i="house">닫기</button></div>`;
  }
  houseAct(a, b) {
    const st = this.st;
    if (a === 'rsinvite') {
      const name = $('rsname').value.trim(), k = $('rskind').value;
      if (!name) return this.ui.toast('이름을 적어 주세요.', 'err');
      this.net.send({ t: 'resoffer', i: st.i, s: st.s, name, k, rent: +$('rsrent').value, per: +$('rsper').value });
    } else if (a === 'rskick') { if (confirm('이 사람과 같이 살기를 끝낼까요?')) this.net.send({ t: 'reskick', i: st.i, s: st.s, p: b.dataset.p }); }
    else if (a === 'rsok') this.net.send({ t: 'rentok', i: st.i, s: st.s, p: b.dataset.p });
    else if (a === 'rsno') this.net.send({ t: 'rentno', i: st.i, s: st.s, p: b.dataset.p });
    else if (a === 'rsleave') { if (confirm('이 집에서 나갈까요?')) this.net.send({ t: 'resleave', i: st.i, s: st.s }); }
  }
  // 같이 살기 제안 받기 (밖에 있어도)
  showOffer(o) {
    let el = $('resoffer');
    if (!el) { el = document.createElement('div'); el.id = 'resoffer'; document.body.appendChild(el); }
    const per = o.per === 1 ? '매일' : o.per === 7 ? '매주' : `${o.per}일마다`;
    el.innerHTML = `<b>${esc(o.fn)}</b>님이 ${o.k === 'tenant' ? `세입자로 들어오라고 해요.<br><small>${per} ${o.rent}골드 (지금 첫 월세를 내요)</small>` : '같이 살자고 해요! (동거인, 무료)'}
      <div class="row"><button class="btn primary" data-o="yes">수락</button><button class="btn" data-o="no">거절</button></div>`;
    el.classList.remove('hidden');
    sfx.coin();
    el.onclick = (e) => {
      const b = e.target.closest('[data-o]');
      if (!b) return;
      this.net.send({ t: b.dataset.o === 'yes' ? 'resaccept' : 'resdecline', id: o.id });
      el.classList.add('hidden');
    };
    clearTimeout(this.offerTimer);
    this.offerTimer = setTimeout(() => el.classList.add('hidden'), HOUSING.offerExpireSec * 1000);
  }
  editHtml() {
    const ed = this.ed, st = this.st, R = this.R, me = S.me;
    const tabs = [...Object.entries(FURN_CATS), ['finish', '마감'], ['expand', '증축']];
    let body = '';
    if (FURN_CATS[ed.tab]) {
      body = `<div class="ipal">${FURN_KEYS.filter((k) => FURNITURE[k].cat === ed.tab).map((k) => `<button class="pal ${ed.pal === k ? 'on' : ''}" data-i="pal" data-v="${k}">${FURNITURE[k].name}<small>${FURNITURE[k].price}골드</small></button>`).join('')}</div>
        <small class="desc">${ed.pal ? `빈 바닥을 누르면 ${FURNITURE[ed.pal].name}을(를) 놓아요.` : '고른 뒤 바닥을 누르면 놓여요. 놓인 가구는 끌어서 옮겨요.'}</small>`;
    } else if (ed.tab === 'finish') {
      const wc = st.x.wc || 0, fc = st.x.fc != null ? st.x.fc : this.defaultFloor();
      body = `<div class="desc">벽 색</div><div class="ipal">${INTERIOR.wallColors.map((c, i) => `<button class="sw ${wc === i ? 'on' : ''}" style="background:${c}" data-i="wc" data-v="${i}"></button>`).join('')}</div>
        <div class="desc">바닥</div><div class="ipal">${INTERIOR.floorKinds.map((n, i) => `<button class="pal ${fc === i ? 'on' : ''}" data-i="fc" data-v="${i}">${n}</button>`).join('')}</div><small class="desc">마감은 무료이고 바로 바뀌어요.</small>`;
    } else if (st.k === 'capital') {
      body = '<div class="desc">궁전은 밖에서 <b>업그레이드</b>하면 커져요.<br>성채(1층·1필지) → 왕궁(2층·2필지) → 대궁전(3층·4필지)</div>';
    } else {
      const used = (R.floors - 1) + (st.x.ext || 0) + (st.x.grow || 0), slots = INTERIOR.slotsFor(st.lv);
      const left = slots - used;
      body = `<div class="desc">건물 레벨마다 한 번 증축할 수 있어요. 남은 증축 <b>${left}</b>번 (Lv${st.lv})</div>
        <div class="row"><button class="btn primary" data-i="expand" data-v="floor" ${left > 0 && R.floors < INTERIOR.maxFloors ? '' : 'disabled'}>⬆ ${R.floors + 1}층 올리기</button>
        ${this.world ? growOptions(S.parcels.get(st.i) || { b: [] }, st.s, st.x.sz).map((z) => `<button class="btn primary" data-i="expand" data-v="room:${z}" ${left > 0 ? '' : 'disabled'}>↔ ${FREEBUILD.sizes[z].name}로 넓히기</button>`).join('') || '<small class="desc">옆 칸이 비어 있으면 땅을 더 써서 넓힐 수 있어요.</small>'
          : `<button class="btn primary" data-i="expand" data-v="room" ${left > 0 ? '' : 'disabled'}>↔ 방 넓히기 (+${INTERIOR.extW}칸)</button>`}</div>
        ${this.world ? '<small class="desc">넓히거나 층을 올리면 밖에서 보는 집 모양도 똑같이 바뀌어요.</small>' : ''}
        ${left > 0 ? '' : '<small class="desc">밖에서 건물을 업그레이드하면 증축할 수 있어요.</small>'}
        ${st.k === 'house' ? '<small class="desc">집에 층을 올리면 새 층에 침대가 하나 생겨요.</small>' : ''}`;
    }
    const it = ed.sel != null ? ed.items[ed.sel] : null;
    const selHtml = it ? `<div class="isel"><b>${FURNITURE[it.k].name}</b>
      <button class="btn small" data-i="rot">⟳ 돌리기 <small>R</small></button><button class="btn small" data-i="dup">⧉ 복제</button><button class="btn small danger" data-i="del">🗑 치우기</button>
      <span class="ipal">${FURN_COLORS.map((c, i) => `<button class="sw ${it.c === i ? 'on' : ''}" style="background:${c || 'linear-gradient(135deg,#d33,#36c)'}" data-i="col" data-v="${i}" title="${c ? '' : '나라 색'}"></button>`).join('')}</span></div>` : '';
    const floors = R.floors > 1 ? `<span class="ifl">${Array.from({ length: R.floors }, (_, f) => `<button class="btn small ${ed.fl === f ? 'primary' : ''}" data-i="floor" data-v="${f}">${f + 1}층</button>`).join('')}</span>` : '';
    const money = ed.cost || ed.refund ? `${ed.cost ? `-${ed.cost}` : ''}${ed.refund ? ` +${ed.refund}` : ''}골드` : '';
    const lack = me && me.gold + ed.refund < ed.cost;
    return `<div class="iedit">
      <div class="ietop">${floors}<span class="grow"></span>
        ${ed.chk.err ? `<span class="ierr">⚠ ${ed.chk.err}</span>` : `<small>${ed.items.length}/${INTERIOR.maxItems}</small>`}
        <button class="btn small" data-i="cancel">취소</button>
        <button class="btn small primary" data-i="save" ${ed.chk.err || lack || ed.saving ? 'disabled' : ''}>${ed.saving ? '저장 중…' : `저장 ${money}`}</button></div>
      ${selHtml}
      <div class="itabs">${tabs.map(([k, n]) => `<button class="${ed.tab === k ? 'on' : ''}" data-i="tab" data-v="${k}">${n}</button>`).join('')}</div>
      ${body}</div>`;
  }
}
