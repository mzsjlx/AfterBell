import { createPortal } from 'react-dom';
import { useEffect, useState } from 'react';
import {
  ArrowRight, CalendarClock, Check, ChevronRight, CircleCheck, Clock3, DoorOpen, FolderClosed, History, Library, Pause,
  ClipboardPenLine, NotebookPen, Play, Rabbit, Radio, RefreshCw, RotateCw, Search, UserRoundCheck, UsersRound, WifiOff, X,
} from 'lucide-react';
import { RequestFailure, type Controls, type User } from './auth';
import { errorText, useAcademic, useMutation, type Catalog, type Group, type Navigate } from './study';
import { useLessons, type Attendance, type Attendee, type Lesson, type LessonSummary } from './lesson';
import { Interactions, LessonTools, type Tool } from './Interactions';
import { Projection } from './Projection';
import type { Interact } from './activity';
import './lessons.css';
import { useMobileViewport } from './mobile-navigation';
import { MobilePageBar } from './MobileChrome';
import { DesktopHeader } from './DesktopChrome';
import { DesktopRoom, type RoomChrome } from './DesktopRoom';
import { LessonEnd } from './LessonFiles';
import { MobileRoom } from './MobileRoom';
import { MobileQuiz } from './MobileQuiz';
import { MobileLaunch } from './MobileLaunch';
import { MobileAttendance } from './MobileAttendance';

const shortDate = new Intl.DateTimeFormat('zh-CN', {
  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Shanghai',
});
const stamp = (iso: string) => shortDate.format(new Date(iso));
const names = (lesson: LessonSummary) => lesson.groups.map(g => g.groupName).join('、');
const labels: Record<Attendance, string> = {
  absent: '未到', present: '已到', pending: '待审批', rejected: '补签未通过',
};

function Retry({ message, reload }: { message: string; reload: () => void }) {
  return <div className="ls-retry" role="status">{message || '正在连接课堂…'}
    {message && <button type="button" onClick={reload}><RefreshCw size={16} />重试</button>}
  </div>;
}

export function LiveShortcut({ auth, go }: { auth: Controls; go: Navigate }) {
  const state = useLessons(auth);
  return <LiveLink state={state} go={go}/>;
}

export function LiveLink({ state, go }: { state: ReturnType<typeof useLessons>; go: Navigate }) {
  const { list, error, offline } = state;
  const [selection, select] = useState('');
  if (!list?.items.length || error || offline) return null;
  const current = list.items.find(item => item.id === selection) || list.items[0];
  return <div className="ls-float">
    {list.items.length > 1 && <select aria-label="选择进行中的课堂" value={current.id} onChange={e => select(e.target.value)}>
      {list.items.map(l => <option key={l.id} value={l.id}>{l.groups[0].name} · {names(l)}</option>)}
    </select>}
    <button type="button" aria-label="回到课堂" onClick={() => go({ page: 'lesson', lessonId: current.id })}>
      <Radio size={19} />
      {list.items.length === 1 && <span>{current.groups[0].name}</span>}
      回到课堂<ChevronRight size={16} />
    </button>
  </div>;
}

function StartLesson({ group, auth, go, extraSlot }: { group: Group; auth: Controls; go: Navigate; extraSlot?: HTMLDivElement|null }) {
  const mobile = useMobileViewport();
  const [expanded, expand] = useState(false);
  const [extra, choose] = useState<string[]>([]);
  const [offset, page] = useState(0);
  const { write, saving } = useMutation(auth);
  const limit = 100;
  // Schedule returns approved groups for this teacher in the current semester.
  const { data, error, reload } = useAcademic<Catalog>(auth, 'schedule', { q: group.code, offset, limit },!mobile);
  if (mobile) return <>
    <button type="button" className="primary" onClick={()=>expand(true)}>开始上课</button>
    {expanded && <MobileLaunch {...{auth,group,go}} close={()=>expand(false)}/>}
  </>;
  if (!data) return <Retry message={error || ''} reload={reload} />;
  if (data.termId !== group.termId) return <p className="ls-empty">仅本学期可上课</p>;
  const options = data.items.filter(g => g.offeringId === group.offeringId && g.id !== group.id);
  const groupIds = [group.id, ...extra];
  const combined=(options.length > 0 || data.total > limit) && <details className="ls-extra" open={expanded} onToggle={event=>expand(event.currentTarget.open)}>
      <summary><UsersRound size={18} />合班上课<span>{groupIds.length} 个班</span><ChevronRight size={16} /></summary>
      <label><input type="checkbox" checked disabled />{group.groupName}</label>
      {options.map(g => <label key={g.id}>
        <input type="checkbox" checked={extra.includes(g.id)} disabled={saving || groupIds.length >= 20 && !extra.includes(g.id)}
          onChange={e => choose(e.target.checked ? [...extra, g.id] : extra.filter(id => id !== g.id))} />
        {g.groupName}<small>{g.memberCount} 人</small>
      </label>)}
      {data.total > limit && <div className="ls-actions">
        <button type="button" disabled={!offset} onClick={() => page(offset - limit)}>上一页</button>
        <button type="button" disabled={offset + limit >= data.total} onClick={() => page(offset + limit)}>下一页</button>
      </div>}
    </details>;
  return <>
    {extraSlot ? createPortal(combined,extraSlot) : combined}
    <button className="primary" type="button" disabled={saving} aria-label="开始上课"
      onClick={() => write<Lesson>('/lessons/start', { groupIds }, result => go({ page: 'lesson', lessonId: result.id }))}>
      <Play size={18} />开始上课{extra.length > 0 && ' · ' + groupIds.length + ' 个班'}
    </button>
  </>;
}

export function LessonEntry({ auth, group, teacher, go, hideHistory, extraSlot, desktopCourse }: {
  auth: Controls; group: Group; teacher: boolean; go: Navigate; hideHistory?: boolean; extraSlot?: HTMLDivElement|null; desktopCourse?:boolean;
}) {
  const { list, offline, error, reload } = useLessons(auth, undefined, group.id);
  const live = list?.items[0];
  return <section className="ls-entry">
    {error || !list || offline ? <Retry message={error} reload={reload} /> :
      live ? <button className="primary" type="button" onClick={() => go({ page: 'lesson', lessonId: live.id })}>
        {desktopCourse && !teacher ? <ArrowRight size={21}/> : <Radio size={19} />}{teacher ? '继续课堂' : '进入课堂'}
      </button> : teacher ? <StartLesson key={group.id} auth={auth} go={go} group={group} extraSlot={extraSlot} /> :
        <p className="ls-empty"><CalendarClock size={18} />等待老师上课</p>}
    {!hideHistory && <button className="edu-wide" type="button" aria-label="课堂记录" onClick={() => go({ page: 'history', groupId: group.id, initialGroup: group.id })}>
      <History size={20} />课堂记录<span /><ChevronRight size={17} />
    </button>}
  </section>;
}

export function LessonRecord({ item, go }: { item: LessonSummary; go: Navigate }) {
  return <button type="button" className="ls-record" aria-label={'查看课堂记录 ' + stamp(item.startedAt)}
    onClick={() => go({ page: 'lesson', lessonId: item.id, lessonTool: item.kind ? 'recap' : 'attendance' })}>
    <div><strong>{item.groups[0].name}</strong><small>{names(item)}</small><small>{stamp(item.startedAt)}
      {item.kind ? ' · ' + item.kind : ''}{item.saved && ' · 已收藏'}</small></div>
    <span>{item.present}/{item.total} 已到</span><ChevronRight size={16} />
  </button>;
}

function useCountdown(deadline: number) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    tick(Date.now());
    if (!deadline) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      tick(current);
      if (current >= deadline) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [deadline]);
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  const text = (n: number) => n.toString().padStart(2, '0');
  return { open: seconds > 0, remaining: text(Math.floor(seconds / 60)) + ':' + text(seconds % 60) };
}

type Action = 'open' | 'close' | 'rotate' | 'finish' | 'request' | 'approve' | 'reject' | 'mark';
type Commands = {
  saving: boolean;
  command: (action: Action, row?: Attendee) => void;
};
export type Panel = Commands & {
  lesson: Lesson;
  open: boolean;
  remaining: string;
};

function TeacherPanel({ lesson, open, remaining, saving, command }: Panel) {
  return <div className="ls-board">
    {open && lesson.code ? <>
      <div className="ls-heading"><strong>签到口令</strong><span><Clock3 size={15} />{remaining}</span></div>
      <div className="ls-digits" aria-label="当前签到口令" data-lesson-code>
        {lesson.code.split('').map((n, i) => <span key={i}>{n}</span>)}
      </div>
      <div className="ls-actions">
        <button type="button" disabled={saving} onClick={() => command('rotate')}><RotateCw size={17} />更换口令</button>
        <button type="button" disabled={saving} onClick={() => command('close')}><Pause size={17} />关闭签到</button>
      </div>
    </> : <>
      <div className="ls-heading"><strong>签到已关闭</strong><Pause size={19} /></div>
      <button className="primary" type="button" disabled={saving} onClick={() => command('open')}><Play size={17} />开启签到</button>
    </>}
  </div>;
}

function StudentPanel({ lesson, open, remaining, saving, command, checkIn }: Panel & { checkIn: (code: string) => void }) {
  const [code, fill] = useState('');
  const { status, endedAt } = lesson;
  const title = status === 'present' ? '已签到' : status === 'pending' ? '待审批' :
    status === 'rejected' ? '补签未通过' : endedAt ? '未到' : '签到已关闭';
  const canCheck = !endedAt && open && status !== 'present' && status !== 'pending';
  useEffect(() => { if (!canCheck) fill(''); }, [canCheck]);
  if (!canCheck) {
    return <div className="ls-board ls-response">
      {status === 'present' ? <CircleCheck size={36} /> : <Clock3 size={33} />}
      <strong role="status">{title}</strong>
      {status === 'pending' && <small>补签申请已提交</small>}
      {!endedAt && !open && status === 'absent' && <button className="primary" type="button" disabled={saving}
        onClick={() => command('request')}><UserRoundCheck size={18} />申请补签</button>}
    </div>;
  }
  return <form data-draft className="ls-board" method="post" autoComplete="off" onSubmit={e => {
    e.preventDefault();
    if (code.length === 4 && !saving) checkIn(code);
  }}>
    <div className="ls-heading"><strong>签到口令</strong><span><Clock3 size={15} />{remaining}</span></div>
    <label className="ls-digits ls-input">
      {[0,1,2,3].map(i => <span key={i} aria-hidden="true" className={i === code.length ? 'ls-focus' : ''}>{code[i] || ''}</span>)}
      <input aria-label="四位签到口令" value={code} type="text" inputMode="numeric" pattern="[0-9]{4}" required
        autoComplete="off" readOnly={saving} maxLength={4} onFocus={e => e.currentTarget.select()}
        onChange={e => fill(e.target.value.replace(/[^0-9]/g, ''))} />
    </label>
    <button type="submit" className="primary" disabled={saving || code.length !== 4}><Check size={19} />确认签到</button>
  </form>;
}

function AttendanceList({ lesson, saving, command }: Commands & { lesson: Lesson }) {
  const [q, change] = useState('');
  const [filter, set] = useState('');
  const [limit, more] = useState(20);
  const people = lesson.roster || [];
  const pending = people.filter(p => p.status === 'pending').length;
  const found = people.filter(p => (!filter || p.status === filter) &&
    (p.name + ' ' + p.number).toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()));
  const items = [...found.filter(p => p.status === 'pending'), ...found.filter(p => p.status !== 'pending')];
  return <section className="ls-roll">
    <div className="ls-heading"><strong>出勤名单</strong>
      {pending > 0 && <button type="button" onClick={() => { change(''); set('pending'); }}>{pending} 人待审批</button>}
    </div>
    <div className="ls-filter">
      <label><Search size={16} /><input type="search" aria-label="查找出勤成员" placeholder="姓名或学号"
        value={q} onChange={e => { change(e.target.value); more(20); }} /></label>
      <select aria-label="筛选出勤状态" value={filter} onChange={e => { set(e.target.value); more(20); }}>
        <option value="">全部状态</option>
        {Object.entries(labels).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </div>
    {!items.length && <p className="ls-empty">{q || filter ? '没有匹配的成员' : '暂无成员'}</p>}
    {items.slice(0, limit).map(row => {
      const here = row.status === 'present';
      const label = here ? '设为未到' : '设为已到';
      return <div key={row.memberId} className="ls-person">
        <div><strong>{row.name}</strong><small id={'roll-' + row.memberId}>{row.number}</small></div>
        <span data-status={row.status}>{labels[row.status]}</span>
        {!lesson.endedAt && (row.status === 'pending' ? <div className="ls-review">
          <button type="button" disabled={saving} aria-label={'拒绝补签 ' + row.name} aria-describedby={'roll-' + row.memberId}
            onClick={() => command('reject', row)}><X size={15} />拒绝</button>
          <button type="button" disabled={saving} aria-label={'批准补签 ' + row.name} aria-describedby={'roll-' + row.memberId}
            onClick={() => command('approve', row)}><Check size={15} />批准</button>
        </div> : <button type="button" aria-label={label + ' ' + row.name} aria-describedby={'roll-' + row.memberId} disabled={saving}
          onClick={() => command('mark', row)}>{label}</button>)}
      </div>;
    })}
    {items.length > limit && <button type="button" className="ls-more" onClick={() => more(limit + 20)}>
      显示更多 · {items.length - limit} 人
    </button>}
  </section>;
}

export function LessonRoom({ auth, lessonId, teacher, go, active, user, back, onAppearance, roomChrome }: {
  roomChrome?: RoomChrome;
  user:User; back:()=>void; onAppearance:()=>void;
  auth: Controls; lessonId: string; teacher: boolean; go: Navigate; active: Tool;
}) {
  const { lesson, error, reload, offline, accept, failed, deadline } = useLessons(auth, lessonId);
  const { write, saving } = useMutation(auth);
  const [notice, tell] = useState('');
  const [endedSheet,showEnd]=useState(false);
  const clock = useCountdown(deadline);
  const mobile = useMobileViewport();
  useEffect(() => {
    if (lesson?.endedAt || lesson?.status === 'present') tell('');
  }, [lesson?.endedAt, lesson?.status]);
  if (!lesson) return <>
    {roomChrome && <DesktopHeader title="我的课堂" teacher={teacher} back={back} busy={auth.busy} appearance={roomChrome.appearance}/>}
    {mobile && <MobilePageBar title="我的课堂" onBack={back} disabled={auth.busy}/>}
    <Retry message={error} reload={reload}/>
  </>;
  const ended = !!lesson.endedAt;
  function submit(path: string, data: object, done?: (activity: Lesson['activity']) => void) {
    tell('');
    write<Lesson>('/lessons/' + path, { lessonId, ...data }, reply => {
      accept(reply);
      done?.(reply.activity);
      tell('');
    }, reason => {
      if (failed(reason)) return;
      tell(errorText(reason));
      if (reason instanceof RequestFailure && reason.status === 409) reload();
    });
  }
  const interact: Interact = (action, body, done) => submit('interact', { action, ...body }, done);
  function command(command: Action, row?: Attendee) {
    if (command === 'finish' && !window.confirm('确认下课并保存本次出勤记录？')) return;
    const status = row?.status === 'present' ? 'absent' : 'present';
    if (row && command === 'mark' &&
      !window.confirm('确认将 ' + row.name + '（' + row.number + '）设为' + labels[status] + '？')) return;
    submit('command', { command, memberId: row?.memberId, status: command === 'mark' ? status : undefined,
      version: teacher ? lesson?.version : undefined }, mobile && command==='finish' ? ()=>{
        choose('recap');
        showEnd(true);
      } : undefined);
  }
  const props = { ...clock, command, saving, lesson };
  const context = { lessonId, groupId: lesson.groups.length === 1 ? lesson.groups[0].id : undefined };
  const links = <>
    {lesson.groups.map(g => <button key={g.id} type="button" className="edu-wide" disabled={saving || offline}
      title={roomChrome ? (teacher?'本节课件':'本节资料')+' · '+g.groupName : undefined}
      onClick={() => go({ page: 'materials', library: 'course', groupId: g.id, lessonId })}>
      {roomChrome ? <FolderClosed size={18}/> : <Library size={18} />}{roomChrome && !teacher ? '本节资料' : '本节课件'}{lesson.groups.length > 1 && ' · ' + g.groupName}
      <span /><ChevronRight size={17} /></button>)}
    <button type="button" className="edu-wide" title="本节练习" disabled={saving || offline}
      onClick={() => go({ page: 'papers', ...context })}>
      <NotebookPen size={18} />本节练习<span /><ChevronRight size={17} /></button>
    {roomChrome && !teacher && lesson.groups.map(g => <button type="button" key={'self-'+g.id}
      className="edu-wide" title={'小铃自测 · '+g.groupName} disabled={saving || offline}
      onClick={()=>go({page:'agent',groupId:g.id,
        q:'结合《'+(g.lectureTitle || g.name)+'》的核心要点，出 1 道理解自测题考我。'})}>
      <Rabbit size={18}/>小铃自测{lesson.groups.length>1?' · '+g.groupName:''}<span/><ChevronRight size={17}/>
    </button>)}
    {ended && <button type="button" className="edu-wide" title="课后答疑" disabled={saving || offline}
      onClick={() => go({ page: 'research', researchTab:teacher?'questions':'ask', ...context })}>
      <NotebookPen size={18} />课后答疑<span /><ChevronRight size={17} /></button>}
    {ended && lesson.groups.map(g => <button key={'agent-'+g.id} type="button" className="edu-wide"
      title={(teacher?'小铃课后出题':'小铃回顾本课')+' · '+g.groupName} disabled={saving || offline}
      onClick={()=>go({page:'agent',kind:teacher?'quiz':'outline',lessonId,groupId:g.id})}>
      <NotebookPen size={18} />{teacher?'小铃课后出题':'小铃回顾本课'}{lesson.groups.length>1?' · '+(roomChrome ? g.groupName : g.name):''}<span /><ChevronRight size={17} /></button>)}
    {teacher && active === 'recap' && <button type="button" className={roomChrome?'edu-wide':'primary'}
      title={roomChrome?'生成课后巩固':undefined} disabled={saving || offline}
      onClick={() => go({ page: 'compose', ...context })}>
      {roomChrome?<ClipboardPenLine size={18}/>:<NotebookPen size={18}/>}生成课后巩固{roomChrome && <span/>}</button>}
  </>;
  const choose = (lessonTool: Tool) => {
    go({ page:'lesson',lessonId,lessonTool }, true);
    tell('');
  };
  const retry = offline && <div className="ls-retry" role="status"><WifiOff size={17} />连接已中断
      <button type="button" onClick={reload}><RefreshCw size={16} />重连</button></div>;
  const connection = <>
    {retry}
    {notice && <div role="alert" className="ls-warning">{notice}</div>}
  </>;
  const followUp=<div className="lesson-small-links">
    {teacher && ended && <button type="button" disabled={saving||offline} onClick={()=>showEnd(true)}>小铃课后出题</button>}
    {teacher && <button type="button" disabled={saving||offline} onClick={()=>go({page:'compose',...context})}>手动命题</button>}
    {!teacher && ended && <button type="button" disabled={saving||offline}
      onClick={()=>go({page:'agent',kind:'outline',...context})}>小铃回顾本课</button>}
  </div>;
  if (mobile) return <MobileRoom {...{lesson,teacher,active,choose,auth,back,go,offline}}
    {...clock} finish={()=>command('finish')} saving={saving}>
    {connection}
    {active==='attendance' ? <MobileAttendance {...props} {...{teacher,offline,auth,user}}
      checkIn={code=>submit('check-in',{code})} onRecap={()=>choose('recap')} /> :
      active==='quiz' ? <MobileQuiz {...{lesson,teacher,interact}} saving={saving || offline}/> :
      <Interactions mobile links={followUp} {...{active,lesson,teacher,interact,choose,auth,go}} saving={saving || offline}/>}
    {teacher && ended && endedSheet && <LessonEnd {...{lesson,auth,go}} close={()=>showEnd(false)}/>}
  </MobileRoom>;
  if (roomChrome) return <DesktopRoom {...props}
    {...{ roomChrome, teacher, go, active, user, back, offline, choose, links, notice, interact }}
    busy={auth.busy} connection={active==='attendance' ? retry : connection}
    checkIn={code=>submit('check-in',{code})} clearNotice={()=>tell('')} auth={auth} accept={accept} failed={failed}/>;
  return <article className={'ls-room' + (teacher ? ' ls-teacher' : '')} data-version={lesson.version} data-active={active}>
    <header className="ls-title">
      <div>
        <small>{ended ? '课堂已结束' : '上课中'}</small>
        <strong>{lesson.groups[0].name}</strong>
        <span>{names(lesson)}</span>
      </div>
      {teacher && !ended && !offline && <button type="button" disabled={saving} onClick={() => command('finish')}>
        <DoorOpen size={18} />下课</button>}
    </header>
    {teacher && !ended && <Projection lesson={lesson} offline={offline} />}
    <LessonTools active={active} lesson={lesson} teacher={teacher} choose={choose} />
    {connection}
    {active !== 'attendance' && <Interactions {...{ active, lesson, teacher, interact, links }} saving={saving || offline} />}
    {active === 'attendance' && <div className="ls-side">
      <div className="ls-stats">
        <small>已到人数</small>
        <div aria-live="polite"><strong data-present={lesson.present}>{lesson.present}</strong> / {lesson.total} 人</div>
        <progress max={lesson.total || 1} value={lesson.present} aria-label="出勤进度" />
        <small>{stamp(lesson.startedAt)} 开始{lesson.endedAt && ' · ' + stamp(lesson.endedAt) + ' 结束'}</small>
      </div>
      {teacher ? !ended && !offline && <TeacherPanel {...props} /> :
        <StudentPanel {...props} checkIn={code => submit('check-in', { code })} />}
      {links}
    </div>}
    {active === 'attendance' && teacher && !offline && <AttendanceList lesson={lesson} saving={saving} command={command} />}
  </article>;
}
