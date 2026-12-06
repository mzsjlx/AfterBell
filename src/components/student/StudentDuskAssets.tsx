import React from 'react';

export const STUDENT_ASSET_BASE = `${import.meta.env.BASE_URL}student-assets`;

/**
 * Top-left soft-3D lavender & sunrise dusk horizon emblem
 */
export const AfterBellDuskEmblem: React.FC<{ size?: number }> = ({ size = 34 }) => (
  <img
    src={`${STUDENT_ASSET_BASE}/brand-dusk-emblem.png`}
    alt="铃后"
    width={size}
    height={size}
    className="shrink-0 object-contain select-none drop-shadow-[0_3px_8px_rgba(62,48,116,0.28)]"
    draggable={false}
  />
);

/**
 * 6 Translucent Frosted-Glass 3D Quick-Entry Icons (Home)
 */
export const QuickIconAsset: React.FC<{
  kind: 'ai' | 'materials' | 'quiz' | 'lab' | 'mistakes' | 'more';
  size?: number;
}> = ({ kind, size = 38 }) => (
  <img
    src={`${STUDENT_ASSET_BASE}/icon-${kind}.png`}
    alt=""
    aria-hidden="true"
    width={size}
    height={size}
    className="shrink-0 object-contain select-none transition-transform duration-200 group-hover:-translate-y-0.5 group-active:scale-95"
    draggable={false}
  />
);

/**
 * 8 Translucent Pastel 3D Study Space Icons (Profile -> 学习空间)
 */
export const ProfileSpaceIcon: React.FC<{
  kind: 'courses' | 'homework' | 'mistakes' | 'report' | 'materials' | 'lab' | 'notes' | 'qa';
  size?: number;
}> = ({ kind, size = 44 }) => (
  <img
    src={`${STUDENT_ASSET_BASE}/picon-${kind}.png`}
    alt=""
    aria-hidden="true"
    width={size}
    height={size}
    className="shrink-0 object-contain select-none transition-transform duration-200 group-hover:-translate-y-0.5 group-active:scale-95"
    draggable={false}
  />
);

/**
 * Luminous Lavender-to-Indigo Gradient Ring for「学习清单」Card
 */
export const ChecklistProgressRing: React.FC<{ done: number; total: number; size?: number }> = ({
  done,
  total,
  size = 44,
}) => {
  const ratio = total > 0 ? Math.min(1, Math.max(0.06, done / total)) : 0.5;
  const r = 16.2;
  const c = 2 * Math.PI * r;
  const dash = c * ratio;
  const gap = c - dash;

  return (
    <svg width={size} height={size} viewBox="0 0 44 44" className="shrink-0 -rotate-90" aria-hidden="true">
      <defs>
        <linearGradient id="dusk-checklist-grad" x1="4" y1="4" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6D58B8" />
          <stop offset="56%" stopColor="#8E7BD8" />
          <stop offset="100%" stopColor="#CBBFED" />
        </linearGradient>
      </defs>
      <circle cx="22" cy="22" r={r} fill="none" stroke="rgba(213, 203, 232, 0.52)" strokeWidth="4.6" />
      <circle
        cx="22"
        cy="22"
        r={r}
        fill="none"
        stroke="url(#dusk-checklist-grad)"
        strokeWidth="4.8"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${gap}`}
      />
    </svg>
  );
};

/**
 * Center Raised Frosted Lavender-Glow AI Sparkle Orb (Exact Messages & Profile Bottom Center!)
 */
export const CenterAIOrbIcon: React.FC = () => (
  <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="dock-ai-star" x1="5" y1="3" x2="23" y2="25" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ACA0F8" />
        <stop offset="52%" stopColor="#8F7FF0" />
        <stop offset="100%" stopColor="#7C6BE5" />
      </linearGradient>
    </defs>
    <path
      d="M14 2.2C15.15 8.85 19.15 12.85 25.8 14C19.15 15.15 15.15 19.15 14 25.8C12.85 19.15 8.85 15.15 2.2 14C8.85 12.85 12.85 8.85 14 2.2Z"
      fill="url(#dock-ai-star)"
    />
  </svg>
);

/**
 * Unified 4+1 Floating Bottom Dock Icons (首页 / 消息 / [AI Orb] / 研学 / 我的)
 * Matches exact reference silhouettes (rounded 3-dot chat bubble, solid #715CE2 active fill).
 */
export const StudentDockIcon: React.FC<{
  kind: 'home' | 'messages' | 'research' | 'profile';
  active: boolean;
}> = ({ kind, active }) => {
  const activeFill = '#715CE2';
  const inactiveStroke = '#555264';

  if (kind === 'home') {
    if (active) {
      return (
        <svg viewBox="0 0 24 24" className="w-[22.5px] h-[22.5px]" fill="none" aria-hidden="true">
          <path
            d="M4.2 10.7L10.7 5.2C11.45 4.58 12.55 4.58 13.3 5.2L19.8 10.7C20.25 11.08 20.5 11.63 20.5 12.22V18.3C20.5 19.4 19.6 20.3 18.5 20.3H14.6V15.7C14.6 14.6 13.7 13.7 12.6 13.7H11.4C10.3 13.7 9.4 14.6 9.4 15.7V20.3H5.5C4.4 20.3 3.5 19.4 3.5 18.3V12.22C3.5 11.63 3.75 11.08 4.2 10.7Z"
            fill={activeFill}
          />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" className="w-[22.5px] h-[22.5px]" fill="none" aria-hidden="true">
        <path
          d="M4.5 10.8L10.9 5.5C11.55 4.96 12.45 4.96 13.1 5.5L19.5 10.8C19.85 11.1 20 11.55 20 12V18.3C20 19.15 19.3 19.8 18.45 19.8H5.55C4.7 19.8 4 19.15 4 18.3V12C4 11.55 4.15 11.1 4.5 10.8Z"
          stroke={inactiveStroke}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M9.6 19.8V15C9.6 14.3 10.15 13.75 10.85 13.75H13.15C13.85 13.75 14.4 14.3 14.4 15V19.8"
          stroke={inactiveStroke}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (kind === 'messages') {
    if (active) {
      return (
        <svg viewBox="0 0 24 24" className="w-[22.5px] h-[22.5px]" fill="none" aria-hidden="true">
          <path
            d="M4 7.8C4 5.9 5.55 4.4 7.5 4.4H16.5C18.45 4.4 20 5.9 20 7.8V13.8C20 15.7 18.45 17.2 16.5 17.2H10.2L6.6 19.8C6.05 20.2 5.3 19.8 5.3 19.1V16.8C4.5 16 4 14.95 4 13.8V7.8Z"
            fill={activeFill}
          />
          <circle cx="8.6" cy="10.8" r="1.15" fill="#FFFFFF" />
          <circle cx="12" cy="10.8" r="1.15" fill="#FFFFFF" />
          <circle cx="15.4" cy="10.8" r="1.15" fill="#FFFFFF" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" className="w-[22.5px] h-[22.5px]" fill="none" aria-hidden="true">
        <path
          d="M4.5 8C4.5 6.2 5.95 4.8 7.75 4.8H16.25C18.05 4.8 19.5 6.2 19.5 8V13.6C19.5 15.4 18.05 16.8 16.25 16.8H10.2L6.6 19.3C6.1 19.65 5.4 19.3 5.4 18.65V16.45C4.85 15.7 4.5 14.7 4.5 13.6V8Z"
          stroke={inactiveStroke}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="8.7" cy="10.8" r="0.95" fill={inactiveStroke} />
        <circle cx="12" cy="10.8" r="0.95" fill={inactiveStroke} />
        <circle cx="15.3" cy="10.8" r="0.95" fill={inactiveStroke} />
      </svg>
    );
  }

  if (kind === 'research') {
    if (active) {
      return (
        <svg viewBox="0 0 24 24" className="w-[22.5px] h-[22.5px]" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8.6" fill={activeFill} />
          <path d="M15.4 8.6L13.7 13.7L8.6 15.4L10.3 10.3L15.4 8.6Z" fill="#FFFFFF" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" className="w-[22.5px] h-[22.5px]" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="8.2" stroke={inactiveStroke} strokeWidth="1.5" />
        <path
          d="M15.1 8.9L13.6 13.6L8.9 15.1L10.4 10.4L15.1 8.9Z"
          stroke={inactiveStroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // 'profile'
  if (active) {
    return (
      <svg viewBox="0 0 24 24" className="w-[22.5px] h-[22.5px]" fill="none" aria-hidden="true">
        <circle cx="12" cy="8.1" r="3.9" fill={activeFill} />
        <path
          d="M4.8 19.3C5.5 15.7 8.4 13.8 12 13.8C15.6 13.8 18.5 15.7 19.2 19.3C19.32 19.85 18.85 20.35 18.25 20.35H5.75C5.15 20.35 4.68 19.85 4.8 19.3Z"
          fill={activeFill}
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-[22.5px] h-[22.5px]" fill="none" aria-hidden="true">
      <circle cx="12" cy="8.2" r="3.5" stroke={inactiveStroke} strokeWidth="1.5" />
      <path
        d="M5.2 19.3C5.9 16 8.6 14.2 12 14.2C15.4 14.2 18.1 16 18.8 19.3"
        stroke={inactiveStroke}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
};
