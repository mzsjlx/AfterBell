import React from 'react';

/**
 * Rigorous Standard Duotone Animated Icons (Apple SF Symbols 5 / Animated Lucide Discipline)
 * - Strictly upright, geometrically standard 24x24 optical grid (zero crooked blobs, zero repetitive circles)
 * - Unified 40x40 frosted-glass squircle housing with subtle glacier-blue duotone fill + crisp 1.75px stroke
 * - Subtle anatomical sub-part micro-animations on hover/press (check draw, bar lift, sheet peek, page open, twinkle)
 */

const IconTile: React.FC<{ children: React.ReactNode; size?: 'md' | 'sm' }> = ({
  children,
  size = 'md',
}) => (
  <span
    className={`icon-tile inline-flex items-center justify-center shrink-0 rounded-[12px] select-none ${
      size === 'sm' ? 'w-9 h-9 rounded-[10px]' : 'w-10 h-10 rounded-[12px]'
    }`}
  >
    {children}
  </span>
);

/** 课后微测: Standard Clipboard + Animated Checkmark Draw */
export const IconPulseQuiz: React.FC<{ size?: 'md' | 'sm' }> = ({ size = 'md' }) => (
  <IconTile size={size}>
    <svg viewBox="0 0 24 24" fill="none" className="std-anim-icon w-5 h-5" aria-hidden="true">
      <rect
        x="5"
        y="4.5"
        width="14"
        height="16"
        rx="2.5"
        fill="#5B94F0"
        fillOpacity="0.13"
        stroke="#2C4A72"
        strokeWidth="1.65"
      />
      <path
        d="M9 4.5V4C9 3.17 9.67 2.5 10.5 2.5H13.5C14.33 2.5 15 3.17 15 4V4.5"
        stroke="#2C4A72"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path
        d="M9 12.2L11.1 14.3L15.4 9.8"
        stroke="#3E7CE0"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="anim-draw-check"
      />
      <path
        d="M9.5 17H14.5"
        stroke="#7FA5D4"
        strokeWidth="1.5"
        strokeLinecap="round"
        className="anim-line-shift"
      />
    </svg>
  </IconTile>
);

/** 作业中心: Standard Folder + Peeking Sheet Lift */
export const IconCircuitTask: React.FC<{ size?: 'md' | 'sm' }> = ({ size = 'md' }) => (
  <IconTile size={size}>
    <svg viewBox="0 0 24 24" fill="none" className="std-anim-icon w-5 h-5" aria-hidden="true">
      {/* Inner document peeking up subtly on hover/tap */}
      <path
        d="M7.5 9V6.8C7.5 6.08 8.08 5.5 8.8 5.5H15.2C15.92 5.5 16.5 6.08 16.5 6.8V9"
        fill="#FFFFFF"
        fillOpacity="0.85"
        stroke="#4D88EB"
        strokeWidth="1.55"
        className="anim-sheet-peek"
      />
      {/* Standard upright folder body */}
      <path
        d="M3.5 8.5C3.5 7.4 4.4 6.5 5.5 6.5H9.2L11 8.5H18.5C19.6 8.5 20.5 9.4 20.5 10.5V17.5C20.5 18.6 19.6 19.5 18.5 19.5H5.5C4.4 19.5 3.5 18.6 3.5 17.5V8.5Z"
        fill="#5B94F0"
        fillOpacity="0.14"
        stroke="#2C4A72"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path d="M8.5 14H15.5" stroke="#4D88EB" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  </IconTile>
);

/** 知识掌握: Standard 3-Bar Ascending Analytics Chart (Breaks Circular Monotony!) */
export const IconOrbitalMastery: React.FC<{ size?: 'md' | 'sm' }> = ({ size = 'md' }) => (
  <IconTile size={size}>
    <svg viewBox="0 0 24 24" fill="none" className="std-anim-icon w-5 h-5" aria-hidden="true">
      <path d="M4 19.5H20" stroke="#2C4A72" strokeWidth="1.6" strokeLinecap="round" />
      <rect
        x="5.5"
        y="12.5"
        width="3.2"
        height="7"
        rx="1.2"
        fill="#5B94F0"
        fillOpacity="0.22"
        stroke="#2C4A72"
        strokeWidth="1.55"
        className="anim-bar-1"
      />
      <rect
        x="10.4"
        y="8.5"
        width="3.2"
        height="11"
        rx="1.2"
        fill="#5B94F0"
        fillOpacity="0.32"
        stroke="#3E7CE0"
        strokeWidth="1.55"
        className="anim-bar-2"
      />
      <rect
        x="15.3"
        y="5"
        width="3.2"
        height="14.5"
        rx="1.2"
        fill="#5B94F0"
        fillOpacity="0.46"
        stroke="#2C4A72"
        strokeWidth="1.55"
        className="anim-bar-3"
      />
    </svg>
  </IconTile>
);

/** 同问广场: Standard Clean Message Square with Animated Text Lines */
export const IconBubbleCluster: React.FC<{ size?: 'md' | 'sm' }> = ({ size = 'md' }) => (
  <IconTile size={size}>
    <svg viewBox="0 0 24 24" fill="none" className="std-anim-icon w-5 h-5" aria-hidden="true">
      <path
        d="M4.5 6.5C4.5 5.4 5.4 4.5 6.5 4.5H17.5C18.6 4.5 19.5 5.4 19.5 6.5V14.5C19.5 15.6 18.6 16.5 17.5 16.5H10.2L6.2 19.5V16.5H6.5C5.4 16.5 4.5 15.6 4.5 14.5V6.5Z"
        fill="#5B94F0"
        fillOpacity="0.14"
        stroke="#2C4A72"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path d="M8.5 9.3H15.5" stroke="#3E7CE0" strokeWidth="1.65" strokeLinecap="round" className="anim-line-1" />
      <path d="M8.5 12.6H13" stroke="#7BA4D8" strokeWidth="1.65" strokeLinecap="round" className="anim-line-2" />
    </svg>
  </IconTile>
);

/** 考前急救单: Standard Bookmark Sheet + Crisp Spark Accent */
export const IconPrismSpark: React.FC<{ size?: 'md' | 'sm' }> = ({ size = 'md' }) => (
  <IconTile size={size}>
    <svg viewBox="0 0 24 24" fill="none" className="std-anim-icon w-5 h-5" aria-hidden="true">
      <path
        d="M6.5 4.5C6.5 3.67 7.17 3 8 3H16C16.83 3 17.5 3.67 17.5 4.5V20L12 16.4L6.5 20V4.5Z"
        fill="#5B94F0"
        fillOpacity="0.15"
        stroke="#2C4A72"
        strokeWidth="1.65"
        strokeLinejoin="round"
        className="anim-bookmark-dip"
      />
      <path
        d="M12 7.2L12.75 9.25L14.8 10L12.75 10.75L12 12.8L11.25 10.75L9.2 10L11.25 9.25L12 7.2Z"
        fill="#3E7CE0"
        className="anim-star-twinkle"
      />
    </svg>
  </IconTile>
);

/** 智能助教: Standard Crisp Geometric Sparkles (Apple Intelligence / Linear Style) */
export const IconMentorCore: React.FC<{ size?: 'md' | 'sm' }> = ({ size = 'md' }) => (
  <IconTile size={size}>
    <svg viewBox="0 0 24 24" fill="none" className="std-anim-icon w-5 h-5" aria-hidden="true">
      <path
        d="M10.5 4L12.1 8.9L17 10.5L12.1 12.1L10.5 17L8.9 12.1L4 10.5L8.9 8.9L10.5 4Z"
        fill="#5B94F0"
        fillOpacity="0.18"
        stroke="#2C4A72"
        strokeWidth="1.6"
        strokeLinejoin="round"
        className="anim-star-twinkle"
      />
      <path
        d="M17.8 14L18.5 16L20.5 16.7L18.5 17.4L17.8 19.4L17.1 17.4L15.1 16.7L17.1 16L17.8 14Z"
        fill="#3E7CE0"
        className="anim-star-sub"
      />
      <circle cx="17.8" cy="6.2" r="1.15" fill="#6AA8F2" className="anim-star-sub" />
    </svg>
  </IconTile>
);

/** 电路速查: Standard Symmetrical Open Book with Subtle Page Lift */
export const IconFormulaWave: React.FC<{ size?: 'md' | 'sm' }> = ({ size = 'md' }) => (
  <IconTile size={size}>
    <svg viewBox="0 0 24 24" fill="none" className="std-anim-icon w-5 h-5" aria-hidden="true">
      <path
        d="M12 6.5C10.2 5.2 7.6 4.8 4.5 5.2V17.4C7.6 17 10.2 17.5 12 18.8V6.5Z"
        fill="#5B94F0"
        fillOpacity="0.14"
        stroke="#2C4A72"
        strokeWidth="1.6"
        strokeLinejoin="round"
        className="anim-page-left"
      />
      <path
        d="M12 6.5C13.8 5.2 16.4 4.8 19.5 5.2V17.4C16.4 17 13.8 17.5 12 18.8V6.5Z"
        fill="#5B94F0"
        fillOpacity="0.08"
        stroke="#2C4A72"
        strokeWidth="1.6"
        strokeLinejoin="round"
        className="anim-page-right"
      />
      <path d="M14.6 9.5H17.2" stroke="#3E7CE0" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M14.6 12.5H17.2" stroke="#7BA4D8" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  </IconTile>
);

/** 薄弱巩固: Standard Stacked Layers / Review Deck (Zero Repetitive Circles!) */
export const IconTargetFocus: React.FC<{ size?: 'md' | 'sm' }> = ({ size = 'md' }) => (
  <IconTile size={size}>
    <svg viewBox="0 0 24 24" fill="none" className="std-anim-icon w-5 h-5" aria-hidden="true">
      <path
        d="M12 4.5L20 8.8L12 13.1L4 8.8L12 4.5Z"
        fill="#5B94F0"
        fillOpacity="0.18"
        stroke="#2C4A72"
        strokeWidth="1.6"
        strokeLinejoin="round"
        className="anim-layer-up"
      />
      <path
        d="M4 12.8L12 17.1L20 12.8"
        stroke="#3E7CE0"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4 16.5L12 20.5L20 16.5"
        stroke="#88AED8"
        strokeWidth="1.55"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="anim-layer-down"
      />
    </svg>
  </IconTile>
);

/** 实验报告: Standard File + Internal Activity Line */
export const IconLabReport: React.FC<{ size?: 'md' | 'sm' }> = ({ size = 'md' }) => (
  <IconTile size={size}>
    <svg viewBox="0 0 24 24" fill="none" className="std-anim-icon w-5 h-5" aria-hidden="true">
      <path
        d="M6.5 4H14L18.5 8.5V19C18.5 19.83 17.83 20.5 17 20.5H6.5C5.67 20.5 5 19.83 5 19V5.5C5 4.67 5.67 4 6.5 4Z"
        fill="#5B94F0"
        fillOpacity="0.13"
        stroke="#2C4A72"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M13.5 4V8.5H18.5" stroke="#2C4A72" strokeWidth="1.55" strokeLinejoin="round" />
      <path
        d="M8.5 15.5C9.5 12 11.8 11.2 15.2 11.2"
        stroke="#3E7CE0"
        strokeWidth="1.75"
        strokeLinecap="round"
        className="anim-draw-check"
      />
    </svg>
  </IconTile>
);

/** 测绘简报: Standard Oscilloscope / Waveform Frame */
export const IconResonanceCoil: React.FC<{ size?: 'md' | 'sm' }> = ({ size = 'md' }) => (
  <IconTile size={size}>
    <svg viewBox="0 0 24 24" fill="none" className="std-anim-icon w-5 h-5" aria-hidden="true">
      <rect
        x="3.5"
        y="5"
        width="17"
        height="14"
        rx="2.8"
        fill="#5B94F0"
        fillOpacity="0.13"
        stroke="#2C4A72"
        strokeWidth="1.6"
      />
      <path
        d="M6.5 12.5H8.8L10.5 8.5L13.3 15.5L15.1 11.2L16.2 12.5H17.5"
        stroke="#3E7CE0"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="anim-draw-check"
      />
    </svg>
  </IconTile>
);
