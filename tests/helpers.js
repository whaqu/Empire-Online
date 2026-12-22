import * as W from '../public/shared/world.js';
import { NATION } from '../public/shared/data.js';
import { Game } from '../server/game.js';

export function memStore() {
  const rows = new Map();
  let writes = 0;
  return {
    rows,
    get writes() { return writes; },
    put(k, v) { rows.set(k, JSON.parse(JSON.stringify(v))); writes++; },
    del(k) { rows.delete(k); writes++; },
  };
}

export function fakeConn() {
  const c = {
    out: [], att: {}, closed: null,
    send(o) { c.out.push(JSON.parse(JSON.stringify(o))); },
    saveAtt() {},
    close(code, reason) { c.closed = { code, reason }; },
    last(t) { for (let i = c.out.length - 1; i >= 0; i--) if (c.out[i].t === t) return c.out[i]; return null; },
    errs() { return c.out.filter((o) => o.t === 'err').map((o) => o.m); },
  };
  return c;
}

let tok = 0;
export function newToken() { tok++; return tok.toString(16).padStart(32, 'a'); }

export function setup() {
  const store = memStore();
  const game = new Game(store);
  game.strict = true;   // 명령 오류를 삼키지 않는다
  game.anyPower = true;   // 군사력 비슷해야 전쟁 (tests/defend.test.js 에서 따로 시험)
  game.aiOff = true;   // AI 주민은 따로 시험 (tests/ai.test.js)
  let now = 1_800_000_000_000;
  const clock = {
    get now() { return now; },
    advance(ms) { now += ms; },
  };
  function join(name, pw = 'pass1234') {
    const conn = fakeConn();
    game.message(conn, JSON.stringify({ t: 'login', name, pw }), now);
    const send = (m) => game.message(conn, JSON.stringify(m), now);
    return { conn, send, get p() { return game.players.get(conn.att.pid); } };
  }
  // 테스트용: 플레이어를 순간이동 (이동 명령 시간 계산 생략)
  function teleport(pl, x, y) {
    pl.conn.att.mv = { fx: x, fy: y, tx: x, ty: y, t0: now, sp: 4 };
  }
  return { game, store, clock, join, teleport, fakeConn };
}

// 나라에 접속 중인 백성을 k명 더한다 (접속 3명 이하 나라는 공격할 수 없다)
let cz = 0;
export function addCitizens(t, n, k) {
  for (let i = 0; i < k; i++) { const c = t.join('백성' + (++cz)); c.p.nation = n.id; n.members.push(c.p.id); }
}
// 신생 나라 보호 + 전쟁 준비 시간이 지나게
export function passShield(t) { t.clock.advance(NATION.shieldMin * 60000 + NATION.warDelaySec * 1000 + 1000); }
// 건국 궁전은 한 필지를 다 쓴다. 옆 칸에 다른 건물을 놓는 시험용으로 가로 2칸으로 줄인다
export function halfPalace(game, pi) { const b = game.parcels.get(pi).b; b[0].x = { sz: 'h' }; b[2] = b[3] = null; }

export function twoNations({ game, join, teleport }) {
  const mk = (name, nation, start) => {
    const pl = join(name);
    let pi = start; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res) || game.parcels.has(pi)) pi++;
    const c = W.parcelCenter(pi);
    teleport(pl, c.x, c.y);
    pl.p.gold = 5000;
    pl.send({ t: 'land', i: pi });
    Object.assign(pl.p.bag, NATION.foundCost);
    pl.send({ t: 'found', name: nation, i: pi });
    return { pl, pi, n: game.nations.get(pl.p.nation) };
  };
  return [mk('공격왕', '공격국', 1500), mk('수비왕', '수비국', 1700)];
}
