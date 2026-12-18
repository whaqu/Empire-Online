import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI } from '../public/shared/data.js';
import * as W from '../public/shared/world.js';
import { setup } from './helpers.js';

test('AI 주민: 시장 주변에서만 캐고 팔고, 나라·땅은 안 가짐, 저장은 모아서', () => {
  const t = setup(); const { game, clock, join } = t;
  game.aiOff = false;
  // 예전 규칙으로 만들어진 AI 나라가 있으면 없어짐
  const h = join('구경꾼');
  const w0 = t.store.writes;
  const hours = 2;
  let far = 0;
  for (let k = 0; k < hours * 1800; k++) {
    clock.advance(2000); game.alarm(clock.now);
    if (k % 60 === 0) for (const p of game.bots()) { const c = game.online.get(p.id); if (c) { const q = W.posAt(c.att.mv, clock.now); if (Math.hypot(q.x - W.CENTER.x, q.y - W.CENTER.y) > AI.townR + 8) far++; } }
  }
  const bots = game.bots();
  assert.equal(bots.length, AI.count);
  assert.ok(bots.reduce((s, p) => s + p.gold, 0) > AI.count * 50 + 200, '캐서 팔아 돈을 범');
  assert.ok(bots.every((p) => !p.nation), '나라 없음');
  assert.equal([...game.parcels.values()].filter((pc) => pc.o.startsWith('p:ai')).length, 0, '땅 없음');
  assert.equal(far, 0, '시장 주변을 안 벗어남');
  const perHour = (t.store.writes - w0) / hours;
  assert.ok(perHour < 800, `행 쓰기 시간당 ${perHour}`);
  h.conn.closed = true; game.close(h.conn, clock.now);
  game.alarm(clock.now + 2000);
  assert.ok(!game.humansOnline());
});

test('예전 AI 나라는 시작할 때 없어진다', () => {
  const t = setup(); const { game, clock, join } = t;
  const h = join('사람');
  game.aiOff = false;
  game.aiEnsure(clock.now);
  const bot = game.bots()[0];
  game.nations.set('nx', { id: 'nx', name: '바람국', ai: 1, emperor: bot.id, members: [bot.id], stock: {}, gold: 0, garrison: { inf: 0, cav: 0, art: 0 }, train: [], wars: {}, peace: {}, capital: 0, created: 0 });
  bot.nation = 'nx';
  game.aiReady = false;
  game.aiEnsure(clock.now);
  assert.ok(!game.nations.has('nx'));
  assert.equal(bot.nation, null);
  void h;
});
