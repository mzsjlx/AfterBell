import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  FileCheck2,
  Flame,
  Lightbulb,
  MessageSquare,
  MessagesSquare,
  Paperclip,
  Pin,
  Plus,
  Send,
  Sparkles,
  ThumbsUp,
  X,
} from 'lucide-react';
import { AppState, PlazaDiscussionTopic, PlazaPost } from '../../types';
import { EmptyState, RecessedSearchInput, SpecularButton, StatusPill } from '../ui/Primitives';

interface PlazaViewProps {
  state: AppState;
  initialQuery?: string;
  onCreatePost: (payload: {
    topic: PlazaDiscussionTopic;
    chapter: string;
    title: string;
    content: string;
  }) => void;
  onToggleLikePost: (postId: string) => void;
  onToggleBookmarkPost: (postId: string) => void;
  onReplyPost: (postId: string, text: string) => void;
  onSendToAI: (prompt: string) => void;
}

type TopicFilterKey = 'all' | PlazaDiscussionTopic;

const TOPIC_META: Record<
  PlazaDiscussionTopic,
  {
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
    bg: string;
    color: string;
    border: string;
  }
> = {
  教学痛点: {
    icon: Flame,
    bg: 'rgba(216, 108, 108, 0.12)',
    color: '#B84A4A',
    border: 'rgba(216, 108, 108, 0.24)',
  },
  教法共创: {
    icon: Lightbulb,
    bg: 'rgba(57, 142, 119, 0.13)',
    color: '#2F7D67',
    border: 'rgba(57, 142, 119, 0.25)',
  },
  命题与评价: {
    icon: FileCheck2,
    bg: 'rgba(217, 138, 60, 0.15)',
    color: '#A86424',
    border: 'rgba(217, 138, 60, 0.26)',
  },
  'AI 助教实践': {
    icon: Sparkles,
    bg: 'rgba(108, 92, 231, 0.13)',
    color: '#6C5CE7',
    border: 'rgba(108, 92, 231, 0.26)',
  },
};

const ALL_TOPICS: PlazaDiscussionTopic[] = ['教学痛点', '教法共创', '命题与评价', 'AI 助教实践'];

export const PlazaView: React.FC<PlazaViewProps> = ({
  state,
  initialQuery = '',
  onCreatePost,
  onToggleLikePost,
  onToggleBookmarkPost,
  onReplyPost,
  onSendToAI,
}) => {
  const [search, setSearch] = useState(initialQuery);
  const [topicFilter, setTopicFilter] = useState<TopicFilterKey>('all');
  const [sortMode, setSortMode] = useState<'hot' | 'latest' | 'bookmarked'>('hot');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [replyInput, setReplyInput] = useState('');
  const [composeOpen, setComposeOpen] = useState(false);

  // Compose modal state
  const [newTopic, setNewTopic] = useState<PlazaDiscussionTopic>('教法共创');
  const [newChapter, setNewChapter] = useState(state.knowledgePoints[0]?.chapter || '第 6 章');
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');

  const chapterOptions = useMemo(() => {
    const uniq = Array.from(new Set(state.knowledgePoints.map((k) => k.chapter)));
    return uniq.length ? uniq : ['第 1 章', '第 4 章', '第 6 章', '第 8 章', '第 9 章'];
  }, [state.knowledgePoints]);

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = state.plazaPosts.filter((p) => {
      if (topicFilter !== 'all' && p.topic !== topicFilter) return false;
      if (sortMode === 'bookmarked' && !p.bookmarked) return false;
      if (q) {
        const replyHay = (p.replies || []).map((r) => `${r.authorName} ${r.text}`).join(' ');
        const hay = `${p.title} ${p.content} ${p.authorName} ${p.authorRole} ${p.topic || ''} ${p.chapter || ''} ${replyHay}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === 'hot') {
      return [...list].sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        return b.likes - a.likes;
      });
    }
    return list;
  }, [state.plazaPosts, topicFilter, sortMode, search]);

  const selectedPost: PlazaPost | null = useMemo(
    () => state.plazaPosts.find((p) => p.id === selectedPostId) || null,
    [state.plazaPosts, selectedPostId]
  );

  const handleSubmitPost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;
    onCreatePost({
      topic: newTopic,
      chapter: newChapter,
      title: newTitle.trim(),
      content: newContent.trim(),
    });
    setNewTitle('');
    setNewContent('');
    setComposeOpen(false);
    setTopicFilter('all');
    setSortMode('latest');
  };

  const handleSubmitReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPost || !replyInput.trim()) return;
    onReplyPost(selectedPost.id, replyInput.trim());
    setReplyInput('');
  };

  return (
    <div className="space-y-5">
      {/* Header Row: Title + Fast Search + Compose CTA */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2.5">
          <span className="melodify-bar" />
          <div>
            <h1 className="text-[22px] font-bold tracking-[-0.015em] text-[var(--brand-ink)]">教研广场</h1>
            <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
              跨校同行教研讨论 · 教法共创 · 命题研讨 · AI 助教实践（共 {state.plazaPosts.length} 个议题）
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <RecessedSearchInput
            value={search}
            onChange={setSearch}
            placeholder="搜讨论议题、章节、同行教师…"
            className="w-[260px]"
          />
          <SpecularButton variant="primary" size="sm" onClick={() => setComposeOpen(true)}>
            <Plus size={14} />
            <span>发起讨论</span>
          </SpecularButton>
        </div>
      </div>

      {/* Topic Filter Icon Strip + Sort Segmented Pill */}
      <div className="surface-card px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setTopicFilter('all')}
            className={`h-8.5 px-3.5 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
              topicFilter === 'all'
                ? 'specular-btn-primary shadow-sm'
                : 'bg-white/65 border border-white text-[var(--text-secondary)] hover:bg-white hover:text-[var(--brand-ink)]'
            }`}
          >
            <MessagesSquare size={13} />
            <span>全部讨论</span>
            <span className="font-mono-num text-[11px] opacity-80">{state.plazaPosts.length}</span>
          </button>

          {ALL_TOPICS.map((topic) => {
            const meta = TOPIC_META[topic];
            const Icon = meta.icon;
            const count = state.plazaPosts.filter((p) => p.topic === topic).length;
            const active = topicFilter === topic;
            return (
              <button
                key={topic}
                type="button"
                onClick={() => setTopicFilter(topic)}
                className={`h-8.5 px-3.5 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
                  active
                    ? 'specular-btn-primary shadow-sm'
                    : 'bg-white/65 border border-white text-[var(--text-secondary)] hover:bg-white hover:text-[var(--brand-ink)]'
                }`}
              >
                <Icon size={13} />
                <span>{topic}</span>
                <span className="font-mono-num text-[11px] opacity-75">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="h-8.5 p-1 rounded-full segmented-track flex items-center text-[12px] shrink-0">
          {([
            { k: 'hot', label: '最热' },
            { k: 'latest', label: '最新' },
            { k: 'bookmarked', label: '收藏' },
          ] as const).map((s) => (
            <button
              key={s.k}
              type="button"
              onClick={() => setSortMode(s.k)}
              className={`h-6.5 px-3 rounded-full whitespace-nowrap cursor-pointer transition-all ${
                sortMode === s.k ? 'segmented-thumb text-[var(--brand-ink)] font-semibold' : 'text-[var(--text-secondary)]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Discussion Feed Grid */}
      {filteredPosts.length === 0 ? (
        <EmptyState
          title="暂无匹配的教研讨论"
          description="试试切换话题分类、清空搜索词，或发起一条新的教研议题。"
          action={
            <div className="flex items-center gap-2">
              <SpecularButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setTopicFilter('all');
                  setSortMode('hot');
                }}
              >
                重置筛选
              </SpecularButton>
              <SpecularButton variant="primary" size="sm" onClick={() => setComposeOpen(true)}>
                <Plus size={14} />
                <span>发起讨论</span>
              </SpecularButton>
            </div>
          }
        />
      ) : (
        <section className="grid grid-cols-1 xl:grid-cols-2 gap-4.5 view-enter">
          {filteredPosts.map((post) => {
            const topicKey: PlazaDiscussionTopic = post.topic || '教法共创';
            const meta = TOPIC_META[topicKey];
            const TopicIcon = meta.icon;
            const replyCount = post.replies?.length || 0;
            const initialChar = post.authorName.slice(0, 1);

            return (
              <article
                key={post.id}
                onClick={() => setSelectedPostId(post.id)}
                className="melodify-glass melodify-glass-hover p-5 flex flex-col justify-between gap-3.5 cursor-pointer group"
              >
                <div className="space-y-3">
                  {/* Top Pill Row */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="inline-flex items-center gap-1 h-6.5 px-2.5 rounded-full text-[11px] font-semibold border whitespace-nowrap"
                        style={{ backgroundColor: meta.bg, color: meta.color, borderColor: meta.border }}
                      >
                        <TopicIcon size={11.5} />
                        <span>{topicKey}</span>
                      </span>
                      {post.chapter && <StatusPill label={post.chapter} tone="neutral" />}
                      {post.pinned && (
                        <span className="inline-flex items-center gap-0.5 h-6 px-2 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[10.5px] font-semibold whitespace-nowrap">
                          <Pin size={10} />
                          <span>精选</span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      aria-label={post.bookmarked ? '取消收藏议题' : '收藏议题'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleBookmarkPost(post.id);
                      }}
                      className={`w-7.5 h-7.5 rounded-full flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
                        post.bookmarked
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                          : 'bg-white/65 border-white text-[var(--text-muted)] hover:text-[var(--brand-ink)]'
                      }`}
                    >
                      <Bookmark size={13} fill={post.bookmarked ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  {/* Title & Excerpt */}
                  <div className="space-y-1.5">
                    <h2 className="text-[15.5px] font-bold text-[var(--brand-ink)] leading-snug group-hover:text-[var(--accent)] transition-colors line-clamp-2">
                      {post.title}
                    </h2>
                    <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                      {post.content}
                    </p>
                  </div>

                  {/* Subtle AI Consensus Preview Strip */}
                  {post.aiConsensus && (
                    <div className="px-3 py-2 rounded-[13px] bg-[var(--accent-soft)]/70 border border-white/80 flex items-center gap-2 text-[11.5px] text-[var(--brand-ink)]/85">
                      <Sparkles size={13} className="text-[var(--accent)] shrink-0" />
                      <span className="truncate">
                        <strong className="font-semibold text-[var(--accent)] mr-1">AI 共识</strong>
                        {post.aiConsensus}
                      </span>
                    </div>
                  )}
                </div>

                {/* Footer: Author + Engagement Metrics */}
                <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-7.5 h-7.5 rounded-full text-white text-[12px] font-bold flex items-center justify-center shrink-0 shadow-xs"
                      style={{ background: 'linear-gradient(135deg, var(--accent) 0%, #8FA8FF 100%)' }}
                    >
                      {initialChar}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-[var(--brand-ink)] truncate">
                        {post.authorName}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {post.authorRole} · {post.createdAt}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setSelectedPostId(post.id)}
                      className="h-7.5 px-2.5 rounded-full bg-white/75 border border-white text-[var(--text-secondary)] hover:text-[var(--brand-ink)] inline-flex items-center gap-1 text-[11.5px] font-mono-num whitespace-nowrap cursor-pointer"
                    >
                      <MessageSquare size={12} />
                      <span>{replyCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleLikePost(post.id)}
                      className={`h-7.5 px-2.5 rounded-full border inline-flex items-center gap-1 text-[11.5px] font-mono-num whitespace-nowrap transition-colors cursor-pointer ${
                        post.likedByMe
                          ? 'bg-[var(--accent)] border-transparent text-white font-semibold'
                          : 'bg-white/75 border-white text-[var(--text-secondary)] hover:text-[var(--accent)]'
                      }`}
                    >
                      <ThumbsUp size={12} />
                      <span>{post.likes}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* ==================== DISCUSSION DETAIL & REPLY MODAL ==================== */}
      {selectedPost && (
        <div
          className="fixed inset-0 z-50 bg-black/42 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedPostId(null)}
        >
          <div
            className="surface-elevated view-enter w-full max-w-[680px] max-h-[86vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                {(() => {
                  const tk: PlazaDiscussionTopic = selectedPost.topic || '教法共创';
                  const m = TOPIC_META[tk];
                  const Icon = m.icon;
                  return (
                    <span
                      className="inline-flex items-center gap-1 h-6.5 px-2.5 rounded-full text-[11px] font-semibold border"
                      style={{ backgroundColor: m.bg, color: m.color, borderColor: m.border }}
                    >
                      <Icon size={11.5} />
                      <span>{tk}</span>
                    </span>
                  );
                })()}
                {selectedPost.chapter && <StatusPill label={selectedPost.chapter} tone="neutral" />}
                <span className="text-[12px] text-[var(--text-muted)]">
                  {selectedPost.authorName} · {selectedPost.authorRole} · {selectedPost.createdAt}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPostId(null)}
                aria-label="关闭讨论详情"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--neutral-soft)] cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              <div className="space-y-3">
                <h2 className="text-[19px] font-bold text-[var(--brand-ink)] leading-snug">{selectedPost.title}</h2>
                <p className="text-[14px] text-[var(--text-primary)] leading-[1.78] whitespace-pre-line">
                  {selectedPost.content}
                </p>

                {selectedPost.attachmentName && (
                  <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/80 border border-[var(--border)] text-[12px] text-[var(--brand-ink)]">
                    <Paperclip size={13} className="text-[var(--accent)]" />
                    <span>教研附件：{selectedPost.attachmentName}</span>
                  </div>
                )}

                {/* Quick Engagement Bar */}
                <div className="pt-1 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleLikePost(selectedPost.id)}
                      className={`h-8.5 px-3.5 rounded-full border inline-flex items-center gap-1.5 text-[12.5px] font-medium cursor-pointer transition-colors ${
                        selectedPost.likedByMe
                          ? 'bg-[var(--accent)] border-transparent text-white'
                          : 'bg-white/80 border-[var(--border)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <ThumbsUp size={13} />
                      <span>赞同 · {selectedPost.likes}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleBookmarkPost(selectedPost.id)}
                      className={`h-8.5 px-3.5 rounded-full border inline-flex items-center gap-1.5 text-[12.5px] font-medium cursor-pointer transition-colors ${
                        selectedPost.bookmarked
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                          : 'bg-white/80 border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--brand-ink)]'
                      }`}
                    >
                      <Bookmark size={13} fill={selectedPost.bookmarked ? 'currentColor' : 'none'} />
                      <span>{selectedPost.bookmarked ? '已收藏' : '收藏'}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const prompt = `结合教研广场讨论《${selectedPost.title}》${
                        selectedPost.aiConsensus ? `（同行共识：${selectedPost.aiConsensus}）` : ''
                      }，帮我生成 10 分钟课堂教学设计与 2 道随堂微测。`;
                      setSelectedPostId(null);
                      onSendToAI(prompt);
                    }}
                    className="h-8.5 px-3.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors inline-flex items-center gap-1.5 text-[12px] font-semibold whitespace-nowrap cursor-pointer"
                  >
                    <Sparkles size={13} />
                    <span>转给 AI 生成教案/微测</span>
                    <ArrowUpRight size={13} />
                  </button>
                </div>
              </div>

              {/* AI Consensus Box */}
              {selectedPost.aiConsensus && (
                <div className="p-4 rounded-[18px] bg-gradient-to-r from-[#6C5CE7]/10 via-[#8FA8FF]/12 to-[#FFD9A8]/18 border border-white/90 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[12px] font-bold text-[var(--accent)]">
                    <Sparkles size={14} />
                    <span>AI 提炼教研共识</span>
                  </div>
                  <p className="text-[13px] text-[var(--brand-ink)] leading-relaxed">{selectedPost.aiConsensus}</p>
                </div>
              )}

              {/* Peer Replies */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="melodify-bar" />
                  <h3 className="text-[14px] font-bold text-[var(--brand-ink)]">
                    同行研讨回复（{selectedPost.replies?.length || 0}）
                  </h3>
                </div>

                {!selectedPost.replies || selectedPost.replies.length === 0 ? (
                  <div className="p-5 rounded-[16px] bg-white/55 border border-white/80 text-center text-[12.5px] text-[var(--text-muted)]">
                    暂无同行回复，欢迎在下方分享你的课堂实践经验。
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {selectedPost.replies.map((rep) => (
                      <div key={rep.id} className="p-3.5 rounded-[16px] bg-white/75 border border-white/90 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-bold flex items-center justify-center shrink-0">
                              {rep.authorName.slice(0, 1)}
                            </span>
                            <span className="text-[12.5px] font-semibold text-[var(--brand-ink)]">{rep.authorName}</span>
                            <span className="text-[11px] text-[var(--text-muted)]">{rep.authorRole}</span>
                          </div>
                          <span className="font-mono-num text-[11px] text-[var(--text-muted)] shrink-0">{rep.time}</span>
                        </div>
                        <p className="text-[13px] text-[var(--text-primary)] leading-relaxed pl-8">{rep.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Reply Composer */}
            <form
              onSubmit={handleSubmitReply}
              className="px-6 py-3.5 border-t border-[var(--border)] bg-white/60 flex items-center gap-2.5 shrink-0"
            >
              <input
                value={replyInput}
                onChange={(e) => setReplyInput(e.target.value)}
                placeholder="写下你的教研见解、课堂演示技巧或命题建议…"
                className="flex-1 h-10 px-4 rounded-full surface-recessed text-[13px] outline-none placeholder:text-[var(--text-muted)]"
              />
              <SpecularButton type="submit" variant="primary" size="sm" disabled={!replyInput.trim()}>
                <Send size={13} />
                <span>发送回复</span>
              </SpecularButton>
            </form>
          </div>
        </div>
      )}

      {/* ==================== COMPOSE NEW DISCUSSION MODAL ==================== */}
      {composeOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/42 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setComposeOpen(false)}
        >
          <form
            onSubmit={handleSubmitPost}
            onClick={(e) => e.stopPropagation()}
            className="surface-elevated view-enter w-full max-w-[500px] p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border)]">
              <div className="flex items-center gap-2">
                <span className="melodify-bar" />
                <h3 className="text-[16px] font-bold text-[var(--brand-ink)]">发起教研讨论</h3>
              </div>
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="text-[var(--text-muted)] hover:text-[var(--brand-ink)] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">选择研讨板块</label>
              <div className="grid grid-cols-2 gap-2">
                {ALL_TOPICS.map((tp) => {
                  const Icon = TOPIC_META[tp].icon;
                  const active = newTopic === tp;
                  return (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setNewTopic(tp)}
                      className={`h-9.5 px-3 rounded-[12px] border text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        active
                          ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] font-semibold'
                          : 'bg-white/70 border-[var(--border)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <Icon size={13.5} />
                      <span>{tp}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">关联章节</label>
              <div className="flex gap-1.5 flex-wrap">
                {chapterOptions.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setNewChapter(ch)}
                    className={`h-7 px-3 rounded-full text-[11.5px] cursor-pointer transition-colors ${
                      newChapter === ch
                        ? 'bg-[var(--accent)] text-white font-medium'
                        : 'bg-[var(--l4-recessed)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>

            <input
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="议题标题，如：如何帮大二学生建立复阻抗的物理直觉？"
              className="w-full h-10.5 px-3.5 rounded-[12px] surface-recessed text-[13px] outline-none"
            />

            <textarea
              required
              rows={4}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="描述你在课堂上遇到的难点、尝试过的演示方法或想征求同行意见的命题思路…"
              className="w-full p-3.5 rounded-[12px] surface-recessed text-[13px] leading-relaxed outline-none resize-none"
            />

            <div className="flex justify-end gap-2 pt-1">
              <SpecularButton type="button" variant="ghost" size="sm" onClick={() => setComposeOpen(false)}>
                取消
              </SpecularButton>
              <SpecularButton type="submit" variant="primary" size="sm">
                发布到教研广场
              </SpecularButton>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
