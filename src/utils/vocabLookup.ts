import type { SpellingStandard, VocabEntry } from '../types/game';
import { VOCAB_BANK, VOCAB_BY_ID } from '../data/vocabBank';
import { adaptSpelling, getDisplayWord, normalizeAnswer } from './spelling';

export interface GlossaryChipItem {
  key: string;
  en: string;
  vi: string;
  explanation?: string;
  fromVocabBank: boolean;
}

/**
 * Supplementary concise Vietnamese meanings for standalone chart items, jar objects,
 * comparative forms, or distractors that appear inside Mode 1 & Mode 5 questions.
 */
const SUPPLEMENTARY_MEANINGS: Record<string, string> = {
  // Comparatives & sentence words
  greater: 'lớn hơn',
  less: 'nhỏ hơn, ít hơn',
  more: 'nhiều hơn',
  longer: 'dài hơn',
  shorter: 'ngắn hơn',
  heavier: 'nặng hơn',
  lighter: 'nhẹ hơn',
  smaller: 'nhỏ hơn',
  left: 'còn lại',
  number: 'con số',
  numbers: 'các con số',
  'a circle': 'một hình tròn',
  'a sphere': 'một khối cầu',
  'both are impossible': 'cả hai đều không thể',

  // Bar Chart Animals, Fruits, Pets, Seasons & Cookies (Section 3.6)
  lion: 'sư tử',
  crocodile: 'cá sấu',
  hippo: 'hà mã',
  monkey: 'khỉ',
  strawberry: 'dâu tây',
  banana: 'chuối',
  pear: 'quả lê',
  watermelon: 'dưa hấu',
  sheep: 'con cừu',
  horses: 'con ngựa',
  bunnies: 'chú thỏ',
  pigs: 'con heo',
  spring: 'mùa xuân',
  summer: 'mùa hè',
  autumn: 'mùa thu',
  winter: 'mùa đông',
  'choco chip': 'bánh sô-cô-la chip',
  peanut: 'bánh bơ đậu phộng',
  oatmeal: 'bánh yến mạch',
  berry: 'bánh quả mọng',

  // Probability Jar 3D objects
  'red sphere': 'viên bi đỏ',
  'teal circle': 'hình tròn xanh ngọc',
  'teal sphere': 'viên bi xanh ngọc',
  'blue sphere': 'viên bi xanh dương',
  'orange cube': 'khối lập phương cam',
  'green cube': 'khối lập phương xanh lá',
  'red cube': 'khối lập phương đỏ',
  'golden star': 'ngôi sao vàng',
  'coral triangle': 'hình tam giác cam',

  // Mode 6 Listen & Act Lab + Mode 7 Sentence Builder terms
  set: 'chỉnh, đặt',
  show: 'hiển thị, chỉ ra',
  clock: 'đồng hồ',
  "o'clock": 'giờ đúng',
  'half past': 'giờ rưỡi (30 phút)',
  fill: 'đổ đầy, làm đầy',
  water: 'nước',
  jug: 'cái bình / ca đựng',
  'measuring jug': 'ca đong chia vạch',
  pick: 'chọn lấy',
  tap: 'chạm / bấm vào',
  select: 'chọn ra',
  choose: 'lựa chọn',
  pencil: 'bút chì',
  crayon: 'bút sáp màu',
  'longer pencil': 'bút chì dài hơn',
  'shorter pencil': 'bút chì ngắn hơn',
  'longest pencil': 'bút chì dài nhất',
  'shortest crayon': 'bút sáp ngắn nhất',
  'tallest cylinder': 'khối trụ cao nhất',
  'shortest cylinder': 'khối trụ thấp nhất',
  cylinder: 'khối trụ',
  taller: 'cao hơn',
  tallest: 'cao nhất',
  longest: 'dài nhất',
  shortest: 'ngắn nhất',
  straight: 'thẳng',
  closed: 'khép kín',
  faces: 'các mặt (của hình khối)',
  square_faces: 'mặt hình vuông',
  because: 'bởi vì',
  while: 'trong khi / tuy rằng',
  both: 'cả hai',
  then: 'thì (suy luận)',
  if: 'nếu (điều kiện)',
  add: 'cộng thêm',
  picking: 'việc bốc / chọn ra',
  red: 'màu đỏ',
  apples: 'quả táo',
  lions: 'những con sư tử',
  correct: 'đúng, chính xác',
  answer: 'đáp án',
};

function buildSingularCandidates(norm: string): string[] {
  const list = [norm];
  if (norm === 'vertices') list.push('vertex');
  if (norm === 'feet') list.push('foot');
  if (norm === 'inches') list.push('inch');
  if (norm === 'tallies') list.push('tally');
  if (norm.endsWith('ies') && norm.length > 4) {
    list.push(norm.slice(0, -3) + 'y');
  }
  if (norm.endsWith('es') && norm.length > 3) {
    list.push(norm.slice(0, -2));
  }
  if (norm.endsWith('s') && norm.length > 2) {
    list.push(norm.slice(0, -1));
  }
  return list;
}

/**
 * Find matching VocabEntry from VOCAB_BANK (supports US/UK variants, aliases & plurals).
 */
export function findVocabEntryByText(rawText: string): VocabEntry | null {
  const norm = normalizeAnswer(rawText);
  if (!norm) return null;

  const candidates = new Set<string>();
  for (const base of buildSingularCandidates(norm)) {
    candidates.add(base);
    candidates.add(normalizeAnswer(adaptSpelling(base, 'US')));
    candidates.add(normalizeAnswer(adaptSpelling(base, 'UK')));
  }

  for (const entry of VOCAB_BANK) {
    const keys = [
      normalizeAnswer(entry.enUS),
      entry.enUK ? normalizeAnswer(entry.enUK) : '',
      ...(entry.acceptedAliases ?? []).map(normalizeAnswer),
    ].filter(Boolean);

    if (keys.some((k) => candidates.has(k))) {
      return entry;
    }
  }
  return null;
}

/**
 * Resolve any English word/phrase into a clean Vietnamese glossary chip
 * (for Mode 1 4-option comparison, Mode 1 Level 2 typed recall comparison, and Mode 5 full vocabulary bar).
 */
export function lookupGlossaryItem(
  rawWord: string,
  spelling: SpellingStandard
): GlossaryChipItem {
  const displayEn = adaptSpelling(rawWord.trim(), spelling);
  const norm = normalizeAnswer(rawWord);
  const entry = findVocabEntryByText(rawWord);

  if (entry) {
    return {
      key: entry.id,
      en: displayEn,
      vi: entry.vi,
      explanation: entry.explanation,
      fromVocabBank: true,
    };
  }

  const supp =
    SUPPLEMENTARY_MEANINGS[norm] ??
    SUPPLEMENTARY_MEANINGS[normalizeAnswer(adaptSpelling(norm, 'US'))];

  return {
    key: norm || displayEn.toLowerCase(),
    en: displayEn,
    vi: supp ?? 'thuật ngữ toán học',
    fromVocabBank: Boolean(supp),
  };
}

/**
 * Lookup glossary chip directly by vocabId (for Mode 5 vocabIds lists).
 */
export function glossaryFromVocabId(
  vocabId: string,
  spelling: SpellingStandard
): GlossaryChipItem | null {
  const entry = VOCAB_BY_ID[vocabId];
  if (!entry) return null;
  // Skip grouped slash entries like ctx_animals/ctx_fruits when individual chart bars are already listed
  if (entry.id.startsWith('ctx_') && entry.enUS.includes('/')) return null;
  return {
    key: entry.id,
    en: getDisplayWord(entry, spelling),
    vi: entry.vi,
    explanation: entry.explanation,
    fromVocabBank: true,
  };
}
