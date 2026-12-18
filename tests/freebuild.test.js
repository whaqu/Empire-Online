import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { packBlock } from '../public/shared/freebuild.js';
import { FREEBUILD } from '../public/shared/data.js';
import { setup } from './helpers.js';

const M = (k) => FREEBUILD.mats.findIndex((m) => m.k === k);

test('자유 건축: 크기 고르기, 재료 정산, 걸음 막기(문은 통과), 철거 시 재료 반환', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const a = join('건축가');
  const dry = (i) => { const o = W.parcelOrigin(i); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (W.tileAt(o.x + x + 0.5, o.y + y + 0.5) === W.T.WATER) return false; return true; };
  let pi = 0; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res) || !dry(pi)) pi++;
  game.parcels.set(pi, { o: 'p:' + a.p.id, b: [null, { k: 'house', lv: 1, done: 0, own: a.p.id }, null, null] });
  const o = W.parcelOrigin(pi);
  teleport(a, o.x + 4, o.y + 4);
  a.send({ t: 'fbnew', i: pi, s: 0, size: 'h' });
  assert.ok(a.conn.errs().some((e) => e.includes('이미 건물')), '오른쪽 칸에 집이 있으면 가로 2칸 불가');
  clock.advance(1100);
  a.send({ t: 'fbnew', i: pi, s: 0, size: 'v' });
  const pc = game.parcels.get(pi);
  assert.equal(pc.b[0].cb.sz, 'v'); assert.equal(pc.b[2].ref, 0);
  // 벽 2개(돌) + 문 1개 + 높은 곳 판자 1개
  a.p.bag = { stone: 1, plank: 3 };
  const blocks = [packBlock(0, 0, 0, M('stone'), 0, 0), packBlock(1, 0, 0, M('stone'), 0, 0), packBlock(2, 0, 0, M('door'), 4, 0), packBlock(0, 0, 10, M('plank'), 0, 0)];
  clock.advance(1100);
  a.send({ t: 'fbsave', i: pi, s: 0, v: blocks });
  assert.ok(a.conn.errs().some((e) => e.includes('돌')), '돌이 1개 모자람');
  a.p.bag.stone = 2;
  clock.advance(1100);
  a.send({ t: 'fbsave', i: pi, s: 0, v: blocks });
  assert.equal(pc.b[0].cb.v.length, 4);
  assert.equal(a.p.bag.stone, undefined); assert.equal(a.p.bag.plank, undefined);
  // 충돌: 돌 블록 칸은 막힘, 문·높은 블록 칸은 지나감
  const c = FREEBUILD.cell;
  assert.equal(W.walkable(o.x + 0.5 * c, o.y + 0.5 * c), false);
  assert.equal(W.walkable(o.x + 2.5 * c, o.y + 0.5 * c), true, '문');
  assert.equal(W.walkable(o.x + 3.5 * c, o.y + 0.5 * c), true, '빈 칸');
  // 블록 하나 지우면 재료 돌려받음
  clock.advance(1100);
  a.send({ t: 'fbsave', i: pi, s: 2, v: blocks.slice(1) });
  assert.equal(a.p.bag.stone, 1);
  // 철거: 모든 칸 비우고 재료 반환
  clock.advance(1100);
  a.send({ t: 'demolish', i: pi, s: 2 });
  assert.equal(pc.b[0], null); assert.equal(pc.b[2], null);
  assert.equal(a.p.bag.stone, 2); assert.equal(a.p.bag.plank, 3);
});

test('자유 건축은 황제와 황제가 허락한 사람만 (나라 땅·분양지·나라 사람의 개인 땅)', () => {
  const t = setup(); const { game, join, teleport, clock } = t;
  const e = join('건축황제'), m = join('건축백성');
  let pi = 0; while (!(W.parcelInfo(pi).buyable && !W.parcelInfo(pi).res)) pi++;
  game.nations.set('nF', { id: 'nF', name: '블록국', emperor: e.p.id, members: [e.p.id, m.p.id], wars: {}, peace: {}, color: '#fff', gold: 0, stock: {}, capital: pi, garrison: {}, train: [], open: true, req: {} });
  e.p.nation = 'nF'; m.p.nation = 'nF'; m.p.fame = 999;
  game.parcels.set(pi, { o: 'n:nF', b: [null, null, null, null] });
  const o = W.parcelOrigin(pi);
  teleport(e, o.x + 4, o.y + 4); teleport(m, o.x + 4, o.y + 4);
  m.send({ t: 'fbnew', i: pi, s: 0, size: '1' });
  assert.ok(m.conn.errs().some((x) => x.includes('허락')), '기사라도 허락 없이는 안 됨');
  m.send({ t: 'fbperm', p: e.p.id, on: true });
  assert.ok(m.conn.errs().some((x) => x.includes('황제만')));
  e.send({ t: 'fbperm', p: m.p.id, on: true });
  clock.advance(1100);
  m.send({ t: 'fbnew', i: pi, s: 0, size: '1' });
  assert.equal(game.parcels.get(pi).b[0].k, 'custom');
  clock.advance(1100);
  e.send({ t: 'fbperm', p: m.p.id, on: false });
  m.send({ t: 'fbsave', i: pi, s: 0, v: [] });
  assert.ok(m.conn.errs().some((x) => x.includes('권한')), '허락을 거두면 고칠 수 없음');
  clock.advance(1100);
  e.send({ t: 'fbnew', i: pi, s: 1, size: '1' });
  assert.equal(game.parcels.get(pi).b[1].k, 'custom', '황제는 언제나');
});
