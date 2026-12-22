import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { RES, NATMARKET, LAND, BUILDINGS } from '../public/shared/data.js';
import { setup } from './helpers.js';

function buyable(game, n = 2) {
  const out = [];
  for (let i = 0; i < W.PARCELS_PER_ROW * W.PARCELS_PER_ROW && out.length < n; i++) if ((W.parcelInfo(i).buyable && !W.parcelInfo(i).res) && !game.parcels.has(i)) out.push(i);
  return out;
}
function world() {
  const t = setup();
  const { game, join } = t;
  const e = join('황제님'), a = join('백성갑'), o = join('외부인');
  const [pi, pj] = buyable(game, 2);
  const n = { id: 'nM', name: '시장국', emperor: e.p.id, members: [e.p.id, a.p.id], wars: {}, peace: {}, color: '#fff', gold: 0, stock: { plank: 50, stone: 20 }, capital: pi, garrison: {}, train: [], open: true, req: {} };
  game.nations.set('nM', n);
  e.p.nation = 'nM'; a.p.nation = 'nM';
  game.parcels.set(pi, { o: 'n:nM', b: [{ k: 'shop', lv: 1, done: 0 }, null, null, null] });
  game.parcels.set(pj, { o: 'n:nM', b: [null, null, null, null] });
  return { ...t, e, a, o, n, pi, pj };
}
const tick = (t) => t.clock.advance(1100);

test('나라 시장: 상점 근처에서 국고 재료 사기, 황제 가격, 회원 매물', () => {
  const t = world(); const { e, a, n, pi, teleport, game } = t;
  teleport(a, 5, 5);
  a.p.gold = 1000;
  a.send({ t: 'natbuyres', res: 'plank', n: 10 });
  assert.ok(a.conn.errs().some((x) => x.includes('가까이')));
  const c = W.slotCenter(pi, 0); teleport(a, c.x, c.y + 3); teleport(e, c.x, c.y + 3);
  tick(t); a.send({ t: 'natbuyres', res: 'plank', n: 10 });
  const pr = Math.round(RES.plank.buy * NATMARKET.defaultRate);
  assert.equal(a.p.bag.plank, 10);
  assert.equal(a.p.gold, 1000 - 10 * pr);
  assert.equal(n.gold, 10 * pr);
  assert.equal(n.stock.plank, 40);
  tick(t); a.send({ t: 'natprice', res: 'plank', price: 0 });
  assert.ok(a.conn.errs().some((x) => x.includes('황제만')));
  e.send({ t: 'natprice', res: 'plank', price: 0 });
  tick(t); a.send({ t: 'natbuyres', res: 'plank', n: 1 });
  assert.ok(a.conn.errs().some((x) => x.includes('팔지 않는')));
  // 회원 매물
  a.p.bag.wood = 8;
  tick(t); a.send({ t: 'natorder', res: 'wood', n: 5, price: 4 });
  assert.equal(a.p.bag.wood, 3);
  const id = n.ord[0].id;
  e.p.gold = 100;
  e.send({ t: 'natfill', id, n: 3 });
  assert.equal(e.p.bag.wood, 3);
  assert.equal(e.p.gold, 88);
  assert.equal(n.ord[0].n, 2);
  tick(t); a.send({ t: 'natcancel', id });
  assert.equal(a.p.bag.wood, 5);
  assert.equal(n.ord.length, 0);
  void game;
});

test('나라 땅 분양·개인 건물·회수, 나라 안 경매', () => {
  const t = world(); const { e, a, o, n, pj, teleport, game, clock } = t;
  a.send({ t: 'natlist', i: pj, price: 100 });
  assert.ok(a.conn.errs().some((x) => x.includes('황제만')));
  e.send({ t: 'natlist', i: pj, price: 100 });
  assert.equal(game.parcels.get(pj).ns, 100);
  a.p.gold = 500; a.p.bag = { wood: 100, stone: 100 };
  a.send({ t: 'natbuyland', i: pj });
  assert.equal(game.parcels.get(pj).h.p, a.p.id);
  assert.equal(a.p.gold, 400); assert.equal(n.gold, 100);
  // 보유자는 자기 재료로 집을 짓는다, 황제도 남의 분양지엔 못 짓는다
  const c = W.slotCenter(pj, 0); teleport(a, c.x, c.y + 2); teleport(e, c.x, c.y + 2);
  tick(t); a.send({ t: 'build', i: pj, s: 0, k: 'house' });
  assert.equal(game.parcels.get(pj).b[0].own, a.p.id);
  assert.equal(a.p.bag.wood, 70);
  tick(t); a.send({ t: 'build', i: pj, s: 1, k: 'sawmill' });
  assert.ok(a.conn.errs().some((x) => x.includes('집·상점·주점')));
  e.p.fame = 999;
  tick(t); e.send({ t: 'build', i: pj, s: 1, k: 'house' });
  assert.ok(e.conn.errs().some((x) => x.includes('분양받은')));
  tick(t); e.send({ t: 'demolish', i: pj, s: 0 });
  assert.ok(game.parcels.get(pj).b[0], '황제도 개인 건물은 철거 못 함');
  // 회수: 산 값을 국고에서 돌려줌, 건물은 나라 것
  tick(t); e.send({ t: 'natreclaim', i: pj });
  assert.equal(a.p.gold, 500); assert.equal(n.gold, 0);
  assert.equal(game.parcels.get(pj).h, undefined);
  assert.equal(game.parcels.get(pj).b[0].own, undefined);
  // 나라 안 경매
  tick(t); e.send({ t: 'natauction', i: pj, start: 50, min: 10 });
  o.p.gold = 999;
  o.send({ t: 'bid', i: pj, amt: 60 });
  assert.ok(o.conn.errs().some((x) => x.includes('그 나라 사람만')));
  tick(t); a.send({ t: 'bid', i: pj, amt: 50 });
  assert.equal(a.p.gold, 450);
  clock.advance(11 * 60000);
  game.processDue(clock.now);
  assert.equal(game.parcels.get(pj).h.p, a.p.id);
  assert.equal(game.parcels.get(pj).o, 'n:nM', '땅 주인은 여전히 나라');
  assert.equal(n.gold, 50);
  // 나라를 떠나면 분양지는 나라로
  tick(t); a.send({ t: 'leave' });
  assert.equal(game.parcels.get(pj).h, undefined);
  void LAND;
});

test('황제는 국고 골드를 꺼내고, 시장에서 국고로 살 수 있다', async () => {
  const { setup } = await import('./helpers.js');
  const W = await import('../public/shared/world.js');
  const { NATION, RES } = await import('../public/shared/data.js');
  const t = setup(); const { game, join, teleport } = t;
  const a = join('국고왕'), b = join('백성');
  let pi = 0; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res)) pi++;
  const c = W.parcelCenter(pi); teleport(a, c.x, c.y); a.p.gold = 1000; a.send({ t: 'land', i: pi });
  Object.assign(a.p.bag, NATION.foundCost); a.send({ t: 'found', name: '돈나라', i: pi });
  const n = game.nations.get(a.p.nation); n.gold = 500;
  b.send({ t: 'join', n: n.id });
  b.send({ t: 'treaswd', gold: 10 });
  assert.equal(n.gold, 500, '백성은 못 꺼냄');
  const g0 = a.p.gold;
  a.send({ t: 'treaswd', gold: 200 });
  assert.equal(n.gold, 300); assert.equal(a.p.gold, g0 + 200);
  assert.ok(b.conn.out.some((o) => o.t === 'msg' && o.m.includes('꺼냈')), '백성에게 알림');
  teleport(a, W.CENTER.x, W.CENTER.y + 3);
  a.send({ t: 'treasbuy', res: 'stone', n: 10 });
  assert.equal(n.stock.stone, 10); assert.equal(n.gold, 300 - 10 * RES.stone.buy);
});

test('황제는 국고 자원을 꺼내고, 백성을 추방할 수 있다', async () => {
  const { setup } = await import('./helpers.js');
  const W = await import('../public/shared/world.js');
  const { NATION } = await import('../public/shared/data.js');
  const t = setup(); const { game, join, teleport } = t;
  const a = join('자원왕'), b = join('쫓겨날');
  let pi = 0; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res)) pi++;
  const c = W.parcelCenter(pi); teleport(a, c.x, c.y); a.p.gold = 1000; a.send({ t: 'land', i: pi });
  Object.assign(a.p.bag, NATION.foundCost); a.send({ t: 'found', name: '자원나라', i: pi });
  const n = game.nations.get(a.p.nation); n.stock.iron = 50; a.p.bag = {};
  a.send({ t: 'treaswd', res: 'iron', n: 20 });
  assert.equal(n.stock.iron, 30); assert.equal(a.p.bag.iron, 20);
  b.send({ t: 'join', n: n.id });
  assert.equal(b.p.nation, n.id);
  b.send({ t: 'kick', p: a.p.id });
  assert.equal(a.p.nation, n.id, '백성은 추방 못 함');
  a.send({ t: 'kick', p: b.p.id });
  assert.equal(b.p.nation, null); assert.ok(!n.members.includes(b.p.id));
});

test('나라 땅 건설: 상점 30칸 안이면 모자란 재료를 사서 짓는다', () => {
  const t = world(); const { e, n, pi, game, teleport } = t;
  const c = W.slotCenter(pi, 1);
  n.stock = { plank: 5 }; n.gold = 0; e.p.gold = 1000;
  teleport(e, c.x, c.y);
  const cost = BUILDINGS.barracks.cost, need = (cost.plank - 5) * RES.plank.buy + cost.stone * RES.stone.buy;
  const build = () => { tick(t); e.send({ t: 'build', i: pi, s: 1, k: 'barracks', size: '1' }); };
  build();
  assert.ok(e.conn.errs().at(-1).includes('골드가 부족'), e.conn.errs().join('/'));
  assert.equal(n.stock.plank, 5, '못 사면 아무것도 안 씀');
  n.gold = need + 7;
  // 상점이 30칸보다 멀면 자동 구매 없음
  const shop = game.parcels.get(pi).b; game.parcels.get(pi).b = [null, null, null, null];
  build();
  assert.ok(e.conn.errs().at(-1).includes('국고에'));
  game.parcels.get(pi).b = shop;
  build();
  assert.equal(game.parcels.get(pi).b[1].k, 'barracks', e.conn.errs().join('/'));
  assert.equal(n.gold, 7);
  assert.equal(n.stock.plank, 0);
  assert.equal(e.p.gold, 1000, '나라 건물은 국고 돈');
});

test('나라 땅의 내 건물: 국고에서 먼저 사고 나머지는 시장 값, 내 골드로', () => {
  const t = world(); const { a, n, pi, game, teleport } = t;
  const c = W.slotCenter(pi, 1);
  game.parcels.get(pi).h = { p: a.p.id, pn: '백성갑', pr: 1 };
  n.stock = { plank: 3 }; n.gold = 0; a.p.bag = {}; a.p.gold = 5000;
  teleport(a, c.x, c.y);
  tick(t); a.send({ t: 'build', i: pi, s: 1, k: 'house', size: '1' });
  const cost = BUILDINGS.house.cost;
  let pay = 0, nat = 0;
  for (const [r, v] of Object.entries(cost)) { const k = Math.min(v, n0(r)); nat += k * Math.round(RES[r].buy * NATMARKET.defaultRate); pay += (v - k) * RES[r].buy; }
  function n0(r) { return r === 'plank' ? 3 : 0; }
  assert.equal(game.parcels.get(pi).b[1].k, 'house', a.conn.errs().join('/'));
  assert.equal(a.p.gold, 5000 - nat - pay);
  assert.equal(n.gold, nat, '국고에서 산 값만 국고로');
});

test('나라 땅 공장 기계: 상점 30칸 안이면 모자란 재료를 국고에서 사서 놓는다', () => {
  const t = world(); const { e, n, pi, game, teleport } = t;
  const plain = (i) => { const o = W.parcelOrigin(i); const k = W.tileAt(o.x + 5.5, o.y + 5.5); return k !== W.T.WATER && k !== W.T.MOUNT && !W.nodeAtTile(o.x + 5, o.y + 5) && !W.nodeAtTile(o.x + 5, o.y + 6); };
  assert.ok(plain(pi));
  const c = W.parcelCenter(pi); teleport(e, c.x, c.y);
  e.p.bag = {}; e.p.gold = 1000; n.stock = { plank: 10 }; n.gold = 0;
  tick(t); e.send({ t: 'fxput', i: pi, x: 5, y: 5, k: 'belt', d: 0 });
  assert.ok(game.parcels.get(pi).fx, e.conn.errs().join('/') + ' dist ' + Math.hypot(W.slotCenter(pi, 0).x - c.x, W.slotCenter(pi, 0).y - c.y));
  assert.equal(game.parcels.get(pi).fx.m.length, 1, e.conn.errs().join('/'));
  const nat = Math.round(RES.plank.buy * NATMARKET.defaultRate);
  assert.equal(e.p.gold, 1000 - nat - RES.iron.buy);
  assert.equal(n.stock.plank, 9);
  assert.equal(n.gold, nat);
  game.parcels.get(pi).b = [null, null, null, null];
  tick(t); e.send({ t: 'fxput', i: pi, x: 5, y: 6, k: 'belt', d: 0 });
  assert.equal(game.parcels.get(pi).fx.m.length, 1, '상점이 없으면 안 됨');
});
