import React, { useId } from 'react';
import { AppIconVariant, useTheme } from '../../context/ThemeContext';

/* ==========================================================================
   铃后 AFTERBELL · Brand Symbol & Visual Identity Components
   Faithfully crafts the 3-element translucent curved thin-sheet emblem:
   1. Upper Bell Arc (课堂节点 / 起点转折)
   2. Layered Open Book Sheets (学习 / 知识载体)
   3. Extending Horizon Arc (课后持续探索 / 向外延伸)
   Palette: #6C5CE7 -> #8FA8FF -> #FFD9A8
   ========================================================================== */

interface AfterBellLogoProps {
  size?: number;
  variant?: AppIconVariant | 'auto';
  framed?: boolean;
  className?: string;
}

export const AfterBellLogo: React.FC<AfterBellLogoProps> = ({
  size = 40,
  variant = 'auto',
  framed = true,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const { iconVariant } = useTheme();
  const resolvedVariant: AppIconVariant = variant === 'auto' ? iconVariant : variant;

  const isDark = resolvedVariant === 'dark';
  const isGlass = resolvedVariant === 'glass';

  const mark = (
    <svg
      width={framed ? Math.round(size * 0.78) : size}
      height={framed ? Math.round(size * 0.78) : size}
      viewBox="0 0 120 98"
      fill="none"
      aria-hidden="true"
      className="shrink-0 overflow-visible"
    >
      <defs>
        {/* Left translucent sweeping bell-curve sheet */}
        <linearGradient id={`ab-left-${uid}`} x1="12" y1="22" x2="54" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isGlass ? '#FFFFFF' : '#7C93FF'} stopOpacity={isGlass ? 0.72 : 0.92} />
          <stop offset="56%" stopColor={isGlass ? '#EEF1FF' : '#96B5FF'} stopOpacity={isGlass ? 0.56 : 0.85} />
          <stop offset="100%" stopColor={isGlass ? '#FFFFFF' : '#DDE8FF'} stopOpacity={isGlass ? 0.25 : 0.42} />
        </linearGradient>

        {/* Center dominant layered open-book translucent sheet */}
        <linearGradient id={`ab-mid-${uid}`} x1="40" y1="8" x2="80" y2="82" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isGlass ? '#FFFFFF' : '#6C5CE7'} stopOpacity={isGlass ? 0.88 : 0.98} />
          <stop offset="48%" stopColor={isGlass ? '#E6ECFF' : '#8598FF'} stopOpacity={isGlass ? 0.74 : 0.96} />
          <stop offset="80%" stopColor={isGlass ? '#F8F9FF' : '#DFC7FF'} stopOpacity={isGlass ? 0.82 : 0.95} />
          <stop offset="100%" stopColor={isGlass ? '#FFFFFF' : '#FFD9A8'} stopOpacity={isGlass ? 0.92 : 1} />
        </linearGradient>

        {/* Warm sunrise bloom nestled at the base of the central page */}
        <radialGradient id={`ab-sun-${uid}`} cx="68%" cy="84%" r="48%">
          <stop offset="0%" stopColor="#FFF8E1" stopOpacity={isGlass ? 0.95 : 0.96} />
          <stop offset="45%" stopColor="#FFD9A8" stopOpacity={isGlass ? 0.35 : 0.85} />
          <stop offset="100%" stopColor="#8FA8FF" stopOpacity="0" />
        </radialGradient>

        {/* Right secondary turning page thin sheet */}
        <linearGradient id={`ab-right-${uid}`} x1="78" y1="30" x2="105" y2="84" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isGlass ? '#FFFFFF' : '#7365EC'} stopOpacity={isGlass ? 0.78 : 0.95} />
          <stop offset="55%" stopColor={isGlass ? '#E6ECFF' : '#A992F6'} stopOpacity={isGlass ? 0.65 : 0.94} />
          <stop offset="100%" stopColor={isGlass ? '#FFFFFF' : '#FFD9A8'} stopOpacity={isGlass ? 0.85 : 0.98} />
        </linearGradient>

        {/* Sweeping bottom extending horizon arc */}
        <linearGradient id={`ab-horizon-${uid}`} x1="8" y1="84" x2="112" y2="84" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isGlass ? '#FFFFFF' : '#96B2FF'} stopOpacity={isGlass ? 0.6 : 0.75} />
          <stop offset="45%" stopColor={isGlass ? '#FFFFFF' : '#6C5CE7'} stopOpacity={isGlass ? 0.96 : 0.98} />
          <stop offset="76%" stopColor={isGlass ? '#F4F6FF' : '#B79AF2'} stopOpacity={isGlass ? 0.88 : 0.96} />
          <stop offset="100%" stopColor={isGlass ? '#FFFFFF' : '#FFD9A8'} stopOpacity={isGlass ? 0.7 : 0.95} />
        </linearGradient>
      </defs>

      {/* Subtle ambient glow behind the sheets for dark mode */}
      {isDark && (
        <ellipse cx="64" cy="64" rx="34" ry="20" fill="#FFD9A8" fillOpacity="0.22" />
      )}

      {/* Sheet 1: Left sweeping bell arc */}
      <path
        d="M11 82 C13 48, 25 26, 46 18 L43 74 C31 74, 20 77, 11 82 Z"
        fill={`url(#ab-left-${uid})`}
        stroke="rgba(255,255,255,0.58)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Sheet 2: Center dominant translucent open book sheet */}
      <path
        d="M36 74 L38 22 C44 12, 65 7, 81 11 C83 11.5, 84 13, 84 15 L84 74 C69 70, 52 70, 36 74 Z"
        fill={`url(#ab-mid-${uid})`}
        stroke="rgba(255,255,255,0.68)"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      {/* Sunrise inner glow overlay on center page */}
      <path
        d="M36 74 L38 22 C44 12, 65 7, 81 11 C83 11.5, 84 13, 84 15 L84 74 C69 70, 52 70, 36 74 Z"
        fill={`url(#ab-sun-${uid})`}
      />

      {/* Sheet 3: Right front turning page */}
      <path
        d="M84 35 C94 35, 103 40, 104 49 L104 82 C97 78, 90 75, 84 74 Z"
        fill={`url(#ab-right-${uid})`}
        stroke="rgba(255,255,255,0.6)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Crisp luminous ridge highlight along the spine */}
      <path
        d="M38.5 22 L36.5 73"
        stroke="rgba(255,255,255,0.75)"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M83.5 14 L83.5 73"
        stroke="rgba(255,255,255,0.72)"
        strokeWidth="1.25"
        strokeLinecap="round"
      />

      {/* Bottom Extending Horizon Arc */}
      <path
        d="M8 87 C32 67, 78 66, 113 88 C82 74, 38 74, 8 87 Z"
        fill={`url(#ab-horizon-${uid})`}
      />
      <path
        d="M20 82 C44 71, 74 71, 100 83"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="1"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );

  if (!framed) {
    return <span className={`inline-flex items-center justify-center shrink-0 ${className}`}>{mark}</span>;
  }

  const containerStyle: React.CSSProperties = isDark
    ? {
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        background: 'linear-gradient(148deg, #2C3563 0%, #1B2142 100%)',
        boxShadow:
          '0 10px 24px -10px rgba(27, 33, 66, 0.52), inset 0 1px 1px rgba(255, 255, 255, 0.16)',
        border: '1px solid rgba(143, 168, 255, 0.22)',
      }
    : isGlass
    ? {
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        background:
          'linear-gradient(142deg, rgba(164, 178, 245, 0.78) 0%, rgba(188, 198, 248, 0.62) 55%, rgba(235, 219, 240, 0.78) 100%)',
        boxShadow:
          '0 10px 24px -10px rgba(108, 92, 231, 0.30), inset 0 1.5px 2px rgba(255, 255, 255, 0.88)',
        border: '1px solid rgba(255, 255, 255, 0.82)',
        backdropFilter: 'blur(14px)',
      }
    : {
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        background: 'linear-gradient(150deg, #FFFFFF 0%, #F7F6FC 100%)',
        boxShadow:
          '0 10px 24px -10px rgba(108, 92, 231, 0.24), 0 2px 6px -2px rgba(108, 92, 231, 0.10), inset 0 1px 1px #FFFFFF',
        border: '1px solid rgba(255, 255, 255, 0.96)',
      };

  return (
    <span
      style={containerStyle}
      className={`inline-flex items-center justify-center shrink-0 transition-all duration-200 ${className}`}
    >
      {mark}
    </span>
  );
};

/* Brand Lockup for Sidebar / Headers: Logo + 铃后 + AFTERBELL */
export const AfterBellLockup: React.FC<{
  subtitle?: string;
  size?: 'sm' | 'md';
  showEnglish?: boolean;
}> = ({ subtitle, size = 'md', showEnglish = true }) => {
  const iconSize = size === 'sm' ? 34 : 40;
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <AfterBellLogo size={iconSize} />
      <div className="min-w-0">
        <div className="flex items-baseline gap-1.5">
          <span
            className={`${
              size === 'sm' ? 'text-[15px]' : 'text-[17px]'
            } font-bold tracking-[0.04em] text-[var(--brand-ink)] leading-none whitespace-nowrap shrink-0`}
          >
            铃后
          </span>
          {subtitle && (
            <span className="text-[11.5px] font-medium text-[var(--text-secondary)] truncate leading-none">
              · {subtitle}
            </span>
          )}
        </div>
        {showEnglish && (
          <div className="text-[9.5px] font-semibold tracking-[0.26em] text-[var(--text-muted)] uppercase mt-1 leading-none">
            AFTERBELL
          </div>
        )}
      </div>
    </div>
  );
};

/* Floating Translucent Curved Thin-Sheet Artwork (Organically Melts into Hero Dawn Glow — Zero Sticker Box!) */
export const SunriseHorizonGraphic: React.FC<{ className?: string }> = ({ className = 'w-[172px] h-[118px]' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 184 124" fill="none" className={`overflow-visible ${className}`} aria-hidden="true">
      <defs>
        <radialGradient id={`kv-glow-${uid}`} cx="58%" cy="74%" r="54%">
          <stop offset="0%" stopColor="#FFF8E2" stopOpacity="0.98" />
          <stop offset="44%" stopColor="#FFD9A8" stopOpacity="0.72" />
          <stop offset="78%" stopColor="#8FA8FF" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#8FA8FF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`kv-sheet-back-${uid}`} x1="22" y1="26" x2="78" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#89A4FF" stopOpacity="0.58" />
          <stop offset="62%" stopColor="#B8C8FF" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id={`kv-sheet-a-${uid}`} x1="56" y1="10" x2="122" y2="94" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6C5CE7" stopOpacity="0.78" />
          <stop offset="52%" stopColor="#8FA8FF" stopOpacity="0.62" />
          <stop offset="82%" stopColor="#E3CDFF" stopOpacity="0.68" />
          <stop offset="100%" stopColor="#FFD9A8" stopOpacity="0.90" />
        </linearGradient>
        <linearGradient id={`kv-sheet-b-${uid}`} x1="118" y1="36" x2="156" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7768EE" stopOpacity="0.68" />
          <stop offset="60%" stopColor="#B99FF6" stopOpacity="0.58" />
          <stop offset="100%" stopColor="#FFD9A8" stopOpacity="0.88" />
        </linearGradient>
        <linearGradient id={`kv-arc-${uid}`} x1="12" y1="100" x2="172" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8FA8FF" stopOpacity="0.22" />
          <stop offset="46%" stopColor="#6C5CE7" stopOpacity="0.90" />
          <stop offset="78%" stopColor="#B496F2" stopOpacity="0.86" />
          <stop offset="100%" stopColor="#F0B17A" stopOpacity="0.82" />
        </linearGradient>
      </defs>

      {/* Diffused radiant sunrise halo floating behind the translucent sheets */}
      <ellipse cx="106" cy="84" rx="68" ry="38" fill={`url(#kv-glow-${uid})`} />

      {/* Sheet 1: Left sweeping translucent bell-curve sheet */}
      <path
        d="M20 96 C24 54, 42 28, 72 19 L68 89 C50 89, 34 91, 20 96 Z"
        fill={`url(#kv-sheet-back-${uid})`}
        stroke="rgba(255,255,255,0.88)"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />

      {/* Sheet 2: Center dominant translucent open-book glass sheet */}
      <path
        d="M58 89 L60 22 C69 10, 97 5, 120 10 C123 10.7, 124 12.6, 124 15 L124 89 C103 84, 79 84, 58 89 Z"
        fill={`url(#kv-sheet-a-${uid})`}
        stroke="rgba(255,255,255,0.92)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {/* Sheet 3: Right translucent turning page */}
      <path
        d="M124 40 C138 40, 150 47, 152 59 L152 96 C142 91, 133 89, 124 88 Z"
        fill={`url(#kv-sheet-b-${uid})`}
        stroke="rgba(255,255,255,0.88)"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />

      {/* Crisp luminous spine catchlights */}
      <path d="M60.5 22 L58.5 88" stroke="rgba(255,255,255,0.85)" strokeWidth="1.35" strokeLinecap="round" />
      <path d="M123.5 14 L123.5 88" stroke="rgba(255,255,255,0.82)" strokeWidth="1.3" strokeLinecap="round" />

      {/* Delicate sinusoidal light wave hinting at 电路原理 */}
      <path
        d="M72 55 C81 42, 90 42, 97 55 C104 68, 112 68, 119 55"
        stroke="rgba(255,255,255,0.88)"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="97" cy="55" r="2.8" fill="#FFFFFF" />
      <circle cx="119" cy="55" r="2.5" fill="#FFE6BF" />

      {/* Signature Extending Horizon Arc */}
      <path
        d="M12 104 C50 80, 118 79, 172 106 C126 88, 56 88, 12 104 Z"
        fill={`url(#kv-arc-${uid})`}
      />
      <path
        d="M32 97 C68 83, 114 83, 152 98"
        stroke="rgba(255,255,255,0.72)"
        strokeWidth="1.1"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
};
