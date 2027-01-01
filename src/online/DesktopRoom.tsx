import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft, ArrowUpRight, BookOpen, Calendar, ChevronLeft, Hand, MessageCircle, Monitor, SquareCheckBig,
  type LucideIcon,
} from 'lucide-react';
import type { Navigate, Route } from './study';
import type { Tool } from './Interactions';
import type { Panel } from './Lessons';
import type { Interact } from './activity';
import type { Lesson } from './lesson';
import type { Controls, User } from './auth';
import { ThemeButton, type Appearance } from './Appearance';
import { DesktopAttendance } from './DesktopAttendance';
import { useProjection } from './Projection';
import './desktop-room.css';

const DesktopRecap = lazy(() => import('./DesktopRecap'));
const DesktopInteractions = lazy(() => import('./DesktopInteractions'));

export type RoomChrome = { rail: HTMLDivElement|null; appearance: Appearance; origin?: Route };
type Props = Panel & {
  interact: Interact; teacher: boolean; user: User; roomChrome: RoomChrome; go: Navigate; back: () => void;
  busy: boolean; offline: boolean; active: Tool; choose: (tool: Tool) => void;
  links: ReactNode; connection: ReactNode;
  auth: Controls; accept: (next:Lesson)=>void; failed: (reason:unknown)=>boolean;
  checkIn: (code:string) => void; notice: string; clearNotice: () => void;
};

// Anchor to the server clock. Sleeping tabs should catch up without relying on the number of ticks.
function Elapsed({ started, sample }: { started: string; sample: string }) {
  const [elapsed, set] = useState(() => Date.parse(sample) - Date.parse(started));
  useEffect(() => {
    const base = Date.parse(sample) - Date.parse(started) - Date.now();
    const update = () => set(base + Date.now());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [started, sample]);
  const seconds = Math.max(0, Math.floor(elapsed/1000));
  const parts = [Math.floor(seconds/60)%60, seconds%60];
  if (seconds >= 3600) parts.unshift(Math.floor(seconds/3600));
  return <time aria-label="已上课">{parts.map(n=>String(n).padStart(2,'0')).join(':')}</time>;
}

function ClassroomNav({roomChrome, teacher, lesson, active, choose, links, go, back, busy}: Props) {
  const {rounds, questions} = lesson.activity;
  const home = teacher ? '班级主页' : '课程主页';
  const {origin} = roomChrome;
  const group = lesson.groups.find(g=>g.id===origin?.groupId) ?? lesson.groups[0];
  const launch = () => origin?.page==='detail' && origin.groupId===group.id ? back() : go({page:'detail',groupId:group.id});
  const items: [Tool, string, LucideIcon, boolean][] = [
    ['attendance','签到',teacher ? Calendar : SquareCheckBig, teacher && !!lesson.roster?.some(s=>s.status==='pending')],
    ['hand','互动',Hand,rounds.some(r=>r.kind==='hand' && !r.closedAt) || (teacher && questions.some(q=>!q.resolved))],
    ['quiz',teacher?'快问':'快答',MessageCircle,rounds.some(r=>r.kind==='quiz' && !r.closedAt)],
    ['recap',teacher?'复盘':'小结',BookOpen,false],
  ];
  return <nav aria-label="课堂导航">
    <button type="button" className="pcr-home" onClick={launch} aria-label={home} title={home} disabled={busy}>
      <ArrowLeft/><span>{home}</span>
    </button>
    <div role="group" className="ia-tools" aria-label="课堂工具">
      {items.map(([key,label,Icon,dot])=>{
        const selected = active===key || (active==='feedback' && key==='hand');
        return <button key={key} type="button" title={label} aria-label={label}
          aria-current={selected ? 'page' : undefined} aria-pressed={selected}
          data-new={dot && !lesson.endedAt} onClick={()=>choose(key)}>
          <Icon/><span>{label}</span>
        </button>;
      })}
    </div>
    <div className="pcr-resources"><hr/>{links}</div>
  </nav>;
}

export function DesktopRoom(props: Props) {
  const [finishing,finish] = useState(false);
  const { teacher, lesson, roomChrome, active, back, busy, choose, saving, offline } = props;
  const { groups, endedAt, startedAt, serverTime } = lesson;
  const names = groups.map(g=>g.groupName).join('、');
  const titles = groups.map(g=>[g.lectureNo && '第 '+g.lectureNo+' 讲',g.lectureTitle].filter(Boolean).join(' · '));
  const lessonTitle = [...new Set(titles.filter(Boolean))].join('、');
  const canShow = teacher && !offline && !endedAt && lesson.code && props.open;
  const { controls, show, projecting, pause } = useProjection(lesson,offline,roomChrome.appearance.theme,active==='attendance' && !!canShow);
  return <article className={'ls-room pc-room'+(teacher?' ls-teacher':'')} data-version={lesson.version} data-active={active}>
    {roomChrome.rail && createPortal(<ClassroomNav {...props}/>,roomChrome.rail)}
    <header className="ls-title pc-head page-title">
      <button type="button" aria-label="返回" disabled={busy} onClick={back}><ChevronLeft size={21}/></button>
      <h1 title={[groups[0].name,names,lessonTitle].filter(Boolean).join(' / ')}>
        <strong>{groups[0].name}</strong><i aria-hidden="true">/</i><span>{names}</span>
        {lessonTitle && <small>{lessonTitle}</small>}
      </h1>
      <span className="pcr-state">{endedAt ? '课堂已结束' : offline ? '连接中断' :
        teacher ? <Elapsed started={startedAt} sample={serverTime}/> :
        active==='quiz' && lesson.activity.rounds.some(r=>r.kind==='quiz' && !r.closedAt) ? '收集中' : '上课中'}</span>
      {teacher && controls}
      <ThemeButton appearance={roomChrome.appearance}/>
      {teacher && !endedAt && !offline && <button type="button" className="pcr-finish" disabled={saving}
        onClick={()=>finish(true)}>下课</button>}
    </header>
    {props.connection}
    {active==='attendance' ? <DesktopAttendance {...props} lessonTitle={lessonTitle} onReturn={()=>choose('hand')}
      preview={canShow && <button type="button" onClick={()=>show('code')}><Monitor size={22}/>投影预览</button>}
      pause={canShow && <button type="button" disabled={!projecting} onClick={pause}>暂停投影</button>}/> :
      active==='recap' ? null :
      <Suspense fallback={<div className="edu-quiet" role="status">正在加载…</div>}>
        <DesktopInteractions {...{lesson,active,teacher,choose}} interact={props.interact}
          saving={saving || offline} go={props.go}
          projection={teacher && !endedAt && <button type="button" disabled={offline} onClick={()=>show('quiz')}>
            <Monitor size="1.2em"/>预览投影<ArrowUpRight size="1em"/>
          </button>}/>
      </Suspense>}
    {(active==='recap' || finishing) && <Suspense fallback={<div role="status">正在加载…</div>}>
      <DesktopRecap {...props} finishing={finishing} dismiss={()=>finish(false)}/>
    </Suspense>}
  </article>;
}
