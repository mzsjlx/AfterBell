import React, { useMemo, useState } from 'react';
import { ClassMaterials } from '../shared/ClassMaterials';
import { sharedWith } from '../../services/materialLibrary';
import { ArrowLeft, ArrowRight, Calendar, GraduationCap, Users } from 'lucide-react';
import { AppState, TeacherNavKey } from '../../types';
import { SquircleIcon, SquircleTone } from '../ui/IconTiles';
import { DimensionBar, SpecularButton, SpotlightCard, StatusPill } from '../ui/Primitives';

interface ClassesViewProps {
  state: AppState;
  selectedClassId: string;
  onSelectGlobalClass: (id: string) => void;
  onNavigate: (nav: TeacherNavKey, extra?: { studentId?: string }) => void;
}

const ProgressRing: React.FC<{ value: number }> = ({ value }) => {
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (value / 100) * c;
  return (
    <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
      <svg width="56" height="56" className="-rotate-90">
        <circle cx="28" cy="28" r={r} stroke="var(--l4-recessed)" strokeWidth="5" fill="none" />
        <circle
          cx="28"
          cy="28"
          r={r}
          stroke="var(--accent)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          fill="none"
        />
      </svg>
      <span className="absolute font-mono-num text-[12px] font-semibold">{value}%</span>
    </div>
  );
};

export const ClassesView: React.FC<ClassesViewProps> = ({
  state,
  selectedClassId,
  onSelectGlobalClass,
  onNavigate,
}) => {
  const [detailClassId, setDetailClassId] = useState<string | null>(selectedClassId !== 'all' ? selectedClassId : null);

  const detailClass = useMemo(
    () => state.classes.find((c) => c.id === detailClassId) || null,
    [state.classes, detailClassId]
  );

  const classStudents = useMemo(
    () => (detailClass ? state.students.filter((s) => s.classId === detailClass.id) : []),
    [detailClass, state.students]
  );

  const classSubmissions = useMemo(
    () => (detailClass ? state.submissions.filter((s) => s.classId === detailClass.id) : []),
    [detailClass, state.submissions]
  );

  const tones: SquircleTone[] = ['copper', 'indigo', 'amber'];

  if (detailClass) {
    return (
      <div className="space-y-6 view-enter">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SpecularButton variant="secondary" size="sm" onClick={() => setDetailClassId(null)}>
              <ArrowLeft size={14} />
              <span>返回班级</span>
            </SpecularButton>
            <div>
              <h1 className="text-[22px] font-semibold">{detailClass.name}</h1>
              <p className="text-[12.5px] text-[var(--text-secondary)]">
                {detailClass.major} · {detailClass.nextLesson}（{detailClass.room}）
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <SpecularButton
              variant="secondary"
              size="sm"
              onClick={() => {
                onSelectGlobalClass(detailClass.id);
                onNavigate('analytics');
              }}
            >
              本班学情
            </SpecularButton>
            <SpecularButton
              variant="primary"
              size="sm"
              onClick={() => {
                onSelectGlobalClass(detailClass.id);
                onNavigate('grading');
              }}
            >
              本班初审
            </SpecularButton>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4">
          <SpotlightCard padding="p-4">
            <div className="text-[12px] text-[var(--text-muted)]">在读人数</div>
            <div className="font-mono-num text-[24px] font-semibold mt-1">{classStudents.length} 人</div>
          </SpotlightCard>
          <SpotlightCard padding="p-4">
            <div className="text-[12px] text-[var(--text-muted)]">本周作业率</div>
            <div className="font-mono-num text-[24px] font-semibold mt-1 text-[var(--positive)]">
              {detailClass.homeworkRate}%
            </div>
          </SpotlightCard>
          <SpotlightCard padding="p-4">
            <div className="text-[12px] text-[var(--text-muted)]">过程均分</div>
            <div className="font-mono-num text-[24px] font-semibold mt-1">{detailClass.avgScore} 分</div>
          </SpotlightCard>
          <SpotlightCard padding="p-4">
            <div className="text-[12px] text-[var(--text-muted)]">待审作业</div>
            <div className="font-mono-num text-[24px] font-semibold mt-1 text-[var(--accent)]">
              {classSubmissions.filter((s) => s.status === 'pending_review').length} 份
            </div>
          </SpotlightCard>
        </div>

        <ClassMaterials items={state.resources.filter(r => sharedWith(r, 'class', detailClass.id))}/>
        <div className="grid grid-cols-12 gap-5">
          <div className="col-span-6 surface-card p-5">
            <h2 className="text-[15.5px] font-semibold mb-2">本班知识点掌握度</h2>
            <div className="divide-y divide-[var(--border)]">
              {state.knowledgePoints.map((kp) => {
                const avg = classStudents.length
                  ? Math.round(classStudents.reduce((a, s) => a + (s.mastery[kp.id] ?? 0), 0) / classStudents.length)
                  : 0;
                const wrongs = classStudents.filter((s) => s.wrongKpIds.includes(kp.id)).length;
                return (
                  <DimensionBar
                    key={kp.id}
                    title={kp.shortLabel}
                    valueLabel={`${avg}%`}
                    delta={`${wrongs} 人错`}
                    percent={avg}
                  />
                );
              })}
            </div>
          </div>

          <div className="col-span-6 surface-card p-5">
            <h2 className="text-[15.5px] font-semibold mb-3">学生名单</h2>
            <table className="hairline-table">
              <thead>
                <tr>
                  <th>姓名</th>
                  <th>作业</th>
                  <th>均分</th>
                  <th>状态</th>
                  <th className="text-right">证据</th>
                </tr>
              </thead>
              <tbody>
                {classStudents.map((st) => (
                  <tr key={st.id}>
                    <td className="font-medium">{st.name}</td>
                    <td className="font-mono-num text-[12.5px]">{st.submittedCount}/2</td>
                    <td className="font-mono-num text-[12.5px] font-semibold">{st.predictedGrade}</td>
                    <td>
                      <StatusPill
                        label={st.riskLevel === 'high_risk' ? '重点关注' : st.riskLevel === 'watch' ? '有思路' : '已解决'}
                        tone={st.riskLevel === 'high_risk' ? 'danger' : st.riskLevel === 'watch' ? 'warn' : 'positive'}
                      />
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectGlobalClass(detailClass.id);
                          onNavigate('analytics', { studentId: st.id });
                        }}
                        className="text-[12px] text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        查看
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.015em]">班级管理</h1>
        <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
          共 {state.classes.length} 个平行班 · 点击卡片查看单班教学进度与名单
        </p>
      </div>

      <div className="grid grid-cols-3 gap-5">
        {state.classes.map((cls, idx) => {
          const students = state.students.filter((s) => s.classId === cls.id);
          const pending = state.submissions.filter((s) => s.classId === cls.id && s.status === 'pending_review').length;
          const highRisk = students.filter((s) => s.riskLevel === 'high_risk').length;
          return (
            <SpotlightCard
              key={cls.id}
              interactive
              onClick={() => {
                onSelectGlobalClass(cls.id);
                setDetailClassId(cls.id);
              }}
              padding="p-5"
              className="flex flex-col justify-between gap-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <SquircleIcon icon={idx === 0 ? GraduationCap : Users} tone={tones[idx % tones.length]} size="lg" />
                  <div className="min-w-0">
                    <h2 className="text-[16px] font-semibold truncate">{cls.name}</h2>
                    <p className="text-[12px] text-[var(--text-secondary)]">{cls.major}</p>
                  </div>
                </div>
                <ProgressRing value={cls.weekProgress} />
              </div>

              <div className="grid grid-cols-3 gap-2 py-3 rounded-[13px] bg-[var(--l4-recessed)] text-center">
                <div>
                  <div className="font-mono-num text-[17px] font-semibold">{students.length}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">人数</div>
                </div>
                <div>
                  <div className="font-mono-num text-[17px] font-semibold">{cls.avgScore}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">均分</div>
                </div>
                <div>
                  <div className="font-mono-num text-[17px] font-semibold text-[var(--accent)]">{pending + highRisk}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">待办</div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Calendar size={13} />
                  <span className="truncate">{cls.nextLesson}</span>
                </span>
                <span className="inline-flex items-center gap-0.5 text-[var(--accent)] font-medium shrink-0 ml-2">
                  <span>进入</span>
                  <ArrowRight size={13} />
                </span>
              </div>
            </SpotlightCard>
          );
        })}
      </div>
    </div>
  );
};
