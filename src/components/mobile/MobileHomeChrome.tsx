import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { softPress } from '../shared/SoftPress';
import { PhoneStatusBar } from '../shared/MobileLayout';
import { SoftArrowUpRightIcon, SoftBackIcon, SoftSearchIcon } from './MuseIcons';
import {
  AfterBellBunnySprite,
  BunnyPose,
  SPRING_ELASTIC,
  SPRING_GENTLE,
  SPRING_SNAPPY,
} from './AfterBellMotionUI';
import './mobileHome.css';

export interface MuseCarouselItem {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  meta: string;
  tone: 'lavender' | 'warm' | 'sage' | 'sky';
  badge?: string;
  bunnyPose?: BunnyPose;
  onClick?: () => void;
}

interface MuseHomeTopBarProps {
  framed: boolean;
  avatarSrc: string;
  avatarAlt: string;
  onAvatarClick: () => void;
  searchValue: string;
  searchPlaceholder: string;
  onSearchChange: (val: string) => void;
  onSearchSubmit: () => void;
  rightActions: {
    id: string;
    label: string;
    icon: React.ReactNode;
    dot?: boolean;
    onClick: () => void;
  }[];
}

export const MuseHomeTopBar: React.FC<MuseHomeTopBarProps> = ({
  framed,
  avatarSrc,
  avatarAlt,
  onAvatarClick,
  searchValue,
  searchPlaceholder,
  onSearchChange,
  onSearchSubmit,
  rightActions,
}) => {
  return (
    <header className="shrink-0 relative z-10">
      {framed && <PhoneStatusBar tone="dark" />}
      <div className={`muse-topbar ${framed ? 'pt-1.5' : 'pt-3.5'}`}>
        <button
          type="button"
          onClick={(e) => {
            softPress(e.currentTarget, 0.9);
            onAvatarClick();
          }}
          aria-label={avatarAlt}
          className="muse-avatar-btn"
        >
          <img src={avatarSrc} alt={avatarAlt} draggable={false} />
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit();
          }}
          className="muse-search-pill backdrop-blur-md"
        >
          <SoftSearchIcon size={16} strokeWidth={2} className="text-[#8e8896] shrink-0" />
          <input
            type="text"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
          />
        </form>

        <div className="flex items-center gap-2 shrink-0">
          {rightActions.slice(0, 2).map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={(e) => {
                softPress(e.currentTarget, 0.9);
                act.onClick();
              }}
              aria-label={act.label}
              title={act.label}
              className="muse-icon-sq"
            >
              {act.icon}
              {act.dot && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#ef7763] ring-2 ring-white" />
              )}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
};

interface MusePeekCarouselProps {
  items: MuseCarouselItem[];
  index: number;
  onSelect: (nextIdx: number) => void;
}

const TONE_CLASS: Record<MuseCarouselItem['tone'], string> = {
  lavender: 'muse-tone-lavender',
  warm: 'muse-tone-warm',
  sage: 'muse-tone-sage',
  sky: 'muse-tone-sky',
};

const DEFAULT_POSES: BunnyPose[] = ['greet', 'curious', 'calm', 'smile'];

/**
 * 物理焦点轮播台（融合 CoverAI v5 4 条物理法则 + 菜心 v1/v2 小铃 IP 破界）：
 * - 02 液态形变：拖拽速度实时驱动软糖拉伸（面积守恒 scaleX * scaleY ≈ 1，上限 +14%）
 * - 03 分层视差：背景光晕 0.3x、中景 3D 小铃 0.6x、前景标题 1.0x（最大位移 12px）
 * - 04 滚动聚焦：中心卡 scale 1.0 / opacity 1.0，两侧连续衰减至 scale 0.85 / opacity 0.60
 * - 07 手势转场：1:1 跟手位移，拖过 42% 或甩速 > 480px/s 完成翻牌，否则弹簧回弹
 */
export const MusePeekCarousel: React.FC<MusePeekCarouselProps> = ({ items, index, onSelect }) => {
  const safeIndex = ((index % items.length) + items.length) % items.length;
  const active = items[safeIndex];
  const prevIdx = (safeIndex - 1 + items.length) % items.length;
  const nextIdx = (safeIndex + 1) % items.length;

  const [dragX, setDragX] = useState(0);
  const [stretch, setStretch] = useState({ sx: 1, sy: 1 });
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const dragMeta = useRef<{
    startX: number;
    lastX: number;
    lastT: number;
    vx: number;
    dragging: boolean;
    moved: boolean;
  } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const cardWidth = 286;
  const progress = Math.max(-1, Math.min(1, dragX / cardWidth));
  const absP = Math.abs(progress);

  // Scroll Focus (v5 Prompt 04): 中心 1.0 -> 两侧 0.85，透明度 1.0 -> 0.60
  const centerScale = 1 - absP * 0.15;
  const centerOpacity = 1 - absP * 0.4;
  const leftFocusScale = progress > 0 ? 0.85 + progress * 0.15 : 0.85;
  const leftFocusOpacity = progress > 0 ? 0.6 + progress * 0.4 : 0.6;
  const rightFocusScale = progress < 0 ? 0.85 + absP * 0.15 : 0.85;
  const rightFocusOpacity = progress < 0 ? 0.6 + absP * 0.4 : 0.6;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragMeta.current = {
      startX: e.clientX,
      lastX: e.clientX,
      lastT: performance.now(),
      vx: 0,
      dragging: true,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      setParallax({
        x: Math.max(-12, Math.min(12, nx * 12)),
        y: Math.max(-10, Math.min(10, ny * 10)),
      });
    }

    const dm = dragMeta.current;
    if (!dm || !dm.dragging) return;
    const dx = e.clientX - dm.startX;
    if (Math.abs(dx) > 6) dm.moved = true;

    const now = performance.now();
    const dt = Math.max(8, now - dm.lastT);
    const vxPxPerSec = ((e.clientX - dm.lastX) / dt) * 1000;
    dm.vx = vxPxPerSec;
    dm.lastX = e.clientX;
    dm.lastT = now;

    setDragX(Math.max(-cardWidth * 0.88, Math.min(cardWidth * 0.88, dx)));

    // Liquid Stretch (v5 Prompt 02): 速度越快拉伸越明显，最大 +14%，面积守恒
    const s = Math.max(0, Math.min(0.14, (Math.abs(vxPxPerSec) / 2400) * 0.14));
    setStretch({ sx: 1 + s, sy: 1 / (1 + s) });
  };

  const finishGesture = () => {
    const dm = dragMeta.current;
    dragMeta.current = null;
    setStretch({ sx: 1, sy: 1 });
    setParallax({ x: 0, y: 0 });

    if (!dm) {
      setDragX(0);
      return;
    }

    const committedRight = dragX > cardWidth * 0.42 || dm.vx > 480;
    const committedLeft = dragX < -cardWidth * 0.42 || dm.vx < -480;
    setDragX(0);

    if (committedRight) {
      onSelect(prevIdx);
    } else if (committedLeft) {
      onSelect(nextIdx);
    } else if (!dm.moved) {
      active.onClick?.();
    }
  };

  const pose = active.bunnyPose || DEFAULT_POSES[safeIndex % DEFAULT_POSES.length];

  return (
    <section className="muse-carousel-wrap select-none" aria-label="精选动态轮播">
      <div className="muse-carousel-stage">
        {/* 左侧聚焦预览卡（0.85 缩放 & 0.6 透明度连续跟手放大） */}
        <motion.button
          type="button"
          aria-label="上一张卡片"
          onClick={() => onSelect(prevIdx)}
          animate={{
            scale: leftFocusScale,
            opacity: leftFocusOpacity,
            x: dragX * 0.22,
          }}
          transition={dragMeta.current?.dragging ? { duration: 0.03 } : SPRING_SNAPPY}
          className={`muse-carousel-peek muse-carousel-peek-left ${TONE_CLASS[items[prevIdx].tone]}`}
        />

        {/* 中心焦点主卡（跟手拖拽 + 软糖形变 + 三层视差 + 小铃立体破界） */}
        <motion.div
          ref={cardRef}
          key={active.id}
          role="button"
          tabIndex={0}
          aria-label={`${active.tag} · ${active.title}`}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              active.onClick?.();
            }
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishGesture}
          onPointerCancel={finishGesture}
          onPointerLeave={() => {
            if (!dragMeta.current?.dragging) setParallax({ x: 0, y: 0 });
          }}
          animate={{
            x: dragX,
            scaleX: centerScale * stretch.sx,
            scaleY: centerScale * stretch.sy,
            opacity: centerOpacity,
          }}
          transition={dragMeta.current?.dragging ? { duration: 0.03 } : SPRING_ELASTIC}
          style={{ touchAction: 'pan-y', overflow: 'visible' }}
          className={`muse-carousel-main ${TONE_CLASS[active.tone]}`}
        >
          {/* Layer 1 (0.3x): 柔和声波流线光晕底衬 */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[26px]">
            <motion.svg
              animate={{ x: parallax.x * 0.3, y: parallax.y * 0.3 }}
              transition={SPRING_GENTLE}
              viewBox="0 0 300 100"
              preserveAspectRatio="none"
              className="absolute -inset-x-2 bottom-0 w-[calc(100%+16px)] h-[78px] opacity-75"
            >
              <path
                d="M0,66 C70,34 150,86 226,48 C262,30 284,38 300,28 L300,100 L0,100 Z"
                fill="rgba(255, 255, 255, 0.52)"
              />
              <path
                d="M0,74 C76,46 152,88 232,54 C266,40 286,44 300,36"
                fill="none"
                stroke="rgba(116, 94, 198, 0.22)"
                strokeWidth="1.5"
              />
            </motion.svg>
          </div>

          {/* Layer 2 (0.6x): 3D 毛绒小铃破界悬浮（耳朵微微探出上边框，赋予灵魂品牌记忆！） */}
          <motion.div
            animate={{ x: parallax.x * 0.6, y: parallax.y * 0.6 }}
            transition={SPRING_GENTLE}
            className="pointer-events-none absolute -top-3.5 right-3 z-20"
          >
            <AfterBellBunnySprite pose={pose} size={60} />
          </motion.div>

          {/* Layer 3 (1.0x): 高对比前景标题与毛玻璃徽章 */}
          <motion.div
            animate={{ x: parallax.x * 0.85, y: parallax.y * 0.85 }}
            transition={SPRING_GENTLE}
            className="relative z-10 flex flex-col justify-between flex-1 min-h-[126px]"
          >
            <div className="flex items-center justify-between gap-2 pr-13">
              <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-white/75 backdrop-blur-md border border-white/90 text-[11.5px] font-semibold text-[#5b526e] shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#6f57d8]" />
                {active.tag}
              </span>
              {active.badge && (
                <span className="px-2.5 py-0.5 rounded-full bg-white/85 backdrop-blur-md border border-white text-[11px] font-semibold text-[#644eb3]">
                  {active.badge}
                </span>
              )}
            </div>

            <div className="my-2 pr-4">
              <h2 className="text-[20.5px] font-semibold tracking-tight text-[#1e1b26] leading-[1.3]">
                {active.title}
              </h2>
              <p className="mt-1 text-[12.5px] text-[#6d6778] leading-relaxed line-clamp-2">
                {active.subtitle}
              </p>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[12px] font-medium text-[#7e7889]">{active.meta}</span>
              <span className="w-7.5 h-7.5 rounded-full bg-white/92 backdrop-blur-md border border-white shadow-xs grid place-items-center text-[#302a3d]">
                <SoftArrowUpRightIcon size={14} strokeWidth={2.1} />
              </span>
            </div>
          </motion.div>
        </motion.div>

        {/* 右侧聚焦预览卡 */}
        <motion.button
          type="button"
          aria-label="下一张卡片"
          onClick={() => onSelect(nextIdx)}
          animate={{
            scale: rightFocusScale,
            opacity: rightFocusOpacity,
            x: dragX * 0.22,
          }}
          transition={dragMeta.current?.dragging ? { duration: 0.03 } : SPRING_SNAPPY}
          className={`muse-carousel-peek muse-carousel-peek-right ${TONE_CLASS[items[nextIdx].tone]}`}
        />
      </div>

      <div className="muse-dots" role="tablist" aria-label="轮播页码">
        {items.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={idx === safeIndex}
            aria-label={`切换到 ${item.title}`}
            data-active={idx === safeIndex}
            onClick={() => onSelect(idx)}
            className="muse-dot"
          />
        ))}
      </div>
    </section>
  );
};

interface MuseFeatureCardProps {
  title: string;
  subtitle: string;
  pillText: string;
  icon: React.ReactNode;
  glowColor: string;
  iconBg: string;
  iconColor: string;
  highlightDot?: boolean;
  compact?: boolean;
  onClick: () => void;
}

export const MuseFeatureCard: React.FC<MuseFeatureCardProps> = ({
  title,
  subtitle,
  pillText,
  icon,
  glowColor,
  iconBg,
  iconColor,
  highlightDot,
  compact = false,
  onClick,
}) => {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.965 }}
      transition={SPRING_SNAPPY}
      onClick={onClick}
      className="muse-big-card"
      style={compact ? { padding: '14px 14px 13px', minHeight: 132 } : undefined}
    >
      <span className="muse-big-card-glow" style={{ background: glowColor }} aria-hidden="true" />
      <div className="relative z-10 flex items-start justify-between">
        <span
          className={
            compact
              ? 'w-9.5 h-9.5 rounded-[13px] grid place-items-center shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]'
              : 'w-11 h-11 rounded-[16px] grid place-items-center shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]'
          }
          style={{ background: iconBg, color: iconColor }}
        >
          {icon}
        </span>
        <span className="relative w-7 h-7 rounded-full bg-[#f5f3f8]/90 backdrop-blur-sm border border-white grid place-items-center text-[#787183]">
          <SoftArrowUpRightIcon size={13.5} strokeWidth={2.1} />
          {highlightDot && (
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#ef7763] ring-2 ring-white" />
          )}
        </span>
      </div>

      <div className={compact ? 'relative z-10 mt-2.5' : 'relative z-10 mt-5'}>
        <div
          className={
            compact
              ? 'text-[15.5px] font-semibold tracking-tight text-[#1e1b26] leading-tight'
              : 'text-[17.5px] font-semibold tracking-tight text-[#1e1b26]'
          }
        >
          {title}
        </div>
        <div className="mt-0.5 text-[11.5px] text-[#837d8c] leading-snug truncate">{subtitle}</div>
        <div
          className={
            compact
              ? 'mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#f4f2f9]/90 backdrop-blur-sm border border-[#ebe6f5] text-[11px] font-semibold text-[#564c6d] tabular-nums'
              : 'mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f4f2f9]/90 backdrop-blur-sm border border-[#ebe6f5] text-[11.5px] font-semibold text-[#564c6d]'
          }
        >
          {pillText}
        </div>
      </div>
    </motion.button>
  );
};

interface MuseSubpageHeaderProps {
  framed: boolean;
  title: string;
  subtitle?: string;
  onBack: () => void;
  rightSlot?: React.ReactNode;
  right?: React.ReactNode;
}

export const MuseSubpageHeader: React.FC<MuseSubpageHeaderProps> = ({
  framed,
  title,
  subtitle,
  onBack,
  rightSlot,
  right,
}) => {
  const trailing = rightSlot ?? right;
  return (
    <header className="shrink-0 relative z-10">
      {framed && <PhoneStatusBar tone="dark" />}
      <div className={`muse-sub-header ${framed ? 'pt-1.5' : 'pt-3.5'}`}>
        <button
          type="button"
          onClick={(e) => {
            softPress(e.currentTarget, 0.9);
            onBack();
          }}
          aria-label="返回"
          className="muse-round-btn"
        >
          <SoftBackIcon size={20} strokeWidth={2.2} />
        </button>

        <div className="min-w-0 text-center flex-1">
          <div className="text-[16.5px] font-semibold text-[#1d1b20] truncate">{title}</div>
          {subtitle && <div className="text-[12px] text-[#8e8a93] truncate">{subtitle}</div>}
        </div>

        <div className="min-w-[38px] flex justify-end">{trailing ?? <span className="w-[38px]" />}</div>
      </div>
    </header>
  );
};
