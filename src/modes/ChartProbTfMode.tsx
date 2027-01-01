import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, BookMarked, Check, FlaskConical, Sparkles, Volume2, X } from 'lucide-react';
import type {
  CurriculumScope,
  Mode5Question,
  RoundSummaryData,
  SpellingStandard,
} from '../types/game';
import { MODE5_BANK } from '../data/chartProbBank';
import { adaptSpelling, matchesCurriculumScope, normalizeAnswer } from '../utils/spelling';
import {
  glossaryFromVocabId,
  lookupGlossaryItem,
  type GlossaryChipItem,
} from '../utils/vocabLookup';
import { audioService } from '../services/audioService';
import type { MathIslandEngine } from '../engine/MathIslandEngine';
import { TaskFeedbackBanner } from '../components/GameOverlays';

interface ChartProbTfModeProps {
  engine: MathIslandEngine | null;
  spelling: SpellingStandard;
  curriculumScope: CurriculumScope;
  isPaused: boolean;
  roundKey: number;
  onRecordWords: (vocabIds: string[], isCorrect: boolean) => void;
  onCompleteRound: (summary: RoundSummaryData) => void;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Collects ALL key vocabulary items appearing in a Mode 5 question:
 * - Bar Chart: all 4 chart items + chart/comparison math terms
 * - Probability Jar: all probability options + jar 3D object types + probability terms
 * - True / False: all core math terms appearing in the statement
 */
function buildQuestionGlossary(
  q: Mode5Question,
  spelling: SpellingStandard
): GlossaryChipItem[] {
  const items: GlossaryChipItem[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: GlossaryChipItem | null) => {
    if (!item) return;
    const norm = normalizeAnswer(item.en);
    if (!norm || /^\d+$/.test(norm) || seen.has(norm)) return;
    seen.add(norm);
    items.push(item);
  };

  if (q.kind === 'bar_chart') {
    // 1. All 4 bar objects (e.g., Lion, Crocodile, Hippo, Monkey)
    for (const bar of q.bars) {
      pushUnique(lookupGlossaryItem(bar.label, spelling));
    }
    // 2. All math/data terms from vocabIds
    for (const id of q.vocabIds) {
      pushUnique(glossaryFromVocabId(id, spelling));
    }
  } else if (q.kind === 'probability_jar') {
    // 1. All probability choices shown (Certain, Likely, Equal probability, Unlikely, Impossible...)
    for (const opt of q.options) {
      pushUnique(lookupGlossaryItem(opt, spelling));
    }
    // 2. Jar contents (e.g., Red sphere, Golden star...)
    for (const content of q.jarContents) {
      pushUnique(lookupGlossaryItem(content.label, spelling));
    }
    // 3. Remaining probability vocabulary from vocabIds
    for (const id of q.vocabIds) {
      pushUnique(glossaryFromVocabId(id, spelling));
    }
  } else {
    // True / False: core math vocabulary in the statement
    for (const id of q.vocabIds) {
      pushUnique(glossaryFromVocabId(id, spelling));
    }
  }

  return items;
}

export const ChartProbTfMode: React.FC<ChartProbTfModeProps> = ({
  engine,
  spelling,
  curriculumScope,
  isPaused,
  roundKey,
  onRecordWords,
  onCompleteRound,
}) => {
  // Build a balanced alternating 9-question round: 3 Bar Charts + 3 Probability Jars + 3 True/False
  const questions = useMemo<Mode5Question[]>(() => {
    const filterPool = (kind: Mode5Question['kind']) => {
      const scoped = MODE5_BANK.filter(
        (q) => q.kind === kind && matchesCurriculumScope(q.curriculum, curriculumScope)
      );
      const all = MODE5_BANK.filter((q) => q.kind === kind);
      return shuffle(scoped.length >= 3 ? scoped : all).slice(0, 3);
    };

    const charts = filterPool('bar_chart');
    const probs = filterPool('probability_jar');
    const tfs = filterPool('true_false');
    const interleaved: Mode5Question[] = [];
    for (let i = 0; i < 3; i++) {
      if (charts[i]) interleaved.push(charts[i]);
      if (probs[i]) interleaved.push(probs[i]);
      if (tfs[i]) interleaved.push(tfs[i]);
    }
    return interleaved;
  }, [curriculumScope, roundKey]);

  const [qIdx, setQIdx] = useState(0);
  const [answered, setAnswered] = useState<null | { isCorrect: boolean; correctLabel: string }>(
    null
  );
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const missedRef = useRef<string[]>([]);
  const startTimeRef = useRef(Date.now());

  const current = questions[qIdx];

  useEffect(() => {
    engine?.setMode('chart-prob-tf');
    setQIdx(0);
    setAnswered(null);
    setScore(0);
    setCorrectCount(0);
    setCombo(0);
    setMaxCombo(0);
    missedRef.current = [];
    startTimeRef.current = Date.now();
  }, [engine, curriculumScope, roundKey]);

  useEffect(() => {
    if (!current || !engine) return;
    engine.setChartProbQuestion(current);
  }, [engine, current]);

  const getSpeakablePrompt = (q: Mode5Question): string => {
    if (q.kind === 'bar_chart') return q.questionEn;
    if (q.kind === 'probability_jar') return q.promptEn;
    return spelling === 'UK' && q.statementUK
      ? q.statementUK
      : adaptSpelling(q.statementUS, spelling);
  };

  const submitAnswer = useCallback(
    (isCorrect: boolean, correctLabel: string) => {
      if (!current || answered || isPaused) return;
      onRecordWords(current.vocabIds, isCorrect);
      engine?.celebrateChartProb(isCorrect);

      if (isCorrect) {
        const nextCombo = combo + 1;
        setCombo(nextCombo);
        setMaxCombo((m) => Math.max(m, nextCombo));
        setCorrectCount((c) => c + 1);
        setScore((s) => s + 120 + nextCombo * 20);
        audioService.playCorrect(nextCombo);
      } else {
        setCombo(0);
        missedRef.current.push(...current.vocabIds);
        audioService.playWrong();
      }
      audioService.speak(correctLabel);
      setAnswered({ isCorrect, correctLabel });
    },
    [current, answered, isPaused, onRecordWords, engine, combo]
  );

  // Keyboard shortcuts: T/F for True/False Blitz, 1-4 for MCQ
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!current || answered || isPaused) return;
      if (current.kind === 'true_false') {
        if (e.key.toLowerCase() === 't') {
          submitAnswer(current.isTrue === true, current.isTrue ? 'True' : 'False');
        } else if (e.key.toLowerCase() === 'f') {
          submitAnswer(current.isTrue === false, current.isTrue ? 'True' : 'False');
        }
      } else {
        const n = Number(e.key);
        if (n >= 1 && n <= current.options.length) {
          const idx = n - 1;
          submitAnswer(idx === current.correctIndex, current.options[current.correctIndex]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current, answered, isPaused, submitAnswer]);

  const handleNext = () => {
    if (qIdx + 1 < questions.length) {
      setQIdx(qIdx + 1);
      setAnswered(null);
    } else {
      audioService.playFanfare();
      onCompleteRound({
        mode: 'chart-prob-tf',
        modeTitle: 'Tháp Biểu Đồ, Xác Suất & Đúng/Sai',
        correctCount,
        totalCount: questions.length,
        score,
        maxCombo,
        missedVocabIds: missedRef.current,
        durationSec: Math.round((Date.now() - startTimeRef.current) / 1000),
      });
    }
  };

  if (!current) return null;

  const kindBadge =
    current.kind === 'bar_chart'
      ? { label: 'Biểu đồ cột 3D (Bar Chart)', color: '#0d8291', icon: BarChart3 }
      : current.kind === 'probability_jar'
      ? { label: 'Hũ Xác suất 3D (Probability Jar)', color: '#e89b14', icon: FlaskConical }
      : { label: 'Đúng / Sai tốc độ (True / False Blitz)', color: '#d96b96', icon: Check };

  const KindIcon = kindBadge.icon;
  const promptEn = getSpeakablePrompt(current);
  const promptVi =
    current.kind === 'bar_chart'
      ? current.questionVi
      : current.kind === 'probability_jar'
      ? current.promptVi
      : current.statementVi;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center p-3 sm:p-5">
      <div className="pointer-events-auto clay-panel w-full max-w-3xl rounded-3xl p-4 sm:p-5">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#ece3d1] pb-2.5">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-extrabold text-white"
              style={{ backgroundColor: kindBadge.color }}
            >
              <KindIcon className="h-3.5 w-3.5" />
              <span>{kindBadge.label}</span>
            </span>
            <span className="font-math text-xs font-bold text-[#5d7896] tabular-nums">
              Câu {qIdx + 1}/{questions.length}
            </span>
          </div>

          <div className="flex items-center gap-3 font-math text-sm font-bold tabular-nums">
            <span className="text-[#2ca86e]">Điểm: {score}</span>
            {combo >= 2 && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#fff3d6] px-2 py-0.5 text-xs text-[#a66605]">
                <Sparkles className="h-3.5 w-3.5" />×{combo}
              </span>
            )}
          </div>
        </div>

        {/* Question Prompt */}
        <div className="mt-3 flex items-start justify-between gap-3">
          <div>
            {current.kind === 'probability_jar' && (
              <div className="mb-1 inline-flex flex-wrap items-center gap-1.5">
                {current.jarContents.map((item, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfd4c0] bg-[#faf5ea] px-2 py-0.5 text-xs font-extrabold text-[#17304f]"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.count} {item.label}
                  </span>
                ))}
              </div>
            )}
            <h3 className="font-display text-lg font-extrabold text-[#17304f] sm:text-xl">
              {promptEn}
            </h3>
            <p className="mt-0.5 text-xs font-bold text-[#52708f] sm:text-sm">
              {promptVi}
            </p>
          </div>

          <button
            type="button"
            onClick={() => audioService.speak(promptEn, true)}
            className="clay-btn h-10 w-10 shrink-0 p-0"
            aria-label="Đọc câu hỏi bằng tiếng Anh"
          >
            <Volume2 className="h-4 w-4 text-[#0d8291]" />
          </button>
        </div>

        {/* Answer Controls OR Task-level Feedback */}
        {!answered ? (
          current.kind === 'true_false' ? (
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  submitAnswer(current.isTrue === true, current.isTrue ? 'True' : 'False')
                }
                className="clay-btn clay-btn-meadow h-13 text-base"
              >
                <Check className="h-5 w-5" />
                <span>TRUE (Đúng · Phím T)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  submitAnswer(current.isTrue === false, current.isTrue ? 'True' : 'False')
                }
                className="clay-btn clay-btn-primary h-13 text-base"
              >
                <X className="h-5 w-5" />
                <span>FALSE (Sai · Phím F)</span>
              </button>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {current.options.map((opt, idx) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() =>
                    submitAnswer(
                      idx === current.correctIndex,
                      current.options[current.correctIndex]
                    )
                  }
                  className="clay-btn h-12 justify-between px-3.5 text-sm"
                >
                  <span className="font-display font-extrabold">{opt}</span>
                  <span className="rounded-md bg-[#f2ece0] px-1.5 py-0.5 font-math text-[11px] text-[#5d7896]">
                    {idx + 1}
                  </span>
                </button>
              ))}
            </div>
          )
        ) : (
          <div className="mt-4 space-y-2.5">
            <TaskFeedbackBanner
              isCorrect={answered.isCorrect}
              headline={
                answered.isCorrect
                  ? `Chính xác! Đáp án: ${answered.correctLabel}`
                  : `Chưa chính xác — Đáp án đúng là: ${answered.correctLabel}`
              }
              explanation={current.feedback}
              speakText={`${promptEn}. ${answered.correctLabel}`}
              onNext={handleNext}
              nextLabel={qIdx + 1 < questions.length ? 'Thử thách tiếp theo' : 'Xem tổng kết'}
            />

            {/* Full Clickable Question Vocabulary Glossary (shown on BOTH correct & wrong!) */}
            {(() => {
              const glossary = buildQuestionGlossary(current, spelling);
              if (glossary.length === 0) return null;
              return (
                <div
                  className="animate-pop-in rounded-2xl border-2 border-[#e5dac6] bg-[#fffdf8] px-3.5 py-2.5"
                  aria-label="Từ vựng trong câu này"
                >
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold text-[#46627f]">
                    <BookMarked className="h-3.5 w-3.5 text-[#0d8291]" />
                    <span>Từ vựng trong câu này (bấm từng từ để nghe phát âm):</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {glossary.map((chip) => (
                      <button
                        key={chip.key + chip.en}
                        type="button"
                        onClick={() => audioService.speak(chip.en, true)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#dcd0ba] bg-[#faf6ec] px-2.5 py-1 text-xs font-bold text-[#17304f] transition-colors hover:border-[#0d8291] hover:bg-[#eaf6f8]"
                      >
                        <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#0d8291]" />
                        <span className="font-display font-extrabold text-[#0d8291]">
                          {chip.en}:
                        </span>
                        <span className="text-[#2f4964]">{chip.vi}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
};
