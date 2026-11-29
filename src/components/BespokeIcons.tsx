import React from 'react';

/**
 * Bespoke Multi-Layered Glass Emblem Icons crafted specifically for our
 * Glacier-Blue / Frosted-Pearl / Deep-Obsidian Circuit Principles aesthetic.
 * Every icon uses cohesive multi-plane translucent layers + GPU kinetic micro-motion on hover/tap.
 */

export const IconPulseQuiz: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={`bespoke-icon ${className}`} aria-hidden="true">
    <defs>
      <linearGradient id="pq-back" x1="4" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#6D94B8" stopOpacity="0.46" />
        <stop offset="100%" stopColor="#141928" stopOpacity="0.22" />
      </linearGradient>
      <linearGradient id="pq-front" x1="10" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.94" />
        <stop offset="100%" stopColor="#DDEAF6" stopOpacity="0.68" />
      </linearGradient>
    </defs>
    {/* Back tilted glass plane */}
    <rect
      x="7"
      y="9"
      width="29"
      height="29"
      rx="9"
      fill="url(#pq-back)"
      className="icon-layer-tilt"
    />
    {/* Front frosted lens */}
    <rect
      x="12"
      y="10"
      width="29"
      height="29"
      rx="9"
      fill="url(#pq-front)"
      stroke="#FFFFFF"
      strokeWidth="1.2"
      className="icon-layer-float"
    />
    {/* Circuit pulse waveform */}
    <path
      d="M17 25.5H21.2L23.8 18.8L27.4 30.2L30.2 23.2L32 25.5H36"
      stroke="#141928"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="icon-wave-stroke"
    />
    <circle cx="35.5" cy="15.5" r="2.2" fill="#3B6E9C" className="icon-dot-pulse" />
  </svg>
);

export const IconCircuitTask: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={`bespoke-icon ${className}`} aria-hidden="true">
    <defs>
      <linearGradient id="ct-back" x1="8" y1="6" x2="36" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#5C84AA" stopOpacity="0.52" />
        <stop offset="100%" stopColor="#263B59" stopOpacity="0.24" />
      </linearGradient>
      <linearGradient id="ct-front" x1="12" y1="10" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
        <stop offset="100%" stopColor="#DCE8F4" stopOpacity="0.72" />
      </linearGradient>
    </defs>
    {/* Stacked back sheet */}
    <rect x="9" y="7" width="24" height="30" rx="7" fill="url(#ct-back)" className="icon-layer-fan" />
    {/* Front frosted card */}
    <rect
      x="15"
      y="11"
      width="24"
      height="30"
      rx="7.5"
      fill="url(#ct-front)"
      stroke="#FFFFFF"
      strokeWidth="1.2"
      className="icon-layer-float"
    />
    {/* Precision checkmark + lines */}
    <path
      d="M21 23.2L24.2 26.4L31.5 19"
      stroke="#141928"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="icon-check-pop"
    />
    <path d="M21 32.5H32.5" stroke="#6E86A1" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="33" cy="14" r="2" fill="#141928" fillOpacity="0.18" />
  </svg>
);

export const IconOrbitalMastery: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={`bespoke-icon ${className}`} aria-hidden="true">
    <defs>
      <linearGradient id="om-ring" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#141928" />
        <stop offset="100%" stopColor="#5D89B2" />
      </linearGradient>
      <linearGradient id="om-disc" x1="12" y1="10" x2="36" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
        <stop offset="100%" stopColor="#D6E5F3" stopOpacity="0.62" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="18" fill="url(#om-disc)" stroke="#FFFFFF" strokeWidth="1.2" />
    <circle
      cx="24"
      cy="24"
      r="13.5"
      stroke="#9BB5CE"
      strokeOpacity="0.4"
      strokeWidth="3.2"
    />
    <path
      d="M24 10.5A13.5 13.5 0 1 1 11.4 28.8"
      stroke="url(#om-ring)"
      strokeWidth="3.2"
      strokeLinecap="round"
      className="icon-orbit-spin"
    />
    <circle cx="24" cy="24" r="5.5" fill="#141928" fillOpacity="0.1" stroke="#FFFFFF" strokeWidth="1" />
    <circle cx="24" cy="24" r="2.4" fill="#141928" className="icon-dot-pulse" />
  </svg>
);

export const IconBubbleCluster: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={`bespoke-icon ${className}`} aria-hidden="true">
    <defs>
      <linearGradient id="bc-back" x1="18" y1="7" x2="42" y2="31" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#5E87AE" stopOpacity="0.54" />
        <stop offset="100%" stopColor="#1E304A" stopOpacity="0.28" />
      </linearGradient>
      <linearGradient id="bc-front" x1="6" y1="16" x2="34" y2="41" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
        <stop offset="100%" stopColor="#DCE9F6" stopOpacity="0.72" />
      </linearGradient>
    </defs>
    {/* Back peer bubble */}
    <rect x="18" y="9" width="23" height="19" rx="8" fill="url(#bc-back)" className="icon-layer-tilt" />
    {/* Front frosted bubble */}
    <path
      d="M7 23C7 18.5817 10.5817 15 15 15H27C31.4183 15 35 18.5817 35 23V27C35 31.4183 31.4183 35 27 35H16.5L10.5 39.2C9.6 39.8 8.4 39.1 8.6 38L9.6 33.8C8 32 7 29.6 7 27V23Z"
      fill="url(#bc-front)"
      stroke="#FFFFFF"
      strokeWidth="1.2"
      className="icon-layer-float"
    />
    <circle cx="16.5" cy="25" r="1.7" fill="#141928" className="icon-dot-1" />
    <circle cx="21" cy="25" r="1.7" fill="#46688A" className="icon-dot-2" />
    <circle cx="25.5" cy="25" r="1.7" fill="#89A6C4" className="icon-dot-3" />
  </svg>
);

export const IconPrismSpark: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={`bespoke-icon ${className}`} aria-hidden="true">
    <defs>
      <linearGradient id="ps-halo" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
        <stop offset="100%" stopColor="#B8D1E8" stopOpacity="0.48" />
      </linearGradient>
      <linearGradient id="ps-star" x1="14" y1="12" x2="34" y2="36" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#141928" />
        <stop offset="100%" stopColor="#4F79A3" />
      </linearGradient>
    </defs>
    <rect x="8" y="8" width="32" height="32" rx="12" fill="url(#ps-halo)" stroke="#FFFFFF" strokeWidth="1.2" />
    <path
      d="M24 12.5L26.8 21.2L35.5 24L26.8 26.8L24 35.5L21.2 26.8L12.5 24L21.2 21.2L24 12.5Z"
      fill="url(#ps-star)"
      className="icon-prism-turn"
    />
    <circle cx="33.5" cy="14.5" r="1.8" fill="#5D88B2" className="icon-dot-pulse" />
  </svg>
);

export const IconMentorCore: React.FC<{ className?: string }> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 52 52" fill="none" className={`bespoke-icon ${className}`} aria-hidden="true">
    <defs>
      <linearGradient id="mc-outer" x1="6" y1="6" x2="46" y2="46" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
        <stop offset="100%" stopColor="#B6CEE6" stopOpacity="0.52" />
      </linearGradient>
      <linearGradient id="mc-ring" x1="12" y1="10" x2="40" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#4D78A3" stopOpacity="0.65" />
        <stop offset="100%" stopColor="#141928" stopOpacity="0.88" />
      </linearGradient>
    </defs>
    <circle cx="26" cy="26" r="20" fill="url(#mc-outer)" stroke="#FFFFFF" strokeWidth="1.3" />
    <ellipse
      cx="26"
      cy="26"
      rx="14"
      ry="8.5"
      transform="rotate(-30 26 26)"
      stroke="url(#mc-ring)"
      strokeWidth="1.8"
      className="icon-orbit-spin"
    />
    <ellipse
      cx="26"
      cy="26"
      rx="14"
      ry="8.5"
      transform="rotate(30 26 26)"
      stroke="#5C85AD"
      strokeOpacity="0.55"
      strokeWidth="1.5"
      className="icon-orbit-reverse"
    />
    <circle cx="26" cy="26" r="5" fill="#141928" className="icon-dot-pulse" />
    <circle cx="24.5" cy="24.5" r="1.4" fill="#FFFFFF" fillOpacity="0.85" />
  </svg>
);

export const IconFormulaWave: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={`bespoke-icon ${className}`} aria-hidden="true">
    <defs>
      <linearGradient id="fw-bg" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.94" />
        <stop offset="100%" stopColor="#D3E3F2" stopOpacity="0.62" />
      </linearGradient>
    </defs>
    <rect x="7" y="10" width="34" height="28" rx="9" fill="url(#fw-bg)" stroke="#FFFFFF" strokeWidth="1.2" />
    <line x1="12" y1="24" x2="36" y2="24" stroke="#A7BFD6" strokeWidth="1" strokeDasharray="2 2" />
    {/* Phase-shifted cosine ghost wave */}
    <path
      d="M12 20C15 15 19 33 24 28C29 23 33 16 36 22"
      stroke="#6C93B8"
      strokeOpacity="0.6"
      strokeWidth="1.8"
      strokeLinecap="round"
      className="icon-layer-tilt"
    />
    {/* Primary sine wave */}
    <path
      d="M12 24C15.5 14 19.5 14 24 24C28.5 34 32.5 34 36 24"
      stroke="#141928"
      strokeWidth="2.1"
      strokeLinecap="round"
      className="icon-wave-stroke"
    />
  </svg>
);

export const IconTargetFocus: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={`bespoke-icon ${className}`} aria-hidden="true">
    <defs>
      <linearGradient id="tf-bg" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.94" />
        <stop offset="100%" stopColor="#D5E4F3" stopOpacity="0.62" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="17" fill="url(#tf-bg)" stroke="#FFFFFF" strokeWidth="1.2" />
    <circle cx="24" cy="24" r="11" stroke="#6E94B8" strokeOpacity="0.58" strokeWidth="1.8" strokeDasharray="5 3" className="icon-orbit-spin" />
    <circle cx="24" cy="24" r="5.5" fill="#141928" fillOpacity="0.12" />
    <circle cx="24" cy="24" r="2.8" fill="#141928" className="icon-dot-pulse" />
  </svg>
);

export const IconLabReport: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 44 44" fill="none" className={`bespoke-icon ${className}`} aria-hidden="true">
    <rect x="6" y="7" width="24" height="29" rx="7" fill="#6D94B8" fillOpacity="0.32" className="icon-layer-tilt" />
    <rect x="13" y="9" width="24" height="29" rx="7" fill="#FFFFFF" fillOpacity="0.88" stroke="#FFFFFF" strokeWidth="1.1" className="icon-layer-float" />
    <path d="M18 27C20 19 25 16 32 16" stroke="#141928" strokeWidth="2" strokeLinecap="round" className="icon-wave-stroke" />
    <circle cx="23.5" cy="19.5" r="2" fill="#3E6E9B" className="icon-dot-pulse" />
  </svg>
);

export const IconResonanceCoil: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 44 44" fill="none" className={`bespoke-icon ${className}`} aria-hidden="true">
    <rect x="6" y="8" width="32" height="28" rx="9" fill="#FFFFFF" fillOpacity="0.82" stroke="#FFFFFF" strokeWidth="1.1" />
    <path
      d="M11 26C11 19 15 19 15 26C15 19 19 19 19 26C19 19 23 19 23 26C23 19 27 19 27 26H33"
      stroke="#141928"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="icon-wave-stroke"
    />
    <circle cx="32.5" cy="15.5" r="2.2" fill="#5D89B2" className="icon-dot-pulse" />
  </svg>
);
