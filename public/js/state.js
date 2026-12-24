// 클라이언트 상태: 서버가 보낸 메시지를 반영한다. (판정은 모두 서버)
import { hasPerm } from '../shared/perms.js';
import { NODES, VERSION } from '../shared/data.js';
import { nodeById, setNodeGone, setFortDown, parcelIndex, setMachineAt, parcelOrigin, addPlanted, removePlanted, plantedIds, setFilled } from '../shared/world.js';

export const S = {
  you: null, self: null, offset: 0, steerUntil: 0, me: null, nx: null, slow: false,
  players: new Map(), nations: new Map(), parcels: new Map(), nodes: new Map(),
  forts: [], marches: new Map(), trades: new Map(), armies: new Map(), shots: [], feed: [],
  ports: {},   // 섬 번호 → 항구 단계
  placed: new Map(),   // 놓은 나무·광맥 id → { k, by }
  ver: 0, nodeVer: 0, plantVer: 0, dirtyTiles: [], parcelVer: 0, inside: null,
  listeners: [],
};

export const now = () => Date.now() + S.offset;
export function on(fn) { S.listeners.push(fn); }
function emit(msg) { for (const f of S.listeners) f(msg); }

setFortDown((id) => { const f = S.forts.find((q) => q.id === id); return !!f && f.down > now(); });
setNodeGone((id) => { const st = S.nodes.get(id); return !!(st && st.g); });
// 공장 기계 칸은 못 지나감 (서버와 같은 규칙)
setMachineAt((x, y) => {
  const i = parcelIndex(x, y), v = S.parcels.get(i);
  if (!v || !v.fx || !v.fx.m || !v.fx.m.length) return false;
  const o = parcelOrigin(i), lx = Math.floor(x - o.x), ly = Math.floor(y - o.y);
  return v.fx.m.some((mm) => mm[0] === lx && mm[1] === ly && mm[2] !== 'field' && mm[2] !== 'rail');
});
// 내 직급으로 할 수 있는 일 (서버가 다시 판정)
export const myCan = (k) => !!(S.me && !S.me.sl && hasPerm(myNation(), S.you, S.me.fame, k));
export function myNation() { return S.me && S.me.n ? S.nations.get(S.me.n) : null; }
// 그 나라 사람 중 지금 접속한 수 (AI 제외) — 접속자 목록은 서버가 보낸 것
export function onlineOf(nid) { let k = 0; for (const p of S.players.values()) if (p.n === nid && !p.ai) k++; return k; }
export function nodeAmount(id) {
  const nd = nodeById(id);
  if (!nd) return 0;
  const def = NODES[nd.kind];
  const st = S.nodes.get(id);
  if (!st) return def.max;
  if (st.g) return 0;
  return Math.min(def.max, st.a + def.regen * (now() - st.t) / 1000);
}

export function apply(m) {
  switch (m.t) {
    case 'welcome': {
      // 새 버전이 배포됐는데 옛 화면이 남아 있으면 한 번만 새로고침 (무한 반복 방지)
      if (m.ver && m.ver !== VERSION) {
        let done = null; try { done = sessionStorage.getItem('eo_reload'); } catch (e) {}
        if (done !== m.ver) { try { sessionStorage.setItem('eo_reload', m.ver); } catch (e) {} location.reload(); return; }
      }
      S.you = m.you;
      S.offset = m.now - Date.now();
      S.me = m.me;
      S.nx = m.nx || null;
      S.slow = m.slow;
      S.players.clear();
      for (const p of m.players) S.players.set(p.id, p);
      S.nations.clear();
      for (const n of m.nations) S.nations.set(n.id, n);
      S.parcels.clear();
      for (const [i, v] of m.parcels) { S.parcels.set(i, v); if (v.fill && setFilled(i)) S.dirtyTiles.push(i); }
      S.nodes.clear();
      for (const id of plantedIds()) if (removePlanted(id)) S.plantVer++;   // 다시 접속: 그 사이 철거된 것 정리
      S.placed.clear();
      for (const [id, a, t, g, pl, by] of m.nodes) { if (pl && !g) { S.placed.set(id, { k: pl, by }); if (addPlanted(id, pl)) S.plantVer++; } S.nodes.set(id, g ? { a, t, g } : { a, t }); }
      S.forts = m.forts;
      S.ports = m.ports || {};
      S.marches.clear();
      for (const mr of m.marches) S.marches.set(mr.id, mr);
      S.armies.clear();
      for (const a of m.armies || []) S.armies.set(a.id, a);
      S.nodeVer++; S.parcelVer++;
      break;
    }
    case 'pl': S.players.set(m.p.id, { ...(S.players.get(m.p.id) || {}), ...m.p }); break;
    case 'bye': S.players.delete(m.id); break;
    case 'ports': S.ports = m.ports; break;
    case 'ride': { const p = S.players.get(m.id); if (p) p.rk = m.k; break; }
    case 'mv': {
      const p = S.players.get(m.id);
      // 내 이동은 브라우저가 이미 처리 중이다 → 서버가 되돌려 보낸 내 이동은 잠시 무시 (되감김 방지)
      if (m.id === S.you && performance.now() < S.steerUntil) break;
      if (p) { p.mv = m.mv; p.g = null; if (m.tp) p.sx = undefined; }
      break;
    }
    case 'fix': { const p = S.players.get(S.you); S.steerUntil = 0; if (p) { p.mv = m.mv; p.g = null; if (m.tp) p.sx = undefined; } break; }
    case 'g': { const p = S.players.get(m.id); if (p) { p.g = m.node; if (m.mv) p.mv = m.mv; } break; }
    case 'me': S.me = m; { const p = S.players.get(m.id); if (p) p.n = m.n; } if (!m.n) S.nx = null; break;
    case 'nat': S.nations.set(m.n.id, m.n); for (const mem of m.n.mem) { const p = S.players.get(mem.id); if (p) p.n = m.n.id; } break;
    case 'natdel': S.nations.delete(m.id); break;
    case 'nx': S.nx = m; break;
    case 'home': if (S.me) S.me.home = m.home; break;
    case 'out': { const p = S.players.get(S.you); if (p && m.mv) { p.mv = m.mv; p.sx = undefined; } S.steerUntil = 0; break; }
    case 'pc': if (m.v) S.parcels.set(m.i, m.v); else S.parcels.delete(m.i); if (m.v && m.v.fill && setFilled(m.i)) S.dirtyTiles.push(m.i); S.parcelVer++; break;
    case 'nd':
      if (m.rm) { removePlanted(m.id); S.placed.delete(m.id); if (m.g) S.nodes.set(m.id, { a: 0, t: m.at, g: 1 }); else S.nodes.delete(m.id); S.plantVer++; S.nodeVer++; break; }
      if (m.pl) { removePlanted(m.id); addPlanted(m.id, m.pl); S.placed.set(m.id, { k: m.pl, by: m.by }); S.plantVer++; }
      S.nodes.set(m.id, m.g ? { a: 0, t: m.at, g: 1 } : { a: m.a, t: m.at }); S.nodeVer++; break;
    case 'clear':   // 🚜 굴착기: 심은 것은 치우고, 자연 나무·바위는 없어진 것으로
      for (const id of m.rm) { removePlanted(id); S.placed.delete(id); S.nodes.delete(id); }
      for (const id of m.gone) S.nodes.set(id, { a: 0, t: m.at, g: 1 });
      S.plantVer++; S.nodeVer++; break;   // 보이는 목록을 다시 만든다 (안 그러면 그루터기가 남음)
    case 'mr': S.marches.set(m.m.id, m.m); break;
    case 'mrdel': S.marches.delete(m.id); break;
    case 'ar': { const o = S.armies.get(m.a.id); if (o) { m.a.sx = o.sx; m.a.sy = o.sy; m.a.prevU = o.u; } m.a.recv = performance.now(); S.armies.set(m.a.id, m.a); break; }
    case 'ardel': S.armies.delete(m.id); break;
    case 'shot': S.shots.push({ ...m, at: performance.now() }); if (S.shots.length > 40) S.shots.shift(); break;
    case 'fort': { const f = S.forts.find((x) => x.id === m.id); if (f) f.down = m.down; S.parcelVer++; break; }
    case 'trade': S.trades.set(m.o.id, m.o); break;
    case 'tradeend': S.trades.delete(m.id); break;
    case 'full': break;
    default: break;
  }
  S.ver++;
  emit(m);
}
