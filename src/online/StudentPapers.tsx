import { paperTypes, typeSuffix } from './teacher-paper';
import { useEffect, useRef, useState } from 'react';
import {
  BookOpen, CheckCheck, ChevronRight, ClipboardList, Clock3, NotebookPen, RefreshCw,
} from 'lucide-react';
import type { Controls, User } from './auth';
import type { StudentPaper, StudentTask, StudentTasks } from './paper-api';
import { stamp } from './MaterialTools';
import { useAcademic, type Navigate, type Route } from './study';
import { PAGE_SIZE, Pager, Pending, SearchField } from './StudyTools';
import { sources, usePaper, type PaperSession } from './student-paper';
import { Conflicts, StudentPaperEditor, type PaperCursor } from './StudentPaperEditor';
import { useMobileViewport } from './mobile-navigation';
import { MobileStudentTasks, MobileTaskInfo, TaskShell } from './MobileStudentTasks';
import './student-papers.css';

type Props = { auth: Controls; user: User; route: Route; go: Navigate; back: () => void; onAppearance: () => void };
const stages = { pending: '待提交', submitted: '待批改', graded: '已批改' };
const stage = (item: StudentTask) => item.status === 'open' ? 'pending' : item.status;
const duration = (item: StudentTask) => item.minutes ? '限时 ' + item.minutes + ' 分钟' : '不限时';
const formatTime = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', dateStyle: 'medium', timeStyle: 'medium', hourCycle: 'h23',
});

function progress(item: StudentTask) {
  if (item.returned) return item.expired ? '订正已截止' : '待订正';
  if (item.status !== 'open') return stages[item.status];
  if (item.exception === 'requested') return '补交审核中';
  if (item.exception === 'rejected') return '补交未获批';
  if (item.expired) return '已截止';
  if (item.exception === 'approved') return '可补交';
  return item.startedAt ? '继续作答' : '待提交';
}

function Tasks({ auth, route, go, back, onAppearance }: Props) {
  const mobile = useMobileViewport();
  const { groupId, lessonId, kind, paperStage, paperType, q, offset = 0, limit = PAGE_SIZE } = route;
  const result = useAcademic<StudentTasks>(auth, '/papers/tasks', { groupId, lessonId });
  const { data, reload } = result;
  useEffect(() => {
    function resume() { if (!document.hidden) reload(); }
    document.addEventListener('visibilitychange', resume);
    return () => document.removeEventListener('visibilitychange', resume);
  }, [reload]);
  if (mobile) return <MobileStudentTasks {...result} route={route} go={go} back={back}
    onAppearance={onAppearance} progress={progress} />;
  if (!data) return <Pending {...result} />;
  const filter = (fields: Partial<Route>) => go({ ...route, offset: 0, ...fields }, true);
  const matches = data.items.filter(item => (!kind || item.source === kind) &&
    (!paperType || (item.paperType ?? 'homework') === paperType) &&
    (!q || [item.title, item.course, item.name, item.sourceTitle].some(s => s?.toLocaleLowerCase().includes(q.toLocaleLowerCase()))));
  const visible = matches.filter(item => !paperStage || stage(item) === paperStage)
    .sort((a, b) => Date.parse(a.deadline) - Date.parse(b.deadline));
  return <>
    {(groupId || lessonId) && <strong>{lessonId ? '本节练习' : '课程练习'}
      {data.items.length > 0 && ' · ' + data.items[0].course + ' · ' + data.items[0].name}</strong>}
    <div className="sp-tabs" role="group" aria-label="作业状态">
      <button type="button" aria-pressed={!paperStage} onClick={() => filter({ paperStage: undefined, paperAll: true })}>
        全部 <span>{matches.length}</span>
      </button>
      {(Object.keys(stages) as (keyof typeof stages)[]).map(value =>
        <button key={value} type="button" aria-pressed={paperStage === value} onClick={() => filter({ paperStage: value, paperAll: undefined })}>
          {stages[value]} <span>{matches.filter(item => stage(item) === value).length}</span>
        </button>)}
    </div>
    <div className="edu-controls">
      <SearchField route={route} go={go} label="搜索作业或课程" />
      <select aria-label="任务来源" value={kind || ''} onChange={e => filter({ kind: e.target.value || undefined, allSources: !e.target.value })}>
        <option value="">全部来源</option>
        {Object.entries(sources).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
      {paperType && <button type="button" className="sp-button" onClick={() => filter({ paperType: undefined })}>
        {paperTypes[paperType]} · 清除类型
      </button>}
      <button type="button" className="sp-button" aria-label="刷新作业" onClick={reload}><RefreshCw size={17} /></button>
    </div>
    {visible.length > offset ? <div className="edu-list sp-list">
      {visible.slice(offset, offset + limit).map(item =>
        <button key={item.recipientId} type="button" aria-label={'打开作业 ' + item.title}
          onClick={() => go({ page: 'answer', recipientId: item.recipientId })}>
          <span>
            <small>{item.course} · {item.name} · {sources[item.source]}{typeSuffix(item.paperType)}</small>
            <strong>{item.title}</strong>
            <small>{item.count} 题 · {duration(item)} · {stamp(item.deadline)} 截止</small>
          </span>
          <b>{progress(item)}</b><ChevronRight size={17} />
        </button>)}
    </div> : <div className="edu-empty">
      <ClipboardList size={28} />
      {lessonId && !data.items.length ? '本节暂无可查看的练习' : !data.items.length ? '暂无作业' : '暂无匹配的作业'}
      {!!(q || kind || paperStage || offset) && <button type="button"
        onClick={() => filter({ q: undefined, kind: undefined, paperStage: undefined, paperType: undefined, allSources: true, paperAll: true })}>清除筛选</button>}
    </div>}
    <Pager total={visible.length} route={route} go={go} />
  </>;
}

function Countdown({ book }: Pick<PaperSession, 'book'>) {
  const { deadline, serverTime } = book.paper;
  const [tick, setTick] = useState(performance.now());
  useEffect(() => {
    const timer = window.setInterval(() => setTick(performance.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  // Use elapsed monotonic time since the last server snapshot. Only a server
  // reply can change the actual deadline, accept a submission or close a task.
  const ms = Date.parse(deadline) - Date.parse(serverTime) - Math.max(0, tick - book.received);
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const clock = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => n.toString().padStart(2, '0')).join(':');
  return <b className="sp-clock" role="timer"><Clock3 size={16} />
    {seconds ? '剩余 ' + clock : '时间已到，等待服务器确认'}
  </b>;
}

function LateRequest({ session }: { session: PaperSession }) {
  const { book: { paper }, offline, busy, reason, setReason, run } = session;
  return <section className="sp-card">
    <strong className="sp-alert" role="alert">作答时间已到</strong>
    {paper.exception === 'requested' ? <p>补交审核中，获批后可在新时限内交卷。</p> :
      paper.exception === 'rejected' ? <p>补交申请未获批准。</p> :
      paper.exception === 'approved' ? <p>补交时间已结束。</p> : <>
        <p>如因断网等情况未能及时交卷，请说明原因并向老师申请补交。</p>
        <textarea value={reason} maxLength={300} rows={3} aria-label="补交原因" placeholder="填写补交原因"
          readOnly={!!busy} autoComplete="off" onChange={e => setReason(e.target.value)} />
        <button type="button" className="primary" disabled={!reason.trim() || !!busy || offline}
          onClick={() => run('request')}>申请补交</button>
      </>}
  </section>;
}

function Paper({ auth, initial, go, back, onAppearance, route }: Props & { initial: StudentPaper }) {
  const session = usePaper(auth, initial);
  const { book, busy, leave, offline, error, revoked, uncertain, run } = session;
  const { paper } = book;
  const { receipt } = paper;
  const [view, choose] = useState<'answers' | 'notes' | undefined>(() =>
    initial.receipt && route.openAnswers ? 'answers' :
    initial.receipt && route.openNotes && initial.extension && initial.questions.some(q => q.extension) ? 'notes' : undefined);
  const mobile = useMobileViewport();
  const [solving, solve] = useState(!!initial.startedAt && !initial.receipt && !initial.expired);
  // The same paper stays open when crossing the mobile breakpoint. Keep its
  // original answer and extension positions independent, including subquestions.
  const [answerAt, answerTo] = useState<PaperCursor>();
  const [noteAt, noteTo] = useState<PaperCursor>();
  const cursor = view === 'notes' ? { position: noteAt, select: noteTo } : { position: answerAt, select: answerTo };
  const previous = useRef(initial);
  useEffect(() => {
    if (previous.current.receipt?.id !== receipt?.id || previous.current.attempt !== paper.attempt ||
      (!previous.current.expired && paper.expired)) {
      solve(false);
      choose(undefined);
      answerTo(undefined);
      noteTo(undefined);
    }
    previous.current = paper;
  }, [paper, receipt]);
  useEffect(() => {
    if (!mobile && paper.startedAt && !receipt && !paper.expired) solve(true);
  }, [mobile, paper.startedAt, paper.expired, receipt]);
  if (mobile) {
    const history = () => go({ page: 'reviews', recipientId: paper.recipientId, fromReceipt: !!receipt });
    const clock = !!paper.startedAt && (!!paper.minutes || paper.returned) && !paper.expired &&
      !receipt && <Countdown book={book} />;
    const editing = paper.questions.length > 0 && !uncertain && (receipt ? view : solving || session.checking);
    return <div data-paper-leave={leave}>
      {revoked ? <TaskShell back={back}>
        <div className="edu-empty" role="alert">作业已不可访问，请返回列表重新核对。</div>
      </TaskShell> : editing ? <StudentPaperEditor key={receipt ? view : 'solve'} session={session}
        auth={auth} extension={!!receipt && view === 'notes'} {...cursor}
        back={() => { solve(false); choose(undefined); }}
        ask={q => go({ page: 'agent', groupId: paper.groupId,
          q: '请引导我思考这道题，不要直接给出答案。' + q.prompt.slice(0, 350) })}
        history={paper.returned || receipt ? history : undefined} onAppearance={onAppearance} clock={clock} /> :
        <MobileTaskInfo session={session} auth={auth} back={back} onAppearance={onAppearance}
          clock={clock} history={history} onNotes={() => choose('notes')}
          onAnswer={index => {
            if (index != null) answerTo({ index });
            if (receipt) return choose('answers');
            solve(true);
            if (!paper.startedAt && !paper.expired) void run('start');
          }}>
          {!receipt && !uncertain && !paper.returned && paper.expired && <LateRequest session={session} />}
        </MobileTaskInfo>}
    </div>;
  }
  if (revoked) return <div className="edu-empty" role="alert">作业已不可访问，请返回列表重新核对。</div>;
  return <div className="sp-stack" data-paper-leave={leave}>
    <section className="sp-card sp-header">
      <small>{paper.course} · {paper.name} · {sources[paper.source]}{typeSuffix(paper.paperType)}</small>
      <strong>{paper.title}</strong>
      <span>{paper.count} 题 · {duration(paper)}{paper.extension && ' · 含选做拓展'}</span>
      {!receipt && <>
        <small>{paper.returned ? '订正截止' : paper.exception === 'approved' ? '补交截止' : '作答截止'} {formatTime.format(new Date(paper.deadline))}（北京时间）</small>
        <div className="sp-row">
          {!!paper.startedAt && (!!paper.minutes || paper.returned) && !paper.expired && <Countdown book={book} />}
          <button type="button" className="sp-button" disabled={offline || !!busy} onClick={() => run('view')}>
            <RefreshCw size={16} />{uncertain ? '查询回执' : '刷新状态'}
          </button>
        </div>
      </>}
    </section>
    {offline && <p className="sp-alert" role="status">当前离线。未同步内容只保留在本页，恢复连接后请核对保存状态。</p>}
    {uncertain && <p className="sp-alert" role="alert">尚未收到交卷回执，请先查询回执，确认是否提交成功。</p>}
    {error && <p className="sp-alert" role="alert">{error}</p>}
    <Conflicts session={session} auth={auth} />
    {(paper.returned || receipt) && <section className="sp-card">
      {paper.returned && <strong role={paper.expired ? 'alert' : 'status'} className={paper.expired ? 'sp-alert' : undefined}>
        {paper.expired ? '订正已截止，本次不能再交卷。' : '老师已退回，请订正后重交'}
      </strong>}
      <button type="button" className="edu-wide" onClick={() => go({ page: 'reviews', recipientId: paper.recipientId })}>
        <BookOpen size={18} />批阅与历史<span /><ChevronRight size={17} />
      </button>
    </section>}
    {!receipt && !uncertain && !paper.returned && (paper.expired ? <LateRequest session={session} /> : !paper.startedAt &&
      <section className="sp-card">
        <strong>作答说明</strong>
        <p>{paper.minutes ? '点击开始后立即计时，离开不会暂停。请在限时和截止时间内交卷。' :
          '本次练习不限时，请在截止前交卷。'}</p>
        <p>草稿同步后可以换设备继续。交卷成功以服务器回执为准。</p>
        <button type="button" className="primary" disabled={!!busy || offline} onClick={() => run('start')}>
          开始作答
        </button>
      </section>)}
    {receipt && <section className="sp-card sp-receipt">
      <strong><CheckCheck size={22} />{paper.status === 'graded' ? '已批改' : '已交卷，等待批阅'}</strong>
      <small>第 {receipt.attempt} 次 · {receipt.late ? '补交' : '提交'}于 {formatTime.format(new Date(receipt.submittedAt))}（北京时间）</small>
      <div>回执编号 <span>{receipt.id}</span></div>
      <div className="sp-tools">
        <button type="button" className="sp-button" disabled={offline || !!busy} onClick={() => run('view')}>
          <RefreshCw size={16} />刷新状态
        </button>
        <button type="button" className="sp-button" aria-pressed={view === 'answers'} onClick={() => choose('answers')}>
          <BookOpen size={17} />查看答卷
        </button>
        {paper.extension && paper.questions.some(q => q.extension) &&
          <button type="button" className="sp-button" aria-pressed={view === 'notes'} onClick={() => choose('notes')}>
            <NotebookPen size={17} />去做拓展
          </button>}
      </div>
    </section>}
    {paper.questions.length > 0 && (!receipt || view) &&
      <StudentPaperEditor key={receipt ? view : 'solve'} session={session} auth={auth} extension={!!receipt && view === 'notes'} {...cursor} />}
  </div>;
}

function Detail(props: Props) {
  const mobile = useMobileViewport();
  const result = useAcademic<StudentPaper>(props.auth, '/papers/view', { recipientId: props.route.recipientId });
  if (result.data) return <Paper initial={result.data} {...props} />;
  return mobile ? <TaskShell back={props.back}><Pending {...result} /></TaskShell> : <Pending {...result} />;
}

export function StudentPapers(props: Props) {
  return <div className="edu-body sp-body">
    {props.route.page === 'answer' ? <Detail key={props.route.recipientId} {...props} /> : <Tasks {...props} />}
  </div>;
}
