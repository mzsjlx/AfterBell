import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bookmark,
  Check,
  ChevronRight,
  Hand,
  MessageSquarePlus,
  Send,
  ThumbsUp,
} from 'lucide-react';
import {
  ClassGroup,
  LessonRecapRecord,
  LiveClassActions,
  LiveClassSession,
  ResourceFile,
  StudentProfile,
  TaskPackage,
} from '../../types';
import { MuseSubpageHeader } from './MobileHomeChrome';
import { getDisplayExt, MuseFileTypeIcon } from './MuseFileIcon';
import { AfterBellSoundBars, SPRING_SNAPPY } from './AfterBellMotionUI';

export type StudentLiveTool = 'checkin' | 'interact' | 'quick_ans' | 'summary';

function pureStudentTakeaways(lessonTitle: string): string[] {
  if (lessonTitle.includes('正弦') || lessonTitle.includes('相量') || lessonTitle.includes('谐振')) {
    return [
      '正弦稳态分析用相量把微积分方程化为复代数方程，列式前先统一各支路关联参考方向。',
      '纯电感电压超前电流 90°，纯电容电流超前电压 90°；二者一个周期内平均有功功率为零。',
      '串联谐振时感抗与容抗相互抵消，总阻抗最小为 R，电感与电容端压放大为电源电压的 Q 倍。',
    ];
  }
  if (lessonTitle.includes('暂态') || lessonTitle.includes('换路')) {
    return [
      '换路瞬间仅电容电压与电感电流保持连续，其余支路电流与电阻电压须按 0+ 等效电路重算。',
      '一阶电路三要素法：初值由换路前稳态定，终值由新激励稳态定，时间常数由独立源置零求得。',
      '零状态阶跃响应上升至稳态值 63.2% 的时刻即对应一个时间常数 τ。',
    ];
  }
  return [
    '求含受控源网络等效电阻时，独立源置零并保留受控源，在端口外加测试电源求伏安比。',
    '换路定则仅约束电容电压与电感电流连续，列写节点或回路方程前先标清参考方向。',
    '复盘错题时优先核对控制量支路是否完整保留、正负号是否与关联方向一致。',
  ];
}

/* ==================== 学生首页 / 课程页：正在上课动态岛 ==================== */
export const StudentLiveIslandBanner: React.FC<{
  liveSession: LiveClassSession;
  student: StudentProfile;
  onEnter: (initialTab?: StudentLiveTool) => void;
}> = ({ liveSession, student, onEnter }) => {
  const isSigned = liveSession.presentIds.includes(student.id);
  const isApprovedRush =
    liveSession.currentRollCall?.studentId === student.id &&
    liveSession.currentRollCall?.mode === 'rush' &&
    liveSession.currentRollCall?.approvalStatus === 'approved';
  const isCalled =
    liveSession.currentRollCall?.studentId === student.id && !liveSession.currentRollCall.acknowledged;
  const hasAnsweredPoll = !!(
    liveSession.activePoll?.responses?.some((r) => r.studentId === student.id) ||
    liveSession.activePoll?.votes?.[student.id]
  );
  const hasPendingPoll = !!(liveSession.activePoll?.active && !hasAnsweredPoll);

  let actionTag = '进入课堂';
  let statusLine = `${liveSession.courseName} · ${liveSession.lessonTitle}`;
  let targetTab: StudentLiveTool = 'checkin';

  if (isApprovedRush) {
    actionTag = '去发言';
    statusLine = '老师已同意你的抢答';
    targetTab = 'interact';
  } else if (isCalled) {
    actionTag = '去回应';
    statusLine = '老师邀请你互动回答';
    targetTab = 'interact';
  } else if (hasPendingPoll) {
    actionTag = '去快答';
    statusLine = '收到随堂快答问题';
    targetTab = 'quick_ans';
  } else if (liveSession.checkinOpen && !isSigned) {
    actionTag = '去签到';
    statusLine = `${liveSession.courseName} · 签到进行中`;
    targetTab = 'checkin';
  }

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: -10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      whileTap={{ scale: 0.97 }}
      transition={SPRING_SNAPPY}
      onClick={() => onEnter(targetTab)}
      className="mx-4 mt-3 mb-1 rounded-[20px] px-4 py-3 text-left text-white flex items-center justify-between gap-3 cursor-pointer"
      style={{
        background: 'linear-gradient(132deg, #27223a 0%, #483b79 58%, #8265b8 100%)',
        boxShadow: '0 14px 28px -16px rgba(56, 40, 108, 0.52)',
      }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-8.5 h-8.5 rounded-full bg-white/16 grid place-items-center shrink-0">
          <AfterBellSoundBars color="#ffdfc7" active size="sm" />
        </span>
        <div className="min-w-0">
          <div className="text-[14.5px] font-semibold leading-tight truncate">{statusLine}</div>
          <div className="text-[12px] text-white/75 mt-0.5 truncate">
            {liveSession.className} · {liveSession.room}
          </div>
        </div>
      </div>

      <span className="h-8 px-3 rounded-full bg-white text-[#181722] text-[12px] font-semibold inline-flex items-center gap-0.5 shrink-0">
        <span>{actionTag}</span>
        <ChevronRight size={13} />
      </span>
    </motion.button>
  );
};

/* ==================== 学生端四栏课堂：签到 · 互动 · 快答 · 小结 ==================== */
export const StudentLiveClassView: React.FC<{
  framed: boolean;
  student: StudentProfile;
  studentClass: ClassGroup | undefined;
  classmates: StudentProfile[];
  courseTitle: string;
  liveSession: LiveClassSession | null | undefined;
  lessonRecaps?: LessonRecapRecord[];
  lessonResources?: ResourceFile[];
  lessonTasks?: TaskPackage[];
  liveActions: LiveClassActions;
  initialTool?: StudentLiveTool;
  onAskAssistant?: (prompt: string) => void;
  onOpenPastSummaries?: () => void;
  onOpenMaterial?: (mat: ResourceFile) => void;
  onOpenLessonTask?: (packageId: string) => void;
  onBack: () => void;
}> = ({
  framed,
  student,
  studentClass,
  courseTitle,
  liveSession,
  lessonRecaps = [],
  lessonResources = [],
  lessonTasks = [],
  liveActions,
  initialTool,
  onAskAssistant,
  onOpenPastSummaries,
  onOpenMaterial,
  onOpenLessonTask,
  onBack,
}) => {
  const isLive = !!liveSession?.active;

  const myQuickResp = useMemo(() => {
    const poll = liveSession?.activePoll;
    if (!poll) return null;
    const found = poll.responses?.find((r) => r.studentId === student.id);
    if (found) return found;
    const legacy = poll.votes?.[student.id];
    if (legacy) {
      const opt = poll.options.find((o) => o.id === legacy);
      return {
        studentId: student.id,
        studentName: student.name,
        text: opt ? opt.label : legacy,
        time: poll.sentAt,
        bonusAwarded: 0,
      };
    }
    return null;
  }, [liveSession?.activePoll, student.id, student.name]);

  const computeDefaultTool = (): StudentLiveTool => {
    if (initialTool) return initialTool;
    if (!liveSession || !liveSession.active) return 'checkin';
    if (liveSession.currentRollCall?.studentId === student.id) return 'interact';
    if (liveSession.activePoll?.active && !myQuickResp) return 'quick_ans';
    return 'checkin';
  };

  const [tool, setTool] = useState<StudentLiveTool>(computeDefaultTool);
  const [elapsedSec, setElapsedSec] = useState(() =>
    liveSession?.active ? Math.max(0, Math.floor((Date.now() - liveSession.startedAtMs) / 1000)) : 0
  );
  const [codeInput, setCodeInput] = useState('');
  const [checkinErr, setCheckinErr] = useState<string | null>(null);
  const [quickDraft, setQuickDraft] = useState(() => myQuickResp?.text || '');
  const [editingQuick, setEditingQuick] = useState(false);
  const [doubtDraft, setDoubtDraft] = useState('');
  const [summaryTab, setSummaryTab] = useState<'notes' | 'materials' | 'doubts'>('notes');

  useEffect(() => {
    if (!liveSession?.active) return;
    const update = () =>
      setElapsedSec(Math.max(0, Math.floor((Date.now() - liveSession.startedAtMs) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [liveSession?.active, liveSession?.startedAtMs]);

  useEffect(() => {
    setQuickDraft(myQuickResp?.text || '');
    setEditingQuick(false);
  }, [liveSession?.activePoll?.id]);

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  const isSigned = !!liveSession?.presentIds.includes(student.id);
  const requestedLate = !!(liveSession?.lateRequestIds || []).includes(student.id);
  const isRushing = !!(liveSession?.raisedHandIds || []).includes(student.id);
  const isApprovedRush =
    liveSession?.currentRollCall?.studentId === student.id &&
    liveSession?.currentRollCall?.mode === 'rush' &&
    liveSession?.currentRollCall?.approvalStatus === 'approved';
  const isCalledMe = liveSession?.currentRollCall?.studentId === student.id;

  const myBonusThisLesson = useMemo(() => {
    return (liveSession?.rollHistory || [])
      .filter((r) => r.studentId === student.id)
      .reduce((sum, r) => sum + (r.bonusPoints || 0), 0);
  }, [liveSession?.rollHistory, student.id]);

  const myPace = liveSession?.paceVotes?.[student.id];
  const lessonTitle = liveSession?.lessonTitle || studentClass?.nextLesson.split('·').slice(1).join('·').trim() || '电路原理课堂';
  const takeaways = useMemo(() => pureStudentTakeaways(lessonTitle), [lessonTitle]);

  const handleSubmitCheckin = (e?: React.FormEvent) => {
    e?.preventDefault();
    const res = liveActions.studentCheckin(codeInput);
    if (!res.ok) {
      setCheckinErr(res.reason || '口令有误，请重试');
    } else {
      setCheckinErr(null);
      setCodeInput('');
    }
  };

  const handleSubmitQuickAnswer = () => {
    const clean = quickDraft.trim();
    if (!clean) return;
    if (liveActions.studentSubmitQuickAnswer) {
      liveActions.studentSubmitQuickAnswer(clean);
    } else {
      liveActions.studentVotePoll(clean);
    }
    setEditingQuick(false);
  };

  const TABS: { key: StudentLiveTool; label: string; dot?: boolean }[] = [
    { key: 'checkin', label: '签到', dot: isLive && !!liveSession?.checkinOpen && !isSigned },
    { key: 'interact', label: '互动', dot: isCalledMe || isApprovedRush },
    { key: 'quick_ans', label: '快答', dot: !!(liveSession?.activePoll?.active && !myQuickResp) },
    { key: 'summary', label: '小结' },
  ];

  return (
    <div className="muse-subpage bg-white">
      <MuseSubpageHeader
        framed={framed}
        title={courseTitle}
        subtitle={
          isLive
            ? `${liveSession?.className || studentClass?.name || ''} · 授课中 ${mm}:${ss}`
            : `${studentClass?.name || ''} · 候课中`
        }
        onBack={onBack}
      />

      {/* 极简下划线四栏：签到 · 互动 · 快答 · 小结 */}
      <nav className="px-5 border-b border-[#F1F0F6] grid grid-cols-4 shrink-0 bg-white">
        {TABS.map((t) => {
          const active = tool === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTool(t.key)}
              className={`relative py-3 text-[14px] cursor-pointer transition-colors ${
                active ? 'text-[#161520] font-semibold' : 'text-[#8C899B]'
              }`}
            >
              <span className="inline-flex items-center gap-1">
                <span>{t.label}</span>
                {t.dot && <span className="w-1.5 h-1.5 rounded-full bg-[#6355D8]" />}
              </span>
              {active && (
                <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-6 h-[2.5px] rounded-full bg-[#161520]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* ==================== TAB 1: 签到（彻底删除「模拟老师开启本堂课」，Stoic 极简态） ==================== */}
      {tool === 'checkin' && (
        <div className="flex-1 overflow-y-auto no-scrollbar px-5 pt-8 pb-10 flex flex-col items-center">
          {!isLive ? (
            <div className="w-full max-w-[280px] flex flex-col items-center text-center pt-6">
              <div className="relative w-[196px] h-[196px] flex items-center justify-center">
                <svg viewBox="0 0 196 196" className="absolute inset-0 w-full h-full" aria-hidden="true">
                  <circle cx="98" cy="98" r="94" fill="none" stroke="#F2F1F7" strokeWidth="1" />
                  <circle cx="98" cy="98" r="70" fill="none" stroke="#EAE8F3" strokeWidth="1" />
                  <circle cx="98" cy="98" r="46" fill="#FAFAFC" stroke="#DFDCEB" strokeWidth="1.2" />
                </svg>
                <div className="relative z-10 text-center">
                  <div className="text-[15px] font-semibold text-[#161520]">候课中</div>
                  <div className="text-[11.5px] text-[#8E8B9E] mt-1">{studentClass?.room || '教三 402'}</div>
                </div>
              </div>
              <h2 className="mt-5 text-[16px] font-semibold text-[#161520]">{lessonTitle}</h2>
              <p className="mt-1.5 text-[13px] text-[#8E8B9E] leading-relaxed">
                等待老师开启本堂签到，开课后此处自动显示四位口令输入框。
              </p>
            </div>
          ) : isSigned ? (
            <div className="w-full max-w-[280px] flex flex-col items-center text-center pt-6">
              <div className="relative w-[196px] h-[196px] flex items-center justify-center">
                <svg viewBox="0 0 196 196" className="absolute inset-0 w-full h-full" aria-hidden="true">
                  <circle cx="98" cy="98" r="94" fill="none" stroke="#EAF5F0" strokeWidth="1" />
                  <circle cx="98" cy="98" r="70" fill="none" stroke="#D5EDE3" strokeWidth="1" />
                  <circle cx="98" cy="98" r="46" fill="#F2FBF7" stroke="#A6D9C4" strokeWidth="1.2" />
                </svg>
                <div className="relative z-10 flex flex-col items-center text-[#2E8566]">
                  <Check size={28} strokeWidth={2.2} />
                  <span className="text-[13px] font-semibold mt-1">已签到</span>
                </div>
              </div>
              <div className="mt-5 text-[15.5px] font-semibold text-[#161520]">本堂考勤已记录</div>
              <div className="mt-1 text-[12.5px] text-[#8E8B9E]">
                {liveSession.className} · {liveSession.room}
              </div>
            </div>
          ) : liveSession.checkinOpen ? (
            <form onSubmit={handleSubmitCheckin} className="w-full max-w-[300px] pt-4 space-y-6 text-center">
              <div>
                <div className="text-[12.5px] text-[#6355D8] font-medium">签到进行中</div>
                <h2 className="text-[20px] font-semibold text-[#161520] mt-1">输入四位数字口令</h2>
              </div>

              {/* 4 位下划线极简口令输入格 */}
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={codeInput}
                  onChange={(e) => {
                    setCheckinErr(null);
                    setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                  }}
                  aria-label="四位签到口令"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-text z-10"
                  autoFocus
                />
                <div className="grid grid-cols-4 gap-3">
                  {[0, 1, 2, 3].map((i) => {
                    const ch = codeInput[i] || '';
                    const focused = codeInput.length === i;
                    return (
                      <div
                        key={i}
                        className={`h-14 border-b-2 flex items-center justify-center text-[30px] font-semibold tabular-nums transition-colors ${
                          ch
                            ? 'border-[#181722] text-[#181722]'
                            : focused
                            ? 'border-[#6355D8] text-[#181722]'
                            : 'border-[#E2E0EC] text-[#C8C5D4]'
                        }`}
                      >
                        {ch}
                      </div>
                    );
                  })}
                </div>
              </div>

              {checkinErr && <div className="text-[12.5px] text-[#D94E4E]">{checkinErr}</div>}

              <button
                type="submit"
                disabled={codeInput.length < 4}
                className="w-full h-11 rounded-full bg-[#181722] text-white text-[14.5px] font-medium disabled:opacity-35 cursor-pointer"
              >
                确认签到
              </button>
            </form>
          ) : (
            <div className="w-full max-w-[280px] text-center pt-10 space-y-4">
              <div className="text-[16px] font-semibold text-[#161520]">本轮口令签到已结束</div>
              <p className="text-[13px] text-[#8E8B9E]">如刚刚迟到入座，可向老师发起补签申请。</p>
              <button
                type="button"
                disabled={requestedLate}
                onClick={() => liveActions.studentRequestLateCheckin()}
                className="w-full h-11 rounded-full bg-[#181722] text-white text-[14px] font-medium disabled:opacity-50 cursor-pointer"
              >
                {requestedLate ? '已发送补签申请' : '申请补签'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: 互动（居中呼吸环抢答舞台 + 实时动态流） ==================== */}
      {tool === 'interact' && (
        <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
          {/* 老师同意发言 / 点名高亮提示 */}
          {(isApprovedRush || isCalledMe) && (
            <section className="mx-5 mt-4 px-4 py-3.5 rounded-[16px] bg-[#F5F3FD] border border-[#E5E0FA] flex items-center justify-between gap-3">
              <div>
                <div className="text-[14.5px] font-semibold text-[#4D3CB8]">
                  {isApprovedRush ? '老师已同意你的抢答' : '老师邀请你发言'}
                </div>
                <div className="text-[12px] text-[#7D769E] mt-0.5">请直接作答，老师将实时记录课堂加分</div>
              </div>
              {!liveSession?.currentRollCall?.acknowledged && (
                <button
                  type="button"
                  onClick={() => liveActions.studentAckRollCall()}
                  className="h-8 px-3.5 rounded-full bg-[#181722] text-white text-[12px] font-medium shrink-0 cursor-pointer"
                >
                  我准备好了
                </button>
              )}
            </section>
          )}

          {/* 居中圆形呼吸抢答按钮（Stoic 极简美学，告别厚重深紫块） */}
          <section className="px-5 pt-7 pb-6 flex flex-col items-center border-b border-[#F1F0F6]">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              transition={SPRING_SNAPPY}
              onClick={() => liveActions.studentToggleRaiseHand()}
              className="relative w-[176px] h-[176px] flex items-center justify-center cursor-pointer"
            >
              <svg viewBox="0 0 176 176" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
                <circle
                  cx="88"
                  cy="88"
                  r="85"
                  fill="none"
                  stroke={isRushing ? '#DDD6FA' : '#F2F1F7'}
                  strokeWidth="1"
                />
                <circle
                  cx="88"
                  cy="88"
                  r="68"
                  fill="none"
                  stroke={isRushing ? '#C2B6F5' : '#E9E7F2'}
                  strokeWidth="1"
                />
              </svg>
              <span
                className={`relative z-10 w-[112px] h-[112px] rounded-full flex flex-col items-center justify-center gap-1.5 transition-all ${
                  isRushing
                    ? 'bg-[#6355D8] text-white shadow-[0_14px_28px_-10px_rgba(99,85,216,0.55)]'
                    : 'bg-[#181722] text-white shadow-[0_12px_24px_-12px_rgba(24,23,34,0.45)]'
                }`}
              >
                <Hand size={24} strokeWidth={1.85} />
                <span className="text-[14.5px] font-semibold">
                  {isRushing ? '取消抢答' : '举手抢答'}
                </span>
              </span>
            </motion.button>

            <div className="mt-3 text-[12.5px] text-[#8E8B9E]">
              {isRushing
                ? '已进入抢答队列，等待老师同意发言'
                : liveSession?.currentRollCall
                ? `当前发言：${liveSession.currentRollCall.studentName}`
                : '轻点圆环发起抢答，老师同意后即可发言'}
            </div>
          </section>

          {/* 本堂互动动态（发丝线列表） */}
          <section className="px-5 pt-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[13.5px] font-semibold text-[#161520]">本堂互动动态</span>
              {myBonusThisLesson > 0 && (
                <span className="text-[12.5px] font-semibold text-[#6355D8] tabular-nums">
                  本堂已获 +{myBonusThisLesson} 分
                </span>
              )}
            </div>
            {(liveSession?.rollHistory || []).length === 0 ? (
              <div className="py-10 text-center text-[13px] text-[#9A97A8]">本堂暂无互动记录</div>
            ) : (
              <div className="divide-y divide-[#F3F2F7]">
                {(liveSession?.rollHistory || []).map((rec) => (
                  <div key={rec.id} className="py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[14.5px] font-medium text-[#161520]">{rec.studentName}</span>
                      <span className="text-[12px] text-[#8E8B9E]">
                        {rec.mode === 'rush' ? '抢答' : '互动'}
                        {rec.tag ? ` · ${rec.tag}` : ''}
                      </span>
                    </div>
                    <span className="text-[13px] font-semibold text-[#6355D8] tabular-nums">
                      {rec.bonusPoints ? `+${rec.bonusPoints} 分` : rec.time}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 3: 快答（自由文本输入作答，不再是选择题！） ==================== */}
      {tool === 'quick_ans' && (
        <div className="flex-1 overflow-y-auto no-scrollbar px-5 pt-5 pb-10">
          {!liveSession?.activePoll ? (
            <div className="py-16 text-center space-y-2">
              <div className="text-[15.5px] font-semibold text-[#161520]">暂无进行中的随堂快答</div>
              <p className="text-[13px] text-[#8E8B9E]">老师发起随堂快问后，题目会实时推送到这里。</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="pb-4 border-b border-[#F1F0F6] space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[#6355D8] font-medium inline-flex items-center gap-1.5">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        liveSession.activePoll.active ? 'bg-[#6355D8] animate-pulse' : 'bg-[#A6A3B4]'
                      }`}
                    />
                    <span>{liveSession.activePoll.active ? '随堂快答进行中' : '快答已收卷'}</span>
                  </span>
                  <span className="text-[#9A97A8] tabular-nums">{liveSession.activePoll.sentAt}</span>
                </div>
                <h2 className="text-[17px] font-semibold text-[#161520] leading-[1.55]">
                  {liveSession.activePoll.question}
                </h2>
              </div>

              {myQuickResp && !editingQuick ? (
                <div className="space-y-4">
                  <div className="rounded-[16px] bg-[#FAFAFC] border border-[#EFEFF5] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-[#3C8D70] font-medium inline-flex items-center gap-1">
                        <Check size={13} strokeWidth={2.4} />
                        <span>已提交作答</span>
                      </span>
                      {(myQuickResp.bonusAwarded || 0) > 0 && (
                        <span className="text-[#6355D8] font-semibold tabular-nums">
                          老师精选 +{myQuickResp.bonusAwarded} 分
                        </span>
                      )}
                    </div>
                    <p className="text-[14.5px] leading-[1.68] text-[#1E1C2A] whitespace-pre-wrap break-words">
                      {myQuickResp.text}
                    </p>
                  </div>

                  {liveSession.activePoll.active && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickDraft(myQuickResp.text);
                        setEditingQuick(true);
                      }}
                      className="w-full h-10 rounded-full bg-[#F5F4F8] text-[#282638] text-[13.5px] font-medium cursor-pointer"
                    >
                      修改我的回答
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="relative">
                    <textarea
                      rows={6}
                      disabled={!liveSession.activePoll.active}
                      value={quickDraft}
                      onChange={(e) => setQuickDraft(e.target.value)}
                      placeholder="自由输入你的思路、推导步骤或物理理解…"
                      className="w-full rounded-[16px] bg-[#F7F7FA] p-4 text-[14.5px] leading-[1.65] text-[#161520] placeholder:text-[#9E9BAC] outline-none focus:ring-1 focus:ring-[#6355D8] resize-none disabled:opacity-50"
                    />
                    <span className="absolute right-3.5 bottom-3 text-[11px] text-[#A09DAE] tabular-nums">
                      {quickDraft.trim().length} 字
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={!liveSession.activePoll.active || !quickDraft.trim()}
                    onClick={handleSubmitQuickAnswer}
                    className="w-full h-11 rounded-full bg-[#181722] text-white text-[14.5px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
                  >
                    <Send size={14.5} />
                    <span>提交快答</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: 小结（Bear / Quizlet 极简学生手账 + 子分段，告别拥挤杂乱） ==================== */}
      {tool === 'summary' && (
        <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
          {/* 3 列发丝线个人状态条 */}
          <section className="px-5 py-4 grid grid-cols-3 text-center border-b border-[#F1F0F6] divide-x divide-[#F1F0F6] tabular-nums">
            <div>
              <div className={`text-[15.5px] font-semibold ${isSigned ? 'text-[#3C8D70]' : 'text-[#161520]'}`}>
                {isSigned ? '已出勤' : '未签到'}
              </div>
              <div className="text-[11.5px] text-[#8E8B9E] mt-0.5">考勤</div>
            </div>
            <div>
              <div className="text-[15.5px] font-semibold text-[#6355D8]">+{myBonusThisLesson} 分</div>
              <div className="text-[11.5px] text-[#8E8B9E] mt-0.5">互动加分</div>
            </div>
            <div>
              <div className="text-[15.5px] font-semibold text-[#161520]">
                {myQuickResp ? '已提交' : '未作答'}
              </div>
              <div className="text-[11.5px] text-[#8E8B9E] mt-0.5">随堂快答</div>
            </div>
          </section>

          {/* 3 子分段：核心要点 | 资料与巩固 | 课堂提问 */}
          <div className="px-5 pt-3.5 pb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {(
                [
                  { key: 'notes', label: '核心要点' },
                  { key: 'materials', label: `资料 (${lessonResources.length})` },
                  { key: 'doubts', label: `提问 (${liveSession?.doubts?.length || 0})` },
                ] as const
              ).map((seg) => (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() => setSummaryTab(seg.key)}
                  className={`h-8 px-3 rounded-full text-[12.5px] cursor-pointer tabular-nums ${
                    summaryTab === seg.key
                      ? 'bg-[#181722] text-white font-medium'
                      : 'bg-[#F5F4F8] text-[#666376]'
                  }`}
                >
                  {seg.label}
                </button>
              ))}
            </div>
            {onOpenPastSummaries && (
              <button
                type="button"
                onClick={onOpenPastSummaries}
                className="text-[12px] text-[#6355D8] font-medium inline-flex items-center cursor-pointer shrink-0 tabular-nums"
              >
                <span>往期 ({lessonRecaps.length})</span>
                <ChevronRight size={13.5} />
              </button>
            )}
          </div>

          {/* 子分段 1: 核心要点 + 节奏反馈 */}
          {summaryTab === 'notes' && (
            <section className="px-5 pt-3 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-semibold text-[#161520] truncate">{lessonTitle}</h2>
                <button
                  type="button"
                  onClick={() => liveActions.toggleStudentLessonNoteSaved()}
                  className={`h-8 px-3 rounded-full text-[12px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                    liveSession?.studentNoteSaved
                      ? 'bg-[#EFEBF9] text-[#5B4BC8]'
                      : 'bg-[#F5F4F8] text-[#282638]'
                  }`}
                >
                  <Bookmark size={12.5} fill={liveSession?.studentNoteSaved ? 'currentColor' : 'none'} />
                  <span>{liveSession?.studentNoteSaved ? '已收藏' : '收藏笔记'}</span>
                </button>
              </div>

              <ol className="space-y-3.5">
                {takeaways.map((pt, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <span className="w-5 h-5 rounded-full bg-[#F2F0FA] text-[#5B4BC8] text-[11.5px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      {idx + 1}
                    </span>
                    <p className="text-[14px] leading-[1.68] text-[#2F2D3E]">{pt}</p>
                  </li>
                ))}
              </ol>

              {/* 简洁听课节奏反馈 */}
              <div className="pt-4 border-t border-[#F1F0F6] space-y-2.5">
                <div className="text-[12.5px] text-[#8E8B9E]">本节听课感受（匿名同步至讲台）</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => liveActions.studentVotePace('good')}
                    className={`h-9.5 rounded-full text-[13px] font-medium cursor-pointer transition-colors ${
                      myPace === 'good'
                        ? 'bg-[#181722] text-white'
                        : 'bg-[#F5F4F8] text-[#4E4A62]'
                    }`}
                  >
                    节奏正好
                  </button>
                  <button
                    type="button"
                    onClick={() => liveActions.studentVotePace('slow')}
                    className={`h-9.5 rounded-full text-[13px] font-medium cursor-pointer transition-colors ${
                      myPace === 'slow'
                        ? 'bg-[#6355D8] text-white'
                        : 'bg-[#F5F4F8] text-[#4E4A62]'
                    }`}
                  >
                    想慢一点
                  </button>
                </div>
              </div>

              {onAskAssistant && (
                <button
                  type="button"
                  onClick={() => onAskAssistant(`结合《${lessonTitle}》的核心要点，出 1 道理解自测题考我`)}
                  className="w-full h-10 rounded-full bg-[#F5F4F8] text-[#5B4BC8] text-[13.5px] font-medium cursor-pointer"
                >
                  让小铃结合本节要点出 1 题自测
                </button>
              )}
            </section>
          )}

          {/* 子分段 2: 本节资料与课后巩固 */}
          {summaryTab === 'materials' && (
            <section className="px-5 pt-2 space-y-5">
              <div>
                <div className="text-[12.5px] text-[#8E8B9E] mb-1">本节课件资料</div>
                {lessonResources.length === 0 ? (
                  <div className="py-6 text-[13px] text-[#9A97A8]">老师暂未上传本节配套资料</div>
                ) : (
                  <div className="divide-y divide-[#F3F2F7]">
                    {lessonResources.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => onOpenMaterial?.(r)}
                        className="w-full py-3 flex items-center gap-3 text-left cursor-pointer"
                      >
                        <MuseFileTypeIcon fileType={r.fileType} attachmentName={r.attachmentName} size={36} />
                        <div className="flex-1 min-w-0">
                          <div className="text-[14px] font-medium text-[#161520] truncate">{r.name}</div>
                          <div className="text-[11.5px] text-[#9491A3] mt-0.5 tabular-nums">
                            {getDisplayExt(r.fileType, r.attachmentName)} · {r.sizeLabel.replace(/\s+/g, '')}
                          </div>
                        </div>
                        <ChevronRight size={15} className="text-[#C2BFCE] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {lessonTasks.length > 0 && (
                <div className="pt-3 border-t border-[#F1F0F6]">
                  <div className="text-[12.5px] text-[#8E8B9E] mb-1">本讲课后巩固</div>
                  <div className="divide-y divide-[#F3F2F7]">
                    {lessonTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onOpenLessonTask?.(t.id)}
                        className="w-full py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[14.5px] font-medium text-[#161520] truncate">{t.title}</div>
                          <div className="text-[12px] text-[#8E8B9E] mt-0.5 tabular-nums">
                            {t.questions.length} 题 · {t.deadline} 截止
                          </div>
                        </div>
                        <span className="text-[12.5px] font-medium text-[#6355D8] shrink-0">
                          {t.submitted ? '查看' : '去作答'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 子分段 3: 课堂提问墙 */}
          {summaryTab === 'doubts' && (
            <section className="px-5 pt-2 space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!doubtDraft.trim()) return;
                  liveActions.studentSubmitDoubt(doubtDraft);
                  setDoubtDraft('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  value={doubtDraft}
                  onChange={(e) => setDoubtDraft(e.target.value)}
                  placeholder="听课有卡壳？发一句匿名提问至讲台…"
                  className="flex-1 h-9.5 px-3.5 rounded-full bg-[#F5F4F8] text-[13px] text-[#161520] placeholder:text-[#9E9BAC] outline-none"
                />
                <button
                  type="submit"
                  disabled={!doubtDraft.trim()}
                  className="h-9.5 px-4 rounded-full bg-[#181722] text-white text-[12.5px] font-medium inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer shrink-0"
                >
                  <MessageSquarePlus size={13.5} />
                  <span>提问</span>
                </button>
              </form>

              <div className="divide-y divide-[#F3F2F7]">
                {(liveSession?.doubts || []).map((d) => {
                  const upvoted = d.upvoterIds.includes(student.id);
                  return (
                    <div key={d.id} className="py-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] text-[#161520] leading-[1.55]">{d.text}</p>
                        <div className="mt-1 text-[11.5px] text-[#8E8B9E]">
                          {d.studentName} · {d.time}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => liveActions.studentUpvoteDoubt(d.id)}
                        className={`h-7.5 px-2.5 rounded-full text-[12px] inline-flex items-center gap-1 shrink-0 cursor-pointer tabular-nums ${
                          upvoted ? 'bg-[#6355D8] text-white' : 'bg-[#F5F4F8] text-[#5C596D]'
                        }`}
                      >
                        <ThumbsUp size={11.5} />
                        <span>{d.upvoterIds.length}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
