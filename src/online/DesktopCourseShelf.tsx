import {CalendarDays, ChevronLeft, ChevronRight, Clock3, MapPin} from 'lucide-react';
import {dayNames, lectureText, timeText, type Navigate, type Route, type Group, type Term} from './study';
import {monthDay, scheduledOn, schoolClock, shiftDay, weekday} from './student-schedule';
import {ShelfCover} from './ShelfCover';

type Page={rows:Group[];go:Navigate;route:Route};
const name=(g:Group)=>g.name+' · '+g.groupName;
const teachers=(g:Group)=>g.teacherNames.join('、')||'教师待定';
const hours=(g:Group)=>timeText(g.startMin)+'–'+timeText(g.endMin);
const byTime=(a:Group,b:Group)=>a.startMin-b.startMin || a.name.localeCompare(b.name,'zh-CN');

export function StudentShelf({rows,go,route,offset,limit}:Page&{offset:number;limit:number}) {
  // Stable across searches, with an individual target for each teaching group.
  const ordered=[...rows].sort((a,b)=> (a.nextOn||'9999').localeCompare(b.nextOn||'9999') || byTime(a,b));
  const visible=ordered.slice(offset,offset+limit);
  const open=(g:Group)=>go({page:'detail',groupId:g.id});
  if (!visible.length) return <div className="edu-empty">本页课程已变更
    <button type="button" onClick={()=>go({...route,offset:0},true)}>返回第一页</button></div>;
  if(route.courseView==='list') return <div className="pcc-list">
    {visible.map(g=><button type="button" key={g.id} aria-label={name(g)} onClick={()=>open(g)} data-group={g.id}>
      <ShelfCover group={g} mini/>
      <span><strong>{g.name}</strong><small>{g.groupName} · {g.code}</small></span>
      <span>{teachers(g)}<small>{g.termName}</small></span>
      <span>{g.nextOn?monthDay(g.nextOn)+' '+hours(g):'暂无排课'}<small>{g.room||'地点待定'}</small></span>
      <ChevronRight/>
    </button>)}
  </div>;
  const counts=new Map<string,number>();
  for(const g of rows) counts.set(g.name,(counts.get(g.name)||0)+1);
  return <div className="pcc-stacks">
    {[0,4].map(from=>from<visible.length && <div className="pcc-shelf" key={from}>
      {visible.slice(from,from+4).map(g=>{
        const same=(counts.get(g.name)||0)>1;
        const meta=[g.termName,g.groupName,teachers(g),g.code,dayNames[g.weekday],hours(g),g.room].filter(Boolean).join(' · ');
        return <button type="button" key={g.id} title={g.name+' · '+meta} aria-label={name(g)}
          aria-description={meta} data-group={g.id} onClick={()=>open(g)}>
          <ShelfCover group={g} subtitle={teachers(g)}
            extra={route.courseAll ? g.termName+' · '+g.groupName : same?g.groupName+' · '+g.code:undefined}/>
        </button>;
      })}
    </div>)}
  </div>;
}

export function CourseSchedule({rows,go,route,term,teacher}:Page&{term:Term;teacher:boolean}) {
  const {today}=schoolClock();
  const clamp=(date:string)=>date<term.startsOn?term.startsOn:date>term.endsOn?term.endsOn:date;
  const day=clamp(route.courseDay||today);
  const mon=shiftDay(day,1-weekday(day));
  const days=Array.from({length:7},(_,i)=>shiftDay(mon,i));
  const isDay=route.courseView==='day';
  const change=(date:string,single=isDay)=>go({...route,courseDay:clamp(date),courseView:single?'day':'week'},true);
  const move=isDay?1:7;
  const label=isDay?'天':'周';
  const groups=days.map(date=>({date,items:rows.filter(g=>scheduledOn(g,date,term)).sort(byTime)}));
  const visible=groups.filter(d=>d.items.length && (!isDay || d.date===day));
  return <section className="pcc-calendar" aria-label="课程日程">
    <div className="pcc-week">
      <button type="button" disabled={(isDay?day:mon)<=term.startsOn} onClick={()=>change(shiftDay(day,-move))}
        aria-label={'上一'+label}><ChevronLeft/></button>
      <label title="选择日期"><CalendarDays/><input type="date" aria-label="选择日期" value={day} min={term.startsOn}
        max={term.endsOn} onChange={e=>{if(e.target.value) change(e.target.value);}}/></label>
      <button type="button" disabled={(isDay?day:days[6])>=term.endsOn} onClick={()=>change(shiftDay(day,move))}
        aria-label={'下一'+label}><ChevronRight/></button>
      {today===clamp(today) && <button type="button" onClick={()=>change(today,true)}>今天</button>}
      <div><button type="button" aria-pressed={!isDay} onClick={()=>change(day,false)}>按周</button>
        <button type="button" aria-pressed={isDay} onClick={()=>change(day,true)}>按日</button></div>
    </div>
    <div className="pcc-days">{groups.map(({date,items})=>
      <button type="button" key={date} aria-label={date} aria-pressed={date===day}
        aria-current={date===today?'date':undefined} disabled={date!==clamp(date)} onClick={()=>change(date,true)}>
        <span>{dayNames[weekday(date)]}</span><strong>{monthDay(date)}</strong>
        <i>{items.length?items.length+' 节':''}</i>
      </button>)}</div>
    {visible.length===0 && <div className="edu-empty">{isDay?'当天暂无课程':'本周暂无课程'}</div>}
    {visible.map(({date,items})=><div className="pcc-date" key={date}>
      <h2><time dateTime={date}>{monthDay(date)}　{dayNames[weekday(date)]}</time>
        {date===today && <small>今天</small>}</h2>
      {items.map(g=>{
        const title=date===g.nextOn ? lectureText(g) : '';
        return <button type="button" key={g.id} className="pcc-session" aria-label={name(g)}
          data-group={g.id} onClick={()=>go({page:'detail',groupId:g.id})}>
          <time><Clock3/>{hours(g)}</time>
          <span><strong>{g.name}</strong>{title && <small>{title}</small>}</span>
          <span>{g.groupName}<small>{teacher?g.memberCount+' 人':teachers(g)}</small></span>
          <span><MapPin/>{g.room||'地点待定'}</span>
          <ChevronRight/>
        </button>;
      })}
    </div>)}
  </section>;
}
