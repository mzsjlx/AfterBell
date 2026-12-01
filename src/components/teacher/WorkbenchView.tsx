import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckSquare,
  ChevronRight,
  Clock,
  Flame,
  MessageCircleQuestion,
  MessagesSquare,
  Play,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { AppState, TeacherNavKey } from '../../types';
import { FocusRingWidget, WeeklyPillBarChart } from '../ui/LiquidCharts';
import { LatticeLoader } from '../ui/Primitives';

interface WorkbenchViewProps {
  state: AppState;
  selectedClassId: string;
  onSelectClassId: (id: string) => void;
  onNavigate: (nav: TeacherNavKey, extra?: { kpId?: string; studentId?: string; prompt?: string }) => void;
  onApproveDraft: (draftId: string) => void;
  onDiscardDraft: (draftId: string) => void;
  onRerunDailyJob: () => void;
}

const CLASS_BADGE_STYLES = [
  { bg: 'linear-gradient(135deg, #6C5CE7 0%, #8FA8FF 100%)', label: '电气' },
  { bg: 'linear-gradient(135deg, #E2A16E 0%, #FFD9A8 100%)', label: '自动' },
  { bg: 'linear-gradient(135deg, #4B9B82 0%, #8FD6BE 100%)', label: '测控' },
];

export const WorkbenchView: React.FC<WorkbenchViewProps> = ({
  state,
  selectedClassId,
  onSelectClassId,
  onNavigate,
  onApproveDraft,
  onRerunDailyJob,
}) => {
  const [command, setCommand] = useState('');

  const scopedStudents = useMemo(
    () => (selectedClassId === 'all' ? state.students : state.students.filter((s) => s.classId === selectedClassId)),
    [state.students, selectedClassId]
  );

  const scopedSubmissions = useMemo(
    () =>
      selectedClassId === 'all' ? state.submissions : state.submissions.filter((s) => s.classId === selectedClassId),
    [state.submissions, selectedClassId]
  );

  const pendingSubs = scopedSubmissions.filter((s) => s.status === 'pending_review');
  const highRiskCount = scopedStudents.filter((s) => s.riskLevel === 'high_risk').length;
  const avgMastery = useMemo(() => {
    if (!scopedStudents.length) return 0;
    const sum = scopedStudents.reduce((acc, s) => acc + s.predictedGrade, 0);
    return Math.round(sum / scopedStudents.length);
  }, [scopedStudents]);

  const activeClassObj = state.classes.find((c) => c.id === selectedClassId);
  const pendingDrafts = state.dailyRun.toolDrafts.filter((d) => d.status === 'pending');

  const handleAsk = (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = command.trim();
    if (!q) {
      onNavigate('ai_assistant');
      return;
    }
    setCommand('');
    onNavigate('ai_assistant', { prompt: q });
  };

  /* Exact Image 1 4-Column Horizontal Metric KPI Cards (100% Dynamic!) */
  const kpiCards = [
    {
      icon: TrendingUp,
      iconBg: 'rgba(108, 92, 231, 0.13)',
      iconColor: '#6C5CE7',
      badge: '+4.2%',
      badgeTone: 'text-[#398e77] bg-[#398e77]/12',
      value: `${avgMastery}`,
      unit: '%',
      label: '课程平均掌握率',
      onClick: () => onNavigate('analytics'),
    },
    {
      icon: Flame,
      iconBg: 'rgba(226, 152, 88, 0.16)',
      iconColor: '#C47D38',
      badge: `在读 ${scopedStudents.length} 人`,
      badgeTone: 'text-[#c47d38] bg-[#ffd9a8]/55',
      value: `${activeClassObj ? 1 : state.classes.length}`,
      unit: '个班',
      label: activeClassObj ? activeClassObj.name : '全部平行班联动',
      onClick: () => onNavigate('classes'),
    },
    {
      icon: CheckSquare,
      iconBg: 'rgba(86, 120, 220, 0.14)',
      iconColor: '#5678DC',
      badge: '异常置顶',
      badgeTone: 'text-[#5678dc] bg-[#8fa8ff]/25',
      value: `${pendingSubs.length}`,
      unit: '份',
      label: '待初审作业',
      onClick: () => onNavigate('grading'),
    },
    {
      icon: Sparkles,
      iconBg: 'rgba(57, 142, 119, 0.14)',
      iconColor: '#398E77',
      badge: `关注 ${highRiskCount} 人`,
      badgeTone: 'text-[#6c5ce7] bg-[#6c5ce7]/12',
      value: `${pendingDrafts.length}`,
      unit: '项',
      label: '07:00 AI 待拍板',
      onClick: () => onNavigate('ai_assistant'),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Editorial Greeting Header Row (Exact Image 1 Top!) */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-[-0.02em] text-[var(--brand-ink)] leading-snug">
            下午好，{state.opsConfig.teacherName}老师
          </h1>
          <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
            铃声之后，求知仍在继续 — {activeClassObj ? `${activeClassObj.name} 教学动态` : `全课程 ${state.classes.length} 个平行班实时同步`}
          </p>
        </div>

        {/* Inline AI Command Pill */}
        <form onSubmit={handleAsk} className="flex items-center gap-2 w-full md:w-auto">
          <div className="surface-recessed h-9.5 px-3.5 rounded-full flex items-center gap-2 flex-1 md:w-[300px]">
            <Sparkles size={14} className="text-[var(--accent)] shrink-0" />
            <input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="给 AI 下达教研指令：出题 / 核对未交…"
              className="w-full bg-transparent text-[12.5px] outline-none placeholder:text-[var(--text-muted)]"
            />
          </div>
          <button
            type="submit"
            className="h-9.5 px-4 rounded-full specular-btn-primary text-[12.5px] font-medium shrink-0 cursor-pointer"
          >
            执行
          </button>
        </form>
      </div>

      {/* ROW 1: FULL-BLEED PURPLE -> PERIWINKLE -> WARM PEACH HERO BANNER (EXACT IMAGE 1!) */}
      <section className="afterbell-hero-banner px-7 py-6 flex items-center justify-between gap-6 text-white">
        {/* Decorative Translucent Curved Arcs in Background */}
        <svg
          aria-hidden="true"
          viewBox="0 0 420 180"
          fill="none"
          className="pointer-events-none absolute right-0 bottom-0 h-full w-[420px] opacity-35"
        >
          <path d="M40 180 C110 85, 270 55, 420 110 L420 180 Z" fill="rgba(255,255,255,0.22)" />
          <path d="M120 180 C190 105, 310 92, 420 140" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />
        </svg>

        <div className="relative z-10 space-y-3 max-w-[600px]">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/18 backdrop-blur-md border border-white/25 text-[11px] font-medium tracking-[0.06em]">
            <span>每日教研巡检 · 07:00 已完成</span>
          </div>

          <div>
            <h2 className="text-[26px] font-bold tracking-[-0.015em] leading-snug">
              铃声之后，求知仍在继续。
            </h2>
            <p className="text-[13px] text-white/85 mt-1">
              Beyond the bell, learning goes on. · 待审 {pendingSubs.length} 份作业，{pendingDrafts.length} 条 AI 教学建议等待拍板
            </p>
          </div>

          <div className="flex items-center gap-2.5 pt-1 flex-wrap">
            <button
              type="button"
              onClick={() => onNavigate('grading')}
              className="h-10 px-5 rounded-full bg-white text-[var(--brand-ink)] text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-md hover:scale-[1.02] transition-transform cursor-pointer"
            >
              <Play size={12} className="fill-[var(--accent)] text-[var(--accent)]" />
              <span>开始今日初审</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ai_assistant', { prompt: '汇总同问广场高频困惑并起草统一答复' })}
              className="h-10 px-4.5 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/38 text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>问铃后助教</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>

        {/* Exact Image 1 Right-Side Frosted Translucent Glass Sphere */}
        <div className="relative z-10 hidden lg:flex items-center justify-center shrink-0 pr-3">
          <div
            className="w-[106px] h-[106px] rounded-full flex flex-col items-center justify-center text-center shadow-[0_18px_40px_-14px_rgba(35,41,77,0.22),inset_0_2px_4px_rgba(255,255,255,0.9)]"
            style={{
              background:
                'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.96) 0%, rgba(255,255,255,0.72) 55%, rgba(255,217,168,0.55) 100%)',
              border: '1.5px solid rgba(255,255,255,0.88)',
            }}
          >
            <span className="font-mono-num text-[24px] font-bold text-[var(--brand-ink)] leading-none">
              {avgMastery}%
            </span>
            <span className="text-[10.5px] font-medium text-[var(--text-secondary)] mt-1">班级掌握率</span>
          </div>
        </div>
      </section>

      {/* ROW 2: 4-COLUMN MELODIFY FROSTED KPI METRIC CARDS (EXACT IMAGE 1!) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="melodify-glass melodify-glass-hover p-4.5 text-left flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="w-8.5 h-8.5 rounded-[11px] flex items-center justify-center shrink-0"
                  style={{ backgroundColor: card.iconBg, color: card.iconColor }}
                >
                  <Icon size={16} strokeWidth={1.8} />
                </span>
                <span className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${card.badgeTone}`}>
                  {card.badge}
                </span>
              </div>
              <div>
                <div className="flex items-baseline gap-1">
                  <span className="font-mono-num text-[24px] font-bold text-[var(--brand-ink)] leading-none">
                    {card.value}
                  </span>
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">{card.unit}</span>
                </div>
                <div className="text-[11.5px] text-[var(--text-muted)] mt-1">{card.label}</div>
              </div>
            </button>
          );
        })}
      </section>

      {/* ROW 3: 60% / 40% EDITORIAL FROSTED SPLIT (EXACT IMAGE 1: 继续推进 + 今日计划!) */}
      <section className="grid grid-cols-12 gap-5 items-stretch">
        {/* Left 7: 继续教研 · 平行班课程进度 (Image 1 Spacious Horizontal Rows + Gradient Progress Bars) */}
        <div className="col-span-12 lg:col-span-7 surface-card p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="melodify-bar" />
              <h2 className="text-[15.5px] font-bold text-[var(--brand-ink)]">继续教学 · 平行班进度</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('classes')}
              className="text-[12px] font-medium text-[var(--accent)] inline-flex items-center gap-0.5 cursor-pointer hover:underline"
            >
              <span>查看全部</span>
              <ChevronRight size={13} />
            </button>
          </div>

          <div className="space-y-3">
            {state.classes.map((cls, idx) => {
              const badge = CLASS_BADGE_STYLES[idx % CLASS_BADGE_STYLES.length];
              const isSelected = selectedClassId === cls.id;
              return (
                <div
                  key={cls.id}
                  onClick={() => onSelectClassId(isSelected ? 'all' : cls.id)}
                  className={`p-3.5 rounded-[18px] border transition-all flex items-center gap-3.5 cursor-pointer ${
                    isSelected
                      ? 'bg-white/92 border-[var(--accent)] shadow-[0_8px_22px_-12px_rgba(108,92,231,0.28)]'
                      : 'bg-white/55 border-white/80 hover:bg-white/85'
                  }`}
                >
                  <div
                    className="w-11 h-11 rounded-[14px] text-white text-[12px] font-bold flex items-center justify-center shrink-0 shadow-xs"
                    style={{ background: badge.bg }}
                  >
                    {badge.label}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[14px] font-semibold text-[var(--brand-ink)] truncate">{cls.name}</span>
                      <span className="font-mono-num text-[11.5px] font-semibold text-[var(--accent)] shrink-0">
                        均分 {cls.avgScore} · {cls.weekProgress}%
                      </span>
                    </div>
                    <div className="text-[11.5px] text-[var(--text-muted)] truncate mt-0.5">
                      下节课：{cls.nextLesson} · {cls.room} · {cls.studentCount} 人
                    </div>
                    <div className="mt-2 h-[5px] w-full rounded-full bg-[var(--l4-recessed)] overflow-hidden">
                      <div
                        className="h-full rounded-full brand-gradient-bar transition-all duration-300"
                        style={{ width: `${cls.weekProgress}%` }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={`进入 ${cls.name} 学情`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectClassId(cls.id);
                      onNavigate('analytics');
                    }}
                    className="w-8 h-8 rounded-full bg-white/80 border border-white flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent)] shrink-0 cursor-pointer"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Quick Shortcuts Strip (Resources / Plaza / QA / Quiz) */}
          <div className="pt-2 border-t border-[var(--border)] flex items-center gap-2 flex-wrap">
            {[
              { label: '资料库', icon: BookOpen, onClick: () => onNavigate('resources') },
              { label: '教研广场', icon: MessagesSquare, onClick: () => onNavigate('plaza') },
              { label: '同问群发', icon: MessageCircleQuestion, onClick: () => onNavigate('ai_assistant', { prompt: '汇总同问广场高频困惑并起草统一答复' }) },
              { label: '智能出题', icon: Sparkles, onClick: () => onNavigate('ai_assistant', { prompt: '基于第六章一阶暂态出2道微测' }) },
            ].map((s) => {
              const Icon = s.icon;
              return (
                <button
                  key={s.label}
                  type="button"
                  onClick={s.onClick}
                  className="h-8 px-3 rounded-full bg-white/65 hover:bg-white border border-white/85 text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Icon size={13} className="text-[var(--accent)]" />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 5: 今日待拍板计划 (EXACT Image 1 Checklist Card!) */}
        <div className="col-span-12 lg:col-span-5 surface-card p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="melodify-bar" />
              <h2 className="text-[15.5px] font-bold text-[var(--brand-ink)]">今日待拍板计划</h2>
            </div>
            <button
              type="button"
              onClick={onRerunDailyJob}
              className="h-7.5 px-3 rounded-full bg-white/75 hover:bg-white border border-white/85 text-[11.5px] font-medium text-[var(--accent)] inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              {state.dailyRun.status === 'running' ? (
                <LatticeLoader />
              ) : (
                <>
                  <RefreshCw size={11} />
                  <span>重跑巡检</span>
                </>
              )}
            </button>
          </div>

          <div className="space-y-2.5 flex-1">
            {state.dailyRun.toolDrafts.map((draft) => {
              const done = draft.status === 'approved';
              return (
                <button
                  key={draft.id}
                  type="button"
                  onClick={() => onApproveDraft(draft.id)}
                  className={`w-full p-3 rounded-[16px] border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                    done
                      ? 'bg-white/45 border-white/60'
                      : 'bg-white/72 border-white/88 hover:bg-white/95'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-[7px] flex items-center justify-center shrink-0 transition-colors ${
                        done
                          ? 'bg-[var(--accent)] text-white shadow-xs'
                          : 'bg-white border border-[var(--border-strong)]'
                      }`}
                    >
                      {done && <Check size={12} strokeWidth={2.5} />}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={`text-[13px] font-semibold truncate ${
                          done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--brand-ink)]'
                        }`}
                      >
                        {draft.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">{draft.summary}</div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-[10.5px] font-medium px-2.5 py-0.5 rounded-full ${
                      done
                        ? 'bg-[var(--positive-soft)] text-[var(--positive)]'
                        : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    }`}
                  >
                    {done ? '已采用' : '待拍板'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-[11.5px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Clock size={12} />
              <span>上次巡检：{state.dailyRun.runTime}</span>
            </span>
            <span className="font-mono-num">
              已完成 {state.dailyRun.toolDrafts.filter((d) => d.status === 'approved').length}/{state.dailyRun.toolDrafts.length}
            </span>
          </div>
        </div>
      </section>

      {/* ROW 4: 60% / 40% BOTTOM TREND PILL BARS + CIRCULAR RING WIDGET (EXACT IMAGE 1!) */}
      <section className="grid grid-cols-12 gap-5 items-stretch">
        <div className="col-span-12 lg:col-span-7">
          <WeeklyPillBarChart title="本周教学趋势" subtitle="近 7 天活跃" />
        </div>
        <div className="col-span-12 lg:col-span-5">
          <FocusRingWidget
            mode="teacher"
            title="智能教研闭环"
            subtitle="07:00 巡检与全班掌握度综合指数"
            primaryMetric={`${avgMastery}%`}
            ctaLabel="进入智能助教"
            onAction={() => onNavigate('ai_assistant')}
          />
        </div>
      </section>
    </div>
  );
};
