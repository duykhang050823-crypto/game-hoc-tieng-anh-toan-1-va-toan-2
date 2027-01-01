export type SpellingStandard = 'US' | 'UK';

export type CurriculumTag = 'grade1' | 'grade2' | 'extended';
export type CurriculumScope = 'all' | CurriculumTag;

export type GameModeId =
  | 'hub'
  | 'fill-blank'
  | 'falling-words'
  | 'visual-match'
  | 'category-sorter'
  | 'chart-prob-tf';

export type KnowledgeStrand =
  | 'numbers_ops'
  | 'geometry'
  | 'measurement_time'
  | 'data_prob';

export type OperationFamily =
  | 'addition'
  | 'subtraction'
  | 'multiplication'
  | 'division';

export type VocabCategory =
  | 'ch1_overview'
  | 'ch2_grade1'
  | 'ch3_review_ops'
  | 'ch3_mul_div'
  | 'ch3_numbers_1000'
  | 'ws_geometry'
  | 'ws_measurement'
  | 'ws_data_prob'
  | 'ws_commands'
  | 'ws_context';

export type VisualCueType =
  | 'cube'
  | 'rectangular_prism'
  | 'sphere'
  | 'circle'
  | 'semicircle'
  | 'triangle'
  | 'square'
  | 'rectangle'
  | 'quadrilateral'
  | 'trapezoid'
  | 'oval'
  | 'crescent'
  | 'kite'
  | 'star'
  | 'heart'
  | 'arrow'
  | 'cross'
  | 'pie'
  | 'line_segment'
  | 'broken_lines'
  | 'line'
  | 'point'
  | 'clock'
  | 'ruler'
  | 'beaker'
  | 'scale'
  | 'bar_chart'
  | 'tally'
  | 'prob_jar'
  | 'plus'
  | 'minus'
  | 'times'
  | 'divide'
  | 'equals'
  | 'greater'
  | 'less'
  | 'fraction_half'
  | 'fraction_third'
  | 'fraction_fourth'
  | 'number';

export interface VocabEntry {
  id: string;
  enUS: string;
  enUK?: string;
  acceptedAliases?: string[];
  vi: string;
  chapter: VocabCategory;
  curriculum: CurriculumTag[];
  strand: KnowledgeStrand;
  operationFamily?: OperationFamily;
  sourceRef: string;
  explanation: string;
  exampleEn?: string;
  visualCue?: VisualCueType;
  visualLabel?: string;
  fallingTier?: 1 | 2 | 3;
  errataNote?: string;
}

export interface SentenceQuestion {
  id: string;
  /** Sentence with ___ markers for each blank (1 or 2 blanks) */
  templateUS: string;
  templateUK?: string;
  /** Primary answer(s) in order of blanks */
  answersUS: string[];
  answersUK?: string[];
  /** Extra accepted answers per blank index */
  acceptedPerBlank?: string[][];
  /** Distractor words for Level 1 Word Bank */
  distractorsUS: string[];
  distractorsUK?: string[];
  /** Vietnamese meaning of the completed math statement */
  viTranslation: string;
  /** Short task-level pedagogical feedback when answered wrong */
  feedback: string;
  /** Related vocab IDs for Spaced Retrieval tracking */
  vocabIds: string[];
  /** Frame group / topic label */
  topic:
    | 'sentence_frame'
    | 'operations'
    | 'geometry'
    | 'measurement'
    | 'data_prob'
    | 'numbers';
  curriculum: CurriculumTag[];
  /** 1.3.viii frame index if applicable */
  frameIndex?: 1 | 2 | 3 | 4 | 5 | 6;
}

export interface ChartQuestion {
  id: string;
  kind: 'bar_chart';
  titleEn: string;
  titleVi: string;
  questionEn: string;
  questionVi: string;
  bars: { label: string; value: number; color: string }[];
  options: string[];
  correctIndex: number;
  feedback: string;
  vocabIds: string[];
  curriculum: CurriculumTag[];
}

export interface ProbabilityJarItem {
  shape: 'sphere' | 'star' | 'cube' | 'triangle';
  color: string;
  count: number;
  label: string;
}

export interface ProbabilityQuestion {
  id: string;
  kind: 'probability_jar';
  promptEn: string;
  promptVi: string;
  jarContents: ProbabilityJarItem[];
  targetDescription: string;
  options: string[];
  correctIndex: number;
  feedback: string;
  vocabIds: string[];
  curriculum: CurriculumTag[];
}

export interface TrueFalseQuestion {
  id: string;
  kind: 'true_false';
  statementUS: string;
  statementUK?: string;
  statementVi: string;
  isTrue: boolean;
  visualCue?: VisualCueType;
  visualFormula?: string;
  feedback: string;
  vocabIds: string[];
  curriculum: CurriculumTag[];
}

export type Mode5Question = ChartQuestion | ProbabilityQuestion | TrueFalseQuestion;

export type MasteryStatus = 'unseen' | 'reviewing' | 'mastered';

export interface WordProgress {
  correct: number;
  wrong: number;
  streak: number;
  lastSeen: number;
  needsReview: boolean;
}

export interface PlayerProgress {
  words: Record<string, WordProgress>;
  streakDays: number;
  lastStudyDate: string; // YYYY-MM-DD
  totalRoundsCompleted: number;
  totalCorrect: number;
  totalAttempts: number;
  spelling: SpellingStandard;
  curriculumScope: CurriculumScope;
  soundEnabled: boolean;
  speechEnabled: boolean;
  reducedMotion: boolean;
  bestScores: Partial<Record<GameModeId, number>>;
}

export interface RoundSummaryData {
  mode: GameModeId;
  modeTitle: string;
  correctCount: number;
  totalCount: number;
  score: number;
  maxCombo: number;
  missedVocabIds: string[];
  durationSec: number;
}
