import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  RotateCcw,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import type {
  CurriculumScope,
  MasteryStatus,
  PlayerProgress,
  VocabCategory,
} from '../types/game';
import { VOCAB_BANK, VOCAB_CATEGORY_META } from '../data/vocabBank';
import { getWordMasteryStatus } from '../services/storageService';
import {
  CURRICULUM_LABELS,
  getDisplayWord,
  matchesCurriculumScope,
} from '../utils/spelling';
import { audioService } from '../services/audioService';
import { MathVisualSvg } from './MathVisualSvg';

interface WordVaultModalProps {
  progress: PlayerProgress;
  reviewIds: string[];
  onClose: () => void;
  onStartReviewDrill: (ids: string[]) => void;
}

const STATUS_BADGE: Record<MasteryStatus, { label: string; cls: string }> = {
  unseen: { label: 'Chưa học', cls: 'bg-[#f0ece3] text-[#5c6f82] border-[#d8cfc0]' },
  reviewing: { label: 'Đang ôn', cls: 'bg-[#fff3d6] text-[#9e6305] border-[#f0cc75]' },
  mastered: { label: 'Thành thạo', cls: 'bg-[#e6f9ef] text-[#176e45] border-[#96dab8]' },
};

export const WordVaultModal: React.FC<WordVaultModalProps> = ({
  progress,
  reviewIds,
  onClose,
  onStartReviewDrill,
}) => {
  const [query, setQuery] = useState('');
  const [chapterFilter, setChapterFilter] = useState<VocabCategory | 'all'>('all');
  const [scopeFilter, setScopeFilter] = useState<CurriculumScope>(progress.curriculumScope);
  const [statusFilter, setStatusFilter] = useState<MasteryStatus | 'all'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return VOCAB_BANK.filter((entry) => {
      if (chapterFilter !== 'all' && entry.chapter !== chapterFilter) return false;
      if (!matchesCurriculumScope(entry.curriculum, scopeFilter)) return false;
      const st = getWordMasteryStatus(progress.words[entry.id]);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (q) {
        const display = getDisplayWord(entry, progress.spelling).toLowerCase();
        return (
          display.includes(q) ||
          entry.enUS.toLowerCase().includes(q) ||
          entry.vi.toLowerCase().includes(q) ||
          entry.explanation.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [query, chapterFilter, scopeFilter, statusFilter, progress.words, progress.spelling]);

  const counts = useMemo(() => {
    let mastered = 0;
    let reviewing = 0;
    for (const v of VOCAB_BANK) {
      const st = getWordMasteryStatus(progress.words[v.id]);
      if (st === 'mastered') mastered++;
      else if (st === 'reviewing') reviewing++;
    }
    return { total: VOCAB_BANK.length, mastered, reviewing, unseen: VOCAB_BANK.length - mastered - reviewing };
  }, [progress.words]);

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#17304f]/50 p-3 backdrop-blur-xs sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Sổ tay Từ vựng 3D"
    >
      <div
        className="clay-panel-solid animate-pop-in flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#e5dac6] bg-[#faf5ea] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0d8291] text-white">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#17304f] sm:text-xl">
                Sổ tay Từ vựng 3D (Word Vault)
              </h2>
              <p className="text-xs font-bold text-[#4d6b8a]">
                {counts.total} thuật ngữ đã hiệu đính học thuật · Thành thạo {counts.mastered} · Đang ôn {counts.reviewing} · Chuẩn{' '}
                {progress.spelling === 'US' ? 'Anh–Mỹ' : 'Anh–Anh'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {reviewIds.length > 0 && (
              <button
                type="button"
                onClick={() => onStartReviewDrill(reviewIds)}
                className="clay-btn clay-btn-primary h-10 px-3.5 text-xs sm:text-sm"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Ôn {reviewIds.length} từ cần nhớ</span>
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="clay-btn h-10 px-3 text-xs sm:text-sm"
              aria-label="Đóng sổ tay"
            >
              <X className="h-4 w-4" />
              <span>Đóng</span>
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col gap-2.5 border-b-2 border-[#ece3d1] bg-[#fffdf8] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[210px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6b8199]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm từ tiếng Anh, nghĩa tiếng Việt..."
                className="h-10 w-full rounded-xl border-2 border-[#dfd4c0] bg-[#faf7f0] pr-3 pl-10 text-sm font-bold text-[#17304f] placeholder:text-[#7c92a8] focus:border-[#0d8291] focus:outline-none"
              />
            </div>

            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as CurriculumScope)}
              className="h-10 rounded-xl border-2 border-[#dfd4c0] bg-[#faf7f0] px-3 text-xs font-extrabold text-[#17304f] focus:border-[#0d8291] focus:outline-none"
              aria-label="Lọc theo lớp"
            >
              {(['all', 'grade1', 'grade2', 'extended'] as CurriculumScope[]).map((sc) => (
                <option key={sc} value={sc}>
                  {CURRICULUM_LABELS[sc].full}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as MasteryStatus | 'all')}
              className="h-10 rounded-xl border-2 border-[#dfd4c0] bg-[#faf7f0] px-3 text-xs font-extrabold text-[#17304f] focus:border-[#0d8291] focus:outline-none"
              aria-label="Lọc theo trạng thái thành thạo"
            >
              <option value="all">Mọi trạng thái</option>
              <option value="unseen">Chưa học ({counts.unseen})</option>
              <option value="reviewing">Đang ôn ({counts.reviewing})</option>
              <option value="mastered">Thành thạo ({counts.mastered})</option>
            </select>
          </div>

          {/* Chapter Filter Pills */}
          <div className="clay-scroll flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setChapterFilter('all')}
              className={`shrink-0 cursor-pointer rounded-xl px-3 py-1 text-xs font-extrabold transition-colors ${
                chapterFilter === 'all'
                  ? 'bg-[#17304f] text-white'
                  : 'bg-[#f2ece0] text-[#45617d] hover:bg-[#e7decb]'
              }`}
            >
              Tất cả chương ({VOCAB_BANK.length})
            </button>
            {(Object.keys(VOCAB_CATEGORY_META) as VocabCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setChapterFilter(cat)}
                className={`shrink-0 cursor-pointer rounded-xl px-3 py-1 text-xs font-extrabold transition-colors ${
                  chapterFilter === cat
                    ? 'bg-[#0d8291] text-white'
                    : 'bg-[#f2ece0] text-[#45617d] hover:bg-[#e7decb]'
                }`}
              >
                {VOCAB_CATEGORY_META[cat].shortLabel}
              </button>
            ))}
          </div>
        </div>

        {/* Vocabulary Grid */}
        <div className="clay-scroll flex-1 overflow-y-auto p-4 sm:p-5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm font-bold text-[#5d7896]">
              Không tìm thấy từ vựng phù hợp với bộ lọc hiện tại.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filtered.map((entry) => {
                const displayWord = getDisplayWord(entry, progress.spelling);
                const status = getWordMasteryStatus(progress.words[entry.id]);
                const badge = STATUS_BADGE[status];

                return (
                  <div
                    key={entry.id}
                    className="flex gap-3 rounded-2xl border-2 border-[#e5dac6] bg-[#fffdf8] p-3.5 transition-colors hover:border-[#0d8291]"
                  >
                    <div className="shrink-0 pt-0.5">
                      <MathVisualSvg
                        cue={entry.visualCue}
                        label={entry.visualLabel ?? displayWord.slice(0, 3).toUpperCase()}
                        size={56}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-2">
                          <span className="font-display text-base font-extrabold text-[#17304f]">
                            {displayWord}
                          </span>
                          <button
                            type="button"
                            onClick={() => audioService.speak(displayWord, true)}
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-[#e6f5f7] text-[#0d8291] hover:bg-[#cdebf0]"
                            aria-label={`Phát âm ${displayWord}`}
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-extrabold ${badge.cls}`}
                        >
                          {status === 'mastered' && <CheckCircle2 className="h-3 w-3" />}
                          {badge.label}
                        </span>
                      </div>

                      <div className="mt-0.5 text-sm font-extrabold text-[#0d8291]">
                        {entry.vi}
                      </div>

                      <p className="mt-1 text-xs font-semibold leading-relaxed text-[#4d6b8a]">
                        {entry.explanation}
                      </p>

                      {entry.errataNote && (
                        <div className="mt-1.5 flex items-start gap-1.5 rounded-xl bg-[#fff4d6] px-2.5 py-1.5 text-[11px] font-bold text-[#8a5305]">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{entry.errataNote}</span>
                        </div>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold text-[#6b8199]">
                        <span className="rounded-md bg-[#f4eee2] px-2 py-0.5">
                          {entry.sourceRef}
                        </span>
                        {entry.curriculum.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md bg-[#eaf3fb] px-2 py-0.5 text-[#225d94]"
                          >
                            {CURRICULUM_LABELS[tag].short}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
