import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Lightbulb, Send, Sparkles, Volume2, XCircle } from 'lucide-react';
import type {
  CurriculumScope,
  RoundSummaryData,
  SentenceQuestion,
  SpellingStandard,
} from '../types/game';
import { SENTENCE_BANK } from '../data/sentenceBank';
import {
  adaptSpelling,
  buildMaskedHint,
  matchesAnyVariant,
  matchesCurriculumScope,
  normalizeAnswer,
} from '../utils/spelling';
import { findVocabEntryByText, lookupGlossaryItem } from '../utils/vocabLookup';
import { audioService } from '../services/audioService';
import type { MathIslandEngine } from '../engine/MathIslandEngine';
import { TaskFeedbackBanner } from '../components/GameOverlays';

interface FillBlankModeProps {
  engine: MathIslandEngine | null;
  spelling: SpellingStandard;
  curriculumScope: CurriculumScope;
  isPaused: boolean;
  roundKey: number;
  onRecordWords: (vocabIds: string[], isCorrect: boolean) => void;
  onCompleteRound: (summary: RoundSummaryData) => void;
}

const ROUND_SIZE = 8;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getTemplate(q: SentenceQuestion, spelling: SpellingStandard): string {
  if (spelling === 'UK' && q.templateUK) return q.templateUK;
  return adaptSpelling(q.templateUS, spelling);
}

function getAnswers(q: SentenceQuestion, spelling: SpellingStandard): string[] {
  if (spelling === 'UK' && q.answersUK) return q.answersUK;
  return q.answersUS.map((a) => adaptSpelling(a, spelling));
}

function getDistractors(q: SentenceQuestion, spelling: SpellingStandard): string[] {
  if (spelling === 'UK' && q.distractorsUK) return q.distractorsUK;
  return q.distractorsUS.map((d) => adaptSpelling(d, spelling));
}

export const FillBlankMode: React.FC<FillBlankModeProps> = ({
  engine,
  spelling,
  curriculumScope,
  isPaused,
  roundKey,
  onRecordWords,
  onCompleteRound,
}) => {
  const [difficulty, setDifficulty] = useState<1 | 2>(1);

  const questions = useMemo(() => {
    const scoped = SENTENCE_BANK.filter((q) =>
      matchesCurriculumScope(q.curriculum, curriculumScope)
    );
    const pool = scoped.length >= ROUND_SIZE ? scoped : SENTENCE_BANK;
    return shuffle(pool).slice(0, ROUND_SIZE);
  }, [curriculumScope, roundKey]);

  const [qIndex, setQIndex] = useState(0);
  const [filledBlanks, setFilledBlanks] = useState<string[]>([]);
  const [typedInputs, setTypedInputs] = useState<string[]>([]);
  const [hintLevel, setHintLevel] = useState(0);
  const [answered, setAnswered] = useState<null | {
    isCorrect: boolean;
    fullSentence: string;
    submittedValues: string[];
    answeredLevel: 1 | 2;
  }>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const startTimeRef = useRef(Date.now());
  const firstInputRef = useRef<HTMLInputElement | null>(null);

  const current = questions[qIndex];
  const template = current ? getTemplate(current, spelling) : '';
  const expectedAnswers = current ? getAnswers(current, spelling) : [];
  const blankCount = expectedAnswers.length;

  // Build Word Bank cards for Level 1 (exact answers + 2–3 distractors shuffled)
  const wordBank = useMemo(() => {
    if (!current) return [];
    const ans = getAnswers(current, spelling);
    const dist = getDistractors(current, spelling).slice(0, Math.max(2, 4 - ans.length));
    return shuffle([...ans, ...dist]);
  }, [current, spelling]);

  // Reset per round
  useEffect(() => {
    setQIndex(0);
    setCorrectCount(0);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setMissedIds([]);
    startTimeRef.current = Date.now();
    engine?.setMode('fill-blank', { bridgeSteps: ROUND_SIZE });
  }, [engine, roundKey, curriculumScope]);

  // Reset per question
  useEffect(() => {
    setFilledBlanks(Array(blankCount).fill(''));
    setTypedInputs(Array(blankCount).fill(''));
    setHintLevel(0);
    setAnswered(null);
    if (difficulty === 2) {
      setTimeout(() => firstInputRef.current?.focus(), 60);
    }
  }, [qIndex, blankCount, difficulty, roundKey]);

  if (!current) return null;

  const parts = template.split('___');

  const evaluateAnswer = (candidateValues: string[]) => {
    if (answered || isPaused) return;
    const allCorrect = expectedAnswers.every((exp, i) => {
      const extras = current.acceptedPerBlank?.[i] ?? [];
      return matchesAnyVariant(candidateValues[i] ?? '', [exp, current.answersUS[i]], extras);
    });

    // Build completed English sentence for speech synthesis
    let completed = '';
    parts.forEach((p, i) => {
      completed += p;
      if (i < expectedAnswers.length) completed += expectedAnswers[i];
    });

    onRecordWords(current.vocabIds, allCorrect);

    if (allCorrect) {
      const nextCombo = combo + 1;
      const nextCorrect = correctCount + 1;
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      setCorrectCount(nextCorrect);
      setScore((s) => s + (difficulty === 2 ? 150 : 100) + nextCombo * 15);
      audioService.playCorrect(nextCombo);
      audioService.speak(completed);
      engine?.advanceFillBridge(nextCorrect);
    } else {
      setCombo(0);
      setMissedIds((prev) => [...prev, ...current.vocabIds]);
      audioService.playWrong();
      audioService.speak(expectedAnswers.join(', '));
      engine?.triggerFillMistake();
    }

    setAnswered({
      isCorrect: allCorrect,
      fullSentence: completed,
      submittedValues: candidateValues,
      answeredLevel: difficulty,
    });
  };

  const handleSelectBankTile = (word: string) => {
    if (answered || isPaused) return;
    audioService.playClick();
    const emptyIdx = filledBlanks.findIndex((v) => !v);
    if (emptyIdx === -1) return;
    const next = [...filledBlanks];
    next[emptyIdx] = word;
    setFilledBlanks(next);

    if (next.every((v) => Boolean(v))) {
      evaluateAnswer(next);
    }
  };

  const handleClearSlot = (slotIdx: number) => {
    if (answered || isPaused) return;
    const next = [...filledBlanks];
    next[slotIdx] = '';
    setFilledBlanks(next);
  };

  const handleDropIntoSlot = (slotIdx: number, word: string) => {
    if (answered || isPaused || !word) return;
    audioService.playClick();
    const next = [...filledBlanks];
    next[slotIdx] = word;
    setFilledBlanks(next);
    if (next.every((v) => Boolean(v))) {
      evaluateAnswer(next);
    }
  };

  const handleSubmitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (typedInputs.some((t) => !t.trim())) return;
    evaluateAnswer(typedInputs);
  };

  const handleNext = () => {
    if (qIndex + 1 < questions.length) {
      setQIndex(qIndex + 1);
    } else {
      audioService.playFanfare();
      onCompleteRound({
        mode: 'fill-blank',
        modeTitle: 'Cầu Pha Lê — Điền từ vào chỗ trống',
        correctCount,
        totalCount: questions.length,
        score,
        maxCombo,
        missedVocabIds: missedIds,
        durationSec: Math.round((Date.now() - startTimeRef.current) / 1000),
      });
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center p-3 sm:p-5">
      <div className="pointer-events-auto clay-panel w-full max-w-3xl rounded-3xl p-4 sm:p-5">
        {/* Top Row: Progress, Scaffolding Level Switcher, Score */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#ece3d1] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="rounded-xl bg-[#f2643d] px-2.5 py-1 font-math text-xs font-bold text-white tabular-nums">
              Nhịp cầu {qIndex + 1}/{questions.length}
            </span>
            {current.frameIndex && (
              <span className="hidden rounded-xl bg-[#e7f5f7] px-2.5 py-1 text-xs font-extrabold text-[#0d8291] sm:inline">
                Mẫu câu 1.3.viii #{current.frameIndex}
              </span>
            )}
          </div>

          {/* 2-Level Vygotsky Scaffolding Switch */}
          <div className="flex items-center gap-1 rounded-xl bg-[#f2ece0] p-1">
            <button
              type="button"
              onClick={() => setDifficulty(1)}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                difficulty === 1 ? 'bg-[#0d8291] text-white' : 'text-[#486582] hover:bg-[#e5dcc9]'
              }`}
            >
              Cấp 1: Word Bank
            </button>
            <button
              type="button"
              onClick={() => setDifficulty(2)}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                difficulty === 2 ? 'bg-[#f2643d] text-white' : 'text-[#486582] hover:bg-[#e5dcc9]'
              }`}
            >
              Cấp 2: Tự gõ
            </button>
          </div>

          <div className="flex items-center gap-3 font-math text-sm font-bold tabular-nums">
            <span className="text-[#2ca86e]">Điểm: {score}</span>
            {combo >= 2 && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#fff3d6] px-2 py-0.5 text-xs text-[#b57005]">
                <Sparkles className="h-3.5 w-3.5" />×{combo}
              </span>
            )}
          </div>
        </div>

        {/* Sentence Prompt with Interactive Blank Slots */}
        <div className="mt-4">
          <div className="flex items-start justify-between gap-2">
            <div className="font-display text-lg font-extrabold leading-relaxed text-[#17304f] sm:text-xl">
              {parts.map((chunk, i) => (
                <React.Fragment key={i}>
                  <span>{chunk}</span>
                  {i < blankCount && (
                    <span
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const word = e.dataTransfer.getData('text/plain');
                        handleDropIntoSlot(i, word);
                      }}
                      onClick={() => difficulty === 1 && handleClearSlot(i)}
                      className={`mx-1.5 inline-flex min-w-[108px] items-center justify-center rounded-xl border-2 px-3 py-0.5 align-baseline text-base font-extrabold transition-colors sm:text-lg ${
                        answered
                          ? answered.isCorrect
                            ? 'border-[#2ca86e] bg-[#e6f9ef] text-[#14643d]'
                            : 'border-[#d93f4b] bg-[#fff0f1] text-[#b42330]'
                          : difficulty === 1 && filledBlanks[i]
                          ? 'cursor-pointer border-[#0d8291] bg-[#e6f6f8] text-[#0d8291]'
                          : 'border-dashed border-[#c7b699] bg-[#faf5ea] text-[#8a9cb0]'
                      }`}
                    >
                      {answered
                        ? expectedAnswers[i]
                        : difficulty === 1
                        ? filledBlanks[i] || `___`
                        : typedInputs[i] || `___`}
                    </span>
                  )}
                </React.Fragment>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                audioService.speak(answered ? answered.fullSentence : template, true)
              }
              className="clay-btn h-10 w-10 shrink-0 p-0"
              aria-label="Đọc câu hỏi bằng tiếng Anh"
            >
              <Volume2 className="h-4 w-4 text-[#0d8291]" />
            </button>
          </div>

          <p className="mt-1.5 text-xs font-bold text-[#52708f] sm:text-sm">
            Nghĩa: {current.viTranslation}
          </p>
        </div>

        {/* Interaction Zone: Level 1 Word Bank OR Level 2 Type-in Active Recall */}
        {!answered ? (
          difficulty === 1 ? (
            <div className="mt-4">
              <div className="mb-2 text-[11px] font-extrabold text-[#5d7896]">
                Bấm hoặc kéo thẻ từ vào chỗ trống để ghép nhịp cầu 3D:
              </div>
              <div className="flex flex-wrap gap-2.5">
                {wordBank.map((word, i) => {
                  const usedCount = filledBlanks.filter((w) => w === word).length;
                  const totalAvailable = wordBank
                    .slice(0, i + 1)
                    .filter((w) => w === word).length;
                  const isUsed = usedCount >= totalAvailable;

                  return (
                    <button
                      key={`${word}-${i}`}
                      type="button"
                      draggable={!isUsed}
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', word)}
                      onClick={() => handleSelectBankTile(word)}
                      disabled={isUsed}
                      className="clay-btn h-11 px-4 text-sm sm:text-base"
                    >
                      {word}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitTyped} className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {expectedAnswers.map((ans, idx) => (
                  <div key={idx} className="min-w-[180px] flex-1">
                    <label className="mb-1 block text-[11px] font-extrabold text-[#5d7896]">
                      Chỗ trống {blankCount > 1 ? `#${idx + 1}` : ''}{' '}
                      {hintLevel > 0 && (
                        <span className="ml-1 font-math text-[#0d8291]">
                          ({buildMaskedHint(ans, hintLevel)})
                        </span>
                      )}
                    </label>
                    <input
                      ref={idx === 0 ? firstInputRef : undefined}
                      type="text"
                      value={typedInputs[idx] ?? ''}
                      onChange={(e) => {
                        const next = [...typedInputs];
                        next[idx] = e.target.value;
                        setTypedInputs(next);
                      }}
                      placeholder="Gõ từ tiếng Anh..."
                      autoComplete="off"
                      className="h-11 w-full rounded-xl border-2 border-[#d8cbb4] bg-[#fffdf8] px-3.5 font-display text-base font-bold text-[#17304f] focus:border-[#0d8291] focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClick();
                    setHintLevel((h) => h + 1);
                  }}
                  className="clay-btn h-10 px-3.5 text-xs"
                >
                  <Lightbulb className="h-4 w-4 text-[#e89b14]" />
                  <span>Gợi ý chữ cái ({hintLevel > 0 ? `đã mở ${hintLevel}` : 'Hint'})</span>
                </button>

                <button
                  type="submit"
                  disabled={typedInputs.some((t) => !t.trim())}
                  className="clay-btn clay-btn-primary h-10 px-5 text-sm"
                >
                  <Send className="h-4 w-4" />
                  <span>Kiểm tra & Ghép cầu</span>
                </button>
              </div>
            </form>
          )
        ) : (
          <div className="mt-4 space-y-2.5">
            <TaskFeedbackBanner
              isCorrect={answered.isCorrect}
              headline={
                answered.isCorrect
                  ? 'Chính xác! Nhịp cầu pha lê đã sáng lên!'
                  : `Đáp án chuẩn: ${expectedAnswers.join(' / ')}`
              }
              explanation={current.feedback}
              speakText={answered.fullSentence}
              onNext={handleNext}
              nextLabel={qIndex + 1 < questions.length ? 'Nhịp cầu tiếp theo' : 'Xem tổng kết'}
            />

            {/* Level 1 Wrong: 4-Option Vocabulary Comparison Grid (2x2 / 4 chips) */}
            {!answered.isCorrect && answered.answeredLevel === 1 && (
              <div
                className="animate-pop-in rounded-2xl border-2 border-[#e5dac6] bg-[#fffdf8] p-3"
                aria-label="Giải thích nghĩa của cả 4 từ trong bộ phương án"
              >
                <div className="mb-2 text-[11px] font-extrabold text-[#46627f]">
                  Nghĩa tiếng Việt của cả {wordBank.length} từ trong bộ phương án (bấm từng thẻ để nghe phát âm):
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {wordBank.map((optionWord, idx) => {
                    const normOpt = normalizeAnswer(optionWord);
                    const isAnswerWord = expectedAnswers.some(
                      (exp) => normalizeAnswer(exp) === normOpt
                    );
                    const isChosenWrong =
                      !isAnswerWord &&
                      answered.submittedValues.some((v) => normalizeAnswer(v) === normOpt);
                    const info = lookupGlossaryItem(optionWord, spelling);

                    return (
                      <button
                        key={`${optionWord}-${idx}`}
                        type="button"
                        onClick={() => audioService.speak(optionWord, true)}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 text-left transition-colors ${
                          isAnswerWord
                            ? 'border-[#2ca86e] bg-[#eefaf4] text-[#145737] hover:bg-[#e1f5eb]'
                            : isChosenWrong
                            ? 'border-[#e0727b] bg-[#fff1f2] text-[#7a1e26] hover:bg-[#ffe4e6]'
                            : 'border-[#e0d4be] bg-[#faf6ec] text-[#17304f] hover:bg-[#f2ebdc]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          {isAnswerWord ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2ca86e]" />
                          ) : isChosenWrong ? (
                            <XCircle className="h-4 w-4 shrink-0 text-[#d93f4b]" />
                          ) : (
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#b5a58a]" />
                          )}
                          <div className="min-w-0 leading-tight">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-display text-sm font-extrabold">
                                {optionWord}
                              </span>
                              {isAnswerWord && (
                                <span className="rounded-md bg-[#2ca86e] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                                  Đáp án đúng
                                </span>
                              )}
                              {isChosenWrong && (
                                <span className="rounded-md bg-[#d93f4b] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                                  Bạn đã chọn
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-xs font-bold opacity-90">
                              {info.vi}
                            </div>
                          </div>
                        </div>
                        <Volume2 className="h-4 w-4 shrink-0 opacity-70" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Level 2 Wrong: Compare typed word if it exists in vocabBank */}
            {!answered.isCorrect && answered.answeredLevel === 2 && (() => {
              const typedMatches = answered.submittedValues
                .map((val, i) => {
                  const trimmed = val.trim();
                  if (!trimmed) return null;
                  const exp = expectedAnswers[i] ?? '';
                  if (normalizeAnswer(trimmed) === normalizeAnswer(exp)) return null;
                  const matchedEntry = findVocabEntryByText(trimmed);
                  if (!matchedEntry) return null;
                  return {
                    typed: trimmed,
                    typedVi: matchedEntry.vi,
                    expected: exp,
                    expectedVi: lookupGlossaryItem(exp, spelling).vi,
                  };
                })
                .filter((x): x is NonNullable<typeof x> => Boolean(x));

              if (typedMatches.length === 0) return null;

              return (
                <div className="animate-pop-in rounded-2xl border-2 border-[#e5dac6] bg-[#fffdf8] p-3">
                  <div className="mb-1.5 text-[11px] font-extrabold text-[#46627f]">
                    So sánh từ bạn vừa gõ với đáp án chuẩn (bấm để nghe phát âm):
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {typedMatches.map((m, idx) => (
                      <React.Fragment key={idx}>
                        <button
                          type="button"
                          onClick={() => audioService.speak(m.typed, true)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#e0727b] bg-[#fff1f2] px-3 py-1.5 text-xs font-extrabold text-[#7a1e26]"
                        >
                          <XCircle className="h-3.5 w-3.5 text-[#d93f4b]" />
                          <span>
                            Bạn gõ: {m.typed} = {m.typedVi}
                          </span>
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => audioService.speak(m.expected, true)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#2ca86e] bg-[#eefaf4] px-3 py-1.5 text-xs font-extrabold text-[#145737]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#2ca86e]" />
                          <span>
                            Đáp án: {m.expected} = {m.expectedVi}
                          </span>
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                      </React.Fragment>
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
