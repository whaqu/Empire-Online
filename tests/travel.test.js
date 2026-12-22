import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAYER, RIDE, PORT, HORSE, ISLANDS, NATION } from '../public/shared/data.js';
import * as W from '../public/shared/world.js';
import { CENTER, tileAt, T, walkable, parcelIndex, parcelInfo, resetPlanted } from '../public/shared/world.js';
import { MERCHANT, harborList, speedAt, restedStamina, portLandOf } from '../public/shared/travel.js';
import { setup } from './helpers.js';

test('항구 자리: 섬마다 하나, 살 수 있는 땅이고 뱃길은 모두 바다 위', () => {
  const hs = harborList();
  assert.equal(hs.length, ISLANDS.length);
  for (const h of hs) {
    assert.ok(parcelInfo(h.parcel).buyable, h.name);
    assert.notEqual(tileAt(h.main.x, h.main.y), T.WATER);
    for (let k = 0; k <= 1; k += 0.01) assert.equal(tileAt(h.isleSea.x + (h.mainSea.x - h.isleSea.x) * k, h.isleSea.y + (h.mainSea.y - h.isleSea.y) * k), T.WATER, h.name);
  }
});

function rider() {
  resetPlanted();
  const env = setup(), a = env.join('기수');
  a.p.gold = 5000;
  env.teleport(a, MERCHANT.x, MERCHANT.y + 2); env.clock.advance(1100);
  a.send({ t: 'horsebuy', k: 'horse' }); env.clock.advance(1100);
  return { ...env, a };
}

test('마차 상인: 말을 사야 마차를 살 수 있고, 멀면 못 산다', () => {
  assert.ok(!walkable(MERCHANT.x, MERCHANT.y), '상인 가판은 통과 못 함');
  const { a, teleport, clock } = rider();
  assert.equal(a.p.ride, 'horse'); assert.equal(a.p.gold, 5000 - RIDE.horse.cost);
  teleport(a, CENTER.x + 60, CENTER.y); clock.advance(1100);
  a.send({ t: 'horsebuy', k: 'cart' });
  assert.equal(a.p.ride, 'horse');
  teleport(a, MERCHANT.x, MERCHANT.y + 2); clock.advance(1100);
  a.send({ t: 'horsebuy', k: 'cart' });
  assert.equal(a.p.ride, 'cart');
});

test('말: 타면 빠르고, 체력이 다하면 내려서 쉬며, 먹이를 주면 빨리 찬다', () => {
  const { a, game, clock } = rider();
  a.send({ t: 'mount', on: 1 });
  assert.ok(a.p.mount);
  assert.equal(game.moveSpeed(a.p, a.conn.att.mv.tx, a.conn.att.mv.ty), PLAYER.speed * RIDE.horse.speed);
  a.p.hs = 0.5;
  const pos = { x: a.conn.att.mv.tx, y: a.conn.att.mv.ty };
  game.rideDrain(a.p, a.conn, { x: pos.x + 3, y: pos.y }, clock.now);
  assert.equal(a.p.mount, false);
  clock.advance(1100); a.send({ t: 'mount', on: 1 });
  assert.equal(a.p.mount, false, '지치면 못 탐');
  const before = game.stamina(a.p, clock.now);
  a.p.bag.bread = 1; a.send({ t: 'feed', res: 'bread' });
  assert.equal(a.p.bag.bread, undefined);
  clock.advance(HORSE.feedSec * 1000);
  const fed = game.stamina(a.p, clock.now) - before;
  assert.ok(Math.abs(fed - HORSE.feedSec * HORSE.feedMult * RIDE.horse.stamina / RIDE.horse.restSec) < 5, '먹이 = 4배');
  clock.advance(RIDE.horse.restSec * 1000);
  assert.equal(game.stamina(a.p, clock.now), RIDE.horse.stamina);
  assert.equal(restedStamina('horse', 0, 0, 0, RIDE.horse.restSec * 500), RIDE.horse.stamina / 2);
});

test('말 출입 금지: 금지한 남의 땅에서만 걸음 속도', () => {
  const parcels = new Map(), nations = new Map([['n1', { nr: 1 }]]);
  const x = 300.5, y = 300.5, i = parcelIndex(x, y);
  const sp = () => speedAt('horse', x, y, 'me', null, parcels, nations);
  const fast = PLAYER.speed * RIDE.horse.speed;
  if (tileAt(x, y) === T.WATER) return;
  assert.equal(sp(), fast);
  parcels.set(i, { o: 'p:other' }); assert.equal(sp(), fast, '설정 안 하면 자유');
  parcels.set(i, { o: 'p:other', nr: 1 }); assert.equal(sp(), PLAYER.speed);
  parcels.set(i, { o: 'n:n1' }); assert.equal(sp(), PLAYER.speed);
  assert.equal(speedAt('horse', x, y, 'me', 'n1', parcels, nations), fast, '우리 나라는 가능');
});

test('항구: 항구 땅을 가진 나라가 국고로 짓고, 배를 타면 건너편에 내린다', () => {
  resetPlanted();
  const { game, join, teleport, clock } = setup();
  const a = join('선장'), h = harborList()[0];
  const n = { id: 'nP', name: '항구국', emperor: a.p.id, members: [a.p.id], wars: {}, peace: {}, color: '#fff', gold: 2000, stock: { wood: 200, stone: 100 }, garrison: {}, created: 0, capital: h.parcel };
  for (const k of ['soldier', 'archer', 'cavalry', 'navy', 'siege']) n.garrison[k] = 0;
  game.nations.set(n.id, n); a.p.nation = n.id; game.settleNation = () => {};
  teleport(a, h.isle.x, h.isle.y); clock.advance(1100);
  a.send({ t: 'sail', k: 0 });
  assert.ok(a.conn.errs().some((x) => x.includes('항구가 없')));
  a.send({ t: 'port', k: 0 });
  assert.equal(game.portLevel(0), 0, '땅이 없으면 못 지음');
  game.parcels.set(h.parcel, { o: 'n:nP', b: [null, null, null, null] });
  clock.advance(1100); a.send({ t: 'port', k: 0 });
  assert.equal(game.portLevel(0), 1);
  assert.equal(n.gold, 2000 - PORT.levels[0].gold); assert.equal(n.stock.wood, 100);
  clock.advance(1100); a.send({ t: 'sail', k: 0 });
  assert.ok(a.conn.att.sail);
  const dur = a.conn.att.sail.end - clock.now;
  clock.advance(1100); a.send({ t: 'move', x: h.isle.x, y: h.isle.y });
  assert.ok(a.conn.att.sail, '항해 중엔 못 움직임');
  clock.advance(dur); a.send({ t: 'dock' });
  assert.equal(a.conn.att.sail, null);
  assert.ok(Math.hypot(a.conn.att.mv.tx - h.main.x, a.conn.att.mv.ty - h.main.y) < 4, '육지 항구 도착');
  assert.ok(walkable(a.conn.att.mv.tx, a.conn.att.mv.ty));
});

test('섬 나라: 항구를 지으면 바다 건너 육지 항구 근처 땅을 살 수 있다', () => {
  const t = setup(); const { game, join, teleport } = t;
  const a = join('섬왕');
  const h = harborList()[0];
  const buy = (i) => { const c = W.parcelCenter(i); teleport(a, c.x, c.y); a.p.gold = 5000; a.conn.out.length = 0; a.send({ t: 'land', i }); return game.parcels.get(i); };
  assert.ok(buy(h.parcel), '섬 항구 땅');
  Object.assign(a.p.bag, NATION.foundCost);
  a.send({ t: 'found', name: '섬나라', i: h.parcel });
  const n = game.nations.get(a.p.nation);
  assert.ok(n);
  const main = W.parcelIndex(h.main.x, h.main.y);
  let near = null, far = null;
  for (let i = 0; i < W.PARCELS_PER_ROW ** 2; i++) {
    const info = W.parcelInfo(i), c = W.parcelCenter(i);
    if (!info.buyable || info.res || game.parcels.has(i) || W.islandAt(c.x, c.y)) continue;
    if (near === null && portLandOf(i, n.capital) === 0) near = i;
    if (far === null && portLandOf(i, n.capital) < 0) far = i;
  }
  assert.ok(near !== null && far !== null);
  assert.ok(!buy(near), '항구 짓기 전에는 못 산다');
  assert.ok(a.conn.errs().some((x) => x.includes('항구를 먼저')));
  game.meta.ports = { 0: 1 };
  assert.ok(buy(near), '항구를 지으면 산다');
  assert.equal(game.parcels.get(near).o, 'n:' + n.id);
  assert.ok(!buy(far), '항구에서 먼 곳은 여전히 못 산다');
});
