import {useState, type Dispatch, type SetStateAction} from 'react';
import {
  ArrowRight, ArrowUpRight, BookOpen, CalendarDays, ChartNoAxesCombined, ChevronLeft, ChevronRight,
  FlaskConical, History, Library, LibraryBig, NotebookPen, Plus, Radio, RefreshCw,
} from 'lucide-react';
import type {Controls} from './auth';
import type {LessonList} from './lesson';
import {dayNames, lectureText, timeText, useAcademic, type Group, type Navigate} from './study';
import {monthDay, nextClass, scheduledOn, shiftDay, useSchoolSchedule, weekday} from './student-schedule';
import {useStudentLive} from './student-live';
import {DesktopRibbon} from './DesktopRibbon';
import {StudentFeed, useStudentFeed} from './DesktopStudentFeed';
import './desktop-student.css';

export type StudyHomeState = {
  day?:string; slide?:number; activeId?:string; sunnyList?:boolean; studioList?:boolean;
};
type Props = {auth:Controls; go:Navigate; studio:boolean; state:StudyHomeState; change:Dispatch<SetStateAction<StudyHomeState>>};
type Live = ReturnType<typeof useStudentLive>;
type Schedule = ReturnType<typeof useSchoolSchedule>;
const compare=(a:Group,b:Group)=>a.startMin-b.startMin || a.name.localeCompare(b.name,'zh-CN');
const label=(g:Group)=>g.name+' · '+g.groupName;
const groupInfo=(g:Group,day?:string)=>[day && day===g.lectureOn?lectureText({...g,nextOn:day}):'',g.room].filter(Boolean).join('　·　') || g.groupName;

function Calendar({go,studio,day,choose,schedule,slots,live}:Pick<Props,'go'|'studio'> & {
  day:string; choose:(day:string)=>void; schedule:Schedule; slots:Group[]; live:Live;
}) {
  const [expanded,toggle]=useState(false);
  const {school,error,today,reload}=schedule;
  const monday=shiftDay(day,1-weekday(day));
  const title=monthDay(day)+'　'+dayNames[weekday(day)];
  return <section className="pc-agenda" aria-label="课程日历">
    <div className="pc-heading">
      <h2><button type="button" title="完整课表" onClick={()=>go({page:'schedule'})}>
        {day===today?'今日课表':'课程日历'}{studio && <ChevronRight/>}
      </button></h2>
      <button type="button" className="pc-date" aria-label={studio?'选择日期':'回到今天'}
        title={studio?title:'回到今天'} aria-expanded={studio?expanded:undefined}
        onClick={()=>studio?toggle(!expanded):choose(today)}>
        <CalendarDays/>{(!studio || day!==today) && <time dateTime={day}>{studio?monthDay(day):title}</time>}
      </button>
    </div>
    {(!studio || expanded) && <div className="pc-week">
      <button type="button" aria-label="上一周" onClick={()=>choose(shiftDay(day,-7))}><ChevronLeft/></button>
      {Array.from('一二三四五六日',(text,i)=>{
        const key=shiftDay(monday,i);
        return <button type="button" key={key} aria-label={key} aria-pressed={day===key}
          aria-current={key===today?'date':undefined} onClick={()=>{choose(key);toggle(false);}}>
          {text}<b>{Number(key.slice(-2))}</b>
        </button>;
      })}
      <button type="button" aria-label="下一周" onClick={()=>choose(shiftDay(day,7))}><ChevronRight/></button>
    </div>}
    {studio && expanded && day!==today && <button type="button" className="pc-today"
      onClick={()=>{choose(today);toggle(false);}}>回到今天</button>}
    <div className="pc-timeline">
      {error?<button type="button" className="pc-refresh" onClick={reload}>课表未更新 · 重试</button>:
        !school?<p role="status">正在读取课表…</p>:!slots.length?<p>当天没有排课</p>:
        slots.map(g=>{
          const room=day===today ? live.roomFor(g.id) : undefined;
          const duplicate=slots.some(other=>other.name===g.name && g.id!==other.id);
          return <button key={g.id} data-group={g.id} type="button" aria-label={label(g)}
            title={[label(g),groupInfo(g,day)].join(' · ')}
            onClick={()=>room?live.enter(room):go({page:'detail',groupId:g.id})}>
            <time dateTime={day+'T'+timeText(g.startMin)+'+08:00'}>{timeText(g.startMin)}</time>
            <strong>{g.name}{duplicate && ' · '+g.groupName}</strong>
            {(!studio || room) && <span>{room?'授课中':g.room}</span>}
          </button>;
        })}
    </div>
  </section>;
}

// The original desktop book cover motifs follow shelf order, independent of the subject.
const decoration = [
  'M0 108H36V96H64V66H140', 'M0 84Q18 118 37 56T79 44T116 74T140 60',
  'M0 100H38V70H60V92H84V66H140', 'M9 130Q14 40 140 19',
];
function Cover({index,title,subtitle}:{index:number;title?:string;subtitle?:string}) {
  return <div aria-hidden="true" className={'pc-cover pc-cover-'+index}>
    {title && <strong>{title}</strong>}{subtitle && <small>{subtitle}</small>}
    <svg viewBox="0 0 140 130" preserveAspectRatio="none">
      <path d="M0 80Q44 68 68 40T140 10V130H0Z" fill="currentColor" opacity=".24"/>
      <path d="M0 52C52 42 78 96 140 23V130H0Z" fill="currentColor" opacity=".29"/>
      <path d="M0 110Q60 86 85 67T140 66V130H0Z" fill="currentColor" opacity=".38"/>
      <path d={decoration[index]} fill="none" stroke="white" strokeWidth="1.5"/>
    </svg>
  </div>;
}

function Shelf({groups,list,setList,go,studio,ready,all}:Pick<Props,'go'|'studio'> & {
  groups:Group[]; list:boolean; setList:(value:boolean)=>void; ready:boolean; all:()=>void;
}) {
  const books=groups.slice(0,4);
  const ordered=list ? [...books].sort((a,b)=>{
    if (!a.nextOn || !b.nextOn) return Number(!!b.nextOn)-Number(!!a.nextOn) || compare(a,b);
    return a.nextOn.localeCompare(b.nextOn) || compare(a,b);
  }) : books;
  return <section className="pc-shelf" aria-label="我的课程">
    <div className="pc-heading">
      <h2><button type="button" aria-label="查看全部课程" title="查看全部课程" onClick={all}>我的课程</button></h2>
      <div className="pc-modes">
        <button type="button" aria-label="书架" title="书架" aria-pressed={!list} onClick={()=>setList(false)}>
          <LibraryBig/>{!studio && '书架'}</button>
        <button type="button" aria-label="课表" title="课表" aria-pressed={list} onClick={()=>setList(true)}>
          <CalendarDays/>{!studio && '课表'}</button>
      </div>
    </div>
    {ready && !groups.length && <p>这学期还没有课程</p>}
    <div className={list?'pc-course-list':'pc-books'}>
      {ordered.map(g=>{
        const duplicate=groups.some(other=>other.id!==g.id && g.name===other.name);
        const when=g.nextOn ? monthDay(g.nextOn)+' '+timeText(g.startMin) : '暂无排课';
        const info=[duplicate && g.groupName,when,g.room].filter(Boolean).join(' · ');
        return <button type="button" key={g.id} data-group={g.id} title={label(g)+' · '+info} aria-label={label(g)}
          onClick={()=>go({page:'detail',groupId:g.id})}>
          <Cover index={books.indexOf(g)} title={list?undefined:g.name} subtitle={!list && duplicate?g.groupName:undefined}/>
          {list && <><span><strong>{g.name}</strong>{(!studio || duplicate) && <small>{info}</small>}</span>
            <ChevronRight size={17}/></>}
        </button>;
      })}
    </div>
    {groups.length>4 && <button type="button" className="pc-more-books" onClick={all}>
      全部课程 · {groups.length}<ChevronRight size={16}/></button>}
  </section>;
}

function StudentHero({auth,go,studio,state,change,live,feed,schedule,slots}:Props & {
  live:Live; feed:ReturnType<typeof useStudentFeed>; schedule:Schedule; slots:Group[];
}) {
  const {today,minute,school,error,reload}=schedule;
  const {active}=live;
  const index=active || studio ? 0 : state.slide??0;
  const history=useAcademic<LessonList>(auth,'/lessons/list',{history:true,journal:true,limit:1},index===2);
  const next=school && nextClass(school,today,minute);
  const slot=state.day && slots.length ? {group:slots[0],day:state.day} : next;
  const group=slot?.group;
  const session=active?.groups[0];
  const enrolled=school?.groups.find(g=>active?.groups.some(room=>room.id===g.id));
  const date=slot?.day;
  const scheduled=group && date && (date>today || date===today && group.endMin>minute);
  const current=active && session ? {
    hint:live.status, title:session.name,
    text:enrolled?groupInfo(enrolled,today):[session.groupName,session.room].filter(Boolean).join(' · '),
    action:live.signed?'回到课堂':'进入课堂', run:()=>live.enter(active),
  } : group && date ? {
    hint:(date===today ? (minute<group.startMin?'下节课':'今日课程') : monthDay(date))+
      (studio?'　·　':'　')+timeText(group.startMin),
    title:group.name,text:groupInfo(group,date),
    action:scheduled?'进入课堂':'课程详情',run:()=>go({page:'detail',groupId:group.id}),
  } : {
    hint:school?.term?.name??'',title:error?'课表未更新':!school?'正在读取课表':'本学期暂无排课',
    text:error||'',action:error?'重新加载':'查看课程',run:error?reload:()=>go({page:'courses'}),
  };
  const slides=[
    current,
    {hint:feed.pending==null?'学习动态':feed.pending+' 份未完成',title:'我的作业',
      text:feed.first??'回看作业与批阅',action:'查看作业',run:()=>go({page:'papers'})},
    {hint:history.data?history.data.total+' 节课':'课堂记录',title:'往期小结',
      text:history.data?.items[0]?.groups[0]?.name??'',action:'查看小结',run:()=>go({page:'history'})},
  ];
  const panel=slides[index];
  const Arrow=studio?ArrowUpRight:ArrowRight;
  const empty=school && !school.groups.length && !active;
  return <section className={'pc-lead'+(empty?' pc-no-courses':'')} aria-label="课程与课堂">
    {empty ? <>
      <i className="pet" aria-hidden="true"/>
      <h2>这学期还没有课程</h2>
      <div>
        <button type="button" onClick={reload}><RefreshCw size={17}/>刷新</button>
        <button type="button" className="pc-student-action" onClick={()=>go({page:'enroll'})}>加入课程<Arrow/></button>
      </div>
    </> : <>
      <DesktopRibbon/>
      <div className="pc-lead-text">
        <p>{panel.hint}</p>
        <h2 title={panel.title}>{panel.title}</h2>
        <p title={panel.text}>{panel.text}</p>
        <button type="button" className="pc-student-action" onClick={panel.run} disabled={auth.busy || !school && !error && !active}>
          {panel.action}<Arrow/>
        </button>
        {live.disconnected && <button type="button" className="pc-reconnect" onClick={live.reload}>课堂连接中断 · 重试</button>}
      </div>
      {!studio && !active && school && <div className="pc-dots">
        {slides.map((item,i)=><button type="button" key={i} aria-label={'切换至'+item.title}
          aria-pressed={index===i} onClick={()=>change(prev=>({...prev,slide:i}))}/>)}
      </div>}
    </>}
  </section>;
}

export default function DesktopStudent(props:Props) {
  const {auth,go,studio,state,change}=props;
  const schedule=useSchoolSchedule(auth);
  const {school,today}=schedule;
  const groups=school?.groups??[];
  const live=useStudentLive(auth,go,state.activeId);
  const feed=useStudentFeed(auth);
  const day=state.day??today;
  const slots=groups.filter(g=>scheduledOn(g,day,school?.term)).sort(compare);
  const mode=studio?'studioList':'sunnyList';
  const list=state[mode]??studio;
  const selectDay=(date:string)=>change(prev=>({...prev,day:date===today?undefined:date,slide:0}));
  const all=()=>{if(!auth.busy) auth.refresh(()=>go({page:'courses'}));};
  return <div className="edu-board pc-student-home">
    <div className="pc-top">
      <StudentHero {...props} {...{schedule,slots,live,feed}}/>
      <Calendar {...{go,studio,schedule,slots,day,live}} choose={selectDay}/>
    </div>
    <div className="pc-bottom">
      <Shelf {...{go,studio,list,groups,all}} ready={!!school} setList={value=>change(prev=>({...prev,[mode]:value}))}/>
      <StudentFeed {...{feed,go,studio}}/>
    </div>
    {live.active && <div className="pc-student-live ls-float">
      {live.rooms.length>1 && <select aria-label="选择进行中的课堂" value={live.active.id}
        onChange={e=>{const activeId=e.target.value;change(prev=>({...prev,activeId}));}}>
        {live.rooms.map(room=><option key={room.id} value={room.id}>
          {room.groups[0].name} · {room.groups.map(g=>g.groupName).join('、')}
        </option>)}
      </select>}
      <button type="button" aria-label="回到课堂" onClick={()=>live.active && live.enter(live.active)}>
        <Radio size={19}/><span>{live.rooms.length===1 && live.active.groups[0].name+' · '}{live.status}</span>
        {live.action}<ChevronRight size={16}/>
      </button>
    </div>}
    <section className="pc-study-tools" aria-label="学习工具">
      <button type="button" onClick={all}><BookOpen/>全部课程</button>
      <button type="button" onClick={()=>go({page:'schedule'})}><CalendarDays/>我的课表</button>
      {(!school || !!groups.length || live.active) && <button type="button" onClick={()=>go({page:'enroll'})}><Plus/>加入课程</button>}
      <button type="button" onClick={()=>go({page:'papers'})}><NotebookPen/>我的作业</button>
      <button type="button" onClick={()=>go({page:'materials',library:'school'})}><Library/>资料库</button>
      <button type="button" onClick={()=>go({page:'ledger'})}><ChartNoAxesCombined/>学习情况</button>
      <button type="button" onClick={()=>go({page:'history'})}><History/>往期小结</button>
      <button type="button" onClick={()=>go({page:'research'})}><FlaskConical/>实验与研学</button>
      <button type="button" onClick={()=>go({page:'assistant'})}><i className="pet"/>小铃</button>
    </section>
  </div>;
}
