import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Home,
  Play,
  RotateCcw,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import type { RoundSummaryData, SpellingStandard } from '../types/game';
import { VOCAB_BY_ID } from '../data/vocabBank';
import { getDisplayWord } from '../utils/spelling';
import { audioService } from '../services/audioService';
import { MathVisualSvg } from './MathVisualSvg';

/* ============================================================================
 * 1. TASK-LEVEL FEEDBACK BANNER (PEDAGOGICAL EXPLANATION + PRONUNCIATION)
 * ============================================================================ */
interface FeedbackBannerProps {
  isCorrect: boolean;
  headline: string;
  explanation: string;
  speakText: string;
  onNext?: () => void;
  nextLabel?: string;
}

export const TaskFeedbackBanner: React.FC<FeedbackBannerProps> = ({
  isCorrect,
  headline,
  explanation,
  speakText,
  onNext,
  nextLabel = 'Câu tiếp theo',
}) => {
  return (
    <div
      className={`animate-pop-in flex flex-col gap-3 rounded-2xl border-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
        isCorrect
          ? 'border-[#2ca86e] bg-[#eefaf4] text-[#144c31]'
          : 'border-[#d93f4b] bg-[#fff1f2] text-[#6e1a22]'
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        {isCorrect ? (
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#2ca86e]" />
        ) : (
          <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-[#d93f4b]" />
        )}
        <div className="space-y-0.5">
          <div className="font-display text-sm font-extrabold sm:text-base">
            {headline}
          </div>
          <p className="text-xs font-semibold leading-relaxed sm:text-sm">
            {explanation}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => audioService.speak(speakText, true)}
          className="clay-btn h-10 px-3 text-xs"
          aria-label="Nghe lại phát âm tiếng Anh"
        >
          <Volume2 className="h-4 w-4 text-[#0d8291]" />
          <span>Nghe lại</span>
        </button>
        {onNext && (
          <button
            type="button"
            onClick={onNext}
            className={`clay-btn h-10 px-4 text-xs sm:text-sm ${
              isCorrect ? 'clay-btn-meadow' : 'clay-btn-primary'
            }`}
          >
            {nextLabel}
          </button>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. PAUSE MODAL
 * ============================================================================ */
interface PauseModalProps {
  modeTitle: string;
  onResume: () => void;
  onRestart: () => void;
  onGoHome: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  modeTitle,
  onResume,
  onRestart,
  onGoHome,
}) => {
  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#17304f]/45 p-4 backdrop-blur-xs">
      <div className="clay-panel-solid animate-pop-in w-full max-w-sm rounded-3xl p-6 text-center">
        <h2 className="font-display text-xl font-extrabold text-[#17304f]">
          Đang tạm dừng
        </h2>
        <p className="mt-1 text-sm font-bold text-[#4d6b8a]">{modeTitle}</p>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={onResume}
            className="clay-btn clay-btn-meadow h-12 w-full text-base"
          >
            <Play className="h-5 w-5" />
            <span>Tiếp tục chơi</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="clay-btn clay-btn-teal h-11 w-full text-sm"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Chơi lại lượt mới</span>
          </button>
          <button
            type="button"
            onClick={onGoHome}
            className="clay-btn h-11 w-full text-sm"
          >
            <Home className="h-4 w-4 text-[#0d8291]" />
            <span>Về Đảo chính 3D</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. ROUND SUMMARY MODAL + "ÔN NGAY X TỪ VỪA SAI" SPACED RETRIEVAL DRILL
 * ============================================================================ */
interface RoundSummaryModalProps {
  summary: RoundSummaryData;
  spelling: SpellingStandard;
  onReplay: () => void;
  onGoHome: () => void;
  onStartMissedDrill: (vocabIds: string[]) => void;
}

export const RoundSummaryModal: React.FC<RoundSummaryModalProps> = ({
  summary,
  spelling,
  onReplay,
  onGoHome,
  onStartMissedDrill,
}) => {
  const accuracy =
    summary.totalCount > 0
      ? Math.round((summary.correctCount / summary.totalCount) * 100)
      : 0;
  const uniqueMissed = Array.from(new Set(summary.missedVocabIds)).filter(
    (id) => Boolean(VOCAB_BY_ID[id])
  );

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#17304f]/45 p-4 backdrop-blur-xs">
      <div className="clay-panel-solid animate-pop-in w-full max-w-lg rounded-3xl p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-[#fff3d1] text-[#e89b14] border-2 border-[#f2d07a]">
            <Award className="h-7 w-7" />
          </div>
          <div>
            <h2 className="font-display text-xl font-extrabold text-[#17304f]">
              Hoàn thành lượt chơi!
            </h2>
            <p className="text-sm font-bold text-[#4d6b8a]">{summary.modeTitle}</p>
          </div>
        </div>

        {/* Concise Metrics Row */}
        <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl border-2 border-[#e0d4be] bg-[#faf5ea] px-3 py-3">
            <div className="font-math text-2xl font-bold text-[#2ca86e] tabular-nums">
              {accuracy}%
            </div>
            <div className="text-xs font-bold text-[#5d7896]">
              Đúng {summary.correctCount}/{summary.totalCount}
            </div>
          </div>
          <div className="rounded-2xl border-2 border-[#e0d4be] bg-[#faf5ea] px-3 py-3">
            <div className="font-math text-2xl font-bold text-[#f2643d] tabular-nums">
              {summary.score}
            </div>
            <div className="text-xs font-bold text-[#5d7896]">Điểm số</div>
          </div>
          <div className="rounded-2xl border-2 border-[#e0d4be] bg-[#faf5ea] px-3 py-3">
            <div className="font-math text-2xl font-bold text-[#0d8291] tabular-nums">
              ×{summary.maxCombo}
            </div>
            <div className="text-xs font-bold text-[#5d7896]">Chuỗi tối đa</div>
          </div>
        </div>

        {/* Missed Words Preview (Spaced Retrieval) */}
        {uniqueMissed.length > 0 ? (
          <div className="mt-4 rounded-2xl border-2 border-[#f2c4c7] bg-[#fff5f6] p-3.5">
            <div className="font-display text-xs font-extrabold text-[#9e2630]">
              Từ vừa sai hoặc bỏ lỡ (đã lưu vào danh sách ôn tập):
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {uniqueMissed.slice(0, 8).map((id) => {
                const entry = VOCAB_BY_ID[id];
                const word = getDisplayWord(entry, spelling);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => audioService.speak(word, true)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#eab3b7] bg-white px-2.5 py-1 text-xs font-bold text-[#17304f] hover:bg-[#fff0f1]"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[#d93f4b]" />
                    <span>{word}</span>
                    <span className="text-[#6f8399]">· {entry.vi}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-2xl border-2 border-[#b4e3cb] bg-[#eefaf4] px-4 py-3 text-sm font-bold text-[#1a6842]">
            Xuất sắc! Bạn đã hoàn thành trọn vẹn lượt chơi mà không bỏ lỡ từ nào.
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          {uniqueMissed.length > 0 && (
            <button
              type="button"
              onClick={() => onStartMissedDrill(uniqueMissed)}
              className="clay-btn clay-btn-primary h-12 w-full text-sm sm:text-base"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Ôn ngay {uniqueMissed.length} từ vừa sai</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onReplay}
              className="clay-btn clay-btn-teal h-11 text-sm"
            >
              <Play className="h-4 w-4" />
              <span>Chơi lượt mới</span>
            </button>
            <button
              type="button"
              onClick={onGoHome}
              className="clay-btn h-11 text-sm"
            >
              <Home className="h-4 w-4 text-[#0d8291]" />
              <span>Về Đảo chính</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. SPACED RETRIEVAL INSTANT REVIEW DRILL MODAL
 * ============================================================================ */
interface SpacedReviewModalProps {
  vocabIds: string[];
  spelling: SpellingStandard;
  onWordMastered: (vocabId: string) => void;
  onClose: () => void;
}

export const SpacedReviewModal: React.FC<SpacedReviewModalProps> = ({
  vocabIds,
  spelling,
  onWordMastered,
  onClose,
}) => {
  const entries = vocabIds.map((id) => VOCAB_BY_ID[id]).filter(Boolean);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);

  if (entries.length === 0) {
    onClose();
    return null;
  }

  const current = entries[idx];
  const word = getDisplayWord(current, spelling);

  const handleConfirm = () => {
    audioService.playCorrect(idx + 1);
    onWordMastered(current.id);
    if (idx + 1 < entries.length) {
      setIdx(idx + 1);
      setRevealed(false);
    } else {
      audioService.playFanfare();
      onClose();
    }
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#17304f]/50 p-4 backdrop-blur-xs">
      <div className="clay-panel-solid animate-pop-in w-full max-w-md rounded-3xl p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-extrabold text-[#17304f]">
              Ôn tập Lặp lại Ngắt quãng
            </h2>
            <p className="text-xs font-bold text-[#5d7896]">
              Thẻ {idx + 1} / {entries.length} · Bấm nghe và tự nhớ lại từ
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="clay-btn h-9 w-9 p-0"
            aria-label="Đóng ôn tập"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-col items-center rounded-2xl border-2 border-[#e0d4be] bg-[#faf6ec] px-5 py-6 text-center">
          <MathVisualSvg cue={current.visualCue} label={current.visualLabel} size={76} />
          <div className="mt-3 text-lg font-extrabold text-[#17304f]">{current.vi}</div>
          <div className="mt-1 text-xs font-bold text-[#5d7896]">{current.sourceRef}</div>

          {revealed ? (
            <div className="animate-pop-in mt-4 w-full rounded-2xl border-2 border-[#2ca86e] bg-[#eefaf4] p-4">
              <div className="flex items-center justify-center gap-2">
                <span className="font-display text-2xl font-extrabold text-[#0d8291]">
                  {word}
                </span>
                <button
                  type="button"
                  onClick={() => audioService.speak(word, true)}
                  className="clay-btn h-9 w-9 p-0"
                  aria-label="Phát âm"
                >
                  <Volume2 className="h-4 w-4 text-[#0d8291]" />
                </button>
              </div>
              <p className="mt-2 text-xs font-semibold leading-relaxed text-[#25493a]">
                {current.explanation}
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setRevealed(true);
                audioService.playFlip();
                audioService.speak(word, true);
              }}
              className="clay-btn clay-btn-teal mt-5 h-11 px-5 text-sm"
            >
              Xem đáp án & Nghe phát âm
            </button>
          )}
        </div>

        {revealed && (
          <div className="mt-4 flex gap-2.5">
            <button
              type="button"
              onClick={() => {
                audioService.speak(word, true);
                if (idx + 1 < entries.length) {
                  setIdx(idx + 1);
                  setRevealed(false);
                } else {
                  onClose();
                }
              }}
              className="clay-btn h-11 flex-1 text-xs sm:text-sm"
            >
              Vẫn cần ôn thêm
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="clay-btn clay-btn-meadow h-11 flex-1 text-xs sm:text-sm"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Đã nhớ vững!</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
