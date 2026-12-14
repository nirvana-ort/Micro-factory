(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./game.js') : root.MiniFactory);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MiniFactoryArena = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (M) {
  'use strict';

  const C = M.CONFIG;
  const RESOURCES = M.RESOURCES;
  const RESOURCE_KEYS = M.RESOURCE_KEYS;
  const PRODUCTION_ORDER = M.PRODUCTION_ORDER;

  const ARENA = {
    playerCount: 8,
    radius: 8,
    initialOwnedRadius: 1,
    initialGold: 600,
    initialPowerLimit: 6,
    firstEliminationTurn: 12,
    eliminationInterval: 8,
    maxEliminations: 7,
    cancelRefundRate: 0.7,
    pollutionLimit: C.pollutionLimit || 20,
    pollutionFine: 200,
    pollutionCleanLayers: 10,
    landPrices: { 2: 120, 3: 240, 4: 360 },
    buildingCosts: {
      ironMine: 120, lumberMill: 120, silicaMine: 120, copperMine: 160,
      sawmill: 180, alloyFoundry: 220, chipPlant: 220,
      furniturePlant: 260, machineryPlant: 300, electronicsPlant: 300,
      power: 320, recycler: 240
    },
    aiNames: ['橡木姐', '齿轮陈', '硅基老周', '铜哨阿岚', '板材老王', '芯片小七', '烟囱伯', '雾港安娜'],
    colors: ['#3f7d5c', '#b06a4b', '#557a9d', '#8a6f9e', '#a8843e', '#4f8d8a', '#9c5b67', '#6d7650']
  };

  const RESOURCE_BUILDING = {};
  Object.keys(C.buildings).forEach(type => {
    const output = C.buildings[type].outputResource;
    if (output) RESOURCE_BUILDING[output] = type;
  });
  const BASE_OUTPUT = {};
  RESOURCE_KEYS.forEach(resource => {
    const type = RESOURCE_BUILDING[resource];
    BASE_OUTPUT[resource] = type ? C.buildings[type].output : 20;
  });

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createMap(seed) {
    const cells = [];
    const keyIndex = new Map();
    for (let q = -ARENA.radius; q <= ARENA.radius; q += 1) {
      const rMin = Math.max(-ARENA.radius, -q - ARENA.radius);
      const rMax = Math.min(ARENA.radius, -q + ARENA.radius);
      for (let r = rMin; r <= rMax; r += 1) {
        const index = cells.length;
        const cell = { q, r, ring: M.hexDistanceCoords({ q: 0, r: 0 }, { q, r }), index, district: -1 };
        cells.push(cell);
        keyIndex.set(q + ',' + r, index);
      }
    }
    const at = (q, r) => keyIndex.get(q + ',' + r);
    const neighborsOf = index => {
      const cell = cells[index];
      return [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]
        .map(d => at(cell.q + d[0], cell.r + d[1])).filter(i => i != null);
    };
    const ring5 = cells.filter(c => c.ring === 5);
    ring5.sort((a, b) => Math.atan2(a.r + a.q / 2, a.q) - Math.atan2(b.r + b.q / 2, b.q));
    const seeds = [];
    for (let i = 0; i < ARENA.playerCount; i += 1) {
      seeds.push(ring5[Math.floor(i * ring5.length / ARENA.playerCount)].index);
    }
    // 从八个出生点同步生长：优先靠近各自中心，同时保持面积均衡。
    // 相比简单最近距离切分，这里不会形成从圆心放射的狭长楔形。
    const counts = new Array(ARENA.playerCount).fill(0);
    seeds.forEach((index, district) => {
      cells[index].district = district;
      counts[district] = 1;
    });
    const targetSize = Math.ceil(cells.length / ARENA.playerCount);
    const frontiers = Array.from({ length: ARENA.playerCount }, () => new Set());
    const refreshFrontier = district => {
      frontiers[district].clear();
      cells.forEach(cell => {
        if (cell.district === -1 && neighborsOf(cell.index).some(n => cells[n].district === district)) frontiers[district].add(cell.index);
      });
    };
    for (let district = 0; district < ARENA.playerCount; district += 1) refreshFrontier(district);
    let remaining = cells.length - seeds.length;
    while (remaining > 0) {
      const available = [];
      for (let district = 0; district < ARENA.playerCount; district += 1) {
        if (counts[district] >= targetSize) continue;
        // 清理已被其他辖区抢先分配的边界格。
        for (const index of frontiers[district]) if (cells[index].district !== -1) frontiers[district].delete(index);
        if (frontiers[district].size) available.push(district);
      }
      if (!available.length) break;
      const minCount = Math.min(...available.map(d => counts[d]));
      let pick = null;
      available.filter(d => counts[d] <= minCount + 1).forEach(district => {
        frontiers[district].forEach(index => {
          const cell = cells[index];
          const option = { index, district, distance: M.hexDistanceCoords(cell, cells[seeds[district]]) };
          if (!pick || option.distance < pick.distance ||
            (option.distance === pick.distance && (counts[district] < counts[pick.district] ||
              (counts[district] === counts[pick.district] && (district < pick.district ||
                (district === pick.district && index < pick.index)))))) pick = option;
        });
      });
      if (!pick) break;
      cells[pick.index].district = pick.district;
      counts[pick.district] += 1;
      refreshFrontier(pick.district);
      remaining -= 1;
    }
    // 极端边界下若还有未分配格，交给相邻辖区；正常 217 格地图不会进入此分支。
    cells.forEach(cell => {
      if (cell.district !== -1) return;
      const adjacent = neighborsOf(cell.index).map(n => cells[n].district).find(d => d >= 0);
      cell.district = adjacent == null ? 0 : adjacent;
      counts[cell.district] += 1;
    });

    const neighbors = cells.map(c => neighborsOf(c.index));
    return { cells, at, neighbors, seeds, counts, seed };
  }

  function emptyResources() {
    const result = {};
    RESOURCE_KEYS.forEach(key => { result[key] = C.initialResources[key] || 0; });
    return result;
  }

  function createPlayer(id, name, isAI, seat, rngValue) {
    return {
      id, name, isAI, seat, color: ARENA.colors[seat], alive: true,
      eliminatedTurn: null, finalRank: null,
      gold: ARENA.initialGold,
      resources: emptyResources(),
      owned: new Array(0), grid: new Array(0),
      heat: 0, overloadArmed: false, didOverload: false,
      score: 0, orderNumber: 1, order: null, ordersCompleted: 0,
      deliveredThisTurn: false, deliveryBlockedTurn: -1,
      investment: { land: 0, buildings: 0, acquisitions: 0 },
      stats: {
        produced: (() => { const p = {}; RESOURCE_KEYS.forEach(k => { p[k] = 0; }); return p; })(),
        buildingsConstructed: 0, landPurchased: 0, ordersCompleted: 0,
        orderCompletionTurns: [], pollutionPeak: 0, recycled: 0,
        acquisitionsWon: 0, auctionSpent: 0
      },
      ai: isAI ? {
        aggression: 0.75 + rngValue() * 0.5,
        expansion: 0.7 + rngValue() * 0.6,
        savings: 90 + Math.floor(rngValue() * 90),
        bias: rngValue()
      } : null,
      tiebreak: rngValue()
    };
  }

  function createGame(options) {
    options = options || {};
    const seed = options.seed == null ? (Date.now() % 2147483647) : options.seed;
    const rng = mulberry32(seed);
    const map = createMap(seed);
    const players = [];
    for (let seat = 0; seat < ARENA.playerCount; seat += 1) {
      const isAI = seat !== 0;
      const player = createPlayer(seat, isAI ? ARENA.aiNames[seat - 1] : (options.playerName || '玩家'), isAI, seat, rng);
      player.owned = new Array(map.cells.length).fill(-1);
      player.grid = new Array(map.cells.length).fill(null);
      map.cells.forEach(cell => {
        if (M.hexDistanceCoords(cell, map.cells[map.seeds[seat]]) <= ARENA.initialOwnedRadius) {
          player.owned[cell.index] = seat;
        }
      });
      players.push(player);
    }
    const state = {
      seed, map, players, turn: 1, phase: 'planning',
      rngState: seed, rng: null,
      elimination: { count: 0, nextTurn: ARENA.firstEliminationTurn, history: [] },
      auction: null, logs: [], result: null, winnerId: null,
      lastEvents: null, totalTurns: 0
    };
    state.rng = rng;
    players.forEach(player => { player.order = generateOrder(state, player); });
    log(state, '8 位工坊主已就位。第 12 回合结束后将淘汰末位，之后每 8 回合淘汰一人。', 'order');
    return state;
  }

  function log(state, text, type) {
    state.logs.push({ turn: state.turn, text, type: type || 'info' });
    if (state.logs.length > 240) state.logs.shift();
  }

  function alivePlayers(state) { return state.players.filter(p => p.alive); }
  function getPlayer(state, id) { return state.players.find(p => p.id === id) || null; }
  function playerOfIndex(state, index) {
    for (const p of state.players) if (p.owned[index] === p.id) return p;
    return null;
  }
  function ownerId(state, index) {
    for (const p of state.players) if (p.owned[index] === p.id) return p.id;
    return -1;
  }

  function rngNext(state) { return state.rng(); }

  function assetValue(p) { return p.investment.land + p.investment.buildings; }

  function rankPlayers(state, onlyAlive) {
    return state.players
      .filter(p => !onlyAlive || p.alive)
      .slice()
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.ordersCompleted !== a.ordersCompleted) return b.ordersCompleted - a.ordersCompleted;
        if (b.gold !== a.gold) return b.gold - a.gold;
        const assetDiff = assetValue(b) - assetValue(a);
        if (assetDiff !== 0) return assetDiff;
        return a.tiebreak - b.tiebreak;
      });
  }
  function ranks(state) {
    // 实时榜单只计算存活者，名次从 1 连续编号；淘汰者使用淘汰时固定的 finalRank。
    const result = {};
    rankPlayers(state, true).forEach((p, i) => { result[p.id] = i + 1; });
    state.players.forEach(p => { if (!p.alive) result[p.id] = p.finalRank; });
    return result;
  }

  // ---------- 地图、权限与建筑 ----------
  function neighbors(state, index) { return state.map.neighbors[index] || []; }
  function distanceToSeed(state, playerId, index) {
    const p = getPlayer(state, playerId);
    return M.hexDistanceCoords(state.map.cells[index], state.map.cells[state.map.seeds[p.seat]]);
  }
  function landPrice(state, playerId, index) {
    const d = distanceToSeed(state, playerId, index);
    return ARENA.landPrices[Math.min(4, Math.max(2, d))] || 360;
  }
  function owns(p, index) { return p.owned[index] === p.id; }

  function canOperate(state, p, index) {
    return Boolean(p && p.alive && owns(p, index));
  }

  function getPurchaseStatus(state, p, index) {
    if (!p || !p.alive) return { ok: false, error: '参赛者已被淘汰。' };
    if (!state.map.cells[index]) return { ok: false, error: '无效地块。' };
    if (owns(p, index)) return { ok: false, code: 'owned', error: '这块地已经属于你。' };
    if (ownerId(state, index) >= 0) return { ok: false, code: 'foreign', error: '这是其他工坊主的地产。' };
    if (!neighbors(state, index).some(n => owns(p, n))) return { ok: false, code: 'isolated', error: '只能购买与你现有厂区邻接的土地。' };
    const district = state.map.cells[index].district;
    const districtHasOwner = state.players.some(other => other.owned.some((value, i) => value === other.id && state.map.cells[i].district === district));
    // 与自有地产直接接壤的无主森林可以沿边界自然扩张；
    // 不相邻的其他辖区仍须通过拍卖获得地产后才能继续购买。
    const adjacentOwned = neighbors(state, index).some(n => owns(p, n));
    const allowedDistrict = adjacentOwned || p.seat === district || !districtHasOwner || state.map.cells.some((cell, i) => cell.district === district && owns(p, i));
    if (!allowedDistrict) return { ok: false, code: 'locked', error: '该辖区尚未通过收购开放，不能越过红线扩张。' };
    const price = landPrice(state, p.id, index);
    if (p.gold < price) return { ok: false, code: 'gold', error: '金币不足，需要 ' + price + ' 金。', price };
    return { ok: true, price };
  }

  function purchaseLand(state, playerId, index) {
    const p = getPlayer(state, playerId);
    if (state.phase !== 'planning') return { ok: false, error: '当前不能买地。' };
    const status = getPurchaseStatus(state, p, index);
    if (!status.ok) return status;
    p.gold -= status.price;
    p.owned[index] = p.id;
    p.investment.land += status.price;
    p.stats.landPurchased += 1;
    log(state, p.name + ' 购入一块森林地，花费 ' + status.price + ' 金。');
    return { ok: true, price: status.price };
  }

  function constructionPower(cell) { return C.buildings[cell.type].constructionPower || C.constructionPower; }
  function activePower(p, index) {
    const cell = p.grid[index];
    if (!cell) return 0;
    if (!cell.ready) return cell.paused ? 0 : constructionPower(cell);
    if (!cell.enabled || !M.PRODUCTION_TYPES.includes(cell.type)) return 0;
    if ((cell.pollution || 0) >= C.pollutionMaxPerBuilding) return 0;
    return C.buildings[cell.type].power;
  }
  function powerUsage(p) { return p.grid.reduce((sum, cell, i) => sum + activePower(p, i), 0); }
  function powerLimit(p) {
    let plants = 0;
    p.grid.forEach(cell => { if (cell && cell.ready && cell.type === 'power') plants += 1; });
    return ARENA.initialPowerLimit + plants * C.powerPerPlant;
  }

  function autoBalancePower(p) {
    if (powerUsage(p) <= powerLimit(p)) return [];
    const disabled = [];
    const order = ['electronicsPlant', 'machineryPlant', 'furniturePlant', 'chipPlant', 'alloyFoundry', 'sawmill', 'copperMine', 'silicaMine', 'ironMine', 'lumberMill'];
    for (const type of order) {
      for (let i = p.grid.length - 1; i >= 0; i -= 1) {
        const cell = p.grid[i];
        if (powerUsage(p) <= powerLimit(p)) return disabled;
        if (cell && cell.ready && cell.enabled && cell.type === type) { cell.enabled = false; disabled.push(i); }
      }
    }
    for (let i = 0; i < p.grid.length && powerUsage(p) > powerLimit(p); i += 1) {
      const cell = p.grid[i];
      if (cell && !cell.ready && !cell.paused) { cell.paused = true; disabled.push(i); }
    }
    return disabled;
  }

  function clusterInfo(state, p, index) {
    const empty = { sameCount: 0, sameBonus: 0, supplyCount: 0, supplyBonus: 0, complete: false, completeBonus: 0, totalBonus: 0 };
    const cell = p.grid[index];
    if (!cell || !cell.ready || !M.PRODUCTION_TYPES.includes(cell.type)) return empty;
    const definition = C.buildings[cell.type];
    const adjacent = [];
    neighbors(state, index).forEach(i => {
      const other = p.grid[i];
      if (other && other.ready && other.enabled && M.PRODUCTION_TYPES.includes(other.type) && (other.pollution || 0) < C.pollutionMaxPerBuilding) adjacent.push(i);
    });
    const same = adjacent.filter(i => p.grid[i].type === cell.type).slice(0, C.cluster.sameMax);
    const suppliers = [];
    const customers = [];
    adjacent.forEach(i => {
      const other = C.buildings[p.grid[i].type];
      if (definition.input && definition.input[other.outputResource]) suppliers.push(i);
      if (other.input && other.input[definition.outputResource]) customers.push(i);
    });
    const connections = [...new Set(suppliers.concat(customers))].slice(0, C.cluster.supplyMax);
    const requiredInputs = Object.keys(definition.input || {});
    const missingInputs = requiredInputs.filter(resource => !suppliers.some(i => C.buildings[p.grid[i].type].outputResource === resource));
    let complete = false;
    if (definition.category === 'raw') complete = customers.length >= 1;
    else if (definition.category === 'intermediate') complete = missingInputs.length === 0 && customers.length >= 1;
    else complete = missingInputs.length === 0;
    const sameBonus = same.length * C.cluster.samePerNeighbor;
    const supplyBonus = connections.length * C.cluster.supplyPerNeighbor;
    const completeBonus = complete ? C.cluster.completeBonus : 0;
    return {
      sameCount: same.length, sameBonus, supplyCount: connections.length, supplyBonus,
      complete, completeBonus, missingInputs,
      totalBonus: Math.min(C.cluster.maxBonus, sameBonus + supplyBonus + completeBonus)
    };
  }

  function efficiency(state, p, index) {
    const cell = p.grid[index];
    if (!cell || !cell.ready || !M.PRODUCTION_TYPES.includes(cell.type)) return 0;
    if ((cell.pollution || 0) >= C.pollutionMaxPerBuilding) return 0;
    const cluster = clusterInfo(state, p, index);
    return Math.max(0, Math.min(C.efficiencyMax, 1 - p.heat * C.heatPerOverload - (cell.pollution || 0) * C.pollutionPerLayer + cluster.totalBonus));
  }

  function placeBuilding(state, playerId, index, type) {
    const p = getPlayer(state, playerId);
    if (state.phase !== 'planning' || !p || !p.alive) return { ok: false, error: '当前不能建造。' };
    if (!C.buildings[type]) return { ok: false, error: '未知建筑。' };
    if (!owns(p, index)) return { ok: false, error: '只能在自己的土地上建造。' };
    if (p.grid[index]) return { ok: false, error: '该格已有建筑或工程。' };
    const definition = C.buildings[type];
    const requiredPower = constructionPower({ type });
    if (powerUsage(p) + requiredPower > powerLimit(p)) return { ok: false, error: '施工电力不足，需要 ' + requiredPower + ' 电。' };
    const cost = ARENA.buildingCosts[type] || 0;
    if (p.gold < cost) return { ok: false, error: '金币不足，需要 ' + cost + ' 金。', cost };
    p.gold -= cost;
    p.investment.buildings += cost;
    p.grid[index] = {
      type, ready: false, paused: false, enabled: false,
      turnsLeft: definition.buildTurns, progress: 0, pollution: 0, pollutionProgress: 0,
      paidCost: cost
    };
    return { ok: true, cost, turnsLeft: definition.buildTurns };
  }

  function cancelConstruction(state, playerId, index) {
    const p = getPlayer(state, playerId);
    const cell = p && p.grid[index];
    if (state.phase !== 'planning' || !cell || cell.ready) return { ok: false, error: '这里没有可取消的工程。' };
    const costBasis = cell.costBasis != null ? cell.costBasis : (cell.paidCost || 0);
    const refund = Math.floor(costBasis * ARENA.cancelRefundRate);
    p.gold += refund;
    p.investment.buildings -= costBasis;
    p.grid[index] = null;
    return { ok: true, refund };
  }

  function removeBuilding(state, playerId, index) {
    const p = getPlayer(state, playerId);
    const cell = p && p.grid[index];
    if (state.phase !== 'planning' || !cell || !cell.ready) return { ok: false, error: '只能拆除已竣工建筑。' };
    // 拆除前已达事故阈值时，不能通过移除污染源撤销本回合停产与罚款。
    lockPollutionIncident(state, p);
    const deliveryBlocked = p.deliveryBlockedTurn === state.turn;
    p.investment.buildings -= cell.costBasis != null ? cell.costBasis : (cell.paidCost || 0);
    p.grid[index] = null;
    return { ok: true, deliveryBlocked };
  }

  function setPaused(state, playerId, index, paused) {
    const p = getPlayer(state, playerId);
    const cell = p && p.grid[index];
    if (state.phase !== 'planning' || !cell || cell.ready) return { ok: false, error: '没有在建工程。' };
    if (!paused && cell.paused && powerUsage(p) + constructionPower(cell) > powerLimit(p)) return { ok: false, error: '恢复施工会超过电力上限。' };
    cell.paused = Boolean(paused);
    return { ok: true };
  }

  function instantComplete(state, playerId, index) {
    const p = getPlayer(state, playerId);
    const cell = p && p.grid[index];
    if (state.phase !== 'planning' || !cell || cell.ready) return { ok: false, error: '没有可竣工的工程。' };
    const fee = C.instantCostPerRemainingTurn * cell.turnsLeft;
    if (p.gold < fee) return { ok: false, error: '加急需要 ' + fee + ' 金。' };
    p.gold -= fee;
    finishBuilding(p, index);
    return { ok: true, fee };
  }

  function finishBuilding(p, index) {
    const cell = p.grid[index];
    if (!cell) return;
    cell.ready = true; cell.paused = false; cell.turnsLeft = 0; cell.enabled = false;
    p.stats.buildingsConstructed += 1;
    if (M.PRODUCTION_TYPES.includes(cell.type) && powerUsage(p) + C.buildings[cell.type].power <= powerLimit(p)) cell.enabled = true;
  }

  function toggleBuilding(state, playerId, index) {
    const p = getPlayer(state, playerId);
    const cell = p && p.grid[index];
    if (state.phase !== 'planning' || !cell || !cell.ready || !M.PRODUCTION_TYPES.includes(cell.type)) return { ok: false, error: '只能开关已竣工的生产建筑。' };
    if (!cell.enabled && powerUsage(p) + C.buildings[cell.type].power > powerLimit(p)) return { ok: false, error: '开启后会超过电力上限。' };
    cell.enabled = !cell.enabled;
    return { ok: true, enabled: cell.enabled };
  }

  function cleanPollution(state, playerId, index) {
    const p = getPlayer(state, playerId);
    const cell = p && p.grid[index];
    if (state.phase !== 'planning' || !cell || !cell.ready || !(cell.pollution > 0)) return { ok: false, error: '该建筑没有可清理的污染。' };
    if (lockPollutionIncident(state, p)) {
      log(state, p.name + ' 的污染达到 20 层，清理不能解除本回合交付禁令。', 'danger');
    }
    const cost = cell.pollution * C.cleanCostPerLayer;
    if (p.gold < cost) return { ok: false, error: '清污需要 ' + cost + ' 金。' };
    p.gold -= cost; cell.pollution -= 1; p.stats.recycled += 1;
    return { ok: true, cost };
  }

  function setOverload(state, playerId, armed) {
    const p = getPlayer(state, playerId);
    if (state.phase !== 'planning' || !p) return { ok: false, error: '当前不能调整过载。' };
    p.overloadArmed = Boolean(armed);
    return { ok: true };
  }

  // ---------- 订单 ----------
  function orderBaseScore(n) { return 300 * n; }
  function orderGold(n) { return 280 + 120 * (n - 1); }

  function resourceTier(resource) {
    if (M.RAW_TYPES.includes(RESOURCE_BUILDING[resource])) return 0;
    if (M.INTERMEDIATE_TYPES.includes(RESOURCE_BUILDING[resource])) return 1;
    return 2;
  }

  function existingOutputs(p, includeConstruction) {
    const set = new Set();
    p.grid.forEach(cell => {
      if (!cell || !C.buildings[cell.type].outputResource) return;
      if (cell.ready || includeConstruction) set.add(C.buildings[cell.type].outputResource);
    });
    return [...set];
  }

  function orderItemCount(n, rng) {
    if (n <= 1) return 1;
    if (n <= 3) return rng() < 0.55 ? 1 : 2;
    if (n <= 6) return 2;
    return rng() < 0.5 ? 2 : 3;
  }

  function generateOrder(state, p) {
    const n = p.orderNumber;
    const rng = state.rng;
    const aliveCount = alivePlayers(state).length;
    const rank = ranks(state)[p.id] || aliveCount;
    const behind = aliveCount > 1 ? (rank - 1) / (aliveCount - 1) : 1;
    const comebackCutoff = Math.max(1, aliveCount - 3); // 后四名；不足四人时全员。
    const ownedOutputs = existingOutputs(p, true);
    let pool = RESOURCE_KEYS.filter(resource => {
      const tier = resourceTier(resource);
      if (n <= 1) return ['planks', 'furniture'].includes(resource);
      if (n <= 3) return tier <= 1 || ['furniture'].includes(resource);
      if (n <= 6) return tier <= 2;
      return true;
    });
    if (!pool.length) pool = RESOURCE_KEYS.slice();

    const count = Math.min(orderItemCount(n, rng), pool.length);
    const chosen = [];
    const weightedPick = preferOwned => {
      const candidates = pool.filter(r => !chosen.includes(r));
      const weights = candidates.map(resource => {
        let weight = 1;
        const owned = ownedOutputs.includes(resource);
        if (preferOwned && owned) weight += 3 + behind * 8;
        if (!preferOwned && !owned) weight += 1.5 + (1 - behind) * 1.5;
        if (n <= 3 && resourceTier(resource) === 2) weight *= 0.55;
        return weight;
      });
      const total = weights.reduce((a, b) => a + b, 0);
      let roll = rng() * total;
      for (let i = 0; i < candidates.length; i += 1) {
        roll -= weights[i];
        if (roll <= 0) return candidates[i];
      }
      return candidates[candidates.length - 1];
    };

    // 后 4 名至少一种需求来自现有产出；排名越靠后权重越高。
    const reusable = ownedOutputs.filter(r => pool.includes(r));
    if (rank >= comebackCutoff && reusable.length > 0) {
      // 落后补偿：现有产出能覆盖几个品类，就先填几个；只有品类不足时才补新链。
      const shuffled = reusable.slice();
      for (let i = shuffled.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      chosen.push(...shuffled.slice(0, count));
    }
    while (chosen.length < count) chosen.push(weightedPick(chosen.length === 0 && behind > 0.45));

    const need = {};
    chosen.forEach(resource => {
      const base = BASE_OUTPUT[resource] || 20;
      const ownedCount = p.grid.filter(cell => cell && C.buildings[cell.type].outputResource === resource).length;
      const stock = Math.floor((p.resources && p.resources[resource]) || 0);
      const factor = 1.4 + rng() * 1.35;
      // 库存充裕时订单量适度增加，库存很低时降低起步量；同状态下仍由种子决定随机因子。
      const stockFactor = stock >= base * 2 ? 1.18 : stock < base ? 0.82 : 1;
      let amount = Math.max(1, Math.round(base * factor * stockFactor / 5) * 5);
      if (ownedCount > 1) amount = Math.round(amount * Math.min(1.6, 1 + (ownedCount - 1) * 0.18) / 5) * 5;
      if (resourceTier(resource) === 0) amount = Math.max(40, amount);
      need[resource] = amount;
    });
    return { number: n, need, baseScore: orderBaseScore(n), gold: orderGold(n), generatedTurn: state.turn };
  }

  function orderShortage(p, order) {
    return Object.keys(order.need).filter(resource => p.resources[resource] < order.need[resource])
      .map(resource => ({ resource, missing: order.need[resource] - Math.floor(p.resources[resource]) }));
  }
  function canDeliver(p) {
    return p.order && orderShortage(p, p.order).length === 0;
  }

  function deliverOrder(state, playerId) {
    const p = getPlayer(state, playerId);
    if (state.phase !== 'planning' || !p || !p.alive || !p.order) return { ok: false, error: '当前没有可交付订单。' };
    if (p.deliveredThisTurn) return { ok: false, error: '本回合已交付，请结束回合后继续。' };
    if (lockPollutionIncident(state, p)) {
      log(state, p.name + ' 的污染达到 20 层，本回合禁止交付。', 'danger');
    }
    if (p.deliveryBlockedTurn === state.turn) return { ok: false, error: '本回合已触发环保停产，清理污染后也不能在本回合交付。' };
    const shortage = orderShortage(p, p.order);
    if (shortage.length) return { ok: false, error: '库存不足。', shortage };
    const order = p.order;
    Object.keys(order.need).forEach(resource => { p.resources[resource] -= order.need[resource]; });
    p.score += order.baseScore;
    p.gold += order.gold;
    p.ordersCompleted += 1;
    p.stats.ordersCompleted += 1;
    p.stats.orderCompletionTurns.push(state.turn);
    p.stats.goldEarned = (p.stats.goldEarned || 0) + order.gold;
    p.deliveredThisTurn = true;
    p.orderNumber += 1;
    p.order = generateOrder(state, p);
    log(state, p.name + ' 交付第 ' + order.number + ' 单，+' + order.baseScore + ' 分、+' + order.gold + ' 金。', 'order');
    return { ok: true, score: order.baseScore, gold: order.gold, next: p.order };
  }

  // ---------- 生产与回合结算 ----------
  function pollutionCount(p) {
    let total = 0;
    p.grid.forEach(cell => { if (cell && cell.ready) total += cell.pollution || 0; });
    return total;
  }

  function addPollution(state, p, index, amount) {
    const cell = p.grid[index];
    if (!C.buildings[cell.type].pollution || amount <= 0) return;
    cell.pollutionProgress = (cell.pollutionProgress || 0) + amount;
    const layers = Math.floor((cell.pollutionProgress + 1e-9) / C.pollutionPerOutput);
    if (layers <= 0) return;
    cell.pollutionProgress -= layers * C.pollutionPerOutput;
    cell.pollution = Math.min(C.pollutionMaxPerBuilding, cell.pollution + layers);
    if (cell.pollution >= C.pollutionMaxPerBuilding) cell.enabled = false;
  }

  function resolveProduction(state, p) {
    const events = [];
    const multiplier = p.didOverload ? 2 : 1;
    PRODUCTION_ORDER.forEach(type => {
      p.grid.forEach((building, index) => {
        if (!building || building.type !== type || !building.ready || !building.enabled) return;
        const eff = efficiency(state, p, index);
        if (eff <= 0) return;
        if (powerUsage(p) > powerLimit(p)) return;
        const definition = C.buildings[type];
        const canAfford = Object.keys(definition.input || {}).every(r => p.resources[r] >= definition.input[r]);
        if (!canAfford) return;
        Object.keys(definition.input || {}).forEach(r => { p.resources[r] -= definition.input[r]; });
        const gained = definition.output * eff * multiplier;
        building.progress = (building.progress || 0) + gained;
        const amount = Math.floor(building.progress + 1e-9);
        if (amount > 0) {
          building.progress -= amount;
          const resource = definition.outputResource;
          p.resources[resource] += amount;
          p.stats.produced[resource] += amount;
          if (definition.pollution) addPollution(state, p, index, amount);
          events.push({ playerId: p.id, index, resource, amount, efficiency: eff });
        }
      });
    });
    p.stats.pollutionPeak = Math.max(p.stats.pollutionPeak, pollutionCount(p));
    return events;
  }

  function resolveRecyclers(state, p) {
    const covered = new Set();
    const mapDistance = (a, b) => M.hexDistanceCoords(state.map.cells[a], state.map.cells[b]);
    p.grid.forEach((cell, index) => {
      if (!cell || !cell.ready || cell.type !== 'recycler') return;
      p.grid.forEach((target, targetIndex) => {
        if (target && target.ready && C.buildings[target.type].pollution && mapDistance(index, targetIndex) <= C.recyclerRange) covered.add(targetIndex);
      });
    });
    let cleaned = 0;
    covered.forEach(index => { if (p.grid[index].pollution > 0) { p.grid[index].pollution -= 1; cleaned += 1; } });
    return cleaned;
  }

  function advanceConstruction(p) {
    const completed = [];
    p.grid.forEach((cell, index) => {
      if (!cell || cell.ready || cell.paused) return;
      cell.turnsLeft -= 1;
      if (cell.turnsLeft <= 0) { finishBuilding(p, index); completed.push(index); }
    });
    return completed;
  }

  function lockPollutionIncident(state, p) {
    if (pollutionCount(p) < ARENA.pollutionLimit || p.deliveryBlockedTurn === state.turn) return false;
    p.deliveryBlockedTurn = state.turn;
    return true;
  }

  function pollutionIncident(state, p) {
    // 即使回收站/手动清污已把当前层数降到 20 以下，本回合曾达标仍执行事故。
    if (pollutionCount(p) < C.pollutionLimit && p.deliveryBlockedTurn !== state.turn) return null;
    let remaining = ARENA.pollutionCleanLayers;
    while (remaining > 0) {
      let target = -1;
      p.grid.forEach((cell, i) => { if (cell && cell.pollution > 0 && (target < 0 || cell.pollution > p.grid[target].pollution)) target = i; });
      if (target < 0) break;
      p.grid[target].pollution -= 1;
      remaining -= 1;
    }
    const fine = Math.min(p.gold, ARENA.pollutionFine);
    p.gold -= fine;
    p.deliveryBlockedTurn = state.turn;
    log(state, p.name + ' 触发环保停产事故：清理 10 层污染、罚款 ' + fine + ' 金，本回合不能交付。', 'danger');
    return { fine };
  }

  function nextEliminationTurn(state) {
    return ARENA.firstEliminationTurn + state.elimination.count * ARENA.eliminationInterval;
  }

  function finishTurnForPlayer(state, p) {
    if (!p.alive) return;
    p.didOverload = p.overloadArmed;
    p.overloadArmed = false;
    // AI 与玩家使用同一电力约束；收购导致超电时自动待机，避免整个厂区永久停产。
    if (powerUsage(p) > powerLimit(p)) autoBalancePower(p);
    lockPollutionIncident(state, p); // 回合开始时已达 20，后续清理不能撤销。
    resolveProduction(state, p);
    lockPollutionIncident(state, p); // 必须在回收站清理前锁定生产造成的事故。
    resolveRecyclers(state, p);
    advanceConstruction(p);
    if (p.didOverload) p.heat += 1; else p.heat = Math.max(0, p.heat - 1);
    pollutionIncident(state, p);
    if (!p.deliveredThisTurn && p.deliveryBlockedTurn !== state.turn && canDeliver(p)) deliverOrder(state, p.id);
    p.deliveredThisTurn = false;
  }

  function endPlayerTurn(state) {
    if (state.phase !== 'planning') return { ok: false, error: '当前不能结束回合。' };
    const player = state.players[0];
    // 玩家出局后仍可推进 AI 回合与拍卖，以观战到最终冠军。
    if (player.alive && powerUsage(player) > powerLimit(player)) autoBalancePower(player);
    runAI(state);
    const events = [];
    rankPlayers(state, true).forEach(p => {
      const before = state.turn;
      finishTurnForPlayer(state, p);
      events.push({ playerId: p.id, turn: before });
    });
    state.totalTurns = state.turn;
    if (state.turn === nextEliminationTurn(state) && state.elimination.count < ARENA.maxEliminations) {
      eliminateLast(state);
    } else {
      state.turn += 1;
      state.players.forEach(p => { p.deliveredThisTurn = false; });
    }
    state.lastEvents = events;
    return { ok: true, events, auction: state.auction, result: state.result };
  }

  // ---------- 淘汰与拍卖 ----------
  function eliminateLast(state) {
    const sorted = rankPlayers(state, true);
    const eliminated = sorted[sorted.length - 1];
    const aliveBefore = sorted.length;
    eliminated.alive = false;
    eliminated.eliminatedTurn = state.turn;
    eliminated.finalRank = aliveBefore;
    state.elimination.count += 1;
    state.elimination.history.push({ id: eliminated.id, turn: state.turn, rank: aliveBefore, score: eliminated.score });
    log(state, eliminated.name + ' 在第 ' + state.turn + ' 回合被淘汰（第 ' + aliveBefore + ' 名）。', 'danger');

    // 玩家提前出局但仍有多人存活时，继续推进 AI 回合与拍卖供观战。
    if (aliveBefore - 1 <= 1) {
      const winner = sorted.find(p => p.id !== eliminated.id && p.alive);
      state.winnerId = winner ? winner.id : null;
      if (winner && winner.id === 0) {
        state.phase = 'finished';
        state.result = { reason: 'champion', rank: 1, score: winner.score, orders: winner.ordersCompleted, turn: state.turn };
      } else {
        state.phase = 'finished';
        state.result = { reason: 'eliminated', rank: aliveBefore, score: state.players[0].score, orders: state.players[0].ordersCompleted, turn: state.turn };
      }
      return;
    }
    startAuction(state, eliminated);
  }

  function packageCells(state, eliminated) {
    return state.map.cells.filter((_, index) => eliminated.owned[index] === eliminated.id).map(c => c.index);
  }

  function calcReserve(state, eliminated) {
    const raw = (eliminated.investment.land + eliminated.investment.buildings) * 0.5;
    return Math.max(0, Math.floor(raw / 10) * 10);
  }

  function calcIncrement(reserve) {
    return Math.max(20, Math.floor((reserve * 0.1) / 10) * 10);
  }

  function adjacentBidders(state, eliminated, cells) {
    const set = new Set();
    const addIfAlive = id => {
      if (id != null && id !== eliminated.id && getPlayer(state, id)?.alive) set.add(id);
    };
    // 1) 原辖区的所有接壤辖区均有资格，即使双方边界上的森林尚未购买。
    const homeDistrict = eliminated.seat;
    state.map.cells.forEach(cell => {
      if (cell.district !== homeDistrict) return;
      neighbors(state, cell.index).forEach(n => {
        const otherDistrict = state.map.cells[n].district;
        if (otherDistrict !== homeDistrict) addIfAlive(otherDistrict);
      });
    });
    // 2) 已形成飞地/跨区收购的实际邻接所有者同样有资格。
    cells.forEach(index => {
      neighbors(state, index).forEach(n => addIfAlive(ownerId(state, n)));
    });
    let result = [...set];
    if (!result.length) result = alivePlayers(state).filter(p => p.id !== eliminated.id).map(p => p.id);
    return result;
  }

  function startAuction(state, eliminated) {
    const cells = packageCells(state, eliminated);
    const reserve = calcReserve(state, eliminated);
    const eligible = adjacentBidders(state, eliminated, cells).filter(id => getPlayer(state, id).gold >= reserve);
    state.phase = 'auction';
    state.auction = {
      eliminatedId: eliminated.id,
      cells, reserve, increment: calcIncrement(reserve),
      price: reserve, leaderId: null, eligible,
      passed: [], queue: eligible.slice(), history: [],
      awaitingPlayer: false, playerDecisionPrice: null,
      resolved: false, result: null, nextTurn: state.turn + 1
    };
    log(state, eliminated.name + ' 的地产进入拍卖，底价 ' + reserve + ' 金。', 'auction');
    advanceAuction(state);
  }

  function aiMaxBid(state, p, auction) {
    const value = auction.reserve * (1.15 + p.ai.aggression * 0.8);
    // 当前订单已可交付时放宽竞拍周转金；仍在补链的 AI 保留更多建设资金。
    const operatingReserve = canDeliver(p) ? 40 : 80;
    const budget = Math.max(0, Math.floor((p.gold - operatingReserve) * 0.7 / 10) * 10);
    return Math.min(p.gold, Math.max(0, Math.min(value, budget)));
  }

  function advanceAuction(state, options) {
    const a = state.auction;
    if (!a || a.resolved) return { needsPlayer: false };
    const maxSteps = options && options.maxSteps ? options.maxSteps : 500;
    let guard = 0;
    while (!a.resolved && guard < maxSteps) {
      guard += 1;
      const active = [...new Set(a.queue.filter(id => !a.passed.includes(id)))];
      if (!active.length) {
        if (a.leaderId != null) finishAuctionDeal(state, a.leaderId, a.price);
        else finishAuctionUnsold(state);
        break;
      }
      if (a.leaderId != null && active.length === 1 && active[0] === a.leaderId) {
        finishAuctionDeal(state, a.leaderId, a.price);
        break;
      }
      const bidderId = a.queue.shift();
      if (bidderId == null || a.passed.includes(bidderId)) continue;
      if (a.leaderId === bidderId) { a.queue.push(bidderId); continue; }
      if (a.leaderId != null && active.length === 1 && active[0] === a.leaderId) {
        finishAuctionDeal(state, a.leaderId, a.price);
        break;
      }
      const p = getPlayer(state, bidderId);
      const nextPrice = a.leaderId == null ? a.reserve : a.price + a.increment;
      if (bidderId === 0) {
        if (p.gold < nextPrice) { a.passed.push(0); continue; }
        a.awaitingPlayer = true;
        a.playerDecisionPrice = nextPrice;
        return { needsPlayer: true, price: nextPrice };
      }
      const maxBid = aiMaxBid(state, p, a);
      if (p.gold >= nextPrice && maxBid >= nextPrice) {
        a.leaderId = bidderId;
        a.price = nextPrice;
        a.history.push({ bidderId, price: nextPrice });
        a.queue.push(bidderId);
      } else {
        a.passed.push(bidderId);
      }
    }
    return { needsPlayer: false };
  }

  function playerAuctionDecision(state, bid) {
    const a = state.auction;
    if (!a || !a.awaitingPlayer || a.resolved) return { ok: false, error: '当前没有等待你的竞价决定。' };
    const price = a.playerDecisionPrice;
    const p = getPlayer(state, 0);
    if (bid) {
      if (p.gold < price) return { ok: false, error: '金币不足。' };
      a.leaderId = 0; a.price = price;
      a.history.push({ bidderId: 0, price });
      a.queue.push(0);
    } else {
      a.passed.push(0);
    }
    a.awaitingPlayer = false;
    a.playerDecisionPrice = null;
    return { ok: true, ...advanceAuction(state) };
  }

  function transferPackage(state, buyer, price) {
    const a = state.auction;
    const seller = getPlayer(state, a.eliminatedId);
    const landShare = seller.investment.land / Math.max(1, seller.investment.land + seller.investment.buildings);
    const buyerBuildingBasis = Math.max(0, price - Math.round(price * landShare));
    const buildingCells = a.cells.filter(index => seller.grid[index]);
    const buildingCount = buildingCells.length;
    const basisEach = Math.floor(buyerBuildingBasis / Math.max(1, buildingCount));
    let basisRemainder = buyerBuildingBasis - basisEach * buildingCount;
    a.cells.forEach(index => {
      buyer.owned[index] = buyer.id;
      const cell = seller.grid[index];
      if (cell) {
        cell.paidCost = cell.paidCost || ARENA.buildingCosts[cell.type] || 0;
        // 买家的资产/退款基础按成交价分摊，余数也计入，避免拆除后残留幽灵资产。
        cell.costBasis = basisEach + (basisRemainder > 0 ? 1 : 0);
        if (basisRemainder > 0) basisRemainder -= 1;
      }
      buyer.grid[index] = cell;
      seller.owned[index] = -1;
      seller.grid[index] = null;
    });
    buyer.investment.land += Math.round(price * landShare);
    buyer.investment.buildings += buyerBuildingBasis;
    buyer.stats.acquisitionsWon += 1;
    buyer.stats.auctionSpent += price;
    buyer.gold -= price;
  }

  function finishAuctionDeal(state, buyerId, price) {
    const a = state.auction;
    const buyer = getPlayer(state, buyerId);
    transferPackage(state, buyer, price);
    a.resolved = true;
    a.leaderId = buyerId;
    a.result = { type: 'sold', buyerId, price, cells: a.cells.slice() };
    state.phase = 'auction';
    log(state, buyer.name + ' 以 ' + price + ' 金竞得被淘汰者的 ' + a.cells.length + ' 块地产。', 'auction');
  }

  function finishAuctionUnsold(state) {
    const a = state.auction;
    // 流拍：系统回收建筑，土地回到未购状态，之后可按正常规则重新购买。
    a.cells.forEach(index => {
      const seller = getPlayer(state, a.eliminatedId);
      seller.owned[index] = -1;
      seller.grid[index] = null;
    });
    a.resolved = true;
    a.result = { type: 'unsold', buyerId: null, price: 0, cells: a.cells.slice() };
    log(state, '地产无人竞价，建筑被系统回收，土地重新开放。', 'auction');
  }

  function continueAfterAuction(state) {
    const a = state.auction;
    if (!a || !a.resolved) return { ok: false, error: '拍卖尚未结束。' };
    const alive = alivePlayers(state);
    state.auction = null;
    if (alive.length <= 1) {
      const winner = alive[0] || null;
      state.winnerId = winner ? winner.id : null;
      state.phase = 'finished';
      if (winner && winner.id === 0) state.result = { reason: 'champion', rank: 1, score: winner.score, orders: winner.ordersCompleted, turn: state.turn };
      return { ok: true, finished: true, result: state.result };
    }
    state.turn += 1;
    state.phase = 'planning';
    state.players.forEach(p => { p.deliveredThisTurn = false; });
    return { ok: true };
  }

  // ---------- 基础 AI ----------
  function emptyOwnedCells(state, p) {
    const result = [];
    p.owned.forEach((value, index) => { if (value === p.id && !p.grid[index]) result.push(index); });
    return result;
  }

  function chooseBuildCell(state, p, type) {
    const empties = emptyOwnedCells(state, p);
    if (!empties.length) return -1;
    // 优先与现有上下游相邻的位置，其次靠近已建建筑。
    let best = empties[0];
    let bestScore = -Infinity;
    empties.forEach(index => {
      let score = 0;
      neighbors(state, index).forEach(n => {
        const cell = p.grid[n];
        if (!cell) return;
        score += 2;
        const def = C.buildings[type];
        const other = C.buildings[cell.type];
        if (def.input && def.input[other.outputResource]) score += 6;
        if (other.input && other.input[def.outputResource]) score += 6;
        if (cell.type === type) score += 3;
      });
      score += rngNext(state) * 0.5;
      if (score > bestScore) { bestScore = score; best = index; }
    });
    return best;
  }

  function ensurePower(state, p) {
    const usage = powerUsage(p);
    if (usage + 2 <= powerLimit(p)) return false;
    if (p.gold < ARENA.buildingCosts.power) return false;
    const index = chooseBuildCell(state, p, 'power');
    return index >= 0 && placeBuilding(state, p.id, index, 'power').ok;
  }

  function ensureResource(state, p, resource, depth, budget) {
    if (depth > 3 || budget.built >= 2) return false;
    const existing = p.grid.some(cell => cell && C.buildings[cell.type].outputResource === resource);
    if (existing) return false;
    const type = RESOURCE_BUILDING[resource];
    if (!type) return false;
    const def = C.buildings[type];
    for (const input of Object.keys(def.input || {})) {
      if (!p.grid.some(cell => cell && C.buildings[cell.type].outputResource === input)) ensureResource(state, p, input, depth + 1, budget);
    }
    if (budget.built >= 2) return false;
    // 当前订单的必需产能优先于竞拍储蓄，避免持币竞拍导致无钱交单的贫困锁死。
    if (p.gold < ARENA.buildingCosts[type]) return false;
    const index = chooseBuildCell(state, p, type);
    const result = index >= 0 ? placeBuilding(state, p.id, index, type) : { ok: false };
    if (result.ok) { budget.built += 1; return true; }
    return false;
  }

  function runAI(state) {
    state.players.filter(p => p.alive && p.isAI).forEach(p => {
      // AI 与玩家一样，每回合最多交付一次；具体生产后自动交付在统一结算阶段进行。
      p.deliveredThisTurn = false;
      ensurePower(state, p);
      const budget = { built: 0 };
      const order = p.order;
      if (order) {
        Object.keys(order.need).forEach(resource => {
          if (budget.built < 2 && orderShortage(p, order).some(s => s.resource === resource)) {
            ensureResource(state, p, resource, 0, budget);
          }
        });
      }
      // 总污染高，或单栋接近/达到强制停机时，优先清理最严重建筑。
      let worst = -1;
      p.grid.forEach((cell, i) => { if (cell && cell.pollution > 0 && (worst < 0 || cell.pollution > p.grid[worst].pollution)) worst = i; });
      if (worst >= 0 && (pollutionCount(p) >= 5 || p.grid[worst].pollution >= 3) && p.gold > 120) {
        cleanPollution(state, p.id, worst);
      }
      // 有余钱时扩张，优先买与厂区相邻的地。
      if (p.gold > 260 + p.ai.savings && rngNext(state) < p.ai.expansion * 0.55) {
        const candidates = [];
        p.owned.forEach((value, index) => {
          if (value === -1 && getPurchaseStatus(state, p, index).ok) candidates.push(index);
        });
        if (candidates.length) purchaseLand(state, p.id, candidates[Math.floor(rngNext(state) * candidates.length)]);
      }
      // 已有订单产线后，偶尔增建同类提升产量。
      if (budget.built === 0 && p.gold > 300 + p.ai.savings && order) {
        const resource = Object.keys(order.need)[0];
        const type = RESOURCE_BUILDING[resource];
        if (type && p.grid.some(cell => cell && cell.type === type)) {
          const index = chooseBuildCell(state, p, type);
          if (index >= 0 && placeBuilding(state, p.id, index, type).ok) budget.built += 1;
        }
      }
    });
  }

  function getPublicState(state) {
    return {
      turn: state.turn, phase: state.phase, seed: state.seed,
      elimination: { count: state.elimination.count, nextTurn: nextEliminationTurn(state), history: state.elimination.history },
      auction: state.auction, result: state.result, winnerId: state.winnerId,
      ranks: rankPlayers(state, false).map(p => p.id),
      players: state.players.map(p => ({
        id: p.id, name: p.name, isAI: p.isAI, seat: p.seat, color: p.color, alive: p.alive,
        gold: Math.floor(p.gold), score: p.score, ordersCompleted: p.ordersCompleted,
        orderNumber: p.orderNumber, order: p.order, heat: p.heat,
        powerUsage: powerUsage(p), powerLimit: powerLimit(p),
        pollution: pollutionCount(p), asset: assetValue(p),
        eliminatedTurn: p.eliminatedTurn, finalRank: p.finalRank,
        acquisitionCount: p.stats.acquisitionsWon
      }))
    };
  }

  return {
    ARENA, createGame, createMap, getPlayer, alivePlayers, rankPlayers, ranks, getPublicState,
    neighbors, ownerId, owns, landPrice, getPurchaseStatus, purchaseLand,
    powerUsage, powerLimit, clusterInfo, efficiency, pollutionCount,
    placeBuilding, cancelConstruction, removeBuilding, setPaused, instantComplete,
    toggleBuilding, cleanPollution, setOverload, finishBuilding,
    orderBaseScore, orderGold, generateOrder, orderShortage, canDeliver, deliverOrder,
    endPlayerTurn, finishTurnForPlayer, nextEliminationTurn, eliminateLast, calcReserve, calcIncrement,
    startAuction, advanceAuction, playerAuctionDecision, continueAfterAuction,
    adjacentBidders, packageCells, transferPackage, runAI, log, lockPollutionIncident,
    _rng: rngNext
  };
});
