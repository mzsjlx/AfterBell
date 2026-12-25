import {useLessonField} from '../useLessonField';
import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronRight,
  CircleHelp,
  Flag,
  FolderOpen,
  Hand,
  History,
  MapPin,
  PenLine,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shuffle,
  NotebookText,
  Award,
  ThumbsUp,
  Users,
  X,
} from 'lucide-react';
import { LiveRosterHistory, RoomSections, RoomSummary, RoomWall } from './StudentLiveClassView';
import {
  ClassGroup,
  LessonRecapRecord,
  LiveClassActions,
  LiveClassSession,
  ResourceFile,
  RollCallEvalTag,
  StudentProfile,
} from '../../types';
import { MuseSubpageHeader } from './MobileHomeChrome';
import { getDisplayExt, MuseFileTypeIcon } from './MuseFileIcon';
import { AfterBellBunnySprite, SPRING_SNAPPY } from './AfterBellMotionUI';

export const QUICK_QUESTION_TEMPLATES: { label: string; question: string }[] = [
  {
    label: '戴维南外加电源法',
    question: '含受控源单口网络求等效电阻 R_eq 时，为什么要保留受控源并外加测试电源？',
  },
  {
    label: '换路电容电流跃变',
    question: '换路瞬间电容电压不能突变，但为什么电容电流可以发生跃变？请简述依据。',
  },
  {
    label: '串联谐振过压',
    question: '串联谐振时电感和电容两端电压为何会远大于电源电压？工程上如何防范？',
  },
];

export const EVAL_TAGS: RollCallEvalTag[] = ['推导严谨', '思路清晰', '直觉敏锐', '积极互动', '需课后引导'];

export const TeacherLiveClassView: React.FC<{
  framed: boolean;
  cls: ClassGroup;
  students: StudentProfile[];
  liveSession: LiveClassSession;
  lessonRecaps: LessonRecapRecord[];
  lessonResources?: ResourceFile[];
  liveActions: LiveClassActions;
  onBack: () => void;
  onFinishToPostLessonQuiz: () => void;
  onOpenRecapArchive: () => void;
  onOpenUploadLessonMaterial?: () => void;
  onQuizFromLessonMaterial?: (mat: ResourceFile) => void;
}> = ({
  framed,
  cls,
  students,
  liveSession,
  lessonRecaps,
  lessonResources = [],
  liveActions,
  onBack,
  onFinishToPostLessonQuiz,
  onOpenRecapArchive,
  onOpenUploadLessonMaterial,
  onQuizFromLessonMaterial,
}) => {
  const [elapsedSec, setElapsedSec] = useState(() =>
    Math.max(0, Math.floor((Date.now() - liveSession.startedAtMs) / 1000))
  );
  const [tool, setTool] = useLessonField<'checkin' | 'interact' | 'quick_ask' | 'recap'>('teacher.tool.'+liveSession.startedAtMs,'checkin');
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [lessonMatsOpen, setLessonMatsOpen] = useState(false);

  // 签到状态
  const [checkinFilter, setCheckinFilter] = useState<'absent' | 'present'>('absent');
  const [studentQuery, setStudentQuery] = useState('');

  // 互动状态
  const [rolling, setRolling] = useState(false);
  const [previewStudent, setPreviewStudent] = useState<StudentProfile | null>(null);
  const [pickSearch, setPickSearch] = useState('');
  const [rosterExpanded, setRosterExpanded] = useState(false);

  // 快问（自由文本）状态
  const [questionDraft, setQuestionDraft] = useLessonField('question.'+liveSession.startedAtMs, QUICK_QUESTION_TEMPLATES[0].question);
  const [composingNew, setComposingNew] = useLessonField('composing.'+liveSession.startedAtMs,false);
  const [answerSearch, setAnswerSearch] = useState('');

  // 复盘子分段（一屏只聚焦一个维度）
  const [recapTab, setRecapTab] = useState<'ai' | 'doubts' | 'materials'>('ai');
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    const update = () =>
      setElapsedSec(Math.max(0, Math.floor((Date.now() - liveSession.startedAtMs) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [liveSession.startedAtMs]);

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  const presentSet = useMemo(() => new Set(liveSession.presentIds), [liveSession.presentIds]);
  const lateRequestStudents = useMemo(
    () =>
      (liveSession.lateRequestIds || [])
        .map((id) => students.find((s) => s.id === id))
        .filter((s): s is StudentProfile => Boolean(s)),
    [liveSession.lateRequestIds, students]
  );
  const rushStudents = useMemo(
    () =>
      (liveSession.raisedHandIds || [])
        .map((id) => students.find((s) => s.id === id))
        .filter((s): s is StudentProfile => Boolean(s)),
    [liveSession.raisedHandIds, students]
  );

  const presentCount = liveSession.presentIds.length;
  const totalCount = Math.max(1, students.length);
  const absentCount = Math.max(0, students.length - presentCount);
  const checkinPct = Math.round((presentCount / totalCount) * 100);

  const filteredCheckinStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return students.filter((st) => {
      const isPresent = presentSet.has(st.id);
      if (checkinFilter === 'absent' && isPresent) return false;
      if (checkinFilter === 'present' && !isPresent) return false;
      if (q && !`${st.name} ${st.studentNo}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [students, presentSet, checkinFilter, studentQuery]);

  const filteredPickStudents = useMemo(() => {
    const q = pickSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => `${s.name} ${s.studentNo}`.toLowerCase().includes(q));
  }, [students, pickSearch]);

  const activePoll = liveSession.activePoll;

  const quickResponses = useMemo(() => {
    if (!activePoll) return [];
    if (activePoll.responses && activePoll.responses.length > 0) {
      return activePoll.responses;
    }
    return Object.entries(activePoll.votes || {}).map(([sid, val]) => {
      const st = students.find((s) => s.id === sid);
      const opt = activePoll.options.find((o) => o.id === val);
      return {
        studentId: sid,
        studentName: st?.name || '同学',
        text: opt ? opt.label : val,
        time: activePoll.sentAt,
        bonusAwarded: 0,
      };
    });
  }, [activePoll, students]);

  const filteredQuickResponses = useMemo(() => {
    const q = answerSearch.trim().toLowerCase();
    if (!q) return quickResponses;
    return quickResponses.filter(
      (r) => r.studentName.toLowerCase().includes(q) || r.text.toLowerCase().includes(q)
    );
  }, [quickResponses, answerSearch]);

  const paceStats = useMemo(() => {
    const vals = Object.values(liveSession.paceVotes || {});
    const good = vals.filter((v) => v === 'good').length;
    const slow = vals.filter((v) => v === 'slow').length;
    const total = good + slow;
    return { pct: total > 0 ? Math.round((good / total) * 100) : null };
  }, [liveSession.paceVotes]);

  const unresolvedDoubts = useMemo(
    () => liveSession.doubts.filter((d) => !d.resolved).length,
    [liveSession.doubts]
  );

  const handleRandomCall = () => {
    if (rolling || students.length === 0) return;
    setRolling(true);
    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks += 1;
      const pick = students[Math.floor(Math.random() * students.length)];
      setPreviewStudent(pick);
      if (ticks >= 7) {
        window.clearInterval(timer);
        setRolling(false);
        setPreviewStudent(null);
        liveActions.rollCallStudent(pick.id, 'random');
      }
    }, 65);
  };

  const handlePushFreeQuestion = () => {
    const clean = questionDraft.trim();
    if (!clean) return;
    if (liveActions.pushPoll(clean, [])) setComposingNew(false);
  };

  const handleSaveRecap = () => {
    if (!liveActions.saveRecapSnapshot()) return;
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2000);
  };

  const currentStageName = rolling
    ? previewStudent?.name || '抽取中…'
    : liveSession.currentRollCall?.studentName || null;

  const digits = liveSession.checkinCode.padEnd(4, '0').slice(0, 4).split('');

  const TABS: { key: 'checkin' | 'interact' | 'quick_ask' | 'recap'; label: string; dot?: boolean }[] = [
    { key: 'checkin', label: '签到', dot: lateRequestStudents.length > 0 },
    { key: 'interact', label: '互动', dot: rushStudents.length > 0 },
    { key: 'quick_ask', label: '快问', dot: !!activePoll?.active },
    { key: 'recap', label: '复盘', dot: unresolvedDoubts > 0 },
  ];

  const now = liveSession.currentRollCall;
  const buildFileRows = (close: boolean) =>
    !lessonResources.length ? (
      <div className="dl-empty">本节暂无课件</div>
    ) : (
      lessonResources.map((file) => (
        <div className="dl-file" key={file.id}>
          <MuseFileTypeIcon size={35} fileType={file.fileType} attachmentName={file.attachmentName} />
          <span>
            <b>{file.name}</b>
            <small>
              {getDisplayExt(file.fileType, file.attachmentName)} · {file.sizeLabel}
            </small>
          </span>
          {onQuizFromLessonMaterial && (
            <button
              className="dl-silent"
              onClick={() => {
                if (close) setLessonMatsOpen(false);
                onQuizFromLessonMaterial(file);
              }}
            >
              出题
            </button>
          )}
        </div>
      ))
    );
  const proceedUpload = (close: boolean) => {
    if (close) setLessonMatsOpen(false);
    onOpenUploadLessonMaterial?.();
  };
  const summaryTabs = [
    { key: 'ai', label: 'AI 复盘' },
    { key: 'doubts', label: '疑问 ' + liveSession.doubts.length, dot: !!unresolvedDoubts },
    { key: 'materials', label: '资料 ' + lessonResources.length },
  ] as const;
  const finish = (quiz: boolean) => {
    if (!liveActions.endClass()) {
      window.alert('复盘未能保存，请检查本机存储后重试。');
      return;
    }
    setEndConfirmOpen(false);
    if (quiz) onFinishToPostLessonQuiz();
    else onBack();
  };
  const call = (id: string) => {
    liveActions.rollCallStudent(id, 'direct');
    setRosterExpanded(false);
  };
  const dismiss = () => {
    setEndConfirmOpen(false);
    setLessonMatsOpen(false);
  };
  const report = liveSession.aiRecapDraft;
  const sheetOpen = endConfirmOpen || lessonMatsOpen;
  const dialog = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (sheetOpen) {
      const previousFocus = document.activeElement;
      const siblings = Array.from(el.parentElement?.children || []).filter(
        (el): el is HTMLElement => el instanceof HTMLElement && el !== dialog.current
      );
      siblings.forEach((el) => (el.inert = true));
      el.querySelector('button')?.focus();
      return () => {
        siblings.forEach((el) => (el.inert = false));
        if (previousFocus instanceof HTMLElement) previousFocus.focus();
      };
    }
  }, [sheetOpen]);
  return (
    <div className="muse-subpage dl-room dl-teacher">
      <MuseSubpageHeader
        framed={framed}
        title={cls.name}
        subtitle={'授课中 · ' + mm + ':' + ss}
        onBack={onBack}
        rightSlot={
          <div className="dl-tools">
            <button aria-label="本节课件" onClick={() => setLessonMatsOpen(true)}>
              <FolderOpen size={19} />
              {lessonResources.length > 0 && <span>{lessonResources.length}</span>}
            </button>
            <button onClick={() => setEndConfirmOpen(true)}>下课</button>
          </div>
        }
      />
      <RoomSections<typeof tool> tabs={TABS} selected={tool} choose={setTool} />
      <main key={tool} className="dl-body no-scrollbar">
        {tool === 'checkin' && (
          <>
            <section className="dl-pass" data-closed={!liveSession.checkinOpen}>
              <div className="dl-boarding">
                <div className="dl-row">
                  <span className="dl-dot" data-off={!liveSession.checkinOpen}>
                    {liveSession.checkinOpen ? '课堂口令' : '签到已结束'}
                  </span>
                  <small>
                    <MapPin size={14} />
                    {liveSession.room}
                  </small>
                </div>
                <div className="dl-number" aria-label={'签到口令 ' + digits.join('')}>
                  {digits.map((d, i) => (
                    <motion.span
                      key={i + '-' + d}
                      initial={{ y: -6, opacity: 0.5 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={SPRING_SNAPPY}
                    >
                      {d}
                    </motion.span>
                  ))}
                  <AfterBellBunnySprite pose="greet" size={92} />
                </div>
              </div>
              <div className="dl-rip" aria-hidden="true" />
              <div className="dl-control">
                <div className="dl-row">
                  <strong>
                    已到 <b>{presentCount}</b> / {students.length} 人
                  </strong>
                  <b>{checkinPct}%</b>
                </div>
                <div className="dl-meter" role="progressbar" aria-label="出勤率" aria-valuenow={checkinPct}>
                  <motion.i
                    initial={false}
                    animate={{ width: checkinPct + '%' }}
                    transition={SPRING_SNAPPY}
                  />
                </div>
                <div className="dl-actions">
                  <button onClick={() => liveActions.refreshCheckinCode()} className="dl-silent">
                    <RefreshCw size={16} />
                    换口令
                  </button>
                  <button onClick={() => liveActions.toggleCheckinOpen()} className="dl-main">
                    {liveSession.checkinOpen ? '结束签到' : '重新开启'}
                  </button>
                </div>
              </div>
            </section>
            {!!lateRequestStudents.length && (
              <section className="dl-pending">
                <div className="dl-row">
                  <h3>补签申请</h3>
                  <small>{lateRequestStudents.length} 人</small>
                </div>
                {lateRequestStudents.map((st) => (
                  <div key={st.id} className="dl-row dl-contact">
                    <b>{st.name}</b>
                    <small>{st.studentNo}</small>
                    <button className="dl-silent" onClick={() => liveActions.toggleStudentPresent(st.id)}>
                      确认补签
                    </button>
                  </div>
                ))}
              </section>
            )}
            <section>
              <div className="dl-row dl-filters">
                <button aria-pressed={checkinFilter === 'absent'} onClick={() => setCheckinFilter('absent')}>
                  未签 {absentCount}
                </button>
                <button
                  aria-pressed={checkinFilter === 'present'}
                  onClick={() => setCheckinFilter('present')}
                >
                  已签 {presentCount}
                </button>
                <label className="dl-search">
                  <Search size={16} />
                  <input
                    aria-label="搜索签到名单"
                    type="search"
                    placeholder="搜姓名/学号"
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                  />
                </label>
              </div>
              {!filteredCheckinStudents.length && (
                <div className="dl-empty">
                  {!absentCount && checkinFilter === 'absent' ? '全班已签到' : '暂无匹配记录'}
                </div>
              )}
              {filteredCheckinStudents.map((st) => {
                const isPresent = presentSet.has(st.id);
                return (
                  <div key={st.id} className="dl-row dl-contact">
                    <i aria-hidden="true">{st.name.slice(-1)}</i>
                    <b>{st.name}</b>
                    <small>{st.studentNo}</small>
                    <button
                      onClick={() => liveActions.toggleStudentPresent(st.id)}
                      className="dl-like"
                      aria-pressed={isPresent}
                    >
                      {isPresent ? (
                        <>
                          <Check size={15} />
                          已到
                        </>
                      ) : (
                        '补签'
                      )}
                    </button>
                  </div>
                );
              })}
            </section>
          </>
        )}

        {tool === 'interact' && (
          <>
            {!!rushStudents.length && (
              <section className="dl-pending">
                <div className="dl-row">
                  <h3>
                    <Hand size={18} />
                    正在抢答
                  </h3>
                  <small>{rushStudents.length} 人</small>
                </div>
                {rushStudents.map((st, i) => (
                  <div key={st.id} className="dl-row dl-contact">
                    <i>{i + 1}</i>
                    <b>{st.name}</b>
                    <small>{st.studentNo}</small>
                    <button onClick={() => liveActions.approveStudentRush(st.id)} className="dl-main">
                      同意回答
                    </button>
                  </div>
                ))}
              </section>
            )}
            <section className="dl-draw">
              <div className="dl-curtain">
                <div>
                  <span>
                    {now?.mode === 'rush' && !rolling
                      ? '抢答发言中'
                      : currentStageName
                        ? '本轮互动'
                        : '课堂点名'}
                  </span>
                  <h2 aria-live="polite">{currentStageName || '谁来回答？'}</h2>
                  <button disabled={rolling} onClick={handleRandomCall} className="dl-main">
                    <Shuffle size={16} />
                    {currentStageName ? '换一位' : '随机抽人'}
                  </button>
                </div>
                <div className="dl-drawcard">
                  <AfterBellBunnySprite pose={now ? 'greet' : 'curious'} size={110} />
                </div>
              </div>
              {now && !rolling && (
                <div className="dl-eval">
                  <div className="dl-points">
                    {[1, 2, 3].map((pts) => (
                      <button
                        key={pts}
                        aria-pressed={now.bonusPoints === pts}
                        onClick={() => liveActions.evaluateRollCall(now.id, { bonusPoints: pts })}
                      >
                        <Award size={17} />+{pts} 分
                      </button>
                    ))}
                  </div>
                  <div className="dl-evals">
                    {EVAL_TAGS.map((tag) => (
                      <button
                        key={tag}
                        aria-pressed={now.tag === tag}
                        onClick={() => liveActions.evaluateRollCall(now.id, { tag })}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
            <section>
              <div className="dl-row dl-heading">
                <h3>指定互动</h3>
                <label className="dl-search">
                  <Search size={16} />
                  <input
                    type="search"
                    aria-label="搜索点名名单"
                    placeholder="姓名/学号"
                    value={pickSearch}
                    onChange={(e) => setPickSearch(e.target.value)}
                  />
                </label>
                <button
                  className="dl-link"
                  aria-expanded={rosterExpanded}
                  onClick={() => setRosterExpanded(!rosterExpanded)}
                >
                  {rosterExpanded ? '收起' : '全部'} <ChevronRight size={14} />
                </button>
              </div>
              <div
                className={
                  'dl-portraits no-scrollbar' + (rosterExpanded || pickSearch.trim() ? ' is-expanded' : '')
                }
              >
                {(rosterExpanded || pickSearch.trim() ? filteredPickStudents : students.slice(0, 10)).map(
                  (st) => (
                    <button
                      key={st.id}
                      onClick={() => call(st.id)}
                      aria-label={st.name}
                      aria-pressed={now?.studentId === st.id}
                    >
                      <i>{st.name.slice(-1)}</i>
                      {st.name}
                    </button>
                  )
                )}
                {filteredPickStudents.length === 0 && <p className="dl-empty">没有找到这位同学</p>}
              </div>
            </section>
            <LiveRosterHistory session={liveSession} />
          </>
        )}

        {tool === 'quick_ask' &&
          (!activePoll || composingNew ? (
            <section className="dl-qa">
              <div className="dl-row dl-heading">
                <h2>随堂快问</h2>
                {activePoll ? (
                  <button className="dl-link" onClick={() => setComposingNew(false)}>
                    取消
                  </button>
                ) : (
                  <span className="dl-tag">
                    <Users size={16} />
                    {students.length} 人
                  </span>
                )}
              </div>
              <div className="dl-paper">
                <div className="dl-row">
                  <b>
                    <PenLine size={16} />
                    开放题
                  </b>
                  <small>{questionDraft.trim().length} 字</small>
                </div>
                <textarea
                  rows={4}
                  value={questionDraft}
                  onChange={(e) => setQuestionDraft(e.target.value)}
                  aria-label="快问题目"
                  placeholder="输入你的问题…"
                />
              </div>
              <button disabled={!questionDraft.trim()} className="dl-main" onClick={handlePushFreeQuestion}>
                <Send size={17} />
                发给全班
              </button>
              <h3 className="dl-heading">常用提问</h3>
              <div className="dl-prompts">
                {QUICK_QUESTION_TEMPLATES.map((tpl, i) => (
                  <button
                    key={tpl.label}
                    onClick={() => setQuestionDraft(tpl.question)}
                    aria-pressed={tpl.question === questionDraft}
                  >
                    <span>{String(i + 1).padStart(2, '0')}</span>
                    <div>
                      <b>{tpl.label}</b>
                      <p>{tpl.question}</p>
                    </div>
                    {tpl.question === questionDraft ? <Check size={17} /> : <ArrowUpRight size={17} />}
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <section className="dl-qa">
              <div className="dl-row">
                <span className="dl-dot" data-off={!activePoll.active}>
                  {activePoll.active ? '收集中' : '已收卷'}
                </span>
                <div className="dl-group">
                  {activePoll.active && (
                    <button onClick={() => liveActions.closePoll()} className="dl-silent">
                      收卷
                    </button>
                  )}
                  <button onClick={() => setComposingNew(true)} className="dl-main">
                    <Plus size={16} />
                    新问题
                  </button>
                </div>
              </div>
              <h2>{activePoll.question}</h2>
              <div className="dl-answerbar">
                <div className="dl-meter">
                  <i style={{ width: Math.min(100, (quickResponses.length / totalCount) * 100) + '%' }} />
                </div>
                <div className="dl-row">
                  <strong>
                    已收 {quickResponses.length} / {students.length} 份
                  </strong>
                  <label className="dl-search">
                    <Search size={15} />
                    <input
                      value={answerSearch}
                      aria-label="搜索学生作答"
                      onChange={(e) => setAnswerSearch(e.target.value)}
                      placeholder="姓名或关键词"
                    />
                    {answerSearch && (
                      <button aria-label="清空搜索" onClick={() => setAnswerSearch('')}>
                        <X size={15} />
                      </button>
                    )}
                  </label>
                </div>
              </div>
              {!filteredQuickResponses.length && (
                <div className="dl-empty">{answerSearch ? '暂无匹配回答' : '等待同学提交作答…'}</div>
              )}
              {filteredQuickResponses.map((resp) => (
                <article className="dl-response" key={resp.studentId}>
                  <div className="dl-row">
                    <i>{resp.studentName.slice(-1)}</i>
                    <b>{resp.studentName}</b>
                    <time>{resp.time}{'simulated' in resp && resp.simulated ? ' · 演示' : ''}</time>
                    {liveActions.awardQuickAnswerBonus && (
                      <button
                        className="dl-like"
                        onClick={() => liveActions.awardQuickAnswerBonus?.(resp.studentId, 1)}
                        aria-label={
                          resp.bonusAwarded
                            ? '取消给' + resp.studentName + '加分'
                            : '给' + resp.studentName + '加一分'
                        }
                        aria-pressed={!!resp.bonusAwarded}
                      >
                        <ThumbsUp size={15} />
                        {resp.bonusAwarded ? '已 +' + resp.bonusAwarded : '+1'}
                      </button>
                    )}
                  </div>
                  <p>{resp.text}</p>
                </article>
              ))}
            </section>
          ))}

        {tool === 'recap' && (
          <>
            <RoomSummary
              title={liveSession.lessonTitle}
              items={[
                ['出勤', presentCount + '/' + students.length],
                ['互动', liveSession.rollHistory.length + ' 次'],
                ['同频', paceStats.pct === null ? '暂无反馈' : paceStats.pct + '%'],
              ]}
            />
            <RoomSections secondary tabs={summaryTabs} selected={recapTab} choose={setRecapTab} />
            {recapTab === 'ai' && (
              <section>
                {report ? (
                  <>
                    <div className="dl-row dl-heading">
                      <h3>
                        <NotebookText size={18} />
                        小铃复盘
                      </h3>
                      <button className="dl-link" onClick={() => liveActions.generateAIRecap()}>
                        <RefreshCw size={15} />
                        重新生成
                      </button>
                    </div>
                    <div className="dl-digest">
                      {[
                        ['课堂亮点', report.highlights],
                        ['薄弱点', report.painPoints],
                        ['下节建议', report.nextAdvice],
                      ].map(([label, body], i) => (
                        <div key={label}>
                          <i>
                            {i === 0 ? (
                              <ThumbsUp size={17} />
                            ) : i === 1 ? (
                              <CircleHelp size={17} />
                            ) : (
                              <Flag size={17} />
                            )}
                          </i>
                          <b>{label}</b>
                          <p>{body}</p>
                        </div>
                      ))}
                    </div>
                    <button className="dl-main" onClick={handleSaveRecap}>
                      <Bookmark size={17} />
                      {savedToast ? '已保存至档案' : '保存复盘卡片'}
                    </button>
                  </>
                ) : (
                  <div className="dl-brief">
                    <div className="dl-illustrated">
                      <h3>课堂回顾</h3>
                      <p>快答 {quickResponses.length} 份</p>
                      <p>未解决疑问 {unresolvedDoubts} 个</p>
                    </div>
                    <button className="dl-main" onClick={() => liveActions.generateAIRecap()}>
                      <NotebookText size={17} />
                      生成 AI 复盘
                    </button>
                  </div>
                )}
                <button className="dl-archive" onClick={onOpenRecapArchive}>
                  <History size={17} />
                  往期复盘<span>{lessonRecaps.length} 讲</span>
                  <ChevronRight size={16} />
                </button>
              </section>
            )}
            {recapTab === 'doubts' && <RoomWall session={liveSession} actions={liveActions} />}
            {recapTab === 'materials' && (
              <section>
                <div className="dl-row dl-heading">
                  <h3>本节课件</h3>
                  {onOpenUploadLessonMaterial && (
                    <button className="dl-link" onClick={() => proceedUpload(false)}>
                      <Plus size={17} />
                      上传本节资料
                    </button>
                  )}
                </div>
                {buildFileRows(false)}
              </section>
            )}
          </>
        )}
      </main>
      {sheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          ref={dialog}
          aria-label={endConfirmOpen ? '下课确认' : '本节课件'}
          onKeyDown={(e) => {
            if (e.key === 'Escape') dismiss();
          }}
          className="dl-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) dismiss();
          }}
        >
          <section className="dl-sheet">
            <div className="dl-row">
              <h2>{endConfirmOpen ? '结束本堂授课？' : '本节课件'}</h2>
              <button onClick={dismiss} aria-label="关闭">
                <X size={19} />
              </button>
            </div>
            {endConfirmOpen ? (
              <>
                <div className="dl-illustrated">
                  <h3>{cls.name}</h3>
                  <p>
                    实到 {presentCount} / {students.length} 人
                  </p>
                  <p>
                    互动 {liveSession.rollHistory.length} 次 · 快答 {quickResponses.length} 份
                  </p>
                </div>
                <p>下课后，考勤、加分和快答将自动归档。</p>
                <button className="dl-main" onClick={() => finish(true)}>
                  下课并布置课后巩固
                </button>
                <button className="dl-silent" onClick={() => finish(false)}>
                  仅保存复盘并下课
                </button>
              </>
            ) : (
              <>
                <div className="dl-sheetfiles no-scrollbar">{buildFileRows(true)}</div>
                {onOpenUploadLessonMaterial && (
                  <button className="dl-main" onClick={() => proceedUpload(true)}>
                    <Plus size={17} />
                    上传资料
                  </button>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
