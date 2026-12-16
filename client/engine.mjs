export const ROUNDS = [
  { id: 1, title: "Pattern Master", type: "pattern", reward: 2, difficulty: "Easy", brief: "Read the signal hidden inside evolving sequences." },
  { id: 2, title: "The Number Code", type: "number", reward: 2, difficulty: "Easy", brief: "Break mathematical locks before the chamber seals." },
  { id: 3, title: "Memory Vault", type: "memory", reward: 2, difficulty: "Medium", brief: "Study a volatile vault, then reconstruct what vanished." },
  { id: 4, title: "The Missing Piece", type: "deduction", reward: 2, difficulty: "Medium", brief: "Test testimony and isolate the only consistent answer." },
  { id: 5, title: "Territory Matrix", type: "territory", reward: 2, difficulty: "Medium", brief: "Control a numeric grid by balancing position and value." },
  { id: 6, title: "Resource Gambit", type: "resource", reward: 2, difficulty: "Hard", brief: "Allocate a limited energy reserve across competing systems." },
  { id: 7, title: "The Secret Room", type: "room", reward: 2, difficulty: "Hard", brief: "Search the chamber and combine its concealed evidence." },
  { id: 8, title: "The Final Game", type: "final", reward: 0, difficulty: "Final", brief: "Memorize an expanding matrix and recover the only hidden pair matching the target." }
];

export const ACHIEVEMENTS = {
  first: ["First Blood", "Complete the opening round."],
  perfect: ["Perfect Mind", "Finish a round without a mistake."],
  speed: ["Speed Demon", "Finish a round in under 45 seconds."],
  observer: ["Sharp Observer", "Escape the Secret Room."],
  strategy: ["Strategic Mind", "Complete the Territory Puzzle efficiently."],
  pieces: ["Master of Pieces", "Hold at least 12 pieces."],
  survivor: ["The Survivor", "Complete the challenge."]
};

export function newGame(name = "Player") {
  return { version: 1, name: String(name).trim() || "Player", pieces: 1, currentRound: 1, completed: [], skipped: [], achievements: [], history: [], settings: { sound: true, reducedMotion: false }, startedAt: Date.now() };
}

export function transact(state, amount, reason, id = `${Date.now()}-${Math.random()}`) {
  if (!Number.isInteger(amount) || !reason) throw new Error("Invalid transaction");
  if (state.history.some(x => x.id === id)) return state;
  if (state.pieces + amount < 0) throw new Error("Insufficient pieces");
  return { ...state, pieces: state.pieces + amount, history: [...state.history, { id, amount, reason, at: Date.now() }] };
}

export function completeRound(state, roundId, stats) {
  if (state.completed.includes(roundId)) return state;
  if (roundId !== state.currentRound && !(state.skipped ?? []).includes(roundId)) throw new Error("Round is locked");
  const round = ROUNDS[roundId - 1];
  let reward = round.reward;
  if (stats.skippedStages > 0) {
    reward = stats.correct > 0 ? Math.floor(round.reward / 2) : 0;
  }
  let next = reward ? transact(state, reward, `${round.title} reward`, `round-${roundId}-reward`) : state;
  const earned = [];
  if (roundId === 1) earned.push("first");
  if (!stats.mistakes) earned.push("perfect");
  if (stats.seconds < 45) earned.push("speed");
  if (roundId === 5 && stats.mistakes <= 1) earned.push("strategy");
  if (roundId === 7) earned.push("observer");
  if (next.pieces >= 12) earned.push("pieces");
  if (roundId === 8) earned.push("survivor");
  const { scores: _legacyScores, ...stateWithoutScores } = next;
  next = { ...stateWithoutScores, completed: [...next.completed, roundId], skipped: (next.skipped ?? []).filter(id => id !== roundId), currentRound: Math.max(next.currentRound, Math.min(8, roundId + 1)), achievements: [...new Set([...next.achievements, ...earned])], lastReward: reward };
  return next;
}

export function skipRound(state, roundId) {
  if (state.completed.includes(roundId)) return state;
  if ((state.skipped ?? []).includes(roundId)) return state;
  if (roundId !== state.currentRound) throw new Error("Round is locked");
  return { ...state, skipped: [...new Set([...(state.skipped ?? []), roundId])], currentRound: Math.min(8, roundId + 1) };
}

export function buyHint(state, roundId, cost = 1) {
  return transact(state, -cost, `Hint purchased in Round ${roundId}`);
}

export function actionCost(isReplay, normalCost) {
  if (!Number.isInteger(normalCost) || normalCost < 0) throw new Error("Invalid action cost");
  return isReplay ? 0 : normalCost;
}

export function isEliminated(state) {
  return Boolean(state) && state.pieces === 0;
}

export function seeded(seed) {
  let value = seed >>> 0;
  return () => ((value = (value * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function patternPuzzle(seed = Date.now()) {
  const rand = seeded(seed); const start = 2 + Math.floor(rand() * 5); const step = 2 + Math.floor(rand() * 4);
  const sequence = Array.from({ length: 5 }, (_, i) => start + i * step);
  return { prompt: `${sequence.join(" · ")} · ?`, answer: start + 5 * step, hint: `The distance between neighbors never changes: ${step}.` };
}

export function numberPuzzle(seed = Date.now()) {
  const rand = seeded(seed); const a = 2 + Math.floor(rand() * 7); const b = 3 + Math.floor(rand() * 8);
  return { prompt: `If ◆ = ${a} and ◇ = ${b}, what is ◆ × ◇ + ◆?`, answer: a * b + a, hint: "Multiply before adding the final diamond value." };
}

export function gameSaveKey(username) {
  return username ? "devils-challenge-save:" + username.toLowerCase() : "devils-challenge-save";
}
export function saveGame(storage, state, username) { storage.setItem(gameSaveKey(username), JSON.stringify(state)); }
export function loadGame(storage, username) { try { const raw = storage.getItem(gameSaveKey(username)); return raw ? JSON.parse(raw) : null; } catch { return null; } }
