import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { walkinGeo, roomDims } from '../public/shared/interior.js';
import { setup } from './helpers.js';

function dryParcel() {
  const dry = (i) => { const o = W.parcelOrigin(i); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (W.tileAt(o.x + x + 0.5, o.y + y + 0.5) === W.T.WATER) return false; return true; };
  let pi = 0; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res) || !dry(pi)) pi++;
  return pi;
}

test('걸어 들어가는 집: 크기 고르기, 바깥벽 충돌·문, 나머지 칸 → 머리 칸, 넓히기, 철거', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const a = join('집짓기');
  const pi = dryParcel();
  game.parcels.set(pi, { o: 'p:' + a.p.id, b: [null, null, null, null] });
  const o = W.parcelOrigin(pi);
  teleport(a, o.x + 4, o.y + 4);
  a.p.bag = { wood: 200, stone: 200 };
  a.send({ t: 'build', i: pi, s: 0, k: 'house', size: 'h' });
  const pc = game.parcels.get(pi);
  assert.equal(pc.b[0].x.sz, 'h'); assert.equal(pc.b[1].k, 'part');
  assert.equal(a.p.bag.wood, 200 - 60, '가로 2칸은 재료 2배');
  pc.b[0].done = 0;
  const g = walkinGeo(pi, 0, pc.b[0]);
  assert.equal(W.walkable(g.cx, g.cy), false, '집 가운데는 막힘');
  assert.equal(W.walkable(g.cx + g.hw - 0.05, g.cy), false, '오른쪽 칸(나머지 칸)도 막힘');
  assert.equal(W.walkable(g.door.x, g.door.y + 0.3), true, '문 앞은 걸을 수 있음');
  // 문 앞에서 들어가기, 나머지 칸으로 들어가도 머리 칸
  teleport(a, g.door.x, g.door.y + 0.3);
  clock.advance(1100);
  a.send({ t: 'enter', i: pi, s: 1 });
  const inn = a.conn.last('in');
  assert.ok(inn && inn.s === 0 && inn.x.sz === 'h');
  assert.ok(inn.f.length >= 2, '기본 가구');
  // 증축: Lv2 → 세로로 한 필지 전체로 넓히기 (가구 좌표가 옮겨짐)
  pc.b[0].lv = 2;
  const bed0 = inn.f.find((it) => it[0] === 'bed');
  clock.advance(1100);
  a.send({ t: 'expand', kind: 'room', to: 'all' });
  assert.equal(pc.b[0].x.sz, 'all'); assert.equal(pc.b[2].k, 'part'); assert.equal(pc.b[3].k, 'part');
  const bed1 = pc.b[0].f.find((it) => it[0] === 'bed');
  const g2 = walkinGeo(pi, 0, pc.b[0]);
  assert.ok(Math.abs((g.cy + bed0[2] * g.K) - (g2.cy + bed1[2] * g2.K)) < 0.02, '침대가 세상에서 같은 자리에');
  assert.equal(roomDims('house', pc.b[0].x).D > 9, true);
  // 나가면 문 앞
  clock.advance(1100);
  a.send({ t: 'exit' });
  const mv = a.conn.last('out').mv;
  assert.ok(Math.abs(mv.tx - g2.door.x) < 0.01 && mv.ty > g2.door.y);
  // 나머지 칸에서 철거해도 전부 사라짐
  clock.advance(1100);
  a.send({ t: 'demolish', i: pi, s: 3 });
  assert.deepEqual(pc.b, [null, null, null, null]);
});

test('옛 집(크기 없음)은 시작할 때 1칸 걸어 들어가는 집으로 바뀐다', () => {
  const t = setup(); const { game, join, store } = t;
  const a = join('옛집주인');
  const pi = dryParcel();
  game.parcels.set(pi, { o: 'p:' + a.p.id, b: [{ k: 'house', lv: 1, done: 0, own: a.p.id, f: [['bed', -2.6, -2.6, 0, 0, 0], ['piano', 3, 3, 0, 0, 0]] }, null, null, null] });
  a.p.gold = 0;
  game.purgeLegacy();
  const b = game.parcels.get(pi).b[0];
  assert.equal(b.x.sz, '1');
  assert.ok(a.p.gold > 0, '안 맞는 가구 값 환급');
  void store;
});

test('황제는 나라 집을 돈 없이 내 집으로 쓰고, 궁전도 걸어 들어가는 건물', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const e = join('황제폐하');
  const pi = dryParcel();
  game.nations.set('nE', { id: 'nE', name: '제국', emperor: e.p.id, members: [e.p.id], wars: {}, peace: {}, color: '#fff', gold: 0, stock: {}, capital: pi, garrison: {}, train: [], open: true, req: {} });
  e.p.nation = 'nE';
  game.parcels.set(pi, { o: 'n:nE', b: [{ k: 'capital', lv: 1, done: 0 }, null, { k: 'house', lv: 1, done: 0 }, null] });
  game.purgeLegacy();
  const pc = game.parcels.get(pi);
  assert.equal(pc.b[0].x.sz, '1', '옛 궁전도 걸어 들어가는 건물로');
  assert.equal(pc.b[2].x.sz, '1');
  e.p.gold = 0;
  e.send({ t: 'rent', i: pi, s: 2, days: 1 });
  assert.equal(pc.b[2].rs[0].p, e.p.id); assert.equal(pc.b[2].rs[0].k, 'mate');
  assert.equal(e.p.gold, 0, '돈을 안 냄');
  const g = W.slotCenter(pi, 0);
  void g; void teleport; void clock;
});
