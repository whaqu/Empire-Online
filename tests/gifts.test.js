import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NATION } from '../public/shared/data.js';
import { setup } from './helpers.js';

test('운영자 선물: 치토스에게 건국 재료 한 번만', () => {
  const t = setup();
  const a = t.join('치토스'), b = t.join('다른사람');
  const g0 = a.p.gold;
  t.game.giveAllGifts();
  for (const [k, v] of Object.entries(NATION.foundCost)) if (k !== 'gold') assert.ok(a.p.bag[k] >= v, k);
  assert.ok(a.p.gold >= NATION.foundCost.gold);
  const bag = JSON.stringify(a.p.bag), gold = a.p.gold;
  t.game.giveAllGifts(); t.game.giveGifts(a.p);
  assert.equal(JSON.stringify(a.p.bag), bag); assert.equal(a.p.gold, gold, '두 번 안 줌');
  assert.deepEqual(b.p.bag, {});
});

test('운영자 선물: 치토스에게 모든 자원 50개씩 + 1000골드 (건국 재료와 별개, 한 번만)', async () => {
  const { RES } = await import('../public/shared/data.js');
  const t = setup();
  const a = t.join('치토스');
  const g0 = a.p.gold;
  a.p.gifts = ['g20261218-cheetos-found'];   // 건국 재료는 이미 받은 상태
  t.game.giveGifts(a.p);
  for (const k of Object.keys(RES)) assert.equal(a.p.bag[k], 50, k);
  assert.equal(a.p.gold, g0 + 1000);
  t.game.giveGifts(a.p);
  assert.equal(a.p.gold, g0 + 1000, '두 번 안 줌');
});
