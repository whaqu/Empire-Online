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
