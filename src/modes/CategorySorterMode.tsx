import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, GripHorizontal, Layers, Sparkles, Volume2 } from 'lucide-react';
import type {
  CurriculumScope,
  KnowledgeStrand,
  OperationFamily,
  RoundSummaryData,
  SpellingStandard,
  VocabEntry,
} from '../types/game';
import { VOCAB_BANK } from '../data/vocabBank';
import { getDisplayWord, matchesCurriculumScope } from '../utils/spelling';
import { audioService } from '../services/audioService';
import type { MathIslandEngine } from '../engine/MathIslandEngine';
import { TaskFeedbackBanner } from '../components/GameOverlays';

interface CategorySorterModeProps {
  engine: MathIslandEngine | null;
  spelling: SpellingStandard;
  curriculumScope: CurriculumScope;
  isPaused: boolean;
  roundKey: number;
  registerGateClickHandler: (fn: ((gateIndex: number) => void) | null) => void;
  onRecordWords: (vocabIds: string[], isCorrect: boolean) => void;
  onCompleteRound: (summary: RoundSummaryData) => void;
}

type SorterScenario = 'strands' | 'operations';

interface GateDef {
  key: KnowledgeStrand | OperationFamily;
  title: string;
  subtitle: string;
  colorHex: string;
  keyHint: string;
}

const STRAND_GATES: GateDef[] = [
  { key: 'numbers_ops', title: 'Numbers & Ops', subtitle: 'Số & Phép tính', colorHex: '#0d8291', keyHint: '1 / ←' },
  { key: 'geometry', title: 'Geometry', subtitle: 'Hình học', colorHex: '#f2643d', keyHint: '2 / ↑' },
  { key: 'measurement_time', title: 'Measurement', subtitle: 'Đo lường & Giờ', colorHex: '#2ca86e', keyHint: '3 / ↓' },
  { key: 'data_prob', title: 'Data & Prob', subtitle: 'Biểu đồ & Xác suất', colorHex: '#e89b14', keyHint: '4 / →' },
];

const OPERATION_GATES: GateDef[] = [
  { key: 'addition', title: 'Addition (+)', subtitle: 'Phép cộng', colorHex: '#0d8291', keyHint: '1 / ←' },
  { key: 'subtraction', title: 'Subtraction (−)', subtitle: 'Phép trừ', colorHex: '#f2643d', keyHint: '2 / ↑' },
  { key: 'multiplication', title: 'Multiplication (×)', subtitle: 'Phép nhân', colorHex: '#2ca86e', keyHint: '3 / ↓' },
  { key: 'division', title: 'Division (÷)', subtitle: 'Phép chia', colorHex: '#e89b14', keyHint: '4 / →' },
];

const ROUND_SIZE = 10;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const CategorySorterMode: React.FC<CategorySorterModeProps> = ({
  engine,
  spelling,
  curriculumScope,
  isPaused,
  roundKey,
  registerGateClickHandler,
  onRecordWords,
  onCompleteRound,
}) => {
  const [scenario, setScenario] = useState<SorterScenario>('strands');
  const gates = scenario === 'strands' ? STRAND_GATES : OPERATION_GATES;

  const items = useMemo(() => {
    if (scenario === 'operations') {
      const opPool = VOCAB_BANK.filter((v) => Boolean(v.operationFamily));
      return shuffle(opPool).slice(0, Math.min(ROUND_SIZE, opPool.length));
    }
    const scoped = VOCAB_BANK.filter(
      (v) =>
        v.fallingTier !== undefined &&
        matchesCurriculumScope(v.curriculum, curriculumScope)
    );
    const pool = scoped.length >= ROUND_SIZE ? scoped : VOCAB_BANK.filter((v) => v.fallingTier);
    // Ensure balanced distribution across the 4 strands
    const picked: VocabEntry[] = [];
    const byStrand = STRAND_GATES.map((g) =>
      shuffle(pool.filter((v) => v.strand === g.key))
    );
    for (let round = 0; picked.length < ROUND_SIZE; round++) {
      let added = false;
      for (const bucket of byStrand) {
        if (bucket[round] && picked.length < ROUND_SIZE) {
          picked.push(bucket[round]);
          added = true;
        }
      }
      if (!added) break;
    }
    return shuffle(picked);
  }, [scenario, curriculumScope, roundKey]);

  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [answered, setAnswered] = useState<null | {
    isCorrect: boolean;
    chosenGate: GateDef;
    trueGate: GateDef;
  }>(null);
  const [lastCorrectInfo, setLastCorrectInfo] = useState<null | {
    word: string;
    vi: string;
    gateTitle: string;
    gateSubtitle: string;
    explanation: string;
    isFresh: boolean;
  }>(null);
  const [dragOverGate, setDragOverGate] = useState<number | null>(null);
  const advanceTimerRef = useRef<number | null>(null);

  const missedIdsRef = useRef<string[]>([]);
  const startTimeRef = useRef(Date.now());
  const current = items[idx];

  // Reset round
  useEffect(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    engine?.setMode('category-sorter');
    engine?.setSorterGates(
      gates.map((g) => ({ title: g.title, subtitle: g.subtitle, colorHex: g.colorHex }))
    );
    setIdx(0);
    setScore(0);
    setCorrectCount(0);
    setCombo(0);
    setMaxCombo(0);
    setAnswered(null);
    setLastCorrectInfo(null);
    missedIdsRef.current = [];
    startTimeRef.current = Date.now();
  }, [engine, scenario, curriculumScope, roundKey, gates]);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current !== null) {
        window.clearTimeout(advanceTimerRef.current);
      }
    };
  }, []);

  // Sync active 3D word block on stage
  useEffect(() => {
    if (!current || !engine) return;
    const word = getDisplayWord(current, spelling);
    engine.setSorterWord(word, 'Đưa vào đúng cổng 1–4');
  }, [engine, current, spelling]);

  const advanceOrFinish = useCallback(
    (nextCorrectCount: number, nextScore: number, nextMaxCombo: number) => {
      if (idx + 1 < items.length) {
        setIdx(idx + 1);
        setAnswered(null);
      } else {
        audioService.playFanfare();
        onCompleteRound({
          mode: 'category-sorter',
          modeTitle:
            scenario === 'strands'
              ? 'Quảng Trường 4 Cổng — 4 Mạch Kiến Thức'
              : 'Quảng Trường 4 Cổng — Thành phần Phép tính',
          correctCount: nextCorrectCount,
          totalCount: items.length,
          score: nextScore,
          maxCombo: nextMaxCombo,
          missedVocabIds: missedIdsRef.current,
          durationSec: Math.round((Date.now() - startTimeRef.current) / 1000),
        });
      }
    },
    [idx, items.length, onCompleteRound, scenario]
  );

  const handleChooseGate = useCallback(
    (gateIndex: number) => {
      if (!current || answered || isPaused) return;
      const chosenGate = gates[gateIndex];
      if (!chosenGate) return;

      const trueKey =
        scenario === 'strands' ? current.strand : current.operationFamily ?? 'addition';
      const trueGate = gates.find((g) => g.key === trueKey) ?? gates[0];
      const isCorrect = chosenGate.key === trueKey;
      const word = getDisplayWord(current, spelling);

      engine?.launchSorterCard(gateIndex, isCorrect);
      onRecordWords([current.id], isCorrect);

      if (isCorrect) {
        const nextCombo = combo + 1;
        const nextMax = Math.max(maxCombo, nextCombo);
        const nextCorrect = correctCount + 1;
        const nextScore = score + 100 + nextCombo * 15;
        setCombo(nextCombo);
        setMaxCombo(nextMax);
        setCorrectCount(nextCorrect);
        setScore(nextScore);
        audioService.playPortalWhoosh();
        audioService.playCorrect(nextCombo);
        audioService.speak(word);
        setAnswered({ isCorrect: true, chosenGate, trueGate });
        setLastCorrectInfo({
          word,
          vi: current.vi,
          gateTitle: trueGate.title,
          gateSubtitle: trueGate.subtitle,
          explanation: current.explanation,
          isFresh: true,
        });
        advanceTimerRef.current = window.setTimeout(() => {
          advanceTimerRef.current = null;
          setLastCorrectInfo((prev) => (prev ? { ...prev, isFresh: false } : null));
          advanceOrFinish(nextCorrect, nextScore, nextMax);
        }, 1550);
      } else {
        setCombo(0);
        setLastCorrectInfo(null);
        missedIdsRef.current.push(current.id);
        audioService.playWrong();
        audioService.speak(word);
        setAnswered({ isCorrect: false, chosenGate, trueGate });
      }
    },
    [
      current,
      answered,
      isPaused,
      gates,
      scenario,
      spelling,
      engine,
      onRecordWords,
      combo,
      maxCombo,
      correctCount,
      score,
      advanceOrFinish,
    ]
  );

  // Register 3D portal raycast clicks
  useEffect(() => {
    registerGateClickHandler(handleChooseGate);
    return () => registerGateClickHandler(null);
  }, [registerGateClickHandler, handleChooseGate]);

  // Keyboard shortcuts: 1-4 and Arrow keys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isPaused || answered) return;
      if (e.key === '1' || e.key === 'ArrowLeft') handleChooseGate(0);
      else if (e.key === '2' || e.key === 'ArrowUp') handleChooseGate(1);
      else if (e.key === '3' || e.key === 'ArrowDown') handleChooseGate(2);
      else if (e.key === '4' || e.key === 'ArrowRight') handleChooseGate(3);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPaused, answered, handleChooseGate]);

  if (!current) return null;
  const displayWord = getDisplayWord(current, spelling);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center p-3 sm:p-5">
      <div className="pointer-events-auto clay-panel w-full max-w-4xl rounded-3xl p-4">
        {/* Scenario Switcher & Progress */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#ece3d1] pb-3">
          <div className="flex items-center gap-1 rounded-xl bg-[#f2ece0] p-1">
            <button
              type="button"
              onClick={() => setScenario('strands')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                scenario === 'strands'
                  ? 'bg-[#0d8291] text-white'
                  : 'text-[#486582] hover:bg-[#e5dcc9]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>4 Mạch kiến thức</span>
            </button>
            <button
              type="button"
              onClick={() => setScenario('operations')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                scenario === 'operations'
                  ? 'bg-[#f2643d] text-white'
                  : 'text-[#486582] hover:bg-[#e5dcc9]'
              }`}
            >
              <span>Thành phần Phép tính (+ − × ÷)</span>
            </button>
          </div>

          <div className="flex items-center gap-3 font-math text-sm font-bold tabular-nums">
            <span className="text-[#0d8291]">
              Thẻ {idx + 1}/{items.length}
            </span>
            <span className="text-[#2ca86e]">{score}đ</span>
            {combo >= 2 && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#fff3d6] px-2 py-0.5 text-xs text-[#a66605]">
                <Sparkles className="h-3.5 w-3.5" />×{combo}
              </span>
            )}
          </div>
        </div>

        {/* Persistent Green Correct-Learning Feedback Bar (stays visible until next card is answered!) */}
        {lastCorrectInfo && !(answered && !answered.isCorrect) && (
          <div
            role="status"
            aria-live="polite"
            className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 px-3.5 py-2 transition-colors ${
              lastCorrectInfo.isFresh
                ? 'animate-pop-in border-[#2ca86e] bg-[#e6f9ef] text-[#115032]'
                : 'border-[#8fd6b2] bg-[#f3fbf6] text-[#175b3a]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2ca86e]" />
              <div className="min-w-0 text-xs sm:text-sm">
                <span className="font-display font-extrabold">
                  {lastCorrectInfo.isFresh ? 'Chính xác!' : 'Vừa học đúng:'}{' '}
                  {lastCorrectInfo.word} = {lastCorrectInfo.vi}
                </span>{' '}
                <span className="font-semibold text-[#236a48]">
                  — thuộc {lastCorrectInfo.gateSubtitle} ({lastCorrectInfo.gateTitle})
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => audioService.speak(lastCorrectInfo.word, true)}
              className="clay-btn h-8 shrink-0 px-2.5 text-xs"
              aria-label={`Nghe lại ${lastCorrectInfo.word}`}
            >
              <Volume2 className="h-3.5 w-3.5 text-[#0d8291]" />
              <span>Nghe lại</span>
            </button>
          </div>
        )}

        {/* Draggable Active Word Token */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div
            draggable={!answered}
            onDragStart={(e) => e.dataTransfer.setData('text/plain', current.id)}
            className="flex cursor-grab items-center gap-3 rounded-2xl border-2 border-[#f2643d] bg-[#fff8f3] px-4 py-2.5 active:cursor-grabbing"
          >
            <GripHorizontal className="h-5 w-5 text-[#f2643d]" />
            <div>
              <div className="font-display text-xl font-extrabold text-[#17304f]">
                {displayWord}
              </div>
              <div className="text-xs font-bold text-[#5d7896]">
                Kéo thẻ hoặc bấm phím 1–4 / bấm cổng 3D
              </div>
            </div>
            <button
              type="button"
              onClick={() => audioService.speak(displayWord, true)}
              className="clay-btn h-9 w-9 p-0"
              aria-label="Nghe phát âm"
            >
              <Volume2 className="h-4 w-4 text-[#0d8291]" />
            </button>
          </div>

          <div className="text-xs font-bold text-[#52708f]">
            Mẹo: Bấm trực tiếp vào cổng 3D trên đảo hoặc dùng phím số <span className="font-math">1–4</span>!
          </div>
        </div>

        {/* 4 Tactile Gate Drop-Zones / Buttons OR Task-Level Error Feedback */}
        {answered && !answered.isCorrect ? (
          <div className="mt-3">
            <TaskFeedbackBanner
              isCorrect={false}
              headline={`"${displayWord}" (${current.vi}) thuộc nhóm ${answered.trueGate.title} (${answered.trueGate.subtitle})`}
              explanation={current.explanation}
              speakText={displayWord}
              onNext={() => advanceOrFinish(correctCount, score, maxCombo)}
              nextLabel={idx + 1 < items.length ? 'Thẻ tiếp theo' : 'Xem tổng kết'}
            />
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {gates.map((gate, gIdx) => {
              const isOver = dragOverGate === gIdx;
              const isSuccessHighlight = answered?.isCorrect && answered.chosenGate.key === gate.key;
              return (
                <button
                  key={gate.key}
                  type="button"
                  onClick={() => handleChooseGate(gIdx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverGate(gIdx);
                  }}
                  onDragLeave={() => setDragOverGate(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverGate(null);
                    handleChooseGate(gIdx);
                  }}
                  style={{
                    borderColor: isOver || isSuccessHighlight ? gate.colorHex : undefined,
                    backgroundColor: isSuccessHighlight ? '#eefaf4' : isOver ? '#f4fafc' : undefined,
                  }}
                  className="clay-btn flex-col items-start px-3.5 py-2.5 text-left"
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ backgroundColor: gate.colorHex }}
                    />
                    <span className="rounded-md bg-[#f2ece0] px-1.5 py-0.5 font-math text-[10px] font-bold text-[#52708f]">
                      {gate.keyHint}
                    </span>
                  </div>
                  <div className="mt-1 font-display text-sm font-extrabold text-[#17304f]">
                    {gate.title}
                  </div>
                  <div className="text-[11px] font-bold text-[#5d7896]">{gate.subtitle}</div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
