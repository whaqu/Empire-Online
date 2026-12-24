// Empire Online 서버 게임 로직 (호스팅과 무관한 순수 JS).
// 어댑터(Cloudflare Durable Object / 로컬 Node)가 저장소와 연결을 넘겨준다.
//
// store: { put(key, obj), del(key) }   — 변경분만 쓴다
// conn : { send(obj), att, saveAtt(), close(code, reason) }
//        att 는 연결에 붙어 다니는 작은 상태(이동·채집). 동면 후에도 살아남는다.
import { excavator } from './excavator.js';
import { perms } from './perms.js';
import { fill } from './fill.js';
import { bmove } from './bmove.js';
import { autoPlan, shopNear } from '../public/shared/autobuy.js';
import { palace } from './palace.js';
import { gifts } from './gifts.js';
import { checkLayout, furnitureOf, roomDims, isWalkin, walkinGeo, growOptions, starterFor, buildingDist } from '../public/shared/interior.js';
import { regionSlots } from '../public/shared/freebuild.js';
import { natMarket } from './natmarket.js';
import { residents } from './residents.js';
import { freeBuild } from './freebuild.js';
import { stall } from './stall.js';
import { landRes } from './landres.js';
import { factory, machineCellFn, setMachineAt } from './factory.js';
import { war } from './war.js';
import { ai } from './ai.js';
import { farm } from './farm.js';
import { rail } from './rail.js';
import { island } from './island.js';
import { plant } from './plant.js';
import { ride } from './ride.js';
import { port } from './port.js';
import { fair } from './fair.js';
import { defend } from './defend.js';
import { slave } from './slave.js';
import { CATCHUP, gatherAmount, gatherSecs, VERSION, BOAT,
  WORLD, PLAYER, RIDE, RES, RES_KEYS, NODES, LAND, NATION, BUILDINGS, LEVEL_COST_MULT,
  LEVEL_EFFECT_MULT, UNITS, UNIT_KEYS, COMBAT, USAGE, NPC, WAR, AI, AUTH, QUESTS, LEVEL, BONUS, BAG_TIERS, bagCapFor, RENT, levelCost, WALKIN, FREEBUILD, INTERIOR, FURNITURE, WORK, SERVICE,
} from '../public/shared/data.js';
import { hashPassword, randomHex, safeEqual, nameKey } from './auth.js';
import {
  nodeById, clipMove, posAt, walkable, setBlocker, setNodeGone, parcelOrigin, parcelInfo, parcelCenter, slotCenter, parcelIndex,
  forts as fortDefs, spawnPoint, CENTER, TOWN_R, PARCELS_PER_ROW, initWorld, tileAt, T, islandAt, addPlanted, resetPlanted, setFortDown, freeNear,
} from '../public/shared/world.js';
import { portLandOf } from '../public/shared/travel.js';
import { resolveBattle, armySize } from '../public/shared/combat.js';

const DAY = (t) => Math.floor(t / 86400000);
const clampInt = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : lo);
const cleanName = (s, max) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
const bagCount = (bag) => RES_KEYS.reduce((s, k) => s + (bag[k] || 0), 0);
const lvMult = (lv) => 1 + LEVEL_EFFECT_MULT * ((lv || 1) - 1);

export { levelCost };
// 밖에 보내는 땅 정보에서는 실내 가구 목록을 뺀다 (들어간 사람에게만 따로 보냄 → 전송량 절약)
function pubParcel(v) {
  if (!v.b.some((b) => b && b.f)) return v;
  return { ...v, b: v.b.map((b) => (b && b.f ? (({ f, ...rest }) => rest)(b) : b)) };
}
export function rankOf(fame) {
  let r = 0;
  NATION.ranks.forEach((x, i) => { if (fame >= x.min) r = i; });
  return r;
}

export class Game {
  constructor(store, rows = [], opts = {}) {
    initWorld();
    this.dev = !!opts.dev; // 로컬 개발 서버에서만 켜짐 (Cloudflare에서는 항상 꺼짐)
    this.store = store;
    this.players = new Map();
    this.nations = new Map();
    this.parcels = new Map();   // index -> { o: 'p:id'|'n:id', b: [null|{k,lv,done,own}] }
    this.nodes = new Map();     // id -> { a, t }
    this.marches = new Map();
    this.forts = new Map();     // id -> { down }
    this.meta = { seq: 1, usage: { day: 0, req: 0, msgs: 0, rows: 0 } };
    this.tokens = new Map();    // 자동 로그인 토큰 -> pid
    this.names = new Map();     // 소문자 이름 -> pid
    this.fails = new Map();     // pid -> { n, until } 로그인 실패 (메모리)
    this.online = new Map();    // pid -> conn
    this.dirty = new Set();
    this.auctions = new Set();  // 경매 중인 필지 번호
    this.armies = new Map();    // 필드 군대 (server/war.js)
    this.aiDirty = new Set();   // AI 저장 대기
    this.aiOff = AI.count <= 0;
    this.leases = new Map();    // 입주자 pid -> { i, s } (집 임대)
    this.trades = new Map();    // 개인 거래 제안 (메모리만, 5분 뒤 만료)
    this.tradeSeq = 1;
    resetPlanted();   // 심은 나무는 저장된 노드 상태에서 다시 만든다
    for (const [key, v] of rows) this.loadRow(key, v);
    for (const f of fortDefs()) if (!this.forts.has(f.id)) this.forts.set(f.id, { down: 0 });
    setBlocker(this.parcels);   // 건물은 통과할 수 없다
    setFortDown((id) => { const f = this.forts.get(id); return !!f && f.down > (this.now || Date.now()); });
    setNodeGone((id) => this.nodeGone(id));   // 철거한 나무·바위는 안 막음
    setMachineAt(machineCellFn(this.parcels));   // 공장 기계도 못 지나감
    this.purgeLegacy();
    if (this.initFill()) this.flush();
    this.giveAllGifts();
    this.fitPalaces(Date.now());
  }

  loadRow(key, v) {
    const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    if (kind === 'p') {
      if (v.token && !v.tokens) { v.tokens = [v.token]; delete v.token; }
      this.players.set(id, v);
      for (const t of v.tokens || []) this.tokens.set(t, id);
      this.names.set(nameKey(v.name), id);
    }
    else if (kind === 'n') { v.garrison = v.garrison || {}; for (const k of UNIT_KEYS) v.garrison[k] = v.garrison[k] || 0; this.nations.set(id, v); }   // 새 병종(해군)이 생겨도 0부터
    else if (kind === 'pc') { this.parcels.set(Number(id), v); if (v.au) this.auctions.add(Number(id)); v.b.forEach((b, sl) => { if (b && b.rs) for (const r of b.rs) this.leases.set(r.p, { i: Number(id), s: sl }); }); }
    else if (kind === 'nd') { this.nodes.set(Number(id), v); if (v.pl && !v.g) addPlanted(Number(id), v.pl); }
    else if (kind === 'm') this.marches.set(id, v);
    else if (kind === 'a') { v.hp = v.hp || {}; for (const k of UNIT_KEYS) v.hp[k] = v.hp[k] || 0; this.armies.set(id, v); }
    else if (kind === 'f') this.forts.set(id, v);
    else if (kind === 'meta') this.meta = v;
  }

  // ---------- 저장 ----------
  mark(key) {
    // AI 주민·AI 나라(사람 없음)는 모아서 가끔 저장 (행 쓰기 절약)
    const k = key.charCodeAt(0);
    if (k === 112 && key[1] === ':') { const p = this.players.get(key.slice(2)); if (p && p.ai) { this.aiDirty.add(key); return; } }
    else if (k === 110 && key[1] === ':') { const n = this.nations.get(key.slice(2)); if (n && n.ai && n.members.every((id) => (this.players.get(id) || {}).ai)) { this.aiDirty.add(key); return; } }
    this.dirty.add(key);
  }
  flush() {
    const t = this.now || Date.now();
    if (this.aiDirty.size && t - (this.aiSaved || 0) > AI.saveEverySec * 1000) {
      this.aiSaved = t;
      for (const key of this.aiDirty) this.dirty.add(key);
      this.aiDirty.clear();
    }
    for (const key of this.dirty) {
      const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
      const map = { p: this.players, n: this.nations, pc: this.parcels, nd: this.nodes, m: this.marches, f: this.forts, a: this.armies }[kind];
      let v;
      if (kind === 'meta') v = this.meta;
      else v = map.get(kind === 'pc' || kind === 'nd' ? Number(id) : id);
      if (v) this.store.put(key, v); else this.store.del(key);
      this.meta.usage.rows++;
    }
    this.dirty.clear();
  }
  newId(prefix) { this.meta.seq++; this.mark('meta:0'); return prefix + this.meta.seq.toString(36); }

  // ---------- 사용량 안전장치 ----------
  usageTick(now, kind) {
    const u = this.meta.usage;
    const d = DAY(now);
    if (u.day !== d) { u.day = d; u.req = 0; u.msgs = 0; u.rows = 0; this.mark('meta:0'); }
    if (kind === 'conn') { u.req++; this.mark('meta:0'); }
    else if (kind === 'msg') { u.msgs++; if (u.msgs % 400 === 0) this.mark('meta:0'); }
    else if (kind === 'alarm') { u.req++; if (u.req % 200 === 0) this.mark('meta:0'); }
  }
  usageRatio() {
    const u = this.meta.usage;
    const req = u.req + u.msgs / USAGE.wsMsgRatio;
    return Math.max(req / (USAGE.requestsPerDay * USAGE.share), u.rows / (USAGE.rowsWrittenPerDay * USAGE.share));
  }
  usageLevel() {
    const r = this.usageRatio();
    return r >= USAGE.closeAt ? 2 : r >= USAGE.slowAt ? 1 : 0;
  }

  // ---------- 연결 ----------
  // 동면에서 깨어났을 때 살아있는 연결 복구
  restore(conn) {
    const pid = conn.att && conn.att.pid;
    if (pid && this.players.has(pid)) this.online.set(pid, conn);
  }

  message(conn, raw, now) {
    this.now = now;
    this.usageTick(now, 'msg');
    // 연결당 속도 제한
    const rl = conn.rl || (conn.rl = { s: 0, n: 0 });
    const sec = Math.floor(now / 1000);
    if (rl.s !== sec) { rl.s = sec; rl.n = 0; }
    if (++rl.n > USAGE.msgPerSecMax) return;
    const who = conn.att && conn.att.pid && this.players.get(conn.att.pid);
    if (who && now - (who.seen || 0) > 300000) { who.seen = now; this.mark('p:' + who.id); }
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== 'string' || (typeof raw === 'string' && raw.length > (m.t === 'furnish' || m.t === 'fbsave' ? 6000 : 2000))) return;
    this.processDue(now);
    if (m.t === 'hello') this.hello(conn, m, now);
    else if (m.t === 'login') this.login(conn, m, now);
    else {
      const pid = conn.att && conn.att.pid;
      const p = pid && this.players.get(pid);
      if (!p) return;
      // 여러 칸 건물의 나머지 칸을 눌렀으면 머리 칸으로
      if (Number.isInteger(m.i) && Number.isInteger(m.s) && m.t !== 'fbnew' && m.t !== 'build') {
        const pc = this.parcels.get(m.i), b = pc && pc.b[m.s];
        if (b && b.k === 'part') m.s = b.ref;
        else if (b && b.k === 'wing') { m.i = b.pi; m.s = 0; }
      }
      const fn = this['c_' + m.t];
      if (typeof fn === 'function') {
        // 명령 하나가 오류를 내도 서버와 다른 사람은 계속 (바뀐 것까지는 아래 flush 에서 저장)
        let err;
        try { err = fn.call(this, p, m, now, conn); }
        catch (e) { if (this.strict) throw e; console.error('명령 오류', m.t, e); err = '처리하지 못했어요. 다시 해 주세요.'; }
        if (typeof err === 'string') conn.send({ t: 'err', m: err });
      }
    }
    this.flush();
  }

  // 자동 로그인 (저장된 토큰)
  hello(conn, m, now) {
    if (conn.att && conn.att.pid) return;
    const token = typeof m.token === 'string' && /^[a-f0-9]{32}$/.test(m.token) ? m.token : null;
    const pid = token && this.tokens.get(token);
    if (!pid) { conn.send({ t: 'auth' }); return; }
    this.enter(conn, this.players.get(pid), now, !!m.fresh);
  }

  // 이름 + 비밀번호. 없는 이름이면 새 계정
  login(conn, m, now) {
    if (conn.att && conn.att.pid) return;
    conn.fails = conn.fails || 0;
    if (conn.fails >= AUTH.connFailMax) return conn.close(4003, 'too many');
    const name = cleanName(m.name, PLAYER.nameMax);
    const pw = typeof m.pw === 'string' ? m.pw : '';
    const bad = (msg) => conn.send({ t: 'auth', err: msg });
    if (name.length < AUTH.nameMin) return bad(`이름은 ${AUTH.nameMin}글자 이상이에요.`);
    if (pw.length < AUTH.pwMin || pw.length > AUTH.pwMax) return bad(`비밀번호는 ${AUTH.pwMin}~${AUTH.pwMax}글자예요.`);
    let pid = this.names.get(nameKey(name));
    let p;
    if (pid) {
      p = this.players.get(pid);
      const f = this.fails.get(pid);
      if (f && f.until > now) return bad(`비밀번호를 여러 번 틀려서 ${Math.ceil((f.until - now) / 60000)}분 동안 잠겼어요.`);
      if (!p.pw || !safeEqual(hashPassword(pw, p.salt), p.pw)) {
        conn.fails++;
        const g = f && f.until <= now && f.n >= AUTH.failLock ? { n: 0, until: 0 } : (f || { n: 0, until: 0 });
        g.n++;
        if (g.n >= AUTH.failLock) { g.until = now + AUTH.lockMin * 60000; g.n = 0; }
        this.fails.set(pid, g);
        return bad('이미 있는 이름이에요. 비밀번호가 맞지 않아요.');
      }
      this.fails.delete(pid);
    } else {
      if (this.usageLevel() >= 2) {
        conn.send({ t: 'full', m: '오늘 서버 사용량이 한도에 가까워 새 계정을 잠시 막았어요. 한국 시간 오전 9시에 풀려요.' });
        return conn.close(4001, 'usage');
      }
      pid = this.newId('u');
      const sp = spawnPoint(this.players.size);
      const salt = randomHex(16);
      p = { id: pid, name, salt, pw: hashPassword(pw, salt), tokens: [], gold: PLAYER.startGold, bag: {}, fame: 0, nation: null, x: sp.x, y: sp.y, created: now, rest: CATCHUP.restNewSec };
      this.players.set(pid, p);
      this.names.set(nameKey(name), pid);
      conn.send({ t: 'msg', m: `새 계정 「${name}」을(를) 만들었어요. 다음에도 같은 이름·비밀번호로 들어오세요.` });
    }
    // 이 기기용 자동 로그인 토큰
    const tok = randomHex(16);
    p.tokens = (p.tokens || []).concat(tok).slice(-AUTH.maxTokens);
    this.tokens.clear();
    for (const q of this.players.values()) for (const t of q.tokens || []) this.tokens.set(t, q.id);
    this.mark('p:' + pid);
    conn.send({ t: 'session', token: tok, name: p.name });
    this.enter(conn, p, now, true);
  }

  c_logout(p, m, now, conn) {
    const tok = typeof m.token === 'string' ? m.token : '';
    p.tokens = (p.tokens || []).filter((t) => t !== tok);
    this.tokens.delete(tok);
    this.mark('p:' + p.id);
    conn.close(4004, 'logout');
  }

  c_passwd(p, m) {
    const pw = typeof m.pw === 'string' ? m.pw : '';
    const old = typeof m.old === 'string' ? m.old : '';
    if (!safeEqual(hashPassword(old, p.salt), p.pw)) return '지금 비밀번호가 맞지 않아요.';
    if (pw.length < AUTH.pwMin || pw.length > AUTH.pwMax) return `비밀번호는 ${AUTH.pwMin}~${AUTH.pwMax}글자예요.`;
    p.salt = randomHex(16);
    p.pw = hashPassword(pw, p.salt);
    this.mark('p:' + p.id);
    this.toast(p.id, '비밀번호를 바꿨어요.');
  }

  // 계정 정보 지우기: 나라 탈퇴 → 내 땅 삭제 → 토큰·이름·계정 삭제
  removePlayer(p, now) {
    this.endLease(p.id, true);
    if (p.nation) this.c_leave(p, {}, now);
    for (const [i, v] of this.parcels) {
      if (v.o !== 'p:' + p.id) continue;
      this.abortAuction(i);
      this.parcels.delete(i);
      this.mark('pc:' + i);
      this.sendParcel(i);
    }
    for (const t of p.tokens || []) this.tokens.delete(t);
    this.names.delete(nameKey(p.name));
    this.players.delete(p.id);
    this.mark('p:' + p.id);
    this.online.delete(p.id);
    this.broadcast({ t: 'bye', id: p.id });
  }

  // 비밀번호 시스템 이전에 만든 테스트 계정(비밀번호 없음)은 로그인할 수 없으므로 시작할 때 정리한다
  purgeLegacy() {
    let migrated = false;
    // 옛 선불 임대(b.t)는 같이 사는 사람으로 바꾼다
    for (const [i, pc] of this.parcels) pc.b.forEach((b, s) => {
      if (!b || !b.t) return;
      const t = b.t; delete b.t;
      if (t.until > Date.now() && this.players.has(t.p)) {
        b.rs = [...(b.rs || []), t.free ? { p: t.p, pn: t.pn, k: 'mate' } : { p: t.p, pn: t.pn, k: 'tenant', rent: RENT.pricePerDay * b.lv, per: 1, next: t.until }];
        this.leases.set(t.p, { i, s });
      }
      this.mark('pc:' + i); migrated = true;
    });
    // 크기가 없던 옛 집·상점·주점은 1칸 크기의 걸어 들어가는 건물로 (안 맞는 가구는 값 돌려줌)
    for (const [i, pc] of this.parcels) pc.b.forEach((b) => {
      if (!b || !BUILDINGS[b.k] || !BUILDINGS[b.k].walkin || (b.x && b.x.sz)) return;
      const { ext, ...rest } = b.x || {};
      b.x = { ...rest, sz: '1' };
      if (b.f) {
        let items = b.f.slice(), back = 0;
        for (let g = 0; g < 100; g++) { const c = checkLayout(b.k, items, b.x); if (!c.err) break; if (c.bad < 0) { back += items.reduce((a, it) => a + FURNITURE[it[0]].price, 0); items = []; break; } back += FURNITURE[items[c.bad][0]].price; items.splice(c.bad, 1); }
        b.f = items;
        const o = b.own && this.players.get(b.own);
        if (o && back) { o.gold += back; this.mark('p:' + o.id); }
      }
      this.mark('pc:' + i); migrated = true;
    });
    // 지은 사람 이름이 없던 개인 건물은 주인 이름으로
    for (const [i, pc] of this.parcels) pc.b.forEach((b) => {
      if (!b || !b.own || b.bn || b.k === 'part') return;
      const o = this.players.get(b.own);
      if (o) { b.bn = o.name; this.mark('pc:' + i); migrated = true; }
    });
    const old = [...this.players.values()].filter((q) => !q.pw && !q.ai);
    for (const q of old) this.removePlayer(q, Date.now());
    if (old.length || migrated) this.flush();
    return old.length;
  }

  // 계정 삭제: 비밀번호 확인 후 나라 탈퇴 → 내 땅 삭제 → 계정 정보 삭제
  c_delaccount(p, m, now, conn) {
    const pw = typeof m.pw === 'string' ? m.pw : '';
    if (!safeEqual(hashPassword(pw, p.salt), p.pw)) return '비밀번호가 맞지 않아요.';
    this.removePlayer(p, now);
    this.flush();
    conn.att = {};
    conn.close(4004, 'deleted');
  }

  // fresh = 페이지를 새로 열어 게임을 시작함 (탭 전환 뒤 재연결이 아님) → 리스폰 규칙대로 선다
  enter(conn, p, now, fresh) {
    const pid = p.id;
    this.usageTick(now, 'conn');
    this.salesOnEnter(p, now);
    this.restOnEnter(p, now);
    const old = this.online.get(pid);
    if (old && old !== conn) { this.holdGather(p, old, now); old.att = {}; old.close(4002, 'replaced'); }
    let sp = null;
    if (fresh) { sp = this.spawnFor(p, now); p.x = sp.x; p.y = sp.y; this.mark('p:' + pid); }
    conn.att = { pid, mv: { fx: p.x, fy: p.y, tx: p.x, ty: p.y, t0: now, sp: PLAYER.speed }, g: null };
    conn.saveAtt();
    this.online.set(pid, conn);
    p.onAt = p.seen = now;
    this.mark('p:' + pid);
    conn.send(this.snapshot(p, now));
    // 침대에서 시작하거나, 실내에 있다가 잠깐 끊긴 경우 다시 안으로
    let inside = sp && sp.home ? { i: sp.home.i, s: sp.home.s, spawn: { x: sp.home.x, z: sp.home.z, fl: sp.home.fl } } : null;
    if (!fresh && p.lastIn) {
      const pc = this.parcels.get(p.lastIn.i), b = pc && pc.b[p.lastIn.s];
      if (b && this.canEnter(p, pc, b, now)) inside = { i: p.lastIn.i, s: p.lastIn.s, spawn: null };
    }
    if (inside) this.goInside(p, conn, inside.i, inside.s, now, inside.spawn);
    else this.broadcast({ t: 'pl', p: this.pubPlayer(pid) }, pid);
    this.resumeGather(p, conn, now, fresh);
  }

  saleOwners(p) { return ['p:' + p.id, ...(p.nation ? ['n:' + p.nation] : [])]; }
  othersOn(o, pid) {
    const n = o.startsWith('n:') && this.nations.get(o.slice(2));
    return !!n && n.members.some((id) => id !== pid && this.online.has(id));
  }
  // 들어오기 직전: 비어 있던 동안은 낮은 비율로. 종료 알림 없이 끊겼으면(배포 등) 마지막으로 본 때까지는 접속으로 친다
  salesOnEnter(p, now) {
    if (this.online.has(p.id)) return;
    for (const o of this.saleOwners(p)) {
      if (this.ownerOn(o)) continue;
      if (p.seen && (p.off || 0) < (p.onAt || 0)) {
        this.online.set(p.id, { send() {} });
        this.settleSales(o, Math.min(now, p.seen));
        this.online.delete(p.id);
      }
      this.settleSales(o, now);
    }
  }

  // 연결이 끊길 때: 지금까지 캔 것은 바로 주고, 캐던 곳을 적어 둔다
  holdGather(p, conn, now) {
    const g = conn.att && conn.att.g;
    if (!g) return;
    this.settleGather(p, conn, now);
    p.job = { node: g.node, at: now };
    this.mark('p:' + p.id);
  }
  // 다시 들어왔을 때: 끊긴 동안 캔 것까지 이어서. 페이지를 새로 열었으면(자리가 바뀜) 캔 것만 준다
  resumeGather(p, conn, now, fresh) {
    const job = p.job;
    if (!job) return;
    delete p.job;
    this.mark('p:' + p.id);
    if (conn.att.in || !nodeById(job.node) || this.nodeGone(job.node) || !this.canGatherNode(p, nodeById(job.node))) return;
    conn.att.g = { node: job.node, t0: job.at, ev: [] };
    conn.saveAtt();
    if (fresh) { this.settleGather(p, conn, now); return; }
    this.broadcast({ t: 'g', id: p.id, node: job.node, mv: conn.att.mv }, p.id);
    conn.send({ t: 'g', id: p.id, node: job.node, mv: conn.att.mv, ev: [], t0: job.at });
  }

  close(conn, now) {
    this.now = now;
    const pid = conn.att && conn.att.pid;
    if (!pid || this.online.get(pid) !== conn) return;
    const p = this.players.get(pid);
    for (const [id, t] of this.trades) if (t.from === pid || t.to === pid) this.trades.delete(id);
    this.settleSail(p, conn, now, true);
    this.leaveTrain(p, conn, now, true);
    this.dismount(p, now);
    p.lastIn = conn.att.in ? { i: conn.att.in.i, s: conn.att.in.s } : null;
    this.leaveBuilding(p, conn);
    this.holdGather(p, conn, now);
    const pos = posAt(conn.att.mv, now);
    p.x = pos.x; p.y = pos.y;
    p.off = now;   // 쉬는 시간 재기 (쉬고 온 보너스)·접속자 수 유예
    for (const o of this.saleOwners(p)) if (!this.othersOn(o, pid)) this.settleSales(o, now);
    this.mark('p:' + pid);
    this.online.delete(pid);
    this.broadcast({ t: 'bye', id: pid });
    this.flush();
  }

  broadcast(obj, except) {
    for (const [pid, c] of this.online) if (pid !== except) c.send(obj);
  }
  sendTo(pid, obj) { const c = this.online.get(pid); if (c) c.send(obj); }
  toast(pid, text) { this.sendTo(pid, { t: 'msg', m: text }); }

  // ---------- 보이는 정보 ----------
  pubPlayer(pid) {
    const p = this.players.get(pid);
    const c = this.online.get(pid);
    return { id: pid, name: p.name, n: p.nation, mv: c ? c.att.mv : null, g: c && c.att.g ? c.att.g.node : null, in: !!(c && c.att.in), tr: (c && c.att.tr) || null, seat: c && c.att.tr ? c.att.seat ?? null : null, ...(p.mount ? { rk: p.ride } : {}), ...(p.ai ? { ai: 1 } : {}) };
  }
  me(p) {
    return { t: 'me', bp: p.bp || {}, id: p.id, name: p.name, gold: p.gold, bag: p.bag, fame: p.fame, n: p.nation, xp: p.xp || 0, lv: p.lv || 1, bl: p.bagLv || 0, boat: p.boat ? 1 : 0, cap: this.capOf(p, this.now || Date.now()), q: p.q || 0, qn: p.qn || 0, home: p.home || null, sl: this.slaveOf(p), rest: Math.round(p.rest || 0), rd: this.rideInfo(p, this.now || Date.now()), nor: p.noRide ? 1 : 0, exc: p.exc ? 1 : 0 };
  }

  // ---------- 성장: 경험치·레벨·퀘스트 ----------
  static xpNeed(lv) { return LEVEL.base + LEVEL.step * lv; }
  addXp(p, n) {
    if (!n) return;
    p.xp = (p.xp || 0) + n;
    p.lv = p.lv || 1;
    while (p.lv < LEVEL.max && p.xp >= Game.xpNeed(p.lv)) {
      p.xp -= Game.xpNeed(p.lv);
      p.lv++;
      const g = LEVEL.goldPerLevel * p.lv;
      p.gold += g;
      this.sendTo(p.id, { t: 'lvup', lv: p.lv, gold: g });
    }
    this.mark('p:' + p.id);
  }
  quest(p, type, n = 1) {
    const i = p.q || 0;
    const q = QUESTS[i];
    if (!q || q.type !== type) return;
    p.qn = Math.min(q.n, (p.qn || 0) + n);
    this.mark('p:' + p.id);
    if (p.qn < q.n) { this.sendTo(p.id, this.me(p)); return; }
    p.q = i + 1; p.qn = 0;
    const r = q.reward;
    if (r.gold) p.gold += r.gold;
    for (const [k, v] of Object.entries(r.bag || {})) p.bag[k] = (p.bag[k] || 0) + v;
    const n2 = p.nation && this.nations.get(p.nation);
    if (r.gar && n2) { for (const [k, v] of Object.entries(r.gar)) n2.garrison[k] += v; this.mark('n:' + n2.id); this.sendTo(p.id, this.privNation(n2, this.now || Date.now())); }
    this.sendTo(p.id, { t: 'qdone', i, reward: r });
    this.addXp(p, r.xp || 0);
    this.sendTo(p.id, this.me(p));
    // 다음 퀘스트가 이미 이룬 상태면 바로 반영
    const nq = QUESTS[p.q];
    if (nq && nq.type === 'nation' && p.nation) this.quest(p, 'nation', 1);
  }
  pubNation(n) {
    return {
      id: n.id, name: n.name, color: n.color, emp: n.emperor, cap: n.capital, move: n.move || null, open: n.open,
      created: n.created, wars: n.wars, peace: n.peace || {},
      mem: n.members.map((id) => { const p = this.players.get(id); const sl = this.slaveOf(p); return { id, name: p ? p.name : '?', fame: p ? p.fame : 0, ...(sl ? { sl } : {}) }; }),
      power: armySize(n.garrison), mp: this.militaryPower(n), fbok: n.fbok || [], ...(n.perm ? { perm: n.perm } : {}), ...(n.nr ? { nr: 1 } : {}),
    };
  }
  privNation(n, now) {
    this.settleNation(n, now);
    return {
      t: 'nx', id: n.id, stock: n.stock, gold: n.gold, gar: n.garrison, train: n.train,
      cap: this.storageCap(n), maxMem: this.memberCap(n), req: Object.keys(n.req || {}),
      mk: Object.fromEntries(RES_KEYS.map((k) => [k, this.natPrice(n, k)])), ord: n.ord || [], tm: this.trainMult(n, now),
    };
  }
  sendNation(n, now) {
    this.broadcast({ t: 'nat', n: this.pubNation(n) });
    const priv = this.privNation(n, now);
    for (const id of n.members) this.sendTo(id, priv);
  }
  sendParcel(i) {
    const v = this.parcels.get(i);
    this.broadcast({ t: 'pc', i, v: v ? pubParcel(v) : null });
    this.evictGone(i, this.now || Date.now());
  }
  pubMarch(m) {
    return { id: m.id, from: m.from, to: m.to, tp: m.tp, x0: m.x0, y0: m.y0, x1: m.x1, y1: m.y1, dep: m.dep, arr: m.arr, ph: m.ph, size: armySize(m.army) };
  }

  snapshot(p, now) {
    this.giveGifts(p);
    const parcels = [];
    for (const [i, v] of this.parcels) parcels.push([i, pubParcel(v)]);
    const nodes = [];
    for (const [id, v] of this.nodes) nodes.push(v.g ? [id, 0, v.t, 1] : v.pl ? [id, v.a, v.t, 0, v.pl, v.by] : [id, v.a, v.t]);
    const players = [];
    for (const pid of this.online.keys()) players.push(this.pubPlayer(pid));
    const nations = [...this.nations.values()].map((n) => this.pubNation(n));
    const forts = fortDefs().map((f) => ({ ...f, down: this.forts.get(f.id).down }));
    const snap = {
      t: 'welcome', ver: VERSION, now, you: p.id, players, nations, parcels, nodes, forts,
      marches: [...this.marches.values()].map((m) => this.pubMarch(m)),
      armies: [...this.armies.values()].map((a) => this.pubArmy(a)),
      ports: this.meta.ports || {}, me: this.me(p), slow: this.usageLevel() >= 1,
    };
    if (p.nation) snap.nx = this.privNation(this.nations.get(p.nation), now);
    return snap;
  }

  // ---------- 위치 ----------
  posOf(p, conn, now) {
    conn = conn || this.online.get(p.id);
    return conn ? posAt(conn.att.mv, now) : { x: p.x, y: p.y };
  }
  near(p, pt, r, now) {
    const pos = this.posOf(p, null, now);
    return Math.hypot(pos.x - pt.x, pos.y - pt.y) <= r + PLAYER.rangeSlack;
  }

  c_move(p, m, now, conn) {
    if (conn.att.in) return;
    const last = conn.lastMove || 0;
    const minMs = this.usageLevel() >= 1 ? USAGE.moveMinMsSlow : USAGE.moveMinMs;
    if (!m.stop && now - last < minMs) return;
    conn.lastMove = now;
    if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
    if (!this.settleSail(p, conn, now)) return;   // 배를 타는 중엔 못 움직인다
    if (conn.att.tr) { if (!this.lineNow(conn.att.tr)) this.leaveTrain(p, conn, now, true); return; }   // 기차 타는 중
    this.settleGather(p, conn, now);
    let pos = posAt(conn.att.mv, now);
    // 브라우저가 알려 준 현재 위치(px,py)를 검증해서 받아들인다. 한도를 넘으면 서버 위치로 되돌린다.
    if (Number.isFinite(m.px) && Number.isFinite(m.py)) {
      const vmax = p.mount ? PLAYER.speed * RIDE[p.ride].speed : PLAYER.speed;
      const cap = vmax * PLAYER.syncCapSec;
      const dt = Math.min(3000, now - (conn.budT || now)) / 1000;
      conn.bud = Math.min(cap, (conn.bud === undefined ? cap : conn.bud) + vmax * PLAYER.syncRate * dt);
      conn.budT = now;
      const dev = Math.hypot(m.px - pos.x, m.py - pos.y);
      const ok = dev <= conn.bud + 0.5;
      const near = ok && !walkable(m.px, m.py, !!p.boat) ? clipMove(pos.x, pos.y, m.px, m.py, !!p.boat) : null;   // 모서리를 살짝 스친 경우
      if (ok && !near) { conn.bud -= dev; pos = { x: m.px, y: m.py }; }
      else if (near && Math.hypot(near.x - m.px, near.y - m.py) <= 0.4) { conn.bud -= dev; pos = near; }
      else conn.send({ t: 'fix', mv: { fx: +pos.x.toFixed(2), fy: +pos.y.toFixed(2), tx: +pos.x.toFixed(2), ty: +pos.y.toFixed(2), t0: now, sp: this.moveSpeed(p, pos.x, pos.y) } });
    }
    // 멈춤 명령은 서버가 아는 현재 위치에서 그대로 멈춘다(지연 때문에 뒤로 되돌아가지 않게)
    const to = m.stop ? { x: pos.x, y: pos.y } : clipMove(pos.x, pos.y, m.x, m.y, !!p.boat);
    conn.att.mv = { fx: +pos.x.toFixed(2), fy: +pos.y.toFixed(2), tx: +to.x.toFixed(2), ty: +to.y.toFixed(2), t0: now, sp: this.moveSpeed(p, pos.x, pos.y) };
    this.rideDrain(p, conn, pos, now);
    conn.saveAtt();
    this.broadcast({ t: 'mv', id: p.id, mv: conn.att.mv });
  }

  // 나라 땅 순간이동: 내가 속한 나라의 땅이면 어디서든 지도를 눌러 이동
  c_tp(p, m, now, conn) {
    if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
    const wait = (conn.tpAt || 0) + PLAYER.tpCooldownSec * 1000 - now;
    const town = Math.hypot(m.x - CENTER.x, m.y - CENTER.y) <= TOWN_R;
    let best = null;
    if (town) {
      // 중앙 마을은 누구나 순간이동 가능
      const d = Math.hypot(m.x - CENTER.x, m.y - CENTER.y), k = d > TOWN_R - 1 ? (TOWN_R - 1) / d : 1;
      best = { x: CENTER.x + (m.x - CENTER.x) * k, y: CENTER.y + (m.y - CENTER.y) * k };
      best = freeNear(best.x, best.y);
    }
    if (!town && !p.nation) return '나라에 속해야 나라 땅으로 순간이동할 수 있어요. (중앙 마을은 누구나 가능)';
    if (wait > 0) return `순간이동은 ${Math.ceil(wait / 1000)}초 뒤에 다시 쓸 수 있어요.`;
    if (!town) {
      const i = parcelIndex(m.x, m.y);
      const v = this.parcels.get(i);
      if (!v || v.o !== 'n:' + p.nation) return '내 나라 땅이나 중앙 마을만 순간이동할 수 있어요.';
      // 요청한 곳이 건물·물이면 그 필지 안에서 가장 가까운 걸을 수 있는 곳으로
      const o = parcelOrigin(i), P = WORLD.parcel;
      let bd = 1e9;
      for (let yy = 0.5; yy < P; yy += 1) for (let xx = 0.5; xx < P; xx += 1) {
        const x = o.x + xx, y = o.y + yy;
        if (!walkable(x, y)) continue;
        const d = Math.hypot(x - m.x, y - m.y);
        if (d < bd) { bd = d; best = { x, y }; }
      }
      if (!best) return '그 땅에는 설 곳이 없어요.';
    }
    this.settleGather(p, conn, now);
    conn.tpAt = now;
    const rode = conn.att.tr;
    conn.att.sail = null; conn.att.tr = null; conn.att.rp = [best.x, best.y];
    conn.att.mv = { fx: best.x, fy: best.y, tx: best.x, ty: best.y, t0: now, sp: PLAYER.speed };
    conn.saveAtt();
    conn.send({ t: 'fix', tp: 1, mv: conn.att.mv });
    this.broadcast({ t: 'mv', id: p.id, mv: conn.att.mv, tp: 1 }, p.id);
    if (rode) this.broadcast({ t: 'pl', p: this.pubPlayer(p.id) });
  }

  // ---------- 채집 ----------
  nodeState(id, now) {
    const nd = nodeById(id);
    const def = NODES[nd.kind];
    const st = this.nodes.get(id);
    if (!st) return { a: def.max, nd, def };
    if (st.g) return { a: 0, nd, def };
    const a = Math.min(def.max, st.a + def.regen * (now - st.t) / 1000);
    return { a, nd, def };
  }

  c_gather(p, m, now, conn) {
    if (conn.att.tr) return '기차에서 내린 뒤에 할 수 있어요.';
    if (conn.att.in) return '건물 안에서는 채집할 수 없어요.';
    const id = m.node;
    const nd = nodeById(id);
    if (!nd || this.nodeGone(id)) return '채집할 수 없는 곳이에요.';
    if (!this.canGatherNode(p, nd)) return '남의 땅이라 캘 수 없어요. 땅을 사면 내 것!';
    const pos = posAt(conn.att.mv, now);
    if (Math.hypot(pos.x - nd.x, pos.y - nd.y) > PLAYER.gatherRange + 0.3 + PLAYER.rangeSlack) return '더 가까이 가야 해요.';
    this.settleGather(p, conn, now);
    if (bagCount(p.bag) >= this.capOf(p, now)) return '가방이 가득 찼어요.';
    if (this.nodeState(id, now).a < 1) return '다 캐서 다시 자라는 중이에요.';
    conn.att.mv = { fx: pos.x, fy: pos.y, tx: pos.x, ty: pos.y, t0: now, sp: PLAYER.speed };
    const ev = [];
    for (let sec = 1; sec <= BONUS.horizonSec && ev.length < BONUS.maxPerSession; sec++) {
      const r = Math.random();
      const kind = r < BONUS.perSec.chest ? 'chest' : r < BONUS.perSec.chest + BONUS.perSec.nugget ? 'nugget' : null;
      if (!kind) continue;
      const b = BONUS[kind];
      const gold = b.gold[0] + Math.floor(Math.random() * (b.gold[1] - b.gold[0] + 1));
      const e = { at: sec * 1000 - Math.floor(Math.random() * 600), kind, gold };
      if (kind === 'chest') { const rk = ['wood', 'stone', 'coal', 'ore', 'plank', 'iron'][Math.floor(Math.random() * 6)]; e.res = rk; e.n = b.res; }
      ev.push(e);
    }
    conn.att.g = { node: id, t0: now, ev };
    conn.saveAtt();
    this.broadcast({ t: 'g', id: p.id, node: id, mv: conn.att.mv }, p.id);
    conn.send({ t: 'g', id: p.id, node: id, mv: conn.att.mv, ev });
  }

  c_stop(p, m, now, conn) {
    if (this.settleGather(p, conn, now)) this.broadcast({ t: 'g', id: p.id, node: null });
  }

  settleGather(p, conn, now) {
    if (!conn || !conn.att.g) return false;
    const g = conn.att.g;
    conn.att.g = null;
    conn.saveAtt();
    const { a, nd, def } = this.nodeState(g.node, now);
    const secs = (now - g.t0) / 1000;
    const space = this.capOf(p, now) - bagCount(p.bag);
    const rest = p.rest || 0;
    const got = Math.max(0, Math.min(Math.floor(gatherAmount(def.rate, secs, rest)), Math.floor(a), space));
    // 깜짝 보상: 실제로 캐고 있던 시간 안에 터진 것만
    const workSec = Math.min(secs, gatherSecs(def.rate, Math.max(0, Math.min(Math.floor(a), space)), rest));
    if (rest > 0 && workSec > 0) { p.rest = Math.max(0, +(rest - workSec).toFixed(1)); if (!p.rest) delete p.rest; this.mark('p:' + p.id); }
    const activeMs = Math.min(now - g.t0, workSec * 1000 + 500);
    const bonus = (g.ev || []).filter((e) => e.at <= activeMs);
    for (const e of bonus) {
      p.gold += e.gold;
      if (e.res) p.bag[e.res] = (p.bag[e.res] || 0) + e.n;
    }
    if (bonus.length) this.mark('p:' + p.id);
    if (got > 0) {
      p.bag[def.res] = (p.bag[def.res] || 0) + got;
      this.nodes.set(nd.id, { ...(this.nodes.get(nd.id) || {}), a: +(a - got).toFixed(2), t: now });   // 심은 나무 표시(pl·by)는 그대로
      this.mark('nd:' + nd.id);
      this.mark('p:' + p.id);
      this.broadcast({ t: 'nd', id: nd.id, a: a - got, at: now });
      p.fame += 0; // 채집 명성 없음(기부로만)
    }
    if (got > 0) { this.addXp(p, got); this.quest(p, 'gather_' + def.res, got); }
    conn.send(this.me(p));
    if (got > 0 || bonus.length) conn.send({ t: 'got', res: def.res, n: got, bonus: bonus.length });
    // 다 자란 노드는 저장에서 정리 (다음 기회에)
    return true;
  }

  // ---------- 시장 ----------
  atMarket(p, now) { return this.near(p, CENTER, TOWN_R + PLAYER.interactRange, now); }

  c_sell(p, m, now) {
    if (!this.atMarket(p, now)) return '중앙 마을 시장에서만 팔 수 있어요.';
    const res = m.res;
    if (!RES[res]) return;
    const n = clampInt(m.n, 1, p.bag[res] || 0);
    if (!p.bag[res]) return '팔 물건이 없어요.';
    p.bag[res] -= n;
    if (!p.bag[res]) delete p.bag[res];
    p.gold += n * RES[res].sell;
    this.mark('p:' + p.id);
    this.quest(p, 'sell', 1);
    this.sendTo(p.id, this.me(p));
  }

  c_buy(p, m, now) {
    if (!this.atMarket(p, now)) return '중앙 마을 시장에서만 살 수 있어요.';
    const res = m.res;
    if (!RES[res]) return;
    const room = this.capOf(p, now) - bagCount(p.bag);
    const n = clampInt(m.n, 1, Math.min(room, Math.floor(p.gold / RES[res].buy)));
    if (n < 1 || room < 1 || p.gold < RES[res].buy) return '돈이나 가방 공간이 부족해요.';
    p.gold -= n * RES[res].buy;
    p.bag[res] = (p.bag[res] || 0) + n;
    this.mark('p:' + p.id);
    this.sendTo(p.id, this.me(p));
  }

  // ---------- 건물 내부 ----------
  // 들어갈 수 있는 사람: 집은 주인·입주자(나라 빈 집은 그 나라 사람, 사는 사람이 있으면 입주자·황제).
  // 집이 아닌 건물(가게·공장·궁전…)은 누구나 구경·장사하러 들어갈 수 있다. 일·꾸미기 권한은 따로.
  canEnter(p, pc, b, now) {
    const def = BUILDINGS[b.k];
    if (b.k === 'wall' || !def) return false;
    if (b.done > now) return false;
    if (b.k !== 'house') return true;
    if (b.own) return b.own === p.id || this.isResident(b, p.id);
    const n = p.nation && this.nations.get(p.nation);
    if (!n || pc.o !== 'n:' + n.id) return false;
    if (b.rs && b.rs.length) return this.isResident(b, p.id) || n.emperor === p.id;
    return true;
  }
  // 가구를 놓을 수 있는 사람
  canFurnish(p, pc, b, now) {
    if (b.own) return b.own === p.id || this.isResident(b, p.id);
    const n = p.nation && this.nations.get(p.nation);
    if (!n || pc.o !== 'n:' + n.id) return false;
    if (b.k === 'house' && b.rs && b.rs.length) return this.isResident(b, p.id);
    return this.can(p, n, 'work');
  }
  insideKey(a) { return a ? a.i + ':' + a.s : null; }
  whoInside(i, s) {
    const out = [];
    for (const [pid, c] of this.online) {
      if (c.att.in && c.att.in.i === i && c.att.in.s === s) { const q = this.players.get(pid); out.push({ id: pid, name: q.name, clerk: !!c.att.clerk, ip: c.att.ip || null }); }
    }
    return out;
  }
  tellInside(i, s) {
    const who = this.whoInside(i, s);
    for (const w of who) this.sendTo(w.id, { t: 'iwho', who });
  }

  c_enter(p, m, now, conn) {
    if (conn.att.tr) return '기차에서 내린 뒤에 할 수 있어요.';
    const pc = this.parcels.get(m.i), b = pc && pc.b[m.s];
    if (!b) return;
    if (!this.canEnter(p, pc, b, now)) return '들어갈 수 없는 건물이에요.';
    const nearAt = isWalkin(b) ? walkinGeo(m.i, m.s, b).door : slotCenter(m.i, m.s);
    if (!this.near(p, nearAt, isWalkin(b) ? 3 : WORLD.buildHalf + 3, now)) return '건물 앞으로 가까이 가야 해요.';
    this.settleGather(p, conn, now);
    this.dismount(p, now);
    this.goInside(p, conn, m.i, m.s, now, null);
  }

  // 실제 입장 처리 (문 앞 거리 검사 없음: 접속할 때 침대에서 시작하는 경우에도 쓴다)
  goInside(p, conn, i, s, now, spawn) {
    const pc = this.parcels.get(i), b = pc.b[s];
    const pos = posAt(conn.att.mv, now);
    conn.att.mv = { fx: pos.x, fy: pos.y, tx: pos.x, ty: pos.y, t0: now, sp: PLAYER.speed };
    conn.att.g = null;
    conn.att.in = { i, s };
    conn.att.clerk = false; conn.att.ip = null;
    conn.saveAtt();
    this.broadcast({ t: 'pl', p: this.pubPlayer(p.id) }, p.id);
    conn.send({ ...this.interiorMsg(p, pc, b, i, s, now), spawn });
    this.tellInside(i, s);
  }
  interiorMsg(p, pc, b, i, s, now) {
    const home = p.home && p.home.i === i && p.home.s === s ? p.home : null;
    return { t: 'in', i, s, k: b.k, lv: b.lv, f: furnitureOf(b), x: b.x || {}, edit: this.canFurnish(p, pc, b, now), who: this.whoInside(i, s), home, own: !!b.own, owner: b.k === 'house' && this.houseCtl(pc, b) === p.id, rs: b.rs || [], rq: b.rq || [], rl: b.rl || null };
  }
  // 안에 있는 사람들에게 실내 변경 알림
  sendInterior(i, s) {
    const pc = this.parcels.get(i), b = pc && pc.b[s];
    if (!b) return;
    for (const w of this.whoInside(i, s)) this.sendTo(w.id, { t: 'ifurn', i, s, f: furnitureOf(b), x: b.x || {}, rs: b.rs || [], rq: b.rq || [], rl: b.rl || null });
  }

  leaveBuilding(p, conn) {
    const at = conn.att.in;
    if (!at) return;
    conn.att.in = null; conn.att.clerk = false; conn.att.ip = null;
    conn.saveAtt();
    this.tellInside(at.i, at.s);
  }
  c_exit(p, m, now, conn) {
    if (!conn.att.in) return;
    const at = conn.att.in;
    this.leaveBuilding(p, conn);
    // 문 밖에 선다
    const hb = this.parcels.get(at.i) && this.parcels.get(at.i).b[at.s];
    const c = slotCenter(at.i, at.s);
    const out = isWalkin(hb) ? (({ door }) => ({ x: door.x, y: door.y + 0.45 }))(walkinGeo(at.i, at.s, hb)) : { x: c.x, y: c.y + WORLD.buildHalf + 0.7 };
    const pos = walkable(out.x, out.y) ? out : posAt(conn.att.mv, now);
    conn.att.mv = { fx: pos.x, fy: pos.y, tx: pos.x, ty: pos.y, t0: now, sp: PLAYER.speed };
    conn.saveAtt();
    p.lastIn = null;
    this.broadcast({ t: 'pl', p: this.pubPlayer(p.id) }, p.id);
    conn.send({ t: 'out', mv: conn.att.mv });
  }

  insideBuilding(conn) {
    const at = conn.att.in;
    if (!at) return null;
    const pc = this.parcels.get(at.i), b = pc && pc.b[at.s];
    return b ? { pc, b, i: at.i, s: at.s } : null;
  }

  // 가구 배치 저장: 한 번에 전체 배치를 받아 검증한다 (쓰기 한도 절약)
  c_furnish(p, m, now, conn) {
    const at = this.insideBuilding(conn);
    if (!at) return;
    if (!this.canFurnish(p, at.pc, at.b, now)) return '이 건물은 꾸밀 권한이 없어요.';
    const chk = checkLayout(at.b.k, m.items, at.b.x);
    if (chk.err) return chk.err;
    const clean = chk.items;
    // 값 계산: 늘어난 가구는 내가 사고, 줄어든 가구는 절반을 돌려받는다 (기본 가구는 환급 없음)
    const cnt = (arr) => { const c = {}; for (const a of arr) c[a[0]] = (c[a[0]] || 0) + 1; return c; };
    const starter = !at.b.f;
    const oldC = cnt(furnitureOf(at.b)), newC = cnt(clean);
    let cost = 0, refund = 0;
    for (const k of new Set([...Object.keys(oldC), ...Object.keys(newC)])) {
      const dlt = (newC[k] || 0) - (oldC[k] || 0);
      if (dlt > 0) cost += dlt * FURNITURE[k].price;
      else if (dlt < 0 && !starter) refund += Math.floor(-dlt * FURNITURE[k].price * INTERIOR.refund);
    }
    if (p.gold + refund < cost) return `골드가 부족해요 (가구 값 ${cost}골드).`;
    p.gold += refund - cost;
    at.b.f = clean;
    this.mark('p:' + p.id); this.mark('pc:' + at.i);
    this.sendTo(p.id, this.me(p));
    this.sendInterior(at.i, at.s);
    this.toast(p.id, cost || refund ? `꾸미기를 저장했어요 (${cost ? '-' + cost : ''}${refund ? ' +' + refund : ''}골드).` : '꾸미기를 저장했어요.');
  }

  // 증축: 건물 레벨만큼 2층 올리기 또는 방 넓히기
  c_expand(p, m, now, conn) {
    const at = this.insideBuilding(conn);
    if (!at) return;
    const b = at.b;
    if (!roomDims(b.k, b.x)) return;
    if (b.k === 'capital') return '궁전은 업그레이드하면 층과 크기가 커져요.';
    if (!this.canFurnish(p, at.pc, b, now)) return '이 건물은 증축할 권한이 없어요.';
    const x = { ...(b.x || {}) };
    const used = ((x.fl || 1) - 1) + (x.ext || 0) + (x.grow || 0);
    if (used >= INTERIOR.slotsFor(b.lv)) return b.lv >= BUILDINGS[b.k].maxLevel ? '더 증축할 수 없어요.' : '건물을 업그레이드하면 한 번 더 증축할 수 있어요.';
    let items = furnitureOf(b).slice(), back = 0, newSlots = null, shift = null;
    if (m.kind === 'floor') {
      if ((x.fl || 1) >= INTERIOR.maxFloors) return '더 높이 올릴 수 없어요.';
      x.fl = (x.fl || 1) + 1;
    } else if (m.kind === 'room' && isWalkin(b)) {
      // 걸어 들어가는 건물: 옆 빈 칸까지 땅 크기를 넓힌다 (밖 모양도 같이 커짐)
      const to = String(m.to || '');
      if (!growOptions(at.pc, at.s, x.sz).includes(to)) return '옆 칸이 비어 있어야 넓힐 수 있어요.';
      const g0 = walkinGeo(at.i, at.s, b);
      x.sz = to; x.grow = (x.grow || 0) + 1;
      const g1 = walkinGeo(at.i, at.s, { ...b, x });
      shift = { dx: (g0.cx - g1.cx) / WALKIN.scale, dz: (g0.cy - g1.cy) / WALKIN.scale };
      items = items.map((it) => [it[0], +(it[1] + shift.dx).toFixed(2), +(it[2] + shift.dz).toFixed(2), it[3], it[4] || 0, it[5] || 0]);
      newSlots = regionSlots(to, at.s);
    } else if (m.kind === 'room') x.ext = (x.ext || 0) + 1;
    else return;
    // 새 계단 자리에 걸리는 가구는 치우고 값을 모두 돌려준다
    for (let guard = 0; guard < 100; guard++) {
      const chk = checkLayout(b.k, items, x);
      if (!chk.err) { items = chk.items; break; }
      if (chk.bad < 0) break;
      back += FURNITURE[items[chk.bad][0]].price;
      items.splice(chk.bad, 1);
    }
    // 집에 새 층이 생기면 그 층에 침대 하나
    if (m.kind === 'floor' && b.k === 'house') {
      const fl = x.fl - 1, R = roomDims(b.k, x);
      for (const [bx, bz] of [[-R.W / 2 + 0.7, -R.D / 2 + 1.2], [0, -R.D / 2 + 1.2], [-R.W / 2 + 0.7, 0]]) {
        const tryItems = [...items, ['bed', bx, bz, 0, fl, 0]];
        if (!checkLayout(b.k, tryItems, x).err) { items = tryItems; break; }
      }
    }
    b.x = x; b.f = items;
    if (newSlots) {
      for (const q of newSlots) if (q !== at.s && !at.pc.b[q]) at.pc.b[q] = { k: 'part', ref: at.s, lv: 1, done: 0 };
      // 이 집 침대에서 시작하던 사람들의 침대 좌표도 옮긴다
      for (const q of this.players.values()) if (q.home && q.home.i === at.i && q.home.s === at.s) { q.home = { ...q.home, x: +(q.home.x + shift.dx).toFixed(2), z: +(q.home.z + shift.dz).toFixed(2) }; this.mark('p:' + q.id); }
      this.sendParcel(at.i);
      // 안에 있는 사람들은 새 방 기준으로 다시 들어온 것처럼
      for (const w of this.whoInside(at.i, at.s)) { const c = this.online.get(w.id), q = this.players.get(w.id); if (c && q) c.send({ ...this.interiorMsg(q, at.pc, b, at.i, at.s, now), shift }); }
    }
    if (back) { p.gold += back; this.mark('p:' + p.id); this.sendTo(p.id, this.me(p)); }
    this.mark('pc:' + at.i);
    this.sendInterior(at.i, at.s);
    this.toast(p.id, (m.kind === 'floor' ? `${x.fl}층을 올렸어요!` : '방을 넓혔어요!') + (back ? ` (계단 자리 가구 값 +${back}골드)` : ''));
  }

  // 벽 색·바닥 마감 바꾸기 (무료)
  c_style(p, m, now, conn) {
    const at = this.insideBuilding(conn);
    if (!at) return;
    if (!this.canFurnish(p, at.pc, at.b, now)) return '이 건물은 꾸밀 권한이 없어요.';
    const wc = clampInt(m.wc, 0, INTERIOR.wallColors.length - 1), fc = clampInt(m.fc, 0, INTERIOR.floorKinds.length - 1);
    at.b.x = { ...(at.b.x || {}), wc, fc };
    this.mark('pc:' + at.i);
    this.sendInterior(at.i, at.s);
  }

  // 침대에서 리스폰 설정 / 취소
  c_sethome(p, m, now, conn) {
    const at = this.insideBuilding(conn);
    if (!at || at.b.k !== 'house') return '집 안의 침대에서만 정할 수 있어요.';
    if (!this.canEnter(p, at.pc, at.b, now)) return;
    const it = furnitureOf(at.b)[m.n];
    if (!it || it[0] !== 'bed') return '침대가 아니에요.';
    p.home = { i: at.i, s: at.s, x: it[1], z: it[2], fl: it[4] || 0 };
    this.mark('p:' + p.id);
    conn.send({ t: 'home', home: p.home });
    this.toast(p.id, '이 침대에서 게임을 시작해요.');
  }
  c_unhome(p, m, now, conn) {
    if (!p.home) return;
    p.home = null;
    this.mark('p:' + p.id);
    conn.send({ t: 'home', home: null });
    this.toast(p.id, '리스폰 위치를 풀었어요.');
  }
  // 리스폰 침대가 아직 쓸 수 있는지
  homeBed(p, now) {
    const h = p.home;
    if (!h) return null;
    const pc = this.parcels.get(h.i), b = pc && pc.b[h.s];
    if (!b || b.k !== 'house' || !this.canEnter(p, pc, b, now)) return null;
    const bed = furnitureOf(b).find((it) => it[0] === 'bed' && (it[4] || 0) === h.fl && Math.hypot(it[1] - h.x, it[2] - h.z) < 0.3);
    return bed ? h : null;
  }
  // 게임을 시작할 때 서는 곳: 침대 → 나라 궁전 앞 → 중앙 마을 시장
  spawnFor(p, now) {
    const home = this.homeBed(p, now);
    if (home) {
      const hb = this.parcels.get(home.i).b[home.s];
      if (isWalkin(hb)) { const g = walkinGeo(home.i, home.s, hb); return { x: g.door.x, y: g.door.y + 0.45, home }; }
      const c = slotCenter(home.i, home.s);
      return { x: c.x, y: c.y + WORLD.buildHalf + 0.7, home };
    }
    const n = p.nation && this.nations.get(p.nation);
    const pc = n && this.parcels.get(n.capital);
    const cs = pc ? pc.b.findIndex((b) => b && b.k === 'capital') : -1;
    if (cs >= 0 && isWalkin(pc.b[cs])) {
      const g = walkinGeo(n.capital, cs, pc.b[cs]);
      for (let k = 0; k < 8; k++) { const q = { x: g.door.x + (Math.random() - 0.5) * 2.5, y: g.door.y + 0.6 + Math.random() * 1.2 }; if (walkable(q.x, q.y)) return q; }
    }
    if (cs >= 0) {
      const c = slotCenter(n.capital, cs);
      for (let k = 0; k < 8; k++) {
        const a = Math.random() * Math.PI * 2, r = WORLD.buildHalf + 1 + Math.random() * 1.2;
        const q = { x: c.x + Math.cos(a) * r, y: c.y + Math.abs(Math.sin(a)) * r };
        if (walkable(q.x, q.y)) return q;
      }
    }
    return spawnPoint(Math.floor(Math.random() * 1000));
  }

  // 작업대에서 직접 작업: 국고 재료로 생산 한 주기를 바로 끝낸다
  c_work(p, m, now, conn) {
    const at = this.insideBuilding(conn);
    if (!at) return;
    const def = BUILDINGS[at.b.k];
    if (!def.recipe) return;
    const n = p.nation && this.nations.get(p.nation);
    if (!n || at.pc.o !== 'n:' + n.id) return '나라 건물에서만 일할 수 있어요.';
    const wait = (conn.workAt || 0) + WORK.cooldownSec * 1000 - now;
    if (wait > 0) return `손이 아직 쉬는 중이에요 (${Math.ceil(wait / 1000)}초).`;
    const day = Math.floor(now / 86400000);
    if (!p.wk || p.wk.d !== day) p.wk = { d: day, n: 0 };
    if (p.wk.n >= WORK.dailyMax) return '오늘은 충분히 일했어요. 내일 다시 오세요.';
    this.settleNation(n, now);
    const cap = this.storageCap(n);
    for (const [k, v] of Object.entries(def.recipe.in)) if ((n.stock[k] || 0) < v) return `국고에 ${RES[k].name}이(가) 부족해요 (${v}개).`;
    for (const [k, v] of Object.entries(def.recipe.out)) if ((n.stock[k] || 0) + v > cap) return '국고가 가득 찼어요.';
    for (const [k, v] of Object.entries(def.recipe.in)) n.stock[k] -= v;
    for (const [k, v] of Object.entries(def.recipe.out)) n.stock[k] = (n.stock[k] || 0) + v;
    conn.workAt = now;
    p.wk.n++;
    p.fame = Math.round((p.fame + WORK.fame) * 100) / 100;
    this.addXp(p, WORK.xp);
    this.mark('p:' + p.id); this.mark('n:' + n.id);
    this.sendNation(n, now);
    this.sendTo(p.id, this.me(p));
    conn.send({ t: 'worked', out: def.recipe.out });
  }

  // 상점·주점: 점원 자리에 서기 / 손님 주문
  c_clerk(p, m, now, conn) {
    const at = this.insideBuilding(conn);
    if (!at || !SERVICE[at.b.k]) return;
    const n = p.nation && this.nations.get(p.nation);
    if (at.b.own !== p.id && (!n || at.pc.o !== 'n:' + n.id)) return '가게 주인이나 이 나라 사람만 점원이 될 수 있어요.';
    if (m.on) {
      for (const w of this.whoInside(at.i, at.s)) if (w.clerk && w.id !== p.id) return '이미 점원이 있어요.';
      conn.att.clerk = true;
    } else conn.att.clerk = false;
    conn.saveAtt();
    this.tellInside(at.i, at.s);
  }

  c_order(p, m, now, conn) {
    const at = this.insideBuilding(conn);
    const svc = at && SERVICE[at.b.k];
    if (!svc) return;
    const item = svc.items[m.item];
    if (!item) return;
    const clerkId = this.whoInside(at.i, at.s).find((w) => w.clerk);
    if (!clerkId || clerkId.id === p.id) return '점원이 없거나, 내가 점원이에요.';
    const log = (conn.orders = (conn.orders || []).filter((t) => now - t < 60000));
    if (log.length >= SERVICE.perMinMax) return '잠시 쉬었다가 주문해 주세요.';
    if (p.gold < item.price) return '골드가 부족해요.';
    const clerk = this.players.get(clerkId.id);
    const n = this.nations.get(at.pc.o.slice(2));
    const tip = Math.floor(item.price * SERVICE.clerkShare);
    p.gold -= item.price;
    clerk.gold += tip;
    const owner = at.b.own && this.players.get(at.b.own);
    if (owner && owner.id !== clerk.id) { owner.gold += item.price - tip; this.mark('p:' + owner.id); this.sendTo(owner.id, this.me(owner)); }
    else if (owner) clerk.gold += item.price - tip;
    else if (n) { n.gold += item.price - tip; this.mark('n:' + n.id); }
    log.push(now);
    this.addXp(p, item.xp);
    this.mark('p:' + p.id); this.mark('p:' + clerk.id);
    this.sendTo(p.id, this.me(p)); this.sendTo(clerk.id, this.me(clerk));
    this.toast(p.id, `${item.name}을(를) 주문했어요 (-${item.price}골드).`);
    this.toast(clerk.id, `${p.name}님이 ${item.name}을(를) 주문했어요 (+${tip}골드).`);
    this.sendTo(p.id, { t: 'ordered', item: m.item });
  }

  // ---------- 사는 집 (동거인·세입자·황제 내 집) ----------
  // 지금 사는 집 (없으면 null)
  leaseOf(pid) {
    const l = this.leases.get(pid);
    if (!l) return null;
    const pc = this.parcels.get(l.i), b = pc && pc.b[l.s];
    if (b && this.isResident(b, pid)) return b;
    this.leases.delete(pid);
    return null;
  }
  capOf(p) {
    const b = this.leaseOf(p.id);
    return bagCapFor(p.bagLv) + (b ? RENT.bagBonus * b.lv : 0);
  }
  // 황제: 나라 집을 돈 없이 내 집으로 (다른 사람은 임대 신청 → 주인 수락)
  c_rent(p, m, now) {
    const pc = this.parcels.get(m.i), b = pc && pc.b[m.s];
    if (!b || b.k !== 'house') return;
    if (this.houseCtl(pc, b) !== p.id || b.own) return '임대 신청을 해 주세요. 주인이 수락하면 입주해요.';
    if (b.done > now) return '아직 짓는 중이에요.';
    if (this.livesElsewhere(p.id, m.i, m.s)) return '이미 사는 집이 있어요. 먼저 나와야 해요.';
    this.addResident(m.i, m.s, { p: p.id, pn: p.name, k: 'mate' });
    this.toast(p.id, `이 집을 내 집으로 정했어요. 가방이 ${RENT.bagBonus * b.lv}칸 늘어나요.`);
  }
  // 나라를 떠나거나 계정을 지우면 나라 집에서 나간다 (all = 개인 집도)
  endLease(pid, all) {
    const l = this.leases.get(pid);
    if (!l) return;
    const pc = this.parcels.get(l.i), b = pc && pc.b[l.s];
    if (b && (all || !b.own)) this.removeResident(l.i, l.s, pid, null);
  }
  c_unrent(p) {
    const l = this.leases.get(p.id);
    if (!l || !this.leaseOf(p.id)) return;
    this.removeResident(l.i, l.s, p.id, null);
    this.toast(p.id, '집에서 나왔어요.');
  }

  // ---------- 가방 넓히기 ----------
  c_bagup(p, m, now) {
    if (!this.atMarket(p, now)) return '중앙 마을 시장에서 넓힐 수 있어요.';
    const lv = p.bagLv || 0;
    const t = BAG_TIERS[lv];
    if (!t) return '가방이 이미 가장 커요.';
    if (p.gold < t.cost) return `골드가 부족해요 (${t.cost}골드).`;
    p.gold -= t.cost;
    p.bagLv = lv + 1;
    this.mark('p:' + p.id);
    this.sendTo(p.id, this.me(p));
    this.toast(p.id, `가방을 넓혔어요! 이제 ${bagCapFor(p.bagLv)}칸이에요.`);
  }

  // ---------- 🚤 배 사기: 한 번 사면 물 위로 다닐 수 있다 (섬으로 가는 길) ----------
  c_boat(p, m, now) {
    if (p.boat) return '이미 배가 있어요. 물가에서 그대로 물로 걸어 들어가면 배를 타요.';
    if (!this.atMarket(p, now)) return '중앙 마을 시장에서 살 수 있어요.';
    if (p.gold < BOAT.cost) return `골드가 부족해요 (${BOAT.cost}골드).`;
    p.gold -= BOAT.cost;
    p.boat = true;
    this.mark('p:' + p.id);
    this.sendTo(p.id, this.me(p));
    this.toast(p.id, '🚤 배를 샀어요! 물가에서 물로 걸어 들어가면 배를 타고 섬까지 갈 수 있어요.');
  }

  // ---------- 개인 거래: 가까이 있는 두 사람이 서로 물건·골드를 맞바꾼다 (서버가 둘 다 확인하고 한 번에 교환) ----------
  cleanBundle(b) {
    const out = { res: {}, gold: 0 };
    if (!b || typeof b !== 'object') return out;
    for (const k of RES_KEYS) { const n = clampInt(b.res && b.res[k], 0, 100000); if (n > 0) out.res[k] = n; }
    out.gold = clampInt(b.gold, 0, 1000000000);
    return out;
  }
  bundleEmpty(b) { return !b.gold && !Object.keys(b.res).length; }
  bundleCount(b) { return Object.values(b.res).reduce((s, v) => s + v, 0); }
  hasBundle(p, b) {
    if (b.gold > p.gold) return false;
    for (const [k, v] of Object.entries(b.res)) if ((p.bag[k] || 0) < v) return false;
    return true;
  }
  nearPlayers(a, b, now) {
    const pa = this.posOf(a, null, now), pb = this.posOf(b, null, now);
    return Math.hypot(pa.x - pb.x, pa.y - pb.y) <= PLAYER.tradeRange;
  }
  pubTrade(t) {
    const f = this.players.get(t.from);
    return { id: t.id, from: t.from, fn: f ? f.name : '?', give: t.give, want: t.want, exp: t.exp };
  }

  c_tradeoffer(p, m, now) {
    const q = this.players.get(m.to);
    if (!q || q.id === p.id || !this.online.has(q.id)) return '지금 거래할 수 없는 상대예요.';
    if (!this.nearPlayers(p, q, now)) return `상대와 ${PLAYER.tradeRange}칸 안으로 가까이 가야 해요.`;
    const give = this.cleanBundle(m.give), want = this.cleanBundle(m.want);
    if (this.bundleEmpty(give) && this.bundleEmpty(want)) return '거래할 내용을 정해 주세요.';
    if (!this.hasBundle(p, give)) return '내가 줄 물건이나 골드가 부족해요.';
    for (const [id, t] of this.trades) if (t.from === p.id || t.exp < now) this.trades.delete(id);   // 내 이전 제안은 취소
    const t = { id: 't' + this.tradeSeq++, from: p.id, to: q.id, give, want, exp: now + PLAYER.tradeExpireSec * 1000 };
    this.trades.set(t.id, t);
    this.sendTo(q.id, { t: 'trade', o: this.pubTrade(t) });
    this.toast(p.id, `${q.name}님에게 거래를 제안했어요.`);
  }

  c_tradeaccept(p, m, now) {
    const t = this.trades.get(m.id);
    if (!t || t.to !== p.id) return '없어진 제안이에요.';
    const a = this.players.get(t.from);
    const fail = (msg) => { this.trades.delete(t.id); this.sendTo(p.id, { t: 'tradeend', id: t.id }); return msg; };
    if (t.exp < now) return fail('제안이 만료됐어요.');
    if (!a || !this.online.has(a.id)) return fail('제안한 사람이 접속해 있지 않아요.');
    if (!this.nearPlayers(a, p, now)) return `상대와 ${PLAYER.tradeRange}칸 안으로 가까이 가야 해요.`;
    if (!this.hasBundle(a, t.give)) return fail('상대가 줄 물건이나 골드가 부족해졌어요.');
    if (!this.hasBundle(p, t.want)) return '내가 줄 물건이나 골드가 부족해요.';
    const cg = this.bundleCount(t.give), cw = this.bundleCount(t.want);
    if (bagCount(a.bag) - cg + cw > this.capOf(a, now)) return fail('상대의 가방이 가득 차서 교환할 수 없어요.');
    if (bagCount(p.bag) - cw + cg > this.capOf(p, now)) return '내 가방 공간이 부족해요.';
    const move = (from, to, b) => {
      from.gold -= b.gold; to.gold += b.gold;
      for (const [k, v] of Object.entries(b.res)) {
        from.bag[k] -= v; if (!from.bag[k]) delete from.bag[k];
        to.bag[k] = (to.bag[k] || 0) + v;
      }
    };
    move(a, p, t.give); move(p, a, t.want);
    this.trades.delete(t.id);
    this.mark('p:' + a.id); this.mark('p:' + p.id);
    for (const q of [a, p]) { this.sendTo(q.id, this.me(q)); this.sendTo(q.id, { t: 'tradeend', id: t.id }); }
    this.toast(a.id, `${p.name}님과 거래가 끝났어요.`);
    this.toast(p.id, `${a.name}님과 거래가 끝났어요.`);
  }

  c_tradedecline(p, m) {
    const t = this.trades.get(m.id);
    if (!t || (t.to !== p.id && t.from !== p.id)) return;
    this.trades.delete(t.id);
    this.sendTo(p.id, { t: 'tradeend', id: t.id });
    const other = t.to === p.id ? t.from : t.to;
    this.sendTo(other, { t: 'tradeend', id: t.id });
    this.toast(other, t.to === p.id ? `${p.name}님이 거래를 거절했어요.` : `${p.name}님이 제안을 취소했어요.`);
  }

  // ---------- 땅 ----------
  ownedBy(owner) {
    const out = [];
    for (const [i, v] of this.parcels) if (v.o === owner) out.push(i);
    return out;
  }

  c_land(p, m, now) {
    const i = m.i;
    if (!Number.isInteger(i) || i < 0 || i >= PARCELS_PER_ROW * PARCELS_PER_ROW) return;
    const info = parcelInfo(i);
    if (!info.buyable) return '살 수 없는 땅이에요.';
    if (this.parcels.has(i)) return '이미 주인이 있는 땅이에요.';
    if (!this.near(p, parcelCenter(i), WORLD.parcel, now)) return '그 땅 가까이 가야 살 수 있어요.';
    const owner = p.nation ? 'n:' + p.nation : 'p:' + p.id;
    const owned = this.ownedBy(owner);
    const countOwned = owned.filter((j) => !this.parcels.get(j).ann);   // 섬 편입 땅은 한도에 안 셈
    if (p.nation) {
      const n = this.nations.get(p.nation);
      if (!this.can(p, n, 'land')) return this.noPerm('land');
      const max = this.landMax(n);
      if (countOwned.length >= max) return `나라 땅은 최대 ${max}필지예요.`;
      // 섬은 바다 건너라 나라 땅과 안 이어짐: 그 섬에 첫 땅은 어디든 살 수 있고(교두보), 그다음부터는 그 섬 안의 나라 땅 근처만
      const ci = parcelCenter(i), isl = islandAt(ci.x, ci.y);
      const near2 = (j) => Math.abs(j % PARCELS_PER_ROW - i % PARCELS_PER_ROW) + Math.abs(Math.floor(j / PARCELS_PER_ROW) - Math.floor(i / PARCELS_PER_ROW)) <= 2;
      const base = isl ? owned.filter((j) => { const c = parcelCenter(j); return islandAt(c.x, c.y) === isl; }) : owned;
      // ⚓ 섬 나라는 항구를 지으면 바다 건너 육지 항구 근처도 살 수 있다 (거기서부터는 보통처럼 이어 넓힘)
      const pk = portLandOf(i, n.capital);
      if ((base.length ? !base.some(near2) : !isl) && !(pk >= 0 && this.portLevel(pk))) {
        return pk >= 0 ? '섬 항구를 먼저 지으면 이 땅(육지 항구 근처)을 살 수 있어요.' : '나라 땅 근처(2칸 이내)만 넓힐 수 있어요.';
      }
    } else if (countOwned.length >= LAND.maxPerPlayer) return `개인은 최대 ${LAND.maxPerPlayer}필지까지예요.`;
    if (p.gold < info.price) return `돈이 부족해요 (${info.price}골드).`;
    p.gold -= info.price;
    this.parcels.set(i, { o: owner, b: [null, null, null, null], ...(!p.nation && p.noRide ? { nr: 1 } : {}) });
    this.mark('pc:' + i); this.mark('p:' + p.id);
    this.sendParcel(i);
    this.checkIslandAnnex(owner, i);   // 섬의 2/3를 사면 나머지 땅도 이 나라 것
    this.addXp(p, 15);
    this.quest(p, 'land', 1);
    this.sendTo(p.id, this.me(p));
  }

  // ---------- 땅 팔기: 바로 팔기 / 경매 ----------
  // 내가 팔 수 있는 땅인지 (개인 땅, 또는 황제의 나라 땅). 궁전이 있는 땅은 팔 수 없다.
  sellable(p, i) {
    const pc = this.parcels.get(i);
    if (!pc) return { err: '주인 없는 땅이에요.' };
    if (pc.au) return { err: '이미 경매 중인 땅이에요.' };
    if (pc.ann) return { err: '섬 편입 땅은 팔 수 없어요.' };
    if (pc.fill) return { err: '메운 땅은 팔 수 없어요.' };
    const n = p.nation && this.nations.get(p.nation);
    let kind = null;
    if (pc.o === 'p:' + p.id) kind = 'p';
    else if (n && pc.o === 'n:' + n.id && this.can(p, n, 'estate')) kind = 'n';
    if (!kind) return { err: '내 땅(또는 황제의 나라 땅)만 팔 수 있어요.' };
    if (pc.b.some((b) => b && (b.k === 'capital' || b.k === 'wing'))) return { err: '궁전이 있는 땅은 팔 수 없어요.' };
    return { pc, kind, n };
  }

  c_sellland(p, m, now) {
    const i = m.i;
    if (!Number.isInteger(i)) return;
    const r = this.sellable(p, i);
    if (r.err) return r.err;
    const hasB = r.pc.b.some((b) => b);
    if (hasB && !m.confirm) return '건물이 함께 사라져요. 한 번 더 확인해 주세요.';
    const gold = Math.floor(parcelInfo(i).price * LAND.quickSellRate);
    if (r.kind === 'n') { r.n.gold += gold; this.mark('n:' + r.n.id); this.sendNation(r.n, now); }
    else { p.gold += gold; this.mark('p:' + p.id); }
    this.parcels.delete(i);
    this.mark('pc:' + i);
    this.sendParcel(i);
    this.sendTo(p.id, this.me(p));
    this.toast(p.id, `땅을 바로 팔아 ${gold}골드를 받았어요.`);
  }

  c_auction(p, m, now) {
    const i = m.i, A = LAND.auction;
    if (!Number.isInteger(i)) return;
    const r = this.sellable(p, i);
    if (r.err) return r.err;
    let mine = 0;
    for (const j of this.auctions) { const q = this.parcels.get(j); if (q && q.au && q.au.s === p.id) mine++; }
    if (mine >= A.maxPerSeller) return `동시에 ${A.maxPerSeller}개까지 경매에 올릴 수 있어요.`;
    const start = clampInt(m.start, A.minStart, 1000000);
    const mins = A.durationsMin.includes(m.min) ? m.min : A.durationsMin[1];
    r.pc.au = { s: p.id, sn: p.name, sk: r.kind, st: start, bid: 0, by: null, bn: null, end: now + mins * 60000 };
    this.auctions.add(i);
    this.mark('pc:' + i);
    this.sendParcel(i);
    this.toast(p.id, `경매에 올렸어요. 시작가 ${start}골드, ${mins >= 60 ? mins / 60 + '시간' : mins + '분'}.`);
  }

  c_cancelauc(p, m) {
    const pc = this.parcels.get(m.i);
    if (!pc || !pc.au || pc.au.s !== p.id) return;
    if (pc.au.by) return '입찰자가 있어서 취소할 수 없어요.';
    delete pc.au;
    this.auctions.delete(m.i);
    this.mark('pc:' + m.i);
    this.sendParcel(m.i);
  }

  c_bid(p, m, now) {
    const i = m.i, A = LAND.auction;
    const pc = this.parcels.get(i);
    if (!pc || !pc.au) return '경매 중인 땅이 아니에요.';
    const au = pc.au;
    if (now >= au.end) return '경매가 끝났어요.';
    if (au.s === p.id) return '내가 올린 경매에는 입찰할 수 없어요.';
    const amt = clampInt(m.amt, 0, 1000000000);
    const need = au.by ? au.bid + Math.max(A.stepMin, Math.ceil(au.bid * A.stepRate)) : au.st;
    if (amt < need) return `최소 ${need}골드부터 입찰할 수 있어요.`;
    const extra = au.by === p.id ? amt - au.bid : amt;
    if (p.gold < extra) return '골드가 부족해요.';
    if (au.nat) {
      if (p.nation !== au.nat) return '그 나라 사람만 입찰할 수 있어요.';
      if (au.by !== p.id && this.heldBy(p.id).length >= LAND.held.maxPerMember) return `나라 안 개인 땅은 최대 ${LAND.held.maxPerMember}필지예요.`;
    } else {
      let own = this.ownedBy('p:' + p.id).length;
      for (const j of this.auctions) { const q = this.parcels.get(j); if (q && q.au && q.au.by === p.id && j !== i) own++; }
      if (au.by !== p.id && own >= LAND.maxPerPlayer) return `개인 땅은 최대 ${LAND.maxPerPlayer}필지까지예요.`;
    }
    if (au.by && au.by !== p.id) {
      const prev = this.players.get(au.by);
      if (prev) { prev.gold += au.bid; this.mark('p:' + prev.id); this.sendTo(prev.id, this.me(prev)); this.toast(prev.id, `땅 경매에서 더 높은 입찰이 들어왔어요. ${au.bid}골드를 돌려받았어요.`); }
    }
    p.gold -= extra;
    au.by = p.id; au.bn = p.name; au.bid = amt;
    if (au.end - now < A.snipeSec * 1000) au.end = now + A.snipeSec * 1000;
    this.mark('p:' + p.id); this.mark('pc:' + i);
    this.sendParcel(i);
    this.sendTo(p.id, this.me(p));
    this.toast(p.id, `${amt}골드로 입찰했어요.`);
  }

  // 경매를 중단하고 입찰금을 돌려준다 (소유자가 바뀌거나 사라진 경우)
  abortAuction(i) {
    const pc = this.parcels.get(i);
    if (!pc || !pc.au) return;
    const au = pc.au;
    if (au.by) {
      const b = this.players.get(au.by);
      if (b) { b.gold += au.bid; this.mark('p:' + b.id); this.sendTo(b.id, this.me(b)); this.toast(b.id, `경매가 취소되어 ${au.bid}골드를 돌려받았어요.`); }
    }
    delete pc.au;
    this.auctions.delete(i);
    this.mark('pc:' + i);
  }

  endAuction(i) {
    const pc = this.parcels.get(i);
    if (!pc || !pc.au) { this.auctions.delete(i); return; }
    const au = pc.au;
    const stillSeller = au.nat ? pc.o === 'n:' + au.nat : au.sk === 'p' ? pc.o === 'p:' + au.s : pc.o.startsWith('n:');
    const buyer = au.by && this.players.get(au.by);
    if (!stillSeller || !buyer || (au.nat && buyer.nation !== au.nat)) { this.abortAuction(i); this.sendParcel(i); return; }
    if (au.nat) {
      // 나라 안 경매: 낙찰자는 땅을 분양받는다 (값은 전액 국고로)
      const n = this.nations.get(au.nat);
      n.gold += au.bid; this.mark('n:' + n.id);
      this.giveHeld(pc, buyer, au.bid);
      delete pc.au; this.auctions.delete(i);
      this.mark('pc:' + i); this.sendParcel(i); this.sendNation(n, this.now || Date.now());
      this.toast(buyer.id, `나라 땅 경매에서 낙찰받았어요! (${au.bid}골드)`);
      return;
    }
    const fee = Math.floor(au.bid * LAND.auction.feeRate), get = au.bid - fee;
    if (au.sk === 'n') {
      const n = this.nations.get(pc.o.slice(2));
      if (n) { n.gold += get; this.mark('n:' + n.id); }
    } else {
      const sl = this.players.get(au.s);
      if (sl) { sl.gold += get; this.mark('p:' + sl.id); this.sendTo(sl.id, this.me(sl)); this.toast(sl.id, `땅이 ${au.bid}골드에 낙찰됐어요. 수수료 ${fee}골드를 빼고 ${get}골드를 받았어요.`); }
    }
    pc.o = 'p:' + buyer.id;
    this.returnStalls(pc.b.filter(Boolean));
    pc.b = pc.b.map((b, q, all) => (b && (BUILDINGS[b.k].personal || (b.k === 'part' && all[b.ref] && BUILDINGS[all[b.ref].k].personal)) ? (b.k === 'part' ? b : (({ rs, sl, sq, ...rest }) => ({ ...rest, own: buyer.id, bn: buyer.name }))(b)) : null));
    delete pc.au;
    this.auctions.delete(i);
    this.mark('pc:' + i);
    this.sendParcel(i);
    this.sendTo(buyer.id, this.me(buyer));
    this.toast(buyer.id, `경매에서 땅을 낙찰받았어요! (${au.bid}골드)`);
    this.addXp(buyer, 15);
  }

  // ---------- 나라 ----------
  c_found(p, m, now) {
    if (p.nation) return '이미 나라에 속해 있어요.';
    const name = cleanName(m.name, NATION.nameMax);
    if (name.length < 2) return '나라 이름은 2글자 이상이에요.';
    for (const n of this.nations.values()) if (n.name === name) return '같은 이름의 나라가 있어요.';
    const i = m.i;
    const pc = this.parcels.get(i);
    if (!pc || pc.o !== 'p:' + p.id) return '내 땅을 골라야 해요.';
    if (pc.au) return '경매 중인 땅에서는 건국할 수 없어요.';
    if (!this.near(p, parcelCenter(i), WORLD.parcel, now)) return '그 땅 위에서 건국해야 해요.';
    const cost = NATION.foundCost;
    if (p.gold < (cost.gold || 0)) return '돈이 부족해요.';
    for (const [k, v] of Object.entries(cost)) if (k !== 'gold' && (p.bag[k] || 0) < v) return `${RES[k].name}이(가) 부족해요 (${v}개 필요).`;
    const slot = pc.b.findIndex((b) => !b);
    if (slot < 0) return '궁전을 지을 빈칸이 없어요.';
    for (const [k, v] of Object.entries(cost)) {
      if (k === 'gold') p.gold -= v;
      else { p.bag[k] -= v; if (!p.bag[k]) delete p.bag[k]; }
    }
    const id = this.newId('n');
    const used = new Set([...this.nations.values()].map((n) => n.color));
    const color = NATION.colors.find((c) => !used.has(c)) || NATION.colors[this.nations.size % NATION.colors.length];
    const n = {
      id, name, color, emperor: p.id, members: [p.id], capital: i, created: now, open: true,
      stock: {}, gold: 0, garrison: Object.fromEntries(UNIT_KEYS.map((k) => [k, 0])), train: [], fp: {}, last: now,
      wars: {}, peace: {}, req: {},
    };
    let csz = '1', s0 = slot;
    // 궁전은 한 필지를 통째로. 땅에 다른 건물·기계가 있으면 남는 칸만 (나중에 업그레이드·이사로 넓어진다)
    for (const [z, q] of [['all', 0], ['h', slot - (slot % 2)], ['v', slot % 2]]) { const sl = regionSlots(z, q); if (sl && sl.includes(slot) && sl.every((x) => (x === slot || !pc.b[x]) && !(pc.fx && pc.fx.m.some((mm) => (mm[0] >> 2) + 2 * (mm[1] >> 2) === x)))) { csz = z; s0 = q; break; } }
    for (const x of regionSlots(csz, s0)) pc.b[x] = x === s0 ? { k: 'capital', lv: 1, done: now, x: { sz: csz }, by: p.id, bn: p.name } : { k: 'part', ref: s0, lv: 1, done: 0 };
    this.nations.set(id, n);
    this.joinParcels(p, n);
    p.nation = id; p.fame = 0;
    this.mark('n:' + id); this.mark('p:' + p.id);
    this.sendNation(n, now);
    this.quest(p, 'nation', 1);
    this.sendTo(p.id, this.me(p));
    this.sendTo(p.id, { t: 'founded', name });
    this.broadcast({ t: 'news', m: `새 나라 「${name}」이(가) 세워졌어요!` });
  }

  joinParcels(p, n) {
    for (const i of this.ownedBy('p:' + p.id)) {
      this.parcels.get(i).o = 'n:' + n.id;
      this.mark('pc:' + i);
      this.sendParcel(i);
    }
  }

  memberCap(n) {
    let cap = NATION.baseMembers;
    this.eachBuilding(n, (b, now) => { if (b.k === 'house' && b.done <= now) cap += BUILDINGS.house.members * b.lv; });
    return cap;
  }
  storageCap(n) {
    let cap = NATION.storageBase;
    this.eachBuilding(n, (b, now) => {
      if (b.k === 'warehouse' && b.done <= now) cap += BUILDINGS.warehouse.storage * lvMult(b.lv);
      if (b.k === 'capital') cap += 200 * (b.lv - 1);
    });
    return Math.floor(cap);
  }
  eachBuilding(n, fn) {
    const now = this.now || Date.now();
    for (const [i, v] of this.parcels) if (v.o === 'n:' + n.id) v.b.forEach((b, s) => { if (b) fn(b, now, i, s); });
  }

  addMember(n, p, now) {
    p.nation = n.id; p.fame = 0;
    if (!n.members.includes(p.id)) n.members.push(p.id);
    this.joinParcels(p, n);
    this.mark('p:' + p.id); this.mark('n:' + n.id);
    this.quest(p, 'nation', 1);
    this.sendTo(p.id, this.me(p));
  }

  c_join(p, m, now) {
    if (p.nation) return '이미 나라에 속해 있어요.';
    const n = this.nations.get(m.n);
    if (!n) return;
    if (n.members.length >= this.memberCap(n)) return '그 나라는 인원이 가득 찼어요 (집이 더 필요해요).';
    if (n.open) {
      this.addMember(n, p, now);
      this.sendNation(n, now);
      this.toast(n.emperor, `${p.name}님이 나라에 합류했어요.`);
    } else {
      n.req = n.req || {};
      n.req[p.id] = now;
      this.mark('n:' + n.id);
      this.sendNation(n, now);
      this.toast(n.emperor, `${p.name}님이 합류를 신청했어요.`);
      return '합류 신청을 보냈어요. 황제가 승인하면 들어가요.';
    }
  }

  c_approve(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n || !this.can(p, n, 'members')) return;
    const q = this.players.get(m.p);
    if (!n.req || !n.req[m.p]) return;
    delete n.req[m.p];
    this.mark('n:' + n.id);
    if (m.ok && q && !q.nation && n.members.length < this.memberCap(n)) {
      this.addMember(n, q, now);
      this.toast(q.id, `「${n.name}」에 합류했어요!`);
    }
    this.sendNation(n, now);
  }

  c_open(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n || !this.can(p, n, 'members')) return;
    n.open = !!m.v;
    this.mark('n:' + n.id);
    this.sendNation(n, now);
  }

  c_leave(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n) return;
    if (m.t === 'leave' && this.slaveOf(p)) return '노예는 나라를 떠날 수 없어요.';
    delete p.sl;
    this.endLease(p.id);
    this.dropHeldOf(p.id);
    for (const o of (n.ord || []).filter((x) => x.p === p.id)) this.returnOrder(n, o);
    n.ord = (n.ord || []).filter((x) => x.p !== p.id);
    n.members = n.members.filter((id) => id !== p.id);
    if (n.fbok) n.fbok = n.fbok.filter((id) => id !== p.id);
    p.nation = null; p.fame = 0;
    this.mark('p:' + p.id); this.mark('n:' + n.id);
    if (!n.members.length) this.dissolve(n, p, now);
    else {
      if (n.emperor === p.id) {
        const free = n.members.filter((id) => !this.slaveOf(this.players.get(id)));
        n.emperor = (free.length ? free : n.members).slice().sort((a, b) => (this.players.get(b).fame - this.players.get(a).fame))[0];
        const heir = this.players.get(n.emperor);
        if (heir.sl) { delete heir.sl; this.mark('p:' + heir.id); this.sendTo(heir.id, this.me(heir)); }
        this.toast(n.emperor, '당신이 새 황제가 되었어요.');
      }
      this.sendNation(n, now);
    }
    this.sendTo(p.id, this.me(p));
  }

  dissolve(n, heir, now) {
    for (const [i, v] of this.parcels) {
      if (v.o !== 'n:' + n.id) continue;
      this.abortAuction(i);
      const old = v.b.slice();
      if (heir) {
        v.o = 'p:' + heir.id;
        v.b = v.b.map((b, q, all) => (b && (b.k === 'house' || (b.k === 'part' && all[b.ref] && all[b.ref].k === 'house')) ? b : null));
      } else this.parcels.delete(i);
      this.returnStalls(old.filter((b) => b && !(heir && v.b.includes(b))));
      this.mark('pc:' + i);
      this.sendParcel(i);
    }
    for (const o of this.nations.values()) {
      if (o.wars[n.id] !== undefined) { delete o.wars[n.id]; this.mark('n:' + o.id); }
      if (o.peace && o.peace[n.id]) { delete o.peace[n.id]; this.mark('n:' + o.id); }
    }
    for (const mr of this.marches.values()) if (mr.from === n.id) { this.marches.delete(mr.id); this.mark('m:' + mr.id); }
    this.nations.delete(n.id);
    this.mark('n:' + n.id);
    this.broadcast({ t: 'natdel', id: n.id });
  }

  // 국고에 기부 → 명성
  c_donate(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n) return '나라에 속해야 기부할 수 있어요.';
    if (!this.nearNationDepot(p, n, now)) return '궁전이나 창고 근처에서 기부할 수 있어요.';
    this.settleNation(n, now);
    const cap = this.storageCap(n);
    let fame = 0, any = false;
    for (const k of RES_KEYS) {
      const want = clampInt(m.res && m.res[k], 0, p.bag[k] || 0);
      const n2 = Math.min(want, Math.max(0, cap - (n.stock[k] || 0)));
      if (n2 <= 0) continue;
      p.bag[k] -= n2; if (!p.bag[k]) delete p.bag[k];
      n.stock[k] = (n.stock[k] || 0) + n2;
      fame += n2 * NATION.donateFame[k];
      any = true;
    }
    const g = clampInt(m.gold, 0, p.gold);
    if (g > 0) { p.gold -= g; n.gold += g; fame += g * NATION.donateFame.gold; any = true; }
    if (!any) return '기부할 것이 없거나 국고가 가득 찼어요.';
    this.quest(p, 'donate', 1);
    const before = rankOf(p.fame);
    p.fame = Math.round((p.fame + fame) * 10) / 10;
    this.mark('p:' + p.id); this.mark('n:' + n.id);
    this.sendTo(p.id, this.me(p));
    this.sendNation(n, now);
    if (rankOf(p.fame) > before) this.broadcast({ t: 'news', m: `${p.name}님이 「${n.name}」의 ${NATION.ranks[rankOf(p.fame)].name}이(가) 되었어요.` });
  }

  nearNationDepot(p, n, now) {
    let ok = false;
    this.eachBuilding(n, (b, t, i, s) => {
      if (ok || (b.k !== 'capital' && b.k !== 'warehouse') || b.done > now) return;
      if (buildingDist(i, s, b, this.posOf(p, null, now)) <= PLAYER.interactRange + PLAYER.rangeSlack) ok = true;
    });
    return ok;
  }

  // ---------- 건설 ----------
  c_build(p, m, now) {
    const i = m.i, slot = m.s, kind = m.k;
    const def = BUILDINGS[kind];
    if (!def || def.buildable === false) return;
    if (!Number.isInteger(slot) || slot < 0 || slot >= WORLD.slotsPerParcel) return;
    const pc = this.parcels.get(i);
    if (!pc) return '먼저 땅을 사야 해요.';
    const n = p.nation && this.nations.get(p.nation);
    const mine = pc.o === 'p:' + p.id || (n && pc.o === 'n:' + n.id);
    if (!mine) return '내 땅(또는 우리 나라 땅)에만 지을 수 있어요.';
    const held = pc.h && pc.h.p === p.id;
    if (pc.h && !held) return `${pc.h.pn}님이 분양받은 땅이에요.`;
    if (held && !def.holdable) return '분양받은 땅에는 집·상점·주점만 지을 수 있어요.';
    if (pc.au) return '경매 중인 땅에는 지을 수 없어요.';
    // 걸어 들어가는 건물은 땅 크기를 고른다 (slot = 왼쪽 위 칸)
    const size = def.walkin ? (FREEBUILD.sizes[m.size] ? String(m.size) : '1') : null;
    const slots = def.walkin ? regionSlots(size, slot) : [slot];
    if (!slots) return '그 자리에는 그 크기로 지을 수 없어요.';
    if (slots.some((q) => pc.b[q])) return slots.length > 1 ? '고른 칸에 이미 건물이 있어요.' : '이미 건물이 있어요.';
    if (slots.some((q) => { const c = slotCenter(i, q); return tileAt(c.x, c.y) === T.WATER; })) return '물 위에는 지을 수 없어요.';
    if (pc.fx && pc.fx.m.some((mm) => slots.includes((mm[0] >> 2) + 2 * (mm[1] >> 2)))) return '그 칸에 공장 기계가 있어요. 먼저 치워 주세요.';
    if (!this.near(p, slotCenter(i, slot), PLAYER.interactRange + 2 + (slots.length > 1 ? 4 : 0), now)) return '지을 곳 가까이 가야 해요.';
    const mult = def.walkin ? WALKIN.costMult[size] : 1;
    const cost = Object.fromEntries(Object.entries(def.cost).map(([k, v]) => [k, v * mult]));
    const nb = { k: kind, lv: 1, done: now + def.time * 1000 * (1 + (mult - 1) * 0.5), by: p.id, bn: p.name };
    if (size) nb.x = { sz: size };
    const useBag = (def.personal && pc.o === 'p:' + p.id) || held;
    if (!useBag) {
      if (!n) return '나라 건물은 건국 후에 지을 수 있어요.';
      if (!this.can(p, n, 'build')) return this.noPerm('build');
    }
    if (useBag) nb.own = p.id;
    const err = this.payBuild(p, n, pc, cost, useBag ? 'bag' : 'nation', def.name, now);
    if (err) return err;
    for (const q of slots) pc.b[q] = q === slot ? nb : { k: 'part', ref: slot, lv: 1, done: 0 };
    this.mark('pc:' + i);
    this.sendParcel(i);
    this.addXp(p, 20);
    this.quest(p, 'build', 1);
  }

  // 건설 재료 내기. 나라 땅이고 가까이에 나라 상점이 있으면 모자란 만큼 사서 낸다 (전부 살 수 있을 때만)
  payBuild(p, n, pc, cost, src, what, now) {
    if (n) this.settleNation(n, now);
    const box = src === 'bag' ? p.bag : n.stock;
    const plan = autoPlan(cost, src, { bag: p.bag, stock: n ? n.stock : {}, price: (r) => (n ? this.natPrice(n, r) : 0), gold: src === 'bag' ? p.gold : n.gold });
    if (plan.short) {
      const auto = n && pc.o === 'n:' + n.id && shopNear(this.parcels, n.id, this.posOf(p, null, now), now, PLAYER.rangeSlack);
      if (!auto) for (const [k, v] of Object.entries(cost)) if ((box[k] || 0) < v) return `${src === 'bag' ? '' : '국고에 '}${RES[k].name}이(가) 부족해요 (${v}개).`;
      if (!plan.ok) return `${src === 'bag' ? '' : '국고 '}골드가 부족해요 (모자란 재료 사는 데 ${plan.total}골드).`;
    }
    for (const [k, v] of Object.entries(plan.use)) { if (!v) continue; box[k] -= v; if (!box[k] && src === 'bag') delete box[k]; }
    if (plan.short) {
      for (const [k, v] of Object.entries(plan.nat)) n.stock[k] -= v;
      if (src === 'bag') { p.gold -= plan.total; n.gold += plan.natPay; } else n.gold -= plan.total;
      const list = Object.entries(cost).map(([k, v]) => [k, v - (plan.use[k] || 0)]).filter(([, v]) => v > 0).map(([k, v]) => `${RES[k].name} ${v}`).join(', ');
      this.toast(p.id, `🛒 ${list} 자동 구매 (-${plan.total}골드${src === 'bag' ? '' : ', 국고에서'})`);
      if (src !== 'bag' && n.emperor !== p.id) this.toast(n.emperor, `🛒 ${p.name}님이 ${what}을(를) 지으며 국고 ${plan.total}골드로 재료를 샀어요.`);
    }
    if (src === 'bag') { this.mark('p:' + p.id); this.sendTo(p.id, this.me(p)); }
    if (src !== 'bag' || plan.natPay > 0) { this.mark('n:' + n.id); this.sendNation(n, now); }
  }

  c_upgrade(p, m, now) {
    const pc = this.parcels.get(m.i);
    const b = pc && pc.b[m.s];
    if (!b) return;
    if (pc.au) return '경매 중인 땅의 건물은 업그레이드할 수 없어요.';
    const def = BUILDINGS[b.k];
    if (b.k === 'capital') return this.upgradePalace(p, m, now);
    if (b.done > now) return '아직 짓는 중이에요.';
    if (b.lv >= def.maxLevel) return '최고 단계예요.';
    const cost = levelCost(b.k, b.lv);
    const n = p.nation && this.nations.get(p.nation);
    const t = (def.time || 60) * 1000 * (b.lv + 1);
    if (b.own) {
      if (b.own !== p.id) return '내 집만 고칠 수 있어요.';
      for (const [k, v] of Object.entries(cost)) if ((p.bag[k] || 0) < v) return `${RES[k].name}이(가) 부족해요 (${v}개).`;
      for (const [k, v] of Object.entries(cost)) { p.bag[k] -= v; if (!p.bag[k]) delete p.bag[k]; }
      this.mark('p:' + p.id);
      this.sendTo(p.id, this.me(p));
    } else {
      if (!n || pc.o !== 'n:' + n.id) return;
      if (!this.can(p, n, 'upgrade')) return this.noPerm('upgrade');
      this.settleNation(n, now);
      for (const [k, v] of Object.entries(cost)) if ((n.stock[k] || 0) < v) return `국고에 ${RES[k].name}이(가) 부족해요 (${v}개).`;
      for (const [k, v] of Object.entries(cost)) n.stock[k] -= v;
      this.mark('n:' + n.id);
      this.sendNation(n, now);
    }
    b.lv++;
    b.done = now + t;
    this.mark('pc:' + m.i);
    this.sendParcel(m.i);
  }

  // 없어지는 건물의 진열 물건은 판 사람(또는 국고)에게 돌려준다
  returnStalls(list) {
    for (const b of list) {
      if (!b || !b.sl) continue;
      for (const it of b.sl) {
        const nat = it.p.startsWith('n:') ? this.nations.get(it.p.slice(2)) : null;
        const q = nat ? null : this.players.get(it.p);
        const box = nat ? nat.stock : q ? q.bag : null;
        if (!box) continue;
        box[it.r] = (box[it.r] || 0) + it.n;
        if (nat) this.mark('n:' + nat.id); else { this.mark('p:' + q.id); this.sendTo(q.id, this.me(q)); }
      }
      delete b.sl;
    }
  }
  c_demolish(p, m, now) {
    const pc = this.parcels.get(m.i);
    const b = pc && pc.b[m.s];
    if (!b || b.k === 'capital') return;
    if (pc.au) return '경매 중인 땅의 건물은 철거할 수 없어요.';
    const n = p.nation && this.nations.get(p.nation);
    const ok = b.own ? b.own === p.id : (n && pc.o === 'n:' + n.id && this.can(p, n, 'demolish'));
    if (!ok) return '철거 권한이 없어요.';
    if (b.k === 'custom') return this.fbDemolish(p, m.i, m.s);
    this.returnStalls([b]);
    pc.b[m.s] = null;
    pc.b = pc.b.map((q) => (q && q.k === 'part' && q.ref === m.s ? null : q));
    this.mark('pc:' + m.i);
    this.sendParcel(m.i);
  }

  // ---------- 생산 (접속하지 않아도 시간에 따라 계산) ----------
  settleNation(n, now) {
    const dt = now - (n.last || now);
    if (dt <= 0) return;
    n.last = now;
    const cap = this.storageCap(n);
    n.fp = n.fp || {};
    // 공장: 순서대로 (제재소 → 제련소 → 공방)
    const facs = [];
    this.eachBuilding(n, (b, t, i, s) => { if (BUILDINGS[b.k].recipe) facs.push({ b, key: i + '_' + s, ord: ['sawmill', 'smelter', 'workshop'].indexOf(b.k) }); });
    facs.sort((a, b) => a.ord - b.ord);
    for (const f of facs) {
      const r = BUILDINGS[f.b.k].recipe;
      const cyc = (r.cycle * 1000) / lvMult(f.b.lv);
      const from = Math.max(now - dt, f.b.done);
      if (from >= now) continue;
      let prog = (n.fp[f.key] || 0) + (now - from);
      let cycles = Math.floor(prog / cyc);
      for (const [k, v] of Object.entries(r.in)) cycles = Math.min(cycles, Math.floor((n.stock[k] || 0) / v));
      for (const [k, v] of Object.entries(r.out)) cycles = Math.min(cycles, Math.floor(Math.max(0, cap - (n.stock[k] || 0)) / v));
      cycles = Math.max(0, cycles);
      for (const [k, v] of Object.entries(r.in)) n.stock[k] = (n.stock[k] || 0) - v * cycles;
      for (const [k, v] of Object.entries(r.out)) n.stock[k] = (n.stock[k] || 0) + v * cycles;
      prog -= cycles * cyc;
      n.fp[f.key] = Math.min(prog, cyc); // 재료가 없으면 한 주기 이상 쌓이지 않음
    }
    // 훈련
    while (n.train.length) {
      const q = n.train[0];
      const per = q.per || UNITS[q.u].time * 1000;
      const done = Math.min(q.n, Math.floor((now - q.st) / per));
      const add = done - (q.got || 0);
      if (add > 0) { n.garrison[q.u] += add; q.got = done; }
      if (q.got >= q.n) {
        n.train.shift();
        if (n.train.length) n.train[0].st = Math.max(n.train[0].st, q.st + q.n * per);
      } else break;
    }
    this.mark('n:' + n.id);
  }

  c_nation(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (n) this.sendTo(p.id, this.privNation(n, now));
  }

  hasBuilding(n, kind, now) {
    let lv = 0;
    this.eachBuilding(n, (b) => { if (b.k === kind && b.done <= now) lv = Math.max(lv, b.lv); });
    return lv;
  }

  c_train(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n) return;
    if (!this.can(p, n, 'train')) return this.noPerm('train');
    const u = UNITS[m.u];
    if (!u) return;
    const bl = this.hasBuilding(n, 'barracks', now);
    if (!bl) return '병영이 있어야 해요.';
    if (m.u === 'art' && !this.hasBuilding(n, 'workshop', now)) return '포병은 공방이 있어야 해요.';
    this.settleNation(n, now);
    const queued = n.train.reduce((s, q) => s + q.n - (q.got || 0), 0);
    let cnt = clampInt(m.n, 1, COMBAT.maxQueue - queued);
    if (cnt < 1) return '훈련 대기열이 가득 찼어요.';
    for (const [k, v] of Object.entries(u.cost)) {
      const have = k === 'gold' ? n.gold : (n.stock[k] || 0);
      cnt = Math.min(cnt, Math.floor(have / v));
    }
    if (cnt < 1) return '국고 자원이 부족해요.';
    for (const [k, v] of Object.entries(u.cost)) {
      if (k === 'gold') n.gold -= v * cnt; else n.stock[k] -= v * cnt;
    }
    const last = n.train[n.train.length - 1];
    const st = last ? Math.max(now, last.st + last.n * (last.per || UNITS[last.u].time * 1000)) : now;
    // 한 명당 시간은 대기열에 넣을 때 정해진다 (병영 단계·군대 크기·따라잡기)
    n.train.push({ u: m.u, n: cnt, st, got: 0, per: Math.round(UNITS[m.u].time * 1000 * this.trainMult(n, now)) });
    this.mark('n:' + n.id);
    this.quest(p, 'train', cnt);
    this.sendNation(n, now);
  }

  // ---------- 외교·전쟁 ----------
  c_war(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    const o = this.nations.get(m.n);
    if (!n || !o || n.id === o.id) return;
    if (!this.can(p, n, 'war')) return this.noPerm('war');
    if (n.wars[o.id] !== undefined) return '이미 전쟁 중이에요.';
    const uneven = this.unevenReason(n, o, now);
    if (uneven) return uneven;
    n.wars[o.id] = now; o.wars[n.id] = now;
    delete n.peace[o.id]; delete o.peace[n.id];
    this.mark('n:' + n.id); this.mark('n:' + o.id);
    this.sendNation(n, now); this.sendNation(o, now);
    this.broadcast({ t: 'news', m: `「${n.name}」이(가) 「${o.name}」에 선전포고! ${NATION.warDelaySec}초 뒤 공격할 수 있어요.` });
  }

  c_peace(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    const o = this.nations.get(m.n);
    if (!n || !o || !this.can(p, n, 'war') || n.wars[o.id] === undefined) return;
    if (o.peace[n.id]) {
      delete n.wars[o.id]; delete o.wars[n.id]; delete o.peace[n.id]; delete n.peace[o.id];
      this.broadcast({ t: 'news', m: `「${n.name}」와(과) 「${o.name}」이(가) 평화 조약을 맺었어요.` });
    } else {
      n.peace[o.id] = now;
      this.toast(o.emperor, `「${n.name}」이(가) 평화를 제안했어요.`);
    }
    this.mark('n:' + n.id); this.mark('n:' + o.id);
    this.sendNation(n, now); this.sendNation(o, now);
  }

  c_attack(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n) return;
    if (!this.can(p, n, 'army')) return this.noPerm('army');
    this.settleNation(n, now);
    const army = {};
    for (const k of UNIT_KEYS) army[k] = clampInt(m.army && m.army[k], 0, n.garrison[k]);
    if (!armySize(army)) return '보낼 병력을 골라 주세요.';
    if (!m.fort) {
      // 나라 공격은 필드 군대로: 목표 땅(없으면 그 나라 궁전 땅)으로 출격
      const o = this.nations.get(m.n);
      if (!o || o.id === n.id) return;
      return this.sortie(n, p.id, army, Number.isInteger(m.ti) ? m.ti : o.capital, now);
    }
    const f = fortDefs().find((x) => x.id === m.fort);
    if (!f) return;
    if (this.forts.get(f.id).down > now) return '그 요새는 이미 무너졌어요. 다시 세워지길 기다려요.';
    const target = parcelCenter(f.parcel), tp = 'f', to = f.id;
    const from = parcelCenter(n.capital);
    const d = Math.hypot(target.x - from.x, target.y - from.y);
    const dur = Math.max(5000, (d / COMBAT.marchSpeed) * 1000);
    for (const k of UNIT_KEYS) n.garrison[k] -= army[k];
    const id = this.newId('m');
    const mr = { id, by: p.id, from: n.id, to, tp, army, x0: from.x, y0: from.y, x1: target.x, y1: target.y, dep: now, arr: Math.round(now + dur), ph: 'go', loot: {} };
    this.marches.set(id, mr);
    this.mark('m:' + id); this.mark('n:' + n.id);
    this.broadcast({ t: 'mr', m: this.pubMarch(mr) });
    this.sendNation(n, now);
  }

  // 도착한 행군 처리 (명령·알람 때마다 호출)
  processDue(now) {
    let any = this.finishMoves(now);
    for (const mr of [...this.marches.values()].sort((a, b) => a.arr - b.arr)) {
      if (mr.arr > now) continue;
      any = true;
      if (mr.ph === 'go') this.arrive(mr, mr.arr);
      else this.returnHome(mr, mr.arr);
    }
    for (const i of [...this.auctions]) {
      const pc = this.parcels.get(i);
      if (!pc || !pc.au) { this.auctions.delete(i); continue; }
      if (pc.au.end <= now) { this.endAuction(i); any = true; }
    }
    if (this.dueRent(now)) any = true;
    this.warTick(now);
    if (!this.aiOff) this.aiTick(now);
    if (any) this.flush();
  }

  defenseOf(n, now) {
    let towerDmg = 0, hpMult = 1, structHp = 0;
    this.eachBuilding(n, (b, t, i) => {
      if (b.done > now && b.k !== 'capital') return;
      if (b.k === 'tower') towerDmg += BUILDINGS.tower.defense * lvMult(b.lv);
      if (b.k === 'wall') hpMult += BUILDINGS.wall.hpBonus * lvMult(b.lv);
      if (b.k === 'capital' && i === n.capital) structHp = BUILDINGS.capital.hp * b.lv;
    });
    return { towerDmg, hpMult, structHp: structHp * hpMult };
  }

  arrive(mr, now) {
    const att = this.nations.get(mr.from);
    if (!att) { this.marches.delete(mr.id); this.mark('m:' + mr.id); return; }
    let res, report;
    if (mr.tp === 'f') {
      const f = fortDefs().find((x) => x.id === mr.to);
      const st = this.forts.get(f.id);
      if (st.down > now) {
        res = { aLeft: mr.army, dLeft: {}, defWiped: false, captured: false, rounds: 0, log: [] };
        report = '요새가 이미 무너져 있었어요.';
      } else {
        const mult = 1 + NPC.growPerLevel * (f.level - 1);
        const gar = Object.fromEntries(UNIT_KEYS.map((k) => [k, Math.round(NPC.garrison[k] * mult)]));
        res = resolveBattle(mr.army, gar, { towerDmg: 10 * f.level, hpMult: 1, structHp: 250 * f.level });
        if (res.captured) {
          st.down = now + NPC.respawnSec * 1000;
          this.mark('f:' + f.id);
          for (const [k, v] of Object.entries(NPC.reward)) mr.loot[k] = Math.round(v * mult);
          this.broadcast({ t: 'fort', id: f.id, down: st.down });
          report = '도적 요새를 무너뜨렸어요!';
          const who = this.players.get(mr.by);
          if (who) { this.quest(who, 'fort', 1); this.addXp(who, 60); }
        } else report = res.defWiped ? '수비군은 무찔렀지만 요새를 부수지 못했어요.' : '도적 요새 공격에 실패했어요.';
      }
    } else {
      const def = this.nations.get(mr.to);
      if (!def) {
        res = { aLeft: mr.army, dLeft: {}, defWiped: false, captured: false, rounds: 0, log: [] };
        report = '목표 나라가 이미 사라졌어요.';
      } else {
        this.settleNation(def, now);
        res = resolveBattle(mr.army, def.garrison, this.defenseOf(def, now));
        def.garrison = res.dLeft;
        this.mark('n:' + def.id);
        if (res.captured) {
          report = `「${def.name}」을(를) 점령했어요!`;
          this.conquer(att, def, mr, now);
        } else if (res.defWiped) {
          const protect = Math.min(0.6, this.hasBuilding(def, 'warehouse', now) ? BUILDINGS.warehouse.protect * lvMult(this.hasBuilding(def, 'warehouse', now)) : 0);
          for (const k of RES_KEYS) {
            const take = Math.floor((def.stock[k] || 0) * COMBAT.loot * (1 - protect));
            if (take > 0) { def.stock[k] -= take; mr.loot[k] = take; }
          }
          const g = Math.floor(def.gold * COMBAT.loot * (1 - protect));
          def.gold -= g; mr.loot.gold = g;
          report = `「${def.name}」을(를) 약탈했어요.`;
          this.sendNation(def, now);
        } else {
          report = `「${def.name}」 공격에 실패했어요.`;
          this.sendNation(def, now);
        }
        for (const pid of (this.nations.get(def.id) || { members: [] }).members) {
          this.sendTo(pid, { t: 'battle', who: 'def', vs: att.name, res: this.battleSummary(res), report: res.captured ? '나라가 점령당했어요…' : res.defWiped ? '수비군이 무너지고 약탈당했어요.' : '적을 막아냈어요!' });
        }
      }
    }
    for (const pid of att.members) this.sendTo(pid, { t: 'battle', who: 'att', res: this.battleSummary(res), report, loot: mr.loot });
    // 생존자 귀환
    mr.army = res.aLeft;
    if (armySize(mr.army) > 0) {
      const dur = mr.arr - mr.dep;
      mr.ph = 'back'; mr.dep = now; mr.arr = now + dur;
      [mr.x0, mr.y0, mr.x1, mr.y1] = [mr.x1, mr.y1, mr.x0, mr.y0];
      this.mark('m:' + mr.id);
      this.broadcast({ t: 'mr', m: this.pubMarch(mr) });
    } else {
      this.marches.delete(mr.id);
      this.mark('m:' + mr.id);
      this.broadcast({ t: 'mrdel', id: mr.id });
    }
  }

  battleSummary(r) { return { aLeft: r.aLeft, dLeft: r.dLeft, rounds: r.rounds, log: r.log, captured: r.captured, defWiped: r.defWiped }; }

  returnHome(mr, now) {
    const n = this.nations.get(mr.from);
    this.marches.delete(mr.id);
    this.mark('m:' + mr.id);
    this.broadcast({ t: 'mrdel', id: mr.id });
    if (!n) return;
    this.settleNation(n, now);
    for (const k of UNIT_KEYS) n.garrison[k] += mr.army[k] || 0;
    const cap = this.storageCap(n);
    for (const [k, v] of Object.entries(mr.loot || {})) {
      if (k === 'gold') n.gold += v;
      else n.stock[k] = Math.min(cap, (n.stock[k] || 0) + v);
    }
    this.mark('n:' + n.id);
    this.sendNation(n, now);
    for (const pid of n.members) this.toast(pid, '군대가 돌아왔어요.');
  }

  // 수도 점령 → 패배국 인원·땅·국고가 점령국으로
  conquer(att, def, mr, now) {
    for (const [k, v] of Object.entries(def.stock)) if (v > 0) mr.loot[k] = (mr.loot[k] || 0) + v;
    mr.loot.gold = (mr.loot.gold || 0) + def.gold;
    for (const [i, v] of this.parcels) {
      if (v.o !== 'n:' + def.id) continue;
      v.o = 'n:' + att.id;
      const old = v.b.slice();
      v.b = v.b.map((b, q, all) => (b && (b.k === 'capital' || b.k === 'wing' || (b.k === 'part' && all[b.ref] && all[b.ref].k === 'capital')) ? null : b));
      this.returnStalls(old.filter((b) => b && !v.b.includes(b)));
      this.mark('pc:' + i);
      this.sendParcel(i);
    }
    for (const pid of def.members) {
      const q = this.players.get(pid);
      if (!q) continue;
      q.nation = att.id; q.fame = 0;
      if (!att.members.includes(pid)) att.members.push(pid);
      this.mark('p:' + pid);
      this.sendTo(pid, this.me(q));
    }
    for (const mr2 of this.marches.values()) if (mr2.from === def.id && mr2.id !== mr.id) mr2.from = att.id;
    def.members = [];
    this.broadcast({ t: 'news', m: `「${att.name}」이(가) 「${def.name}」을(를) 점령했어요! 모든 백성이 합류합니다.` });
    this.dissolve(def, null, now);
    this.mark('n:' + att.id);
    this.sendNation(att, now);
  }

  // 로컬 테스트용 치트
  c_dev(p, m, now) {
    if (!this.dev) return;
    if (m.gold) p.gold += m.gold;
    for (const [k, v] of Object.entries(m.bag || {})) if (RES[k]) p.bag[k] = (p.bag[k] || 0) + v;
    const n = p.nation && this.nations.get(p.nation);
    if (n && m.stock) { for (const [k, v] of Object.entries(m.stock)) if (RES[k]) n.stock[k] = (n.stock[k] || 0) + v; n.gold += m.ngold || 0; this.sendNation(n, now); }
    if (n && m.gar) { for (const k of UNIT_KEYS) n.garrison[k] += m.gar[k] || 0; this.sendNation(n, now); }
    if (m.fastBuild && n) this.eachBuilding(n, (b, t, i) => { if (b.done > now) { b.done = now; this.mark('pc:' + i); this.sendParcel(i); } });
    if (m.warNow && n) { for (const o of this.nations.values()) { o.created = 0; if (n.wars[o.id] !== undefined) { n.wars[o.id] = 0; o.wars[n.id] = 0; } this.sendNation(o, now); } }
    if (m.tp) { const c = this.online.get(p.id); c.att.mv = { fx: m.tp.x, fy: m.tp.y, tx: m.tp.x, ty: m.tp.y, t0: now, sp: PLAYER.speed }; this.broadcast({ t: 'mv', id: p.id, mv: c.att.mv }); }
    this.mark('p:' + p.id); if (n) this.mark('n:' + n.id);
    this.sendTo(p.id, this.me(p));
  }

  c_chat(p, m, now, conn) {
    const text = cleanName(m.m, 80);
    if (!text) return;
    if (now - (conn.lastChat || 0) < 1500) return;
    conn.lastChat = now;
    this.broadcast({ t: 'chat', id: p.id, name: p.name, m: text });
  }

  // 다음에 깨어나야 할 시각 (행군 도착)
  nextWake() {
    let t = Infinity;
    for (const mr of this.marches.values()) t = Math.min(t, mr.arr);
    for (const i of this.auctions) { const pc = this.parcels.get(i); if (pc && pc.au) t = Math.min(t, pc.au.end); }
    t = Math.min(t, this.nextRent(), this.nextMove());
    if (this.warAwake()) t = Math.min(t, (this.warLast || this.now || Date.now()) + WAR.tickMs);
    if (!this.aiOff && this.aiAwake()) t = Math.min(t, (this.aiLast || 0) + AI.thinkMs);
    return t;
  }

  alarm(now) {
    this.now = now;
    this.usageTick(now, 'alarm');
    this.processDue(now);
    this.flush();
  }
}

export { bagCount };

// 나라 시장·땅 분양 기능 붙이기
Object.assign(Game.prototype, perms, fill, bmove, gifts, natMarket, residents, freeBuild, stall, landRes, factory, war, ai, farm, rail, island, plant, fair, defend, slave, ride, port, palace, excavator);
