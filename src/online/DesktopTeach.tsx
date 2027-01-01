import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, RefreshCw, UsersRound, X } from 'lucide-react';
import type { Controls } from './auth';
import { useLessons, type Lesson, type LessonSummary } from './lesson';
import { errorText, lectureText, timeText, useAcademic, useMutation, type Group, type Navigate } from './study';
import './desktop-teach.css';

type Props = {
  pickerChanged: (open:boolean)=>void;
  auth: Controls; go: Navigate; groups: Group[]; selected?: Group; select: (id:string)=>void;
  pendingOnly: boolean; more: boolean; loadMore: ()=>void; loading: boolean; error?: string; reload: ()=>void;
};
type Picker = 'groups' | 'combined' | 'live';
const day = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai'});
const label = (group: Pick<Group,'name'|'groupName'>) => group.name+' · '+group.groupName;
const names = (lesson: LessonSummary) => lesson.groups.map(g=>g.groupName).join('、');

function when(group: Group) {
  const date = group.nextOn;
  if (!date) return '暂无排课';
  const [,month,d] = date.split('-');
  return (date===day.format(new Date()) ? '' : Number(month)+'月'+Number(d)+'日 ')+timeText(group.startMin);
}

// Changing the teaching group cancels old reads and discards only the old group's combined selection.
export function DesktopTeach(props: Props) {
  return <TeachCard key={props.selected?.id} {...props}/>;
}

function TeachCard({auth,go,pickerChanged,groups,selected,select,more,pendingOnly,loadMore,loading,error,reload}:Props) {
  const detail=useAcademic<Group>(auth,'detail',{groupId:selected?.id},!!selected);
  const live=useLessons(auth);
  const {write,saving}=useMutation(auth);
  const [picker,open]=useState<Picker>();
  const [extra,choose]=useState<string[]>([]);
  const [failed,report]=useState('');
  const dialog=useRef<HTMLDialogElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const group=detail.data;
  const ready=group?.status==='approved' && group.termCurrent && group.id===selected?.id;
  const known=!!live.list && !live.error && !live.offline;
  const rooms=known ? live.list!.items : [];
  const current=rooms.find(item=>item.groups.some(g=>g.id===group?.id));
  const multiple=rooms.length>1;
  const ongoing=new Set(rooms.flatMap(item=>item.groups.map(g=>g.id)));
  const siblings=groups.filter(g=>g.offeringId===group?.offeringId && g.id!==group?.id && g.termCurrent && g.status==='approved');
  const selectedExtras=siblings.filter(g=>extra.includes(g.id) && !ongoing.has(g.id));
  const busy=saving || auth.busy;
  const combined=picker==='combined';
  const active=picker==='live';
  const title=active?'选择进行中的课堂':combined?'合班上课':'选择授课班级';
  const problem=detail.error || error || live.error || (live.offline && '课堂连接中断');
  const waiting=loading || !live.list || (!!selected && !group);

  useLayoutEffect(()=>{
    if (!picker) return;
    const panel=dialog.current!;
    panel.showModal();
    pickerChanged(true);
    // Anchor the picker to the class name, keeping the list scrollable on short screens.
    function position() {
      const target=trigger.current?.getBoundingClientRect();
      if (!target) return;
      panel.style.left=Math.max(16,Math.min(target.left,innerWidth-panel.offsetWidth-16))+'px';
      panel.style.top=Math.max(16,Math.min(target.bottom+6,innerHeight-panel.offsetHeight-16))+'px';
    }
    position();
    const observer=new ResizeObserver(position);
    observer.observe(panel);
    window.addEventListener('resize',position);
    return ()=>{
      observer.disconnect();
      window.removeEventListener('resize',position);
      panel.close();
      pickerChanged(false);
    };
  },[picker,pickerChanged]);

  function retry() {
    report('');
    detail.reload();
    live.reload();
    if (error) reload();
  }
  function resume(lesson:LessonSummary) {
    if (busy || !known) return;
    open(undefined);
    if (!lesson.groups.some(g=>g.id===selected?.id)) select(lesson.groups[0].id);
    go({page:'lesson',lessonId:lesson.id});
  }
  function start() {
    if (busy || !ready || problem || !known || current || waiting) return;
    if (combined && (!extra.length || selectedExtras.length!==extra.length)) return;
    const groupIds=combined?[group.id,...extra]:[group.id];
    report('');
    write<Lesson>('/lessons/start',{groupIds},lesson=>go({page:'lesson',lessonId:lesson.id}),reason=>{
      // Recheck live classrooms before retrying a response that may have been lost.
      report(errorText(reason));
      live.reload();
      detail.reload();
    });
  }

  const canResume=!!current || !ready && !!rooms.length;
  const action=problem?'重试连接':saving?'开课中':waiting?'正在加载':
    canResume ? multiple?'选择课堂':'回到课堂' :
    ready?'开始上课':more?'查看更多班级':'我的课程';
  function launch() {
    if (problem) return retry();
    if (canResume) return multiple?open('live'):resume(current ?? rooms[0]);
    if (ready) return start();
    if (more) return loadMore();
    go({page:'courses'});
  }
  const course=current?.groups[0].name ?? group?.name;
  const name=current ? names(current) : ready ? group.groupName : problem?'授课信息未更新':waiting?'正在加载…':pendingOnly?'任教待审核':'暂无班级';
  // A future lecture does not describe a session that has already started.
  const topic=group && (!current || day.format(new Date(current.startedAt))===group.nextOn) ? lectureText(group) : '';
  const meta=group && [topic,group.room,(current?.total ?? group.memberCount)+' 人'].filter(Boolean).join('　·　');
  return <>
    <div className="pc-teach" data-teach-group={group?.id}>
      {ready && <p title={course}>
        {current?'授课中':when(group)}　·　{course}
      </p>}
      {ready ? <button type="button" ref={trigger} className="pc-teach-pick" aria-label="切换授课班级"
        disabled={busy} aria-haspopup="dialog" aria-expanded={!!picker}
        onClick={()=>{choose([]);open('groups');}}>
        <span title={name}>{name}</span><ChevronDown/>
      </button> : <h2>{name}</h2>}
      {ready && <p title={meta}>{meta}</p>}
      <button type="button" className="pc-teach-action" disabled={busy || !problem && waiting} onClick={launch}>
        {action}{problem?<RefreshCw/>:<ArrowRight/>}
      </button>
      {!current && ready && !!rooms.length && <button type="button" className="pc-teach-live"
        disabled={busy} onClick={()=>multiple?open('live'):resume(rooms[0])}>
        {multiple?'选择课堂':'回到课堂'} · {multiple?rooms.length+' 堂':names(rooms[0])}
      </button>}
      {(problem || failed) && !picker && <small role="status">{problem || failed}</small>}
    </div>
    {picker && <dialog ref={dialog} className="pc-teach-panel" aria-label={title}
      onCancel={event=>{event.preventDefault(); if (!saving) open(undefined);}}
      onClick={event=>{if (!saving && event.target===event.currentTarget) open(undefined);}}>
      <div>
        <header><strong>{title}</strong>
          <button type="button" aria-label="关闭" disabled={saving} onClick={()=>open(undefined)}><X size={18}/></button>
        </header>
        <div className="pc-teach-list">
          {active ? rooms.map(item=>
            <button key={item.id} type="button" disabled={busy} onClick={()=>resume(item)}>
              <span>{item.groups[0].name} · {names(item)}<small>{item.present} / {item.total} 人已到</small></span><ArrowRight size={16}/>
            </button>
          ) : combined && group ? [group,...siblings].map(item=>{
            const self=item.id===group.id;
            const marked=self || extra.includes(item.id);
            return <label key={item.id}>
              <input type="checkbox" checked={marked} disabled={busy || self || ongoing.has(item.id) || !marked && extra.length>=19}
                onChange={e=>choose(e.target.checked?[...extra,item.id]:extra.filter(id=>id!==item.id))}/>
              <span>{item.groupName}<small>{ongoing.has(item.id)?'授课中':item.memberCount+' 人'}</small></span>
            </label>;
          }) : !combined && groups.map(item=>
            <button key={item.id} type="button" aria-label={label(item)} aria-pressed={item.id===selected?.id} disabled={busy}
              onClick={()=>{open(undefined);select(item.id);}}>
              <span>{item.groupName}<small>{item.name} · {ongoing.has(item.id)?'授课中':when(item)} · {item.memberCount} 人</small></span>
              {item.id===selected?.id && <Check size={18}/>}
            </button>
          )}
          {!active && more && !error && <button type="button" disabled={loading || busy} onClick={loadMore}>
            {loading?'正在加载…':'查看更多班级'}
          </button>}
          {active && known && !rooms.length && <p>暂无进行中的课堂</p>}
          {problem && <button type="button" disabled={busy} onClick={retry}>重试连接</button>}
          {(problem || failed) && <small role="status">{problem || failed}</small>}
        </div>
        {!active && ready && !current && (combined || siblings.length>0 || more) &&
          <button className="pc-teach-combine" type="button"
            disabled={busy || !known || !!problem || combined && (waiting || !extra.length || selectedExtras.length!==extra.length)}
            onClick={()=>combined?start():open('combined')}>
            <UsersRound size={18}/>{combined?'开始上课 · '+(1+extra.length)+' 个班':'合班上课'}
          </button>}
      </div>
    </dialog>}
  </>;
}
