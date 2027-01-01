import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen, CalendarDays, ChartNoAxesColumn, Check, ChevronDown, ChevronRight,
  FlaskConical, Folder, ListTree, MapPin, NotebookText, PencilLine, X, type LucideIcon,
} from 'lucide-react';
import type { Controls } from './auth';
import { LessonEntry } from './Lessons';
import type { LessonList } from './lesson';
import type { MaterialList } from './material-api';
import { weekday } from './student-schedule';
import { EditSchedule } from './MobileCourses';
import { actionable, localStamp, taskLabel, useMobileFeed } from './MobileFeed';
import { dayNames, lectureText, timeText, useAcademic, type Catalog, type Group, type Navigate, type Route } from './study';
import { Pager, Pending, SearchField } from './StudyTools';
import { paperTypes } from './teacher-paper';
import './desktop-course-detail.css';
import { DesktopClassHub } from './DesktopClassHub';

type Props = {
  auth: Controls; group: Group; teacher: boolean; go: Navigate; enrollment: ReactNode; reload: () => void;
};
type Context = Pick<Props, 'auth' | 'group' | 'go' | 'teacher'>;

function SwitchDialog({ auth, group, teacher, go, close }: Context & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [route, setRoute] = useState<Route>({ page: 'courses', limit: 8 });
  const result = useAcademic<Catalog>(auth, 'catalog', {
    termId: group.termId, offeringId: teacher ? group.offeringId : undefined,
    limit: route.limit, offset: route.offset, q: route.q,
  });
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={dialog} className="pcd-dialog" aria-labelledby="pcd-switch-title"
    onCancel={close} onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <section>
      <header>
        <h2 id="pcd-switch-title">{teacher ? '切换班级' : '切换课程'}</h2>
        <button type="button" aria-label="关闭" onClick={close}><X size={19}/></button>
      </header>
      <SearchField route={route} go={setRoute} label={teacher ? '搜索教学班' : '搜索课程或教学班'}/>
      {!result.data ? <Pending {...result}/> : <>
        <div className="pcd-options">
          {!result.data.items.length && <p>没有匹配的{teacher ? '教学班' : '课程'}</p>}
          {result.data.items.map(item => <button key={item.id} type="button" data-group={item.id}
            aria-current={item.id === group.id ? 'true' : undefined}
            onClick={() => {
              close();
              if (item.id !== group.id) go({ page: 'detail', groupId: item.id }, true);
            }}>
            <span>{item.name} · {item.groupName}
              <small>{item.code}　{dayNames[item.nextOn ? weekday(item.nextOn) : item.weekday]} {timeText(item.startMin)}　{item.room}
                {item.status === 'pending' && ' · 待审核'}</small>
            </span>
            {item.id === group.id && <Check size={18}/>}
          </button>)}
        </div>
        <Pager go={setRoute} route={route} total={result.data.total}/>
      </>}
    </section>
  </dialog>;
}

function SwitchCourse(props: Context) {
  const [open, setOpen] = useState(false);
  const [head, setHead] = useState<Element | null>(null);
  useLayoutEffect(() => setHead(document.querySelector('.online-pc .pc-head')), []);
  const title = props.teacher ? '切换班级' : '切换课程';
  return <>
    {head && createPortal(<>
      <div className="pcd-crumb" title={props.group.name}>{props.group.name}</div>
      {props.teacher && <div className="pcd-crumb pch-location">班级主页</div>}
      <button type="button" className="pcd-switch" onClick={() => setOpen(true)}
        aria-haspopup="dialog" aria-expanded={open}>{title}<ChevronDown size={17}/></button>
    </>,head)}
    {open && <SwitchDialog {...props} close={() => setOpen(false)}/>}
  </>;
}

function LinkRow({ icon: Icon, label, title = label, info, open }: {
  icon: LucideIcon; label: string; title?: string; info?: ReactNode; open: () => void;
}) {
  return <button type="button" className="pcd-row" aria-label={label} onClick={open}>
    <Icon/><b>{title}</b><small>{info}</small><ChevronRight/>
  </button>;
}

// L-02 uses chapters. The school provides dated lectures, not a complete textbook
// index. Never infer earlier/later chapter names or a completion rate from the date.
function LectureList({ group, history, go, all }: {
  group: Group; history?: LessonList; go: Navigate; all: () => void;
}) {
  return <section className="pcd-lectures">
    <header><h2>课程讲次</h2>
      <button type="button" onClick={all}>全部记录<ChevronRight/></button>
    </header>
    {group.nextOn && <div className="pcd-point">
      <time dateTime={group.nextOn}>{group.nextOn.slice(5)}</time>
      <b>{lectureText(group) || dayNames[weekday(group.nextOn)]+' '+timeText(group.startMin)}</b>
      <small>本次安排</small>
    </div>}
    {history?.items.map(lesson => {
      const match = lesson.groups.find(g => g.id === group.id);
      const text = [match?.lectureNo && '第 '+match.lectureNo+' 讲', match?.lectureTitle].filter(Boolean).join(' · ');
      const stamp = localStamp(lesson.startedAt);
      return <button className="pcd-point" type="button" key={lesson.id}
        onClick={() => go({ page: 'history', groupId: group.id, lessonId: lesson.id })}>
        <time dateTime={lesson.startedAt} title={stamp}>{stamp.slice(5,10)}</time>
        <b>{text || lesson.kind || '课堂小结'}</b>
        <small>{stamp.slice(-5)}</small>
      </button>;
    })}
    {!group.nextOn && history?.total === 0 && <p>暂无授课记录</p>}
  </section>;
}

function StudentWork({ auth, group, go, outline, toggle }: Context & { outline: boolean; toggle: () => void }) {
  const groupId = group.id;
  const history = useAcademic<LessonList>(auth, '/lessons/list', { groupId, history: true, limit: 4 });
  const books = useAcademic<MaterialList>(auth, '/materials/list', {
    groupId, library: 'course', orderBy: 'lesson', limit: 1, shelf: true,
  });
  const feed = useMobileFeed(auth, group, false);
  const errors = [books, history, feed].filter(item => item.error);
  const files = () => go({ page: 'materials', library: 'course', groupId });
  const work = () => go({ page: 'papers', groupId });
  const recap = () => go({ page: 'history', groupId, initialGroup: groupId });
  const lead = books.data?.recent?.[0] ?? books.data?.items[0];
  const size = books.data?.total;
  const read = books.data?.readTotal;
  const pending = feed.pending ? <em>{feed.pending} 项待做</em> : null;
  return <>
    <div className="pcd-columns">
      {outline ? <LectureList group={group} history={history.data} go={go} all={recap}/> : <section>
        <header><h2>继续学习</h2>
          <button type="button" onClick={files}>全部资料<ChevronRight/></button>
        </header>
        {lead ? <button type="button" className="pcd-recent" aria-label={(lead.opened?'继续阅读 ':'开始阅读 ')+lead.title}
          onClick={() => go({ page: 'material', materialId: lead.id, groupId })}>
          <span className="pcd-cover" aria-hidden="true">{lead.title}</span>
          <span><b>{lead.title}</b>
            <small>{lead.format.toUpperCase()}{read != null && !!size && ' · 已读 '+read+' / '+size+' 份'}</small>
            {read != null && !!size && <progress value={read} max={size} aria-label="已读资料份数"/>}
          </span>
          <ChevronRight/>
        </button> : <p>{books.error ? '资料未加载' : books.data ? '本课暂无资料' : '正在读取资料…'}</p>}
        <header className="pcd-tasks"><h2>本课练习</h2>{pending}
          <button type="button" aria-label="课程练习" onClick={work}>全部练习<ChevronRight/></button>
        </header>
        {feed.tasks?.length ? feed.tasks.slice(0,2).map(task => <button key={task.recipientId} type="button"
          className="pcd-row pcd-task" onClick={() => go({ page: 'answer', recipientId: task.recipientId })}>
          {actionable(task) ? <PencilLine/> : <NotebookText/>}
          <span><b>{task.title}</b>
            <small>{task.source === 'lesson' ? '课堂练习' : paperTypes[task.paperType ?? 'homework']} · {task.count} 题</small>
          </span>
          <small>{taskLabel(task)}</small><ChevronRight/>
        </button>) : <p>{feed.error ? '练习未加载' : feed.ready ? '本课暂无练习' : '正在读取练习…'}</p>}
      </section>}
      <section>
        <header><h2>{outline ? '课程内容' : '学习档案'}</h2></header>
        <LinkRow label="课程资料" icon={Folder} info={size != null && size+' 份'} open={files}/>
        {outline && <LinkRow label="课程练习" icon={PencilLine} info={pending} open={work}/>}
        <LinkRow label="课堂记录" title="往期小结" icon={NotebookText} open={recap}
          info={history.data && history.data.total+' 讲'}/>
        <LinkRow label="课程学情" title="平时分与学情" icon={ChartNoAxesColumn}
          open={() => go({ page: 'ledger', groupId })}/>
        <LinkRow label={outline ? '继续学习' : '课程讲次'} icon={outline ? BookOpen : ListTree} open={toggle}/>
      </section>
    </div>
    {!!errors.length && <button type="button" className="pcd-retry" onClick={() => errors.forEach(item => item.reload())}>
      部分内容未加载，重新读取</button>}
  </>;
}

export function DesktopCourseDetail(props: Props) {
  const { auth, group:g, teacher, go, enrollment, reload } = props;
  const [extraSlot, setExtraSlot] = useState<HTMLDivElement | null>(null);
  const [editing, setEditing] = useState(false);
  const [outline, setOutline] = useState(false);
  const approved = g.status === 'approved';
  const topic = lectureText(g);
  const staff = g.teacherNames.join('、') || '教师待定';
  const when = g.nextOn ? g.nextOn.slice(5)+' '+dayNames[weekday(g.nextOn)] : dayNames[g.weekday];
  const schedule = <>{when} {timeText(g.startMin)}–{timeText(g.endMin)}　·　<i>{g.room || '地点待定'}</i></>;
  const entry = approved ? <LessonEntry key={g.id} auth={auth} group={g} teacher={teacher} go={go}
    desktopCourse hideHistory extraSlot={extraSlot}/> : <p className="pcd-pending">等待学校审核</p>;
  return <section className="pc-course-detail" data-teaching={teacher}>
    <SwitchCourse {...props}/>
    <div className="pcd-banner">
      <div className="edu-hero">
        {teacher ? <>
          <span className="pcd-title">{g.groupName}</span>
          <p><b>{g.name}</b>{topic && '　·　'+topic}</p>
          <p><CalendarDays size={19}/>{g.nextOn ? Number(g.nextOn.slice(5,7))+'月'+Number(g.nextOn.slice(8))+'日 '+dayNames[weekday(g.nextOn)] : dayNames[g.weekday]}
            {' '}{timeText(g.startMin)}–{timeText(g.endMin)}<i><MapPin size={19}/>{g.room || '地点待定'}</i></p>
        </> : topic && !outline ? <>
          <p><b>{g.name}</b>　·　<span>{g.groupName}</span></p>
          <strong className="pcd-title">{topic}</strong>
          <p>{staff}　·　{schedule}</p>
        </> : <>
          <strong className="pcd-title">{g.name}</strong>
          <p>{staff}　·　<span>{g.groupName}</span></p>
          <p>{schedule}</p>
        </>}
      </div>
      {teacher && approved ? <div className="pch-entry">{entry}<div ref={setExtraSlot}/></div> : entry}
    </div>
    {approved && (teacher ? <DesktopClassHub auth={auth} group={g} go={go}/> :
      <StudentWork {...props} outline={outline} toggle={() => setOutline(!outline)}/>)}
    <footer className="pcd-actions">
      <p>{g.termName} · {g.code}{teacher && ' · '+staff}
        {teacher && approved && (g.canPublish ? ' · 授课 · 可发放' : ' · 授课')}</p>
      {approved && <button type="button" onClick={() => go({ page: 'research', groupId: g.id })}>
        <FlaskConical size={18}/>课程研学</button>}
      {teacher && approved && g.canEdit && <button type="button" onClick={() => setEditing(true)}>
        <PencilLine size={18}/>编辑授课安排</button>}
      {enrollment}
    </footer>
    {editing && <EditSchedule {...{auth,reload}} group={g} close={() => setEditing(false)}/>}
  </section>;
}
