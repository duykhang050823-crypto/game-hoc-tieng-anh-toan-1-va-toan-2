import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Blocks,
  Boxes,
  CloudLightning,
  Compass,
  GitFork,
  Headphones,
  Puzzle,
} from 'lucide-react';
import type {
  CurriculumScope,
  GameModeId,
  PlayerProgress,
  RoundSummaryData,
  SpellingStandard,
} from './types/game';
import { VOCAB_BANK } from './data/vocabBank';
import { audioService } from './services/audioService';
import {
  computeMasteryPercent,
  getReviewQueueIds,
  loadProgress,
  recordRoundFinished,
  recordWordOutcome,
  saveProgress,
} from './services/storageService';
import { MathIslandEngine } from './engine/MathIslandEngine';
import { HUB_ISLANDS } from './engine/hubScene';
import { TopHud } from './components/TopHud';
import {
  PauseModal,
  RoundSummaryModal,
  SpacedReviewModal,
} from './components/GameOverlays';
import { WordVaultModal } from './components/WordVaultModal';
import { FillBlankMode } from './modes/FillBlankMode';
import { FallingWordsMode } from './modes/FallingWordsMode';
import { VisualMatchMode } from './modes/VisualMatchMode';
import { CategorySorterMode } from './modes/CategorySorterMode';
import { ChartProbTfMode } from './modes/ChartProbTfMode';
import { ListenLabMode } from './modes/ListenLabMode';
import { SentenceBuilderMode } from './modes/SentenceBuilderMode';

const MODE_TITLES: Record<GameModeId, string> = {
  hub: 'Đảo Toán Học 3D',
  'fill-blank': '1. Cầu Pha Lê — Điền từ vào chỗ trống',
  'falling-words': '2. Đài Mây Gõ Phím — Từ vựng rơi',
  'visual-match': '3. Bảo Tàng Hình 3D — Ghép cặp & Lật thẻ',
  'category-sorter': '4. Quảng Trường 4 Cổng — Phân loại siêu tốc',
  'chart-prob-tf': '5. Tháp Biểu Đồ, Xác Suất & Đúng/Sai',
  'listen-lab': '6. Phòng Thí Nghiệm Nghe Lệnh 3D',
  'sentence-builder': '7. Xếp Khối Thành Câu Toán Học 3D',
};

const MODE_ICONS: Record<Exclude<GameModeId, 'hub'>, React.FC<{ className?: string }>> = {
  'fill-blank': Puzzle,
  'falling-words': CloudLightning,
  'visual-match': Boxes,
  'category-sorter': GitFork,
  'chart-prob-tf': BarChart3,
  'listen-lab': Headphones,
  'sentence-builder': Blocks,
};

export const App: React.FC = () => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MathIslandEngine | null>(null);
  const [engineReady, setEngineReady] = useState<MathIslandEngine | null>(null);

  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [activeMode, setActiveMode] = useState<GameModeId>('hub');
  const [hoveredIsland, setHoveredIsland] = useState<Exclude<GameModeId, 'hub'> | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [roundKey, setRoundKey] = useState(1);
  const [showVault, setShowVault] = useState(false);
  const [summary, setSummary] = useState<RoundSummaryData | null>(null);
  const [reviewDrillIds, setReviewDrillIds] = useState<string[] | null>(null);

  // Refs bridging Three.js raycast clicks into active mode React handlers
  const memoryClickRef = useRef<((uid: string) => void) | null>(null);
  const gateClickRef = useRef<((gateIdx: number) => void) | null>(null);
  const labObjClickRef = useRef<((objId: string) => void) | null>(null);
  const clockDialRef = useRef<((minute: number) => void) | null>(null);
  const sentenceBlockRef = useRef<((uid: string) => void) | null>(null);

  const registerMemoryClickHandler = useCallback(
    (fn: ((uid: string) => void) | null) => {
      memoryClickRef.current = fn;
    },
    []
  );
  const registerGateClickHandler = useCallback(
    (fn: ((gateIdx: number) => void) | null) => {
      gateClickRef.current = fn;
    },
    []
  );
  const registerLabObjectHandler = useCallback(
    (fn: ((objId: string) => void) | null) => {
      labObjClickRef.current = fn;
    },
    []
  );
  const registerClockDialHandler = useCallback(
    (fn: ((minute: number) => void) | null) => {
      clockDialRef.current = fn;
    },
    []
  );
  const registerSentenceBlockHandler = useCallback(
    (fn: ((uid: string) => void) | null) => {
      sentenceBlockRef.current = fn;
    },
    []
  );

  // Persist progress & keep audio/engine settings synced
  useEffect(() => {
    saveProgress(progress);
    audioService.configure({
      soundEnabled: progress.soundEnabled,
      speechEnabled: progress.speechEnabled && progress.soundEnabled,
      spelling: progress.spelling,
    });
    engineRef.current?.setReducedMotion(progress.reducedMotion);
    engineRef.current?.setGraphicsQuality(progress.graphicsQuality);
  }, [progress]);

  const enterMode = useCallback((mode: GameModeId) => {
    audioService.playClick();
    audioService.stopSpeech();
    setSummary(null);
    setIsPaused(false);
    setHoveredIsland(null);
    setActiveMode(mode);
    setRoundKey((k) => k + 1);
    if (mode === 'hub') {
      engineRef.current?.setMode('hub');
    }
  }, []);

  // Suspend 3D canvas interactions whenever any overlay modal is open
  useEffect(() => {
    const modalOpen = showVault || isPaused || Boolean(summary) || Boolean(reviewDrillIds);
    engineRef.current?.setInteractionPaused(modalOpen);
  }, [showVault, isPaused, summary, reviewDrillIds]);

  // Mount Three.js engine once
  useEffect(() => {
    if (!canvasHostRef.current) return;
    const engine = new MathIslandEngine(canvasHostRef.current, {
      onSelectHubIsland: (islandMode) => enterMode(islandMode),
      onHoverHubIsland: (islandMode) => setHoveredIsland(islandMode),
      onClickMemoryCard: (uid) => memoryClickRef.current?.(uid),
      onClickSorterGate: (gateIndex) => gateClickRef.current?.(gateIndex),
      onClickLabObject: (objId) => labObjClickRef.current?.(objId),
      onDialClockMinute: (minute) => clockDialRef.current?.(minute),
      onClickSentenceBlock: (uid) => sentenceBlockRef.current?.(uid),
    });
    engine.setReducedMotion(progress.reducedMotion);
    engine.setGraphicsQuality(progress.graphicsQuality);
    engineRef.current = engine;
    setEngineReady(engine);

    return () => {
      engine.dispose();
      engineRef.current = null;
      setEngineReady(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enterMode]);

  // Escape key closes open modals or toggles Pause inside any game
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showVault) {
        setShowVault(false);
      } else if (reviewDrillIds) {
        setReviewDrillIds(null);
      } else if (activeMode !== 'hub' && !summary) {
        setIsPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeMode, summary, showVault, reviewDrillIds]);

  const handleRecordWords = useCallback((vocabIds: string[], isCorrect: boolean) => {
    setProgress((prev) => recordWordOutcome(prev, vocabIds, isCorrect));
  }, []);

  const handleCompleteRound = useCallback((roundData: RoundSummaryData) => {
    setProgress((prev) => recordRoundFinished(prev, roundData.mode, roundData.score));
    setSummary(roundData);
  }, []);

  const handleWordMasteredInDrill = useCallback((vocabId: string) => {
    setProgress((prev) => recordWordOutcome(prev, [vocabId], true));
  }, []);

  const masteryPercent = useMemo(
    () => computeMasteryPercent(progress, VOCAB_BANK.length),
    [progress]
  );
  const reviewQueueIds = useMemo(() => getReviewQueueIds(progress), [progress]);

  const hoveredMeta = HUB_ISLANDS.find((h) => h.id === hoveredIsland);

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Full-Bleed Interactive 3D Three.js Canvas */}
      <div
        ref={canvasHostRef}
        className="fixed inset-0 z-0 h-full w-full touch-none"
        aria-label="Không gian Đảo Toán Học 3D tương tác"
      />

      {/* Persistent Compact Top HUD */}
      <TopHud
        activeMode={activeMode}
        progress={progress}
        masteryPercent={masteryPercent}
        reviewCount={reviewQueueIds.length}
        onGoHome={() => enterMode('hub')}
        onOpenVault={() => {
          audioService.playClick();
          setShowVault(true);
        }}
        onOpenPause={() => {
          audioService.playClick();
          setIsPaused(true);
        }}
        onChangeSpelling={(spelling: SpellingStandard) => {
          audioService.playClick();
          setProgress((p) => ({ ...p, spelling }));
        }}
        onChangeScope={(curriculumScope: CurriculumScope) => {
          audioService.playClick();
          setProgress((p) => ({ ...p, curriculumScope }));
        }}
        onToggleSound={() => {
          setProgress((p) => ({
            ...p,
            soundEnabled: !p.soundEnabled,
            speechEnabled: !p.soundEnabled,
          }));
        }}
        onToggleReducedMotion={() => {
          audioService.playClick();
          setProgress((p) => ({ ...p, reducedMotion: !p.reducedMotion }));
        }}
        onToggleGraphicsQuality={() => {
          audioService.playClick();
          setProgress((p) => ({
            ...p,
            graphicsQuality: p.graphicsQuality === 'high' ? 'lite' : 'high',
          }));
        }}
        onStartQuickReview={() => {
          audioService.playClick();
          setReviewDrillIds(reviewQueueIds.slice(0, 10));
        }}
      />

      {/* HUB MODE: Compact 7-Station Tactile Dock (integrated hint line prevents 3D overlap) */}
      {activeMode === 'hub' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center p-2.5 sm:p-4">
          <nav
            aria-label="Chọn nhanh 7 trò chơi toán tiếng Anh"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            className="pointer-events-auto clay-panel w-full max-w-6xl rounded-3xl p-2"
          >
            <div className="mb-1.5 flex items-center justify-between px-1.5 text-xs font-bold text-[#46627f]">
              {hoveredMeta ? (
                <div className="flex items-center gap-2 font-extrabold text-[#17304f]">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: hoveredMeta.colorHex }}
                  />
                  <span>{hoveredMeta.titleVi}</span>
                  <span className="text-[#5d7896]">· Bấm để bắt đầu lượt chơi 8–10 câu</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <Compass className="h-3.5 w-3.5 text-[#0d8291]" />
                  <span>
                    Kéo xoay Đảo Toán Học 3D và bấm vào 1 trong 7 hòn đảo hoặc chọn nhanh bên dưới:
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
              {HUB_ISLANDS.map((island) => {
                const Icon = MODE_ICONS[island.id];
                const best = progress.bestScores[island.id];
                const isHover = hoveredIsland === island.id;
                return (
                  <button
                    key={island.id}
                    type="button"
                    data-mode-id={island.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      enterMode(island.id);
                    }}
                    onMouseEnter={() => setHoveredIsland(island.id)}
                    onMouseLeave={() => setHoveredIsland(null)}
                    style={{
                      borderColor: isHover ? island.colorHex : undefined,
                    }}
                    className="clay-btn flex-col items-start gap-1 rounded-2xl px-2.5 py-2 text-left"
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: island.colorHex }}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      {best !== undefined && (
                        <span className="rounded-lg bg-[#faf3e3] px-1.5 py-0.5 font-math text-[10px] font-bold text-[#a36606]">
                          {best}đ
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 w-full truncate font-display text-xs font-extrabold text-[#17304f]">
                      {island.titleVi}
                    </div>
                    <div className="w-full truncate text-[10px] font-bold text-[#5d7896]">
                      {island.subtitleEn}
                    </div>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      )}

      {/* ACTIVE GAME MODES */}
      {activeMode === 'fill-blank' && (
        <FillBlankMode
          engine={engineReady}
          spelling={progress.spelling}
          curriculumScope={progress.curriculumScope}
          isPaused={isPaused || Boolean(summary) || showVault}
          roundKey={roundKey}
          onRecordWords={handleRecordWords}
          onCompleteRound={handleCompleteRound}
        />
      )}

      {activeMode === 'falling-words' && (
        <FallingWordsMode
          engine={engineReady}
          spelling={progress.spelling}
          curriculumScope={progress.curriculumScope}
          isPaused={isPaused || Boolean(summary) || showVault}
          roundKey={roundKey}
          onRecordWords={handleRecordWords}
          onCompleteRound={handleCompleteRound}
        />
      )}

      {activeMode === 'visual-match' && (
        <VisualMatchMode
          engine={engineReady}
          spelling={progress.spelling}
          curriculumScope={progress.curriculumScope}
          isPaused={isPaused || Boolean(summary) || showVault}
          roundKey={roundKey}
          registerMemoryClickHandler={registerMemoryClickHandler}
          onRecordWords={handleRecordWords}
          onCompleteRound={handleCompleteRound}
        />
      )}

      {activeMode === 'category-sorter' && (
        <CategorySorterMode
          engine={engineReady}
          spelling={progress.spelling}
          curriculumScope={progress.curriculumScope}
          isPaused={isPaused || Boolean(summary) || showVault}
          roundKey={roundKey}
          registerGateClickHandler={registerGateClickHandler}
          onRecordWords={handleRecordWords}
          onCompleteRound={handleCompleteRound}
        />
      )}

      {activeMode === 'chart-prob-tf' && (
        <ChartProbTfMode
          engine={engineReady}
          spelling={progress.spelling}
          curriculumScope={progress.curriculumScope}
          isPaused={isPaused || Boolean(summary) || showVault}
          roundKey={roundKey}
          onRecordWords={handleRecordWords}
          onCompleteRound={handleCompleteRound}
        />
      )}

      {activeMode === 'listen-lab' && (
        <ListenLabMode
          engine={engineReady}
          spelling={progress.spelling}
          curriculumScope={progress.curriculumScope}
          isPaused={isPaused || Boolean(summary) || showVault}
          roundKey={roundKey}
          registerLabObjectHandler={registerLabObjectHandler}
          registerClockDialHandler={registerClockDialHandler}
          onRecordWords={handleRecordWords}
          onCompleteRound={handleCompleteRound}
        />
      )}

      {activeMode === 'sentence-builder' && (
        <SentenceBuilderMode
          engine={engineReady}
          spelling={progress.spelling}
          curriculumScope={progress.curriculumScope}
          isPaused={isPaused || Boolean(summary) || showVault}
          roundKey={roundKey}
          registerSentenceBlockHandler={registerSentenceBlockHandler}
          onRecordWords={handleRecordWords}
          onCompleteRound={handleCompleteRound}
        />
      )}

      {/* OVERLAYS: PAUSE, ROUND SUMMARY, SPACED RETRIEVAL DRILL, WORD VAULT */}
      {isPaused && activeMode !== 'hub' && !summary && (
        <PauseModal
          modeTitle={MODE_TITLES[activeMode]}
          onResume={() => {
            audioService.playClick();
            setIsPaused(false);
          }}
          onRestart={() => enterMode(activeMode)}
          onGoHome={() => enterMode('hub')}
        />
      )}

      {summary && (
        <RoundSummaryModal
          summary={summary}
          spelling={progress.spelling}
          onReplay={() => enterMode(summary.mode)}
          onGoHome={() => enterMode('hub')}
          onStartMissedDrill={(ids) => {
            setSummary(null);
            setReviewDrillIds(ids);
          }}
        />
      )}

      {reviewDrillIds && (
        <SpacedReviewModal
          vocabIds={reviewDrillIds}
          spelling={progress.spelling}
          onWordMastered={handleWordMasteredInDrill}
          onClose={() => setReviewDrillIds(null)}
        />
      )}

      {showVault && (
        <WordVaultModal
          progress={progress}
          reviewIds={reviewQueueIds}
          onClose={() => setShowVault(false)}
          onStartReviewDrill={(ids) => {
            setShowVault(false);
            setReviewDrillIds(ids.slice(0, 10));
          }}
        />
      )}
    </div>
  );
};

export default App;
