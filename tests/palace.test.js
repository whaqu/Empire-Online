import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, twoNations } from './helpers.js';
import * as W from '../public/shared/world.js';
import { findSite, coverOf } from '../public/shared/palace.js';
import { roomDims, checkLayout, walkBlocks, fixedOf } from '../public/shared/interior.js';
import { PALACE, WORLD } from '../public/shared/data.js';

const ROW = WORLD.size / WORLD.parcel;
const dry = (i) => { const o = W.parcelOrigin(i); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (W.tileAt(o.x + x, o.y + y) === W.T.WATER) return false; return true; };
// 물 없는 4×4 필지 빈 땅
function field(game) {
  for (let y = 8; y < ROW - 8; y++) for (let x = 8; x < ROW - 8; x++) {
    let ok = true;
    for (let dy = 0; dy < 4 && ok; dy++) for (let dx = 0; dx < 4 && ok; dx++) { const i = x + dx + (y + dy) * ROW; ok = !game.parcels.has(i) && dry(i); }
    if (ok) return x + y * ROW;
  }
  throw new Error('빈 땅 없음');
}
const give = (game, n, i) => game.parcels.set(i, { o: 'n:' + n.id, b: [null, null, null, null] });
function realm(t) {
  const [A] = twoNations(t), { game } = t, n = A.n;
  const base = field(game);
  for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) give(game, n, base + dx + dy * ROW);
  return { A, n, base };
}

test('건국 궁전은 한 필지 전체, 실내는 옥좌·기둥·갑옷으로 채워진다', () => {
  const t = setup(), [A] = twoNations(t);
  const b = t.game.parcels.get(A.pi).b;
  assert.equal(b[0].k, 'capital'); assert.equal(b[0].x.sz, 'all');
  const kinds = new Set(fixedOf('capital', b[0].x).map((q) => q.k));
  for (const k of ['throne', 'carpet', 'pillar', 'brazier', 'armor', 'banner']) assert.ok(kinds.has(k), k);
});

test('층마다 설치물이 서로·계단·옆 설치물과 겹치지 않고 방 안에 있다', () => {
  for (let lv = 1; lv <= 3; lv++) {
    const x = { sz: PALACE.tiers[lv].sz, fl: lv }, R = roomDims('capital', x), all = fixedOf('capital', x).filter((q) => !q.flat);
    for (const q of all) assert.ok(Math.abs(q.x) + q.w / 2 <= R.W / 2 + 1e-6 && Math.abs(q.z) + q.d / 2 <= R.D / 2 + 1e-6, `Lv${lv} ${q.k} 방 밖`);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if ((a.fl || 0) !== (b.fl || 0)) continue;
      assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 - 1e-6 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2 - 1e-6, `Lv${lv} ${a.k}·${b.k} 겹침`);
    }
    assert.ok(!checkLayout('capital', [], x).err);
    // 문에서 옥좌 앞까지 걸어갈 수 있다
    const blocks = walkBlocks('capital', x, [])[0];
    for (let z = R.D / 2 - 0.4; z > -R.D / 2 + 2.2; z -= 0.2) assert.ok(!blocks.some((q) => Math.abs(q.x) < q.w / 2 + 0.3 && Math.abs(q.z - z) < q.d / 2 + 0.3), `Lv${lv} 가운데 길 막힘 z=${z.toFixed(1)}`);
  }
});

test('업그레이드: 땅이 붙어 있어야 2층·2필지, 3층·4필지로 커지고 국고를 쓴다', () => {
  const t = setup(), { game, clock } = t;
  const [A] = twoNations(t), n = A.n;
  n.stock = { stone: 2000, plank: 2000, iron: 2000 };
  const lone = [A.pi - 1, A.pi + 1].filter((i) => game.parcels.has(i));
  assert.equal(lone.length, 0);
  A.pl.send({ t: 'upgrade', i: A.pi, s: 0 });
  assert.ok(A.pl.conn.errs().some((e) => e.includes('필지')), '혼자 떨어진 필지로는 못 올림');
  assert.equal(game.parcels.get(A.pi).b[0].lv, 1);

  const base = field(game);
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) give(game, n, base + dx + dy * ROW);
  clock.advance(1100);
  A.pl.send({ t: 'pmove', i: base }); clock.advance(PALACE.moveSec * 1000 + 100); game.alarm(clock.now);
  assert.equal(n.capital, base);
  A.pl.send({ t: 'upgrade', i: base, s: 0 });
  let head = game.parcels.get(n.capital).b[0];
  assert.equal(head.lv, 2); assert.equal(head.x.sz, 'p2'); assert.equal(head.x.fl, 2);
  assert.equal(n.stock.stone, 1850);
  assert.equal(game.parcels.get(coverOf(n.capital, 'p2')[1]).b.every((b) => b.k === 'wing' && b.pi === n.capital), true);
  clock.advance(PALACE.upgradeSec * 2000 + 100);
  A.pl.send({ t: 'upgrade', i: n.capital + 1, s: 2 });   // 날개 땅을 눌러도 궁전
  head = game.parcels.get(n.capital).b[0];
  assert.equal(head.lv, 3); assert.equal(head.x.sz, 'p4'); assert.equal(head.x.fl, 3);
  const cover = coverOf(n.capital, 'p4');
  assert.equal(cover.length, 4);
  for (const j of cover.slice(1)) assert.ok(game.parcels.get(j).b.every((b) => b && b.k === 'wing'));
  // 날개 땅은 벽이 있는 곳을 통과할 수 없고, 팔 수 없다
  const c = W.slotCenter(cover[3], 0);
  assert.ok(W.buildingAt(c.x, c.y), '날개 땅도 막힘');
  assert.ok(game.sellable(A.pl.p, cover[3]).err);
});

test('이사: 30초 뒤에 옮겨지고 가구도 함께 간다', () => {
  const t = setup(), { game, clock } = t;
  const { A, n, base } = realm(t);
  const old = A.pi;
  game.parcels.get(old).b[0].f = [['chair', 2, 2, 0, 0, 0]];
  A.pl.send({ t: 'pmove', i: base });
  assert.ok(n.move && n.move.at === clock.now + 30000);
  assert.equal(game.nextMove(), n.move.at);
  clock.advance(29000); game.alarm(clock.now);
  assert.equal(n.capital, old, '아직');
  clock.advance(1100); game.alarm(clock.now);
  assert.equal(n.capital, base); assert.equal(n.move, undefined);
  assert.equal(game.parcels.get(base).b[0].k, 'capital');
  assert.deepEqual(game.parcels.get(base).b[0].f, [['chair', 2, 2, 0, 0, 0]]);
  assert.ok(game.parcels.get(old).b.every((b) => !b), '옛 자리는 빈 땅');
});

test('이사: 황제만, 남의 땅·다른 건물 있는 땅은 안 되고, 그 사이 막히면 취소', () => {
  const t = setup(), { game, clock } = t;
  const { A, n, base } = realm(t);
  game.parcels.get(base).b[1] = { k: 'sawmill', lv: 1, done: 0 };
  A.pl.send({ t: 'pmove', i: base });
  assert.ok(!n.move);
  clock.advance(1100);
  A.pl.send({ t: 'pmove', i: base + 1 });
  assert.ok(n.move);
  game.parcels.get(base + 1).b[0] = { k: 'sawmill', lv: 1, done: 0 };
  clock.advance(31000); game.alarm(clock.now);
  assert.equal(n.capital, A.pi); assert.ok(!n.move);
  assert.ok(findSite(game.parcels, n.id, base + 2, 'p4').anchor !== undefined);
});
