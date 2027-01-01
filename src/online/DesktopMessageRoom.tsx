import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowUp, ArrowUpRight, Bell, BellOff, ChevronDown, ChevronLeft, ChevronRight,
  CirclePlus, CloudOff, Ellipsis, FileText, Megaphone, PenLine, Pin, RefreshCw,
  Search, Send, Trash2, UsersRound, X, type LucideIcon,
} from 'lucide-react';
import { DesktopMessageFace as Face } from './DesktopMessageFace';
import { box, canNotify, forbidden, useMessages, type Detail, type MessageProps,
  type Room, type useDraft } from './message-data';
import { useMutation } from './study';
import { Pager, Pending } from './StudyTools';
import './desktop-message-room.css';

type Item = Detail['items'][number];
type Member = Detail['members'][number];
type Live = MessageProps & {
  room:string; data:Detail; deny:()=>void; reload:()=>void; refreshList?:()=>void;
};
type Panel = 'info'|'history'|'members'|'shared';
type Tools = readonly (readonly [LucideIcon,string,string])[];
const local = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',
  day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function when(iso:string) {
  const value=local.format(new Date(iso)), date=value.slice(0,10);
  const day=date===local.format(new Date()).slice(0,10)?'今天':
    date===local.format(new Date(Date.now()-86400000)).slice(0,10)?'昨天':date;
  return { day, time:value.slice(11,16) };
}
function heading({data:{room,members},user}: Live) {
  const [course,...groups]=room.group.split(' · ');
  const group=groups.join(' · ')||room.group;
  const teacher=user.active?.role==='teacher';
  if (room.kind==='class') return {
    title:(teacher?group:course)+' · 课程群',
    detail:(teacher?course:group)+' · '+members.length+' 人',
  };
  if (room.kind==='team') return {title:room.title,detail:room.group+' · '+members.length+' 人'};
  return {title:room.title,detail:room.group+' · '+(room.role==='teacher'?'教师':'同学')};
}

function Modal({title,close,closeLabel,children,className,busy=false}:{
  title:string; close:()=>void; closeLabel:string; children:ReactNode; className:string; busy?:boolean;
}) {
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const el=ref.current!;
    const shell=el.closest('.pmi')!;
    const adjust=()=>el.style.setProperty('--pmr-left',shell.getBoundingClientRect().left+'px');
    adjust();
    const resize=new ResizeObserver(adjust);
    resize.observe(shell);
    el.showModal();
    return ()=>{resize.disconnect();el.close();};
  },[]);
  return <dialog ref={ref} aria-label={title} className={'pmr-modal '+className}
    onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <header><h3>{title}</h3><button aria-label={closeLabel} disabled={busy} onClick={close}><X/></button></header>
    {children}
  </dialog>;
}

export function DesktopEntry({draft,room,submit,replies,tools}:{
  draft:ReturnType<typeof useDraft>;room:Room;submit:()=>void;replies:string[];tools:Tools;
}) {
  const [opened,show]=useState(false);
  const text=useRef<HTMLTextAreaElement>(null);
  const {value,error,saving}=draft;
  function insert(content:string) {
    const input=text.current;
    const start=input?.selectionStart??value.length,end=input?.selectionEnd??start;
    draft.change(value.slice(0,start)+content+value.slice(end));
    show(false);
    requestAnimationFrame(()=>{
      text.current?.focus();
      text.current?.setSelectionRange(start+content.length,start+content.length);
    });
  }
  return <div className="msg-compose pmr-compose">
    {error && <p role="alert" className="pmr-alert"><CloudOff/>{error} 消息仍在草稿中。</p>}
    <section>
      <button className="pmr-quick" aria-label="快捷回复与工具" aria-expanded={opened}
        disabled={saving} onClick={()=>show(true)}><CirclePlus/>快捷回复<ChevronDown/></button>
      <textarea ref={text} aria-label="消息内容" placeholder={room.kind==='direct'?'发消息给 '+room.title+'…':'发一条群消息…'}
        value={value} rows={2} disabled={saving} maxLength={2000} onChange={e=>draft.change(e.target.value)}
        onKeyDown={e=>{
          if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.nativeEvent.keyCode!==229) {
            e.preventDefault();
            if(!e.repeat)submit();
          }
        }}/>
      <footer><small>Shift + Enter 换行</small>{value.length>=1800 && <small>{value.length} / 2000</small>}
        <button className="pmr-send" disabled={!value.trim()||saving} onClick={submit}>
          {saving?'发送中':error?'重试发送':'发送'}<ArrowUp/>
        </button>
      </footer>
    </section>
    {opened && <Modal title="消息工具" closeLabel="关闭工具" close={()=>show(false)} className="msg-tools pmr-tools">
      <div>{tools.map(([Icon,label,body])=>
        (body!=='【课堂通知】'||room.kind!=='class'||canNotify(room)) &&
        <button key={label} disabled={saving || body.length+value.length>2000} onClick={()=>insert(body)}>
          <Icon/>{label}
        </button>)}</div>
      <section><h4>快捷回复</h4><small>点击填入草稿</small></section>
      {replies.map(reply=><button key={reply} disabled={saving || reply.length+value.length>2000}
        onClick={()=>insert(reply)}>{reply}<Send/></button>)}
    </Modal>}
  </div>;
}

const notices = {notice:'班级通知',lesson:'课堂通知',task:'作业提醒',text:''};
function headingOf(item:Item) {
  const label=item.body.match(/^【([^】]{2,12})】(?=.+)/)?.[1];
  return notices[item.kind] || label;
}
export function DesktopBubble({item,previous,mine,focused,go,user,showShared}:{
  item:Item;previous?:Item;mine:boolean;focused:boolean;showShared:()=>void;
} & Pick<MessageProps,'go'|'user'>) {
  const {day,time}=when(item.createdAt);
  const newDay=!previous||when(previous.createdAt).day!==day;
  const compact=!!previous && previous.senderId===item.senderId && !newDay && when(previous.createdAt).time===time;
  const tag=headingOf(item);
  // Keep the original share prefix as part of its message when selecting or copying.
  const prefix=tag && item.body.startsWith('【'+tag+'】')?'【'+tag+'】':'';
  const open=!mine&&item.recipientId&&user.active?.role==='student';
  const Icon=item.kind==='task'?Bell:item.kind==='text'?FileText:Megaphone;
  return <>
    {newDay && <time className="pmr-day" dateTime={item.createdAt}>{day}</time>}
    <article data-own={mine} data-found={focused} data-grouped={compact}>
      <Face name={item.sender} size={44}/>
      <section>
        {!compact && <header>{!mine && <b>{item.sender}</b>}<time dateTime={item.createdAt}>{time}</time></header>}
        {tag?<button className="pmr-card" aria-label={open?'打开作业':'查看通知与分享'}
          onClick={()=>open?go({page:'answer',recipientId:item.recipientId}):showShared()}>
          {!prefix && <strong><Icon/>{tag}<ChevronRight/></strong>}
          <p>{prefix && <strong><Icon/>{prefix}<ChevronRight/></strong>}{item.body.slice(prefix.length)}</p>
          {open && <span>打开作业<ArrowUpRight/></span>}
        </button>:<p className="pmr-text">{item.body}</p>}
      </section>
    </article>
  </>;
}

type SideProps = {p:Live;change:(value:Panel|undefined)=>void};
function Details({p,change}:SideProps) {
  const {data,auth,room,go,user,deny,refreshList,reload,route}=p;
  const {lastSeq,groupId,muted,pinned,kind}=data.room;
  const {title,detail}=heading(p);
  const {saving,write}=useMutation(auth);
  const [clear,setClear]=useState<number>();
  const [error,fail]=useState('');
  const people=data.members;
  const group=kind!=='direct';
  // The snapshot is captured at dialog open. Later polling can add messages
  // to the timeline, but must never advance the user's confirmed watermark.
  function update(patch: {clearSeq:number}|{muted:boolean}|{pinned:boolean}) {
    fail('');
    void write(box('update'),{room,...patch},()=>{
      refreshList?.();
      if ('clearSeq' in patch) {
        setClear(undefined);
        change(undefined);
        if (route.focusSeq || route.offset) {
          go({...route,room,messageTab:undefined,offset:undefined,focusSeq:undefined,inboxRecord:undefined},true);
          return;
        }
      }
      reload();
    },e=>{
      if(forbidden(e)) deny();
      else {
        // A lost response may still have applied. Re-read the server before retrying.
        reload();
        refreshList?.();
        fail('未能确认操作结果，请核对后重试。');
      }
    });
  }
  return <div className="pmr-options">
    <div className="pmr-title"><Face name={title} kind={kind} size={62}/>
      <div><b>{title}</b><small>{detail}</small></div>
    </div>
    <button className="pmr-row" aria-label="会话成员" onClick={()=>change('members')}>
      <UsersRound/>{group?user.active?.role==='teacher'?'班级成员':'群成员':'会话成员'}
      <small>{people.length} 人</small><ChevronRight/>
    </button>
    {group && <div className="pmr-faces">{people.slice(0,6).map(m=>
      <Face key={m.memberId} name={m.name} size={44}/>)}</div>}
    <button className="pmr-row" onClick={()=>change('history')}><Search/>查找聊天记录<ChevronRight/></button>
    <button className="pmr-row" aria-label="通知与分享" onClick={()=>change('shared')}>
      <Megaphone/>通知与分享
      {data.items.length===data.total && <small>{data.items.filter(headingOf).length} 条</small>}
      <ChevronRight/>
    </button>
    <button className="pmr-row pmr-break" aria-label="置顶会话" aria-pressed={pinned} disabled={saving}
      onClick={()=>update({pinned:!pinned})}><Pin/>置顶聊天<i/></button>
    <button className="pmr-row" aria-label="消息免打扰" aria-pressed={muted} disabled={saving}
      onClick={()=>update({muted:!muted})}><BellOff/>消息免打扰<i/></button>
    {error && !clear && <p className="pmr-alert" role="alert">{error}</p>}
    <button className="pmr-row pmr-danger pmr-break" disabled={saving||!lastSeq}
      onClick={()=>{fail('');setClear(lastSeq);}}><Trash2/>清空聊天记录</button>
    {user.active?.role==='student' && <button className="pmr-row"
      onClick={()=>go({page:'research',researchTab:'ask',groupId})}><PenLine/>发起同问<ChevronRight/></button>}
    {canNotify(data.room) && user.active?.role==='teacher' && <button className="pmr-row"
      onClick={()=>go({page:'messages',messageTab:'notice',groupId})}><Megaphone/>发通知<ChevronRight/></button>}
    {clear!==undefined && <Modal title="清空聊天记录？" closeLabel="关闭确认" className="pmr-clear" busy={saving}
      close={()=>{fail('');setClear(undefined);}}>
      <p>仅清空本次会话里「{title}」的记录，不影响{group?'班级成员':'对方'}。</p>
      {error && <p className="pmr-alert" role="alert">{error}</p>}
      <footer><button disabled={saving} onClick={()=>{fail('');setClear(undefined);}}>取消</button>
        <button disabled={saving} onClick={()=>update({clearSeq:clear})}>清空</button>
      </footer>
    </Modal>}
  </div>;
}

function Find({value,label,change,submit}:{
  value:string;label:string;change:(q:string)=>void;submit:()=>void;
}) {
  return <form className="pmr-search" role="search" onSubmit={e=>{e.preventDefault();submit();}}>
    <button type="submit" aria-label="搜索"><Search/></button>
    <input type="search" aria-label={label} placeholder={label} maxLength={60} value={value}
      onChange={e=>change(e.target.value)}/>
  </form>;
}
function Members({p,change}:SideProps) {
  const {data,user,go}=p;
  const me=user.active?.memberId;
  const [q,filter]=useState(p.route.inboxMembers?.query ?? '');
  const [peer,pick]=useState<string>();
  const [start,setStart]=useState(p.route.inboxMembers?.offset ?? 0);
  const member=data.members.find(m=>m.memberId===peer);
  const visible=data.members.filter(m=>m.name.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()));
  const perPage=user.active?.role==='teacher'?5:30;
  const offset=Math.min(start,Math.max(0,Math.ceil(visible.length/perPage)-1)*perPage);
  const search=(value:string)=>{filter(value);setStart(0);};
  const role=(m:Member)=>m.memberId===me?'我':m.role==='teacher'?'教师':'学生';
  return <>
    {member?<section className="pmr-person">
      <div className="pmr-title"><Face name={member.name} size={60}/>
        <div><b>{member.name}</b><small>{data.room.group} · {role(member)}</small></div>
      </div>
      {member.memberId!==me && <button className="pmr-send" onClick={()=>{
        // Preserve the group, member search and page before opening the private thread.
        go({...p.route,room:data.room.room,inboxMembers:{query:q,offset}},true);
        go({page:'messages',memberId:member.memberId,groupId:data.room.groupId});
      }}>发私信<ArrowUpRight/></button>}
      <button className="pmr-link" onClick={()=>pick(undefined)}>返回成员列表<ChevronRight/></button>
    </section>:<>
      <Find label="搜索成员姓名" value={q} change={search} submit={()=>search(q.trim())}/>
      <p className="pmr-count">{q?'找到 '+visible.length+' 位成员':'会话成员 · '+visible.length+' 人'}</p>
      <div className="pmr-members">
        {visible.slice(offset,offset+perPage).map(m=><button key={m.memberId} className="pmr-row" aria-label={'查看成员 '+m.name}
          disabled={m.memberId===me} onClick={()=>pick(m.memberId)}>
          <Face name={m.name} size={41}/><span>{m.name}</span>
          {(m.role==='teacher' || m.memberId===me) && <small>{role(m)}</small>}
          {m.memberId!==me && <ChevronRight/>}
        </button>)}
        {!visible.length && <p className="pmr-count">暂无匹配成员</p>}
      </div>
      <Pager route={{page:'messages',limit:perPage,offset}} total={visible.length} go={r=>setStart(r.offset||0)}/>
    </>}
    <button className="pmr-link" onClick={()=>change('info')}>返回{data.room.kind==='direct'?'聊天详情':'群聊详情'}<ChevronRight/></button>
  </>;
}
function Match({text,q}:{text:string;q:string}) {
  const i=q?text.toLowerCase().indexOf(q.toLowerCase()):-1;
  return i<0?<>{text}</>:<>{text.slice(0,i)}<mark>{text.slice(i,i+q.length)}</mark>{text.slice(i+q.length)}</>;
}
function Records({p,change,shared}:{shared:boolean}&SideProps) {
  const {auth,room,route,go,deny}=p;
  const previous=route.inboxRecord?.shared===shared ? route.inboxRecord : undefined;
  const [draft,type]=useState(previous?.query ?? '');
  const [q,filter]=useState(previous?.query ?? '');
  const [offset,page]=useState(previous?.offset ?? 0);
  const result=useMessages<Detail>(auth,'detail',{room,shared:shared||undefined,offset,q,limit:12});
  const {data,denied,error,reload}=result;
  useEffect(()=>{if(denied)deny();},[denied,deny]);
  const matches=useRef<HTMLDivElement>(null);
  const selected=previous && previous.offset===offset && previous.query===q ? previous.selected : undefined;
  useLayoutEffect(()=>{
    if (!selected || !matches.current) return;
    matches.current.querySelector('[data-last-match=true]')?.scrollIntoView({block:'nearest'});
  },[selected,!!data]);
  function search(value:string) {
    if(q===value && !offset)reload();
    page(0);
    filter(value);
  }
  return <>
    <Find value={draft} label={shared?'搜索通知与分享':'搜索聊天记录'}
      change={v=>{type(v);if(!v)search('');}} submit={()=>search(draft.trim())}/>
    {!data?<Pending {...result}/>:<>
      {error && <p className="pmr-alert" role="alert">{error}<button onClick={reload}>重试</button></p>}
      <p className="pmr-count">{q?'找到':'共'} {data.total} 条消息</p>
      <div ref={matches} role="log" className="pmr-matches" key={JSON.stringify([q,offset])}>
        {data.items.slice().reverse().map(item=>{
          const {day,time}=when(item.createdAt);
          return <section key={item.id} data-last-match={selected===item.seq}>
            <header><Face name={item.sender} size={36}/><b>{item.sender}</b>
              <time dateTime={item.createdAt}>{day} {time}</time></header>
            {notices[item.kind] && <strong>{notices[item.kind]}</strong>}
            <p><Match text={item.body} q={q}/></p>
            <button aria-label="定位原消息" onClick={()=>{
              change(undefined);
              go({...route,room,messageTab:undefined,offset:undefined,focusSeq:item.seq,
                inboxRecord:{shared,query:q,offset,selected:item.seq}},true);
            }}>定位到原消息<ArrowUpRight/></button>
          </section>;
        })}
        {!data.total && <p className="pmr-count">没有匹配的记录</p>}
      </div>
      <Pager route={{page:'messages',limit:12,offset}} total={data.total} go={r=>page(r.offset||0)}/>
    </>}
    <button className="pmr-link" onClick={()=>change('info')}>{p.data.room.kind==='direct'?'聊天详情':'群聊详情'}<ChevronRight/></button>
  </>;
}

export function DesktopMessageRoom({pager,composer,timeline,...p}:Live & {
  pager:ReactNode;composer:ReactNode;timeline:(showShared:()=>void,searching:boolean)=>ReactNode;
}) {
  const {route,data,back,user,reload,go}=p;
  const initial=route.inboxMembers?'members':route.messageTab;
  const [panel,change]=useState<Panel|undefined>(
    initial==='info'||initial==='history'||initial==='shared'||initial==='members'?initial:undefined);
  const group=data.room.kind!=='direct';
  const {title,detail}=heading(p);
  const label=panel==='history'?'查找聊天记录':panel==='shared'?'通知与分享':
    panel==='members'?(group?user.active?.role==='teacher'?'班级成员':'群成员':'会话成员'):
    group?'群聊详情':'聊天详情';
  const close=()=>{
    if (route.inboxMembers || route.inboxRecord) go({...route,inboxMembers:undefined,inboxRecord:undefined},true);
    change(undefined);
  };
  const top=!!route.offset || !!route.focusSeq;
  const original=route.inboxRecord;
  const returnToSearch=()=>change(original?.shared?'shared':'history');
  return <div className="pmi-room" data-pmi-inspect={!!panel} onKeyDown={e=>{
    if (panel && e.key==='Escape' && !e.nativeEvent.isComposing && !e.currentTarget.querySelector('dialog[open]')) close();
  }}>
    <section className="pmr-thread">
      <header className="pmr-top">
        <button className="pmr-up" aria-label="返回" onClick={panel?close:original?returnToSearch:back}><ChevronLeft/></button>
        <div><h2>{title}</h2><small>{detail}</small></div>
        <button aria-label="刷新会话" title="刷新会话" onClick={reload}><RefreshCw/></button>
        <button aria-label={panel?'在会话中查找':'查找聊天记录'} title="查找聊天记录"
          onClick={()=>change('history')}><Search/></button>
        <button aria-label="会话详情" title="会话详情" aria-expanded={!!panel} onClick={()=>change('info')}><Ellipsis/></button>
      </header>
      {pager}
      {timeline(()=>change('shared'),panel==='history'||panel==='shared')}
      {original && !panel && <button className="pmr-return" onClick={returnToSearch}>返回查找结果</button>}
      {top && <button className="pmr-return"  onClick={()=>go({...route,messageTab:undefined,
        offset:undefined,focusSeq:undefined,inboxRecord:undefined},true)}>回到最新消息<ChevronDown/></button>}
      {composer}
    </section>
    {panel && <section className="pmi-detail" aria-label={label}>
      <header><h3>{label}</h3><button aria-label="关闭详情" onClick={close}><X/></button></header>
      <div key={panel} className="pmr-inside">
        {panel==='info'?<Details {...{p,change}}/>:panel==='members'?<Members {...{p,change}}/>:
          <Records {...{p,change}} shared={panel==='shared'}/>}
      </div>
    </section>}
  </div>;
}
