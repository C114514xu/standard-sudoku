/**
 * 数独核心逻辑模块
 * 包含：棋盘管理、求解器、生成器、验证器
 */
const SudokuCore = (() => {
  const SIZE = 9;
  const BOX_SIZE = 3;

  // ==================== 工具函数 ====================

  /** 将 81 字符字符串转为二维数组 */
  function parsePuzzle(str) {
    if (str.length !== 81) throw new Error('题目字符串必须为81个字符');
    const grid = [];
    for (let r = 0; r < SIZE; r++) {
      grid[r] = [];
      for (let c = 0; c < SIZE; c++) {
        grid[r][c] = parseInt(str[r * SIZE + c]) || 0;
      }
    }
    return grid;
  }

  /** 将二维数组转为81字符字符串 */
  function serializeGrid(grid) {
    let str = '';
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        str += grid[r][c] || 0;
      }
    }
    return str;
  }

  /** 深拷贝二维数组 */
  function cloneGrid(grid) {
    return grid.map(row => [...row]);
  }

  /** 获取某个格子所在的宫号(0-8) */
  function getBoxIndex(row, col) {
    return Math.floor(row / BOX_SIZE) * BOX_SIZE + Math.floor(col / BOX_SIZE);
  }

  // ==================== 验证器 ====================

  /** 检查在 (row,col) 放置 num 是否合法 */
  function isValid(grid, row, col, num) {
    if (num === 0) return true;

    // 检查行
    for (let c = 0; c < SIZE; c++) {
      if (c !== col && grid[row][c] === num) return false;
    }

    // 检查列
    for (let r = 0; r < SIZE; r++) {
      if (r !== row && grid[r][col] === num) return false;
    }

    // 检查宫
    const boxRow = Math.floor(row / BOX_SIZE) * BOX_SIZE;
    const boxCol = Math.floor(col / BOX_SIZE) * BOX_SIZE;
    for (let r = boxRow; r < boxRow + BOX_SIZE; r++) {
      for (let c = boxCol; c < boxCol + BOX_SIZE; c++) {
        if ((r !== row || c !== col) && grid[r][c] === num) return false;
      }
    }

    return true;
  }

  /** 检查整个棋盘是否有冲突，返回冲突的格子集合 */
  function findConflicts(grid) {
    const conflicts = new Set();

    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const num = grid[r][c];
        if (num === 0) continue;

        // 检查行
        for (let cc = 0; cc < SIZE; cc++) {
          if (cc !== c && grid[r][cc] === num) {
            conflicts.add(`${r},${c}`);
            conflicts.add(`${r},${cc}`);
          }
        }

        // 检查列
        for (let rr = 0; rr < SIZE; rr++) {
          if (rr !== r && grid[rr][c] === num) {
            conflicts.add(`${r},${c}`);
            conflicts.add(`${rr},${c}`);
          }
        }

        // 检查宫
        const boxRow = Math.floor(r / BOX_SIZE) * BOX_SIZE;
        const boxCol = Math.floor(c / BOX_SIZE) * BOX_SIZE;
        for (let rr = boxRow; rr < boxRow + BOX_SIZE; rr++) {
          for (let cc = boxCol; cc < boxCol + BOX_SIZE; cc++) {
            if ((rr !== r || cc !== c) && grid[rr][cc] === num) {
              conflicts.add(`${r},${c}`);
              conflicts.add(`${rr},${cc}`);
            }
          }
        }
      }
    }

    return conflicts;
  }

  /** 检查棋盘是否全部填满且正确 */
  function isComplete(grid) {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (grid[r][c] === 0) return false;
        if (!isValid(grid, r, c, grid[r][c])) return false;
      }
    }
    return true;
  }

  // ==================== 求解器（回溯算法）====================

  /** 找到第一个空格子 */
  function findEmpty(grid) {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (grid[r][c] === 0) return [r, c];
      }
    }
    return null;
  }

  /** 求解数独，返回求解后的棋盘，无解返回 null */
  function solve(grid) {
    const copy = cloneGrid(grid);
    const empty = findEmpty(copy);
    if (!empty) return copy; // 已经满了

    const [row, col] = empty;
    const candidates = shuffleArray([1, 2, 3, 4, 5, 6, 7, 8, 9]);

    for (const num of candidates) {
      if (isValid(copy, row, col, num)) {
        copy[row][col] = num;
        const result = solve(copy);
        if (result) return result;
        copy[row][col] = 0;
      }
    }

    return null;
  }

  /** 获取某个格子的候选数 */
  function getCandidates(grid, row, col) {
    if (grid[row][col] !== 0) return [];
    const candidates = [];
    for (let num = 1; num <= 9; num++) {
      if (isValid(grid, row, col, num)) {
        candidates.push(num);
      }
    }
    return candidates;
  }

  // ==================== 生成器 ====================

  /** Fisher-Yates 洗牌 */
  function shuffleArray(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /** 生成一个完整的数独盘面 */
  function generateFullGrid() {
    const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));

    function fill(grid) {
      const empty = findEmpty(grid);
      if (!empty) return true;

      const [row, col] = empty;
      const candidates = shuffleArray([1, 2, 3, 4, 5, 6, 7, 8, 9]);

      for (const num of candidates) {
        if (isValid(grid, row, col, num)) {
          grid[row][col] = num;
          if (fill(grid)) return true;
          grid[row][col] = 0;
        }
      }
      return false;
    }

    fill(grid);
    return grid;
  }

  /** 根据难度从完整盘面挖空生成题目 */
  function generatePuzzle(difficulty) {
    const fullGrid = generateFullGrid();
    const puzzle = cloneGrid(fullGrid);

    // 不同难度的挖空数量
    const cluesMap = {
      easy: 40,    // 保留约40个提示数
      medium: 32,  // 保留约32个
      hard: 27,    // 保留约27个
      expert: 22   // 保留约22个
    };

    const targetClues = cluesMap[difficulty] || 32;
    const cellsToRemove = 81 - targetClues;

    // 随机移除格子
    const positions = shuffleArray(
      Array.from({ length: 81 }, (_, i) => [Math.floor(i / SIZE), i % SIZE])
    );

    let removed = 0;
    for (const [r, c] of positions) {
      if (removed >= cellsToRemove) break;

      const backup = puzzle[r][c];
      puzzle[r][c] = 0;

      // 检查唯一解
      if (hasUniqueSolution(puzzle)) {
        removed++;
      } else {
        puzzle[r][c] = backup;
      }
    }

    return {
      puzzle: serializeGrid(puzzle),
      solution: serializeGrid(fullGrid),
      difficulty
    };
  }

  /** 检查是否有唯一解（通过计数求解路径，最多数到2） */
  function hasUniqueSolution(grid) {
    let count = 0;
    const copy = cloneGrid(grid);

    function countSolutions(g) {
      if (count > 1) return;
      const empty = findEmpty(g);
      if (!empty) {
        count++;
        return;
      }
      const [row, col] = empty;
      for (let num = 1; num <= 9; num++) {
        if (isValid(g, row, col, num)) {
          g[row][col] = num;
          countSolutions(g);
          g[row][col] = 0;
          if (count > 1) return;
        }
      }
    }

    countSolutions(copy);
    return count === 1;
  }

  // ==================== 游戏状态管理 ====================

  /** 创建新游戏状态 */
  function createGameState(puzzleStr, solutionStr, difficulty) {
    const puzzle = parsePuzzle(puzzleStr);
    const solution = parsePuzzle(solutionStr);
    const playerGrid = cloneGrid(puzzle);
    const notes = Array.from({ length: SIZE }, () =>
      Array.from({ length: SIZE }, () => new Set())
    );

    return {
      puzzle,          // 原始题目（只读）
      solution,        // 完整答案
      playerGrid,      // 玩家当前填入的数字
      notes,           // 笔记/铅笔标记
      difficulty,
      puzzleStr,
      solutionStr,
      selectedCell: null,  // { row, col }
      history: [],     // 操作历史 [{ row, col, oldVal, newVal, oldNotes }]
      historyIndex: -1,
      hintsUsed: 0,
      isPaused: false,
      startTime: Date.now(),
      elapsedTime: 0
    };
  }

  /** 执行移动（填入数字或擦除）*/
  function makeMove(state, row, col, num, isNoteMode) {
    if (state.puzzle[row][col] !== 0) return false; // 不能修改原始数字

    const oldVal = state.playerGrid[row][col];
    const oldNotes = new Set(state.notes[row][col]);

    // 清理历史（如果撤销后又做了新操作）
    if (state.historyIndex < state.history.length - 1) {
      state.history = state.history.slice(0, state.historyIndex + 1);
    }

    if (isNoteMode) {
      if (num === 0) {
        // 擦除笔记
        state.notes[row][col].clear();
      } else {
        if (state.notes[row][col].has(num)) {
          state.notes[row][col].delete(num);
        } else {
          state.notes[row][col].add(num);
        }
      }
      if (state.playerGrid[row][col] !== 0) {
        state.playerGrid[row][col] = 0;
      }
    } else {
      // 清除该格笔记
      state.notes[row][col].clear();
      state.playerGrid[row][col] = num;
    }

    // 记录操作历史
    state.history.push({
      row, col,
      oldVal,
      newVal: state.playerGrid[row][col],
      oldNotes,
      newNotes: new Set(state.notes[row][col])
    });
    state.historyIndex = state.history.length - 1;

    return true;
  }

  /** 撤销 */
  function undo(state) {
    if (state.historyIndex < 0) return false;

    const action = state.history[state.historyIndex];
    state.playerGrid[action.row][action.col] = action.oldVal;
    state.notes[action.row][action.col] = action.oldNotes;
    state.historyIndex--;
    return true;
  }

  /** 重做 */
  function redo(state) {
    if (state.historyIndex >= state.history.length - 1) return false;

    state.historyIndex++;
    const action = state.history[state.historyIndex];
    state.playerGrid[action.row][action.col] = action.newVal;
    state.notes[action.row][action.col] = action.newNotes;
    return true;
  }

  /** 获取提示：返回 { row, col, num } */
  function getHint(state) {
    // 找一个空格子填入正确答案
    const empties = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (state.playerGrid[r][c] === 0 || state.playerGrid[r][c] !== state.solution[r][c]) {
          empties.push([r, c]);
        }
      }
    }

    if (empties.length === 0) return null;

    // 优先找有候选数最少的
    empties.sort((a, b) => {
      const ca = getCandidates(state.playerGrid, a[0], a[1]);
      const cb = getCandidates(state.playerGrid, b[0], b[1]);
      return ca.length - cb.length;
    });

    const [row, col] = empties[0];
    const num = state.solution[row][col];

    // 清除笔记
    state.notes[row][col].clear();
    state.playerGrid[row][col] = num;

    // 记录历史
    if (state.historyIndex < state.history.length - 1) {
      state.history = state.history.slice(0, state.historyIndex + 1);
    }
    state.history.push({
      row, col,
      oldVal: 0,
      newVal: num,
      oldNotes: new Set(),
      newNotes: new Set()
    });
    state.historyIndex = state.history.length - 1;
    state.hintsUsed++;

    return { row, col, num };
  }

  /** 自动填笔记（填充所有可能的候选数） */
  function autoNotes(state) {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        state.notes[r][c].clear();
        if (state.playerGrid[r][c] === 0) {
          const candidates = getCandidates(state.playerGrid, r, c);
          candidates.forEach(n => state.notes[r][c].add(n));
        }
      }
    }
  }

  return {
    SIZE,
    BOX_SIZE,
    parsePuzzle,
    serializeGrid,
    cloneGrid,
    isValid,
    findConflicts,
    isComplete,
    solve,
    getCandidates,
    generateFullGrid,
    generatePuzzle,
    createGameState,
    makeMove,
    undo,
    redo,
    getHint,
    autoNotes,
    getBoxIndex
  };
})();

// 导出到全局
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SudokuCore;
}
