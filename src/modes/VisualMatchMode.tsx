import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Boxes, CheckCircle2, Layers, RotateCw, Volume2 } from 'lucide-react';
import type {
  CurriculumScope,
  RoundSummaryData,
  SpellingStandard,
  VocabEntry,
} from '../types/game';
import { VOCAB_BANK } from '../data/vocabBank';
import { getDisplayWord, matchesCurriculumScope } from '../utils/spelling';
import { audioService } from '../services/audioService';
import type { MathIslandEngine } from '../engine/MathIslandEngine';
import type { MemoryCard3DState } from '../engine/gameScenes';
import { MathVisualSvg } from '../components/MathVisualSvg';

interface VisualMatchModeProps {
  engine: MathIslandEngine | null;
  spelling: SpellingStandard;
  curriculumScope: CurriculumScope;
  isPaused: boolean;
  roundKey: number;
  registerMemoryClickHandler: (fn: ((uid: string) => void) | null) => void;
  onRecordWords: (vocabIds: string[], isCorrect: boolean) => void;
  onCompleteRound: (summary: RoundSummaryData) => void;
}

const OP_MINI_EXAMPLES: Record<string, string> = {
  plus: '3 + 2 = 5',
  minus: '5 − 2 = 3',
  times: '3 × 3 = 9',
  divide: '9 ÷ 3 = 3',
  equals: '3 + 2 = 5',
  greater: '8 > 5',
  less: '3 < 7',
};

function getOpenCardCaption(entry: VocabEntry): string | null {
  if (entry.visualCue === 'number') return null;
  if (entry.visualCue && OP_MINI_EXAMPLES[entry.visualCue]) {
    return entry.visualLabel && entry.visualLabel.length > 1
      ? entry.visualLabel
      : OP_MINI_EXAMPLES[entry.visualCue];
  }
  return entry.visualLabel ?? null;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const VisualMatchMode: React.FC<VisualMatchModeProps> = ({
  engine,
  spelling,
  curriculumScope,
  isPaused,
  roundKey,
  registerMemoryClickHandler,
  onRecordWords,
  onCompleteRound,
}) => {
  const [subMode, setSubMode] = useState<'memory-3d' | 'open'>('memory-3d');
  const [pairCount, setPairCount] = useState<4 | 6 | 8>(6);

  // Pick concise visual-rich Dual Coding vocab (shapes, 3D solids, clock, ruler, beaker, symbols, crisp numbers)
  const chosenEntries = useMemo(() => {
    const isConciseVisual = (v: VocabEntry) =>
      Boolean(v.visualCue) && v.enUS.length <= 18;
    const visualPool = VOCAB_BANK.filter(
      (v) => isConciseVisual(v) && matchesCurriculumScope(v.curriculum, curriculumScope)
    );
    const fallback = VOCAB_BANK.filter(isConciseVisual);
    const pool = visualPool.length >= pairCount ? visualPool : fallback;
    // Prefer distinct visualCue values so every visual card is uniquely identifiable!
    const seenCues = new Set<string>();
    const uniqueVisuals: VocabEntry[] = [];
    for (const v of shuffle(pool)) {
      const key = `${v.visualCue}_${v.visualLabel ?? ''}`;
      if (!seenCues.has(key)) {
        seenCues.add(key);
        uniqueVisuals.push(v);
      }
      if (uniqueVisuals.length >= pairCount) break;
    }
    return uniqueVisuals;
  }, [curriculumScope, pairCount, roundKey]);

  // --- Shared Round Stats ---
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [feedbackMsg, setFeedbackMsg] = useState<{
    isCorrect: boolean;
    text: string;
    speak?: string;
  } | null>(null);
  const missedRef = useRef<string[]>([]);
  const startTimeRef = useRef(Date.now());

  // --- Open Match State ---
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [selectedVisualId, setSelectedVisualId] = useState<string | null>(null);
  const shuffledVisualEntries = useMemo(() => shuffle(chosenEntries), [chosenEntries]);

  // --- 3D Memory Flip State ---
  const initialMemoryDeck = useMemo(() => {
    const raw: (MemoryCard3DState & { entryId: string })[] = [];
    for (const entry of chosenEntries) {
      const disp = getDisplayWord(entry, spelling);
      raw.push({
        uid: `w_${entry.id}`,
        entryId: entry.id,
        kind: 'word',
        label: disp,
        flipped: false,
        matched: false,
      });
      raw.push({
        uid: `v_${entry.id}`,
        entryId: entry.id,
        kind: 'visual',
        label: disp,
        subLabel: entry.visualLabel,
        visualCue: entry.visualCue,
        flipped: false,
        matched: false,
      });
    }
    return shuffle(raw);
  }, [chosenEntries, spelling]);

  const [deck, setDeck] = useState(initialMemoryDeck);
  const [flippedUids, setFlippedUids] = useState<string[]>([]);
  const lockFlipRef = useRef(false);

  // Sync mode reset
  useEffect(() => {
    engine?.setMode('visual-match');
    setMatchedIds([]);
    setMistakes(0);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setFeedbackMsg(null);
    setSelectedWordId(null);
    setSelectedVisualId(null);
    setDeck(initialMemoryDeck);
    setFlippedUids([]);
    lockFlipRef.current = false;
    missedRef.current = [];
    startTimeRef.current = Date.now();
  }, [engine, initialMemoryDeck, subMode, roundKey]);

  // Push 3D visuals into Three.js scene
  useEffect(() => {
    if (!engine) return;
    if (subMode === 'memory-3d') {
      engine.setVisualMatchMemoryCards(deck);
    } else {
      const inspectEntry =
        chosenEntries.find((e) => e.id === (selectedVisualId ?? selectedWordId)) ??
        chosenEntries[0];
      if (inspectEntry?.visualCue) {
        engine.setVisualMatchOpenModel(
          inspectEntry.visualCue,
          selectedWordId && matchedIds.includes(inspectEntry.id)
            ? getDisplayWord(inspectEntry, spelling)
            : 'Xoay mô hình 3D',
          inspectEntry.visualLabel
        );
      }
    }
  }, [engine, subMode, deck, chosenEntries, selectedWordId, selectedVisualId, matchedIds, spelling]);

  const triggerRoundComplete = useCallback(
    (finalScore: number, finalMaxCombo: number, finalMistakes: number) => {
      audioService.playFanfare();
      onCompleteRound({
        mode: 'visual-match',
        modeTitle:
          subMode === 'memory-3d'
            ? 'Bảo Tàng Hình 3D — Lật thẻ trí nhớ 3D'
            : 'Bảo Tàng Hình 3D — Ghép cặp trực quan',
        correctCount: Math.max(0, chosenEntries.length - Math.min(finalMistakes, chosenEntries.length)),
        totalCount: chosenEntries.length,
        score: finalScore,
        maxCombo: finalMaxCombo,
        missedVocabIds: missedRef.current,
        durationSec: Math.round((Date.now() - startTimeRef.current) / 1000),
      });
    },
    [chosenEntries.length, onCompleteRound, subMode]
  );

  // Handle 3D Memory Card click (from Three.js raycaster!)
  const handleMemoryCardClick = useCallback(
    (uid: string) => {
      if (isPaused || lockFlipRef.current || subMode !== 'memory-3d') return;
      const target = deck.find((c) => c.uid === uid);
      if (!target || target.matched || target.flipped) return;

      audioService.playFlip();
      if (target.kind === 'word') {
        audioService.speak(target.label);
      }

      const nextDeck = deck.map((c) => (c.uid === uid ? { ...c, flipped: true } : c));
      const nextFlipped = [...flippedUids, uid];
      setDeck(nextDeck);
      setFlippedUids(nextFlipped);

      if (nextFlipped.length === 2) {
        lockFlipRef.current = true;
        const c1 = nextDeck.find((c) => c.uid === nextFlipped[0])!;
        const c2 = nextDeck.find((c) => c.uid === nextFlipped[1])!;
        const entry1 = chosenEntries.find((e) => e.id === c1.entryId)!;

        if (c1.entryId === c2.entryId) {
          // Match!
          const nextCombo = combo + 1;
          const nextMax = Math.max(maxCombo, nextCombo);
          const nextScore = score + 120 + nextCombo * 20;
          const nextMatched = [...matchedIds, c1.entryId];
          setCombo(nextCombo);
          setMaxCombo(nextMax);
          setScore(nextScore);
          setMatchedIds(nextMatched);
          onRecordWords([c1.entryId], true);
          audioService.playCorrect(nextCombo);
          audioService.speak(getDisplayWord(entry1, spelling));
          setFeedbackMsg({
            isCorrect: true,
            text: `Khớp cặp! ${getDisplayWord(entry1, spelling)} = ${entry1.vi}`,
            speak: getDisplayWord(entry1, spelling),
          });

          setTimeout(() => {
            setDeck((prev) =>
              prev.map((c) => (c.entryId === c1.entryId ? { ...c, matched: true, flipped: true } : c))
            );
            setFlippedUids([]);
            lockFlipRef.current = false;
            if (nextMatched.length >= chosenEntries.length) {
              setTimeout(() => triggerRoundComplete(nextScore, nextMax, mistakes), 550);
            }
          }, 380);
        } else {
          // Mismatch — Task-level hint + flip back cleanly
          const nextMistakes = mistakes + 1;
          setMistakes(nextMistakes);
          setCombo(0);
          missedRef.current.push(c1.entryId, c2.entryId);
          onRecordWords([c1.entryId], false);
          audioService.playWrong();
          setFeedbackMsg({
            isCorrect: false,
            text: `Chưa khớp! Gợi ý: "${getDisplayWord(entry1, spelling)}" nghĩa là ${entry1.vi}.`,
            speak: getDisplayWord(entry1, spelling),
          });

          setTimeout(() => {
            setDeck((prev) =>
              prev.map((c) => (nextFlipped.includes(c.uid) ? { ...c, flipped: false } : c))
            );
            setFlippedUids([]);
            lockFlipRef.current = false;
          }, 950);
        }
      }
    },
    [
      isPaused,
      subMode,
      deck,
      flippedUids,
      chosenEntries,
      combo,
      maxCombo,
      score,
      matchedIds,
      mistakes,
      spelling,
      onRecordWords,
      triggerRoundComplete,
    ]
  );

  // Register Three.js raycast click callback
  useEffect(() => {
    if (subMode === 'memory-3d') {
      registerMemoryClickHandler(handleMemoryCardClick);
    } else {
      registerMemoryClickHandler(null);
    }
    return () => registerMemoryClickHandler(null);
  }, [subMode, handleMemoryCardClick, registerMemoryClickHandler]);

  // Handle Open Match pairing
  const evaluateOpenPair = (wordId: string, visualId: string) => {
    const wordEntry = chosenEntries.find((e) => e.id === wordId)!;
    const visEntry = chosenEntries.find((e) => e.id === visualId)!;

    if (wordId === visualId) {
      const nextCombo = combo + 1;
      const nextMax = Math.max(maxCombo, nextCombo);
      const nextScore = score + 110 + nextCombo * 15;
      const nextMatched = [...matchedIds, wordId];
      setCombo(nextCombo);
      setMaxCombo(nextMax);
      setScore(nextScore);
      setMatchedIds(nextMatched);
      onRecordWords([wordId], true);
      audioService.playCorrect(nextCombo);
      audioService.speak(getDisplayWord(wordEntry, spelling));
      engine?.celebrateVisualMatch();
      setFeedbackMsg({
        isCorrect: true,
        text: `Chính xác! ${getDisplayWord(wordEntry, spelling)} — ${wordEntry.explanation}`,
        speak: getDisplayWord(wordEntry, spelling),
      });
      setSelectedWordId(null);
      setSelectedVisualId(null);
      if (nextMatched.length >= chosenEntries.length) {
        setTimeout(() => triggerRoundComplete(nextScore, nextMax, mistakes), 650);
      }
    } else {
      const nextMistakes = mistakes + 1;
      setMistakes(nextMistakes);
      setCombo(0);
      missedRef.current.push(wordId, visualId);
      onRecordWords([wordId], false);
      audioService.playWrong();
      setFeedbackMsg({
        isCorrect: false,
        text: `Chưa đúng! "${getDisplayWord(wordEntry, spelling)}" là ${wordEntry.vi}, còn hình bạn chọn là ${visEntry.vi}.`,
        speak: getDisplayWord(wordEntry, spelling),
      });
      setTimeout(() => {
        setSelectedWordId(null);
        setSelectedVisualId(null);
      }, 420);
    }
  };

  const handleOpenWordClick = (entry: VocabEntry) => {
    if (matchedIds.includes(entry.id) || isPaused) return;
    audioService.playClick();
    audioService.speak(getDisplayWord(entry, spelling));
    setSelectedWordId(entry.id);
    if (selectedVisualId) {
      evaluateOpenPair(entry.id, selectedVisualId);
    }
  };

  const handleOpenVisualClick = (entry: VocabEntry) => {
    if (matchedIds.includes(entry.id) || isPaused) return;
    audioService.playClick();
    setSelectedVisualId(entry.id);
    if (selectedWordId) {
      evaluateOpenPair(selectedWordId, entry.id);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center p-3 sm:p-5">
      <div className="pointer-events-auto clay-panel w-full max-w-4xl rounded-3xl p-4">
        {/* Top Control Bar: Submode Toggle (3D Memory Flip vs Open Match) + Pair Count */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-xl bg-[#f2ece0] p-1">
            <button
              type="button"
              onClick={() => setSubMode('memory-3d')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                subMode === 'memory-3d'
                  ? 'bg-[#2ca86e] text-white'
                  : 'text-[#486582] hover:bg-[#e5dcc9]'
              }`}
            >
              <Boxes className="h-3.5 w-3.5" />
              <span>Lật thẻ 3D (Memory Flip)</span>
            </button>
            <button
              type="button"
              onClick={() => setSubMode('open')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                subMode === 'open'
                  ? 'bg-[#0d8291] text-white'
                  : 'text-[#486582] hover:bg-[#e5dcc9]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Ghép mở (Open Match)</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {([4, 6, 8] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setPairCount(cnt)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 font-math text-xs font-bold ${
                  pairCount === cnt
                    ? 'bg-[#17304f] text-white'
                    : 'bg-[#f2ece0] text-[#486582] hover:bg-[#e5dcc9]'
                }`}
              >
                {cnt} cặp
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 font-math text-sm font-bold tabular-nums">
            <span className="text-[#2ca86e]">
              Đã ghép {matchedIds.length}/{chosenEntries.length}
            </span>
            <span className="text-[#f2643d]">{score}đ</span>
          </div>
        </div>

        {/* Instruction or Live Feedback */}
        {feedbackMsg ? (
          <div
            className={`mt-3 flex items-center justify-between gap-2 rounded-2xl border-2 px-3.5 py-2 text-xs font-bold sm:text-sm ${
              feedbackMsg.isCorrect
                ? 'border-[#2ca86e] bg-[#eefaf4] text-[#145737]'
                : 'border-[#d93f4b] bg-[#fff1f2] text-[#7a1e26]'
            }`}
          >
            <span>{feedbackMsg.text}</span>
            {feedbackMsg.speak && (
              <button
                type="button"
                onClick={() => audioService.speak(feedbackMsg.speak!, true)}
                className="clay-btn h-8 px-2.5 text-xs"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#0d8291]" />
                <span>Nghe</span>
              </button>
            )}
          </div>
        ) : (
          <div className="mt-2.5 flex items-center gap-2 text-xs font-bold text-[#4d6b8a]">
            <RotateCw className="h-3.5 w-3.5 text-[#0d8291]" />
            <span>
              {subMode === 'memory-3d'
                ? 'Bấm trực tiếp vào các thẻ 3D đang nổi phía trên để lật tìm cặp Từ tiếng Anh ↔ Mô hình 3D tương ứng!'
                : 'Bấm chọn 1 từ tiếng Anh ở cột trái và 1 hình minh họa ở cột phải — bạn có thể kéo xoay mô hình 3D lớn phía trên!'}
            </span>
          </div>
        )}

        {/* Open Match 2-Column Interactive Grid (only shown in Open Match mode so 3D Memory Flip stays wide open!) */}
        {subMode === 'open' && (
          <div className="mt-3 grid grid-cols-2 gap-3">
            {/* Left Column: English Words + Audio */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {chosenEntries.map((entry) => {
                const isMatched = matchedIds.includes(entry.id);
                const isSelected = selectedWordId === entry.id;
                const word = getDisplayWord(entry, spelling);
                return (
                  <button
                    key={entry.id}
                    type="button"
                    disabled={isMatched}
                    onClick={() => handleOpenWordClick(entry)}
                    className={`clay-btn h-12 justify-between px-3 text-left text-xs sm:text-sm ${
                      isMatched
                        ? 'border-[#2ca86e] bg-[#e6f9ef] text-[#176e45] opacity-70'
                        : isSelected
                        ? 'border-[#f2643d] bg-[#fff1ec] text-[#b93d1b]'
                        : ''
                    }`}
                  >
                    <span className="truncate">{word}</span>
                    {isMatched ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2ca86e]" />
                    ) : (
                      <Volume2 className="h-4 w-4 shrink-0 text-[#0d8291]" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Right Column: Dual-Coding SVG Visuals */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {shuffledVisualEntries.map((entry) => {
                const isMatched = matchedIds.includes(entry.id);
                const isSelected = selectedVisualId === entry.id;
                return (
                  <button
                    key={`vis_${entry.id}`}
                    type="button"
                    disabled={isMatched}
                    onClick={() => handleOpenVisualClick(entry)}
                    className={`clay-btn flex-col gap-1 px-1.5 py-2 ${
                      isMatched
                        ? 'border-[#2ca86e] bg-[#e6f9ef] opacity-60'
                        : isSelected
                        ? 'border-[#0d8291] bg-[#e6f6f8]'
                        : ''
                    }`}
                    aria-label={entry.vi}
                  >
                    <div className="flex h-12 w-full items-center justify-center overflow-hidden">
                      <MathVisualSvg
                        cue={entry.visualCue}
                        label={entry.visualLabel}
                        size={46}
                      />
                    </div>
                    {getOpenCardCaption(entry) && (
                      <span className="max-w-full truncate rounded-md bg-[#eef6fb] px-1.5 py-0.5 font-math text-[10px] font-bold text-[#0d8291]">
                        {getOpenCardCaption(entry)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
