import React, { useState } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { SparkleStarIcon, TEACHER_ASSET_BASE } from './TeacherEditorialAssets';

interface ClassAnalyticsTabProps {
  onCreateExercise: (prompt: string) => void;
}

const MASTERY_ITEMS = [
  { id: 'kcl', label: '基尔霍夫定律', pct: 88, good: true, detail: '37/42 位学生稳定掌握 KCL/KVL 参考方向与独立方程列写。' },
  { id: 'super', label: '叠加定理', pct: 79, good: true, detail: '33/42 位学生正确分步置零独立源，受控源保留规范。' },
  { id: 'thev', label: '戴维南等效', pct: 64, good: false, detail: '12 位学生在独立源置零步骤误将受控源一并置零导致等效电阻失分。' },
  { id: 'maxp', label: '最大功率传输', pct: 58, good: false, detail: '15 位学生漏检共轭匹配前提或未先化简负载外电路为戴维南等效。' },
];

const TREND_WEEKS = [
  { label: '第9周', classAvg: 73, thevenin: 53 },
  { label: '第10周', classAvg: 78, thevenin: 58 },
  { label: '第11周', classAvg: 82, thevenin: 62 },
  { label: '第12周', classAvg: 87, thevenin: 65 },
];

export const ClassAnalyticsTab: React.FC<ClassAnalyticsTabProps> = ({ onCreateExercise }) => {
  const [selectedKp, setSelectedKp] = useState<string>('thev');
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [hoverWeekIdx, setHoverWeekIdx] = useState<number | null>(null);

  // SVG chart geometry (viewBox 0 0 470 165)
  const xCoords = [64, 158, 252, 346];
  const yForPct = (pct: number) => 128 - ((pct - 50) / 50) * 112; // 100% -> 16, 50% -> 128

  const classPath = TREND_WEEKS.map((w, i) => `${i === 0 ? 'M' : 'L'} ${xCoords[i]} ${yForPct(w.classAvg)}`).join(' ');
  const classArea = `${classPath} L ${xCoords[3]} 128 L ${xCoords[0]} 128 Z`;
  const thevPath = TREND_WEEKS.map((w, i) => `${i === 0 ? 'M' : 'L'} ${xCoords[i]} ${yForPct(w.thevenin)}`).join(' ');
  const thevArea = `${thevPath} L ${xCoords[3]} 128 L ${xCoords[0]} 128 Z`;

  return (
    <div className="flex flex-col min-h-full">
      {/* ================================================================= */}
      {/* HERO BAND: 学情分析 + FIRST TEACHING BUILDING CURVED PAGE-CURL     */}
      {/* ================================================================= */}
      <section className="relative min-h-[126px] xl:min-h-[138px] w-full flex items-center overflow-hidden">
        <div className="pointer-events-none select-none absolute right-0 top-0 bottom-0 w-[56%] xl:w-[58%] max-w-[740px] overflow-hidden">
          <img
            src={`${TEACHER_ASSET_BASE}/hero-campus-slim.png`}
            alt="第一教学楼"
            className="w-full h-full object-cover object-left select-none"
            draggable={false}
          />
        </div>

        <div className="relative z-10 pl-8 xl:pl-10 py-5">
          <h1 className="teacher-editorial-serif text-[40px] xl:text-[44px] font-bold text-[#181B32] leading-[1.08] tracking-[0.02em]">
            学情分析
          </h1>
          <div className="mt-3 flex items-center gap-3.5">
            <span
              aria-hidden="true"
              className="w-[46px] h-[2.5px] rounded-full inline-block"
              style={{
                background: 'linear-gradient(90deg, #F3B87B 0%, #D9B0D8 52%, #8C94F4 100%)',
              }}
            />
            <span className="text-[15.5px] text-[#4E5166] tabular-nums">第9–12周 · 第四章</span>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* MIDDLE 2-COLUMN SPLIT: 知识点掌握 | 学习趋势 & 学生差异            */}
      {/* ================================================================= */}
      <section className="px-8 xl:px-10 pt-5 pb-5 grid grid-cols-12 gap-10 xl:gap-12 items-start">
        {/* LEFT COLUMN: 知识点掌握 */}
        <div className="col-span-12 lg:col-span-6">
          <h2 className="teacher-editorial-serif text-[25px] xl:text-[26px] font-bold text-[#181B32]">
            知识点掌握
          </h2>

          <div className="mt-6 space-y-5">
            {MASTERY_ITEMS.map((item) => {
              const active = selectedKp === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedKp(item.id)}
                  className="w-full flex items-center gap-4 text-left group cursor-pointer"
                >
                  <span
                    className={`w-[116px] shrink-0 text-[15.5px] font-semibold leading-none py-1.5 rounded-[8px] transition-colors ${
                      !item.good
                        ? 'px-2.5 -ml-2.5 bg-[#FDF3E8] text-[#1D2034]'
                        : 'text-[#1D2034] group-hover:text-[#5B4EE0]'
                    } ${active && item.good ? 'text-[#5B4EE0]' : ''}`}
                  >
                    {item.label}
                  </span>

                  {/* Soft Pill Progress Track */}
                  <div
                    className={`flex-1 h-[15px] rounded-full overflow-hidden ${
                      item.good ? 'bg-[#EEEDF7]' : 'bg-[#FBF1E6]'
                    }`}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${item.pct}%`,
                        background: item.good
                          ? 'linear-gradient(90deg, #C3BDF9 0%, #9E96F3 100%)'
                          : 'linear-gradient(90deg, #FAD4A6 0%, #F4B674 100%)',
                      }}
                    />
                  </div>

                  <span className="w-[46px] text-right text-[17.5px] font-semibold text-[#1A1D32] tabular-nums shrink-0">
                    {item.pct}%
                  </span>
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-7 flex items-center gap-7 text-[13px] text-[#5B5E73]">
            <span className="inline-flex items-center gap-2">
              <span className="w-[22px] h-[11px] rounded-full bg-[#B9B3F8] inline-block" />
              <span>掌握较好（≥ 75%）</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-[22px] h-[11px] rounded-full bg-[#FAD0A0] inline-block" />
              <span>需重点复习（&lt; 75%）</span>
            </span>
          </div>
        </div>

        {/* RIGHT COLUMN: 学习趋势 + 学生差异 */}
        <div className="col-span-12 lg:col-span-6">
          {/* Top: 学习趋势 */}
          <div>
            <h2 className="teacher-editorial-serif text-[25px] xl:text-[26px] font-bold text-[#181B32]">
              学习趋势
            </h2>

            <div className="mt-2.5 w-full relative">
              <svg viewBox="0 0 470 156" className="w-full h-[168px] xl:h-[178px] overflow-visible">
                <defs>
                  <linearGradient id="ana-class-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#897EF2" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#897EF2" stopOpacity="0.01" />
                  </linearGradient>
                  <linearGradient id="ana-thev-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F2A962" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#F2A962" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Horizontal Gridlines & Y-Axis Labels (50%..100%) */}
                {[100, 90, 80, 70, 60, 50].map((pct) => {
                  const y = yForPct(pct);
                  return (
                    <g key={pct}>
                      <line
                        x1="44"
                        y1={y}
                        x2="374"
                        y2={y}
                        stroke={pct === 50 ? '#DCDCE6' : '#ECEAF3'}
                        strokeWidth="1"
                      />
                      <text
                        x="36"
                        y={y + 4}
                        textAnchor="end"
                        fill="#63667C"
                        fontSize="11.5"
                        fontFamily="IBM Plex Sans, sans-serif"
                      >
                        {pct}%
                      </text>
                    </g>
                  );
                })}

                {/* Left Vertical Axis Line */}
                <line x1="44" y1="16" x2="44" y2="128" stroke="#E4E2EC" strokeWidth="1" />

                {/* Area Fills */}
                <path d={classArea} fill="url(#ana-class-fill)" />
                <path d={thevArea} fill="url(#ana-thev-fill)" />

                {/* Lines */}
                <path d={classPath} fill="none" stroke="#6B5EE6" strokeWidth="2.1" strokeLinecap="round" />
                <path d={thevPath} fill="none" stroke="#EAA056" strokeWidth="2.1" strokeLinecap="round" />

                {/* Interactive Week Nodes & X Labels */}
                {TREND_WEEKS.map((w, idx) => {
                  const cx = xCoords[idx];
                  const cy1 = yForPct(w.classAvg);
                  const cy2 = yForPct(w.thevenin);
                  const hovered = hoverWeekIdx === idx;
                  return (
                    <g
                      key={w.label}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoverWeekIdx(idx)}
                      onMouseLeave={() => setHoverWeekIdx(null)}
                    >
                      {hovered && (
                        <line x1={cx} y1="16" x2={cx} y2="128" stroke="#D5D2E8" strokeWidth="1" strokeDasharray="3 3" />
                      )}
                      <circle cx={cx} cy={cy1} r={hovered ? 5.2 : 4.2} fill="#FFFFFF" stroke="#6B5EE6" strokeWidth="2" />
                      <circle cx={cx} cy={cy2} r={hovered ? 5.2 : 4.2} fill="#FFFFFF" stroke="#EAA056" strokeWidth="2" />
                      <text
                        x={cx}
                        y="148"
                        textAnchor="middle"
                        fill={hovered ? '#181B32' : '#585B71'}
                        fontWeight={hovered ? 600 : 400}
                        fontSize="12.5"
                      >
                        {w.label}
                      </text>
                    </g>
                  );
                })}

                {/* Right Inline Series Pill Tags */}
                <g transform={`translate(378, ${yForPct(87) - 13})`}>
                  <rect x="0" y="0" width="76" height="24" rx="12" fill="#ECEAFD" />
                  <text x="38" y="16" textAnchor="middle" fill="#4C44B6" fontSize="12" fontWeight="500">
                    班级整体
                  </text>
                </g>
                <g transform={`translate(378, ${yForPct(65) - 12})`}>
                  <rect x="0" y="0" width="84" height="24" rx="12" fill="#FDEFE1" />
                  <text x="42" y="16" textAnchor="middle" fill="#A56329" fontSize="12" fontWeight="500">
                    戴维南等效
                  </text>
                </g>
              </svg>

              {hoverWeekIdx !== null && (
                <div className="absolute top-1 left-14 px-3 py-1.5 rounded-[10px] bg-white/95 border border-[#E6E4F2] shadow-sm text-[12px] text-[#282B40] pointer-events-none">
                  <span className="font-semibold">{TREND_WEEKS[hoverWeekIdx].label}</span>：班级整体{' '}
                  <span className="text-[#5B4EE0] font-semibold">{TREND_WEEKS[hoverWeekIdx].classAvg}%</span> · 戴维南等效{' '}
                  <span className="text-[#C77932] font-semibold">{TREND_WEEKS[hoverWeekIdx].thevenin}%</span>
                </div>
              )}
            </div>
          </div>

          <div className="my-4 border-t border-[#EFECEB]" />

          {/* Bottom: 学生差异 */}
          <div>
            <h2 className="teacher-editorial-serif text-[25px] xl:text-[26px] font-bold text-[#181B32]">
              学生差异
            </h2>

            {/* 3-Segment Distribution Pill */}
            <div className="mt-4 h-[34px] w-full rounded-full overflow-hidden flex text-[14.5px] font-medium tabular-nums">
              <div className="w-[24%] bg-[#FAD8B0] text-[#26231F] flex items-center justify-center">24%</div>
              <div className="w-[52%] bg-[#C3BFF9] text-[#22243B] flex items-center justify-center">52%</div>
              <div className="w-[24%] bg-[#7B6FEE] text-white flex items-center justify-center">24%</div>
            </div>

            {/* 3-Item Legend (Single Crisp Horizontal Row) */}
            <div className="mt-3.5 flex items-center justify-between gap-2 text-[12px] xl:text-[13px] text-[#4C4F64] whitespace-nowrap">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-[15px] h-[9px] rounded-full bg-[#FAD8B0] inline-block shrink-0" />
                <span>需巩固：24%（10 人）</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-[15px] h-[9px] rounded-full bg-[#C3BFF9] inline-block shrink-0" />
                <span>稳步掌握：52%（22 人）</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-[15px] h-[9px] rounded-full bg-[#7B6FEE] inline-block shrink-0" />
                <span>熟练：24%（10 人）</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* BOTTOM BANNER: AI 学情诊断 + CURVED LAVENDER WAVE + 2 CTAS         */}
      {/* ================================================================= */}
      <section className="px-8 xl:px-10 mt-auto pb-6 pt-1">
        <div
          className="relative rounded-[18px] px-7 py-5 overflow-hidden flex items-center justify-between gap-6 border border-white/85 shadow-[0_10px_28px_-18px_rgba(88,78,160,0.18)]"
          style={{
            background: 'linear-gradient(96deg, #FAF1E8 0%, #FBF5EF 54%, #EFEDFC 76%, #EAE9FC 100%)',
          }}
        >
          {/* Decorative Translucent Sweeping Lavender Wave Curve (Exact Reference Ribbon!) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 220 110"
            fill="none"
            className="pointer-events-none select-none absolute left-[58%] top-0 h-full w-[170px] opacity-85"
          >
            <defs>
              <linearGradient id="diag-wave-g" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#C4C0FA" stopOpacity="0.65" />
                <stop offset="55%" stopColor="#ECEAFC" stopOpacity="0.78" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.1" />
              </linearGradient>
            </defs>
            <path d="M120 0 C55 24, 34 78, 0 110 L96 110 C128 74, 152 28, 210 0 Z" fill="url(#diag-wave-g)" />
          </svg>

          {/* Left: AI Sparkle + Title */}
          <div className="relative z-10 flex items-center gap-3 shrink-0">
            <SparkleStarIcon size={28} strokeWidth={1.6} className="text-[#695CE5]" />
            <span className="teacher-editorial-serif text-[22px] xl:text-[23px] font-bold text-[#181B32] whitespace-nowrap">
              AI 学情诊断
            </span>
          </div>

          {/* Center: Actionable Insight */}
          <div className="relative z-10 flex-1 min-w-0">
            <div className="text-[17px] xl:text-[18px] font-semibold text-[#181B32] leading-snug">
              12 位学生在独立源置零步骤失分。
            </div>
            <div className="text-[14.5px] text-[#55586E] mt-1">建议用一道对照题复核。</div>
          </div>

          {/* Right: 2 Crisp Actions */}
          <div className="relative z-10 flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setEvidenceOpen(true)}
              className="h-[40px] px-4.5 rounded-[10px] bg-white/92 hover:bg-white border border-[#C7C4E6] text-[#303452] text-[14px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>查看题目证据</span>
              <ArrowUpRight size={15} strokeWidth={1.85} />
            </button>
            <button
              type="button"
              onClick={() =>
                onCreateExercise(
                  '针对电气2401班 12 位学生在“独立源置零步骤”误将受控源置零的典型失分点，生成 1 道含受控源戴维南等效电阻对照巩固练习题（附解析）。'
                )
              }
              className="h-[40px] px-5 rounded-[10px] bg-[#6659E6] hover:bg-[#5649D8] text-white text-[14px] font-medium inline-flex items-center gap-1.5 shadow-[0_6px_16px_-6px_rgba(92,80,224,0.5)] cursor-pointer transition-colors"
            >
              <span>创建巩固练习</span>
              <ArrowUpRight size={15} strokeWidth={1.9} />
            </button>
          </div>
        </div>
      </section>

      {/* Evidence Detail Modal */}
      {evidenceOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setEvidenceOpen(false)}
        >
          <div className="surface-elevated view-enter w-full max-w-[520px] p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
              <div>
                <h3 className="teacher-editorial-serif text-[19px] font-bold text-[#181B32]">题目证据 · 独立源置零失分</h3>
                <p className="text-[12.5px] text-[#787B90] mt-0.5">来源：第四章课后作业第 3 题 &amp; 戴维南等效微测</p>
              </div>
              <button
                type="button"
                onClick={() => setEvidenceOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-2.5 text-[13.5px]">
              {[
                { name: '陈安（20240116）', err: '将受控电压源 2u1 一同短路，误算出 Req = 4 Ω（正解 6 Ω）' },
                { name: '宋予宁（20240118）', err: '电流源置零时误做短路而非开路处理' },
                { name: '周子谦（20240124）', err: '外加测试电源法列写 KVL 漏计控制量 u1 的负号' },
              ].map((e) => (
                <div key={e.name} className="p-3 rounded-[12px] bg-[#FAF6F2] border border-[#F3E6D8]">
                  <div className="font-semibold text-[#1D2035]">{e.name}</div>
                  <div className="text-[#5D6076] mt-0.5">{e.err}</div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEvidenceOpen(false)}
                className="h-9 px-4 rounded-full border border-[#E4E2EC] text-[13px] text-[#4E5166] cursor-pointer"
              >
                关闭
              </button>
              <button
                type="button"
                onClick={() => {
                  setEvidenceOpen(false);
                  onCreateExercise('基于第四章 12 位学生的独立源置零失分证据，出一道对照题复核练习');
                }}
                className="h-9 px-4.5 rounded-full bg-[#6659E6] text-white text-[13px] font-medium cursor-pointer"
              >
                一键生成对照题
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
