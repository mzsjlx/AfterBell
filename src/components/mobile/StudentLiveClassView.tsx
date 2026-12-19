import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ClassGroup,
  LessonRecapRecord,
  LiveClassActions,
  LiveClassSession,
  ResourceFile,
  StudentProfile,
  TaskPackage,
} from '../../types';
import { BunnyIcon } from '../assistant/Bunny';
import { MuseSubpageHeader } from './MobileHomeChrome';
import { getDisplayExt, MuseFileTypeIcon } from './MuseFileIcon';
import {
  SoftCheckIcon,
  SoftChevronIcon,
  SoftFolderIcon,
  SoftPlayIcon,
  SoftSendIcon,
  SoftTaskIcon,
} from './MuseIcons';
import {
  AfterBellBunnySprite,
  AfterBellEmptyState,
  AfterBellParallaxStage,
  AfterBellSegmentedTabs,
  AfterBellSoundBars,
  SPRING_GENTLE,
  SPRING_SNAPPY,
} from './AfterBellMotionUI';

export type StudentLiveTool = 'checkin' | 'interact' | 'quick_ans' | 'summary';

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
  const hasPendingPoll =
    !!(liveSession.activePoll?.active && !liveSession.activePoll.votes[student.id]);

  let actionTag = '进入课堂';
  let statusLine = `${liveSession.courseName} · ${liveSession.lessonTitle}`;
  let targetTab: StudentLiveTool = 'checkin';

  if (isApprovedRush) {
    actionTag = '去发言';
    statusLine = '老师已同意你的抢答！';
    targetTab = 'interact';
  } else if (isCalled) {
    actionTag = '去回应';
    statusLine = '老师正在邀请你互动回答';
    targetTab = 'interact';
  } else if (hasPendingPoll) {
    actionTag = '去快答';
    statusLine = '收到老师推送的随堂快答';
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
      exit={{ opacity: 0, y: -10, scale: 0.96 }}
      whileTap={{ scale: 0.97 }}
      transition={SPRING_SNAPPY}
      onClick={() => onEnter(targetTab)}
      className="mx-4 mt-3 mb-1 relative overflow-hidden rounded-[22px] px-4 py-3 text-left text-white flex items-center justify-between gap-3 cursor-pointer"
      style={{
        background: 'linear-gradient(132deg, #27223a 0%, #483b79 56%, #8265b8 100%)',
        boxShadow:
          '0 14px 28px -16px rgba(56, 40, 108, 0.56), inset 0 1px 0 rgba(255, 255, 255, 0.25)',
      }}
    >
      <div className="relative z-10 flex items-center gap-3 min-w-0">
        <span className="w-9 h-9 rounded-full bg-white/16 backdrop-blur-md border border-white/20 grid place-items-center shrink-0">
          <AfterBellSoundBars color="#ffdfc7" active size="sm" />
        </span>
        <div className="min-w-0">
          <div className="text-[14.5px] font-semibold leading-tight truncate">{statusLine}</div>
          <div className="text-[12px] text-white/76 mt-0.5 truncate">
            {liveSession.className} · {liveSession.room}
          </div>
        </div>
      </div>

      <span className="relative z-10 h-8 px-3 rounded-full bg-white text-[#231f2e] text-[12.5px] font-semibold inline-flex items-center gap-0.5 shrink-0 shadow-xs">
        <span>{actionTag}</span>
        <SoftChevronIcon size={13} />
      </span>
    </motion.button>
  );
};

/* ==================== 学生端对称四栏课堂：签到 · 互动（抢答+同意回执+加分） · 快答 · 小结 ==================== */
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
  classmates,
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

  const computeDefaultTool = (): StudentLiveTool => {
    if (initialTool) return initialTool;
    if (!liveSession || !liveSession.active) return 'checkin';
    if (liveSession.currentRollCall?.studentId === student.id) return 'interact';
    if (liveSession.activePoll?.active && !liveSession.activePoll.votes[student.id]) {
      return 'quick_ans';
    }
    return 'checkin';
  };

  const [tool, setTool] = useState<StudentLiveTool>(computeDefaultTool);
  const [elapsedSec, setElapsedSec] = useState(() =>
    liveSession?.active ? Math.max(0, Math.floor((Date.now() - liveSession.startedAtMs) / 1000)) : 0
  );
  const [codeInput, setCodeInput] = useState('');
  const [checkinErr, setCheckinErr] = useState<string | null>(null);
  const [selectedPollOpt, setSelectedPollOpt] = useState<string | null>(
    () => liveSession?.activePoll?.votes[student.id] || null
  );
  const [doubtDraft, setDoubtDraft] = useState('');

  useEffect(() => {
    if (initialTool) setTool(initialTool);
  }, [initialTool]);

  useEffect(() => {
    if (!isLive || !liveSession) {
      setElapsedSec(0);
      return;
    }
    const update = () =>
      setElapsedSec(Math.max(0, Math.floor((Date.now() - liveSession.startedAtMs) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [isLive, liveSession?.startedAtMs]);

  useEffect(() => {
    setSelectedPollOpt(liveSession?.activePoll?.votes[student.id] || null);
  }, [liveSession?.activePoll?.id, liveSession?.activePoll?.votes, student.id]);

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  const presentIds = liveSession?.presentIds || [];
  const lateRequestIds = liveSession?.lateRequestIds || [];
  const raisedHandIds = liveSession?.raisedHandIds || [];
  const isSigned = presentIds.includes(student.id);
  const hasRequestedLate = lateRequestIds.includes(student.id);
  const isRushingPending = raisedHandIds.includes(student.id);
  const currentRoll = liveSession?.currentRollCall || null;
  const isCalledMe = currentRoll?.studentId === student.id;
  const isMyRushApproved =
    (isCalledMe && currentRoll?.mode === 'rush' && currentRoll?.approvalStatus === 'approved') ||
    (liveSession?.approvedRushIds || []).includes(student.id);

  // 我在本堂课累计获得的平时分加分
  const mySessionRecords = useMemo(
    () => (liveSession?.rollHistory || []).filter((r) => r.studentId === student.id),
    [liveSession?.rollHistory, student.id]
  );
  const mySessionBonus = useMemo(
    () => mySessionRecords.reduce((sum, r) => sum + (r.bonusPoints ?? 0), 0),
    [mySessionRecords]
  );

  const activePoll = liveSession?.activePoll || null;
  const mySubmittedVote = activePoll?.votes[student.id];
  const myAnswerLabel = activePoll?.options.find((o) => o.id === mySubmittedVote)?.label;
  const hasPendingPoll = !!(isLive && activePoll?.active && !mySubmittedVote);
  const myPace = liveSession?.paceVotes[student.id] || 'good';
  const doubts = liveSession?.doubts || [];
  const totalStudents = Math.max(1, classmates.length);
  const noteSaved = !!liveSession?.studentNoteSaved;

  const handleCheckin = () => {
    const res = liveActions.studentCheckin(codeInput);
    if (!res.ok) {
      setCheckinErr(res.reason || '口令有误');
    } else {
      setCheckinErr(null);
      setCodeInput('');
    }
  };

  const handleSendDoubt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!doubtDraft.trim()) return;
    liveActions.studentSubmitDoubt(doubtDraft);
    setDoubtDraft('');
  };

  return (
    <div className="muse-subpage">
      <MuseSubpageHeader
        framed={framed}
        title={liveSession?.courseName || courseTitle}
        subtitle={
          isLive
            ? `${liveSession?.className || studentClass?.name || ''} · 授课中 ${mm}:${ss}`
            : `${studentClass?.name || '本班课堂'} · 候课中`
        }
        onBack={onBack}
        rightSlot={
          <span
            className={`h-8 px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 whitespace-nowrap ${
              isSigned
                ? 'bg-[#f1ecfc] text-[#6e5ae6]'
                : isLive
                ? 'bg-[#faf0ea] text-[#b9673c]'
                : 'bg-[#f3f2f6] text-[#7a7586]'
            }`}
          >
            {isSigned && <SoftCheckIcon size={12} />}
            <span>{isSigned ? '已签到' : isLive ? '待签到' : '待开课'}</span>
          </span>
        }
      />

      {/* 与教师端严格对齐的四栏课堂菜单：签到 · 互动 · 快答 · 小结 */}
      <div className="px-4 pt-1 pb-3 shrink-0">
        <AfterBellSegmentedTabs
          id="student-live-tools"
          value={tool}
          onChange={setTool}
          items={[
            { key: 'checkin', label: '签到', dot: isLive && !!liveSession?.checkinOpen && !isSigned },
            {
              key: 'interact',
              label: '互动',
              dot: !!(isCalledMe && (!currentRoll?.acknowledged || currentRoll?.mode === 'rush')),
            },
            { key: 'quick_ans', label: '快答', dot: hasPendingPoll },
            { key: 'summary', label: '小结' },
          ]}
        />
      </div>

      {/* 跨栏实时通知横条 */}
      <AnimatePresence>
        {isLive && isCalledMe && tool !== 'interact' && (
          <motion.div
            key="alert-interact"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="px-4 pb-2.5 shrink-0"
          >
            <button
              type="button"
              onClick={() => setTool('interact')}
              className="w-full rounded-[16px] px-3.5 py-2.5 bg-[#efeaf9] text-[#5643a8] text-[13px] font-medium flex items-center justify-between cursor-pointer"
            >
              <span>
                {currentRoll?.mode === 'rush'
                  ? '老师已同意你的抢答申请！'
                  : '老师正在邀请你互动回答'}
              </span>
              <span className="font-semibold">去互动 →</span>
            </button>
          </motion.div>
        )}
        {isLive && hasPendingPoll && tool !== 'quick_ans' && (
          <motion.div
            key="alert-poll"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="px-4 pb-2.5 shrink-0"
          >
            <button
              type="button"
              onClick={() => setTool('quick_ans')}
              className="w-full rounded-[16px] px-3.5 py-2.5 bg-[#fbf0e7] text-[#a85b31] text-[13px] font-medium flex items-center justify-between cursor-pointer"
            >
              <span>老师刚推送了一道随堂快答</span>
              <span className="font-semibold">去作答 →</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex-1 overflow-y-auto px-4 pb-6 no-scrollbar">
        {/* ==================== TAB 1: 签到 ==================== */}
        {tool === 'checkin' && (
          <motion.div
            key="stu-checkin"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-4 pt-4"
          >
            {!isLive ? (
              <div className="rounded-[28px] bg-white border border-[#eae6f2] p-6 text-center space-y-4 shadow-[0_12px_28px_-22px_rgba(52,40,96,0.16)]">
                <div className="flex justify-center">
                  <AfterBellBunnySprite pose="calm" size={82} />
                </div>
                <div>
                  <h3 className="text-[18px] font-semibold text-[#1d1b24]">课堂候课中</h3>
                  <p className="mt-1.5 text-[13.5px] text-[#7c7689] leading-[1.6]">
                    老师点击「开始上课」后，此处立即开启四位口令签到。也可先去「小结」预览本讲核心要点。
                  </p>
                </div>
                <div className="pt-1 flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTool('summary')}
                    className="muse-soft-btn w-full h-11 text-[14px]"
                  >
                    预览本讲要点与提问
                  </button>
                  {studentClass && (
                    <button
                      type="button"
                      onClick={() => liveActions.startClass(studentClass.id)}
                      className="muse-pill-dark w-full h-11 text-[14px] font-medium inline-flex items-center justify-center gap-1.5"
                    >
                      <SoftPlayIcon size={14} />
                      <span>模拟老师开启本堂课</span>
                    </button>
                  )}
                </div>
              </div>
            ) : isSigned ? (
              <AfterBellParallaxStage bunnyPose="smile" className="space-y-5">
                <div className="flex items-center gap-3.5 pr-12">
                  <motion.span
                    initial={{ scale: 0.6 }}
                    animate={{ scale: 1 }}
                    transition={SPRING_SNAPPY}
                    className="w-12 h-12 rounded-full bg-white text-[#5d4ac7] grid place-items-center shrink-0 shadow-sm"
                  >
                    <SoftCheckIcon size={22} />
                  </motion.span>
                  <div>
                    <div className="text-[19px] font-semibold">已完成本堂签到</div>
                    <div className="text-[13px] text-white/78 mt-0.5">
                      {student.name} · 已计入本堂出勤平时分
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-[13px] text-white/84">
                    <span>班级实时到课</span>
                    <span className="tabular-nums">
                      {presentIds.length} / {totalStudents} 人
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/18 overflow-hidden">
                    <motion.div
                      className="h-full rounded-full bg-white"
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, (presentIds.length / totalStudents) * 100)}%` }}
                      transition={SPRING_GENTLE}
                    />
                  </div>
                </div>
              </AfterBellParallaxStage>
            ) : liveSession.checkinOpen ? (
              <div className="rounded-[28px] bg-white border border-[#eae6f2] p-5 space-y-4 shadow-[0_12px_28px_-22px_rgba(52,40,96,0.16)]">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[17px] font-semibold text-[#1d1b24]">输入四位签到口令</div>
                    <div className="text-[12.5px] text-[#8a8596] mt-0.5 tabular-nums">
                      全班已到 {presentIds.length}/{totalStudents} 人
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCodeInput(liveSession.checkinCode);
                      setCheckinErr(null);
                    }}
                    className="h-8 px-3 rounded-full bg-[#f4f0fc] text-[12.5px] font-semibold text-[#6e5ae6] cursor-pointer tabular-nums"
                  >
                    填入 {liveSession.checkinCode}
                  </button>
                </div>

                <div className="relative">
                  <div className="grid grid-cols-4 gap-2.5">
                    {[0, 1, 2, 3].map((idx) => {
                      const ch = codeInput[idx] || '';
                      const focused = codeInput.length === idx;
                      return (
                        <div
                          key={idx}
                          className={`h-14 rounded-[18px] text-[24px] font-semibold grid place-items-center border transition-all tabular-nums ${
                            ch
                              ? 'bg-[#f4f0fc] border-[#c8baee] text-[#1e1b26]'
                              : focused
                              ? 'bg-white border-[#6e5ae6] text-[#1e1b26]'
                              : 'bg-[#f5f4f8] border-transparent text-[#9c96a8]'
                          }`}
                        >
                          {ch}
                        </div>
                      );
                    })}
                  </div>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={4}
                    aria-label="输入4位签到口令"
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(e.target.value.replace(/[^\d]/g, '').slice(0, 4));
                      setCheckinErr(null);
                    }}
                    className="absolute inset-0 opacity-0 cursor-text"
                  />
                </div>

                {checkinErr && <div className="text-[12.5px] text-[#b45a3c]">{checkinErr}</div>}

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  disabled={codeInput.length < 4}
                  onClick={handleCheckin}
                  className="muse-pill-dark w-full h-11.5 text-[15px] font-medium"
                >
                  确认签到
                </motion.button>
              </div>
            ) : (
              <div className="rounded-[28px] bg-white border border-[#eae6f2] p-6 text-center space-y-4">
                <div className="text-[17px] font-semibold text-[#1d1b24]">口令签到已结束</div>
                <p className="text-[13.5px] text-[#7c7689]">
                  若你已在教室但错过口令，可向老师发送补签申请。
                </p>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  disabled={hasRequestedLate}
                  onClick={liveActions.studentRequestLateCheckin}
                  className={`w-full h-11 rounded-full text-[14.5px] font-medium cursor-pointer ${
                    hasRequestedLate
                      ? 'bg-[#f3effc] text-[#6e5ae6]'
                      : 'bg-[#23202a] text-white'
                  }`}
                >
                  {hasRequestedLate ? '已发送补签申请 · 等待老师同意' : '向老师申请补签'}
                </motion.button>
              </div>
            )}
          </motion.div>
        )}

        {/* ==================== TAB 2: 互动（课堂抢答 → 等待老师同意 → 获准发言 & 实时加分回执） ==================== */}
        {tool === 'interact' && (
          <motion.div
            key="stu-interact"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-4 pt-4"
          >
            {/* 课堂抢答核心卡片（三态闭环：发起抢答 -> 等待老师同意 -> 老师已同意回答！） */}
            <div
              className={`rounded-[26px] p-5 border transition-colors ${
                isCalledMe && currentRoll?.mode === 'rush'
                  ? 'bg-gradient-to-br from-[#523ec2] to-[#7c60dc] border-transparent text-white shadow-[0_18px_32px_-18px_rgba(82,62,194,0.55)]'
                  : isRushingPending
                  ? 'bg-[#f3effc] border-[#d2c5f4] text-[#1d1b24]'
                  : 'bg-white border-[#eae6f2] text-[#1d1b24]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-[17px] font-semibold">
                    {isCalledMe && currentRoll?.mode === 'rush'
                      ? '老师已同意你的抢答！'
                      : isRushingPending
                      ? '抢答已发送 · 等待老师同意'
                      : '课堂抢答'}
                  </div>
                  <p
                    className={`text-[13px] leading-[1.55] ${
                      isCalledMe && currentRoll?.mode === 'rush' ? 'text-white/82' : 'text-[#7c7689]'
                    }`}
                  >
                    {isCalledMe && currentRoll?.mode === 'rush'
                      ? '请起立或开启麦克风发言，老师评分后将实时计入平时分。'
                      : isRushingPending
                      ? '老师讲台已置顶显示你的抢答申请，同意后此处会第一时间通知你。'
                      : '抢答获老师同意并准确作答，可获 +1 ～ +3 课堂平时分加分。'}
                  </p>
                </div>

                {!(isCalledMe && currentRoll?.mode === 'rush') && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={liveActions.studentToggleRaiseHand}
                    className={`h-10.5 px-4.5 rounded-full text-[14px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                      isRushingPending
                        ? 'bg-white text-[#6855b5] ring-1 ring-[#cfc3f2]'
                        : 'bg-[#23202a] text-white'
                    }`}
                  >
                    {isRushingPending && <AfterBellSoundBars color="#6855b5" active size="sm" />}
                    <span>{isRushingPending ? '取消抢答' : '抢答'}</span>
                  </motion.button>
                )}
              </div>

              {/* 老师当场给该同学加分或打标签后的实时喜报回执 */}
              {isCalledMe && ((currentRoll?.bonusPoints ?? 0) > 0 || currentRoll?.tag) && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`mt-4 rounded-[16px] px-3.5 py-2.5 flex items-center justify-between text-[13px] font-semibold ${
                    currentRoll?.mode === 'rush'
                      ? 'bg-white/18 text-white'
                      : 'bg-[#f2eefc] text-[#5c48bd]'
                  }`}
                >
                  <span>老师本轮评价：{currentRoll?.tag || '积极互动'}</span>
                  {(currentRoll?.bonusPoints ?? 0) > 0 && (
                    <span>平时分 +{currentRoll?.bonusPoints}</span>
                  )}
                </motion.div>
              )}
            </div>

            {/* 老师随机抽中 / 指定互动舞台 */}
            <AfterBellParallaxStage
              bunnyPose={isCalledMe ? 'smile' : 'calm'}
              className="text-center"
            >
              <div className="text-[12.5px] text-white/76">
                {!isLive
                  ? '课堂互动舞台'
                  : isCalledMe
                  ? currentRoll?.mode === 'rush'
                    ? '本轮抢答发言同学（你）'
                    : '老师抽中了你互动'
                  : currentRoll
                  ? `本轮正在互动（${currentRoll.mode === 'rush' ? '抢答' : '抽问'}）`
                  : isMyRushApproved
                  ? '已完成抢答发言'
                  : '等待老师发起本轮互动'}
              </div>

              <div className="mt-3 min-h-[56px] flex flex-col items-center justify-center">
                <span className="text-[28px] font-semibold tracking-tight leading-none">
                  {currentRoll ? currentRoll.studentName : '虚位以待'}
                </span>
                {currentRoll && (
                  <span className="mt-2 text-[12.5px] text-white/82">
                    {currentRoll.tag
                      ? `获评：${currentRoll.tag}${
                          (currentRoll.bonusPoints ?? 0) > 0 ? `（+${currentRoll.bonusPoints} 分）` : ''
                        }`
                      : isCalledMe && !currentRoll.acknowledged
                      ? '请点击下方按钮确认回应'
                      : '互动进行中'}
                  </span>
                )}
              </div>

              {isCalledMe && currentRoll?.mode !== 'rush' && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  disabled={currentRoll?.acknowledged}
                  onClick={liveActions.studentAckRollCall}
                  className="mt-4 w-full h-11 rounded-full bg-white text-[#2b2163] text-[14.5px] font-semibold cursor-pointer disabled:opacity-80"
                >
                  {currentRoll?.acknowledged ? '已向老师确认回应' : '立即回应老师'}
                </motion.button>
              )}
            </AfterBellParallaxStage>

            {/* 本堂互动加分榜 */}
            {liveSession && liveSession.rollHistory.length > 0 && (
              <div className="pt-2 border-t border-[#eceae8] space-y-2">
                <div className="text-[13.5px] font-semibold text-[#1d1b24]">本堂互动加分动态</div>
                <div className="divide-y divide-[#f2eff6]">
                  {liveSession.rollHistory.map((rec) => (
                    <div key={rec.id} className="py-2.5 flex items-center justify-between text-[13.5px]">
                      <span className="font-medium text-[#282433]">
                        {rec.studentName}
                        <span className="text-[12px] text-[#8d8898] ml-1.5">
                          {rec.mode === 'rush' ? '抢答' : '互动'}
                        </span>
                      </span>
                      <span className="text-[12.5px] text-[#6855b5] font-medium">
                        {rec.tag || (rec.acknowledged ? '已发言' : rec.time)}
                        {(rec.bonusPoints ?? 0) > 0 ? ` · +${rec.bonusPoints}分` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* ==================== TAB 3: 快答 ==================== */}
        {tool === 'quick_ans' && (
          <motion.div
            key="stu-quick-ans"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            {activePoll ? (
              <div className="rounded-[26px] bg-white border border-[#e3dbf5] p-5 space-y-4 shadow-[0_14px_30px_-22px_rgba(92,72,188,0.2)]">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#6e5ae6]">
                    <AfterBellSoundBars color="#6e5ae6" active={activePoll.active} size="sm" />
                    <span>{activePoll.active ? '随堂快答进行中' : '本题已收卷'}</span>
                  </span>
                  {mySubmittedVote && (
                    <span className="text-[12px] font-semibold text-[#6e5ae6]">已提交</span>
                  )}
                </div>

                <p className="text-[16.5px] font-semibold text-[#1d1b24] leading-[1.55]">
                  {activePoll.question}
                </p>

                <div className="space-y-1">
                  {activePoll.options.map((opt, idx) => {
                    const chosen = selectedPollOpt === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!activePoll.active}
                        onClick={() => setSelectedPollOpt(opt.id)}
                        data-selected={chosen}
                        className="muse-choice-row"
                      >
                        <span className="muse-choice-letter">{String.fromCharCode(65 + idx)}</span>
                        <span className="muse-choice-text">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                {activePoll.active && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    disabled={!selectedPollOpt}
                    onClick={() => selectedPollOpt && liveActions.studentVotePoll(selectedPollOpt)}
                    className="muse-pill-dark w-full h-11 text-[14.5px] font-medium"
                  >
                    {mySubmittedVote ? '更新我的答案' : '提交快答'}
                  </motion.button>
                )}

                {myAnswerLabel && (
                  <div className="pt-3 border-t border-[#f1eef6] flex items-center justify-between text-[13px]">
                    <span className="text-[#8a8596]">我的已交答案</span>
                    <span className="font-semibold text-[#1d1b24]">{myAnswerLabel}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-[28px] bg-white border border-[#eae6f2] p-4">
                <AfterBellEmptyState
                  title="等待老师发起随堂快答"
                  subtitle="老师推送快答后将在此实时显示，你的答案会同步至讲台"
                  pose="curious"
                />
              </div>
            )}
          </motion.div>
        )}

        {/* ==================== TAB 4: 小结（个人本堂足迹 + AI 随堂三要点卡片 + 听课提问 + 往期小结） ==================== */}
        {tool === 'summary' && (
          <motion.div
            key="stu-summary"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            {/* 1. 我的本堂足迹（纯粹细线三列，零多余卡片框） */}
            <section className="py-3 border-b border-[#eceae8] grid grid-cols-3 text-center divide-x divide-[#eceae8]">
              <div>
                <div className="text-[17px] font-semibold text-[#1d1b24]">
                  {isSigned ? '已出勤' : '待签到'}
                </div>
                <div className="text-[11.5px] text-[#8a8596] mt-0.5">本堂考勤</div>
              </div>
              <div>
                <div className="text-[17px] font-semibold text-[#6855b5] tabular-nums">
                  +{mySessionBonus || student.gradeBreakdown?.classroomBonus || 0} 分
                </div>
                <div className="text-[11.5px] text-[#8a8596] mt-0.5">课堂加分</div>
              </div>
              <div>
                <div className="text-[17px] font-semibold text-[#1d1b24]">
                  {mySubmittedVote ? '已作答' : '待快答'}
                </div>
                <div className="text-[11.5px] text-[#8a8596] mt-0.5">随堂快答</div>
              </div>
            </section>

            {/* 2. 本堂核心要点小结（小铃 AI 随堂提炼，可一键收入个人笔记） */}
            <section className="rounded-[24px] bg-gradient-to-br from-[#f6f3fd] via-white to-[#fbf6f1] border border-[#e5def4] p-4.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BunnyIcon size={18} strokeWidth={2} />
                  <span className="text-[15px] font-semibold text-[#1d1b24]">
                    本堂核心要点小结
                  </span>
                </div>
                <button
                  type="button"
                  onClick={liveActions.toggleStudentLessonNoteSaved}
                  className={`h-7.5 px-3 rounded-full text-[12px] font-semibold cursor-pointer transition-colors ${
                    noteSaved ? 'bg-[#efeaf9] text-[#6855b5]' : 'bg-[#23202a] text-white'
                  }`}
                >
                  {noteSaved ? '已收入笔记' : '收入我的笔记'}
                </button>
              </div>

              <div className="text-[12.5px] text-[#7c7689]">
                {liveSession?.lessonTitle || '第 6 章 一阶暂态与正弦稳态'}
              </div>

              <ul className="space-y-2 text-[13.5px] text-[#353042] leading-[1.6]">
                <li>1. 换路瞬间仅电容电压与电感电流保持连续，其余支路电流电压须按换路后等效电路重算。</li>
                <li>2. 含受控源网络求时间常数或等效电阻时，仅独立源置零，受控源必须保留并外加测试激励。</li>
                <li>3. 零状态阶跃响应上升至稳态值 63.2% 的时刻即对应一个时间常数 τ。</li>
              </ul>

              {onAskAssistant && (
                <button
                  type="button"
                  onClick={() =>
                    onAskAssistant(
                      `结合今天课堂《${liveSession?.lessonTitle || '一阶暂态三要素法'}》的三个要点，考我一道 1 分钟快检题`
                    )
                  }
                  className="muse-soft-btn w-full h-9.5 text-[13px]"
                >
                  <BunnyIcon size={16} strokeWidth={2} />
                  <span>让小铃结合本堂要点考我一题</span>
                </button>
              )}
            </section>

            {/* 2.5 本节课课程资料（与教师端课堂上传实时同步） */}
            <section className="py-3 border-b border-[#eceae8] space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <SoftFolderIcon size={16} className="text-[#b96d34]" />
                  <span className="text-[14.5px] font-semibold text-[#1d1b24]">本节课课程资料</span>
                </div>
                <span className="text-[12px] text-[#8a8596] tabular-nums">
                  {lessonResources.length} 份
                </span>
              </div>

              {lessonResources.length === 0 ? (
                <p className="text-[13px] text-[#8a8596]">老师暂未上传本节课资料。</p>
              ) : (
                <div className="divide-y divide-[#f1eff5]">
                  {lessonResources.map((mat) => (
                    <button
                      key={mat.id}
                      type="button"
                      onClick={() => onOpenMaterial?.(mat)}
                      className="w-full py-2.5 flex items-center gap-2.5 text-left hover:bg-[#f8f7fb] rounded-[12px] px-1 -mx-1 transition-colors cursor-pointer"
                    >
                      <MuseFileTypeIcon fileType={mat.fileType} size={28} />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-medium text-[#1d1b24] truncate">{mat.name}</div>
                        <div className="text-[11.5px] text-[#8d8898] tabular-nums">
                          {getDisplayExt(mat.fileType)} · {mat.sizeLabel} · {mat.uploaderName}老师上传
                        </div>
                      </div>
                      <SoftChevronIcon size={15} className="text-[#b8b3c2] shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* 2.6 本讲随堂/课后巩固（点进去后点返回，直接原路退回本课堂小结，绝不串到首页作业） */}
            {lessonTasks.length > 0 && onOpenLessonTask && (
              <section className="py-3 border-b border-[#eceae8] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <SoftTaskIcon size={16} className="text-[#6855b5]" />
                    <span className="text-[14.5px] font-semibold text-[#1d1b24]">本讲课后巩固</span>
                  </div>
                  <span className="text-[12px] text-[#8a8596] tabular-nums">
                    {lessonTasks.length} 套
                  </span>
                </div>
                <div className="divide-y divide-[#f1eff5]">
                  {lessonTasks.map((pkg) => (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => onOpenLessonTask(pkg.id)}
                      className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#f8f7fb] rounded-[12px] px-1 -mx-1 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[14px] font-medium text-[#1d1b24] truncate">{pkg.title}</div>
                        <div className="text-[11.5px] text-[#8a8596] tabular-nums">
                          共 {pkg.questions.length} 题 · {pkg.deadline} 截止
                        </div>
                      </div>
                      <span className="text-[12px] font-semibold text-[#6855b5] shrink-0">
                        {pkg.submitted ? '查看 →' : '去作答 →'}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* 3. 听课节奏自评 & 课堂疑惑提交（直通老师复盘页） */}
            <section className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[14.5px] font-semibold text-[#1d1b24]">听课掌握反馈</span>
                <span className="text-[12px] text-[#8a8596]">实时同步至老师复盘台</span>
              </div>

              <AfterBellSegmentedTabs
                id="student-live-pace"
                value={myPace}
                onChange={(val) => liveActions.studentVotePace(val)}
                items={[
                  { key: 'good', label: '听懂了，节奏正好' },
                  { key: 'slow', label: '某处卡壳，想慢一点' },
                ]}
              />

              <form onSubmit={handleSendDoubt} className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={doubtDraft}
                  onChange={(e) => setDoubtDraft(e.target.value)}
                  placeholder="记录本堂没听清的地方，发给老师…"
                  className="flex-1 h-10.5 px-4 rounded-full bg-[#f5f4f8] text-[13.5px] text-[#1d1b24] placeholder:text-[#9892a4] outline-none focus:bg-white focus:ring-1 focus:ring-[#cbbef0]"
                />
                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.92 }}
                  disabled={!doubtDraft.trim()}
                  aria-label="发送课堂提问"
                  className="w-10.5 h-10.5 rounded-full bg-[#23202a] text-white grid place-items-center shrink-0 cursor-pointer disabled:opacity-40"
                >
                  <SoftSendIcon size={16} />
                </motion.button>
              </form>

              {doubts.length > 0 && (
                <div className="divide-y divide-[#f1eff5] border-t border-b border-[#f1eff5]">
                  {doubts.map((d) => {
                    const upvoted = d.upvoterIds.includes(student.id);
                    return (
                      <div key={d.id} className="py-3 space-y-1.5">
                        <p className="text-[14px] text-[#1d1b24] leading-[1.55]">{d.text}</p>
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="text-[#8a8596]">
                            {d.studentName} · {d.time}
                          </span>
                          {d.resolved ? (
                            <span className="text-[#6855b5] font-medium">老师已讲透</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => liveActions.studentUpvoteDoubt(d.id)}
                              className={`h-6.5 px-2.5 rounded-full font-medium cursor-pointer ${
                                upvoted ? 'bg-[#f1ecfc] text-[#6e5ae6]' : 'bg-[#f4f3f7] text-[#5e596a]'
                              }`}
                            >
                              同问 {d.upvoterIds.length}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 4. 独立二级界面入口：往期课堂小结 */}
            {onOpenPastSummaries && (
              <section className="pt-1">
                <button
                  type="button"
                  onClick={onOpenPastSummaries}
                  className="w-full rounded-[18px] bg-white border border-[#eae6f2] px-4 py-3.5 flex items-center justify-between text-left hover:border-[#cfc4ee] transition-colors cursor-pointer"
                >
                  <div>
                    <div className="text-[14.5px] font-semibold text-[#1d1b24]">
                      往期课堂小结
                    </div>
                    <div className="text-[12px] text-[#8a8596] mt-0.5 tabular-nums">
                      共归档 {lessonRecaps.length} 讲要点、当堂课件与课后巩固
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#6855b5] shrink-0">
                    <span>查看全部</span>
                    <SoftChevronIcon size={15} />
                  </span>
                </button>
              </section>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
};
