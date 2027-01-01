import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, CalendarDays, ChevronRight, FileText, FlaskConical, FolderClosed, NotebookPen, Plus } from 'lucide-react';
import type { Controls } from './auth';
import type { components } from './generated/api';
import { type Catalog, type Group, type Navigate, dayNames, errorText, lectureText, timeText, useAcademic } from './study';
import { DesktopRibbon } from './DesktopRibbon';
import { DesktopTeach } from './DesktopTeach';
import './desktop-teacher.css';

type Props = {
  auth: Controls; go: Navigate; studio: boolean;
  pickerChanged: (open:boolean)=>void; selectedId?: string; select: (id:string)=>void;
  onPending: (count?:number)=>void;
};
type Summary = components['schemas']['SummaryDto'];
type Task = components['schemas']['DashboardProgressDto'];
const shanghai = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai'});
const deadline = new Intl.DateTimeFormat('zh-CN', {
  timeZone:'Asia/Shanghai', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23',
});

// The agenda endpoint orders the whole term by nextOn before pagination.
// Keep its cursor separate from the mobile picker's weekday-sorted pages.
function useAgenda(auth: Controls, selectedId?: string) {
  const read = useRef(auth.academic);
  read.current = auth.academic;
  const [day, setDay] = useState(() => shanghai.format(new Date()));
  const [groups,setGroups] = useState<Group[]>([]);
  const [loading,busy] = useState(true);
  const [error,fail] = useState<string>();
  const [more,setMore] = useState(false);
  const [retry,refresh] = useState(0);
  const [offset,page] = useState(0);
  const term = useRef<string | null>(null);
  const cursor = useRef(0);
  const [pendingOnly,setPendingOnly] = useState(false);
  const found = useRef(false);
  const restore = useRef(selectedId);
  const active = useRef(selectedId);
  active.current=selectedId;
  const reload = useCallback(() => { restore.current=active.current; page(0); refresh(n=>n+1); },[]);
  useEffect(() => {
    function rollover() {
      const next = shanghai.format(new Date());
      if (day!==next) { setDay(next); reload(); }
    }
    const timer = window.setInterval(rollover,30000);
    document.addEventListener('visibilitychange',rollover);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange',rollover); };
  },[day,reload]);
  useEffect(() => {
    const ctrl = new AbortController();
    busy(true);
    fail(undefined);
    if (offset===0) {
      found.current=false;
      setPendingOnly(false);
      setGroups([]);
      setMore(false);
    }
    read.current<Catalog>('catalog',{agenda:true,offset,limit:100,termId:offset ? term.current : undefined},ctrl.signal)
      .then(data=>{
        if (ctrl.signal.aborted) return;
        term.current=data.termId;
        const approved=data.items.filter(g=>g.status==='approved');
        if (approved.length) found.current=true;
        setPendingOnly(!found.current && data.total>0);
        setGroups(previous=>{
          const byId=new Map((offset ? previous : []).map(g=>[g.id,g]));
          for (const group of approved) byId.set(group.id,group);
          return Array.from(byId.values());
        });
        cursor.current=offset+data.items.length;
        const remaining=data.items.length>0 && cursor.current<data.total;
        setMore(remaining);
        // Re-entering a class selected beyond the first page must not pick
        // the first class instead. Stop as soon as that selection is found.
        if (restore.current && approved.some(g=>g.id===restore.current)) restore.current=undefined;
        if (remaining && (restore.current || !found.current)) page(cursor.current);
        else { restore.current=undefined; busy(false); }
      },e=>{
        if (!ctrl.signal.aborted) { fail(errorText(e)); busy(false); }
      });
    return ()=>ctrl.abort();
  },[offset,retry]);
  return {groups,day,loading,error,more,reload,pendingOnly,loadMore:()=>page(cursor.current)};
}

function dayLabel(date: string, today: string, studio:boolean) {
  const value = new Date(date+'T00:00:00Z');
  const delta = (value.getTime() - Date.parse(today+'T00:00:00Z')) / 86400000;
  const label = delta===0 ? '今天' : delta===1 ? '明天' : dayNames[value.getUTCDay() || 7];
  return !studio && delta<2 ? label : (value.getUTCMonth()+1)+'月'+value.getUTCDate()+'日　'+label;
}

function Agenda({agenda,go,studio}: {agenda:ReturnType<typeof useAgenda>;go:Navigate;studio:boolean}) {
  const {groups,day,loading,error,reload}=agenda;
  const days = useMemo(()=>{
    const map=new Map<string,Group[]>();
    for (const group of groups) {
      if (!group.nextOn) continue;
      if (!map.has(group.nextOn)) map.set(group.nextOn,[]);
      map.get(group.nextOn)!.push(group);
    }
    return Array.from(map);
  },[groups]);
  return <section className="pc-agenda" aria-label="近期课表">
    <div className="pc-heading"><h2>
      <button type="button" onClick={()=>go({page:'schedule'})}>{studio && <CalendarDays/>}近期课表</button>
    </h2></div>
    <div className="pc-timeline">
      {days.map(([date,slots])=><div key={date}>
        <small>{dayLabel(date,day,studio)}</small>
        {slots.map(g=><button type="button" key={g.id} data-group={g.id}
          title={[g.name,g.groupName,lectureText(g),g.room].filter(Boolean).join(' · ')}
          onClick={()=>go({page:'detail',groupId:g.id})}>
          <time dateTime={date+'T'+timeText(g.startMin)+'+08:00'}>{timeText(g.startMin)}</time>
          <strong>{g.groupName}</strong><span>{g.room}</span>
        </button>)}
      </div>)}
      {error ? <button className="pc-agenda-more" type="button" onClick={reload}>重新读取课表</button> :
        loading ? <p role="status">正在读取课表…</p> :
        agenda.more ? <button type="button" className="pc-agenda-more" onClick={agenda.loadMore}>更多授课安排</button> :
        !days.length && <p>暂无排课</p>}
    </div>
  </section>;
}

function ProgressRow({task,studio,go}:{task:Task;studio:boolean;go:Navigate}) {
  const {groupId,assignmentId,submitted,assigned,title,name,pending,returned}=task;
  const count=submitted+'/'+assigned;
  const due=deadline.format(new Date(task.dueAt)).replace(/^(\d+)\/(\d+)/,'$1月$2日');
  const label=pending ? pending+' 份' : returned ? returned+' 份退回' : submitted ? '已批完' : '待提交';
  return <button className="pc-review" data-group={groupId} data-assignment={assignmentId} type="button"
    title={[task.course,name,title,'截止 '+due].join(' · ')}
    onClick={()=>go({page:'reviews',assignmentId,groupId})}>
    {studio && <FileText/>}
    <span><strong>{title}</strong>
      {studio && <small className="pc-progress">{name} · {count} 已交</small>}
    </span>
    {!studio && <>
      <span>{name}</span>
      <span className="pc-progress">{count}<progress aria-label="提交进度" max={assigned||1} value={submitted}/></span>
    </>}
    <b className="pc-amount" data-due={!!pending}>{label}</b>
    {!studio && <time dateTime={task.dueAt}>{due}</time>}
    <span data-due={!!pending}>{!studio && (pending ? '去批阅' : '查看')}<ChevronRight size={16}/></span>
  </button>;
}

function Grading({summary,studio,go}:{summary:ReturnType<typeof useAcademic<Summary>>;studio:boolean;go:Navigate}) {
  const {data,error,reload}=summary;
  const all=()=>go({page:'reviews'});
  const unsupported=data && (!data.dashboard || data.dashboardCanReview===undefined);
  return <section className="pc-grading" aria-label="批阅进度">
    <div className="pc-heading">
      <h2>批阅进度</h2>
      {!!data?.pending && <button type="button" className="pc-total" onClick={all}>{data.pending} 份待过目</button>}
      <button type="button" onClick={all}>全部批阅<ChevronRight size={16}/></button>
    </div>
    {error || unsupported ? <div role="alert" className="pc-blank">批阅进度加载失败
      <button type="button" onClick={reload}>重新加载</button></div> :
      !data ? <div className="pc-blank" role="status">正在读取批阅进度…</div> :
      !data.dashboardCanReview ? <div className="pc-blank">暂无批阅权限</div> :
      !data.dashboard?.length ? <div className="pc-blank">暂无作业</div> : <>
        {!studio && <div className="pc-table-head">
          <span>作业名称</span><span>班级</span><span>提交进度</span><span>待过目</span><span>截止时间</span>
        </div>}
        {data.dashboard.map(task=><ProgressRow key={task.assignmentId+task.groupId} {...{task,studio,go}}/>)}
      </>}
  </section>;
}

// The approved design has no utility panel. Keep existing tools together
// below the primary work area, including both assistant entry points.
function Tools({go,auth,count}:{go:Navigate;auth:Controls;count?:number}) {
  return <section className="pc-teaching-tools" aria-label="教学工具">
    <button type="button" aria-label="查看全部课程" disabled={auth.busy}
      onClick={()=>auth.refresh(()=>go({page:'courses'}))}><BookOpen/>我的课程</button>
    <button type="button" onClick={()=>go({page:'schedule'})}><CalendarDays/>我的课表</button>
    <button type="button" onClick={()=>go({page:'create'})}><Plus/>创建课程</button>
    <button type="button" aria-label="我的资料" aria-describedby="home-material-total"
      onClick={()=>go({page:'materials',library:'personal'})}><FolderClosed/>我的资料
      <span id="home-material-total">{count!=null && count+' 份'}</span></button>
    <button type="button" onClick={()=>go({page:'papers'})}><NotebookPen/>题库与作业</button>
    <button type="button" onClick={()=>go({page:'research'})}><FlaskConical/>实验与研学</button>
    <button type="button" onClick={()=>go({page:'assistant'})}><i className="pet"/>小铃</button>
  </section>;
}

export default function DesktopTeacher({auth,go,selectedId,select,studio,onPending,pickerChanged}: Props) {
  const agenda=useAgenda(auth,selectedId);
  const summary=useAcademic<Summary>(auth,'/grades/summary',{dashboard:true});
  const selected=agenda.groups.find(g=>g.id===selectedId) ??
    (selectedId && (agenda.loading || agenda.error) ? undefined : agenda.groups[0]);
  useLayoutEffect(()=>{onPending(summary.data?.pending);},[onPending,summary.data]);
  return <div className="edu-board pc-teacher-home">
    <section className="pc-lead">
      <DesktopRibbon/>
      <DesktopTeach {...{auth,go,selected,select,pickerChanged}} groups={agenda.groups} more={agenda.more} pendingOnly={agenda.pendingOnly}
        loadMore={agenda.loadMore} loading={agenda.loading} error={agenda.error} reload={agenda.reload}/>
    </section>
    <Agenda {...{agenda,go,studio}}/>
    <Grading {...{summary,studio,go}}/>
    <Tools {...{go,auth}} count={summary.data?.personalMaterials}/>
  </div>;
}
