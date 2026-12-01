import React, { useMemo, useState } from 'react';
import { ArrowLeft, Bell, ClipboardCheck, Send, X } from 'lucide-react';
import { SystemNotice, TeacherInboxThread, TeacherNavKey } from '../../types';
import { SpecularButton } from '../ui/Primitives';

interface MessageCenterDrawerProps {
  open: boolean;
  onClose: () => void;
  threads: TeacherInboxThread[];
  notices: SystemNotice[];
  onReplyThread: (threadId: string, text: string) => void;
  onMarkNoticeRead: (noticeId: string) => void;
  onNavigate?: (nav: TeacherNavKey) => void;
  mode?: 'teacher' | 'student';
}

export const MessageCenterDrawer: React.FC<MessageCenterDrawerProps> = ({
  open,
  onClose,
  threads,
  notices,
  onReplyThread,
  onMarkNoticeRead,
  onNavigate,
  mode = 'teacher',
}) => {
  const [segment, setSegment] = useState<'dm' | 'notice' | 'homework'>('dm');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const studentThreads = useMemo(() => threads.filter((t) => t.peerRole === 'student'), [threads]);
  const teacherThreads = useMemo(() => threads.filter((t) => t.peerRole === 'teacher'), [threads]);
  const unrepliedStudentCount = useMemo(() => studentThreads.filter((t) => t.unreplied).length, [studentThreads]);

  const activeThread = useMemo(() => threads.find((t) => t.id === selectedId) || null, [threads, selectedId]);

  const noticeItems = useMemo(
    () => notices.filter((n) => (segment === 'notice' ? n.channel === 'notice' : n.channel === 'homework')),
    [notices, segment]
  );

  if (!open) return null;

  const handleSend = () => {
    if (!activeThread || !replyText.trim()) return;
    onReplyThread(activeThread.id, replyText.trim());
    setReplyText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex justify-end"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="消息中心"
    >
      <div
        className={`surface-elevated view-enter h-full ${
          mode === 'student' ? 'w-full max-w-[430px]' : 'w-[440px]'
        } rounded-none ${mode === 'teacher' ? 'rounded-l-[14px]' : ''} flex flex-col`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="h-14 px-5 border-b border-[var(--border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            {activeThread && (
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="w-7 h-7 rounded-[8px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--neutral-soft)] cursor-pointer"
                aria-label="返回列表"
              >
                <ArrowLeft size={16} strokeWidth={1.6} />
              </button>
            )}
            <h3 className="text-[15.5px] font-semibold text-[var(--text-primary)]">
              {activeThread ? activeThread.studentName : '消息中心'}
            </h3>
            {activeThread && (
              <span className="text-[12px] text-[var(--text-secondary)]">{activeThread.major}</span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭消息中心"
            className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--neutral-soft)] cursor-pointer"
          >
            <X size={16} strokeWidth={1.6} />
          </button>
        </div>

        {/* Layer 1: 3-Segment Partition (私信 / 通知 / 作业) */}
        {!activeThread && (
          <div className="px-5 pt-3.5 pb-3 border-b border-[var(--border)] shrink-0">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-[9px] bg-[var(--l4-recessed)] border border-[var(--border)]">
              {[
                { key: 'dm' as const, label: '私信', count: unrepliedStudentCount },
                { key: 'notice' as const, label: '通知', count: notices.filter((n) => n.channel === 'notice' && n.unread).length },
                { key: 'homework' as const, label: '作业', count: notices.filter((n) => n.channel === 'homework' && n.unread).length },
              ].map((tab) => {
                const active = segment === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSegment(tab.key)}
                    className={`h-8 rounded-[6px] text-[12.5px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.count > 0 && <span className="font-mono-num text-[11px] opacity-85">{tab.count}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {activeThread ? (
            <div className="space-y-3">
              {activeThread.messages.map((m) => {
                const isMine = mode === 'teacher' ? m.sender === 'teacher' : m.sender === 'student';
                return (
                  <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[84%] rounded-[10px] px-3.5 py-2.5 text-[13.5px] leading-relaxed border ${
                        isMine
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--text-primary)]'
                          : 'bg-[var(--l1-surface)] border-[var(--border)] text-[var(--text-primary)]'
                      }`}
                    >
                      {m.text}
                    </div>
                    <span className="font-mono-num text-[11px] text-[var(--text-muted)] mt-1">{m.time}</span>
                  </div>
                );
              })}
            </div>
          ) : segment === 'dm' ? (
            <div className="space-y-5">
              {/* Layer 2: Role Group - Students (with unreplied counter) */}
              <div>
                <div className="flex items-center justify-between mb-2 px-1">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                    {mode === 'teacher' ? `学生 · ${unrepliedStudentCount} 条未回` : '同班同学'}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {studentThreads.map((th) => {
                    const last = th.messages[th.messages.length - 1];
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => setSelectedId(th.id)}
                        className="relative w-full text-left rounded-[10px] px-3.5 py-3 bg-[var(--l1-surface)] border border-[var(--border)] hover:border-[var(--border-strong)] transition-colors flex items-center gap-3 overflow-hidden cursor-pointer"
                      >
                        {/* Unread 2px Left Bar (no noisy red dots) */}
                        {th.unreplied && (
                          <span className="absolute left-0 top-2 bottom-2 w-[2.5px] rounded-r bg-[var(--accent)]" />
                        )}
                        <div className="w-8 h-8 rounded-[8px] bg-[var(--l4-recessed)] border border-[var(--border)] flex items-center justify-center text-[12.5px] font-medium text-[var(--text-primary)] shrink-0">
                          {th.studentName.slice(0, 1)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                              {th.studentName}
                            </span>
                            <span className="font-mono-num text-[11px] text-[var(--text-muted)] shrink-0">
                              {last?.time || ''}
                            </span>
                          </div>
                          <p className="text-[12.5px] text-[var(--text-secondary)] truncate mt-0.5">{last?.text}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Layer 2: Role Group - Teachers */}
              <div>
                <div className="flex items-center justify-between mb-2 px-1">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                    教师 · {teacherThreads.length} 条
                  </span>
                </div>
                <div className="space-y-1.5">
                  {teacherThreads.map((th) => {
                    const last = th.messages[th.messages.length - 1];
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => setSelectedId(th.id)}
                        className="relative w-full text-left rounded-[10px] px-3.5 py-3 bg-[var(--l1-surface)] border border-[var(--border)] hover:border-[var(--border-strong)] transition-colors flex items-center gap-3 overflow-hidden cursor-pointer"
                      >
                        {th.unreplied && (
                          <span className="absolute left-0 top-2 bottom-2 w-[2.5px] rounded-r bg-[var(--accent)]" />
                        )}
                        <div className="w-8 h-8 rounded-[8px] bg-[var(--l4-recessed)] border border-[var(--border)] flex items-center justify-center text-[12.5px] font-medium text-[var(--text-primary)] shrink-0">
                          {th.studentName.slice(0, 1)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                              {th.studentName}
                            </span>
                            <span className="font-mono-num text-[11px] text-[var(--text-muted)] shrink-0">
                              {last?.time || ''}
                            </span>
                          </div>
                          <p className="text-[12.5px] text-[var(--text-secondary)] truncate mt-0.5">{last?.text}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {noticeItems.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    onMarkNoticeRead(n.id);
                    if (n.targetNav && onNavigate) {
                      onNavigate(n.targetNav);
                      onClose();
                    }
                  }}
                  className="relative w-full text-left rounded-[10px] p-3.5 bg-[var(--l1-surface)] border border-[var(--border)] hover:border-[var(--border-strong)] transition-colors overflow-hidden cursor-pointer"
                >
                  {n.unread && <span className="absolute left-0 top-2.5 bottom-2.5 w-[2.5px] rounded-r bg-[var(--accent)]" />}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {n.channel === 'homework' ? (
                        <ClipboardCheck size={14} strokeWidth={1.6} className="text-[var(--accent)] shrink-0" />
                      ) : (
                        <Bell size={14} strokeWidth={1.6} className="text-[var(--text-secondary)] shrink-0" />
                      )}
                      <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">{n.title}</span>
                    </div>
                    <span className="font-mono-num text-[11px] text-[var(--text-muted)] shrink-0">{n.time}</span>
                  </div>
                  <p className="text-[12.5px] text-[var(--text-secondary)] mt-1.5 leading-relaxed">{n.summary}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Reply Composer */}
        {activeThread && (
          <div className="p-4 border-t border-[var(--border)] flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder={`回复 ${activeThread.studentName}…`}
              className="surface-recessed flex-1 h-9 px-3 text-[13px] outline-none placeholder:text-[var(--text-muted)]"
            />
            <SpecularButton variant="primary" size="sm" onClick={handleSend} disabled={!replyText.trim()}>
              <Send size={13} strokeWidth={1.6} />
              <span>发送</span>
            </SpecularButton>
          </div>
        )}
      </div>
    </div>
  );
};
