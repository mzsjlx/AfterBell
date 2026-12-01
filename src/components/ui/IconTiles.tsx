import React, { useId } from 'react';
import {
  BellRing,
  BookOpen,
  CheckSquare,
  Cpu,
  FileText,
  Film,
  FlaskConical,
  LineChart,
  MessageCircleQuestion,
  Presentation,
  Radar,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import { ResourceFileType } from '../../types';
import { SunriseHorizonGraphic } from './AfterBellBrand';

export type SquircleTone = 'copper' | 'amber' | 'indigo' | 'vermilion' | 'plum' | 'slate' | 'mint' | 'blue' | 'lavender';

/* Translucent Soft-Neumorphic Acrylic Squircle Palette Harmonized to 铃后 AFTERBELL (#6C5CE7 / #8FA8FF / #FFD9A8) */
const TONE_MAP: Record<SquircleTone, { fg: string; bg: string; glow: string }> = {
  lavender: {
    fg: '#6C5CE7',
    bg: 'linear-gradient(148deg, #FFFFFF 0%, #F1EFFF 54%, #E7E5FE 100%)',
    glow: 'rgba(108, 92, 231, 0.22)',
  },
  blue: {
    fg: '#5678DC',
    bg: 'linear-gradient(148deg, #FFFFFF 0%, #EFF5FF 54%, #E3EEFF 100%)',
    glow: 'rgba(110, 146, 245, 0.24)',
  },
  amber: {
    fg: '#C47D3B',
    bg: 'linear-gradient(148deg, #FFFFFF 0%, #FFF7EC 54%, #FDECD6 100%)',
    glow: 'rgba(222, 158, 92, 0.24)',
  },
  mint: {
    fg: '#438D78',
    bg: 'linear-gradient(148deg, #FFFFFF 0%, #EDF8F4 54%, #DFF2EC 100%)',
    glow: 'rgba(67, 141, 120, 0.20)',
  },
  indigo: {
    fg: '#5C6AE0',
    bg: 'linear-gradient(148deg, #FFFFFF 0%, #F0F2FF 54%, #E4E8FF 100%)',
    glow: 'rgba(92, 106, 224, 0.22)',
  },
  copper: {
    fg: '#6C5CE7',
    bg: 'linear-gradient(148deg, #FFFFFF 0%, #F2F0FF 54%, #FCEFE0 100%)',
    glow: 'rgba(108, 92, 231, 0.20)',
  },
  plum: {
    fg: '#7E64D8',
    bg: 'linear-gradient(148deg, #FFFFFF 0%, #F4F0FF 54%, #EAE3FE 100%)',
    glow: 'rgba(126, 100, 216, 0.22)',
  },
  vermilion: {
    fg: '#C86474',
    bg: 'linear-gradient(148deg, #FFFFFF 0%, #FDF1F3 54%, #F9E3E7 100%)',
    glow: 'rgba(200, 100, 116, 0.20)',
  },
  slate: {
    fg: '#5A6282',
    bg: 'linear-gradient(148deg, #FFFFFF 0%, #F2F3F9 54%, #E8EAF4 100%)',
    glow: 'rgba(90, 98, 130, 0.16)',
  },
};

/* Tactile Satin-Glass Soft-Neumorphic Squircle UI Icon */
export const SquircleIcon: React.FC<{
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  tone: SquircleTone;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  badge?: string;
}> = ({ icon: Icon, tone, size = 'md', badge }) => {
  const palette = TONE_MAP[tone] || TONE_MAP.lavender;
  const dims =
    size === 'xl'
      ? { box: 'w-[60px] h-[60px] rounded-[20px]', icon: 25 }
      : size === 'lg'
      ? { box: 'w-[54px] h-[54px] rounded-[18px]', icon: 22 }
      : size === 'sm'
      ? { box: 'w-9 h-9 rounded-[12px]', icon: 16 }
      : { box: 'w-[48px] h-[48px] rounded-[16px]', icon: 20 };

  return (
    <div
      style={{
        background: palette.bg,
        color: palette.fg,
        boxShadow: `0 12px 24px -12px ${palette.glow}, 0 2px 6px -2px rgba(58, 56, 114, 0.06), inset 0 1.5px 1px rgba(255, 255, 255, 0.96)`,
      }}
      className={`relative ${dims.box} border border-white/90 flex items-center justify-center shrink-0 transition-all duration-200`}
    >
      <Icon size={dims.icon} strokeWidth={1.65} />
      {badge && (
        <span
          style={{
            backgroundColor: palette.fg,
            boxShadow: `0 4px 10px -3px ${palette.glow}`,
          }}
          className="absolute -bottom-1 -right-1 px-1.5 h-[17px] rounded-[7px] text-[9.5px] font-mono-num font-medium text-white flex items-center justify-center ring-2 ring-white/95"
        >
          {badge}
        </span>
      )}
    </div>
  );
};

/* Refined 4-Point Hollow Star Icon for AI Agent */
export const Image3SparkleIcon: React.FC<{ size?: number; strokeWidth?: number; className?: string }> = ({
  size = 22,
  strokeWidth = 1.65,
  className = '',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 3.2C12.7 8.1 15.9 11.3 20.8 12C15.9 12.7 12.7 15.9 12 20.8C11.3 15.9 8.1 12.7 3.2 12C8.1 11.3 11.3 8.1 12 3.2Z"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
  </svg>
);

/* Hero Graphic — Unified with 铃后 AFTERBELL Sunrise Curved Translucent Sheets KV */
export const CircuitHeroGraphic: React.FC<{ className?: string }> = ({ className = 'w-[144px] h-[106px]' }) => (
  <SunriseHorizonGraphic className={className} />
);

/* Layered Translucent Acrylic Checklist Graphic (Echoes Curved Thin-Sheet Brand Materiality!) */
export const ChecklistBentoGraphic: React.FC<{ className?: string }> = ({ className = 'w-[84px] h-[84px]' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`chk-back-${uid}`} x1="18" y1="12" x2="78" y2="82" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6C5CE7" stopOpacity="0.28" />
          <stop offset="56%" stopColor="#8FA8FF" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#FFD9A8" stopOpacity="0.56" />
        </linearGradient>
        <linearGradient id={`chk-stroke-${uid}`} x1="24" y1="26" x2="66" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6C5CE7" />
          <stop offset="65%" stopColor="#8399F8" />
          <stop offset="100%" stopColor="#E6A96E" />
        </linearGradient>
      </defs>

      {/* Rear translucent gradient thin-sheet */}
      <rect
        x="24"
        y="15"
        width="52"
        height="64"
        rx="15"
        transform="rotate(10 50 47)"
        fill={`url(#chk-back-${uid})`}
        stroke="rgba(255,255,255,0.75)"
        strokeWidth="1.2"
      />
      {/* Front satin frosted acrylic sheet */}
      <g transform="rotate(4 44 45)">
        <rect
          x="18"
          y="12"
          width="52"
          height="64"
          rx="15"
          fill="rgba(255,255,255,0.88)"
          stroke="rgba(255,255,255,0.96)"
          strokeWidth="1.4"
        />
        <path d="M28 29 L31.2 32.2 L36.8 25.8" stroke={`url(#chk-stroke-${uid})`} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M42 29 H60" stroke="#6C5CE7" strokeOpacity="0.34" strokeWidth="2.4" strokeLinecap="round" />

        <path d="M28 45 L31.2 48.2 L36.8 41.8" stroke={`url(#chk-stroke-${uid})`} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M42 45 H59" stroke="#8FA8FF" strokeOpacity="0.52" strokeWidth="2.4" strokeLinecap="round" />

        <path d="M28 61 L31.2 64.2 L36.8 57.8" stroke={`url(#chk-stroke-${uid})`} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M42 61 H54" stroke="#E5AA70" strokeOpacity="0.62" strokeWidth="2.4" strokeLinecap="round" />
      </g>
    </svg>
  );
};

export function getResourceSquircleProps(type: ResourceFileType): {
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  tone: SquircleTone;
  badge: string;
} {
  switch (type) {
    case 'PPT':
      return { icon: Presentation, tone: 'amber', badge: 'PPT' };
    case '实践案例':
      return { icon: FlaskConical, tone: 'mint', badge: '案例' };
    case '演示视频':
      return { icon: Film, tone: 'lavender', badge: '视频' };
    default:
      return { icon: FileText, tone: 'blue', badge: 'PDF' };
  }
}

export const AGENT_SKILL_ICONS = {
  quiz: Sparkles,
  grading: CheckSquare,
  analytics: LineChart,
  patrol: Radar,
  resources: BookOpen,
  qa: MessageCircleQuestion,
  classes: Users,
  nudge: BellRing,
  chip: Cpu,
  zap: Zap,
};
