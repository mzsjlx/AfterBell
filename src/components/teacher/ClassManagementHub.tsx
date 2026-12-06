import React, { useMemo, useState } from 'react';
import { Bell, Search } from 'lucide-react';
import { AppState, TeacherNavKey } from '../../types';
import { ClassAnalyticsTab } from './ClassAnalyticsTab';
import { ClassGradesTab } from './ClassGradesTab';
import { ClassMaterialsTab } from './ClassMaterialsTab';
import { ClassAssignmentsTab } from './ClassAssignmentsTab';
import { WorkbenchView } from './WorkbenchView';

export type ClassHubTabKey = 'students' | 'attendance' | 'materials' | 'assignments' | 'grades' | 'analytics';

interface ClassManagementHubProps {
  state: AppState;
  activeTab: ClassHubTabKey;
  onChangeTab: (tab: ClassHubTabKey) => void;
  selectedClassId: string;
  onSelectClassId: (id: string) => void;
  onNavigate: (nav: TeacherNavKey, extra?: { kpId?: string; studentId?: string; prompt?: string }) => void;
  onApproveDraft: (draftId: string) => void;
  onDiscardDraft: (draftId: string) => void;
  onRerunDailyJob: () => void;
  onTriggerNudge: (studentId: string) => void;
}

const CLASS_TABS: { key: ClassHubTabKey; label: string }[] = [
  { key: 'students', label: '学生名单' },
  { key: 'attendance', label: '考勤与课堂' },
  { key: 'materials', label: '班级资料' },
  { key: 'assignments', label: '作业与考试' },
  { key: 'grades', label: '成绩管理' },
  { key: 'analytics', label: '学情分析' },
];

export const ClassManagementHub: React.FC<ClassManagementHubProps> = ({
  state,
  activeTab,
  onChangeTab,
  selectedClassId,
  onSelectClassId,
  onNavigate,
  onApproveDraft,
  onDiscardDraft,
  onRerunDailyJob,
  onTriggerNudge,
}) => {
  const [studentSearch, setStudentSearch] = useState('');
  const [nudgeToast, setNudgeToast] = useState<string | null>(null);

  const classLabel = useMemo(() => {
    const found = state.classes.find((c) => c.id === selectedClassId);
    return found ? found.name.replace(/\s+/g, '') : '电气2401班';
  }, [state.classes, selectedClassId]);

  const roster = useMemo(() => {
    const base =
      selectedClassId === 'all' ? state.students : state.students.filter((s) => s.classId === selectedClassId);
    if (!studentSearch.trim()) return base;
    return base.filter((s) => s.name.includes(studentSearch.trim()) || s.studentNo.includes(studentSearch.trim()));
  }, [state.students, selectedClassId, studentSearch]);

  return (
    <div className="min-h-full w-full flex flex-col">
      {nudgeToast && (
        <div className="fixed top-5 right-8 z-50 px-4 py-2 rounded-full bg-[#1C1F36]/92 text-white text-[13px] shadow-lg view-enter pointer-events-none">
          {nudgeToast}
        </div>
      )}

      {/* ================================================================= */}
      {/* SHARED EDITORIAL BREADCRUMB & 6-TAB UNDERLINE BAR (EXACT MOCKUPS) */}
      {/* ================================================================= */}
      <header className="shrink-0 bg-[#FBF9FC]/85 border-b border-[#EFECEB]">
        {/* Row 1: Breadcrumb | Semester */}
        <div className="px-8 xl:px-10 pt-4 pb-2.5 flex items-center justify-between gap-4 text-[13.5px]">
          <div className="flex items-center gap-2.5 text-[#75788C] flex-wrap">
            <button
              type="button"
              onClick={() => onNavigate('workbench')}
              className="hover:text-[#5B4EE0] cursor-pointer transition-colors"
            >
              教学管理
            </button>
            <span className="text-[#C5C3D2]">/</span>
            <span>我的课程</span>
            <span className="text-[#C5C3D2]">/</span>
            <span>{state.opsConfig.courseTitle}</span>
            <span className="text-[#C5C3D2]">/</span>
            <span className={activeTab === 'grades' ? 'text-[#5C5F73]' : 'text-[#181B32] font-semibold'}>
              {classLabel}
            </span>
            {activeTab === 'grades' && (
              <>
                <span className="text-[#C5C3D2]">/</span>
                <span className="text-[#181B32] font-semibold">成绩管理</span>
              </>
            )}
          </div>

          <span className="text-[13px] text-[#75788C] tabular-nums shrink-0">2026–2027 学年第一学期</span>
        </div>

        {/* Row 2: 6 Horizontal Sub-Tabs */}
        <nav className="px-8 xl:px-10 flex items-center gap-8 xl:gap-10" aria-label="班级管理标签页">
          {CLASS_TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => onChangeTab(t.key)}
                className={`relative py-3 text-[15px] cursor-pointer transition-colors whitespace-nowrap ${
                  active ? 'text-[#524AD6] font-semibold' : 'text-[#5C5F73] hover:text-[#181B32] font-normal'
                }`}
              >
                <span>{t.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 bottom-0 h-[2.5px] rounded-t-full bg-[#6659E6]"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* ================================================================= */}
      {/* ACTIVE TAB VIEWPORT                                               */}
      {/* ================================================================= */}
      <div className="flex-1 flex flex-col">
        {activeTab === 'analytics' && (
          <ClassAnalyticsTab
            onCreateExercise={(prompt) => onNavigate('ai_assistant', { prompt })}
          />
        )}

        {activeTab === 'grades' && <ClassGradesTab />}

        {activeTab === 'materials' && <ClassMaterialsTab />}

        {activeTab === 'assignments' && (
          <ClassAssignmentsTab
            onStartGrading={(studentName) => {
              const sub = state.submissions.find((s) => s.studentName === studentName);
              onNavigate('grading', { studentId: sub?.id });
            }}
            onViewGradeFeedback={() => onChangeTab('grades')}
          />
        )}

        {activeTab === 'attendance' && (
          <WorkbenchView
            state={state}
            selectedClassId={selectedClassId}
            onSelectClassId={onSelectClassId}
            onNavigate={(nav, extra) => {
              if (nav === 'grading') {
                onChangeTab('assignments');
                return;
              }
              if (nav === 'analytics') {
                onChangeTab('analytics');
                return;
              }
              onNavigate(nav, extra);
            }}
            onApproveDraft={onApproveDraft}
            onDiscardDraft={onDiscardDraft}
            onRerunDailyJob={onRerunDailyJob}
          />
        )}

        {activeTab === 'students' && (
          <div className="px-8 xl:px-10 pt-7 pb-8 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h1 className="teacher-editorial-serif text-[34px] font-bold text-[#181B32] leading-none">
                  学生名单
                </h1>
                <p className="text-[14px] text-[#66697E] mt-2">
                  {classLabel} · 在籍 42 人（重点关注 {roster.filter((s) => s.riskLevel === 'high_risk').length} 人）
                </p>
              </div>
              <div className="w-[260px] pb-2 border-b border-[#D6D4E0] flex items-center gap-2">
                <Search size={16} className="text-[#787B90]" />
                <input
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="搜索学生姓名或学号"
                  className="w-full bg-transparent text-[14px] outline-none"
                />
              </div>
            </div>

            <table className="w-full border-collapse text-[14.5px]">
              <thead>
                <tr className="border-b border-[#ECEAEF] text-[#22253A]">
                  <th className="pb-3 text-left font-semibold">学生</th>
                  <th className="pb-3 text-center font-semibold">学情状态</th>
                  <th className="pb-3 text-center font-semibold">预测掌握度</th>
                  <th className="pb-3 text-center font-semibold">薄弱环节</th>
                  <th className="pb-3 text-right font-semibold">跟进操作</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((stu) => (
                  <tr key={stu.id} className="border-b border-[#F1EFF6] hover:bg-white/60">
                    <td className="py-3.5">
                      <div className="font-semibold text-[#181B32]">{stu.name}</div>
                      <div className="text-[12.5px] text-[#7D8094] tabular-nums">{stu.studentNo}</div>
                    </td>
                    <td className="py-3.5 text-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[12px] font-medium ${
                          stu.riskLevel === 'high_risk'
                            ? 'bg-[#FDECD8] text-[#B77130]'
                            : stu.riskLevel === 'watch'
                            ? 'bg-[#ECEAFD] text-[#4C44B6]'
                            : 'bg-[#E5F4EC] text-[#2F8B57]'
                        }`}
                      >
                        {stu.riskLevel === 'high_risk' ? '需巩固' : stu.riskLevel === 'watch' ? '稳步掌握' : '熟练'}
                      </span>
                    </td>
                    <td className="py-3.5 text-center font-semibold tabular-nums text-[#181B32]">
                      {stu.predictedGrade}%
                    </td>
                    <td className="py-3.5 text-center text-[#5C5F73]">
                      {state.knowledgePoints.find((k) => k.id === stu.wrongKpIds[0])?.shortLabel || stu.tags[0] || '稳步提升'}
                    </td>
                    <td className="py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          onTriggerNudge(stu.id);
                          setNudgeToast(`已向 ${stu.name} 发送定向学习提醒`);
                          window.setTimeout(() => setNudgeToast(null), 2200);
                        }}
                        className="inline-flex items-center gap-1 text-[#524AD6] hover:text-[#3A33B6] font-medium cursor-pointer"
                      >
                        <Bell size={13.5} />
                        <span>提醒跟进</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
