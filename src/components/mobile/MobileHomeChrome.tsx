import { usePreferences } from '../../preferences';
import {
  ChevronDown,
  CalendarDays,
  Bell,
  LibraryBig,
  FolderOpen,
  BookOpenText,
  NotebookTabs,
  Files,
  ClipboardCheck,
  ChartNoAxesCombined,
  AlarmClock,
  SquarePen,
  MapPin,
} from 'lucide-react';
import { Search, X, ChevronRight, ArrowRight, Sun } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { softPress } from '../shared/SoftPress';
import { PhoneStatusBar } from '../shared/MobileLayout';
import { SoftArrowUpRightIcon, SoftBackIcon } from './MuseIcons';
import { BunnyPose, SPRING_ELASTIC, SPRING_GENTLE, SPRING_SNAPPY } from './AfterBellMotionUI';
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
  onCourses: () => void;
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

export const MuseHomeTopBar: React.FC<MuseHomeTopBarProps> = (p) => {
  const [show, setShow] = useState(false);
  const { courseTitle, openSubject, theme } = usePreferences();
  return (
    <div className="sun-bar">
      {show ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            p.onSearchSubmit();
          }}
        >
          <Search size={19} />
          <input
            type="search"
            autoFocus
            aria-label={p.searchPlaceholder}
            value={p.searchValue}
            placeholder={p.searchPlaceholder}
            onChange={(e) => p.onSearchChange(e.target.value)}
          />
          <button
            type="button"
            aria-label="关闭搜索"
            onClick={() => {
              p.onSearchChange('');
              setShow(false);
            }}
          >
            <X size={19} />
          </button>
        </form>
      ) : (
        <>
          <button
            aria-label="切换课程"
            className="app-switch-course"
            onClick={() => openSubject(p.onCourses)}
          >
            <span className="sun-type">
              {theme === 'sunny' ? (
                <i className="sun-logo" />
              ) : (
                <span className="nova-wordmark" aria-hidden>
                  AfterBell
                </span>
              )}
              铃后
            </span>
            <span className="current-name">
              {courseTitle}
              <ChevronDown size={14} />
            </span>
          </button>
          <button aria-label="搜索" onClick={() => setShow(true)}>
            <Search size={21} strokeWidth={1.85} />
          </button>
          {p.rightActions.map((a) => (
            <button aria-label={a.label} key={a.id} onClick={a.onClick}>
              {a.id === 'notices' ? (
                <Bell size={21} strokeWidth={1.85} />
              ) : (
                <CalendarDays size={21} strokeWidth={1.85} />
              )}
              {a.dot && <i />}
            </button>
          ))}
          <button onClick={p.onAvatarClick}>
            <img alt={p.avatarAlt} src={p.avatarSrc} />
          </button>
        </>
      )}
    </div>
  );
};
interface MusePeekCarouselProps {
  items: MuseCarouselItem[];
  index: number;
  onSelect: (nextIdx: number) => void;
  teacher?: boolean;
  live?: boolean;
  enter: () => void;
}

export const MusePeekCarousel: React.FC<MusePeekCarouselProps> = ({
  items,
  index,
  onSelect,
  teacher,
  live,
  enter,
}) => {
  const safeIndex = items.length ? ((index % items.length) + items.length) % items.length : 0;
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

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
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
    if (el && (dragMeta.current || e.pointerType === 'mouse')) {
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

    const committedRight = dm.moved && (dm.lastX - dm.startX > cardWidth * 0.42 || dm.vx > 480);
    const committedLeft = dm.moved && (dm.lastX - dm.startX < -cardWidth * 0.42 || dm.vx < -480);
    setDragX(0);

    if (committedRight) {
      onSelect(prevIdx);
    } else if (committedLeft) {
      onSelect(nextIdx);
    } else if (!dm.moved) {
      active.onClick?.();
    }
  };

  const { theme } = usePreferences();
  if (!active) return null;
  const primary = teacher ? active.id !== 'teacher-reviews' : safeIndex === 0;
  const [when, where] =
    teacher && primary ? [active.subtitle.split(' · ')[0], active.badge] : active.subtitle.split(' · ');
  if (theme === 'studio') {
    const detail = teacher && primary ? active.subtitle.split(' · ').slice(1).join(' · ') : when;
    const entry = primary ? (live ? '回到课堂' : teacher ? '开始上课' : '进入课堂') : '查看详情';
    const pose = primary
      ? teacher
        ? 'walk'
        : 'ride'
      : safeIndex === 1
        ? 'read'
        : safeIndex === 2
          ? 'wave'
          : 'walk';
    const time = primary ? (teacher ? when : active.badge) : active.badge;
    const dateMatch = teacher && primary && time?.match(/^\d{4}-(\d{2})-(\d{2})\s+(.+)/);
    return (
      <section
        className="nova-agenda select-none"
        aria-label="课程与动态"
        data-pose={pose}
        data-primary={primary}
      >
        <motion.div
          ref={cardRef}
          className="nova-jacket"
          key={active.id}
          role="button"
          tabIndex={0}
          aria-label={active.tag + ' · ' + active.title}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishGesture}
          onPointerCancel={() => {
            dragMeta.current = null;
            finishGesture();
          }}
          onPointerLeave={() => setParallax({ x: 0, y: 0 })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              active.onClick?.();
            }
          }}
        >
          <div className="nova-sky" aria-hidden="true" />
          <motion.div
            className="nova-character"
            aria-hidden="true"
            animate={{ x: dragX * 0.3 + parallax.x * 0.24, y: parallax.y * 0.2 }}
            transition={SPRING_GENTLE}
          />
          <motion.div
            className="nova-copy"
            animate={{ x: dragX * 0.78, opacity: centerOpacity }}
            transition={dragMeta.current?.dragging ? { duration: 0.03 } : SPRING_ELASTIC}
          >
            <div className="nova-kicker">
              {primary && teacher ? '授课班级' : active.tag}
              <i />
              {primary && teacher ? active.meta : time}
            </div>
            <h1>{active.title}</h1>
            <p>
              {primary
                ? detail || active.tag
                : active.subtitle.split(' · ').map((part, i) => (
                    <React.Fragment key={i}>
                      {i > 0 && <br />}
                      {part}
                    </React.Fragment>
                  ))}
            </p>
            {primary && (
              <div className="nova-meta">
                {dateMatch && (
                  <span>
                    {Number(dateMatch[1])} 月 {Number(dateMatch[2])} 日 {dateMatch[3]}
                  </span>
                )}
                {where && (
                  <span>
                    <MapPin size={14} />
                    {where}
                  </span>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
        <nav className="nova-turn" aria-label="切换动态">
          {items.map((it, i) => (
            <button
              key={it.id}
              onClick={() => onSelect(i)}
              aria-label={'切换到' + it.title}
              aria-pressed={i === safeIndex}
            >
              <i />
            </button>
          ))}
        </nav>
        <div className="nova-session">
          <button onClick={primary ? enter : active.onClick}>
            {entry}
            <ArrowRight size={17} />
          </button>
        </div>
      </section>
    );
  }
  return (
    <section
      className="sun-fold select-none"
      aria-label="课程与动态"
      data-slide={
        primary ? 'course' : teacher || safeIndex === 1 ? 'work' : safeIndex === 2 ? 'recap' : 'grades'
      }
    >
      <motion.div
        ref={cardRef}
        key={active.id}
        role="button"
        tabIndex={0}
        aria-label={active.tag + ' · ' + active.title}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            active.onClick?.();
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishGesture}
        onPointerCancel={() => {
          dragMeta.current = null;
          finishGesture();
        }}
        onPointerLeave={() => setParallax({ x: 0, y: 0 })}
        className="sun-drag"
      >
        <motion.div
          animate={{ x: dragX * 0.23 + parallax.x * 0.35, y: parallax.y * 0.35 }}
          transition={SPRING_GENTLE}
          className="sun-paint"
        />
        <motion.div
          className={primary ? 'sun-story' : 'sun-story sun-more'}
          animate={{
            x: dragX,
            scaleX: centerScale * stretch.sx,
            scaleY: centerScale * stretch.sy,
            opacity: centerOpacity,
          }}
          transition={dragMeta.current?.dragging ? { duration: 0.03 } : SPRING_ELASTIC}
        >
          <div className="sun-when">
            {theme === 'sunny' ? <Sun size={16} /> : <AlarmClock size={16} />}
            {primary && teacher ? active.tag : [active.tag, active.badge].filter(Boolean).join(' · ')}
          </div>
          <h1>
            {active.title}
            <ChevronRight strokeWidth={2.3} size={20} />
          </h1>
          <div className="sun-time">
            {primary && where ? (
              <>
                {when}
                <span className="sun-location">{where}</span>
              </>
            ) : (
              active.subtitle
            )}
          </div>
        </motion.div>
      </motion.div>
      <button className="sun-enter" onClick={primary ? enter : active.onClick}>
        {primary ? (live ? '回到课堂' : teacher ? '开始上课' : '进入课堂') : '查看详情'}
        <ArrowRight size={17} strokeWidth={2.3} />
      </button>
      <div className="sun-dots">
        {items.map((it, i) => (
          <button
            key={it.id}
            onClick={() => onSelect(i)}
            aria-label={'切换到' + it.title}
            aria-pressed={i === safeIndex}
          >
            <i />
          </button>
        ))}
      </div>
    </section>
  );
};

export function SunLinks({ items }: { items: [string, () => void][] }) {
  const { theme } = usePreferences();
  const lineFor = (name: string) => {
    const Icon =
      (
        {
          我的课程: LibraryBig,
          我的作业: SquarePen,
          往期小结: BookOpenText,
          我的学情: ChartNoAxesCombined,
          我的资料: FolderOpen,
          课堂复盘: NotebookTabs,
          作业批阅: ClipboardCheck,
        } as Record<string, typeof Files>
      )[name] || Files;
    return <Icon size={23} strokeWidth={1.75} />;
  };
  return (
    <nav className="sun-links">
      {items.map(([label, go], i) => (
        <button key={label} onClick={go}>
          {theme === 'sunny' ? <i className={'sun-icon sun-i' + i} /> : lineFor(label)}
          {label}
        </button>
      ))}
    </nav>
  );
}
export function SunLine({
  title,
  sub,
  info,
  onClick,
  icon,
  note,
}: {
  title: string;
  sub: string;
  info: string;
  onClick: () => void;
  icon: React.ReactNode;
  note?: boolean;
}) {
  const { theme } = usePreferences();
  if (theme === 'studio') {
    const date = sub.match(/^(.+) · (\d{4})-(\d{2})-(\d{2}) (.+)$/);
    const count = sub.match(/^(.*) · (\d+) 人提交$/);
    if (date || count)
      return (
        <button
          className="sun-line nova-event"
          aria-label={title + '，' + sub + '，' + info}
          onClick={onClick}
        >
          <span className="nova-figure" aria-hidden="true">
            {date ? date[4] : count?.[2]}
            <small>{date ? Number(date[3]) + ' 月' : '人提交'}</small>
          </span>
          <div>
            <strong>{title}</strong>
            <small>
              {date ? date[1] + ' · ' + date[5] + (date[5].includes('截止') ? '' : ' 提交') : count?.[1]}
            </small>
          </div>
          <span className={note ? 'hint' : ''}>{info}</span>
          <ChevronRight size={16} />
        </button>
      );
  }
  return (
    <button className="sun-line" onClick={onClick}>
      <i>{icon}</i>
      <div>
        <strong>{title}</strong>
        <small>{sub}</small>
      </div>
      <span className={note ? 'hint' : ''}>{info}</span>
      <ChevronRight size={16} />
    </button>
  );
}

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
