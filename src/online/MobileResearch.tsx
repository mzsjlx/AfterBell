import { useLayoutEffect, useRef } from 'react';
import { ArrowLeft, BookOpen, Calendar, ChevronDown, ChevronLeft, ChevronRight, CirclePlay, ExternalLink, FlaskConical, Layers, Plus, RefreshCw, UsersRound } from 'lucide-react';
import type { Route } from './study';
import { Pager, SearchField } from './StudyTools';
import { AppearanceLink } from './MobilePaperUI';
import { stamp } from './MaterialTools';
import { localDeadline } from './teacher-paper';
import { useProjectBooking, useProjectResource } from './ResearchProjects';
import { QuestionVote, questionText, useQuestionActions } from './ResearchQuestions';
import { answers, projects, questions, type ResearchProps } from './research-data';
import '../components/mobile/research.css';
import './research-mobile.css';

type Back = { back: () => void };
export function LabBack({ back, label = '返回' }: Back & { label?: string }) {
  return <button className="lab-back" aria-label="返回" data-trial-back="page" onClick={back}>
    <ArrowLeft size={15}/>{label}
  </button>;
}

export function MobileResearchTop({ list, back, data, route, group, go, teacher }: ResearchProps & Back & { list: boolean }) {
  const { lessonId, researchTab, topic } = route;
  const forum = researchTab === 'questions';
  const title = lessonId ? '本讲答疑' : teacher ? '实验与研学' : '研学实践';
  const common: Route = { page: 'research', groupId: group.id, lessonId };
  const showGroup = teacher || data.groups.some(g => g.id !== group.id && g.course === group.course);
  const selector = <label className="lab-course">
    <span>{group.course}{showGroup && <span> · {group.name}</span>}</span><ChevronDown size={13}/>
    <select aria-label="研学教学班" value={group.id} onChange={e =>
      go({ page: 'research', researchTab, groupId: e.target.value, lessonId, topic: researchTab === 'ask' ? topic : undefined }, true)}>
      {data.groups.map(g => <option key={g.id} value={g.id}>{g.course} · {g.name}</option>)}
    </select>
  </label>;
  if (list) return <header>
    <div>
      <h1 aria-label={title}><button aria-label="返回" data-trial-back="page" onClick={back}>
        <ChevronLeft size={15}/>{title}
      </button></h1>
      {selector}
    </div>
    {!lessonId && <nav aria-label="研学分区">
      <button aria-pressed={!forum} onClick={() => go({ ...common, researchTab: 'projects' }, true)}>实验工坊</button>
      <button aria-pressed={forum} onClick={() => go({ ...common, researchTab: 'questions' }, true)}>同问广场</button>
    </nav>}
  </header>;
  const question = researchTab === 'question' && data.questions[0];
  return <div className="lab-top">
    <LabBack back={back} label={question ? '返回同问' : '返回'}/>
    {question && !teacher ? questions[question.kind] : researchTab === 'ask' && !route.groupId ? selector :
      <span>{group.course} · {group.name}</span>}
  </div>;
}

type Options = { label: string; value?: string; options: Record<string, string>; select: (key: string) => void };
function Filters({ label, value = '', options, select }: Options) {
  const rail = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Results remount after a remote filter change. Reveal only the horizontal selection.
    const row = rail.current;
    const active = row?.querySelector<HTMLButtonElement>('[aria-pressed=true]');
    if (row && active && active.offsetLeft + active.offsetWidth > row.clientWidth)
      row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  }, [value]);
  return <div className="lab-filters" role="group" aria-label={label} ref={rail}>
    {Object.entries(options).map(([key, title]) => <button className="lab-option" key={key} aria-pressed={value === key}
      onClick={() => select(key)}>{title}</button>)}
  </div>;
}

type ListProps = ResearchProps & { update: (patch: Partial<Route>) => void; common: Route };
const projectIcons = { preview: BookOpen, simulation: FlaskConical, case: Layers, video: CirclePlay };
function Workshop(props: ListProps) {
  const { data, route, update, go, common, teacher, group } = props;
  const booking = useProjectBooking(props);
  const resource = useProjectResource(props);
  const slots = data.projects.flatMap(project => project.slots.map(slot => ({ project, slot })))
    .sort((a,b) => Date.parse(a.slot.startsAt) - Date.parse(b.slot.startsAt));
  const multipleProjects = slots.some(({project}) => project.id !== slots[0].project.id);
  const multipleRooms = slots.some(({slot}) => slot.room !== slots[0].slot.room);
  const openProject = (researchId:string) => go({ ...common, researchTab:'project', researchId });
  return <>
    {teacher && <div className="lab-line">
      <SearchField route={route} go={go} label="搜索实验或项目"/>
      {group.canPublish && <button className="lab-action" onClick={() => go({ ...common, researchTab:'create' })}>
        <Plus size={14}/>新建项目
      </button>}
    </div>}
    {!!slots.length && <section className="lab-book">
      <h2><Calendar size={18}/>工位预约</h2>
      <div className="lab-days" aria-label="工位时段（北京时间）">
        {slots.map(({ slot, project }) => {
          const start = localDeadline(slot.startsAt), end = localDeadline(slot.endsAt);
          const range = start.slice(11) + '–' + (end.slice(0,10) === start.slice(0,10) ? end.slice(11) : end.replace('T',' '));
          const booked = !!slot.bookingId;
          const status = booked ? '已预约' : slot.closed ? '已截止' : slot.remaining ? '余 ' + slot.remaining + ' 位' : '已满';
          return <button key={slot.id} aria-pressed={teacher ? undefined : booked} title={project.title + ' · ' + slot.room}
            aria-label={[project.title,slot.room,start.slice(0,10),range,status].join(' ')}
            disabled={!teacher && (booking.saving || slot.closed || (!booked && !slot.remaining))}
            onClick={() => teacher ? openProject(project.id) : booking.book(slot, project.title)}>
            <strong>{start.slice(0,10)}</strong><span>{range}</span>
            {multipleProjects && <small>{project.title}</small>}
            {(multipleRooms || teacher) && <small>{slot.room}</small>}
            <em>{status}</em>
          </button>;
        })}
      </div>
      {booking.error && <p className="mat-error" role="alert">{booking.error}</p>}
    </section>}
    <Filters label="筛选类型" value={route.kind} options={{ '':'全部', simulation:projects.simulation, case:projects.case,
      video:projects.video, preview:projects.preview }} select={key => update({ kind: key || undefined })}/>
    {teacher && <div className="lab-line lab-total"><span>{data.total} 个项目</span></div>}
    {resource.error && <p className="mat-error" role="alert">{resource.error}</p>}
    {!!data.projects.length && <div>
      {data.projects.map(p => {
        const Icon = teacher ? projectIcons[p.kind] : FlaskConical;
        const open = p.slots.filter(s=>!s.closed);
        return <div className="lab-experiment" key={p.id}>
        <div className="lab-symbol"><Icon size={18}/></div>
        <div>
          <div className="lab-line">
            <button aria-label={'查看项目 ' + p.title} className="lab-open"
              onClick={() => openProject(p.id)}><strong>{p.title}</strong></button>
            {teacher && p.kind!=='simulation' && <ChevronRight size={16} aria-hidden="true"/>}
            {p.kind === 'simulation' && p.linked && !p.expired &&
              <button className="lab-launch" disabled={resource.saving} onClick={() => resource.open(p,true)}>
                进入仿真<ExternalLink size={11}/>
              </button>}
          </div>
          <p>{p.expired && '资源已失效 · '}{p.body}</p>
          {teacher && <div className="lab-tags">
            <span>{projects[p.kind]}</span><b>{open.length ? open.length+' 个时段 · 余 '+open.reduce((n,s)=>n+s.remaining,0)+' 位' :
              p.slots.length ? '预约已截止' : p.attached && !p.expired ? '含预习资料' : '查看项目'}</b>
          </div>}
        </div>
      </div>})}
    </div>}
  </>;
}

function Forum(props: ListProps) {
  const { data, route, update, go, common, teacher } = props;
  const actions = useQuestionActions(props);
  const topics = route.topic ? [...data.topics, route.topic] : data.topics;
  return <>
    <div className="lab-line">
      <SearchField route={route} go={go} label="搜索提问或解答" placeholder="搜索同问问题关键词…"/>
      {!teacher && <button className="lab-action" aria-label="发起同问" onClick={() =>
        go({ ...common, researchTab: 'ask', topic: route.topic, kind: route.kind })}><Plus size={13}/>提问</button>}
    </div>
    <Filters label="筛选知识点" value={route.topic} options={{ '':'全部', ...Object.fromEntries(topics.map(t => [t,t])) }}
      select={key => update({ topic: key || undefined })}/>
    <Filters label="筛选类型" value={route.kind} options={{ '':'全部', ...questions }}
      select={key => update({ kind: key || undefined })}/>
    <div className="lab-line lab-total"><span>{data.total} 条同问</span>
      <Filters label="同问排序" value={route.researchOrder ?? (teacher?'latest':'hot')} options={teacher ?
        { latest:'最新', hot:'最热', ...answers } : { hot:'最热', latest:'最新', waiting:'待解答' }}
        select={researchOrder => update({ researchOrder })}/>
    </div>
    {actions.error && <p className="mat-error" role="alert">{actions.error}</p>}
    {!!data.questions.length && <div>
      {data.questions.map(item => <article key={item.id} className="lab-question">
        {teacher && <small className="lab-byline">{item.author} · {stamp(item.createdAt)}</small>}
        <h3><button className="lab-open" onClick={() => go({ ...common, researchTab: 'question', researchId: item.id })}>
          <strong>{questionText(item).title}</strong>
        </button></h3>
        {teacher && questionText(item).description && <p className="rs-excerpt">{questionText(item).description}</p>}
        <div className="lab-line">
          <div className="lab-tags"><span>{item.topic}</span><span>{questions[item.kind]}</span><b>{answers[item.status]}</b></div>
          {teacher ? <small className="lab-readers"><UsersRound size={14}/>{item.votes} 人同问</small> :
            <QuestionVote item={item} actions={actions}/>}
        </div>
      </article>)}
    </div>}
  </>;
}

export function MobileResearch(props: ResearchProps & { onAppearance?: () => void }) {
  const { data, route, go, group, teacher, reload, onAppearance } = props;
  const forum = route.researchTab === 'questions', mine = !teacher && route.researchOrder === 'mine';
  const common: Route = { page:'research', groupId:group.id, lessonId:route.lessonId };
  const update = (patch: Partial<Route>) => go({ ...route, groupId: group.id, offset:0, ...patch }, true);
  const list = { ...props, common, update };
  return <div className={forum ? 'lab-main lab-forum' : 'lab-main'}>
    {forum ? <Forum {...list}/> : <Workshop {...list}/>}
    {!data.projects.length && !data.questions.length && <div className="edu-quiet">
      {forum ? '暂无匹配的提问' : mine ? '暂无匹配的预约' : '暂无匹配的研学项目'}
    </div>}
    <Pager route={route} go={go} total={data.total}/>
    <div className="lab-tools">
      {!teacher && !forum && <SearchField route={route} go={go} label="搜索实验或项目"/>}
      <div className="lab-line">
        {!teacher && (forum ? <select aria-label="排序与状态" value={route.researchOrder ?? 'hot'}
          onChange={e => update({ researchOrder: e.target.value })}>
          <option value="latest">最新发布</option><option value="hot">最多同问</option><option value="mine">我的提问</option>
          {Object.entries(answers).map(([key,title]) => <option key={key} value={key}>{title}</option>)}
        </select> : <button className="lab-option" aria-pressed={mine}
          onClick={() => update({ researchOrder: mine ? undefined : 'mine' })}>我的预约</button>)}
        <button className="lab-refresh" aria-label="刷新研学" onClick={reload}><RefreshCw size={15}/>刷新</button>
        <AppearanceLink onAppearance={onAppearance}/>
      </div>
    </div>
  </div>;
}
