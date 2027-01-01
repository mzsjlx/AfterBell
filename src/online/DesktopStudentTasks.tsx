import { useState, type ReactNode } from 'react';
import {
  ArrowLeft, ArrowRight, ArrowUp, ArrowDown, ArrowUpRight, Calendar, CheckCircle2,
  ClipboardList, Clock3, FileText, ImageIcon, RefreshCw, Sun,
} from 'lucide-react';
import type { Controls } from './auth';
import type { StudentPaper, StudentTask, StudentTasks } from './paper-api';
import type { Navigate, Route } from './study';
import { localDeadline, paperTypes } from './teacher-paper';
import { kinds, missingParts, type PaperSession } from './student-paper';
import { Conflicts, SaveStatus } from './StudentPaperEditor';
import { PAGE_SIZE, Pager, SearchField } from './StudyTools';
import { ReturnNotice } from './DesktopStudentRevision';
import './desktop-student-papers.css';

type Frame = { go: Navigate; back: () => void; onAppearance: () => void };
type ListProps = Frame & {
  route: Route; data: StudentTasks; reload: () => void; progress: (item: StudentTask) => string;
};
const stages = { pending: '未完成', submitted: '待批改', graded: '已批改' };
const sources = { lesson: '课后巩固', materials: '资料练习', manual: '手动命题' };
const stageOf = (item: StudentTask) => item.returned || item.status === 'open' ? 'pending' : item.status;
const paperTypeOf = (item: StudentTask) => paperTypes[item.paperType ?? 'homework'];
const deadline = (time: string) => localDeadline(time).replace('T', ' ');
const duration = (item: StudentTask) => item.minutes ? item.minutes + ' 分钟' : '不限时';
const sequence = (index: number) => String(index).padStart(2, '0');

function TaskHeader({ back, onAppearance, children }: Pick<Frame, 'back' | 'onAppearance'> & { children: ReactNode }) {
  return <header className="pc-head psp-head">
    <button type="button" aria-label="返回" onClick={back}><ArrowLeft/></button>
    {children}
    <button type="button" aria-label="切换外观" onClick={onAppearance}><Sun/></button>
  </header>;
}

function Preview({ item, course, go, open, progress }: Pick<ListProps, 'go' | 'progress'> & {
  item: StudentTask; course: boolean; open: () => void;
}) {
  const source = item.source === 'materials' && item.sourceTitle;
  const title = item.returned ? (item.expired ? '查看退回说明' : '去订正') :
    item.status === 'open' && !item.expired ? item.startedAt ? '继续做题' : '去做题' : '查看作业';
  return <section className="psp-peek" aria-label="当前作业">
    {course && source ? <>
      <h2>来源资料</h2>
      <div className="psp-cover"><small>{item.course}</small><strong>{source}</strong></div>
      <button type="button" className="psp-file" onClick={() => go({
        page: 'materials', library: 'course', groupId: item.groupId, q: source.slice(0, 60),
      })}><FileText/>搜索课程资料<ArrowUpRight/></button>
    </> : <>
      <div className="psp-study-art" aria-hidden="true" />
      <small>{sources[item.source]}　·　{duration(item)}</small>
      <h2>{item.title}</h2>
      <span>{item.name}　·　{progress(item)}</span>
    </>}
    <small>{deadline(item.deadline)} {item.returned?'订正截止':'截止'}{course && source && '　·　' + duration(item)}</small>
    <div className="psp-actions">
      {!course && <button type="button" className="psp-outline" onClick={() => go({ page: 'papers', groupId: item.groupId })}>课程练习</button>}
      <button type="button" className="psp-accent" onClick={open}>{title}<ArrowRight/></button>
    </div>
  </section>;
}

// 5-06 and 5-07. The list API exposes submission state, not per-question drafts.
// Only show answer counts after opening the student's own paper.
export function DesktopStudentTasks(props: ListProps) {
  const { data: { items }, route, go, reload, progress } = props;
  const { groupId, lessonId, kind, paperStage, paperType, q, offset = 0, limit = PAGE_SIZE } = route;
  const [selected, select] = useState<string>();
  const [ascending, sort] = useState(true);
  const course = !!(groupId || lessonId);
  const heading = lessonId ? '本节练习' : course ? '课程练习' : '我的作业';
  const filter = (fields: Partial<Route>) => go({ ...route, offset: 0, ...fields }, true);
  const matches = items.filter(item => (!paperType || (item.paperType ?? 'homework') === paperType) &&
    (!q || [item.title, item.course, item.name, item.sourceTitle].some(s => s?.toLocaleLowerCase().includes(q.toLocaleLowerCase()))));
  const byStage = matches.filter(item => !paperStage || stageOf(item) === paperStage);
  const bySource = matches.filter(item => !kind || item.source === kind);
  const visible = byStage.filter(item => !kind || item.source === kind)
    .sort((a, b) => (ascending ? 1 : -1) * (Date.parse(a.deadline) - Date.parse(b.deadline)));
  const page = visible.slice(offset, offset + limit);
  const current = page.find(item => item.recipientId === selected) || page[0];
  const open = (item: StudentTask) => go({ page: 'answer', recipientId: item.recipientId });
  const completed = visible.filter(item => stageOf(item) !== 'pending').length;
  return <div className="psp-tasks" data-course={course}>
    <TaskHeader {...props}>
      {course ? <><span>我的课程</span>{items[0] && <span>／　{items[0].course}</span>}<strong>／　{heading}</strong>
        <button className="psp-outline" type="button" onClick={() => go({ page: 'papers' })}>我的作业<ArrowUpRight/></button>
      </> : <h1>{heading}</h1>}
      <SearchField route={route} go={go} label="搜索作业或课程" />
      <button type="button" aria-label="刷新作业" onClick={reload}><RefreshCw/></button>
    </TaskHeader>
    {course && <h1>{heading}</h1>}
    <div className="psp-filters">
      <div className="sp-tabs" role="group" aria-label={course ? '练习来源' : '作业状态'}>
        {course ? <>
          {(Object.keys(sources) as StudentTask['source'][]).map(key =>
            <button type="button" key={key} aria-pressed={kind === key}
              onClick={() => filter({ kind: key, allSources: undefined })}>{sources[key]} <span>{byStage.filter(i => i.source === key).length}</span></button>)}
          <button type="button" aria-pressed={!kind} onClick={() => filter({ kind: undefined, allSources: true })}>全部 <span>{byStage.length}</span></button>
        </> : <>
          {(Object.keys(stages) as (keyof typeof stages)[]).map(key =>
            <button type="button" key={key} aria-pressed={paperStage === key}
              onClick={() => filter({ paperStage: key, paperAll: undefined })}>{stages[key]} <span>{bySource.filter(i => stageOf(i) === key).length}</span></button>)}
          <button type="button" aria-pressed={!paperStage} onClick={() => filter({ paperStage: undefined, paperAll: true })}>全部 <span>{bySource.length}</span></button>
        </>}
      </div>
      {course ? <select aria-label="作业状态" value={paperStage || ''}
        onChange={e => filter({ paperStage: e.target.value as Route['paperStage'] || undefined, paperAll: !e.target.value })}>
        <option value="">全部状态</option>
        {Object.entries(stages).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select> : <select aria-label="任务来源" value={kind || ''}
        onChange={e => filter({ kind: e.target.value || undefined, allSources: !e.target.value })}>
        <option value="">全部来源</option>
        {Object.entries(sources).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>}
      <select aria-label="作业类型" value={paperType || ''}
        onChange={e => filter({ paperType: e.target.value as Route['paperType'] || undefined })}>
        <option value="">全部类型</option>
        {Object.entries(paperTypes).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </div>
    {current ? <div className="psp-split">
      <section>
        {course ? <div className="psp-completed">
          <strong>练习进度</strong>已交 {completed} / {visible.length}
          <progress max={visible.length} value={completed} aria-label="练习进度"/>
        </div> : <button type="button" className="psp-sort" onClick={() => { sort(!ascending); filter({}); }}>
          按截止时间{ascending ? <ArrowUp/> : <ArrowDown/>}
        </button>}
        <div className="sp-list">
          {page.map(item => {
            const date = localDeadline(item.deadline);
            return <button key={item.recipientId} type="button" aria-label={'打开作业 ' + item.title}
              aria-current={current === item} onFocus={() => select(item.recipientId)}
              onMouseEnter={() => select(item.recipientId)} onClick={() => open(item)}>
              {!course && <time dateTime={item.deadline} title={deadline(item.deadline)}>
                {date.slice(5, 10).replace('-', '.')}<small>{date.slice(11)}</small>
              </time>}
              <span><strong>{item.title}</strong>
                <small>{!course && item.course + ' · ' + item.name + ' · '}{paperTypeOf(item)}　·　{item.count} 题</small>
              </span>
              <b data-returned={item.returned}>{stageOf(item) === 'graded' && item.publishedScore != null ? item.publishedScore + ' 分' : progress(item)}</b>
            </button>;
          })}
        </div>
        <Pager total={visible.length} route={route} go={go}/>
      </section>
      <Preview {...{ item: current, course, go, progress }} open={() => open(current)} />
    </div> : <div className="edu-empty">
      <ClipboardList size={28}/>
      {lessonId && !items.length ? '本节暂无可查看的练习' : !items.length ? '暂无作业' : '暂无匹配的作业'}
      {!!(q || kind || paperStage || offset || paperType) && <button type="button"
        onClick={() => filter({ q: undefined, kind: undefined, paperStage: undefined, paperType: undefined, allSources: true, paperAll: true })}>清除筛选</button>}
    </div>}
  </div>;
}

type InfoProps = Frame & {
  session: PaperSession; auth: Controls; student: string; clock: ReactNode; history: () => void;
  onAnswers: () => void; onNotes: () => void; children: ReactNode;
};

function Structure({ paper }: { paper: StudentPaper }) {
  const rows: { kind: keyof typeof kinds; first: number; last: number }[] = [];
  const order = paper.questionKinds || paper.questions.map(q => q.kind);
  order.forEach((kind, index) => {
    const row = rows[rows.length - 1];
    if (row?.kind === kind) row.last++;
    else rows.push({ kind, first: index + 1, last: index + 1 });
  });
  return <section>
    <h2>试卷结构<small>共 {paper.count} 题</small></h2>
    {rows.map(({ kind, first, last }) => <div className="psp-kind" key={first}>
      <span>{sequence(first)}{first !== last && ' – ' + sequence(last)}</span>
      <strong>{kinds[kind]}</strong><span>{last - first + 1} 题</span>
    </div>)}
    {paper.extension && <p>含选做拓展</p>}
  </section>;
}

const submittedAt = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', dateStyle: 'medium', timeStyle: 'medium', hourCycle: 'h23',
});

// 5-14, 5-18 and 8-32. A failed submit request never implies a successful receipt.
export function DesktopTaskInfo(props: InfoProps) {
  const { session, auth, student, history, clock, onAnswers, onNotes, back, go, children } = props;
  const { book, offline, busy, error, uncertain, run, leave, dirty } = session;
  const { paper } = book;
  const { receipt } = paper;
  const heading = uncertain ? '交卷状态' : receipt ? '交卷回执' : paper.returned ? '退回订正' : paperTypeOf(paper) + '说明';
  const answered = paper.questions.filter(q => !missingParts(book, q).length).length;
  const images = paper.drafts.reduce((sum, d) => sum + (d.extension ? 0 : d.fileIds.length), 0);
  const refresh = <button type="button" disabled={offline || !!busy} className={uncertain ? 'psp-accent' : 'psp-refresh'}
    onClick={() => run('view')}><RefreshCw/>{uncertain ? '查询回执' : '刷新状态'}</button>;
  return <div className="psp-info" data-paper-leave={leave} data-state={uncertain ? 'pending' : receipt ? 'done' : 'intro'}>
    <TaskHeader {...props}>
      <span>我的作业</span><span>／　{paper.course}</span><strong>／　{heading}</strong>
      <small>{student}　·　{paper.name}</small>
    </TaskHeader>
    {offline && <p className="sp-alert" role="status">当前离线。未同步内容只保留在本页，恢复连接后请核对保存状态。</p>}
    {error && <p className="sp-alert" role="alert">{error}</p>}
    {dirty && <SaveStatus session={session} extension={!!receipt} />}
    <Conflicts session={session} auth={auth} />
    {uncertain ? <section className="psp-pending sp-header">
      <div className="psp-wait-art" aria-hidden="true" />
      <small>等待核实</small>{clock}
      <h1>还没有收到交卷回执</h1>
      <p role="alert">尚未收到交卷回执，请先查询回执，确认是否提交成功。</p>
      <div><ClipboardList/><strong>{paper.title}</strong><span>已答 {answered} / {paper.count} 题</span></div>
      <div><ImageIcon/>附件<span>{images} 张图片</span></div>
      <footer>请保留当前页面{refresh}</footer>
    </section> : receipt ? <section className="sp-receipt">
      <div className="sp-header">
        <b><CheckCircle2/>提交成功</b><h1>试卷已收到</h1>
        <h2>{paper.title}</h2><p>{student}　·　{paper.name}</p>
      </div>
      <dl className="psp-stats">
        <div><dt>{receipt.late ? '补交' : '交卷'}时间（北京时间）</dt><dd>{submittedAt.format(new Date(receipt.submittedAt))}</dd></div>
        <div><dt>提交次数</dt><dd>第 {receipt.attempt} 次</dd></div>
        <div><dt>已答</dt><dd>{answered} / {paper.count} 题</dd></div>
        <div><dt>附件</dt><dd>{images} 张图片</dd></div>
      </dl>
      <div className="psp-record">
        <strong><Clock3/>{paper.status === 'graded' ? '已批改' : '已交卷，等待批阅'}</strong>
        {refresh}<button type="button" onClick={history}>批阅与历史<ArrowUpRight/></button>
      </div>
      <small>回执编号　<span>{receipt.id}</span></small>
      <footer>
        <button type="button" className="psp-accent" onClick={back}>完成返回<ArrowRight/></button>
        <button type="button" onClick={() => go({ page: 'detail', groupId: paper.groupId })}>进入课程</button>
        <button type="button" className="psp-outline" onClick={onAnswers}>查看答卷</button>
        {paper.extension && paper.questions.some(q => q.extension) &&
          <button type="button" className="psp-outline" onClick={onNotes}>去做拓展</button>}
      </footer>
    </section> : <>
      <section className="sp-header">
        <b>{sources[paper.source]}　／　{paperTypeOf(paper)}</b>
        <h1>{paper.title}</h1>
        <p><Calendar/>{deadline(paper.deadline)} {paper.returned ? '订正截止' : paper.exception === 'approved' ? '补交截止' : '截止'}（北京时间）</p>
        {clock}
      </section>
      <div className="psp-intro">
        <Structure paper={paper}/>
        <section>
          {paper.returned ? <>
            <h2>老师的订正说明</h2>
            <ReturnNotice key={paper.attempt+'/'+paper.deadline} auth={auth} paper={paper}/>
            <p role={paper.expired ? 'alert' : 'status'}>{paper.expired ? '订正已截止，本次不能再交卷。' : '老师已退回，请订正后重交'}</p>
          </> : <>
            <h2>本场规则</h2>
            <strong>{duration(paper)}</strong>
            {!paper.expired && <p>{paper.minutes ? '点击开始后立即计时，离开不会暂停。' : '请在截止前交卷。'}</p>}
          </>}
          {!paper.expired && <p>草稿同步后可换设备继续。<br/>交卷成功以服务器回执为准。</p>}
          {children}
        </section>
      </div>
      <footer>
        <button type="button" className="psp-outline" onClick={back}>返回列表</button>
        {refresh}
        {paper.returned && <button type="button" onClick={history}>批阅与历史</button>}
        {paper.expired ? paper.questions.length > 0 && <button type="button" className="psp-accent" onClick={onAnswers}>查看答卷</button> :
          <button type="button" className="psp-accent" disabled={offline || !!busy} onClick={() => run('start')}>开始作答<ArrowRight/></button>}
      </footer>
    </>}
  </div>;
}
