import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  ChevronRight,
  FileText,
  MoreHorizontal,
  Plus,
  Search,
  Send,
  Smile,
  X,
} from 'lucide-react';
import { TeacherNavKey } from '../../types';
import { TEACHER_ASSET_BASE } from './TeacherEditorialAssets';

interface MessageCenterViewProps {
  teacherName: string;
  onOpenAssignment: () => void;
  onNavigate: (nav: TeacherNavKey) => void;
}

type MsgTopTab = 'conversations' | 'notices' | 'contacts';
type ConvFilter = 'all' | 'unread' | 'group';

interface ChatBubble {
  id: string;
  sender: 'other' | 'me';
  senderName: string;
  avatar: string;
  text: string;
  timestampDivider?: string;
  assignmentCard?: {
    tag: string;
    title: string;
    subtitle: string;
  };
}

interface ConversationThread {
  id: string;
  title: string;
  memberLabel: string;
  preview: string;
  time: string;
  unread: number;
  isGroup: boolean;
  avatarKind: 'class' | 'group4' | 'bell' | 'photo' | 'office';
  avatarSrc?: string;
  messages: ChatBubble[];
}

const PLAZA = `${TEACHER_ASSET_BASE}/plaza`;

const INITIAL_CONVERSATIONS: ConversationThread[] = [
  {
    id: 'conv-ee2401',
    title: '电气2401班',
    memberLabel: '42 人',
    preview: '许嘉宁：作业已提交',
    time: '14:32',
    unread: 3,
    isGroup: true,
    avatarKind: 'class',
    avatarSrc: `${TEACHER_ASSET_BASE}/msg-avatar-class.png`,
    messages: [
      {
        id: 'm-1',
        sender: 'other',
        senderName: '许嘉宁',
        avatar: `${TEACHER_ASSET_BASE}/msg-avatar-xu.png`,
        timestampDivider: '今天 14:20',
        text: '老师，第四章课后作业我已经提交了，麻烦您批阅一下～',
        assignmentCard: {
          tag: '作业提交通知',
          title: '第四章课后作业',
          subtitle: '已有 34 人提交 · 8 人待提交',
        },
      },
      {
        id: 'm-2',
        sender: 'me',
        senderName: '周明远',
        avatar: `${TEACHER_ASSET_BASE}/avatar-zhou.png`,
        text: '好的，我会尽快批阅，\n有同学在实验报告里注意一下数据单位。',
      },
      {
        id: 'm-3',
        sender: 'other',
        senderName: '许嘉宁',
        avatar: `${TEACHER_ASSET_BASE}/msg-avatar-xu.png`,
        text: '收到！',
      },
    ],
  },
  {
    id: 'conv-group',
    title: '课程组讨论',
    memberLabel: '8 人',
    preview: '陈晨：下周教研会改到周五',
    time: '10:24',
    unread: 0,
    isGroup: true,
    avatarKind: 'group4',
    messages: [
      {
        id: 'mg-1',
        sender: 'other',
        senderName: '陈晨',
        avatar: `${PLAZA}/avatar-chen.png`,
        timestampDivider: '今天 10:24',
        text: '各位老师，下周《电路原理》期中命题教研会改到周五下午 14:30，地点在电气楼 305。',
      },
      {
        id: 'mg-2',
        sender: 'other',
        senderName: '李思瑶',
        avatar: `${PLAZA}/avatar-li.png`,
        text: '收到，我会带戴维南实验课的评分细则一起讨论。',
      },
    ],
  },
  {
    id: 'conv-affair',
    title: '教学事务通知',
    memberLabel: '系统通知',
    preview: '关于期末教学安排的通知',
    time: '昨天',
    unread: 0,
    isGroup: false,
    avatarKind: 'bell',
    messages: [
      {
        id: 'ma-1',
        sender: 'other',
        senderName: '教学事务通知',
        avatar: `${TEACHER_ASSET_BASE}/avatar-zhou.png`,
        timestampDivider: '昨天 16:05',
        text: '请各课程负责人于第 14 周前完成平时成绩与实验成绩核验，并在「成绩管理」中提交草稿。',
      },
    ],
  },
  {
    id: 'conv-li',
    title: '李思瑶',
    memberLabel: '浙江大学 · 同行教师',
    preview: '实验课的评分标准我再确认...',
    time: '11月28日',
    unread: 0,
    isGroup: false,
    avatarKind: 'photo',
    avatarSrc: `${PLAZA}/avatar-li.png`,
    messages: [
      {
        id: 'ml-1',
        sender: 'other',
        senderName: '李思瑶',
        avatar: `${PLAZA}/avatar-li.png`,
        timestampDivider: '11月28日 19:12',
        text: '周老师您好，戴维南等效实验课的评分标准我再确认一下误差带权重，晚点发新版 PDF 给您参考。',
      },
    ],
  },
  {
    id: 'conv-office',
    title: '教务处',
    memberLabel: '校级教务通知',
    preview: '教学材料提交提醒',
    time: '11月27日',
    unread: 0,
    isGroup: false,
    avatarKind: 'office',
    messages: [
      {
        id: 'mo-1',
        sender: 'other',
        senderName: '教务处',
        avatar: `${TEACHER_ASSET_BASE}/avatar-zhou.png`,
        timestampDivider: '11月27日 09:30',
        text: '2026–2027 学年第一学期《电路原理》期中教学档案与实验教学日志归档通道已开放。',
      },
    ],
  },
];

const NOTICES_LIST = [
  { id: 'nt-1', title: '关于期末教学安排的通知', source: '教学事务通知', time: '昨天 16:05', summary: '请于第 14 周前核验电气2401班、自动化2402班平时成绩与实验成绩比例。', unread: true },
  { id: 'nt-2', title: '第四章课后作业批阅进度提醒', source: '铃后教学助手', time: '今天 14:32', summary: '电气2401班已有 34/42 位学生提交作业，其中 8 份待批阅。', unread: true },
  { id: 'nt-3', title: '教学材料提交提醒', source: '教务处', time: '11月27日', summary: '请上传第四章实验指导书及学生代表性实验报告样本。', unread: false },
];

const CONTACTS_LIST = [
  { id: 'ct-1', name: '许嘉宁', role: '电气2401班 · 学习委员', avatar: `${TEACHER_ASSET_BASE}/msg-avatar-xu.png`, convId: 'conv-ee2401' },
  { id: 'ct-2', name: '李思瑶', role: '浙江大学 · 电路课程同行', avatar: `${PLAZA}/avatar-li.png`, convId: 'conv-li' },
  { id: 'ct-3', name: '张晓东', role: '清华大学 · 实验教学同行', avatar: `${PLAZA}/avatar-zhang.png`, convId: 'conv-group' },
  { id: 'ct-4', name: '王睿', role: '上海交通大学 · 教学设计', avatar: `${PLAZA}/avatar-wang.png`, convId: 'conv-group' },
  { id: 'ct-5', name: '陈晨', role: '南京大学 · 课程组联络人', avatar: `${PLAZA}/avatar-chen.png`, convId: 'conv-group' },
];

const QUICK_EMOJIS = ['👍', '👏', '✅', '📘', '⚡', '🤝'];

const ConversationAvatar: React.FC<{ conv: ConversationThread; size?: 'md' | 'lg' }> = ({ conv, size = 'md' }) => {
  const cls = size === 'lg' ? 'w-[44px] h-[44px]' : 'w-[44px] h-[44px]';
  if ((conv.avatarKind === 'class' || conv.avatarKind === 'photo') && conv.avatarSrc) {
    return (
      <img
        src={conv.avatarSrc}
        alt={conv.title}
        className={`${cls} rounded-full object-cover shrink-0 select-none`}
        draggable={false}
      />
    );
  }
  if (conv.avatarKind === 'group4') {
    return (
      <div className={`${cls} rounded-[14px] bg-[#F1EFF6] p-1 grid grid-cols-2 gap-0.5 shrink-0 overflow-hidden`}>
        <img src={`${PLAZA}/avatar-chen.png`} alt="" className="w-full h-full rounded-full object-cover" />
        <img src={`${PLAZA}/avatar-li.png`} alt="" className="w-full h-full rounded-full object-cover" />
        <img src={`${PLAZA}/avatar-zhang.png`} alt="" className="w-full h-full rounded-full object-cover" />
        <img src={`${PLAZA}/avatar-wang.png`} alt="" className="w-full h-full rounded-full object-cover" />
      </div>
    );
  }
  if (conv.avatarKind === 'bell') {
    return (
      <div className={`${cls} rounded-full bg-[#F3F2F8] text-[#35384D] flex items-center justify-center shrink-0`}>
        <Bell size={20} strokeWidth={1.6} />
      </div>
    );
  }
  return (
    <div className={`${cls} rounded-full bg-[#F3F2F8] text-[#35384D] flex items-center justify-center shrink-0`}>
      <Building2 size={20} strokeWidth={1.6} />
    </div>
  );
};

export const MessageCenterView: React.FC<MessageCenterViewProps> = ({
  teacherName,
  onOpenAssignment,
}) => {
  const [topTab, setTopTab] = useState<MsgTopTab>('conversations');
  const [convFilter, setConvFilter] = useState<ConvFilter>('all');
  const [search, setSearch] = useState('');
  const [conversations, setConversations] = useState<ConversationThread[]>(INITIAL_CONVERSATIONS);
  const [activeConvId, setActiveConvId] = useState<string>('conv-ee2401');
  const [draft, setDraft] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const triggerToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2200);
  };

  const visibleConversations = useMemo(() => {
    return conversations.filter((c) => {
      if (convFilter === 'unread' && c.unread === 0) return false;
      if (convFilter === 'group' && !c.isGroup) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!c.title.toLowerCase().includes(q) && !c.preview.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [conversations, convFilter, search]);

  const activeConv = conversations.find((c) => c.id === activeConvId) || conversations[0];

  const handleSelectConv = (id: string) => {
    setActiveConvId(id);
    if (id !== activeConvId) {
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, unread: 0 } : c)));
    }
  };

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const msg: ChatBubble = {
      id: `m-${Date.now()}`,
      sender: 'me',
      senderName: teacherName || '周明远',
      avatar: `${TEACHER_ASSET_BASE}/avatar-zhou.png`,
      text,
    };
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConv.id
          ? { ...c, unread: 0, time: '刚刚', preview: `${teacherName || '周明远'}：${text}`, messages: [...c.messages, msg] }
          : c
      )
    );
    setDraft('');
    setEmojiOpen(false);
  };

  return (
    <div className="h-full w-full flex flex-col relative overflow-hidden">
      {toast && (
        <div className="fixed top-5 right-8 z-50 px-4 py-2 rounded-full bg-[#1C1F36]/92 text-white text-[13px] shadow-lg view-enter pointer-events-none">
          {toast}
        </div>
      )}

      {/* ================================================================= */}
      {/* TOP HEADER BAR WITH SUBTLE TOP-RIGHT LAVENDER RIBBON WASH          */}
      {/* ================================================================= */}
      <header className="relative h-[68px] shrink-0 px-7 flex items-center justify-between gap-6 overflow-hidden">
        {/* Soft Ethereal Top-Right Lavender-Rose Ribbon Accent */}
        <svg
          aria-hidden="true"
          viewBox="0 0 420 72"
          fill="none"
          className="pointer-events-none select-none absolute right-0 top-0 h-full w-[420px] opacity-85"
        >
          <defs>
            <linearGradient id="msg-top-wave" x1="0" y1="0" x2="1" y2="0.8">
              <stop offset="0%" stopColor="#DDD9FB" stopOpacity="0" />
              <stop offset="48%" stopColor="#D6D1FA" stopOpacity="0.46" />
              <stop offset="100%" stopColor="#F4E6F2" stopOpacity="0.24" />
            </linearGradient>
          </defs>
          <path d="M40 72 C130 62, 230 20, 320 0 L420 0 L420 72 Z" fill="url(#msg-top-wave)" />
        </svg>

        <div className="relative z-10 flex items-center h-full">
          <h1 className="text-[24px] font-bold text-[#181B32] tracking-[0.02em] whitespace-nowrap">消息中心</h1>

          <nav className="ml-10 flex items-center gap-9 h-full" aria-label="消息中心标签">
            {(
              [
                { key: 'conversations', label: '会话' },
                { key: 'notices', label: '通知' },
                { key: 'contacts', label: '通讯录' },
              ] as const
            ).map((t) => {
              const active = topTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTopTab(t.key)}
                  className={`relative h-full inline-flex items-center text-[16px] cursor-pointer transition-colors whitespace-nowrap ${
                    active ? 'text-[#524AD6] font-semibold' : 'text-[#35384D] hover:text-[#181B32] font-normal'
                  }`}
                >
                  <span>{t.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 bottom-1.5 h-[2.5px] rounded-full bg-[#6659E6]"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="relative z-10 flex items-center gap-4 text-[#30344A]">
          <button
            type="button"
            aria-label="搜索消息"
            onClick={() => {
              setTopTab('conversations');
              window.setTimeout(() => searchInputRef.current?.focus(), 40);
            }}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/75 cursor-pointer transition-colors"
          >
            <Search size={19} strokeWidth={1.7} />
          </button>
          <button
            type="button"
            aria-label="发起新会话"
            onClick={() => setNewChatOpen(true)}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/75 cursor-pointer transition-colors"
          >
            <Plus size={21} strokeWidth={1.7} />
          </button>
        </div>
      </header>

      {/* ================================================================= */}
      {/* TAB 1: 会话 — 2-PANE FLOATING WHITE WORKSPACE                      */}
      {/* ================================================================= */}
      {topTab === 'conversations' && (
        <div className="flex-1 min-h-0 px-5 pb-5 pt-1 flex gap-4">
          {/* LEFT PANE: CONVERSATION LIST */}
          <aside className="w-[324px] xl:w-[348px] shrink-0 rounded-[18px] bg-white/96 border border-[#F1EFF6] shadow-[0_10px_28px_-18px_rgba(38,40,84,0.12)] flex flex-col overflow-hidden">
            {/* Search Input */}
            <div className="px-4 pt-4">
              <div className="h-[38px] px-3.5 rounded-[11px] bg-[#FAF9FC] border border-[#EAE8F2] flex items-center gap-2">
                <Search size={15.5} strokeWidth={1.7} className="text-[#7D8094] shrink-0" />
                <input
                  ref={searchInputRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="搜索联系人、群聊或消息"
                  className="w-full bg-transparent text-[13.5px] text-[#1A1D32] placeholder:text-[#8E90A4] outline-none"
                />
                {search && (
                  <button type="button" onClick={() => setSearch('')} className="text-[#8E90A4] cursor-pointer">
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* Filter Pills: 全部 | 未读 | 群聊 */}
            <div className="px-4 pt-3.5 pb-3 flex items-center gap-2.5">
              {(
                [
                  { key: 'all', label: '全部' },
                  { key: 'unread', label: '未读' },
                  { key: 'group', label: '群聊' },
                ] as const
              ).map((f) => {
                const active = convFilter === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setConvFilter(f.key)}
                    className={`h-[30px] px-4 rounded-full text-[13.5px] cursor-pointer transition-all ${
                      active
                        ? 'bg-[#F2F0FD] border border-[#7D72EB] text-[#524AD6] font-semibold'
                        : 'bg-[#F7F6FA] border border-transparent text-[#3A3D52] hover:bg-[#EFEDF7]'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {/* Conversation Rows */}
            <div className="flex-1 overflow-y-auto no-scrollbar px-2.5 pb-3 space-y-1">
              {visibleConversations.map((conv) => {
                const active = conv.id === activeConv.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => handleSelectConv(conv.id)}
                    className={`w-full px-3 py-3 rounded-[13px] flex items-center gap-3 text-left cursor-pointer transition-colors ${
                      active ? 'bg-[#F3F1FC]' : 'hover:bg-[#FAF9FD]'
                    }`}
                  >
                    <ConversationAvatar conv={conv} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[15.5px] font-semibold text-[#181B32] truncate">{conv.title}</span>
                        <span className="text-[12.5px] text-[#84879B] tabular-nums shrink-0">{conv.time}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="text-[13.5px] text-[#787B90] truncate">{conv.preview}</span>
                        {conv.unread > 0 && (
                          <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#6659E6] text-white text-[11.5px] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                            {conv.unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* RIGHT PANE: LIVE CONVERSATION STREAM & COMPOSER */}
          <section className="flex-1 min-w-0 rounded-[18px] bg-white/96 border border-[#F1EFF6] shadow-[0_10px_28px_-18px_rgba(38,40,84,0.12)] flex flex-col overflow-hidden">
            {/* Chat Header */}
            <div className="h-[70px] px-6 border-b border-[#F2F0F7] flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3.5 min-w-0">
                <ConversationAvatar conv={activeConv} size="lg" />
                <div className="min-w-0 leading-tight">
                  <div className="text-[17.5px] font-bold text-[#181B32] truncate">{activeConv.title}</div>
                  <div className="text-[13px] text-[#7D8094] mt-1">{activeConv.memberLabel}</div>
                </div>
              </div>
              <button
                type="button"
                aria-label="会话设置"
                onClick={() => triggerToast(`当前会话：${activeConv.title}（${activeConv.memberLabel}）`)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#35384D] hover:bg-[#F5F4FA] cursor-pointer"
              >
                <MoreHorizontal size={20} />
              </button>
            </div>

            {/* Message Feed */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 bg-[#FDFCFE]/55">
              {activeConv.messages.map((m) => (
                <div key={m.id} className="space-y-4">
                  {m.timestampDivider && (
                    <div className="text-center text-[13px] text-[#8E90A4] tabular-nums">{m.timestampDivider}</div>
                  )}

                  {m.sender === 'other' ? (
                    <div className="flex items-start gap-3">
                      <img
                        src={m.avatar}
                        alt={m.senderName}
                        className="w-[38px] h-[38px] rounded-full object-cover shrink-0 mt-0.5 select-none"
                        draggable={false}
                      />
                      <div className="max-w-[76%] min-w-0">
                        <div className="text-[13px] text-[#66697E] mb-1.5">{m.senderName}</div>
                        <div className="inline-block px-4 py-3 rounded-[14px] rounded-tl-[4px] bg-white border border-[#F1EFF6] text-[15px] text-[#1D2034] leading-[1.6] shadow-[0_2px_10px_-6px_rgba(38,40,84,0.08)] whitespace-pre-line">
                          {m.text}
                        </div>

                        {m.assignmentCard && (
                          <button
                            type="button"
                            onClick={onOpenAssignment}
                            className="mt-3 w-[388px] max-w-full px-4.5 py-4 rounded-[14px] bg-[#F5F3FC] hover:bg-[#EEEBF9] border border-[#ECE9F8] flex items-center justify-between gap-4 text-left cursor-pointer transition-colors group"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <span className="w-[30px] h-[30px] rounded-[8px] bg-[#EAE6FC] text-[#6659E6] flex items-center justify-center shrink-0 mt-0.5">
                                <FileText size={16.5} strokeWidth={1.8} />
                              </span>
                              <div className="min-w-0">
                                <div className="text-[13.5px] text-[#4F5268]">{m.assignmentCard.tag}</div>
                                <div className="text-[16.5px] font-bold text-[#181B32] mt-1 group-hover:text-[#524AD6] transition-colors">
                                  {m.assignmentCard.title}
                                </div>
                                <div className="text-[13.5px] text-[#66697E] mt-1 tabular-nums">
                                  {m.assignmentCard.subtitle}
                                </div>
                              </div>
                            </div>
                            <ChevronRight size={18} className="text-[#3A3D52] shrink-0" />
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-end gap-3">
                      <div className="max-w-[68%] px-4.5 py-3 rounded-[14px] rounded-tr-[4px] bg-[#EAE7FC] text-[15px] text-[#1D2034] leading-[1.6] whitespace-pre-line">
                        {m.text}
                      </div>
                      <img
                        src={m.avatar}
                        alt={m.senderName}
                        className="w-[38px] h-[38px] rounded-full object-cover shrink-0 mt-0.5 select-none"
                        draggable={false}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Bottom Composer */}
            <div className="relative px-5 py-3.5 border-t border-[#F2F0F7] bg-white shrink-0">
              {emojiOpen && (
                <div className="absolute right-16 bottom-[64px] surface-elevated px-3 py-2 flex items-center gap-2 z-30 view-enter">
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        setDraft((d) => d + em);
                        setEmojiOpen(false);
                      }}
                      className="w-8 h-8 rounded-full hover:bg-[#F3F1FC] text-[17px] cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={handleSend} className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="附加作业或通知"
                  onClick={() => {
                    setDraft((d) => (d ? d : '请尚未提交第四章课后作业的同学在今晚 22:00 前完成提交。'));
                    triggerToast('已插入快捷催交通知文案');
                  }}
                  className="w-[34px] h-[34px] rounded-full border border-[#DCDCE6] text-[#4E5166] hover:bg-[#F5F4FA] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <Plus size={18} strokeWidth={1.7} />
                </button>

                <div className="flex-1 h-[42px] px-4 rounded-full bg-[#FAF9FC] border border-[#EAE8F2] focus-within:border-[#897EF2] focus-within:bg-white flex items-center gap-2 transition-colors">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="发送消息..."
                    className="w-full bg-transparent text-[14.5px] text-[#1A1D32] placeholder:text-[#8E90A4] outline-none"
                  />
                  <button
                    type="button"
                    aria-label="选择表情"
                    onClick={() => setEmojiOpen((v) => !v)}
                    className="text-[#6E7186] hover:text-[#5B4EE0] cursor-pointer shrink-0"
                  >
                    <Smile size={20} strokeWidth={1.6} />
                  </button>
                </div>

                <button
                  type="submit"
                  aria-label="发送消息"
                  className="w-[38px] h-[38px] rounded-full bg-[#9287F2] hover:bg-[#6659E6] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_-6px_rgba(102,89,230,0.6)] cursor-pointer transition-colors"
                >
                  <Send size={16.5} strokeWidth={1.85} className="-ml-0.5 mt-0.5" />
                </button>
              </form>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: 通知                                                        */}
      {/* ================================================================= */}
      {topTab === 'notices' && (
        <div className="flex-1 px-7 pb-6 pt-2 overflow-y-auto">
          <div className="rounded-[18px] bg-white/96 border border-[#F1EFF6] shadow-[0_10px_28px_-18px_rgba(38,40,84,0.12)] divide-y divide-[#F2F0F7]">
            {NOTICES_LIST.map((n) => (
              <div key={n.id} className="p-5 flex items-start justify-between gap-4 hover:bg-[#FAF9FD] transition-colors">
                <div className="flex items-start gap-3.5 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-[#F3F1FC] text-[#5B4EE0] flex items-center justify-center shrink-0">
                    <Bell size={18} strokeWidth={1.65} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[15.5px] font-semibold text-[#181B32]">{n.title}</span>
                      {n.unread && <span className="w-2 h-2 rounded-full bg-[#6659E6]" />}
                    </div>
                    <p className="text-[14px] text-[#5C5F73] mt-1">{n.summary}</p>
                    <div className="text-[12.5px] text-[#8E90A4] mt-1.5">
                      {n.source} · {n.time}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenAssignment}
                  className="text-[13.5px] font-medium text-[#524AD6] hover:underline shrink-0 cursor-pointer"
                >
                  前往查看
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: 通讯录                                                      */}
      {/* ================================================================= */}
      {topTab === 'contacts' && (
        <div className="flex-1 px-7 pb-6 pt-2 overflow-y-auto">
          <div className="rounded-[18px] bg-white/96 border border-[#F1EFF6] shadow-[0_10px_28px_-18px_rgba(38,40,84,0.12)] divide-y divide-[#F2F0F7]">
            {CONTACTS_LIST.map((ct) => (
              <div key={ct.id} className="p-4.5 flex items-center justify-between gap-4 hover:bg-[#FAF9FD] transition-colors">
                <div className="flex items-center gap-3.5 min-w-0">
                  <img src={ct.avatar} alt={ct.name} className="w-[42px] h-[42px] rounded-full object-cover shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[15.5px] font-semibold text-[#181B32]">{ct.name}</div>
                    <div className="text-[13px] text-[#7D8094] mt-0.5">{ct.role}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveConvId(ct.convId);
                    setTopTab('conversations');
                  }}
                  className="h-8.5 px-4 rounded-full bg-[#F0EEFC] hover:bg-[#E4E0FA] text-[#524AD6] text-[13.5px] font-medium cursor-pointer"
                >
                  发消息
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Start New Conversation Modal */}
      {newChatOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setNewChatOpen(false)}
        >
          <div className="surface-elevated view-enter w-full max-w-[420px] p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
              <h3 className="teacher-editorial-serif text-[19px] font-bold text-[#181B32]">发起新会话</h3>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-2">
              {CONTACTS_LIST.map((ct) => (
                <button
                  key={ct.id}
                  type="button"
                  onClick={() => {
                    setActiveConvId(ct.convId);
                    setTopTab('conversations');
                    setNewChatOpen(false);
                  }}
                  className="w-full p-2.5 rounded-[12px] hover:bg-[#F5F3FC] flex items-center gap-3 text-left cursor-pointer"
                >
                  <img src={ct.avatar} alt={ct.name} className="w-9 h-9 rounded-full object-cover" />
                  <div>
                    <div className="text-[14.5px] font-semibold text-[#181B32]">{ct.name}</div>
                    <div className="text-[12px] text-[#7D8094]">{ct.role}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
