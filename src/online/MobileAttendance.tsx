import { useEffect, useState } from 'react';
import { ArrowRight, BadgeCheck, Check, ChevronRight, MapPin, RefreshCw, Search, SlidersHorizontal, TicketCheck } from 'lucide-react';
import type { Controls, User } from './auth';
import type { Attendance, Lesson } from './lesson';
import type { Panel } from './Lessons';
import { lectureText, useAcademic, type Group } from './study';
import './mobile-attendance.css';

type Props = Panel & {
  teacher:boolean; offline:boolean; auth:Controls; user:User;
  onRecap:()=>void; checkIn:(code:string)=>void;
};
const states:Record<Attendance,string> = {absent:'未到',present:'已到',pending:'待审批',rejected:'补签未通过'};
const dayInShanghai = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'});
const percent = (l:Lesson)=>Math.round(100*l.present/Math.max(l.total,1));

function AttendanceMeter({lesson}:{lesson:Lesson}) {
  const value=percent(lesson);
  return <div className="dl-meter" role="progressbar" aria-label="出勤进度" aria-valuenow={value}>
    <i style={{width:value+'%'}}/>
  </div>;
}

function Roll({lesson,command,saving}:Pick<Panel,'lesson'|'command'|'saving'>) {
  const [query,search]=useState('');
  const [filter,setFilter]=useState<'unsigned'|Attendance|''>('unsigned');
  const [limit,more]=useState(20);
  const select=(v:typeof filter)=>{setFilter(v);more(20);};
  const roster=lesson.roster || [];
  const pending=roster.filter(p=>p.status==='pending');
  const needle=query.toLocaleLowerCase().trim();
  const found=roster.filter(p=>(filter==='unsigned'?p.status!=='present':!filter || filter===p.status) &&
    (p.name+' '+p.number).toLocaleLowerCase().includes(needle));
  const rows=[...found.filter(p=>p.status==='pending'),...found.filter(p=>p.status!=='pending')];
  const absent=Math.max(0,lesson.total-lesson.present);
  const extra=filter!=='unsigned' && filter!=='present';
  return <section className="ls-roll ma-roll" aria-label="出勤名单">
    {!!pending.length && <button type="button" className="dl-link ma-pending"
      onClick={()=>{search('');select('pending');}}>{pending.length} 人待审批<ChevronRight size={15}/></button>}
    <div className="dl-row dl-filters">
      <button type="button" aria-pressed={filter==='unsigned'} onClick={()=>select('unsigned')}>未签 {absent}</button>
      <button type="button" aria-pressed={filter==='present'} onClick={()=>select('present')}>已签 {lesson.present}</button>
      <label className="ma-filter" data-active={extra}>
        <SlidersHorizontal size={15}/>
        <select aria-label="筛选出勤状态" value={filter}
          onChange={e=>select(e.target.value as typeof filter)}>
          <option value="unsigned">全部未签</option>
          <option value="">全部状态</option>
          {Object.entries(states).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="dl-search">
        <Search size={16}/>
        <input aria-label="查找出勤成员" type="search" placeholder="搜姓名/学号" value={query}
          onChange={e=>{search(e.target.value);more(20);}}/>
      </label>
    </div>
    {extra && <small>{filter?states[filter]:'全部状态'} · {found.length} 人</small>}
    {!rows.length && <div className="dl-empty">{!lesson.total?'暂无成员':
      !absent && !needle && filter==='unsigned'?'全班已签到':'没有匹配的成员'}</div>}
    {rows.slice(0,limit).map(row=>{
      const here=row.status==='present';
      const id='roll-'+row.memberId;
      return <div key={row.memberId} className="dl-row dl-contact ls-person" data-status={row.status}>
        <i aria-hidden="true">{Array.from(row.name).at(-1)}</i>
        <b>{row.name}</b>
        <small id={id}>{row.number}{!lesson.endedAt && row.status==='rejected' && ' · 补签未通过'}</small>
        {lesson.endedAt ? <small>{states[row.status]}</small> : row.status==='pending' ?
          <div className="ma-review">
            <button className="dl-silent" type="button" disabled={saving} aria-label={'拒绝补签 '+row.name}
              aria-describedby={id} onClick={()=>command('reject',row)}>拒绝</button>
            <button className="dl-main" type="button" disabled={saving} aria-label={'批准补签 '+row.name}
              aria-describedby={id} onClick={()=>command('approve',row)}>确认补签</button>
          </div> :
          <button className="dl-like" type="button" aria-pressed={here} disabled={saving}
            aria-label={(here?'设为未到 ':'设为已到 ')+row.name} aria-describedby={id} onClick={()=>command('mark',row)}>
            {here?<><Check size={15}/>已到</>:'补签'}
          </button>}
      </div>;
    })}
    {rows.length>limit && <button type="button" className="dl-link ma-more" onClick={()=>more(limit+20)}>
      显示更多 · {rows.length-limit} 人</button>}
  </section>;
}

function TeacherTicket({lesson,remaining,open,command,saving,room,offline}:Panel & {room:string;offline:boolean}) {
  const valid=!lesson.endedAt && open && !offline && !!lesson.code;
  const code=valid?lesson.code:undefined;
  return <>
    <section className="dl-pass" data-closed={!valid}>
      {!lesson.endedAt && <>
        <div className="dl-boarding">
          <div className="dl-row">
            <span className="dl-dot" data-off={!valid}>{offline?'等待重连':valid?'课堂口令':'签到已关闭'}</span>
            <small><MapPin size={14}/>{room}</small>
          </div>
          <div className="dl-number" aria-label={valid?'当前签到口令':undefined} data-lesson-code={valid || undefined}>
            {(code || '––––').split('').map((d,i)=><span key={i}>{d}</span>)}
            <span className="pet" aria-hidden="true" data-ling="greet"/>
          </div>
        </div>
        <div className="dl-rip" aria-hidden="true"/>
      </>}
      <div className="dl-control">
        <div className="dl-row">
          <strong aria-live="polite">已到 <b data-present={lesson.present}>{lesson.present}</b> / {lesson.total} 人</strong>
          <b>{percent(lesson)}%</b>
        </div>
        <AttendanceMeter lesson={lesson}/>
        {!lesson.endedAt && !offline && <div className="dl-actions">
          {valid && <button type="button" aria-label="更换口令" className="dl-silent" disabled={saving}
            onClick={()=>command('rotate')}><RefreshCw size={16}/>换口令</button>}
          <button type="button" aria-label={valid?'关闭签到':'开启签到'} className="dl-main" disabled={saving}
            onClick={()=>command(valid?'close':'open')}>{valid?'结束签到':'重新开启'}</button>
        </div>}
        {valid && remaining.startsWith('00:') && <small className="ma-expiry">口令剩余 {remaining}</small>}
      </div>
    </section>
    {!offline && <Roll {...{lesson,command,saving}}/>}
  </>;
}

function StudentTicket({lesson,open,remaining,command,saving,user,checkIn,onRecap,group,room}:
  Pick<Props,'lesson'|'open'|'remaining'|'command'|'saving'|'user'|'checkIn'|'onRecap'> & {group?:Group;room:string}) {
  const [code,fill]=useState('');
  const signed=lesson.status==='present';
  const pending=lesson.status==='pending';
  const canCheck=!lesson.endedAt && open && !pending && !signed;
  useEffect(()=>{if(!canCheck) fill('');},[canCheck]);
  const groupName=lesson.groups.map(g=>g.groupName).join('、');
  const topic=group && lectureText(group);
  return <>
    <section className={'dl-pass'+(signed?' is-signed':'')}>
      <div className="dl-travel">
        <div className="dl-tag"><MapPin size={15}/>{room}</div>
        <h2>{topic || lesson.groups[0].name}</h2>
        <span className="dl-pass-id">{groupName}</span>
      </div>
      <div className="dl-rip" aria-hidden="true"/>
      {signed ? <div className="dl-arrival">
        <span className="dl-stamp" role="status"><BadgeCheck size={22}/>已签到</span>
        <h2>{user.name}</h2>
        <p>{user.active?.number}</p>
        <div className="dl-subentry">
          <span><TicketCheck size={19}/>考勤已记录</span>
          <button type="button" onClick={onRecap}>课堂小结<ChevronRight size={15}/></button>
        </div>
      </div> : canCheck ? <form className="dl-entry" data-draft method="post" autoComplete="off"
        onSubmit={e=>{e.preventDefault();if(code.length===4 && !saving) checkIn(code);}}>
        <div className="dl-row">
          <h3>输入签到口令</h3>
          <span className="dl-dot">{remaining.startsWith('00:')?'剩余 '+remaining:'签到中'}</span>
        </div>
        <label className="dl-digit-field ls-input">
          <input aria-label="四位签到口令" type="text" inputMode="numeric" value={code} pattern="[0-9]{4}"
            required autoComplete="off" maxLength={4} readOnly={saving} autoFocus
            onChange={e=>fill(e.target.value.replace(/\D/g,'').slice(0,4))} onFocus={e=>e.currentTarget.select()}/>
          {[0,1,2,3].map(i=><span key={i} aria-hidden="true" data-focused={code.length===i} data-filled={!!code[i]}>
            {code[i] || ''}
          </span>)}
        </label>
        <button className="dl-main" type="submit" disabled={saving || code.length!==4}>确认签到<ArrowRight size={18}/></button>
      </form> : <div className="dl-arrival">
        <h3 role="status">{pending?'待审批':lesson.status==='rejected'?'补签未通过':lesson.endedAt?'未到':'签到已关闭'}</h3>
        {pending && <small>补签申请已提交</small>}
        {lesson.endedAt ? <button className="dl-main" type="button" onClick={onRecap}>查看本堂小结<ArrowRight size={18}/></button> :
          lesson.status==='absent' && <button type="button" className="dl-main" disabled={saving}
            onClick={()=>command('request')}>申请补签</button>}
      </div>}
    </section>
    <div className="dl-info" aria-live="polite">
      <span>本堂已到</span>
      <AttendanceMeter lesson={lesson}/>
      <b data-present={lesson.present}>{lesson.present} / {lesson.total}</b>
    </div>
  </>;
}

export function MobileAttendance(props:Props) {
  const {lesson,teacher,offline,auth}=props;
  // The snapshot freezes group names, but the live course detail can change.
  // Do not attach today's topic or room to an archived lesson or a merged class.
  const single=lesson.groups.length===1;
  const result=useAcademic<Group>(auth,'detail',{groupId:lesson.groups[0].id},single && !lesson.endedAt && !offline);
  const day=dayInShanghai.format(new Date(lesson.startedAt));
  const group=result.data?.lectureOn===day?result.data:undefined;
  const room=result.data?.room || (single?lesson.groups[0].groupName:'合班上课');
  return <>
    {teacher?<TeacherTicket {...props} room={room}/>:<StudentTicket {...props} group={group} room={room}/>}
    {result.error && <button className="dl-link" type="button" onClick={result.reload}>重试读取授课安排</button>}
  </>;
}
