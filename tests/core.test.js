import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../public/shared/world.js';
import { resolveBattle } from '../public/shared/combat.js';
import { NATION, PLAYER, USAGE, BAG_TIERS, bagCapFor } from '../public/shared/data.js';
import { setup } from './helpers.js';

function findParcel(pred, start = 0) {
  for (let i = start; i < W.PARCELS_PER_ROW ** 2; i++) if (pred(i)) return i;
  return -1;
}
function findNode(kind) {
  for (let cy = 3; cy < 8; cy++) for (let cx = 3; cx < 8; cx++) {
    const n = W.chunk(cx, cy).nodes.find((x) => x.kind === kind);
    if (n) return n;
  }
  return null;
}

test('월드 생성은 결정적이고 장소가 다양하다', () => {
  const a = W.tileAtRaw(100, 200), b = W.tileAtRaw(100, 200);
  assert.equal(a, b);
  assert.equal(W.tileAt(W.CENTER.x, W.CENTER.y), W.T.TOWN);
  assert.ok(W.forts().length >= 4);
  const kinds = new Set();
  for (let i = 0; i < 4096; i++) kinds.add(W.parcelInfo(i).kind);
  for (const k of ['land', 'forest', 'mine', 'water', 'town']) assert.ok(kinds.has(k), k);
  for (const k of ['tree', 'rock', 'coal', 'ore']) assert.ok(findNode(k), k);
});

test('이동은 물·산에서 멈춘다', () => {
  const r = W.clipMove(W.CENTER.x, W.CENTER.y, 2, 2);
  assert.ok(W.walkable(r.x, r.y));
  assert.ok(r.x > 2);
});

test('전투: 상성과 건물 점령', () => {
  const r1 = resolveBattle({ inf: 20 }, { cav: 20 });
  assert.ok(r1.defWiped, '보병은 기병을 이긴다');
  const r2 = resolveBattle({ cav: 20 }, { inf: 20 });
  assert.ok(!r2.defWiped);
  const r3 = resolveBattle({ inf: 30, art: 5 }, {}, { structHp: 300 });
  assert.ok(r3.captured);
  const r4 = resolveBattle({ inf: 3 }, {}, { structHp: 2000, towerDmg: 60 });
  assert.ok(!r4.captured);
  // 결정적
  assert.deepEqual(resolveBattle({ inf: 7, cav: 3 }, { art: 4 }), resolveBattle({ inf: 7, cav: 3 }, { art: 4 }));
});

test('채집 → 판매 → 땅 구입 → 건국 → 건설 → 생산', () => {
  const { game, clock, join, teleport } = setup();
  const a = join('철수');
  assert.equal(a.p.gold, PLAYER.startGold);
  assert.ok(a.conn.last('welcome'));

  // 나무 채집
  const tree = findNode('tree');
  teleport(a, tree.x, tree.y);
  a.send({ t: 'gather', node: tree.id });
  clock.advance(10_000);
  a.send({ t: 'stop' });
  assert.ok(a.p.bag.wood >= 10, '나무가 쌓인다');
  // 같은 나무는 줄어든다
  assert.ok(game.nodes.get(tree.id).a < 30);

  // 멀리서 채집 불가
  teleport(a, tree.x + 10, tree.y);
  a.send({ t: 'gather', node: tree.id });
  assert.ok(a.conn.errs().some((e) => e.includes('가까이')));

  // 땅 구입
  const pi = findParcel((i) => W.parcelInfo(i).buyable && Math.hypot(W.parcelCenter(i).x - W.CENTER.x, W.parcelCenter(i).y - W.CENTER.y) < 80);
  const c = W.parcelCenter(pi);
  teleport(a, c.x, c.y);
  const gold0 = a.p.gold;
  a.send({ t: 'land', i: pi });
  assert.equal(game.parcels.get(pi).o, 'p:' + a.p.id);
  assert.equal(a.p.gold, gold0 - W.parcelInfo(pi).price);

  // 자원 부족하면 건국 불가
  a.send({ t: 'found', name: '고려', i: pi });
  assert.equal(a.p.nation, null);
  Object.assign(a.p.bag, { wood: 60, stone: 40, coal: 20 });
  a.send({ t: 'found', name: '고려', i: pi });
  assert.ok(a.p.nation);
  const n = game.nations.get(a.p.nation);
  assert.equal(n.emperor, a.p.id);
  assert.equal(game.parcels.get(pi).o, 'n:' + n.id);
  assert.equal(game.parcels.get(pi).b.find((b) => b).k, 'capital');

  // 국고 기부 (궁전 근처) → 명성
  a.p.bag = { wood: 100, stone: 20 };
  a.send({ t: 'donate', res: { wood: 100, stone: 20 } });
  assert.equal(n.stock.wood, 100);
  assert.ok(a.p.fame > 0);

  // 제재소 건설 → 시간 흐르면 목재 생산
  const slot = game.parcels.get(pi).b.findIndex((b) => !b);
  n.stock.wood = 200; n.stock.stone = 100;
  a.send({ t: 'build', i: pi, s: slot, k: 'sawmill' });
  assert.equal(game.parcels.get(pi).b[slot].k, 'sawmill');
  clock.advance(45_000 + 60_000);
  a.send({ t: 'nation' });
  assert.ok(n.stock.plank >= 9, '목재가 생산됐다: ' + n.stock.plank);

  // 자주 조회해도 생산이 끊기지 않는다 (진행도 누적)
  const p0 = n.stock.plank;
  for (let i = 0; i < 12; i++) { clock.advance(1000); a.send({ t: 'nation' }); }
  assert.equal(n.stock.plank, p0 + 2);
});

test('합류, 전쟁, 약탈, 점령 시 패배국이 점령국에 합류', () => {
  const { game, clock, join, teleport } = setup();
  const mk = (name, nation, start) => {
    const pl = join(name);
    const pi = findParcel((i) => W.parcelInfo(i).buyable && !game.parcels.has(i), start);
    const c = W.parcelCenter(pi);
    teleport(pl, c.x, c.y);
    pl.p.gold = 1000;
    pl.send({ t: 'land', i: pi });
    Object.assign(pl.p.bag, NATION.foundCost);
    pl.send({ t: 'found', name: nation, i: pi });
    return { pl, pi, n: game.nations.get(pl.p.nation) };
  };
  const A = mk('갑돌', '가나라', 1500);
  const B = mk('을순', '나나라', 2600);
  assert.ok(A.n && B.n);

  // 합류
  const c = join('병철');
  c.send({ t: 'join', n: B.n.id });
  assert.equal(c.p.nation, B.n.id);

  // 보호막·준비 시간
  A.n.garrison = { inf: 60, cav: 10, art: 10 };
  A.pl.send({ t: 'attack', n: B.n.id, army: { inf: 10 } });
  assert.ok(A.pl.conn.errs().some((e) => e.includes('선전포고')));
  A.pl.send({ t: 'war', n: B.n.id });
  A.pl.send({ t: 'attack', n: B.n.id, army: { inf: 10 } });
  assert.ok(A.pl.conn.errs().some((e) => e.includes('준비')));
  clock.advance(NATION.shieldMin * 60000 + 1000);

  // 약탈: 방어군 0, 궁전 체력이 높아서(레벨) 못 부숨
  B.n.stock = { wood: 100 };
  game.parcels.get(B.pi).b.find((b) => b && b.k === 'capital').lv = 3;
  A.pl.send({ t: 'attack', n: B.n.id, army: { inf: 4 } });
  const mr = [...game.marches.values()][0];
  clock.advance(mr.arr - clock.now + 10);
  game.alarm(clock.now);
  assert.equal(B.n.stock.wood, 70, '30% 약탈');
  assert.ok(game.nations.has(B.n.id));
  const back = [...game.marches.values()][0];
  clock.advance(back.arr - clock.now + 10);
  game.alarm(clock.now);
  assert.equal(game.marches.size, 0);

  // 점령
  game.parcels.get(B.pi).b.find((b) => b && b.k === 'capital').lv = 1;
  A.pl.send({ t: 'attack', n: B.n.id, army: { inf: 50, art: 10 } });
  const mr2 = [...game.marches.values()][0];
  clock.advance(mr2.arr - clock.now + 10);
  game.alarm(clock.now);
  assert.ok(!game.nations.has(B.n.id), '패배국 소멸');
  assert.equal(B.pl.p.nation, A.n.id, '패배국 황제 합류');
  assert.equal(c.p.nation, A.n.id, '패배국 백성 합류');
  assert.equal(game.parcels.get(B.pi).o, 'n:' + A.n.id);
});

test('저장 후 다시 불러와도 같은 상태', () => {
  const { game, store, join } = setup();
  const a = join('저장');
  a.p.gold = 777;
  game.mark('p:' + a.p.id);
  game.flush();
  const g2 = new (game.constructor)(store, [...store.rows.entries()]);
  assert.equal(g2.players.get(a.p.id).gold, 777);
  assert.equal(g2.tokens.get(a.p.tokens[0]), a.p.id);
  assert.ok(g2.players.get(a.p.id).pw && !JSON.stringify(g2.players.get(a.p.id)).includes('pass1234'), '비밀번호 원문은 저장 안 함');
});

test('사용량 안전장치: 90% 넘으면 새 입장 거절', () => {
  const { game, join } = setup();
  game.meta.usage.day = Math.floor(1_800_000_000_000 / 86400000);
  game.meta.usage.req = USAGE.requestsPerDay * USAGE.share * 0.95;
  const b = join('늦은손님');
  assert.equal(b.conn.closed?.code, 4001);
  assert.ok(b.conn.last('full'));
});

test('초당 메시지 제한', () => {
  const { join, game, clock } = setup();
  const a = join('도배');
  for (let i = 0; i < 30; i++) a.send({ t: 'chat', m: 'hi' + i });
  const before = game.meta.usage.msgs;
  assert.ok(before >= 30);
  assert.ok(a.conn.out.filter((o) => o.t === 'chat').length <= 1);
  clock.advance(1);
});

test('계정: 가입, 비밀번호 로그인, 자동 로그인, 잠금', async () => {
  const { game, clock, join, fakeConn } = setup();
  const a = join('계정왕', 'abcd1');
  const pid = a.p.id;
  const tok = a.conn.last('session').token;
  a.conn.close(); game.close(a.conn, clock.now);
  // 틀린 비밀번호
  const b = fakeConn();
  game.message(b, JSON.stringify({ t: 'login', name: '계정왕', pw: 'wrong' }), clock.now);
  assert.ok(b.last('auth').err.includes('비밀번호'));
  assert.ok(!b.att.pid);
  // 대소문자 다른 같은 이름도 같은 계정
  game.message(b, JSON.stringify({ t: 'login', name: '계정왕', pw: 'abcd1' }), clock.now);
  assert.equal(b.att.pid, pid);
  // 토큰 자동 로그인
  const c = fakeConn();
  game.message(c, JSON.stringify({ t: 'hello', token: tok }), clock.now);
  assert.equal(c.att.pid, pid);
  // 모르는 토큰 → 로그인 요청
  const d = fakeConn();
  game.message(d, JSON.stringify({ t: 'hello', token: 'f'.repeat(32) }), clock.now);
  assert.ok(d.last('auth'));
  // 잠금: 여러 연결로 8번 틀리면 맞는 비밀번호도 잠김
  for (let i = 0; i < 8; i++) { const e = fakeConn(); clock.advance(1000); game.message(e, JSON.stringify({ t: 'login', name: '계정왕', pw: 'nope' + i }), clock.now); }
  const f = fakeConn();
  game.message(f, JSON.stringify({ t: 'login', name: '계정왕', pw: 'abcd1' }), clock.now);
  assert.ok(f.last('auth').err.includes('잠겼'));
  clock.advance(11 * 60000);
  game.message(f, JSON.stringify({ t: 'login', name: '계정왕', pw: 'abcd1' }), clock.now);
  assert.equal(f.att.pid, pid);
  // 로그아웃하면 그 토큰은 더 못 씀
  game.message(f, JSON.stringify({ t: 'logout', token: tok }), clock.now);
  const g = fakeConn();
  game.message(g, JSON.stringify({ t: 'hello', token: tok }), clock.now);
  assert.ok(g.last('auth'));
  // 비밀번호 너무 짧으면 가입 안 됨
  const h = fakeConn();
  game.message(h, JSON.stringify({ t: 'login', name: '새사람', pw: '12' }), clock.now);
  assert.ok(!h.att.pid);
});

test('시작 퀘스트·레벨·채집 깜짝 보상은 서버가 판정', () => {
  const { game, clock, join, teleport } = setup();
  const a = join('퀘스트');
  const tree = findNode('tree');
  teleport(a, tree.x, tree.y);
  a.send({ t: 'gather', node: tree.id });
  const ev = a.conn.last('g').ev;
  assert.ok(Array.isArray(ev));
  // 보너스 하나를 강제로 넣어 시간 안에 터지면 지급되는지
  game.online.get(a.p.id).att.g.ev = [{ at: 3000, kind: 'nugget', gold: 30 }, { at: 999999, kind: 'chest', gold: 500 }];
  const g0 = a.p.gold;
  clock.advance(8000);
  a.send({ t: 'stop' });
  assert.ok(a.p.bag.wood >= 10);
  assert.equal(a.p.q, 1, '첫 퀘스트 완료');
  assert.ok(a.conn.last('qdone'));
  assert.equal(a.p.gold, g0 + 30 + 40, '금 조각 30 + 퀘스트 40 (먼 보물상자는 없음)');
  assert.ok(a.p.xp > 0 || a.p.lv > 1);
  // 판매 → 2번 퀘스트
  teleport(a, W.CENTER.x, W.CENTER.y + 3);
  a.send({ t: 'sell', res: 'wood', n: 1 });
  assert.equal(a.p.q, 2);
});

test('멈춤 명령은 서버의 현재 위치에서 멈추고 뒤로 되돌리지 않는다', () => {
  const { clock, join, teleport } = setup();
  const a = join('걷는이');
  teleport(a, W.CENTER.x, W.CENTER.y);
  clock.advance(1000);
  a.send({ t: 'move', x: W.CENTER.x + 30, y: W.CENTER.y });
  clock.advance(1000);
  const before = W.posAt(a.conn.att.mv, clock.now).x; // 클라이언트가 멈추겠다고 느낀 시점의 위치
  clock.advance(1000); // 지연: 멈춤 명령이 도착하기 전에 더 걸어감
  const serverPos = W.posAt(a.conn.att.mv, clock.now).x;
  a.send({ t: 'move', x: before, y: W.CENTER.y, stop: 1 });
  const after = W.posAt(a.conn.att.mv, clock.now + 2000);
  assert.ok(after.x >= serverPos - 0.01, '뒤로 밀리면 안 됨');
  assert.equal(after.moving, false);
});

test('브라우저가 보낸 위치는 검증해서 받아들이고, 순간이동은 되돌린다', () => {
  const { clock, join, teleport } = setup();
  const a = join('달리는이');
  teleport(a, W.CENTER.x, W.CENTER.y);
  clock.advance(1000);
  // 1초 동안 브라우저가 앞으로 걸었다고 알림 → 인정
  a.send({ t: 'move', x: W.CENTER.x + 40, y: W.CENTER.y, px: W.CENTER.x + PLAYER.speed, py: W.CENTER.y });
  assert.ok(Math.abs(a.conn.att.mv.fx - (W.CENTER.x + PLAYER.speed)) < 0.01);
  assert.equal(a.conn.last('fix'), null);
  // 1초 만에 30칸을 갔다고 주장 → 거절, 서버 위치로 되돌림
  clock.advance(1000);
  const sp = W.posAt(a.conn.att.mv, clock.now);
  a.send({ t: 'move', x: sp.x + 60, y: sp.y, px: sp.x + 30, py: sp.y });
  const fix = a.conn.last('fix');
  assert.ok(fix, 'fix 메시지');
  assert.ok(Math.abs(a.conn.att.mv.fx - sp.x) < 0.05, '서버 위치에서 다시 시작');
});

test('계정 삭제: 비밀번호 확인 후 계정·땅이 사라지고 이름을 다시 쓸 수 있다', () => {
  const { game, store, join } = setup();
  const a = join('지울이', 'secret1');
  const pid = a.p.id;
  const pi = findParcel((i) => W.parcelInfo(i).buyable);
  a.send({ t: 'dev', gold: 5000 });
  game.parcels.set(pi, { o: 'p:' + pid, b: [null, null, null, null] });
  a.send({ t: 'delaccount', pw: 'wrong' });
  assert.ok(game.players.has(pid), '틀린 비밀번호면 그대로');
  a.send({ t: 'delaccount', pw: 'secret1' });
  assert.ok(!game.players.has(pid));
  assert.ok(!game.parcels.has(pi));
  assert.equal(a.conn.closed.code, 4004);
  assert.ok(![...store.rows.keys()].includes('p:' + pid), '저장소에서도 삭제');
  const b = join('지울이', 'other22');
  assert.ok(b.p && b.p.id !== pid, '같은 이름으로 새로 가입 가능');
});

test('비밀번호 없는 옛 테스트 계정은 시작할 때 땅·나라와 함께 정리된다', async () => {
  const { Game } = await import('../server/game.js');
  const { memStore } = await import('./helpers.js');
  const pi = findParcel((i) => W.parcelInfo(i).buyable);
  const rows = [
    ['p:u1', { id: 'u1', name: '옛계정', gold: 10, bag: {}, fame: 0, nation: 'n9', x: 1, y: 1 }],
    ['n:n9', { id: 'n9', name: '옛나라', emperor: 'u1', members: ['u1'], wars: {}, peace: {} }],
    ['pc:' + pi, { o: 'n:n9', b: [null, null, null, null] }],
    ['p:u2', { id: 'u2', name: '새계정', salt: 'aa', pw: 'bb', tokens: [], gold: 10, bag: {}, fame: 0, nation: null, x: 1, y: 1 }],
  ];
  const store = memStore();
  const g = new Game(store, rows);
  assert.ok(!g.players.has('u1'));
  assert.ok(g.players.has('u2'));
  assert.equal(g.nations.size, 0);
  assert.ok(!g.parcels.has(pi));
});

test('건물은 통과할 수 없고, 건물 안에서 시작해도 빠져나올 수 있다', () => {
  const { game } = setup();
  const pi = findParcel((i) => W.parcelInfo(i).buyable);
  game.parcels.set(pi, { o: 'p:x', b: [{ k: 'house', lv: 1, done: 0 }, null, null, null] });
  const c = W.slotCenter(pi, 0);
  assert.equal(W.walkable(c.x, c.y), false);
  const r = W.clipMove(c.x - 6, c.y, c.x + 6, c.y);
  assert.ok(r.x < c.x - 1.4, '건물 앞에서 멈춤');
  const free = W.slotCenter(pi, 3);
  assert.equal(W.walkable(free.x, free.y), true, '빈 칸은 통과');
  const out = W.clipMove(c.x, c.y, c.x + 8, c.y);   // 건물 안에서 시작
  assert.ok(out.x > c.x + 1.4, '안에서 나올 수 있음');
});

test('나라 땅 순간이동: 내 나라 땅만, 대기 시간 있음', () => {
  const { clock, game, join, teleport } = setup();
  const a = join('텔레이');
  const pi = findParcel((i) => W.parcelInfo(i).buyable);
  const far = findParcel((i) => W.parcelInfo(i).buyable, pi + 40);
  game.nations.set('nT', { id: 'nT', name: '텔나라', emperor: a.p.id, members: [a.p.id], wars: {}, peace: {}, color: '#fff' });
  a.p.nation = 'nT';
  game.parcels.set(far, { o: 'n:nT', b: [null, null, null, null] });
  game.parcels.set(pi, { o: 'p:other', b: [null, null, null, null] });
  teleport(a, W.CENTER.x, W.CENTER.y);
  const fc = W.parcelCenter(far), pc = W.parcelCenter(pi);
  a.send({ t: 'tp', x: pc.x, y: pc.y });
  assert.ok(a.conn.errs().some((m) => m.includes('내 나라 땅')), '남의 땅은 거절');
  a.send({ t: 'tp', x: fc.x, y: fc.y });
  assert.ok(Math.hypot(a.conn.att.mv.tx - fc.x, a.conn.att.mv.ty - fc.y) < 6, '나라 땅으로 이동');
  assert.ok(a.conn.last('fix').tp);
  a.send({ t: 'tp', x: fc.x, y: fc.y });
  assert.ok(a.conn.errs().some((m) => m.includes('초 뒤')), '대기 시간');
  clock.advance(21000);
  a.send({ t: 'tp', x: fc.x, y: fc.y });
  assert.equal(a.conn.errs().filter((m) => m.includes('초 뒤')).length, 1);
});

test('중앙 마을은 나라가 없어도 순간이동할 수 있다', () => {
  const { clock, join, teleport } = setup();
  const a = join('뜨내기');
  teleport(a, W.CENTER.x + 120, W.CENTER.y + 120);
  a.send({ t: 'tp', x: W.CENTER.x, y: W.CENTER.y + 3 });
  assert.ok(Math.hypot(a.conn.att.mv.tx - W.CENTER.x, a.conn.att.mv.ty - W.CENTER.y) <= 5);
  assert.equal(a.conn.errs().length, 0);
});

test('땅 팔기: 바로 팔기(40%)와 경매(입찰 보관·반환·낙찰·수수료)', () => {
  const { clock, game, join } = setup();
  const a = join('판매자'), b = join('입찰갑'), c = join('입찰을');
  const pi = findParcel((i) => W.parcelInfo(i).buyable);
  const pj = findParcel((i) => W.parcelInfo(i).buyable, pi + 1);
  for (const q of [a, b, c]) q.p.gold = 1000;
  game.parcels.set(pi, { o: 'p:' + a.p.id, b: [null, null, null, null] });
  game.parcels.set(pj, { o: 'p:' + a.p.id, b: [{ k: 'house', lv: 1, done: 0, own: a.p.id }, null, null, null] });
  // 바로 팔기: 건물이 있으면 확인 필요
  a.send({ t: 'sellland', i: pj });
  assert.ok(a.conn.errs().some((m) => m.includes('확인')));
  const before = a.p.gold;
  a.send({ t: 'sellland', i: pi });
  assert.equal(a.p.gold - before, Math.floor(W.parcelInfo(pi).price * 0.4));
  assert.ok(!game.parcels.has(pi));
  // 경매
  a.send({ t: 'auction', i: pj, start: 100, min: 10 });
  assert.ok(game.parcels.get(pj).au);
  assert.ok(Number.isFinite(game.nextWake()));
  b.send({ t: 'build', i: pj, s: 1, k: 'house' });
  a.send({ t: 'bid', i: pj, amt: 200 });
  assert.ok(a.conn.errs().some((m) => m.includes('내가 올린')));
  b.send({ t: 'bid', i: pj, amt: 50 });
  assert.ok(b.conn.errs().some((m) => m.includes('최소 100')));
  b.send({ t: 'bid', i: pj, amt: 100 });
  assert.equal(b.p.gold, 900);
  c.send({ t: 'bid', i: pj, amt: 200 });
  assert.equal(b.p.gold, 1000, '밀린 입찰자는 돌려받음');
  assert.equal(c.p.gold, 800);
  c.send({ t: 'bid', i: pj, amt: 205 });
  assert.ok(c.conn.errs().some((m) => m.includes('최소')), '최소 인상폭');
  const sellerBefore = a.p.gold;
  clock.advance(11 * 60 * 1000);
  game.processDue(clock.now);
  const pc = game.parcels.get(pj);
  assert.equal(pc.o, 'p:' + c.p.id);
  assert.ok(!pc.au);
  assert.equal(a.p.gold - sellerBefore, 190, '수수료 5% 제외');
  assert.equal(pc.b[0].own, c.p.id);
  // 입찰 없으면 판매자에게 그대로
  game.parcels.set(pi, { o: 'p:' + a.p.id, b: [null, null, null, null] });
  a.send({ t: 'auction', i: pi, start: 50, min: 10 });
  clock.advance(11 * 60 * 1000);
  game.processDue(clock.now);
  assert.equal(game.parcels.get(pi).o, 'p:' + a.p.id);
  assert.ok(!game.parcels.get(pi).au);
});

test('가방 넓히기: 단계별 골드 소모, 칸 증가, 시장에서만', () => {
  const { game, join, teleport } = setup();
  const a = join('가방왕');
  a.p.gold = 100000;
  teleport(a, W.CENTER.x + 80, W.CENTER.y);
  a.send({ t: 'bagup' });
  assert.ok(a.conn.errs().some((m) => m.includes('시장')));
  teleport(a, W.CENTER.x, W.CENTER.y);
  a.send({ t: 'bagup' });
  assert.equal(a.p.bagLv, 1);
  assert.equal(a.p.gold, 100000 - BAG_TIERS[0].cost);
  assert.equal(bagCapFor(a.p.bagLv), PLAYER.bagCap + BAG_TIERS[0].add);
  for (let i = 0; i < 8; i++) a.send({ t: 'bagup' });
  assert.equal(a.p.bagLv, BAG_TIERS.length);
  assert.ok(a.conn.errs().some((m) => m.includes('가장 커')));
});

test('개인 거래: 거리·보유량 확인 후 한 번에 교환, 가방 공간 확인', () => {
  const { clock, game, join, teleport } = setup();
  const a = join('거래갑'), b = join('거래을');
  teleport(a, W.CENTER.x, W.CENTER.y); teleport(b, W.CENTER.x + 3, W.CENTER.y);
  a.p.bag = { wood: 10 }; a.p.gold = 50; b.p.bag = { stone: 5 }; b.p.gold = 200;
  a.send({ t: 'tradeoffer', to: b.p.id, give: { res: { wood: 20 } }, want: { gold: 10 } });
  assert.ok(a.conn.errs().some((m) => m.includes('부족')), '없는 물건은 제안 불가');
  a.send({ t: 'tradeoffer', to: b.p.id, give: { res: { wood: 10 } }, want: { res: { stone: 5 }, gold: 100 } });
  const o = b.conn.last('trade');
  assert.ok(o && o.o.fn === '거래갑');
  // 멀어지면 수락 불가
  teleport(b, W.CENTER.x + 60, W.CENTER.y);
  b.send({ t: 'tradeaccept', id: o.o.id });
  assert.ok(b.conn.errs().some((m) => m.includes('가까이')));
  teleport(b, W.CENTER.x + 3, W.CENTER.y);
  b.send({ t: 'tradeaccept', id: o.o.id });
  assert.deepEqual(a.p.bag, { stone: 5 });
  assert.deepEqual(b.p.bag, { wood: 10 });
  assert.equal(a.p.gold, 150); assert.equal(b.p.gold, 100);
  // 이미 끝난 제안은 다시 못 씀
  b.send({ t: 'tradeaccept', id: o.o.id });
  assert.ok(b.conn.errs().some((m) => m.includes('없어진')));
  // 거절 / 만료
  a.send({ t: 'tradeoffer', to: b.p.id, give: { gold: 10 }, want: {} });
  const o2 = b.conn.last('trade');
  b.send({ t: 'tradedecline', id: o2.o.id });
  assert.equal(game.trades.size, 0);
  a.send({ t: 'tradeoffer', to: b.p.id, give: { gold: 10 }, want: {} });
  const o3 = b.conn.last('trade');
  clock.advance(6 * 60 * 1000);
  b.send({ t: 'tradeaccept', id: o3.o.id });
  assert.ok(b.conn.errs().some((m) => m.includes('만료')));
  assert.equal(a.p.gold, 150, '만료되면 골드 이동 없음');
});

test('국가 집 임대: 국고로 지은 집만, 평민·시민만, 선불·연장·한 채·가방 보너스', async () => {
  const { RENT } = await import('../public/shared/data.js');
  const { clock, game, join, teleport } = setup();
  const e = join('황제임'), t = join('세입자'), t2 = join('세입둘'), k = join('기사님');
  const pi = findParcel((i) => W.parcelInfo(i).buyable);
  game.nations.set('nR', { id: 'nR', name: '임대국', emperor: e.p.id, members: [e.p.id, t.p.id, t2.p.id, k.p.id], wars: {}, peace: {}, color: '#fff', gold: 0, stock: { wood: 500, stone: 500 }, capital: pi, garrison: {}, train: [], open: true, req: {} });
  for (const q of [e, t, t2, k]) q.p.nation = 'nR';
  k.p.fame = 150; // 기사
  game.parcels.set(pi, { o: 'n:nR', b: [{ k: 'house', lv: 1, done: 0 }, { k: 'house', lv: 1, done: 0, own: e.p.id }, null, null] });
  for (const q of [e, t, t2, k]) { teleport(q, W.CENTER.x, W.CENTER.y); q.p.gold = 1000; }
  k.send({ t: 'rent', i: pi, s: 0, days: 1 });
  assert.ok(k.conn.errs().some((m) => m.includes('기사 이상')));
  t.send({ t: 'rent', i: pi, s: 1, days: 1 });
  assert.ok(t.conn.errs().some((m) => m.includes('임대할 수 있는')), '개인 집은 임대 불가');
  const cap0 = game.capOf(t.p, clock.now);
  t.send({ t: 'rent', i: pi, s: 0, days: 2 });
  assert.equal(t.p.gold, 1000 - RENT.pricePerDay * 2);
  assert.equal(game.nations.get('nR').gold, RENT.pricePerDay * 2);
  assert.equal(game.capOf(t.p, clock.now), cap0 + RENT.bagBonus);
  assert.equal(t.conn.last('me').cap, cap0 + RENT.bagBonus);
  t2.send({ t: 'rent', i: pi, s: 0, days: 1 });
  assert.ok(t2.conn.errs().some((m) => m.includes('이미 다른 사람')));
  t.send({ t: 'rent', i: pi, s: 0, days: 6 });
  assert.ok(t.conn.errs().some((m) => m.includes('최대 7일')), '선불 한도');
  t.send({ t: 'rent', i: pi, s: 0, days: 3 });   // 연장
  assert.ok(game.parcels.get(pi).b[0].t.until - clock.now > 4.9 * RENT.dayMs);
  // 기간이 끝나면 가방 보너스 사라지고 다른 사람이 빌릴 수 있음
  clock.advance(8 * RENT.dayMs);
  assert.equal(game.capOf(t.p, clock.now), cap0);
  t2.send({ t: 'rent', i: pi, s: 0, days: 1 });
  assert.equal(game.parcels.get(pi).b[0].t.p, t2.p.id);
  // 퇴거
  t2.send({ t: 'unrent' });
  assert.ok(!game.parcels.get(pi).b[0].t);
  // 나라 땅의 집은 국고로 짓는다
  game.parcels.set(pi + 1, { o: 'n:nR', b: [null, null, null, null] });
  teleport(e, W.parcelCenter(pi + 1).x, W.parcelCenter(pi + 1).y);
  const wood = game.nations.get('nR').stock.wood;
  e.send({ t: 'build', i: pi + 1, s: 0, k: 'house' });
  const hb = game.parcels.get(pi + 1).b[0];
  assert.ok(hb && !hb.own, '나라 집은 own 없음');
  assert.ok(game.nations.get('nR').stock.wood < wood, '국고에서 차감');
});

test('건물 내부: 들어가기 권한·가구 저장 검증·작업·점원과 주문', async () => {
  const D = await import('../public/shared/data.js');
  const { clock, game, join, teleport } = setup();
  const e = join('황제집'), m1 = join('일꾼갑'), guest = join('나그네');
  const pi = findParcel((i) => W.parcelInfo(i).buyable);
  const nation = { id: 'nI', name: '내부국', emperor: e.p.id, members: [e.p.id, m1.p.id], wars: {}, peace: {}, color: '#fff', gold: 0, stock: { wood: 20 }, capital: pi, garrison: {}, train: [], open: true, req: {} };
  game.nations.set('nI', nation);
  e.p.nation = 'nI'; m1.p.nation = 'nI';
  game.parcels.set(pi, { o: 'n:nI', b: [
    { k: 'sawmill', lv: 1, done: 0 }, { k: 'tavern', lv: 1, done: 0 },
    { k: 'house', lv: 1, done: 0, own: e.p.id }, { k: 'wall', lv: 1, done: 0 }] });
  const door = (s) => { clock.advance(1100); const c = W.slotCenter(pi, s); teleport(e, c.x, c.y + 2); teleport(m1, c.x, c.y + 2); teleport(guest, c.x, c.y + 2); };
  door(2);
  guest.send({ t: 'enter', i: pi, s: 2 });
  assert.ok(guest.conn.errs().some((x) => x.includes('들어갈 수 없')), '남의 집은 못 들어감');
  m1.send({ t: 'enter', i: pi, s: 3 });
  assert.ok(m1.conn.errs().some((x) => x.includes('들어갈 수 없')), '성벽은 못 들어감');
  e.send({ t: 'enter', i: pi, s: 2 });
  const inn = e.conn.last('in');
  assert.ok(inn && inn.edit && inn.k === 'house');
  assert.equal(game.pubPlayer(e.p.id).in, true);
  // 가구 저장: 처음엔 기본 가구(침대·식탁·의자·괘종시계)가 있다
  assert.equal(inn.f[0][0], 'bed');
  e.p.gold = 500;
  clock.advance(1100);
  e.send({ t: 'furnish', items: [['bed', -2.6, -2.6, 0, 0, 0], ['table', 1.2, -1.2, 0, 0, 0], ['sofa', 1.5, 1.5, 0, 0, 3]] });
  assert.equal(game.parcels.get(pi).b[2].f.length, 3);
  assert.equal(e.p.gold, 500 - 80, '새 소파만 값을 냄, 기본 가구 치움은 환급 없음');
  clock.advance(1100);
  e.send({ t: 'furnish', items: [{ k: 'bed', x: -2.5, z: -2.5, r: 0 }, { k: 'bed', x: -2.3, z: -2.3, r: 0 }] });
  assert.ok(e.conn.errs().some((x) => x.includes('겹쳐')));
  clock.advance(1100);
  e.send({ t: 'furnish', items: [{ k: 'bed', x: 0, z: 2.9, r: 0 }] });
  assert.ok(e.conn.errs().some((x) => x.includes('문 앞')), '문 앞 금지');
  clock.advance(1100);
  e.send({ t: 'furnish', items: [{ k: 'bed', x: 9, z: 0, r: 0 }] });
  assert.ok(e.conn.errs().some((x) => x.includes('방 밖')));
  clock.advance(1100);
  e.send({ t: 'furnish', items: [['bed', -2.6, -2.6, 0, 0, 0], ['table', 1.2, -1.2, 0, 0, 0], ['candle', 1.2, -1.2, 0, 0, 0]] });
  assert.equal(e.p.gold, 420 + 40 - 8, '소파를 치우면 절반 환급, 촛대는 식탁 위에 겹쳐 놓을 수 있음');
  // 증축: Lv1 집은 증축 불가 → Lv2 가 되면 2층
  clock.advance(1100);
  e.send({ t: 'expand', kind: 'floor' });
  assert.ok(e.conn.errs().some((x) => x.includes('업그레이드')));
  game.parcels.get(pi).b[2].lv = 2;
  clock.advance(1100);
  e.send({ t: 'expand', kind: 'floor' });
  const hb = game.parcels.get(pi).b[2];
  assert.equal(hb.x.fl, 2);
  assert.ok(hb.f.some((it) => it[0] === 'bed' && it[4] === 1), '새 층에 침대');
  clock.advance(1100);
  e.send({ t: 'expand', kind: 'room' });
  assert.ok(e.conn.errs().some((x) => x.includes('업그레이드')), '슬롯을 다 씀');
  // 침대 리스폰
  clock.advance(1100);
  const bedN = hb.f.findIndex((it) => it[0] === 'bed' && it[4] === 1);
  e.send({ t: 'sethome', n: bedN });
  assert.equal(e.p.home.fl, 1);
  assert.ok(game.spawnFor(e.p, clock.now).home, '침대에서 시작');
  assert.ok(!game.spawnFor(guest.p, clock.now).home);
  // 나라 없는 사람은 마을 시장, 나라 사람은 궁전 앞 (여기 땅엔 궁전이 없어 마을로)
  const sp = game.spawnFor(guest.p, clock.now);
  assert.ok(Math.hypot(sp.x - W.CENTER.x, sp.y - W.CENTER.y) < 12);
  e.send({ t: 'exit' });
  assert.equal(game.pubPlayer(e.p.id).in, false);
  // 작업: 제재소 (나무 → 판자)
  door(0);
  m1.send({ t: 'enter', i: pi, s: 0 });
  assert.ok(m1.conn.last('in'));
  const xp0 = m1.p.xp || 0;
  m1.send({ t: 'work' });
  assert.equal(nation.stock.wood, 18);
  assert.equal(nation.stock.plank, 1);
  assert.ok((m1.p.xp || 0) > xp0 || m1.p.lv > 1);
  m1.send({ t: 'work' });
  assert.ok(m1.conn.errs().some((x) => x.includes('쉬는 중')), '쿨다운');
  // 주점: 점원 없이 주문 불가 → 점원 지정 → 주문
  door(1);
  e.send({ t: 'enter', i: pi, s: 1 }); guest.send({ t: 'enter', i: pi, s: 1 });
  assert.ok(guest.conn.last('in'), '주점은 누구나');
  clock.advance(1100);
  guest.p.gold = 100; e.p.gold = 0;
  guest.send({ t: 'order', item: 'beer' });
  assert.ok(guest.conn.errs().some((x) => x.includes('점원')));
  guest.send({ t: 'clerk', on: true });
  assert.ok(guest.conn.errs().some((x) => x.includes('나라 사람')), '외부인은 점원 불가');
  clock.advance(1100);
  e.send({ t: 'clerk', on: true });
  guest.send({ t: 'order', item: 'beer' });
  const beer = D.SERVICE.tavern.items.beer;
  assert.equal(guest.p.gold, 100 - beer.price);
  assert.equal(e.p.gold, Math.floor(beer.price * D.SERVICE.clerkShare));
  assert.equal(nation.gold, beer.price - Math.floor(beer.price * D.SERVICE.clerkShare));
  // 안에서는 걷기·채집 불가
  const before = JSON.stringify(guest.conn.att.mv);
  guest.send({ t: 'move', x: 1, y: 1 });
  assert.equal(JSON.stringify(guest.conn.att.mv), before);
});
