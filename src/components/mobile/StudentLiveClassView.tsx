import {useLessonField} from '../useLessonField';
import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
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

import { AfterBellBunnySprite } from './AfterBellMotionUI';
import {
  ArrowUp,
  ArrowRight,
  ArrowUpRight,
  MapPin,
  TicketCheck,
  CircleCheck,
  Award,
  NotebookPen,
  Send,
  PenLine,
  Clock3,
  BadgeCheck,
  Smile,
  Rewind,
  FilePen,
  Flag,
  BookOpen,
  CircleCheckBig,
  Hand,
  Bookmark,
  ThumbsUp,
  ChevronRight,
  Check,
} from 'lucide-react';

export function RoomSections<T extends string>({
  tabs,
  selected,
  choose,
  secondary,
}: {
  tabs: ReadonlyArray<{ key: T; label: string; dot?: boolean }>;
  selected: T;
  choose: (key: T) => void;
  secondary?: boolean;
}) {
  return (
    <nav
      aria-label={secondary ? '课堂内容' : '课堂工具'}
      className={secondary ? 'dl-segments' : 'dl-nav'}
    >
      {tabs.map((item) => (
        <button
          key={item.key}
          type="button"
          onClick={() => choose(item.key)}
          aria-pressed={selected === item.key}
        >
          <span>
            {item.label}
            {item.dot && <i aria-hidden="true" />}
          </span>
        </button>
      ))}
    </nav>
  );
}

export function LiveRosterHistory({
  session,
  bonus,
}: {
  session?: LiveClassSession | null;
  bonus?: number;
}) {
  return (
    <section className="dl-history">
      <div className="dl-row dl-heading">
        <h3>
          互动记录 <small>{session?.rollHistory.length || 0}</small>
        </h3>
        {!!bonus && <b className="dl-bonus">本堂 +{bonus} 分</b>}
      </div>
      {session?.rollHistory.length ? (
        session.rollHistory.map((record) => (
          <article className="dl-step" key={record.id}>
            <time>{record.time}</time>
            <i />
            <div>
              <strong>{record.studentName}</strong>
              <p>
                {record.mode === 'rush' ? '抢答' : record.mode === 'random' ? '随机点名' : '指定发言'}
                {record.tag && ' · ' + record.tag}
              </p>
            </div>
            {record.bonusPoints ? <b className="dl-bonus">+{record.bonusPoints} 分</b> : null}
          </article>
        ))
      ) : (
        <p className="dl-empty">本堂暂无互动记录</p>
      )}
    </section>
  );
}

export function RoomSummary({ items, title }: { title: string; items: [string, React.ReactNode][] }) {
  return (
    <section className="dl-ledger">
      <div className="dl-covertitle">
        <span>
          <BookOpen size={16} />
          {title}
        </span>
        <i aria-hidden="true" />
      </div>
      <div className="dl-stats">
        {items.map(([label, value]) => (
          <div key={label}>
            <b>{value}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

export function RoomWall({
  session,
  student,
  actions,
}: {
  session?: LiveClassSession | null;
  student?: StudentProfile;
  actions: LiveClassActions;
}) {
  if (!session?.doubts.length)
    return (
      <div className="dl-nothing">
        <AfterBellBunnySprite pose="curious" size={110} />
        <h3>还没有人提问</h3>
      </div>
    );
  return (
    <div className="dl-wall">
      {session.doubts.map((d) => {
        const upvoted = !!student && d.upvoterIds.includes(student.id);
        return (
          <article key={d.id}>
            <div className="dl-row">
              <b>{d.studentName}</b>
              <small>{d.time}</small>
              {d.resolved && (
                <span className="dl-status">
                  <Check size={14} />
                  已讲解
                </span>
              )}
            </div>
            <p>{d.text}</p>
            <div className="dl-row">
              {student ? (
                <button
                  onClick={() => actions.studentUpvoteDoubt(d.id)}
                  aria-pressed={upvoted}
                  className="dl-like"
                >
                  <ThumbsUp size={15} />
                  {upvoted ? '已同问' : '我也想问'} · {d.upvoterIds.length}
                </button>
              ) : (
                <>
                  <small>{d.upvoterIds.length} 人同问</small>
                  <button
                    aria-pressed={d.resolved}
                    className="dl-like"
                    onClick={() => actions.resolveDoubt(d.id)}
                  >
                    <CircleCheck size={16} />
                    {d.resolved ? '已讲解' : '标为已讲'}
                  </button>
                </>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

export type StudentLiveTool = 'checkin' | 'interact' | 'quick_ans' | 'summary';

export function pureStudentTakeaways(lessonTitle: string): string[] {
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
    '找出本节的核心概念，用自己的话复述。',
    '把概念放进具体例子，检查它成立的条件。',
    '记下还没想通的一步，课后再试一次。',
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
  let statusLine = `${liveSession.courseName} · ${isSigned ? '已签到' : '授课中'}`;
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
      className="dl-island"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="dl-bars">
          <AfterBellSoundBars color="#b65724" active size="sm" />
        </span>
        <div className="min-w-0">
          <div className="text-[14.5px] font-semibold leading-tight truncate">{statusLine}</div>
          <div className="text-[12px] text-[#796452] mt-0.5 truncate">
            {liveSession.className} · {liveSession.room}
          </div>
        </div>
      </div>

      <span className="h-8 px-3 rounded-full bg-[#ffce60] text-[#372e29] text-[12px] font-semibold inline-flex items-center gap-0.5 shrink-0">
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

  const [tool, setTool] = useLessonField<StudentLiveTool>('student.tool.'+(liveSession?.startedAtMs || 0), computeDefaultTool());
  const [elapsedSec, setElapsedSec] = useState(() =>
    liveSession?.active ? Math.max(0, Math.floor((Date.now() - liveSession.startedAtMs) / 1000)) : 0
  );
  const [codeInput, setCodeInput] = useState('');
  const [checkinErr, setCheckinErr] = useState<string | null>(null);
  const draftId = student.id + '.' + (liveSession?.activePoll?.id || 'none');
  const [quickDraft, setQuickDraft] = useLessonField('answer.'+draftId, myQuickResp?.text || '');
  const [editingQuick, setEditingQuick] = useLessonField('editing.'+draftId, false);
  const [doubtDraft, setDoubtDraft] = useLessonField('doubt.'+student.id+'.'+(liveSession?.startedAtMs || 0),'');
  const [summaryTab, setSummaryTab] = useState<'notes' | 'materials' | 'doubts'>('notes');

  useEffect(() => {
    if (!liveSession?.active) return;
    const update = () =>
      setElapsedSec(Math.max(0, Math.floor((Date.now() - liveSession.startedAtMs) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [liveSession?.active, liveSession?.startedAtMs]);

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
  const lessonTitle =
    liveSession?.lessonTitle ||
    studentClass?.nextLesson?.split('·').slice(1).join('·').trim() ||
    courseTitle;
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
      if (!liveActions.studentSubmitQuickAnswer(clean)) return;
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

  const groupName = liveSession?.className || studentClass?.name;
  const room = liveSession?.room || studentClass?.room;
  // 候课也会建立 session。用同一班级、本次开课后的归档区分候课与已下课。
  const ended =
    !isLive &&
    !!liveSession &&
    lessonRecaps.some(
      (recap) =>
        recap.classId === liveSession.classId &&
        recap.lessonTitle === lessonTitle &&
        Date.parse(recap.dateLabel.replace(' ', 'T')) >=
          Math.floor(liveSession.startedAtMs / 60000) * 60000
    );
  const sessionLabel = isLive ? '授课中 ' + mm + ':' + ss : ended ? '已下课' : '候课中';
  const answerBonus = myQuickResp?.bonusAwarded || 0;
  const lessonLabel = lessonTitle.split('·').pop()?.trim() || lessonTitle;
  const recapTabs = [
    { key: 'notes', label: '核心要点' },
    { key: 'materials', label: '资料 ' + lessonResources.length },
    { key: 'doubts', label: '提问 ' + (liveSession?.doubts?.length || 0) },
  ] as const;

  const askForQuiz = () =>
    onAskAssistant?.('结合《' + lessonTitle + '》的核心要点，出 1 道理解自测题考我');

  return (
    <div className="muse-subpage dl-room dl-student">
      <MuseSubpageHeader
        framed={framed}
        title={courseTitle}
        subtitle={[groupName, sessionLabel].filter(Boolean).join(' · ')}
        onBack={onBack}
      />
      <RoomSections<StudentLiveTool> tabs={TABS} selected={tool} choose={setTool} />
      <main className="dl-body no-scrollbar" key={tool}>
        {tool === 'checkin' && (
          <>
            <section className={'dl-pass' + (!isLive ? ' is-standby' : isSigned ? ' is-signed' : '')}>
              <div className="dl-travel">
                <div className="dl-tag">
                  <MapPin size={15} />
                  {room || groupName}
                </div>
                <h2>{lessonLabel}</h2>
                <span className="dl-pass-id">{groupName}</span>
              </div>
              <div className="dl-rip" aria-hidden="true" />
              {!isLive ? (
                <div className="dl-arrival">
                  <span className="dl-tag">
                    <Clock3 size={16} />
                    {sessionLabel}
                  </span>
                  <h2>{ended ? (isSigned ? '本堂已签到' : '本堂未签到') : '等老师开课'}</h2>
                  <div className="dl-fly" aria-hidden="true">
                    <Send size={19} />
                  </div>
                  <button
                    className="dl-main"
                    onClick={() => {
                      setSummaryTab(ended ? 'notes' : 'materials');
                      setTool('summary');
                    }}
                  >
                    {ended ? '查看本堂小结' : '先看本节资料'} <ArrowRight size={18} />
                  </button>
                </div>
              ) : isSigned ? (
                <div className="dl-arrival">
                  <span className="dl-stamp">
                    <BadgeCheck size={22} />
                    已签到
                  </span>
                  <h2>{student.name}</h2>
                  <p>{student.studentNo}</p>
                  <div className="dl-subentry">
                    <span>
                      <TicketCheck size={19} />
                      考勤已记录
                    </span>
                    <button onClick={() => setTool('summary')}>
                      课堂小结
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </div>
              ) : liveSession.checkinOpen ? (
                <form onSubmit={handleSubmitCheckin} className="dl-entry">
                  <div className="dl-row">
                    <h3>输入签到口令</h3>
                    <span className="dl-dot">签到中</span>
                  </div>
                  <label className="dl-digit-field">
                    <input
                      aria-label="四位签到口令"
                      type="text"
                      maxLength={4}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={codeInput}
                      autoFocus
                      onChange={(e) => {
                        setCheckinErr(null);
                        setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                      }}
                    />
                    {[0, 1, 2, 3].map((i) => (
                      <span
                        aria-hidden="true"
                        key={i}
                        data-focused={codeInput.length === i}
                        data-filled={!!codeInput[i]}
                      >
                        {codeInput[i] || ''}
                      </span>
                    ))}
                  </label>
                  {checkinErr && (
                    <p role="alert" className="dl-error">
                      {checkinErr}
                    </p>
                  )}
                  <button className="dl-main" type="submit" disabled={codeInput.length < 4}>
                    确认签到 <ArrowRight size={18} />
                  </button>
                </form>
              ) : (
                <div className="dl-arrival">
                  <h3>本轮签到已结束</h3>
                  <button
                    className="dl-main"
                    disabled={requestedLate}
                    onClick={() => liveActions.studentRequestLateCheckin()}
                  >
                    {requestedLate ? '已发送补签申请' : '申请补签'}
                  </button>
                </div>
              )}
            </section>
            {isLive && (
              <div className="dl-info">
                <span>本堂已到</span>
                <div className="dl-meter">
                  <i
                    style={{
                      width:
                        Math.min(
                          100,
                          (liveSession.presentIds.length / Math.max(1, classmates.length)) * 100
                        ) + '%',
                    }}
                  />
                </div>
                <b>
                  {liveSession.presentIds.length} / {classmates.length}
                </b>
              </div>
            )}
          </>
        )}

        {tool === 'interact' && (
          <>
            <section className="dl-raised" data-called={isCalledMe} data-waiting={isRushing}>
              <h2>
                {isCalledMe
                  ? isApprovedRush
                    ? '老师已同意你的抢答'
                    : '老师邀请你发言'
                  : isRushing
                    ? '等待老师同意'
                    : '课堂抢答'}
              </h2>
              {isCalledMe ? (
                <div className="dl-onstage">
                  <AfterBellBunnySprite pose="greet" size={118} />
                  {liveSession?.currentRollCall?.tag || liveSession?.currentRollCall?.bonusPoints ? (
                    <b>
                      {liveSession.currentRollCall.tag}
                      {!!liveSession.currentRollCall.bonusPoints &&
                        '  +' + liveSession.currentRollCall.bonusPoints + ' 分'}
                    </b>
                  ) : (
                    <b>{student.name}</b>
                  )}
                  {!liveSession?.currentRollCall?.acknowledged ? (
                    <button className="dl-main" onClick={() => liveActions.studentAckRollCall()}>
                      我准备好了
                    </button>
                  ) : (
                    <span className="dl-tag">
                      <CircleCheckBig size={15} />
                      已回应
                    </span>
                  )}
                  <button className="dl-quiet" onClick={() => liveActions.studentToggleRaiseHand()}>
                    <Hand size={16} />
                    {isRushing ? '取消抢答' : '再次举手'}
                  </button>
                </div>
              ) : (
                <>
                  <div className="dl-ripple">
                    <motion.button
                      className="dl-buzzer"
                      whileTap={{ scale: 0.92 }}
                      onClick={() => liveActions.studentToggleRaiseHand()}
                      aria-pressed={isRushing}
                      transition={SPRING_SNAPPY}
                    >
                      <AfterBellBunnySprite
                        pose={isRushing ? 'greet' : 'curious'}
                        size={112}
                        float={!isRushing}
                      />
                      <span>
                        <Hand size={20} />
                        {isRushing ? '取消抢答' : '举手抢答'}
                      </span>
                    </motion.button>
                  </div>
                  <p>
                    {isRushing
                      ? '正在排队 · ' + (liveSession?.raisedHandIds?.length || 1) + ' 人'
                      : liveSession?.currentRollCall
                        ? '当前发言 · ' + liveSession.currentRollCall.studentName
                        : groupName}
                  </p>
                </>
              )}
            </section>
            <LiveRosterHistory session={liveSession} bonus={myBonusThisLesson} />
          </>
        )}

        {tool === 'quick_ans' &&
          (!liveSession?.activePoll ? (
            <section className="dl-nothing">
              <AfterBellBunnySprite pose="curious" size={144} />
              <h2>等待老师出题</h2>
              <p>{lessonLabel}</p>
            </section>
          ) : (
            <section className="dl-qa">
              <div className="dl-row">
                <span className="dl-dot" data-off={!liveSession.activePoll.active}>
                  {liveSession.activePoll.active ? '随堂快答' : '快答已收卷'}
                </span>
                <time>{liveSession.activePoll.sentAt}</time>
              </div>
              <h2>{liveSession.activePoll.question}</h2>
              {myQuickResp && !editingQuick ? (
                <article className="dl-answer">
                  <div className="dl-row">
                    <span className="dl-tag">
                      <CircleCheckBig size={16} />
                      已提交作答
                    </span>
                    {answerBonus > 0 && (
                      <strong className="dl-bonus">
                        <Award size={15} />
                        老师精选 +{answerBonus} 分
                      </strong>
                    )}
                  </div>
                  <p>{myQuickResp.text}</p>
                  <div className="dl-row">
                    <time>{myQuickResp.time}</time>
                    {liveSession.activePoll.active && (
                      <button
                        className="dl-link"
                        onClick={() => {
                          setQuickDraft(myQuickResp.text);
                          setEditingQuick(true);
                        }}
                      >
                        <PenLine size={16} />
                        修改我的回答
                      </button>
                    )}
                  </div>
                </article>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (liveSession.activePoll?.active) handleSubmitQuickAnswer();
                  }}
                >
                  <div className="dl-paper">
                    <div className="dl-row">
                      <b>
                        <PenLine size={16} />
                        我的回答
                      </b>
                      <small>{quickDraft.trim().length} 字</small>
                    </div>
                    <textarea
                      aria-label="我的回答"
                      rows={6}
                      value={quickDraft}
                      disabled={!liveSession.activePoll.active}
                      placeholder={liveSession.activePoll.active ? '从你的想法写起…' : '本轮未提交'}
                      onChange={(e) => setQuickDraft(e.target.value)}
                    />
                  </div>
                  <div className="dl-actions">
                    {editingQuick && (
                      <button type="button" className="dl-silent" onClick={() => setEditingQuick(false)}>
                        取消
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={!liveSession.activePoll.active || !quickDraft.trim()}
                      className="dl-main"
                    >
                      <Send size={17} />
                      提交快答
                    </button>
                  </div>
                </form>
              )}
            </section>
          ))}
        {tool === 'summary' && (
          <>
            <RoomSummary
              title={lessonTitle}
              items={[
                ['考勤', isSigned ? '已出勤' : '未签到'],
                ['互动加分', '+' + myBonusThisLesson + ' 分'],
                ['随堂快答', myQuickResp ? '已提交' : '未作答'],
              ]}
            />
            <RoomSections secondary tabs={recapTabs} selected={summaryTab} choose={setSummaryTab} />
            {summaryTab === 'notes' && (
              <section className="dl-page">
                <div className="dl-row dl-heading">
                  <h3>
                    <NotebookPen size={18} />
                    课堂笔记
                  </h3>
                  <button
                    aria-pressed={!!liveSession?.studentNoteSaved}
                    className="dl-link"
                    onClick={() => liveActions.toggleStudentLessonNoteSaved()}
                  >
                    <Bookmark size={17} fill={liveSession?.studentNoteSaved ? 'currentColor' : 'none'} />
                    {liveSession?.studentNoteSaved ? '已收藏' : '收藏笔记'}
                  </button>
                </div>
                <ol>
                  {takeaways.map((pt, i) => (
                    <li key={i}>
                      <b>{i + 1}</b>
                      <p>{pt}</p>
                    </li>
                  ))}
                </ol>
                {onAskAssistant && (
                  <button className="dl-ask" onClick={askForQuiz}>
                    <AfterBellBunnySprite pose="smile" size={40} />
                    <span>让小铃出一道自测题</span>
                    <ArrowUpRight size={16} />
                  </button>
                )}
                <div className="dl-row dl-heading">
                  <h3>听课节奏</h3>
                  <small>匿名反馈</small>
                </div>
                <div className="dl-actions dl-pace">
                  <button
                    aria-pressed={myPace === 'good'}
                    onClick={() => liveActions.studentVotePace('good')}
                  >
                    <Smile size={17} />
                    节奏正好
                  </button>
                  <button
                    aria-pressed={myPace === 'slow'}
                    onClick={() => liveActions.studentVotePace('slow')}
                  >
                    <Rewind size={17} />
                    想慢一点
                  </button>
                </div>
              </section>
            )}
            {summaryTab === 'materials' && (
              <section>
                <h3 className="dl-heading">本节课件</h3>
                {!lessonResources.length && <p className="dl-empty">本节暂无课件</p>}
                {lessonResources.map((r) => (
                  <button className="dl-file" key={r.id} onClick={() => onOpenMaterial?.(r)}>
                    <MuseFileTypeIcon fileType={r.fileType} attachmentName={r.attachmentName} size={34} />
                    <span>
                      <b>{r.name}</b>
                      <small>
                        {getDisplayExt(r.fileType, r.attachmentName)} · {r.sizeLabel}
                      </small>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                ))}
                {!!lessonTasks.length && <h3 className="dl-heading">课后巩固</h3>}
                {lessonTasks.map((t) => (
                  <button key={t.id} className="dl-file" onClick={() => onOpenLessonTask?.(t.id)}>
                    <i>
                      <FilePen size={18} />
                    </i>
                    <span>
                      <b>{t.title}</b>
                      <small>
                        {t.questions.length} 题 · {t.deadline} 截止
                      </small>
                    </span>
                    <strong>
                      {t.submitted || t.classSubmissions?.some((item) => item.studentId === student.id)
                        ? '查看'
                        : '去作答'}
                    </strong>
                  </button>
                ))}
              </section>
            )}
            {summaryTab === 'doubts' && (
              <>
                <form
                  className="dl-discuss"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!doubtDraft.trim()) return;
                    if (liveActions.studentSubmitDoubt(doubtDraft)) setDoubtDraft('');
                  }}
                >
                  <input
                    value={doubtDraft}
                    onChange={(e) => setDoubtDraft(e.target.value)}
                    placeholder="写下你的问题…"
                    aria-label="课堂提问"
                  />
                  <button type="submit" className="dl-main" disabled={!doubtDraft.trim()}>
                    <ArrowUp size={17} />
                    提问
                  </button>
                </form>
                <RoomWall session={liveSession} student={student} actions={liveActions} />
              </>
            )}
            {onOpenPastSummaries && (
              <button className="dl-archive" onClick={onOpenPastSummaries}>
                <Flag size={16} />
                往期小结 <span>{lessonRecaps.length} 讲</span>
                <ChevronRight size={16} />
              </button>
            )}
          </>
        )}
      </main>
    </div>
  );
};
