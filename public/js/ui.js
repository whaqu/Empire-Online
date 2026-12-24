// 화면 UI (한국어). 판정은 서버가 하고, 여기서는 보여주고 명령만 보낸다.
import { rankPerms } from '../shared/perms.js';
import { RideBar, excTap } from './travel-ui.js';
import { PlantMode } from './plantmode.js';
import { PALACE, powerReason, CATCHUP, gatherAmount, gatherSecs, shieldReason, ISLANDS, BOAT, WAR, levelCost, FREEBUILD, WALKIN, WORLD, PLAYER, PLANT, LAND, BAG_TIERS, bagCapFor, RENT, RES, RES_KEYS, NODES, NATION, BUILDINGS, BUILD_KEYS, UNITS, UNIT_KEYS, LEVEL_COST_MULT, NPC, QUESTS, LEVEL, FILL } from '../shared/data.js';
import { sfx, confetti, banner, coinsFly, floatAt, shake, setMuted, isMuted } from './fx.js';
import { nodeById, islandAt, posAt, parcelIndex, parcelInfo, parcelCenter, parcelOrigin, slotCenter, CENTER, TOWN_R, tileAt, T, forts as fortDefs, chunk, CHUNKS_PER_ROW, PARCELS_PER_ROW, waterTiles, sideParcels } from '../shared/world.js';
import { portLandOf, MERCHANT } from '../shared/travel.js';
import { armySize } from '../shared/combat.js';
import { Goal, goalBtn } from './goal.js';
import { palaceBox, moveButton } from './palace-ui.js';
import { slaveBox, slaveTag, royalButtons, enslaveForm } from './slave-ui.js';
import { myCan, onlineOf, S, now, myNation, nodeAmount } from './state.js';
import { groundH } from './terrain.js';
import { natMarketHtml, natLandHtml, natAction } from './natmarket-ui.js';
import { fbSizesFor } from './fbedit.js';
import { stallPanel, stallClick, builderLine, canStallHere } from './stall-ui.js';
import { FxEdit, fxSummary, siloRow } from './fxedit.js';
import { BuildMode } from './buildmode.js';
import { BMove } from './bmove.js';
import { Hud, Command, setupModeBar, hubTabs, HUB_TABS, newsHtml } from './hud.js';
import { isWalkin, walkinGeo, buildingDist } from '../shared/interior.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bagCount = (bag) => RES_KEYS.reduce((s, k) => s + (bag[k] || 0), 0);
// 점령 진행(초): 서버가 1초마다 보낸 값 + 받은 뒤 지난 시간
const fillRow = () => `<div class="row"><button class="btn" data-a="fill">🪨 물 메우기 (국고 ${FILL.gold}골드 · 돌 ${FILL.stone})</button></div>`;
const v0slot = (sel) => { const v = S.parcels.get(sel.i), b = v && v.b[sel.slot]; return b && b.k === 'part' ? b.ref : sel.slot; };
export const armyCp = (a) => (a.st === 'hold' && a.cp ? Math.min(WAR.captureSec, Math.floor(a.cp + (performance.now() - (a.recv || 0)) / 1000)) : 0);
// 화질: 기본은 부드럽게 (픽셀 배율 최대 1.5, 그림자 1536). '최고'면 기기 해상도 그대로
export function applyQuality(r) {
  const hi = localStorage.getItem('eo_q') === 'hi';
  r.maxDpr = hi ? 8 : 1.5;
  r.setShadowSize(hi ? 2048 : 1536);
  r.resize();
}
const rankOf = (fame) => { let r = 0; NATION.ranks.forEach((x, i) => { if (fame >= x.min) r = i; }); return r; };
const resChip = (k, n) => `<span class="res"><i class="ri ri-${k}"></i>${k === 'gold' ? '골드' : RES[k].name} ${n}</span>`;
const lvMult = (lv) => 1 + 0.6 * ((lv || 1) - 1);
const fmtLong = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}시간 ${Math.floor((s % 3600) / 60)}분` : s >= 60 ? `${Math.floor(s / 60)}분 ${Math.round(s % 60)}초` : `${Math.max(0, Math.round(s))}초`);
const fmtSec = (s) => (s >= 60 ? `${Math.floor(s / 60)}분 ${Math.round(s % 60)}초` : `${Math.max(0, Math.round(s))}초`);

export class UI {
  constructor(net, scene, cam) {
    this.net = net; this.scene = scene; this.cam = cam;
    this.fxe = new FxEdit(this, scene);   // 공장 만들기
    this.bm = new BuildMode(this, scene);   // 건설 모드
    this.mover = new BMove(this, scene);   // 건물 옮기기
    this.pm = new PlantMode(this, scene);   // 묘목·광맥 격자
    this.ride = new RideBar(this);   // 말 타기·먹이
    // UI 시스템 v2: 행동 바·지휘 모드·모드 바·메뉴 허브 탭
    setupModeBar(this);
    this.hud = new Hud(this);
    this.cmd = new Command(this);
    const tabs = document.createElement('div'); tabs.id = 'hubtabs';
    $('sheet').insertBefore(tabs, $('sheet-body'));
    tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b && b.dataset.tab !== this.panel) this.open(b.dataset.tab); });
    this.sel = null;          // 선택: {type:'node'|'parcel'|'fort'|'town', ...}
    this.pending = null;      // 걸어가서 할 일
    this.panel = null;
    this.chatLog = [];
    this.battles = [];
    this.labels = new Map();
    this.gStart = 0;
    this.lastCtx = '';
    this.miniBase = null;
    document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => this.open(b.dataset.open)));
    $('sheet-close').addEventListener('click', () => this.close());
    $('sheet-body').addEventListener('pointerdown', () => { this.sheetPress = performance.now(); }, true);
    $('sheet-body').addEventListener('input', (e) => { if (e.target.id) e.target.dataset.touched = 1; }, true);
    $('ctx').addEventListener('click', (e) => this.onCtxClick(e));
    $('ctxtab').addEventListener('click', () => { this.drawerOpen = true; this.lastCtx = ''; this.renderCtx(); });
    $('sheet-body').addEventListener('click', (e) => this.onSheetClick(e));
    $('sheet-body').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'chatin') this.sendChat(); e.stopPropagation(); });
    $('ctx').addEventListener('keydown', (e) => e.stopPropagation());
    $('mini').addEventListener('click', () => this.open('map'));
    $('quest').addEventListener('click', () => { const q = this.scene.questTarget; if (q) this.cam.panTo(q.x, q.y); sfx.click(); });
    setInterval(() => this.tickCd(), 500);
    this.shownGot = 0;
    this.gEv = [];
    this.goal = new Goal(this);
    this.goldShown = null;
    this.qTargetAt = 0;
    scene.onHit = (p, nd) => this.onHit(p, nd);
    scene.onFall = (nd) => { const me = this.myPos(); if (Math.hypot(me.x - nd.x, me.y - nd.y) < 12) { sfx.fall(); const sc = this.screenOf(nd.x, 2, nd.y); floatAt(sc.x, sc.y, '쿵!', 'big'); } };
  }

  bagCap() { return S.me ? (S.me.cap || bagCapFor(S.me.bl)) : PLAYER.bagCap; }

  // 카운트다운: 글자만 바꿔서 창을 다시 그리지 않는다 (버튼 누르는 중에 사라지는 것 방지)
  tickCd() {
    for (const el of document.querySelectorAll('.cd')) el.textContent = fmtLong((+el.dataset.end - now()) / 1000);
  }

  screenOf(x, y, z) { const c = this.cam.canvasSize; return this.cam.project(x, y, z, c.w, c.h); }

  // 한 번 내려찍을 때마다: 소리 + 늘어난 만큼 숫자
  onHit(p, nd) {
    if (p.id !== S.you) return;
    if (nd.kind === 'tree') sfx.chop(); else sfx.pick();
    const est = this.gatherEstimate(nd.id);
    const d = est.got - this.shownGot;
    if (d > 0) {
      this.shownGot = est.got;
      const sc = this.screenOf(nd.x, 1.8, nd.y);
      floatAt(sc.x + (Math.random() - 0.5) * 30, sc.y, `+${d} ${RES[est.def.res].name}`);
      setTimeout(() => sfx.pop(), 80);
    }
  }

  send(m) { if (!this.net.send(m)) this.toast('서버와 연결이 끊겼어요. 다시 연결하는 중…', 'err'); }

  // ---------- 내 위치 ----------
  meP() { return S.players.get(S.you); }
  myPos() {
    const p = this.meP();
    if (!p || !p.mv) return { x: CENTER.x, y: CENTER.y, moving: false };
    return posAt(p.mv, now());
  }
  moveTo(x, y) {
    S.steerUntil = 0; // 클릭 이동은 서버가 계산한 경로를 따른다
    this.send({ t: 'move', x: +x.toFixed(2), y: +y.toFixed(2) });
    this.scene.marker = { x, y, t: performance.now() / 1000 };
  }
  // 가까이 가서 fn 실행
  // 클릭으로 걸어가지 않는다: 가까이 서 있을 때만 실행 (이동은 WASD·조이스틱)
  walkThen(x, y, range, fn) {
    const p = this.myPos();
    if (Math.hypot(p.x - x, p.y - y) <= range + 1) { fn(); this.pending = null; return; }
    this.toast('조금 더 가까이 가서 눌러 주세요.', 'err');
  }

  // ---------- 매 프레임 ----------
  tick() {
    const p = this.myPos();
    if (this.pending) {
      const pd = this.pending;
      if (Math.hypot(p.x - pd.x, p.y - pd.y) <= pd.range + 0.05) { this.pending = null; pd.fn(); }
      else if (!p.moving && performance.now() - pd.t > 600) { this.pending = null; this.toast('그곳까지 갈 수 없어요.', 'err'); }
    }
    // 채집 자동 멈춤
    const me = this.meP();
    if (me && me.g != null && S.me) {
      const est = this.gatherEstimate(me.g);
      if (est.full && !this.stopSent) { this.stopSent = true; this.send({ t: 'stop' }); }
    }
    this.autoHere();
    if (this.sel && !this.pending && !this.sel.auto) {
      let sx = null, sy = null;
      if (this.sel.type === 'parcel') ({ x: sx, y: sy } = parcelCenter(this.sel.i));
      else if (this.sel.type === 'town') { sx = CENTER.x; sy = CENTER.y; }
      else if (this.sel.type === 'node') { const nd = nodeById(this.sel.id); if (nd) { sx = nd.x; sy = nd.y; } }
      else if (this.sel.type === 'fort') { const f = S.forts.find((x) => x.id === this.sel.id); if (f) ({ x: sx, y: sy } = parcelCenter(f.parcel)); }
      if (sx !== null && Math.hypot(p.x - sx, p.y - sy) > 18 && !(me && me.g != null)) this.select(null);
    }
    // 깜짝 보상: 미리 받은 시각표대로 터뜨리기 (지급은 서버가 멈출 때)
    if (me && me.g != null && this.gEv.length) {
      const el = now() - this.gStart;
      const est = this.gatherEstimate(me.g);
      const activeMs = gatherSecs(est.def.rate, Math.max(0, Math.min(est.amt, est.space)), S.me.rest) * 1000 + 500;
      for (const e of this.gEv) {
        if (e.shown || e.at > el || e.at > activeMs) continue;
        e.shown = true;
        const nd = nodeById(me.g);
        const sc = this.screenOf(nd.x, 2.2, nd.y);
        this.scene.burst(nd.x, 1.6, nd.y, 'gold', e.kind === 'chest' ? 30 : 14, 2);
        if (e.kind === 'chest') { sfx.jackpot(); shake(7); floatAt(sc.x, sc.y - 20, `보물 상자! +${e.gold}골드${e.res ? ` +${e.n} ${RES[e.res].name}` : ''}`, 'big'); coinsFly(sc.x, sc.y, 14); }
        else { sfx.coin(); floatAt(sc.x, sc.y - 10, `금 조각! +${e.gold}골드`, 'big'); coinsFly(sc.x, sc.y, 6); }
      }
    }
    if (performance.now() - this.qTargetAt > 1500) { this.qTargetAt = performance.now(); this.updateQuestTarget(); }
  }

  // 지금 퀘스트의 목표 위치 (화살표)
  updateQuestTarget() {
    const me = S.me;
    if (!me) return;
    const q = QUESTS[me.q || 0];
    const p = this.myPos();
    let tgt = null;
    const nearestNode = (kind) => {
      let best = null, bd = 1e9;
      const cx0 = Math.floor(p.x / 64), cy0 = Math.floor(p.y / 64);
      for (let cy = cy0 - 1; cy <= cy0 + 1; cy++) for (let cx = cx0 - 1; cx <= cx0 + 1; cx++) {
        if (cx < 0 || cy < 0 || cx >= CHUNKS_PER_ROW || cy >= CHUNKS_PER_ROW) continue;
        for (const n of chunk(cx, cy).nodes) {
          if (n.kind !== kind || nodeAmount(n.id) < 3) continue;
          const d = Math.hypot(n.x - p.x, n.y - p.y);
          if (d < bd) { bd = d; best = n; }
        }
      }
      return best;
    };
    const n = myNation();
    const mine = [...S.parcels.entries()].filter(([, v]) => v.o === 'p:' + S.you || (n && v.o === 'n:' + n.id));
    if (q) {
      if (q.type === 'gather_wood') tgt = nearestNode('tree');
      else if (q.type === 'gather_stone') tgt = nearestNode('rock');
      else if (q.type === 'gather_coal') tgt = nearestNode('coal');
      else if (q.type === 'sell') tgt = { x: CENTER.x, y: CENTER.y };
      else if (q.type === 'land') {
        let bd = 1e9;
        const pi = parcelIndex(p.x, p.y), px = pi % PARCELS_PER_ROW, py = Math.floor(pi / PARCELS_PER_ROW);
        for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
          const i = (py + dy) * PARCELS_PER_ROW + px + dx;
          if (px + dx < 0 || py + dy < 0 || px + dx >= PARCELS_PER_ROW || py + dy >= PARCELS_PER_ROW) continue;
          if (S.parcels.has(i) || !parcelInfo(i).buyable) continue;
          const c = parcelCenter(i), d = Math.hypot(c.x - p.x, c.y - p.y);
          if (d < bd) { bd = d; tgt = c; }
        }
      } else if (q.type === 'nation') { if (mine.length) tgt = parcelCenter(mine[0][0]); }
      else if (['donate', 'build', 'train'].includes(q.type) && n) tgt = parcelCenter(n.cap);
      else if (q.type === 'fort') {
        let bd = 1e9;
        for (const f of S.forts) { if (f.down > now()) continue; const c = parcelCenter(f.parcel), d = Math.hypot(c.x - p.x, c.y - p.y); if (d < bd) { bd = d; tgt = c; } }
      }
    }
    if (tgt && Math.hypot(tgt.x - p.x, tgt.y - p.y) < 2.5 && q && !q.type.startsWith('gather')) tgt = null;
    const mp = this.meP();
    if (mp && mp.g != null && q && q.type.startsWith('gather')) tgt = null;
    this.scene.questTarget = tgt ? { x: tgt.x, y: tgt.y } : null;
  }

  renderQuest() {
    const me = S.me;
    const el = $('quest');
    if (!me) return;
    const q = QUESTS[me.q || 0];
    if (!q) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const r = q.reward;
    const rw = [r.gold ? `${r.gold}골드` : '', ...Object.entries(r.bag || {}).map(([k, v]) => `${RES[k].name} ${v}`), r.gar ? `보병 ${r.gar.inf}` : '', r.xp ? `경험치 ${r.xp}` : ''].filter(Boolean).join(' · ');
    // 채집 퀘스트는 캐는 중인 양까지 실시간으로
    let qn = me.qn || 0;
    const mp = this.meP();
    if (mp && mp.g != null && q.type.startsWith('gather')) { const est = this.gatherEstimate(mp.g); if ('gather_' + est.def.res === q.type) qn = Math.min(q.n, qn + est.got); }
    // 목표 방향 화살표 (화면 기준)
    let rot = null;
    const t = this.scene.questTarget;
    if (t) {
      const p = this.myPos();
      const a = this.screenOf(p.x, 0, p.y), b = this.screenOf(t.x, 0, t.y);
      if (Math.hypot(b.x - a.x, b.y - a.y) > 30) rot = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI + 90;
    }
    const html = `<div class="qh">퀘스트 ${(me.q || 0) + 1}/${QUESTS.length}
      ${rot !== null ? `<svg class="arrow" style="transform:rotate(${rot.toFixed(0)}deg)" viewBox="0 0 24 24"><path fill="currentColor" d="M12 2l7 10h-4v10H9V12H5z"/></svg>` : ''}</div>
      <div class="qt">${q.text}</div>
      <div class="progress"><i style="width:${Math.min(100, (qn / q.n) * 100)}%"></i></div>
      <div class="qr">${qn}/${q.n} · 보상 ${rw}</div>`;
    if (el._h !== html) { el.innerHTML = html; el._h = html; }
  }

  gatherEstimate(id) {
    const nd = nodeById(id);
    const def = NODES[nd.kind];
    const secs = (now() - this.gStart) / 1000;
    const space = this.bagCap() - bagCount(S.me.bag);
    const amt = Math.floor(nodeAmount(id));
    const got = Math.max(0, Math.min(Math.floor(gatherAmount(def.rate, secs, S.me.rest)), amt, space));
    return { got, def, amt, space, full: got >= Math.min(amt, space) && secs > 0.5 };
  }

  atMarket() {
    const p = this.myPos();
    return Math.hypot(p.x - CENTER.x, p.y - CENTER.y) <= TOWN_R + PLAYER.interactRange - 0.3;
  }
  nearDepot() {
    const n = myNation();
    if (!n) return false;
    const p = this.myPos();
    for (const [i, v] of S.parcels) {
      if (v.o !== 'n:' + n.id) continue;
      for (let s = 0; s < 4; s++) {
        const b = v.b[s];
        if (b && (b.k === 'capital' || b.k === 'warehouse') && b.done <= now()) {
          if (buildingDist(i, s, b, p) <= PLAYER.interactRange - 0.3) return true;
        }
      }
    }
    return false;
  }

  // 놓여 있는 기계를 누르면 바로 방향·보관을 고를 수 있게 공장 화면을 연다
  tapMachine(wx, wy) {
    const i = parcelIndex(wx, wy), v = S.parcels.get(i);
    if (!v || !v.fx || v.au) return false;
    const o = parcelOrigin(i), x = Math.floor(wx - o.x), y = Math.floor(wy - o.y);
    if (!v.fx.m.some((q) => q[0] === x && q[1] === y && q[2] !== 'field')) return false;
    const n = myNation();
    const can = v.o === 'p:' + S.you || (n && v.o === 'n:' + n.id && (myCan('work') || (n.fbok || []).includes(S.you)));
    if (!can) return false;
    this.select(null);
    this.fxe.open(i);
    this.fxe.sel = { x, y };
    this.fxe.refreshGhost(); this.fxe.render(true);
    return true;
  }

  // ---------- 탭 선택 ----------
  tap(wx, wy) {
    if (this.excArm) { excTap(this, wx, wy); return; }
    if (this.mover.active) { this.mover.aim(wx, wy); return; }
    if (this.pm.active) { this.pm.tap(wx, wy); return; }
    if (this.fxe.active) { this.fxe.tap(wx, wy); return; }
    if (this.bm.active) { this.bm.tap(wx, wy); return; }
    if (this.cmd.active) { this.cmd.tap(wx, wy); return; }
    if (this.tapMachine(wx, wy)) return;
    // 누른 것을 살펴보기: 군대 > 나무·바위 > 건물·땅 (행동은 아래 행동 바에서)
    let best = null, bd = 1.6;
    for (const a of S.armies.values()) { if (a.sx === undefined) continue; const d = Math.hypot(a.sx - wx, a.sy - wy); if (d < bd) { bd = d; best = { type: 'army', id: a.id }; } }
    if (!best) { bd = 1.0; for (const n of this.scene.nodeList) { const d = Math.hypot(n.x - wx, n.y - wy); if (d < bd) { bd = d; best = { type: 'node', id: n.id }; } } }
    if (!best) {
      if (Math.hypot(wx - CENTER.x, wy - CENTER.y) < TOWN_R) best = { type: 'town' };
      else {
        const i = parcelIndex(wx, wy), o = parcelOrigin(i), f = S.forts.find((x) => x.parcel === i);
        best = f ? { type: 'fort', id: f.id } : { type: 'parcel', i, slot: S.parcels.has(i) ? (wx - o.x >= 4 ? 1 : 0) + (wy - o.y >= 4 ? 2 : 0) : null };
      }
    }
    const same = this.sel && JSON.stringify({ ...this.sel, auto: undefined, key: undefined }) === JSON.stringify(best);
    this.select(same ? null : best);
  }

  // 궁전 날개 땅을 누르면 궁전 머리 필지를 고른 것으로 (내 화면에서만)
  unwing(sel) {
    if (!sel || sel.type !== 'parcel' || sel.slot == null) return sel;
    const v = S.parcels.get(sel.i), b = v && v.b[sel.slot];
    return b && b.k === 'wing' ? { ...sel, i: b.pi, slot: 0 } : sel;
  }

  select(sel) {
    sel = this.unwing(sel);
    this.sel = sel;
    if (sel) this.drawerOpen = true;
    this.scene.selected = sel && sel.type === 'parcel' ? { parcel: sel.i, slot: S.parcels.has(sel.i) ? sel.slot : null } : null;
    if (sel && sel.type === 'parcel') this.scene.selKey = '';
    this.lastCtx = '';
    this.renderCtx();
  }

  doGather(id) {
    const nd = nodeById(id);
    if (!nd) return;
    if (nodeAmount(id) < 1) { this.toast('다 캐서 다시 자라는 중이에요.', 'err'); return; }
    const p = this.myPos();
    const d = Math.hypot(p.x - nd.x, p.y - nd.y) || 1;
    if (d <= PLAYER.gatherRange + 0.6) { this.send({ t: 'gather', node: id }); return; }
    this.toast(`${NODES[nd.kind].name} 가까이 가서 눌러 주세요.`, 'err');
  }

  // 서 있는 자리의 배너: 클릭 없이 자동. 가까운 채집 노드 > 마을 > 요새 > 내가 서 있는 땅(칸).
  autoHere() {
    // v2: 폰은 행동 바만, PC는 서 있는 자리 정보를 작게 늘 띄움 (누르면 크게)
    if (document.body.classList.contains('touch')) return;
    if (!S.me || !S.you || S.inside) return;
    if (this.sel && !this.sel.auto) return;
    const tn = performance.now();
    if (tn - (this.hereT || 0) < 150) return;
    this.hereT = tn;
    const p = this.myPos();
    if (p.x < 0 || p.y < 0 || p.x >= WORLD.size || p.y >= WORLD.size) return;
    let want = null, bd = PLAYER.gatherRange + 0.8;
    const me = this.meP(), moving = me && me.mv && posAt(me.mv, now()).moving;
    if (!moving) for (const n of this.scene.nodeList) {   // 걷는 중엔 나무·바위 카드로 휙휙 바뀌지 않게
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d < bd) { bd = d; want = { type: 'node', id: n.id }; }
    }
    const i = parcelIndex(p.x, p.y);
    // 건물 앞(벽에서 1칸 안)에 서 있으면 그 건물 카드
    if (!want) { const nb = this.nearBuilding(); if (nb && nb.d < 1.0) want = { type: 'parcel', i: nb.i, slot: nb.s }; }
    if (!want && Math.hypot(p.x - CENTER.x, p.y - CENTER.y) < TOWN_R) want = { type: 'town' };
    if (!want) {
      const f = S.forts.find((x) => x.parcel === i);
      if (f) want = { type: 'fort', id: f.id };
    }
    if (!want) {
      const o = parcelOrigin(i);
      const slot = (p.x - o.x >= 4 ? 1 : 0) + (p.y - o.y >= 4 ? 2 : 0);
      want = { type: 'parcel', i, slot: S.parcels.has(i) ? slot : null };
    }
    const key = JSON.stringify(want);
    if (this.hereDismiss === key) return;
    if (this.sel && this.sel.auto && this.sel.key === key) { this.hereCand = null; this.renderCtx(); return; }
    // 깜빡임 방지: 바뀐 자리가 0.45초 이어질 때만 카드를 바꾼다
    if (this.sel && this.sel.auto) {
      if (this.hereCand !== key) { this.hereCand = key; this.hereCandT = tn; return; }
      if (tn - this.hereCandT < 450) return;
    }
    this.hereCand = null;
    this.hereDismiss = null;
    this.ctxMore = false; this.rentForm = false;
    this.sel = this.unwing({ ...want, auto: true, key });
    this.drawerOpen = true; this.ctxBig = false;
    this.scene.selected = want.type === 'parcel' ? { parcel: want.i, slot: want.slot } : null;
    if (want.type === 'parcel') this.scene.selKey = '';
    this.lastCtx = '';
    this.renderCtx();
  }

  // ---------- 하단 카드 ----------
  renderCtx() {
    const el = $('ctx'), tab = $('ctxtab');
    if (S.inside) { el.classList.add('hidden'); tab.classList.add('hidden'); this.lastCtx = ''; return; }
    const me = this.meP();
    let html = '', title = '', gathering = false;
    if (me && me.g != null && S.me) {
      gathering = true;
      const nd = nodeById(me.g);
      const est = this.gatherEstimate(me.g);
      const cap = Math.max(1, Math.min(est.amt, est.space));
      title = `${NODES[nd.kind].name} 채집 중`;
      html = `<h3>${NODES[nd.kind].name} 채집 중 <span class="tag">+${est.got}</span></h3>
        <div class="desc">${RES[est.def.res].name} +${est.got} · 가방 ${bagCount(S.me.bag) + est.got}/${this.bagCap()}</div>
        <div class="progress"><i style="width:${Math.min(100, (est.got / cap) * 100)}%"></i></div>
        <div class="row"><button class="btn primary" data-a="stop">그만 캐기</button></div>`;
    } else if (this.sel) {
      html = this.ctxFor(this.sel);
      if (html) {
        const m = html.match(/<h3>(.*?)<\/h3>/);
        title = m ? m[1].replace(/<[^>]*>/g, '').trim() : '이 자리';
        html = '<button class="ctxx" data-a="close" aria-label="접기">✕</button>' + this.compactActions(html);
      }
    }
    // 서랍: 기본은 접힘, 움직이면 접힘, 탭을 누르면 열림 (채집 중에는 진행 카드가 자동으로 나옴)
    const moving = me && me.mv && posAt(me.mv, now()).moving;
    const auto = !!(this.sel && this.sel.auto);   // 꼭 true/false: undefined면 classList.toggle이 매번 뒤집혀 카드가 깜빡임
    if (moving && !auto) { this.drawerOpen = false; this.ctxMore = false; }
    if (moving && auto) this.ctxBig = false;
    const open = !!html && !!(gathering || this.drawerOpen || auto);
    el.classList.toggle('mini', !!(auto && !this.ctxBig && !gathering));
    tab.classList.toggle('hidden', !html || open);
    if (html) { const t = title.length > 9 ? title.slice(0, 9) + '…' : title; if (tab.dataset.t !== t) { tab.dataset.t = t; tab.textContent = '▸ ' + t; } }
    // 퀘스트 카드 오른쪽 빈 곳(미니맵 왼쪽까지)에 탭과 카드를 둔다
    const q = $('quest'), mini = $('mini');
    let qr = q && !q.classList.contains('hidden') ? q.getBoundingClientRect() : null;
    const gr = $('goal') && $('goal').getBoundingClientRect();
    if (qr && gr && gr.height) qr = { top: qr.top, left: qr.left, width: qr.width, right: qr.right, bottom: gr.bottom };
    const top = qr ? qr.top : ($('hud').getBoundingClientRect().bottom + 6);
    const left = qr ? qr.right + 8 : 8;
    const mr = mini ? mini.getBoundingClientRect() : null;
    const right = Math.max(8, innerWidth - (mr && mr.width ? mr.left - 8 : innerWidth - 8));
    tab.style.top = top + 'px'; tab.style.left = left + 'px';
    const pc = !document.body.classList.contains('touch');
    let pos;
    if (pc) {
      // PC: 왼쪽 위 한 줄로 가지런히 — 표시줄 · 퀘스트 · 이 카드 (작은 카드는 퀘스트와 같은 너비)
      const w = el.classList.contains('mini') ? Math.max(260, qr ? qr.width : 0) : 360;
      pos = [(qr ? qr.bottom + 8 : top) + 'px', (qr ? qr.left : 8) + 'px', 'auto', w + 'px'];
    } else if (innerWidth - left - right < 280 && qr) {
      // 좁은 화면: 카드는 퀘스트 카드 아래 전체 폭으로
      pos = [(qr.bottom + 6) + 'px', '8px', (mr && mr.width && mr.bottom > qr.bottom + 6 ? innerWidth - mr.left + 8 : 8) + 'px', ''];
    } else pos = [top + 'px', left + 'px', right + 'px', ''];
    const pk = pos.join(',');
    if (el.dataset.pos !== pk) { el.dataset.pos = pk; [el.style.top, el.style.left, el.style.right, el.style.width] = pos; }
    el.classList.toggle('drawer-out', open);
    const key = html + '|' + open;
    if (key === this.lastCtx) return;
    // 입력 중이면 다시 그리지 않음
    if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    this.lastCtx = key;
    el.innerHTML = html;
    this.tickCd();
    el.classList.toggle('hidden', !html);
  }

  // 버튼을 줄인다: 가장 중요한 버튼 하나 + 「⋯」(나머지는 눌렀을 때만 목록으로)
  compactActions(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const rows = [...tmp.querySelectorAll('.row')].filter((r) => !r.querySelector('input,select'));
    const btns = rows.flatMap((r) => [...r.querySelectorAll('button')]);
    rows.forEach((r) => r.remove());
    const costs = [...tmp.querySelectorAll('.cost')];
    costs.forEach((c) => c.remove());
    if (!btns.length) return tmp.innerHTML;
    const ORDER = ['stop', 'rentok', 'gather', 'rentreq', 'enter', 'stall', 'fbedit', 'buyland', 'join', 'natbuyland', 'open:build', 'open:found', 'rent', 'open:bag', 'open:auction', 'upgrade', 'open:nation'];
    const key = (b) => (b.dataset.a === 'open' ? 'open:' + b.dataset.p : b.dataset.a);
    const rank = (b) => { const i = ORDER.indexOf(key(b)); return b.classList.contains('danger') ? 999 : i < 0 ? 100 : i; };
    const sorted = btns.slice().sort((a, b) => rank(a) - rank(b));
    const main = sorted[0], rest = sorted.slice(1);
    main.className = 'btn primary';
    let bar = `<div class="ctxbar">${main.outerHTML}`;
    if (rest.length || costs.length) bar += `<button class="btn ctxmore${this.ctxMore ? ' on' : ''}" data-a="more" aria-label="더 보기">⋯</button>`;
    bar += '</div>';
    if (this.ctxMore && (rest.length || costs.length)) {
      bar += `<div class="ctxmenu">${costs.map((c) => c.outerHTML).join('')}${rest.map((b) => { const d = b.classList.contains('danger'); b.className = 'mi' + (d ? ' danger' : ''); return b.outerHTML; }).join('')}</div>`;
    }
    return tmp.innerHTML + bar;
  }

  ctxFor(sel) {
    const me = S.me;
    if (!me) return '';
    if (sel.type === 'node') {
      const nd = nodeById(sel.id);
      if (!nd) return '';
      const def = NODES[nd.kind];
      const a = Math.floor(nodeAmount(sel.id));
      const pv = S.parcels.get(parcelIndex(nd.x, nd.y));
      const mineLand = pv && (pv.o === 'p:' + S.you || (me.n && pv.o === 'n:' + me.n));
      const owner = !pv ? '주인 없는 땅 · 누구나 캘 수 있어요' : mineLand ? '내(나라) 땅' : '남의 땅 · 주인만 캘 수 있어요';
      return `<h3>${def.name}</h3><div class="desc">${RES[def.res].name} ${a}/${def.max} 남음 · ${owner}</div>
        <div class="row">${!pv || mineLand ? `<button class="btn primary" data-a="gather" data-id="${sel.id}" ${a < 1 ? 'disabled' : ''}>캐기</button>` : ''}
        ${mineLand || (S.placed.get(sel.id) || {}).by === S.you ? `<button class="btn" data-a="clearnode" data-id="${sel.id}">🪓 철거 (${(S.placed.get(sel.id) || {}).k === 1 ? '묘목 회수' : '남은 것 가져가기'})</button>` : ''}</div>`;
    }
    if (sel.type === 'town') {
      return `<h3>중앙 마을</h3><div class="desc">시장에서 자원을 사고팔 수 있어요.</div>
        <div class="row"><button class="btn primary" data-a="open" data-p="market">시장 열기</button></div>`;
    }
    if (sel.type === 'fort') {
      const f = S.forts.find((x) => x.id === sel.id);
      const down = f.down > now();
      const n = myNation();
      const emp = n && myCan('army');
      const mult = 1 + NPC.growPerLevel * (f.level - 1);
      const g = UNIT_KEYS.map((k) => `${UNITS[k].name} ${Math.round(NPC.garrison[k] * mult)}`).join(' · ');
      return `<h3>도적 요새 <span class="tag">Lv ${f.level}</span></h3>
        <div class="desc">${down ? `무너짐 · ${fmtSec((f.down - now()) / 1000)} 뒤 재건` : `수비: ${g}`}</div>
        <div class="row">${emp && !down ? `<button class="btn danger" data-a="attackform" data-fort="${f.id}">출정</button>` : ''}
        ${!n ? '<span class="desc">나라를 세우고 병영에서 군대를 키우면 공격할 수 있어요.</span>' : ''}</div>`;
    }
    if (sel.type === 'parcel') return this.ctxParcel(sel);
    if (sel.type === 'army') {
      const a = S.armies.get(sel.id);
      if (!a) return '';
      const n = myNation(), mineA = n && a.n === n.id, emp = mineA && n.emp === S.you;
      const sz = UNIT_KEYS.map((k) => (a.u[k] ? `${UNITS[k].name} ${a.u[k]}` : '')).filter(Boolean).join(' · ');
      const st = { go: '가는 중', hold: a.cp ? `점령 중 ${armyCp(a)}/${WAR.captureSec}초` : '싸우는 중', back: '돌아오는 중', idle: '대기 중' }[a.st];
      return `<h3>⚔ 「${esc(a.nm || '')}」 군대</h3><div class="desc">${sz} · ${st}</div>
        ${emp ? `<div class="row"><button class="btn primary" data-a="cmdopen">⚔ 지휘하기</button>${a.st !== 'back' ? `<button class="btn" data-a="armyback" data-id="${a.id}">돌아오기</button>` : ''}</div>` : mineA ? '' : '<div class="desc">적 군대예요. 포탑·대포·근위대로 막아요.</div>'}`;
    }
    return '';
  }

  ctxParcel(sel) {
    const me = S.me;
    const info = parcelInfo(sel.i);
    const v = S.parcels.get(sel.i);
    const n = myNation();
    if (!v) {
      const kinds = { water: '물가 — 살 수 없어요', town: '중앙 마을' };
      const shore = n && myCan('land') && info.kind !== 'town' && waterTiles(sel.i) && sideParcels(sel.i).some((j) => (S.parcels.get(j) || {}).o === 'n:' + n.id);
      if (!info.buyable) return `${shore ? fillRow() : ''}<h3>${kinds[info.kind] ? kinds[info.kind].split(' — ')[0] : '땅'}</h3><div class="desc">${kinds[info.kind] || '살 수 없는 땅이에요.'}</div>`;
      const can = me.gold >= info.price;
      if (info.res) return `<h3>${info.kind === 'forest' ? '🌲 숲 땅' : '⛏ 광산 땅'} <span class="tag">${info.price}골드</span></h3>
        <div class="desc">사면 이 땅의 ${info.kind === 'forest' ? '나무' : '돌·석탄·철광석'}은 내 것. 철거하거나 🏭 채굴기·컨베이어로 자동 공장을 만들 수 있어요.</div>
        <div class="row"><button class="btn primary" data-a="buyland" ${can ? '' : 'disabled'}>땅 사기</button></div>`;
      const pk = n ? portLandOf(sel.i, n.cap) : -1;
      return `<h3>빈 땅 <span class="tag">${info.price}골드</span></h3>
        <div class="desc">${pk >= 0 ? (S.ports[pk] ? '⚓ 항구 근처 땅 — 바다 건너여도 나라 땅으로 살 수 있어요.' : '⚓ 섬 항구를 지으면 나라 땅으로 살 수 있어요.') : n ? `「${esc(n.name)}」 땅 근처라면 나라 땅으로 넓힐 수 있어요.` : '땅을 사면 집을 짓고, 자원을 모아 나라를 세울 수 있어요.'}</div>
        <div class="row"><button class="btn primary" data-a="buyland" ${can ? '' : 'disabled'}>땅 사기</button>${can ? '' : '<span class="desc">골드가 부족해요 — 자원을 캐서 시장에 파세요.</span>'}</div>`;
    }
    const isMine = v.o === 'p:' + S.you;
    const isOurs = n && v.o === 'n:' + n.id;
    const owner = v.o.startsWith('n:') ? S.nations.get(v.o.slice(2)) : null;
    const ownerName = owner ? `「${esc(owner.name)}」 땅` : isMine ? '내 땅' : '개인 땅';
    let head = `<h3>${ownerName}${v.au ? ' <span class="tag">경매 중</span>' : ''}</h3>`;
    if (v.au) {
      const cur = v.au.by ? `현재가 ${v.au.bid}골드 (${esc(v.au.bn || '?')})` : `시작가 ${v.au.st}골드`;
      head += `<div class="desc">${cur} · 남은 시간 <span class="cd" data-end="${v.au.end}"></span></div><div class="row"><button class="btn primary" data-a="open" data-p="auction">${v.au.s === S.you ? '경매 현황' : '입찰하기'}</button></div>`;
    }
    let b = sel.slot != null ? v.b[sel.slot] : null;
    if (b && (b.k === 'part' || (b.k === 'custom' && !b.cb))) b = v.b[b.ref];   // 여러 칸 건물은 머리 칸 정보로
    // 전쟁 중인 나라 땅: 황제는 여기로 출격
    if (owner && n && owner.id !== n.id && myCan('army') && n.wars && n.wars[owner.id] !== undefined) {
      const ready = now() >= n.wars[owner.id] + NATION.warDelaySec * 1000;
      const c0 = parcelCenter(n.cap), c1 = parcelCenter(sel.i);
      if (islandAt(c0.x, c0.y) !== islandAt(c1.x, c1.y) && !(S.nx && S.nx.gar.navy > 0)) head += '<div class="desc">🏝 바다 건너 땅이라 ⚓ 해군만 갈 수 있어요 (병영에서 훈련).</div>';
      else if (shieldReason(owner.created, onlineOf(owner.id), now())) head += `<div class="desc">🛡 ${shieldReason(owner.created, onlineOf(owner.id), now())}</div>`;
      else if (powerReason(n.mp || 0, owner.mp || 0)) head += `<div class="desc">⚖ ${powerReason(n.mp || 0, owner.mp || 0)}</div>`;
      else head += `<div class="row"><button class="btn danger" data-a="sortie" ${ready ? '' : 'disabled'}>⚔ 여기로 출격${ready ? '' : ' (전쟁 준비 중)'}</button></div>`;
    }
    let body = natLandHtml(v);
    if (isOurs && !v.fill && !v.au && myCan('land') && waterTiles(sel.i)) body += fillRow();
    // 공장: 기계·흐름·창고, 고칠 권한이 있으면 「공장 만들기」
    const canWork = isMine || (isOurs && (myCan('work') || (n.fbok || []).includes(S.you)));
    const fsum = fxSummary(sel.i, v, this.scene);
    if (fsum) body += `<div class="desc">${fsum}</div>`;
    if (canWork && !v.au) body += siloRow(v, !isOurs || myCan('upgrade'));
    if (canWork && !v.au) body += `<div class="row"><button class="btn ${fsum ? 'primary' : ''}" data-a="fxedit">🏭 공장 만들기</button>${fsum ? '<button class="btn small" data-a="fxtake">📦 가져가기</button>' : ''}</div>`;
    const nat = v.o.startsWith('n:') ? S.nations.get(v.o.slice(2)) : null;
    if (v.o === 'p:' + S.you || (nat && nat.emp === S.you)) {
      const off = nat ? nat.nr : v.nr;
      body += `<div class="row"><button class="btn small" data-a="noride" data-on="${off ? 0 : 1}">${off ? '🚫 말 출입 금지 중 (눌러서 허용)' : '🐎 말 출입 허용 중 (눌러서 금지)'} · ${nat ? '나라 전체' : '내 땅 전부'}</button></div>`;
    }
    if (isOurs && n.emp === S.you && !(b && b.k === 'capital')) body += moveButton(n, sel.i);
    if (b) {
      const def = BUILDINGS[b.k];
      const building = b.done > now();
      body += `<div class="desc"><b>${def.name}</b> Lv ${b.lv} ${building ? `· 짓는 중 ${fmtSec((b.done - now()) / 1000)}` : ''} ${this.buildingDesc(b)}</div>`;
      const bl = builderLine(v, b);
      if (bl) body += `<div class="desc">${bl}</div>`;
      if (b.k === 'cannon' && isOurs && !building) {
        const cd = (this.cannonCd || {})[sel.i + ':' + sel.slot] || 0;
        body += `<div class="row"><button class="btn danger" data-a="fire" ${cd > now() ? 'disabled' : ''}>💥 대포 쏘기${cd > now() ? ` (장전 ${Math.ceil((cd - now()) / 1000)}초)` : ''}</button></div>`;
      }
      if (b.k === 'wall' && b.wh !== undefined) body += `<div class="desc">🧱 성벽 체력 ${Math.ceil(b.wh)}</div>`;
      if (b.k === 'guard' && b.gh !== undefined) body += `<div class="desc">🛡 근위병 체력 ${Math.ceil(b.gh)}</div>`;
      if (b.k === 'capital' && isOurs && n.emp === S.you) body += palaceBox(b, n, this);
      if (!building && b.k !== 'wall') {
        const sl = b.sl || [];
        if (sl.length) body += `<div class="desc">🛒 ${sl.slice(0, 3).map((x) => `${RES[x.r].name} ${x.n}개 ${x.pr}골드`).join(' · ')}${sl.length > 3 ? ` 외 ${sl.length - 3}` : ''}</div>`;
        if (sl.length || canStallHere(v, b)) body += `<div class="row"><button class="btn ${sl.length ? 'primary' : ''}" data-a="stall">🛒 가게${sl.length ? ` (${sl.length})` : ' 열기'}</button></div>`;
      }
      if (b.k !== 'capital' && (isOurs || (isMine && def.personal)) && !building && b.lv < def.maxLevel) {
        const cost = levelCost(b.k, b.lv);
        const src = b.own ? me.bag : (S.nx ? S.nx.stock : {});
        body += `<div class="cost">업그레이드(${b.own ? '내 가방' : '국고'}): ${this.costHtml(cost, src)}</div>
          <div class="row"><button class="btn primary" data-a="upgrade">⬆ 업그레이드</button></div>${goalBtn(def.name + ' 업그레이드', cost, b.own ? 'bag' : 'nation')}`;
      }
      if ((isOurs || isMine) && b.k !== 'capital' && b.k !== 'custom' && !v.au && (b.own ? b.own === S.you : myCan('demolish'))) body += '<div class="row"><button class="btn small danger" data-a="demolish">🗑 철거</button></div>';
      if (b.k === 'house' && !building) {
        // 임대: 주인(개인 집) 또는 황제(나라 집)가 내놓고, 신청을 수락해야 입주
        const ctl = b.own || (owner && owner.emp);
        const rs = b.rs || [], rq = b.rq || [], mineR = rs.find((r) => r.p === S.you);
        const per = (d) => (d === 1 ? '매일' : d === 7 ? '매주' : `${d}일마다`);
        if (rs.length) body += `<div class="desc">🏠 사는 사람: ${rs.map((r) => esc(r.pn) + (r.k === 'tenant' ? '(세입)' : '')).join(', ')}</div>`;
        if (b.rl) body += `<div class="desc">🏷 임대 중 · ${per(b.rl.per)} ${b.rl.pr}골드 · 살면 가방 +${RENT.bagBonus * b.lv}칸</div>`;
        if (mineR) body += `<div class="row"><button class="btn small danger" data-a="unrent">이 집에서 나가기</button></div>`;
        if (ctl === S.you) {
          for (const q of rq) body += `<div class="row"><button class="btn small primary" data-a="rentok" data-p="${q.p}">✅ ${esc(q.pn)}님 입주 수락</button><button class="btn small danger" data-a="rentno" data-p="${q.p}">❌ ${esc(q.pn)}님 거절</button></div>`;
          if (!b.own && !mineR) body += '<div class="row"><button class="btn small" data-a="rent">🏠 내 집으로 쓰기 (무료)</button></div>';
          body += `<div class="row"><button class="btn small" data-a="rentform">🏷 ${b.rl ? '임대 조건 바꾸기' : '임대 내놓기'}</button>${b.rl ? '<button class="btn small" data-a="rentoff">임대 내리기</button>' : ''}</div>`;
          if (this.rentForm) body += `<div class="row rentform"><input id="rlpr" type="number" min="1" value="${b.rl ? b.rl.pr : 30 * b.lv}" style="width:90px"><span>골드</span>
            <select id="rlper">${[1, 7, 30].map((d) => `<option value="${d}" ${b.rl && b.rl.per === d ? 'selected' : ''}>${per(d)}</option>`).join('')}</select>
            <button class="btn small primary" data-a="rentlist">내놓기</button></div>`;
        } else if (b.rl && !mineR) {
          const asked = rq.some((q) => q.p === S.you);
          body += `<div class="row">${asked ? '<button class="btn small" data-a="rentcancel">⏳ 신청함 · 취소하기</button>' : `<button class="btn small primary" data-a="rentreq">📝 임대 신청 (${per(b.rl.per)} ${b.rl.pr}골드)</button>`}</div>`;
        }
      }
      if (b.k === 'custom') {
        const head = b.cb ? b : v.b[b.ref];
        const fbOk = !n || myCan('free') || (n.fbok || []).includes(S.you);
        const canEdit = head && fbOk && (head.own ? head.own === S.you : isOurs && !v.h);
        body += `<div class="row">${canEdit ? '<button class="btn primary" data-a="fbedit">🧱 고쳐 짓기</button><button class="btn small danger" data-a="demolish">철거 (재료 돌려받기)</button>' : ''}</div>`;
      } else if (!building && b.k !== 'wall' && !(this.doorAt && this.doorAt.i === sel.i && this.doorAt.s === (b === v.b[sel.slot] ? sel.slot : v.b[sel.slot].ref))) body += `<div class="row"><button class="btn primary" data-a="enter">🚪 들어가기</button></div>`;   // 문 앞이면 큰 「들어가기」 버튼이 따로 있음
      if (b.k === 'capital' && owner) body += `<div class="row"><button class="btn" data-a="open" data-p="nation">나라 보기</button></div>`;
      if ((b.k === 'capital' || b.k === 'warehouse') && isOurs) body += `<div class="row"><button class="btn primary" data-a="open" data-p="bag">${this.nearDepot() ? '국고에 기부하기' : '기부하려면 더 가까이 가세요'}</button></div>`;
    } else if (isMine || isOurs) {
      if (sel.slot == null) return head + `<div class="desc">칸을 눌러 건물을 지으세요.</div>${isMine && !me.n ? '<div class="row"><button class="btn primary" data-a="open" data-p="found">건국하기</button></div>' : ''}`;
      body += `<div class="desc">빈 칸이에요.</div><div class="row"><button class="btn primary" data-a="buildmode">🔨 건설</button>
        ${isMine && !me.n ? '<button class="btn primary" data-a="open" data-p="found">건국하기</button>' : ''}</div>`;
    } else if (owner) {
      body += `<div class="desc">황제 ${esc(this.pname(owner.emp))} · 인원 ${owner.mem.length}명 ${owner.open ? '· 자유 합류' : '· 승인 필요'}</div>
        <div class="row">${!me.n ? `<button class="btn primary" data-a="join" data-n="${owner.id}">합류${owner.open ? '' : ' 신청'}</button>` : ''}
        <button class="btn" data-a="open" data-p="nation" data-n="${owner.id}">나라 정보</button></div>`;
    }
    if (isMine && !me.n && b) body += `<div class="row"><button class="btn primary" data-a="open" data-p="found">건국하기</button></div>`;
    const isEmpLand = n && v.o === 'n:' + n.id && myCan('estate');
    if ((isMine || isEmpLand) && !v.au && !v.b.some((x) => x && (x.k === 'capital' || x.k === 'wing'))) body += `<div class="row"><button class="btn small" data-a="open" data-p="sell" data-n="${sel.i}">땅 팔기</button></div>`;
    return head + body;
  }

  foundHtml() {
    const me = S.me;
    const c = NATION.foundCost;
    const okAll = me.gold >= c.gold && ['wood', 'stone', 'coal'].every((k) => (me.bag[k] || 0) >= c[k]);
    return `<h4 style="margin:12px 0 4px">건국하기</h4>
      <div class="cost">${this.costHtml(c, me.bag, me.gold)}</div>
      <div class="row"><input id="nname" maxlength="${NATION.nameMax}" placeholder="나라 이름" style="flex:1;min-width:140px">
      <button class="btn primary" data-a="found" ${okAll ? '' : 'disabled'}>건국</button></div>
      ${goalBtn('건국하기', c, 'bag', { found: 1 })}
      ${okAll ? '' : '<small>돌·석탄은 바위지대(회색) 광맥에서 캐요.</small>'}`;
  }

  costHtml(cost, src, gold) {
    return Object.entries(cost).map(([k, v]) => {
      const have = k === 'gold' ? (gold !== undefined ? gold : (S.nx ? S.nx.gold : 0)) : (src[k] || 0);
      return `<span class="res ${have < v ? 'lack' : ''}"><i class="ri ri-${k}"></i>${k === 'gold' ? '골드' : RES[k].name} ${have}/${v}</span>`;
    }).join('');
  }
  kindDesc(k) {
    const d = BUILDINGS[k];
    if (d.recipe) return `${Object.entries(d.recipe.in).map(([r, v]) => RES[r].name + v).join('+')} → ${Object.entries(d.recipe.out).map(([r, v]) => RES[r].name + v).join('')} (${d.recipe.cycle}초)`;
    return {
      house: `나라 인원 +${d.members}`, warehouse: `국고 +${d.storage}, 약탈 ${Math.round(d.protect * 100)}% 보호`, barracks: '군대 훈련',
      shop: '점원·손님 놀이, 진열 판매', tavern: '점원·손님 역할',
      tower: `사거리 ${WAR.towerRange}칸 안 적 군대를 저절로 쏨`, wall: `이 땅을 점령하려면 먼저 부숴야 함 (체력 ${WAR.wallHp})`,
      cannon: `옆에 서서 쏘기 · 사거리 ${WAR.cannonRange} · 한 방 ${WAR.cannonDmg}`, guard: `근위병이 ${WAR.guardRange}칸 안 적과 싸우고 점령을 막음`,
    }[k] || '';
  }
  buildingDesc(b) {
    if (b.k === 'custom') return b.cb ? `· 블록 ${b.cb.v.length}개` : '';
    const d = BUILDINGS[b.k];
    if (d.recipe) return `· ${this.kindDesc(b.k).replace(/\(.*\)/, `(${(d.recipe.cycle / lvMult(b.lv)).toFixed(1)}초)`)}`;
    if (b.k === 'capital') return '· 국고·기부 장소, 점령되면 나라가 넘어가요';
    return this.kindDesc(b.k) ? '· ' + this.kindDesc(b.k) : '';
  }
  // 접속자 목록: 소속국별로 묶어서 보여준다
  onlineHtml(btn) {
    const rows = [...S.players.values()].filter((p) => p.name);
    const natName = (p) => { const n = p.n && S.nations.get(p.n); return n ? n.name : null; };
    rows.sort((a, b) => (natName(a) || '힣').localeCompare(natName(b) || '힣') || a.name.localeCompare(b.name));
    let h = `<h3>접속자 ${rows.length}명</h3>`;
    for (const p of rows) {
      const nn = natName(p);
      const emp = nn && S.nations.get(p.n).emp === p.id ? ' 👑' : '';
      h += `<div class="onl-row${p.id === S.you ? ' me' : ''}"><b>${p.ai ? "🤖 " : ""}${esc(p.name)}${emp}</b><span class="nat">${nn ? '「' + esc(nn) + '」' : '무소속'}${btn && p.id !== S.you ? ` <button class="btn small" data-s="tradeto" data-p="${p.id}">거래</button>` : ''}</span></div>`;
    }
    return h;
  }
  pOnline() { return ['접속자', `<div class="onl">${this.onlineHtml(true)}</div>`]; }
  showTab(on) {
    const el = $('tab');
    clearInterval(this.tabTimer);
    if (!on || !S.you) { el.classList.add('hidden'); return; }
    const draw = () => { el.innerHTML = this.onlineHtml(); };
    draw(); el.classList.remove('hidden');
    this.tabTimer = setInterval(draw, 1000);
  }
  pname(id) { const p = S.players.get(id); if (p) return p.name; for (const n of S.nations.values()) { const m = n.mem.find((x) => x.id === id); if (m) return m.name; } return '?'; }

  onCtxClick(e) {
    const b = e.target.closest('[data-a]');
    if ($('ctx').classList.contains('mini') && (!b || b.dataset.a !== 'close')) { this.ctxBig = true; this.lastCtx = ''; this.renderCtx(); return; }
    if (!b) return;
    const a = b.dataset.a, sel = this.sel;
    if (a === 'stop') { this.send({ t: 'stop' }); return; }
    if (a === 'more') { this.ctxMore = !this.ctxMore; this.lastCtx = ''; this.renderCtx(); return; }
    if (a === 'close') { this.drawerOpen = false; this.ctxMore = false; this.lastCtx = ''; this.renderCtx(); return; }
    if (a === 'close_') { if (sel && sel.auto) this.hereDismiss = sel.key; this.select(null); return; }
    if (a === 'gather') { this.doGather(+b.dataset.id); return; }
    if (a === 'open') { this.open(b.dataset.p, b.dataset.n); return; }
    if (a === 'attackform') { this.open('army', null, { fort: b.dataset.fort }); return; }
    if (a === 'join') { this.send({ t: 'join', n: b.dataset.n }); return; }
    if (a === 'cmdopen') { this.select(null); this.cmd.open(); return; }
    if (a === 'armyback') { this.send({ t: 'army', id: b.dataset.id, cmd: 'back' }); return; }
    if (a === 'clearnode') {
      const tree = (S.placed.get(+b.dataset.id) || {}).k === 1;
      if (confirm(tree ? `심은 나무를 철거할까요? 나무는 안 나오고, ${Math.round(PLANT.refund * 100)}% 확률로 묘목만 돌려받아요.` : '이 나무·바위를 영영 없앨까요? 남은 자원은 가방에 들어와요.')) this.send({ t: 'clearnode', node: +b.dataset.id });
      return;
    }
    if (!sel || sel.type !== 'parcel') return;
    if (a.startsWith('nat') && natAction(this, a, b.dataset, sel)) return;
    if (a === 'enter') { this.send({ t: 'enter', i: sel.i, s: sel.slot }); return; }
    if (a === 'stall') { this.open('stall', `${sel.i}:${sel.slot}`); return; }
    if (a === 'fxedit') { this.fxe.open(sel.i); this.closeCtx && this.closeCtx(); return; }
    if (a === 'fxsilo') { this.send({ t: 'fxsilo', i: sel.i }); return; }
    if (a === 'fxtake') { this.send({ t: 'fxtake', i: sel.i }); return; }
    if (a === 'noride') { this.send({ t: 'noride', i: sel.i, on: +b.dataset.on }); return; }
    if (a === 'buildmode') { this.bm.open(sel.i, sel.slot); return; }
    if (a === 'sortie') { this.open('army', null, { ti: sel.i }); return; }
    if (a === 'fire') { this.send({ t: 'fire', i: sel.i, s: v0slot(sel) }); return; }
    if (a === 'fbedit') { this.fb.open(sel.i, sel.slot); return; }
    const hs = (() => { const v0 = S.parcels.get(sel.i), b0 = v0 && v0.b[sel.slot]; return b0 && b0.k === 'part' ? b0.ref : sel.slot; })();
    if (a === 'rent') { this.send({ t: 'rent', i: sel.i, s: hs }); return; }
    if (a === 'unrent') { if (confirm('이 집에서 나갈까요? 이미 낸 월세는 돌려받지 않아요.')) this.send({ t: 'unrent' }); return; }
    if (a === 'rentreq') { this.send({ t: 'rentreq', i: sel.i, s: hs }); return; }
    if (a === 'rentcancel') { this.send({ t: 'rentcancel', i: sel.i, s: hs }); return; }
    if (a === 'rentok') { this.send({ t: 'rentok', i: sel.i, s: hs, p: b.dataset.p }); return; }
    if (a === 'rentno') { this.send({ t: 'rentno', i: sel.i, s: hs, p: b.dataset.p }); return; }
    if (a === 'rentoff') { this.send({ t: 'rentlist', i: sel.i, s: hs, off: true }); return; }
    if (a === 'rentform') { this.rentForm = !this.rentForm; this.ctxMore = !this.rentForm && this.ctxMore; this.lastCtx = ''; this.renderCtx(); return; }
    if (a === 'rentlist') { this.send({ t: 'rentlist', i: sel.i, s: hs, pr: Math.floor(+$('rlpr').value || 0), per: +$('rlper').value }); this.rentForm = false; this.lastCtx = ''; this.renderCtx(); return; }
    if (a === 'fill') { this.send({ t: 'fill', i: sel.i }); return; }
    if (a === 'buyland') {
      const c = parcelCenter(sel.i);
      this.walkThen(c.x, c.y, WORLD.parcel - 1, () => this.send({ t: 'land', i: sel.i }));
    } else if (a === 'build') {
      const c = slotCenter(sel.i, sel.slot);
      const k = b.dataset.k;
      this.walkThen(c.x, c.y, PLAYER.interactRange + 1, () => this.send({ t: 'build', i: sel.i, s: sel.slot, k }));
    } else if (a === 'pmove') { if (confirm(`궁전을 이 땅으로 옮길까요? (${PALACE.moveSec}초 걸려요)`)) this.send({ t: 'pmove', i: sel.i }); }
    else if (a === 'upgrade') this.send({ t: 'upgrade', i: sel.i, s: sel.slot });
    else if (a === 'demolish') { if (confirm('정말 철거할까요? 되돌릴 수 없어요.')) this.send({ t: 'demolish', i: sel.i, s: sel.slot }); }
    else if (a === 'found') {
      const name = $('nname').value.trim();
      if (name.length < 2) return this.toast('나라 이름을 2글자 이상 적어 주세요.', 'err');
      const c = parcelCenter(sel.i);
      this.walkThen(c.x, c.y, WORLD.parcel - 1, () => this.send({ t: 'found', name, i: sel.i }));
    }
  }

  // ---------- 패널 ----------
  open(p, arg, opts) {
    if (this.panel === p && !arg && !opts) return this.close();
    this.panel = p; this.panelArg = arg; this.panelOpts = opts || {};
    if (HUB_TABS.some((t) => t[0] === p)) this.lastTab = p;
    $('hubtabs').innerHTML = hubTabs(p);
    if (p === 'nation' && myNation()) this.send({ t: 'nation' });
    document.querySelectorAll('#dock button').forEach((b) => b.classList.toggle('on', b.dataset.open === p));
    $('sheet').classList.remove('hidden');
    this.renderPanel(true);
  }
  close() {
    this.panel = null;
    $('sheet').classList.add('hidden');
    document.querySelectorAll('#dock button').forEach((b) => b.classList.remove('on'));
  }

  renderPanel(force) {
    if (!this.panel || !S.me) return;
    const body = $('sheet-body');
    if (!force && body.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    const fn = { build: this.pBuild, found: this.pFound, me: this.pMe, bag: this.pBag, market: this.pMarket, nation: this.pNation, army: this.pArmy, chat: this.pChat, online: this.pOnline, sell: this.pSell, auction: this.pAuction, trade: this.pTrade, battle: this.pBattle, map: this.pMap, stall: this.pStall, news: this.pNews }[this.panel];
    if (!fn) return;
    const [title, html] = fn.call(this);
    $('sheet-title').textContent = title;
    // 누르는 중(누른 뒤 0.45초)에는 다시 그리지 않음 → 버튼이 바뀌어 눌림이 사라지는 일 방지
    if (!force && performance.now() - (this.sheetPress || -1e9) < 450) return;
    if (html !== this.lastPanel || force) {
      const keep = body.scrollTop;
      // 적던 숫자·글자는 다시 그려도 그대로
      const vals = {};
      for (const el of body.querySelectorAll('input[id], select[id], textarea[id]')) if (el.dataset.touched) vals[el.id] = el.value;
      body.innerHTML = html;
      for (const [id, v] of Object.entries(vals)) { const el = body.querySelector('#' + CSS.escape(id)); if (el) { el.value = v; el.dataset.touched = 1; } }
      body.scrollTop = keep;
      this.lastPanel = html;
      this.tickCd();
      if (this.panel === 'chat') { const log = body.querySelector('.chatlog'); if (log) log.scrollTop = 1e9; if (force) setTimeout(() => $('chatin')?.focus(), 50); }
    }
  }

  pNews() { return ['소식', newsHtml(this)]; }
  pStall() { return stallPanel(this.panelArg, this.stall || (this.stall = {})); }
  pBuild() {
    const sel = this.sel, me = S.me, n = myNation();
    if (!sel || sel.type !== 'parcel' || sel.slot == null) return ['건물 짓기', '<p class="desc">내 땅의 빈 칸을 먼저 눌러 주세요.</p>'];
    const v = S.parcels.get(sel.i);
    const isOurs = n && v && v.o === 'n:' + n.id;
    let h = '<div class="list">';
    const held = v && v.h && v.h.p === S.you;   // 나라에서 분양받은 내 땅: 내 재료로 집·상점·주점
    for (const k of held ? BUILD_KEYS.filter((x) => BUILDINGS[x].holdable) : isOurs ? BUILD_KEYS : ['house']) {
      const def = BUILDINGS[k];
      const mineB = held || (def.personal && !isOurs);   // 나라 땅의 집은 국고로 짓고 임대한다
      const src = mineB ? me.bag : (S.nx ? S.nx.stock : {});
      if (def.walkin) {
        // 걸어 들어가는 건물: 땅 크기를 고른다 (밖 모양 = 안 모양, 크게 지을수록 방이 넓음)
        const opts = fbSizesFor(v, sel.slot);
        h += `<div class="item" style="flex-wrap:wrap"><div class="grow"><div class="name">${def.name} <small>${mineB ? '내 가방' : '국고'} · 걸어 들어가는 건물</small></div>
          <div class="cost">${this.costHtml(def.cost, src)} <small>× 크기</small></div><small>${this.kindDesc(k)}</small>${goalBtn(def.name + ' 짓기', def.cost, mineB ? 'bag' : 'nation')}</div>
          <div class="row" style="width:100%;display:flex;gap:5px;flex-wrap:wrap">${opts.map((o) => `<button class="btn small ${o.sz === '1' ? 'primary' : ''}" data-s="build" data-k="${k}" data-z="${o.sz}" data-s0="${o.s0}" ${o.ok ? '' : 'disabled'}>${FREEBUILD.sizes[o.sz].name.replace(/ \(.*\)/, '')} ×${WALKIN.costMult[o.sz]}</button>`).join('')}</div></div>`;
        continue;
      }
      h += `<div class="item"><div class="grow"><div class="name">${def.name} <small>${mineB ? '내 가방' : '국고'} · ${def.time}초</small></div>
        <div class="cost">${this.costHtml(def.cost, src)}</div><small>${this.kindDesc(k)}</small>${goalBtn(def.name + ' 짓기', def.cost, mineB ? 'bag' : 'nation')}</div>
        <button class="btn small primary" data-s="build" data-k="${k}">짓기</button></div>`;
    }
    if (!isOurs) h += '<div class="item desc">나라를 세우면 공장·병영 같은 나라 건물도 지을 수 있어요.</div>';
    const fbAllowed = !n || myCan('free') || (n.fbok || []).includes(S.you);
    if (!fbAllowed) return ['건물 짓기', h + '</div><p class="desc">🧱 자유 건축은 황제나 황제가 허락한 사람만 할 수 있어요.</p>'];
    h += '</div><h4>🧱 자유 건축 <small>내 가방 재료로 원하는 모양을 블록으로</small></h4><div class="list">';
    for (const o of fbSizesFor(v, sel.slot)) h += `<div class="item"><div class="grow"><div class="name">${FREEBUILD.sizes[o.sz].name}</div><small>${o.ok ? '바로 지을 수 있어요' : '그 칸들에 건물이 있어요'}</small></div><button class="btn small primary" data-s="fbnew" data-z="${o.sz}" data-s0="${o.s0}" ${o.ok ? '' : 'disabled'}>시작</button></div>`;
    return ['건물 짓기', h + '</div>'];
  }

  pFound() {
    const me = S.me, c = NATION.foundCost;
    const okAll = me.gold >= c.gold && ['wood', 'stone', 'coal'].every((k) => (me.bag[k] || 0) >= c[k]);
    return ['건국하기', `<p class="desc">내 땅 위에서 나라를 세워요. 이름은 바꿀 수 없어요.</p>
      <div class="cost" style="font-size:14px">${this.costHtml(c, me.bag, me.gold)}</div>
      <div style="display:flex;gap:6px;margin-top:10px"><input id="nname" maxlength="${NATION.nameMax}" placeholder="나라 이름">
      <button class="btn primary" data-s="found" ${okAll ? '' : 'disabled'}>건국</button></div>
      ${goalBtn('건국하기', c, 'bag', { found: 1 })}
      ${okAll ? '' : '<p class="desc">돌·석탄은 회색 바위지대 광맥에서 캐요.</p>'}`];
  }

  pSell() {
    const i = Number(this.panelArg);
    const v = S.parcels.get(i);
    if (!v) return ['땅 팔기', '<p class="desc">이 땅은 이미 팔렸어요.</p>'];
    if (v.au) return ['땅 팔기', '<p class="desc">이미 경매 중이에요.</p>'];
    const price = parcelInfo(i).price, quick = Math.floor(price * LAND.quickSellRate);
    const hasB = v.b.some((x) => x);
    const A = LAND.auction;
    const durs = A.durationsMin.map((m, k) => `<option value="${m}" ${k === 1 ? 'selected' : ''}>${m >= 60 ? m / 60 + '시간' : m + '분'}</option>`).join('');
    return ['땅 팔기', `<p class="desc">${v.o.startsWith('n:') ? '나라 땅이에요. 받은 골드는 국고로 들어가요.' : '내 땅이에요.'} 이 땅의 시세는 <b>${price}골드</b>예요.</p>
      ${hasB ? '<p class="desc" style="color:#f0a070">건물이 있어요. 바로 팔면 건물이 사라지고, 경매로 팔면 집(개인 건물)만 낙찰자에게 넘어가요.</p>' : ''}
      <h4>바로 팔기</h4>
      <p class="desc">시세의 ${Math.round(LAND.quickSellRate * 100)}%인 <b>${quick}골드</b>를 바로 받아요. 가장 빠르지만 싸요.</p>
      <div class="row"><button class="btn danger" data-s="sellquick" data-i="${i}" data-b="${hasB ? 1 : 0}">${quick}골드에 바로 팔기</button></div>
      <h4>경매에 올리기</h4>
      <p class="desc">입찰이 없으면 땅은 그대로 내 것이에요. 낙찰되면 수수료 ${Math.round(A.feeRate * 100)}%를 뺀 금액을 받아요. 입찰이 없고 입찰자가 없을 때만 취소할 수 있어요.</p>
      <div style="display:flex;gap:6px;align-items:center"><input id="aucstart" type="number" min="${A.minStart}" value="${price}" style="width:110px"><span class="desc">골드부터</span>
      <select id="aucdur">${durs}</select></div>
      <div class="row" style="margin-top:8px"><button class="btn primary" data-s="sellauc" data-i="${i}">경매에 올리기</button></div>`];
  }

  pAuction() { return ['땅 경매', this.auctionHtml()]; }
  auctionHtml() {
    const A = LAND.auction;
    const list = [];
    for (const [i, v] of S.parcels) if (v.au && (!v.au.nat || v.au.nat === S.me.n)) list.push([i, v]);
    list.sort((a, b) => a[1].au.end - b[1].au.end);
    let h = '';
    if (!list.length) h = '<p class="desc">지금 경매 중인 땅이 없어요. 내 땅을 누르고 「땅 팔기」로 올릴 수 있어요.</p>';
    for (const [i, v] of list) {
      const au = v.au, c = parcelCenter(i);
      const need = au.by ? au.bid + Math.max(A.stepMin, Math.ceil(au.bid * A.stepRate)) : au.st;
      const mine = au.s === S.you, lead = au.by === S.you;
      const ownerTxt = au.nat ? '🏛 나라 안 경매' : v.o.startsWith('n:') ? '나라 땅' : '개인 땅';
      const bs = v.b.filter(Boolean).map((b) => BUILDINGS[b.k].name).join('·');
      h += `<div class="item" style="flex-wrap:wrap"><div class="grow"><div class="name">${ownerTxt} (${Math.round(c.x)}, ${Math.round(c.y)}) ${bs ? '· ' + bs : ''}</div>
        <small>${au.by ? `현재가 ${au.bid}골드 (${esc(au.bn || '?')}${lead ? ' · 나' : ''})` : `시작가 ${au.st}골드`} · 남은 <span class="cd" data-end="${au.end}"></span> · 판매 ${esc(au.sn || '?')}</small></div>
        <button class="btn small" data-s="aucgo" data-i="${i}">보기</button>
        ${mine ? (au.by ? '' : `<button class="btn small danger" data-s="auccancel" data-i="${i}">취소</button>`)
          : `<input id="bid-${i}" type="number" min="${need}" value="${need}" style="width:92px"><button class="btn small primary" data-s="bid" data-i="${i}">${lead ? '더 올리기' : '입찰'}</button>`}</div>`;
    }
    h += `<p class="desc">입찰금은 입찰하는 순간 맡겨지고, 더 높은 입찰이 들어오면 바로 돌려받아요. 마지막 ${A.snipeSec}초 안의 입찰은 ${A.snipeSec}초 연장돼요.</p>`;
    return h;
  }

  pMe() {
    const bal = this.scene.balance;
    let h = `<div class="item"><div class="grow"><div class="name">${esc(S.me.name)}</div><small>골드 ${S.me.gold} · 명성 ${S.me.fame}</small></div></div>
      <h4>그래픽</h4>
      <div class="item"><div class="grow"><div class="name">밸런스 모드</div><small>해상도·모델은 그대로 두고, 그림자 계산과 창 뒤 흐림 효과를 줄여요. 느린 PC(N100 등)에 추천. 느리면 저절로 켜져요.</small></div>
      <button class="btn small ${bal ? 'primary' : ''}" data-s="balance">${bal ? '켜짐' : '꺼짐'}</button></div>
      <div class="item"><div class="grow"><div class="name">화질</div><small>부드럽게: 화면 픽셀을 최대 1.5배까지만 (레티나 화면에서 크게 빨라짐), 그림자 조금 덜 선명. 최고: 기기 해상도 그대로.</small></div>
      <button class="btn small ${localStorage.getItem('eo_q') === 'hi' ? 'primary' : ''}" data-s="quality" data-q="hi">최고</button><button class="btn small ${localStorage.getItem('eo_q') !== 'hi' ? 'primary' : ''}" data-s="quality" data-q="smooth">부드럽게</button></div>
      <div class="item"><div class="grow"><div class="name">효과음</div></div><button class="btn small ${isMuted() ? '' : 'primary'}" data-s="mute">${isMuted() ? '꺼짐' : '켜짐'}</button></div>
      <h4>비밀번호 바꾸기</h4>
      <div style="display:flex;flex-direction:column;gap:6px"><input id="oldpw" type="password" placeholder="지금 비밀번호" autocomplete="current-password"><input id="newpw" type="password" placeholder="새 비밀번호 (4글자 이상)" autocomplete="new-password">
      <button class="btn" data-s="passwd">바꾸기</button></div>
      <div class="row" style="margin-top:16px"><button class="btn danger" data-s="logout">로그아웃</button></div>
      <h4>계정 삭제</h4>
      <p class="desc">내 계정과 내 땅·건물이 모두 사라지고 되돌릴 수 없어요.</p>
      <div style="display:flex;gap:6px"><input id="delpw" type="password" placeholder="비밀번호 확인" autocomplete="current-password"><button class="btn small danger" data-s="delacct">삭제</button></div>`;
    return ['내 정보', h];
  }

  pBag() {
    const me = S.me;
    const depot = this.nearDepot();
    const market = this.atMarket();
    let h = `<div class="desc">${bagCount(me.bag)}/${this.bagCap()}칸 · 골드 ${me.gold}</div><div class="list" style="margin-top:8px">`;
    const keys = RES_KEYS.filter((k) => me.bag[k]);
    if (!keys.length) h += '<div class="item"><div class="grow desc">비어 있어요. 숲의 나무나 바위지대 광맥을 눌러 캐보세요.</div></div>';
    for (const k of keys) {
      h += `<div class="item"><i class="ri ri-${k}"></i><div class="grow"><div class="name">${RES[k].name}</div><small>${me.bag[k]}개 · 시장가 ${RES[k].sell}골드</small></div>
        ${market ? `<button class="btn small" data-s="sell" data-k="${k}" data-n="${me.bag[k]}">모두 팔기</button>` : ''}
        ${depot ? `<button class="btn small primary" data-s="donate" data-k="${k}" data-n="${me.bag[k]}">기부</button>` : ''}</div>`;
    }
    h += '</div>';
    if (depot) h += `<h4>국고에 골드 기부</h4><div class="row" style="display:flex;gap:6px"><button class="btn small" data-s="dgold" data-n="10">10</button><button class="btn small" data-s="dgold" data-n="100">100</button><button class="btn small" data-s="dgold" data-n="${me.gold}">전부</button></div>`;
    if (!market && !depot) h += '<p class="desc">중앙 마을 시장에서 팔 수 있고, 우리 궁전·창고 근처에서 국고에 기부하면 명성이 올라요.</p>';
    return ['가방', h];
  }

  pMarket() {
    const tab = (this.panelOpts && this.panelOpts.tab) || 'shop';
    const tabs = [['shop', '거래소'], ...(myNation() ? [['nat', '나라 시장']] : []), ['auction', '땅 경매'], ['trade', '개인 거래']]
      .map(([k, n]) => `<button class="btn small ${tab === k ? 'primary' : ''}" data-s="mtab" data-t="${k}">${n}${k === 'trade' && S.trades.size ? ' ●' : ''}</button>`).join('');
    const body = tab === 'auction' ? this.auctionHtml() : tab === 'trade' ? this.tradeHtml() : tab === 'nat' ? natMarketHtml(this) : this.shopHtml();
    return ['시장', `<div style="display:flex;gap:6px;margin-bottom:8px">${tabs}</div>${body}`];
  }
  shopHtml() {
    const me = S.me;
    if (!this.atMarket()) return '<p class="desc">사고파는 일은 중앙 마을(지도 가운데) 시장에서만 할 수 있어요. 땅 경매·개인 거래는 위 탭에서 어디서든 볼 수 있어요.</p><button class="btn primary" data-s="tptown">중앙 마을로 순간이동</button>';
    let h = `<div class="desc">골드 ${me.gold} · 가방 ${bagCount(me.bag)}/${this.bagCap()}</div><h4>팔기</h4><div class="list">`;
    const keys = RES_KEYS.filter((k) => me.bag[k]);
    if (!keys.length) h += '<div class="item desc">팔 물건이 없어요.</div>';
    for (const k of keys) h += `<div class="item"><i class="ri ri-${k}"></i><div class="grow"><div class="name">${RES[k].name} ${me.bag[k]}</div><small>개당 ${RES[k].sell}골드</small></div>
      <button class="btn small" data-s="sell" data-k="${k}" data-n="1">1</button><button class="btn small" data-s="sell" data-k="${k}" data-n="10">10</button><button class="btn small primary" data-s="sell" data-k="${k}" data-n="${me.bag[k]}">전부</button></div>`;
    h += '</div><h4>사기</h4><div class="list">';
    for (const k of RES_KEYS) h += `<div class="item"><i class="ri ri-${k}"></i><div class="grow"><div class="name">${RES[k].name}</div><small>개당 ${RES[k].buy}골드</small></div>
      <button class="btn small" data-s="buy" data-k="${k}" data-n="1">1</button><button class="btn small" data-s="buy" data-k="${k}" data-n="10">10</button>${myCan('treasury') ? `<button class="btn small" data-s="treasbuy" data-k="${k}" data-n="20" title="국고 골드로 사서 바로 국고에">국고로 20</button>` : ''}</div>`;
    h += '</div><h4>가방 넓히기</h4>';
    const lv = me.bl || 0, t = BAG_TIERS[lv];
    h += t ? `<div class="item"><div class="grow"><div class="name">가방 ${bagCapFor(lv)}칸 → ${bagCapFor(lv + 1)}칸</div><small>${t.cost}골드 · ${lv + 1}/${BAG_TIERS.length}단계</small></div>
      <button class="btn small primary" data-s="bagup" ${me.gold >= t.cost ? '' : 'disabled'}>넓히기</button></div>` : '<div class="item desc">가방이 가장 큰 단계예요.</div>';
    h += '<h4>🚤 배</h4>';
    h += me.boat ? `<div class="item desc">배가 있어요. 물가에서 물로 걸어 들어가면 배를 타요. 바다 건너 섬(${ISLANDS.map((i) => i.name).join('·')})은 나무·바위 없는 평평한 경작지라 밭·공장 짓기 좋아요.</div>`
      : `<div class="item"><div class="grow"><div class="name">작은 돛배</div><small>${BOAT.cost}골드 · 한 번 사면 계속 · 바다 건너 섬으로</small></div>
      <button class="btn small primary" data-s="boat" ${me.gold >= BOAT.cost ? '' : 'disabled'}>사기</button></div>`;
    return h;
  }
  pTrade() { return ['개인 거래', this.tradeHtml()]; }
  bundleTxt(b) {
    const parts = Object.entries(b.res || {}).map(([k, v]) => `${RES[k].name} ${v}`);
    if (b.gold) parts.push(`${b.gold}골드`);
    return parts.length ? parts.join(', ') : '없음';
  }
  tradeHtml() {
    const me = S.me;
    let h = '';
    for (const o of S.trades.values()) {
      h += `<div class="item" style="flex-wrap:wrap"><div class="grow"><div class="name">${esc(o.fn)}님의 제안</div>
        <small>받을 것: ${this.bundleTxt(o.give)}<br>드릴 것: ${this.bundleTxt(o.want)}</small></div>
        <button class="btn small primary" data-s="tradeyes" data-id="${o.id}">수락</button><button class="btn small" data-s="tradeno" data-id="${o.id}">거절</button></div>`;
    }
    const target = this.panelArg && S.players.get(this.panelArg);
    if (target && target.id !== S.you) {
      const row = (k, name, have) => `<div>${name}</div><input id="tg-${k}" type="number" min="0" max="${have}" value="0" ${have ? '' : 'disabled'}><input id="tw-${k}" type="number" min="0" value="0">`;
      h += `<h4>${esc(target.name)}님에게 제안</h4><div class="tgrid"><div></div><b>줄 것</b><b>받을 것</b>`;
      for (const k of RES_KEYS) h += row(k, RES[k].name, me.bag[k] || 0);
      h += row('gold', '골드', me.gold) + '</div>';
      h += `<div class="row" style="margin-top:10px;display:flex;gap:6px"><button class="btn primary" data-s="tradesend" data-p="${target.id}">제안 보내기</button><button class="btn" data-s="tradeback">뒤로</button></div>
        <p class="desc">상대가 수락하면 서버가 둘의 물건을 확인한 뒤 한 번에 맞바꿔요. 서로 ${PLAYER.tradeRange}칸 안에 있어야 하고, ${Math.round(PLAYER.tradeExpireSec / 60)}분 안에 수락하지 않으면 사라져요.</p>`;
      return h;
    }
    const p = this.myPos();
    const near = [];
    for (const q of S.players.values()) {
      if (q.id === S.you || !q.mv) continue;
      const qp = posAt(q.mv, now());
      const d = Math.hypot(qp.x - p.x, qp.y - p.y);
      if (d <= PLAYER.tradeRange) near.push([q, d]);
    }
    near.sort((a, b) => a[1] - b[1]);
    h += `<h4>가까이 있는 사람 (${PLAYER.tradeRange}칸 안)</h4>`;
    if (!near.length) h += '<p class="desc">가까이에 아무도 없어요. 상대 곁으로 가거나 접속자 목록에서 「거래」를 누르세요.</p>';
    for (const [q] of near) h += `<div class="item"><div class="grow"><div class="name">${esc(q.name)}</div></div><button class="btn small primary" data-s="tradeto" data-p="${q.id}">거래</button></div>`;
    return h;
  }


  pNation() {
    const me = S.me;
    const view = this.panelArg && S.nations.get(this.panelArg);
    const n = myNation();
    if (view && (!n || view.id !== n.id)) return [view.name, this.nationPublic(view, n)];
    if (!n) {
      let h = `<p class="desc">아직 나라가 없어요. 기존 나라에 합류하거나 직접 건국하세요.</p>
        <h4>건국 조건</h4><div class="list"><div class="item"><div class="grow">
        <div class="cost">${S.parcels && [...S.parcels.values()].some((v) => v.o === 'p:' + S.you) ? '<span class="res">✔ 내 땅</span>' : '<span class="res lack">✘ 내 땅 (빈 땅을 눌러 사세요)</span>'}
        ${this.costHtml(NATION.foundCost, me.bag, me.gold)}</div>${goalBtn('건국하기', NATION.foundCost, 'bag', { found: 1 })}<small>내 땅을 누르고 "건국"을 누르세요.</small></div></div></div><h4>나라 목록</h4><div class="list">`;
      if (!S.nations.size) h += '<div class="item desc">아직 나라가 없어요. 첫 제국을 세워보세요!</div>';
      for (const o of S.nations.values()) h += this.nationRow(o, true);
      return ['나라', h + '</div>'];
    }
    const nx = S.nx && S.nx.id === n.id ? S.nx : null;
    const emp = n.emp === S.you;
    const myRank = emp ? '황제' : NATION.ranks[rankOf(me.fame)].name;
    let h = `<div class="item"><span class="dot" style="background:${n.color}"></span><div class="grow"><div class="name">${esc(n.name)}</div>
      <small>나 : ${myRank} · 명성 ${me.fame} · 인원 ${n.mem.length}/${nx ? nx.maxMem : '?'}</small></div>
      ${myCan('members') ? `<button class="btn small" data-s="open" data-v="${n.open ? 0 : 1}">${n.open ? '자유 합류' : '승인제'}</button>` : ''}</div>`;
    if (nx) {
      h += `<h4>국고 <small>(자원별 최대 ${nx.cap})</small></h4><div class="cost" style="font-size:14px">${resChip('gold', nx.gold)}`;
      for (const k of RES_KEYS) if (nx.stock[k]) h += resChip(k, nx.stock[k]);
      h += '</div>';
      if (myCan('treasury')) h += `<div class="row stallform"><label>국고에서 꺼내기 (골드)<input id="treaswd" type="number" min="1" max="${Math.floor(nx.gold)}" value="${Math.min(100, Math.floor(nx.gold))}"></label><button class="btn primary" data-s="treaswd">💰 꺼내기</button><small class="desc">꺼내면 백성 모두에게 알림이 가요.</small></div>`;
      if (myCan('treasury')) { const have = RES_KEYS.filter((k) => nx.stock[k] >= 1); if (have.length) h += `<div class="row stallform"><label>자원 꺼내기<select id="treasres">${have.map((k) => `<option value="${k}">${RES[k].name} (${Math.floor(nx.stock[k])})</option>`).join('')}</select></label><label>개수<input id="treasn" type="number" min="1" value="10"></label><button class="btn" data-s="treasres">📦 꺼내기</button></div>`; }
      if (myCan('members') && nx.req.length) {
        h += '<h4>합류 신청</h4><div class="list">';
        for (const id of nx.req) h += `<div class="item"><div class="grow name">${esc(this.pname(id))}</div><button class="btn small primary" data-s="approve" data-p="${id}" data-ok="1">승인</button><button class="btn small" data-s="approve" data-p="${id}" data-ok="0">거절</button></div>`;
        h += '</div>';
      }
    }
    if (me.sl) h = slaveBox(me, this.nearDepot()) + h;
    h += '<h4>건물</h4><div class="cost">';
    const counts = {};
    for (const v of S.parcels.values()) if (v.o === 'n:' + n.id) for (const b of v.b) if (b) counts[b.k] = (counts[b.k] || 0) + 1;
    h += Object.entries(counts).map(([k, c]) => `<span class="tag">${BUILDINGS[k].name} ${c}</span>`).join('') || '없음';
    h += '</div>' + this.permHtml(n) + '<h4>백성</h4><div class="list">';
    for (const m of n.mem.slice().sort((a, b) => b.fame - a.fame)) {
      const online = S.players.has(m.id);
      const fbOk = (n.fbok || []).includes(m.id);
      const permBtn = n.emp === S.you && m.id !== S.you ? `<button class="btn small ${fbOk ? 'primary' : ''}" data-s="fbperm" data-p="${m.id}" data-on="${fbOk ? 0 : 1}">🧱 ${fbOk ? '건축 허락됨' : '건축 허락'}</button>` : (fbOk ? '<span class="tag">🧱 건축</span>' : '');
      h += `<div class="item mem"><div class="grow"><span class="name">${esc(m.name)}</span> <small>${m.id === n.emp ? '황제' : NATION.ranks[rankOf(m.fame)].name} · 명성 ${m.fame}</small></div>${online ? '<span class="tag good">접속</span>' : ''}${permBtn}${m.sl ? slaveTag(m.sl) : ''}${n.emp === S.you && m.id !== S.you ? royalButtons(m) : ''}${m.id !== S.you && m.id !== n.emp && myCan('members') && (emp || rankOf(m.fame) < rankOf(me.fame)) ? `<button class="btn small danger" data-s="kick" data-p="${m.id}" data-n="${esc(m.name)}">추방</button>` : ''}</div>`;
      if (n.emp === S.you && this.enslaveFor === m.id && !m.sl) h += enslaveForm(m);
    }
    h += `</div><p class="desc">궁전·창고 근처에서 국고에 기부하면 명성이 올라 계급이 바뀌어요 (시민 ${NATION.ranks[1].min} · 기사 ${NATION.ranks[2].min} · 귀족 ${NATION.ranks[3].min}). 직급별로 할 수 있는 일은 황제가 정해요.</p>
      <h4>다른 나라</h4><div class="list">`;
    for (const o of S.nations.values()) if (o.id !== n.id) h += this.nationRow(o, false);
    h += `</div><div class="row" style="margin-top:14px"><button class="btn danger small" data-s="leave" ${me.sl ? 'disabled' : ''}>${me.sl ? '노예는 떠날 수 없어요' : '나라 떠나기'}</button></div>${n.emp === S.you && n.mem.length > 1 ? '<p class="desc">떠나기 전에 백성 목록의 「👑 물려주기」로 다음 황제를 정할 수 있어요.</p>' : ''}`;
    return [n.name, h];
  }

  // 직급 권한: 황제는 직급마다 켜고 끄고, 나머지는 내 권한을 본다
  permHtml(n) {
    if (n.emp !== S.you) {
      const mine = NATION.perms.filter((q) => myCan(q.k)).map((q) => q.name);
      return `<h4>내 권한</h4><p class="desc">${mine.join(' · ') || '없음'}</p>`;
    }
    const r = this.permRank ?? 2, set = rankPerms(n, r);
    return `<h4>직급 권한 <small>황제는 항상 전부</small></h4><div class="row" style="display:flex;gap:6px;flex-wrap:wrap">${NATION.ranks.map((x, k) => `<button class="btn small ${k === r ? 'primary' : ''}" data-s="permrank" data-r="${k}">${x.name}</button>`).join('')}</div>
      <div class="list">${NATION.perms.map((q) => `<div class="item"><div class="grow"><div class="name">${q.name}</div><small>${q.desc}</small></div><button class="btn small ${set.includes(q.k) ? 'primary' : ''}" data-s="perm" data-r="${r}" data-k="${q.k}" data-on="${set.includes(q.k) ? 0 : 1}">${set.includes(q.k) ? '✔ 허용' : '막힘'}</button></div>`).join('')}</div>`;
  }

  nationRow(o, canJoin) {
    const n = myNation();
    const war = n && n.wars[o.id] !== undefined;
    return `<div class="item"><span class="dot" style="background:${o.color}"></span><div class="grow"><div class="name">${esc(o.name)} ${war ? '<span class="tag war">전쟁</span>' : ''}</div>
      <small>황제 ${esc(this.pname(o.emp))} · ${o.mem.length}명 · 병력 ${o.power}</small></div>
      ${canJoin ? `<button class="btn small primary" data-s="join" data-n="${o.id}">${o.open ? '합류' : '신청'}</button>` : ''}
      <button class="btn small" data-s="goto" data-n="${o.id}">위치</button></div>`;
  }
  nationPublic(o, n) {
    let h = this.nationRow(o, !n);
    h += '<h4>백성</h4><div class="list">';
    for (const m of o.mem) h += `<div class="item"><div class="grow">${esc(m.name)} <small>${m.id === o.emp ? '황제' : NATION.ranks[rankOf(m.fame)].name}</small></div></div>`;
    h += '</div>';
    if (n && n.emp === S.you) h += `<div class="row" style="margin-top:10px"><button class="btn" data-s="open-army">군사·외교로</button></div>`;
    return h;
  }

  pArmy() {
    const n = myNation();
    if (!n) return ['군사', '<p class="desc">나라를 세우거나 합류하면 군대를 키울 수 있어요. 도적 요새(지도의 검은 깃발)를 무너뜨리면 보상을 받아요.</p>'];
    const nx = S.nx;
    const emp = n.emp === S.you;
    const canTrain = myCan('train');
    let h = '';
    if (nx) {
      h += `<h4>주둔군</h4><div class="cost" style="font-size:14px">${UNIT_KEYS.map((k) => `<span class="tag">${UNITS[k].name} ${nx.gar[k]}</span>`).join('')}</div>`;
      if (nx.train.length) {
        h += '<h4>훈련 중</h4><div class="list">';
        for (const q of nx.train) {
          const left = (q.st + q.n * (q.per || UNITS[q.u].time * 1000) - now()) / 1000;
          h += `<div class="item"><div class="grow">${UNITS[q.u].name} ${q.got || 0}/${q.n}</div><small>${fmtSec(left)}</small></div>`;
        }
        h += '</div>';
      }
      h += '<h4>훈련 (국고 사용, 병영 필요)</h4>';
      const tm = nx.tm || 1;
      h += `<p class="desc">훈련 시간 ×${tm.toFixed(2)} · 병영 단계가 높을수록 빨라요. 군대가 ${CATCHUP.bigArmyFrom}명을 넘으면 느려지고, 가장 큰 군대의 절반보다 작은 나라는 빨라져요.</p><div class="list">`;
      for (const k of UNIT_KEYS) {
        const u = UNITS[k];
        h += `<div class="item"><div class="grow"><div class="name">${u.name} <small>공격 ${u.atk} · 체력 ${u.hp} · ${(u.time * (nx.tm || 1)).toFixed(1)}초 · ${u.sea ? '⚓ 바다 건너 섬으로 출격 가능' : UNITS[u.beats].name + '에 강함'}</small></div>
          <div class="cost">${this.costHtml(u.cost, nx.stock)}</div></div>
          ${canTrain ? `<button class="btn small" data-s="train" data-u="${k}" data-n="1">1</button><button class="btn small primary" data-s="train" data-u="${k}" data-n="10">10</button>` : ''}</div>`;
      }
      h += '</div>';
    }
    // 출정
    if (emp && nx) {
      // 나가 있는 우리 군대
      const mine = [...S.armies.values()].filter((a) => a.n === n.id);
      if (mine.length) {
        h += '<h4>⚔ 나가 있는 군대</h4><div class="list">';
        for (const a of mine) {
          const sz = UNIT_KEYS.map((k) => (a.u[k] ? `${UNITS[k].name} ${a.u[k]}` : '')).filter(Boolean).join(' · ');
          const st = { go: '가는 중', hold: a.cp ? `점령 중 ${armyCp(a)}/${WAR.captureSec}초` : '싸우는 중', back: '돌아오는 중', idle: '대기 중' }[a.st];
          h += `<div class="item"><div class="grow"><div class="name">${sz}</div><small>${st}</small></div>
            <button class="btn small" data-s="armygo" data-id="${a.id}">위치</button>${myCan('army') && this.panelOpts.ti != null && a.st !== 'back' ? `<button class="btn small danger" data-s="armyto" data-id="${a.id}">이 땅으로</button>` : ''}${myCan('army') && a.st !== 'back' ? `<button class="btn small" data-s="armyback" data-id="${a.id}">돌아오기</button>` : ''}</div>`;
        }
        h += '</div>';
      }
      const tgt = this.panelOpts.fort ? `도적 요새` : this.panelOpts.ti != null ? (() => { const v = S.parcels.get(this.panelOpts.ti); const o = v && S.nations.get(v.o.slice(2)); return o ? `「${o.name}」 땅 ${v.b.some((b) => b && b.k === 'capital') ? '(궁전 — 점령하면 나라째!)' : ''}` : null; })() : this.panelOpts.n ? S.nations.get(this.panelOpts.n)?.name + ' 궁전' : null;
      if (tgt) {
        h += `<h4>출정: ${esc(tgt)}</h4><div class="list">`;
        for (const k of UNIT_KEYS) h += `<div class="item"><div class="grow">${UNITS[k].name}</div><input type="number" min="0" max="${nx.gar[k]}" value="${nx.gar[k]}" id="send-${k}" style="width:90px"></div>`;
        h += `</div><div class="row" style="margin-top:8px;display:flex;gap:6px"><button class="btn danger" data-s="attack">진군!</button><button class="btn" data-s="cancelatk">취소</button></div>`;
      }
    }
    h += '<h4>외교</h4><div class="list">';
    const others = [...S.nations.values()].filter((o) => o.id !== n.id);
    if (!others.length) h += '<div class="item desc">다른 나라가 아직 없어요.</div>';
    for (const o of others) {
      const w = n.wars[o.id];
      const ready = w !== undefined && now() >= w + NATION.warDelaySec * 1000;
      const shield = shieldReason(o.created, onlineOf(o.id), now());
      const uneven = powerReason(n.mp || 0, o.mp || 0);
      let st = w === undefined ? '평화' : ready ? '전쟁' : `전쟁 준비 ${fmtSec((w + NATION.warDelaySec * 1000 - now()) / 1000)}`;
      h += `<div class="item"><span class="dot" style="background:${o.color}"></span><div class="grow"><div class="name">${esc(o.name)}</div><small>${st} · 접속 ${onlineOf(o.id)}명 · 병력 ${o.power} · 군사력 ${o.mp || 0}${uneven && w === undefined ? `<br>⚖ ${uneven}` : ''}${o.peace && o.peace[n.id] ? ' · 평화 제안 받음' : ''}${shield ? `<br>🛡 ${shield}` : ''}</small></div>
        ${myCan('war') || myCan('army') ? (w === undefined ? (!myCan('war') ? '' : `<button class="btn small danger" data-s="war" data-n="${o.id}" ${uneven ? 'disabled' : ''}>선전포고</button>`) :
          `${ready && !shield && myCan('army') ? `<button class="btn small danger" data-s="atkform" data-n="${o.id}">공격</button>` : ''}${myCan('war') ? `<button class="btn small" data-s="peace" data-n="${o.id}">${o.peace && o.peace[n.id] ? '평화 수락' : '평화 제안'}</button>` : ''}`) : ''}</div>`;
    }
    h += '</div><h4>도적 요새 (연습 상대)</h4><div class="list">';
    for (const f of S.forts) {
      const down = f.down > now();
      h += `<div class="item"><div class="grow">요새 Lv ${f.level} <small>${down ? `재건까지 ${fmtSec((f.down - now()) / 1000)}` : '건재'}</small></div>
        <button class="btn small" data-s="gofort" data-f="${f.id}">위치</button>${myCan('army') && !down ? `<button class="btn small danger" data-s="atkfort" data-f="${f.id}">공격</button>` : ''}</div>`;
    }
    h += '</div>';
    if (this.battles.length) {
      h += '<h4>최근 전투</h4><div class="list">';
      for (const b of this.battles.slice(-5).reverse()) h += `<div class="item"><div class="grow">${esc(b.report)}</div><small>${b.when}</small></div>`;
      h += '</div>';
    }
    return ['군사·외교', h];
  }

  pBattle() {
    const b = this.battles[this.battles.length - 1];
    if (!b) return ['전투', ''];
    const r = b.res;
    let h = `<p style="font-size:17px;font-weight:700">${esc(b.report)}</p>`;
    h += `<div class="battle-row"><span>우리 생존</span><span>${UNIT_KEYS.map((k) => `${UNITS[k].name} ${(b.who === 'att' ? r.aLeft : r.dLeft)[k] || 0}`).join(' · ')}</span></div>`;
    h += `<div class="battle-row"><span>적 생존</span><span>${UNIT_KEYS.map((k) => `${UNITS[k].name} ${(b.who === 'att' ? r.dLeft : r.aLeft)[k] || 0}`).join(' · ')}</span></div>`;
    h += `<div class="battle-row"><span>교전</span><span>${r.rounds}턴</span></div>`;
    if (b.loot && Object.keys(b.loot).length) h += `<h4>전리품 (귀환 시 국고로)</h4><div class="cost">${Object.entries(b.loot).filter(([, v]) => v > 0).map(([k, v]) => resChip(k, v)).join('')}</div>`;
    return ['전투 결과', h];
  }

  pChat() {
    let h = '<div class="chatlog">';
    for (const c of this.chatLog) h += `<div><b>${esc(c.name)}</b> ${esc(c.m)}</div>`;
    if (!this.chatLog.length) h += '<div class="desc">아직 대화가 없어요.</div>';
    h += '</div><div style="display:flex;gap:6px"><input id="chatin" maxlength="80" placeholder="메시지"><button class="btn primary" data-s="chat">보내기</button></div>';
    return ['대화', h];
  }

  pMap() {
    const mine = myNation();
    let h = '<canvas id="bigmap" width="720" height="720" style="width:100%;border-radius:12px"></canvas>';
    h += `<div class="row" style="margin:8px 0;display:flex;gap:6px;flex-wrap:wrap"><button class="btn primary" data-s="tptown">중앙 마을로 순간이동</button><button class="btn" data-s="openauc">땅 경매 목록</button></div>`;
    h += mine ? `<p class="desc">지도를 누르면 그쪽을 둘러봐요. <b>「${esc(mine.name)}」 땅</b>이나 <b>중앙 마을</b>을 누르면 어디서든 그곳으로 순간이동해요 (${PLAYER.tpCooldownSec}초에 한 번).</p>` : '<p class="desc">지도를 누르면 그쪽을 둘러봐요. <b>중앙 마을</b>은 누구나 순간이동할 수 있고, 나라에 속하면 나라 땅도 가능해요.</p>';
    setTimeout(() => this.drawBigMap(), 0);
    return ['지도', h];
  }

  sendChat() {
    const el = $('chatin');
    if (!el || !el.value.trim()) return;
    this.send({ t: 'chat', m: el.value.trim() });
    el.value = '';
  }

  onSheetClick(e) {
    const b = e.target.closest('[data-s]');
    if (b && b.dataset.s.startsWith('stall') && stallClick(this, b)) return;
    if (!b) {
      if (e.target.id === 'bigmap') {
        const r = e.target.getBoundingClientRect(), M = e.target.width;
        const q = this.canvasToBig((e.clientX - r.left) / r.width * M, (e.clientY - r.top) / r.height * M, M);
        const v = S.parcels.get(parcelIndex(q.x, q.y)), n = myNation();
        if (q.x < 0 || q.y < 0 || q.x >= WORLD.size || q.y >= WORLD.size) return;
        const inTown = Math.hypot(q.x - CENTER.x, q.y - CENTER.y) <= TOWN_R;
        if (inTown || (n && v && v.o === 'n:' + n.id)) { this.send({ t: 'tp', x: +q.x.toFixed(1), y: +q.y.toFixed(1) }); this.close(); }
        else { this.cam.panTo(q.x, q.y); this.close(); }
      }
      return;
    }
    const s = b.dataset.s, d = b.dataset;
    const me = S.me;
    if (s.startsWith('nat') && natAction(this, s, d, this.sel)) return;
    switch (s) {
      case 'fbnew': {
        const sel = this.sel;
        this.fb.pending = { i: sel.i, s0: +d.s0 };
        this.send({ t: 'fbnew', i: sel.i, s: +d.s0, size: d.z });
        this.close();
        break;
      }
      case 'sell': this.send({ t: 'sell', res: d.k, n: +d.n }); break;
      case 'buy': this.send({ t: 'buy', res: d.k, n: +d.n }); break;
      case 'donate': this.send({ t: 'donate', res: { [d.k]: +d.n } }); break;
      case 'dgold': this.send({ t: 'donate', res: {}, gold: Math.min(+d.n, me.gold) }); break;
      case 'sellquick': {
        const hasB = d.b === '1';
        if (!confirm(hasB ? '건물이 함께 사라져요. 정말 바로 팔까요?' : '이 땅을 싸게 바로 팔까요?')) break;
        this.send({ t: 'sellland', i: +d.i, confirm: true }); this.close(); break;
      }
      case 'sellauc': this.send({ t: 'auction', i: +d.i, start: +$('aucstart').value, min: +$('aucdur').value }); this.open('auction'); break;
      case 'bid': this.send({ t: 'bid', i: +d.i, amt: +$('bid-' + d.i).value }); break;
      case 'auccancel': this.send({ t: 'cancelauc', i: +d.i }); break;
      case 'aucgo': { const c = parcelCenter(+d.i); this.cam.panTo(c.x, c.y); this.select({ type: 'parcel', i: +d.i, slot: null }); this.close(); break; }
      case 'openauc': this.open('auction'); break;
      case 'bagup': this.send({ t: 'bagup' }); break;
      case 'boat': this.send({ t: 'boat' }); break;
      case 'mtab': this.panelOpts = { ...this.panelOpts, tab: d.t }; this.panelArg = null; this.renderPanel(true); break;
      case 'tradeto': this.open('trade', d.p); break;
      case 'tradeback': this.panelArg = null; this.renderPanel(true); break;
      case 'tradeyes': this.send({ t: 'tradeaccept', id: d.id }); break;
      case 'tradeno': this.send({ t: 'tradedecline', id: d.id }); break;
      case 'tradesend': {
        const bundle = (pre) => { const res = {}; for (const k of RES_KEYS) { const n = Math.floor(+$(pre + '-' + k).value || 0); if (n > 0) res[k] = n; } return { res, gold: Math.max(0, Math.floor(+$(pre + '-gold').value || 0)) }; };
        this.send({ t: 'tradeoffer', to: d.p, give: bundle('tg'), want: bundle('tw') });
        this.panelArg = null; this.renderPanel(true); break;
      }
      case 'tptown': this.send({ t: 'tp', x: CENTER.x, y: CENTER.y + TOWN_R - 2 }); this.close(); break;
      case 'gotown': this.send({ t: 'tp', x: CENTER.x, y: CENTER.y + TOWN_R - 2 }); this.close(); break;
      case 'join': this.send({ t: 'join', n: d.n }); break;
      case 'goto': { const o = S.nations.get(d.n); if (o) { const c = parcelCenter(o.cap); this.cam.panTo(c.x, c.y); this.close(); } break; }
      case 'gofort': { const f = S.forts.find((x) => x.id === d.f); if (f) { const c = parcelCenter(f.parcel); this.cam.panTo(c.x, c.y); this.select({ type: 'fort', id: f.id }); this.close(); } break; }
      case 'open': this.send({ t: 'open', v: d.v === '1' }); break;
      case 'approve': this.send({ t: 'approve', p: d.p, ok: d.ok === '1' }); break;
      case 'permrank': this.permRank = +d.r; this.renderPanel(true); break;
      case 'perm': this.send({ t: 'perm', r: +d.r, k: d.k, on: d.on === '1' }); break;
      case 'fbperm': this.send({ t: 'fbperm', p: d.p, on: d.on === '1' }); break;
      case 'abdicate': if (confirm(`${d.n}님에게 황제 자리를 물려줄까요? 되돌릴 수 없어요.`)) this.send({ t: 'abdicate', p: d.p }); break;
      case 'enslaveform': this.enslaveFor = this.enslaveFor === d.p ? null : d.p; this.renderPanel(true); break;
      case 'enslave': if (confirm(`${d.n}님을 노예로 만들까요?`)) { this.send({ t: 'enslave', p: d.p, res: $('slres').value, n: Math.floor(+$('sln').value), h: Math.floor(+$('slh').value) }); this.enslaveFor = null; } break;
      case 'free': this.send({ t: 'free', p: d.p }); break;
      case 'tribute': this.send({ t: 'tribute' }); break;
      case 'kick': if (confirm(`${d.n}님을 나라에서 추방할까요?`)) this.send({ t: 'kick', p: d.p }); break;
      case 'treasres': { const r = $('treasres').value, c = Math.floor(+$('treasn').value || 0); if (c > 0) this.send({ t: 'treaswd', res: r, n: c }); break; }
      case 'leave': if (confirm('정말 나라를 떠날까요? 내 땅은 나라에 남아요.')) this.send({ t: 'leave' }); break;
      case 'train': this.send({ t: 'train', u: d.u, n: +d.n }); break;
      case 'war': if (confirm(`선전포고할까요? ${NATION.warDelaySec}초 뒤부터 서로 공격할 수 있어요. (세워진 지 1시간이 안 됐거나 접속 3명 이하인 나라는 공격할 수 없어요)`)) this.send({ t: 'war', n: d.n }); break;
      case 'peace': this.send({ t: 'peace', n: d.n }); break;
      case 'atkform': this.panelOpts = { n: d.n }; this.renderPanel(true); break;
      case 'atkfort': this.panelOpts = { fort: d.f }; this.renderPanel(true); break;
      case 'cancelatk': this.panelOpts = {}; this.renderPanel(true); break;
      case 'armyback': this.send({ t: 'army', id: d.id, cmd: 'back' }); break;
      case 'treaswd': { const g = Math.floor(+$('treaswd').value || 0); if (g > 0) this.send({ t: 'treaswd', gold: g }); break; }
      case 'treasbuy': this.send({ t: 'treasbuy', res: d.k, n: +d.n }); break;
      case 'armyto': this.send({ t: 'army', id: d.id, cmd: 'go', ti: this.panelOpts.ti }); this.panelOpts = {}; this.renderPanel(true); break;
      case 'armygo': { const a = S.armies.get(d.id); if (a) { const p = posAt(a.mv, now()); this.cam.pan.x = p.x - this.cam.tx + this.cam.pan.x; this.cam.pan.y = p.y - this.cam.tz + this.cam.pan.y; this.close(); } break; }
      case 'open-army': this.open('army'); break;
      case 'attack': {
        const army = {};
        for (const k of UNIT_KEYS) army[k] = Math.max(0, Math.floor(+$('send-' + k).value || 0));
        if (this.panelOpts.ti != null) this.send({ t: 'sortie', u: army, ti: this.panelOpts.ti });
        else this.send({ t: 'attack', army, n: this.panelOpts.n, fort: this.panelOpts.fort });
        this.panelOpts = {};
        this.renderPanel(true);
        break;
      }
      case 'chat': this.sendChat(); break;
      case 'build': {
        const sel = this.sel; if (!sel || sel.type !== 'parcel') break;
        const s0 = d.s0 != null ? +d.s0 : sel.slot;
        const c = slotCenter(sel.i, s0), k = d.k;
        this.close();
        this.walkThen(c.x, c.y, PLAYER.interactRange + 1 + (d.z && d.z !== '1' ? 4 : 0), () => this.send({ t: 'build', i: sel.i, s: s0, k, size: d.z }));
        break;
      }
      case 'found': {
        const sel = this.sel; const name = $('nname').value.trim();
        if (name.length < 2) { this.toast('나라 이름을 2글자 이상 적어 주세요.', 'err'); break; }
        let i = sel && sel.type === 'parcel' ? sel.i : null;
        if (i == null || S.parcels.get(i)?.o !== 'p:' + S.you) i = [...S.parcels.entries()].find(([, v]) => v.o === 'p:' + S.you)?.[0];
        if (i == null) { this.toast('먼저 땅을 사야 해요.', 'err'); break; }
        const c = parcelCenter(i);
        this.close();
        this.walkThen(c.x, c.y, WORLD.parcel - 1, () => this.send({ t: 'found', name, i }));
        break;
      }
      case 'mute': setMuted(!isMuted()); this.renderPanel(true); break;
      case 'quality': localStorage.setItem('eo_q', d.q); applyQuality(this.scene.r); this.renderPanel(true); break;
      case 'balance': this.scene.setBalance(!this.scene.balance); localStorage.setItem('eo_balance', this.scene.balance ? '1' : '0'); this.renderPanel(true); break;
      case 'passwd': this.send({ t: 'passwd', old: $('oldpw').value, pw: $('newpw').value }); $('oldpw').value = ''; $('newpw').value = ''; break;
      case 'delacct': {
        const pw = $('delpw').value;
        if (!pw) { this.toast('비밀번호를 입력하세요.', 'err'); break; }
        if (!confirm('정말 계정을 삭제할까요? 되돌릴 수 없어요.')) break;
        this.send({ t: 'delaccount', pw });
        break;
      }
      case 'logout': if (this.logout) this.logout(); break;
      default: break;
    }
  }

  // ---------- 서버 메시지 반응 ----------
  onMsg(m) {
    if (m.t === 'g' && m.id === S.you) { this.gStart = m.t0 || now(); this.stopSent = false; this.shownGot = 0; this.gEv = (m.ev || []).map((e) => ({ ...e })); }
    if (m.t === 'welcome') this.intro = performance.now();
    if (m.t === 'trade') { sfx.coin(); this.toast(`${m.o.fn}님이 거래를 제안했어요.`, 'news'); if (!this.panel) this.open('trade'); }
    if (m.t === 'fix' && m.tp) { this.cam.pan.x = 0; this.cam.pan.y = 0; this.cam.tx = m.mv.sh ? m.mv.fx : m.mv.tx; this.cam.tz = m.mv.sh ? m.mv.fy : m.mv.ty; this.scene.marker = null; }
    if (m.t === 'qdone') {
      const r = m.reward, q = QUESTS[m.i];
      sfx.quest(); confetti(60);
      banner('퀘스트 완료!', [r.gold ? `+${r.gold}골드` : '', ...Object.entries(r.bag || {}).map(([k, v]) => `+${v} ${RES[k].name}`), r.gar ? `보병 ${r.gar.inf}명 합류` : ''].filter(Boolean).join('  '));
      if (r.gold) { const g = $('quest').getBoundingClientRect(); coinsFly(g.left + g.width / 2, g.top + g.height / 2, 10); }
      $('quest').classList.remove('pulse'); void $('quest').offsetWidth; $('quest').classList.add('pulse');
      this.qTargetAt = 0;
    }
    if (m.t === 'lvup') { setTimeout(() => { sfx.level(); confetti(90); banner(`레벨 ${m.lv}!`, `+${m.gold}골드`, 'lv'); }, 900); }
    if (m.t === 'founded') { setTimeout(() => { sfx.fanfare(); confetti(160); banner(`「${m.name}」 건국!`, '이제 건물을 짓고 군대를 키우세요'); }, 400); }
    if (m.t === 'battle' && m.who === 'att' && (m.res.captured || m.res.defWiped)) { sfx.fanfare(); confetti(120); }
    if (m.t === 'pc' && m.v && this.sel && this.sel.type === 'parcel' && this.sel.i === m.i) sfx.build();
    if (m.t === 'err') { this.toast(m.m, 'err'); sfx.error(); }
    else if (m.t === 'msg') this.toast(m.m);
    else if (m.t === 'news') { this.toast(m.m, 'news'); S.feed.push({ m: m.m, at: Date.now() }); if (S.feed.length > 30) S.feed.shift(); }
    else if (m.t === 'firecd') { (this.cannonCd = this.cannonCd || {})[m.i + ':' + m.s] = m.cd; this.lastCtx = ''; sfx.coin && sfx.coin(); }
    else if (m.t === 'shot' && m.k === 'cannon') { try { sfx.boom ? sfx.boom() : null; } catch { /* 소리 없음 */ } }
    else if (m.t === 'got') { const left = m.n - this.shownGot; if (left > 0) this.floatText(`+${left} ${RES[m.res].name}`); this.shownGot = 0; }
    else if (m.t === 'chat') {
      this.chatLog.push(m); if (this.chatLog.length > 60) this.chatLog.shift();
      const p = S.players.get(m.id); if (p) { p.say = m.m; p.sayT = performance.now(); }
    } else if (m.t === 'battle') {
      this.battles.push({ ...m, when: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) });
      this.open('battle');
    } else if (m.t === 'full') { $('conn').textContent = m.m; $('conn').classList.remove('hidden'); }
    if (this.panel) this.renderPanel(false);
    this.lastCtx = '';
  }

  toast(text, kind = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.textContent = text;
    $('toasts').appendChild(el);
    while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
    setTimeout(() => el.remove(), kind === 'news' ? 6000 : 3500);
  }

  floatText(text) {
    const p = this.meP();
    if (!p || p.sx === undefined) return;
    const c = this.cam.canvasSize;
    const s = this.cam.project(p.sx, (p.wy || 0) + 1.6, p.sy, c.w, c.h);
    const el = document.createElement('div');
    el.className = 'float';
    el.textContent = text;
    el.style.left = s.x + 'px'; el.style.top = s.y + 'px';
    $('labels').appendChild(el);
    setTimeout(() => el.remove(), 1400);
  }

  // ---------- 이름표 (매 프레임) ----------
  updateLabels() {
    const c = this.cam.canvasSize;
    const seen = new Set();
    const put = (key, x, y, z, html, cls) => {
      const s = this.cam.project(x, y, z, c.w, c.h);
      if (s.x < -80 || s.y < -40 || s.x > c.w + 80 || s.y > c.h + 40) return;
      seen.add(key);
      let el = this.labels.get(key);
      if (!el) { el = document.createElement('div'); this.labels.set(key, el); $('labels').appendChild(el); }
      if (el._h !== html) { el.innerHTML = html; el._h = html; }
      if (el.className !== cls) el.className = cls;
      el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
    };
    for (const p of S.players.values()) {
      if (p.sx === undefined || p.in) continue;
      const me = p.id === S.you;
      if (me && this.scene.hideMe) continue;   // 1인칭일 때 내 이름표는 숨김
      const chained = p.n && S.nations.get(p.n)?.mem.some((m) => m.id === p.id && m.sl);
      let h = (chained ? '⛓ ' : '') + esc(p.name);
      if (p.say && performance.now() - p.sayT < 5000) h = `${esc(p.name)}: ${esc(p.say)}`;
      put('p' + p.id, p.sx, (p.wy || 0) + 1.55, p.sy, h, me ? 'lbl me' : 'lbl');
    }
    for (const n of S.nations.values()) {
      const cc = parcelCenter(n.cap);
      put('n' + n.id, cc.x, groundH(cc.x, cc.y) + 4.2, cc.y, `<span style="color:${n.color}">■</span> ${esc(n.name)}`, 'blbl');
    }
    for (const f of S.forts) {
      const cc = parcelCenter(f.parcel);
      put('f' + f.id, cc.x, groundH(cc.x, cc.y) + 3.4, cc.y, `도적 요새 Lv${f.level}`, 'blbl');
    }
    put('town', CENTER.x, 5.5, CENTER.y - 9, '중앙 마을 · 시장', 'blbl');
    put('merchant', MERCHANT.x, groundH(MERCHANT.x, MERCHANT.y) + 2.3, MERCHANT.y, '🐎 마차 상인 · 말', 'blbl');
    // 내가 가까이 서 있는 건물: 이름·지은 사람·가게
    // 필드 군대 이름표: 나라·병사 수·점령 진행
    for (const a of S.armies.values()) {
      if (a.sx === undefined) continue;
      const size = Object.values(a.u).reduce((s, v) => s + (v || 0), 0), cp = armyCp(a);
      const nat = S.nations.get(a.n);
      put('ar' + a.id, a.sx, groundH(a.sx, a.sy) + 2.4, a.sy, `⚔ ${esc(a.nm || (nat && nat.name) || '')} ${size}명${cp ? `<span class="cpbar"><i style="width:${(cp / WAR.captureSec) * 100}%"></i></span>점령 ${cp}/${WAR.captureSec}초` : a.st === 'back' ? ' · 귀환' : ''}`, 'blbl army' + (myNation() && a.n === myNation().id ? ' mine' : ''));
    }
    const cardOpen = document.getElementById('ctx').classList.contains('drawer-out');   // 카드가 열려 있으면 같은 정보라 이름표는 숨김
    const modeOn = /\b(buildmode|fxmode|cmdmode)\b/.test(document.body.className);   // 건설·공장·지휘 중엔 이름표 안 띄움
    const nb = this.scene.hideMe || cardOpen || modeOn ? null : this.nearBuilding();
    if (nb) put('bld', nb.x, nb.y, nb.z, nb.html, 'blbl bown');
    for (const [k, el] of this.labels) if (!seen.has(k)) { el.remove(); this.labels.delete(k); }
  }

  // 내 옆 건물 (벽에서 2칸 안). 0.2초마다만 다시 찾는다
  nearBuilding() {
    const t = performance.now();
    if (t - (this.nbT || 0) < 200 && this.nbV !== undefined && this.nbVer === S.parcelVer) return this.nbV;
    this.nbT = t; this.nbVer = S.parcelVer;
    const me = this.meP();
    if (!me || me.sx === undefined || S.inside) return (this.nbV = null);
    const x = me.sx, y = me.sy, i0 = parcelIndex(x, y);
    let best = null, bd = 2.2;
    for (const i of [i0, i0 - 1, i0 + 1, i0 - PARCELS_PER_ROW, i0 + PARCELS_PER_ROW]) {
      const v = S.parcels.get(i);
      if (!v) continue;
      v.b.forEach((b, s) => {
        if (!b || b.k === 'part' || (b.k === 'custom' && !b.cb)) return;
        let c, hw, hd, top;
        if (isWalkin(b)) { const g = walkinGeo(i, s, b); c = { x: g.cx, y: g.cy }; hw = g.hw; hd = g.hd; top = ((b.x.fl || 1) * 3.2 + 2.2) * g.K; }
        else { c = slotCenter(i, s); hw = hd = 1.8; top = 3.4; }
        const d = Math.max(Math.abs(x - c.x) - hw, Math.abs(y - c.y) - hd, 0);
        if (d < bd) { bd = d; best = { i, s, b, v, c, top, d }; }
      });
    }
    if (!best) return (this.nbV = null);
    const { b, v, c, top } = best, def = BUILDINGS[b.k];
    const done = b.done <= now();
    const sl = b.sl || [];
    const line = builderLine(v, b);
    const html = `<b>${def.name}</b>${b.k === 'custom' ? '' : ` Lv${b.lv}`}${done ? '' : ' · 짓는 중'}${line ? `<br><small>${line}</small>` : ''}${sl.length ? `<br><small>🛒 ${sl.length}가지 판매 중</small>` : ''}`;
    return (this.nbV = { x: c.x, y: groundH(c.x, c.y) + top, z: c.y, html, i: best.i, s: best.s, d: best.d, b, v });
  }

  // ---------- 상단 표시 ----------
  updateHud() {
    const me = S.me;
    if (!me) return;
    const n = myNation();
    $('pname').textContent = me.name;
    $('prank').textContent = n ? `${n.name} · ${n.emp === S.you ? '황제' : NATION.ranks[rankOf(me.fame)].name}` : '무소속';
    $('mycolor').style.background = n ? n.color : '#a1977f';
    if (this.goldShown === null) this.goldShown = me.gold;
    if (this.goldShown !== me.gold) {
      const d = me.gold - this.goldShown;
      this.goldShown += Math.sign(d) * Math.max(1, Math.ceil(Math.abs(d) * 0.25));
    }
    $('gold').textContent = this.goldShown;
    const tp = $('treaspill');
    tp.classList.toggle('hidden', !(n && S.nx));
    if (n && S.nx) { const st = S.nx.stock || {}; $('treas').textContent = S.nx.gold; tp.title = `국고: ${S.nx.gold}골드 · ` + RES_KEYS.filter((k) => st[k]).map((k) => `${RES[k].name} ${st[k]}`).join(' · '); }
    $('mylv').textContent = me.lv || 1;
    $('xpbar').style.width = Math.min(100, ((me.xp || 0) / (LEVEL.base + LEVEL.step * (me.lv || 1))) * 100) + '%';
    this.renderQuest();
    this.restPill(me);
    $('bagn').textContent = bagCount(me.bag);
    { const cap = '/' + this.bagCap(), sm = $('bagpill').querySelector('small'); if (sm && sm.textContent !== cap) sm.textContent = cap; }   // 가방 넓히면 위쪽 표시도
    $('slowpill').classList.toggle('hidden', !S.slow);
    this.updateTip();
  }

  // 쉬고 온 보너스가 남아 있으면 위쪽에 표시
  restPill(me) {
    let el = $('restpill');
    if (!el) { el = document.createElement('div'); el.id = 'restpill'; el.className = 'pill hidden'; $('bagpill').after(el); }
    const on = (me.rest || 0) > 0;
    el.classList.toggle('hidden', !on);
    if (!on) return;
    const txt = `💤 ×${CATCHUP.restMult} ${Math.ceil(me.rest / 60)}분`;
    if (el.textContent !== txt) { el.textContent = txt; el.title = '쉬고 온 보너스: 캐는 동안만 줄어들어요. 접속을 쉰 시간의 1/8 만큼 쌓여요 (최대 1시간).'; }
  }

  updateTip() {
    const me = S.me;
    const ownsLand = [...S.parcels.values()].some((v) => v.o === 'p:' + S.you);
    const n = myNation();
    let tip = '';
    if (!n && !ownsLand) {
      if (bagCount(me.bag) < 15 && me.gold < 120) tip = '진한 초록 숲의 나무를 눌러 나무를 캐보세요.';
      else if (me.gold < 120) tip = '중앙 마을 시장에서 자원을 팔아 골드를 모으세요.';
      else tip = '빈 땅(밝은 초록 들판)을 눌러 땅을 사세요.';
    } else if (!n) tip = '나무 60 · 돌 40 · 석탄 20 · 100골드로 내 땅에 나라를 세우세요. 돌·석탄은 회색 바위지대에서!';
    else {
      let has = 0, emp = n.emp === S.you;
      for (const v of S.parcels.values()) if (v.o === 'n:' + n.id) for (const b of v.b) if (b && b.k !== 'capital') has++;
      if (!has) tip = emp ? '궁전 근처에서 국고에 기부하고, 빈 칸에 제재소를 지어보세요.' : '궁전 근처에서 국고에 기부해 명성을 올리세요.';
      else if (S.nx && !armySize(S.nx.gar) && !S.nx.train.length && emp) tip = '병영을 짓고 군대를 훈련해 도적 요새를 쳐보세요.';
    }
    if (this.tipDone && this.tipDone[tip]) tip = '';
    $('tip').textContent = tip;
    $('tip').classList.toggle('hidden', !tip || !!this.panel);
  }

  // ---------- 미니맵 ----------
  buildMiniBase(colorAt) {
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const c = colorAt(x * 4 + 2, y * 4 + 2);
      const o = (y * 128 + x) * 4;
      img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    this.miniBase = cv;
  }
  // 지도는 게임 화면과 같은 각도로 돌려서 그린다 (화면 위쪽 = 지도 위쪽)
  mapRot() { return Math.PI / 2 - this.cam.yaw; }
  drawMini() {
    if (!this.miniBase) return;
    const cv = $('mini'), ctx = cv.getContext('2d');
    const W = cv.width, R = 44;              // 내 주변 반지름 44타일
    const p = this.myPos(), k = W / (R * 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, W);
    ctx.save();
    ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2, 0, 7); ctx.clip();
    ctx.fillStyle = '#1b3a52'; ctx.fillRect(0, 0, W, W);
    ctx.translate(W / 2, W / 2); ctx.rotate(this.mapRot()); ctx.scale(k, k); ctx.translate(-p.x, -p.y);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.miniBase, 0, 0, WORLD.size, WORLD.size);
    this.drawOwners(ctx, 1);
    ctx.restore();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(W / 2, W / 2, 3.2, 0, 7); ctx.fill(); ctx.stroke();
  }
  drawOwners(ctx, k) {
    for (const [i, v] of S.parcels) {
      const o = parcelOrigin(i);
      const n = v.o.startsWith('n:') ? S.nations.get(v.o.slice(2)) : null;
      ctx.fillStyle = n ? n.color : '#f4f1ea';
      ctx.fillRect(o.x * k, o.y * k, Math.max(1, 8 * k), Math.max(1, 8 * k));
    }
    for (const f of S.forts) {
      const c = parcelCenter(f.parcel);
      ctx.fillStyle = f.down > now() ? '#665' : '#111';
      ctx.fillRect(c.x * k - 2, c.y * k - 2, 4, 4);
    }
  }
  // 큰 지도: 월드 좌표 <-> 캔버스 좌표 (돌려서 그림)
  bigK(M) { return M / (WORLD.size * Math.SQRT2); }
  bigToCanvas(x, y, M) {
    const r = this.mapRot(), c = Math.cos(r), s = Math.sin(r), k = this.bigK(M);
    const dx = x - WORLD.size / 2, dy = y - WORLD.size / 2;
    return { x: M / 2 + k * (c * dx - s * dy), y: M / 2 + k * (s * dx + c * dy) };
  }
  canvasToBig(cx, cy, M) {
    const r = this.mapRot(), c = Math.cos(r), s = Math.sin(r), k = this.bigK(M);
    const vx = (cx - M / 2) / k, vy = (cy - M / 2) / k;
    return { x: c * vx + s * vy + WORLD.size / 2, y: -s * vx + c * vy + WORLD.size / 2 };
  }
  drawBigMap() {
    const cv = $('bigmap');
    if (!cv || !this.miniBase) return;
    const M = cv.width, ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, M, M);
    ctx.save();
    const k = this.bigK(M);
    ctx.translate(M / 2, M / 2); ctx.rotate(this.mapRot()); ctx.scale(k, k); ctx.translate(-WORLD.size / 2, -WORLD.size / 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.miniBase, 0, 0, WORLD.size, WORLD.size);
    this.drawOwners(ctx, 1);
    ctx.restore();
    const me = this.myPos(), q = this.bigToCanvas(me.x, me.y, M);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(q.x, q.y, 6, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 3; ctx.font = 'bold 15px sans-serif';
    { const t = this.bigToCanvas(CENTER.x, CENTER.y, M); ctx.strokeText('중앙 마을', t.x + 7, t.y - 7); ctx.fillText('중앙 마을', t.x + 7, t.y - 7); }
    { const t = this.bigToCanvas(MERCHANT.x, MERCHANT.y, M); ctx.strokeText('🐎 마차 상인', t.x + 7, t.y + 18); ctx.fillText('🐎 마차 상인', t.x + 7, t.y + 18); }
    for (const n of S.nations.values()) { const c = parcelCenter(n.cap), t = this.bigToCanvas(c.x, c.y, M); ctx.strokeText(n.name, t.x + 7, t.y - 7); ctx.fillText(n.name, t.x + 7, t.y - 7); }
  }
}

export { tileAt, T };
