import type { CurriculumScope, CurriculumTag, SpellingStandard, VocabEntry } from '../types/game';

const US_UK_PAIRS: [string, string][] = [
  ['centimeters', 'centimetres'],
  ['centimeter', 'centimetre'],
  ['decimeters', 'decimetres'],
  ['decimeter', 'decimetre'],
  ['kilometers', 'kilometres'],
  ['kilometer', 'kilometre'],
  ['milliliters', 'millilitres'],
  ['milliliter', 'millilitre'],
  ['meters', 'metres'],
  ['meter', 'metre'],
  ['liters', 'litres'],
  ['liter', 'litre'],
  ['colors', 'colours'],
  ['color', 'colour'],
  ['favorite', 'favourite'],
];

/**
 * Convert a phrase or word cleanly to US or UK English spelling
 * while preserving capitalization.
 */
export function adaptSpelling(text: string, standard: SpellingStandard): string {
  let result = text;
  for (const [us, uk] of US_UK_PAIRS) {
    const from = standard === 'UK' ? us : uk;
    const to = standard === 'UK' ? uk : us;
    const regex = new RegExp(`\\b${from}\\b`, 'gi');
    result = result.replace(regex, (match) => {
      if (match === match.toUpperCase()) return to.toUpperCase();
      if (match[0] === match[0].toUpperCase()) {
        return to[0].toUpperCase() + to.slice(1);
      }
      return to;
    });
  }
  return result;
}

export function getDisplayWord(entry: VocabEntry, standard: SpellingStandard): string {
  if (standard === 'UK' && entry.enUK) return entry.enUK;
  return adaptSpelling(entry.enUS, standard);
}

/** Normalize user typing for forgiving math-vocab comparison */
export function normalizeAnswer(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:'"()]/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Check whether user typed answer matches any accepted variant (case-insensitive,
 * automatically accepts both US & UK spelling equivalents!).
 */
export function matchesAnyVariant(
  userInput: string,
  primaryAnswers: string[],
  extraAliases: string[] = []
): boolean {
  const norm = normalizeAnswer(userInput);
  if (!norm) return false;

  const candidates = new Set<string>();
  for (const raw of [...primaryAnswers, ...extraAliases]) {
    const base = normalizeAnswer(raw);
    candidates.add(base);
    candidates.add(normalizeAnswer(adaptSpelling(raw, 'US')));
    candidates.add(normalizeAnswer(adaptSpelling(raw, 'UK')));
    // Allow singular/plural minor match for unit measurements or hyphens -> space
    candidates.add(base.replace(/-/g, ' '));
  }

  return candidates.has(norm) || candidates.has(norm.replace(/-/g, ' '));
}

export function matchesVocabEntry(userInput: string, entry: VocabEntry): boolean {
  const primaries = [entry.enUS];
  if (entry.enUK) primaries.push(entry.enUK);
  return matchesAnyVariant(userInput, primaries, entry.acceptedAliases ?? []);
}

/**
 * Build a progressive letter-slot hint like "p _ _ _ _ _ _ _ _" for Falling Words Level 2
 * or Fill-in-the-Blank Level 2 Hint.
 */
export function buildMaskedHint(word: string, revealCount = 1): string {
  let lettersRevealed = 0;
  return word
    .split('')
    .map((ch) => {
      if (ch === ' ') return '  ';
      if (ch === '-') return '-';
      if (lettersRevealed < revealCount) {
        lettersRevealed++;
        return ch;
      }
      return '_';
    })
    .join(' ');
}

export function matchesCurriculumScope(
  tags: CurriculumTag[],
  scope: CurriculumScope
): boolean {
  if (scope === 'all') return true;
  return tags.includes(scope);
}

export const CURRICULUM_LABELS: Record<CurriculumScope, { short: string; full: string }> = {
  all: { short: 'Tất cả', full: 'Toàn bộ tài liệu' },
  grade1: { short: 'Lớp 1', full: 'Lớp 1 (Chương 2)' },
  grade2: { short: 'Lớp 2 CT 2018', full: 'Lớp 2 chuẩn CT GDPT 2018' },
  extended: { short: 'Mở rộng & L3', full: 'Mở rộng (Phiếu bài tập & Lớp 3)' },
};

export const STRAND_LABELS: Record<string, { en: string; vi: string; color: string }> = {
  numbers_ops: {
    en: 'Numbers & Operations',
    vi: 'Số & Phép tính',
    color: '#0d8291',
  },
  geometry: {
    en: 'Geometry',
    vi: 'Hình học',
    color: '#f2643d',
  },
  measurement_time: {
    en: 'Measurement & Time',
    vi: 'Đo lường & Thời gian',
    color: '#2ca86e',
  },
  data_prob: {
    en: 'Data & Probability',
    vi: 'Thống kê & Xác suất',
    color: '#e89b14',
  },
};
