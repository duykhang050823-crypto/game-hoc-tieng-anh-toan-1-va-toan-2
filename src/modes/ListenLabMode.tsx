import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  Check,
  Clock,
  Droplets,
  Eye,
  EyeOff,
  Gauge,
  Headphones,
  RotateCcw,
  Shapes,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type {
  CurriculumScope,
  ListenLabTask,
  RoundSummaryData,
  SpellingStandard,
} from '../types/game';
import { LISTEN_LAB_BANK } from '../data/listenLabBank';
import { adaptSpelling, matchesCurriculumScope, normalizeAnswer } from '../utils/spelling';
import {
  glossaryFromVocabId,
  lookupGlossaryItem,
  type GlossaryChipItem,
} from '../utils/vocabLookup';
import { audioService } from '../services/audioService';
import type { MathIslandEngine } from '../engine/MathIslandEngine';
import { TaskFeedbackBanner } from '../components/GameOverlays';

interface ListenLabModeProps {
  engine: MathIslandEngine | null;
  spelling: SpellingStandard;
  curriculumScope: CurriculumScope;
  isPaused: boolean;
  roundKey: number;
  registerLabObjectHandler: (fn: ((objId: string) => void) | null) => void;
  registerClockDialHandler: (fn: ((minute: number) => void) | null) => void;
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

function getCommandText(task: ListenLabTask, spelling: SpellingStandard): string {
  if (spelling === 'UK' && task.commandUK) return task.commandUK;
  return adaptSpelling(task.commandUS, spelling);
}

function buildLabGlossary(task: ListenLabTask, spelling: SpellingStandard): GlossaryChipItem[] {
  const items: GlossaryChipItem[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: GlossaryChipItem | null) => {
    if (!item) return;
    const norm = normalizeAnswer(item.en);
    if (!norm || /^\d+$/.test(norm) || seen.has(norm)) return;
    seen.add(norm);
    items.push(item);
  };

  if (task.kind === 'shape_compare') {
    for (const obj of task.objects) {
      pushUnique({
        key: obj.id,
        en: adaptSpelling(obj.labelEn, spelling),
        vi: obj.labelVi,
        fromVocabBank: true,
      });
    }
  }

  for (const id of task.vocabIds) {
    pushUnique(glossaryFromVocabId(id, spelling));
  }

  for (const extra of task.extraGlossaryTerms ?? []) {
    pushUnique(lookupGlossaryItem(extra, spelling));
  }

  return items;
}

export const ListenLabMode: React.FC<ListenLabModeProps> = ({
  engine,
  spelling,
  curriculumScope,
  isPaused,
  roundKey,
  registerLabObjectHandler,
  registerClockDialHandler,
  onRecordWords,
  onCompleteRound,
}) => {
  // Alternating 9-task round: 3 Clock Lab + 3 Liquid Lab + 3 Shape/Compare Lab
  const tasks = useMemo<ListenLabTask[]>(() => {
    const pickByKind = (kind: ListenLabTask['kind']) => {
      const scoped = LISTEN_LAB_BANK.filter(
        (t) => t.kind === kind && matchesCurriculumScope(t.curriculum, curriculumScope)
      );
      const all = LISTEN_LAB_BANK.filter((t) => t.kind === kind);
      return shuffle(scoped.length >= 3 ? scoped : all).slice(0, 3);
    };
    const clocks = pickByKind('clock');
    const liquids = pickByKind('liquid');
    const shapes = pickByKind('shape_compare');
    const interleaved: ListenLabTask[] = [];
    for (let i = 0; i < 3; i++) {
      if (clocks[i]) interleaved.push(clocks[i]);
      if (liquids[i]) interleaved.push(liquids[i]);
      if (shapes[i]) interleaved.push(shapes[i]);
    }
    return interleaved;
  }, [curriculumScope, roundKey]);

  const [tIdx, setTIdx] = useState(0);
  const [showTranscript, setShowTranscript] = useState(false);

  // Sub-lab interactive state
  const [clockHour, setClockHour] = useState(12);
  const [clockMinute, setClockMinute] = useState(0);
  const [liquidMl, setLiquidMl] = useState(0);
  const [selectedObjId, setSelectedObjId] = useState<string | null>(null);

  const [answered, setAnswered] = useState<null | { isCorrect: boolean }>(null);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const missedRef = useRef<string[]>([]);
  const startTimeRef = useRef(Date.now());

  const current = tasks[tIdx];
  const commandEn = current ? getCommandText(current, spelling) : '';

  const playCommand = useCallback(
    (rate = 0.95) => {
      if (!commandEn) return;
      engine?.pulseListenLabSpeak();
      audioService.speak(commandEn, true, rate);
    },
    [commandEn, engine]
  );

  // Reset round
  useEffect(() => {
    engine?.setMode('listen-lab');
    setTIdx(0);
    setScore(0);
    setCorrectCount(0);
    setCombo(0);
    setMaxCombo(0);
    setAnswered(null);
    missedRef.current = [];
    startTimeRef.current = Date.now();
  }, [engine, curriculumScope, roundKey]);

  // Setup each task in 3D + auto-speak command
  useEffect(() => {
    if (!current || !engine) return;
    setShowTranscript(false);
    setAnswered(null);
    setClockHour(12);
    setClockMinute(0);
    setLiquidMl(0);
    setSelectedObjId(null);

    engine.setListenLabTask(current);
    const speakTimer = window.setTimeout(() => {
      engine.pulseListenLabSpeak();
      audioService.speak(getCommandText(current, spelling), false, 0.94);
    }, 260);

    return () => window.clearTimeout(speakTimer);
  }, [engine, current, spelling]);

  // Sync Clock & Liquid values live to 3D scene
  useEffect(() => {
    if (current?.kind === 'clock') {
      engine?.setListenLabClock(clockHour, clockMinute);
    }
  }, [engine, current, clockHour, clockMinute]);

  useEffect(() => {
    if (current?.kind === 'liquid') {
      engine?.setListenLabLiquid(liquidMl);
    }
  }, [engine, current, liquidMl]);

  useEffect(() => {
    if (current?.kind === 'shape_compare') {
      engine?.setListenLabSelectedObject(selectedObjId);
    }
  }, [engine, current, selectedObjId]);

  const finishEvaluate = useCallback(
    (isCorrect: boolean) => {
      if (!current || answered || isPaused) return;
      onRecordWords(current.vocabIds, isCorrect);
      engine?.celebrateListenLab(isCorrect);

      if (isCorrect) {
        const nextCombo = combo + 1;
        setCombo(nextCombo);
        setMaxCombo((m) => Math.max(m, nextCombo));
        setCorrectCount((c) => c + 1);
        setScore((s) => s + 130 + nextCombo * 20);
        audioService.playCorrect(nextCombo);
      } else {
        setCombo(0);
        missedRef.current.push(...current.vocabIds);
        audioService.playWrong();
      }
      setShowTranscript(true);
      setAnswered({ isCorrect });
    },
    [current, answered, isPaused, onRecordWords, engine, combo]
  );

  // Direct 3D object click handler for Shape & Compare Lab
  const handleSelectShapeObject = useCallback(
    (objId: string) => {
      if (!current || current.kind !== 'shape_compare' || answered || isPaused) return;
      audioService.playClick();
      setSelectedObjId(objId);
      finishEvaluate(objId === current.correctObjectId);
    },
    [current, answered, isPaused, finishEvaluate]
  );

  // Direct 3D clock face click handler (snaps minute hand to 0/15/30/45)
  const handleClockDialMinute = useCallback(
    (min: number) => {
      if (!current || current.kind !== 'clock' || answered || isPaused) return;
      audioService.playClick();
      setClockMinute(min);
    },
    [current, answered, isPaused]
  );

  useEffect(() => {
    registerLabObjectHandler(handleSelectShapeObject);
    registerClockDialHandler(handleClockDialMinute);
    return () => {
      registerLabObjectHandler(null);
      registerClockDialHandler(null);
    };
  }, [
    registerLabObjectHandler,
    registerClockDialHandler,
    handleSelectShapeObject,
    handleClockDialMinute,
  ]);

  const handleCheckClock = () => {
    if (!current || current.kind !== 'clock') return;
    finishEvaluate(clockHour === current.targetHour && clockMinute === current.targetMinute);
  };

  const handleCheckLiquid = () => {
    if (!current || current.kind !== 'liquid') return;
    finishEvaluate(liquidMl === current.targetMl);
  };

  const handleNext = () => {
    if (tIdx + 1 < tasks.length) {
      setTIdx(tIdx + 1);
    } else {
      audioService.playFanfare();
      onCompleteRound({
        mode: 'listen-lab',
        modeTitle: 'Phòng Thí Nghiệm Nghe Lệnh 3D (Listen & Act Lab)',
        correctCount,
        totalCount: tasks.length,
        score,
        maxCombo,
        missedVocabIds: missedRef.current,
        durationSec: Math.round((Date.now() - startTimeRef.current) / 1000),
      });
    }
  };

  if (!current) return null;

  const subLabBadge =
    current.kind === 'clock'
      ? { label: 'Đồng hồ 3D (Clock Lab)', color: '#0d8291', icon: Clock }
      : current.kind === 'liquid'
      ? { label: 'Bình đo chất lỏng 3D (Liquid Lab)', color: '#2d9cdb', icon: Droplets }
      : { label: 'Hình học & So sánh 3D (Shape Lab)', color: '#2ca86e', icon: Shapes };

  const SubIcon = subLabBadge.icon;
  const formattedClock = `${clockHour}:${String(clockMinute).padStart(2, '0')}`;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center p-3 sm:p-5">
      <div className="pointer-events-auto clay-panel w-full max-w-3xl rounded-3xl p-4 sm:p-5">
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#ece3d1] pb-2.5">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-extrabold text-white"
              style={{ backgroundColor: subLabBadge.color }}
            >
              <SubIcon className="h-3.5 w-3.5" />
              <span>{subLabBadge.label}</span>
            </span>
            <span className="font-math text-xs font-bold text-[#5d7896] tabular-nums">
              Nhiệm vụ {tIdx + 1}/{tasks.length}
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

        {/* 3 Compact Listening Controls: 1.0x | 0.75x | Toggle Transcript Hint */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#dcebf3] bg-[#f2f9fd] px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#17304f] sm:text-sm">
            <Headphones className="h-4 w-4 shrink-0 text-[#0d8291]" />
            {showTranscript || answered ? (
              <span>{commandEn}</span>
            ) : (
              <span className="text-[#466582]">
                Hãy lắng nghe khẩu lệnh tiếng Anh và thao tác trên bàn thí nghiệm 3D!
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => playCommand(0.95)}
              className="clay-btn clay-btn-teal h-9 px-3 text-xs"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Nghe lại (1.0x)</span>
            </button>
            <button
              type="button"
              onClick={() => playCommand(0.72)}
              className="clay-btn h-9 px-3 text-xs"
            >
              <Gauge className="h-3.5 w-3.5 text-[#f2643d]" />
              <span>Nghe chậm (0.75x)</span>
            </button>
            {!answered && (
              <button
                type="button"
                onClick={() => {
                  audioService.playClick();
                  setShowTranscript((v) => !v);
                }}
                className="clay-btn h-9 px-3 text-xs"
              >
                {showTranscript ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5 text-[#5d7896]" />
                    <span>Ẩn chữ</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5 text-[#0d8291]" />
                    <span>Hiện chữ gợi ý</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Interactive Action Controls per Sub-Lab OR Post-Answer Full Vocabulary Feedback */}
        {!answered ? (
          <div className="mt-3.5">
            {current.kind === 'clock' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="rounded-2xl border-2 border-[#0d8291] bg-white px-4 py-2 font-math text-2xl font-bold text-[#17304f] tabular-nums">
                    {formattedClock}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        audioService.playClick();
                        setClockHour((h) => (h === 1 ? 12 : h - 1));
                      }}
                      className="clay-btn h-10 px-3 text-xs"
                    >
                      −1 giờ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audioService.playClick();
                        setClockHour((h) => (h === 12 ? 1 : h + 1));
                      }}
                      className="clay-btn h-10 px-3 text-xs"
                    >
                      +1 giờ
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    {[0, 15, 30, 45].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          audioService.playClick();
                          setClockMinute(m);
                        }}
                        className={`clay-btn h-10 px-2.5 font-math text-xs ${
                          clockMinute === m ? 'border-[#0d8291] bg-[#e6f6f8] text-[#0d8291]' : ''
                        }`}
                      >
                        :{String(m).padStart(2, '0')}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCheckClock}
                  className="clay-btn clay-btn-primary h-11 px-5 text-sm"
                >
                  <Check className="h-4 w-4" />
                  <span>Kiểm tra giờ</span>
                </button>
              </div>
            )}

            {current.kind === 'liquid' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="rounded-2xl border-2 border-[#2d9cdb] bg-white px-3.5 py-2 font-math text-lg font-bold text-[#0d8291] tabular-nums">
                    {liquidMl} mL
                  </div>
                  {[100, 250, 500].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        audioService.playClick();
                        setLiquidMl((prev) => Math.min(1000, prev + amt));
                      }}
                      className="clay-btn h-10 px-3 font-math text-xs sm:text-sm"
                    >
                      +{amt} ml
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClick();
                      setLiquidMl(0);
                    }}
                    className="clay-btn h-10 px-3 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-[#5d7896]" />
                    <span>Đổ lại</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleCheckLiquid}
                  className="clay-btn clay-btn-primary h-11 px-5 text-sm"
                >
                  <Check className="h-4 w-4" />
                  <span>Kiểm tra mực nước</span>
                </button>
              </div>
            )}

            {current.kind === 'shape_compare' && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#52708f]">
                  Bấm trực tiếp vào vật thể 3D trên bàn thí nghiệm hoặc chọn số tương ứng (1–{current.objects.length}):
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {current.objects.map((obj, idx) => (
                    <button
                      key={obj.id}
                      type="button"
                      onClick={() => handleSelectShapeObject(obj.id)}
                      className="clay-btn h-11 justify-center px-3 text-sm"
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#0d8291] font-math text-xs font-bold text-white">
                        {idx + 1}
                      </span>
                      <span>Vật thể #{idx + 1}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-3.5 space-y-2.5">
            <TaskFeedbackBanner
              isCorrect={answered.isCorrect}
              headline={
                answered.isCorrect
                  ? `Chính xác! "${commandEn}"`
                  : `Chưa khớp — Khẩu lệnh đúng là: "${commandEn}"`
              }
              explanation={`Nghĩa: ${current.commandVi}. ${current.feedback}`}
              speakText={commandEn}
              onNext={handleNext}
              nextLabel={tIdx + 1 < tasks.length ? 'Nhiệm vụ tiếp theo' : 'Xem tổng kết'}
            />

            {/* Full Clickable Vocabulary Glossary for EVERY term & object in the task */}
            {(() => {
              const glossary = buildLabGlossary(current, spelling);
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
