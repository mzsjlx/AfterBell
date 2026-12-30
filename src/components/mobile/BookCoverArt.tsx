// Original sunny artwork shared by the mobile demo and the connected course shelf.
export function BookCoverArt({ index, circuits }: { index: number; circuits: boolean }) {
  return (
    <svg viewBox="0 0 120 90" fill="none" aria-hidden="true" className="st-cover-art">
      {index === 0 && circuits ? (
        <>
          <g stroke="#9c5526" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 48h107M39 12v72" opacity=".32" />
            <path d="M13 74h110M13 22h110M75 12v72M111 12v72" strokeDasharray="1 4" opacity=".35" />
            <path d="M17 48C26 13 43 13 53 48S80 83 89 48S116 13 125 48" strokeWidth="3.2" />
            <path
              d="M17 65C26 61 34 36 50 36S70 65 88 65S105 36 121 36"
              opacity=".58"
              strokeDasharray="4 4"
            />
            <circle cx="53" cy="48" r="4" fill="#fffdf5" />
            <circle cx="89" cy="48" r="4" fill="#fffdf5" />
          </g>
        </>
      ) : index === 0 ? (
        <>
          <circle cx="94" cy="36" r="16" fill="#ffc161" />
          <path d="M0 68Q26 36 53 52T120 57V90H0" fill="#eb935a" />
          <path d="M0 76Q28 82 65 66T120 59V90H0" fill="#bf6537" />
          <path
            d="M23 27q7-4 12 2 3-8 11-9M48 37q6-4 10 0 0-6 8-9"
            stroke="#714630"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </>
      ) : index === 1 ? (
        <>
          <path d="M18 77h97M35 87V5" stroke="#fff" strokeWidth="2" />
          <path d="M7 8q22 92 52 61t53-52v60H11" fill="#75a6d6" />
          <path d="M7 8q22 92 52 61t53-52" stroke="#385e89" strokeWidth="3" />
          <circle cx="86" cy="42" r="7" fill="#ffd468" stroke="white" strokeWidth="2" />
        </>
      ) : index === 2 ? (
        <>
          <path d="M0 72q28-10 55 8t65-16v26H0" fill="#f8a67b" />
          <path
            d="M18 61H38V29H59V61H80V29H101V61H120"
            strokeWidth="4"
            strokeLinejoin="round"
            strokeLinecap="round"
            stroke="#b05344"
          />
          <path
            d="M19 44H119M19 77H119"
            strokeWidth="1.2"
            strokeDasharray="3 5"
            stroke="#b05344"
            opacity=".42"
          />
          <path d="M87 18h14M87 24h10" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="85" cy="39" r="31" fill="#ffb565" />
          <path d="M25 87V46a20 20 0 1 1 40 0v41" stroke="#5a799e" strokeWidth="14" />
          <path d="M0 86 112 57 120 93H0Z" fill="#d8774c" />
          <circle cx="33" cy="66" r="12" fill="#fff8ee" />
        </>
      )}
    </svg>
  );
}
