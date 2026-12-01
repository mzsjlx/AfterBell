import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckSquare, FolderOpen, MessagesSquare, Search, Users, X } from 'lucide-react';
import { AppState, TeacherNavKey } from '../../types';
import { StatusPill } from '../ui/Primitives';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  state: AppState;
  onJump: (nav: TeacherNavKey, query?: string, entityId?: string) => void;
}

interface SearchHit {
  id: string;
  group: '资料' | '广场' | '学生' | '作业';
  title: string;
  subtitle: string;
  badge?: string;
  nav: TeacherNavKey;
  query: string;
  entityId?: string;
}

const RECENT_KEY = 'afterbell_v3_recent_searches';

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose, state, onJump }) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [recents, setRecents] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_KEY);
      return saved ? JSON.parse(saved) : ['戴维南', '陈明轩', '一阶暂态', '示波器'];
    } catch {
      return ['戴维南', '陈明轩', '一阶暂态', '示波器'];
    }
  });

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (text: string) => !q || text.toLowerCase().includes(q);

    const resourcesHits: SearchHit[] = state.resources
      .filter((r) => match(`${r.name} ${r.summary} ${r.fileType} ${r.chapter}`))
      .slice(0, 5)
      .map((r) => ({
        id: `res-${r.id}`,
        group: '资料',
        title: r.name,
        subtitle: `${r.fileType} · ${r.chapter} · ${r.sizeLabel}`,
        badge: r.mountedToAI ? '已挂载 AI' : '私有',
        nav: 'resources',
        query: q || r.name,
        entityId: r.id,
      }));

    const plazaHits: SearchHit[] = state.plazaPosts
      .filter((p) => match(`${p.title} ${p.content} ${p.authorName} ${p.authorRole} ${p.topic || ''} ${p.chapter || ''}`))
      .slice(0, 5)
      .map((p) => ({
        id: `plaza-${p.id}`,
        group: '广场',
        title: p.title,
        subtitle: `${p.authorName} · ${p.chapter || '跨章节'} · ${p.replies?.length || 0} 条回复`,
        badge: p.topic || '教研讨论',
        nav: 'plaza',
        query: q || p.title.slice(0, 8),
        entityId: p.id,
      }));

    const studentHits: SearchHit[] = state.students
      .filter((s) => match(`${s.name} ${s.studentNo} ${s.major} ${s.aiDiagnosis}`))
      .slice(0, 5)
      .map((s) => ({
        id: `stu-${s.id}`,
        group: '学生',
        title: `${s.name}（${s.studentNo}）`,
        subtitle: `${s.major} · 错点 ${s.wrongKpIds.length} 处 · ${s.recentActivity}`,
        badge: s.riskLevel === 'high_risk' ? '重点关注' : s.riskLevel === 'watch' ? '有思路' : '已解决',
        nav: 'analytics',
        query: s.name,
        entityId: s.id,
      }));

    const subHits: SearchHit[] = state.submissions
      .filter((sub) => match(`${sub.studentName} ${sub.aiSummary} ${sub.content} ${sub.aiFlagReason || ''}`))
      .slice(0, 5)
      .map((sub) => ({
        id: `sub-${sub.id}`,
        group: '作业',
        title: `${sub.studentName} · AI 初审 ${sub.aiScore} 分`,
        subtitle: sub.aiSummary,
        badge: sub.aiFlag !== 'normal' ? '重点关注' : sub.status === 'approved' ? '已解决' : '待解答',
        nav: 'grading',
        query: sub.studentName,
        entityId: sub.id,
      }));

    return [
      { key: '资料' as const, icon: FolderOpen, nav: 'resources' as TeacherNavKey, items: resourcesHits },
      { key: '广场' as const, icon: MessagesSquare, nav: 'plaza' as TeacherNavKey, items: plazaHits },
      { key: '学生' as const, icon: Users, nav: 'analytics' as TeacherNavKey, items: studentHits },
      { key: '作业' as const, icon: CheckSquare, nav: 'grading' as TeacherNavKey, items: subHits },
    ];
  }, [query, state]);

  const flatHits = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  const recordSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recents.filter((r) => r !== clean)].slice(0, 5);
    setRecents(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const selectHit = (hit: SearchHit) => {
    if (query.trim()) recordSearch(query);
    onJump(hit.nav, hit.query, hit.entityId);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (flatHits.length ? (prev + 1) % flatHits.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (flatHits.length ? (prev - 1 + flatHits.length) % flatHits.length : 0));
      } else if (e.key === 'Enter' && flatHits[activeIndex]) {
        e.preventDefault();
        selectHit(flatHits[activeIndex]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, flatHits, activeIndex, onClose]);

  if (!open) return null;

  let runningIdx = 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-start justify-center pt-[10vh] px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="全局命令搜索"
    >
      <div
        className="surface-elevated view-enter w-full max-w-[640px] overflow-hidden flex flex-col max-h-[72vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-13 px-4 flex items-center gap-3 border-b border-[var(--border)]">
          <Search size={17} strokeWidth={1.6} className="text-[var(--accent)] shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="搜索资料、教研广场、学生姓名/学号、作业初审…"
            className="w-full bg-transparent text-[14px] outline-none placeholder:text-[var(--text-muted)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1 cursor-pointer"
              aria-label="清空"
            >
              <X size={15} strokeWidth={1.6} />
            </button>
          )}
          <kbd className="font-mono-num text-[11px] px-1.5 py-0.5 rounded bg-[var(--l4-recessed)] border border-[var(--border)] text-[var(--text-muted)]">
            ESC
          </kbd>
        </div>

        {!query && recents.length > 0 && (
          <div className="px-4 py-2.5 border-b border-[var(--border)] flex items-center gap-2 flex-wrap bg-[var(--l4-recessed)]/50">
            <span className="text-[11.5px] text-[var(--text-muted)]">常用检索</span>
            {recents.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setQuery(term)}
                className="h-6 px-2 rounded-[6px] text-[12px] bg-[var(--l1-surface)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
              >
                {term}
              </button>
            ))}
          </div>
        )}

        <div className="overflow-y-auto p-3 space-y-4">
          {flatHits.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-[14px] font-medium text-[var(--text-primary)]">未找到「{query}」相关记录</p>
              <p className="text-[12.5px] text-[var(--text-secondary)] mt-1">试试输入知识点名、学生姓氏或文件类型（如 PDF / 暂态）</p>
            </div>
          ) : (
            grouped.map((group) => {
              if (group.items.length === 0) return null;
              const Icon = group.icon;
              return (
                <div key={group.key}>
                  <div className="flex items-center justify-between px-2 mb-1.5">
                    <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-muted)]">
                      <Icon size={13} strokeWidth={1.6} />
                      <span>{group.key}</span>
                      <span className="font-mono-num text-[11px]">({group.items.length})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (query.trim()) recordSearch(query);
                        onJump(group.nav, query.trim());
                        onClose();
                      }}
                      className="text-[11.5px] text-[var(--accent)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <span>查看全部</span>
                      <ArrowRight size={11} strokeWidth={1.7} />
                    </button>
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((hit) => {
                      const idx = runningIdx++;
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={hit.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => selectHit(hit)}
                          className={`w-full text-left px-3 py-2 rounded-[8px] flex items-center justify-between gap-3 transition-colors duration-150 cursor-pointer ${
                            isActive
                              ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)]'
                              : 'border border-transparent hover:bg-[var(--neutral-soft)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">{hit.title}</div>
                            <div className="text-[12px] text-[var(--text-secondary)] truncate">{hit.subtitle}</div>
                          </div>
                          {hit.badge && <StatusPill label={hit.badge} tone={hit.badge === '重点关注' ? 'danger' : 'neutral'} />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--border)] bg-[var(--l4-recessed)]/60 flex items-center justify-between text-[11.5px] text-[var(--text-muted)]">
          <span>↑ ↓ 选择 · Enter 跳转 · 分组最多显示 5 条</span>
          <span className="font-mono-num">⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
};
