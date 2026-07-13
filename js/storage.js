/**
 * 本地存储模块
 * 管理游戏状态、最佳成绩、用户设置的持久化
 */
const Storage = (() => {
  const KEYS = {
    GAME_STATE: 'sudoku_game_state',
    BEST_TIMES: 'sudoku_best_times',
    STATS: 'sudoku_stats',
    SETTINGS: 'sudoku_settings',
    COMPLETED: 'sudoku_completed'
  };

  // ==================== 游戏状态 ====================

  function saveGameState(state) {
    if (!state) {
      localStorage.removeItem(KEYS.GAME_STATE);
      return;
    }

    const serialized = {
      puzzleStr: state.puzzleStr,
      solutionStr: state.solutionStr,
      playerGrid: state.playerGrid,
      notes: state.notes.map(row =>
        row.map(set => Array.from(set))
      ),
      difficulty: state.difficulty,
      history: state.history.map(h => ({
        ...h,
        oldNotes: Array.from(h.oldNotes),
        newNotes: Array.from(h.newNotes)
      })),
      historyIndex: state.historyIndex,
      hintsUsed: state.hintsUsed,
      elapsedTime: state.elapsedTime,
      startTime: state.startTime
    };

    localStorage.setItem(KEYS.GAME_STATE, JSON.stringify(serialized));
  }

  function loadGameState() {
    const raw = localStorage.getItem(KEYS.GAME_STATE);
    if (!raw) return null;

    try {
      const data = JSON.parse(raw);
      const state = SudokuCore.createGameState(data.puzzleStr, data.solutionStr, data.difficulty);

      // 恢复玩家填入
      state.playerGrid = data.playerGrid;
      state.notes = data.notes.map(row =>
        row.map(arr => new Set(arr))
      );
      state.history = data.history.map(h => ({
        ...h,
        oldNotes: new Set(h.oldNotes),
        newNotes: new Set(h.newNotes)
      }));
      state.historyIndex = data.historyIndex;
      state.hintsUsed = data.hintsUsed || 0;
      state.elapsedTime = data.elapsedTime || 0;
      state.startTime = Date.now() - (data.elapsedTime || 0);

      return state;
    } catch (e) {
      console.error('加载游戏状态失败:', e);
      return null;
    }
  }

  function clearGameState() {
    localStorage.removeItem(KEYS.GAME_STATE);
  }

  function hasSavedGame() {
    return !!localStorage.getItem(KEYS.GAME_STATE);
  }

  // ==================== 最佳成绩 ====================

  function getBestTimes() {
    try {
      return JSON.parse(localStorage.getItem(KEYS.BEST_TIMES)) || {};
    } catch {
      return {};
    }
  }

  function saveBestTime(difficulty, timeMs) {
    const times = getBestTimes();
    if (!times[difficulty] || timeMs < times[difficulty]) {
      times[difficulty] = timeMs;
      localStorage.setItem(KEYS.BEST_TIMES, JSON.stringify(times));
      return true; // 新纪录!
    }
    return false;
  }

  function formatTime(ms) {
    if (!ms || ms === Infinity) return '--:--';
    const totalSec = Math.floor(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  // ==================== 统计 ====================

  function getStats() {
    try {
      return JSON.parse(localStorage.getItem(KEYS.STATS)) || {
        totalCompleted: 0,
        currentStreak: 0,
        bestStreak: 0,
        lastPlayedDate: null,
        byDifficulty: {}
      };
    } catch {
      return { totalCompleted: 0, currentStreak: 0, bestStreak: 0, lastPlayedDate: null, byDifficulty: {} };
    }
  }

  function recordCompletion(difficulty, timeMs) {
    const stats = getStats();
    const today = new Date().toDateString();

    stats.totalCompleted++;

    // 连胜
    if (stats.lastPlayedDate) {
      const yesterday = new Date(Date.now() - 86400000).toDateString();
      if (stats.lastPlayedDate === today) {
        // 当天已完成，不增加连胜
      } else if (stats.lastPlayedDate === yesterday) {
        stats.currentStreak++;
      } else {
        stats.currentStreak = 1;
      }
    } else {
      stats.currentStreak = 1;
    }
    stats.lastPlayedDate = today;
    if (stats.currentStreak > stats.bestStreak) {
      stats.bestStreak = stats.currentStreak;
    }

    // 按难度统计
    if (!stats.byDifficulty[difficulty]) {
      stats.byDifficulty[difficulty] = { count: 0, bestTime: null };
    }
    stats.byDifficulty[difficulty].count++;
    if (!stats.byDifficulty[difficulty].bestTime || timeMs < stats.byDifficulty[difficulty].bestTime) {
      stats.byDifficulty[difficulty].bestTime = timeMs;
    }

    localStorage.setItem(KEYS.STATS, JSON.stringify(stats));
    return stats;
  }

  // ==================== 用户体验设置 ====================

  function getSettings() {
    try {
      return JSON.parse(localStorage.getItem(KEYS.SETTINGS)) || {
        theme: 'light',
        soundEnabled: true,
        autoNotes: false
      };
    } catch {
      return { theme: 'light', soundEnabled: true, autoNotes: false };
    }
  }

  function saveSettings(settings) {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  }

  // ==================== 已完成的题目记录 ====================

  function getCompleted() {
    try {
      return new Set(JSON.parse(localStorage.getItem(KEYS.COMPLETED)) || []);
    } catch {
      return new Set();
    }
  }

  function addCompleted(puzzleStr) {
    const completed = getCompleted();
    completed.add(puzzleStr);
    localStorage.setItem(KEYS.COMPLETED, JSON.stringify(Array.from(completed)));
  }

  function isCompleted(puzzleStr) {
    return getCompleted().has(puzzleStr);
  }

  return {
    saveGameState,
    loadGameState,
    clearGameState,
    hasSavedGame,
    getBestTimes,
    saveBestTime,
    formatTime,
    getStats,
    recordCompletion,
    getSettings,
    saveSettings,
    getCompleted,
    addCompleted,
    isCompleted
  };
})();
