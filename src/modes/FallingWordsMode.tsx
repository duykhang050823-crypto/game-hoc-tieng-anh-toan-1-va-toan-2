import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heart, Shield, Sparkles, Volume2, Zap } from 'lucide-react';
import type {
  CurriculumScope,
  RoundSummaryData,
  SpellingStandard,
  VocabEntry,
} from '../types/game';
import { VOCAB_BANK } from '../data/vocabBank';
import {
  buildMaskedHint,
  getDisplayWord,
  matchesCurriculumScope,
  matchesVocabEntry,
} from '../utils/spelling';
import { audioService } from '../services/audioService';
import type { MathIslandEngine } from '../engine/MathIslandEngine';
import type { FallingOrbDescriptor } from '../engine/gameScenes';
import { MathVisualSvg } from '../components/MathVisualSvg';

interface FallingWordsModeProps {
  engine: MathIslandEngine | null;
  spelling: SpellingStandard;
  curriculumScope: CurriculumScope;
  isPaused: boolean;
  roundKey: number;
  onRecordWords: (vocabIds: string[], isCorrect: boolean) => void;
  onCompleteRound: (summary: RoundSummaryData) => void;
}

interface ActiveOrb {
  uid: string;
  entry: VocabEntry;
  laneX: number; // -0.82 .. 0.82
  progress: number; // 0 .. 1
  speed: number;
  colorHex: string;
}

const TARGET_ROUND_WORDS = 10;
const ORB_COLORS = ['#0d8291', '#f2643d', '#2ca86e', '#e89b14', '#4da8f2'];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const FallingWordsMode: React.FC<FallingWordsModeProps> = ({
  engine,
  spelling,
  curriculumScope,
  isPaused,
  roundKey,
  onRecordWords,
  onCompleteRound,
}) => {
  const [tier, setTier] = useState<1 | 2 | 3>(1);
  const [zenMode, setZenMode] = useState(true);
  const [typed, setTyped] = useState('');
  const [hearts, setHearts] = useState(5);
  const [cleared, setCleared] = useState(0);
  const [resolvedCount, setResolvedCount] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [activeOrbs, setActiveOrbs] = useState<ActiveOrb[]>([]);
  const [correctionCard, setCorrectionCard] = useState<{
    entry: VocabEntry;
    displayWord: string;
  } | null>(null);
  const [lastShattered, setLastShattered] = useState<string | null>(null);

  const missedIdsRef = useRef<string[]>([]);
  const queueRef = useRef<VocabEntry[]>([]);
  const orbsRef = useRef<ActiveOrb[]>([]);
  const resolvedRef = useRef(0);
  const clearedRef = useRef(0);
  const scoreRef = useRef(0);
  const maxComboRef = useRef(0);
  const heartsRef = useRef(5);
  const comboRef = useRef(0);
  const finishedRef = useRef(false);
  const startTimeRef = useRef(Date.now());
  const spawnCooldownRef = useRef(0.3);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Select eligible 1-2 word math terms matching curriculum & tier
  const wordQueue = useMemo(() => {
    const eligible = VOCAB_BANK.filter(
      (v) =>
        v.fallingTier !== undefined &&
        matchesCurriculumScope(v.curriculum, curriculumScope)
    );
    const pool =
      eligible.length >= TARGET_ROUND_WORDS
        ? eligible
        : VOCAB_BANK.filter((v) => v.fallingTier !== undefined);

    // Prioritize matching tier difficulty (Tier 3 prioritizes longer/harder terms!)
    const prioritized = pool.filter((v) =>
      tier === 1
        ? v.fallingTier === 1
        : tier === 2
        ? (v.fallingTier ?? 1) <= 2
        : (v.fallingTier ?? 1) >= 2
    );
    const finalPool = prioritized.length >= TARGET_ROUND_WORDS ? prioritized : pool;
    return shuffle(finalPool).slice(0, TARGET_ROUND_WORDS);
  }, [curriculumScope, tier, roundKey]);

  const finishRound = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    engine?.syncFallingOrbs([]);
    audioService.playFanfare();
    onCompleteRound({
      mode: 'falling-words',
      modeTitle: `Đài Mây Gõ Phím (Cấp độ ${tier})`,
      correctCount: clearedRef.current,
      totalCount: TARGET_ROUND_WORDS,
      score: scoreRef.current,
      maxCombo: maxComboRef.current,
      missedVocabIds: missedIdsRef.current,
      durationSec: Math.round((Date.now() - startTimeRef.current) / 1000),
    });
  }, [engine, onCompleteRound, tier]);

  // Reset round on tier / scope / roundKey change
  useEffect(() => {
    engine?.setMode('falling-words');
    queueRef.current = [...wordQueue];
    orbsRef.current = [];
    setActiveOrbs([]);
    setTyped('');
    setHearts(5);
    heartsRef.current = 5;
    setCleared(0);
    clearedRef.current = 0;
    setResolvedCount(0);
    resolvedRef.current = 0;
    setScore(0);
    scoreRef.current = 0;
    setCombo(0);
    comboRef.current = 0;
    setMaxCombo(0);
    maxComboRef.current = 0;
    missedIdsRef.current = [];
    finishedRef.current = false;
    setCorrectionCard(null);
    setLastShattered(null);
    spawnCooldownRef.current = 0.25;
    startTimeRef.current = Date.now();
    setTimeout(() => inputRef.current?.focus(), 80);
  }, [engine, wordQueue, roundKey]);

  // Animation loop driving falling orbs & syncing 3D Three.js scene
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const step = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      if (!isPaused && !correctionCard && !finishedRef.current) {
        const maxConcurrent = tier === 1 ? 1 : tier === 2 ? 2 : 3;
        const baseSpeed =
          tier === 1 ? 0.068 : tier === 2 ? 0.088 : 0.105 + Math.min(comboRef.current, 6) * 0.009;

        // Spawn next cloud orb
        spawnCooldownRef.current -= dt;
        if (
          orbsRef.current.length < maxConcurrent &&
          queueRef.current.length > 0 &&
          spawnCooldownRef.current <= 0
        ) {
          const nextEntry = queueRef.current.shift()!;
          const laneChoices = [-0.62, 0, 0.62];
          const usedLanes = new Set(orbsRef.current.map((o) => o.laneX));
          const freeLane =
            laneChoices.find((l) => !usedLanes.has(l)) ??
            laneChoices[resolvedRef.current % laneChoices.length];

          const newOrb: ActiveOrb = {
            uid: `${nextEntry.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            entry: nextEntry,
            laneX: freeLane,
            progress: 0,
            speed: baseSpeed,
            colorHex: ORB_COLORS[(resolvedRef.current + orbsRef.current.length) % ORB_COLORS.length],
          };
          orbsRef.current = [...orbsRef.current, newOrb];
          spawnCooldownRef.current = tier === 1 ? 2.4 : tier === 2 ? 2.1 : 1.75;
        }

        // Advance active orbs
        let missedOrb: ActiveOrb | null = null;
        const remaining: ActiveOrb[] = [];
        for (const orb of orbsRef.current) {
          const nextProg = orb.progress + orb.speed * dt;
          if (nextProg >= 1.0 && !missedOrb) {
            missedOrb = orb;
          } else {
            remaining.push({ ...orb, progress: Math.min(0.99, nextProg) });
          }
        }
        orbsRef.current = remaining;

        if (missedOrb) {
          const disp = getDisplayWord(missedOrb.entry, spelling);
          onRecordWords([missedOrb.entry.id], false);
          missedIdsRef.current.push(missedOrb.entry.id);
          comboRef.current = 0;
          setCombo(0);
          resolvedRef.current += 1;
          setResolvedCount(resolvedRef.current);
          audioService.playWrong();
          audioService.speak(disp);

          if (!(tier === 1 && zenMode)) {
            heartsRef.current = Math.max(0, heartsRef.current - 1);
            setHearts(heartsRef.current);
          }

          setCorrectionCard({ entry: missedOrb.entry, displayWord: disp });
        }

        // Sync descriptors to 3D Three.js Observatory
        const descs: FallingOrbDescriptor[] = orbsRef.current.map((o) => {
          const word = getDisplayWord(o.entry, spelling);
          let hint: string | undefined;
          if (tier === 1) {
            hint = `Gõ: ${word}`;
          } else if (tier === 2 && o.progress >= 0.48) {
            hint = buildMaskedHint(word, 1);
          }
          return {
            uid: o.uid,
            laneX: o.laneX,
            progress: o.progress,
            labelPrimary: o.entry.vi,
            labelHint: hint,
            colorHex: o.colorHex,
          };
        });
        engine?.syncFallingOrbs(descs);
        setActiveOrbs(orbsRef.current);

        // Check round end
        if (
          !missedOrb &&
          (heartsRef.current <= 0 ||
            (queueRef.current.length === 0 && orbsRef.current.length === 0))
        ) {
          finishRound();
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [engine, isPaused, correctionCard, tier, zenMode, spelling, onRecordWords, finishRound]);

  // Auto-dismiss 2-second Correction Card when an orb hits bottom
  useEffect(() => {
    if (!correctionCard) return;
    const t = setTimeout(() => {
      setCorrectionCard(null);
      inputRef.current?.focus();
      if (
        heartsRef.current <= 0 ||
        (queueRef.current.length === 0 && orbsRef.current.length === 0)
      ) {
        finishRound();
      }
    }, 2200);
    return () => clearTimeout(t);
  }, [correctionCard, finishRound]);

  const tryMatchInput = (value: string) => {
    if (isPaused || correctionCard || finishedRef.current) return false;
    const match = orbsRef.current.find((o) => matchesVocabEntry(value, o.entry));
    if (!match) return false;

    const dispWord = getDisplayWord(match.entry, spelling);
    engine?.shatterFallingOrb(match.uid);
    orbsRef.current = orbsRef.current.filter((o) => o.uid !== match.uid);
    setActiveOrbs(orbsRef.current);
    setTyped('');

    const nextCombo = comboRef.current + 1;
    comboRef.current = nextCombo;
    setCombo(nextCombo);
    maxComboRef.current = Math.max(maxComboRef.current, nextCombo);
    setMaxCombo(maxComboRef.current);

    clearedRef.current += 1;
    setCleared(clearedRef.current);
    resolvedRef.current += 1;
    setResolvedCount(resolvedRef.current);

    scoreRef.current += 100 + tier * 25 + nextCombo * 15;
    setScore(scoreRef.current);

    setLastShattered(`${dispWord} — ${match.entry.vi}`);
    onRecordWords([match.entry.id], true);
    audioService.playZap();
    audioService.speak(dispWord);

    if (queueRef.current.length === 0 && orbsRef.current.length === 0) {
      setTimeout(() => finishRound(), 450);
    }
    return true;
  };

  const handleInputChange = (val: string) => {
    setTyped(val);
    tryMatchInput(val);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tryMatchInput(typed)) {
      audioService.playWrong();
    }
  };

  const lowestOrb = activeOrbs[0];

  return (
    <>
      {/* 2-Second Bottom-Hit Correction Card Overlay */}
      {correctionCard && (
        <div className="pointer-events-auto fixed inset-x-0 top-24 z-30 flex justify-center px-4">
          <div className="clay-panel-solid animate-pop-in flex items-center gap-3.5 rounded-3xl border-2 border-[#d93f4b] bg-[#fff5f6] px-5 py-3.5">
            <MathVisualSvg
              cue={correctionCard.entry.visualCue}
              label={correctionCard.entry.visualLabel}
              size={54}
            />
            <div>
              <div className="text-xs font-extrabold text-[#b42330]">
                Sửa lỗi nhanh (đã lưu để ôn lại)
              </div>
              <div className="font-display text-lg font-extrabold text-[#17304f]">
                {correctionCard.entry.vi} ={' '}
                <span className="text-[#0d8291]">{correctionCard.displayWord}</span>
              </div>
              <p className="text-xs font-semibold text-[#52708f]">
                {correctionCard.entry.explanation}
              </p>
            </div>
            <button
              type="button"
              onClick={() => audioService.speak(correctionCard.displayWord, true)}
              className="clay-btn h-10 w-10 shrink-0 p-0"
              aria-label="Nghe lại từ"
            >
              <Volume2 className="h-4 w-4 text-[#0d8291]" />
            </button>
          </div>
        </div>
      )}

      {/* Bottom Compact Typing Console */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center p-3 sm:p-5">
        <div className="pointer-events-auto clay-panel w-full max-w-2xl rounded-3xl p-4">
          {/* Status + 3-Tier Scaffolding Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div className="flex items-center gap-1 rounded-xl bg-[#f2ece0] p-1">
              {([1, 2, 3] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    setTier(lvl);
                    if (lvl === 1) setZenMode(true);
                  }}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                    tier === lvl
                      ? 'bg-[#0d8291] text-white'
                      : 'text-[#486582] hover:bg-[#e5dcc9]'
                  }`}
                >
                  Cấp {lvl}
                  {lvl === 1 ? ' (Tập gõ)' : lvl === 2 ? ' (Gợi ý)' : ' (Tăng tốc)'}
                </button>
              ))}
            </div>

            {tier === 1 && (
              <button
                type="button"
                onClick={() => setZenMode((z) => !z)}
                className={`cursor-pointer inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-extrabold ${
                  zenMode
                    ? 'border-[#2ca86e] bg-[#e6f9ef] text-[#176e45]'
                    : 'border-[#dfd4c0] bg-white text-[#5d7896]'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                <span>Zen Mode {zenMode ? 'Bật' : 'Tắt'}</span>
              </button>
            )}

            <div className="flex items-center gap-3 font-math text-xs font-bold tabular-nums sm:text-sm">
              <span className="text-[#0d8291]">
                {resolvedCount}/{TARGET_ROUND_WORDS}
              </span>
              <span className="text-[#2ca86e]">{score}đ</span>
              {!(tier === 1 && zenMode) && (
                <span className="inline-flex items-center gap-1 text-[#d93f4b]">
                  <Heart className="h-4 w-4 fill-[#d93f4b]" />
                  {hearts}
                </span>
              )}
              {combo >= 2 && (
                <span className="inline-flex items-center gap-0.5 rounded-lg bg-[#fff3d6] px-2 py-0.5 text-[#a66605]">
                  <Sparkles className="h-3.5 w-3.5" />×{combo}
                </span>
              )}
            </div>
          </div>

          {/* Active Target Helper Strip + Typing Input */}
          <form onSubmit={handleFormSubmit} className="flex items-center gap-2.5">
            {lowestOrb && (
              <div className="hidden shrink-0 items-center gap-2 rounded-2xl border-2 border-[#e5dac6] bg-[#faf5ea] px-3 py-1.5 sm:flex">
                <MathVisualSvg
                  cue={lowestOrb.entry.visualCue}
                  label={lowestOrb.entry.visualLabel}
                  size={36}
                />
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#17304f]">
                    {lowestOrb.entry.vi}
                  </div>
                  {tier === 1 && (
                    <div className="font-math text-xs font-bold text-[#7a90a6]">
                      {getDisplayWord(lowestOrb.entry, spelling)}
                    </div>
                  )}
                  {tier === 2 && lowestOrb.progress >= 0.48 && (
                    <div className="font-math text-xs font-bold text-[#0d8291]">
                      {buildMaskedHint(getDisplayWord(lowestOrb.entry, spelling), 1)}
                    </div>
                  )}
                </div>
              </div>
            )}

            <input
              ref={inputRef}
              type="text"
              value={typed}
              onChange={(e) => handleInputChange(e.target.value)}
              placeholder="Gõ từ tiếng Anh để phá mây..."
              autoComplete="off"
              spellCheck={false}
              className="h-12 flex-1 rounded-2xl border-2 border-[#0d8291] bg-white px-4 font-display text-base font-extrabold text-[#17304f] shadow-inner placeholder:text-[#8aa0b5] focus:outline-none focus:ring-2 focus:ring-[#0d8291]/30 sm:text-lg"
            />

            <button
              type="submit"
              className="clay-btn clay-btn-primary h-12 px-4 text-sm"
              aria-label="Bắn tia sáng"
            >
              <Zap className="h-5 w-5" />
              <span className="hidden sm:inline">Bắn!</span>
            </button>
          </form>

          {lastShattered && (
            <div className="mt-2 flex items-center justify-between text-xs font-bold text-[#2ca86e]">
              <span>Vừa phá vỡ: {lastShattered}</span>
              <span className="text-[#5d7896]">
                Tự động chấp nhận hoa/thường & Anh–Mỹ / Anh–Anh
              </span>
            </div>
          )}
        </div>
      </div>
    </>
  );
};
