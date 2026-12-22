import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
const bunnySpriteUrl=`${import.meta.env.BASE_URL}student-assets/sun-poses.png`;

export const SPRING_SNAPPY = { type: 'spring' as const, stiffness: 460, damping: 32, mass: 0.85 };
export const SPRING_GENTLE = { type: 'spring' as const, stiffness: 300, damping: 28, mass: 0.9 };
export const SPRING_ELASTIC = { type: 'spring' as const, stiffness: 390, damping: 22, mass: 0.82 };

/* ==================== 0. 小铃 3D 毛绒透明通道多情绪形象（v1 IP记忆点 + v2 多情境姿态） ==================== */
export type BunnyPose = 'calm' | 'smile' | 'curious' | 'greet';

const BUNNY_BG_POS: Record<BunnyPose, string> = {
  calm: '0% 0%',
  smile: '100% 0%',
  curious: '0% 100%',
  greet: '100% 100%',
};

export const AfterBellBunnySprite: React.FC<{
  pose?: BunnyPose;
  size?: number;
  float?: boolean;
  className?: string;
}> = ({ pose = 'greet', size = 68, float = true, className = '' }) => {
  return (
    <motion.span
      aria-hidden="true" data-ling={pose}
      animate={float ? { y: [0, -3.5, 0], rotate: [0, pose === 'curious' ? -2 : 1.5, 0] } : undefined}
      transition={float ? { duration: 4.2, repeat: Infinity, ease: 'easeInOut' } : undefined}
      className={`inline-block shrink-0 select-none pointer-events-none ${className}`}
      style={{
        width: size,
        height: size,
        backgroundImage: `url(${bunnySpriteUrl})`,
        backgroundSize: '200% 200%',
        backgroundPosition: BUNNY_BG_POS[pose],
        backgroundRepeat: 'no-repeat',
        filter: 'drop-shadow(0 10px 14px rgba(42, 30, 78, 0.17))',
      }}
    />
  );
};

/** 零敷衍情绪化空状态小景（v2 + v3 #2：连空页面都要有设计感） */
export const AfterBellEmptyState: React.FC<{
  title: string;
  subtitle?: string;
  pose?: BunnyPose;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, subtitle, pose = 'curious', actionLabel, onAction }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_GENTLE}
      className="py-10 px-6 flex flex-col items-center text-center"
    >
      <div className="relative w-24 h-24 grid place-items-center">
        <span
          aria-hidden="true"
          className="absolute inset-2 rounded-full blur-xl opacity-80"
          style={{
            background: 'radial-gradient(circle, rgba(196,181,253,0.45) 0%, rgba(253,213,184,0.35) 65%, transparent 100%)',
          }}
        />
        <AfterBellBunnySprite pose={pose} size={82} />
      </div>
      <div className="mt-2 text-[15.5px] font-semibold text-[#382e28]">{title}</div>
      {subtitle && (
        <p className="mt-1 text-[13px] text-[#736b64] max-w-[230px] leading-[1.55]">{subtitle}</p>
      )}
      {actionLabel && onAction && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={onAction}
          className="mt-4 h-9.5 px-4.5 rounded-full bg-[#fbf4e9] text-[#ae5328] text-[13.5px] font-semibold cursor-pointer"
        >
          {actionLabel}
        </motion.button>
      )}
    </motion.div>
  );
};

/** 铃后品牌母题：3 根微韵声波跳动条 */
export const AfterBellSoundBars: React.FC<{ color?: string; active?: boolean; size?: 'sm' | 'md' }> = ({
  color = 'currentColor',
  active = true,
  size = 'sm',
}) => {
  const heights = size === 'sm' ? [6, 12, 8] : [8, 16, 11];
  const w = size === 'sm' ? 2.5 : 3;
  return (
    <span className="inline-flex items-end gap-[2.5px]" style={{ height: size === 'sm' ? 13 : 17 }} aria-hidden="true">
      {heights.map((h, i) => (
        <motion.span
          key={i}
          style={{ width: w, borderRadius: 99, background: color }}
          animate={
            active
              ? { height: [Math.max(4, h * 0.45), h, Math.max(4, h * 0.55)] }
              : { height: 4 }
          }
          transition={{
            duration: 1.05 + i * 0.18,
            repeat: active ? Infinity : 0,
            ease: 'easeInOut',
            delay: i * 0.14,
          }}
        />
      ))}
    </span>
  );
};

/* ==================== 1. 液态水滴分段切换器（v5 #05 Liquid Tab：先拉长跨步，再收缩回弹 ~380ms） ==================== */
export function AfterBellSegmentedTabs<T extends string>({
  id,
  items,
  value,
  onChange,
  tone = 'light',
}: {
  id: string;
  items: { key: T; label: string; dot?: boolean }[];
  value: T;
  onChange: (key: T) => void;
  tone?: 'light' | 'dark';
}) {
  const count = Math.max(1, items.length);
  const currentIdx = Math.max(0, items.findIndex((it) => it.key === value));
  const prevIdxRef = useRef<number>(currentIdx);
  const [dropRange, setDropRange] = useState<{ from: number; to: number; seq: number }>({
    from: currentIdx,
    to: currentIdx,
    seq: 0,
  });

  useEffect(() => {
    if (prevIdxRef.current !== currentIdx) {
      setDropRange((prev) => ({
        from: prevIdxRef.current,
        to: currentIdx,
        seq: prev.seq + 1,
      }));
      prevIdxRef.current = currentIdx;
    }
  }, [currentIdx]);

  const slotPct = 100 / count;
  const insetPct = 0.8;
  const baseW = slotPct - insetPct * 2;
  const fromL = dropRange.from * slotPct + insetPct;
  const toL = dropRange.to * slotPct + insetPct;
  const minL = Math.min(fromL, toL);
  const spanW = Math.abs(dropRange.to - dropRange.from) * slotPct + baseW;
  const moving = dropRange.from !== dropRange.to;

  return (
    <div
      data-seg-id={id}
      className={`relative grid p-1 rounded-[18px] ${
        tone === 'dark'
          ? 'bg-white/12 border border-white/16 backdrop-blur-md'
          : 'bg-[#fbf4e9]/90 border border-white/80 shadow-[inset_0_1px_2px_rgba(38,28,74,0.05)]'
      }`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      role="tablist"
    >
      {/* 液态水滴滑块 */}
      <motion.span
        key={`seg-drop-${id}-${dropRange.seq}`}
        aria-hidden="true"
        className={`pointer-events-none absolute top-1 bottom-1 rounded-[14px] ${
          tone === 'dark'
            ? 'bg-white shadow-[0_6px_16px_-6px_rgba(0,0,0,0.28)]'
            : 'bg-white shadow-[0_4px_14px_-5px_rgba(44,32,90,0.16),inset_0_1px_0_rgba(255,255,255,0.95)]'
        }`}
        initial={{
          left: `${fromL}%`,
          width: `${baseW}%`,
          scaleY: 1,
        }}
        animate={
          moving
            ? {
                left: [`${fromL}%`, `${minL}%`, `${toL}%`],
                width: [`${baseW}%`, `${spanW}%`, `${baseW}%`],
                scaleY: [1, 0.9, 1],
              }
            : {
                left: `${toL}%`,
                width: `${baseW}%`,
                scaleY: 1,
              }
        }
        transition={{
          duration: 0.38,
          times: moving ? [0, 0.45, 1] : undefined,
          ease: [0.22, 1, 0.36, 1],
        }}
      />

      {items.map((item) => {
        const active = item.key === value;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.key)}
            className={`relative z-10 h-9 rounded-[14px] text-[13.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer select-none ${
              tone === 'dark'
                ? active
                  ? 'text-[#382e28] font-semibold'
                  : 'text-white/75'
                : active
                ? 'text-[#382e28] font-semibold'
                : 'text-[#736b64]'
            }`}
          >
            <span>{item.label}</span>
            {item.dot && (
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ background: active ? '#b75222' : '#d97a54' }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ==================== 2. 毛玻璃叠层圆弧进度环（v1 #4 毛玻璃叠层景深） ==================== */
export const AfterBellArcGauge: React.FC<{
  value: number;
  max?: number;
  unit?: string;
  label: string;
  accent?: string;
  track?: string;
  size?: number;
}> = ({
  value,
  max = 100,
  unit = '',
  label,
  accent = '#b75222',
  track = '#fbf4e9',
  size = 106,
}) => {
  const stroke = 8.5;
  const r = (size - stroke) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const startAngle = 140;
  const sweepAngle = 260;
  const pct = Math.max(0, Math.min(1, value / max));

  const polar = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };

  const describeArc = (start: number, sweep: number) => {
    const p1 = polar(start);
    const p2 = polar(start + sweep);
    const large = sweep > 180 ? 1 : 0;
    return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  };

  const fullPath = describeArc(startAngle, sweepAngle);
  const arcLength = r * ((sweepAngle * Math.PI) / 180);

  return (
    <div className="relative flex flex-col items-center">
      {/* 底层柔光渗出 */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2 w-16 h-16 rounded-full blur-xl opacity-35"
        style={{ background: accent }}
      />
      <div className="relative" style={{ width: size, height: size * 0.86 }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
          <path
            d={fullPath}
            fill="none"
            stroke={track}
            strokeWidth={stroke}
            strokeLinecap="round"
          />
          <motion.path
            d={fullPath}
            fill="none"
            stroke={accent}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={arcLength}
            initial={{ strokeDashoffset: arcLength }}
            animate={{ strokeDashoffset: arcLength * (1 - pct) }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pt-2">
          <div className="text-[23px] font-semibold tracking-tight text-[#382e28] leading-none">
            {value}
            {unit && <span className="text-[12.5px] font-medium text-[#736b64] ml-0.5">{unit}</span>}
          </div>
          <div className="text-[12px] text-[#736b64] mt-1.5 font-medium">{label}</div>
        </div>
      </div>
    </div>
  );
};

/* ==================== 3. 带悬浮数值气泡的有机贝塞尔曲线（v3 #3 用图形说话，拒绝文字堆砌） ==================== */
export interface TrendPoint {
  label: string;
  score: number;
  rate: number;
}

export const AfterBellTrendCurve: React.FC<{
  points: TrendPoint[];
  selectedIndex: number;
  onSelect: (index: number) => void;
}> = ({ points, selectedIndex, onSelect }) => {
  const w = 316;
  const h = 122;
  const padX = 20;
  const padTop = 28;
  const padBot = 16;

  const minVal = Math.min(...points.map((p) => p.score)) - 8;
  const maxVal = Math.max(...points.map((p) => p.score)) + 5;
  const span = Math.max(12, maxVal - minVal);

  const coords = points.map((p, idx) => {
    const x = padX + (idx / Math.max(1, points.length - 1)) * (w - padX * 2);
    const y = padTop + (1 - (p.score - minVal) / span) * (h - padTop - padBot);
    return { x, y, ...p };
  });

  const buildSmoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  };

  const linePath = buildSmoothPath(coords);
  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${h} L ${coords[0].x.toFixed(1)} ${h} Z`
      : '';

  const active = coords[selectedIndex] || coords[coords.length - 1];

  return (
    <div className="relative select-none">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[122px] overflow-visible">
        <defs>
          <linearGradient id="ab-curve-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#b75222" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#b75222" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ab-curve-stroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#f7b544" />
            <stop offset="55%" stopColor="#b75222" />
            <stop offset="100%" stopColor="#d98b6c" />
          </linearGradient>
        </defs>

        <line x1={padX} y1={h - padBot} x2={w - padX} y2={h - padBot} stroke="#f0eae1" strokeDasharray="3 4" />

        {areaPath && (
          <motion.path
            d={areaPath}
            fill="url(#ab-curve-fill)"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.65 }}
          />
        )}

        <motion.path
          d={linePath}
          fill="none"
          stroke="url(#ab-curve-stroke)"
          strokeWidth="2.9"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
        />

        {active && (
          <motion.line
            x1={active.x}
            x2={active.x}
            y1={active.y + 8}
            y2={h - padBot}
            stroke="#f4d4a0"
            strokeWidth="1.5"
            strokeDasharray="2 3"
            initial={false}
            animate={{ x1: active.x, x2: active.x, y1: active.y + 8 }}
            transition={SPRING_SNAPPY}
          />
        )}

        {/* 活跃节点上方悬浮高对比数值胶囊（v3 #21-#29） */}
        {active && (
          <motion.g
            initial={false}
            animate={{
              x: Math.max(26, Math.min(w - 26, active.x)),
              y: Math.max(13, active.y - 16),
            }}
            transition={SPRING_SNAPPY}
          >
            <rect
              x="-21"
              y="-10"
              width="42"
              height="20"
              rx="10"
              fill="#382e28"
            />
            <text
              x="0"
              y="3.8"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="11"
              fontWeight="600"
            >
              {active.score}分
            </text>
          </motion.g>
        )}

        {coords.map((pt, idx) => {
          const isSel = idx === selectedIndex;
          return (
            <g key={pt.label} onClick={() => onSelect(idx)} className="cursor-pointer">
              <circle cx={pt.x} cy={pt.y} r="15" fill="transparent" />
              {isSel && (
                <motion.circle
                  cx={pt.x}
                  cy={pt.y}
                  r="10"
                  fill="#b75222"
                  fillOpacity="0.18"
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={SPRING_SNAPPY}
                />
              )}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isSel ? 5.2 : 3.2}
                fill={isSel ? '#b75222' : '#ffffff'}
                stroke="#b75222"
                strokeWidth={isSel ? 2.5 : 2}
              />
            </g>
          );
        })}
      </svg>

      <div className="mt-1 flex items-center justify-between px-2">
        {points.map((pt, idx) => (
          <button
            key={pt.label}
            type="button"
            onClick={() => onSelect(idx)}
            className={`text-[11.5px] transition-colors cursor-pointer ${
              idx === selectedIndex ? 'text-[#b75222] font-semibold' : 'text-[#736b64]'
            }`}
          >
            {pt.label}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ==================== 4. 声波雷达签到盘 & 有机节奏波形卡 ==================== */
export const AfterBellCheckinRadar: React.FC<{
  students: { id: string; name: string }[];
  presentIds: string[];
  checkinOpen: boolean;
  onToggleStudent: (studentId: string) => void;
}> = ({ students, presentIds, checkinOpen, onToggleStudent }) => {
  const size = 216;
  const cx = size / 2;
  const cy = size / 2;
  const ringR = 72;
  const pct = students.length > 0 ? presentIds.length / students.length : 0;
  const circumference = 2 * Math.PI * ringR;

  return (
    <div className="relative mx-auto flex items-center justify-center" style={{ width: size, height: size }}>
      {checkinOpen &&
        [0, 1].map((i) => (
          <motion.span
            key={i}
            aria-hidden="true"
            className="absolute rounded-full border border-[#d68a42]/25 pointer-events-none"
            style={{ width: ringR * 2, height: ringR * 2 }}
            animate={{ scale: [1, 1.38], opacity: [0.55, 0] }}
            transition={{ duration: 2.6, repeat: Infinity, delay: i * 1.3, ease: 'easeOut' }}
          />
        ))}

      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <defs>
          <linearGradient id="ab-radar-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#b75222" />
            <stop offset="100%" stopColor="#e29674" />
          </linearGradient>
        </defs>
        <circle cx={cx} cy={cy} r={ringR} fill="none" stroke="#fbf4e9" strokeWidth="7" />
        <motion.circle
          cx={cx}
          cy={cy}
          r={ringR}
          fill="none"
          stroke="url(#ab-radar-ring)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          animate={{ strokeDashoffset: circumference * (1 - pct) }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <div className="flex items-baseline gap-0.5">
          <motion.span
            key={presentIds.length}
            initial={{ scale: 0.8, opacity: 0.5 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={SPRING_SNAPPY}
            className="text-[34px] font-semibold text-[#382e28] leading-none"
          >
            {presentIds.length}
          </motion.span>
          <span className="text-[16px] text-[#736b64]">/{students.length}</span>
        </div>
        <div className="mt-1.5 text-[12px] text-[#736b64]">{checkinOpen ? '已签人数' : '签到已收口'}</div>
      </div>

      {students.map((st, idx) => {
        const angle = (-90 + (idx * 360) / Math.max(1, students.length)) * (Math.PI / 180);
        const signed = presentIds.includes(st.id);
        const orbitR = signed ? ringR : ringR + 22;
        const x = cx + orbitR * Math.cos(angle);
        const y = cy + orbitR * Math.sin(angle);
        return (
          <motion.button
            key={st.id}
            type="button"
            title={`${st.name} · ${signed ? '已到（点击切换）' : '未签（点击补签）'}`}
            onClick={() => onToggleStudent(st.id)}
            animate={{ x: x - 16, y: y - 16, scale: signed ? 1 : 0.92 }}
            whileTap={{ scale: 0.86 }}
            transition={SPRING_SNAPPY}
            style={{ position: 'absolute', left: 0, top: 0 }}
            className={`w-8 h-8 rounded-full text-[11.5px] font-semibold grid place-items-center cursor-pointer shadow-sm transition-colors ${
              signed
                ? 'bg-[#b75222] text-white ring-2 ring-white'
                : 'bg-white text-[#736b64] border border-dashed border-[#ded7ce]'
            }`}
          >
            {st.name.slice(-1)}
          </motion.button>
        );
      })}
    </div>
  );
};

export const AfterBellPaceWave: React.FC<{
  goodCount: number;
  slowCount: number;
  compact?: boolean;
}> = ({ goodCount, slowCount, compact = false }) => {
  const total = Math.max(1, goodCount + slowCount);
  const goodPct = Math.round((goodCount / total) * 100);
  const slowRatio = slowCount / total;
  const amp1 = 14 + slowRatio * 14;
  const amp2 = 10 + (1 - slowRatio) * 12;

  return (
    <div
      className={`relative overflow-hidden rounded-[26px] text-white transition-all ${
        compact ? 'px-5 py-3.5' : 'p-5'
      }`}
      style={{
        background: 'linear-gradient(135deg, #382e28 0%, #905129 54%, #ae5328 100%)',
        boxShadow: '0 18px 34px -22px rgba(55, 40, 108, 0.55), inset 0 1px 0 rgba(255,255,255,0.22)',
      }}
    >
      <svg
        viewBox="0 0 320 96"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 w-full h-[84px] opacity-85 pointer-events-none"
      >
        <defs>
          <linearGradient id="ab-pace-wave-1" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#f4d4a0" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#f5be9a" stopOpacity="0.36" />
          </linearGradient>
        </defs>
        <motion.path
          fill="url(#ab-pace-wave-1)"
          animate={{
            d: [
              `M0,56 C68,${56 - amp1} 132,${56 + amp1} 196,50 C248,44 286,${54 - amp2} 320,46 L320,96 L0,96 Z`,
              `M0,50 C72,${50 + amp2} 140,${52 - amp1} 204,56 C256,60 288,${48 + amp1 * 0.6} 320,52 L320,96 L0,96 Z`,
              `M0,56 C68,${56 - amp1} 132,${56 + amp1} 196,50 C248,44 286,${54 - amp2} 320,46 L320,96 L0,96 Z`,
            ],
          }}
          transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.path
          fill="none"
          stroke="#f7d3ba"
          strokeOpacity="0.65"
          strokeWidth="1.8"
          animate={{
            d: [
              `M0,62 C78,${62 - amp2} 152,${60 + amp2} 224,54 C268,50 296,${58 - amp1 * 0.5} 320,54`,
              `M0,56 C80,${56 + amp1 * 0.7} 156,${54 - amp2} 226,60 C270,63 296,${52 + amp2 * 0.5} 320,58`,
              `M0,62 C78,${62 - amp2} 152,${60 + amp2} 224,54 C268,50 296,${58 - amp1 * 0.5} 320,54`,
            ],
          }}
          transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
        />
      </svg>

      <div className="relative z-10 flex items-end justify-between gap-3">
        <div>
          <div className="text-[12px] text-white/72">课堂同频度</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className={`${compact ? 'text-[24px]' : 'text-[32px]'} font-semibold tracking-tight leading-none`}>
              {goodPct}%
            </span>
            <span className="text-[13px] text-white/82">
              {slowRatio >= 0.35 ? '建议放慢节奏' : '节奏顺畅'}
            </span>
          </div>
        </div>
        <AfterBellSoundBars color="#f6cdb0" active size="md" />
      </div>

      {!compact && (
        <div className="relative z-10 mt-4 space-y-2">
          <div className="h-2 rounded-full bg-white/18 overflow-hidden flex">
            <motion.div
              className="h-full rounded-full bg-white"
              animate={{ width: `${goodPct}%` }}
              transition={SPRING_GENTLE}
            />
            {slowCount > 0 && (
              <motion.div
                className="h-full rounded-full bg-[#f5be9a] ml-1"
                animate={{ width: `${100 - goodPct}%` }}
                transition={SPRING_GENTLE}
              />
            )}
          </div>
          <div className="flex items-center justify-between text-[12px] text-white/82">
            <span>跟得上 {goodCount} 人</span>
            <span className={slowCount > 0 ? 'text-[#ffd7bc] font-medium' : 'text-white/60'}>
              想慢一点 {slowCount} 人
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== 5. 三层视差 + 软糖速度形变 + 小铃破界舞台卡（v5 #02/#03 + v1 #1/#4） ==================== */
export const AfterBellParallaxStage: React.FC<{
  bunnyPose?: BunnyPose;
  children: React.ReactNode;
  className?: string;
}> = ({ bunnyPose = 'greet', children, className = '' }) => {
  const cardRef = useRef<HTMLElement>(null);
  const lastPtr = useRef<{ x: number; y: number; t: number } | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [stretch, setStretch] = useState({ sx: 1, sy: 1 });

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2; // -1..1
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    // 最大位移 12px（v5 Prompt 03）
    setOffset({
      x: Math.max(-12, Math.min(12, nx * 12)),
      y: Math.max(-10, Math.min(10, ny * 10)),
    });

    const now = performance.now();
    if (lastPtr.current) {
      const dt = Math.max(12, now - lastPtr.current.t);
      const vx = (e.clientX - lastPtr.current.x) / dt; // px/ms
      // 软糖面积守恒形变（上限 ±10%，scaleY = 1 / scaleX）
      const s = Math.max(-0.09, Math.min(0.09, Math.abs(vx) * 0.032));
      setStretch({ sx: 1 + s, sy: 1 / (1 + s) });
    }
    lastPtr.current = { x: e.clientX, y: e.clientY, t: now };
  };

  const resetStage = () => {
    lastPtr.current = null;
    setOffset({ x: 0, y: 0 });
    setStretch({ sx: 1, sy: 1 });
  };

  return (
    <motion.section
      ref={cardRef}
      initial={{ opacity: 0, y: 12 }}
      animate={{
        opacity: 1,
        y: 0,
        scaleX: stretch.sx,
        scaleY: stretch.sy,
      }}
      transition={SPRING_ELASTIC}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetStage}
      onPointerUp={resetStage}
      className={`relative rounded-[28px] p-5 text-white select-none ${className}`}
      style={{
        background: 'linear-gradient(138deg, #382e28 0%, #905129 52%, #ae5328 100%)',
        boxShadow:
          '0 22px 38px -22px rgba(56, 41, 108, 0.58), inset 0 1px 0 rgba(255,255,255,0.26)',
      }}
    >
      {/* Layer 1: 背景声波层（0.3x 位移） */}
      <div className="absolute inset-0 overflow-hidden rounded-[28px] pointer-events-none">
        <motion.svg
          animate={{ x: offset.x * 0.3, y: offset.y * 0.3 }}
          transition={SPRING_GENTLE}
          viewBox="0 0 320 110"
          preserveAspectRatio="none"
          className="absolute -inset-x-3 bottom-0 w-[calc(100%+24px)] h-[96px] opacity-85"
        >
          <defs>
            <linearGradient id="ab-parallax-wave" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#f4d4a0" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#f5c09e" stopOpacity="0.3" />
            </linearGradient>
          </defs>
          <path
            d="M0,70 C74,34 156,92 232,54 C272,34 298,42 320,32 L320,110 L0,110 Z"
            fill="url(#ab-parallax-wave)"
          />
          <path
            d="M0,80 C84,50 162,96 244,62 C278,48 302,52 320,44"
            fill="none"
            stroke="#f6ceb2"
            strokeOpacity="0.48"
            strokeWidth="1.5"
          />
        </motion.svg>
      </div>

      {/* Layer 2: 中景 3D 小铃破界层（0.6x 位移，耳朵微微破出卡片上沿，建立极强品牌记忆点！） */}
      <motion.div
        animate={{ x: offset.x * 0.6, y: offset.y * 0.6 }}
        transition={SPRING_GENTLE}
        className="pointer-events-none absolute -top-3.5 right-3.5 z-10"
      >
        <AfterBellBunnySprite pose={bunnyPose} size={66} />
      </motion.div>

      {/* Layer 3: 前景文字与毛玻璃操作层（1.0x 位移） */}
      <motion.div
        animate={{ x: offset.x * 0.45, y: offset.y * 0.45 }}
        transition={SPRING_GENTLE}
        className="relative z-20"
      >
        {children}
      </motion.div>
    </motion.section>
  );
};

/* ==================== 6. 拟物票据双侧豁口通行证卡片（v1 #2 票据豁口撕线 + v1 #3 字重色阶对比） ==================== */
export const AfterBellTicketCard: React.FC<{
  category: '作业' | '测试' | '考试';
  courseName?: string;
  title: string;
  primaryBadge?: string;
  primaryBadgeAccent?: boolean;
  leftMeta: string;
  rightMeta: string;
  rightMetaAccent?: boolean;
  cutoutBg?: string;
  onClick?: () => void;
}> = ({
  category,
  courseName,
  title,
  primaryBadge,
  primaryBadgeAccent = false,
  leftMeta,
  rightMeta,
  rightMetaAccent = false,
  cutoutBg = '#fcfcfb',
  onClick,
}) => {
  const catStyle =
    category === '考试'
      ? { bg: '#fdf0e6', text: '#b55823', glow: 'rgba(235, 152, 98, 0.16)' }
      : category === '测试'
      ? { bg: '#fbf4e9', text: '#ae5328', glow: 'rgba(124, 102, 228, 0.16)' }
      : { bg: '#fbf4e9', text: '#554d43', glow: 'rgba(136, 124, 188, 0.13)' };

  const Wrapper = onClick ? motion.button : motion.div;

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      whileTap={onClick ? { scale: 0.982 } : undefined}
      transition={SPRING_SNAPPY}
      onClick={onClick}
      className={`relative w-full rounded-[24px] bg-white border border-[#f0eae1] text-left overflow-hidden shadow-[0_10px_26px_-18px_rgba(48,36,92,0.16)] ${
        onClick ? 'cursor-pointer hover:border-[#f4d4a0] transition-colors' : ''
      }`}
    >
      {/* 右上角柔和票面辉光 */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-6 -top-6 w-24 h-24 rounded-full blur-2xl"
        style={{ background: catStyle.glow }}
      />

      {/* 上半票面：柔色分类胶囊 + 高对比标题 + 右侧锚点指标 */}
      <div className="relative z-10 px-4.5 pt-4 pb-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="h-6 px-2.5 rounded-full text-[11.5px] font-semibold inline-flex items-center shrink-0"
              style={{ background: catStyle.bg, color: catStyle.text }}
            >
              {category}
            </span>
            {courseName && (
              <span className="text-[12.5px] font-medium text-[#736b64] truncate">{courseName}</span>
            )}
          </div>

          {primaryBadge && (
            <span
              className={`h-6 px-2.5 rounded-full text-[11.5px] font-semibold inline-flex items-center shrink-0 ${
                primaryBadgeAccent
                  ? 'bg-[#b75222] text-white shadow-[0_4px_10px_-4px_rgba(104,85,181,0.55)]'
                  : 'bg-[#fbf4e9] text-[#554d43]'
              }`}
            >
              {primaryBadge}
            </span>
          )}
        </div>

        <div className="mt-2 text-[17px] font-semibold text-[#382e28] leading-[1.42] tracking-tight">
          {title}
        </div>
      </div>

      {/* 票据双侧半圆豁口 + 精细水平虚线撕口（v1 Trick 2 灵魂细节） */}
      <div className="relative flex items-center h-3.5" aria-hidden="true">
        <span
          className="w-3.5 h-3.5 rounded-full -ml-[7px] border-r border-[#f0eae1] shrink-0"
          style={{ background: cutoutBg }}
        />
        <div className="flex-1 border-t-[1.5px] border-dashed border-[#f0eae1] mx-1" />
        <span
          className="w-3.5 h-3.5 rounded-full -mr-[7px] border-l border-[#f0eae1] shrink-0"
          style={{ background: cutoutBg }}
        />
      </div>

      {/* 下半副券：起止推进信息轴 */}
      <div className="relative z-10 px-4.5 pt-1.5 pb-3.5 flex items-center justify-between gap-2 text-[12.5px]">
        <span className="text-[#736b64] font-medium truncate">{leftMeta}</span>
        <span
          className={`shrink-0 font-medium ${
            rightMetaAccent ? 'text-[#b75222] font-semibold' : 'text-[#736b64]'
          }`}
        >
          {rightMeta}
        </span>
      </div>
    </Wrapper>
  );
};

/* ==================== 7. 错位凸耳叠层文件夹切换台（v4 #02 文件夹标签页 ——「谁突出」） ==================== */
export interface FolderSheetItem {
  key: string;
  code: string;
  label: string;
  badge?: string;
  tint: string;
  content: React.ReactNode;
}

export const AfterBellFolderStack: React.FC<{
  folders: FolderSheetItem[];
  defaultKey?: string;
}> = ({ folders, defaultKey }) => {
  const [activeKey, setActiveKey] = useState<string>(defaultKey || folders[0]?.key || '');
  const activeIdx = Math.max(0, folders.findIndex((f) => f.key === activeKey));
  const activeFolder = folders[activeIdx] || folders[0];

  if (!activeFolder) return null;

  return (
    <section className="relative pt-1">
      {/* 顶部错位阶梯文件夹凸耳标签 */}
      <div className="flex items-end gap-1.5 px-1.5 relative z-10" role="tablist">
        {folders.map((folder, idx) => {
          const isFront = folder.key === activeFolder.key;
          return (
            <motion.button
              key={folder.key}
              type="button"
              role="tab"
              aria-selected={isFront}
              onClick={() => setActiveKey(folder.key)}
              animate={{
                y: isFront ? 2 : 5,
                scale: isFront ? 1 : 0.96,
              }}
              transition={SPRING_SNAPPY}
              style={{
                background: isFront ? '#ffffff' : folder.tint,
              }}
              className={`relative px-3.5 pt-2 pb-2.5 rounded-t-[16px] border border-b-0 text-left cursor-pointer transition-colors flex-1 min-w-0 ${
                isFront
                  ? 'border-[#f0eae1] z-20 shadow-[0_-4px_14px_-8px_rgba(48,36,92,0.12)]'
                  : 'border-[#f0eae1]/80 z-10 opacity-88 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`text-[10.5px] font-semibold tracking-tight ${
                    isFront ? 'text-[#b75222]' : 'text-[#736b64]'
                  }`}
                >
                  {folder.code}
                </span>
                {folder.badge && (
                  <span className="text-[10.5px] text-[#736b64] truncate">{folder.badge}</span>
                )}
              </div>
              <div
                className={`text-[13px] truncate mt-0.5 ${
                  isFront ? 'font-semibold text-[#382e28]' : 'font-medium text-[#736b64]'
                }`}
              >
                {folder.label}
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* 后景叠层纸页边缘暗示 + 前景主档案页抽起 */}
      <div className="relative">
        <div
          aria-hidden="true"
          className="absolute inset-x-3 -top-1 h-4 rounded-t-[20px] bg-[#fbf4e9] border border-[#f0eae1] -z-10"
        />
        <motion.div
          key={activeFolder.key}
          initial={{ opacity: 0.72, y: 8, scale: 0.988 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={SPRING_SNAPPY}
          className="relative z-20 rounded-[24px] rounded-tl-[16px] bg-white border border-[#f0eae1] p-5 shadow-[0_14px_30px_-22px_rgba(48,36,92,0.18)]"
        >
          {activeFolder.content}
        </motion.div>
      </div>
    </section>
  );
};

/* ==================== 8. 台球级面积质量碰撞推挤 + 磁吸圆泡台（v4 #03 + v5 #08 Collision Push + v5 #01 Magnetic Snap） ==================== */
export interface CollisionBubbleItem {
  id: string;
  label: string;
  sub?: string;
  weight?: number; // 0..1 控制圆泡面积与质量
}

interface BubbleNode extends CollisionBubbleItem {
  x: number;
  y: number;
  baseR: number;
}

export const AfterBellCollisionBubbles: React.FC<{
  items: CollisionBubbleItem[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  hint?: string;
}> = ({ items, selectedIds, onToggle, hint = '轻点或拖动圆泡 · 大球稳小球轻，碰撞不重叠' }) => {
  const stageW = 324;
  const stageH = 216;
  const centerX = stageW / 2;
  const centerY = stageH / 2;

  const seedNodes = useMemo<BubbleNode[]>(() => {
    const count = Math.max(1, items.length);
    return items.map((it, idx) => {
      const w = it.weight ?? ((idx % 3) * 0.28 + 0.35);
      const baseR = Math.round(31 + w * 12);
      const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
      const ring = idx === 0 ? 18 : 64 + (idx % 2) * 18;
      return {
        ...it,
        baseR,
        x: centerX + Math.cos(angle) * ring * 1.18,
        y: centerY + Math.sin(angle) * ring * 0.76,
      };
    });
  }, [items, centerX, centerY]);

  const [nodes, setNodes] = useState<BubbleNode[]>(seedNodes);
  const dragState = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  // 二维面积质量碰撞推挤求解器（质量 m = π * r²，小气泡被推得更远，绝不重叠）
  const solveCollisions = (
    input: BubbleNode[],
    selIds: string[],
    pinnedId?: string
  ): BubbleNode[] => {
    const next = input.map((n) => ({ ...n }));
    const getR = (n: BubbleNode) => (selIds.includes(n.id) ? n.baseR * 1.15 : n.baseR);

    for (let iter = 0; iter < 14; iter++) {
      // 柔和向心聚拢力，防止气泡飞出画布
      for (const n of next) {
        if (n.id === pinnedId) continue;
        n.x += (centerX - n.x) * 0.018;
        n.y += (centerY - n.y) * 0.022;
      }

      for (let i = 0; i < next.length; i++) {
        for (let j = i + 1; j < next.length; j++) {
          const a = next[i];
          const b = next[j];
          const ra = getR(a);
          const rb = getR(b);
          const minDist = ra + rb + 5;
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let dist = Math.hypot(dx, dy);
          if (dist < 0.1) {
            dx = 0.6;
            dy = 0.4;
            dist = Math.hypot(dx, dy);
          }
          if (dist < minDist) {
            const overlap = minDist - dist;
            const nx = dx / dist;
            const ny = dy / dist;
            // 质量 = 面积（πr²），位移与质量成反比（小圆泡飞得更远！）
            const ma = Math.PI * ra * ra;
            const mb = Math.PI * rb * rb;
            const invA = a.id === pinnedId ? 0 : 1 / ma;
            const invB = b.id === pinnedId ? 0 : 1 / mb;
            const invSum = invA + invB || 1;
            const ratioA = invA / invSum;
            const ratioB = invB / invSum;

            a.x -= nx * overlap * ratioA;
            a.y -= ny * overlap * ratioA;
            b.x += nx * overlap * ratioB;
            b.y += ny * overlap * ratioB;
          }
        }
      }

      // 边界弹性约束
      for (const n of next) {
        const r = getR(n);
        n.x = Math.max(r + 6, Math.min(stageW - r - 6, n.x));
        n.y = Math.max(r + 6, Math.min(stageH - r - 6, n.y));
      }
    }
    return next;
  };

  useEffect(() => {
    setNodes(solveCollisions(seedNodes, selectedIds));
  }, [seedNodes]);

  useEffect(() => {
    setNodes((prev) => solveCollisions(prev, selectedIds));
  }, [selectedIds]);

  const handlePointerDown = (e: React.PointerEvent, node: BubbleNode) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragState.current = {
      id: node.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: node.x,
      origY: node.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent, node: BubbleNode) => {
    const st = dragState.current;
    if (!st || st.id !== node.id) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.hypot(dx, dy) > 5) st.moved = true;

    let targetX = st.origX + dx;
    let targetY = st.origY + dy;

    // 中心 80px 磁吸区（v5 Prompt 01 Magnetic Snap：80px 渐进吸附，24px 贴合中心）
    const distToCenter = Math.hypot(targetX - centerX, targetY - centerY);
    if (distToCenter < 24) {
      targetX = centerX;
      targetY = centerY;
    } else if (distToCenter < 80) {
      const pull = Math.pow(1 - distToCenter / 80, 1.5) * 0.35;
      targetX += (centerX - targetX) * pull;
      targetY += (centerY - targetY) * pull;
    }

    setNodes((prev) => {
      const movedList = prev.map((item) =>
        item.id === node.id ? { ...item, x: targetX, y: targetY } : item
      );
      return solveCollisions(movedList, selectedIds, node.id);
    });
  };

  const handlePointerUp = (node: BubbleNode) => {
    const st = dragState.current;
    dragState.current = null;
    if (!st) return;

    const currentNode = nodes.find((n) => n.id === node.id);
    const snappedCenter =
      currentNode && Math.hypot(currentNode.x - centerX, currentNode.y - centerY) < 30;

    if (!st.moved || (snappedCenter && !selectedIds.includes(node.id))) {
      onToggle(node.id);
    } else {
      setNodes((prev) => solveCollisions(prev, selectedIds));
    }
  };

  return (
    <div className="rounded-[24px] bg-gradient-to-b from-[#fbf4e9] to-[#fffdf9] border border-[#f0eae1] p-3 overflow-hidden select-none">
      <div className="px-1.5 pb-1 flex items-center justify-between text-[11.5px] text-[#736b64]">
        <span>{hint}</span>
        {selectedIds.length > 0 && (
          <span className="font-semibold text-[#b75222]">已选 {selectedIds.length}</span>
        )}
      </div>

      <div className="relative mx-auto" style={{ width: '100%', maxWidth: stageW, height: stageH }}>
        {/* 中心 80px 磁吸靶环暗示 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border border-dashed border-[#f4d4a0]/75"
        />

        {nodes.map((node) => {
          const active = selectedIds.includes(node.id);
          const r = active ? node.baseR * 1.15 : node.baseR;
          return (
            <motion.button
              key={node.id}
              type="button"
              onPointerDown={(e) => handlePointerDown(e, node)}
              onPointerMove={(e) => handlePointerMove(e, node)}
              onPointerUp={() => handlePointerUp(node)}
              animate={{
                x: node.x - r,
                y: node.y - r,
                width: r * 2,
                height: r * 2,
                scale: active ? 1.02 : 1,
              }}
              whileTap={{ scale: 0.93 }}
              transition={SPRING_ELASTIC}
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                touchAction: 'none',
                background: active
                  ? 'linear-gradient(135deg, #ae5328 0%, #d68a42 100%)'
                  : 'rgba(255, 255, 255, 0.92)',
                boxShadow: active
                  ? '0 12px 24px -10px rgba(93, 74, 199, 0.52), inset 0 1px 0 rgba(255,255,255,0.35)'
                  : '0 6px 16px -10px rgba(48, 36, 92, 0.2), inset 0 1px 0 rgba(255,255,255,0.95)',
              }}
              className={`rounded-full border flex flex-col items-center justify-center px-2 text-center cursor-grab active:cursor-grabbing ${
                active ? 'border-[#d68a42] text-white z-20' : 'border-[#f0eae1] text-[#382e28] z-10'
              }`}
            >
              <span className="text-[12px] font-semibold leading-[1.22] line-clamp-2">
                {node.label}
              </span>
              {node.sub && (
                <span
                  className={`mt-0.5 text-[10px] truncate max-w-full ${
                    active ? 'text-white/80' : 'text-[#736b64]'
                  }`}
                >
                  {node.sub}
                </span>
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};

/* ==================== 9. 三档磁吸拖拽分屏容器（v4 #06 拖动分屏 3:7 / 5:5 / 7:3 + v5 #01 磁吸停靠） ==================== */
export type SplitDetent = 'compact' | 'balanced' | 'expanded';

const DETENT_HEIGHTS: Record<SplitDetent, number> = {
  compact: 108,
  balanced: 168,
  expanded: 228,
};

export const AfterBellDraggableSplit: React.FC<{
  topStage: (detent: SplitDetent) => React.ReactNode;
  bottomStage: React.ReactNode;
  initialDetent?: SplitDetent;
}> = ({ topStage, bottomStage, initialDetent = 'balanced' }) => {
  const [detent, setDetent] = useState<SplitDetent>(initialDetent);
  const [liveH, setLiveH] = useState<number>(DETENT_HEIGHTS[initialDetent]);
  const dragStartRef = useRef<{ startY: number; startH: number } | null>(null);

  useEffect(() => {
    setLiveH(DETENT_HEIGHTS[detent]);
  }, [detent]);

  const snapNearest = (h: number): SplitDetent => {
    const entries: [SplitDetent, number][] = [
      ['compact', DETENT_HEIGHTS.compact],
      ['balanced', DETENT_HEIGHTS.balanced],
      ['expanded', DETENT_HEIGHTS.expanded],
    ];
    entries.sort((a, b) => Math.abs(a[1] - h) - Math.abs(b[1] - h));
    return entries[0][0];
  };

  return (
    <div className="flex flex-col space-y-1">
      {/* 上半自适应舞台 */}
      <motion.div
        animate={{ height: liveH }}
        transition={dragStartRef.current ? { duration: 0.04 } : SPRING_SNAPPY}
        className="overflow-hidden flex flex-col justify-center"
      >
        {topStage(detent)}
      </motion.div>

      {/* 触感磁吸分屏把手（支持上下拖动 & 三档一键轻点切换） */}
      <div
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragStartRef.current = { startY: e.clientY, startH: liveH };
        }}
        onPointerMove={(e) => {
          if (!dragStartRef.current) return;
          const dy = e.clientY - dragStartRef.current.startY;
          const raw = Math.max(96, Math.min(244, dragStartRef.current.startH + dy));
          setLiveH(raw);
        }}
        onPointerUp={() => {
          if (!dragStartRef.current) return;
          dragStartRef.current = null;
          const snapped = snapNearest(liveH);
          setDetent(snapped);
          setLiveH(DETENT_HEIGHTS[snapped]);
        }}
        style={{ touchAction: 'none' }}
        className="py-1.5 flex items-center justify-between px-2 select-none cursor-ns-resize group"
      >
        <span className="text-[11px] text-[#736b64]">拖动分屏</span>
        <span className="w-11 h-1.5 rounded-full bg-[#ded7ce] group-hover:bg-[#8b8075] transition-colors" />
        <div className="flex items-center gap-1">
          {(
            [
              { key: 'compact', label: '3:7' },
              { key: 'balanced', label: '5:5' },
              { key: 'expanded', label: '7:3' },
            ] as { key: SplitDetent; label: string }[]
          ).map((d) => (
            <button
              key={d.key}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setDetent(d.key)}
              className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-medium cursor-pointer transition-colors ${
                detent === d.key ? 'bg-[#fbf4e9] text-[#b75222] font-semibold' : 'text-[#736b64]'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* 下半内容区（自动随上半区伸缩让位） */}
      <div>{bottomStage}</div>
    </div>
  );
};

/* ==================== 10. 共享元素摊开再折回图片查看器（v5 #06 Image Expand：原位圆角铺满 + 下拉折回） ==================== */
export const AfterBellExpandableImage: React.FC<{
  layoutId: string;
  src: string;
  alt: string;
  thumbClassName?: string;
  onRemove?: () => void;
}> = ({ layoutId, src, alt, thumbClassName = 'w-36 aspect-[4/3]', onRemove }) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className={`relative shrink-0 ${thumbClassName}`}>
        <motion.button
          type="button"
          layoutId={layoutId}
          onClick={() => setOpen(true)}
          transition={SPRING_SNAPPY}
          className="w-full h-full rounded-[16px] overflow-hidden border border-[#f0eae1] bg-white block cursor-zoom-in shadow-xs"
        >
          <img src={src} alt={alt} className="w-full h-full object-cover" draggable={false} />
        </motion.button>
        {onRemove && (
          <button
            type="button"
            aria-label="移除图片"
            onClick={onRemove}
            className="absolute top-2 right-2 z-10 w-6.5 h-6.5 rounded-full bg-[#382e28]/75 text-white text-[12px] grid place-items-center cursor-pointer"
          >
            ×
          </button>
        )}
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[90] bg-[#382e28]/72 backdrop-blur-md flex flex-col items-center justify-center p-5"
          >
            <motion.div
              layoutId={layoutId}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={0.45}
              onDragEnd={(_, info) => {
                if (Math.abs(info.offset.y) > 60 || Math.abs(info.velocity.y) > 420) {
                  setOpen(false);
                }
              }}
              onClick={(e) => e.stopPropagation()}
              transition={SPRING_SNAPPY}
              className="w-full max-w-[360px] rounded-[24px] overflow-hidden bg-white p-2.5 shadow-2xl cursor-grab active:cursor-grabbing"
            >
              <img
                src={src}
                alt={alt}
                className="w-full rounded-[18px] object-contain max-h-[68vh]"
                draggable={false}
              />
              <div className="mt-2.5 flex items-center justify-between px-1.5 pb-0.5 text-[12.5px] text-[#736b64]">
                <span>下拉或轻点背景折回原位</span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="h-8 px-3.5 rounded-full bg-[#fbf4e9] text-[#382e28] font-semibold cursor-pointer"
                >
                  收起
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
