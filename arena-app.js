(function () {
  'use strict';

  const A = window.MiniFactoryArena;
  const M = window.MiniFactory;
  const AudioFx = window.MiniFactoryAudio || { sfx() {} };
  const $ = id => document.getElementById(id);
  const TILE_W = 104;
  const TILE_H = 52;
  const BUILD_W = 122;
  const RECORD_KEY = 'microWorkshop.arenaRecords.v1';
  const LEGACY_KEY = 'miniFactory.playtestRecords.v1';

  let active = false;
  let state = null;
  let selected = null;
  let viewingPlayer = 0;
  let selectedCategory = null;
  let selectedBuild = null;
  let cleanMode = false;
  let showAllLand = false;
  let zoom = 1;
  let camera = null;
  let mapView = null;
  let drag = null;
  let moved = false;
  let toastTimer = null;
  let modalState = null;
  let auctionTimer = null;

  function me() { return A.getPlayer(state, 0); }
  function viewed() { return A.getPlayer(state, viewingPlayer); }
  function ownView() { return viewingPlayer === 0; }
  function canEdit() { return active && state.phase === 'planning' && ownView() && me().alive; }
  function project(cell) { return { x: TILE_W / 2 * (cell.q - cell.r), y: TILE_H / 2 * (cell.q + cell.r) }; }
  function points(p, pad) {
    const w = TILE_W / 2 - (pad || 1), h = TILE_H / 2 - (pad || 1) * .5;
    return [p.x + ',' + (p.y - h), p.x + w + ',' + p.y, p.x + ',' + (p.y + h), p.x - w + ',' + p.y].join(' ');
  }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
  function toast(message, error) {
    const el = $('arena-map-toast');
    el.textContent = message || '';
    el.classList.remove('hidden');
    el.classList.toggle('error', Boolean(error));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
    const legacyToast = $('toast');
    if (legacyToast) legacyToast.className = 'toast';
  }

  function startFromMenu() {
    const resuming = active && state;
    if (window.MiniFactoryApp && window.MiniFactoryApp.hideMainMenu) window.MiniFactoryApp.hideMainMenu(false);
    if (resuming) {
      $('main-menu').classList.add('hidden');
      $('main-menu').inert = true;
      document.querySelector('.app-shell').inert = false;
      render();
      $('end-turn').focus({ preventScroll: true });
      return;
    }
    active = true;
    state = A.createGame({ seed: (Date.now() % 1000000) + Math.floor(Math.random() * 999) });
    selected = null;
    viewingPlayer = 0;
    selectedCategory = null;
    selectedBuild = null;
    cleanMode = false;
    showAllLand = true;
    zoom = 1;
    camera = { x: 0, y: 0 };
    drag = null;
    document.getElementById('main-menu').classList.add('hidden');
    document.getElementById('main-menu').inert = true;
    const shell = document.querySelector('.app-shell');
    shell.classList.remove('hidden');
    shell.inert = false;
    document.body.classList.add('arena-mode');
    document.body.classList.remove('palette-open');
    document.querySelectorAll('.arena-only').forEach(el => el.classList.remove('hidden'));
    document.querySelectorAll('.arena-help-only').forEach(el => el.classList.remove('hidden'));
    $('arena-rank-modal').classList.add('hidden');
    $('arena-readonly-banner').classList.add('hidden');
    $('arena-modal-backdrop').classList.add('hidden');
    $('arena-auction-modal').classList.add('hidden');
    $('arena-result-modal').classList.add('hidden');
    $('arena-help-modal').classList.add('hidden');
    $('arena-records-modal').classList.add('hidden');
    $('order-success').classList.add('hidden');
    $('deadline-modal').classList.add('hidden');
    $('result-modal').classList.add('hidden');
    $('inventory-panel').classList.add('hidden');
    $('inspector').classList.add('hidden');
    closeModal(false);
    render();
    $('end-turn').focus({ preventScroll: true });
    AudioFx.sfx('start');
  }

  function returnToMenu() {
    active = false;
    state = null;
    clearTimeout(auctionTimer);
    document.body.classList.remove('arena-mode', 'palette-open');
    document.querySelectorAll('.arena-only').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.arena-help-only').forEach(el => el.classList.add('hidden'));
    $('arena-rank-modal').classList.add('hidden');
    $('arena-readonly-banner').classList.add('hidden');
    $('arena-modal-backdrop').classList.add('hidden');
    $('inspector').classList.add('hidden');
    const shell = document.querySelector('.app-shell');
    shell.classList.add('hidden');
    shell.inert = true;
    if (window.MiniFactoryApp && window.MiniFactoryApp.showMainMenu) window.MiniFactoryApp.showMainMenu();
    const menu = $('main-menu');
    menu.classList.remove('hidden');
    menu.inert = false;
    $('menu-start-label').textContent = '开始游戏';
    $('menu-start').querySelector('small').textContent = '进入八人竞技';
    $('menu-start').focus({ preventScroll: true });
  }

  function restart() {
    closeModal(false);
    startFromMenu();
  }

  function focusPlayer(id, all) {
    viewingPlayer = id;
    selected = null;
    selectedBuild = null;
    selectedCategory = null;
    cleanMode = false;
    camera = null;
    showAllLand = Boolean(all);
    zoom = all ? 1 : 1.35;
    if (!all && id != null) {
      const p = A.getPlayer(state, id);
      const seed = state.map.cells[state.map.seeds[p.seat]];
      camera = { x: project(seed).x, y: project(seed).y };
    }
    closeModal(false);
    render();
  }

  function render() {
    if (!active || !state) return;
    renderTop();
    renderOrder();
    renderPalette();
    renderInspector();
    renderBoard();
    renderRanks();
    updateModals();
  }

  function renderTop() {
    const p = me();
    const usage = A.powerUsage(p), limit = A.powerLimit(p), pollution = A.pollutionCount(p);
    $('gold-value').textContent = Math.floor(p.gold);
    $('power-value').textContent = usage + '/' + limit;
    $('pollution-value').textContent = pollution + '/20';
    $('power-hud').classList.toggle('warn', usage >= limit);
    $('pollution-hud').classList.toggle('danger', pollution >= 15);
    $('heat-value').textContent = '过热 ' + p.heat;
    $('heat-value').classList.toggle('active', p.heat > 0);
    $('overload-button').setAttribute('aria-pressed', String(p.overloadArmed));
    $('overload-button').classList.toggle('active', p.overloadArmed);
    $('map-turn').textContent = '第 ' + state.turn + ' 回合 · ' + A.alivePlayers(state).length + ' 人存活';
    const next = A.nextEliminationTurn(state);
    $('map-title').textContent = '共享大陆 · 下次淘汰 ' + Math.max(0, next - state.turn) + ' 回合后';
    $('end-turn').disabled = state.phase !== 'planning';
    $('end-turn').querySelector('strong').textContent = p.alive ? '结束回合' : '继续观战';
    $('record-count').textContent = ArenaRecords.load().length;
    const readonly = !ownView();
    $('arena-readonly-banner').classList.toggle('hidden', !readonly);
    if (readonly) $('arena-readonly-text').textContent = '正在查看 ' + viewed().name + ' 的领地 · 只读';
  }

  function renderOrder() {
    const p = me();
    const order = p.order;
    $('order-label').textContent = order ? '竞技第 ' + order.number + ' 单' : '本局已结束';
    $('order-timer').textContent = '无期限 · 每回合限交一单';
    $('order-timer').classList.remove('urgent');
    if (!order) {
      $('order-needs').innerHTML = '<span class="sandbox-order">等待本局结算</span>';
      $('order-reward').textContent = '—';
      $('deliver-order').disabled = true;
      return;
    }
    const shortage = new Set(A.orderShortage(p, order).map(s => s.resource));
    $('order-needs').innerHTML = Object.keys(order.need).map(key => {
      const enough = !shortage.has(key);
      return '<span class="order-need ' + (enough ? 'enough' : '') + '">' +
        window.MiniFactoryApp.resourceIcon(key, 'tiny') + '<span class="order-resource-name">' + M.RESOURCES[key].short + '</span>' +
        '<b>' + Math.floor(p.resources[key]) + '</b><small>/ ' + order.need[key] + '</small></span>';
    }).join('');
    const blocked = p.deliveryBlockedTurn === state.turn;
    const can = canEdit() && A.canDeliver(p) && !blocked && !p.deliveredThisTurn;
    $('deliver-order').disabled = !can;
    $('deliver-order').classList.toggle('ready', can);
    $('deliver-order').textContent = !p.alive ? '已淘汰' : blocked ? '环保停产中' : p.deliveredThisTurn ? '本回合已交付' : A.canDeliver(p) ? '交付订单' : '备货中';
    $('order-reward').textContent = '+' + order.gold + ' 金 · ' + order.baseScore + ' 分';
    $('order-pending').textContent = '本回合已交付，结束后刷新订单';
    $('order-pending').classList.toggle('hidden', !p.deliveredThisTurn);
    const total = M.RESOURCE_KEYS.reduce((sum, key) => sum + Math.floor(p.resources[key]), 0);
    $('inventory-total').textContent = total;
    $('inventory-grid').innerHTML = M.RESOURCE_KEYS.map(key => {
      const value = Math.floor(p.resources[key]);
      return '<div class="inventory-item"><span class="resource-icon">' + window.MiniFactoryApp.resourceIcon(key) + '</span><span><strong>' + M.RESOURCES[key].name + '</strong><small>累计 ' + Math.floor(p.stats.produced[key] || 0) + '</small></span><b>' + value + '</b></div>';
    }).join('');
  }

  function renderPalette() {
    document.querySelectorAll('.category-tab').forEach(button => {
      const activeCategory = button.dataset.category === selectedCategory;
      button.classList.toggle('active', activeCategory);
      button.setAttribute('aria-expanded', String(activeCategory));
    });
    const palette = $('build-palette');
    if (!selectedCategory || selected != null || !ownView()) {
      palette.classList.add('hidden');
      document.body.classList.remove('palette-open');
      return;
    }
    document.body.classList.add('palette-open');
    palette.classList.remove('hidden');
    const types = (M.CATEGORY_TYPES[selectedCategory] || []).slice();
    if (selectedCategory === 'environment') types.push('clean');
    palette.innerHTML = types.map(type => {
      if (type === 'clean') {
        return '<button class="palette-button clean" data-build="clean"><span class="clean-glyph">净</span><strong>金币清污</strong><small>10 × 当前层数</small></button>';
      }
      const d = M.CONFIG.buildings[type];
      const cost = A.ARENA.buildingCosts[type];
      return '<button class="palette-button" data-build="' + type + '" aria-pressed="' + (selectedBuild === type) + '">' +
        '<img src="assets/industrial/' + type + '.svg" alt=""><span><strong>' + d.name + '</strong><small>' + cost + ' 金 · ' + window.MiniFactoryApp.powerSummary(type).replace(/^.*?· /, '') + '</small></span></button>';
    }).join('');
  }

  function actionButton(action, index, label, className, disabled) {
    return '<button class="mini-button ' + (className || '') + '" data-arena-action="' + action + '" data-index="' + index + '"' + (disabled ? ' disabled' : '') + '>' + label + '</button>';
  }

  function renderInspector() {
    const inspector = $('inspector');
    if (selected == null) { inspector.classList.add('hidden'); return; }
    const p = viewed();
    const index = selected;
    const owner = A.ownerId(state, index);
    const cell = owner >= 0 ? A.getPlayer(state, owner).grid[index] : null;
    const sameViewedOwner = owner === viewingPlayer;
    const editable = canEdit() && owner === 0;
    inspector.classList.remove('hidden');
    inspector.classList.toggle('inspector-left', viewingPlayer !== 0);
    inspector.classList.toggle('inspector-right', viewingPlayer === 0);
    let html = '';
    if (!sameViewedOwner && owner >= 0) {
      const ownerP = A.getPlayer(state, owner);
      html = '<span class="inspector-kicker">OTHER WORKSHOP</span><h2>' + esc(ownerP.name) + ' 的地产</h2>' +
        '<span class="status-chip">只读视角 · 第 ' + ownerP.orderNumber + ' 单 · ' + ownerP.score + ' 分</span>' +
        '<p>这里不能建造或操作他人建筑。拖动地图或点击“返回我的厂区”继续经营。</p>' +
        '<div class="inspector-actions">' + actionButton('focus-owner', owner, '定位其辖区', 'primary') + '</div>';
    } else if (owner < 0) {
      const status = ownView() ? A.getPurchaseStatus(state, me(), index) : { ok: false, error: '未购森林' };
      const price = ownView() ? (status.price || A.landPrice(state, me().id, index)) : 0;
      html = '<span class="inspector-kicker">FOREST LAND</span><h2>未开发森林 · ' + index + '</h2>' +
        '<p>' + esc(status.error || ('与你的领地邻接，可购买并清理。地价 ' + price + ' 金。')) + '</p>' +
        (editable ? '<div class="inspector-actions">' + actionButton('buy-land', index, status.ok ? '购买并清理 · ' + price + ' 金' : '暂不可购买', 'primary', !status.ok) + '</div>' : '');
    } else if (!cell) {
      const quick = selectedCategory ? M.CATEGORY_TYPES[selectedCategory] || [] : [];
      html = '<span class="inspector-kicker">CLEARED PLOT</span><h2>' + esc(p.name) + ' · 空地 ' + index + '</h2>' +
        '<p>' + (editable ? (quick.length ? '选择建筑开工；开工时扣款并占用施工电力。' : '从底部选择建筑分类，再点这里快速建造。') : '该玩家的空置土地。') + '</p>';
      if (editable && quick.length) {
        html += '<div class="quick-build-grid">' + quick.map(type => {
          const d = M.CONFIG.buildings[type];
          return '<button class="quick-build" data-arena-quick="' + type + '"><img src="assets/industrial/' + type + '.svg" alt=""><strong>' + d.name + '</strong><small>' + A.ARENA.buildingCosts[type] + ' 金 · ' + d.buildTurns + ' 回合</small></button>';
        }).join('') + '</div>';
      }
    } else {
      const d = M.CONFIG.buildings[cell.type];
      let status = cell.ready ? (cell.enabled ? '运行中' : '待机') : (cell.paused ? '暂停 · 剩余 ' + cell.turnsLeft + ' 回合' : '施工中 · 剩余 ' + cell.turnsLeft + ' 回合');
      if (cell.ready && M.PRODUCTION_TYPES.includes(cell.type)) status += ' · 效率 ' + window.MiniFactoryApp.pct(A.efficiency(state, p, index));
      if (cell.ready && M.POLLUTING_TYPES.includes(cell.type)) status += ' · 污染 ' + cell.pollution + ' 层';
      html = '<span class="inspector-kicker">' + esc(p.name) + '</span><h2>' + d.name + '</h2><span class="status-chip">' + status + '</span>';
      if (d.input) html += '<div class="recipe-line"><span>投料</span>' + Object.keys(d.input).map(k => '<b>' + d.input[k] + ' ' + M.RESOURCES[k].short + '</b>').join('<i>＋</i>') + '<span>产出</span><b>' + d.output + ' ' + M.RESOURCES[d.outputResource].short + '</b></div>';
      if (cell.ready && M.PRODUCTION_TYPES.includes(cell.type)) {
        const info = A.clusterInfo(state, p, index);
        html += '<div class="cluster-panel"><div class="cluster-heading"><strong>集群效率</strong><b>' + window.MiniFactoryApp.pct(A.efficiency(state, p, index)) + '</b></div>' +
          '<div class="cluster-row active"><span>同类工厂</span><small>' + info.sameCount + ' / 3</small><b>+' + Math.round(info.sameBonus * 100) + '%</b></div>' +
          '<div class="cluster-row active"><span>直接供需</span><small>' + info.supplyCount + ' / 2</small><b>+' + Math.round(info.supplyBonus * 100) + '%</b></div>' +
          '<div class="cluster-row ' + (info.complete ? 'active' : '') + '"><span>完整配套</span><small>' + (info.complete ? '已达成' : '未达成') + '</small><b>' + (info.complete ? '+25%' : '—') + '</b></div></div>';
      }
      if (editable) {
        html += '<div class="inspector-actions">';
        if (!cell.ready) {
          html += actionButton('pause', index, cell.paused ? '恢复施工' : '暂停施工') +
            actionButton('instant', index, '立即完工 · ' + M.CONFIG.instantCostPerRemainingTurn * cell.turnsLeft + ' 金', 'primary') +
            actionButton('cancel', index, '取消工程（退 70%）');
        } else {
          if (M.PRODUCTION_TYPES.includes(cell.type)) html += actionButton('toggle', index, cell.enabled ? '关闭 / 待机' : '开启厂房');
          if (cell.pollution > 0) html += actionButton('clean', index, '清污 1 层 · ' + cell.pollution * M.CONFIG.cleanCostPerLayer + ' 金', 'primary');
          html += actionButton('remove', index, '拆除建筑（不退款）');
        }
        html += '</div>';
      }
    }
    $('inspector-content').innerHTML = html;
  }

  function renderBoard() {
    const svg = $('board');
    const projected = state.map.cells.map(cell => ({ cell, index: cell.index, p: project(cell) }));
    projected.sort((a, b) => (a.cell.q + a.cell.r) - (b.cell.q + b.cell.r) || a.cell.q - b.cell.q);
    const width = Math.max(600, svg.clientWidth || 1000);
    const height = Math.max(360, svg.clientHeight || 560);
    const allXs = projected.map(i => i.p.x), allYs = projected.map(i => i.p.y);
    const allW = Math.max(...allXs) - Math.min(...allXs) + 190;
    const allH = Math.max(...allYs) - Math.min(...allYs) + 180;
    if (!camera) {
      if (showAllLand) camera = { x: 0, y: 0 };
      else {
        const seed = state.map.cells[state.map.seeds[viewingPlayer]];
        camera = { x: project(seed).x, y: project(seed).y };
      }
    }
    const aspect = width / height;
    const baseW = showAllLand ? Math.max(allW, allH * aspect) : 690;
    const baseH = showAllLand ? Math.max(allH, allW / aspect) : 500;
    const vw = baseW * zoom, vh = baseH * zoom;
    mapView = { cx: camera.x, cy: camera.y, vw, vh, width, height };
    svg.setAttribute('viewBox', (camera.x - vw / 2) + ' ' + (camera.y - vh / 2) + ' ' + vw + ' ' + vh);
    svg.classList.toggle('arena-dragging', Boolean(drag));
    svg.classList.toggle('build-mode', Boolean(selectedBuild));
    let html = '';
    // 先画各辖区的近圆形底色，拼接成完整大陆。
    projected.forEach(({ cell, p }) => {
      const dp = state.players[cell.district];
      html += '<polygon class="arena-district-base" points="' + points(p, 2) + '" fill="' + dp.color + '"/>';
    });
    projected.forEach(({ cell, index, p }) => {
      const owner = A.ownerId(state, index);
      const op = owner >= 0 ? A.getPlayer(state, owner) : null;
      const cellObj = op ? op.grid[index] : null;
      const isSel = selected === index;
      const classes = ['hex-cell', 'arena-hex'];
      if (owner >= 0) classes.push('owned', 'arena-owned-' + owner);
      else classes.push('wilderness');
      if (owner > 0 && owner !== 0) classes.push('foreign');
      if (isSel) classes.push('selected');
      if (selectedBuild && owner === 0 && !cellObj) classes.push('build-valid');
      if (cleanMode && owner === 0 && cellObj && cellObj.ready && cellObj.pollution > 0) classes.push('clean-valid');
      const forestVariant = (cell.q * 7 + cell.r * 11 + cell.ring) % 2 === 0 ? 'forest-a' : 'forest-b';
      html += '<g class="' + classes.join(' ') + '" data-cell="' + index + '" role="button" tabindex="0" aria-label="地块 ' + index + (op ? '，' + esc(op.name) : '，未开发') + '">';
      html += '<polygon class="hex-hit" points="' + points(p, 1) + '"/>';
      html += '<polygon class="arena-cell-tint" points="' + points(p, 2) + '" fill="' + (op ? op.color : state.players[cell.district].color) + '"/>';
      if (owner < 0) {
        html += '<image class="terrain-art forest-art" href="assets/industrial/' + forestVariant + '.svg" x="' + (p.x - 83) + '" y="' + (p.y - 67) + '" width="166" height="117" preserveAspectRatio="xMidYMid meet"/>';
      } else if (!cellObj) {
        html += '<image class="terrain-art cleared-art" href="assets/industrial/cleared.svg" x="' + (p.x - 83) + '" y="' + (p.y - 67) + '" width="166" height="117" preserveAspectRatio="xMidYMid meet"/>';
      }
      if (cellObj) {
        const d = M.CONFIG.buildings[cellObj.type];
        if (cellObj.ready && cellObj.enabled && M.PRODUCTION_TYPES.includes(cellObj.type) && d.input) {
          const enough = Object.keys(d.input).every(r => op.resources[r] >= d.input[r]);
          if (!enough) classes.push('missing-inputs');
        }
        html += '<ellipse class="building-shadow" cx="' + p.x + '" cy="' + (p.y + 20) + '" rx="38" ry="12"/>';
        html += '<image class="building-art" href="assets/industrial/' + cellObj.type + '.svg" x="' + (p.x - BUILD_W / 2) + '" y="' + (p.y - 104) + '" width="' + BUILD_W + '" height="' + BUILD_W + '" preserveAspectRatio="xMidYMid meet"/>';
        if (!cellObj.ready) {
          html += '<g class="construction-badge" pointer-events="none"><rect x="' + (p.x - 27) + '" y="' + (p.y + 25) + '" width="54" height="21" rx="10"/><text x="' + p.x + '" y="' + (p.y + 39) + '" text-anchor="middle">' + (cellObj.paused ? '暂停' : cellObj.turnsLeft + ' 回合') + '</text></g>';
        } else if (cellObj.pollution > 0) {
          html += '<g class="pollution-badge" pointer-events="none"><circle cx="' + (p.x + 42) + '" cy="' + (p.y - 54) + '" r="12"/><text x="' + (p.x + 42) + '" y="' + (p.y - 49) + '" text-anchor="middle">' + cellObj.pollution + '</text></g>';
        }
      }
      if (owner >= 0) html += '<circle class="arena-owner-dot" cx="' + (p.x - 42) + '" cy="' + (p.y - 18) + '" r="5" fill="' + op.color + '"/>';
      html += '</g>';
    });
    // 原始辖区边界与领地名称。
    const drawn = new Set();
    projected.forEach(({ cell, index, p }) => {
      A.neighbors(state, index).forEach(n => {
        const other = state.map.cells[n];
        if (other.district === cell.district) return;
        const key = index < n ? index + '-' + n : n + '-' + index;
        if (drawn.has(key)) return;
        drawn.add(key);
        const p2 = project(other);
        const mx = (p.x + p2.x) / 2, my = (p.y + p2.y) / 2;
        const dx = p2.x - p.x, dy = p2.y - p.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
        const nx = -dy / len, ny = dx / len, half = 24;
        html += '<line class="arena-district-border" x1="' + (mx - nx * half) + '" y1="' + (my - ny * half) + '" x2="' + (mx + nx * half) + '" y2="' + (my + ny * half) + '"/>';
      });
    });
    state.players.forEach(p => {
      if (!p.alive && p.owned.every(v => v !== p.id)) return;
      const seed = state.map.cells[state.map.seeds[p.seat]];
      const pos = project(seed);
      html += '<g class="arena-seat-label" transform="translate(' + pos.x + ',' + (pos.y + 66) + ')" pointer-events="none"><rect x="-52" y="-12" width="104" height="24" rx="12" fill="' + p.color + '"/><text x="0" y="4" text-anchor="middle">' + esc(p.name) + (p.alive ? '' : ' · 淘汰') + '</text></g>';
    });
    svg.innerHTML = html;
    $('map-status').textContent = ownView()
      ? '共享大陆 · 按住左键拖动、滚轮缩放；点击其他玩家建筑可只读查看'
      : '只读查看 ' + viewed().name + ' · 点击“返回我的厂区”恢复建造';
    $('zoom-reset').textContent = showAllLand ? '辖区' : '全图';
  }

  function selectCell(index) {
    if (moved) { moved = false; return; }
    const owner = A.ownerId(state, index);
    if (owner > 0 && owner !== 0) {
      viewingPlayer = owner;
      selected = index;
      selectedBuild = null;
      selectedCategory = null;
      cleanMode = false;
      render();
      return;
    }
    if (owner < 0 && !ownView()) viewingPlayer = 0;
    if (!canEdit() && owner === 0) { selected = index; render(); return; }
    if (!canEdit()) return;
    if (cleanMode && owner === 0) {
      const result = A.cleanPollution(state, 0, index);
      toastResult(result, '污染降低 1 层');
      if (result.ok) { AudioFx.sfx('clean'); selected = index; }
      render();
      return;
    }
    if (selectedBuild && owner === 0) {
      const result = A.placeBuilding(state, 0, index, selectedBuild);
      if (result.ok) {
        AudioFx.sfx('place');
        toast(M.CONFIG.buildings[selectedBuild].name + '已开工 · ' + result.turnsLeft + ' 回合');
        selected = index;
        selectedBuild = null;
        render();
        return;
      }
      toastResult(result);
      return;
    }
    selected = index;
    if (state.players[0].grid[index]) { selectedCategory = null; selectedBuild = null; }
    AudioFx.sfx('click');
    render();
  }

  function toastResult(result, success) {
    if (!result || !result.ok) { toast(result && result.error ? result.error : '操作失败', true); AudioFx.sfx('error'); return false; }
    if (success) toast(success);
    return true;
  }

  function performAction(action, index) {
    if (action === 'focus-owner') { focusPlayer(A.ownerId(state, index), false); return; }
    if (!canEdit() || index == null) return;
    let result;
    if (action === 'buy-land') result = A.purchaseLand(state, 0, index);
    else if (action === 'pause') { const cell = me().grid[index]; result = A.setPaused(state, 0, index, !(cell && cell.paused)); }
    else if (action === 'instant') result = A.instantComplete(state, 0, index);
    else if (action === 'cancel') result = A.cancelConstruction(state, 0, index);
    else if (action === 'toggle') result = A.toggleBuilding(state, 0, index);
    else if (action === 'clean') result = A.cleanPollution(state, 0, index);
    else if (action === 'remove') result = A.removeBuilding(state, 0, index);
    if (toastResult(result, action === 'buy-land' ? '土地已购入' : '操作完成')) AudioFx.sfx(action === 'buy-land' ? 'buy' : 'click');
    render();
  }

  function deliver() {
    if (!canEdit()) return;
    const result = A.deliverOrder(state, 0);
    if (!toastResult(result)) return;
    AudioFx.sfx('deliver');
    toast('第 ' + (state.players[0].orderNumber - 1) + ' 单交付：+' + result.score + ' 分，+' + result.gold + ' 金');
    selected = null;
    render();
  }

  function endTurn() {
    if (!active || state.phase !== 'planning' || modalState) return;
    viewingPlayer = 0;
    selected = null;
    selectedBuild = null;
    selectedCategory = null;
    cleanMode = false;
    const result = A.endPlayerTurn(state);
    if (!toastResult(result)) { render(); return; }
    AudioFx.sfx('turn');
    camera = null;
    render();
    if (state.result) { showResult(); return; }
    if (state.phase === 'auction' && state.auction) showAuction();
  }

  function renderRanks() {
    if (!state) return;
    const alive = A.rankPlayers(state, true);
    const dead = state.players.filter(p => !p.alive).sort((a, b) => (a.finalRank || 99) - (b.finalRank || 99));
    const list = alive.concat(dead);
    const ranks = A.ranks(state);
    $('arena-ranks').innerHTML = list.map(p => {
      const rank = p.alive ? ranks[p.id] : p.finalRank;
      return '<button class="arena-rank-row ' + (p.id === 0 ? 'player ' : '') + (!p.alive ? 'eliminated' : '') + '" data-player="' + p.id + '" type="button">' +
        '<span class="arena-rank-num">' + rank + '</span><span class="arena-rank-swatch" style="background:' + p.color + '"></span>' +
        '<span class="arena-rank-name"><strong>' + esc(p.name) + (p.id === 0 ? '（你）' : '') + '</strong><small>第 ' + p.orderNumber + ' 单 · ' + p.ordersCompleted + ' 单完成 · ' + Math.floor(p.gold) + ' 金</small></span>' +
        '<span class="arena-rank-score"><b>' + p.score + '</b><small>分</small></span></button>';
    }).join('');
    $('arena-rank-round').textContent = '第 ' + state.turn + ' 回合 · ' + alive.length + ' 人存活';
    const next = A.nextEliminationTurn(state);
    $('arena-rank-elim').textContent = state.phase === 'auction' ? '地产竞价中' : '第 ' + next + ' 回合淘汰末位';
  }

  function openRanks() {
    renderRanks();
    modalState = 'ranks';
    $('arena-rank-modal').classList.remove('hidden');
    $('arena-rank-close').focus();
  }

  function closeModal(restoreFocus) {
    if (modalState === 'ranks') $('arena-rank-modal').classList.add('hidden');
    modalState = null;
    if (restoreFocus !== false && active && !$('main-menu').classList.contains('hidden')) return;
    if (restoreFocus !== false && active) $('end-turn').focus({ preventScroll: true });
  }

  function updateModals() {
    if (state.phase === 'auction' && state.auction && modalState !== 'auction') showAuction();
    if (state.auction && !state.auction.resolved && !state.auction.awaitingPlayer && modalState === 'auction') scheduleAuctionStep();
  }

  function showAuction() {
    modalState = 'auction';
    $('arena-modal-backdrop').classList.remove('hidden');
    $('arena-auction-modal').classList.remove('hidden');
    $('arena-result-modal').classList.add('hidden');
    $('arena-help-modal').classList.add('hidden');
    renderAuction();
    const a = state.auction;
    if (a && a.awaitingPlayer) $('arena-bid').focus();
    else if (a && a.resolved) $('arena-auction-continue').focus();
    else scheduleAuctionStep();
  }

  function scheduleAuctionStep() {
    clearTimeout(auctionTimer);
    auctionTimer = setTimeout(() => {
      if (!active || !state || !state.auction || state.auction.resolved || state.auction.awaitingPlayer) return;
      A.advanceAuction(state, { maxSteps: 1 });
      renderAuction();
      renderRanks();
      if (state.result) { showResult(); return; }
      if (state.auction.resolved) { $('arena-auction-continue').focus(); return; }
      scheduleAuctionStep();
    }, 360);
  }

  function renderAuction() {
    const a = state.auction;
    if (!a) return;
    const seller = A.getPlayer(state, a.eliminatedId);
    $('arena-auction-title').textContent = seller.name + ' 的地产';
    $('arena-auction-desc').textContent = a.cells.length + ' 块已购土地及建筑打包出售；底价 ' + a.reserve + ' 金，每次加价 ' + a.increment + ' 金。';
    $('arena-auction-price').textContent = a.price;
    const leader = a.leaderId == null ? '等待首位出价' : '当前领先：' + A.getPlayer(state, a.leaderId).name;
    $('arena-auction-leader').textContent = leader + (a.awaitingPlayer ? ' · 轮到你决定' : '');
    $('arena-auction-log').innerHTML = (a.history || []).slice(-8).reverse().map(h => '<div>' + esc(A.getPlayer(state, h.bidderId).name) + ' 出价 ' + h.price + ' 金</div>').join('') || '<div>尚无出价</div>';
    const nextPrice = a.leaderId == null ? a.reserve : a.price + a.increment;
    $('arena-bid').classList.toggle('hidden', Boolean(a.resolved));
    $('arena-pass').classList.toggle('hidden', Boolean(a.resolved));
    $('arena-auction-continue').classList.toggle('hidden', !a.resolved);
    $('arena-bid').disabled = me().gold < nextPrice;
    $('arena-bid').textContent = '加价至 ' + nextPrice + ' 金';
    $('arena-pass').disabled = !a.awaitingPlayer;
    if (a.resolved && a.result) {
      $('arena-auction-leader').textContent = a.result.type === 'sold'
        ? A.getPlayer(state, a.result.buyerId).name + ' 以 ' + a.result.price + ' 金成交'
        : '无人出价，地产由系统回收';
    }
  }

  function auctionDecision(bid) {
    const result = A.playerAuctionDecision(state, bid);
    if (!result.ok) { toast(result.error, true); return; }
    renderAuction();
    renderRanks();
    renderTop();
    if (state.result) { showResult(); return; }
    if (state.auction.resolved) $('arena-auction-continue').focus();
  }

  function continueAuction() {
    const result = A.continueAfterAuction(state);
    if (!result.ok) { toast(result.error, true); return; }
    if (result.finished || state.phase === 'finished') { showResult(); return; }
    closeModal(false);
    $('arena-modal-backdrop').classList.add('hidden');
    $('arena-auction-modal').classList.add('hidden');
    camera = null;
    render();
    $('end-turn').focus({ preventScroll: true });
  }

  function showResult() {
    modalState = 'result';
    $('arena-modal-backdrop').classList.remove('hidden');
    $('arena-auction-modal').classList.add('hidden');
    $('arena-result-modal').classList.remove('hidden');
    const r = state.result || { rank: me().finalRank || 1 };
    const champion = r.reason === 'champion' && r.rank === 1;
    $('arena-result-kicker').textContent = champion ? '夺冠' : '本局结束';
    $('arena-result-title').textContent = champion ? '你是第一工坊主！' : '第 ' + r.rank + ' 名';
    $('arena-result-desc').textContent = champion
      ? '其他七位工坊主均已被淘汰，你成为唯一存活者。'
      : state.winnerId != null
        ? '你获得第 ' + r.rank + ' 名，本局冠军已经产生。'
        : '你在第 ' + r.turn + ' 回合被淘汰；关闭结算后可继续观战，直到最后一位工坊主夺冠。';
    const stats = [['累计分', r.score], ['完成订单', r.orders], ['存活回合', r.turn], ['最终名次', r.rank]];
    $('arena-result-stats').innerHTML = stats.map(([label, value]) => '<div class="arena-result-stat"><span>' + label + '</span><b>' + value + '</b></div>').join('');
    saveRecord(r, champion);
    $('record-count').textContent = ArenaRecords.load().length;
    $('arena-result-restart').focus();
  }

  function saveRecord(r, champion) {
    if (state.recordSaved) return;
    state.recordSaved = true;
    try {
      const p = me();
      const record = {
        id: 'arena-' + Date.now(), mode: 'arena', player: '玩家',
        timestamp: new Date().toISOString(), date: new Date().toISOString(),
        rank: r.rank, champion: Boolean(champion), victory: Boolean(champion),
        score: r.score, completedOrders: r.orders, turns: r.turn,
        acquisitions: p.stats.acquisitionsWon, gold: Math.floor(p.gold), seed: state.seed,
        failureReason: champion ? 'none' : 'eliminated'
      };
      const records = JSON.parse(localStorage.getItem(RECORD_KEY) || '[]');
      records.unshift(record);
      localStorage.setItem(RECORD_KEY, JSON.stringify(records.slice(0, 60)));
      const all = JSON.parse(localStorage.getItem(LEGACY_KEY) || '[]');
      all.push(record);
      localStorage.setItem(LEGACY_KEY, JSON.stringify(all));
    } catch (e) { /* 本地记录失败不影响游戏 */ }
  }

  const ArenaRecords = {
    loadAll() {
      try {
        const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || '[]');
        const direct = JSON.parse(localStorage.getItem(RECORD_KEY) || '[]');
        const all = Array.isArray(legacy) ? legacy.slice() : [];
        const known = new Set(all.map(r => r.id).filter(Boolean));
        if (Array.isArray(direct)) direct.forEach(r => { if (!r.id || !known.has(r.id)) all.push(r); });
        return all;
      } catch (e) { return []; }
    },
    load() { return this.loadAll().filter(r => r.mode === 'arena'); }
  };

  // 供原 app.js 的记录弹窗复用，竞技激活时展示合并记录。
  function exportRecordsCsv() {
    const records = ArenaRecords.loadAll();
    return window.MiniFactoryApp.recordsToCsv(records);
  }

  function zoomBy(factor) {
    zoom = Math.max(.55, Math.min(2.4, zoom * factor));
    renderBoard();
  }

  function bind() {
    $('arena-open-ranks').addEventListener('click', openRanks);
    $('arena-rank-close').addEventListener('click', () => closeModal());
    $('arena-rank-modal').addEventListener('click', event => { if (event.target === $('arena-rank-modal')) closeModal(); });
    $('arena-ranks').addEventListener('click', event => {
      const row = event.target.closest('[data-player]');
      if (row) focusPlayer(Number(row.dataset.player), false);
    });
    $('arena-return-self').addEventListener('click', () => focusPlayer(0, false));
    $('arena-bid').addEventListener('click', () => auctionDecision(true));
    $('arena-pass').addEventListener('click', () => auctionDecision(false));
    $('arena-auction-continue').addEventListener('click', continueAuction);
    $('arena-result-restart').addEventListener('click', restart);
    $('arena-result-menu').addEventListener('click', returnToMenu);
    $('menu-campaign').addEventListener('click', () => {
      if (active) returnToMenu();
      if (window.MiniFactoryApp) window.MiniFactoryApp.hideMainMenu(true);
    });
    $('arena-result-modal').addEventListener('click', event => {
      if (event.target !== $('arena-result-modal') || state.winnerId != null) return;
      $('arena-result-modal').classList.add('hidden');
      $('arena-modal-backdrop').classList.add('hidden');
      modalState = null;
      $('end-turn').focus({ preventScroll: true });
    });

    // 拦截原 app.js 的同名操作，避免同时修改旧战役 state。
    $('deliver-order').addEventListener('click', event => { if (active) { event.stopImmediatePropagation(); deliver(); } }, true);
    $('end-turn').addEventListener('click', event => { if (active) { event.stopImmediatePropagation(); endTurn(); } }, true);
    $('overload-button').addEventListener('click', event => {
      if (!active) return;
      event.stopImmediatePropagation();
      if (!canEdit()) return;
      const result = A.setOverload(state, 0, !me().overloadArmed);
      if (toastResult(result)) renderTop();
    }, true);
    $('zoom-in').addEventListener('click', event => { if (active) { event.stopImmediatePropagation(); zoomBy(.85); } }, true);
    $('zoom-out').addEventListener('click', event => { if (active) { event.stopImmediatePropagation(); zoomBy(1.18); } }, true);
    $('zoom-reset').addEventListener('click', event => {
      if (!active) return;
      event.stopImmediatePropagation();
      showAllLand = !showAllLand;
      camera = { x: 0, y: 0 };
      zoom = 1;
      renderBoard();
    }, true);
    document.querySelectorAll('.category-tab').forEach(button => button.addEventListener('click', event => {
      if (!active) return;
      event.stopImmediatePropagation();
      if (!ownView()) focusPlayer(0, false);
      const category = button.dataset.category;
      selectedCategory = selectedCategory === category ? null : category;
      selectedBuild = null;
      cleanMode = false;
      selected = null;
      render();
    }, true));
    $('build-palette').addEventListener('click', event => {
      if (!active) return;
      event.stopImmediatePropagation();
      const button = event.target.closest('[data-build]');
      if (!button || !canEdit()) return;
      const type = button.dataset.build;
      if (type === 'clean') { cleanMode = !cleanMode; selectedBuild = null; }
      else { selectedBuild = selectedBuild === type ? null : type; cleanMode = false; }
      selected = null;
      render();
    }, true);
    $('board').addEventListener('click', event => {
      if (!active) return;
      event.stopImmediatePropagation();
      const cell = event.target.closest('[data-cell]');
      if (cell) selectCell(Number(cell.dataset.cell));
    }, true);
    $('board').addEventListener('keydown', event => {
      if (!active) return;
      const cell = event.target.closest('[data-cell]');
      if (cell && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault(); event.stopImmediatePropagation(); selectCell(Number(cell.dataset.cell));
      }
    }, true);
    $('inspector').addEventListener('click', event => {
      if (!active) return;
      const quick = event.target.closest('[data-arena-quick]');
      const action = event.target.closest('[data-arena-action]');
      if (quick && selected != null && canEdit()) {
        const type = quick.dataset.arenaQuick;
        const result = A.placeBuilding(state, 0, selected, type);
        if (toastResult(result)) { selectedBuild = null; selectedCategory = null; render(); }
        return;
      }
      if (action && !action.disabled) performAction(action.dataset.arenaAction, Number(action.dataset.index));
    });
    $('close-inspector').addEventListener('click', event => {
      if (!active) return;
      event.stopImmediatePropagation();
      selected = null;
      render();
    }, true);
    $('open-help').addEventListener('click', () => {
      if (active) document.body.classList.add('arena-help-open');
    });
    document.querySelectorAll('[data-close="help-modal"]').forEach(button => button.addEventListener('click', () => {
      document.body.classList.remove('arena-help-open');
    }));
    $('open-records').addEventListener('click', event => {
      if (!active) return;
      event.stopImmediatePropagation();
      // 沿用原记录弹窗；由 app.js 渲染合并后的竞技记录。
    }, true);
    $('open-menu').addEventListener('click', event => {
      if (!active) return;
      // 允许 app.js 打开主菜单，只屏蔽其旧状态快捷键；返回时保留竞技。
    });
    $('restart-game').addEventListener('click', event => {
      if (!active) return;
      event.stopImmediatePropagation();
      restart();
    }, true);

    const svg = $('board');
    svg.addEventListener('pointerdown', event => {
      if (!active || event.button !== 0) return;
      const p = project(state.map.cells[state.map.seeds[viewingPlayer]]);
      drag = { x: event.clientX, y: event.clientY, camera: camera ? { ...camera } : { x: p.x, y: p.y } };
      moved = false;
      svg.setPointerCapture(event.pointerId);
      svg.classList.add('arena-dragging');
    });
    svg.addEventListener('pointermove', event => {
      if (!active || !drag) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) moved = true;
      if (!mapView) return;
      camera = {
        x: drag.camera.x - dx * mapView.vw / Math.max(1, mapView.width),
        y: drag.camera.y - dy * mapView.vh / Math.max(1, mapView.height)
      };
      renderBoard();
    });
    const endDrag = () => { drag = null; svg.classList.remove('arena-dragging'); setTimeout(() => { moved = false; }, 0); };
    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', endDrag);
    svg.addEventListener('wheel', event => {
      if (!active) return;
      event.preventDefault();
      zoomBy(event.deltaY > 0 ? 1.1 : .9);
    }, { passive: false });
    window.addEventListener('resize', () => { if (active) renderBoard(); });

    document.addEventListener('keydown', event => {
      if (!active || !$('main-menu').classList.contains('hidden')) return;
      if (event.key === 'Escape' && modalState === 'ranks') { event.preventDefault(); closeModal(); return; }
      if (modalState) {
        if (event.key === 'Tab') {
          const modal = modalState === 'auction' ? $('arena-auction-modal') : modalState === 'result' ? $('arena-result-modal') : $('arena-rank-modal');
          const focusable = [...modal.querySelectorAll('button:not(.hidden):not(:disabled)')].filter(el => el.getClientRects().length);
          if (!focusable.length) return;
          const first = focusable[0], last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
        return;
      }
      if (event.code === 'Space' && !event.repeat && !(event.target.closest && event.target.closest('button, [role="button"], input, textarea'))) {
        event.preventDefault();
        endTurn();
      } else if (event.key === 'Escape' && selected != null) {
        selected = null;
        render();
      }
    }, true);
  }

  window.ArenaApp = {
    isActive: () => active,
    startFromMenu,
    returnToMenu,
    getState: () => state,
    getRecords: () => ArenaRecords.load(),
    loadAllRecords: ArenaRecords.loadAll,
    recordsToCsv: exportRecordsCsv,
    focusPlayer,
    render,
    renderBoard
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();
