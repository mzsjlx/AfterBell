import { useState, type ReactNode } from 'react';
import {
  ArrowRight, BookOpen, Check, CheckCheck, ChevronRight, ClipboardList, Clock3, Ellipsis, Layers, NotebookPen,
  PenLine, RefreshCw, SlidersHorizontal, Timer,
} from 'lucide-react';
import type { Controls } from './auth';
import type { Navigate, Route } from './study';
import type { StudentPaper, StudentTask, StudentTasks } from './paper-api';
import { field, partsOf, readDraft, type PaperSession } from './student-paper';
import { localDeadline, paperTypes } from './teacher-paper';
import { PAGE_SIZE, Pager, Pending } from './StudyTools';
import { AppearanceLink, PaperSheet, PaperTop } from './MobilePaperUI';
import { Conflicts, SaveStatus } from './StudentPaperEditor';
import './mobile-student-tasks.css';

type Frame = { back: () => void; onAppearance: () => void };
type ListProps = Frame & {
  route: Route; go: Navigate; data?: StudentTasks; reload: () => void; error?: string;
  progress: (item: StudentTask) => string;
};
const sources = { lesson: '课后巩固', materials: '资料练习', manual: '手动命题' };
const stages = { pending: '待完成', submitted: '待批改', graded: '已批改' };
const sourceKeys = Object.keys(sources) as StudentTask['source'][];
const typeKeys = Object.keys(paperTypes) as (keyof typeof paperTypes)[];
const stageKeys = Object.keys(stages) as (keyof typeof stages)[];
const statusOf = (item: StudentTask) => item.status === 'open' ? 'pending' : item.status;
const date = (value: string) => localDeadline(value).replace('T', ' ');
const type = (item: StudentTask) => paperTypes[item.paperType ?? 'homework'];
const due = (item: StudentTask) => date(item.deadline) + ' 截止';
const meta = (item: StudentTask) => [sources[item.source], type(item), item.count + ' 题'].join(' · ');

function Priority({ item, open, group }: { item: StudentTask; open: () => void; group: string }) {
  const [, month, day] = localDeadline(item.deadline).slice(0, 10).split('-');
  return <button type="button" className="mt-priority" aria-label={'打开作业 ' + item.title} onClick={open}>
    <small><Clock3 size={15}/>{due(item)}</small>
    <strong>{item.title}</strong>
    <span>{group}{meta(item)}</span>
    <b>{item.returned ? '去订正' : item.startedAt ? '继续作答' : item.exception === 'approved' ? '去补交' : '去完成'}<ArrowRight size={15}/></b>
    <time aria-hidden="true">{Number(month)} 月<i>{day}</i></time>
  </button>;
}

function TaskRow({ item, open, number, group, progress }: {
  item: StudentTask; open: () => void; number?: number; group: string; progress: ListProps['progress'];
}) {
  const pending = item.status === 'open';
  const Icon = item.source === 'materials' ? Layers : PenLine;
  const label = progress(item);
  const deadline = pending && !item.expired && (item.returned || item.startedAt || item.exception === 'approved') ?
    label + ' · ' + due(item) : pending && !item.expired ? due(item) : label;
  return <button type="button" className={number ? 'mt-chapter' : 'mt-work'} data-status={item.status}
    aria-label={'打开作业 ' + item.title} onClick={open}>
    <i>{number ? pending ? String(number).padStart(2, '0') : <Check size={17}/> : <Icon size={22}/>}</i>
    <span>
      <small>{number ? item.sourceTitle || sources[item.source] : group + meta(item)}</small>
      <strong>{item.title}</strong>
      {number && <small>{type(item)} · {item.count} 题</small>}
      <b>{deadline}{item.status === 'graded' && item.publishedScore != null && ' · ' + item.publishedScore + ' 分'}</b>
    </span>
    <ChevronRight size={16}/>
  </button>;
}

function TaskFilters({ route, go, reload, onAppearance, close, course }: ListProps & {
  close: () => void; course: boolean;
}) {
  const all = { ...route, offset: 0, kind: undefined, allSources: undefined, paperStage: undefined, paperAll: undefined, paperType: undefined, q: undefined };
  return <PaperSheet title="筛选作业" dismiss={close} kind="mt-filters">
    <form onSubmit={e => {
      e.preventDefault();
      const values = new FormData(e.currentTarget);
      const stage = values.get('stage');
      go({ ...all, q: String(values.get('query')).trim() || undefined, kind: String(values.get('kind')) || undefined,
        allSources: course && !values.get('kind'),
        paperType: typeKeys.find(key => key === values.get('type')),
        paperStage: stageKeys.find(key => key === stage), paperAll: stage === 'all' }, true);
      close();
    }}>
      <input type="search" name="query" aria-label="搜索作业或课程" placeholder="搜索作业或课程"
        defaultValue={route.q} maxLength={60}/>
      <label>任务来源<select name="kind" aria-label="任务来源" defaultValue={route.kind || ''}>
        <option value="">全部来源</option>
        {sourceKeys.map(key => <option key={key} value={key}>{sources[key]}</option>)}
      </select></label>
      <label>任务类型<select name="type" aria-label="任务类型" defaultValue={route.paperType || ''}>
        <option value="">全部类型</option>
        {typeKeys.map(key => <option key={key} value={key}>{paperTypes[key]}</option>)}
      </select></label>
      <label>作业状态<select name="stage" aria-label="作业状态"
        defaultValue={route.paperStage || (course || route.paperAll ? 'all' : '')}>
        {!course && <option value="">自动</option>}
        <option value="all">全部</option>
        {stageKeys.map(key => <option key={key} value={key}>{stages[key]}</option>)}
      </select></label>
      <div className="mp-tools">
        <button type="button" onClick={() => { go(all, true); close(); }}>清除筛选</button>
        <button type="button" onClick={() => { reload(); close(); }}><RefreshCw size={15}/>刷新作业</button>
        <AppearanceLink onAppearance={() => { close(); onAppearance(); }}/>
      </div>
      <button type="submit" className="mp-primary">确定</button>
    </form>
  </PaperSheet>;
}

// Original screens 017–019. Keep source and status independent, including assignments
// made by hand and older schools with only one source.
export function MobileStudentTasks(props: ListProps) {
  const { route, data, go, back, progress } = props;
  const { groupId, lessonId, q, paperAll, paperType, kind, paperStage, offset = 0, limit = PAGE_SIZE } = route;
  const [filtering, filter] = useState(false);
  const course = !!(groupId || lessonId);
  const title = lessonId ? '本节练习' : course ? '课程练习' : '我的作业';
  if (!data) return <TaskShell back={back} title={title}><Pending {...props}/></TaskShell>;
  const { items } = data;
  const update = (fields: Partial<Route>) => go({ ...route, offset: 0, ...fields }, true);
  const matches = items.filter(item =>
    (!paperType || (item.paperType ?? 'homework') === paperType) &&
    (!q || [item.course, item.name, item.title, item.sourceTitle]
      .some(text => text?.toLocaleLowerCase().includes(q.toLocaleLowerCase()))));
  const byStage = matches.filter(item => !paperStage || statusOf(item) === paperStage);
  const bySource = matches.filter(item => !kind || item.source === kind);
  const available = sourceKeys.filter(key => key !== 'manual' || key === kind || items.some(i => i.source === key));
  const source = kind || available.find(key => byStage.some(i => i.source === key)) || 'lesson';
  const stage = paperStage || (!paperAll && stageKeys.find(key => bySource.some(i => statusOf(i) === key)));
  const visible = course ? byStage.filter(i => route.allSources || i.source === source)
    : bySource.filter(i => !stage || statusOf(i) === stage).sort((a, b) =>
      Number(a.expired) - Number(b.expired) || Date.parse(a.deadline) - Date.parse(b.deadline));
  const multi = new Set(items.map(item => item.groupId)).size > 1;
  const active = !!(q || paperType || (course ? paperStage || route.allSources : kind || paperAll));
  const clear = () => update({ kind: undefined, allSources: undefined, paperStage: undefined, q: undefined, paperAll: undefined, paperType: undefined });
  return <div className="mp-page mt-page">
    <PaperTop title={title} subtitle={course ? items[0]?.course : undefined} back={back}
      right={<button type="button" className="mt-filter" aria-label="筛选" onClick={() => filter(true)}>
        <SlidersHorizontal size={16}/>{!course && '筛选'}
      </button>}/>
    <div className="mt-tabs" data-course={course} role="group" aria-label={course ? '任务来源' : '作业状态'}>
      {course ? available.map(key => {
        const list = byStage.filter(item => item.source === key);
        return <button key={key} type="button" aria-pressed={!route.allSources && key === source} onClick={() => update({ kind: key, allSources: undefined })}>
          {sources[key]}<span>{list.length}</span>{list.some(item => item.status === 'open' && !item.expired) && <i/>}
        </button>;
      }) : stageKeys.map(key =>
        <button key={key} type="button" aria-pressed={stage === key}
          onClick={() => update({ paperStage: key, paperAll: undefined })}>
          {stages[key]}<span>{bySource.filter(item => statusOf(item) === key).length}</span>
        </button>)}
    </div>
    {active && <div className="mp-tools">
      {paperType && <small>{paperTypes[paperType]}</small>}
      {q && <small>{q}</small>}
      {course && route.allSources && <small>全部来源</small>}
      {course && paperStage && <small>{stages[paperStage]}</small>}
      {!course && kind && <small>{sources[kind as keyof typeof sources]}</small>}
      {!course && paperAll && <small>全部状态</small>}
      <button type="button" onClick={clear}>清除筛选</button>
    </div>}
    {visible.length > offset ? <>
      {course && <>
        <div className="mt-heading"><strong>练习进度</strong>
          <small>已交 {visible.filter(item => item.status !== 'open').length} / {visible.length}</small>
        </div>
        <div className="mt-segments" aria-hidden="true" style={{ gap: visible.length > 30 ? 0 : 4 }}>
          {visible.map(i => <i key={i.recipientId} data-status={i.status}/>)}
        </div>
      </>}
      <div className="mt-list">
        {visible.slice(offset, offset + limit).map((item, index) => {
          const open = () => go({ page: item.status === 'graded' ? 'reviews' : 'answer', recipientId: item.recipientId });
          const group = multi ? item.course + ' · ' + item.name + ' · ' : '';
          return !course && stage === 'pending' && index + offset === 0 && !item.expired ?
            <Priority key={item.recipientId} item={item} open={open} group={group}/> :
            <TaskRow key={item.recipientId} item={item} open={open} group={group} progress={progress}
              number={course ? offset + index + 1 : undefined}/>;
        })}
      </div>
    </> : <div className="edu-empty">
      <ClipboardList size={28}/>
      {lessonId && !items.length ? '本节暂无可查看的练习' : !items.length ? '暂无作业' : '暂无匹配的作业'}
      {!active && !!(kind || paperStage || offset) && <button type="button" onClick={clear}>清除筛选</button>}
    </div>}
    <Pager total={visible.length} route={route} go={go}/>
    {filtering && <TaskFilters {...props} course={course} close={() => filter(false)}/>}
  </div>;
}

type TaskInfoProps = Frame & {
  session: PaperSession; auth: Controls; history: () => void; onNotes: () => void;
  onAnswer: (index?: number) => void; clock: ReactNode; children: ReactNode;
};

export function TaskShell({ back, title = '作业信息', right, children }: {
  back: () => void; title?: string; right?: ReactNode; children: ReactNode;
}) {
  return <div className="mp-page mt-page">
    <PaperTop title={title} back={back} right={right}/>
    {children}
  </div>;
}

const kindLabels = { choice: '选择题', blank: '填空题', text: '简答题', other: '题目' };
function AnswerMap({ session, onAnswer }: Pick<TaskInfoProps, 'session' | 'onAnswer'>) {
  const { book, busy, offline, uncertain } = session;
  const { paper } = book;
  const [start, confirm] = useState<number>();
  const list = Array.from({ length: paper.count }, (_, index) => {
    const q = paper.questions[index];
    const answered = !!q && partsOf(q, false).every(part => {
      const draft = readDraft(book, field(q, part, false));
      return draft.fileIds.length || draft.body.trim();
    });
    return { index, kind: q?.kind || paper.questionKinds?.[index] || 'other', answered };
  });
  const done = list.filter(i => i.answered).length;
  return <>
    <div className="mt-heading"><strong>答题卡</strong><small>{done} / {paper.count} 已答</small></div>
    <div className="mt-meter"><i style={{ width: (done / Math.max(paper.count, 1) * 100) + '%' }}/></div>
    {[...new Set(list.map(i => i.kind))].map(kind => {
      const members = list.filter(i => i.kind === kind);
      return <section className="mt-kind" key={kind}>
        <div><strong>{kindLabels[kind]}</strong><small>{members.length} 题</small></div>
        <div>{members.map(({ index, answered }) =>
          <button type="button" key={index} aria-label={'第 ' + (index + 1) + ' 题'} data-done={answered}
            disabled={uncertain || (!paper.startedAt && (paper.expired || offline || !!busy))}
            onClick={() => paper.startedAt ? onAnswer(index) : confirm(index)}>{index + 1}</button>)}</div>
      </section>;
    })}
    {start != null && <PaperSheet title={'从第 ' + (start + 1) + ' 题开始'} dismiss={() => confirm(undefined)}>
      <p>{paper.minutes ? '开始后立即计时，离开不会暂停。' : '本次练习不限时，请在截止前交卷。'}</p>
      <button type="button" className="mp-primary" disabled={!!busy || offline || paper.expired || uncertain}
        onClick={() => { confirm(undefined); onAnswer(start); }}>开始作答</button>
    </PaperSheet>}
  </>;
}

function Cover({ paper }: { paper: StudentPaper }) {
  return <section className="mt-cover">
    <div>
      <small>{sources[paper.source]}　·　{type(paper)}　·　{paper.count} 题</small>
      <strong>{paper.title}</strong>
      <span>{paper.course}</span>
    </div>
    <div>
      <span><Clock3 size={15}/>{due(paper)}</span>
      <span><Timer size={15}/>{paper.minutes ? '限时 ' + paper.minutes + ' 分钟' : '不限时'}</span>
    </div>
  </section>;
}

const receiptTime = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', dateStyle: 'medium', timeStyle: 'medium', hourCycle: 'h23',
});

export function MobileTaskInfo({ session, auth, back, clock, onAnswer, onNotes, history, onAppearance, children }: TaskInfoProps) {
  const [more, setMore] = useState(false);
  const { book: { paper }, busy, offline, uncertain, error, dirty, run } = session;
  const { receipt } = paper;
  const extension = !!receipt && paper.extension && paper.questions.some(q => q.extension);
  const canAnswer = !receipt && !uncertain && (!paper.expired || paper.questions.length > 0);
  const text = paper.questions.some(q => q.kind === 'text') || paper.questionKinds?.includes('text');
  const label = paper.expired ? '查看答卷' : paper.startedAt ? '继续作答' : '开始作答';
  const unopened = !paper.startedAt && !receipt && !paper.returned && !paper.expired &&
    !error && !dirty && !offline && !uncertain && !session.conflicts.length;
  const controls = <>
    <div className="mp-tools mt-actions">
      <button type="button" disabled={offline || !!busy} onClick={() => { setMore(false); void run('view'); }}>
        <RefreshCw size={16}/>{uncertain ? '查询回执' : '刷新状态'}
      </button>
      <AppearanceLink onAppearance={() => { setMore(false); onAppearance(); }}/>
    </div>
    <small className="mt-caption">{paper.course} · {paper.name}{paper.extension && ' · 含选做拓展'}</small>
  </>;
  return <TaskShell back={back} title={receipt ? '交卷回执' : '作业信息'} right={receipt ? <button type="button" className="mt-filter" onClick={back}>完成返回</button> : unopened &&
    <button type="button" className="mt-filter" aria-label="更多" aria-haspopup="dialog"
      onClick={() => setMore(true)}><Ellipsis size={21}/></button>}>
    <Cover paper={paper}/>
    {offline && <p role="status" className="sp-alert">当前离线。未同步内容只保留在本页，恢复连接后请核对保存状态。</p>}
    {uncertain && <p role="alert" className="sp-alert">尚未收到交卷回执，请先查询回执，确认是否提交成功。</p>}
    {error && <p role="alert" className="sp-alert">{error}</p>}
    <Conflicts session={session} auth={auth}/>
    {dirty && <SaveStatus session={session} extension={!!receipt}/>}
    {clock}
    {paper.returned && <strong role={paper.expired ? 'alert' : 'status'} className="mt-returned">
      {paper.expired ? '订正已截止，本次不能再交卷。' : '老师已退回，请订正后重交'}
    </strong>}
    {children}
    {receipt ? <section className="sp-receipt mt-receipt">
      <strong><CheckCheck size={22}/>{paper.status === 'graded' ? '已批改' : '已交卷，等待批阅'}</strong>
      <small>第 {receipt.attempt} 次 · {receipt.late ? '补交' : '提交'}于 {receiptTime.format(new Date(receipt.submittedAt))}（北京时间）</small>
      <div>回执编号 <span>{receipt.id}</span></div>
    </section> : !uncertain && !paper.expired && <>
      <div className="mt-notice"><NotebookPen size={17}/>
        <span>{!!paper.minutes && !paper.startedAt && '开始后立即计时，离开不会暂停。'}
          <span>提交前可随时切换题号修改答案{!text && '。'}</span>
          {text && <><span>；简答题支持文字作答或拍照上传手写推导过程。</span><span>简答题支持拍照上传。</span></>}
        </span>
      </div>
      <AnswerMap session={session} onAnswer={onAnswer}/>
    </>}
    {(paper.returned || receipt) && <button type="button" className="edu-wide" onClick={history}>
      <BookOpen size={18}/>批阅与历史<span/><ChevronRight size={17}/>
    </button>}
    {unopened ? more && <PaperSheet title="作业选项" dismiss={() => setMore(false)}>{controls}</PaperSheet> : controls}
    {(canAnswer || receipt) && <footer className="mp-bottom">
      {receipt ? <>
        <button type="button" className={extension ? 'mt-secondary' : 'mp-primary'} onClick={() => onAnswer(0)}>
          查看答卷
        </button>
        {extension && <button type="button" className="mp-primary" onClick={onNotes}>去做拓展</button>}
      </> : <button type="button" className="mp-primary" aria-label={label}
        disabled={!paper.startedAt && (offline || !!busy)} onClick={() => onAnswer()}>
        {label === '开始作答' ? '开始做题' : label}
      </button>}
    </footer>}
  </TaskShell>;
}
