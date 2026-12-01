import React, { useEffect, useId, useState } from 'react';

/* ==========================================================================
   1. Image 1 Signature Sculptural Rounded-Pill Weekly Bar Chart
   Matches preview_web.png bottom-left "本周学习趋势" with soft lavender pillars
   and active peak bar illuminated in #6C5CE7 -> #8FA8FF gradient.
   ========================================================================== */

interface PillBarItem {
  label: string;
  value: number;
  subLabel: string;
}

const WEEKLY_DATA_PRESETS: Record<'week' | 'month', PillBarItem[]> = {
  week: [
    { label: '一', value: 52, subLabel: '掌握率 74% · 活跃 38 人' },
    { label: '二', value: 68, subLabel: '掌握率 77% · 活跃 44 人' },
    { label: '三', value: 48, subLabel: '掌握率 75% · 活跃 35 人' },
    { label: '四', value: 78, subLabel: '掌握率 81% · 活跃 49 人' },
    { label: '五', value: 94, subLabel: '掌握率 86% · 活跃 56 人' },
    { label: '六', value: 66, subLabel: '掌握率 82% · 活跃 41 人' },
    { label: '日', value: 58, subLabel: '掌握率 79% · 活跃 39 人' },
  ],
  month: [
    { label: '第9周', value: 58, subLabel: '平均掌握率 71%' },
    { label: '第10周', value: 72, subLabel: '平均掌握率 76%' },
    { label: '第11周', value: 84, subLabel: '平均掌握率 81%' },
    { label: '第12周', value: 92, subLabel: '平均掌握率 84%' },
  ],
};

export const WeeklyPillBarChart: React.FC<{
  title?: string;
  subtitle?: string;
}> = ({ title = '本周学习趋势', subtitle = '近 7 天活跃度' }) => {
  const [scope, setScope] = useState<'week' | 'month'>('week');
  const [activeIdx, setActiveIdx] = useState<number>(4);

  const items = WEEKLY_DATA_PRESETS[scope];
  const safeIdx = Math.min(activeIdx, items.length - 1);
  const current = items[safeIdx];

  return (
    <div className="surface-card p-6 flex flex-col justify-between h-full">
      <div className="flex items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2.5">
          <span className="melodify-bar" />
          <div>
            <h2 className="text-[15.5px] font-semibold text-[var(--brand-ink)] leading-tight">{title}</h2>
            <p className="text-[11.5px] text-[var(--text-muted)] mt-0.5">{current.subLabel}</p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-full segmented-track text-[11px]">
          <button
            type="button"
            onClick={() => {
              setScope('week');
              setActiveIdx(4);
            }}
            className={`px-2.5 h-6 rounded-full cursor-pointer transition-all ${
              scope === 'week' ? 'segmented-thumb text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'
            }`}
          >
            {subtitle}
          </button>
          <button
            type="button"
            onClick={() => {
              setScope('month');
              setActiveIdx(3);
            }}
            className={`px-2.5 h-6 rounded-full cursor-pointer transition-all ${
              scope === 'month' ? 'segmented-thumb text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'
            }`}
          >
            本学期
          </button>
        </div>
      </div>

      {/* Sculptural Frosted Gradient Pill Columns */}
      <div className="flex items-end justify-between gap-3 h-[126px] px-2 pt-2">
        {items.map((item, idx) => {
          const isActive = idx === safeIdx;
          return (
            <button
              key={item.label}
              type="button"
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => setActiveIdx(idx)}
              className="flex-1 h-full flex flex-col items-center justify-end gap-2.5 group cursor-pointer"
            >
              <div className="w-full max-w-[30px] h-[94px] rounded-[12px] bg-[rgba(108,92,231,0.06)] p-[2px] flex items-end overflow-hidden border border-white/80">
                <div
                  className="w-full rounded-[10px] transition-all duration-300"
                  style={{
                    height: `${item.value}%`,
                    background: isActive
                      ? 'linear-gradient(180deg, var(--accent) 0%, var(--accent-2) 68%, #ffd9a8 100%)'
                      : 'linear-gradient(180deg, rgba(143, 168, 255, 0.56) 0%, rgba(196, 206, 255, 0.34) 100%)',
                    boxShadow: isActive ? '0 8px 18px -6px rgba(108, 92, 231, 0.45)' : 'none',
                  }}
                />
              </div>
              <span
                className={`text-[11.5px] transition-colors ${
                  isActive ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ==========================================================================
   2. Image 1 Signature Circular Focus / Agent Status Ring Card
   Matches preview_web.png bottom-right "专注模式 25:00 + 开始专注"
   ========================================================================== */

export const FocusRingWidget: React.FC<{
  mode?: 'student' | 'teacher';
  title?: string;
  subtitle?: string;
  primaryMetric?: string;
  ctaLabel?: string;
  onAction?: () => void;
}> = ({
  mode = 'student',
  title = '专注模式',
  subtitle = '开启 25 分钟沉浸式课后自习',
  primaryMetric = '25:00',
  ctaLabel = '开始专注',
  onAction,
}) => {
  const uid = useId().replace(/:/g, '');
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);

  useEffect(() => {
    if (!running || mode !== 'student') return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const displayValue = mode === 'student' ? `${mm}:${ss}` : primaryMetric;
  const pct = mode === 'student' ? ((25 * 60 - secondsLeft) / (25 * 60)) * 100 || 78 : parseInt(primaryMetric, 10) || 79;
  const radius = 34;
  const circ = 2 * Math.PI * radius;
  const dashOffset = circ * (1 - Math.max(8, Math.min(100, pct)) / 100);

  return (
    <div className="surface-card p-6 flex flex-col justify-between h-full">
      <div className="flex items-center gap-2.5">
        <span className="melodify-bar" />
        <div>
          <h2 className="text-[15.5px] font-semibold text-[var(--brand-ink)] leading-tight">{title}</h2>
          <p className="text-[11.5px] text-[var(--text-muted)] mt-0.5">{subtitle}</p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 pt-4">
        {/* Soft-Neumorphic Circular Gradient Gauge */}
        <div className="relative w-[88px] h-[88px] rounded-full bg-white/80 shadow-[inset_0_2px_6px_rgba(35,41,77,0.06),0_8px_20px_-10px_rgba(108,92,231,0.22)] flex items-center justify-center shrink-0">
          <svg width="88" height="88" viewBox="0 0 88 88" className="-rotate-90">
            <defs>
              <linearGradient id={`ring-${uid}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--accent)" />
                <stop offset="56%" stopColor="var(--accent-2)" />
                <stop offset="100%" stopColor="#ffd9a8" />
              </linearGradient>
            </defs>
            <circle cx="44" cy="44" r={radius} stroke="rgba(108,92,231,0.12)" strokeWidth="6" fill="none" />
            <circle
              cx="44"
              cy="44"
              r={radius}
              stroke={`url(#ring-${uid})`}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={dashOffset}
              fill="none"
              className="transition-all duration-500"
            />
          </svg>
          <span className="absolute font-mono-num text-[15px] font-semibold text-[var(--brand-ink)]">
            {displayValue}
          </span>
        </div>

        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
            {mode === 'student'
              ? running
                ? '正在静心自习中，屏蔽非必要提醒…'
                : '配合戴维南例题清单，进入心流状态。'
              : 'AI 每日 07:00 自动巡检多班错题与提交状态。'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (mode === 'student') {
                  setRunning((r) => !r);
                } else if (onAction) {
                  onAction();
                }
              }}
              className="h-9 px-4 rounded-full specular-btn-primary text-[12.5px] font-medium cursor-pointer"
            >
              {mode === 'student' ? (running ? '暂停专注' : ctaLabel) : ctaLabel}
            </button>
            {mode === 'student' && secondsLeft < 25 * 60 && (
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setSecondsLeft(25 * 60);
                }}
                className="h-9 px-3 rounded-full specular-btn-secondary text-[12px] cursor-pointer"
              >
                重置
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==========================================================================
   3. Dual-Curve Spline Chart (Preserved for AnalyticsView / Secondary Usage)
   ========================================================================== */

interface SeriesData {
  labels: string[];
  primary: number[];
  secondary: number[];
  primaryName: string;
  secondaryName: string;
}

const PRESET_SERIES: Record<'7d' | '30d' | 'term', SeriesData> = {
  '7d': {
    labels: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
    primary: [72, 76, 74, 81, 84, 82, 86],
    secondary: [58, 62, 68, 65, 73, 78, 81],
    primaryName: '平均掌握率',
    secondaryName: '作业提交率',
  },
  '30d': {
    labels: ['11/01', '11/07', '11/14', '11/21', '11/30'],
    primary: [64, 73, 70, 82, 84],
    secondary: [52, 60, 74, 71, 86],
    primaryName: '平均掌握率',
    secondaryName: '作业提交率',
  },
  term: {
    labels: ['第2周', '第5周', '第8周', '第10周', '第12周'],
    primary: [61, 68, 75, 79, 84],
    secondary: [70, 74, 72, 81, 88],
    primaryName: '平均掌握率',
    secondaryName: '作业提交率',
  },
};

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length < 2) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

export const LiquidDualSplineChart: React.FC<{ compact?: boolean; title?: string }> = ({
  compact = false,
  title = '教学掌握与提交趋势',
}) => {
  const uid = useId().replace(/:/g, '');
  const [range, setRange] = useState<'7d' | '30d' | 'term'>('30d');
  const [hoverIdx, setHoverIdx] = useState<number>(3);

  const series = PRESET_SERIES[range];
  const W = compact ? 320 : 540;
  const H = compact ? 132 : 176;
  const padX = compact ? 14 : 26;
  const padTop = 18;
  const padBottom = compact ? 22 : 26;
  const usableW = W - padX * 2;
  const usableH = H - padTop - padBottom;

  const toPoints = (vals: number[]) =>
    vals.map((v, i) => ({
      x: padX + (i / Math.max(1, vals.length - 1)) * usableW,
      y: padTop + usableH - ((Math.max(48, Math.min(92, v)) - 48) / 44) * usableH,
      v,
    }));

  const pts1 = toPoints(series.primary);
  const pts2 = toPoints(series.secondary);
  const path1 = buildSmoothPath(pts1);
  const path2 = buildSmoothPath(pts2);
  const area1 = `${path1} L ${pts1[pts1.length - 1].x} ${H - padBottom} L ${pts1[0].x} ${H - padBottom} Z`;
  const area2 = `${path2} L ${pts2[pts2.length - 1].x} ${H - padBottom} L ${pts2[0].x} ${H - padBottom} Z`;

  const safeIdx = Math.min(hoverIdx, series.labels.length - 1);
  const activePt = pts1[safeIdx];

  return (
    <div className="surface-card p-6 flex flex-col justify-between h-full">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <span className="melodify-bar" />
          <h2 className={`${compact ? 'text-[14.5px]' : 'text-[15.5px]'} font-semibold text-[var(--brand-ink)]`}>
            {title}
          </h2>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-full segmented-track text-[11px]">
          {([
            { k: '7d', label: '近7天' },
            { k: '30d', label: '近30天' },
            { k: 'term', label: '本学期' },
          ] as const).map((item) => (
            <button
              key={item.k}
              type="button"
              onClick={() => {
                setRange(item.k);
                setHoverIdx(Math.min(3, PRESET_SERIES[item.k].labels.length - 1));
              }}
              className={`px-2.5 h-6 rounded-full transition-all cursor-pointer ${
                range === item.k ? 'segmented-thumb text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative w-full">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id={`stroke-p-${uid}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--accent)" />
              <stop offset="100%" stopColor="var(--accent-2)" />
            </linearGradient>
            <linearGradient id={`stroke-s-${uid}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#8fa8ff" />
              <stop offset="100%" stopColor="#e8a76a" />
            </linearGradient>
            <linearGradient id={`grad-p-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--accent-2)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`grad-s-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffd9a8" stopOpacity="0.30" />
              <stop offset="100%" stopColor="#ffd9a8" stopOpacity="0" />
            </linearGradient>
          </defs>

          {[0, 0.33, 0.66, 1].map((t, idx) => (
            <line key={idx} x1={padX} x2={W - padX} y1={padTop + t * usableH} y2={padTop + t * usableH} stroke="var(--border)" strokeDasharray="3 5" />
          ))}
          <path d={area2} fill={`url(#grad-s-${uid})`} />
          <path d={area1} fill={`url(#grad-p-${uid})`} />
          <path d={path2} fill="none" stroke={`url(#stroke-s-${uid})`} strokeWidth="2.1" strokeLinecap="round" opacity="0.88" />
          <path d={path1} fill="none" stroke={`url(#stroke-p-${uid})`} strokeWidth="2.8" strokeLinecap="round" />
          <line x1={activePt.x} x2={activePt.x} y1={activePt.y} y2={H - padBottom} stroke="var(--accent)" strokeOpacity="0.3" strokeDasharray="3 3" />
          <circle cx={activePt.x} cy={activePt.y} r="9" fill="#ffd9a8" fillOpacity="0.34" />
          <circle cx={activePt.x} cy={activePt.y} r="4.2" fill="var(--accent)" stroke="#ffffff" strokeWidth="2.2" />

          {pts1.map((pt, i) => (
            <g key={i} onMouseEnter={() => setHoverIdx(i)} onClick={() => setHoverIdx(i)} className="cursor-pointer">
              <rect x={pt.x - 24} y={0} width={48} height={H} fill="transparent" />
              <text
                x={pt.x}
                y={H - 5}
                textAnchor="middle"
                fontSize={compact ? '9.5' : '11'}
                fill={i === safeIdx ? 'var(--brand-ink)' : 'var(--text-muted)'}
                fontWeight={i === safeIdx ? '600' : '400'}
              >
                {series.labels[i]}
              </text>
            </g>
          ))}
        </svg>

        {!compact && (
          <div
            className="pointer-events-none absolute -top-2 surface-elevated px-3.5 py-2 rounded-[15px] text-[11.5px] space-y-0.5 transition-all duration-200"
            style={{ left: `${Math.min(68, Math.max(6, (activePt.x / W) * 100 - 24))}%` }}
          >
            <div className="font-mono-num text-[11px] font-semibold text-[var(--brand-ink)]">{series.labels[safeIdx]}</div>
            <div className="flex items-center justify-between gap-4 text-[var(--text-secondary)]">
              <span>{series.primaryName}</span>
              <span className="font-mono-num font-semibold text-[var(--accent)]">{series.primary[safeIdx]}%</span>
            </div>
            <div className="flex items-center justify-between gap-4 text-[var(--text-secondary)]">
              <span>{series.secondaryName}</span>
              <span className="font-mono-num font-semibold text-[#b87335]">{series.secondary[safeIdx]}%</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
