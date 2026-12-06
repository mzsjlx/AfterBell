import React from 'react';

export const TEACHER_ASSET_BASE = `${import.meta.env.BASE_URL}teacher-assets`;

/**
 * Exact Translucent 2.5D Classroom Tool Icons (签到 / 选人 / 抢答 / 投票)
 */
export const TeacherToolIcon: React.FC<{
  kind: 'checkin' | 'picker' | 'buzzer' | 'poll';
  size?: number;
}> = ({ kind, size = 78 }) => (
  <img
    src={`${TEACHER_ASSET_BASE}/tool-${kind}.png`}
    alt=""
    aria-hidden="true"
    style={{ width: size, height: Math.round(size * 0.92) }}
    className="shrink-0 object-contain select-none transition-transform duration-200 group-hover:-translate-y-1 group-active:scale-95"
    draggable={false}
  />
);

/**
 * Crisp Sidebar Brand Symbol extracted cleanly from the Teacher Editorial Identity
 */
export const TeacherBrandSymbol: React.FC<{ className?: string }> = ({ className = 'w-[42px] h-[36px]' }) => (
  <img
    src={`${TEACHER_ASSET_BASE}/teacher-brand-logo.png`}
    alt="铃后"
    className={`shrink-0 object-contain select-none ${className}`}
    draggable={false}
  />
);

/**
 * Hollow 4-Pointed Sparkle Star Icon for「AI 助教」&「AI 学情诊断」
 */
export const SparkleStarIcon: React.FC<{ size?: number; strokeWidth?: number; className?: string }> = ({
  size = 19,
  strokeWidth = 1.55,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M12 2.4C12.95 8.1 15.9 11.05 21.6 12C15.9 12.95 12.95 15.9 12 21.6C11.05 15.9 8.1 12.95 2.4 12C8.1 11.05 11.05 8.1 12 2.4Z"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * 3-Layer Stacked Sheets Icon for「教研广场」Sidebar Item
 */
export const PlazaLayersIcon: React.FC<{ size?: number; strokeWidth?: number }> = ({
  size = 19,
  strokeWidth = 1.55,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
    <path
      d="M12 3.5L20 7.8L12 12.1L4 7.8L12 3.5Z"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
    <path
      d="M4.5 12.2L12 16.2L19.5 12.2"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M4.5 16.3L12 20.3L19.5 16.3"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Authentic Thevenin Lab Guide Schematic for「戴维南实验指导.pdf」Card Cover (Us, R1, R2, R3, terminals a & b)
 */
export const TheveninLabGuideSchematic: React.FC<{ className?: string }> = ({ className = 'w-full h-[120px]' }) => (
  <svg
    viewBox="0 0 220 118"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={`select-none ${className}`}
  >
    {/* Top rail from Us to R1 */}
    <path d="M40 44V26H68" stroke="#36394A" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
    {/* R1 zigzag */}
    <path
      d="M68 26L71.5 20.5L76.5 31.5L81.5 20.5L86.5 31.5L91.5 20.5L95 26"
      stroke="#36394A"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Wire from R1 to node and R3 */}
    <path d="M95 26H132" stroke="#36394A" strokeWidth="1.25" strokeLinecap="round" />
    <circle cx="114" cy="26" r="2" fill="#36394A" />
    {/* R3 zigzag */}
    <path
      d="M132 26L135.5 20.5L140.5 31.5L145.5 20.5L150.5 31.5L155.5 20.5L159 26"
      stroke="#36394A"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M159 26H182" stroke="#36394A" strokeWidth="1.25" strokeLinecap="round" />

    {/* Shunt R2 branch */}
    <path d="M114 26V48" stroke="#36394A" strokeWidth="1.25" strokeLinecap="round" />
    <path
      d="M114 48L119.5 51.5L108.5 56.5L119.5 61.5L108.5 66.5L119.5 71.5L114 75"
      stroke="#36394A"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M114 75V96" stroke="#36394A" strokeWidth="1.25" strokeLinecap="round" />
    <circle cx="114" cy="96" r="2" fill="#36394A" />

    {/* Bottom return rail */}
    <path d="M40 74V96H182" stroke="#36394A" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />

    {/* DC Source Us */}
    <circle cx="40" cy="59" r="14.5" fill="rgba(255,255,255,0.65)" stroke="#36394A" strokeWidth="1.3" />
    <path d="M37 53H43M40 50V56" stroke="#36394A" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M37.5 65.5H42.5" stroke="#36394A" strokeWidth="1.2" strokeLinecap="round" />

    {/* Output terminals a and b */}
    <circle cx="185" cy="26" r="2.8" fill="#FAF6F2" stroke="#36394A" strokeWidth="1.25" />
    <circle cx="185" cy="96" r="2.8" fill="#FAF6F2" stroke="#36394A" strokeWidth="1.25" />

    {/* Classical Serif Labels */}
    <text x="81" y="15" fill="#2A2D40" fontSize="12" fontFamily="Georgia, serif" fontStyle="italic" textAnchor="middle">
      R<tspan dy="2.5" fontSize="8.5" fontStyle="normal">1</tspan>
    </text>
    <text x="145" y="15" fill="#2A2D40" fontSize="12" fontFamily="Georgia, serif" fontStyle="italic" textAnchor="middle">
      R<tspan dy="2.5" fontSize="8.5" fontStyle="normal">3</tspan>
    </text>
    <text x="128" y="66" fill="#2A2D40" fontSize="12" fontFamily="Georgia, serif" fontStyle="italic">
      R<tspan dy="2.5" fontSize="8.5" fontStyle="normal">2</tspan>
    </text>
    <text x="12" y="64" fill="#2A2D40" fontSize="12" fontFamily="Georgia, serif" fontStyle="italic">
      U<tspan dy="2.5" fontSize="8.5" fontStyle="italic">s</tspan>
    </text>
    <text x="195" y="30" fill="#2A2D40" fontSize="13" fontFamily="Georgia, serif" fontStyle="italic">
      a
    </text>
    <text x="195" y="100" fill="#2A2D40" fontSize="13" fontFamily="Georgia, serif" fontStyle="italic">
      b
    </text>
  </svg>
);

/**
 * Rounded 3-Dot Chat Bubble Icon for「问铃后」Sidebar Item (matches reference silhouette)
 */
export const AskAfterBellNavIcon: React.FC<{ size?: number; strokeWidth?: number }> = ({
  size = 18,
  strokeWidth = 1.6,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
    <path
      d="M4.2 8.2C4.2 6.2 5.8 4.6 7.8 4.6H16.2C18.2 4.6 19.8 6.2 19.8 8.2V13.6C19.8 15.6 18.2 17.2 16.2 17.2H10.4L6.7 19.8C6.15 20.2 5.4 19.8 5.4 19.12V16.85C4.65 16.05 4.2 14.9 4.2 13.6V8.2Z"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
    <circle cx="8.8" cy="10.9" r="0.95" fill="currentColor" />
    <circle cx="12" cy="10.9" r="0.95" fill="currentColor" />
    <circle cx="15.2" cy="10.9" r="0.95" fill="currentColor" />
  </svg>
);

/**
 * Authentic Electrical Engineering Thevenin Equivalent Circuit Diagram
 * (DC source Vs, series resistor R1, shunt resistor R2, open output terminals)
 */
export const TheveninCircuitSchematic: React.FC<{ className?: string }> = ({ className = 'w-[224px] h-[116px]' }) => (
  <svg
    viewBox="0 0 240 126"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={`select-none pointer-events-none ${className}`}
  >
    {/* Top wire from source to R1 */}
    <path d="M52 50V30H88" stroke="#7A82C2" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
    {/* Series resistor R1 (zigzag IEEE style) */}
    <path
      d="M88 30L92.5 23.5L99.5 36.5L106.5 23.5L113.5 36.5L120.5 23.5L125 30"
      stroke="#7A82C2"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Top wire from R1 to node & right output terminal */}
    <path d="M125 30H186" stroke="#7A82C2" strokeWidth="1.45" strokeLinecap="round" />
    {/* Junction dot at top of R2 */}
    <circle cx="152" cy="30" r="2.2" fill="#7A82C2" />

    {/* Shunt resistor R2 branch */}
    <path d="M152 30V45" stroke="#7A82C2" strokeWidth="1.45" strokeLinecap="round" />
    <path
      d="M152 45L158.5 49.5L145.5 56.5L158.5 63.5L145.5 70.5L158.5 77.5L152 82"
      stroke="#7A82C2"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M152 82V104" stroke="#7A82C2" strokeWidth="1.45" strokeLinecap="round" />
    {/* Junction dot at bottom of R2 */}
    <circle cx="152" cy="104" r="2.2" fill="#7A82C2" />

    {/* Bottom return rail from source to output terminal */}
    <path d="M52 84V104H186" stroke="#7A82C2" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />

    {/* DC Voltage Source Vs */}
    <circle cx="52" cy="67" r="16.5" fill="rgba(255,255,255,0.45)" stroke="#7A82C2" strokeWidth="1.5" />
    {/* Plus sign */}
    <path d="M48.5 60.5H55.5M52 57V64" stroke="#6E77BC" strokeWidth="1.35" strokeLinecap="round" />
    {/* Minus sign */}
    <path d="M49 74.5H55" stroke="#6E77BC" strokeWidth="1.35" strokeLinecap="round" />

    {/* Open Output Terminals (top & bottom circles) */}
    <circle cx="190" cy="30" r="3.4" fill="#EFF1FD" stroke="#7A82C2" strokeWidth="1.45" />
    <circle cx="190" cy="104" r="3.4" fill="#EFF1FD" stroke="#7A82C2" strokeWidth="1.45" />

    {/* Classical Serif Italic Electrical Labels */}
    <text
      x="105"
      y="16"
      fill="#565B89"
      fontSize="13.5"
      fontFamily="Georgia, 'Times New Roman', serif"
      fontStyle="italic"
      textAnchor="middle"
    >
      R
      <tspan dy="3" fontSize="9.5" fontStyle="normal">
        1
      </tspan>
    </text>
    <text
      x="170"
      y="67"
      fill="#565B89"
      fontSize="13.5"
      fontFamily="Georgia, 'Times New Roman', serif"
      fontStyle="italic"
    >
      R
      <tspan dy="3" fontSize="9.5" fontStyle="normal">
        2
      </tspan>
    </text>
    <text
      x="20"
      y="72"
      fill="#565B89"
      fontSize="13.5"
      fontFamily="Georgia, 'Times New Roman', serif"
      fontStyle="italic"
    >
      V
      <tspan dy="3" fontSize="9.5" fontStyle="italic">
        S
      </tspan>
    </text>
  </svg>
);
