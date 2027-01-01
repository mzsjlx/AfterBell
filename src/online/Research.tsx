import { useEffect, useRef } from 'react';
import { BookOpen, ChevronRight, CirclePlay, FlaskConical, Layers, Plus, RefreshCw, UsersRound } from 'lucide-react';
import type { Controls, User } from './auth';
import { useAcademic, type Route, type Navigate } from './study';
import { PAGE_SIZE, Pager, Pending, SearchField } from './StudyTools';
import { stamp } from './MaterialTools';
import { ProjectDetail, ProjectEditor } from './ResearchProjects';
import { QuestionDetail, QuestionEditor } from './ResearchQuestions';
import { projects, questions, answers, endpoint, type ResearchPage, type ResearchProps } from './research-data';
import { useMobileViewport } from './mobile-navigation';
import { LabBack, MobileResearch, MobileResearchTop } from './MobileResearch';
import './research.css';
import { ResearchHeader } from './DesktopResearchShell';
import { DesktopResearchProjects } from './DesktopResearchProjects';
import { DesktopResearchForum } from './DesktopResearchForum';

const projectIcons = { preview: BookOpen, simulation: FlaskConical, case: Layers, video: CirclePlay };

function List({ data, route, go, teacher, group }: ResearchProps) {
  const forum = route.researchTab === 'questions';
  const common: Route = { page: 'research', groupId: group.id, lessonId: route.lessonId };
  const update = (patch: Partial<Route>) => go({ ...route, groupId: group.id, offset: 0, ...patch }, true);
  const mine = route.researchOrder === 'mine';
  return <>
    {!route.lessonId && <div className="mat-tabs" role="group" aria-label="研学分区">
      <button aria-pressed={!forum} onClick={() => go({ ...common, researchTab: 'projects' }, true)}>实验工坊</button>
      <button aria-pressed={forum} onClick={() => go({ ...common, researchTab: 'questions' }, true)}>同问广场</button>
    </div>}
    <div className="edu-controls mat-filters">
      <SearchField route={route} go={go} label={forum ? '搜索提问或解答' : '搜索实验或项目'} />
      <select aria-label="筛选类型" value={route.kind || ''} onChange={e => update({ kind: e.target.value || undefined })}>
        <option value="">全部类型</option>
        {Object.entries(forum ? questions : projects).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      {forum && <>
        <select aria-label="筛选知识点" value={route.topic || ''} onChange={e => update({ topic: e.target.value || undefined })}>
          <option value="">全部知识点</option>
          {data.topics.map(name => <option key={name}>{name}</option>)}
        </select>
        <select aria-label="排序与状态" value={route.researchOrder || 'latest'}
          onChange={e => update({ researchOrder: e.target.value })}>
          <option value="latest">最新发布</option><option value="hot">最多同问</option>
          {!teacher && <option value="mine">我的提问</option>}
          {Object.entries(answers).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </>}
    </div>
    <div className="mat-actions mat-count">
      <span>{forum ? route.lessonId ? '本讲答疑' : '提问' : '项目'} · {data.total}</span>
      {!teacher && !forum && <button className="mat-action" aria-pressed={mine}
        onClick={() => update({ researchOrder: mine ? undefined : 'mine' })}>我的预约</button>}
      {!teacher && forum && <button className="mat-primary" onClick={() =>
        go({ ...common, researchTab: 'ask', topic: route.topic, kind: route.kind })}><Plus size={16} />发起同问</button>}
      {group.canPublish && !forum && <button className="mat-primary" onClick={() =>
        go({ ...common, researchTab: 'create' })}><Plus size={16} />新建项目</button>}
    </div>
    <div className="rs-grid">
      {data.projects.map(p => {
        const Icon = projectIcons[p.kind];
        const booked = p.slots.filter(s => s.bookingId).length;
        const open = p.slots.filter(s => !s.closed);
        return <button className="rs-card" key={p.id} aria-label={'查看项目 ' + p.title}
          onClick={() => go({ ...common, researchTab: 'project', researchId: p.id })}>
          <span className="rs-line"><Icon size={19} />{projects[p.kind]}<ChevronRight size={16} /></span>
          <strong>{p.title}</strong>
          <span className="rs-excerpt">{p.body}</span>
          <small>{booked ? '已预约 ' + booked + ' 场' : open.length ?
            open.length + ' 个时段 · 余 ' + open.reduce((sum,s) => sum+s.remaining,0) + ' 位' :
            p.slots.length ? '预约已截止' : p.expired ? '资源已失效' : p.attached ? '含预习资料' : '查看项目'}</small>
        </button>;
      })}
      {data.questions.map(item => <button className="rs-card" key={item.id}
        onClick={() => go({ ...common, researchTab: 'question', researchId: item.id })}>
        <span className="rs-line">{item.topic} · {questions[item.kind]}<small>{answers[item.status]}</small></span>
        <strong className="rs-excerpt">{item.body}</strong>
        <span className="rs-line"><small>{item.author} · {stamp(item.createdAt)}</small>
          <span><UsersRound size={15} />{item.votes}</span></span>
      </button>)}
    </div>
    {!data.projects.length && !data.questions.length && <div className="edu-quiet">
      {forum ? '暂无匹配的提问' : mine ? '暂无匹配的预约' : '暂无匹配的研学项目'}</div>}
    <Pager route={route} go={go} total={data.total} />
  </>;
}

type Props = { auth: Controls; user: User; route: Route; go: Navigate; back: () => void; onAppearance?: () => void; fromMessage?: boolean; trial?: boolean };
export function Research({ auth, user, route, go, back, onAppearance, fromMessage, trial }: Props) {
  const { researchTab: tab, researchId: id, groupId, lessonId, kind, topic, q, researchOrder: order } = route;
  const teacher = user.active?.role === 'teacher';
  const narrow = useMobileViewport() && (teacher || user.active?.role === 'student');
  const body = useRef<HTMLDivElement>(null);
  // Keep the form component mounted when the viewport changes during editing.
  const layout = useRef({route,narrow});
  if (layout.current.route!==route || tab==='create' || !body.current?.querySelector('[data-paper-leave]'))
    layout.current = {route,narrow};
  const mobile=layout.current.narrow;
  const desktop=!mobile && !trial;
  const forum = tab === 'ask' || tab === 'questions' || tab === 'question';
  const list = !tab || tab === 'questions' || tab === 'projects';
  const result = useAcademic<ResearchPage>(auth, endpoint(forum ? 'questions' : 'projects'), {
    groupId, lessonId, id, ...(list ? { kind, topic, q, order: order ?? (mobile && !teacher && forum ? 'hot' : undefined),
      offset: route.offset, limit: route.limit ?? PAGE_SIZE } : { limit: 1 }),
  });
  const { data, reload } = result;
  const group = data?.groups.find(g => g.id === data.groupId);
  useEffect(() => { if (!mobile) window.scrollTo(0, 0); }, [mobile,tab,id,groupId,route.offset]);
  if (!data || !group) return <div className="edu-body mat-body">
    {mobile && <LabBack back={back} />}
    {desktop && (data || result.error) && <button type="button" className="mat-link" onClick={back}>返回</button>}
    {data ? <div className="edu-quiet">暂无可访问的教学班</div> : <Pending {...result} />}
    {(groupId || lessonId) && result.error && <button className="mat-link" onClick={() =>
      go({ page: 'research', researchTab: forum ? 'questions' : 'projects' }, true)}>重新选择教学班</button>}
  </div>;
  const props = { auth, route, go, teacher, group, data, reload, back, onAppearance, fromMessage };
  const creating=tab==='create' && group.canPublish;
  return <div ref={body} className={'edu-body mat-body rs-body' + (mobile ? list ? ' mobile-lab' : ' mobile-lab lab-detail' : desktop ? ' prc' : '')}
    data-lab-teacher={mobile && teacher || undefined} data-section={forum?'questions':'projects'} key={group.id}>
    {mobile ? <MobileResearchTop {...props} list={list} back={back}/> :
      desktop ? creating && <ResearchHeader {...props} title="新建项目" parent="实验与研学" onBack={back}/> :
      <div className="edu-controls mat-group">
      {(list || (tab === 'ask' && (!groupId || route.chooseResearchGroup))) ? <select aria-label="研学教学班" value={group.id} onChange={e =>
        go({ page: 'research', researchTab: tab, groupId: e.target.value, lessonId, chooseResearchGroup: tab === 'ask' }, true)}>
        {data.groups.map(g => <option key={g.id} value={g.id}>{g.course} · {g.name}</option>)}
      </select> : <strong>{group.course} · {group.name}</strong>}
      {list && <button className="mat-action" aria-label="刷新研学" onClick={reload}><RefreshCw size={16} /></button>}
      {!list && <button className="mat-link" onClick={back}>返回</button>}
    </div>}
    {creating ? <ProjectEditor {...props}/> :
      desktop ? forum ? <DesktopResearchForum {...props}/> : <DesktopResearchProjects {...props}/> :
      list ? mobile ? <MobileResearch {...props}/> : <List {...props}/> :
      tab === 'ask' && !teacher ? <QuestionEditor {...props} /> :
      tab === 'question' && id && data.questions[0] ? <QuestionDetail {...props} mobile={mobile} item={data.questions[0]} /> :
      tab === 'project' && id && data.projects[0] ? <ProjectDetail {...props} item={data.projects[0]} /> :
      <div className="edu-quiet">当前操作不可用</div>}
    {mobile && !list && onAppearance && <button className="mp-aux" onClick={onAppearance}>切换外观</button>}
  </div>;
}
