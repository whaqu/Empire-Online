// AI 주민 (NPC). 진짜 플레이어처럼 players 에 있고, 사람과 같은 명령(c_gather, c_stop, c_sell)을 서버 안에서 부른다.
// 중앙 시장 주변에서만 지낸다: 가까운 공용 나무·바위를 캐고 → 시장에 팔고 → 마을을 거닐다 다시 캔다.
// 나라에 들지 않고, 땅을 사지 않는다. 사람이 접속해 있을 때만 움직인다.
import { AI, PLAYER, RES_KEYS, NODES } from '../public/shared/data.js';
import { clipMove, freeNear, posAt, chunk, CHUNKS_PER_ROW, CENTER, TOWN_R } from '../public/shared/world.js';
import { findPath } from '../public/shared/path.js';

const C = 64;
const bagN = (bag) => RES_KEYS.reduce((s, k) => s + (bag[k] || 0), 0);
const ROLE_NODES = { 나무꾼: ['tree'], 광부: ['rock', 'coal', 'ore'], 상인: ['tree', 'rock'], 농부: ['tree', 'rock'], 행상: ['rock', 'tree'] };

function botConn(p, now) {
  return { ai: true, att: { pid: p.id, mv: { fx: p.x, fy: p.y, tx: p.x, ty: p.y, t0: now, sp: PLAYER.speed }, g: null }, send() {}, saveAtt() {}, close() {} };
}

export const ai = {
  humansOnline() { for (const c of this.online.values()) if (!c.ai) return true; return false; },
  bots() { return [...this.players.values()].filter((p) => p.ai); },
  // 봇 만들기 + 예전 규칙 정리 (AI 나라·AI 땅 없애기, 남는 봇 지우기)
  aiEnsure(now) {
    if (this.aiReady) return;
    this.aiReady = true;
    for (const n of [...this.nations.values()]) {
      if (!n.ai) continue;
      this.news(`🏚 「${n.name}」이(가) 사라졌어요.`);
      for (const pid of n.members) { const q = this.players.get(pid); if (q) { q.nation = null; q.fame = 0; this.mark('p:' + pid); this.sendTo(pid, this.me(q)); } }
      for (const a of [...this.armies.values()]) if (a.n === n.id) this.disband(a, now, false);
      this.dissolve(n, null, now);
    }
    let have = this.bots();
    for (const p of have) {
      for (const [i, v] of this.parcels) if (v.o === 'p:' + p.id) { this.parcels.delete(i); this.mark('pc:' + i); this.sendParcel(i); }
      if (p.nation) { const n = this.nations.get(p.nation); if (n) this.c_leave(p, {}, now); p.nation = null; }
      if (!ROLE_NODES[p.ai.role]) {
        const role = AI.roles[Math.abs(p.id.charCodeAt(p.id.length - 1)) % AI.roles.length];
        this.names.delete(p.name.toLowerCase());
        p.name = p.name.replace(/^\S+/, role); p.ai.role = role;
        this.names.set(p.name.toLowerCase(), p.id);
      }
      p.ai.st = 'idle'; this.mark('p:' + p.id);
    }
    if (have.length > AI.count) {
      for (const p of have.slice(AI.count)) {
        const c = this.online.get(p.id);
        if (c && c.ai) { this.online.delete(p.id); this.broadcast({ t: 'bye', id: p.id }); }
        this.removePlayer(p, now);
      }
      have = this.bots();
    }
    for (let k = have.length; k < AI.count; k++) {
      this.meta.seq++; this.mark('meta:0');
      const id = 'ai' + this.meta.seq.toString(36) + k;
      const role = AI.roles[k % AI.roles.length];
      let name = `${role} ${AI.names[k % AI.names.length]}`;
      if (this.names.has(name.toLowerCase())) name += k;
      const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * (TOWN_R - 4);
      const p = { id, name, ai: { role, st: 'idle', next: 0 }, gold: 50, bag: {}, fame: 0, nation: null, x: CENTER.x + Math.cos(a) * r, y: CENTER.y + Math.sin(a) * r, created: now };
      this.players.set(id, p);
      this.names.set(name.toLowerCase(), id);
      this.mark('p:' + id);
    }
  },
  aiOnline(on, now) {
    for (const p of this.bots()) {
      const c = this.online.get(p.id);
      if (on && !c) {
        this.online.set(p.id, botConn(p, now));
        this.broadcast({ t: 'pl', p: this.pubPlayer(p.id) }, p.id);
      } else if (!on && c && c.ai) {
        this.settleGather(p, c, now);
        const pos = posAt(c.att.mv, now); p.x = pos.x; p.y = pos.y;
        this.online.delete(p.id);
        this.broadcast({ t: 'bye', id: p.id });
        this.mark('p:' + p.id);
      }
    }
    this.aiOn = on;
  },
  aiTick(now) {
    // 사람이 없거나 사용량 절약 모드(무료 한도 70%↑)면 AI는 쉰다 → 새 가입·접속이 막히지 않게
    if (!this.humansOnline() || this.usageLevel() >= 1) { if (this.aiOn) this.aiOnline(false, now); return; }
    if (now - (this.aiLast || 0) < AI.thinkMs) return;
    this.aiLast = now;
    this.aiEnsure(now);
    if (!this.aiOn) this.aiOnline(true, now);
    this.now = now;
    for (const p of this.bots()) {
      if (p.ai.next > now) continue;
      try { this.aiThink(p, this.online.get(p.id), now); } catch (e) { p.ai.st = 'idle'; p.ai.next = now + 5000; }
    }
  },
  aiAwake() { return this.humansOnline() && this.usageLevel() < 1; },
  aiCmd(p, conn, t, m, now) {
    const fn = this['c_' + t];
    const r = fn ? fn.call(this, p, { t, ...m }, now, conn) : '없는 명령';
    return typeof r === 'string' ? r : null;
  },
  // 걷기: A* 길을 찾아 꼭짓점마다 한 구간씩
  aiWalk(p, conn, x, y, now) {
    const s = p.ai, pos = posAt(conn.att.mv, now);
    ({ x, y } = freeNear(x, y));   // 분수·노점 안을 목표로 잡지 않게
    if ((s.stuck || 0) > 2) { s.jit = { x: (Math.random() - 0.5) * 5, y: (Math.random() - 0.5) * 5 }; s.stuck = 0; s.path = null; }
    if (s.jit) { x += s.jit.x; y += s.jit.y; }
    if (!s.path || !s.goal || Math.hypot(s.goal.x - x, s.goal.y - y) > 0.5 || !s.path.length) {
      s.goal = { x, y };
      s.path = findPath(pos.x, pos.y, x, y, 4000);
      if (!s.path.length) s.path = [{ x, y }];
    }
    let wp = s.path[0];
    if (Math.hypot(wp.x - pos.x, wp.y - pos.y) < 0.3 && s.path.length > 1) { s.path.shift(); wp = s.path[0]; }
    const to = clipMove(pos.x, pos.y, wp.x, wp.y);
    if (Math.hypot(to.x - pos.x, to.y - pos.y) < 0.2) { s.path = null; s.stuck = (s.stuck || 0) + 1; } else if (Math.hypot(to.x - x, to.y - y) < 1.5) s.jit = null;
    conn.att.mv = { fx: pos.x, fy: pos.y, tx: to.x, ty: to.y, t0: now, sp: PLAYER.speed };
    this.broadcast({ t: 'mv', id: p.id, mv: conn.att.mv }, p.id);
    s.next = now + Math.max(500, Math.min(Math.hypot(to.x - pos.x, to.y - pos.y) / PLAYER.speed * 1000 + 50, 6000));
    if (Math.hypot(to.x - wp.x, to.y - wp.y) < 0.05 && s.path && s.path.length > 1) s.path.shift();
    return Math.hypot(to.x - x, to.y - y);
  },
  // 시장 근처(townR 안) 공용 땅의 캘 곳
  aiFindNode(p, conn, kinds, now) {
    const pos = posAt(conn.att.mv, now);
    let best = null, bd = 1e9;
    const cx0 = Math.floor(CENTER.x / C), cy0 = Math.floor(CENTER.y / C);
    for (let cy = cy0 - 1; cy <= cy0 + 1; cy++) for (let cx = cx0 - 1; cx <= cx0 + 1; cx++) {
      if (cx < 0 || cy < 0 || cx >= CHUNKS_PER_ROW || cy >= CHUNKS_PER_ROW) continue;
      for (const n of chunk(cx, cy).nodes) {
        if (!kinds.includes(n.kind) || Math.hypot(n.x - CENTER.x, n.y - CENTER.y) > AI.townR) continue;
        const d = Math.hypot(n.x - pos.x, n.y - pos.y) + Math.random() * 4;
        if (d >= bd || this.nodeGone(n.id) || this.nodeState(n.id, now).a < 5 || !this.canGatherNode(p, n)) continue;
        bd = d; best = n;
      }
    }
    return best;
  },
  aiThink(p, conn, now) {
    const s = p.ai;
    if (!conn) return;
    s.next = now + AI.thinkMs;
    if (conn.att.g) {
      const got = (now - conn.att.g.t0) / 1000;
      if (bagN(p.bag) + got * 1.2 >= AI.bagFill || got > 30) { this.aiCmd(p, conn, 'stop', {}, now); s.st = 'sell'; }
      return;
    }
    if (s.st === 'idle') s.st = bagN(p.bag) >= AI.bagFill ? 'sell' : Math.random() < 0.25 ? 'stroll' : 'gather';
    if (s.st === 'sell') {
      if (!this.atMarket(p, now)) { const a = (p.id.charCodeAt(p.id.length - 1) % 12) / 12 * Math.PI * 2; this.aiWalk(p, conn, CENTER.x + Math.cos(a) * 5, CENTER.y + Math.sin(a) * 5, now); return; }
      for (const k of RES_KEYS) if (p.bag[k]) this.aiCmd(p, conn, 'sell', { res: k, n: p.bag[k] }, now);
      s.st = Math.random() < 0.5 ? 'stroll' : 'gather';
      return;
    }
    if (s.st === 'stroll') {
      // 마을 안을 거닐다가 잠깐 서 있기
      if (!s.walkTo) { const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * (TOWN_R - 4); s.walkTo = { x: CENTER.x + Math.cos(a) * r, y: CENTER.y + Math.sin(a) * r }; }
      const left = this.aiWalk(p, conn, s.walkTo.x, s.walkTo.y, now);
      if (left < 1.2) { s.walkTo = null; s.st = 'idle'; s.next = now + 3000 + Math.random() * 6000; }
      return;
    }
    // 캐기
    let nd = s.nodeObj && !this.nodeGone(s.nodeObj.id) && this.nodeState(s.nodeObj.id, now).a >= 3 ? s.nodeObj : null;
    if (!nd) { nd = this.aiFindNode(p, conn, ROLE_NODES[s.role] || ['tree', 'rock'], now) || this.aiFindNode(p, conn, ['tree', 'rock', 'coal', 'ore'], now); s.nodeObj = nd; }
    if (!nd) { s.st = 'stroll'; return; }
    const q = posAt(conn.att.mv, now), d = Math.hypot(nd.x - q.x, nd.y - q.y);
    if (d > PLAYER.gatherRange) {
      const ux = (q.x - nd.x) / (d || 1), uy = (q.y - nd.y) / (d || 1);
      this.aiWalk(p, conn, nd.x + ux * 1.1, nd.y + uy * 1.1, now);
      if ((s.stuck || 0) > 2) s.nodeObj = null;
      return;
    }
    const err = this.aiCmd(p, conn, 'gather', { node: nd.id }, now);
    if (err) { s.nodeObj = null; if (err.includes('가방')) s.st = 'sell'; }
    s.next = now + 3000;
  },
};
export { NODES };
