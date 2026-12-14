const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../arena.js');
const M = require('../game.js');

function make(seed = 42) { return A.createGame({ seed }); }
function p(state, id = 0) { return A.getPlayer(state, id); }
function ownedCells(state, id) {
  return state.map.cells.filter((_, i) => p(state, id).owned[i] === id).map(c => c.index);
}
function adjacentUnowned(state, id = 0) {
  const player = p(state, id);
  for (const index of ownedCells(state, id)) {
    for (const n of A.neighbors(state, index)) {
      if (player.owned[n] === -1) return n;
    }
  }
  return -1;
}
function resolveAuctions(state, playerBid = false) {
  let guard = 0;
  while (state.auction && guard < 100) {
    guard += 1;
    if (state.auction.awaitingPlayer) A.playerAuctionDecision(state, playerBid);
    else if (state.auction.resolved) A.continueAfterAuction(state);
    else break;
  }
}

test('八区地图：217 格、八区连通且规模差不超过 4，每人初始 7 格', () => {
  for (const seed of [1, 42, 2026]) {
    const state = make(seed);
    assert.equal(state.map.cells.length, 217);
    assert.equal(state.players.length, 8);
    assert.ok(Math.max(...state.map.counts) - Math.min(...state.map.counts) <= 4, JSON.stringify(state.map.counts));
    for (let d = 0; d < 8; d += 1) {
      const cells = state.map.cells.filter(c => c.district === d);
      const seen = new Set([cells[0].index]);
      const queue = [cells[0].index];
      while (queue.length) {
        const i = queue.shift();
        A.neighbors(state, i).forEach(n => {
          if (state.map.cells[n].district === d && !seen.has(n)) { seen.add(n); queue.push(n); }
        });
      }
      assert.equal(seen.size, cells.length, `district ${d} connected`);
      assert.equal(ownedCells(state, d).length, 7);
    }
  }
});

test('买地只能邻接且在自己的辖区，跨区/越权被拒绝', () => {
  const state = make();
  const index = adjacentUnowned(state);
  assert.ok(index >= 0);
  const result = A.purchaseLand(state, 0, index);
  assert.equal(result.ok, true, result.error);
  assert.equal(p(state).owned[index], 0);
  assert.equal(p(state).gold, 600 - result.price);

  const foreign = ownedCells(state, 1)[0];
  const before = p(state).gold;
  const denied = A.purchaseLand(state, 0, foreign);
  assert.equal(denied.ok, false);
  assert.equal(p(state).gold, before);
  assert.equal(p(state, 1).owned[foreign], 1);

  const build = A.placeBuilding(state, 0, foreign, 'lumberMill');
  assert.equal(build.ok, false);
});

test('建筑开工扣款、取消退 70%、拆除不退款，资产账目可追踪', () => {
  const state = make();
  const index = ownedCells(state, 0)[0];
  const cost = A.ARENA.buildingCosts.lumberMill;
  const placed = A.placeBuilding(state, 0, index, 'lumberMill');
  assert.equal(placed.ok, true);
  assert.equal(p(state).gold, 600 - cost);
  assert.equal(p(state).investment.buildings, cost);
  const refund = Math.floor(cost * 0.7);
  const cancelled = A.cancelConstruction(state, 0, index);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.refund, refund);
  assert.equal(p(state).gold, 600 - cost + refund);
  assert.equal(p(state).investment.buildings, 0);
  assert.equal(p(state).grid[index], null);

  assert.equal(A.placeBuilding(state, 0, index, 'lumberMill').ok, true);
  A.finishBuilding(p(state), index);
  const gold = p(state).gold;
  assert.equal(A.removeBuilding(state, 0, index).ok, true);
  assert.equal(p(state).gold, gold);
  assert.equal(p(state).investment.buildings, 0);
});

test('订单同序号同分同钱，交付后序号递增且无期限', () => {
  const state = make();
  const first = p(state).order;
  assert.equal(first.number, 1);
  assert.equal(first.baseScore, 300);
  assert.equal(first.gold, 280);
  const need = first.need;
  Object.keys(need).forEach(r => { p(state).resources[r] = need[r]; });
  const gold = p(state).gold;
  const result = A.deliverOrder(state, 0);
  assert.equal(result.ok, true);
  assert.equal(p(state).score, 300);
  assert.equal(p(state).gold, gold + 280);
  assert.equal(p(state).orderNumber, 2);
  assert.equal(p(state).order.number, 2);
  assert.equal(p(state).order.baseScore, 600);
  assert.equal(p(state).order.gold, 400);
  assert.equal(p(state).order.deadline, undefined);
});

test('订单生成可复现、品类不重复且数量为正；落后者复用现有产出', () => {
  const a = make(77);
  const b = make(77);
  for (let i = 0; i < 8; i += 1) assert.deepEqual(a.players[i].order, b.players[i].order);
  const state = make(88);
  const player = p(state);
  // 给末位玩家准备板材厂，订单池必须保底出现板材。
  player.grid[ownedCells(state, 0)[0]] = { type: 'sawmill', ready: true, enabled: true, pollution: 0, outputResource: 'planks' };
  player.score = 0;
  state.players.forEach((other, i) => { if (i !== 0) other.score = 10000 - i; });
  let plankCount = 0;
  for (let i = 0; i < 300; i += 1) {
    const order = A.generateOrder(state, player);
    const keys = Object.keys(order.need);
    assert.equal(new Set(keys).size, keys.length);
    assert.ok(keys.length >= 1 && keys.length <= 3);
    keys.forEach(r => assert.ok(order.need[r] > 0));
    if (keys.includes('planks')) plankCount += 1;
    player.orderNumber += 1;
  }
  assert.equal(plankCount, 300, `plank reuse count ${plankCount}`);
  // 第二、三品类也必须优先复用现有产出；只有订单品类数超过现有种类时才补新链。
  player.orderNumber = 4;
  player.grid[ownedCells(state, 0)[1]] = { type: 'lumberMill', ready: true, enabled: true, outputResource: 'wood' };
  for (let i = 0; i < 100; i += 1) {
    const order = A.generateOrder(state, player);
    assert.ok(order.need.planks && order.need.wood, JSON.stringify(order.need));
    player.orderNumber += 1;
  }
});

test('排行榜按分数、订单数、资金、资产、种子排序', () => {
  const state = make();
  const [a, b] = state.players;
  a.score = 900; b.score = 900;
  a.ordersCompleted = 3; b.ordersCompleted = 2;
  assert.equal(A.rankPlayers(state, false)[0].id, 0);
  a.ordersCompleted = 2; b.ordersCompleted = 2;
  a.gold = 500; b.gold = 700;
  assert.equal(A.rankPlayers(state, false)[0].id, 1);
  b.gold = 500;
  a.investment.land = 300; b.investment.land = 100;
  assert.equal(A.rankPlayers(state, false)[0].id, 0);
});

test('12 回合首次淘汰、20 回合第二次；被淘汰者停止运营', () => {
  const state = make();
  state.players.forEach((pl, i) => { pl.score = i === 1 ? -100 : 1000 + i; pl.gold = 0; });
  for (let turn = 1; turn <= 12; turn += 1) {
    const r = A.endPlayerTurn(state);
    assert.equal(r.ok, true, r.error);
    resolveAuctions(state, false);
    if (state.phase === 'finished') break;
  }
  assert.equal(state.elimination.count, 1);
  assert.equal(state.elimination.history[0].id, 1);
  assert.equal(p(state, 1).alive, false);
  assert.equal(state.turn, 13);
  assert.equal(A.nextEliminationTurn(state), 20);
});

test('拍卖底价/加价正确，玩家成交后付款并取得土地与建筑', () => {
  const state = make();
  const seller = p(state, 1);
  const buyer = p(state, 0);
  const index = ownedCells(state, 1).find(i => A.neighbors(state, i).some(n => buyer.owned[n] === 0));
  assert.ok(index != null, 'seller cell adjacent to buyer');
  seller.investment.land = 240;
  seller.investment.buildings = 180;
  const reserve = A.calcReserve(state, seller);
  assert.equal(reserve, 210);
  assert.equal(A.calcIncrement(reserve), 20);
  seller.grid[index] = { type: 'sawmill', ready: true, enabled: false, pollution: 0, paidCost: 180 };
  seller.alive = false;
  state.players.forEach(other => { if (other.id !== 0 && other.id !== 1) other.gold = 0; });
  state.phase = 'auction';
  A.startAuction(state, seller);
  const auction = state.auction;
  assert.ok(auction.eligible.includes(0));
  assert.equal(auction.awaitingPlayer, true);
  const gold = buyer.gold;
  const decision = A.playerAuctionDecision(state, true);
  assert.equal(decision.ok, true);
  assert.equal(auction.resolved, true);
  assert.equal(auction.result.buyerId, 0);
  assert.equal(buyer.gold, gold - reserve);
  assert.equal(buyer.owned[index], 0);
  assert.equal(buyer.grid[index].type, 'sawmill');
  assert.equal(seller.owned[index], -1);
  assert.equal(seller.grid[index], null);
});

test('30 回合 AI 模拟：账目无负值、无重复归属，订单持续产生', () => {
  const state = make(123);
  let maxTurnMs = 0;
  for (let i = 0; i < 30; i += 1) {
    if (state.phase === 'finished') break;
    p(state, 0).score += 5000; // 让测试玩家避免被淘汰，专注经营不变量。
    const start = Date.now();
    const result = A.endPlayerTurn(state);
    maxTurnMs = Math.max(maxTurnMs, Date.now() - start);
    assert.equal(result.ok, true, result.error);
    resolveAuctions(state, false);
    state.players.forEach(pl => {
      assert.ok(pl.gold >= 0, `${pl.name} gold ${pl.gold}`);
      Object.keys(pl.resources).forEach(r => assert.ok(pl.resources[r] >= -1e-6, `${pl.name} ${r}`));
      pl.owned.forEach((value, index) => {
        if (value === pl.id) assert.notEqual(pl.grid[index] === undefined, true);
      });
    });
    const owners = new Map();
    state.players.forEach(pl => pl.owned.forEach((value, index) => {
      if (value < 0) return;
      assert.equal(value, pl.id);
      assert.equal(owners.has(index), false, `duplicate owner ${index}`);
      owners.set(index, value);
    }));
  }
  assert.ok(state.players.some(pl => pl.ordersCompleted > 0));
  assert.ok(maxTurnMs < 2000, `turn took ${maxTurnMs}ms`);
});

test('污染达到 20 层触发罚款和停交，不直接淘汰', () => {
  const state = make();
  const player = p(state);
  const index = ownedCells(state, 0)[0];
  player.grid[index] = { type: 'sawmill', ready: true, enabled: true, pollution: 20, paidCost: 180 };
  Object.keys(player.order.need).forEach(resource => { player.resources[resource] = player.order.need[resource]; });
  const gold = player.gold;
  state.turn = 5;
  const blocked = A.deliverOrder(state, 0);
  assert.equal(blocked.ok, false, '20 层污染在事故结算前也应禁止交付');
  assert.match(blocked.error, /污染/);
  assert.equal(player.ordersCompleted, 0);
  A.finishTurnForPlayer(state, player);
  assert.equal(player.alive, true);
  assert.ok(player.gold < gold);
  assert.equal(player.deliveryBlockedTurn, 5);
});

test('R3 回归：淘汰者不占实时名次，存活排名连续且补偿按存活后四名', () => {
  const state = make();
  state.players.forEach((pl, i) => { pl.score = 100 - i * 5; });
  const dead = p(state, 1);
  dead.alive = false;
  dead.finalRank = 8;
  dead.score = 99999; // 死者的高分/资产不能压住存活者。
  const ranks = A.ranks(state);
  const alive = state.players.filter(pl => pl.alive).sort((a, b) => ranks[a.id] - ranks[b.id]);
  alive.forEach((pl, i) => assert.equal(ranks[pl.id], i + 1));
  assert.equal(ranks[0], 1);
  assert.equal(ranks[1], 8);
  assert.equal(alive.length, 7);
  // 原第 5 名在死者移除后是存活第 4，不应被当成第 5。
  const fourth = alive[3];
  fourth.orderNumber = 4;
  fourth.grid[ownedCells(state, fourth.id)[0]] = { type: 'sawmill', ready: true, enabled: true, outputResource: 'planks' };
  const order = A.generateOrder(state, fourth);
  assert.ok(order.need.planks, JSON.stringify(order.need));
});

test('R3 回归：污染达到 20 后，先清污或先尝试交付都不能解除本回合禁交', () => {
  for (const cleanFirst of [false, true]) {
    const state = make();
    const player = p(state);
    const index = ownedCells(state, 0)[0];
    player.grid[index] = { type: 'sawmill', ready: true, enabled: true, pollution: 20, paidCost: 180 };
    Object.keys(player.order.need).forEach(resource => { player.resources[resource] = player.order.need[resource]; });
    state.turn = 3;
    if (cleanFirst) {
      assert.equal(A.cleanPollution(state, 0, index).ok, true);
      assert.equal(A.pollutionCount(player), 19);
    }
    const result = A.deliverOrder(state, 0);
    assert.equal(result.ok, false);
    assert.equal(player.deliveryBlockedTurn, 3);
    assert.equal(player.ordersCompleted, 0);
    // 即使继续清到 0，也不能在同一回合补交。
    for (let i = 0; i < 25 && player.grid[index].pollution > 0; i += 1) A.cleanPollution(state, 0, index);
    assert.equal(A.deliverOrder(state, 0).ok, false);
    assert.equal(player.ordersCompleted, 0);
    // 下一回合清除事故标记后，只要库存仍备齐即可恢复交付。
    state.turn = 4;
    player.deliveryBlockedTurn = -1;
    assert.equal(A.deliverOrder(state, 0).ok, true);
    assert.equal(player.ordersCompleted, 1);
  }
});

test('R4 回归：达到 20 后拆除污染建筑不能撤销禁交和事故', () => {
  const state = make();
  const player = p(state);
  const index = ownedCells(state, 0)[0];
  player.grid[index] = { type: 'sawmill', ready: true, enabled: true, pollution: 20, paidCost: 180, costBasis: 180 };
  Object.keys(player.order.need).forEach(resource => { player.resources[resource] = player.order.need[resource]; });
  state.turn = 2;
  const removed = A.removeBuilding(state, 0, index);
  assert.equal(removed.ok, true);
  assert.equal(removed.deliveryBlocked, true);
  assert.equal(player.deliveryBlockedTurn, 2);
  assert.equal(A.deliverOrder(state, 0).ok, false);
  const gold = player.gold;
  A.finishTurnForPlayer(state, player);
  assert.ok(player.gold < gold, '即使拆除后为 0 污染，也应执行已锁定事故的罚款');
  assert.equal(player.ordersCompleted, 0);
});

test('R4 回归：回收站清理前达到 20，仍执行事故且不能自动交付', () => {
  const state = make();
  const player = p(state);
  const cells = ownedCells(state, 0);
  const polluters = [5, 5, 5, 4];
  polluters.forEach((value, i) => {
    player.grid[cells[i]] = { type: 'sawmill', ready: true, enabled: true, pollution: value, pollutionProgress: i === 3 ? 99 : 0, paidCost: 180 };
  });
  player.resources.wood = 400;
  // 回收站放在最后一座（本回合跨 20 的）工厂相邻格。
  const source = cells[3];
  const recyclerIndex = cells.find(i => i !== source && !player.grid[i] && A.neighbors(state, source).includes(i));
  assert.ok(recyclerIndex != null, '测试地图应有相邻空地');
  player.grid[recyclerIndex] = { type: 'recycler', ready: true, enabled: false, pollution: 0 };
  Object.keys(player.order.need).forEach(resource => { player.resources[resource] = player.order.need[resource]; });
  state.turn = 4;
  const gold = player.gold;
  A.finishTurnForPlayer(state, player);
  assert.equal(player.deliveryBlockedTurn, 4);
  assert.ok(player.gold < gold, '回收后低于 20 也应罚款');
  assert.equal(player.ordersCompleted, 0, '事故回合不得自动交付');
});

test('R2 回归：拍卖包含原辖区的全部接壤辖区，而不只看已购地邻接', () => {
  const state = make(42);
  const eliminated = p(state, 1);
  eliminated.alive = false;
  state.players.forEach(pl => { pl.gold = 10000; });
  const expected = new Set();
  state.map.cells.forEach(cell => {
    if (cell.district !== eliminated.seat) return;
    A.neighbors(state, cell.index).forEach(n => {
      const other = state.map.cells[n].district;
      if (other !== eliminated.seat) expected.add(other);
    });
  });
  A.startAuction(state, eliminated);
  assert.deepEqual([...state.auction.eligible].sort((a, b) => a - b), [...expected].sort((a, b) => a - b));
});

test('R1 回归：污染每 100 产出增加 1 层', () => {
  const state = make();
  const player = p(state);
  const index = ownedCells(state, 0)[0];
  player.grid[index] = { type: 'sawmill', ready: true, enabled: true, pollution: 0, pollutionProgress: 0 };
  player.resources.wood = 1000;
  // 直接通过 100 单位产出路径验证：生产 40 板材不会跳成 2 层污染。
  A.finishTurnForPlayer(state, player);
  const cell = player.grid[index];
  assert.ok((cell.pollution || 0) <= 1, `pollution ${cell.pollution}`);
});

test('R1 回归：所有玩家每回合最多主动交付一次', () => {
  const state = make();
  const player = p(state);
  const order = player.order;
  Object.keys(order.need).forEach(r => { player.resources[r] = order.need[r] * 3; });
  assert.equal(A.deliverOrder(state, 0).ok, true);
  const second = A.deliverOrder(state, 0);
  assert.equal(second.ok, false);
  assert.match(second.error, /本回合已交付/);
  assert.equal(player.ordersCompleted, 1);
  player.deliveredThisTurn = false;
  Object.keys(player.order.need).forEach(r => { player.resources[r] = player.order.need[r]; });
  assert.equal(A.deliverOrder(state, 0).ok, true);
  assert.equal(player.ordersCompleted, 2);
});

test('R1 回归：超电收购可自动待机，回合结算不会被锁死；生产遵守电力', () => {
  const state = make();
  const player = p(state);
  const cells = ownedCells(state, 0);
  for (let i = 0; i < 4; i += 1) {
    player.grid[cells[i]] = { type: 'sawmill', ready: true, enabled: true, pollution: 0, paidCost: 180 };
  }
  assert.ok(A.powerUsage(player) > A.powerLimit(player));
  const result = A.endPlayerTurn(state);
  assert.equal(result.ok, true, result.error);
  assert.ok(A.powerUsage(player) <= A.powerLimit(player));
  const ai = p(state, 1);
  const aiCells = ownedCells(state, 1);
  for (let i = 0; i < 4; i += 1) ai.grid[aiCells[i]] = { type: 'sawmill', ready: true, enabled: true, pollution: 0 };
  ai.resources.wood = 1000;
  const before = ai.resources.wood;
  A.finishTurnForPlayer(state, ai);
  assert.ok(A.powerUsage(ai) <= A.powerLimit(ai), 'AI 超电也应自动待机');
  assert.ok(ai.resources.wood >= before - 120 - 1e-6 && ai.resources.wood <= before, '只应让电力内的最多 3 座板材厂生产，而非 4 座同时满负荷');
});

test('R1 回归：收购建筑按成交价作为退款/资产基础，不能原价套利', () => {
  const state = make();
  const seller = p(state, 1);
  const buyer = p(state, 0);
  const index = ownedCells(state, 1).find(i => A.neighbors(state, i).some(n => buyer.owned[n] === 0));
  seller.investment.land = 0;
  seller.investment.buildings = 180;
  seller.grid[index] = { type: 'sawmill', ready: false, turnsLeft: 2, enabled: false, pollution: 0, paidCost: 180 };
  seller.alive = false;
  state.players.forEach(other => { if (other.id !== 0 && other.id !== 1) other.gold = 0; });
  state.phase = 'auction';
  A.startAuction(state, seller);
  assert.equal(A.playerAuctionDecision(state, true).ok, true);
  const cell = buyer.grid[index];
  assert.ok(cell.costBasis <= A.calcReserve(state, seller));
  state.phase = 'planning'; // 直接验证成交后的取消操作，不经过回合推进。
  const beforeInvestment = buyer.investment.buildings;
  const gold = buyer.gold;
  const refund = Math.floor(cell.costBasis * 0.7);
  const cancelled = A.cancelConstruction(state, 0, index);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.refund, refund);
  assert.equal(buyer.gold, gold + refund);
  assert.equal(buyer.investment.buildings, beforeInvestment - cell.costBasis);
  assert.ok(buyer.investment.buildings >= 0);
});

test('R1 回归：零投入标的底价为 0；库存会影响订单数量', () => {
  const state = make();
  const seller = p(state, 1);
  seller.investment.land = 0;
  seller.investment.buildings = 0;
  assert.equal(A.calcReserve(state, seller), 0);
  const low = make(9);
  const high = make(9);
  low.players[0].resources.planks = 0;
  high.players[0].resources.planks = 10000;
  // 强制同一种首个品类，比较库存修正后的订单量。
  low.players[0].orderNumber = 4;
  high.players[0].orderNumber = 4;
  let sawDifference = false;
  for (let i = 0; i < 20 && !sawDifference; i += 1) {
    const a = A.generateOrder(low, low.players[0]);
    const b = A.generateOrder(high, high.players[0]);
    if (a.need.planks && b.need.planks && a.need.planks !== b.need.planks) sawDifference = true;
  }
  assert.equal(typeof A.generateOrder(low, low.players[0]).need, 'object');
  assert.ok(sawDifference, '库存差异应在订单量上体现');
});

test('R1 回归：完整七次淘汰到唯一冠军，玩家出局后可继续观战结算', () => {
  const state = make(2026);
  state.players.forEach((pl, i) => { pl.score = i === 0 ? 90000 : 1000 + i * 30; pl.gold = 500; });
  let guard = 0;
  while (state.phase !== 'finished' && guard < 100) {
    guard += 1;
    if (state.phase === 'auction') resolveAuctions(state, false);
    else {
      const result = A.endPlayerTurn(state);
      assert.equal(result.ok, true, result.error);
      if (state.auction) resolveAuctions(state, false);
    }
  }
  assert.equal(state.phase, 'finished');
  assert.equal(state.elimination.count, 7);
  assert.equal(state.players.filter(pl => pl.alive).length, 1);
  assert.equal(state.winnerId, 0);
});
