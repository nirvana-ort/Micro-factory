(function () {
  'use strict';

  const M = window.MiniFactory;
  const AudioFx = window.MiniFactoryAudio || { sfx() {}, playMusic() {}, stopMusic() {}, init() {} };
  const STORAGE_KEY = 'miniFactory.playtestRecords.v1';
  const PLAYER_KEY = 'miniFactory.playerId.v1';
  const MOTION_KEY = 'miniFactory.reduceMotion.v1';
  const TILE_W = 132;
  const TILE_H = 66;
  const BUILD_W = 158;
  const FAILURE_LABELS = { pollution: '污染失控', timeout: '订单超时', none: '—' };
  const RESOURCE_CLASS = {
    iron: 'iron', wood: 'wood', silica: 'silica', copper: 'copper', alloy: 'alloy',
    planks: 'planks', chips: 'chips', machinery: 'machinery', furniture: 'furniture', electronics: 'electronics'
  };

  let state = M.createGame();
  let selectedCategory = null;
  let selectedBuild = null;
  let cleanMode = false;
  let selectedIndex = null;
  let zoom = 1;
  let showAllLand = false;
  let toastTimer = null;
  let clearArmed = false;
  let clearTimer = null;
  let activeRecordId = null;
  let pendingObservation = '';
  let focusTrap = null;
  let flashEvents = [];
  let flashTimer = null;
  let reduceMotion = false;
  let inventoryOpen = false;
  let mapView = { centerX: 0, centerY: 0 };
  let lastCellIndex = null;
  let menuOpen = true;
  let menuReturnFocus = null;
  let menuSessionStarted = false;

  const el = {};
  const ids = [
    'order-needs', 'order-label', 'order-timer', 'order-reward', 'order-main', 'order-pending', 'deliver-order',
    'inventory-toggle', 'inventory-panel', 'inventory-grid', 'inventory-total', 'gold-value', 'power-value',
    'power-hud', 'pollution-value', 'pollution-hud', 'overload-button', 'record-count', 'map-title', 'map-turn',
    'board', 'heat-value', 'inspector', 'inspector-content', 'build-palette', 'end-turn', 'log-list', 'log-drawer',
    'toast', 'game-tooltip', 'deadline-modal', 'deadline-text', 'deadline-deliver', 'order-success', 'success-gold',
    'success-score', 'success-next', 'help-modal', 'records-modal', 'result-modal', 'player-id', 'test-summary',
    'records-body', 'result-kicker', 'result-title', 'result-reason', 'result-score', 'result-stats',
    'result-production', 'record-saved-note', 'playtest-observation', 'continue-sandbox', 'map-status', 'motion-toggle',
    'main-menu', 'menu-start', 'menu-start-label', 'menu-quit', 'open-menu'
  ];

  function cacheElements() {
    ids.forEach(id => { el[id] = document.getElementById(id); });
    document.querySelectorAll('.category-tab').forEach(button => {
      el['category-' + button.dataset.category] = button;
    });
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
  }

  function cellName(index) {
    const c = M.coord(index);
    return c.q + ',' + c.r;
  }

  function pct(value) { return Math.round(value * 100) + '%'; }

  function resourceIcon(key, extraClass) {
    const resource = M.RESOURCES[key];
    return '<span class="resource-icon res-' + RESOURCE_CLASS[key] + ' ' + (extraClass || '') + '">' +
      '<img src="assets/industrial/resources/' + key + '.svg" alt="" loading="lazy">' +
      '<b>' + escapeHtml(resource.short) + '</b></span>';
  }

  function showToast(message, error) {
    clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.className = 'toast show' + (error ? ' error' : '');
    toastTimer = setTimeout(() => { el.toast.className = 'toast'; }, 2800);
  }

  function resultOf(result, success) {
    if (!result || !result.ok) {
      showToast(result ? result.error : '操作失败', true);
      return false;
    }
    if (success) showToast(success);
    render();
    return true;
  }

  function powerSummary(type) {
    const d = M.CONFIG.buildings[type];
    if (type === 'power') return '施工 3 电 · 竣工 +3 上限';
    if (type === 'recycler') return '施工 2 电 · 范围清污';
    return '工期 ' + d.buildTurns + ' 回合 · 施工 1 电' + (d.power ? ' · 运行 ' + d.power + ' 电' : '');
  }

  function buildingTip(type) {
    const d = M.CONFIG.buildings[type];
    return {
      title: d.name,
      body: d.description + (d.input ? '\n投料：' + Object.keys(d.input).map(k => d.input[k] + ' ' + M.RESOURCES[k].name).join(' + ') : ''),
      foot: '免费建造 · ' + powerSummary(type)
    };
  }

  function orderNeedText(order) {
    return Object.keys(order.need).map(key => order.need[key] + ' ' + M.RESOURCES[key].name).join('、');
  }

  function staticTip(key) {
    const order = M.getOrderProgress(state);
    const tips = {
      order: {
        title: order ? '当前订单 ' + order.number + '/3' : '订单已完成',
        body: order ? order.needs.map(n => M.RESOURCES[n.resource].name + '：库存 ' + n.owned + ' / 需要 ' + n.need).join('\n') : '沙盒经营中，不再有订单时限。',
        foot: order ? (state.orderPendingStart ? '下一回合开始新订单' : '本单剩余 ' + order.remainingTurns + ' 回合 · 奖励 ' + order.gold + ' 金 / ' + order.baseScore + ' 分') : ''
      },
      deliver: { title: '立即交付', body: '订单中的每一项资源都足够时才能交付；成功后一次扣除全部需求。', foot: '提前交单后，下一单在本回合结束后开始。' },
      resources: { title: '厂区库存', body: '查看全部 10 种原料、加工品和成品。生产按原料、加工、制造的阶段顺序结算。', foot: '没有相邻配套也可使用全局库存；相邻工厂提供集群加成。' },
      gold: { title: '金币', body: '用于购买森林土地、按剩余回合立即完成工程，以及清理污染。', foot: '建筑本身免费；完成订单可获得更多金币。' },
      power: { title: '电力 ' + M.getPowerUsage(state) + ' / ' + M.getPowerLimit(state), body: '运行中的厂房与未暂停工程都计入耗电；电厂竣工后每座使上限 +3。', foot: '电力不足时可关闭厂房、暂停工程或建设电厂。' },
      pollution: { title: '全厂污染 ' + M.pollutionCount(state) + ' / 20', body: '污染属于加工和制造建筑自身，不会扩散到其他格子。', foot: '达到 20 层全局失败；单座 5 层停机。' },
      overload: { title: '过载生产 ×2', body: '本回合实际产出翻倍，投料不变；结束后过热 +1。', foot: '每层过热使效率 -10%，未过载回合结束后降低 1 层。' },
      heat: { title: '过热 ' + state.heat + ' 层', body: '每层使生产效率 -10%，与建筑自身污染减效、集群加成相加。', foot: '不使用过载的回合结束后降低 1 层。' },
      motion: { title: reduceMotion ? '当前已减少动态效果' : '厂区动画已开启', body: '切换烟雾、生产飘字和连接流动；状态变化仍会保留。', foot: '也会跟随系统的“减少动态效果”设置。' },
      log: { title: '运行日志', body: '查看生产、污染、工程、集群和订单记录。', foot: '' },
      records: { title: '试玩记录', body: '对局结束后自动保存成绩；旧版本记录也会保留。', foot: '可导出包含 10 种资源产量的 CSV。' },
      help: { title: '规则手册', body: '查看配方、订单、集群、电力、污染和扩张规则。', foot: '' },
      restart: { title: '重新开始', body: '开始一局新的 19 格初始厂区；当前未保存对局会丢失。', foot: '' },
      'zoom-in': { title: '放大', body: '放大厂区地图。', foot: '' },
      'zoom-out': { title: '缩小', body: '缩小厂区地图。', foot: '' },
      'zoom-fit': { title: '切换视野', body: '在周边森林视野与全部 91 格之间切换。', foot: '' },
      'pollution-legend': { title: '建筑污染等级', body: '0 绿、1 黄、2 橙、3 红、4 深红、5 灰；每层效率 -20%。', foot: '点击加工或制造建筑可花金币清污，回收站也会自动清理。' }
    };
    return tips[key] || null;
  }

  function cellTip(index) {
    const cell = state.grid[index];
    const c = M.coord(index);
    if (!state.owned[index]) {
      const status = M.getPurchaseStatus(state, index);
      return { title: '未开发森林 · 第 ' + c.ring + ' 圈', body: status.error, foot: M.getLandPrice(index) ? '地价 ' + M.getLandPrice(index) + ' 金 · 森林不提供木材或额外加成' : '' };
    }
    if (!cell) {
      return { title: '已清理空地 ' + cellName(index), body: selectedBuild ? '点击建造已选择的建筑。' : '从底部选择原料、加工、制造、能源或环保建筑。', foot: '点击空地查看当前分类的快速建造。' };
    }
    const d = M.CONFIG.buildings[cell.type];
    if (!cell.ready) {
      const required = d.constructionPower || 1;
      return { title: d.name + (cell.paused ? ' · 已暂停' : ' · 施工中'), body: cell.paused ? '工期已暂停，并返还 ' + required + ' 施工电力。' : '剩余 ' + cell.turnsLeft + ' 回合；当前施工占 ' + required + ' 电。', foot: '立即完成：' + M.getInstantCost(state, index) + ' 金 · 点击工程查看操作' };
    }
    const lines = [d.description];
    let foot = '点击查看详情与操作';
    if (M.PRODUCTION_TYPES.includes(cell.type)) {
      const cluster = M.getClusterInfo(state, index);
      const definition = M.CONFIG.buildings[cell.type];
      if (definition.input) {
        const shortage = Object.keys(definition.input).filter(key => state.resources[key] < definition.input[key]);
        if (shortage.length) lines.push('当前缺料：' + shortage.map(key => M.RESOURCES[key].name + '（' + Math.floor(state.resources[key]) + '/' + definition.input[key] + '）').join('、'));
      }
      lines.push('效率 ' + pct(M.getEfficiency(state, index)) + ' · 集群 +' + Math.round(cluster.totalBonus * 100) + '%');
      lines.push('同类 ' + cluster.sameCount + '/3 · 供需 ' + cluster.supplyCount + '/2 · 完整配套 ' + (cluster.complete ? '已达成' : '未达成'));
      if (cluster.missingInputs.length) lines.push('缺少相邻供应商：' + cluster.missingInputs.map(k => M.RESOURCES[k].name).join('、'));
      foot = cell.enabled ? (d.power ? '运行耗电 ' + d.power : '运行中') : '当前待机';
    }
    if (M.POLLUTING_TYPES.includes(cell.type)) lines.push('污染 ' + cell.pollution + ' 层；污染进度 ' + Math.round(cell.pollutionProgress || 0) + '/100。');
    if (cell.type === 'recycler') lines.push('当前覆盖 ' + M.getRecyclerCoverage(state, index).length + ' 座目标。');
    return { title: d.name, body: lines.join('\n'), foot };
  }

  function showTooltip(target, x, y) {
    let tip = null;
    if (target.closest('[data-build]')) {
      const type = target.closest('[data-build]').dataset.build;
      tip = type === 'clean'
        ? { title: '金币清污', body: '点击有污染的加工或制造建筑，降低 1 层污染。', foot: '费用 = 10 × 清污前层数 · 不耗电' }
        : buildingTip(type);
    } else if (target.closest('[data-cell]')) {
      const index = Number(target.closest('[data-cell]').dataset.cell);
      if (M.inBounds(index)) tip = cellTip(index);
    } else if (target.closest('[data-resource]')) {
      const key = target.closest('[data-resource]').dataset.resource;
      const d = M.RESOURCES[key];
      const produced = state.stats.produced[key] || 0;
      tip = { title: d.name, body: '当前库存：' + Math.floor(state.resources[key]) + '\n累计生产：' + produced, foot: resourceConsumers(key) };
    } else if (target.closest('[data-tip]')) {
      tip = staticTip(target.closest('[data-tip]').dataset.tip);
    }
    if (!tip) { hideTooltip(); return; }
    el['game-tooltip'].querySelector('strong').textContent = tip.title || '';
    el['game-tooltip'].querySelector('span').textContent = tip.body || '';
    el['game-tooltip'].querySelector('small').textContent = tip.foot || '';
    el['game-tooltip'].classList.remove('hidden');
    const box = el['game-tooltip'].getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    let left = rect.right + 14;
    let top = rect.top;
    if (left + box.width > innerWidth - 10) left = rect.left - box.width - 14;
    if (left < 8) {
      left = Math.max(8, Math.min(innerWidth - box.width - 8, rect.left));
      top = rect.bottom + 12;
      if (top + box.height > innerHeight - 10) top = Math.max(8, rect.top - box.height - 12);
    }
    if (top + box.height > innerHeight - 10) top = innerHeight - box.height - 10;
    if (top < 8) top = 8;
    el['game-tooltip'].style.left = left + 'px';
    el['game-tooltip'].style.top = top + 'px';
  }

  function resourceConsumers(key) {
    const users = M.BUILD_ORDER.filter(type => {
      const input = M.CONFIG.buildings[type].input;
      return input && input[key];
    }).map(type => M.CONFIG.buildings[type].name);
    return users.length ? '用于：' + users.join('、') : '可作为订单成品交付';
  }

  function hideTooltip() { el['game-tooltip'].classList.add('hidden'); }

  function renderInventory() {
    const total = M.RESOURCE_KEYS.reduce((sum, key) => sum + Math.floor(state.resources[key]), 0);
    el['inventory-total'].textContent = total;
    el['inventory-grid'].innerHTML = M.RESOURCE_KEYS.map(key => {
      const d = M.RESOURCES[key];
      const value = Math.floor(state.resources[key]);
      const produced = Math.floor(state.stats.produced[key] || 0);
      return '<div class="inventory-item" data-resource="' + key + '" tabindex="0" role="group" aria-label="' + d.name + '库存 ' + value + '，累计生产 ' + produced + '">' +
        resourceIcon(key) + '<span><strong>' + d.name + '</strong><small>累计 ' + produced + '</small></span><b>' + value + '</b></div>';
    }).join('');
  }

  function renderTop() {
    const order = M.getOrderProgress(state);
    renderInventory();
    el['gold-value'].textContent = state.gold;
    el['power-value'].textContent = M.getPowerUsage(state) + '/' + M.getPowerLimit(state);
    el['pollution-value'].textContent = M.pollutionCount(state) + '/20';
    el['map-turn'].textContent = '第 ' + state.turn + ' 回合';
    el['heat-value'].textContent = '过热 ' + state.heat;
    el['heat-value'].classList.toggle('active', state.heat > 0);
    el['overload-button'].setAttribute('aria-pressed', String(state.overloadArmed));
    el['overload-button'].classList.toggle('active', state.overloadArmed);
    el['power-hud'].classList.toggle('warn', M.getPowerUsage(state) >= M.getPowerLimit(state));
    el['pollution-hud'].classList.toggle('danger', M.pollutionCount(state) >= 15);

    if (!order) {
      el['order-label'].textContent = '沙盒经营';
      el['order-timer'].textContent = '无时限';
      el['order-needs'].innerHTML = '<span class="sandbox-order">自由扩张 · 污染仍会累积</span>';
      el['order-reward'].textContent = '三单已完成';
      el['order-pending'].classList.add('hidden');
      el['deliver-order'].disabled = true;
      el['deliver-order'].classList.remove('ready');
      return;
    }
    el['order-label'].textContent = '订单 ' + order.number + '/3';
    el['order-timer'].textContent = state.orderPendingStart ? '本回合后换单' : '剩余 ' + order.remainingTurns + ' 回合';
    el['order-timer'].classList.toggle('urgent', order.remainingTurns <= 4 && !state.orderPendingStart);
    el['order-needs'].innerHTML = order.needs.map(n => '<span class="order-need ' + (n.enough ? 'enough' : '') + '" data-order-resource="' + n.resource + '">' +
      resourceIcon(n.resource, 'tiny') + '<span class="order-resource-name">' + M.RESOURCES[n.resource].short + '</span><b>' + n.owned + '</b><small>/ ' + n.need + '</small></span>').join('');
    el['order-reward'].textContent = '+' + order.gold + ' 金 · ' + order.baseScore + ' 分';
    el['order-pending'].classList.toggle('hidden', !state.orderPendingStart);
    const successOpen = !el['order-success'].classList.contains('hidden');
    const blocked = state.orderPendingStart || state.status !== 'planning' || successOpen;
    el['deliver-order'].disabled = blocked;
    el['deliver-order'].classList.toggle('ready', order.needs.every(n => n.enough) && !blocked);
  }

  function project(c) {
    return { x: TILE_W / 2 * (c.q - c.r), y: TILE_H / 2 * (c.q + c.r) };
  }

  function diamondPoints(p, padding) {
    const w = TILE_W / 2 - (padding || 0);
    const h = TILE_H / 2 - (padding || 0) * .5;
    return [p.x + ',' + (p.y - h), p.x + w + ',' + p.y, p.x + ',' + (p.y + h), p.x - w + ',' + p.y].join(' ');
  }

  function renderBoard() {
    const radius = showAllLand ? M.CONFIG.maxRadius : Math.max(3, M.getVisibleRing(state));
    const visible = M.COORDS.map((c, index) => ({ c, index })).filter(item => item.c.ring <= radius);
    const projected = visible.map(item => ({ ...item, p: project(item.c) }));
    const xs = projected.map(item => item.p.x);
    const ys = projected.map(item => item.p.y);
    const minX = Math.min(...xs) - 90;
    const maxX = Math.max(...xs) + 90;
    const minY = Math.min(...ys) - 125;
    const maxY = Math.max(...ys) + 70;
    const width = Math.max(600, maxX - minX);
    const height = Math.max(360, maxY - minY);
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const boardWidth = el.board.clientWidth || 1000;
    const boardHeight = el.board.clientHeight || 600;
    const aspect = boardWidth / boardHeight;
    const viewWidth = Math.max(width, height * aspect) * zoom;
    const viewHeight = Math.max(height, width / aspect) * zoom;
    el.board.setAttribute('viewBox', (centerX - viewWidth / 2) + ' ' + (centerY - viewHeight / 2) + ' ' + viewWidth + ' ' + viewHeight);
    mapView = { centerX, centerY, viewWidth, viewHeight, boardWidth, boardHeight };
    el.board.classList.toggle('build-mode', Boolean(selectedBuild));
    el.board.classList.toggle('clean-mode', cleanMode);

    const selectedCell = selectedIndex != null ? state.grid[selectedIndex] : null;
    const selectedInfo = selectedCell && M.PRODUCTION_TYPES.includes(selectedCell.type) ? M.getClusterInfo(state, selectedIndex) : null;
    const related = new Set(selectedInfo ? selectedInfo.neighbors : []);
    const coverage = selectedCell && selectedCell.ready && selectedCell.type === 'recycler' ? M.getRecyclerCoverage(state, selectedIndex) : [];
    const flashByIndex = new Map();
    // Consume turn events for this DOM render; opening panels or resizing the
    // window must not restart the same production animation.
    const renderEvents = flashEvents;
    flashEvents = [];
    renderEvents.forEach(event => {
      if (!flashByIndex.has(event.index)) flashByIndex.set(event.index, []);
      flashByIndex.get(event.index).push(event);
    });

    let html = '<defs><radialGradient id="groundGlow"><stop offset="0" stop-color="#f6edda" stop-opacity=".8"/><stop offset="1" stop-color="#f6edda" stop-opacity="0"/></radialGradient></defs>';
    html += '<ellipse cx="' + centerX + '" cy="' + (centerY + 30) + '" rx="' + (width * .48) + '" ry="' + (height * .43) + '" fill="url(#groundGlow)" pointer-events="none"/>';
    projected.sort((a, b) => (a.c.q + a.c.r) - (b.c.q + b.c.r) || a.c.q - b.c.q);
    let overlayHtml = '';

    projected.forEach(({ c, index, p }) => {
      const owned = state.owned[index];
      const cell = state.grid[index];
      const classes = ['hex-cell'];
      if (owned) classes.push('owned'); else classes.push('wilderness', 'ring-' + c.ring);
      if (selectedIndex === index) classes.push('selected');
      if (related.has(index)) classes.push('cluster-neighbor');
      if (selectedInfo && selectedInfo.supplyNeighbors.includes(index)) classes.push('supply-neighbor');
      if (selectedInfo && selectedInfo.customerNeighbors.includes(index)) classes.push('customer-neighbor');
      if (!cell && owned && selectedBuild) classes.push('build-valid');
      if (!cell && !owned) {
        const status = M.getPurchaseStatus(state, index);
        if (!status.ok) classes.push('buy-locked');
        else {
          classes.push('buy-candidate');
          if (selectedIndex === index) classes.push('buy-valid');
        }
      }
      const definition = cell ? M.CONFIG.buildings[cell.type] : null;
      const hasInputs = cell && definition && (!definition.input || Object.keys(definition.input).every(key => state.resources[key] >= definition.input[key]));
      if (cell && cell.ready && cell.enabled && M.PRODUCTION_TYPES.includes(cell.type) && !hasInputs) classes.push('missing-inputs');
      if (cell) {
        classes.push('occupied', 'type-' + cell.type);
        if (!cell.ready) classes.push('under-construction');
        if (cell.ready && M.POLLUTING_TYPES.includes(cell.type)) classes.push('pollution-level-' + Math.min(5, cell.pollution));
        if (cell.ready && M.PRODUCTION_TYPES.includes(cell.type) && !cell.enabled) classes.push('standby');
        if (cell.ready && cell.enabled && M.PRODUCTION_TYPES.includes(cell.type)) classes.push('running');
      }
      if (cleanMode && cell && cell.ready && cell.pollution > 0) classes.push('clean-valid');
      if (coverage.includes(index)) classes.push('in-clean-range');
      const forestVariant = (c.q * 7 + c.r * 11 + c.ring) % 2 === 0 ? 'forest-a' : 'forest-b';
      html += '<g class="' + classes.join(' ') + '" data-cell="' + index + '" role="button" tabindex="0" aria-label="地块 ' + cellName(index) + (cell ? ' ' + M.CONFIG.buildings[cell.type].name : owned ? ' 空地' : ' 森林') + '">';
      html += '<polygon class="hex-hit" points="' + diamondPoints(p, 1) + '"/>';
      if (!owned) {
        const art = c.ring >= 5 && M.getPurchaseStatus(state, index).code === 'isolated' ? 'wilderness' : forestVariant;
        html += '<image class="terrain-art forest-art" href="assets/industrial/' + art + '.svg" x="' + (p.x - 83) + '" y="' + (p.y - 67) + '" width="166" height="117" preserveAspectRatio="xMidYMid meet"/>';
      } else if (!cell) {
        html += '<image class="terrain-art cleared-art" href="assets/industrial/cleared.svg" x="' + (p.x - 83) + '" y="' + (p.y - 67) + '" width="166" height="117" preserveAspectRatio="xMidYMid meet"/>';
      }
      if (coverage.includes(index)) html += '<polygon class="range-overlay" points="' + diamondPoints(p, 4) + '"/>';
      if (!cell && owned && selectedIndex === index) html += '<path class="empty-plus" d="M' + (p.x - 7) + ' ' + p.y + 'h14M' + p.x + ' ' + (p.y - 7) + 'v14"/>';
      if (cell) {
        html += '<polygon class="building-hit" points="' + (p.x - 55) + ',' + (p.y + 19) + ' ' + (p.x - 48) + ',' + (p.y - 48) + ' ' + (p.x - 20) + ',' + (p.y - 83) + ' ' + (p.x + 27) + ',' + (p.y - 78) + ' ' + (p.x + 53) + ',' + (p.y - 38) + ' ' + (p.x + 55) + ',' + (p.y + 19) + ' ' + p.x + ',' + (p.y + 48) + '"/>';
        html += '<ellipse class="building-shadow" cx="' + p.x + '" cy="' + (p.y + 20) + '" rx="43" ry="14"/>';
        html += '<image class="building-art" href="assets/industrial/' + cell.type + '.svg" x="' + (p.x - BUILD_W / 2) + '" y="' + (p.y - 104) + '" width="' + BUILD_W + '" height="' + BUILD_W + '" preserveAspectRatio="xMidYMid meet"/>';
        if (cell.ready && cell.enabled && (cell.type === 'power' || (M.POLLUTING_TYPES.includes(cell.type)))) {
          html += '<g class="smoke-effect" pointer-events="none"><circle cx="' + (p.x + 28) + '" cy="' + (p.y - 72) + '" r="6"/><circle cx="' + (p.x + 23) + '" cy="' + (p.y - 78) + '" r="4"/></g>';
        }
        if (cell.ready && (cell.type === 'chipPlant' || cell.type === 'electronicsPlant' || cell.type === 'power')) {
          html += '<circle class="status-light" cx="' + (p.x + 38) + '" cy="' + (p.y - 35) + '" r="3.5"/>';
        }
        if (!cell.ready) {
          const label = cell.paused ? '暂停' : cell.turnsLeft + ' 回合';
          html += '<g class="construction-badge"><rect x="' + (p.x - 27) + '" y="' + (p.y + 25) + '" width="54" height="21" rx="10"/><text x="' + p.x + '" y="' + (p.y + 39) + '" text-anchor="middle">' + label + '</text></g>';
        } else if (M.POLLUTING_TYPES.includes(cell.type) && cell.pollution > 0) {
          html += '<g class="pollution-badge"><circle cx="' + (p.x + 42) + '" cy="' + (p.y - 54) + '" r="12"/><text x="' + (p.x + 42) + '" y="' + (p.y - 49) + '" text-anchor="middle">' + cell.pollution + '</text></g>';
        } else if (cell.type === 'power') {
          html += '<text class="power-badge" x="' + (p.x + 40) + '" y="' + (p.y - 50) + '" text-anchor="middle">+3</text>';
        } else if (M.PRODUCTION_TYPES.includes(cell.type) && !cell.enabled) {
          html += '<text class="standby-label" x="' + p.x + '" y="' + (p.y + 38) + '" text-anchor="middle">待机</text>';
        } else if (classes.includes('missing-inputs')) {
          html += '<text class="missing-label" x="' + p.x + '" y="' + (p.y + 38) + '" text-anchor="middle">缺料</text>';
        }
      }
      const overlayClasses = [];
      if (selectedIndex === index) overlayClasses.push('selected');
      if (related.has(index)) overlayClasses.push('cluster-neighbor');
      if (selectedInfo && selectedInfo.supplyNeighbors.includes(index)) overlayClasses.push('supply-neighbor');
      if (selectedInfo && selectedInfo.customerNeighbors.includes(index)) overlayClasses.push('customer-neighbor');
      if (!cell && owned && selectedBuild) overlayClasses.push('build-valid');
      if (!cell && !owned && selectedIndex === index) overlayClasses.push('buy-valid');
      if (cleanMode && cell && cell.ready && cell.pollution > 0) overlayClasses.push('clean-valid');
      if (overlayClasses.length) {
        overlayHtml += '<polygon data-overlay-cell="' + index + '" class="state-overlay ' + overlayClasses.join(' ') + '" points="' + diamondPoints(p, 4) + '"/>';
      }
      const flashes = flashByIndex.get(index) || [];
      flashes.forEach((event, eventIndex) => {
        if (event.amount <= 0) return;
        html += '<g class="production-feedback" pointer-events="none"><circle class="production-pulse" cx="' + p.x + '" cy="' + p.y + '" r="24"/>';
        html += '<text class="resource-float" style="animation-delay:' + (eventIndex * 90) + 'ms" x="' + p.x + '" y="' + (p.y - 64) + '" text-anchor="middle">+' + event.amount + ' ' + escapeHtml(M.RESOURCES[event.resource].short) + '</text></g>';
      });
      html += '</g>';
    });

    html += '<g class="state-overlay-layer" pointer-events="none">' + overlayHtml + '</g>';
    if (selectedInfo && selectedInfo.connectionNeighbors.length) {
      html += '<g class="cluster-links" pointer-events="none">';
      selectedInfo.connectionNeighbors.forEach(neighborIndex => {
        const a = project(M.coord(selectedIndex));
        const b = project(M.coord(neighborIndex));
        const supplier = selectedInfo.supplyNeighbors.includes(neighborIndex);
        html += '<path class="cluster-link ' + (supplier ? 'supply' : 'customer') + '" d="M' + a.x + ' ' + a.y + ' L' + b.x + ' ' + b.y + '"/>';
      });
      html += '</g>';
    }
    el.board.innerHTML = html;
    const owned = state.owned.filter(Boolean).length;
    el['map-title'].textContent = showAllLand ? '全图 91 格' : '厂区 ' + owned + ' / 91 格';
    el['map-status'].textContent = selectedBuild
      ? '正在放置：' + M.CONFIG.buildings[selectedBuild].name + ' · 仅可选择已清理空地 · Esc 取消'
      : cleanMode ? '选择有污染的加工或制造建筑' : '点击森林购买，或选择地块查看生产与集群详情';
  }

  function miniAction(action, index, label, className, disabled) {
    return '<button class="mini-button ' + (className || '') + '" data-' + action + '="' + index + '"' + (disabled ? ' disabled' : '') + '>' + label + '</button>';
  }

  function recipeHtml(d) {
    if (!d.input) return '';
    return '<div class="recipe-line"><span>投料</span>' + Object.keys(d.input).map(key => '<b>' + d.input[key] + ' ' + M.RESOURCES[key].short + '</b>').join('<i>＋</i>') + '<span>产出</span><b>' + d.output + ' ' + M.RESOURCES[d.outputResource].short + '</b></div>';
  }

  function clusterHtml(index) {
    const info = M.getClusterInfo(state, index);
    const efficiency = M.getEfficiency(state, index);
    const rows = [
      ['同类工厂', info.sameCount + ' / 3', '+' + Math.round(info.sameBonus * 100) + '%', info.sameCount > 0],
      ['直接供需', info.supplyCount + ' / 2', '+' + Math.round(info.supplyBonus * 100) + '%', info.supplyCount > 0],
      ['完整配套', info.complete ? '已达成' : '未达成', info.complete ? '+25%' : '—', info.complete]
    ];
    return '<div class="cluster-panel"><div class="cluster-heading"><strong>集群效率</strong><b>' + pct(efficiency) + '</b></div>' +
      rows.map(row => '<div class="cluster-row ' + (row[3] ? 'active' : '') + '"><span>' + row[0] + '</span><small>' + row[1] + '</small><b>' + row[2] + '</b></div>').join('') +
      '<div class="cluster-total">相邻合计 <strong>+' + Math.round(info.totalBonus * 100) + '%</strong><span>上限 +70%</span></div>' +
      (info.missingInputs.length ? '<p class="missing-inputs">缺少相邻供应商：' + info.missingInputs.map(key => M.RESOURCES[key].name).join('、') + '</p>' : '') +
      (info.complete ? '<p class="complete-note">完整配套奖励已计入本建筑。</p>' : '<p class="cluster-hint">相邻关系只提供效率；没有配套仍可使用全局库存。</p>') + '</div>';
  }

  function positionInspector(index) {
    const point = project(M.coord(index));
    const normalizedX = (point.x - (mapView.centerX - mapView.viewWidth / 2)) / mapView.viewWidth;
    // Put the panel on the opposite half of the map. The map itself never
    // moves, and the selected building remains outside the panel rectangle.
    const leftSide = normalizedX > .5;
    el.inspector.classList.toggle('inspector-left', leftSide);
    el.inspector.classList.toggle('inspector-right', !leftSide);
  }

  function positionActiveInspector() {
    if (selectedIndex != null && M.inBounds(selectedIndex)) positionInspector(selectedIndex);
  }

  function restoreSafeFocus() {
    if (focusTrap) {
      const focusable = getFocusable(focusTrap.container);
      if (focusable.length) { focusable[0].focus({ preventScroll: true }); return true; }
      return false;
    }
    const candidates = [];
    if (lastCellIndex != null) candidates.push(el.board.querySelector('[data-cell="' + lastCellIndex + '"]'));
    if (selectedIndex != null) candidates.push(el.board.querySelector('[data-cell="' + selectedIndex + '"]'));
    candidates.push(document.querySelector('.category-tab.active'));
    candidates.push(document.querySelector('.category-tab'));
    candidates.push(document.getElementById('end-turn'));
    const target = candidates.find(node => node && node.isConnected && !node.disabled && node.getClientRects().length);
    if (target) { target.focus({ preventScroll: true }); return true; }
    return false;
  }

  function refreshMapView() {
    if (window.ArenaApp && window.ArenaApp.isActive()) {
      if (window.ArenaApp.renderBoard) window.ArenaApp.renderBoard();
      return;
    }
    const intent = captureFocusIntent();
    renderBoard();
    if (intent) restoreFocusIntent(intent);
    positionActiveInspector();
  }

  function renderInspector() {
    const visible = selectedIndex != null && M.inBounds(selectedIndex);
    el.inspector.classList.toggle('hidden', !visible);
    if (!visible) return;
    const index = selectedIndex;
    positionInspector(index);
    const cell = state.grid[index];
    if (!state.owned[index]) {
      const status = M.getPurchaseStatus(state, index);
      el['inspector-content'].innerHTML = '<span class="inspector-kicker">FOREST LAND</span><h2>森林地块</h2><p>' + escapeHtml(status.error) + '</p><div class="land-note">森林仅为未开发土地外观；购买后自动清理，不产出木材。</div><div class="inspector-actions">' + miniAction('buy-land', index, status.ok ? '购买并清理 · ' + status.price + ' 金' : (M.getLandPrice(index) ? '地价 ' + M.getLandPrice(index) + ' 金' : '不可购买'), 'primary', !status.ok) + '</div>';
      return;
    }
    if (!cell) {
      const quickTypes = selectedCategory ? M.CATEGORY_TYPES[selectedCategory] || [] : [];
      el['inspector-content'].innerHTML = '<span class="inspector-kicker">CLEARED PLOT</span><h2>空地 ' + cellName(index) + '</h2>' + recipeHtml({}) + '<p>' + (quickTypes.length ? '选择本分类建筑。建造免费，施工占用电力。' : '从底部选择建筑分类，再点选这里快速建造。') + '</p>' + (quickTypes.length ? '<div class="quick-build-grid">' + quickTypes.map(type => {
        const d = M.CONFIG.buildings[type];
        return '<button class="quick-build" data-quick-build="' + type + '"><img src="assets/industrial/' + type + '.svg" alt=""><strong>' + d.name + '</strong><small>' + d.buildTurns + ' 回合</small></button>';
      }).join('') + '</div>' : '');
      return;
    }
    const d = M.CONFIG.buildings[cell.type];
    if (!cell.ready) {
      const required = d.constructionPower || 1;
      el['inspector-content'].innerHTML = '<span class="inspector-kicker">UNDER CONSTRUCTION</span><h2>' + d.name + '</h2><span class="status-chip">' + (cell.paused ? '已暂停 · 返还 ' + required + ' 电' : '剩余 ' + cell.turnsLeft + ' 回合 · 施工 ' + required + ' 电') + '</span>' +
        '<div class="construction-progress"><i style="width:' + Math.max(4, 100 * (1 - cell.turnsLeft / d.buildTurns)) + '%"></i></div>' +
        '<div class="inspector-actions">' + miniAction('pause-construction', index, cell.paused ? '恢复施工' : '暂停施工') +
        miniAction('instant-complete', index, '立即完成 · ' + M.getInstantCost(state, index) + ' 金', 'primary') +
        miniAction('cancel-construction', index, '取消工程') + '</div>';
      return;
    }
    let status = '已竣工';
    if (M.PRODUCTION_TYPES.includes(cell.type)) status = (cell.enabled ? '运行中 · ' + d.power + ' 电' : '待机') + ' · 效率 ' + pct(M.getEfficiency(state, index));
    if (M.POLLUTING_TYPES.includes(cell.type)) status += ' · 污染 ' + cell.pollution + ' 层';
    if (cell.type === 'power') status = '供电中 · 上限 +3';
    if (cell.type === 'recycler') status = '清理范围 3 · 覆盖 ' + M.getRecyclerCoverage(state, index).length + ' 座';
    const cleanCost = M.getCleanCost(state, index);
    el['inspector-content'].innerHTML = '<span class="inspector-kicker">' + (d.category === 'raw' ? 'RAW MATERIAL' : d.category === 'intermediate' ? 'PROCESSING' : d.category === 'finished' ? 'MANUFACTURING' : 'UTILITY') + '</span><h2>' + d.name + '</h2><span class="status-chip">' + status + '</span>' +
      recipeHtml(d) +
      (M.PRODUCTION_TYPES.includes(cell.type) && d.input && Object.keys(d.input).some(key => state.resources[key] < d.input[key]) ? '<p class="missing-inputs">当前全局库存不足，本回合将跳过生产且不扣另一种输入。</p>' : '') +
      (M.PRODUCTION_TYPES.includes(cell.type) ? clusterHtml(index) : '') +
      (M.POLLUTING_TYPES.includes(cell.type) ? '<small class="progress-note">污染进度 ' + Math.round(cell.pollutionProgress || 0) + '/100 · 每 100 件实际产出增加 1 层</small>' : '') +
      (cell.type === 'recycler' ? '<p class="cluster-hint">生产结束后自动清理：范围内每座建筑最多降 1 层，多座回收站不叠加。</p>' : '') +
      '<div class="inspector-actions">' +
      (M.isReadyProduction(state, index) ? miniAction('toggle-building', index, cell.enabled ? '关闭 / 待机' : '开启厂房') : '') +
      (cleanCost != null ? miniAction('clean-cell', index, '清污 1 层 · ' + cleanCost + ' 金', 'primary') : '') +
      miniAction('remove-building', index, '拆除建筑') + '</div>';
  }

  function renderPalette() {
    document.querySelectorAll('.category-tab').forEach(button => {
      button.classList.toggle('active', button.dataset.category === selectedCategory);
      button.setAttribute('aria-expanded', String(button.dataset.category === selectedCategory));
    });
    if (!selectedCategory || selectedIndex != null) {
      el['build-palette'].classList.add('hidden');
      document.body.classList.remove('palette-open');
      if (selectedIndex != null) el['build-palette'].innerHTML = '';
      return;
    }
    document.body.classList.add('palette-open');
    const items = (M.CATEGORY_TYPES[selectedCategory] || []).slice();
    if (selectedCategory === 'environment') items.push('clean');
    el['build-palette'].classList.remove('hidden');
    el['build-palette'].innerHTML = items.map(type => {
      if (type === 'clean') {
        return '<button class="palette-button clean" data-build="clean" aria-pressed="' + cleanMode + '"><span class="clean-glyph">净</span><strong>金币清污</strong><small>10 × 当前层数</small></button>';
      }
      const d = M.CONFIG.buildings[type];
      return '<button class="palette-button" data-build="' + type + '" aria-pressed="' + (selectedBuild === type) + '"><img src="assets/industrial/' + type + '.svg" alt=""><span><strong>' + d.name + '</strong><small>' + powerSummary(type) + '</small></span></button>';
    }).join('');
  }

  function renderLog() {
    const arenaState = window.ArenaApp && window.ArenaApp.isActive() ? window.ArenaApp.getState() : null;
    const logs = arenaState ? arenaState.logs : state.logs;
    el['log-list'].innerHTML = logs.slice(-55).reverse().map(log => '<div class="log-entry ' + escapeHtml(log.type) + '"><b>T' + log.turn + '</b>' + escapeHtml(log.text) + '</div>').join('');
    el['record-count'].textContent = loadRecords().length;
  }

  function captureFocusIntent() {
    const active = document.activeElement;
    if (!active || !active.closest) return null;
    const cell = active.closest('[data-cell]');
    if (cell) return { kind: 'cell', index: cell.dataset.cell };
    const quick = active.closest('[data-quick-build]');
    if (quick && selectedIndex != null) return { kind: 'inspector-action', index: selectedIndex, key: 'quickBuild', value: quick.dataset.quickBuild };
    const actionNames = ['buy-land', 'pause-construction', 'cancel-construction', 'instant-complete', 'toggle-building', 'clean-cell', 'remove-building'];
    for (const name of actionNames) {
      const button = active.closest('[data-' + name + ']');
      if (button) return { kind: 'inspector-action', index: button.getAttribute('data-' + name), key: name };
    }
    const build = active.closest('[data-build]');
    if (build) return { kind: 'build', value: build.dataset.build };
    const category = active.closest('[data-category]');
    if (category) return { kind: 'category', value: category.dataset.category };
    if (active.id) return { kind: 'id', value: active.id };
    return null;
  }

  function restoreFocusIntent(intent) {
    if (!intent || hasBlockingOverlay() || (focusTrap && focusTrap.container.id !== 'order-success')) return;
    let target = null;
    if (intent.kind === 'cell') target = el.board.querySelector('[data-cell="' + intent.index + '"]');
    else if (intent.kind === 'build') target = el['build-palette'].querySelector('[data-build="' + intent.value + '"]');
    else if (intent.kind === 'category') target = document.querySelector('.category-tab[data-category="' + intent.value + '"]');
    else if (intent.kind === 'id') target = document.getElementById(intent.value);
    else if (intent.kind === 'inspector-action') {
      const root = el.inspector;
      target = root.querySelector('[data-' + intent.key + '="' + intent.index + '"]') ||
        el.board.querySelector('[data-cell="' + intent.index + '"]');
      if (!target && intent.key === 'quickBuild') target = root.querySelector('[data-quick-build="' + intent.value + '"]');
      if (!target && (selectedIndex != null || intent.index != null)) target = el.board.querySelector('[data-cell="' + (selectedIndex != null ? selectedIndex : intent.index) + '"]');
      if (!target) target = document.getElementById('close-inspector');
    }
    if (target && !target.disabled && target.getClientRects().length) {
      try { target.focus({ preventScroll: true }); } catch (error) { target.focus(); }
      if (intent.kind === 'inspector-action') {
        setTimeout(() => {
          const active = document.activeElement;
          const activeTag = active && active.tagName;
          const detached = active && active !== document.body && !active.isConnected;
          if ((!detached && !['BODY', 'HTML'].includes(activeTag)) || hasBlockingOverlay()) return;
          if (target.isConnected && !target.disabled) target.focus({ preventScroll: true });
        }, 0);
      }
    }
  }

  function render() {
    if (window.ArenaApp && window.ArenaApp.isActive()) {
      if (window.ArenaApp.render) window.ArenaApp.render();
      return;
    }
    const focusIntent = captureFocusIntent();
    renderTop();
    renderBoard();
    renderInspector();
    renderPalette();
    renderLog();
    el['end-turn'].disabled = state.status !== 'planning' || !el['order-success'].classList.contains('hidden');
    restoreFocusIntent(focusIntent);
  }

  function selectCell(index) {
    if (!M.inBounds(index)) return;
    selectedIndex = index;
    lastCellIndex = index;
    hideTooltip();
    if (state.status !== 'planning') { render(); return; }
    if (cleanMode) {
      const cleaned = resultOf(M.cleanPollution(state, index), '污染降低 1 层');
      if (cleaned) AudioFx.sfx('clean');
      return;
    }
    if (state.grid[index]) {
      selectedBuild = null;
      selectedCategory = null;
    }
    if (selectedBuild && state.owned[index] && !state.grid[index]) {
      const type = selectedBuild;
      const result = M.placeBuilding(state, index, type);
      if (result.ok) {
        selectedIndex = null;
        showToast(M.CONFIG.buildings[type].name + '已开工 · 工期 ' + result.turnsLeft + ' 回合');
        AudioFx.sfx('place');
      } else { showToast(result.error, true); AudioFx.sfx('error'); }
    } else if (selectedBuild && !state.owned[index]) {
      showToast('请先购买这块森林地块', true);
    }
    render();
  }

  function hasBlockingOverlay() {
    return Boolean(document.querySelector('.modal-backdrop:not(.hidden)')) || !el['order-success'].classList.contains('hidden');
  }

  function deliver() {
    if (hasBlockingOverlay() || state.status !== 'planning') return;
    const result = M.deliverOrder(state);
    if (!result.ok) { showToast(result.error, true); AudioFx.sfx('error'); return; }
    AudioFx.sfx('deliver');
    selectedIndex = null;
    render();
    if (result.finished) showResult();
    else showOrderSuccess(result);
  }

  function orderNeedHtml(order) {
    if (!order) return '三单已全部完成';
    return '<div class="success-needs">' + order.needs.map(n => '<span>' + resourceIcon(n.resource, 'tiny') + '<b>' + n.need + ' ' + M.RESOURCES[n.resource].name + '</b></span>').join('') + '</div><small>' + order.turns + ' 回合 · 本回合结束后开始</small>';
  }

  function showOrderSuccess(result) {
    el['success-gold'].textContent = '+' + result.goldEarned + ' 金';
    el['success-score'].textContent = '+' + result.scoreEarned + ' 分';
    el['success-next'].innerHTML = result.nextOrder ? '<p>下一单</p>' + orderNeedHtml(M.orderSummary(result.nextOrder, state)) : '<p>三单已完成</p>';
    el['order-success'].classList.remove('hidden');
    el['order-success'].classList.add('celebrate');
    render();
    trapFocus(el['order-success'], document.getElementById('success-continue'));
  }

  function closeOrderSuccess() {
    el['order-success'].classList.add('hidden');
    el['order-success'].classList.remove('celebrate');
    render();
    releaseFocus();
    if (!menuOpen) document.getElementById('end-turn').focus({ preventScroll: true });
  }

  function maybeShowDeadlineReminder() {
    if (!M.shouldShowDeadlineReminder(state)) return;
    const order = M.getOrderProgress(state);
    el['deadline-text'].textContent = '当前库存：' + order.needs.map(n => M.RESOURCES[n.resource].name + ' ' + n.owned + '/' + n.need).join('，') + '。你仍可调整生产或提前交付；截止回合结束时会先生产，再自动交付。';
    el['deadline-deliver'].disabled = !order.needs.every(n => n.enough);
    el['deadline-modal'].classList.remove('hidden');
    trapFocus(el['deadline-modal'], document.getElementById('deadline-close'));
  }

  function closeDeadlineReminder() {
    if (el['deadline-modal'].classList.contains('hidden')) return;
    M.dismissDeadlineReminder(state);
    el['deadline-modal'].classList.add('hidden');
    releaseFocus();
    if (!menuOpen) document.getElementById('end-turn').focus({ preventScroll: true });
  }

  function playTurnEvents(result) {
    clearTimeout(flashTimer);
    flashEvents = result.events && result.events.production ? result.events.production : [];
    if (reduceMotion) flashEvents = [];
    if (flashEvents.length) flashTimer = setTimeout(() => {
      flashEvents = [];
      document.querySelectorAll('.production-feedback').forEach(node => node.remove());
    }, 3000);
    const produced = flashEvents.filter(e => e.amount > 0).reduce((sum, e) => sum + e.amount, 0);
    const completed = result.events && result.events.completedConstruction ? result.events.completedConstruction.length : 0;
    const cleaned = result.events && result.events.recycling ? result.events.recycling.cleaned : 0;
    const messages = [];
    if (produced) messages.push('本回合产出已入库');
    if (completed) messages.push(completed + ' 项工程竣工');
    if (cleaned) messages.push('回收站清理 ' + cleaned + ' 层污染');
    if (messages.length && !result.finished) showToast(messages.join(' · '));
  }

  function endTurn() {
    if (menuOpen || state.status !== 'planning' || hasBlockingOverlay()) return;
    const result = M.endTurn(state);
    if (!result.ok) { showToast(result.error, true); AudioFx.sfx('error'); render(); return; }
    AudioFx.sfx('turn');
    selectedIndex = null;
    selectedBuild = null;
    cleanMode = false;
    playTurnEvents(result);
    render();
    if (result.finished) { showResult(); return; }
    if (result.orderCompleted && result.delivery) showOrderSuccess(result.delivery);
    else maybeShowDeadlineReminder();
  }

  function resetGame() {
    state = M.createGame();
    selectedCategory = null;
    selectedBuild = null;
    cleanMode = false;
    selectedIndex = null;
    lastCellIndex = null;
    zoom = 1;
    showAllLand = false;
    activeRecordId = null;
    pendingObservation = '';
    menuSessionStarted = true;
    flashEvents = [];
    clearTimeout(flashTimer);
    el['result-modal'].classList.add('hidden');
    el['order-success'].classList.add('hidden');
    el['deadline-modal'].classList.add('hidden');
    el['inventory-panel'].classList.add('hidden');
    inventoryOpen = false;
    el['inventory-toggle'].setAttribute('aria-expanded', 'false');
    render();
    releaseFocus();
    showToast('新厂区：360 金，先布置木材—板材—家具链，或自由规划其他产业');
  }

  function showResult() {
    const result = state.result;
    if (!result) return;
    const victory = state.status === 'victory';
    el['continue-sandbox'].classList.toggle('hidden', !victory || !result.campaignCompleted);
    el['result-kicker'].textContent = victory ? 'ALL ORDERS FULFILLED' : 'RUN TERMINATED';
    el['result-title'].textContent = victory ? '三单全部完成' : result.failureReason === 'pollution' ? '污染失控' : '订单超时';
    el['result-reason'].textContent = victory ? '多品类订单已全部完成，可以继续扩张并经营沙盒。' : result.failureReason === 'pollution' ? '全厂污染达到 20 层，厂区被迫关闭。' : '截止回合结束时仍未备齐订单的全部资源。';
    el['result-score'].textContent = result.score;
    const stats = [['订单', result.completedOrders + '/3'], ['回合', result.turn], ['金币', result.gold], ['污染峰值', result.pollutionPeak], ['清污', result.recycled], ['购地', result.landPurchased], ['过载', result.overloads], ['建筑', state.stats.buildingsConstructed]];
    el['result-stats'].innerHTML = stats.map(([label, value]) => '<div><small>' + label + '</small><strong>' + value + '</strong></div>').join('');
    el['result-production'].innerHTML = '<h3>累计产量</h3><div>' + M.RESOURCE_KEYS.map(key => '<span>' + resourceIcon(key, 'tiny') + '<b>' + Math.floor(result.produced[key] || 0) + '</b></span>').join('') + '</div>';
    const saved = saveRecordOnce(result);
    el['record-saved-note'].textContent = saved ? '已保存到本地记录。' : '';
    el['playtest-observation'].value = (result.savedRecord && result.savedRecord.observation) || pendingObservation || '';
    el['result-modal'].classList.remove('hidden');
    trapFocus(el['result-modal'], document.getElementById('view-records-from-result'));
  }

  function loadRecords() {
    if (window.ArenaApp && window.ArenaApp.isActive() && typeof window.ArenaApp.loadAllRecords === 'function') {
      return window.ArenaApp.loadAllRecords();
    }
    try { const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); return Array.isArray(parsed) ? parsed : []; } catch (e) { return []; }
  }

  function persistRecords(records) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); return true; } catch (e) { showToast('本地存储不可用，请导出 CSV', true); return false; }
  }

  function saveRecordOnce(result) {
    if (activeRecordId) {
      const existing = loadRecords().find(r => r.id === activeRecordId);
      if (existing) { result.recordId = existing.id; result.savedRecord = existing; return existing; }
      activeRecordId = null;
    }
    const player = (el['player-id'].value || 'P1').trim().slice(0, 16) || 'P1';
    const produced = Object.assign({}, result.produced);
    const record = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      player, timestamp: new Date().toISOString(), status: state.status,
      victory: state.status === 'victory', failureReason: result.failureReason || 'none',
      completedOrders: result.completedOrders, greenCompleted: 0, overloads: result.overloads,
      turns: result.turn, score: result.score, gold: result.gold, pollutionPeak: result.pollutionPeak,
      finalPollution: result.pollution, recycled: result.recycled, landPurchased: result.landPurchased,
      produced,
      completionTurns: result.orderCompletionTurns.join('|'), observation: pendingObservation
    };
    M.RESOURCE_KEYS.forEach(key => { record['produced_' + key] = produced[key] || 0; });
    // Keep the previous fields readable for tools that still inspect them.
    record.producedA = produced.iron || 0;
    record.producedB = produced.alloy || 0;
    record.producedC = produced.machinery || 0;
    const records = loadRecords(); records.push(record); persistRecords(records);
    result.recordId = record.id; result.savedRecord = record;
    if (result.campaignCompleted) activeRecordId = record.id;
    pendingObservation = '';
    renderLog();
    return record;
  }

  function renderRecords() {
    const records = loadRecords();
    const arenaRecords = records.filter(r => r.mode === 'arena');
    const wins = records.filter(r => r.victory).length;
    const greens = records.filter(r => Number(r.greenCompleted || 0) > 0).length;
    const overloads = records.reduce((sum, r) => sum + Number(r.overloads || 0), 0);
    el['test-summary'].innerHTML = [['对局', records.length], ['胜利', wins], ['竞技对局', arenaRecords.length], ['竞技冠军', arenaRecords.filter(r => r.champion).length], ['历史绿单', greens], ['污染失败', records.filter(r => r.failureReason === 'pollution').length]].map(([k, v]) => '<div><small>' + k + '</small><strong>' + v + '</strong></div>').join('');
    if (!records.length) {
      el['records-body'].innerHTML = '<tr><td colspan="12" class="empty-table">暂无记录，旧版本数据不会被删除。</td></tr>';
      return;
    }
    el['records-body'].innerHTML = records.slice().reverse().map(r => {
      const date = new Date(r.timestamp);
      const time = Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
      const isArena = r.mode === 'arena';
      const resultLabel = isArena ? ('第 ' + Number(r.rank || '—') + ' 名' + (r.champion ? ' · 冠军' : '')) : (r.victory ? '胜利' : '失败');
      const ordersLabel = isArena ? Number(r.completedOrders || 0) + ' 单' : Number(r.completedOrders || 0) + '/3';
      return '<tr><td>' + escapeHtml(r.player) + (isArena ? ' · 竞技' : '') + '</td><td>' + resultLabel + '</td><td>' + ordersLabel + '</td><td>' + (isArena ? Number(r.acquisitions || 0) + ' 次收购' : (Number(r.greenCompleted || 0) ? '是' : '—')) + '</td><td>' + Number(r.overloads || 0) + '</td><td>' + (isArena ? '8 人竞技' : (r.victory ? '—' : FAILURE_LABELS[r.failureReason] || escapeHtml(r.failureReason))) + '</td><td>' + Number(r.turns || 0) + '</td><td>' + Number(r.score || 0) + '</td><td>' + Number(r.pollutionPeak || 0) + '</td><td>' + escapeHtml(r.completionTurns || '—') + '</td><td title="' + escapeHtml(r.observation) + '">' + escapeHtml(r.observation || '—') + '</td><td>' + escapeHtml(time) + '</td></tr>';
    }).join('');
  }

  function recordsToCsv(records) {
    const baseHeaders = ['玩家', '结果', '订单', '旧绿单', '过载', '原因', '回合', '得分', '金币', '污染峰值', '最终污染', '清污', '购地'];
    const resourceHeaders = M.RESOURCE_KEYS.map(key => M.RESOURCES[key].name + '产量');
    // 新字段只追加在末尾，保持旧 CSV 的列位置完全兼容。
    const headers = baseHeaders.concat(resourceHeaders, ['完成回合', '观察', '时间', '模式', '最终名次', '收购数', '竞技冠军', '种子']);
    const rows = records.map(r => {
      const produced = r.produced || {};
      const resourceValues = M.RESOURCE_KEYS.map(key => produced[key] != null ? produced[key] : (r['produced_' + key] != null ? r['produced_' + key] : ''));
      const legacyResult = r.mode === 'arena' ? ('第' + (r.rank || '') + '名') : (r.victory ? '胜利' : '失败');
      const legacyReason = r.mode === 'arena' ? '' : (r.victory ? '' : FAILURE_LABELS[r.failureReason] || r.failureReason);
      return [r.player, legacyResult, r.completedOrders, r.greenCompleted || 0, r.overloads, legacyReason, r.turns, r.score, r.gold != null ? r.gold : '', r.pollutionPeak, r.finalPollution, r.recycled, r.landPurchased != null ? r.landPurchased : '']
        .concat(resourceValues, [r.completionTurns || '', r.observation || '', r.timestamp,
          r.mode === 'arena' ? '8人竞技' : '战役',
          r.mode === 'arena' && r.rank != null ? r.rank : '',
          r.mode === 'arena' && r.acquisitions != null ? r.acquisitions : '',
          r.mode === 'arena' && r.champion != null ? (r.champion ? 1 : 0) : '',
          r.seed != null ? r.seed : '']);
    });
    return [headers].concat(rows).map(row => row.map(v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
  }

  async function exportCsv() {
    const records = loadRecords();
    if (!records.length) { showToast('暂无记录', true); return; }
    const csv = recordsToCsv(records);
    const filename = '微型工坊_工业集群_' + new Date().toISOString().slice(0, 10) + '.csv';
    if (window.desktop && typeof window.desktop.saveCsv === 'function') {
      const saved = await window.desktop.saveCsv('\ufeff' + csv, filename);
      if (saved.ok && !saved.canceled) showToast('CSV 已导出');
      else if (!saved.ok) showToast('导出失败', true);
      return;
    }
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function showMainMenu(trigger) {
    if (hasBlockingOverlay()) return;
    menuReturnFocus = trigger && trigger.isConnected ? trigger : document.activeElement;
    menuOpen = true;
    hideTooltip();
    setInventoryOpen(false);
    const arenaActive = Boolean(window.ArenaApp && window.ArenaApp.isActive());
    el['menu-start-label'].textContent = arenaActive ? '返回竞技' : menuSessionStarted ? '返回厂区' : '开始游戏';
    el['menu-start'].querySelector('small').textContent = arenaActive ? '保留当前八人对局' : menuSessionStarted ? '保留当前进度' : '进入厂区经营';
    el['main-menu'].classList.remove('hidden');
    document.querySelector('.app-shell').inert = true;
    el['main-menu'].inert = false;
    el['menu-start'].focus({ preventScroll: true });
    AudioFx.sfx('open');
  }

  function hideMainMenu(startNew) {
    const firstSession = !menuSessionStarted;
    if (startNew && firstSession) {
      state = M.createGame();
      selectedCategory = null;
      selectedBuild = null;
      cleanMode = false;
      selectedIndex = null;
      lastCellIndex = null;
      zoom = 1;
      showAllLand = false;
      flashEvents = [];
      render();
    }
    menuOpen = false;
    menuSessionStarted = true;
    el['main-menu'].classList.add('hidden');
    document.querySelector('.app-shell').inert = false;
    const returnTarget = !firstSession && menuReturnFocus && menuReturnFocus.isConnected && menuReturnFocus.getClientRects().length
      ? menuReturnFocus
      : document.getElementById('end-turn');
    returnTarget.focus({ preventScroll: true });
    menuReturnFocus = null;
  }

  function getFocusable(container) {
    return [...container.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex="0"]')]
      .filter(element => element.getClientRects().length > 0 && !element.closest('.hidden'));
  }

  function trapFocus(container, preferred) {
    const previous = focusTrap ? focusTrap.previous : document.activeElement;
    focusTrap = { container, previous };
    hideTooltip();
    const target = preferred && preferred.getClientRects().length ? preferred : getFocusable(container)[0];
    if (target) target.focus();
    document.querySelector('.app-shell').inert = true;
    if (menuOpen) el['main-menu'].inert = true;
  }

  function releaseFocus(restore) {
    if (!focusTrap) return;
    const previous = focusTrap.previous;
    focusTrap = null;
    document.querySelector('.app-shell').inert = menuOpen;
    if (menuOpen) {
      el['main-menu'].inert = false;
      const target = previous && previous.isConnected && previous.closest('#main-menu') ? previous : el['menu-start'];
      target.focus({ preventScroll: true });
      return;
    }
    const canRestore = previous && previous !== document.body && previous.isConnected &&
      !previous.disabled && previous.getClientRects().length > 0;
    const target = canRestore ? previous : document.getElementById('end-turn');
    if (target && target.focus) target.focus();
  }

  function openModal(id) {
    el[id].classList.remove('hidden');
    hideTooltip();
    if (id === 'records-modal') renderRecords();
    const preferred = el[id].querySelector('[data-close]') || getFocusable(el[id])[0];
    trapFocus(el[id], preferred);
  }

  function closeModal(id) {
    if (id === 'help-modal') document.body.classList.remove('arena-help-open');
    el[id].classList.add('hidden');
    if (id === 'records-modal' && state.result && state.status !== 'planning') {
      el['result-modal'].classList.remove('hidden');
      trapFocus(el['result-modal'], document.getElementById('view-records-from-result'));
    } else releaseFocus();
  }

  function handleInspectorClick(event) {
    const button = event.target.closest('button[data-quick-build],button[data-buy-land],button[data-pause-construction],button[data-cancel-construction],button[data-instant-complete],button[data-toggle-building],button[data-clean-cell],button[data-remove-building]');
    if (!button || selectedIndex == null) return;
    const index = selectedIndex;
    let result;
    let message = '';
    if (button.dataset.quickBuild) { result = M.placeBuilding(state, index, button.dataset.quickBuild); message = result.ok ? '已开工' : ''; if (result.ok) AudioFx.sfx('place'); }
    else if (button.dataset.buyLand != null) { result = M.purchaseLand(state, index); message = result.ok ? '森林已清理，土地归厂区所有' : ''; if (result.ok) AudioFx.sfx('buy'); }
    else if (button.dataset.pauseConstruction != null) { const paused = !state.grid[index].paused; result = M.setConstructionPaused(state, index, paused); message = result.ok ? (paused ? '已暂停并返还施工电力' : '已恢复施工') : ''; if (result.ok) AudioFx.sfx('click'); }
    else if (button.dataset.cancelConstruction != null) { result = M.cancelConstruction(state, index); message = result.ok ? '工程已取消' : ''; if (result.ok) AudioFx.sfx('remove'); }
    else if (button.dataset.instantComplete != null) { result = M.instantComplete(state, index); message = result.ok ? '已立即竣工' : ''; if (result.ok) AudioFx.sfx('buy'); }
    else if (button.dataset.toggleBuilding != null) { result = M.toggleBuilding(state, index); if (result.ok) AudioFx.sfx('click'); }
    else if (button.dataset.cleanCell != null) { result = M.cleanPollution(state, index); message = result.ok ? '污染降低 1 层' : ''; if (result.ok) AudioFx.sfx('clean'); }
    else if (button.dataset.removeBuilding != null) {
      result = M.removeBuilding(state, index);
      if (result.ok) {
        selectedIndex = null;
        lastCellIndex = index;
        AudioFx.sfx('remove');
      }
    }
    if (!result.ok) AudioFx.sfx('error');
    resultOf(result, message);
    if (result.ok && (button.dataset.removeBuilding != null || button.dataset.cancelConstruction != null)) {
      setTimeout(() => {
        if (hasBlockingOverlay()) return;
        const cell = el.board.querySelector('[data-cell="' + index + '"]');
        if (cell && cell.isConnected) cell.focus({ preventScroll: true });
      }, 0);
    }
  }

  function setInventoryOpen(open) {
    inventoryOpen = open;
    el['inventory-panel'].classList.toggle('hidden', !open);
    el['inventory-toggle'].setAttribute('aria-expanded', String(open));
  }

  function setReduceMotion(value, persist) {
    reduceMotion = Boolean(value);
    document.body.classList.toggle('reduce-motion', reduceMotion);
    el['motion-toggle'].setAttribute('aria-pressed', String(reduceMotion));
    el['motion-toggle'].classList.toggle('active', reduceMotion);
    if (reduceMotion) flashEvents = [];
    if (persist) {
      try { localStorage.setItem(MOTION_KEY, reduceMotion ? '1' : '0'); } catch (e) { /* optional */ }
    }
  }

  function bindEvents() {
    el.board.addEventListener('click', event => {
      const cell = event.target.closest('[data-cell]');
      if (cell) selectCell(Number(cell.dataset.cell));
    });
    el.board.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const cell = event.target.closest('[data-cell]');
      if (cell) { event.preventDefault(); event.stopPropagation(); selectCell(Number(cell.dataset.cell)); }
    });

    document.querySelectorAll('.category-tab').forEach(button => button.addEventListener('click', () => {
      const category = button.dataset.category;
      selectedCategory = selectedCategory === category ? null : category;
      selectedBuild = null;
      cleanMode = false;
      selectedIndex = null;
      render();
    }));

    el['build-palette'].addEventListener('click', event => {
      const button = event.target.closest('[data-build]');
      if (!button || state.status !== 'planning') return;
      const type = button.dataset.build;
      if (type === 'clean') {
        cleanMode = !cleanMode;
        selectedBuild = null;
      } else {
        selectedBuild = selectedBuild === type ? null : type;
        cleanMode = false;
      }
      selectedIndex = null;
      render();
    });

    el.inspector.addEventListener('click', handleInspectorClick);
    document.getElementById('close-inspector').addEventListener('click', () => {
      selectedIndex = null;
      render();
      const target = lastCellIndex != null ? el.board.querySelector('[data-cell="' + lastCellIndex + '"]') : null;
      if (target && target.isConnected) target.focus({ preventScroll: true });
      else restoreSafeFocus();
    });
    el['deliver-order'].addEventListener('click', deliver);
    el['end-turn'].addEventListener('click', endTurn);
    el['overload-button'].addEventListener('click', () => resultOf(M.setOverload(state, !state.overloadArmed)));
    document.getElementById('restart-game').addEventListener('click', resetGame);
    document.getElementById('restart-from-result').addEventListener('click', resetGame);
    el['motion-toggle'].addEventListener('click', () => setReduceMotion(!reduceMotion, true));
    el['menu-start'].addEventListener('click', () => {
      AudioFx.sfx('start');
      if (window.ArenaApp && !window.ArenaApp.isActive()) window.ArenaApp.startFromMenu();
      else hideMainMenu(!(window.ArenaApp && window.ArenaApp.isActive()));
    });
    el['menu-quit'].addEventListener('click', () => {
      AudioFx.sfx('quit');
      if (window.desktop && typeof window.desktop.quit === 'function') window.desktop.quit();
      else window.close();
    });
    el['open-menu'].addEventListener('click', event => showMainMenu(event.currentTarget));
    el['inventory-toggle'].addEventListener('click', event => { event.stopPropagation(); setInventoryOpen(!inventoryOpen); });
    el['inventory-panel'].addEventListener('click', event => event.stopPropagation());
    document.addEventListener('click', event => {
      if (inventoryOpen && !event.target.closest('.inventory-wrap')) setInventoryOpen(false);
    });

    document.getElementById('success-continue').addEventListener('click', closeOrderSuccess);
    document.getElementById('deadline-close').addEventListener('click', closeDeadlineReminder);
    el['deadline-deliver'].addEventListener('click', () => {
      closeDeadlineReminder();
      deliver();
    });

    document.getElementById('zoom-in').addEventListener('click', () => { zoom = Math.max(.65, zoom - .15); refreshMapView(); });
    document.getElementById('zoom-out').addEventListener('click', () => { zoom = Math.min(2.4, zoom + .15); refreshMapView(); });
    document.getElementById('zoom-reset').addEventListener('click', () => { showAllLand = !showAllLand; zoom = 1; refreshMapView(); });
    window.addEventListener('resize', () => {
      if (focusTrap || hasBlockingOverlay()) return;
      refreshMapView();
    });
    document.addEventListener('visibilitychange', () => {
      document.body.classList.toggle('page-hidden', document.hidden);
    });
    document.getElementById('open-help').addEventListener('click', () => openModal('help-modal'));
    document.getElementById('open-records').addEventListener('click', () => openModal('records-modal'));
    document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => closeModal(button.dataset.close)));
    document.querySelectorAll('.modal-backdrop').forEach(backdrop => backdrop.addEventListener('click', event => {
      if (event.target === backdrop && backdrop.id !== 'result-modal' && backdrop.id !== 'deadline-modal') closeModal(backdrop.id);
    }));

    function openLog() { el['log-drawer'].classList.remove('hidden'); renderLog(); }
    document.getElementById('open-log').addEventListener('click', openLog);
    document.getElementById('close-log').addEventListener('click', () => el['log-drawer'].classList.add('hidden'));
    document.getElementById('view-records-from-result').addEventListener('click', () => { el['result-modal'].classList.add('hidden'); openModal('records-modal'); });
    document.getElementById('continue-sandbox').addEventListener('click', () => {
      const result = M.continueSandbox(state);
      if (!result.ok) { showToast(result.error, true); return; }
      el['result-modal'].classList.add('hidden');
      selectedIndex = null;
      render();
      releaseFocus();
      if (result.failureReason) showResult();
    });

    document.getElementById('export-csv').addEventListener('click', exportCsv);
    document.getElementById('clear-records').addEventListener('click', () => {
      const button = document.getElementById('clear-records');
      if (!clearArmed) {
        clearArmed = true; button.textContent = '再次确认清空';
        clearTimeout(clearTimer);
        clearTimer = setTimeout(() => { clearArmed = false; button.textContent = '清空'; }, 3000);
        return;
      }
      clearTimeout(clearTimer); clearArmed = false; button.textContent = '清空';
      persistRecords([]); renderRecords(); renderLog();
    });
    el['player-id'].addEventListener('change', () => {
      const value = (el['player-id'].value || 'P1').trim();
      el['player-id'].value = value;
      try { localStorage.setItem(PLAYER_KEY, value); } catch (e) { /* optional */ }
    });
    el['playtest-observation'].addEventListener('input', () => {
      const text = el['playtest-observation'].value.slice(0, 500);
      pendingObservation = text;
      if (!state.result || !state.result.recordId) return;
      const records = loadRecords();
      const record = records.find(r => r.id === state.result.recordId);
      if (!record) return;
      record.observation = text;
      persistRecords(records);
    });

    document.addEventListener('error', event => {
      const image = event.target;
      if (image.tagName === 'IMG' && image.closest('.resource-icon')) image.closest('.resource-icon').classList.add('missing-image');
    }, true);

    let pointerTarget = null;
    document.addEventListener('pointerover', event => {
      const target = event.target.closest('[data-tip],[data-build],[data-cell],[data-resource]');
      if (!target) return;
      pointerTarget = target;
      showTooltip(target, event.clientX, event.clientY);
    });
    document.addEventListener('pointermove', event => {
      if (pointerTarget && !el['game-tooltip'].classList.contains('hidden')) showTooltip(pointerTarget, event.clientX, event.clientY);
    });
    document.addEventListener('pointerout', event => {
      if (!pointerTarget) return;
      if (event.relatedTarget && pointerTarget.contains(event.relatedTarget)) return;
      pointerTarget = null; hideTooltip();
    });
    document.addEventListener('focusin', event => {
      const target = event.target.closest('[data-tip],[data-build],[data-cell],[data-resource]');
      if (!target) return;
      const r = target.getBoundingClientRect();
      showTooltip(target, r.left + r.width / 2, r.top + r.height / 2);
    });
    document.addEventListener('focusout', event => {
      if (event.target.closest('[data-tip],[data-build],[data-cell],[data-resource]')) hideTooltip();
    });
    document.addEventListener('click', hideTooltip);

    document.addEventListener('keydown', event => {
      if (window.ArenaApp && window.ArenaApp.isActive()) return;
      if (menuOpen && !focusTrap && event.key === 'Tab') {
        const menuButtons = getFocusable(el['main-menu']);
        if (!menuButtons.length) { event.preventDefault(); return; }
        const first = menuButtons[0];
        const last = menuButtons[menuButtons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        return;
      }
      if (focusTrap && event.key === 'Tab') {
        const focusable = getFocusable(focusTrap.container);
        if (!focusable.length) { event.preventDefault(); return; }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        return;
      }
      if (event.key === 'Escape') {
        if (focusTrap) {
          const id = focusTrap.container.id;
          if (id === 'deadline-modal') closeDeadlineReminder();
          else if (id === 'help-modal' || id === 'records-modal') closeModal(id);
          else if (id === 'order-success') closeOrderSuccess();
          return;
        }
        if (inventoryOpen) { setInventoryOpen(false); return; }
        if (menuOpen) return;
        selectedBuild = null; cleanMode = false; selectedIndex = null; selectedCategory = null; hideTooltip(); render();
        if (!restoreSafeFocus()) document.getElementById('end-turn').focus({ preventScroll: true });
        return;
      }
      const active = document.activeElement;
      const typing = active && ['INPUT', 'TEXTAREA'].includes(active.tagName);
      const interactive = active && active.closest && active.closest('button,input,textarea,select,[tabindex="0"]');
      const detached = active && active !== document.body && !active.isConnected;
      if (event.code === 'Space' && !menuOpen && !hasBlockingOverlay() && !event.repeat) {
        if (!active || ['BODY', 'HTML'].includes(active.tagName) || detached) {
          event.preventDefault();
          restoreSafeFocus();
          return;
        }
        if (!typing && !interactive) {
          event.preventDefault(); endTurn();
        }
      }
    });
  }

  function init() {
    cacheElements();
    try { el['player-id'].value = localStorage.getItem(PLAYER_KEY) || 'P1'; } catch (e) { el['player-id'].value = 'P1'; }
    let savedMotion = null;
    try { savedMotion = localStorage.getItem(MOTION_KEY); } catch (e) { /* optional */ }
    const systemReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setReduceMotion(savedMotion == null ? systemReduced : savedMotion === '1', false);
    bindEvents();
    render();
    AudioFx.init();
    AudioFx.playMusic();
    showMainMenu();
    window.MiniFactoryApp = {
      getState: () => state, reset: resetGame, render, deliver, endTurn, project, setReduceMotion, recordsToCsv, loadRecords,
      resourceIcon, powerSummary, pct,
      showMainMenu, hideMainMenu, startGame: () => { if (window.ArenaApp) window.ArenaApp.startFromMenu(); else hideMainMenu(true); }, isMenuOpen: () => menuOpen
    };
  }

  init();
})();
