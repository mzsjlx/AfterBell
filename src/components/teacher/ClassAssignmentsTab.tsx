import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  FilePlus2,
  FileText,
  FlaskConical,
  Plus,
  X,
} from 'lucide-react';
import { TEACHER_ASSET_BASE } from './TeacherEditorialAssets';

interface ClassAssignmentsTabProps {
  onStartGrading: (studentName: string) => void;
  onViewGradeFeedback: () => void;
}

interface TaskQueueItem {
  id: string;
  mode: 'homework' | 'exam';
  title: string;
  badge?: { label: string; tone: 'draft' | 'ended' };
  icon: 'doc' | 'flask';
  assigned: number;
  unsubmitted: number;
  pending: number;
  feedback: number;
}

const INITIAL_TASKS: TaskQueueItem[] = [
  {
    id: 'tsk-ch4',
    mode: 'homework',
    title: '第四章课后作业',
    icon: 'doc',
    assigned: 42,
    unsubmitted: 8,
    pending: 8,
    feedback: 26,
  },
  {
    id: 'tsk-ch6',
    mode: 'homework',
    title: '一阶电路练习',
    badge: { label: '草稿', tone: 'draft' },
    icon: 'doc',
    assigned: 42,
    unsubmitted: 42,
    pending: 0,
    feedback: 0,
  },
  {
    id: 'tsk-quiz',
    mode: 'homework',
    title: '等效电路测验',
    badge: { label: '已结束', tone: 'ended' },
    icon: 'flask',
    assigned: 42,
    unsubmitted: 0,
    pending: 0,
    feedback: 42,
  },
  {
    id: 'tsk-mid',
    mode: 'exam',
    title: '期中闭卷测试（电路原理）',
    badge: { label: '已结束', tone: 'ended' },
    icon: 'doc',
    assigned: 42,
    unsubmitted: 0,
    pending: 2,
    feedback: 40,
  },
];

export const ClassAssignmentsTab: React.FC<ClassAssignmentsTabProps> = ({
  onStartGrading,
  onViewGradeFeedback,
}) => {
  const [mode, setMode] = useState<'homework' | 'exam'>('homework');
  const [tasks, setTasks] = useState<TaskQueueItem[]>(INITIAL_TASKS);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('tsk-ch4');
  const [createModal, setCreateModal] = useState<'homework' | 'exam' | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('第五章正弦稳态预习作业');
  const [toast, setToast] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  const visibleQueue = tasks.filter((t) => (mode === 'homework' ? t.mode === 'homework' : t.mode === 'exam'));
  const activeTask = visibleQueue.find((t) => t.id === selectedTaskId) || visibleQueue[0] || tasks[0];
  const submitted = activeTask.assigned - activeTask.unsubmitted;
  const submitPct = Math.round((submitted / Math.max(1, activeTask.assigned)) * 100);

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || !createModal) return;
    const item: TaskQueueItem = {
      id: `tsk-${Date.now()}`,
      mode: createModal,
      title: newTaskTitle.trim(),
      badge: { label: '草稿', tone: 'draft' },
      icon: 'doc',
      assigned: 42,
      unsubmitted: 42,
      pending: 0,
      feedback: 0,
    };
    setTasks((prev) => [item, ...prev]);
    setMode(createModal);
    setSelectedTaskId(item.id);
    setCreateModal(null);
    triggerToast(`已创建${createModal === 'homework' ? '作业' : '考试'}「${item.title}」`);
  };

  return (
    <div className="flex flex-col min-h-full relative">
      {toast && (
        <div className="fixed top-5 right-8 z-50 px-4 py-2 rounded-full bg-[#1C1F36]/92 text-white text-[13px] shadow-lg view-enter pointer-events-none">
          {toast}
        </div>
      )}

      {/* ================================================================= */}
      {/* HERO BAND: 作业与考试 + 作业|考试 TOGGLE + FIRST TEACHING BUILDING */}
      {/* ================================================================= */}
      <section className="relative min-h-[158px] xl:min-h-[172px] w-full flex items-center overflow-hidden">
        <div className="pointer-events-none select-none absolute right-0 top-0 bottom-0 w-[56%] xl:w-[58%] max-w-[740px] overflow-hidden">
          <img
            src={`${TEACHER_ASSET_BASE}/hero-campus-tall.png`}
            alt="第一教学楼"
            className="w-full h-full object-cover object-left select-none"
            draggable={false}
          />
        </div>

        <div className="relative z-10 pl-8 xl:pl-10 py-5">
          <h1 className="teacher-editorial-serif text-[40px] xl:text-[44px] font-bold text-[#181B32] leading-[1.08] tracking-[0.02em]">
            作业与考试
          </h1>
          <div
            aria-hidden="true"
            className="mt-2.5 w-[52px] h-[2.5px] rounded-full"
            style={{
              background: 'linear-gradient(90deg, #F3B87B 0%, #DBB2D9 52%, #8C94F4 100%)',
            }}
          />

          <div className="mt-5 flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => {
                setMode('homework');
                setSelectedTaskId('tsk-ch4');
              }}
              className={`h-[34px] px-5 rounded-full text-[15px] cursor-pointer transition-colors ${
                mode === 'homework'
                  ? 'bg-[#E5E3FA] text-[#4C44AF] font-semibold'
                  : 'text-[#55586E] hover:text-[#181B32]'
              }`}
            >
              作业
            </button>
            <span aria-hidden="true" className="w-px h-4 bg-[#DAD8E4]" />
            <button
              type="button"
              onClick={() => {
                setMode('exam');
                const firstExam = tasks.find((t) => t.mode === 'exam');
                if (firstExam) setSelectedTaskId(firstExam.id);
              }}
              className={`h-[34px] px-4 rounded-full text-[15px] cursor-pointer transition-colors ${
                mode === 'exam'
                  ? 'bg-[#E5E3FA] text-[#4C44AF] font-semibold'
                  : 'text-[#55586E] hover:text-[#181B32]'
              }`}
            >
              考试
            </button>
          </div>
        </div>
      </section>

      <div className="mx-8 xl:mx-10 border-t border-[#EFECEB]" />

      {/* ================================================================= */}
      {/* MAIN SPLIT: LEFT TASK QUEUE | RIGHT TASK PROGRESS & PENDING LIST   */}
      {/* ================================================================= */}
      <section className="flex-1 px-8 xl:px-10 pt-5 pb-6 grid grid-cols-12 gap-7 xl:gap-8 items-start">
        {/* LEFT COLUMN: 任务队列 */}
        <aside className="col-span-12 lg:col-span-3">
          <h2 className="teacher-editorial-serif text-[20px] font-bold text-[#181B32]">任务队列</h2>
          <div className="mt-4 space-y-2">
            {visibleQueue.map((t) => {
              const active = activeTask.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTaskId(t.id)}
                  className={`relative w-full py-2.5 px-3 rounded-[10px] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                    active ? 'bg-[#EFEDFB] text-[#181B32] font-semibold' : 'text-[#35384D] hover:bg-[#F5F3FA]'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-[6px] bottom-[6px] w-[3.5px] rounded-r-full bg-[#6659E6]"
                    />
                  )}
                  <span className="inline-flex items-center gap-2.5 min-w-0 text-[14.5px]">
                    {t.icon === 'flask' ? (
                      <FlaskConical size={16.5} strokeWidth={1.6} className="text-[#5C5F73] shrink-0" />
                    ) : (
                      <FileText
                        size={16.5}
                        strokeWidth={1.6}
                        className={active ? 'text-[#5B4EE0] shrink-0' : 'text-[#5C5F73] shrink-0'}
                      />
                    )}
                    <span className="truncate">{t.title}</span>
                  </span>

                  {active ? (
                    <ChevronRight size={15} className="text-[#5B4EE0] shrink-0" />
                  ) : t.badge ? (
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-[6px] text-[11.5px] font-medium ${
                        t.badge.tone === 'draft'
                          ? 'bg-[#FDF0DE] text-[#9E6B33]'
                          : 'bg-[#EFEFF5] text-[#7D8094]'
                      }`}
                    >
                      {t.badge.label}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </aside>

        {/* RIGHT COLUMN: ACTIVE TASK DETAIL + STEPPER + HANDWRITTEN QUEUE */}
        <div className="col-span-12 lg:col-span-9">
          {/* Task Title + Action Buttons */}
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <h2 className="teacher-editorial-serif text-[27px] xl:text-[29px] font-bold text-[#181B32] leading-tight">
              {activeTask.title}
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setNewTaskTitle('第五章正弦稳态课后作业');
                  setCreateModal('homework');
                }}
                className="h-[36px] px-4.5 rounded-full bg-[#FDEBD6] hover:bg-[#FCE2C4] text-[#2F2722] text-[14px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus size={15} strokeWidth={2} />
                <span>发布作业</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewTaskTitle('第四章等效电路阶段测验');
                  setCreateModal('exam');
                }}
                className="h-[36px] px-4.5 rounded-full bg-[#ECEAFD] hover:bg-[#E1DEFA] text-[#4740B0] text-[14px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <FilePlus2 size={15} strokeWidth={1.75} />
                <span>创建考试</span>
              </button>
            </div>
          </div>

          {/* Overview Strip: Handwritten Notebook Cover + 4-Stage Stepper + Progress Bar */}
          <div className="mt-4.5 grid grid-cols-12 gap-6 items-center">
            {/* Warm Photorealistic Handwritten Notebook Cover */}
            <div className="col-span-12 sm:col-span-4">
              <img
                src={`${TEACHER_ASSET_BASE}/hw-notebook-cover.png`}
                alt="第四章课后作业手写笔记"
                className="w-full h-[142px] xl:h-[150px] rounded-[14px] object-cover shadow-[0_10px_24px_-14px_rgba(58,52,100,0.26)] select-none"
                draggable={false}
              />
            </div>

            {/* 4-Stage Milestone Stepper + Live Submission Bar */}
            <div className="col-span-12 sm:col-span-8 flex flex-col justify-between">
              <div className="relative grid grid-cols-4 text-center pt-1">
                {/* Connecting horizontal progress line behind stepper dots */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[12.5%] right-[12.5%] top-[13px] h-[1.5px] bg-[#D5D1EC]"
                />

                {/* Stage 1: 已布置 */}
                <div className="relative z-10 flex flex-col items-center">
                  <span className="w-[22px] h-[22px] rounded-full bg-[#F5F4FC] border border-[#968EEB] flex items-center justify-center text-[#6659E6]">
                    <Check size={12.5} strokeWidth={2.4} />
                  </span>
                  <span className="mt-2.5 text-[14px] text-[#55586E]">已布置</span>
                  <div className="mt-1 flex items-baseline justify-center">
                    <span className="text-[28px] font-bold text-[#181B32] tabular-nums leading-none">
                      {activeTask.assigned}
                    </span>
                    <span className="text-[14.5px] font-medium text-[#2A2D42] ml-0.5">人</span>
                  </div>
                </div>

                {/* Stage 2: 未提交 */}
                <div className="relative z-10 flex flex-col items-center">
                  <span className="w-[22px] h-[22px] rounded-full bg-white border border-[#C9C6DF]" />
                  <span className="mt-2.5 text-[14px] text-[#55586E]">未提交</span>
                  <div className="mt-1 flex items-baseline justify-center">
                    <span className="text-[28px] font-bold text-[#181B32] tabular-nums leading-none">
                      {activeTask.unsubmitted}
                    </span>
                    <span className="text-[14.5px] font-medium text-[#2A2D42] ml-0.5">人</span>
                  </div>
                </div>

                {/* Stage 3: 待批阅 (Active Violet Ring + Apricot Highlight Label) */}
                <div className="relative z-10 flex flex-col items-center">
                  <span className="w-[22px] h-[22px] rounded-full bg-white border-[1.8px] border-[#6659E6] flex items-center justify-center shadow-[0_0_0_3px_rgba(102,89,230,0.12)]">
                    <span className="w-[10px] h-[10px] rounded-full bg-[#6659E6]" />
                  </span>
                  <span className="mt-2 px-2.5 py-0.5 rounded-[7px] bg-[#FDECD8] text-[#4E3822] text-[13.5px] font-medium">
                    待批阅
                  </span>
                  <div className="mt-1 flex items-baseline justify-center">
                    <span className="text-[28px] font-bold text-[#181B32] tabular-nums leading-none">
                      {activeTask.pending}
                    </span>
                    <span className="text-[14.5px] font-medium text-[#2A2D42] ml-0.5">份</span>
                  </div>
                </div>

                {/* Stage 4: 已反馈 */}
                <div className="relative z-10 flex flex-col items-center">
                  <span className="w-[22px] h-[22px] rounded-full bg-[#F5F4FC] border border-[#968EEB] flex items-center justify-center text-[#6659E6]">
                    <Check size={12.5} strokeWidth={2.4} />
                  </span>
                  <span className="mt-2.5 text-[14px] text-[#55586E]">已反馈</span>
                  <div className="mt-1 flex items-baseline justify-center">
                    <span className="text-[28px] font-bold text-[#181B32] tabular-nums leading-none">
                      {activeTask.feedback}
                    </span>
                    <span className="text-[14.5px] font-medium text-[#2A2D42] ml-0.5">份</span>
                  </div>
                </div>
              </div>

              {/* Submission Progress Bar + Grade Feedback Link */}
              <div className="mt-5 flex items-center gap-4">
                <span className="text-[14.5px] font-medium text-[#22253A] tabular-nums shrink-0">
                  已提交 {submitted} / {activeTask.assigned}
                </span>
                <div className="flex-1 h-[10px] rounded-full bg-[#EAE8F5] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${submitPct}%`,
                      background: 'linear-gradient(90deg, #ABA3F6 0%, #7C70EE 100%)',
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={onViewGradeFeedback}
                  className="text-[14.5px] font-medium text-[#524AD6] hover:text-[#3A33B6] inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                >
                  <span>查看成绩反馈</span>
                  <ArrowUpRight size={15} strokeWidth={1.85} />
                </button>
              </div>
            </div>
          </div>

          <div className="my-5 border-t border-[#EFECEB]" />

          {/* Pending Review Handwritten Queue */}
          <div>
            <div className="flex items-center gap-2.5">
              <span aria-hidden="true" className="w-[3.5px] h-[19px] rounded-full bg-[#6659E6] inline-block" />
              <h3 className="teacher-editorial-serif text-[20px] xl:text-[21px] font-bold text-[#181B32]">
                待批阅（{activeTask.pending}份）
              </h3>
            </div>

            <div className="mt-3.5 space-y-3">
              {[
                {
                  name: '林清晏',
                  time: '14:32',
                  previewImg: `${TEACHER_ASSET_BASE}/hw-preview-lin.png`,
                },
                {
                  name: '沈知行',
                  time: '14:25',
                  previewImg: `${TEACHER_ASSET_BASE}/hw-preview-shen.png`,
                },
              ].map((item) => (
                <div
                  key={item.name}
                  className="py-2 flex items-center justify-between gap-4 border-b border-[#F2F0F7] last:border-b-0"
                >
                  {/* Student Identity */}
                  <div className="flex items-center gap-3 w-[112px] shrink-0">
                    <FileText size={20} strokeWidth={1.55} className="text-[#5C5F73] shrink-0" />
                    <div className="leading-tight">
                      <div className="text-[15.5px] font-semibold text-[#181B32]">{item.name}</div>
                      <div className="text-[13px] text-[#7D8094] tabular-nums mt-0.5">{item.time}</div>
                    </div>
                  </div>

                  {/* Authentic Warm-Parchment Handwritten Solution Preview Strip */}
                  <div className="flex-1 min-w-0 flex justify-center">
                    <img
                      src={item.previewImg}
                      alt={`${item.name} 手写解题过程`}
                      className="h-[54px] xl:h-[58px] w-full max-w-[430px] rounded-[9px] object-cover object-left border border-[#EFE3D6] select-none"
                      draggable={false}
                    />
                  </div>

                  {/* Start Grading Action Pill */}
                  <button
                    type="button"
                    onClick={() => onStartGrading(item.name)}
                    className="h-[36px] px-4.5 rounded-[10px] bg-[#E8E6FC] hover:bg-[#DDD9FA] text-[#4740B0] text-[14px] font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                  >
                    <span>开始批阅</span>
                    <ArrowRight size={14.5} strokeWidth={1.9} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Create Homework / Exam Modal */}
      {createModal && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setCreateModal(null)}
        >
          <form
            onSubmit={handleCreateTask}
            className="surface-elevated view-enter w-full max-w-[440px] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
              <h3 className="teacher-editorial-serif text-[19px] font-bold text-[#181B32]">
                {createModal === 'homework' ? '发布新作业' : '创建课堂考试'}
              </h3>
              <button
                type="button"
                onClick={() => setCreateModal(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-[#52556B]">任务名称</label>
              <input
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                className="w-full h-10 px-3.5 rounded-[10px] border border-[#E2E0EC] bg-white text-[14px] outline-none focus:border-[#6659E6]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateModal(null)}
                className="h-9 px-4 rounded-full border border-[#E4E2EC] text-[13px] text-[#4E5166] cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-full bg-[#6659E6] text-white text-[13px] font-medium cursor-pointer"
              >
                确认创建
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
