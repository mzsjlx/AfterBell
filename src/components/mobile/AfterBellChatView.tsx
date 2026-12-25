import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Pin,
  BellOff,
  Ellipsis,
  ArrowUp,
  Megaphone,
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  FileText,
  Image as ImageIcon,
  MessageSquareText,
  Plus,
  Search,
  Send,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react';
import { PhoneStatusBar } from '../shared/MobileLayout';
import { STUDENT_ASSET_BASE } from '../student/StudentDuskAssets';

export interface ChatBubbleMessage {
  id: string;
  sender: 'me' | 'peer';
  text: string;
  time: string;
}

export interface ChatThreadModel {
  id: string;
  name: string;
  roleLabel: string;
  isGroup: boolean;
  avatarKind: 'photo' | 'group_purple' | 'group_amber' | 'group_peach' | 'initial';
  avatarSrc?: string;
  initialChar?: string;
  messages: ChatBubbleMessage[];
}

interface AfterBellChatViewProps {
  role: 'teacher' | 'student';
  framed?: boolean;
  thread: ChatThreadModel;
  groupMemberNames?: string[];
  onBack: () => void;
  onSend: (text: string) => void;
  onClearHistory?: () => void;
  preferences?: { pinned: boolean; muted: boolean };
  onPreferencesChange?: (prefs: { pinned: boolean; muted: boolean }) => void;
}

export function parseRichNotice(text: string): { tag: string; body: string } | null {
  const m = text.match(/^【([^】]{2,12})】\s*([\s\S]+)$/);
  if (!m) return null;
  return { tag: m[1], body: m[2].trim() };
}

export function parseGroupPeerSender(text: string, isGroup: boolean): { senderName?: string; content: string } {
  if (!isGroup) return { content: text };
  const m = text.match(/^([\u4e00-\u9fa5A-Za-z0-9]{2,6})[：:]\s*([\s\S]+)$/);
  if (!m || text.startsWith('【')) return { content: text };
  return { senderName: m[1], content: m[2] };
}

// The original messaging API sends text. These actions create editable drafts.
export const TEACHER_QUICK_REPLIES = [
  '收到，我课后会补充一道同类例题。',
  '先把思路写下来，我们一起看看卡在哪一步。',
  '记得按时交作业，有疑问随时来问我。',
  '下节课我们再用五分钟讲讲这道题。',
];
export const STUDENT_QUICK_REPLIES = [
  '收到老师，我马上对照课件核对一遍！',
  '老师，这一步可以再讲讲吗？',
  '谢谢老师，我明白啦！',
  '好的，我会提前整理好预习笔记。',
];
export const TEACHER_TOOLS = [
  { icon: FileText, label: '发送课件', text: '【课件分享】' },
  { icon: Bell, label: '作业提醒', text: '【作业提醒】' },
  { icon: BookOpen, label: '课堂通知', text: '【课堂通知】' },
  { icon: ImageIcon, label: '解题图示', text: '【解题图示】' },
];
export const STUDENT_TOOLS = [
  { icon: ImageIcon, label: '发送手写稿', text: '【作业草稿】' },
  { icon: BookOpen, label: '分享笔记', text: '【课堂笔记】' },
  { icon: FileText, label: '求助例题', text: '【答疑请教】' },
  { icon: Bell, label: '请假报备', text: '【课堂报备】' },
];

type DetailPage = 'thread' | 'info' | 'search' | 'members' | 'notices';
export function highlight(text: string, query: string) {
  const start = text.toLowerCase().indexOf(query.toLowerCase());
  if (!query || start < 0) return text;
  return (
    <>
      {text.slice(0, start)}
      <mark>{text.slice(start, start + query.length)}</mark>
      {text.slice(start + query.length)}
    </>
  );
}

function Badge({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span
      className="lt-badge"
      data-tone={name.charCodeAt(0) % 3}
      style={{ width: size, height: size }}
      aria-hidden
    >
      {name.slice(-1)}
    </span>
  );
}

export const AfterBellChatView: React.FC<AfterBellChatViewProps> = ({
  role,
  framed = false,
  thread,
  groupMemberNames = [],
  onBack,
  onSend,
  onClearHistory,
  preferences,
  onPreferencesChange,
}) => {
  const [draft, setDraft] = useState('');
  const [drawerMode, setDrawerMode] = useState<'none' | 'plus' | 'quick'>('none');
  const [page, setPage] = useState<DetailPage>('thread');
  const [prior, setPrior] = useState<'thread' | 'info'>('thread');
  const [query, setQuery] = useState('');
  const [localPrefs, setLocalPrefs] = useState(preferences ?? { pinned: false, muted: false });
  const [confirmClear, setConfirmClear] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [highlightId, setHighlightId] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const focusRef = useRef<HTMLElement>(null);
  const lastScroll = useRef<number | null>(null);
  const visibleMessages = useMemo(
    () => thread.messages.filter((m) => !hidden.has(m.id)),
    [thread.messages, hidden],
  );
  const notices = useMemo(
    () => visibleMessages.filter((m) => parseRichNotice(parseGroupPeerSender(m.text, thread.isGroup).content)),
    [visibleMessages, thread.isGroup],
  );
  const { pinned, muted } = preferences ?? localPrefs;
  const updatePref = (key: 'pinned' | 'muted') => {
    const next = { pinned, muted };
    next[key] = !next[key];
    setLocalPrefs(next);
    onPreferencesChange?.(next);
  };

  useEffect(() => {
    setHidden(new Set());
    setPage('thread');
    setQuery('');
    setDrawerMode('none');
    setConfirmClear(false);
    setDraft('');
    setHighlightId('');
    lastScroll.current = null;
  }, [thread.id]);

  useEffect(() => {
    if (page !== 'thread') return;
    if (highlightId && focusRef.current) {
      focusRef.current.scrollIntoView({ block: 'center' });
      const timer = setTimeout(() => setHighlightId(''), 1900);
      return () => clearTimeout(timer);
    }
    const list = listRef.current;
    if (list) {
      list.scrollTop = lastScroll.current ?? list.scrollHeight;
      lastScroll.current = null;
    }
  }, [visibleMessages.length, page, drawerMode]);

  const openPage = (next: DetailPage) => {
    if (page === 'thread') lastScroll.current = listRef.current?.scrollTop ?? null;
    if (page === 'thread' || page === 'info') setPrior(page);
    setQuery('');
    setDrawerMode('none');
    setHighlightId('');
    setPage(next);
  };

  const jumpTo = (id: string) => {
    setHighlightId(id);
    setPage('thread');
    lastScroll.current = null;
  };

  const myAvatar =
    role === 'teacher' ? `${STUDENT_ASSET_BASE}/avatar-zhou.png` : `${STUDENT_ASSET_BASE}/avatar-lin.png`;
  const quickReplies = role === 'teacher' ? TEACHER_QUICK_REPLIES : STUDENT_QUICK_REPLIES;
  const tools = role === 'teacher' ? TEACHER_TOOLS : STUDENT_TOOLS;
  const ready = Boolean(draft.trim()) && !tools.some((tool) => draft.trim() === tool.text);
  const submitText = (raw?: string) => {
    const val = (raw ?? draft).trim();
    if (!val || (raw === undefined && !ready)) return;
    onSend(val);
    if (raw === undefined) setDraft('');
    setDrawerMode('none');
  };

  const avatar = (size = 36, overrideChar?: string) => {
    if (!overrideChar && thread.avatarKind === 'photo' && thread.avatarSrc)
      return (
        <img className="lt-face" src={thread.avatarSrc} alt="" width={size} height={size} draggable={false} />
      );
    if (!overrideChar && thread.isGroup) {
      const GroupIcon =
        thread.avatarKind === 'group_peach' || thread.avatarKind === 'group_amber' ? UsersRound : BookOpen;
      return (
        <span
          className="lt-group"
          data-gold={thread.avatarKind !== 'group_purple'}
          style={{ width: size, height: size }}
        >
          <GroupIcon size={Math.round(size * 0.49)} />
        </span>
      );
    }
    return <Badge name={overrideChar || thread.initialChar || thread.name} size={size} />;
  };
  const find = query.trim().toLowerCase();
  const hits = (page === 'notices' ? notices : visibleMessages)
    .filter((m) => m.text.toLowerCase().includes(find))
    .reverse();
  const names = groupMemberNames.filter((n) => n.toLowerCase().includes(find));
  const pageTitle = {
    info: thread.isGroup ? '群聊详情' : '聊天详情',
    members: '群成员',
    search: '查找聊天记录',
    notices: '通知与分享',
    thread: thread.name,
  };
  const group = thread.isGroup;
  const isDetail = page !== 'thread';
  const back = () => {
    if (!isDetail) return onBack();
    setConfirmClear(false);
    setQuery('');
    setPage(page === 'info' ? 'thread' : prior);
  };
  return (
    <div className="lt-room absolute inset-0 z-40 flex flex-col" data-page={page}>
      {framed && <PhoneStatusBar tone="dark" />}
      <header className="lt-top">
        <button
          type="button"
          aria-label={
            !isDetail ? '返回消息列表' : page === 'info' || prior === 'thread' ? '返回聊天' : '返回详情'
          }
          onClick={back}
        >
          <ChevronLeft size={24} />
        </button>
        {isDetail ? (
          <h2>{pageTitle[page]}</h2>
        ) : (
          <>
            <button className="lt-title" type="button" onClick={() => openPage('info')}>
              {avatar(40)}
              <span>
                <strong>
                  {thread.name}
                  {pinned && <Pin size={12} />}
                  {muted && <BellOff size={12} />}
                </strong>
                <small>{thread.roleLabel}</small>
              </span>
            </button>
            <button type="button" aria-label="查找聊天记录" onClick={() => openPage('search')}>
              <Search size={20} />
            </button>
            <button type="button" aria-label="聊天详情" onClick={() => openPage('info')}>
              <Ellipsis size={23} />
            </button>
          </>
        )}
      </header>

      {page === 'info' && (
        <main className="lt-panel no-scrollbar">
          <section className="lt-id">
            {avatar(60)}
            <h3>{thread.name}</h3>
            <p>{thread.roleLabel}</p>
          </section>

          {group && (
            <section className="lt-sheet">
              <button type="button" className="lt-row" onClick={() => openPage('members')}>
                群成员<em>{groupMemberNames.length}</em>
                <ChevronRight size={17} />
              </button>
              <button
                type="button"
                className="lt-members"
                aria-label="查看群成员"
                onClick={() => openPage('members')}
              >
                {groupMemberNames.slice(0, 5).map((name, i) => (
                  <span key={name + i}>
                    <Badge name={name} />
                    <small>{name}</small>
                  </span>
                ))}
              </button>
            </section>
          )}

          <section className="lt-sheet">
            <button type="button" className="lt-row" onClick={() => openPage('search')}>
              <Search />
              查找聊天记录
              <ChevronRight />
            </button>
            {(group || notices.length > 0) && (
              <button type="button" className="lt-row" onClick={() => openPage('notices')}>
                <Megaphone />
                通知与分享<em>{notices.length}</em>
                <ChevronRight />
              </button>
            )}
          </section>
          <section className="lt-sheet">
            <button
              type="button"
              className="lt-row"
              role="switch"
              aria-checked={pinned}
              onClick={() => updatePref('pinned')}
            >
              <Pin />
              置顶聊天
              <i />
            </button>
            <button
              type="button"
              className="lt-row"
              role="switch"
              aria-checked={muted}
              onClick={() => updatePref('muted')}
            >
              <BellOff />
              消息免打扰
              <i />
            </button>
          </section>
          <button type="button" className="lt-clear" onClick={() => setConfirmClear(true)}>
            清空聊天记录
          </button>
        </main>
      )}
      {confirmClear && (
        <div className="lt-shade" onClick={() => setConfirmClear(false)}>
          <div
            className="lt-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-label="确认清空聊天记录"
            onClick={(e) => e.stopPropagation()}
          >
            <Trash2 size={24} />
            <h3>清空聊天记录？</h3>
            <p>仅清空本次会话里的记录，不影响对方。</p>
            <div>
              <button type="button" autoFocus onClick={() => setConfirmClear(false)}>
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  setHidden(new Set(thread.messages.map((m) => m.id)));
                  onClearHistory?.();
                  setConfirmClear(false);
                  setPage('thread');
                }}
              >
                清空
              </button>
            </div>
          </div>
        </div>
      )}

      {(page === 'search' || page === 'members' || page === 'notices') && (
        <main key={page} className="lt-panel lt-search no-scrollbar">
          <label className="lt-query">
            <Search size={18} />
            <input
              type="search"
              value={query}
              autoFocus={page !== 'notices'}
              autoComplete="off"
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                page === 'members' ? '搜索成员姓名' : page === 'notices' ? '搜索通知与分享' : '搜索消息内容'
              }
            />
            {query && (
              <button type="button" aria-label="清除关键词" onClick={() => setQuery('')}>
                <X size={16} />
              </button>
            )}
          </label>
          <p className="lt-count">
            {find ? '找到' : '共'} {page === 'members' ? names.length + ' 位成员' : hits.length + ' 条消息'}
          </p>
          {page === 'members' ? (
            <section className="lt-sheet">
              {names.map((nm, i) => (
                <div className="lt-row" key={nm + i}>
                  <Badge name={nm} size={36} />
                  <span>{highlight(nm, find)}</span>
                </div>
              ))}
            </section>
          ) : (
            <section className="lt-sheet">
              {hits.map((m) => {
                const speaker = m.sender === 'me' ? '我' : parseGroupPeerSender(m.text, group).senderName;
                return (
                  <button type="button" className="lt-hit" key={m.id} onClick={() => jumpTo(m.id)}>
                    {m.sender === 'me' ? (
                      <img className="lt-face" src={myAvatar} alt="我" width={36} height={36} />
                    ) : (
                      avatar(36, speaker)
                    )}
                    <span>
                      <strong>
                        {speaker || thread.name}
                        <time>{m.time}</time>
                      </strong>
                      <span>{highlight(m.text, find)}</span>
                    </span>
                  </button>
                );
              })}
            </section>
          )}
          {(page === 'members' ? !names.length : !hits.length) && (
            <div className="lt-empty">
              <span aria-hidden className="letter-pet pose-mail" />
              {page === 'members'
                ? find
                  ? '未找到该成员'
                  : '暂无成员信息'
                : find
                  ? '未找到相关记录'
                  : '暂无记录'}
            </div>
          )}
        </main>
      )}

      {!isDetail && (
        <>
          <div
            ref={listRef}
            className="lt-river no-scrollbar"
            role="log"
            aria-label="对话消息"
            onClick={() => setDrawerMode('none')}
          >
            {visibleMessages.length === 0 && (
              <div className="lt-empty">
                <span aria-hidden className="letter-pet pose-mail" />
                还没有消息，打个招呼吧
              </div>
            )}
            {visibleMessages.map((m, idx) => {
              const prev = visibleMessages[idx - 1];
              const me = m.sender === 'me';
              const parsed = !me ? parseGroupPeerSender(m.text, group) : { content: m.text };
              const rich = parseRichNotice(parsed.content);
              const isLast = me && idx === visibleMessages.length - 1;
              const Icon = rich?.tag.includes('提醒') ? Bell : rich?.tag.includes('通知') ? Megaphone : FileText;
              return (
                <article
                  key={m.id}
                  data-me={me}
                  data-found={highlightId === m.id}
                  ref={highlightId === m.id ? focusRef : undefined}
                >
                  {m.time !== prev?.time && <time>{m.time}</time>}
                  {rich ? (
                    <button
                      type="button"
                      className="lt-card"
                      data-kind={Icon === FileText ? 'file' : 'notice'}
                      title="查看通知与分享"
                      onClick={() => openPage('notices')}
                    >
                      <strong>
                        <Icon size={16} />
                        {rich.tag}
                      </strong>
                      <span
                        className={Icon === FileText ? 'letter-pet pose-headset' : 'letter-pet pose-mail'}
                        aria-hidden
                      />
                      <p>{rich.body}</p>
                      <small>
                        {me ? '我' : parsed.senderName || thread.name}
                        <ChevronRight size={15} />
                      </small>
                    </button>
                  ) : (
                    <div className="lt-line">
                      {me ? (
                        <img className="lt-face" src={myAvatar} alt="我" width={34} height={34} />
                      ) : (
                        avatar(34, parsed.senderName)
                      )}
                      <div>
                        {parsed.senderName && <span>{parsed.senderName}</span>}
                        <p className="lt-bubble">{parsed.content}</p>
                      </div>
                    </div>
                  )}
                  {isLast && (
                    <small className="lt-read">
                      <Check size={12} />
                      已发送
                    </small>
                  )}
                </article>
              );
            })}
          </div>
          <footer className="lt-dock">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitText();
              }}
            >
              <button
                type="button"
                aria-label="快捷短语"
                aria-expanded={drawerMode === 'quick'}
                onClick={() => setDrawerMode((d) => (d === 'quick' ? 'none' : 'quick'))}
              >
                <MessageSquareText size={22} />
              </button>
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onFocus={() => setDrawerMode('none')}
                enterKeyHint="send"
                aria-label="输入消息"
                placeholder={group ? '发一条群消息…' : '发消息给 ' + thread.name + '…'}
              />
              {draft.trim() ? (
                <button
                  type="submit"
                  className="lt-send"
                  aria-label="发送消息"
                  disabled={!ready}
                  style={{ opacity: ready ? 1 : 0.45 }}
                >
                  <ArrowUp size={21} />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="更多功能"
                  aria-expanded={drawerMode === 'plus'}
                  onClick={() => setDrawerMode((d) => (d === 'plus' ? 'none' : 'plus'))}
                >
                  {drawerMode === 'plus' ? <X size={22} /> : <Plus size={23} />}
                </button>
              )}
            </form>
            {drawerMode === 'quick' && (
              <div className="lt-quick no-scrollbar">
                <h4>
                  快捷回复<small>轻点发送</small>
                </h4>
                {quickReplies.map((q) => (
                  <button type="button" key={q} onClick={() => submitText(q)}>
                    {q}
                    <Send size={15} />
                  </button>
                ))}
              </div>
            )}
            {drawerMode === 'plus' && (
              <div className="lt-tools">
                {tools.map(({ icon: Icon, label, text }) => (
                  <button
                    type="button"
                    key={label}
                    onClick={() => {
                      setDraft(text);
                      setDrawerMode('none');
                      inputRef.current?.focus();
                    }}
                  >
                    <span>
                      <Icon size={23} />
                    </span>
                    {label}
                  </button>
                ))}
              </div>
            )}
          </footer>
        </>
      )}
    </div>
  );
};
