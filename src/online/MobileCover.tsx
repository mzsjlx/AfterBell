import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, ChevronRight, MapPin, Sun, X } from 'lucide-react';
import type { Controls } from './auth';
import type { components } from './generated/api';
import { dayNames, lectureText, timeText, useAcademic, type Group, type Navigate } from './study';
import { MobileLaunch } from './MobileLaunch';
import type { LessonList, useLessons } from './lesson';
import { actionable, localStamp, type MobileFeedData } from './MobileFeed';

type Live = ReturnType<typeof useLessons>;
export type Today = { day:string; slots:Group[] };
type Props = {
  auth: Controls; teacher: boolean; group: Group; go: Navigate; feed: MobileFeedData;
  today: Today; live: Live; index: number; classes: Group[]; setIndex: (value:number)=>void;
};

function Waiting({ group, close, live, go, when }: Pick<Props,'group'|'live'|'go'> & { close:()=>void; when:string }) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const box=ref.current!;
    box.showModal();
    return ()=>box.close();
  },[]);
  const current=live.list?.items.find(l=>l.groups.some(g=>g.id===group.id));
  return <dialog ref={ref} className="ms-sheet" aria-label="课堂安排"
    onCancel={e=>{e.preventDefault(); close();}} onClick={e=>{ if(e.target===e.currentTarget) close(); }}>
    <div className="ms-panel fs-wait">
      <div className="ms-head"><h2>{group.name}</h2>
        <button type="button" aria-label="关闭" onClick={close}><X size={20}/></button>
      </div>
      <div className="ms-body"><strong>{group.groupName}</strong>
        <p><CalendarDays size={17}/>{when}–{timeText(group.endMin)}</p>
        <p><MapPin size={17}/>{group.room || '地点待定'}</p>
        <p role="status">{live.error || (current?'老师已开始上课':'等待老师上课')}</p>
      </div>
      {current && !live.offline ? <button type="button" className="ms-done"
        onClick={()=>go({page:'lesson',lessonId:current.id})}>进入课堂</button> :
        <button type="button" className="ms-done" onClick={live.reload}>刷新课堂</button>}
    </div>
  </dialog>;
}

export function MobileCover({ auth, group, teacher, today, go, feed, live, index, classes, setIndex }: Props) {
  const touch=useRef<{x:number;y:number;id:number} | undefined>(undefined);
  const swiped=useRef(false);
  const [waiting,wait]=useState(false);
  const [opening,open]=useState(false);
  const groupId=group.id;
  const current=live.list?.items.find(l=>l.groups.some(g=>g.id===groupId));
  const history=useAcademic<LessonList>(auth,'/lessons/list',{groupId,history:true,limit:1},!teacher && index===2);
  const ledger=useAcademic<components['schemas']['LedgerDto']>(auth,'/grades/ledger',{groupId,limit:1},!teacher && index===3);
  const score=ledger.data?.rows[0]?.scores.total;
  const time=timeText(group.startMin);
  const usualDay=dayNames[group.weekday];
  const isToday=today.slots.some(g=>g.id===group.id);
  const date=group.nextOn && group.nextOn===group.lectureOn ? group.nextOn : undefined;
  const when=(isToday?'今天':date || usualDay)+' '+time;
  const topic=isToday && group.lectureOn!==today.day ? '' : lectureText(group);
  const place=group.room || '地点待定';
  const name=teacher ? group.groupName : group.name;
  const details=()=>go({page:'detail',groupId});
  const launch=()=>{
    if (live.error || live.offline) { live.reload(); return; }
    if (current) { go({page:'lesson',lessonId:current.id}); return; }
    if (teacher) {
      open(true);
    } else { live.reload(); wait(true); }
  };
  const firstTask=feed.tasks?.find(actionable);
  const entry=history.data?.items[0];
  const classroom=teacher ? index<classes.length : index===0;
  const primary = {
    title:name, label:teacher ? '授课班级 '+group.memberCount+' 人'
      : current ? '正在上课' : (isToday?'今日课程':date || usualDay)+' '+time,
    text:teacher ? group.name : topic || group.groupName, meta:place, open:details,
    action:live.error || live.offline ? '重试连接' :
      teacher ? current?'继续上课':'开始上课' : current?'回到课堂':'进入课堂', run:launch
  };
  const reviews = { title:'作业批阅', label:'批阅总览', text:feed.summary?feed.summary.pending+' 份待复核':'全部作业',
    meta:'',open:()=>go({page:'reviews'}) };
  const student = [
    { title:'我的作业',label:feed.pending==null?'学习任务':'学习任务 '+feed.pending+' 份未完成',
      text:firstTask?.title || (feed.ready?'暂无待完成作业':group.name), meta:'',
      open:()=>go({page:'papers',groupId}) },
    { title:'课堂小结',label:history.data?'课堂档案 '+history.data.total+' 讲':'课堂档案',
      text:entry ? '最近一次课堂' : history.data ? '暂无已结束的课堂' : group.name,
      meta:entry ? localStamp(entry.startedAt) : '',
      open:()=>go({page:'history',groupId,initialGroup:groupId}) },
    { title:'平时成绩',label:score==null ? '平时成绩' : '平时成绩 '+score+' 分',
      text:ledger.data && score==null?'暂未发布成绩':'课堂表现与作业成绩', meta:'',
      open:()=>go({page:'ledger',groupId}) },
  ];
  const slide=classroom ? primary : teacher ? reviews : student[index-1];
  // Estimate full-width characters. A class number such as 电气 2401 fits
  // on one line, while an equally long string of Han characters may wrap.
  const titleWidth = Array.from(slide.title).reduce((width, ch) =>
    width + (/[A-Za-z0-9 .-]/.test(ch) ? 0.56 : 1), 0);
  const longTitle = !classroom || titleWidth > (teacher ? 6 : 5);
  const names=teacher ? [...classes.map(g=>g.groupName),reviews.title] : [name,...student.map(s=>s.title)];
  // Keep the touch targets reachable for teachers with many classes.
  const start=Math.max(0,Math.min(index-2,names.length-6));
  return <>
    <section className="fs-cover" aria-label="课程封面" data-slide={index} data-classroom={classroom}>
      <div className="fs-poster" onClick={event=>{
        if (classroom && !(event.target as Element).closest('button')) go({page:'schedule',courseDay:today.day});
      }}
        onPointerDown={event=>{
          if (event.isPrimary && event.button===0) {
            swiped.current=false;
            touch.current={x:event.clientX,y:event.clientY,id:event.pointerId};
          }
        }}
        onClickCapture={event=>{
          if (swiped.current && event.detail) { event.preventDefault(); event.stopPropagation(); }
          swiped.current=false;
        }}
        onPointerCancel={()=>{touch.current=undefined;}}
        onPointerUp={event=>{
          const point=touch.current;
          if (!point || point.id!==event.pointerId || !event.isPrimary) return;
          touch.current=undefined;
          const dx=event.clientX-point.x;
          if (Math.abs(dx)>42 && Math.abs(dx)>Math.abs(event.clientY-point.y)*1.5) {
            swiped.current=true;
            if(!opening) setIndex((index+(dx<0?1:names.length-1))%names.length);
          }
        }}>
        <i className="fs-sky" aria-hidden="true"/><i className="fs-companion" aria-hidden="true"/>
        <div className="fs-story" key={index} aria-live="polite">
          <div><Sun size={15}/><span>{teacher && classroom ? group.name : slide.label}</span>
            {teacher && classroom && <b>{slide.label}</b>}
          </div>
          <button type="button" className="fs-title" title={slide.title} disabled={opening}
            data-long={longTitle} onClick={slide.open}>
            <strong>{slide.title}</strong><ChevronRight size={17}/>
          </button>
          <p>{teacher && classroom ? <><span>{when}</span><b>{topic || group.name}</b></> : slide.text}
            {slide.meta && <span>　{slide.meta}</span>}</p>
          {slide.meta && <small>{classroom && teacher && when+'　'}{classroom && <MapPin size={14}/>}{slide.meta}</small>}
        </div>
        <button type="button" className="fs-enter" disabled={auth.busy || opening || (classroom && !live.list && !live.error)}
          onClick={classroom ? primary.run : slide.open}>{classroom ? primary.action : '查看详情'}{!(teacher && classroom) && <ArrowRight size={19}/>}</button>
        <div className="fs-dots">{names.slice(start,start+6).map((title,i)=>
          <button type="button" key={i+start} disabled={opening} aria-pressed={index===i+start}
            aria-label={'封面 · '+title} onClick={()=>setIndex(i+start)}><i/></button>)}</div>
      </div>
    </section>
    {opening && <MobileLaunch key={group.id} {...{auth,group,go}} close={()=>open(false)}/>}
    {waiting && <Waiting {...{group,live,go,when}} close={()=>wait(false)}/>}
  </>;
}
