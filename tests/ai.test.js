import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI } from '../public/shared/data.js';
import { setup } from './helpers.js';

test('AI 주민: 사람이 있으면 돌아다니며 캐고 팔고 땅·집·나라까지, 저장은 모아서', () => {
  const t = setup(); const { game, clock, join } = t;
  game.aiOff = false;
  const h = join('구경꾼');
  const w0 = t.store.writes;
  const hours = 3;
  for (let k = 0; k < hours * 1800; k++) { clock.advance(2000); game.alarm(clock.now); }
  const bots = [...game.players.values()].filter((p) => p.ai);
  assert.equal(bots.length, AI.count, 'AI 주민 생김');
  const earned = bots.reduce((s, p) => s + p.gold, 0);
  const lands = [...game.parcels.values()].filter((pc) => pc.o.startsWith('p:ai') || (pc.o.startsWith('n:') && game.nations.get(pc.o.slice(2))?.ai)).length;
  const houses = [...game.parcels.values()].reduce((s, pc) => s + pc.b.filter((b) => b && b.k === 'house' && (b.own || '').startsWith('ai')).length, 0);
  const nations = [...game.nations.values()].filter((n) => n.ai);
  console.log('gold', earned, 'lands', lands, 'houses', houses, 'nations', nations.map((n) => `${n.name}(${n.members.length}명, 국고 ${Math.round(n.gold)}, 병력 ${JSON.stringify(n.garrison)})`).join(' '));
  assert.ok(lands >= 2, '땅을 삼');
  assert.ok(houses >= 1 || nations.length >= 1, '집이나 나라');
  const perHour = (t.store.writes - w0) / hours;
  console.log('rows/hour', Math.round(perHour));
  assert.ok(perHour < 1500, `행 쓰기 시간당 ${perHour}`);
  // 사람이 나가면 AI도 쉼 (알람 없음)
  h.conn.closed = true;
  game.close(h.conn, clock.now);
  game.alarm(clock.now + 2000);
  assert.ok(!game.humansOnline());
  assert.ok(!Number.isFinite(game.nextWake()) || game.nextWake() > clock.now + 60000 || game.armies.size > 0);
});
