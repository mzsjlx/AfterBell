import { useEffect } from 'react';
import { BookOpenCheck, ChevronRight, NotebookPen, NotepadText, RefreshCw, type LucideIcon } from 'lucide-react';
import type { components } from './generated/api';
import type { Controls } from './auth';
import type { StudentTask, StudentTasks } from './paper-api';
import { useAcademic, type Group, type Navigate } from './study';
import { Pending } from './StudyTools';
import './mobile-feed.css';

type Summary = components['schemas']['SummaryDto'];
type Review = components['schemas']['AssignmentProgressDto'];

export function actionable(task: StudentTask) {
  return task.status === 'open' && !task.expired && !['requested','rejected'].includes(task.exception);
}
export function taskLabel(task: StudentTask) {
  if (task.status === 'graded') return task.publishedScore == null ? '已批改' : task.publishedScore + ' 分';
  if (task.status === 'submitted') return '待批改';
  if (task.returned) return task.expired ? '订正已截止' : '去订正';
  if (task.exception === 'requested') return '补交审核中';
  if (task.exception === 'rejected') return '未获补交';
  if (task.expired) return '已截止';
  return task.startedAt ? '继续作答' : task.exception === 'approved' ? '去补交' : '去完成';
}
function taskTime(task: StudentTask) {
  return task.status === 'open' ? task.deadline : task.submittedAt;
}
export function useMobileFeed(auth: Controls, group: Group, teacher: boolean) {
  const query = useAcademic<StudentTasks | Summary>(auth,teacher?'/grades/summary':'/papers/tasks',{groupId:group.id});
  const { data, reload, error } = query;
  const summary = data && 'personalMaterials' in data ? data : undefined;
  const tasks = data && 'items' in data ? [...data.items].sort((a,b) =>
    Number(actionable(b))-Number(actionable(a)) ||
    (actionable(a) ? Date.parse(a.deadline)-Date.parse(b.deadline)
      : Date.parse(taskTime(b) || b.deadline)-Date.parse(taskTime(a) || a.deadline))) : undefined;
  useEffect(()=>{
    const resume=()=>{ if(!document.hidden) reload(); };
    document.addEventListener('visibilitychange',resume);
    return ()=>document.removeEventListener('visibilitychange',resume);
  },[reload]);
  return { tasks, summary, pending: teacher ? summary?.groupPending : tasks?.filter(actionable).length,
    reload, error, ready:!!data };
}
export type MobileFeedData = ReturnType<typeof useMobileFeed>;

const clocks = new Intl.DateTimeFormat('sv-SE',{
  timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
});
export function localStamp(value: string) { return clocks.format(new Date(value)); }

function Reading({ title, kind, activity, Icon, first, last, extra, date, strong, open }: {
  title:string; kind:string; activity:string; Icon:LucideIcon; first:string; last:string;
  extra?:string; date?:string; strong:boolean; open:()=>void;
}) {
  const subtitle = kind + (date ? date+' ' : '') + (extra ?? '');
  return <button type="button" className="mf-row" data-urgent={strong} onClick={open}
    aria-label={title+'，'+subtitle+'，'+activity}>
    <Icon aria-hidden size={23} strokeWidth={1.8}/>
    <span className="mf-number" aria-hidden>{first}<small>{last}</small></span>
    <span className="mf-name"><strong>{title}</strong><small>{kind}
      {date && <span className="mf-date">{date} </span>}{extra && <span>{extra}</span>}</small></span>
    <span className="mf-status">{activity}</span><ChevronRight size={16} aria-hidden/>
  </button>;
}
function Entry({ task, go }: { task: StudentTask; go: Navigate }) {
  const value = taskTime(task);
  const stamp = value && localStamp(value);
  const Icon = task.status==='open' ? NotebookPen : task.status==='graded' ? BookOpenCheck : NotepadText;
  const label = task.source==='lesson'?'练习':'作业';
  return <Reading title={task.title} Icon={Icon} first={stamp?.slice(8,10) || '—'}
    last={stamp ? Number(stamp.slice(5,7))+' 月' : '日期'}
    kind={label+(stamp ? ' · ' : '')} date={stamp?.slice(0,10)}
    extra={stamp ? stamp.slice(-5)+(task.status==='open'?' 截止':' 提交') : ''}
    activity={taskLabel(task)} strong={actionable(task)}
    open={()=>go({page:'answer',recipientId:task.recipientId})}/>;
}
function Checking({ item, group, go }: { item:Review;group:Group;go:Navigate }) {
  const label = item.pending ? item.pending+' 份待复核' : item.returned ? '待订正'
    : !item.submitted ? '待提交' : item.submitted===item.assigned ? '已批阅' : '收集中';
  const Icon = item.pending ? NotebookPen : item.submitted ? BookOpenCheck : NotepadText;
  return <Reading title={item.title} Icon={Icon} first={String(item.submitted)} last="人提交"
    kind={group.groupName} extra={' · '+item.submitted+' 人提交'} activity={label} strong={!!item.pending}
    open={()=>go({page:'reviews',groupId:group.id,assignmentId:item.assignmentId})}/>;
}

// 001–006. Both appearances use the same authorized rows and the same destinations.
export function MobileFeed({ feed, group, teacher, go }: {
  feed:MobileFeedData;group:Group;teacher:boolean;go:Navigate;
}) {
  const { tasks,summary,ready,pending,reload,error } = feed;
  const rows = teacher ? summary?.recent : tasks;
  const all = ()=>go({page:teacher && group.canPublish ? 'reviews':'papers',groupId:group.id});
  return <section className="mf-feed" aria-label={teacher?'批阅进度':'学习动态'}>
    <div className="fs-heading">
      <strong>{teacher?'批阅进度':'学习动态'}</strong>
      <button type="button" onClick={all}>
        {teacher ? group.canPublish ? pending ? pending+' 份待复核' : '全部批阅' : '本班作业' : '全部作业'}
        <ChevronRight size={15}/>
      </button>
    </div>
    {!ready ? <Pending error={error} reload={reload}/> : !rows?.length ?
      <div className="mf-empty">
        <span>{teacher ? group.canPublish ? '暂无可批阅的作业' : '当前班级无批阅权限' : '本课暂无作业'}</span>
        <button type="button" onClick={reload} aria-label="刷新动态"><RefreshCw size={17}/></button>
      </div> :
      teacher ? summary?.recent?.map(item=><Checking key={item.assignmentId} {...{item,group,go}}/>) :
        tasks?.slice(0,3).map(task=><Entry key={task.recipientId} {...{task,go}}/>)}
  </section>;
}
