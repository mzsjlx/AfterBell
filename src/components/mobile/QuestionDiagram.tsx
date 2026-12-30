// 根据本题描述决定是否展示串联 RC 换路示意图，避免不同学科复用题号时出现无关图形。
export function QuestionDiagram({ prompt }: { prompt: string }) {
  if (!prompt.includes('一阶阻容串联电路') || !prompt.includes('换路')) return null;
  return <SeriesRC />;
}

export function SeriesRC() {
  return (
    <figure className="rc-sketch">
      <svg viewBox="0 0 326 116" role="img" aria-label="直流电源、电阻与电容串联，开关 S 在零时刻闭合">
        <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <circle cx="50" cy="65" r="15" />
          <path d="M50 50V30H99 M50 80V99H263V70 M263 61V30H210 M167 30H140" />
          <path d="M46 58H54 M50 54V62 M46 72H54" strokeWidth="1.7" />
          <path d="M248 61H278 M248 70H278" strokeWidth="3" />
          <rect x="167" y="22" width="43" height="16" rx="1.3" />
          <g stroke="var(--diagram-ink)">
            <circle cx="102" cy="30" r="3" />
            <circle cx="137" cy="30" r="3" />
            <path d="M105 29L134 13" strokeWidth="2.6" />
            <path d="M122 26q3 6 0 13m-4-6 4 6 6-3" strokeWidth="1.45" />
          </g>
        </g>
        <g
          fontFamily="Cambria,Georgia,serif"
          fontStyle="italic"
          fill="currentColor"
          fontSize="17"
          textAnchor="middle"
        >
          <text x="22" y="71">
            U
          </text>
          <text x="100" y="20">
            S
          </text>
          <text x="189" y="59">
            R
          </text>
          <text x="294" y="72">
            C
          </text>
          <text x="120" y="58" fill="var(--diagram-ink)" fontSize="14">
            t = 0
          </text>
        </g>
      </svg>
    </figure>
  );
}
