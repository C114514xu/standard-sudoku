/**
 * 联网题库模块
 * 在线 API 不可用时自动使用本地引擎生成新题目
 * 本地生成 = 无限题库 + 永远可用
 */

const SudokuAPI = (() => {
  // 多个在线 API 地址（冗余容错）
  const API_URLS = [
    'https://sudoku-api.vercel.app/api/dosuku',
    'https://www.youdosudoku.com/api/'
  ];

  /**
   * 尝试从在线 API 获取题目
   */
  async function tryFetchFromAPI(url) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(url, { signal: controller.signal, cache: 'no-cache' });
      clearTimeout(timeoutId);

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const data = await response.json();

      // dosuku 格式
      if (data.newboard && data.newboard.grids && data.newboard.grids[0]) {
        const gridData = data.newboard.grids[0];
        const puzzleGrid = gridData.value;
        const solutionGrid = gridData.solution;
        const diffMap = { Easy: 'easy', Medium: 'medium', Hard: 'hard', Expert: 'expert' };

        let puzzleStr = '', solutionStr = '';
        for (let r = 0; r < 9; r++) {
          for (let c = 0; c < 9; c++) {
            puzzleStr += puzzleGrid[r][c] || 0;
            solutionStr += solutionGrid[r][c];
          }
        }
        return {
          puzzle: puzzleStr, solution: solutionStr,
          difficulty: diffMap[gridData.difficulty] || 'medium', source: 'online'
        };
      }

      // youdosudoku 格式
      if (data.puzzle && data.solution) {
        return {
          puzzle: data.puzzle, solution: data.solution,
          difficulty: (data.difficulty || 'medium').toLowerCase(),
          source: 'online'
        };
      }

      throw new Error('无法识别的响应格式');
    } catch (error) {
      clearTimeout(timeoutId);
      return null;
    }
  }

  /**
   * 从任一在线 API 获取题目，全部失败返回 null
   */
  async function fetchOnlinePuzzle() {
    for (const url of API_URLS) {
      const result = await tryFetchFromAPI(url);
      if (result) return result;
    }
    return null;
  }

  /**
   * 本地动态生成题目（永远可用的备选方案）
   */
  function generateLocalPuzzle(difficulty) {
    const result = SudokuCore.generatePuzzle(difficulty);
    return {
      puzzle: result.puzzle,
      solution: result.solution,
      difficulty: result.difficulty,
      source: 'local'
    };
  }

  /**
   * 获取题目：
   * 1. 优先尝试在线 API
   * 2. 在线 API 失败 → 本地动态生成全新题目
   * 3. 本地生成失败 → 离线题库（极罕见）
   */
  async function getPuzzle(difficulty, preferOnline = false) {
    if (preferOnline) {
      const online = await fetchOnlinePuzzle();
      if (online) return online;
      // API 不可用，本地生成
      return generateLocalPuzzle(difficulty);
    }

    // 默认：30% 概率尝试在线 + 70% 直接本地生成（避免等待）
    if (Math.random() < 0.3) {
      const online = await fetchOnlinePuzzle();
      if (online) return online;
    }

    // 一半概率本地生成，一半概率离线题库（保证多样性）
    if (Math.random() < 0.5) {
      return generateLocalPuzzle(difficulty);
    } else {
      const data = PuzzleBank.getRandom(difficulty);
      return { puzzle: data.puzzle, solution: data.solution, difficulty, source: 'offline' };
    }
  }

  /**
   * 获取每日挑战题目（基于本地日期固定选题，确保可玩）
   */
  async function getDailyPuzzle() {
    // 先尝试在线
    const online = await fetchOnlinePuzzle();
    if (online) {
      online.dailyDate = new Date().toDateString();
      return online;
    }

    // 离线每日：用日期种子从题库选取
    const daily = PuzzleBank.getDaily();
    return { ...daily, source: 'offline' };
  }

  /**
   * 强制联网获取（不回退）
   */
  async function getOnlineOnly() {
    return await fetchOnlinePuzzle();
  }

  return {
    fetchOnlinePuzzle,
    getPuzzle,
    getDailyPuzzle,
    getOnlineOnly,
    generateLocalPuzzle
  };
})();
