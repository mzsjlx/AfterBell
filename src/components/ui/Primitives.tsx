import React, { useEffect, useRef, useState } from 'react';
import { Check, Palette, RotateCcw, Search, X } from 'lucide-react';
import { APP_ICON_VARIANTS, CURATED_ACCENTS, THEME_PRESETS, useTheme } from '../../context/ThemeContext';
import { AfterBellLogo } from './AfterBellBrand';

/* ---------- 1. SpecularButton ---------- */
interface SpecularButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export const SpecularButton: React.FC<SpecularButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  className = '',
  children,
  ...rest
}) => {
  const sizeCls =
    size === 'sm'
      ? 'h-8.5 px-3.5 text-[12.5px] gap-1.5 rounded-full'
      : 'h-10 px-4.5 text-[13px] gap-2 rounded-full';
  const variantCls =
    variant === 'primary'
      ? 'specular-btn-primary font-medium'
      : variant === 'secondary'
      ? 'specular-btn-secondary font-medium'
      : variant === 'danger'
      ? 'bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger-border)] hover:opacity-90 font-medium'
      : 'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--neutral-soft)]';

  return (
    <button
      className={`inline-flex items-center justify-center whitespace-nowrap select-none cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-all duration-150 ${sizeCls} ${variantCls} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

/* ---------- 2. SpotlightCard (Satin Frosted Acrylic Card) ---------- */
interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  padding?: string;
}

export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = '',
  interactive = false,
  padding = 'p-6',
  ...rest
}) => (
  <div
    className={`surface-card ${interactive ? 'surface-card-interactive cursor-pointer' : ''} ${padding} ${className}`}
    {...rest}
  >
    {children}
  </div>
);

/* ---------- 3. WarmTooltip ---------- */
export const WarmTooltip: React.FC<{
  label: string;
  shortcut?: string;
  side?: 'top' | 'right' | 'bottom';
  children: React.ReactNode;
}> = ({ label, shortcut, side = 'top', children }) => {
  const [open, setOpen] = useState(false);
  const posCls =
    side === 'right'
      ? 'left-full top-1/2 -translate-y-1/2 ml-2'
      : side === 'bottom'
      ? 'top-full left-1/2 -translate-x-1/2 mt-2'
      : 'bottom-full left-1/2 -translate-x-1/2 mb-2';

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open && (
        <span
          role="tooltip"
          className={`pointer-events-none absolute z-50 whitespace-nowrap surface-elevated px-3 py-1.5 text-[11.5px] text-[var(--text-primary)] flex items-center gap-1.5 rounded-[12px] view-enter ${posCls}`}
        >
          <span>{label}</span>
          {shortcut && (
            <kbd className="font-mono-num text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--l4-recessed)] text-[var(--text-secondary)]">
              {shortcut}
            </kbd>
          )}
        </span>
      )}
    </span>
  );
};

/* ---------- 4. StatusPill ---------- */
export const StatusPill: React.FC<{
  label: string;
  tone?: 'accent' | 'positive' | 'warn' | 'danger' | 'neutral';
  className?: string;
}> = ({ label, tone = 'neutral', className = '' }) => {
  const styles: Record<string, React.CSSProperties> = {
    accent: { background: 'var(--accent-soft)', borderColor: 'transparent', color: 'var(--accent)' },
    positive: { background: 'var(--positive-soft)', borderColor: 'transparent', color: 'var(--positive)' },
    warn: { background: 'var(--warn-soft)', borderColor: 'transparent', color: 'var(--warn)' },
    danger: { background: 'var(--danger-soft)', borderColor: 'transparent', color: 'var(--danger)' },
    neutral: { background: 'rgba(255,255,255,0.72)', borderColor: 'var(--border)', color: 'var(--text-secondary)' },
  };
  return (
    <span
      style={styles[tone]}
      className={`inline-flex items-center h-[23px] px-2.5 rounded-full border text-[11px] font-medium whitespace-nowrap ${className}`}
    >
      {label}
    </span>
  );
};

/* ---------- 5. StatusMark & LatticeLoader ---------- */
export const StatusMark: React.FC<{ size?: number; className?: string }> = ({ size = 15, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={className} aria-hidden="true">
    <path
      d="M3.5 9.4L7.2 13L14.5 5.2"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="animate-status-mark"
    />
  </svg>
);

export const LatticeLoader: React.FC<{ label?: string }> = ({ label }) => (
  <span className="inline-flex items-center gap-2 text-[12.5px] text-[var(--text-secondary)]">
    <span className="grid grid-cols-3 gap-[2.5px] w-3.5 h-3.5" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
        <span
          key={idx}
          className="w-[3px] h-[3px] rounded-full bg-[var(--accent)] lattice-dot"
          style={{ animationDelay: `${(idx % 3) * 110 + Math.floor(idx / 3) * 90}ms` }}
        />
      ))}
    </span>
    {label && <span>{label}</span>}
  </span>
);

/* ---------- 6. HardwareSwitch ---------- */
export const HardwareSwitch: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  size?: 'sm' | 'md';
}> = ({ checked, onChange, label, size = 'md' }) => {
  const trackCls = size === 'sm' ? 'w-8 h-[18px]' : 'w-9 h-5';
  const thumbCls = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const shiftCls = size === 'sm' ? 'translate-x-[14px]' : 'translate-x-[16px]';

  return (
    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
      <span className="relative inline-flex items-center">
        <input type="checkbox" className="sr-only peer" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span
          className={`${trackCls} rounded-full border transition-colors duration-200 peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--accent)] ${
            checked ? 'bg-[var(--accent)] border-transparent' : 'bg-[var(--l4-recessed)] border-[var(--border-strong)]'
          }`}
        />
        <span
          className={`pointer-events-none absolute left-[2px] ${thumbCls} rounded-full shadow-xs transition-transform duration-200 ${
            checked ? `${shiftCls} bg-white` : 'translate-x-0 bg-white'
          }`}
        />
      </span>
      {label && <span className="text-[12px] text-[var(--text-secondary)]">{label}</span>}
    </label>
  );
};

/* ---------- 7. RecessedSearchInput ---------- */
export const RecessedSearchInput: React.FC<{
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  debounceMs?: number;
  className?: string;
}> = ({ value, onChange, placeholder = '快速搜索…', debounceMs = 120, className = 'w-[240px]' }) => {
  const [draft, setDraft] = useState(value);

  useEffect(() => setDraft(value), [value]);

  useEffect(() => {
    if (draft === value) return;
    if (debounceMs <= 0) {
      onChange(draft);
      return;
    }
    const timer = window.setTimeout(() => onChange(draft), debounceMs);
    return () => window.clearTimeout(timer);
  }, [draft, value, debounceMs, onChange]);

  return (
    <div className={`surface-recessed h-9.5 px-3.5 rounded-full flex items-center gap-2 ${className}`}>
      <Search size={14} strokeWidth={1.65} className="text-[var(--text-muted)] shrink-0" />
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-transparent text-[13px] outline-none placeholder:text-[var(--text-muted)]"
      />
      {draft && (
        <button
          type="button"
          onClick={() => {
            setDraft('');
            onChange('');
          }}
          aria-label="清空"
          className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5 cursor-pointer"
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
};

/* ---------- 8. DimensionBar (Soft Gradient Progress Ribbon) ---------- */
export const DimensionBar: React.FC<{
  title: string;
  valueLabel: string;
  percent: number;
  note?: string;
  delta?: string;
}> = ({ title, valueLabel, percent, note, delta }) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const barStyle: React.CSSProperties =
    clamped >= 80
      ? { width: `${clamped}%`, background: 'linear-gradient(90deg, var(--accent) 0%, var(--accent-2) 100%)' }
      : clamped >= 65
      ? { width: `${clamped}%`, background: 'linear-gradient(90deg, var(--accent-2) 0%, #c6b6fa 100%)' }
      : { width: `${clamped}%`, background: 'linear-gradient(90deg, var(--danger) 0%, #e9a382 100%)' };

  return (
    <div className="py-3">
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">{title}</span>
        <div className="flex items-center gap-2 shrink-0 font-mono-num">
          {delta && <span className="text-[11px] text-[var(--text-muted)]">{delta}</span>}
          <span className="text-[12.5px] font-semibold text-[var(--brand-ink)]">{valueLabel}</span>
        </div>
      </div>
      <div className="h-[7px] w-full rounded-full bg-[var(--l4-recessed)] overflow-hidden">
        <div className="h-full rounded-full transition-all duration-300" style={barStyle} />
      </div>
      {note && <p className="mt-1.5 text-[12px] text-[var(--text-secondary)]">{note}</p>}
    </div>
  );
};

/* ---------- 9. EmptyState ---------- */
export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="surface-card py-14 px-6 text-center flex flex-col items-center justify-center">
    <div className="w-12 h-12 rounded-[16px] bg-[var(--accent-soft)] flex items-center justify-center mb-3.5 text-[var(--accent)]">
      <Search size={19} strokeWidth={1.6} />
    </div>
    <p className="text-[14.5px] font-semibold text-[var(--brand-ink)]">{title}</p>
    <p className="mt-1 text-[12.5px] text-[var(--text-secondary)]">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

/* ---------- 10. Inline Brand Visual & Soft-Glow Theme Switcher Popover ---------- */
export const InlineThemeSwitcher: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const {
    themeId,
    activeTheme,
    customAccent,
    iconVariant,
    setThemeId,
    setCustomAccent,
    setIconVariant,
    resetAppearance,
  } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="切换柔光配色与图标变体"
        className={`h-9 ${
          compact ? 'px-2.5' : 'px-3.5'
        } rounded-full specular-btn-secondary flex items-center gap-2 text-[12.5px] font-medium text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer`}
      >
        <span
          className="w-3.5 h-3.5 rounded-full shrink-0 ring-2 ring-white shadow-xs"
          style={{
            background: customAccent
              ? customAccent
              : `linear-gradient(135deg, ${activeTheme.swatches[0]} 0%, ${activeTheme.swatches[1]} 54%, ${activeTheme.swatches[2]} 100%)`,
          }}
        />
        {!compact && <span>{activeTheme.name}</span>}
        {compact && <Palette size={14} strokeWidth={1.65} className="text-[var(--text-secondary)]" />}
      </button>

      {open && (
        <div className="absolute right-0 mt-2.5 w-[338px] surface-elevated view-enter p-5 z-50 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13.5px] font-semibold text-[var(--brand-ink)]">柔光色彩体系</div>
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">铃后 AFTERBELL · 同源低饱和护眼视觉</div>
            </div>
            <button
              type="button"
              onClick={resetAppearance}
              title="恢复默认"
              className="h-7 px-2.5 rounded-full bg-[var(--l4-recessed)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--accent)] inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw size={11} />
              <span>重置</span>
            </button>
          </div>

          {/* 4 Cohesive Brand Palettes with Smooth Pill Gradient Bar (Echoes Brand Sheet!) */}
          <div className="grid grid-cols-2 gap-2.5">
            {THEME_PRESETS.map((t) => {
              const selected = themeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThemeId(t.id)}
                  className={`p-2.5 rounded-[16px] border text-left transition-all cursor-pointer ${
                    selected
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] shadow-xs'
                      : 'bg-white/75 border-[var(--border)] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[12.5px] font-semibold text-[var(--brand-ink)]">{t.name}</span>
                    {selected ? (
                      <Check size={13} className="text-[var(--accent)]" />
                    ) : (
                      <span className="text-[10px] text-[var(--text-muted)]">{t.tag}</span>
                    )}
                  </div>
                  <div
                    className="h-3 rounded-full shadow-inner"
                    style={{
                      background: `linear-gradient(90deg, ${t.swatches[0]} 0%, ${t.swatches[1]} 54%, ${t.swatches[2]} 100%)`,
                    }}
                  />
                </button>
              );
            })}
          </div>

          {/* Live 3 Brand Sheet App Icon Variants */}
          <div className="pt-3 border-t border-[var(--border)] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-[var(--text-secondary)]">品牌图标变体</span>
              <span className="text-[10.5px] text-[var(--text-muted)]">全端实时同步</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {APP_ICON_VARIANTS.map((v) => {
                const active = iconVariant === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setIconVariant(v.id)}
                    className={`py-2.5 px-2 rounded-[16px] border flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                        : 'bg-white/65 border-[var(--border)] hover:bg-white'
                    }`}
                  >
                    <AfterBellLogo size={34} variant={v.id} />
                    <span className="text-[11px] font-medium text-[var(--text-primary)]">{v.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Curated Accent Dots */}
          <div className="pt-3 border-t border-[var(--border)]">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[12px] text-[var(--text-secondary)]">自定义主色</span>
              <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                {(customAccent || activeTheme.defaultAccent).toUpperCase()}
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {CURATED_ACCENTS.map((a) => (
                <button
                  key={a.hex}
                  type="button"
                  title={a.label}
                  onClick={() => setCustomAccent(a.hex)}
                  className="w-6 h-6 rounded-full border-2 cursor-pointer transition-transform hover:scale-110 shadow-xs"
                  style={{
                    backgroundColor: a.hex,
                    borderColor:
                      (customAccent || activeTheme.defaultAccent).toLowerCase() === a.hex.toLowerCase()
                        ? 'var(--brand-ink)'
                        : '#ffffff',
                  }}
                />
              ))}
              <label className="ml-auto h-7 px-2.5 rounded-full bg-[var(--l4-recessed)] inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] cursor-pointer hover:text-[var(--accent)]">
                <input
                  type="color"
                  value={customAccent || activeTheme.defaultAccent}
                  onChange={(e) => setCustomAccent(e.target.value)}
                  className="w-3.5 h-3.5 bg-transparent border-0 p-0 cursor-pointer"
                  aria-label="自由取色"
                />
                <span>取色</span>
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
