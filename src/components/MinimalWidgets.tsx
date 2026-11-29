import React, { useEffect, useId, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Airy Luminous Apple visionOS / Pinterest-Grade Frosted Glass Circular Gauge
 * Harmonized luminous pastel-ice gradients (zero murky dark strokes, zero clunky double-rims)
 */
export const GlassRadialGauge: React.FC<{
  value: number;
  size?: number;
  strokeWidth?: number;
  tone?: 'auto' | 'primary' | 'dark' | 'ok' | 'warn' | 'risk';
  suffix?: string;
}> = ({ value, size = 66, strokeWidth, tone = 'auto', suffix = '%' }) => {
  const gradId = useId();
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const resolvedTone =
    tone === 'auto'
      ? clamped >= 80
        ? 'ok'
        : clamped >= 65
        ? 'warn'
        : 'risk'
      : tone === 'dark'
      ? 'primary'
      : tone;

  // Harmonized high-luminance pastel-glass palette tuned for airy ice-blue backgrounds
  const palette: Record<'primary' | 'ok' | 'warn' | 'risk', { start: string; end: string; glow: string; dot: string }> = {
    primary: {
      start: '#9AD2FF',
      end: '#5694F2',
      glow: 'rgba(86, 148, 242, 0.32)',
      dot: '#4C89EB',
    },
    ok: {
      start: '#7EE0DC',
      end: '#4BA4E8',
      glow: 'rgba(75, 164, 232, 0.30)',
      dot: '#489EE0',
    },
    warn: {
      start: '#B8C4FF',
      end: '#7A92F5',
      glow: 'rgba(122, 146, 245, 0.28)',
      dot: '#728BF0',
    },
    risk: {
      start: '#FAB7C1',
      end: '#E87E91',
      glow: 'rgba(232, 126, 145, 0.30)',
      dot: '#E27488',
    },
  };

  const colors = palette[resolvedTone];
  const sw = strokeWidth ?? Math.max(3.6, Number((size * 0.072).toFixed(1)));
  const pad = Math.max(4, Math.round(size * 0.085));
  const svgSize = size;
  const center = svgSize / 2;
  const radius = center - pad - sw / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  // Compute luminous pearl tip position at end of progress arc (clockwise from top 12 o'clock)
  const angleRad = ((clamped / 100) * 360 - 90) * (Math.PI / 180);
  const tipX = center + radius * Math.cos(angleRad);
  const tipY = center + radius * Math.sin(angleRad);

  const numFontSize = size >= 70 ? 16 : size >= 58 ? 14 : size >= 48 ? 12.5 : 11;

  return (
    <div
      className="glass-gauge-disc relative rounded-full inline-flex items-center justify-center shrink-0 select-none"
      style={{ width: size, height: size }}
      aria-label={`${clamped}${suffix}`}
    >
      <svg
        width={svgSize}
        height={svgSize}
        viewBox={`0 0 ${svgSize} ${svgSize}`}
        className="overflow-visible"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={colors.start} />
            <stop offset="100%" stopColor={colors.end} />
          </linearGradient>
        </defs>

        {/* Airy translucent glass groove track */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="rgba(148, 178, 210, 0.20)"
          strokeWidth={sw}
        />

        {/* Luminous pastel-gradient glass progress arc */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${center} ${center})`}
          style={{
            filter: `drop-shadow(0 2px 5px ${colors.glow})`,
            transition: 'stroke-dashoffset 0.42s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />

        {/* Delicate luminous pearl specular highlight dot at tip of arc */}
        {clamped > 4 && clamped < 99 && (
          <circle
            cx={tipX}
            cy={tipY}
            r={Math.max(1.6, sw * 0.38)}
            fill="#FFFFFF"
            stroke={colors.dot}
            strokeWidth={0.9}
          />
        )}
      </svg>

      {/* Open, airy centered numeral — zero clunky inner solid circle */}
      <div className="absolute inset-0 flex items-center justify-center tabular">
        <span
          className="font-medium tracking-tight text-[#25364F] leading-none"
          style={{ fontSize: numFontSize }}
        >
          {clamped}
          {suffix && (
            <span className="text-[0.68em] font-normal text-[#7B8FA8] ml-[1px]">{suffix}</span>
          )}
        </span>
      </div>
    </div>
  );
};

/**
 * Dieter-Rams inspired minimal analog clock card (GPU CSS keyframes, zero per-second React re-renders)
 */
export const AnalogClockWidget: React.FC = () => {
  const [mountTime] = useState(() => new Date());
  const [minuteTick, setMinuteTick] = useState(() => new Date());

  useEffect(() => {
    const msToNextMin = (60 - new Date().getSeconds()) * 1000;
    let intervalId: number | undefined;
    const timeoutId = window.setTimeout(() => {
      setMinuteTick(new Date());
      intervalId = window.setInterval(() => setMinuteTick(new Date()), 60_000);
    }, msToNextMin);
    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, []);

  const initSeconds = mountTime.getSeconds() + mountTime.getMilliseconds() / 1000;
  const initMinutes = mountTime.getMinutes() * 60 + initSeconds;
  const initHours = (mountTime.getHours() % 12) * 3600 + initMinutes;

  const hourNum = minuteTick.getHours();
  const minStr = String(minuteTick.getMinutes()).padStart(2, '0');
  const timeLabel = `${String(hourNum).padStart(2, '0')}:${minStr}`;
  const weekNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const dateLabel = `${weekNames[minuteTick.getDay()]} · ${minuteTick.getMonth() + 1}月${minuteTick.getDate()}日`;

  return (
    <div
      className="glacial-card rounded-[18px] p-3 flex items-center gap-3 select-none"
      style={{ contain: 'layout style paint' }}
    >
      <svg viewBox="0 0 100 100" className="w-[64px] h-[64px] shrink-0" aria-label="实时时钟">
        {Array.from({ length: 12 }).map((_, i) => {
          const major = i % 3 === 0;
          return (
            <line
              key={i}
              x1="50"
              y1={major ? '8' : '10'}
              x2="50"
              y2={major ? '13.5' : '12.5'}
              stroke={major ? '#141928' : '#9AA6B8'}
              strokeWidth={major ? '1.4' : '1'}
              strokeLinecap="round"
              transform={`rotate(${i * 30} 50 50)`}
            />
          );
        })}

        <line
          x1="50"
          y1="50"
          x2="50"
          y2="29"
          stroke="#141928"
          strokeWidth="2.4"
          strokeLinecap="round"
          className="clock-hand-hour"
          style={{ animationDelay: `-${initHours}s` }}
        />
        <line
          x1="50"
          y1="50"
          x2="50"
          y2="18"
          stroke="#141928"
          strokeWidth="1.6"
          strokeLinecap="round"
          className="clock-hand-min"
          style={{ animationDelay: `-${initMinutes}s` }}
        />
        <line
          x1="50"
          y1="56"
          x2="50"
          y2="15"
          stroke="#9AA6B8"
          strokeWidth="0.9"
          strokeLinecap="round"
          className="clock-hand-sec"
          style={{ animationDelay: `-${initSeconds}s` }}
        />
        <circle cx="50" cy="50" r="2.8" fill="#141928" />
      </svg>

      <div className="min-w-0">
        <div className="text-[20px] font-semibold tracking-tight text-[#141928] tabular leading-tight">
          {timeLabel}
        </div>
        <div className="text-[11.5px] text-[#6B7689] mt-1 tabular">{dateLabel}</div>
      </div>
    </div>
  );
};

/**
 * Swiss Minimal Monthly Calendar Card
 */
export const MinimalCalendarWidget: React.FC<{
  markedDays?: number[];
  selectedDay?: number;
  onSelectDay?: (day: number) => void;
}> = ({ markedDays = [18, 22, 24, 29], selectedDay, onSelectDay }) => {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [internalSelected, setInternalSelected] = useState(today.getDate());

  const activeDay = selectedDay ?? internalSelected;
  const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

  const cells: { day: number; inMonth: boolean }[] = [];
  for (let i = startOffset - 1; i >= 0; i--) {
    cells.push({ day: prevMonthDays - i, inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, inMonth: true });
  }
  while (cells.length < 35) {
    cells.push({ day: cells.length - (startOffset + daysInMonth) + 1, inMonth: false });
  }

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  return (
    <div className="select-none">
      <div className="flex items-center justify-between px-1 mb-2">
        <span className="text-[12.5px] font-medium text-[#3C4659] tabular">
          {viewYear}年 {viewMonth + 1}月
        </span>
        <div className="flex items-center gap-0.5 text-[#6B7689]">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="上月"
            className="p-1 rounded-md hover:bg-white/60 hover:text-[#141928] cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="下月"
            className="p-1 rounded-md hover:bg-white/60 hover:text-[#141928] cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="glacial-card-fade rounded-[18px] p-2.5">
        <div className="grid grid-cols-7 text-center text-[10px] font-medium text-[#7C8799] mb-1">
          {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
            <div key={w} className="py-0.5">
              {w}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-y-0.5 text-center">
          {cells.map((cell, idx) => {
            const isSelected = cell.inMonth && cell.day === activeDay;
            const isMarked = cell.inMonth && markedDays.includes(cell.day);
            return (
              <button
                key={idx}
                type="button"
                disabled={!cell.inMonth}
                onClick={() => {
                  setInternalSelected(cell.day);
                  onSelectDay?.(cell.day);
                }}
                className={`mx-auto w-6 h-6 rounded-[7px] text-[11px] tabular flex items-center justify-center transition-colors ${
                  !cell.inMonth
                    ? 'text-[#B4BFCE] cursor-default'
                    : isSelected
                    ? 'bg-[#141928] text-white font-medium shadow-xs cursor-pointer'
                    : isMarked
                    ? 'bg-[#DCE4EC] text-[#1E273A] font-medium hover:bg-[#D0DBE6] cursor-pointer'
                    : 'text-[#394356] hover:bg-[#E8EFF5] cursor-pointer'
                }`}
              >
                {cell.day}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/**
 * Clean Collapsible Group Header
 */
export const GroupHeader: React.FC<{
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  rightSlot?: React.ReactNode;
}> = ({ title, count, open, onToggle, rightSlot }) => (
  <div className="flex items-center justify-between py-2">
    <button
      type="button"
      onClick={onToggle}
      className="inline-flex items-center gap-2 text-[13px] font-medium text-[#2A3346] hover:text-[#141928] cursor-pointer"
    >
      <ChevronRight
        className={`w-3.5 h-3.5 text-[#7C8799] transition-transform duration-150 ${open ? 'rotate-90' : ''}`}
      />
      <span>{title}</span>
      <span className="px-1.5 py-0.5 rounded-[6px] bg-white/55 border border-white/80 text-[11px] font-medium text-[#475368] tabular leading-none">
        {count}
      </span>
    </button>
    {rightSlot}
  </div>
);

/**
 * Precision Monochrome Switch
 */
export const MinimalSwitch: React.FC<{ checked: boolean; onChange: () => void; label: string }> = ({
  checked,
  onChange,
  label,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onChange}
    className={`relative shrink-0 w-10 h-6 rounded-full transition-colors duration-150 cursor-pointer ${
      checked ? 'bg-[#141928]' : 'bg-[#CBD5E1]'
    }`}
  >
    <span
      className={`block w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform duration-150 ${
        checked ? 'translate-x-5' : 'translate-x-1'
      }`}
    />
  </button>
);

/**
 * Subtle 6px status indicator dot
 */
export const StatusDot: React.FC<{ tone: 'ok' | 'warn' | 'risk' | 'neutral' }> = ({ tone }) => {
  const map = {
    ok: 'bg-[#2E7D5B]',
    warn: 'bg-[#B47B2B]',
    risk: 'bg-[#B84A4A]',
    neutral: 'bg-[#8F9BB0]',
  };
  return <span className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${map[tone]}`} />;
};
