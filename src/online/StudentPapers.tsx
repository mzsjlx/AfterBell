import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Clock3 } from 'lucide-react';
import type { Controls, User } from './auth';
import type { StudentPaper, StudentTask, StudentTasks } from './paper-api';
import { useAcademic, type Navigate, type Route } from './study';
import { Pending } from './StudyTools';
import { usePaper, type PaperSession } from './student-paper';
import { StudentPaperEditor, type PaperCursor } from './StudentPaperEditor';
import { useMobileViewport } from './mobile-navigation';
import { MobileStudentTasks, MobileTaskInfo, TaskShell } from './MobileStudentTasks';
import './student-papers.css';
import { DesktopStudentTasks, DesktopTaskInfo } from './DesktopStudentTasks';

type Props = { auth: Controls; user: User; route: Route; go: Navigate; back: () => void; onAppearance: () => void;
  setPaperRail: (small: boolean) => void };
const stages = { pending: '待提交', submitted: '待批改', graded: '已批改' };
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
  const { groupId, lessonId } = route;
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
  return <DesktopStudentTasks {...{ data, route, go, back, onAppearance, reload, progress }} />;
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

function Paper({ auth, user, initial, go, back, onAppearance, route, setPaperRail }: Props & { initial: StudentPaper }) {
  const session = usePaper(auth, initial);
  const { book, leave, revoked, uncertain, run } = session;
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
  const compact = !paper.returned && !mobile && !revoked && !uncertain && !receipt && !paper.expired && !!paper.startedAt;
  useLayoutEffect(() => {
    if (!compact) return;
    setPaperRail(true);
    return () => setPaperRail(false);
  }, [compact, setPaperRail]);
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
  const history = () => go({ page: 'reviews', recipientId: paper.recipientId, fromReceipt: !!receipt });
  const clock = !!paper.startedAt && (!!paper.minutes || paper.returned) && !paper.expired &&
    !receipt && <Countdown book={book} />;
  if (mobile) {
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
  const editing = paper.questions.length > 0 && !uncertain &&
    (receipt || paper.expired ? view : paper.startedAt || session.checking);
  if (editing) return <div className="psp-editor" data-paper-leave={leave}>
    <StudentPaperEditor key={receipt ? view : 'solve'} session={session}
      auth={auth} extension={!!receipt && view === 'notes'} {...cursor}
      back={receipt || paper.expired ? () => choose(undefined) : back}
      ask={q => go({ page: 'agent', groupId: paper.groupId,
        q: '请引导我思考这道题，不要直接给出答案。' + q.prompt.slice(0, 350) })}
      history={paper.returned || receipt ? history : undefined} onAppearance={onAppearance} clock={clock} />
  </div>;
  return <DesktopTaskInfo {...{ session, auth, back, go, onAppearance, history, clock }} student={user.name}
    onAnswers={() => choose('answers')} onNotes={() => choose('notes')}>
    {!receipt && !uncertain && !paper.returned && paper.expired && <LateRequest session={session} />}
  </DesktopTaskInfo>;
}

function Detail(props: Props) {
  const mobile = useMobileViewport();
  const result = useAcademic<StudentPaper>(props.auth, '/papers/view', { recipientId: props.route.recipientId });
  if (result.data) return <Paper initial={result.data} {...props} />;
  return mobile ? <TaskShell back={props.back}><Pending {...result} /></TaskShell> : <Pending {...result} />;
}

export function StudentPapers(props: Props) {
  const mobile = useMobileViewport();
  return <div className={mobile ? 'edu-body sp-body' : 'edu-body sp-body pc-student-papers'}>
    {props.route.page === 'answer' ? <Detail key={props.route.recipientId} {...props} /> : <Tasks {...props} />}
  </div>;
}
