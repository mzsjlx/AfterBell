import { lazy, useLayoutEffect, useState, type ReactNode } from 'react';
import {
  MessageCircle, FlaskConical, ArrowRight, ChartNoAxesCombined, ClipboardCheck, BookOpen, CalendarDays, ChevronRight, Clock3, Copy, DoorOpen, History,
  IdCard, Layers, Library, MapPin, NotebookPen, Plus, RefreshCw, Search, UserRound, UserRoundPlus, UsersRound,
} from 'lucide-react';
import { dayNames, timeText, useAcademic, useMutation, type Catalog, type Group,
  type Navigate, type Roster, type Route, type Student } from './study';
import type { Controls, User } from './auth';
import type { components } from './generated/api';
import { Field, read, Submit } from './Fields';
import { LessonEntry, LessonRecord, LessonRoom } from './Lessons';
import type { LessonList } from './lesson';
import { classKinds } from './activity';
import { PAGE_SIZE, Pager, Pending, SearchField } from './StudyTools';
import { Materials } from './Materials';
import './academics.css';
import { useMobileViewport } from './mobile-navigation';
import { TeachingCatalog } from './TeachingCatalog';
import { MobilePeriodDetails } from './MobileTimetable';
import { MobileCatalog, MobileSchedule, MobileDetail, MobileRoster } from './MobileCourses';
import { MobileSummaries } from './MobileSummaries';
import { MobileTeacherRecaps } from './MobileTeacherRecaps';

const DesktopStudentArchive = lazy(() => import('./DesktopStudentArchive').then(m=>({default:m.DesktopStudentArchive})));
const DesktopTeacherArchive = lazy(() => import('./DesktopTeacherArchive').then(m=>({default:m.DesktopTeacherArchive})));
const DesktopMembers = lazy(() => import('./DesktopMembers'));
const DesktopCatalog = lazy(() => import('./DesktopCatalog'));
const DesktopCourseDetail = lazy(() => import('./DesktopCourseDetail').then(m=>({default:m.DesktopCourseDetail})));

type Context = { auth: Controls; user: User; go: Navigate };
type Props = Context & { route: Route; previousRoute?: Route; back:()=>void; onAppearance:()=>void; showDetail?:(group?:Group)=>void; openCourses:()=>void; openProfile?:()=>void; courseHeader?:HTMLDivElement|null; roomChrome?:import('./DesktopRoom').RoomChrome };
function TimeRow({ group: g, go }: { group: Group; go: Navigate }) {
  return <button type="button" className="edu-time" aria-label={g.name + ' · ' + g.groupName}
    onClick={() => go({ page: 'detail', groupId: g.id })}>
    <span><strong>{timeText(g.startMin)}</strong><small>{timeText(g.endMin)}</small></span>
    <span><strong>{g.name}</strong><small>{g.groupName}{g.room && ' · ' + g.room}</small></span>
    <ChevronRight size={17} />
  </button>;
}

function Card({ group: g, go, tool = false }: { group: Group; go: Navigate; tool?: boolean }) {
  return <button type="button" className="edu-card" aria-label={(tool ? '打开指定课程 ' : '') + g.name + ' · ' + g.groupName}
    onClick={() => go({ page: 'detail', groupId: g.id, tool })}>
    <small>{g.status === 'pending' ? '待审核' : g.code} <ArrowRight size={16} /></small>
    <strong>{g.name}</strong>
    <span>{g.groupName}</span>
    <small><Clock3 size={14} />{dayNames[g.weekday]} {timeText(g.startMin)}–{timeText(g.endMin)}</small>
    {g.room && <small><MapPin size={14} />{g.room}</small>}
    {tool && <b>打开指定课程</b>}
  </button>;
}

type Summary = components['schemas']['SummaryDto'];
function TeacherShortcuts({ auth, go }: Pick<Context, 'auth' | 'go'>) {
  const { data } = useAcademic<Summary>(auth, '/grades/summary', {});
  return <StudyShortcuts go={go} teacher summary={data} />;
}

function StudyShortcuts({ go, teacher, summary }: { go: Navigate; teacher: boolean; summary?: Summary }) {
  return <>
    {teacher && <button type="button" className="edu-wide" onClick={() => go({ page: 'reviews' })}>
      <ClipboardCheck size={19} />批阅作业<span>{summary ? summary.pending + ' 份待过目' : ''}</span><ChevronRight size={17} />
    </button>}
    <button type="button" className="edu-wide" onClick={() => go({ page: 'ledger' })}>
      <ChartNoAxesCombined size={19} />{teacher ? '班级成绩' : '学习情况'}<span /><ChevronRight size={17} /></button>
    <button type="button" className="edu-wide" onClick={() => go({ page: 'papers' })}>
      <NotebookPen size={19} />{teacher ? '题库与作业' : '我的作业'}<span /><ChevronRight size={17} /></button>
    <button type="button" className="edu-wide" aria-label={teacher ? '我的资料' : '资料库'}
      aria-describedby={summary ? 'home-material-total' : undefined}
      onClick={() => go({ page: 'materials', library: teacher ? 'personal' : 'school' })}>
      <Library size={19} />{teacher ? '我的资料' : '资料库'}
      <span id="home-material-total">{summary ? summary.personalMaterials + ' 份' : ''}</span><ChevronRight size={17} />
    </button>
  </>;
}

export function Dashboard({ auth, go, user }: Context) {
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
  const now = new Date(date + 'T00:00:00Z');
  const today = now.getUTCDay() || 7;
  const schedule = useAcademic<Catalog>(auth, 'schedule', { limit: 100 });
  const items = schedule.data?.items.filter(c => c.weekday === today && c.status === 'approved') ?? [];
  const groups = schedule.data?.items.filter(c => c.status === 'approved') ?? [];
  const next = groups.slice(0,2);
  const teacher = user.active?.role === 'teacher';
  const agenda = <>
    <div className="edu-heading">
      <strong>{teacher ? '今日授课' : '今日课程'}</strong>
      <small>{now.getUTCMonth() + 1} 月 {now.getUTCDate()} 日 · {dayNames[today]}</small>
    </div>
    {!schedule.data ? <Pending {...schedule} /> : items.length ?
      <div className="edu-list">{items.map(group => <TimeRow key={group.id} group={group} go={go} />)}</div>
      : <div className="edu-quiet">今日暂无课程</div>}
    {!!next.length && !items.length && <>
      <div className="edu-heading"><strong>本学期</strong><button type="button" onClick={() => go({ page: 'courses' })}>
        全部课程<ChevronRight size={15} /></button></div>
      <div className="edu-grid">{next.map(group => <Card key={group.id} group={group} go={go} />)}</div>
    </>}
  </>;
  const shortcuts = <>
    {teacher ? <TeacherShortcuts auth={auth} go={go}/> : <StudyShortcuts go={go} teacher={false} />}
    <button type="button" className="edu-wide" onClick={() => go({ page: 'history' })}>
      <History size={19} />{teacher ? '复盘档案' : '往期小结'}<span /><ChevronRight size={17} /></button>
  </>;
  return <div className="edu-board">
    <div className="edu-buttons">
      <button type="button" aria-label="查看全部课程" disabled={auth.busy} onClick={() => auth.refresh(() => go({ page: 'courses' }))}>
        <BookOpen size={21} />我的课程</button>
      <button type="button" aria-label="我的课表" onClick={() => go({ page: 'schedule' })}>
        <CalendarDays size={21} />我的课表</button>
      <button type="button" onClick={() => go({ page: teacher ? 'create' : 'enroll' })}>
        <Plus size={21} />{teacher ? '创建课程' : '加入课程'}</button>
      <button type="button" onClick={() => go({ page: 'assistant' })}><i className="pet" />小铃</button>
    </div>
    {agenda}
    {shortcuts}
  </div>;
}

function CatalogView({ route, auth, go, user, openCourses }: Props) {
  const mobile = useMobileViewport();
  const assistant = route.page === 'assistant';
  const calendar = route.page === 'schedule';
  const teacher = user.active?.role === 'teacher';
  const result = useAcademic<Catalog>(auth, assistant ? 'tool' : calendar ? 'schedule' : 'catalog', {
    ...(assistant && { name: 'list_my_courses' }), termId: route.termId, limit: PAGE_SIZE,
    offset: route.offset, q: route.q,
  }, !(mobile && !assistant && (teacher || calendar)));
  if (mobile && calendar) return <MobileSchedule {...{route,auth,go,teacher,openCourses}}/>;
  if (mobile && teacher && !assistant && !calendar) return <TeachingCatalog school={user.active?.workspaceName} {...{auth,route,go}}/>;
  const { data } = result;
  if (mobile && !assistant) return <MobileCatalog {...{ route, auth, go, teacher, result, openCourses }} />;
  return <>
    {assistant && <div className="edu-assistant"><i className="pet" /><div><strong>小铃</strong>
      <button type="button" onClick={result.reload}>查询我的课程 <RefreshCw size={14} /></button></div></div>}
    {assistant && <button type="button" className="edu-wide" onClick={() => go({page:'agent'})}>
      <BookOpen size={19} />小铃工作台<span /><ChevronRight size={17} /></button>}
    {assistant && <button type="button" className="edu-wide" onClick={() => go({ page: 'materials', library: 'tool' })}>
      <Search size={19} />检索资料<span /><ChevronRight size={17} /></button>}
    <div className="edu-controls">
      {data && !!data.terms.length && <select aria-label="选择学期" value={data.termId || ''}
        onChange={e => go({ ...route, termId: e.target.value, offset: 0 }, true)}>
        {data.terms.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>}
      {!calendar && !assistant && <SearchField route={route} go={go} label="搜索课程" />}
      {!assistant && <button className="edu-action" type="button" onClick={() => go({
        page: teacher ? 'create' : 'enroll', termId: data?.termId || undefined,
      })}><Plus size={17} />{teacher ? '创建课程' : '加入课程'}</button>}
    </div>
    {!data ? <Pending {...result} /> : <>
      {!data.items.length ? <div className="edu-empty"><BookOpen size={26} />
        <p>{route.q ? '没有匹配的课程' : '暂无课程'}</p></div>
        : calendar ? dayNames.slice(1).map((label, i) => {
          const rows = data.items.filter(c => c.weekday === i + 1);
          if (!rows.length) return null;
          return <section className="edu-day" key={label}><h2>{label}</h2><div className="edu-list">
            {rows.map(group => <TimeRow key={group.id} group={group} go={go} />)}
          </div></section>;
        }) : <div className="edu-grid">{data.items.map(group =>
          <Card key={group.id} group={group} go={go} tool={assistant} />)}</div>}
      <Pager route={route} go={go} total={data.total} />
    </>}
  </>;
}

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return <div>{icon}<span>{children}</span></div>;
}

function Detail({ route, auth, user, go, showDetail, openProfile }: Props) {
  const mobile = useMobileViewport();
  const result = useAcademic<Group>(auth, route.tool ? 'tool' : 'detail', {
    ...(route.tool && { name: 'open_course' }), groupId: route.groupId,
  });
  const [invitation, show] = useState<{ invite: string; expiresAt: string }>();
  const { write, saving } = useMutation(auth);
  const g = result.data;
  useLayoutEffect(()=>{
    if (!mobile || !g) return;
    showDetail?.(g);
    return ()=>showDetail?.(undefined);
  },[mobile,g,showDetail]);
  if (!g) return <Pending {...result} />;
  const teacher = user.active?.role === 'teacher';
  if (mobile && route.scheduleTerm && route.courseDay)
    return <MobilePeriodDetails {...{teacher,go,route}} group={g} term={route.scheduleTerm} date={route.courseDay}/>;
  const enrollment = teacher ? g.status === 'approved' && (!invitation ?
    <button className="edu-wide" type="button" disabled={saving}
      onClick={() => write('invite', { groupId: g.id }, show)}><UserRoundPlus size={19} />邀请学生</button>
    : <div className="edu-code">
      <small>选课邀请码 · {new Date(invitation.expiresAt).toLocaleString('zh-CN')} 到期</small>
      <code>{invitation.invite}</code>
      <button type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(invitation.invite); auth.notify('邀请码已复制'); }
        catch { auth.notify(openProfile ? '请选中邀请码后手动复制' : '请长按邀请码复制'); }
      }}><Copy size={16} />复制邀请码</button>
    </div>) : <button type="button" className="edu-drop" disabled={saving} onClick={() => {
      if (window.confirm('确认退出「' + g.name + ' · ' + g.groupName + '」？')) {
        write('drop', { groupId: g.id }, () => {
          go({ page: 'courses', termId: g.termId }, true); auth.notify('已退课');
        });
      }
    }}><DoorOpen size={17} />退课</button>;
  if (mobile) return <MobileDetail key={g.id} auth={auth} teacher={teacher} group={g} go={go}
    reload={result.reload} enrollment={enrollment}/>;
  if (openProfile) return <DesktopCourseDetail auth={auth} teacher={teacher} group={g} go={go}
    reload={result.reload} enrollment={enrollment}/>;
  return <>
    <div className="edu-hero">
      <small>{g.termName} · {g.code}</small>
      <strong>{g.name}</strong><span>{g.groupName}</span>
    </div>
    <div className="edu-facts">
      <Fact icon={<Clock3 size={19} />}>{dayNames[g.weekday]} {timeText(g.startMin)}–{timeText(g.endMin)}</Fact>
      <Fact icon={<MapPin size={19} />}>{g.room || '地点待定'}</Fact>
      <Fact icon={<UserRound size={19} />}>{g.teacherNames.join('、') || '教师待定'}</Fact>
      {teacher && <Fact icon={<Layers size={19} />}>{g.status === 'pending' ? '等待学校审核' :
        g.canPublish ? '授课 · 可发放' : '授课'}</Fact>}
    </div>
    {g.status === 'approved' && <LessonEntry key={g.id} auth={auth} group={g} teacher={teacher} go={go} />}
    {g.status === 'approved' && <button type="button" className="edu-wide"
      onClick={() => go({ page: 'papers', groupId: g.id })}>
      <NotebookPen size={19} />{teacher ? '班级作业' : '课程练习'}<span /><ChevronRight size={17} /></button>}
    {g.status === 'approved' && teacher && g.canPublish && <button type="button" className="edu-wide"
      onClick={() => go({page:'reviews',groupId:g.id})}>
      <ClipboardCheck size={19} />班级批阅<span /><ChevronRight size={17} /></button>}
    {g.status === 'approved' && <button type="button" className="edu-wide" onClick={() => go({page:'ledger',groupId:g.id})}>
      <ChartNoAxesCombined size={19} />{teacher?'班级成绩':'课程学情'}<span /><ChevronRight size={17} /></button>}
    {g.status === 'approved' && <button type="button" className="edu-wide"
      onClick={() => go({page:'research',groupId:g.id})}>
      <FlaskConical size={19} />课程研学<span /><ChevronRight size={17} /></button>}
    {g.status === 'approved' && <button type="button" className="edu-wide" aria-label="课程资料"
      onClick={() => go({ page: 'materials', library: 'course', groupId: g.id })}>
      <Library size={19} />课程资料<span /><ChevronRight size={17} /></button>}
    {teacher && g.status === 'approved' && <>
      <button className="edu-wide" type="button" aria-label="班级成员"
        onClick={() => go({ page: 'roster', groupId: g.id })}>
        <UsersRound size={20} />班级成员<span>{g.memberCount} 人</span><ChevronRight size={17} /></button>
    </>}
    {enrollment}
  </>;
}

function RosterView({ route, auth, go }: Props) {
  const mobile = useMobileViewport();
  const result = useAcademic<Roster>(auth, 'members', {
    groupId: route.groupId, limit: route.limit || PAGE_SIZE, offset: route.offset,
    q: route.q, sort: route.sort, classId: route.classId, metrics:mobile, band:mobile?route.band:undefined,
  });
  const { data } = result;
  const controls = <div className="edu-controls">
        {!mobile && <SearchField route={route} go={go} label="搜索姓名或学号" />}
      <select aria-label="成员排序" value={route.sort || 'number'}
        onChange={e => go({ ...route, sort: e.target.value as 'name' | 'number', offset: 0 }, true)}>
        <option value="number">按学号</option><option value="name">按姓名</option>
      </select>
      <select aria-label="每页人数" value={route.limit || PAGE_SIZE}
        onChange={e => go({ ...route, limit: Number(e.target.value), offset: 0 }, true)}>
        {[3, 12, 24, 48].map(n => <option key={n} value={n}>每页 {n} 人</option>)}
      </select>
      {data && !!data.classes.length && <select aria-label="筛选行政班" value={route.classId || ''}
        onChange={e => go({ ...route, classId: e.target.value || undefined, band:undefined, offset: 0 }, true)}>
        <option value="">全部行政班</option>
        {data.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>}
    </div>;
  if (mobile) return <MobileRoster {...{ auth, go, route, result, controls }} />;
  return <>
    {controls}
    {!data ? <Pending {...result} /> : <>
      <p className="edu-count">共 {data.total} 人</p>
      <div className="edu-list">
        {data.items.map(s => <button type="button" key={s.memberId} className="edu-student"
          onClick={() => go({ page: 'student', groupId: route.groupId, memberId: s.memberId })}>
          <span>{s.name}</span><small>{s.number}</small><small>{s.className}</small><ChevronRight size={17} />
        </button>)}
        {!data.items.length && <div className="edu-empty">{route.q || route.classId ? '没有匹配的成员' : '暂无成员'}</div>}
      </div>
      <Pager go={go} route={route} total={data.total} />
    </>}
  </>;
}

function StudentView({ auth, route, go, user }: Props) {
  const mobile = useMobileViewport();
  const result = useAcademic<Student>(auth, 'member', { groupId: route.groupId, memberId: route.memberId });
  // The student's administrative class can differ from the teaching group in this route.
  const group = useAcademic<Group>(auth, 'detail', { groupId: route.groupId }, mobile && !!route.groupId);
  const s = result.data;
  if (!s) return <Pending {...result} />;
  return <>
    {user.active?.memberId !== route.memberId && <button type="button" className="edu-wide"
      onClick={() => go({page:'messages',groupId:route.groupId,memberId:route.memberId})}>
      <MessageCircle size={19}/>发私信<span/><ChevronRight size={17}/></button>}
    <div className="edu-hero"><small>{mobile ? group.data?.name || '班级成员' : s.className || '班级成员'}</small><strong>{s.name}</strong></div>
    <div className="edu-facts">
      <Fact icon={<IdCard size={20} />}>学号　{s.number}</Fact>
      {mobile && <>
        <Fact icon={<UsersRound size={20} />}>教学班　{group.data?.groupName ?? (group.error ? '暂不可用' : '加载中…')}</Fact>
        <Fact icon={<UserRound size={20} />}>行政班　{s.className || '未设置'}</Fact>
      </>}
      <Fact icon={<BookOpen size={20} />}>专业　{s.major || '未设置'}</Fact>
      <Fact icon={<Layers size={20} />}>学院　{s.college || '未设置'}</Fact>
    </div>
    {mobile && group.error && <button type="button" className="edu-wide" onClick={group.reload}>
      <RefreshCw size={18}/>重试获取教学班</button>}
    {mobile && user.active?.role==='teacher' && <button type="button" className="edu-wide"
      onClick={()=>go({page:'ledger',groupId:route.groupId,memberId:s.memberId})}>
      <ChartNoAxesCombined size={19}/>个人平时分<span/><ChevronRight size={17}/></button>}
  </>;
}

function Enroll({ auth, go, user, openProfile }: Props) {
  const { write, saving } = useMutation(auth);
  return <form data-draft method="post" onSubmit={e => {
    e.preventDefault();
    write<{ groupId: string; memberId: string }>('enroll', { invite: read(e.currentTarget)('invite').trim() }, result => {
      auth.refresh(() => {
        if (user.active?.memberId === result.memberId) go({ page: 'detail', groupId: result.groupId }, true);
      });
      auth.notify('已加入课程');
    });
  }}>
    <fieldset disabled={saving}>
      <p className="info"><BookOpen size={19} />{openProfile ? user.active?.workspaceName : '请输入老师分享的选课邀请码。'}</p>
      {openProfile && <p className="pcc-notice">加入个人课程后会切换到老师的学习空间。</p>}
      <Field label="选课邀请码" name="invite" type="password" autoComplete="off" maxLength={128} />
      <Submit>确认选课</Submit>
    </fieldset>
  </form>;
}

function Create({ auth, route, go }: Props) {
  const result = useAcademic<Catalog>(auth, 'catalog', { limit: 1, termId: route.termId });
  const { write, saving } = useMutation(auth);
  if (!result.data) return <Pending {...result} />;
  const minutes = (value: string) => {
    const [h,m] = value.split(':').map(Number);
    return h * 60 + m;
  };
  return <form data-draft method="post" onSubmit={e => {
    e.preventDefault();
    const readField = read(e.currentTarget);
    const startMin = minutes(readField('start'));
    const endMin = minutes(readField('end'));
    if (startMin >= endMin) { auth.notify('结束时间需晚于开始时间'); return; }
    write<{ groupId: string; status: string }>('create', {
      termId: readField('term') || undefined, name: readField('name').trim(), code: readField('code').trim(),
      groupName: readField('groupName').trim(), room: readField('room').trim(),
      weekday: Number(readField('weekday')), startMin, endMin,
    }, ({ groupId, status }) => {
      go({ page: 'detail', groupId }, true); auth.notify(status === 'pending' ? '已提交学校审核' : '课程已创建');
    });
  }}>
    <fieldset className="fields" disabled={saving}>
      <div className="edu-controls">
        {result.data.terms.length > 0 && <select name="term" aria-label="开课学期" defaultValue={result.data.termId || ''}>
          {result.data.terms.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>}
      </div>
      <Field name="name" label="课程名称" maxLength={80} />
      <Field name="code" label="课程编号" maxLength={32} />
      <Field name="groupName" label="教学班名称" maxLength={80} />
      <Field name="room" label="上课地点" maxLength={80} />
      <div className="edu-controls">
        <select name="weekday" aria-label="上课日">{dayNames.slice(1).map((day, i) =>
          <option value={i+1} key={day}>{day}</option>)}</select>
        <input type="time" name="start" required aria-label="开始时间" defaultValue="08:00" />
        <input type="time" name="end" required aria-label="结束时间" defaultValue="09:40" />
      </div>
      <Submit>{result.data.personal ? '确认创建' : '提交审核'}</Submit>
    </fieldset>
  </form>;
}

function HistoryGroups({ route, auth, go }: Props) {
  const [offset, setOffset] = useState(0);
  const [termId, term] = useState<string>();
  const { data, error, reload } = useAcademic<Catalog>(auth, 'catalog', { offset, limit: 100, termId });
  if (!data) return <Pending error={error} reload={reload} />;
  const select = (groupId?: string) => go({ ...route, groupId, offset: 0 }, true);
  return <div className="edu-controls">
    <select aria-label="查找学期的班级" value={termId || data.termId || ''} onChange={e => {
      term(e.target.value || undefined); setOffset(0); select();
    }}>
      {!data.termId && <option value="">选择学期</option>}
      {data.terms.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
    </select>
    <select aria-label="筛选教学班" value={route.groupId || ''} onChange={e => select(e.target.value || undefined)}>
      <option value="">全部教学班</option>
      {!!route.groupId && !data.items.some(g => g.id === route.groupId) &&
        <option value={route.groupId}>当前教学班</option>}
      {data.items.filter(g => g.status === 'approved').map(g =>
        <option value={g.id} key={g.id}>{g.name} · {g.groupName}</option>)}
    </select>
    {data.total > 100 && <>
      <button type="button" disabled={!offset} onClick={() => setOffset(offset - 100)}>上一组</button>
      <button type="button" disabled={offset + 100 >= data.total} onClick={() => setOffset(offset + 100)}>下一组</button>
    </>}
  </div>;
}

function HistoryView(props: Props) {
  const { route, auth, go, user } = props;
  const teacher = user.active?.role === 'teacher';
  const filters = (values: Partial<Route>) => go({ ...route, ...values, offset: 0 }, true);
  const result = useAcademic<LessonList>(auth, '/lessons/list', {
    groupId: route.groupId, history: true, offset: route.offset, limit: PAGE_SIZE,
    kind: route.kind, month: route.month, savedOnly: route.savedOnly,
  });
  const { items = [], total = 0 } = result.data || {};
  return <>
    <section className="ia-history">
      {!teacher && <div className="ia-actions">
        <button type="button" className="ia-button" aria-pressed={!route.savedOnly}
          onClick={() => filters({ savedOnly: undefined })}>全部</button>
        <button type="button" className="ia-button" aria-pressed={!!route.savedOnly}
          onClick={() => filters({ savedOnly: true })}>已收藏</button>
      </div>}
      {teacher && <HistoryGroups {...props} />}
      <div className="edu-controls">
        <input type="month" aria-label="筛选月份" min="2000-01" max="2199-12" value={route.month || ''}
          onChange={e => filters({ month: e.target.value || undefined })} />
        {teacher && <select aria-label="筛选课型" value={route.kind || ''}
          onChange={e => filters({ kind: e.target.value || undefined })}>
          <option value="">全部课型</option>
          {classKinds.map(k => <option key={k}>{k}</option>)}
        </select>}
        {(route.month || route.kind || route.groupId) && <button type="button" className="ia-control"
          onClick={() => filters({ groupId: undefined, month: undefined, kind: undefined })}>清除筛选</button>}
      </div>
    </section>
    {!result.data ? <Pending {...result} /> : items.length ? <div className="edu-list">{items.map(item =>
      <LessonRecord key={item.id} item={item} go={go} />)}</div> : <div className="edu-quiet">暂无课堂记录</div>}
    <Pager go={go} route={route} total={total} />
  </>;
}

export function Academics(props: Props) {
  const { page } = props.route;
  const mobile = useMobileViewport();
  if (page === 'history' && props.openProfile) {
    const Archive = props.user.active?.role==='teacher' ? DesktopTeacherArchive : DesktopStudentArchive;
    return <Archive key={props.route.lessonId ?? 'list'} {...props}/>;
  }
  if (page === 'history' && mobile && props.user.active?.role === 'teacher')
    return <div className="edu-body tr-body" data-academic-page={page}><MobileTeacherRecaps {...props}/></div>;
  if (page === 'history' && props.user.active?.role === 'student') {
    if (mobile) return <div className="edu-body mj-body" data-academic-page={page}><MobileSummaries {...props}/></div>;
    if (props.route.lessonId) return <LessonRoom key={props.route.lessonId} auth={props.auth}
      user={props.user} back={props.back} onAppearance={props.onAppearance}
      lessonId={props.route.lessonId} teacher={false} go={props.go} active="recap" />;
  }
  if (page === 'lesson' && props.route.lessonId) return <LessonRoom key={props.route.lessonId} auth={props.auth} roomChrome={props.roomChrome}
    user={props.user} back={props.back} onAppearance={props.onAppearance}
    lessonId={props.route.lessonId} teacher={props.user.active?.role === 'teacher'} go={props.go}
    active={props.route.lessonTool || 'attendance'} />;
  if (page === 'materials' || page === 'material' || page === 'upload') return <Materials {...props} desktop={!!props.openProfile} />;
  if (props.openProfile && props.user.active?.role==='teacher' && (page==='roster' || page==='student'))
    return <DesktopMembers key={props.route.groupId} {...props}/>;
  return <div className="edu-body" data-academic-page={page}>
    {page === 'history' ? <HistoryView {...props} /> :
      page === 'create' ? <Create {...props} /> : page === 'enroll' ? <Enroll {...props} /> :
      page === 'detail' ? <Detail key={props.route.groupId+(props.route.scheduleTerm?'@schedule':'')} {...props} /> : page === 'roster' ? <RosterView {...props} /> :
      page === 'student' ? <StudentView {...props} /> :
      props.openProfile && (page==='courses' || page==='schedule') ?
        <DesktopCatalog {...props} openProfile={props.openProfile}/> : <CatalogView {...props} />}
  </div>;
}
