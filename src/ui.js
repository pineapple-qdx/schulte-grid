/* 界面层无外部请求，既可以由静态服务器提供，也能从本地文件打开。 */
(() => {
  'use strict';
  const { Round, levels, modes, getLevel, validRecord, format } = Schulte;
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const board = $('board');
  const cover = $('cover');
  const modal = $('dialog');
  const content = $('dialog-inner');
  const other = $('other-button');
  const full = $('full');
  const snowButton = $('snow-button');
  const flurry = $('flurry');
  const snowKey = 'schulte.winter.snow';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sessionRecords = [];
  const prefix = 'schulte.round.v1.';
  const icon = (name) => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  const button = (action, label, classes, symbol) =>
    '<button type="button" class="' +
    classes +
    '" data-action="' +
    action +
    '">' +
    (symbol ? icon(symbol) : '') +
    label +
    '</button>';
  let round;
  let frame = 0;
  let messageTimeout = 0;
  let page = '';
  let filter = 0;
  let shown = 0;
  let records = [];
  let autoResume = false;
  let originalFocus = null;
  let persisted = true;
  let canStore = true;
  let pendingLevel = null;
  let previousPage = '';
  let boardIndex = 0;
  let lastTime = '';

  // 各局使用独立键，多标签页同时完成时不会互相覆盖。写入失败则退回当前页面的内存。
  function addRecord() {
    const record = [Date.now(), round.level.id, round.time];
    try {
      const key = prefix + record[0] + '.' + Math.random().toString(36).slice(2);
      localStorage.setItem(key, JSON.stringify(record));
      return true;
    } catch {
      sessionRecords.push(record);
      return false;
    }
  }

  function readRecords() {
    const result = sessionRecords.slice();
    canStore = true;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(prefix)) continue;
        try {
          const record = JSON.parse(localStorage.getItem(key));
          if (validRecord(record)) result.push(record);
        } catch {
          /* 忽略不完整记录。 */
        }
      }
    } catch {
      canStore = false;
    }
    return result.sort((a, b) => b[0] - a[0]);
  }

  function clearRecords() {
    try {
      // 删除时存储项的遍历顺序可能变化，先收集键名，不影响同源的其他内容。
      const keys = Object.keys(localStorage).filter((key) => key.startsWith(prefix));
      for (const key of keys) localStorage.removeItem(key);
    } catch {
      if (canStore) return false;
    }
    sessionRecords.length = 0;
    return true;
  }

  function tell(message) {
    $('announce').textContent = message;
  }

  // 只创建一次。装饰单独排布，不占用洗牌随机数，也不参与计时循环。
  function makeSnow() {
    const flakes = document.createDocumentFragment();
    for (let i = 0; i < 64; i++) {
      const flake = document.createElement('i');
      const start = ((i * 37 + 7) % 64) / 64;
      const duration = 14 + ((31 * i) % 17);
      flake.style.left = ((i * 61.8034 + 2) % 100) + '%';
      flake.style.setProperty('--rest', Math.round(start * 100) + '%');
      flake.style.setProperty('--size', 2 + ((i * 7) % 5) * 1.15 + 'px');
      flake.style.setProperty('--wind', ((i * 13) % 62) - 30 + 'px');
      flake.style.setProperty('--offset', -(start * duration).toFixed(2) + 's');
      flake.style.setProperty('--duration', duration + 's');
      flakes.appendChild(flake);
    }
    flurry.appendChild(flakes);
  }

  function setSnow(visible, save = false) {
    flurry.hidden = !visible;
    snowButton.setAttribute('aria-pressed', String(visible));
    const label = reducedMotion.matches ? '背景雪花' : '背景飘雪';
    snowButton.setAttribute('aria-label', label);
    snowButton.title = (visible ? '关闭' : '开启') + label;
    if (!save) return;
    tell(label + (visible ? '已开启' : '已关闭'));
    try {
      localStorage.setItem(snowKey, visible ? 'on' : 'off');
    } catch {
      // 禁止本地存储时仍可在本页开关雪花。
    }
  }

  function loadSnow() {
    let enabled = true;
    try {
      enabled = localStorage.getItem(snowKey) !== 'off';
    } catch {
      /* 按默认状态显示。 */
    }
    setSnow(enabled);
  }

  /* 近景与操作区之间留出空隙。两幅图都以 360 为基准宽度，
     小屋与雪人的边界约占宽度的 3/4，高度从底部向上约 338 个单位。 */
  function layoutSnowfield() {
    const sky = document.querySelector('.sky');
    const bounds = sky.getBoundingClientRect();
    const controls = document.querySelector('.actions').getBoundingClientRect();
    const boardBox = board.parentElement.getBoundingClientRect();
    const margin = bounds.width < 600 ? 9 : 16;
    const freeLeft = Math.min(controls.left, boardBox.left) - bounds.left;
    const freeRight = bounds.right - Math.max(controls.right, boardBox.right);
    const fromSide = (Math.min(freeLeft, freeRight) - margin) / 0.76;
    const fromFoot = (bounds.bottom - Math.max(controls.bottom + 6, boardBox.bottom + 11) - margin) / 0.94;
    const spare = Math.max(fromSide, fromFoot);
    const width = Math.min(spare, bounds.width * 0.35, bounds.height * 0.34, 422);
    sky.classList.toggle('pine-only', width < 54);
    sky.style.setProperty('--subject', Math.round(Math.max(0, width)) + 'px');
  }

  function updateTip() {
    clearTimeout(messageTimeout);
    const tip = $('tip');
    if (round.state === 'ready') tip.innerHTML = '点击 <b>1</b> 开始计时';
    else if (round.state === 'paused') tip.textContent = '计时已暂停';
    else if (round.state === 'finished') tip.textContent = '本关完成！';
    else tip.textContent = ['点过后淡出', '点过后略微变淡', '点过后保持原样'][round.level.mode];
  }

  function updateTime() {
    const time = format(round.elapsed());
    if (lastTime === time) return;
    if (time.slice(0, -3) !== lastTime.slice(0, -3)) {
      $('minute').textContent = time.slice(0, -3);
      $('digits').classList.toggle('long', time.length > 8);
    }
    $('fraction').textContent = time.slice(-3);
    lastTime = time;
  }

  function tick() {
    updateTime();
    if (round.state === 'running') frame = requestAnimationFrame(tick);
  }

  function control(node, action, symbol, label) {
    if (node.dataset.action === action && node.textContent.trim() === label) return;
    node.dataset.action = action;
    node.querySelector('use').setAttribute('href', '#i-' + symbol);
    node.querySelector('span').textContent = label;
  }

  function updateStatus() {
    cancelAnimationFrame(frame);
    tick();
    updateTip();
    stage.dataset.state = round.state;
    flurry.classList.toggle('still', round.state === 'running');
    cover.hidden = round.state !== 'paused';
    board.setAttribute('aria-hidden', String(!cover.hidden));
    if (round.state === 'ready') control(other, 'shuffle', 'shuffle', '换一盘');
    if (round.state === 'running') control(other, 'pause', 'pause', '暂停');
    if (round.state === 'paused') control(other, 'restart', 'again', '重新开始');
    if (round.state === 'finished') control(other, 'again', 'again', '再来一次');
  }

  function updateProgress() {
    $('hits').textContent = round.hits;
    $('next').textContent = round.next === null ? '✓' : round.next;
    $('track').setAttribute('aria-valuenow', round.hits);
    $('bar').style.width = (round.hits * 100) / round.level.count + '%';
  }

  function startLevel(id, focus = false) {
    const previous = round ? round.values : [];
    round = new Round(id, previous);
    const { size, count, mode, detail } = round.level;
    boardIndex = 0;
    $('level').textContent = id;
    $('size').textContent = size + ' × ' + size;
    $('last').textContent = count;
    $('total').textContent = count;
    $('track').setAttribute('aria-valuemax', count);
    board.parentElement.dataset.size = size;
    board.dataset.mode = mode;
    board.setAttribute('aria-label', size + ' 乘 ' + size + ' 数字方格');
    board.style.setProperty('--n', size);
    const grid = document.createDocumentFragment();
    round.values.forEach((n, index) => {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'tile';
      tile.dataset.number = String(n);
      tile.tabIndex = index === 0 ? 0 : -1;
      const span = document.createElement('span');
      span.textContent = n;
      tile.appendChild(span);
      grid.appendChild(tile);
    });
    board.classList.remove('dealt');
    board.replaceChildren(grid);
    updateStatus();
    updateProgress();
    tell('第 ' + id + ' 关。' + detail + '。请依次点击 1 到 ' + count + '。');
    if (previous.length) {
      void board.offsetWidth;
      board.classList.add('dealt');
    }
    if (focus) board.firstElementChild.focus({ preventScroll: true });
  }

  function activateCell(index, focus = true) {
    board.children[boardIndex].tabIndex = -1;
    boardIndex = index;
    const tile = board.children[index];
    tile.tabIndex = 0;
    if (focus) tile.focus({ preventScroll: true });
  }

  function pulse(tile, effect) {
    clearTimeout(tile.pulseTimeout);
    tile.classList.remove('hit', 'miss');
    void tile.offsetWidth;
    tile.classList.add(effect);
    tile.pulseTimeout = setTimeout(() => tile.classList.remove(effect), effect === 'miss' ? 305 : 235);
  }

  function press(tile) {
    const n = Number(tile.dataset.number);
    if (round.level.mode === 0 && n <= round.hits) return;
    const outcome = round.hit(n);
    if (outcome === 'ignored') return;
    activateCell(Array.prototype.indexOf.call(board.children, tile), false);
    if (outcome === 'miss') {
      pulse(tile, 'miss');
      clearTimeout(messageTimeout);
      $('tip').innerHTML = '请先点击 <b>' + round.next + '</b>';
      tell('请先点击 ' + round.next);
      messageTimeout = setTimeout(updateTip, 950);
      return;
    }
    if (round.hits === 1 || outcome === 'finished') updateStatus();
    else updateTip();
    pulse(tile, 'hit');
    if (round.level.mode !== 2) {
      tile.classList.add('done');
      tile.setAttribute('aria-label', round.level.mode === 0 ? '已完成' : n + '，已完成');
    }
    updateProgress();
    if (outcome === 'finished') {
      persisted = addRecord();
      showResult();
    } else {
      tell('下一个数字 ' + round.next);
    }
  }

  function pause(focus = false) {
    if (!round.pause()) return;
    updateStatus();
    if (focus) cover.querySelector('button').focus({ preventScroll: true });
    tell('计时已暂停。');
  }

  function resume(focus = false) {
    if (!round.resume()) return;
    updateStatus();
    if (focus) activateCell(boardIndex);
    tell('继续游戏。下一个数字 ' + round.next + '。');
  }

  function openPage(name, title, body, closeAction = 'close') {
    const fresh = !page;
    if (fresh) {
      originalFocus = document.activeElement;
      autoResume = round.state === 'running';
      if (autoResume) pause();
    }
    modal.dataset.page = page = name;
    const close = closeAction
      ? '<button type="button" class="close" aria-label="关闭" data-action="' +
        closeAction +
        '">' +
        icon('close') +
        '</button>'
      : '';
    const header = title
      ? '<div class="dialog-header"><h2 id="dialog-title">' + title + '</h2>' + close + '</div>'
      : '';
    content.innerHTML = header + body;
    if (fresh) {
      document.body.classList.add('modal');
      if (typeof modal.showModal === 'function') modal.showModal();
      else {
        modal.setAttribute('open', '');
        document.body.classList.add('modal-fallback');
        document.querySelector('.app').setAttribute('inert', '');
      }
    }
    modal.scrollTop = 0;
    const focus = content.querySelector('[data-initial]') || content.querySelector('button');
    if (focus) focus.focus({ preventScroll: true });
  }

  function closePage(restart = false) {
    if (!page) return;
    page = '';
    if (typeof modal.close === 'function') modal.close();
    else modal.removeAttribute('open');
    document.body.classList.remove('modal', 'modal-fallback');
    document.querySelector('.app').removeAttribute('inert');
    if (!restart) {
      if (autoResume && !document.hidden) resume();
      if (originalFocus && originalFocus.isConnected && originalFocus !== document.body) {
        originalFocus.focus({ preventScroll: true });
      }
    }
    autoResume = false;
    pendingLevel = null;
    originalFocus = null;
  }

  function dismiss() {
    if (page === 'clear') return showHistory();
    if (page === 'switch') return showLevels();
    if (page === 'choose' && previousPage === 'result') return showResult();
    if (page === 'result') return;
    closePage();
  }

  function begin(id, focus = false) {
    closePage(true);
    startLevel(id, focus);
  }

  function showLevels() {
    if (page !== 'switch' && page !== 'choose') previousPage = page;
    const completed = new Set(readRecords().map((item) => item[1]));
    let grid = '<div class="levels"><span class="grid-label">方格</span>';
    for (const { label } of modes) grid += '<span class="grid-label">' + label + '</span>';
    for (const { id, size, mode, detail } of levels) {
      if (mode === 0) grid += '<span class="row-label">' + size + '×' + size + '</span>';
      const current = id === round.level.id;
      const done = completed.has(id);
      const label = '第 ' + id + ' 关，' + size + ' 乘 ' + size + '，' + detail + (done ? '，已完成' : '');
      grid +=
        '<button class="level' +
        (current ? ' chosen' : '') +
        '" type="button" data-action="select" data-id="' +
        id +
        '" aria-label="' +
        label +
        '" ' +
        (current ? 'aria-current="true" data-initial' : '') +
        '>' +
        '第 ' +
        id +
        ' 关' +
        (done ? icon('check') : '') +
        '</button>';
    }
    grid += '</div>';
    const note = completed.size
      ? '<p class="note">' + icon('check') + '已完成 ' + completed.size + ' / 15 关</p>'
      : '';
    openPage(
      'choose',
      '选择关卡',
      '<p class="subtitle">自由选择任意一关。每行从左到右，点过的数字会淡出、略微变淡或保持原样。</p>' +
        grid +
        note,
      'dismiss'
    );
  }

  function selectLevel(id, keyboard) {
    if (round.state === 'paused') {
      if (round.level.id === id) return closePage();
      pendingLevel = id;
      return openPage(
        'switch',
        '切换到第 ' + id + ' 关？',
        '<p class="prompt">当前这盘还没完成，切换后不会记录本次用时。</p>' +
          '<div class="duo">' +
          button('dismiss', '返回选关', 'btn') +
          button('confirm-level', '切换关卡', 'btn primary') +
          '</div>',
        'dismiss'
      );
    }
    begin(id, keyboard);
  }

  function showHelp() {
    const line = (symbol, title, text, example = '') =>
      '<li class="help-line">' +
      icon(symbol) +
      '<div><h3>' +
      title +
      '</h3><p>' +
      text +
      '</p>' +
      example +
      '</div></li>';
    openPage(
      'help',
      '玩法说明',
      '<ol class="help-list">' +
        line('hand', '从 1 开始', '点击 1 开始计时，再从小到大依次点完所有数字。点错不扣时间，继续找就好。') +
        line(
          'grid',
          '15 关，提示逐渐减少',
          '方格从 3×3 增至 7×7，每个尺寸有 3 关。点过的数字依次有三种显示方式。',
          '<div class="modes" role="group" aria-label="点过的数字示例"><span><i aria-hidden="true">1</i>淡出</span><span><i aria-hidden="true">1</i>略微变淡</span><span><i aria-hidden="true">1</i>保持原样</span></div>'
        ) +
        line(
          'stopwatch',
          '不限时，点完就过关',
          '完成后自动记录用时。暂停或切到后台时，计时停止。回来后点「继续游戏」。'
        ) +
        '</ol><p class="note help-footer">记录只保存在当前浏览器里。<span class="wide">也可用方向键移动，回车或空格确认，按 P 暂停或继续。</span></p>' +
        button('close', '知道了', 'btn primary dialog-action')
    );
  }

  function when(timestamp) {
    const date = new Date(timestamp);
    const pair = (n) => String(n).padStart(2, '0');
    return (
      date.getFullYear() +
      '-' +
      pair(date.getMonth() + 1) +
      '-' +
      pair(date.getDate()) +
      ' ' +
      pair(date.getHours()) +
      ':' +
      pair(date.getMinutes()) +
      ':' +
      pair(date.getSeconds())
    );
  }

  function appendRecords() {
    const root = $('record-list');
    const load = root.querySelector('.load');
    if (load) load.remove();
    const end = Math.min(shown + 30, records.length);
    let rows = '';
    for (; shown < end; shown++) {
      const [date, id, ms] = records[shown];
      const { size } = getLevel(id);
      rows +=
        '<div class="record-row"><div><div class="record-title">第 ' +
        id +
        ' 关' +
        '<span>' +
        size +
        ' × ' +
        size +
        '</span></div><time datetime="' +
        new Date(date).toISOString() +
        '">' +
        when(date) +
        '</time></div><span class="record-value">' +
        format(ms) +
        '</span></div>';
    }
    if (end < records.length) rows += button('more', '加载更多', 'plain load', 'down');
    root.insertAdjacentHTML('beforeend', rows);
  }

  function listHistory() {
    const all = readRecords();
    records = filter === 0 ? all : all.filter((item) => item[1] === filter);
    shown = 0;
    $('record-total').textContent = '共 ' + records.length + ' 次';
    $('clear-records').hidden = all.length === 0;
    const root = $('record-list');
    root.textContent = '';
    root.scrollTop = 0;
    if (records.length === 0) {
      root.innerHTML =
        '<div class="empty">' +
        icon('history') +
        '<b>' +
        (filter ? '本关还没有记录' : '还没有用时记录') +
        '</b><span class="note">完成一局后，就可以在这里查看用时。</span></div>';
    } else appendRecords();
    const temporary = !canStore || sessionRecords.length;
    $('storage-note').classList.toggle('warn', Boolean(temporary));
    $('storage-note').textContent = temporary ? '部分记录只在本次打开时有效' : '仅保存在当前浏览器';
  }

  function showHistory() {
    let options = '<option value="0">全部关卡</option>';
    for (const { id, size } of levels) {
      options +=
        '<option value="' +
        id +
        '"' +
        (id === filter ? ' selected' : '') +
        '>第 ' +
        id +
        ' 关 · ' +
        size +
        '×' +
        size +
        '</option>';
    }
    openPage(
      'history',
      '用时记录',
      '<div class="record-head"><label><select aria-label="按关卡筛选" id="record-filter">' +
        options +
        '</select>' +
        icon('down') +
        '</label><span id="record-total"></span></div>' +
        '<div class="record-list" id="record-list" role="region" aria-label="完成记录，按时间倒序排列" tabindex="0"></div>' +
        '<div class="record-foot"><p class="note" id="storage-note"></p><button id="clear-records" class="plain delete" data-action="clear" type="button">' +
        icon('trash') +
        '清空全部</button></div>'
    );
    listHistory();
    $('record-filter').addEventListener('change', (event) => {
      filter = Number(event.target.value);
      listHistory();
    });
  }

  function showResult() {
    const { id, size } = round.level;
    const next = levels[id];
    const advice = next
      ? '第 ' + next.id + ' 关 · ' + next.size + '×' + next.size + ' · ' + next.detail
      : '已完成第 15 关，可以自由选择其他关卡练习。';
    const note = persisted ? '用时已保存至本机' : '浏览器无法保存，本次用时仅在此页有效';
    const action = next
      ? button('next', '下一关' + icon('arrow'), 'btn primary dialog-action')
      : button('choose', '选择关卡', 'btn primary dialog-action', 'grid');
    const links =
      button('again', '再来一次', 'plain', 'again') +
      (next
        ? button('choose', '选择关卡', 'plain', 'grid')
        : button('first', '回到第 1 关', 'plain', 'arrow'));
    openPage(
      'result',
      '',
      '<div class="win-icon">' +
        icon('check') +
        '</div>' +
        '<h2 id="dialog-title">第 ' +
        id +
        ' 关完成！</h2>' +
        '<div class="result-block"><p class="subtitle-label">' +
        size +
        ' × ' +
        size +
        ' · 本次用时</p>' +
        '<div class="result-time">' +
        format(round.time) +
        '</div><p class="note' +
        (persisted ? '' : ' warn') +
        '">' +
        note +
        '</p></div>' +
        '<p class="recommend">' +
        advice +
        '</p>' +
        action +
        '<div class="result-links">' +
        links +
        '</div>'
    );
  }

  function showConfirm(kind) {
    const clear = kind === 'clear';
    const text = clear
      ? '将删除当前浏览器中所有关卡的用时记录和完成标记，删除后无法恢复。'
      : '本次进度将丢失，重新排列后从数字 1 开始。';
    const yes = clear
      ? button('confirm-clear', '全部清空', 'btn danger')
      : button('confirm-restart', '重新开始', 'btn primary');
    openPage(
      kind,
      clear ? '清空全部用时记录？' : '重新开始本关？',
      '<p class="prompt">' +
        text +
        '</p><div class="duo">' +
        button('dismiss', '取消', 'btn') +
        yes +
        '</div>',
      'dismiss'
    );
  }

  function reflectFull() {
    const active = !!document.fullscreenElement;
    full.title = active ? '退出全屏' : '全屏';
    full.setAttribute('aria-label', full.title);
    full.querySelector('use').setAttribute('href', active ? '#i-shrink' : '#i-expand');
  }

  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      full.hidden = true;
      tell('当前窗口不支持全屏。');
    }
  }

  document.addEventListener('click', (e) => {
    const node = e.target.closest('button');
    if (!node || (page && !modal.contains(node))) return;
    const keyboard = e.detail === 0;
    if (node.classList.contains('tile')) return press(node);
    switch (node.dataset.action) {
      case 'help':
        return showHelp();
      case 'history':
        filter = 0;
        return showHistory();
      case 'more':
        return appendRecords();
      case 'fullscreen':
        return toggleFull();
      case 'snow':
        return setSnow(flurry.hidden, true);
      case 'shuffle':
        return startLevel(round.level.id, keyboard);
      case 'choose':
        return showLevels();
      case 'select':
        return selectLevel(Number(node.dataset.id), keyboard);
      case 'confirm-level':
        return begin(pendingLevel, keyboard);
      case 'again':
        return begin(round.level.id, keyboard);
      case 'restart':
        return showConfirm('restart');
      case 'confirm-restart':
        return begin(round.level.id, keyboard);
      case 'pause':
        return pause(true);
      case 'resume':
        return resume(keyboard);
      case 'next':
        return begin(round.level.id + 1, keyboard);
      case 'first':
        return begin(1, keyboard);
      case 'clear':
        return showConfirm('clear');
      case 'confirm-clear': {
        const success = clearRecords();
        filter = 0;
        showHistory();
        if (!success) $('storage-note').textContent = '无法删除部分记录，请检查浏览器权限。';
        return;
      }
      case 'close':
        return closePage();
      case 'dismiss':
        return dismiss();
    }
  });

  let startedOutside = false;
  modal.addEventListener('pointerdown', (event) => {
    startedOutside = event.target === modal;
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal && startedOutside) dismiss();
    startedOutside = false;
  });
  modal.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    if (page) {
      if (e.key === 'Escape') {
        e.preventDefault();
        dismiss();
      }
      return;
    }
    if (e.code === 'KeyP' || (e.key === 'Escape' && !document.fullscreenElement)) {
      if (e.repeat) return;
      if (round.state === 'running') pause(true);
      else if (round.state === 'paused') resume(true);
      return;
    }
    if (round.state === 'paused' || round.state === 'finished') return;
    if (!board.contains(e.target) && e.target !== document.body) return;
    const { size, count } = round.level;
    let pos = boardIndex;
    switch (e.key) {
      case 'ArrowLeft':
        if (pos % size) pos--;
        break;
      case 'ArrowRight':
        if (pos % size < size - 1) pos++;
        break;
      case 'ArrowUp':
        if (pos >= size) pos -= size;
        break;
      case 'ArrowDown':
        if (pos < count - size) pos += size;
        break;
      case 'Home':
        pos = 0;
        break;
      case 'End':
        pos = count - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    activateCell(pos);
  });
  function background() {
    autoResume = false;
    if (round.state === 'running') pause();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) background();
  });
  window.addEventListener('pagehide', background);
  window.addEventListener('storage', (event) => {
    if (event.key === snowKey || event.key === null) loadSnow();
    if (page === 'history') listHistory();
  });
  document.addEventListener('fullscreenchange', reflectFull);
  full.hidden = !(document.fullscreenEnabled && document.documentElement.requestFullscreen);
  makeSnow();
  loadSnow();
  if (reducedMotion.addEventListener) {
    reducedMotion.addEventListener('change', () => setSnow(!flurry.hidden));
  }
  startLevel(1);
  layoutSnowfield();
  if (typeof ResizeObserver !== 'undefined') {
    const watcher = new ResizeObserver(layoutSnowfield);
    watcher.observe(document.querySelector('.sky'));
    watcher.observe(stage);
    watcher.observe(document.querySelector('.topbar'));
  } else {
    window.addEventListener('resize', layoutSnowfield);
  }
})();
