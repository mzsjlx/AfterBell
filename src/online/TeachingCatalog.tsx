import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { BookCoverArt } from '../components/mobile/BookCoverArt';
import type { Controls } from './auth';
import { matchesCourse, useCourseRows } from './desktop-catalog-data';
import type { components } from './generated/api';
import { useLessons } from './lesson';
import { MobileLaunch } from './MobileLaunch';
import { PaperSheet } from './MobilePaperUI';
import { Pending, SearchField } from './StudyTools';
import { lectureText, timeText, useAcademic, type Catalog, type Group, type Navigate, type Route } from './study';
import { useMobileEnd } from './useMobileEnd';
import './teaching-catalog.css';

type Props={auth:Controls;go:Navigate;route:Route;school?:string};
type Rows={groups:Group[];pending:Map<string,number>;active:Set<string>;go:Navigate};
type Tool={label:string;route:(id:string)=>Route};
const tools:Tool[]=[
  {label:'资料',route:groupId=>({page:'materials',library:'course',groupId})},
  {label:'作业',route:groupId=>({page:'papers',groupId})},
  {label:'复盘',route:groupId=>({page:'history',groupId,initialGroup:groupId})},
  {label:'成绩',route:groupId=>({page:'ledger',groupId})},
];

function Classes({groups,pending,active,go,compact=false}:Rows & {compact?:boolean}) {
  const [expanded,expand]=useState(false);
  return <>
    {(compact && !expanded ? groups.slice(0,3) : groups).map(g=>{
      const lecture=lectureText(g).replace(' · ','　');
      const count=pending.get(g.id);
      return <button key={g.id} type="button" className="tc-class" aria-label={g.name+' · '+g.groupName}
        onClick={()=>go({page:'detail',groupId:g.id})}>
        <span>
          <strong>{g.groupName}</strong>
          {!compact && g.nextOn && <time dateTime={g.nextOn}>{g.nextOn}　{timeText(g.startMin)}</time>}
          {!compact && lecture && <small>{lecture}</small>}
          {g.status==='pending' ? <em>待审核</em> : active.has(g.id) && <em>正在上课</em>}
          {!!count && <em>{count} 份待过目</em>}
        </span>
        <small>{g.memberCount} 人</small><ChevronRight size={15}/>
      </button>;
    })}
    {compact && groups.length>3 && <button type="button" className="tc-more" aria-expanded={expanded}
      onClick={()=>expand(!expanded)}>{expanded?'收起':'更多'}<ChevronDown size={16}/></button>}
  </>;
}

function Offering({auth,groups,go,pending,active,slot}:Rows & {auth:Controls;slot:HTMLElement|null}) {
  const course=groups[0];
  const approved=groups.filter(g=>g.status==='approved');
  const [tool,choose]=useState<Tool>();
  const [managing,manage]=useState(false);
  const [launch,open]=useState<Group>();
  const group=approved.find(g=>!active.has(g.id));
  // Use the service's distinct head count. A learner can attend two teaching groups.
  const {data}=useAcademic<Catalog>(auth,'catalog',{agenda:true,termId:course.termId,offeringId:course.offeringId,limit:1});
  return <>
    {slot && createPortal(<button type="button" className="tc-manage" aria-haspopup="dialog"
      onClick={()=>manage(true)}>管理</button>,slot)}
    {!!approved.length && <nav className="tc-tools" aria-label="课程工具">
      {tools.map(t=><button type="button" key={t.label}
        onClick={()=>approved.length===1?go(t.route(approved[0].id)):choose(t)}><i aria-hidden="true"/>{t.label}</button>)}
    </nav>}
    <div className="tc-heading"><h2>授课班级</h2>
      <small>{groups.length} 个班级{data?.people!=null?'　共 '+data.people+' 人':''}</small>
    </div>
    <Classes {...{groups,pending,active,go}}/>
    {group?.termCurrent && <div className="tc-start"><button type="button" className="primary"
      onClick={()=>open(group)}>开始上课</button></div>}
    {launch && <MobileLaunch {...{auth,go}} group={launch} close={()=>open(undefined)}/>}
    {tool && <PaperSheet title={tool.label+'　选择班级'} dismiss={()=>choose(undefined)}>
      {approved.map(g=><button key={g.id} className="tc-select-class" type="button"
        onClick={()=>go(tool.route(g.id))}>{g.groupName}<ChevronRight size={16}/></button>)}
    </PaperSheet>}
    {managing && <PaperSheet title="课程管理" dismiss={()=>manage(false)}>
      <button type="button" className="tc-select-class" onClick={()=>go({page:'schedule',termId:course.termId})}>
        每周课表<CalendarDays size={17}/></button>
      <button type="button" className="tc-select-class" onClick={()=>go({page:'create',termId:course.termId})}>
        创建课程<Plus size={17}/></button>
      <h3 className="tc-manage-label">管理教学班</h3>
      {groups.map(g=><button key={g.id} type="button" className="tc-select-class" onClick={()=>go({page:'detail',groupId:g.id})}>
        {g.groupName}<ChevronRight size={16}/></button>)}
    </PaperSheet>}
  </>;
}

export function TeachingCatalog({route,auth,go,school}:Props) {
  const {termId,offeringId,q,initialGroup}=route;
  const catalog=useCourseRows(auth,false,termId,!termId);
  const summary=useAcademic<components['schemas']['SummaryDto']>(auth,'/grades/summary',{byGroup:true});
  const live=useLessons(auth);
  const pending=new Map(summary.data?.classes?.map(c=>[c.groupId,c.pending]));
  const active=new Set(live.error || live.offline ? [] : live.list?.items.flatMap(l=>l.groups.map(g=>g.id)));
  const previous=useRef<{term?:string;data:Catalog}>(undefined);
  const data=catalog.data ?? (!catalog.error && previous.current?.term===termId ? previous.current?.data : undefined);
  useEffect(()=>{if(catalog.data) previous.current={data:catalog.data,term:termId};},[catalog.data,termId]);
  const search=useRef<HTMLDivElement>(null);
  const [slot,mount]=useState<HTMLElement|null>(null);
  useEffect(()=>{mount(document.getElementById('mc-teacher-action'));},[offeringId]);
  useEffect(()=>{
    if(route.courseSearch && !q && !offeringId) search.current?.querySelector('input')?.focus({preventScroll:true});
  },[!!data,route.courseSearch,q,offeringId]);
  useMobileEnd(()=>{catalog.reload();summary.reload();},!!catalog.data && !offeringId);
  const classes=new Map<string,Group[]>();
  for(const g of data?.items ?? []) {
    if(offeringId ? g.offeringId!==offeringId : !matchesCourse(g,q)) continue;
    const rows=classes.get(g.offeringId)??[];
    rows.push(g);
    classes.set(g.offeringId,rows);
  }
  const offers=[...classes.values()].sort(([a],[b])=>Number(b.termCurrent)-Number(a.termCurrent));
  const submit:Navigate=(next,replace)=>{
    if(initialGroup && next.q) {
      const [word,...rest]=next.q.split(/\s+/);
      const query=rest.join(' ')||undefined;
      if(['作业','练习','批阅','作业批阅'].includes(word)) return go({page:'reviews',q:query});
      if(['资料','课件','教材','课程资料'].includes(word)) return go({page:'materials',library:'personal',q:query});
      if(!query && ['小结','往期','往期小结','复盘','课堂复盘'].includes(word)) return go({page:'history'});
      if(!query && ['上课','课堂','签到','抢答','互动','快答'].includes(word)) return go({page:'detail',groupId:initialGroup});
    }
    go(next,replace);
  };
  const create=()=>go({page:'create',termId:termId||data?.termId||undefined});
  return <section className="mc tc" data-offering={!!offeringId}>
    {!offeringId && slot && createPortal(<button type="button" aria-label="创建课程" onClick={create}><Plus size={23}/></button>,slot)}
    {!offeringId && <>
      <div className="tc-search" ref={search}>
        <SearchField route={route} go={submit} label="搜索课程" placeholder="搜索课程或班级"/>
        {q && <button type="button" onClick={()=>go({page:'agent',q,groupId:initialGroup})}>问小铃</button>}
      </div>
      <div className="tc-filter">
        <label><select aria-label="选择学期" value={termId||''}
          onChange={e=>go({...route,termId:e.target.value||undefined,offset:0},true)}>
          <option value="">全部学期</option>
          {data?.terms.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
        </select><ChevronDown size={15}/></label>
        <button type="button" onClick={()=>go({page:'schedule',termId})}>每周课表</button>
      </div>
    </>}
    {summary.error && <Pending error={summary.error} reload={summary.reload}/>}
    {!data ? <Pending {...catalog}/> : !offers.length ?
      <div className="mc-blank"><b>{q?'没有匹配的课程':'暂无课程'}</b>
        {q ? <><div className="mc-elsewhere">
          <button type="button" onClick={()=>go({page:'reviews',q})}>查批阅</button>
          <button type="button" onClick={()=>go({page:'materials',library:'personal',q})}>查资料</button>
        </div><button type="button" onClick={()=>go({...route,q:undefined},true)}>清除筛选</button></> :
        !offeringId && <button type="button" onClick={create}>新建教学班</button>}
      </div> : offeringId ? <Offering key={offeringId} groups={offers[0]} {...{slot,pending,active,go,auth}}/> :
      <div className="tc-list">{offers.map(groups=>{
        const g=groups[0];
        const tint=[...g.code].reduce((n,c)=>n+c.charCodeAt(0),0)%4;
        return <article className="tc-card" key={g.offeringId}>
          <button type="button" className="tc-subject" aria-label={'打开课程 '+g.name}
            onClick={()=>go({page:'courses',termId:g.termId,offeringId:g.offeringId,topic:g.name})}>
            <i data-tint={tint}><BookCoverArt index={g.name.includes('电路')?0:tint} circuits={g.name.includes('电路')}/></i>
            <span><b>{g.name}</b><small>{[...new Set(groups.flatMap(row=>row.teacherNames))].join('、') || '教师待定'}</small></span>
            <ChevronRight size={17}/>
            <small>{!termId && g.termName}{!termId && school && '　'}{school}</small>
          </button>
          <Classes {...{go,pending,active,groups}} compact/>
        </article>;
      })}</div>}
  </section>;
}
