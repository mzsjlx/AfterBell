import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BookOpenText, CalendarDays, ChartNoAxesCombined, ChevronRight, ClipboardCheck,
  FolderOpen, LibraryBig, NotebookTabs, Plus, Search, SquarePen } from 'lucide-react';
import { MobileHomeBar, type MobileTab } from './MobileChrome';
import { MobileSheets } from './MobileSheets';
import type { Appearance } from './Appearance';
import type { Controls, User } from './auth';
import { useAcademic, type Catalog, type Group, type Navigate, type Route } from './study';
import { scheduledOn, schoolClock, useSchoolSchedule } from './student-schedule';
import { useLessons, type Lesson, type LessonSummary } from './lesson';
import { MobileCover, type Today } from './MobileCover';
import { MobileFeed, useMobileFeed } from './MobileFeed';
import { Pending } from './StudyTools';
import './mobile-start.css';

export type CourseChoice = { offset: number; id?: string; slide?: number; anchor?: string; overview?: boolean };
type Props = {
  user: User; auth: Controls; appearance: Appearance; unread: number;
  choice: CourseChoice; choose: (value: CourseChoice) => void;
  go: Navigate; selectTab: (tab: MobileTab) => void;
  onSearch: () => void; onAppearance: () => void; onCourses: () => void;
};
const pageSize = 100;

const pageOffset = (groups:Group[], id?:string) => {
  const index=groups.findIndex(g=>g.id===id);
  return index<0 ? 0 : Math.floor(index/pageSize)*pageSize;
};

// Paging through a drawer must not switch the class on the cover behind it.
export function MobilePicker({ auth, appearance, choice, choose, go, initial, close, catalog, agenda }:
  Pick<Props, 'auth'|'appearance'|'choice'|'choose'|'go'> & {initial:'courses'|'appearance';close:()=>void;catalog?:Route;agenda?:boolean}) {
  const sheet = initial;
  const [offset, setOffset] = useState(catalog?.termId ? 0 : choice.offset);
  // Personalization selects a current home course, even from a past catalog.
  const termId = sheet==='courses' ? catalog?.termId : undefined;
  const schedule = useAcademic<Catalog>(auth, 'schedule', {offset,limit:pageSize,termId});
  const {data} = schedule;
  const {today} = schoolClock();
  const term=data?.terms.find(t=>t.id===data.termId);
  const selected = agenda && sheet==='courses' ? data?.items.find(g=>g.offeringId===catalog?.offeringId) :
    data?.items.find(g=>g.id===choice.id) ??
    (choice.id || offset ? undefined : data?.items.find(g=>scheduledOn(g,today,term)) ?? data?.items[0]);
  return <MobileSheets sheet={sheet} appearance={appearance} groups={data?.items} selected={selected}
    tools={catalog && <div className="mc-switch-tools" data-agenda={agenda}>
      {agenda && <>
        <button type="button" onClick={()=>{close();go({page:'courses',termId},true);}}><LibraryBig size={18}/>全部课程</button>
        <button type="button" onClick={()=>{close();go({page:'schedule',termId},true);}}><CalendarDays size={18}/>每周课表</button>
      </>}
      <button type="button" onClick={()=>{close();go({...catalog,courseSearch:true,offeringId:undefined,offset:0},true);}}>
        <Search size={18}/>查找课程</button>
      <button type="button" onClick={()=>{close();go({page:agenda?'create':'enroll',termId:catalog.termId || data?.termId || undefined});}}>
        <Plus size={19}/>{agenda?'创建课程':'加入课程'}</button>
    </div>}
    error={schedule.error} offset={offset} total={data?.total??0} limit={pageSize} onOffset={setOffset}
    onRetry={schedule.reload} onClose={close} onAll={()=>{close(); go({page:'courses'});}}
    onSelect={group=>{
      if(!catalog || group.termCurrent) choose({offset,id:group.id});
      if(sheet==='courses') {
        close();
        if(agenda) go({page:'courses',offeringId:group.offeringId,termId:group.termId,topic:group.name},true);
        else if(catalog) go({page:'detail',groupId:group.id});
      }
    }}/>;
}

type LandingProps = Pick<Props,'auth'|'go'|'choice'|'choose'> & {
  group: Group; teacher: boolean; today: Today; items: Group[]; live: ReturnType<typeof useLessons>;
  banner: ReactNode;
};

// The list is scoped to the viewer, but its attendance count is for the whole class.
// Read the student's own state only on a new lesson version. A zero-version watch
// returns immediately and, like the list, does not extend the login session.
function LiveBanner({ auth, go, teacher, current }: Pick<LandingProps,'auth'|'go'|'teacher'> & {
  current:LessonSummary;
}) {
  const [snapshot, setSnapshot] = useState<Lesson>();
  const {id, groups} = current;
  const lesson = snapshot?.id===id && snapshot.version>=current.version ? snapshot : undefined;
  const request = useRef(auth.academic);
  request.current = auth.academic;
  useEffect(()=>{
    if (teacher || lesson) return;
    const controller = new AbortController();
    const {signal} = controller;
    request.current<Lesson>('/lessons/watch',{lessonId:id,version:0},signal).then(data=>{
      if (!signal.aborted && data.version>=current.version) setSnapshot(data);
    },()=>{ /* Keep the general entry. The next successful list poll retries the snapshot. */ });
    return () => controller.abort();
  },[teacher, id, current, lesson]);
  if (lesson?.endedAt) return null;
  const signed = lesson?.status==='present';
  const rounds = signed ? lesson.activity.rounds.filter(r=>!r.closedAt) : [];
  const hand = rounds.some(r=>r.kind==='hand' && r.responses[0]?.status==='approved');
  const quiz = rounds.some(r=>r.kind==='quiz' && !r.responses.length);
  const checkIn = current.expiresAt && lesson?.expiresAt && !signed && lesson.status!=='pending';
  const names = groups.map(g=>g.groupName).join('、');
  const line = teacher ? names+' 授课中' : hand ? '老师已同意你的抢答' : quiz ? '收到随堂快答问题' :
    groups[0].name+' '+(signed ? '已签到' : checkIn ? '签到进行中' : '授课中');
  const action = teacher ? '回到课堂' : hand ? '去发言' : quiz ? '去快答' : checkIn ? '去签到' : '进入课堂';
  return <button type="button" className="fs-live" onClick={()=>go({page:'lesson',lessonId:id,
    lessonTool:hand?'hand':quiz?'quiz':'attendance'})}>
    <span className="fs-bars" aria-hidden><i/><i/><i/></span>
    <span className="fs-now"><strong>{line}</strong>
      {!teacher && <small>{names}</small>}
    </span>
    <span className="fs-resume">{action}{!teacher && <ChevronRight size={13}/>}</span>
  </button>;
}

function HomeLive({live, group, selection, select, ...props}: Pick<LandingProps,'auth'|'teacher'|'live'|'go'> & {
  group?:Group; selection:string; select:(id:string)=>void;
}) {
  const all = live.list?.items;
  if (!all?.length || live.error || live.offline) return null;
  const current = all.find(l=>l.id===selection) ?? all.find(l=>l.groups.some(g=>g.id===group?.id)) ?? all[0];
  return <>
    {all.length>1 && <select className="fs-rooms" aria-label="选择进行中的课堂" value={current.id}
      onChange={e=>select(e.target.value)}>
      {all.map(l=><option key={l.id} value={l.id}>{l.groups[0].name} {l.groups.map(g=>g.groupName).join('、')}</option>)}
    </select>}
    <LiveBanner {...props} current={current}/>
  </>;
}

function Landing({ auth, go, group, teacher, today, items, choice, choose, live, banner }: LandingProps) {
  const feed=useMobileFeed(auth,group,teacher);
  // Slides are anchored by the chosen teaching group, not by the position of a row in a new query.
  const siblings=items.filter(g=>g.offeringId===group.offeringId);
  const first=siblings.find(g=>g.id===choice.anchor) || group;
  const classes=[first,...siblings.filter(g=>g.id!==first.id)];
  const index=teacher ? choice.overview ? classes.length : classes.findIndex(g=>g.id===group.id)
    : choice.id===group.id ? choice.slide??0 : 0;
  function setIndex(next:number) {
    const id=classes[next]?.id ?? group.id;
    choose(teacher ? {offset:pageOffset(items,id),id,anchor:first.id,overview:next===classes.length}
      : {offset:choice.offset,id:group.id,slide:next});
  }
  return <>
    <MobileCover {...{auth,group,teacher,today,go,feed,live,index,classes,setIndex}}/>
    <div className="fs-main">
      {banner}
      <Links {...{auth,go,teacher}}/>
      <MobileFeed {...{feed,group,teacher,go}}/>
    </div>
  </>;
}

type Shortcuts = Pick<Props,'auth'|'go'> & {teacher:boolean};
function Links({ auth, go, teacher }:Shortcuts) {
  const links = [
    { name:'我的课程', label:'查看全部课程', Icon:LibraryBig, run:()=>auth.refresh(()=>go({page:'courses'})) },
    teacher ? { name:'我的资料', Icon:FolderOpen, run:()=>go({page:'materials',library:'personal'}) } :
      { name:'我的作业', Icon:SquarePen, run:()=>go({page:'papers'}) },
    { name:teacher?'课堂复盘':'往期小结', label:teacher?'复盘档案':'往期小结', Icon:teacher?NotebookTabs:BookOpenText,
      run:()=>go({page:'history'}) },
    teacher ? { name:'作业批阅', label:'批阅作业', Icon:ClipboardCheck, run:()=>go({page:'reviews'}) } :
      { name:'我的学情', label:'学习情况', Icon:ChartNoAxesCombined, run:()=>go({page:'ledger'}) },
  ];
  return <div className="fs-links">{links.map(({name,label,Icon,run})=>
    <button type="button" key={name} aria-label={label||name} disabled={auth.busy} onClick={run}>
      <i aria-hidden="true"/><Icon size={25}/>{name}
    </button>)}</div>;
}

export function MobileStart({ user, auth, unread, choice, choose, go, selectTab, onSearch, onAppearance, onCourses }: Props) {
  const teacher = user.active?.role === 'teacher';
  const live = useLessons(auth);
  const [selection, select] = useState('');
  const schedule = useSchoolSchedule(auth);
  const {school, today:day, minute} = schedule;
  // Match the weekly timetable, including rescheduled lectures. The drawer's
  // page and the current cover slide must never limit today's list.
  const items = school?.groups ?? [];
  const slots = items.filter(g=>scheduledOn(g,day,school?.term)).sort((a,b)=>a.startMin-b.startMin);
  const today = {day,slots};
  const selected = items.find(group=>group.id===choice.id) ??
    slots.find(g=>g.endMin>minute) ?? slots[0] ?? items[0];
  const offset=pageOffset(items,selected?.id);
  const banner = <HomeLive group={selected} {...{auth,go,teacher,live,selection,select}}/>;
  useEffect(()=>{
    if (!school) return;
    if (choice.id!==selected?.id) choose({offset,id:selected?.id});
    else if (choice.offset!==offset) choose({...choice,offset});
  },[school,offset,choice,choose,selected?.id]);
  return <div className="fusion-start">
    <MobileHomeBar title={teacher?'教学首页':'学习首页'} teacher={teacher} name={user.name} unread={unread}
      course={selected?.name ?? ''} onCourses={onCourses} onSearch={onSearch}
      onSchedule={()=>go({page:'schedule'})} onAlerts={()=>selectTab('messages')} onProfile={()=>selectTab('profile')}
      onAppearance={onAppearance} disabled={auth.busy}/>
    <div className="edu-board fs-board">
      {selected ? <Landing key={selected.id} group={selected} {...{auth,go,teacher,today,items,choice,choose,live,banner}}/> :
        <>
          <div className="fs-empty">
            <i className="fs-sky" aria-hidden="true"/><i className="fs-companion" aria-hidden="true"/>
            {school ? <div className="fs-story">
              <div>我的课程</div>
              <strong>{teacher?'准备授课':'开始学习'}</strong>
              <button type="button" className="primary" onClick={()=>go({page:teacher?'create':'enroll'})}>
                <Plus size={16}/>{teacher?'创建第一门课':'加入第一门课'}</button>
            </div> : <Pending {...schedule}/>}
          </div>
          <div className="fs-main">
            {banner}
            <Links {...{auth,go,teacher}}/>
          </div>
        </>}
    </div>
  </div>;
}
