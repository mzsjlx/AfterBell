import React from 'react';

interface AtmosphericBackdropProps {
  /** Blur amount in px (Melodify technique: 0~2px on hero top, 10~16px on scroll/workspace) */
  blurPx?: number;
  /** Soft veil opacity over the artwork to guarantee effortless text legibility */
  veilOpacity?: number;
}

export const AtmosphericBackdrop: React.FC<AtmosphericBackdropProps> = ({
  blurPx = 12,
  veilOpacity = 0.24,
}) => {
  const scale = blurPx > 0 ? 1.06 : 1.01;
  return (
    <div aria-hidden="true" className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none">
      {/* Pure CSS fallback gradient before image paints */}
      <div className="absolute inset-0" style={{ backgroundImage: 'var(--mesh-bg)' }} />

      {/* Bespoke 铃后 AFTERBELL Sunrise-over-Misty-Mountains Horizon Artwork */}
      <img
        src="./afterbell-horizon.jpg"
        alt=""
        className="w-full h-full object-cover object-center transition-[filter,transform] duration-500 ease-out will-change-transform"
        style={{
          filter: `blur(${blurPx}px) saturate(112%)`,
          transform: `scale(${scale})`,
        }}
      />

      {/* Theme-harmonized whisper veil so frosted cards & typography breathe calmly */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: `linear-gradient(180deg, rgba(247, 246, 253, ${veilOpacity}) 0%, rgba(250, 248, 254, ${Math.min(0.65, veilOpacity + 0.14)}) 100%)`,
        }}
      />
      <div
        className="absolute inset-0"
        style={{ backgroundColor: 'var(--wallpaper-tint)' }}
      />
    </div>
  );
};
