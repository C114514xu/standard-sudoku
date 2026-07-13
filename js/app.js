/**
 * 标准数独 - 主应用控制器
 * 管理 UI 渲染、用户交互、游戏流程
 */
const App = (() => {
  // ==================== 状态 ====================
  let gameState = null;
  let isNoteMode = false;
  let isPaused = false;
  let timerInterval = null;
  let maxHints = 3;
  let selectedDifficulty = 'medium';
  let selectedPuzzleIndex = -1;
  let selectorCurrentDiff = 'easy';
  const MAX_HINTS = 3;

  // ==================== DOM 元素缓存 ====================
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const dom = {
    board: $('#board'),
    boardWrapper: $('#board-wrapper'),
    timerDisplay: $('#timer-display'),
    hintsDisplay: $('#hints-display'),
    errorsDisplay: $('#errors-display'),
    difficultyDisplay: $('#difficulty-display'),
    numPad: $('#num-pad'),
    difficultyGrid: $('#difficulty-grid'),
    pauseOverlay: $('#pause-overlay'),

    // 弹窗
    modalNewGame: $('#modal-new-game'),
    modalComplete: $('#modal-complete'),
    modalStats: $('#modal-stats'),
    modalPaused: $('#modal-paused'),
    modalSelector: $('#modal-selector'),
  };

  // ==================== 初始化 ====================

  function init() {
    applyTheme();
    buildNumPad();
    buildDifficultyGrid();
    bindEvents();

    // 恢复之前的游戏状态
    const saved = Storage.loadGameState();
    if (saved) {
      gameState = saved;
      gameState.startTime = Date.now() - (gameState.elapsedTime || 0);
      startTimer();
      renderBoard();
      updateInfo();
      updateNumPad();
    } else {
      showNewGameModal(false);
    }

    // 注册 Service Worker
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }

  // ==================== 主题 ====================

  function applyTheme() {
    const settings = Storage.getSettings();
    document.documentElement.setAttribute('data-theme', settings.theme);
  }

  function toggleTheme() {
    const settings = Storage.getSettings();
    settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
    Storage.saveSettings(settings);
    applyTheme();
  }

  // ==================== 数字键盘 ====================

  function buildNumPad() {
    dom.numPad.innerHTML = '';
    for (let i = 1; i <= 9; i++) {
      const btn = document.createElement('button');
      btn.className = 'num-btn';
      btn.textContent = i;
      btn.dataset.num = i;
      btn.addEventListener('click', () => handleNumInput(i));
      dom.numPad.appendChild(btn);
    }
  }

  function updateNumPad() {
    if (!gameState) return;
    // 统计每个数字还剩下多少个需要填
    const counts = {};
    for (let i = 1; i <= 9; i++) counts[i] = 9;

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (gameState.playerGrid[r][c] > 0) {
          counts[gameState.playerGrid[r][c]]--;
        }
      }
    }

    const buttons = dom.numPad.querySelectorAll('.num-btn');
    buttons.forEach(btn => {
      const num = parseInt(btn.dataset.num);
      if (counts[num] <= 0) {
        btn.classList.add('used');
      } else {
        btn.classList.remove('used');
      }
    });
  }

  // ==================== 难度选择面板 ====================

  function buildDifficultyGrid() {
    const difficulties = [
      { key: 'easy', label: '简单', icon: '🌟', desc: '40个提示数' },
      { key: 'medium', label: '中等', icon: '⭐', desc: '32个提示数' },
      { key: 'hard', label: '困难', icon: '🔥', desc: '27个提示数' },
      { key: 'expert', label: '专家', icon: '💎', desc: '22个提示数' }
    ];

    dom.difficultyGrid.innerHTML = '';
    difficulties.forEach(d => {
      const btn = document.createElement('button');
      btn.className = `diff-option${d.key === selectedDifficulty ? ' selected' : ''}`;
      btn.dataset.difficulty = d.key;
      btn.innerHTML = `
        <div class="diff-icon">${d.icon}</div>
        <div class="diff-label">${d.label}</div>
        <div class="diff-count">${d.desc}</div>
      `;
      btn.addEventListener('click', () => {
        dom.difficultyGrid.querySelectorAll('.diff-option').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        selectedDifficulty = d.key;
      });
      dom.difficultyGrid.appendChild(btn);
    });
  }

  // ==================== 渲染棋盘 ====================

  function renderBoard() {
    if (!gameState) return;

    dom.board.innerHTML = '';
    const conflicts = SudokuCore.findConflicts(gameState.playerGrid);

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.dataset.row = r;
        cell.dataset.col = c;

        // 宫格边框
        if (c === 2 || c === 5) cell.classList.add('box-right');
        if (r === 2 || r === 5) cell.classList.add('box-bottom');

        // 固定/用户填入/错误
        const val = gameState.playerGrid[r][c];
        const isFixed = gameState.puzzle[r][c] !== 0;

        if (isFixed) {
          cell.classList.add('fixed');
        } else if (val > 0) {
          cell.classList.add('user');
        }

        // 冲突标记
        if (conflicts.has(`${r},${c}`)) {
          cell.classList.add('error');
        }

        // 选中格
        if (gameState.selectedCell && gameState.selectedCell.row === r && gameState.selectedCell.col === c) {
          cell.classList.add('selected');
        }

        // 相关格（同行、同列、同宫）
        if (gameState.selectedCell && !(gameState.selectedCell.row === r && gameState.selectedCell.col === c)) {
          const sel = gameState.selectedCell;
          const selBox = SudokuCore.getBoxIndex(sel.row, sel.col);
          const cellBox = SudokuCore.getBoxIndex(r, c);
          if (sel.row === r || sel.col === c || selBox === cellBox) {
            cell.classList.add('related');
          }
        }

        // 相同数字高亮
        if (gameState.selectedCell && val > 0 && gameState.playerGrid[gameState.selectedCell.row]?.[gameState.selectedCell.col] === val) {
          cell.classList.add('same-num');
        }

        // 内容
        if (val > 0) {
          cell.textContent = val;
        } else if (gameState.notes[r][c].size > 0) {
          // 渲染笔记
          const notesDiv = document.createElement('div');
          notesDiv.className = 'notes';
          for (let n = 1; n <= 9; n++) {
            const span = document.createElement('span');
            span.textContent = gameState.notes[r][c].has(n) ? n : '';
            notesDiv.appendChild(span);
          }
          cell.appendChild(notesDiv);
        }

        cell.addEventListener('click', () => selectCell(r, c));
        dom.board.appendChild(cell);
      }
    }
  }

  // ==================== 格子选择 ====================

  function selectCell(row, col) {
    if (!gameState || isPaused) return;
    gameState.selectedCell = { row, col };
    renderBoard();
  }

  // ==================== 数字输入 ====================

  function handleNumInput(num) {
    if (!gameState || isPaused) return;
    if (!gameState.selectedCell) {
      showToast('请先点击棋盘选择一个格子');
      return;
    }

    const { row, col } = gameState.selectedCell;

    // 不能修改初始数字
    if (gameState.puzzle[row][col] !== 0) {
      showToast('此格子为初始数字，不可修改');
      return;
    }

    SudokuCore.makeMove(gameState, row, col, num, isNoteMode);
    renderBoard();
    updateNumPad();
    updateInfo();

    // 自动检查是否完成
    checkCompletion();
  }

  function handleErase() {
    if (!gameState || isPaused) return;
    if (!gameState.selectedCell) return;

    const { row, col } = gameState.selectedCell;
    if (gameState.puzzle[row][col] !== 0) return;

    SudokuCore.makeMove(gameState, row, col, 0, false);
    renderBoard();
    updateNumPad();
    updateInfo();
  }

  // ==================== 撤销/重做 ====================

  function handleUndo() {
    if (!gameState || isPaused) return;
    if (SudokuCore.undo(gameState)) {
      renderBoard();
      updateNumPad();
      updateInfo();
    }
  }

  function handleRedo() {
    if (!gameState || isPaused) return;
    if (SudokuCore.redo(gameState)) {
      renderBoard();
      updateNumPad();
      updateInfo();
    }
  }

  // ==================== 提示 ====================

  function handleHint() {
    if (!gameState || isPaused) return;

    const remaining = maxHints - gameState.hintsUsed;
    if (remaining <= 0) {
      showToast('提示次数已用完');
      return;
    }

    const result = SudokuCore.getHint(gameState);
    if (result) {
      gameState.selectedCell = { row: result.row, col: result.col };
      renderBoard();
      updateNumPad();
      updateInfo();
      showToast(`提示：第 ${result.row + 1} 行第 ${result.col + 1} 列 = ${result.num}`);

      // 检查是否完成
      checkCompletion();
    }
  }

  // ==================== 检查完成 ====================

  function checkCompletion() {
    if (!gameState) return;

    if (SudokuCore.isComplete(gameState.playerGrid)) {
      // 游戏完成！
      stopTimer();
      gameState.elapsedTime = Date.now() - gameState.startTime;
      Storage.clearGameState();

      // 保存记录
      Storage.addCompleted(gameState.puzzleStr);
      const isNewBest = Storage.saveBestTime(gameState.difficulty, gameState.elapsedTime);
      Storage.recordCompletion(gameState.difficulty, gameState.elapsedTime);

      showCompletionModal(isNewBest);
    }
  }

  // ==================== 计时器 ====================

  function startTimer() {
    stopTimer();
    if (!gameState) return;

    gameState.startTime = Date.now() - (gameState.elapsedTime || 0);

    timerInterval = setInterval(() => {
      gameState.elapsedTime = Date.now() - gameState.startTime;
      updateTimerDisplay();

      // 每 30 秒自动保存
      if (Math.floor(gameState.elapsedTime / 30000) !== Math.floor((gameState.elapsedTime - 1000) / 30000)) {
        Storage.saveGameState(gameState);
      }
    }, 1000);
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function updateTimerDisplay() {
    if (!gameState) {
      dom.timerDisplay.textContent = '00:00';
      return;
    }
    dom.timerDisplay.textContent = Storage.formatTime(gameState.elapsedTime || 0);
  }

  // ==================== 信息更新 ====================

  function updateInfo() {
    if (!gameState) return;

    const labels = { easy: '🌟 简单', medium: '⭐ 中等', hard: '🔥 困难', expert: '💎 专家' };
    dom.difficultyDisplay.textContent = labels[gameState.difficulty] || gameState.difficulty;

    const remaining = maxHints - gameState.hintsUsed;
    dom.hintsDisplay.textContent = remaining;

    const conflicts = SudokuCore.findConflicts(gameState.playerGrid);
    dom.errorsDisplay.textContent = conflicts.size > 0 ? `${Math.floor(conflicts.size / 2)}处` : '0';
  }

  // ==================== 游戏操作 ====================

  async function startNewGame(difficulty, source = 'offline') {
    let puzzleData;

    if (source === 'online') {
      showToast('正在尝试联网获取题目...');
      const result = await SudokuAPI.getPuzzle(difficulty, true);
      puzzleData = {
        puzzle: result.puzzle,
        solution: result.solution,
        difficulty: result.difficulty,
        source: result.source
      };

      if (result.source === 'online') {
        showToast('✅ 已获取在线题目！');
      } else if (result.source === 'local') {
        showToast('🌐 网络不可用，已本地动态生成新题目');
      } else {
        showToast('📚 已从离线题库选题');
      }
    } else {
      const data = PuzzleBank.getRandom(difficulty);
      puzzleData = { puzzle: data.puzzle, solution: data.solution, difficulty, source: 'offline' };
    }

    gameState = SudokuCore.createGameState(puzzleData.puzzle, puzzleData.solution, puzzleData.difficulty);
    maxHints = MAX_HINTS;
    isNoteMode = false;
    isPaused = false;

    // 更新 UI
    document.getElementById('btn-note').classList.remove('active');
    dom.pauseOverlay.style.display = 'none';

    renderBoard();
    updateNumPad();
    updateInfo();
    updateTimerDisplay();
    startTimer();

    // 保存状态
    Storage.saveGameState(gameState);

    // 关闭弹窗
    hideAllModals();
  }

  function handlePause() {
    if (!gameState) return;

    isPaused = !isPaused;

    if (isPaused) {
      gameState.elapsedTime = Date.now() - gameState.startTime;
      stopTimer();
      dom.pauseOverlay.style.display = 'flex';
      dom.modalPaused.classList.add('show');
      Storage.saveGameState(gameState);
    } else {
      gameState.startTime = Date.now() - gameState.elapsedTime;
      startTimer();
      dom.pauseOverlay.style.display = 'none';
      dom.modalPaused.classList.remove('show');
    }
  }

  function handleResume() {
    isPaused = false;
    gameState.startTime = Date.now() - (gameState.elapsedTime || 0);
    startTimer();
    dom.pauseOverlay.style.display = 'none';
    dom.modalPaused.classList.remove('show');
  }

  function handleGiveUp() {
    stopTimer();
    Storage.clearGameState();
    gameState = null;
    isPaused = false;
    dom.pauseOverlay.style.display = 'none';
    hideAllModals();
    showNewGameModal(false);
  }

  function handleReset() {
    if (!gameState) return;

    // 重置玩家填入
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        gameState.playerGrid[r][c] = gameState.puzzle[r][c];
        gameState.notes[r][c].clear();
      }
    }
    gameState.history = [];
    gameState.historyIndex = -1;
    gameState.hintsUsed = 0;
    gameState.elapsedTime = 0;
    gameState.startTime = Date.now();

    renderBoard();
    updateNumPad();
    updateInfo();
    Storage.saveGameState(gameState);
    showToast('棋盘已重置');
  }

  // ==================== 题库选择器 ====================

  function buildSelectorTabs() {
    const diffs = [
      { key: 'easy', label: '🌟 简单' },
      { key: 'medium', label: '⭐ 中等' },
      { key: 'hard', label: '🔥 困难' },
      { key: 'expert', label: '💎 专家' }
    ];

    const container = $('#selector-tabs');
    container.innerHTML = '';

    diffs.forEach(d => {
      const btn = document.createElement('button');
      btn.className = `tab-btn${d.key === selectorCurrentDiff ? ' active' : ''}`;
      btn.textContent = d.label;
      btn.addEventListener('click', () => {
        selectorCurrentDiff = d.key;
        buildSelectorTabs();
        buildPuzzleGrid();
      });
      container.appendChild(btn);
    });
  }

  function buildPuzzleGrid() {
    const grid = $('#puzzle-grid');
    grid.innerHTML = '';

    const total = PuzzleBank.getCount(selectorCurrentDiff);
    const completedSet = Storage.getCompleted();

    for (let i = 0; i < total; i++) {
      const item = document.createElement('div');
      item.className = 'puzzle-item';
      item.textContent = i + 1;
      item.dataset.index = i;

      // 已完成标记
      const puzzleData = PuzzleBank.getByIndex(selectorCurrentDiff, i);
      if (completedSet.has(puzzleData.puzzle)) {
        item.classList.add('completed');
        const badge = document.createElement('span');
        badge.className = 'completed-badge';
        badge.textContent = '✅';
        item.appendChild(badge);
      }

      // 当前选中
      if (i === selectedPuzzleIndex) {
        item.classList.add('selected');
      }

      item.addEventListener('click', () => {
        grid.querySelectorAll('.puzzle-item').forEach(el => el.classList.remove('selected'));
        item.classList.add('selected');
        selectedPuzzleIndex = i;
        selectedDifficulty = selectorCurrentDiff;
        $('#btn-confirm-selector').disabled = false;
      });

      grid.appendChild(item);
    }
  }

  function showPuzzleSelector() {
    selectedPuzzleIndex = -1;
    selectorCurrentDiff = selectedDifficulty;
    $('#btn-confirm-selector').disabled = true;

    buildSelectorTabs();
    buildPuzzleGrid();

    hideAllModals();
    dom.modalSelector.classList.add('show');
  }

  function startGameByIndex(difficulty, index) {
    const puzzleData = PuzzleBank.getByIndex(difficulty, index);

    gameState = SudokuCore.createGameState(puzzleData.puzzle, puzzleData.solution, difficulty);
    maxHints = MAX_HINTS;
    isNoteMode = false;
    isPaused = false;

    document.getElementById('btn-note').classList.remove('active');
    dom.pauseOverlay.style.display = 'none';

    renderBoard();
    updateNumPad();
    updateInfo();
    updateTimerDisplay();
    startTimer();

    Storage.saveGameState(gameState);
    hideAllModals();

    const labels = { easy: '简单', medium: '中等', hard: '困难', expert: '专家' };
    showToast(`开始 ${labels[difficulty]} #${index + 1}`);
  }

  // ==================== 弹窗管理 ====================

  function showNewGameModal(skipCancel = true) {
    buildDifficultyGrid();
    dom.modalNewGame.classList.add('show');

    const cancelBtn = $('#btn-cancel-new-game');
    if (skipCancel && gameState) {
      cancelBtn.style.display = 'block';
    } else if (!gameState) {
      cancelBtn.style.display = 'none';
    } else {
      cancelBtn.style.display = 'block';
    }
  }

  function showCompletionModal(isNewBest) {
    if (!gameState) return;

    dom.modalComplete.classList.add('show');
    document.getElementById('complete-time').textContent = Storage.formatTime(gameState.elapsedTime);
    document.getElementById('complete-hints').textContent = gameState.hintsUsed;

    const bestTimes = Storage.getBestTimes();
    const best = bestTimes[gameState.difficulty];
    document.getElementById('complete-best').textContent = Storage.formatTime(best);

    const msg = document.getElementById('complete-message');
    if (isNewBest) {
      msg.textContent = `🏆 太厉害了！${getDifficultyLabel(gameState.difficulty)}难度新纪录！`;
      msg.style.color = '#f59e0b';
    } else {
      msg.textContent = `你成功完成了${getDifficultyLabel(gameState.difficulty)}难度的数独！`;
      msg.style.color = '';
    }

    if (isNewBest) {
      for (let i = 0; i < 3; i++) {
        setTimeout(() => {
          document.getElementById('complete-message').style.transform = 'scale(1.1)';
          setTimeout(() => {
            document.getElementById('complete-message').style.transform = 'scale(1)';
          }, 150);
        }, i * 300);
      }
    }
  }

  function showStatsModal() {
    const stats = Storage.getStats();
    const bestTimes = Storage.getBestTimes();

    document.getElementById('stat-completed').textContent = stats.totalCompleted;
    document.getElementById('stat-streak').textContent = stats.currentStreak;
    document.getElementById('stat-best-streak').textContent = stats.bestStreak;

    // 按难度展示
    const diffHtml = [];
    const diffs = ['easy', 'medium', 'hard', 'expert'];
    const labels = { easy: '🌟 简单', medium: '⭐ 中等', hard: '🔥 困难', expert: '💎 专家' };

    for (const d of diffs) {
      const dStat = stats.byDifficulty[d];
      if (dStat && dStat.count > 0) {
        diffHtml.push(`
          <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border)">
            <span>${labels[d]}</span>
            <span>完成 <strong>${dStat.count}</strong> 次 | 最佳 <strong>${Storage.formatTime(dStat.bestTime)}</strong></span>
          </div>
        `);
      }
    }

    document.getElementById('stat-by-difficulty').innerHTML = diffHtml.join('') || '<p style="text-align:center;color:var(--text-secondary)">暂无记录，快去玩一局吧！</p>';
    dom.modalStats.classList.add('show');
  }

  function hideAllModals() {
    document.querySelectorAll('.modal-overlay').forEach(m => m.classList.remove('show'));
  }

  function getDifficultyLabel(diff) {
    const labels = { easy: '简单', medium: '中等', hard: '困难', expert: '专家' };
    return labels[diff] || diff;
  }

  // ==================== Toast 提示 ====================

  let toastTimeout;
  function showToast(message) {
    const existing = document.querySelector('.toast');
    if (existing) existing.remove();
    clearTimeout(toastTimeout);

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    document.body.appendChild(toast);

    toastTimeout = setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s';
      setTimeout(() => toast.remove(), 300);
    }, 2000);
  }

  // ==================== 事件绑定 ====================

  function bindEvents() {
    // 新游戏
    document.getElementById('btn-new-game').addEventListener('click', () => showNewGameModal());
    document.getElementById('btn-start-game').addEventListener('click', () => {
      hideAllModals();
      startNewGame(selectedDifficulty, 'offline');
    });
    document.getElementById('btn-online-game').addEventListener('click', async () => {
      hideAllModals();
      await startNewGame(selectedDifficulty, 'online');
    });
    document.getElementById('btn-daily-challenge').addEventListener('click', async () => {
      hideAllModals();
      const daily = await SudokuAPI.getDailyPuzzle();
      const data = { puzzle: daily.puzzle, solution: daily.solution, difficulty: daily.difficulty, source: daily.source };
      gameState = SudokuCore.createGameState(data.puzzle, data.solution, data.difficulty);
      maxHints = MAX_HINTS;
      isNoteMode = false;
      isPaused = false;
      document.getElementById('btn-note').classList.remove('active');
      dom.pauseOverlay.style.display = 'none';
      renderBoard();
      updateNumPad();
      updateInfo();
      updateTimerDisplay();
      startTimer();
      Storage.saveGameState(gameState);
      showToast(daily.source === 'online' ? '已获取今日挑战题目！' : '网络不可用，使用离线每日题目');
    });
    // 题库选择器
    document.getElementById('btn-open-selector').addEventListener('click', showPuzzleSelector);
    document.getElementById('btn-cancel-selector').addEventListener('click', () => {
      hideAllModals();
      showNewGameModal(false);
    });
    document.getElementById('btn-confirm-selector').addEventListener('click', () => {
      if (selectedPuzzleIndex >= 0) {
        startGameByIndex(selectedDifficulty, selectedPuzzleIndex);
      }
    });

    document.getElementById('btn-cancel-new-game').addEventListener('click', hideAllModals);

    // 完成弹窗
    document.getElementById('btn-play-again').addEventListener('click', () => {
      hideAllModals();
      showNewGameModal(false);
    });
    document.getElementById('btn-close-complete').addEventListener('click', hideAllModals);

    // 统计
    document.getElementById('btn-stats').addEventListener('click', showStatsModal);
    document.getElementById('btn-close-stats').addEventListener('click', hideAllModals);

    // 暂停
    document.getElementById('btn-pause').addEventListener('click', handlePause);
    document.getElementById('btn-resume').addEventListener('click', handleResume);
    document.getElementById('btn-give-up').addEventListener('click', handleGiveUp);

    // 控制按钮
    document.getElementById('btn-undo').addEventListener('click', handleUndo);
    document.getElementById('btn-redo').addEventListener('click', handleRedo);
    document.getElementById('btn-hint').addEventListener('click', handleHint);
    document.getElementById('btn-erase').addEventListener('click', handleErase);

    // 笔记模式
    document.getElementById('btn-note').addEventListener('click', () => {
      isNoteMode = !isNoteMode;
      const btn = document.getElementById('btn-note');
      if (isNoteMode) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    // 主题切换
    document.getElementById('btn-theme').addEventListener('click', toggleTheme);

    // 点击弹窗背景关闭
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay && overlay.id !== 'modal-paused') {
          hideAllModals();
        }
      });
    });

    // 键盘支持
    document.addEventListener('keydown', (e) => {
      if (!gameState || isPaused) return;

      // 数字键
      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        handleNumInput(parseInt(e.key));
      }

      // 删除/退格
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        handleErase();
      }

      // 方向键移动
      if (e.key.startsWith('Arrow') && gameState.selectedCell) {
        e.preventDefault();
        let { row, col } = gameState.selectedCell;
        if (e.key === 'ArrowUp') row = Math.max(0, row - 1);
        if (e.key === 'ArrowDown') row = Math.min(8, row + 1);
        if (e.key === 'ArrowLeft') col = Math.max(0, col - 1);
        if (e.key === 'ArrowRight') col = Math.min(8, col + 1);
        selectCell(row, col);
      }

      // Ctrl+Z 撤销
      if (e.key === 'z' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        handleUndo();
      }

      // Ctrl+Y 或 Ctrl+Shift+Z 重做
      if ((e.key === 'y' && (e.ctrlKey || e.metaKey)) ||
          (e.key === 'z' && (e.ctrlKey || e.metaKey) && e.shiftKey)) {
        e.preventDefault();
        handleRedo();
      }

      // H 提示
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        handleHint();
      }

      // N 切换笔记模式
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        isNoteMode = !isNoteMode;
        document.getElementById('btn-note').classList.toggle('active', isNoteMode);
      }

      // Escape 取消选择
      if (e.key === 'Escape') {
        e.preventDefault();
        gameState.selectedCell = null;
        renderBoard();
      }
    });

    // 页面隐藏时保存状态
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && gameState && !isPaused) {
        gameState.elapsedTime = Date.now() - gameState.startTime;
        Storage.saveGameState(gameState);
      }
    });

    // 窗口关闭前保存
    window.addEventListener('beforeunload', () => {
      if (gameState && !isPaused) {
        gameState.elapsedTime = Date.now() - gameState.startTime;
        Storage.saveGameState(gameState);
      }
    });
  }

  // ==================== 启动 ====================
  return { init };
})();

// DOM 加载完成后初始化
document.addEventListener('DOMContentLoaded', () => App.init());
