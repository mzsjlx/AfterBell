import React, { useMemo, useState } from 'react';
import { FileSearch, Plus, X } from 'lucide-react';
import { AppState, StudentProfile } from '../../types';
import {
  DimensionBar,
  EmptyState,
  RecessedSearchInput,
  SpecularButton,
  StatusMark,
  StatusPill,
} from '../ui/Primitives';

interface AnalyticsViewProps {
  state: AppState;
  selectedClassId: string;
  initialQuery?: string;
  initialKpId?: string;
  initialStudentId?: string;
  onAddNote: (studentId: string, text: string) => void;
  onTriggerNudge: (studentId: string) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  state,
  selectedClassId,
  initialQuery = '',
  initialKpId = 'all',
  initialStudentId = null,
  onAddNote,
  onTriggerNudge,
}) => {
  const [search, setSearch] = useState(initialQuery);
  const [riskFilter, setRiskFilter] = useState<'all' | 'high_risk' | 'watch' | 'safe'>('all');
  const [kpFilter, setKpFilter] = useState<string>(initialKpId);
  const [drawerStudentId, setDrawerStudentId] = useState<string | null>(initialStudentId);
  const [noteInput, setNoteInput] = useState('');
  const [nudgedId, setNudgedId] = useState<string | null>(null);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.students.filter((st) => {
      if (selectedClassId !== 'all' && st.classId !== selectedClassId) return false;
      if (riskFilter !== 'all' && st.riskLevel !== riskFilter) return false;
      if (kpFilter !== 'all' && !st.wrongKpIds.includes(kpFilter)) return false;
      if (q) {
        const hay = `${st.name} ${st.studentNo} ${st.major} ${st.aiDiagnosis} ${st.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.students, selectedClassId, riskFilter, kpFilter, search]);

  const drawerStudent: StudentProfile | null = useMemo(
    () => state.students.find((s) => s.id === drawerStudentId) || null,
    [state.students, drawerStudentId]
  );

  const handleSaveNote = () => {
    if (!drawerStudent || !noteInput.trim()) return;
    onAddNote(drawerStudent.id, noteInput.trim());
    setNoteInput('');
  };

  const handleNudge = (id: string) => {
    onTriggerNudge(id);
    setNudgedId(id);
    window.setTimeout(() => setNudgedId((cur) => (cur === id ? null : cur)), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Header Row with Side-by-Side In-Page Search + Filters (Doc B P0-2) */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.015em]">学情矩阵与证据链</h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
            点击任一学生展开原始作业与微测证据依据，避免盲信黑盒分数
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <RecessedSearchInput
            value={search}
            onChange={setSearch}
            placeholder="搜姓名、学号、错点诊断…"
            className="w-[260px]"
          />
          <select
            aria-label="按状态筛选"
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as 'all' | 'high_risk' | 'watch' | 'safe')}
            className="h-9 px-3 rounded-[8px] surface-recessed text-[13px] outline-none cursor-pointer"
          >
            <option value="all" className="bg-[var(--l2-elevated)]">全部状态</option>
            <option value="high_risk" className="bg-[var(--l2-elevated)]">重点关注</option>
            <option value="watch" className="bg-[var(--l2-elevated)]">有思路 / 待巩固</option>
            <option value="safe" className="bg-[var(--l2-elevated)]">已解决 / 稳健</option>
          </select>
          <select
            aria-label="按错题知识点筛选"
            value={kpFilter}
            onChange={(e) => setKpFilter(e.target.value)}
            className="h-9 px-3 rounded-[8px] surface-recessed text-[13px] outline-none cursor-pointer"
          >
            <option value="all" className="bg-[var(--l2-elevated)]">全部知识点</option>
            {state.knowledgePoints.map((kp) => (
              <option key={kp.id} value={kp.id} className="bg-[var(--l2-elevated)]">
                错题含：{kp.shortLabel}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Student x Knowledge Point Matrix Table */}
      {filteredStudents.length === 0 ? (
        <EmptyState
          title="未找到匹配的学生学情记录"
          description="请尝试更换搜索关键词，或清空知识点与状态筛选条件。"
          action={
            <SpecularButton
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearch('');
                setRiskFilter('all');
                setKpFilter('all');
              }}
            >
              重置筛选
            </SpecularButton>
          }
        />
      ) : (
        <div className="surface-card overflow-x-auto">
          <table className="hairline-table">
            <thead>
              <tr>
                <th className="w-[170px]">学生 / 班级</th>
                {state.knowledgePoints.map((kp) => (
                  <th key={kp.id} className="text-center whitespace-nowrap">
                    {kp.shortLabel}
                  </th>
                ))}
                <th>状态</th>
                <th className="text-right">证据</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.map((st) => {
                const cls = state.classes.find((c) => c.id === st.classId);
                return (
                  <tr
                    key={st.id}
                    onClick={() => setDrawerStudentId(st.id)}
                    className="cursor-pointer"
                  >
                    <td>
                      <div className="font-medium text-[var(--text-primary)]">{st.name}</div>
                      <div className="text-[11.5px] text-[var(--text-muted)]">
                        {cls?.name || st.major} · <span className="font-mono-num">{st.studentNo}</span>
                      </div>
                    </td>
                    {state.knowledgePoints.map((kp) => {
                      const score = st.mastery[kp.id] ?? 0;
                      const hasWrong = st.wrongKpIds.includes(kp.id);
                      const cellTone =
                        score < 60
                          ? 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
                          : hasWrong || score < 75
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                          : 'bg-[var(--neutral-soft)] border-[var(--border)] text-[var(--text-secondary)]';
                      return (
                        <td key={kp.id} className="text-center">
                          <span
                            className={`inline-flex items-center justify-center w-11 h-7 rounded-[6px] border font-mono-num text-[12px] font-medium ${cellTone}`}
                          >
                            {score}
                          </span>
                        </td>
                      );
                    })}
                    <td>
                      <StatusPill
                        label={
                          st.riskLevel === 'high_risk'
                            ? '重点关注'
                            : st.riskLevel === 'watch'
                            ? '有思路'
                            : '已解决'
                        }
                        tone={
                          st.riskLevel === 'high_risk' ? 'danger' : st.riskLevel === 'watch' ? 'warn' : 'positive'
                        }
                      />
                    </td>
                    <td className="text-right">
                      <span className="inline-flex items-center gap-1 text-[12.5px] text-[var(--accent)]">
                        <FileSearch size={14} strokeWidth={1.6} />
                        <span>{st.evidenceLogs.length} 条</span>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Adaptive-KG Style Clickable Evidence Chain Drawer */}
      {drawerStudent && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex justify-end"
          onClick={() => setDrawerStudentId(null)}
          role="dialog"
          aria-modal="true"
          aria-label="学生证据链详情"
        >
          <div
            className="surface-elevated view-enter w-[480px] h-full rounded-none rounded-l-[14px] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-14 px-5 border-b border-[var(--border)] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <h2 className="text-[16px] font-semibold truncate">{drawerStudent.name}</h2>
                <span className="font-mono-num text-[12px] text-[var(--text-muted)]">{drawerStudent.studentNo}</span>
                <StatusPill
                  label={
                    drawerStudent.riskLevel === 'high_risk'
                      ? '重点关注'
                      : drawerStudent.riskLevel === 'watch'
                      ? '有思路'
                      : '已解决'
                  }
                  tone={
                    drawerStudent.riskLevel === 'high_risk'
                      ? 'danger'
                      : drawerStudent.riskLevel === 'watch'
                      ? 'warn'
                      : 'positive'
                  }
                />
              </div>
              <button
                type="button"
                onClick={() => setDrawerStudentId(null)}
                aria-label="关闭抽屉"
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--neutral-soft)] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {/* AI Diagnosis + Quick Action */}
              <div className="pb-4 border-b border-[var(--border)]">
                <div className="text-[12px] text-[var(--text-muted)] mb-1">智能诊断结论</div>
                <p className="text-[13.5px] text-[var(--text-primary)] leading-relaxed">
                  {drawerStudent.aiDiagnosis}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <SpecularButton
                    variant="primary"
                    size="sm"
                    onClick={() => handleNudge(drawerStudent.id)}
                  >
                    {nudgedId === drawerStudent.id ? (
                      <>
                        <StatusMark size={14} />
                        <span>已发送拆解提醒</span>
                      </>
                    ) : (
                      <span>发送帮扶提醒</span>
                    )}
                  </SpecularButton>
                  <span className="text-[12px] text-[var(--text-muted)]">
                    累计已提醒 {drawerStudent.nudgeCount} 次
                  </span>
                </div>
              </div>

              {/* Evidence Chain (Adaptive-KG Style) */}
              <div>
                <div className="text-[12.5px] font-semibold text-[var(--text-primary)] mb-2.5">
                  原始依据与证据链（{drawerStudent.evidenceLogs.length}）
                </div>
                <div className="space-y-2.5">
                  {drawerStudent.evidenceLogs.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-[10px] p-3 bg-[var(--l4-recessed)] border border-[var(--border)]"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <StatusPill
                            label={ev.sourceType}
                            tone={ev.sourceType === '预警' ? 'danger' : 'accent'}
                          />
                          <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                            {ev.title}
                          </span>
                        </div>
                        <span className="font-mono-num text-[11px] text-[var(--text-muted)] shrink-0">
                          {ev.date}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">{ev.excerpt}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Individual Mastery Dimensions */}
              <div className="pt-2 border-t border-[var(--border)]">
                <div className="text-[12.5px] font-semibold text-[var(--text-primary)] mb-1">各知识点掌握度</div>
                <div className="divide-y divide-[var(--border)]">
                  {state.knowledgePoints.map((kp) => (
                    <DimensionBar
                      key={kp.id}
                      title={kp.title}
                      valueLabel={`${drawerStudent.mastery[kp.id] ?? 0}%`}
                      percent={drawerStudent.mastery[kp.id] ?? 0}
                    />
                  ))}
                </div>
              </div>

              {/* Private Teacher Notes */}
              <div className="pt-3 border-t border-[var(--border)]">
                <div className="text-[12.5px] font-semibold text-[var(--text-primary)] mb-2">教师私密跟进备注</div>
                <div className="space-y-2 mb-3">
                  {drawerStudent.privateNotes.length === 0 ? (
                    <p className="text-[12.5px] text-[var(--text-muted)]">暂无备注，可在下方记录面谈或作业情况。</p>
                  ) : (
                    drawerStudent.privateNotes.map((n) => (
                      <div key={n.id} className="text-[12.5px] py-2 border-b border-[var(--border)]">
                        <span className="font-mono-num text-[11px] text-[var(--text-muted)] mr-2">{n.date}</span>
                        <span className="text-[var(--text-primary)]">{n.text}</span>
                      </div>
                    ))
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveNote()}
                    placeholder="添加一条仅自己可见的跟进备注…"
                    className="surface-recessed flex-1 h-9 px-3 text-[13px] outline-none placeholder:text-[var(--text-muted)]"
                  />
                  <SpecularButton variant="secondary" size="sm" onClick={handleSaveNote} disabled={!noteInput.trim()}>
                    <Plus size={14} />
                    <span>记录</span>
                  </SpecularButton>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
