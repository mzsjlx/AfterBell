import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight, CalendarDays, ChevronRight, LockKeyhole, MessagesSquare, Plus, RefreshCw, X } from 'lucide-react';
import { type DesktopResearchProps as Props, ResearchHeader } from './DesktopResearchShell';
import { ResourceLinks, useProjectBooking } from './ResearchProjects';
import { projects, type Project } from './research-data';
import { Pager, SearchField } from './StudyTools';
import { stamp } from './MaterialTools';
import scope from '../../public/student-assets/card-topic-oscilloscope.png';
import circuit from '../../public/student-assets/card-topic-breadboard.png';
import flasks from '../../public/student-assets/card-lab-flasks.png';
import book from '../../public/student-assets/card-hero-book.png';
import notes from '../../public/student-assets/card-exam-books.png';
import './desktop-research-projects.css';

type Slot = Project['slots'][number];
type Visit = {project: Project; slot: Slot};
const category: Project['kind'][] = ['simulation','case','video','preview'];
const images = {simulation:scope,case:flasks,video:book,preview:notes};
const day = new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',timeZone:'Asia/Shanghai'});
const time = new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Shanghai'});
const dateOf = (value:string)=>day.format(new Date(value));

function Moment({slot}: {slot:Slot}) {
  const start=new Date(slot.startsAt), end=new Date(slot.endsAt);
  return <span className="prj-moment">
    <b>{day.format(start)}　{time.format(start)} – {day.format(start)!==day.format(end) && day.format(end)+' '}{time.format(end)}</b>
    <small>{slot.room}</small>
  </span>;
}

function Confirm({visit,back,...p}:Props & {visit: Visit}) {
  const {slot,project}=visit;
  const cancel=!!slot.bookingId;
  const {book,error,saving}=useProjectBooking({...p,reload:()=>{back();p.reload();}});
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const modal=ref.current!;
    const fit=()=>modal.style.setProperty('--prj-left',Math.max(0,modal.closest('.account-body')?.getBoundingClientRect().left ?? 0)+'px');
    fit();
    window.addEventListener('resize',fit);
    modal.showModal();
    return ()=>{window.removeEventListener('resize',fit);modal.close();};
  },[]);
  return <dialog className="prj-dialog" aria-labelledby="prj-action" ref={ref}
    onCancel={e=>{e.preventDefault();if(!saving)back();}}>
    <div className="prj-modal-title"><strong id="prj-action">{cancel?'取消这个预约？':'确认预约工位？'}</strong>
      <button aria-label="关闭" disabled={saving} onClick={back}><X/></button></div>
    <div className="prj-confirm-time"><CalendarDays/><Moment slot={slot}/></div>
    {!cancel && <p>{project.title} · 北京时间</p>}
    {error?<p role="alert">{error}</p>:cancel && <p>取消后，名额将重新开放。</p>}
    <div className="prj-options">
      {error && <button className="prc-link" disabled={saving} onClick={()=>{back();p.reload();}}>刷新余位</button>}
      <button className="prc-plain" disabled={saving} onClick={back}>{cancel?'保留预约':'暂不预约'}</button>
      <button className={'prc-primary'+(cancel?' prj-cancel':'')} disabled={saving}
        onClick={()=>book(slot,project.title,true)}>{cancel?'取消预约':'确认预约'}</button>
    </div>
  </dialog>;
}

function Schedule(p: Props & {detail?: Project}) {
  const {group,data,teacher,route,go,reload,detail}=p;
  const [visit,choose]=useState<Visit>();
  const rows=(detail?[detail]:data.projects).flatMap(project=>project.slots.map(slot=>({project,slot})))
    .filter(({slot})=>detail || route.researchOrder!=='mine' || slot.bookingId)
    .sort((a,b)=>Date.parse(a.slot.startsAt)-Date.parse(b.slot.startsAt));
  const dated=rows[0]?.slot;
  const last=rows.at(-1)?.slot;
  const range=dated && last && dateOf(dated.startsAt)!==dateOf(last.startsAt);
  const several=rows.some(({project})=>project!==rows[0].project);
  const mine=route.researchOrder==='mine';
  const list=useRef<HTMLDivElement>(null);
  useEffect(()=>{list.current?.scrollTo(0,0);choose(undefined);},[data]);
  return <section className="prj-agenda lab-roster" aria-label="工位预约">
    <div className="prj-heading"><h2>{mine && !detail?'我的预约':'工位预约'}</h2>
      <button aria-label="刷新余位" title="刷新余位" onClick={reload}><RefreshCw/></button>
      {!teacher && !detail && <button aria-pressed={mine} aria-label="我的预约" title={mine?'全部时段':'我的预约'}
        onClick={()=>go({...route,groupId:group.id,offset:0,researchOrder:mine?undefined:'mine'},true)}><CalendarDays/></button>}
    </div>
    <small className="prj-period">{dated && <>{dateOf(dated.startsAt)}{range?' – '+dateOf(last.startsAt):''}　·　</>}北京时间</small>
    <div ref={list} className="prj-times">
      {!rows.length && <p className="prj-no">{mine?'暂无匹配的预约':'暂无预约时段'}</p>}
      {rows.map(({slot,project})=>{
        const booked=!!slot.bookingId;
        const full=!booked && !slot.remaining;
        const blocked=slot.closed || full;
        const label=slot.closed?(booked?'已预约 · 已截止':'已截止'):booked?'取消预约':full?'已满':'预约工位';
        const caption=slot.closed?label:booked?'已预约':full?'已约满':'余 '+slot.remaining+' 位';
        const members=detail && group.canPublish && !!slot.attendees.length;
        const info=<><span className="prj-time-info" id={'prj-time-'+slot.id}>
          <Moment slot={slot}/>
          {several && <small>{project.title}</small>}
          {teacher && detail && <small>余 {slot.remaining} / {slot.capacity} 位</small>}
        </span><span className="prj-seats" data-state={booked?'reserved':blocked?'blocked':'free'}>{caption}</span>
        {blocked&&!teacher?<LockKeyhole/>:!(teacher && detail)&&<ChevronRight/>}</>;
        return <section key={slot.id} className="prj-time">
          {teacher && detail?<div className="prj-slot">{info}</div>:<button className="prj-slot"
            aria-label={teacher?'查看时段 '+slot.room+' '+stamp(slot.startsAt):label} data-slot={slot.id}
            aria-describedby={'prj-time-'+slot.id}
            title={project.title+' · '+stamp(slot.startsAt)+' · '+slot.room}
            disabled={!teacher && blocked} onClick={()=>teacher?
              go({page:'research',researchTab:'project',groupId:group.id,researchId:project.id}):choose({slot,project})}>
            {info}</button>}
          {members && <details className="rs-files"><summary>预约名单 · {slot.attendees.length} 人</summary>
            {slot.attendees.map((name,i)=><p key={i}>{name}</p>)}</details>}
        </section>;
      })}
    </div>
    <button aria-label="同问广场" className="prj-forum" onClick={()=>go({page:'research',groupId:group.id,researchTab:'questions'},true)}>
      <MessagesSquare/><b>课后同问</b><span>查看问题</span><ChevronRight/></button>
    {visit && <Confirm {...p} visit={visit} back={()=>choose(undefined)}/>}
  </section>;
}

function Projects(p:Props) {
  const {route,go,group,data}=p;
  const open=(item:Project)=>go({page:'research',groupId:group.id,researchTab:'project',researchId:item.id});
  const lead=data.projects[0];
  const list=useRef<HTMLDivElement>(null);
  useEffect(()=>{list.current?.scrollTo(0,0);},[data]);
  let simulations=0;
  return <section className="prj-main">
    {lead && <button className="prj-banner" onClick={()=>open(lead)}>
      <span><i/>{group.name}　·　{projects[lead.kind]}</span>
      <strong>{lead.kind==='simulation'?'先在仿真里试一试':lead.kind==='video'?'看看实验怎么做':lead.kind==='case'?'从案例开始探索':'课前读一读'}</strong>
      <b><span>{lead.title}</span><ArrowUpRight/></b>
    </button>}
    <div role="group" aria-label="筛选类型" className="prj-filters">
      {(['',...category] as const).map(kind=><button key={kind} aria-pressed={(route.kind||'')===kind}
        onClick={()=>go({...route,groupId:group.id,offset:0,kind:kind||undefined},true)}>{kind?projects[kind]:'全部'}</button>)}
      <SearchField route={route} go={go} label="搜索实验或项目"/>
    </div>
    <div ref={list} className="prj-projects">
      {data.projects.map(item=>{
        const badge=item.kind==='simulation' && simulations++%2?circuit:images[item.kind];
        const booked=item.slots.filter(s=>s.bookingId).length;
        const duration=item.body.match(/^\s*(\d+\s*分钟|\d{1,2}:\d{2})(?=\s|·|$)/)?.[1];
        const extra=item.expired?'资源已失效':duration || (item.attached?'预习资料':item.slots.length?item.slots.length+' 个时段':'');
        return <button key={item.id} onClick={()=>open(item)} data-project={item.id}
          aria-label={'查看项目 '+item.title} title={item.title}>
          <img alt="" src={badge}/>
          <span><b>{item.title}</b><small>{projects[item.kind]}{extra && '　·　'+extra}{!!booked && '　·　已预约 '+booked+' 场'}</small></span>
          <ArrowUpRight/>
        </button>;
      })}
      {!lead && <div className="prj-no">
        <p>{route.researchOrder==='mine'?'暂无匹配的预约':'暂无匹配的研学项目'}</p>
        {(route.kind || route.q || route.researchOrder) && <button className="prc-link" onClick={()=>
          go({page:'research',researchTab:'projects',groupId:group.id},true)}>清除筛选</button>}
      </div>}
    </div>
    <Pager route={route} go={go} total={data.total}/>
  </section>;
}

export function DesktopResearchProjects(p:Props) {
  const {group,go,route,back,data}=p;
  const detail=route.researchTab==='project';
  const item=detail?data.projects.find(a=>a.id===route.researchId):undefined;
  const actions=group.canPublish && !detail?<button className="prc-primary" onClick={()=>
    go({page:'research',researchTab:'create',groupId:group.id})}><Plus/>新建项目</button>:undefined;
  return <>
    <ResearchHeader {...p} parent={detail?'实验与研学':'我的课程'} title={detail?'项目详情':'实验与研学'} onBack={detail?back:undefined}
      select={!detail} actions={actions}/>
    <div className={'prj-desk'+(detail?' prj-detail':'')}>
      {!detail?<Projects {...p}/>:item?<section className="prj-read lab-project">
        <small>{projects[item.kind]}　·　{group.name}</small>
        <h2>{item.title}</h2>
        <p>{item.body}</p>
        {(item.linked || item.attached)?item.expired?<p role="alert">资源已失效</p>:
          <ResourceLinks {...p} item={item}/>:<small>此项目暂无附加资源</small>}
        {item.expiresAt && <small>资源截止 · {stamp(item.expiresAt)}</small>}
      </section>:<div className="prj-no">项目已不可用</div>}
      {(!detail || item) && <Schedule {...p} detail={item}/>}
    </div>
  </>;
}
