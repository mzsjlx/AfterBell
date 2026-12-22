import React from 'react';

interface IconProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
}

const base = (size: number, strokeWidth: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  className: ['bell-outline', className].filter(Boolean).join(' '),
});

/** Ultra-soft organic icons crafted to match Muse & MobileDock */

export const SoftBackIcon: React.FC<IconProps> = ({ size = 20, strokeWidth = 2.1, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M14.8 5.6 8.6 11.4a.85.85 0 0 0 0 1.2l6.2 5.8" />
  </svg>
);

export const SoftChevronIcon: React.FC<IconProps> = ({ size = 18, strokeWidth = 2, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="m9.4 6.2 5.4 5.2a.85.85 0 0 1 0 1.2l-5.4 5.2" />
  </svg>
);

export const SoftSearchIcon: React.FC<IconProps> = ({ size = 17, strokeWidth = 2, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <circle cx="10.8" cy="10.8" r="6.6" />
    <path d="m16 16 3.7 3.7" />
  </svg>
);

export const SoftCalendarIcon: React.FC<IconProps> = ({ size = 18, strokeWidth = 1.9, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <rect x="3.5" y="5.2" width="17" height="15.3" rx="4.5" />
    <path d="M8.2 3.3v3.2M15.8 3.3v3.2M4.5 10.2h15" />
  </svg>
);

export const SoftBellIcon: React.FC<IconProps> = ({ size = 18, strokeWidth = 1.9, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M6.4 10.2a5.6 5.6 0 1 1 11.2 0c0 3.1.9 4.7 1.7 5.6.5.6.1 1.5-.7 1.5H5.4c-.8 0-1.2-.9-.7-1.5.8-.9 1.7-2.5 1.7-5.6Z" />
    <path d="M9.8 20.1c.6.8 1.4 1.2 2.2 1.2s1.6-.4 2.2-1.2" />
  </svg>
);

export const SoftBookIcon: React.FC<IconProps> = ({ size = 22, strokeWidth = 1.9, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M4.2 6.5c0-1.4 1.1-2.5 2.5-2.5h3.2c1.2 0 2.1.9 2.1 2.1v13.8c-.7-.8-1.7-1.2-3-1.2H6.5c-1.3 0-2.3-1-2.3-2.3V6.5Z" />
    <path d="M19.8 6.5c0-1.4-1.1-2.5-2.5-2.5h-3.2c-1.2 0-2.1.9-2.1 2.1v13.8c.7-.8 1.7-1.2 3-1.2h2.5c1.3 0 2.3-1 2.3-2.3V6.5Z" />
  </svg>
);

export const SoftFolderIcon: React.FC<IconProps> = ({ size = 22, strokeWidth = 1.9, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M3.5 7.4c0-1.8 1.4-3.2 3.2-3.2h2.8c1 0 1.9.5 2.4 1.3l.7 1c.4.6 1.1 1 1.8 1h3c1.7 0 3.1 1.4 3.1 3.1v6.2c0 1.8-1.4 3.2-3.2 3.2H6.7c-1.8 0-3.2-1.4-3.2-3.2V7.4Z" />
  </svg>
);

export const SoftFolderPlusIcon: React.FC<IconProps> = ({ size = 19, strokeWidth = 1.85, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M3.5 7.4c0-1.7 1.3-3 3-3h2.8c.9 0 1.7.4 2.2 1.2l.6.9c.4.5 1 .8 1.7.8h3.7c1.6 0 3 1.3 3 3v6.5c0 1.7-1.3 3-3 3h-11c-1.7 0-3-1.3-3-3V7.4Z" />
    <path d="M12 11.4v4.6M9.7 13.7h4.6" />
  </svg>
);

export const SoftTaskIcon: React.FC<IconProps> = ({ size = 22, strokeWidth = 1.9, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <rect x="4.2" y="3.8" width="15.6" height="16.4" rx="4.6" />
    <path d="M8.6 9.6h6.8M8.6 14h4.5" />
  </svg>
);

export const SoftQuizPenIcon: React.FC<IconProps> = ({ size = 19, strokeWidth = 1.85, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M14.7 4.8a2.3 2.3 0 0 1 3.3 3.3l-8.5 8.5-4.1 1.1 1.1-4.1 8.2-8.8Z" />
    <path d="M13 6.6l3.4 3.4" />
  </svg>
);

export const SoftChatIcon: React.FC<IconProps> = ({ size = 19, strokeWidth = 1.85, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M12 4.3c5.1 0 8.8 3 8.8 7.4 0 4.6-4.1 7.6-9.5 7.2-1.8-.1-3.3 1.1-5.6 1-.8 0-1-.6-.6-1.2.9-1.4.5-2.1-.2-3.2a7.2 7.2 0 0 1-1-3.8c0-4.4 3.5-7.4 8.1-7.4Z" />
  </svg>
);

export const SoftInfoIcon: React.FC<IconProps> = ({ size = 19, strokeWidth = 1.85, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <circle cx="12" cy="12" r="8.8" />
    <path d="M12 11.2v4.3M12 8.2h.01" />
  </svg>
);

export const SoftSendIcon: React.FC<IconProps> = ({ size = 18, strokeWidth = 1.9, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M20.2 4.6 10.6 14.2" />
    <path d="M20.2 4.6 14.3 20c-.3.8-1.4.8-1.7 0l-2.3-5.8-5.8-2.3c-.8-.3-.8-1.4 0-1.7L20.2 4.6Z" />
  </svg>
);

export const SoftListIcon: React.FC<IconProps> = ({ size = 19, strokeWidth = 1.9, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M4.8 7.5h14.4M4.8 12h10.5M4.8 16.5h14.4" />
  </svg>
);

export const SoftGridIcon: React.FC<IconProps> = ({ size = 18, strokeWidth = 1.85, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="2.2" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="2.2" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="2.2" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2.2" />
  </svg>
);

export const SoftPlusIcon: React.FC<IconProps> = ({ size = 18, strokeWidth = 2.1, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M12 5.2v13.6M5.2 12h13.6" />
  </svg>
);

export const SoftCloseIcon: React.FC<IconProps> = ({ size = 18, strokeWidth = 2.1, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M6.4 6.4 17.6 17.6M17.6 6.4 6.4 17.6" />
  </svg>
);

export const SoftCheckIcon: React.FC<IconProps> = ({ size = 16, strokeWidth = 2.4, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="m5.5 12.4 4.2 4.1 8.8-9" />
  </svg>
);

export const SoftArrowUpRightIcon: React.FC<IconProps> = ({ size = 15, strokeWidth = 2.1, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M7.5 16.5 16.5 7.5M9 7.5h7.5V15" />
  </svg>
);

export const SoftSlidersIcon: React.FC<IconProps> = ({ size = 18, strokeWidth = 1.9, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M5 8.5h14M5 15.5h14" />
    <circle cx="9.2" cy="8.5" r="2.2" fill="currentColor" stroke="none" />
    <circle cx="14.8" cy="15.5" r="2.2" fill="currentColor" stroke="none" />
  </svg>
);

export const SoftSortArrowIcon: React.FC<IconProps & { desc?: boolean }> = ({
  size = 14,
  strokeWidth = 2,
  desc = true,
  className,
}) => (
  <svg {...base(size, strokeWidth, className)}>
    {desc ? (
      <path d="M12 5.5v13M7.5 14.2 12 18.7l4.5-4.5" />
    ) : (
      <path d="M12 18.5v-13M7.5 9.8 12 5.3l4.5 4.5" />
    )}
  </svg>
);

export const SoftCameraIcon: React.FC<IconProps> = ({ size = 19, strokeWidth = 1.85, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M4 9.2c0-1.5 1.2-2.7 2.7-2.7h1.2c.7 0 1.3-.4 1.6-1l.5-.9c.4-.6 1-1 1.7-1h.6c.7 0 1.3.4 1.7 1l.5.9c.3.6.9 1 1.6 1h1.2c1.5 0 2.7 1.2 2.7 2.7v7.5c0 1.6-1.3 2.8-2.8 2.8H6.8C5.3 19.5 4 18.3 4 16.7V9.2Z" />
    <circle cx="12" cy="12.8" r="3.1" />
  </svg>
);

export const SoftPlayIcon: React.FC<IconProps> = ({ size = 18, strokeWidth = 2, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M7.5 5.8c0-1.1 1.2-1.8 2.1-1.2l9.2 6.2c.8.5.8 1.9 0 2.4l-9.2 6.2c-.9.6-2.1-.1-2.1-1.2V5.8Z" fill="currentColor" stroke="none" />
  </svg>
);

export const SoftChartIcon: React.FC<IconProps> = ({ size = 20, strokeWidth = 1.9, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M5.5 19.2v-5.2M12 19.2V7.2M18.5 19.2v-8.8" />
  </svg>
);

export const SoftUsersIcon: React.FC<IconProps> = ({ size = 20, strokeWidth = 1.85, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <circle cx="9.2" cy="8.5" r="3.5" />
    <path d="M3.5 19c0-2.9 2.4-4.5 5.7-4.5s5.7 1.6 5.7 4.5" />
    <path d="M16.2 6.8a2.8 2.8 0 0 1 0 5.4M17.8 14.8c1.8.5 3 1.7 3 3.7" />
  </svg>
);

export const SoftLayersIcon: React.FC<IconProps> = ({ size = 19, strokeWidth = 1.85, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M12 4.5 3.8 8.8 12 13.1l8.2-4.3L12 4.5Z" />
    <path d="m4.2 12.8 7.8 4.1 7.8-4.1" />
    <path d="m4.2 16.5 7.8 4.1 7.8-4.1" />
  </svg>
);

export const SoftSheetCirclesIcon: React.FC<IconProps> = ({ size = 19, strokeWidth = 1.85, className }) => (
  <svg {...base(size, strokeWidth, className)}>
    <circle cx="7" cy="7.5" r="2.1" />
    <circle cx="17" cy="7.5" r="2.1" />
    <circle cx="7" cy="16.5" r="2.1" />
    <circle cx="17" cy="16.5" r="2.1" />
    <circle cx="12" cy="12" r="2.1" />
  </svg>
);
