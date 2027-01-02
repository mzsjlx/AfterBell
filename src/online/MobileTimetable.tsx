import type {ReactNode} from 'react';
import {ChevronDown,ChevronLeft,ChevronRight,LayoutGrid,List} from 'lucide-react';
import {dayNames,timeText,type Group,type Term,type Route,type Navigate} from './study';
import {schoolClock,weekday,monthDay,scheduledOn,shiftDay} from './student-schedule';
import {weekDays,weekIndex,weeksOf,mondayAt,stackClasses,periodNumber,periodText,axisFor} from './timetable';
import './mobile-timetable.css';

type View={route:Route; go:Navigate};
const hours=(g:Group)=>timeText(g.startMin)+'–'+timeText(g.endMin);
const selectedDay=(term:Term,date:string)=>date<term.startsOn?term.startsOn:date>term.endsOn?term.endsOn:date;

export function WeekTools({route,go,term}:View & {term?:Term}) {
  const today=schoolClock().today;
  const list=route.courseView==='list';
  return <div className="tt-tools">
    {term && (!term.current || weekIndex(term,route.courseDay||today)!==weekIndex(term,today)) &&
      <button type="button" onClick={()=>go({...route,termId:term.current?route.termId:undefined,courseDay:undefined},true)}>本周</button>}
    <button type="button" aria-label={list?'课表网格':'课表列表'} onClick={()=>go({...route,courseView:list?'week':'list'},true)}>
      {list?<LayoutGrid size={18}/>:<List size={20}/>}
    </button>
  </div>;
}

type Props=View & {term:Term;rows:Group[];emptyAction:ReactNode;coverIndex:(g:Group)=>number;renderList:(g:Group,visit:()=>void)=>ReactNode};
export function Timetable({term,rows,route,go,coverIndex,renderList,emptyAction}:Props) {
  const today=schoolClock().today;
  const index=weekIndex(term,selectedDay(term,route.courseDay||today));
  const weeks=weeksOf(term);
  const change=(i:number)=>go({...route,courseDay:selectedDay(term,mondayAt(term,i))},true);
  const days=weekDays(term,index,rows);
  const classes=days.flatMap(d=>d.items);
  const axis=axisFor(classes);
  const open=(g:Group,date:string)=>go({page:'detail',groupId:g.id,courseDay:date,scheduleTerm:term});
  const next=rows.length && !classes.length ? weeks.find(i=>i>index && weekDays(term,i,rows).some(d=>d.items.length)) : undefined;
  return <section className="tt" data-list={route.courseView==='list'} aria-label="每周课表">
    <div className="tt-picker">
      <button type="button" aria-label="上一周" disabled={index===0} onClick={()=>change(index-1)}><ChevronLeft size={19}/></button>
      <label>第 {index+1} 周<ChevronDown size={15}/>
        <select aria-label="选择周次" value={index+1} onChange={e=>change(Number(e.target.value)-1)}>
          {weeks.map(i=>{
            const first=mondayAt(term,i);
            return <option key={i} value={i+1}>第 {i+1} 周　{first.slice(5)} 至 {shiftDay(first,6).slice(5)}</option>;
          })}
        </select>
      </label>
      <button type="button" aria-label="下一周" disabled={index===weeks.length-1} onClick={()=>change(index+1)}><ChevronRight size={19}/></button>
    </div>
    {route.courseView!=='list' ? <>
      <div className="tt-head">
        <span aria-hidden="true">节</span>
        {days.map(({date},i)=><time key={date} className="tt-date" dateTime={date} aria-current={date===today?'date':undefined}
          data-out={date<term.startsOn || date>term.endsOn}>
          <b>{dayNames[i+1]}</b><span>{date.slice(5).replace('-','/')}</span>
        </time>)}
      </div>
      <div className="tt-grid">
        {axis.map((hour,row)=><div className="tt-band" key={hour} style={{gridRow:row+1}} title={'参考时间 '+timeText(hour*60)}>
          <span>{periodNumber(hour) || hour+'时'}</span>
        </div>)}
        {days.map(({date,items},i)=><div key={date} className="mc-day tt-column">
          <div aria-hidden="true" className="tt-track" data-today={date===today} data-out={date<term.startsOn || date>term.endsOn}
            style={{gridColumn:i+2,gridRow:'1 / '+(axis.length+1)}}/>
          {stackClasses(items,axis).map(({start,end,groups})=><div className="tt-stack" key={start}
            style={{gridColumn:i+2,gridRow:start+' / '+end}}>
            {groups.map(g=><button type="button" className="tt-course" key={g.id} data-tint={coverIndex(g)}
              aria-label={g.name+' · '+g.groupName} aria-description={date+' '+hours(g)+' '+g.room}
              title={g.name+' '+g.groupName+' '+hours(g)+' '+g.room} onClick={()=>open(g,date)}>
              <strong data-four={/^[\u3400-\u9fff]{4}$/.test(g.name)}>{g.name}</strong><span>{g.room||timeText(g.startMin)}</span>
            </button>)}
          </div>)}
        </div>)}
      </div>
    </> : days.map(({date,items},i)=>!!items.length &&
      <section className="mc-day" key={date}>
        <h3>{dayNames[i+1]}　{monthDay(date)}</h3>
        {items.map(g=>renderList(g,()=>open(g,date)))}
      </section>)}
    {!classes.length && <div className="tt-free" role="status">
      <strong>{rows.length?'这周没有排课':'本学期暂无课程'}</strong>
      {!rows.length && emptyAction}
      {next!==undefined && <button type="button" onClick={()=>change(next)}>查看第 {next+1} 周<ChevronRight size={15}/></button>}
    </div>}
  </section>;
}

type Session=View & {term:Term;group:Group;date:string;teacher:boolean};
export function MobilePeriodDetails({term,group:g,date,teacher,go,route}:Session) {
  const active=weekIndex(term,date);
  const weeks=weeksOf(term).flatMap(i=>{
    const day=weekDays(term,i,[g]).find(d=>d.items.length)?.date;
    return day?[{i,day}]:[];
  });
  const planned=g.termId===term.id && g.status==='approved' && scheduledOn(g,date,term);
  const periods=periodText(g);
  const lessonTitle=g.lectureOn===date && [g.lectureNo && '第 '+g.lectureNo+' 讲',g.lectureTitle].filter(Boolean).join('　');
  return <section className="mc tt-detail">
    <div className="tt-subject"><span>{term.name}</span>
      <h2>{g.name}</h2>
      <p>{g.groupName}</p>
    </div>
    {!planned ? <p role="status">这节课的安排已变更，请返回课表确认。</p> : <>
      <dl>
        <div><dt>教室</dt><dd>{g.room||'待定'}</dd></div>
        <div><dt>日期</dt><dd>{monthDay(date)}　{dayNames[weekday(date)]}</dd></div>
        {periods && <div><dt>参考节次</dt><dd>{periods}</dd></div>}
        <div><dt>时间</dt><dd>{hours(g)}</dd></div>
        {lessonTitle && <div><dt>本讲</dt><dd>{lessonTitle}</dd></div>}
        <div><dt>教师</dt><dd>{g.teacherNames.join('、')||'待定'}</dd></div>
        <div><dt>班级人数</dt><dd>{teacher ?
          <button type="button" onClick={()=>go({page:'roster',groupId:g.id})}>{g.memberCount} 人<ChevronRight size={16}/></button>
          : g.memberCount+' 人'}</dd></div>
      </dl>
      <div className="tt-weeks" role="group" aria-label="上课周次">
        <h3>上课周次</h3>
        <div>{weeks.map(({i,day})=><button type="button" key={i} aria-label={'第 '+(i+1)+' 周'}
          aria-pressed={i===active} onClick={()=>{if(i!==active) go({...route,courseDay:day},true);}}>{i+1}</button>)}</div>
      </div>
    </>}
    <button type="button" className="tt-open" onClick={()=>go({page:'detail',groupId:g.id})}>进入课程</button>
  </section>;
}
