import React from 'react';
import {
  BookOpen,
  Compass,
  Flame,
  Home,
  Pause,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  CurriculumScope,
  GameModeId,
  PlayerProgress,
  SpellingStandard,
} from '../types/game';
import { CURRICULUM_LABELS } from '../utils/spelling';

interface TopHudProps {
  activeMode: GameModeId;
  progress: PlayerProgress;
  masteryPercent: number;
  reviewCount: number;
  onGoHome: () => void;
  onOpenVault: () => void;
  onOpenPause: () => void;
  onChangeSpelling: (s: SpellingStandard) => void;
  onChangeScope: (scope: CurriculumScope) => void;
  onToggleSound: () => void;
  onToggleReducedMotion: () => void;
  onToggleGraphicsQuality: () => void;
  onStartQuickReview: () => void;
}

const SCOPES: CurriculumScope[] = ['all', 'grade1', 'grade2', 'extended'];

export const TopHud: React.FC<TopHudProps> = ({
  activeMode,
  progress,
  masteryPercent,
  reviewCount,
  onGoHome,
  onOpenVault,
  onOpenPause,
  onChangeSpelling,
  onChangeScope,
  onToggleSound,
  onToggleReducedMotion,
  onToggleGraphicsQuality,
  onStartQuickReview,
}) => {
  const isHub = activeMode === 'hub';

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-wrap items-center justify-between gap-2 p-2.5 sm:px-4 sm:py-3 lg:flex-nowrap">
      {/* Left Cluster: Brand / Home + Curriculum Filter + US/UK Toggle */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 xl:flex-nowrap">
        {isHub ? (
          <div className="clay-panel flex shrink-0 items-center gap-2 rounded-2xl px-2.5 py-1.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f2643d] text-white shadow-sm">
              <Compass className="h-4 w-4" />
            </div>
            <div className="leading-tight whitespace-nowrap">
              <h1 className="font-display text-sm font-extrabold tracking-tight text-[#17304f]">
                Đảo Toán Học 3D
              </h1>
              <p className="hidden text-[10px] font-bold text-[#4d6b8a] 2xl:block">
                Từ vựng Toán Tiếng Anh Tiểu học
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onGoHome}
              className="clay-btn h-11 px-3.5 text-sm"
              aria-label="Quay về Đảo chính"
            >
              <Home className="h-4 w-4 text-[#0d8291]" />
              <span className="hidden sm:inline">Đảo chính</span>
            </button>
            <button
              type="button"
              onClick={onOpenPause}
              className="clay-btn h-11 px-3.5 text-sm"
              aria-label="Tạm dừng trò chơi"
            >
              <Pause className="h-4 w-4 text-[#f2643d]" />
              <span>Tạm dừng</span>
            </button>
          </div>
        )}

        {/* Curriculum Scope Selector (Grade 1 / Grade 2 CT 2018 / Extended) */}
        {isHub && (
          <div
            className="clay-panel flex items-center gap-1 rounded-2xl p-1"
            role="group"
            aria-label="Bộ lọc chương trình GDPT 2018"
          >
            {SCOPES.map((sc) => {
              const active = progress.curriculumScope === sc;
              return (
                <button
                  key={sc}
                  type="button"
                  onClick={() => onChangeScope(sc)}
                  className={`cursor-pointer whitespace-nowrap rounded-xl px-2 py-1.5 text-xs font-extrabold transition-colors ${
                    active
                      ? 'bg-[#0d8291] text-white shadow-sm'
                      : 'text-[#395573] hover:bg-[#efe7d6]'
                  }`}
                  title={CURRICULUM_LABELS[sc].full}
                >
                  {CURRICULUM_LABELS[sc].short}
                </button>
              );
            })}
          </div>
        )}

        {/* US / UK Spelling Standard Toggle */}
        <button
          type="button"
          onClick={() => onChangeSpelling(progress.spelling === 'US' ? 'UK' : 'US')}
          className="clay-btn h-10 shrink-0 whitespace-nowrap px-2.5 text-xs"
          title={
            progress.spelling === 'US'
              ? 'Đang dùng chuẩn Anh-Mỹ (centimeter, meter, liter). Bấm để chuyển Anh-Anh.'
              : 'Đang dùng chuẩn Anh-Anh (centimetre, metre, litre). Bấm để chuyển Anh-Mỹ.'
          }
        >
          <span className="rounded-md bg-[#eef6fb] px-1.5 py-0.5 font-math text-[11px] font-bold text-[#0d8291]">
            {progress.spelling === 'US' ? 'Anh–Mỹ' : 'Anh–Anh'}
          </span>
          <span className="hidden text-xs font-bold text-[#4d6b8a] 2xl:inline">
            {progress.spelling === 'US' ? 'centimeter · liter' : 'centimetre · litre'}
          </span>
        </button>
      </div>

      {/* Right Cluster: Mastery %, Streak, Spaced Retrieval Queue, Audio, Word Vault */}
      <div className="pointer-events-auto flex items-center gap-1.5">
        {/* Mastery + Streak Compact Pill */}
        <div className="clay-panel hidden shrink-0 items-center gap-2.5 whitespace-nowrap rounded-2xl px-2.5 py-1 md:flex">
          <div className="flex items-center gap-2" title="Tỷ lệ thành thạo từ vựng">
            <svg className="h-8 w-8 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="#e8decb"
                strokeWidth="4"
              />
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="#2ca86e"
                strokeWidth="4"
                strokeDasharray={`${Math.round((masteryPercent / 100) * 88)} 88`}
                strokeLinecap="round"
              />
            </svg>
            <div className="leading-tight">
              <div className="font-math text-sm font-bold text-[#17304f] tabular-nums">
                {masteryPercent}%
              </div>
              <div className="text-[10px] font-bold text-[#5d7896]">Thành thạo</div>
            </div>
          </div>

          <div className="h-6 w-[2px] rounded-full bg-[#e4d9c4]" />

          <div className="flex items-center gap-1.5" title="Chuỗi ngày học liên tiếp">
            <Flame className="h-5 w-5 text-[#f2643d]" />
            <div className="leading-tight">
              <div className="font-math text-sm font-bold text-[#17304f] tabular-nums">
                {progress.streakDays} ngày
              </div>
              <div className="text-[10px] font-bold text-[#5d7896]">Chuỗi học</div>
            </div>
          </div>
        </div>

        {/* Review Queue shortcut if player has missed words */}
        {isHub && reviewCount > 0 && (
          <button
            type="button"
            onClick={onStartQuickReview}
            className="clay-btn clay-btn-primary h-11 shrink-0 whitespace-nowrap px-3 text-xs sm:text-sm"
            title="Ôn tập lặp lại ngắt quãng các từ bạn vừa sai"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Ôn {reviewCount} từ</span>
          </button>
        )}

        {/* Word Vault 3D Button */}
        <button
          type="button"
          onClick={onOpenVault}
          className="clay-btn clay-btn-teal h-11 shrink-0 whitespace-nowrap px-3 text-xs sm:text-sm"
        >
          <BookOpen className="h-4 w-4" />
          <span className="hidden sm:inline">Sổ tay</span>
        </button>

        {/* Sound & Speech Toggle */}
        <button
          type="button"
          onClick={onToggleSound}
          className="clay-btn h-11 w-11 p-0"
          aria-label={progress.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
          title={progress.soundEnabled ? 'Âm thanh & Phát âm: Bật' : 'Âm thanh & Phát âm: Tắt'}
        >
          {progress.soundEnabled ? (
            <Volume2 className="h-5 w-5 text-[#0d8291]" />
          ) : (
            <VolumeX className="h-5 w-5 text-[#7a8fa6]" />
          )}
        </button>

        {/* Graphics Quality Toggle: Genshin (Cao) / Tiêu chuẩn (Nhẹ) */}
        <button
          type="button"
          onClick={onToggleGraphicsQuality}
          className={`clay-btn h-11 shrink-0 whitespace-nowrap px-2.5 text-xs ${
            progress.graphicsQuality === 'high'
              ? 'border-[#0d8291] bg-[#eef9fc] text-[#0b5c69]'
              : ''
          }`}
          aria-label="Chuyển chất lượng đồ họa"
          title={
            progress.graphicsQuality === 'high'
              ? 'Đồ họa: Genshin (Cao) — HDRI, Terrain Blending, Shadow 2048px, Bloom, sương mù & hạt gió. Bấm để chuyển Tiêu chuẩn (Nhẹ).'
              : 'Đồ họa: Tiêu chuẩn (Nhẹ) — Hạ shadow 1024px, tắt Bloom & hạt phụ cho máy yếu. Bấm để chuyển Genshin (Cao).'
          }
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#0d8291]" />
          <span className="hidden 2xl:inline">Đồ họa:</span>
          <span className="font-extrabold">
            {progress.graphicsQuality === 'high' ? 'Genshin (Cao)' : 'Tiêu chuẩn (Nhẹ)'}
          </span>
        </button>

        {/* Reduced Motion Toggle */}
        <button
          type="button"
          onClick={onToggleReducedMotion}
          className={`clay-btn hidden h-11 w-11 p-0 sm:inline-flex ${
            progress.reducedMotion ? 'border-[#0d8291] bg-[#e6f6f8]' : ''
          }`}
          aria-label="Chế độ giảm chuyển động"
          title={
            progress.reducedMotion
              ? 'Giảm chuyển động: Đang bật'
              : 'Giảm chuyển động: Tắt'
          }
        >
          <Sparkles
            className={`h-4 w-4 ${
              progress.reducedMotion ? 'text-[#0d8291]' : 'text-[#7a8fa6]'
            }`}
          />
        </button>
      </div>
    </header>
  );
};
