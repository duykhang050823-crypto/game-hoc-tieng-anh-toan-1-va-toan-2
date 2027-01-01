import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  Check,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type {
  CurriculumScope,
  RoundSummaryData,
  SentenceBuilderQuestion,
  SpellingStandard,
} from '../types/game';
import { SENTENCE_BUILDER_BANK } from '../data/sentenceBuilderBank';
import { adaptSpelling, matchesCurriculumScope, normalizeAnswer } from '../utils/spelling';
import {
  glossaryFromVocabId,
  lookupGlossaryItem,
  type GlossaryChipItem,
} from '../utils/vocabLookup';
import { audioService } from '../services/audioService';
import type { MathIslandEngine } from '../engine/MathIslandEngine';
import type { SentenceBlock3DState } from '../engine/extraScenes';
import { TaskFeedbackBanner } from '../components/GameOverlays';

interface SentenceBuilderModeProps {
  engine: MathIslandEngine | null;
  spelling: SpellingStandard;
  curriculumScope: CurriculumScope;
  isPaused: boolean;
  roundKey: number;
  registerSentenceBlockHandler: (fn: ((uid: string) => void) | null) => void;
  onRecordWords: (vocabIds: string[], isCorrect: boolean) => void;
  onCompleteRound: (summary: RoundSummaryData) => void;
}

interface TokenBlock {
  uid: string;
  text: string;
  isOpener: boolean;
  isTrap: boolean;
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

function getTokens(q: SentenceBuilderQuestion, spelling: SpellingStandard): string[] {
  if (spelling === 'UK' && q.tokensUK) return q.tokensUK;
  return q.tokensUS.map((t) => adaptSpelling(t, spelling));
}

function getTrapToken(q: SentenceBuilderQuestion, spelling: SpellingStandard): string | null {
  if (spelling === 'UK' && q.trapTokenUK) return q.trapTokenUK;
  if (!q.trapTokenUS) return null;
  return adaptSpelling(q.trapTokenUS, spelling);
}

function buildSentenceKeywords(
  q: SentenceBuilderQuestion,
  spelling: SpellingStandard
): GlossaryChipItem[] {
  const items: GlossaryChipItem[] = [];
  const seen = new Set<string>();
  const trapNorm = q.trapTokenUS ? normalizeAnswer(q.trapTokenUS) : '';

  const pushUnique = (item: GlossaryChipItem | null) => {
    if (!item) return;
    const norm = normalizeAnswer(item.en);
    if (!norm || norm === trapNorm || seen.has(norm)) return;
    seen.add(norm);
    items.push(item);
  };

  for (const id of q.vocabIds) {
    pushUnique(glossaryFromVocabId(id, spelling));
  }
  for (const kw of q.keywordTokens ?? []) {
    pushUnique(lookupGlossaryItem(kw, spelling));
  }
  return items;
}

export const SentenceBuilderMode: React.FC<SentenceBuilderModeProps> = ({
  engine,
  spelling,
  curriculumScope,
  isPaused,
  roundKey,
  registerSentenceBlockHandler,
  onRecordWords,
  onCompleteRound,
}) => {
  const [level, setLevel] = useState<1 | 2>(1);

  const questions = useMemo(() => {
    const byLevel = SENTENCE_BUILDER_BANK.filter((q) => q.level === level);
    const scoped = byLevel.filter((q) => matchesCurriculumScope(q.curriculum, curriculumScope));
    const pool = scoped.length >= ROUND_SIZE ? scoped : byLevel;
    return shuffle(pool).slice(0, Math.min(ROUND_SIZE, pool.length));
  }, [level, curriculumScope, roundKey]);

  const [qIdx, setQIdx] = useState(0);
  const [trayBlocks, setTrayBlocks] = useState<TokenBlock[]>([]);
  const [placedUids, setPlacedUids] = useState<(string | null)[]>([]);
  const [answered, setAnswered] = useState<null | { isCorrect: boolean; fullSentence: string }>(
    null
  );
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const missedRef = useRef<string[]>([]);
  const startTimeRef = useRef(Date.now());

  const current = questions[qIdx];
  const expectedTokens = useMemo(
    () => (current ? getTokens(current, spelling) : []),
    [current, spelling]
  );
  const trapToken = useMemo(
    () => (current ? getTrapToken(current, spelling) : null),
    [current, spelling]
  );

  // Reset round on level / scope / roundKey
  useEffect(() => {
    engine?.setMode('sentence-builder');
    setQIdx(0);
    setScore(0);
    setCorrectCount(0);
    setCombo(0);
    setMaxCombo(0);
    setAnswered(null);
    missedRef.current = [];
    startTimeRef.current = Date.now();
  }, [engine, level, curriculumScope, roundKey]);

  // Build shuffled token blocks for each question
  useEffect(() => {
    if (!current) return;
    const rawBlocks: TokenBlock[] = expectedTokens.map((txt, idx) => ({
      uid: `${current.id}_tok_${idx}`,
      text: txt,
      isOpener: idx === 0,
      isTrap: false,
    }));
    if (trapToken && level === 2) {
      rawBlocks.push({
        uid: `${current.id}_trap`,
        text: trapToken,
        isOpener: false,
        isTrap: true,
      });
    }
    setTrayBlocks(shuffle(rawBlocks));
    setPlacedUids(Array(expectedTokens.length).fill(null));
    setAnswered(null);
  }, [current, expectedTokens, trapToken, level]);

  // Sync live 3D Word Blocks & Stone Dais slots with Three.js!
  useEffect(() => {
    if (!engine || !current || trayBlocks.length === 0) return;
    const state3D: SentenceBlock3DState[] = trayBlocks.map((blk) => {
      const slotIndex = placedUids.indexOf(blk.uid);
      return {
        uid: blk.uid,
        text: blk.text,
        isOpener: blk.isOpener,
        placedSlotIndex: slotIndex === -1 ? null : slotIndex,
      };
    });
    engine.syncSentenceBuilder(expectedTokens.length, state3D, level === 1);
  }, [engine, current, trayBlocks, placedUids, expectedTokens.length, level]);

  // Toggle a block between tray and stone dais (works for both 3D clicks & UI chips!)
  const handleToggleBlock = useCallback(
    (uid: string) => {
      if (answered || isPaused) return;
      audioService.playClick();
      setPlacedUids((prev) => {
        const existingSlot = prev.indexOf(uid);
        if (existingSlot !== -1) {
          const next = [...prev];
          next[existingSlot] = null;
          return next;
        }
        const emptySlot = prev.indexOf(null);
        if (emptySlot === -1) return prev;
        const next = [...prev];
        next[emptySlot] = uid;
        return next;
      });
    },
    [answered, isPaused]
  );

  // Register Three.js 3D word block click handler
  useEffect(() => {
    registerSentenceBlockHandler(handleToggleBlock);
    return () => registerSentenceBlockHandler(null);
  }, [registerSentenceBlockHandler, handleToggleBlock]);

  const handleResetSlots = () => {
    if (answered || isPaused) return;
    audioService.playClick();
    setPlacedUids(Array(expectedTokens.length).fill(null));
  };

  const handleVerifySentence = () => {
    if (!current || answered || isPaused) return;
    const placedTexts = placedUids.map(
      (uid) => trayBlocks.find((b) => b.uid === uid)?.text ?? ''
    );
    const fullExpected = expectedTokens.join(' ');
    const fullUser = placedTexts.join(' ');
    const isCorrect =
      normalizeAnswer(fullUser) === normalizeAnswer(fullExpected) &&
      placedTexts.every((t, i) => normalizeAnswer(t) === normalizeAnswer(expectedTokens[i]));

    onRecordWords(current.vocabIds, isCorrect);
    engine?.celebrateSentenceBuilder(isCorrect);

    if (isCorrect) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      setCorrectCount((c) => c + 1);
      setScore((s) => s + (level === 2 ? 160 : 120) + nextCombo * 20);
      audioService.playCorrect(nextCombo);
      audioService.speak(fullExpected, true, 0.92);
    } else {
      setCombo(0);
      missedRef.current.push(...current.vocabIds);
      audioService.playWrong();
      audioService.speak(fullExpected, true, 0.88);
    }

    setAnswered({ isCorrect, fullSentence: fullExpected });
  };

  const handleNext = () => {
    if (qIdx + 1 < questions.length) {
      setQIdx(qIdx + 1);
    } else {
      audioService.playFanfare();
      onCompleteRound({
        mode: 'sentence-builder',
        modeTitle: `Xếp Khối Thành Câu 3D (Cấp ${level})`,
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

  const allSlotsFilled = placedUids.every((u) => u !== null);
  const blockByUid = Object.fromEntries(trayBlocks.map((b) => [b.uid, b]));
  const keywords = buildSentenceKeywords(current, spelling);
  const trapInfo = trapToken ? lookupGlossaryItem(trapToken, spelling) : null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center p-3 sm:p-5">
      <div className="pointer-events-auto clay-panel w-full max-w-4xl rounded-3xl p-4 sm:p-5">
        {/* Top Row: Progress, 2-Level Scaffolding Switcher, Score */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#ece3d1] pb-2.5">
          <div className="flex items-center gap-2">
            <span className="rounded-xl bg-[#e07a2f] px-2.5 py-1 font-math text-xs font-bold text-white tabular-nums">
              Câu {qIdx + 1}/{questions.length}
            </span>
            {level === 2 && trapToken && (
              <span className="hidden rounded-xl bg-[#fff3d6] px-2.5 py-1 text-xs font-extrabold text-[#9e5c05] sm:inline">
                Cẩn thận: có 1 khối từ bẫy thừa!
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-[#f2ece0] p-1">
            <button
              type="button"
              onClick={() => setLevel(1)}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                level === 1 ? 'bg-[#0d8291] text-white' : 'text-[#486582] hover:bg-[#e5dcc9]'
              }`}
            >
              Cấp 1: Cơ bản (4–6 từ)
            </button>
            <button
              type="button"
              onClick={() => setLevel(2)}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                level === 2 ? 'bg-[#f2643d] text-white' : 'text-[#486582] hover:bg-[#e5dcc9]'
              }`}
            >
              Cấp 2: Nâng cao (+1 từ bẫy)
            </button>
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

        {/* Vietnamese Meaning Clue */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold text-[#17304f] sm:text-sm">
            Xếp khối thành câu tiếng Anh có nghĩa:{' '}
            <span className="text-[#0d8291]">“{current.viTranslation}”</span>
          </div>
          {level === 1 && !answered && (
            <span className="rounded-lg bg-[#fff1eb] px-2 py-0.5 text-[11px] font-extrabold text-[#c94723]">
              Khối viền cam là từ mở đầu câu
            </span>
          )}
        </div>

        {/* Synced Sentence Dais Slots + Tray Chips OR Full Post-Answer Feedback */}
        {!answered ? (
          <div className="mt-3 space-y-3">
            {/* Placed Sentence Strip */}
            <div className="flex min-h-[50px] flex-wrap items-center gap-1.5 rounded-2xl border-2 border-[#d8cbb4] bg-[#faf6ec] p-2">
              {placedUids.map((uid, slotIdx) => {
                const blk = uid ? blockByUid[uid] : null;
                return blk ? (
                  <button
                    key={`slot-${slotIdx}`}
                    type="button"
                    onClick={() => handleToggleBlock(blk.uid)}
                    className={`clay-btn h-9 px-3 text-xs sm:text-sm ${
                      blk.isOpener && level === 1
                        ? 'border-[#f2643d] bg-[#fff2eb] text-[#b83e1c]'
                        : 'border-[#0d8291] bg-[#e6f6f8] text-[#095f6b]'
                    }`}
                    title="Bấm để trả khối về khay"
                  >
                    {blk.text}
                  </button>
                ) : (
                  <span
                    key={`slot-${slotIdx}`}
                    className={`inline-flex h-9 min-w-[54px] items-center justify-center rounded-xl border-2 border-dashed px-2 font-math text-xs font-bold ${
                      slotIdx === 0 && level === 1
                        ? 'border-[#f2643d] bg-[#fff6f2] text-[#d95730]'
                        : 'border-[#cbbca3] bg-white/60 text-[#9aa8b8]'
                    }`}
                  >
                    {slotIdx + 1}
                  </span>
                );
              })}
            </div>

            {/* Shuffled Word Tray + Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-1 flex-wrap gap-1.5">
                {trayBlocks.map((blk) => {
                  const isPlaced = placedUids.includes(blk.uid);
                  return (
                    <button
                      key={blk.uid}
                      type="button"
                      disabled={isPlaced}
                      onClick={() => handleToggleBlock(blk.uid)}
                      className={`clay-btn h-10 px-3 text-xs sm:text-sm ${
                        blk.isOpener && level === 1 && !isPlaced
                          ? 'border-[#f2643d] bg-[#fff3ec] text-[#b83e1c]'
                          : ''
                      }`}
                    >
                      {blk.text}
                    </button>
                  );
                })}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetSlots}
                  className="clay-btn h-10 px-3 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#5d7896]" />
                  <span>Xếp lại</span>
                </button>
                <button
                  type="button"
                  disabled={!allSlotsFilled}
                  onClick={handleVerifySentence}
                  className="clay-btn clay-btn-primary h-10 px-4 text-xs sm:text-sm"
                >
                  <Check className="h-4 w-4" />
                  <span>Kiểm tra</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            <TaskFeedbackBanner
              isCorrect={answered.isCorrect}
              headline={
                answered.isCorrect
                  ? `Tuyệt vời! ${answered.fullSentence}`
                  : `Câu chuẩn: ${answered.fullSentence}`
              }
              explanation={`Dịch nghĩa: ${current.viTranslation} — ${current.feedback}`}
              speakText={answered.fullSentence}
              onNext={handleNext}
              nextLabel={qIdx + 1 < questions.length ? 'Câu tiếp theo' : 'Xem tổng kết'}
            />

            {/* Full Clickable Keyword Glossary + Level 2 Trap Word Explanation */}
            <div
              className="animate-pop-in rounded-2xl border-2 border-[#e5dac6] bg-[#fffdf8] px-3.5 py-2.5"
              aria-label="Giải nghĩa từng từ khóa"
            >
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold text-[#46627f]">
                <BookMarked className="h-3.5 w-3.5 text-[#0d8291]" />
                <span>Giải nghĩa từng từ khóa (bấm từng thẻ để nghe phát âm):</span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {keywords.map((chip) => (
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

              {/* Level 2 Trap Word Explanation Card */}
              {level === 2 && trapToken && trapInfo && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#f2c4c7] bg-[#fff3f4] px-3 py-2 text-xs">
                  <div className="flex items-start gap-2 text-[#7a1e26]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#d93f4b]" />
                    <div>
                      <span className="font-display font-extrabold">
                        Từ bẫy thừa — {trapToken} ({trapInfo.vi}):{' '}
                      </span>
                      <span className="font-semibold">
                        {current.trapExplanation ?? 'Từ này không phù hợp ngữ cảnh câu toán học trên.'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => audioService.speak(trapToken, true)}
                    className="clay-btn h-7 shrink-0 px-2 text-[11px]"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[#d93f4b]" />
                    <span>Nghe</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
