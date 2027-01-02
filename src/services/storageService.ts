import type {
  GameModeId,
  MasteryStatus,
  PlayerProgress,
  WordProgress,
} from '../types/game';

const STORAGE_KEY = 'math_island_3d_progress_v1';

function todayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysBetween(a: string, b: string): number {
  const da = new Date(a + 'T00:00:00');
  const db = new Date(b + 'T00:00:00');
  return Math.round((db.getTime() - da.getTime()) / (1000 * 60 * 60 * 24));
}

export function createDefaultProgress(): PlayerProgress {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return {
    words: {},
    streakDays: 1,
    lastStudyDate: todayKey(),
    totalRoundsCompleted: 0,
    totalCorrect: 0,
    totalAttempts: 0,
    spelling: 'US',
    curriculumScope: 'all',
    soundEnabled: true,
    speechEnabled: true,
    reducedMotion: Boolean(prefersReduced),
    graphicsQuality: 'high',
    bestScores: {},
  };
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const defaults = createDefaultProgress();
    const merged: PlayerProgress = {
      ...defaults,
      ...parsed,
      words: parsed.words ?? {},
      bestScores: parsed.bestScores ?? {},
    };

    // Update daily streak gracefully
    const today = todayKey();
    if (merged.lastStudyDate) {
      const diff = daysBetween(merged.lastStudyDate, today);
      if (diff === 1) {
        merged.streakDays += 1;
        merged.lastStudyDate = today;
      } else if (diff > 1) {
        merged.streakDays = 1;
        merged.lastStudyDate = today;
      }
    } else {
      merged.lastStudyDate = today;
      merged.streakDays = 1;
    }

    return merged;
  } catch {
    return createDefaultProgress();
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota issues
  }
}

export function getWordMasteryStatus(wp?: WordProgress): MasteryStatus {
  if (!wp || (wp.correct === 0 && wp.wrong === 0)) return 'unseen';
  if (wp.needsReview) return 'reviewing';
  if (wp.correct >= 2 && wp.streak >= 2) return 'mastered';
  return 'reviewing';
}

export function recordWordOutcome(
  progress: PlayerProgress,
  vocabIds: string[],
  isCorrect: boolean
): PlayerProgress {
  const nextWords = { ...progress.words };
  const now = Date.now();

  for (const id of vocabIds) {
    const prev: WordProgress = nextWords[id] ?? {
      correct: 0,
      wrong: 0,
      streak: 0,
      lastSeen: 0,
      needsReview: false,
    };

    if (isCorrect) {
      const nextStreak = prev.streak + 1;
      nextWords[id] = {
        correct: prev.correct + 1,
        wrong: prev.wrong,
        streak: nextStreak,
        lastSeen: now,
        // Clear review flag once answered correctly twice in a row (or once if previously reviewed)
        needsReview: prev.needsReview ? nextStreak < 1 : false,
      };
    } else {
      nextWords[id] = {
        correct: prev.correct,
        wrong: prev.wrong + 1,
        streak: 0,
        lastSeen: now,
        needsReview: true,
      };
    }
  }

  return {
    ...progress,
    words: nextWords,
    totalCorrect: progress.totalCorrect + (isCorrect ? 1 : 0),
    totalAttempts: progress.totalAttempts + 1,
    lastStudyDate: todayKey(),
  };
}

export function recordRoundFinished(
  progress: PlayerProgress,
  mode: GameModeId,
  score: number
): PlayerProgress {
  const prevBest = progress.bestScores[mode] ?? 0;
  return {
    ...progress,
    totalRoundsCompleted: progress.totalRoundsCompleted + 1,
    bestScores: {
      ...progress.bestScores,
      [mode]: Math.max(prevBest, score),
    },
  };
}

export function computeMasteryPercent(
  progress: PlayerProgress,
  totalVocabCount: number
): number {
  if (totalVocabCount <= 0) return 0;
  let scoreSum = 0;
  for (const wp of Object.values(progress.words)) {
    const status = getWordMasteryStatus(wp);
    if (status === 'mastered') scoreSum += 1;
    else if (status === 'reviewing') scoreSum += 0.4;
  }
  return Math.min(100, Math.round((scoreSum / totalVocabCount) * 100));
}

export function getReviewQueueIds(progress: PlayerProgress): string[] {
  return Object.entries(progress.words)
    .filter(([, wp]) => wp.needsReview)
    .sort((a, b) => b[1].wrong - a[1].wrong || b[1].lastSeen - a[1].lastSeen)
    .map(([id]) => id);
}
