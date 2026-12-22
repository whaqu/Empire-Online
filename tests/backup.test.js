import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { openTables, runWorldOp, loadBackup, shiftTimes, WORLD_OP } from '../server/backup.js';
import { Game } from '../server/game.js';
import { PLAYER, NATION } from '../public/shared/data.js';
import * as W from '../public/shared/world.js';
import { setup, fakeConn, halfPalace } from './helpers.js';

function openDb() {
  const d = new DatabaseSync(':memory:');
  const db = {
    exec: (q, ...a) => { const st = d.prepare(q); return /^\s*SELECT/i.test(q) ? st.all(...a) : (st.run(...a), []); },
    tx: (fn) => { d.exec('BEGIN'); try { fn(); d.exec('COMMIT'); } catch (e) { d.exec('ROLLBACK'); throw e; } },
  };
  openTables(db);
  return db;
}
const kv = (db) => db.exec('SELECT k, v FROM kv ORDER BY k').map((r) => [r.k, r.v]);
const boot = (db, now) => { const store = { put: (k, v) => db.exec('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)', k, JSON.stringify(v)), del: (k) => db.exec('DELETE FROM kv WHERE k = ?', k) }; const g = new Game(store, kv(db).map(([k, v]) => [k, JSON.parse(v)])); g.strict = true; g.aiOff = true; g.now = now; return g; };

function world(db) {
  const t = setup(); const { game, store, join, teleport, clock } = t;
  const a = join('백업왕'), b = join('세입자');
  let pi = 1500; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res)) pi++;
  const c = W.parcelCenter(pi); teleport(a, c.x, c.y);
  a.p.gold = 5000; a.send({ t: 'land', i: pi }); Object.assign(a.p.bag, NATION.foundCost); a.send({ t: 'found', name: '옛나라', i: pi });
  const n = game.nations.get(a.p.nation); n.stock.wood = 123;
  halfPalace(game, pi);
  const s = game.parcels.get(pi).b.findIndex((x) => !x);
  game.parcels.get(pi).b[s] = { k: 'house', lv: 1, done: 0, x: { sz: '1' }, own: a.p.id, rs: [{ p: b.p.id, pn: '세입자', k: 'tenant', rent: 10, per: 1, next: clock.now + 3600e3 }] };
  b.p.gold = 1000; game.mark('pc:' + pi); game.mark('p:' + b.p.id); game.mark('p:' + a.p.id); game.mark('n:' + n.id); game.flush();
  for (const [k, v] of store.rows) db.exec('INSERT INTO kv (k, v) VALUES (?, ?)', k, JSON.stringify(v));
  return { t, a, b, n, pi, now: clock.now };
}

test('초기화: 전체를 백업하고, 계정(이름·비밀번호)만 남긴 새 세상. 두 번 실행되지 않는다', () => {
  const db = openDb(), w = world(db), before = kv(db);
  assert.equal(runWorldOp(db, { id: 'r1', kind: 'reset' }, w.now), true);
  assert.deepEqual(loadBackup(db, 'r1').rows, before, '백업 = 원본');
  const g = boot(db, w.now);
  assert.equal(g.nations.size, 0); assert.equal(g.parcels.size, 0);
  const conn = fakeConn();
  g.message(conn, JSON.stringify({ t: 'login', name: '백업왕', pw: 'pass1234' }), w.now + 1000);
  const p = g.players.get(conn.att.pid);
  assert.equal(p.id, w.a.p.id, '같은 계정으로 로그인'); assert.equal(p.gold, PLAYER.startGold); assert.equal(p.nation, null); assert.deepEqual(p.bag, {});
  const after = kv(db);
  assert.equal(runWorldOp(db, { id: 'r1', kind: 'reset' }, w.now + 5e6), false);
  assert.deepEqual(kv(db), after, '같은 작업은 다시 안 함');
});

test('복원: 옛 세상이 그대로 돌아오고, 지난 시간만큼 시각이 옮겨져 월세가 밀리지 않는다', () => {
  const db = openDb(), w = world(db);
  runWorldOp(db, { id: 'r1', kind: 'reset' }, w.now);
  const g1 = boot(db, w.now), c1 = fakeConn();
  g1.message(c1, JSON.stringify({ t: 'login', name: '새사람', pw: 'pass1234' }), w.now + 1000);   // 초기화 뒤 새 계정
  const later = w.now + 40 * 86400e3;
  assert.equal(runWorldOp(db, { id: 'back1', kind: 'restore', from: 'r1' }, later), true);
  const g = boot(db, later);
  assert.equal(g.nations.get(w.n.id).name, '옛나라'); assert.equal(g.nations.get(w.n.id).stock.wood, 123);
  assert.equal(g.parcels.get(w.pi).o, 'n:' + w.n.id);
  assert.ok([...g.players.values()].some((p) => p.name === '새사람'), '초기화 뒤 계정도 남음');
  const ten = [...g.players.values()].find((p) => p.name === '세입자');
  g.alarm(later + 1000); assert.equal(ten.gold, 1000, '밀린 월세 없음');
  g.alarm(later + 3601e3); assert.equal(ten.gold, 990, '남은 한 시간 뒤 정상 월세');
  assert.ok(loadBackup(db, 'back1').rows.length > 0, '복원 직전 세상도 백업됨');
});

test('백업이 없거나 깨졌으면 아무것도 바꾸지 않는다', () => {
  const db = openDb(), w = world(db), before = kv(db);
  const err = console.error; console.error = () => {};
  try {
    assert.equal(runWorldOp(db, { id: 'x', kind: 'restore', from: '없는것' }, w.now), false);
    db.exec('INSERT INTO backups (id, part, v) VALUES (?, 0, ?)', 'r9', '[]');   // 같은 이름이 이미 있음
    assert.equal(runWorldOp(db, { id: 'r9', kind: 'reset' }, w.now), false);
  } finally { console.error = err; }
  assert.deepEqual(kv(db), before);
});

test('큰 세상도 여러 조각으로 백업 (한글 포함, 조각마다 2MB 아래)', () => {
  const db = openDb();
  for (let i = 0; i < 700; i++) db.exec('INSERT INTO kv (k, v) VALUES (?, ?)', 'pc:' + i, JSON.stringify({ o: 'p:u1', b: [null, null, null, null], memo: '가나다라'.repeat(500) }));
  const before = kv(db);
  assert.ok(runWorldOp(db, { id: 'big', kind: 'reset' }, 1.8e12));
  assert.deepEqual(loadBackup(db, 'big').rows, before);
  for (const r of db.exec('SELECT v FROM backups')) assert.ok(Buffer.byteLength(r.v) < 2e6);
});

test('시각만 옮기고 다른 숫자는 그대로', () => {
  assert.deepEqual(shiftTimes({ gold: 99999, t: 1.8e12, m: [[1, 2, 'field', 0, 'wheat', 1.8e12]], done: 0 }, 5), { gold: 99999, t: 1.8e12 + 5, m: [[1, 2, 'field', 0, 'wheat', 1.8e12 + 5]], done: 0 });
  assert.ok(WORLD_OP === null || WORLD_OP.id);
});
