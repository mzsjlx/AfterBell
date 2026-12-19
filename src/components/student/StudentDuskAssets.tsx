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
}> = ({ kind, size = 38 }) => kind === 'ai' ? (
  <span style={{ width: size, height: size }} aria-hidden="true"><span className="bunny-mini" /></span>
) : (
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
