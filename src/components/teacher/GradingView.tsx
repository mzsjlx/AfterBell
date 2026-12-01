import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCheck, RotateCcw } from 'lucide-react';
import { AppState, Submission } from '../../types';
import {
  DimensionBar,
  EmptyState,
  RecessedSearchInput,
  SpecularButton,
  StatusMark,
  StatusPill,
} from '../ui/Primitives';

interface GradingViewProps {
  state: AppState;
  selectedClassId: string;
  initialQuery?: string;
  initialSubmissionId?: string;
  onReviewSubmission: (id: string, status: 'approved' | 'needs_revision', comment: string) => void;
  onBatchApproveNormal: (classId: string) => void;
}

export const GradingView: React.FC<GradingViewProps> = ({
  state,
  selectedClassId,
  initialQuery = '',
  initialSubmissionId,
  onReviewSubmission,
  onBatchApproveNormal,
}) => {
  const [search, setSearch] = useState(initialQuery);
  const [flagFilter, setFlagFilter] = useState<'all' | 'flagged' | 'normal' | 'done'>('all');
  const [comment, setComment] = useState('');
  const [batchSuccess, setBatchSuccess] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.submissions.filter((sub) => {
      if (selectedClassId !== 'all' && sub.classId !== selectedClassId) return false;
      if (flagFilter === 'flagged' && sub.aiFlag === 'normal') return false;
      if (flagFilter === 'normal' && (sub.aiFlag !== 'normal' || sub.status !== 'pending_review')) return false;
      if (flagFilter === 'done' && sub.status === 'pending_review') return false;
      if (q) {
        const hay = `${sub.studentName} ${sub.studentNo} ${sub.aiSummary} ${sub.content} ${sub.aiFlagReason || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.submissions, selectedClassId, flagFilter, search]);

  const [selectedId, setSelectedId] = useState<string>(initialSubmissionId || filtered[0]?.id || '');

  const activeSub: Submission | null = useMemo(
    () => filtered.find((s) => s.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const normalPendingCount = filtered.filter((s) => s.status === 'pending_review' && s.aiFlag === 'normal').length;

  const flaggedQueue = filtered.filter((s) => s.status === 'pending_review' && s.aiFlag !== 'normal');
  const normalQueue = filtered.filter((s) => s.status === 'pending_review' && s.aiFlag === 'normal');
  const doneQueue = filtered.filter((s) => s.status !== 'pending_review');

  const handleBatch = () => {
    onBatchApproveNormal(selectedClassId);
    setBatchSuccess(true);
    window.setTimeout(() => setBatchSuccess(false), 1800);
  };

  const renderQueueRow = (sub: Submission) => {
    const active = activeSub?.id === sub.id;
    const cls = state.classes.find((c) => c.id === sub.classId);
    return (
      <button
        key={sub.id}
        type="button"
        onClick={() => {
          setSelectedId(sub.id);
          setComment(sub.teacherComment || '');
        }}
        className={`relative w-full text-left px-3.5 py-3 rounded-[10px] border transition-colors cursor-pointer ${
          active
            ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
            : 'bg-[var(--l4-recessed)] border-[var(--border)] hover:border-[var(--border-strong)]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">{sub.studentName}</span>
            <span className="text-[11px] text-[var(--text-muted)] truncate">{cls?.name}</span>
          </div>
          <span className="font-mono-num text-[13px] font-semibold text-[var(--text-primary)] shrink-0">
            {sub.aiScore}
          </span>
        </div>
        <p className="text-[12px] text-[var(--text-secondary)] truncate mt-1">{sub.aiSummary}</p>
        <div className="mt-2 flex items-center justify-between">
          <StatusPill
            label={
              sub.aiFlag !== 'normal'
                ? '重点关注'
                : sub.status === 'approved'
                ? '已解决'
                : sub.status === 'needs_revision'
                ? '待解答'
                : '有思路'
            }
            tone={
              sub.aiFlag !== 'normal'
                ? 'danger'
                : sub.status === 'approved'
                ? 'positive'
                : sub.status === 'needs_revision'
                ? 'accent'
                : 'warn'
            }
          />
          <span className="font-mono-num text-[11px] text-[var(--text-muted)]">{sub.submittedAt}</span>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Row with Side-by-Side In-Page Search + Filters + Batch Approve */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.015em]">作业初审</h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
            异常稿件置顶复核，常规高分稿件支持一键批量放行
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <RecessedSearchInput
            value={search}
            onChange={setSearch}
            placeholder="搜学生姓名、学号、评语…"
            className="w-[260px]"
          />
          <select
            aria-label="作业状态筛选"
            value={flagFilter}
            onChange={(e) => setFlagFilter(e.target.value as 'all' | 'flagged' | 'normal' | 'done')}
            className="h-9 px-3 rounded-[8px] surface-recessed text-[13px] outline-none cursor-pointer"
          >
            <option value="all" className="bg-[var(--l2-elevated)]">全部提交</option>
            <option value="flagged" className="bg-[var(--l2-elevated)]">仅异常预警</option>
            <option value="normal" className="bg-[var(--l2-elevated)]">待审常规稿</option>
            <option value="done" className="bg-[var(--l2-elevated)]">已完成批复</option>
          </select>
          <SpecularButton
            variant="primary"
            size="sm"
            disabled={normalPendingCount === 0}
            onClick={handleBatch}
          >
            {batchSuccess ? (
              <>
                <StatusMark size={14} />
                <span>已批量放行</span>
              </>
            ) : (
              <>
                <CheckCheck size={14} strokeWidth={1.6} />
                <span>批量放行（{normalPendingCount}）</span>
              </>
            )}
          </SpecularButton>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="没有匹配的作业提交记录"
          description="尝试清空搜索词或切换班级与状态筛选。"
          action={
            <SpecularButton
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearch('');
                setFlagFilter('all');
              }}
            >
              重置筛选
            </SpecularButton>
          }
        />
      ) : (
        <div className="grid grid-cols-12 gap-5 items-start">
          {/* Left Queue */}
          <div className="col-span-4 surface-card p-4 space-y-4 max-h-[calc(100dvh-210px)] overflow-y-auto">
            {flaggedQueue.length > 0 && (
              <div className="space-y-2">
                <div className="text-[12px] font-medium text-[var(--danger)] flex items-center gap-1.5">
                  <AlertTriangle size={13} strokeWidth={1.6} />
                  <span>异常优先复核（{flaggedQueue.length}）</span>
                </div>
                {flaggedQueue.map(renderQueueRow)}
              </div>
            )}
            {normalQueue.length > 0 && (
              <div className="space-y-2">
                <div className="text-[12px] font-medium text-[var(--text-secondary)]">
                  常规待审（{normalQueue.length}）
                </div>
                {normalQueue.map(renderQueueRow)}
              </div>
            )}
            {doneQueue.length > 0 && (
              <div className="space-y-2">
                <div className="text-[12px] font-medium text-[var(--text-muted)]">
                  已批复（{doneQueue.length}）
                </div>
                {doneQueue.map(renderQueueRow)}
              </div>
            )}
          </div>

          {/* Right Grading Inspector (EconAI Rubric Bars + Hairline Whitespace, Zero Nested Card Borders) */}
          {activeSub && (
            <div className="col-span-8 surface-card p-6 space-y-6">
              {/* Top Score & Verification Strip */}
              <div className="flex items-start justify-between pb-5 border-b border-[var(--border)]">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-[18px] font-semibold">{activeSub.studentName}</h2>
                    <span className="font-mono-num text-[12.5px] text-[var(--text-muted)]">{activeSub.studentNo}</span>
                    <StatusPill
                      label={activeSub.verificationPassed ? '10秒验真通过' : '未通过验真'}
                      tone={activeSub.verificationPassed ? 'positive' : 'danger'}
                    />
                  </div>
                  <p className="text-[13px] text-[var(--text-secondary)] mt-1">
                    {state.assignments.find((a) => a.id === activeSub.assignmentId)?.title} · 提交于{' '}
                    <span className="font-mono-num">{activeSub.submittedAt}</span>
                  </p>
                </div>
                <div className="text-right">
                  <div
                    className={`font-mono-num text-[34px] font-semibold leading-none ${
                      activeSub.aiScore >= 85
                        ? 'text-[var(--positive)]'
                        : activeSub.aiScore >= 70
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--danger)]'
                    }`}
                  >
                    {activeSub.aiScore}
                    <span className="text-[14px] font-normal text-[var(--text-muted)] ml-1">分</span>
                  </div>
                  <div className="text-[11.5px] text-[var(--text-muted)] mt-1">AI 初审建议分</div>
                </div>
              </div>

              {/* Anomaly Alert Banner if flagged */}
              {activeSub.aiFlag !== 'normal' && activeSub.aiFlagReason && (
                <div className="rounded-[10px] px-4 py-3 bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[13px] text-[var(--danger)] flex items-start gap-2.5">
                  <AlertTriangle size={15} strokeWidth={1.7} className="shrink-0 mt-0.5" />
                  <div>
                    <span className="font-medium">异常依据：</span>
                    <span>{activeSub.aiFlagReason}</span>
                  </div>
                </div>
              )}

              {/* EconAI Rubric Dimension Bars (No nested box borders, pure hairline separation) */}
              <div>
                <h3 className="text-[14px] font-semibold mb-2">评分维度拆解</h3>
                <div className="divide-y divide-[var(--border)]">
                  {activeSub.dimensions.map((dim) => (
                    <DimensionBar
                      key={dim.label}
                      title={dim.label}
                      valueLabel={`${dim.score} / ${dim.maxScore}`}
                      percent={Math.round((dim.score / dim.maxScore) * 100)}
                      note={dim.note}
                    />
                  ))}
                </div>
              </div>

              {/* Original Student Submission */}
              <div className="pt-4 border-t border-[var(--border)]">
                <h3 className="text-[14px] font-semibold mb-2">学生原始作答</h3>
                <p className="text-[13.5px] text-[var(--text-primary)] leading-[1.75] max-w-[68ch]">
                  {activeSub.content}
                </p>
                <div className="mt-3 pt-3 border-t border-dashed border-[var(--border)] text-[12.5px] text-[var(--text-secondary)]">
                  <span className="text-[var(--text-muted)]">10 秒验真追问：</span>
                  <span>{activeSub.verificationQuestion}</span>
                </div>
              </div>

              {/* Teacher Comment & Decision Gate */}
              <div className="pt-4 border-t border-[var(--border)] space-y-3">
                <label className="block text-[13px] font-medium">教师评语（可选）</label>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="补充一句具体修订建议或肯定评语…"
                  className="w-full p-3 rounded-[8px] surface-recessed text-[13px] outline-none placeholder:text-[var(--text-muted)]"
                />
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[12px] text-[var(--text-muted)]">
                    当前状态：
                    {activeSub.status === 'approved'
                      ? '已通过'
                      : activeSub.status === 'needs_revision'
                      ? '已退回修订'
                      : '待教师拍板'}
                  </span>
                  <div className="flex items-center gap-2">
                    <SpecularButton
                      variant="danger"
                      size="sm"
                      onClick={() => onReviewSubmission(activeSub.id, 'needs_revision', comment || '请补齐实测数据与推导过程后重交。')}
                    >
                      <RotateCcw size={13} strokeWidth={1.6} />
                      <span>退回修订</span>
                    </SpecularButton>
                    <SpecularButton
                      variant="primary"
                      size="sm"
                      onClick={() => onReviewSubmission(activeSub.id, 'approved', comment || activeSub.aiSummary)}
                    >
                      <Check size={14} strokeWidth={1.8} />
                      <span>确认通过</span>
                    </SpecularButton>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
