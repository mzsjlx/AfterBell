import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  FileText,
  Image as ImageIcon,
  MessageSquareText,
  MoreHorizontal,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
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
}

function parseRichNotice(text: string): { tag: string; body: string } | null {
  const m = text.match(/^【([^】]{2,12})】\s*([\s\S]+)$/);
  if (!m) return null;
  return { tag: m[1], body: m[2].trim() };
}

function parseGroupPeerSender(text: string, isGroup: boolean): { senderName?: string; content: string } {
  if (!isGroup) return { content: text };
  const m = text.match(/^([\u4e00-\u9fa5A-Za-z0-9]{2,6})[：:]\s*([\s\S]+)$/);
  if (!m || text.startsWith('【')) return { content: text };
  return { senderName: m[1], content: m[2] };
}

const TEACHER_QUICK_REPLIES = [
  '收到，我课后在资料区补充一道同类型例题。',
  '这道题先把独立源置零，保留受控源再外加测试激励。',
  '辛苦按时提交本周作业，有卡壳随时联系我。',
  '明早课前 5 分钟我们统一把这一步再推导一遍。',
];

const STUDENT_QUICK_REPLIES = [
  '收到老师，我马上对照课件核对一遍！',
  '老师，请问这一步的关联参考方向怎么取更稳妥？',
  '谢谢老师指导，已经顺畅推出来了。',
  '好的，明天实验课前我把预习表格整理好。',
];

export const AfterBellChatView: React.FC<AfterBellChatViewProps> = ({
  role,
  framed = false,
  thread,
  groupMemberNames = ['林清晏', '沈知行', '周书瑶', '许嘉宁', '谢明川', '周予安', '唐知夏', '徐景行'],
  onBack,
  onSend,
  onClearHistory,
}) => {
  const [draft, setDraft] = useState('');
  const [drawerMode, setDrawerMode] = useState<'none' | 'plus' | 'quick'>('none');
  const [infoOpen, setInfoOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [pinned, setPinned] = useState(false);
  const [muted, setMuted] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [localCleared, setLocalCleared] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const visibleMessages = useMemo(() => {
    if (localCleared) return [];
    return thread.messages;
  }, [thread.messages, localCleared]);

  useEffect(() => {
    setLocalCleared(false);
    setInfoOpen(false);
    setDrawerMode('none');
  }, [thread.id]);

  useEffect(() => {
    if (!infoOpen && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [visibleMessages.length, infoOpen, drawerMode]);

  const myAvatar =
    role === 'teacher'
      ? `${STUDENT_ASSET_BASE}/avatar-zhou.png`
      : `${STUDENT_ASSET_BASE}/avatar-lin.png`;

  const quickReplies = role === 'teacher' ? TEACHER_QUICK_REPLIES : STUDENT_QUICK_REPLIES;

  const submitText = (raw?: string) => {
    const val = (raw ?? draft).trim();
    if (!val) return;
    setLocalCleared(false);
    onSend(val);
    if (raw === undefined) setDraft('');
    setDrawerMode('none');
  };

  const renderPeerAvatar = (size = 36, overrideChar?: string) => {
    if (!overrideChar && thread.avatarKind === 'photo' && thread.avatarSrc) {
      return (
        <img
          src={thread.avatarSrc}
          alt={thread.name}
          style={{ width: size, height: size }}
          className="rounded-full object-cover shrink-0 select-none ring-1 ring-black/[0.04]"
          draggable={false}
        />
      );
    }
    if (!overrideChar && thread.avatarKind === 'group_purple') {
      return (
        <div
          style={{ width: size, height: size }}
          className="rounded-[12px] bg-[#E8E6FA] text-[#6B5CE0] flex items-center justify-center shrink-0"
        >
          <Users size={Math.round(size * 0.48)} strokeWidth={1.8} />
        </div>
      );
    }
    if (!overrideChar && (thread.avatarKind === 'group_amber' || thread.avatarKind === 'group_peach')) {
      return (
        <div
          style={{ width: size, height: size }}
          className="rounded-[12px] bg-[#FBECE2] text-[#D27B43] flex items-center justify-center shrink-0"
        >
          <Users size={Math.round(size * 0.48)} strokeWidth={1.8} />
        </div>
      );
    }
    const ch = (overrideChar || thread.initialChar || thread.name.slice(-1)).slice(-1);
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-full bg-[#EFEAF9] text-[#5F4CC4] text-[13px] font-semibold flex items-center justify-center shrink-0"
      >
        {ch}
      </div>
    );
  };

  const searchHits = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    if (!q) return [];
    return visibleMessages.filter((m) => m.text.toLowerCase().includes(q));
  }, [searchQ, visibleMessages]);

  /* ==================== L2: 聊天详情 / 群设置 ==================== */
  if (infoOpen) {
    return (
      <div className="absolute inset-0 z-40 bg-[#F6F6F9] flex flex-col">
        {framed && <PhoneStatusBar tone="dark" />}
        <header className="px-4 py-2.5 bg-white border-b border-[#EFEFF4] flex items-center justify-between shrink-0">
          <button
            type="button"
            aria-label="返回聊天"
            onClick={() => {
              setInfoOpen(false);
              setSearchOpen(false);
              setConfirmClear(false);
            }}
            className="w-9 h-9 -ml-1 rounded-full flex items-center justify-center text-[#181722] active:bg-[#F3F2F7] cursor-pointer"
          >
            <ArrowLeft size={19} strokeWidth={1.9} />
          </button>
          <h2 className="text-[16px] font-semibold text-[#181722]">
            {thread.isGroup ? '群聊详情' : '聊天详情'}
          </h2>
          <span className="w-9" />
        </header>

        <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 space-y-3.5">
          {/* 成员概览 */}
          <section className="rounded-[16px] bg-white px-4 py-4">
            {thread.isGroup ? (
              <>
                <div className="grid grid-cols-5 gap-y-3.5 gap-x-2">
                  {groupMemberNames.slice(0, 9).map((nm) => (
                    <div key={nm} className="flex flex-col items-center gap-1.5">
                      <div className="w-11 h-11 rounded-full bg-[#F2F0FA] text-[#5A49B8] text-[14px] font-semibold flex items-center justify-center">
                        {nm.slice(-1)}
                      </div>
                      <span className="text-[11px] text-[#5C596B] truncate max-w-[54px]">{nm}</span>
                    </div>
                  ))}
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-11 h-11 rounded-full border border-dashed border-[#D6D4E0] text-[#8A8798] flex items-center justify-center">
                      <Plus size={16} />
                    </div>
                    <span className="text-[11px] text-[#8A8798]">更多</span>
                  </div>
                </div>
                <div className="mt-3.5 pt-3 border-t border-[#F2F1F6] flex items-center justify-between text-[13px] text-[#6F6C80]">
                  <span>群组名称</span>
                  <span className="text-[#181722] font-medium truncate max-w-[200px]">{thread.name}</span>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-3.5">
                {renderPeerAvatar(52)}
                <div className="min-w-0">
                  <div className="text-[16px] font-semibold text-[#181722]">{thread.name}</div>
                  <div className="text-[12.5px] text-[#7F7C90] mt-0.5">{thread.roleLabel}</div>
                </div>
              </div>
            )}
          </section>

          {/* 查找聊天记录 */}
          <section className="rounded-[16px] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              className="w-full px-4 py-3.5 flex items-center justify-between text-left active:bg-[#FAFAFC] cursor-pointer"
            >
              <span className="text-[14.5px] text-[#181722]">查找聊天记录</span>
              <ChevronRight size={16} className="text-[#AEABB9]" />
            </button>
            {searchOpen && (
              <div className="px-4 pb-3.5 pt-1 border-t border-[#F4F3F8] space-y-2.5">
                <div className="h-9 px-3 rounded-[10px] bg-[#F5F5F8] flex items-center gap-2">
                  <Search size={14} className="text-[#8E8B9B]" />
                  <input
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    placeholder="输入关键词检索历史消息…"
                    className="flex-1 bg-transparent text-[13px] text-[#181722] outline-none placeholder:text-[#9C99AA]"
                    autoFocus
                  />
                  {searchQ && (
                    <button type="button" onClick={() => setSearchQ('')} className="text-[#8E8B9B] cursor-pointer">
                      <X size={13} />
                    </button>
                  )}
                </div>
                {searchQ.trim() && (
                  <div className="space-y-1.5 max-h-[180px] overflow-y-auto no-scrollbar">
                    {searchHits.length === 0 ? (
                      <div className="py-3 text-center text-[12px] text-[#9A97A8]">未找到相关记录</div>
                    ) : (
                      searchHits.map((m) => (
                        <div key={m.id} className="py-2 border-b border-[#F4F3F8] last:border-b-0">
                          <div className="flex items-center justify-between text-[11px] text-[#8F8C9E]">
                            <span>{m.sender === 'me' ? '我' : thread.name}</span>
                            <span className="tabular-nums">{m.time}</span>
                          </div>
                          <p className="text-[12.5px] text-[#262432] mt-0.5 leading-relaxed">{m.text}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 置顶与免打扰 */}
          <section className="rounded-[16px] bg-white divide-y divide-[#F3F2F7]">
            <div className="px-4 py-3.5 flex items-center justify-between">
              <span className="text-[14.5px] text-[#181722]">置顶聊天</span>
              <button
                type="button"
                role="switch"
                aria-checked={pinned}
                onClick={() => setPinned((v) => !v)}
                className={`w-[44px] h-[26px] rounded-full p-[2px] transition-colors cursor-pointer ${
                  pinned ? 'bg-[#6355D8]' : 'bg-[#DFDEE6]'
                }`}
              >
                <span
                  className={`block w-[22px] h-[22px] rounded-full bg-white shadow-xs transition-transform ${
                    pinned ? 'translate-x-[18px]' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <div className="px-4 py-3.5 flex items-center justify-between">
              <span className="text-[14.5px] text-[#181722]">消息免打扰</span>
              <button
                type="button"
                role="switch"
                aria-checked={muted}
                onClick={() => setMuted((v) => !v)}
                className={`w-[44px] h-[26px] rounded-full p-[2px] transition-colors cursor-pointer ${
                  muted ? 'bg-[#6355D8]' : 'bg-[#DFDEE6]'
                }`}
              >
                <span
                  className={`block w-[22px] h-[22px] rounded-full bg-white shadow-xs transition-transform ${
                    muted ? 'translate-x-[18px]' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </section>

          {/* 清空聊天记录 */}
          <section className="rounded-[16px] bg-white overflow-hidden">
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="w-full px-4 py-3.5 text-center text-[14.5px] text-[#D94E4E] active:bg-[#FDF6F6] cursor-pointer"
              >
                清空聊天记录
              </button>
            ) : (
              <div className="px-4 py-3.5 flex items-center justify-between gap-2">
                <span className="text-[13px] text-[#5C596B]">确认清空本地会话内容？</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="h-8 px-3 rounded-full bg-[#F3F2F7] text-[12px] text-[#5C596B] cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLocalCleared(true);
                      setConfirmClear(false);
                      onClearHistory?.();
                      setInfoOpen(false);
                    }}
                    className="h-8 px-3 rounded-full bg-[#D94E4E] text-white text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={12} />
                    <span>清空</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  /* ==================== L1: 旗舰级 IM 聊天室 ==================== */
  return (
    <div className="absolute inset-0 z-40 bg-[#F5F5F8] flex flex-col">
      {framed && <PhoneStatusBar tone="dark" />}

      {/* 顶部微毛玻璃导航栏 */}
      <header className="px-3.5 py-2.5 bg-[#FAFAFC]/95 backdrop-blur-md border-b border-[#ECEBF2] flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          aria-label="返回消息列表"
          onClick={onBack}
          className="w-9 h-9 rounded-full flex items-center justify-center text-[#181722] active:bg-[#EFEFF5] cursor-pointer shrink-0"
        >
          <ArrowLeft size={20} strokeWidth={1.9} />
        </button>

        <button
          type="button"
          onClick={() => setInfoOpen(true)}
          className="min-w-0 flex-1 text-center cursor-pointer"
        >
          <div className="text-[16px] font-semibold text-[#161520] truncate leading-tight">
            {thread.name}
          </div>
          <div className="text-[11px] text-[#8E8B9D] truncate mt-0.5">
            {muted ? '已开启免打扰 · ' : ''}
            {thread.roleLabel}
          </div>
        </button>

        <button
          type="button"
          aria-label="聊天详情"
          onClick={() => setInfoOpen(true)}
          className="w-9 h-9 rounded-full flex items-center justify-center text-[#181722] active:bg-[#EFEFF5] cursor-pointer shrink-0"
        >
          <MoreHorizontal size={20} strokeWidth={1.9} />
        </button>
      </header>

      {/* 对话消息流 */}
      <div
        ref={listRef}
        onClick={() => drawerMode !== 'none' && setDrawerMode('none')}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 space-y-4"
      >
        {visibleMessages.length === 0 ? (
          <div className="py-16 text-center text-[12.5px] text-[#9B98A9]">
            暂无消息记录，发一句话开启会话
          </div>
        ) : (
          visibleMessages.map((m, idx) => {
            const prev = idx > 0 ? visibleMessages[idx - 1] : null;
            const showTimeDivider = !prev || prev.time !== m.time;
            const isMe = m.sender === 'me';
            const isLastMy = isMe && idx === visibleMessages.length - 1;
            const rich = parseRichNotice(m.text);
            const parsedGroup = !isMe ? parseGroupPeerSender(m.text, thread.isGroup) : { content: m.text };

            return (
              <React.Fragment key={m.id}>
                {showTimeDivider && (
                  <div className="flex justify-center pt-1">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] text-[#9A97A8] tabular-nums">
                      {m.time}
                    </span>
                  </div>
                )}

                <div className={`flex items-start gap-2.5 ${isMe ? 'justify-end' : 'justify-start'}`}>
                  {!isMe && renderPeerAvatar(36, parsedGroup.senderName)}

                  <div className={`max-w-[74%] flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                    {!isMe && parsedGroup.senderName && (
                      <span className="text-[11px] text-[#8E8B9E] ml-1 mb-1">
                        {parsedGroup.senderName}
                      </span>
                    )}

                    {rich ? (
                      <div className="w-full min-w-[216px] rounded-[16px] bg-white shadow-[0_2px_10px_-4px_rgba(24,22,44,0.08)] overflow-hidden border border-[#ECEBF3]">
                        <div className="px-3.5 py-2.5 border-b border-[#F3F2F7] flex items-center gap-2">
                          <span className="w-1.5 h-3.5 rounded-full bg-[#6355D8] shrink-0" />
                          <span className="text-[12.5px] font-semibold text-[#181722] truncate">
                            {rich.tag}
                          </span>
                        </div>
                        <div className="px-3.5 py-3 text-[13.5px] leading-[1.6] text-[#2A2838] whitespace-pre-wrap">
                          {rich.body}
                        </div>
                        <div className="px-3.5 py-2 bg-[#FAFAFC] border-t border-[#F3F2F7] flex items-center justify-between text-[11px] text-[#8B889A]">
                          <span>铃后课堂同步</span>
                          <span className="text-[#6355D8] font-medium">已送达</span>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`px-3.5 py-2.5 text-[14.5px] leading-[1.58] whitespace-pre-wrap break-words ${
                          isMe
                            ? 'rounded-[18px] rounded-tr-[5px] bg-[#6355D8] text-white shadow-[0_2px_8px_-3px_rgba(99,85,216,0.35)]'
                            : 'rounded-[18px] rounded-tl-[5px] bg-white text-[#1B1A26] shadow-[0_1px_4px_-1px_rgba(20,18,36,0.06)]'
                        }`}
                      >
                        {parsedGroup.content}
                      </div>
                    )}

                    {isLastMy && (
                      <span className="mt-1 mr-1 text-[10.5px] text-[#A29FB0] inline-flex items-center gap-0.5">
                        <Check size={10.5} strokeWidth={2.2} />
                        <span>已读</span>
                      </span>
                    )}
                  </div>

                  {isMe && (
                    <img
                      src={myAvatar}
                      alt="我"
                      className="w-9 h-9 rounded-full object-cover shrink-0 select-none ring-1 ring-black/[0.04]"
                      draggable={false}
                    />
                  )}
                </div>
              </React.Fragment>
            );
          })
        )}
      </div>

      {/* 底部输入栏 */}
      <div className="bg-[#FAFAFC] border-t border-[#ECEBF2] shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitText();
          }}
          className="px-3 py-2.5 flex items-center gap-2"
        >
          <button
            type="button"
            aria-label="快捷短语"
            onClick={() => setDrawerMode((m) => (m === 'quick' ? 'none' : 'quick'))}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              drawerMode === 'quick'
                ? 'bg-[#ECE8FA] text-[#5B4BD1]'
                : 'text-[#525063] active:bg-[#EFEFF4]'
            }`}
          >
            <MessageSquareText size={19} strokeWidth={1.8} />
          </button>

          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={() => setDrawerMode('none')}
            placeholder={`发消息给 ${thread.name}…`}
            className="flex-1 min-w-0 h-[38px] px-4 rounded-full bg-white border border-[#E7E6EF] focus:border-[#6355D8] text-[14px] text-[#181722] placeholder:text-[#A09DAE] outline-none transition-colors"
          />

          {draft.trim() ? (
            <button
              type="submit"
              aria-label="发送消息"
              className="h-[36px] px-4 rounded-full bg-[#181722] text-white text-[13px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0 active:scale-95 transition-transform"
            >
              <Send size={13.5} />
              <span>发送</span>
            </button>
          ) : (
            <button
              type="button"
              aria-label="更多功能"
              onClick={() => setDrawerMode((m) => (m === 'plus' ? 'none' : 'plus'))}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                drawerMode === 'plus'
                  ? 'bg-[#181722] text-white'
                  : 'text-[#525063] active:bg-[#EFEFF4]'
              }`}
            >
              <Plus size={20} strokeWidth={1.9} />
            </button>
          )}
        </form>

        {/* 快捷回复抽屉 */}
        {drawerMode === 'quick' && (
          <div className="px-4 pb-4 pt-1 border-t border-[#EFEFF5] bg-white space-y-1.5">
            <div className="text-[11.5px] text-[#918EA0] pb-1">轻点直接发送常用回复</div>
            {quickReplies.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => submitText(q)}
                className="w-full py-2.5 text-left text-[13.5px] text-[#222030] border-b border-[#F4F3F8] last:border-b-0 active:text-[#6355D8] cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {/* "+" 扩展工具抽屉 */}
        {drawerMode === 'plus' && (
          <div className="px-5 py-4 border-t border-[#EFEFF5] bg-white grid grid-cols-4 gap-3">
            {(role === 'teacher'
              ? [
                  {
                    icon: FileText,
                    label: '发送课件',
                    text: '【课件分享】《第 5 讲 · 一阶暂态三要素法精讲课件》已同步至课程资料，课后可对照例题复习。',
                  },
                  {
                    icon: Bell,
                    label: '作业提醒',
                    text: '【作业提醒】《一阶暂态三要素法课后巩固》将于 2026-12-22 23:59 截止，请抽空完成提交。',
                  },
                  {
                    icon: BookOpen,
                    label: '课堂通知',
                    text: '【课堂通知】下节课前 5 分钟将针对含受控源等效电阻易错点进行板书复讲，请提前带好笔记本。',
                  },
                  {
                    icon: ImageIcon,
                    label: '解题图示',
                    text: '【课件分享】已附上换路 t=0+ 等效恒压源与 t→∞ 稳态开路对比示意图。',
                  },
                ]
              : [
                  {
                    icon: ImageIcon,
                    label: '发送手写稿',
                    text: '【作业草稿】老师，我把手写的戴维南外加测试电源推导步骤拍图发您看看，麻烦指点一下符号方向。',
                  },
                  {
                    icon: BookOpen,
                    label: '分享笔记',
                    text: '【课堂笔记】我整理了一阶 RC 电路三要素法速查笔记，分享给一起复习！',
                  },
                  {
                    icon: FileText,
                    label: '求助例题',
                    text: '【答疑请教】老师，第 4 讲含受控源无独立源网络那道题，端口电流方向我还是有点不确定。',
                  },
                  {
                    icon: Bell,
                    label: '请假报备',
                    text: '【课堂报备】周老师您好，我因参加学院学科竞赛答辩，申请 2026-12-22 上午电路原理课请假一次，课后会及时补看小结与作业。',
                  },
                ]
            ).map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.label}
                  type="button"
                  onClick={() => submitText(tool.text)}
                  className="flex flex-col items-center gap-1.5 cursor-pointer group"
                >
                  <div className="w-[52px] h-[52px] rounded-[16px] bg-[#F5F4F9] group-active:scale-95 flex items-center justify-center text-[#3A374C] transition-transform">
                    <Icon size={21} strokeWidth={1.7} />
                  </div>
                  <span className="text-[11.5px] text-[#666376]">{tool.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
