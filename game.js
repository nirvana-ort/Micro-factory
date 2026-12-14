(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MiniFactory = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const RESOURCES = {
    iron: { name: '铁矿石', short: '铁', color: '#9c7658' },
    wood: { name: '木材', short: '木', color: '#a87945' },
    silica: { name: '硅砂', short: '硅', color: '#d6bd79' },
    copper: { name: '铜矿石', short: '铜', color: '#bd7650' },
    alloy: { name: '合金', short: '合金', color: '#7f96a0' },
    planks: { name: '板材', short: '板', color: '#c49a5c' },
    chips: { name: '芯片', short: '芯片', color: '#669c91' },
    machinery: { name: '机械', short: '机械', color: '#697d87' },
    furniture: { name: '家具', short: '家具', color: '#b77d62' },
    electronics: { name: '电子设备', short: '电子', color: '#7c78a8' }
  };
  const RESOURCE_KEYS = Object.keys(RESOURCES);
  const RAW_TYPES = ['ironMine', 'lumberMill', 'silicaMine', 'copperMine'];
  const INTERMEDIATE_TYPES = ['alloyFoundry', 'sawmill', 'chipPlant'];
  const FINISHED_TYPES = ['machineryPlant', 'furniturePlant', 'electronicsPlant'];
  const PRODUCTION_ORDER = RAW_TYPES.concat(INTERMEDIATE_TYPES, FINISHED_TYPES);

  const CONFIG = {
    initialRadius: 2,
    maxRadius: 5,
    initialPowerLimit: 6,
    powerPerPlant: 3,
    constructionPower: 1,
    initialGold: 360,
    initialResources: { iron: 120, wood: 160, silica: 80, copper: 80, alloy: 0, planks: 0, chips: 0, machinery: 0, furniture: 0, electronics: 0 },
    pollutionLimit: 20,
    pollutionMaxPerBuilding: 5,
    pollutionPerLayer: 0.2,
    heatPerOverload: 0.1,
    pollutionPerOutput: 100,
    cleanCostPerLayer: 10,
    instantCostPerRemainingTurn: 30,
    recyclerRange: 3,
    landPrices: { 3: 120, 4: 240, 5: 360 },
    cluster: { samePerNeighbor: 0.05, sameMax: 3, supplyPerNeighbor: 0.15, supplyMax: 2, completeBonus: 0.25, maxBonus: 0.70 },
    efficiencyMax: 2,
    orders: [
      { index: 0, need: { planks: 40, furniture: 30 }, turns: 18, baseScore: 150, gold: 350 },
      { index: 1, need: { machinery: 30, electronics: 20 }, turns: 20, baseScore: 250, gold: 550 },
      { index: 2, need: { furniture: 50, machinery: 40, electronics: 30 }, turns: 20, baseScore: 400, gold: 800 }
    ],
    buildings: {
      ironMine: { name: '铁矿场', category: 'raw', outputResource: 'iron', output: 40, power: 1, buildTurns: 3, pollution: false, description: '开采铁矿石，每回合产出 40 铁。' },
      lumberMill: { name: '伐木场', category: 'raw', outputResource: 'wood', output: 40, power: 1, buildTurns: 3, pollution: false, description: '采伐并初步整理木材，每回合产出 40 木。' },
      silicaMine: { name: '硅砂矿', category: 'raw', outputResource: 'silica', output: 40, power: 1, buildTurns: 3, pollution: false, description: '筛选硅砂，每回合产出 40 硅砂。' },
      copperMine: { name: '铜矿场', category: 'raw', outputResource: 'copper', output: 40, power: 2, buildTurns: 3, pollution: false, description: '开采铜矿石，每回合产出 40 铜；耗电略高。' },
      alloyFoundry: { name: '合金厂', category: 'intermediate', input: { iron: 40, copper: 20 }, outputResource: 'alloy', output: 40, power: 3, buildTurns: 4, pollution: true, description: '消耗 40 铁与 20 铜，产出 40 合金。' },
      sawmill: { name: '板材厂', category: 'intermediate', input: { wood: 40 }, outputResource: 'planks', output: 40, power: 2, buildTurns: 3, pollution: true, description: '消耗 40 木材，产出 40 板材。' },
      chipPlant: { name: '芯片厂', category: 'intermediate', input: { silica: 40, copper: 20 }, outputResource: 'chips', output: 20, power: 3, buildTurns: 4, pollution: true, description: '消耗 40 硅砂与 20 铜，产出 20 芯片。' },
      machineryPlant: { name: '机械厂', category: 'finished', input: { alloy: 20, chips: 10 }, outputResource: 'machinery', output: 20, power: 3, buildTurns: 4, pollution: true, description: '消耗 20 合金与 10 芯片，产出 20 机械。' },
      furniturePlant: { name: '家具厂', category: 'finished', input: { planks: 40 }, outputResource: 'furniture', output: 20, power: 2, buildTurns: 4, pollution: true, description: '消耗 40 板材，产出 20 家具。' },
      electronicsPlant: { name: '电子厂', category: 'finished', input: { chips: 10, copper: 20 }, outputResource: 'electronics', output: 20, power: 3, buildTurns: 4, pollution: true, description: '消耗 10 芯片与 20 铜，产出 20 电子设备。' },
      power: { name: '发电厂', category: 'energy', power: 0, constructionPower: 3, buildTurns: 8, pollution: false, description: '施工占 3 电、8 回合；竣工后电力上限 +3。' },
      recycler: { name: '回收站', category: 'environment', power: 0, constructionPower: 2, buildTurns: 5, pollution: false, description: '施工占 2 电、5 回合；竣工后清理距离 3 内污染。' }
    }
  };

  const BUILD_ORDER = PRODUCTION_ORDER.concat(['power', 'recycler']);
  const CATEGORY_TYPES = {
    raw: RAW_TYPES,
    intermediate: INTERMEDIATE_TYPES,
    finished: FINISHED_TYPES,
    energy: ['power'],
    environment: ['recycler']
  };
  const PRODUCTION_TYPES = PRODUCTION_ORDER.slice();
  const POLLUTING_TYPES = PRODUCTION_ORDER.filter(type => CONFIG.buildings[type].pollution);
  const HEX_DIRECTIONS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

  function round4(value) { return Math.round((value + Number.EPSILON) * 10000) / 10000; }
  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function hexDistance(a, b) { return (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2; }

  const COORDS = [];
  for (let q = -CONFIG.maxRadius; q <= CONFIG.maxRadius; q += 1) {
    const rMin = Math.max(-CONFIG.maxRadius, -q - CONFIG.maxRadius);
    const rMax = Math.min(CONFIG.maxRadius, -q + CONFIG.maxRadius);
    for (let r = rMin; r <= rMax; r += 1) COORDS.push({ q, r, ring: hexDistance({ q: 0, r: 0 }, { q, r }) });
  }
  COORDS.sort((a, b) => a.r - b.r || a.q - b.q);
  const COORD_INDEX = new Map(COORDS.map((cell, index) => [cell.q + ',' + cell.r, index]));

  function emptyProductionStats() {
    const produced = {};
    RESOURCE_KEYS.forEach(key => { produced[key] = 0; });
    return produced;
  }

  function createGame(options) {
    options = options || {};
    const state = {
      config: CONFIG,
      grid: new Array(COORDS.length).fill(null),
      owned: COORDS.map(cell => cell.ring <= CONFIG.initialRadius),
      gold: CONFIG.initialGold,
      resources: Object.assign({}, CONFIG.initialResources),
      turn: 1,
      orderIndex: 0,
      orderTurn: 1,
      heat: 0,
      overloadArmed: false,
      didOverload: false,
      orderPendingStart: false,
      deadlineReminderShown: false,
      status: 'planning',
      score: 0,
      logs: [],
      result: null,
      campaignCompleted: false,
      sandbox: false,
      pendingPollutionFailure: false,
      lastEvents: null,
      stats: {
        overloads: 0,
        recycled: 0,
        pollutionPeak: 0,
        ordersCompleted: 0,
        greenCompleted: 0,
        goldEarned: 0,
        buildingsConstructed: 0,
        landPurchased: 0,
        produced: emptyProductionStats(),
        orderCompletionTurns: []
      },
      rng: options.rng || Math.random
    };
    addLog(state, '订单 1：交付 40 板材和 30 家具。先建伐木场与板材厂，再为家具厂安排相邻配套。', 'order');
    return state;
  }

  function addLog(state, text, type) {
    state.logs.push({ turn: state.turn, text, type: type || 'info' });
    if (state.logs.length > 160) state.logs.shift();
  }
  function inBounds(index) { return Number.isInteger(index) && index >= 0 && index < COORDS.length; }
  function coord(index) { return inBounds(index) ? Object.assign({}, COORDS[index]) : null; }
  function indexOf(q, r) { const index = COORD_INDEX.get(q + ',' + r); return index == null ? -1 : index; }
  function rowCol(index) { const cell = coord(index); return cell ? { row: cell.r, col: cell.q } : { row: -1, col: -1 }; }
  function distance(a, b) {
    if (typeof a === 'object' && typeof b === 'object') return hexDistance(a, b);
    if (!inBounds(a) || !inBounds(b)) return -1;
    return hexDistance(COORDS[a], COORDS[b]);
  }
  function hexDistanceCoords(a, b) { return hexDistance(a, b); }
  function neighbors(index) {
    const cell = coord(index);
    if (!cell) return [];
    return HEX_DIRECTIONS.map(d => indexOf(cell.q + d[0], cell.r + d[1])).filter(i => i >= 0);
  }
  function isOwned(state, index) { return inBounds(index) && Boolean(state.owned[index]); }
  function isBuilding(state, index) { return isOwned(state, index) && Boolean(state.grid[index]); }
  function isReadyProduction(state, index) {
    const cell = state.grid[index];
    return Boolean(cell && cell.ready && PRODUCTION_TYPES.includes(cell.type));
  }
  function pollutionCount(state) {
    let total = 0;
    state.grid.forEach(cell => { if (cell && cell.ready) total += cell.pollution || 0; });
    return total;
  }
  function updatePollutionPeak(state) { state.stats.pollutionPeak = Math.max(state.stats.pollutionPeak, pollutionCount(state)); }

  function clusterNeighborActive(state, index) {
    const cell = state.grid[index];
    return Boolean(cell && cell.ready && cell.enabled && PRODUCTION_TYPES.includes(cell.type) && (cell.pollution || 0) < CONFIG.pollutionMaxPerBuilding);
  }

  function getClusterInfo(state, index) {
    const cell = state.grid[index];
    const empty = { sameCount: 0, sameBonus: 0, supplyCount: 0, supplyBonus: 0, supplyNeighbors: [], customerNeighbors: [], connectionNeighbors: [], complete: false, completeBonus: 0, totalBonus: 0, neighbors: [], missingInputs: [] };
    if (!cell || !cell.ready || !PRODUCTION_TYPES.includes(cell.type)) return empty;
    const definition = CONFIG.buildings[cell.type];
    const adjacent = neighbors(index).filter(clusterIndex => clusterNeighborActive(state, clusterIndex));
    const same = adjacent.filter(i => state.grid[i].type === cell.type).slice(0, CONFIG.cluster.sameMax);
    const suppliers = [];
    const customers = [];
    adjacent.forEach(i => {
      const other = CONFIG.buildings[state.grid[i].type];
      if (definition.input && definition.input[other.outputResource]) suppliers.push(i);
      if (other.input && other.input[definition.outputResource]) customers.push(i);
    });
    const connections = [...new Set(suppliers.concat(customers))].slice(0, CONFIG.cluster.supplyMax);
    const requiredInputs = Object.keys(definition.input || {});
    const missingInputs = requiredInputs.filter(resource => !suppliers.some(i => CONFIG.buildings[state.grid[i].type].outputResource === resource));
    let complete = false;
    if (definition.category === 'raw') complete = customers.length >= 1;
    else if (definition.category === 'intermediate') complete = missingInputs.length === 0 && customers.length >= 1;
    else if (definition.category === 'finished') complete = missingInputs.length === 0;
    const sameBonus = same.length * CONFIG.cluster.samePerNeighbor;
    const supplyBonus = connections.length * CONFIG.cluster.supplyPerNeighbor;
    const completeBonus = complete ? CONFIG.cluster.completeBonus : 0;
    return {
      sameCount: same.length,
      sameBonus: round4(sameBonus),
      supplyCount: connections.length,
      supplyBonus: round4(supplyBonus),
      supplyNeighbors: [...new Set(suppliers)],
      customerNeighbors: [...new Set(customers)],
      connectionNeighbors: connections,
      complete,
      completeBonus,
      totalBonus: round4(Math.min(CONFIG.cluster.maxBonus, sameBonus + supplyBonus + completeBonus)),
      neighbors: adjacent,
      missingInputs
    };
  }

  function getEfficiency(state, index) {
    const cell = state.grid[index];
    if (!cell || !cell.ready || !PRODUCTION_TYPES.includes(cell.type)) return 0;
    if ((cell.pollution || 0) >= CONFIG.pollutionMaxPerBuilding) return 0;
    const cluster = getClusterInfo(state, index);
    return round4(clamp(1 - state.heat * CONFIG.heatPerOverload - (cell.pollution || 0) * CONFIG.pollutionPerLayer + cluster.totalBonus, 0, CONFIG.efficiencyMax));
  }

  function constructionPower(cell) { return CONFIG.buildings[cell.type].constructionPower || CONFIG.constructionPower; }
  function activePower(state, index) {
    const cell = state.grid[index];
    if (!cell) return 0;
    if (!cell.ready) return cell.paused ? 0 : constructionPower(cell);
    if (!cell.enabled || !PRODUCTION_TYPES.includes(cell.type)) return 0;
    if ((cell.pollution || 0) >= CONFIG.pollutionMaxPerBuilding) return 0;
    return CONFIG.buildings[cell.type].power;
  }
  function getPowerUsage(state) { return state.grid.reduce((sum, _, index) => sum + activePower(state, index), 0); }
  function getPowerLimit(state) {
    let plants = 0;
    state.grid.forEach(cell => { if (cell && cell.ready && cell.type === 'power') plants += 1; });
    return CONFIG.initialPowerLimit + plants * CONFIG.powerPerPlant;
  }
  function getVisibleRing(state) {
    let maxOwned = CONFIG.initialRadius;
    state.owned.forEach((owned, index) => { if (owned) maxOwned = Math.max(maxOwned, coord(index).ring); });
    return Math.min(CONFIG.maxRadius, Math.max(3, maxOwned + 1));
  }
  function getUnlockedRing(state) { return getVisibleRing(state); }
  function getLandPrice(index) {
    const cell = coord(index);
    if (!cell || cell.ring <= CONFIG.initialRadius) return 0;
    return CONFIG.landPrices[cell.ring] || null;
  }
  function isAdjacentToOwned(state, index) { return neighbors(index).some(i => state.owned[i]); }
  function getPurchaseStatus(state, index) {
    const cell = coord(index);
    if (!cell) return { ok: false, code: 'invalid', error: '无效地块。' };
    if (state.owned[index]) return { ok: false, code: 'owned', error: '这块地已经属于厂区。' };
    if (!isAdjacentToOwned(state, index)) return { ok: false, code: 'isolated', error: '只能购买与现有厂区邻接的森林地块。' };
    const price = getLandPrice(index);
    if (state.gold < price) return { ok: false, code: 'gold', error: '金币不足，这块地需要 ' + price + ' 金。', price };
    return { ok: true, price, ring: cell.ring };
  }
  function purchaseLand(state, index) {
    if (state.status !== 'planning') return { ok: false, error: '当前不能买地。' };
    const status = getPurchaseStatus(state, index);
    if (!status.ok) return status;
    state.gold -= status.price;
    state.owned[index] = true;
    state.stats.landPurchased += 1;
    addLog(state, '购买并清理第 ' + status.ring + ' 圈森林地块，花费 ' + status.price + ' 金。', 'order');
    return { ok: true, price: status.price };
  }

  function getOrder(state) { return state.campaignCompleted ? null : CONFIG.orders[state.orderIndex] || null; }
  function orderShortage(state, order) {
    return Object.keys(order.need).filter(key => state.resources[key] < order.need[key]).map(key => ({
      resource: key, need: order.need[key], owned: Math.floor(state.resources[key]), missing: order.need[key] - Math.floor(state.resources[key])
    }));
  }
  function canFulfillOrder(state, order) { return Boolean(order) && orderShortage(state, order).length === 0; }
  function canAfford(state, input) { return Object.keys(input || {}).every(key => state.resources[key] >= input[key]); }
  function consume(state, input) { Object.keys(input || {}).forEach(key => { state.resources[key] -= input[key]; }); }

  function placeBuilding(state, index, type) {
    if (state.status !== 'planning') return { ok: false, error: '当前不能建造。' };
    if (!inBounds(index) || !CONFIG.buildings[type]) return { ok: false, error: '无效的建筑或地块。' };
    if (!state.owned[index]) return { ok: false, error: '请先购买这块森林地块。' };
    if (state.grid[index]) return { ok: false, error: '该格已有建筑或在建工程。' };
    const definition = CONFIG.buildings[type];
    const requiredPower = constructionPower({ type });
    if (getPowerUsage(state) + requiredPower > getPowerLimit(state)) return { ok: false, error: '没有多余施工电力；本工程需要 ' + requiredPower + ' 电，可暂停其他工程或关闭建筑。' };
    state.grid[index] = { type, ready: false, paused: false, enabled: false, turnsLeft: definition.buildTurns, progress: 0, pollution: 0, pollutionProgress: 0 };
    addLog(state, definition.name + '开工，工期 ' + definition.buildTurns + ' 回合，施工占用 ' + requiredPower + ' 电。', 'build');
    return { ok: true, turnsLeft: definition.buildTurns, constructionPower: requiredPower };
  }
  function cancelConstruction(state, index) {
    if (state.status !== 'planning') return { ok: false, error: '当前不能取消工程。' };
    const cell = state.grid[index];
    if (!cell || cell.ready) return { ok: false, error: '这里没有可取消的在建工程。' };
    state.grid[index] = null;
    addLog(state, '工程已取消，施工电力已返还；建造免费，因此没有退款。', 'build');
    return { ok: true, refund: 0 };
  }
  function removeBuilding(state, index) {
    if (state.status !== 'planning') return { ok: false, error: '当前不能拆除。' };
    const cell = state.grid[index];
    if (!cell) return { ok: false, error: '这里没有可拆除的建筑。' };
    if (!cell.ready) return { ok: false, error: '在建工程请使用“取消工程”。' };
    const name = CONFIG.buildings[cell.type].name;
    state.grid[index] = null;
    addLog(state, name + '已拆除，不返还金币；未折算进度和自身污染一并移除。', 'warning');
    return { ok: true };
  }
  function setConstructionPaused(state, index, paused) {
    if (state.status !== 'planning') return { ok: false, error: '当前不能调整工程。' };
    const cell = state.grid[index];
    if (!cell || cell.ready) return { ok: false, error: '这里没有在建工程。' };
    const nextPaused = Boolean(paused);
    const requiredPower = constructionPower(cell);
    if (!nextPaused && cell.paused && getPowerUsage(state) + requiredPower > getPowerLimit(state)) return { ok: false, error: '恢复施工需要 ' + requiredPower + ' 电，请先关闭其他设备。' };
    cell.paused = nextPaused;
    addLog(state, CONFIG.buildings[cell.type].name + (nextPaused ? '已暂停，返还 ' + requiredPower + ' 施工电力。' : '已恢复施工，占用 ' + requiredPower + ' 电力。'), 'build');
    return { ok: true, paused: cell.paused };
  }
  function completeBuilding(state, index, instant) {
    const cell = state.grid[index];
    if (!cell || cell.ready) return { ok: false, error: '这里没有可竣工的工程。' };
    const definition = CONFIG.buildings[cell.type];
    let fee = 0;
    if (instant) {
      if (state.status !== 'planning') return { ok: false, error: '当前不能立即完工。' };
      fee = CONFIG.instantCostPerRemainingTurn * cell.turnsLeft;
      if (state.gold < fee) return { ok: false, error: '立即完工还需 ' + fee + ' 金。', fee };
      state.gold -= fee;
    }
    cell.ready = true;
    cell.paused = false;
    cell.turnsLeft = 0;
    cell.enabled = false;
    state.stats.buildingsConstructed += 1;
    if (PRODUCTION_TYPES.includes(cell.type)) {
      if (getPowerUsage(state) + definition.power <= getPowerLimit(state)) cell.enabled = true;
      else addLog(state, definition.name + '已竣工，但运行电力不足，已自动待机。', 'warning');
    }
    if (cell.type === 'power') addLog(state, '发电厂竣工，电力上限提升至 ' + getPowerLimit(state) + '。', 'power');
    else if (cell.type === 'recycler') addLog(state, '回收站竣工，每回合自动清理距离 3 内的污染。', 'recycle');
    else addLog(state, definition.name + (instant ? '已支付加急费并立即竣工。' : '已竣工。'), 'build');
    return { ok: true, fee, enabled: cell.enabled };
  }
  function instantComplete(state, index) { return completeBuilding(state, index, true); }
  function toggleBuilding(state, index) {
    if (state.status !== 'planning' || !isReadyProduction(state, index)) return { ok: false, error: '只有已竣工的生产建筑可以开关。' };
    const cell = state.grid[index];
    if (!cell.enabled) {
      if (cell.pollution >= CONFIG.pollutionMaxPerBuilding) return { ok: false, error: '建筑已达到 5 层污染并停机，请先清污。' };
      const extra = CONFIG.buildings[cell.type].power;
      if (getPowerUsage(state) + extra > getPowerLimit(state)) return { ok: false, error: '开启后将超过电力上限，请先关闭其他建筑或建设发电厂。' };
    }
    cell.enabled = !cell.enabled;
    return { ok: true, enabled: cell.enabled };
  }
  function getCleanCost(state, index) {
    const cell = state.grid[index];
    if (!cell || !cell.ready || !POLLUTING_TYPES.includes(cell.type) || cell.pollution <= 0) return null;
    return cell.pollution * CONFIG.cleanCostPerLayer;
  }
  function cleanPollution(state, index) {
    if (state.status !== 'planning') return { ok: false, error: '当前不能清污。' };
    const cost = getCleanCost(state, index);
    if (cost == null) return { ok: false, error: '请选择一座已有污染的已竣工加工或制造建筑。' };
    if (state.gold < cost) return { ok: false, error: '金币不足，降低 1 层污染需要 ' + cost + ' 金。', cost };
    const cell = state.grid[index];
    const before = cell.pollution;
    state.gold -= cost;
    cell.pollution -= 1;
    state.stats.recycled += 1;
    addLog(state, CONFIG.buildings[cell.type].name + '清理 1 层污染：' + before + '→' + cell.pollution + '，花费 ' + cost + ' 金。', 'recycle');
    return { ok: true, cost, pollution: cell.pollution };
  }
  function setOverload(state, armed) {
    if (state.status !== 'planning') return { ok: false, error: '当前不能调整过载。' };
    state.overloadArmed = Boolean(armed);
    return { ok: true };
  }
  function getInstantCost(state, index) {
    const cell = state.grid[index];
    return cell && !cell.ready ? CONFIG.instantCostPerRemainingTurn * Math.max(0, cell.turnsLeft) : null;
  }

  function orderSummary(order, state) {
    if (!order) return null;
    return {
      index: order.index,
      number: order.index + 1,
      need: Object.assign({}, order.need),
      needs: Object.keys(order.need).map(resource => ({ resource, need: order.need[resource], owned: Math.floor(state.resources[resource]), enough: state.resources[resource] >= order.need[resource] })),
      remainingTurns: Math.max(0, order.turns - state.orderTurn + 1),
      turns: order.turns,
      baseScore: order.baseScore,
      gold: order.gold,
      pendingStart: state.orderPendingStart,
      reminderShown: state.deadlineReminderShown
    };
  }

  function consumeDeliveredOrder(state, order) {
    Object.keys(order.need).forEach(resource => { state.resources[resource] -= order.need[resource]; });
    state.stats.ordersCompleted += 1;
    state.stats.orderCompletionTurns.push(state.turn);
    state.score += order.baseScore;
    state.gold += order.gold;
    state.stats.goldEarned += order.gold;
    state.orderIndex += 1;
    state.deadlineReminderShown = false;
    addLog(state, '订单 ' + (order.index + 1) + ' 已交付，获得 ' + order.baseScore + ' 分和 ' + order.gold + ' 金。', 'order');
    if (state.orderIndex >= CONFIG.orders.length) {
      state.campaignCompleted = true;
      state.orderIndex = CONFIG.orders.length;
    } else {
      const next = getOrder(state);
      addLog(state, '新订单需要 ' + describeNeed(next) + '，限时 ' + next.turns + ' 回合。土地可随时购买，不再受订单限制。', 'order');
    }
    return { order, goldEarned: order.gold, scoreEarned: order.baseScore, nextOrder: getOrder(state), needs: orderSummary(order, state) };
  }
  function describeNeed(order) { return Object.keys(order.need).map(key => order.need[key] + RESOURCES[key].short).join('、'); }

  function deliverOrder(state) {
    if (state.status !== 'planning' || state.campaignCompleted || state.orderPendingStart) {
      return { ok: false, error: state.orderPendingStart ? '下一单将在本回合结束后开始。' : '当前没有可交付的订单。' };
    }
    const order = getOrder(state);
    if (!order) return { ok: false, error: '当前没有可交付的订单。' };
    const shortage = orderShortage(state, order);
    if (shortage.length) return { ok: false, error: '库存不足：' + shortage.map(s => '还需 ' + s.missing + RESOURCES[s.resource].short).join('，') + '。', shortage };
    const reward = consumeDeliveredOrder(state, order);
    state.orderPendingStart = !state.campaignCompleted;
    if (state.campaignCompleted) {
      if (pollutionCount(state) >= CONFIG.pollutionLimit) {
        state.status = 'gameover';
        state.result = buildReport(state, 'pollution');
      } else {
        state.status = 'victory';
        state.result = buildReport(state, null);
      }
      reward.finished = true;
      reward.victory = state.status === 'victory';
      reward.failureReason = state.result.failureReason;
    }
    return Object.assign({ ok: true, immediate: true }, reward);
  }
  function shouldShowDeadlineReminder(state) {
    const order = getOrder(state);
    return Boolean(order && state.status === 'planning' && !state.campaignCompleted && !state.orderPendingStart && !state.deadlineReminderShown && state.orderTurn === order.turns - 3);
  }
  function dismissDeadlineReminder(state) { state.deadlineReminderShown = true; return { ok: true }; }
  function getEmptyCells(state) {
    const cells = [];
    state.owned.forEach((owned, index) => { if (owned && !state.grid[index]) cells.push(index); });
    return cells;
  }
  function getRecyclerCoverage(state, index) {
    const targets = [];
    if (!isBuilding(state, index)) return targets;
    state.grid.forEach((cell, targetIndex) => {
      if (cell && cell.ready && POLLUTING_TYPES.includes(cell.type) && distance(index, targetIndex) <= CONFIG.recyclerRange) targets.push(targetIndex);
    });
    return targets;
  }
  function addProductionPollution(state, index, amount) {
    const cell = state.grid[index];
    if (!POLLUTING_TYPES.includes(cell.type) || amount <= 0) return 0;
    cell.pollutionProgress = round4(cell.pollutionProgress + amount);
    const layers = Math.floor((cell.pollutionProgress + 1e-9) / CONFIG.pollutionPerOutput);
    if (layers <= 0) return 0;
    cell.pollutionProgress = round4(cell.pollutionProgress - layers * CONFIG.pollutionPerOutput);
    const before = cell.pollution;
    cell.pollution = Math.min(CONFIG.pollutionMaxPerBuilding, cell.pollution + layers);
    if (cell.pollution >= CONFIG.pollutionMaxPerBuilding) {
      cell.enabled = false;
      addLog(state, CONFIG.buildings[cell.type].name + '达到 5 层污染，已强制停机并释放运行电力。', 'danger');
    } else if (cell.pollution > before) {
      addLog(state, CONFIG.buildings[cell.type].name + '污染升至 ' + cell.pollution + ' 层，效率降至 ' + Math.round(getEfficiency(state, index) * 100) + '%。', 'danger');
    }
    return layers;
  }

  function resolveProduction(state) {
    const events = [];
    const overloadMultiplier = state.didOverload ? 2 : 1;
    PRODUCTION_ORDER.forEach(type => {
      state.grid.forEach((building, index) => {
        if (!building || building.type !== type || !building.ready || !building.enabled) return;
        const efficiency = getEfficiency(state, index);
        if (efficiency <= 0) return;
        const definition = CONFIG.buildings[type];
        if (!canAfford(state, definition.input)) return;
        consume(state, definition.input);
        const cluster = getClusterInfo(state, index);
        const gained = definition.output * efficiency * overloadMultiplier;
        building.progress = round4(building.progress + gained);
        const amount = Math.floor(building.progress + 1e-9);
        if (amount > 0) {
          building.progress = round4(building.progress - amount);
          const resource = definition.outputResource;
          state.resources[resource] += amount;
          state.stats.produced[resource] += amount;
          if (definition.pollution) addProductionPollution(state, index, amount);
          addLog(state, definition.name + '产出 ' + amount + ' ' + RESOURCES[resource].name + '，效率 ' + Math.round(efficiency * 100) + '%。', 'production');
          events.push({ index, type, resource, amount, efficiency, bonus: cluster.totalBonus });
        } else {
          events.push({ index, type, resource: definition.outputResource, amount: 0, efficiency, bonus: cluster.totalBonus, partial: true });
        }
      });
    });
    updatePollutionPeak(state);
    return events;
  }
  function resolveRecyclers(state) {
    const covered = new Set();
    state.grid.forEach((cell, index) => {
      if (cell && cell.ready && cell.type === 'recycler') getRecyclerCoverage(state, index).forEach(target => covered.add(target));
    });
    let cleaned = 0;
    const cleanedIndexes = [];
    covered.forEach(index => {
      const cell = state.grid[index];
      if (cell.pollution > 0) { cell.pollution -= 1; cleaned += 1; cleanedIndexes.push(index); }
    });
    if (cleaned > 0) addLog(state, '回收站网络处理了 ' + cleaned + ' 座建筑的各 1 层污染。', 'recycle');
    return { cleaned, indexes: cleanedIndexes };
  }
  function advanceConstruction(state) {
    const completed = [];
    state.grid.forEach((cell, index) => {
      if (!cell || cell.ready || cell.paused) return;
      cell.turnsLeft -= 1;
      if (cell.turnsLeft <= 0) { completeBuilding(state, index, false); completed.push(index); }
    });
    return completed;
  }
  function updateHeatAfterTurn(state) {
    if (state.didOverload) {
      state.heat += 1;
      addLog(state, '过载结束，过热升至 ' + state.heat + ' 层，下回合效率 -' + state.heat * 10 + '%。', 'warning');
    } else state.heat = Math.max(0, state.heat - 1);
    state.didOverload = false;
  }
  function buildReport(state, failureReason) {
    return {
      score: state.score,
      completedOrders: state.stats.ordersCompleted,
      greenCompleted: 0,
      overloads: state.stats.overloads,
      failureReason,
      turn: state.turn,
      gold: state.gold,
      pollution: pollutionCount(state),
      pollutionPeak: state.stats.pollutionPeak,
      recycled: state.stats.recycled,
      landPurchased: state.stats.landPurchased,
      produced: Object.assign({}, state.stats.produced),
      orderCompletionTurns: state.stats.orderCompletionTurns.slice(),
      finalOrderIndex: state.orderIndex,
      campaignCompleted: state.campaignCompleted,
      sandbox: state.sandbox
    };
  }
  function finishTurn(state, autoDelivery, order, pendingStart, timedOut, events) {
    const delivered = Boolean(autoDelivery);
    if (pollutionCount(state) >= CONFIG.pollutionLimit) {
      state.status = 'gameover';
      state.result = buildReport(state, 'pollution');
      addLog(state, '全厂污染总层数达到 20，厂区被迫关闭。', 'danger');
      return { ok: true, finished: true, failureReason: 'pollution', orderCompleted: delivered, delivery: autoDelivery, events };
    }
    if (state.campaignCompleted && delivered) {
      state.status = 'victory';
      state.result = buildReport(state, null);
      addLog(state, '三个订单全部完成，可继续经营或查看结算。', 'order');
      return { ok: true, finished: true, victory: true, orderCompleted: true, delivery: autoDelivery, events };
    }
    if (timedOut && !pendingStart) {
      state.status = 'gameover';
      state.result = buildReport(state, 'timeout');
      addLog(state, '订单 ' + (state.orderIndex + 1) + ' 在第 ' + order.turns + ' 回合结束时仍未备齐全部货物。', 'danger');
      return { ok: true, finished: true, failureReason: 'timeout', events };
    }
    if (pendingStart || delivered) {
      state.orderTurn = 1;
      state.orderPendingStart = false;
      state.deadlineReminderShown = false;
    } else if (!state.campaignCompleted && order) state.orderTurn += 1;
    state.turn += 1;
    state.status = 'planning';
    return { ok: true, orderCompleted: delivered, delivery: autoDelivery, events };
  }
  function endTurn(state) {
    if (state.status !== 'planning') return { ok: false, error: '当前不能结束回合。' };
    if (getPowerUsage(state) > getPowerLimit(state)) return { ok: false, error: '耗电超过上限，请关闭部分建筑或暂停工程。' };
    const order = getOrder(state);
    const pendingStart = state.orderPendingStart;
    state.didOverload = state.overloadArmed;
    state.overloadArmed = false;
    if (state.didOverload) {
      state.stats.overloads += 1;
      addLog(state, '本回合执行过载：实际产出 ×2，投料不变。', 'overload');
    }
    state.status = 'resolving';
    const production = resolveProduction(state);
    const recycling = resolveRecyclers(state);
    const completedConstruction = advanceConstruction(state);
    updateHeatAfterTurn(state);
    updatePollutionPeak(state);
    const events = { turn: state.turn, production, recycling, completedConstruction, order: null };
    let autoDelivery = null;
    let timedOut = false;
    if (!pendingStart && order && state.orderTurn >= order.turns) {
      if (canFulfillOrder(state, order)) {
        autoDelivery = consumeDeliveredOrder(state, order);
        events.order = autoDelivery;
        addLog(state, '截止回合自动交付成功。', 'order');
      } else {
        timedOut = true;
        addLog(state, '截止回合自动交付时库存不足：' + describeNeed(order) + '。', 'warning');
      }
    }
    state.lastEvents = events;
    return finishTurn(state, autoDelivery, order, pendingStart, timedOut, events);
  }
  function continueSandbox(state) {
    if (state.status !== 'victory' || !state.campaignCompleted) return { ok: false, error: '当前没有可继续的战役。' };
    if (state.pendingPollutionFailure || pollutionCount(state) >= CONFIG.pollutionLimit) {
      state.pendingPollutionFailure = false;
      state.status = 'gameover';
      state.result = buildReport(state, 'pollution');
      return { ok: true, finished: true, failureReason: 'pollution' };
    }
    state.sandbox = true;
    state.pendingPollutionFailure = false;
    state.turn += 1;
    state.orderTurn = 1;
    state.status = 'planning';
    state.result = null;
    addLog(state, '沙盒经营开始：不再有订单时限，土地仍可按邻接和金币购买。', 'order');
    return { ok: true, sandbox: true };
  }
  function getOrderProgress(state) { return orderSummary(getOrder(state), state); }

  return {
    CONFIG, RESOURCES, RESOURCE_KEYS, BUILD_ORDER, CATEGORY_TYPES, PRODUCTION_TYPES, POLLUTING_TYPES,
    PRODUCTION_ORDER, RAW_TYPES, INTERMEDIATE_TYPES, FINISHED_TYPES, HEX_DIRECTIONS, COORDS,
    createGame, coord, inBounds, indexOf, neighbors, rowCol, distance, hexDistanceCoords, isOwned, isBuilding, isReadyProduction,
    getUnlockedRing, getVisibleRing, getLandPrice, getPurchaseStatus, purchaseLand, pollutionCount,
    getClusterInfo, getEfficiency, getPowerUsage, getPowerLimit, getOrder, getOrderProgress, orderSummary,
    orderShortage, canFulfillOrder, describeNeed, placeBuilding, cancelConstruction, removeBuilding,
    setConstructionPaused, completeBuilding, instantComplete, toggleBuilding, getCleanCost, cleanPollution,
    setOverload, getInstantCost, deliverOrder, shouldShowDeadlineReminder, dismissDeadlineReminder,
    getEmptyCells, getRecyclerCoverage, endTurn, continueSandbox, buildReport
  };
});
