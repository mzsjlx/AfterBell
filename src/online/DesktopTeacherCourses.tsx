import { ChevronDown, ChevronRight } from 'lucide-react';
import type { Controls } from './auth';
import type { components } from './generated/api';
import { useLessons } from './lesson';
import { monthDay, schoolClock, shiftDay, weekday } from './student-schedule';
import { dayNames, lectureText, timeText, useAcademic, type Catalog, type Group, type Navigate, type Route } from './study';
import './desktop-teacher-courses.css';

type Props = { auth: Controls; route: Route; go: Navigate; data: Catalog; teacherName: string };
type Summary = components['schemas']['SummaryDto'];

// A search or a page may contain only a subset of an offering. Keep all
// totals from the server, and never combine distinct offerings by name.
function partition(groups: Group[], key: (g: Group) => string) {
  const rows = new Map<string, Group[]>();
  for (const group of groups) {
    const id = key(group);
    const list = rows.get(id);
    if (list) list.push(group);
    else rows.set(id, [group]);
  }
  return Array.from(rows.values());
}

function Volume({data, teacherName, go}: Pick<Props, 'data' | 'teacherName' | 'go'>) {
  const {name, code, termId} = data.items[0];
  return <section className="pc-tc-cover">
    <div className="pc-tc-volume" title={name+' · '+code}>
      <svg viewBox="0 0 400 580" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 260 Q85 190 126 216 T240 205 T400 170 V580 H0Z" fill="#c4e0ff"/>
        <path d="M0 267 Q90 218 169 246 T295 210 T400 161 V580 H0Z" fill="#a5d0ff"/>
        <path d="M0 244 Q94 218 155 280 T284 254 T400 229 V580 H0Z" fill="#94c8ff"/>
        <path d="M10 301 C120 376 100 181 170 294 S259 104 352 215 T422 199"
          fill="none" stroke="#ffffffd4" strokeWidth="4"/>
      </svg>
      <h2 data-length={name.length>10?'long':name.length>5?'medium':'short'}>{name}</h2>
      <p title={teacherName}>{teacherName}</p>
    </div>
    <p>{data.total} 个教学班{data.people!=null && <span> · {data.people} 人</span>}</p>
    <button type="button" onClick={()=>go({page:'courses',termId,courseSearch:true},true)}>
      切换课程<ChevronDown size={19}/>
    </button>
  </section>;
}

function Day({group, today}:{group:Group; today:string}) {
  const date=group.nextOn;
  if (!date) return <h3>{group.status==='pending'?'待审核':'暂无排课'}</h3>;
  const when=date===today?'今天':date===shiftDay(today,1)?'明天':'';
  return <h3>
    <time dateTime={date}>{monthDay(date)}　{dayNames[weekday(date)]}</time>
    {when && <span>{when}</span>}
  </h3>;
}

export function DesktopTeacherCourses({auth, route, go, data, teacherName}: Props) {
  const summary=useAcademic<Summary>(auth,'/grades/summary',{byGroup:true});
  const live=useLessons(auth);
  const active=new Set(live.offline || live.error ? [] : live.list?.items.flatMap(item=>item.groups.map(g=>g.id)));
  const pending=new Map(summary.data?.classes?.map(item=>[item.groupId,item.pending]));
  const single=data.offerings===1 && !route.q && !route.courseSearch;
  const today=schoolClock().today;
  const sections=partition(data.items,single ? g=>g.nextOn || g.status : g=>g.offeringId);
  if (!data.items.length) return null;

  function slot(g: Group) {
    const date=g.nextOn;
    const time=timeText(g.startMin);
    const count=g.canPublish && g.status==='approved' && pending.get(g.id);
    const topic=g.status==='pending'?'待审核':lectureText(g) || (date?'讲次待定':'');
    const label=g.name+' · '+g.groupName;
    const day=date ? monthDay(date)+' '+dayNames[weekday(date)] : dayNames[g.weekday];
    const range=time+'–'+timeText(g.endMin);
    return <div key={g.id} className="pc-tc-row" data-group={g.id}>
      <button type="button" className="edu-card" aria-label={label} aria-describedby={'pc-tc-info-'+g.id}
        title={[label,day,range,topic,g.room].filter(Boolean).join(' · ')}
        onClick={()=>go({page:'detail',groupId:g.id})}>
        <time dateTime={date ? date+'T'+time+'+08:00' : time}>
          {time}<small>{!single || !date ? day : timeText(g.endMin)}</small>
        </time>
        <span id={'pc-tc-info-'+g.id}>
          <strong>{g.groupName}</strong>
          {topic && <small>{topic}</small>}
          <small>{g.room || '地点待定'}　·　{g.memberCount} 人</small>
        </span>
        {active.has(g.id) && <b>授课中</b>}
        {!count && <ChevronRight/>}
      </button>
      {!!count && <button type="button" className="pc-tc-pending" aria-label={g.groupName+' · 班级批阅'}
        onClick={()=>go({page:'reviews',groupId:g.id})}>{count} 份待过目<ChevronRight/></button>}
    </div>;
  }
  return <div className={'pc-tc '+(single?'pc-tc-plan':'pc-tc-catalog')}>
    {single && <Volume {...{data,teacherName,go}}/>}
    <section className="pc-tc-table" aria-label={single?'授课安排':'教学班列表'}>
      <div className="pc-tc-head">
        {single ? <h2>授课安排</h2> : <p>
          {route.q?'搜索结果':'全部课程'}<span>{data.offerings} 门课程 · {data.total} 个教学班</span>
        </p>}
        <button type="button" onClick={()=>go({page:'reviews'})}>全部批阅<ChevronRight/></button>
      </div>
      {summary.error && <button type="button" className="pc-tc-retry" onClick={summary.reload}>批阅进度加载失败，重试</button>}
      <div className="edu-grid">
        {sections.map(rows=>{
          const g=rows[0];
          return <section key={single ? g.nextOn || g.status : g.offeringId}>
            {single ? <Day group={g} today={today}/> : <h3>
              <strong>{g.name}<small>{g.code}</small></strong>
              <button type="button" aria-label={'查看整门课程 '+g.name} title={g.name+' · '+g.code}
                onClick={()=>go({page:'courses',termId:g.termId,offeringId:g.offeringId})}>
                查看整门课程<ChevronRight/>
              </button>
            </h3>}
            {rows.map(slot)}
          </section>;
        })}
      </div>
    </section>
  </div>;
}
