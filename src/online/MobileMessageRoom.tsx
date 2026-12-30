import { useLayoutEffect, useRef, type ReactNode } from 'react';
import {
  ArrowUp, Bell, BellOff, BookOpen, Check, ChevronLeft, ChevronRight, CircleHelp, Ellipsis,
  FileText, Megaphone, MessageSquareText, Pin, Plus, RefreshCw, Search, Send, SwatchBook,
  Trash2, X, type LucideIcon,
} from 'lucide-react';
import { canNotify, type Detail, type MessageProps, type Room, type useDraft } from './message-data';
import { MessageFace } from './MobileMessageFace';
import './mobile-message-room.css';

type Thread = MessageProps & {room:string; data:Detail};
type Message = Detail['items'][number];
export type Drawer = 'tools' | 'quick' | undefined;
type Tools = readonly (readonly [LucideIcon,string,string])[];

// The class label is the course and teaching group at the time of the request.
function identity({room,members}:Detail) {
  const [course,...rest] = room.group.split(' · ');
  const name = rest.join(' · ') || room.title;
  const count = members.length + ' 人';
  if (room.kind==='class') return {title:name+' · 课程群',detail:course+' · '+count};
  if (room.kind==='team') return {title:room.title,detail:room.group+' · '+count};
  return {title:room.title, detail:room.group+(room.role==='teacher'?' · 教师':' · 同学')};
}

export function RoomBar({room,route,go,back,data}:MessageProps & {room:string;data?:Detail}) {
  const {messageTab:tab} = route;
  const group = data?.room.kind!=='direct';
  const title = tab==='info' ? group?'群聊详情':'聊天详情' : tab==='members' ? '会话成员' :
    tab==='history'?'查找聊天记录':tab==='shared'?'通知与分享':'消息';
  const open = (messageTab:string)=>go({page:'messages',room,messageTab});
  return <header className="lt-top">
    <button type="button" aria-label="返回" data-trial-back="page" onClick={back}><ChevronLeft size={24}/></button>
    {tab || !data ? <h2>{title}</h2> : <>
      <button type="button" className="lt-title" onClick={()=>open('info')}>
        <MessageFace name={data.room.title} kind={data.room.kind} size={40}/>
        <span><strong>{identity(data).title}
          {data.room.pinned && <Pin size={12} aria-label="已置顶"/>}
          {data.room.muted && <BellOff size={12} aria-label="免打扰"/>}
        </strong><small>{identity(data).detail}</small></span>
      </button>
      <button type="button" aria-label="查找聊天记录" onClick={()=>open('history')}><Search size={20}/></button>
      <button type="button" aria-label="会话详情" onClick={()=>open('info')}><Ellipsis size={23}/></button>
    </>}
  </header>;
}

export function RoomInfo({room,data,user,go,update,saving,reload,onAppearance}:Thread & {
  update: (next:Partial<Pick<Room,'pinned'|'muted'>> | {clearSeq:number})=>void;
  saving:boolean; reload:()=>void;
}) {
  const {room:entry,members} = data;
  const {title,detail} = identity(data);
  const open = (messageTab:string)=>go({page:'messages',room,messageTab});
  return <div className="lt-panel">
    <section className="lt-id">
      <MessageFace name={entry.title} kind={entry.kind} size={60}/>
      <h3>{title}</h3><p>{detail}</p>
    </section>
    <section className="lt-sheet">
      <button className="lt-row" aria-label="会话成员" onClick={()=>open('members')}>
        会话成员<em>{members.length} 人</em><ChevronRight/>
      </button>
      {entry.kind!=='direct' && <button className="lt-members" aria-label="查看群成员" onClick={()=>open('members')}>
        {members.slice(0,5).map(person=><span key={person.memberId}>
          <MessageFace name={person.name} size={40}/><small>{person.name}</small>
        </span>)}
      </button>}
    </section>
    <section className="lt-sheet">
      <button className="lt-row" onClick={()=>open('history')}><Search/>查找聊天记录<ChevronRight/></button>
      <button className="lt-row" onClick={()=>open('shared')}><Megaphone/>通知与分享<ChevronRight/></button>
      {user.active?.role==='student' && <button className="lt-row"
        onClick={()=>go({page:'research',researchTab:'ask',groupId:entry.groupId})}><CircleHelp/>发起同问<ChevronRight/></button>}
    </section>
    <section className="lt-sheet">
      <button className="lt-row" aria-label="置顶会话" aria-pressed={entry.pinned} disabled={saving}
        onClick={()=>update({pinned:!entry.pinned})}><Pin/>置顶会话<i aria-hidden/></button>
      <button className="lt-row" aria-label="消息免打扰" aria-pressed={entry.muted} disabled={saving}
        onClick={()=>update({muted:!entry.muted})}><BellOff/>消息免打扰<i aria-hidden/></button>
    </section>
    <section className="lt-sheet">
      <button className="lt-row" onClick={reload}><RefreshCw/>刷新会话<ChevronRight/></button>
      {onAppearance && <button className="lt-row" onClick={onAppearance}><SwatchBook/>切换外观<ChevronRight/></button>}
    </section>
    <section className="lt-sheet">
      <button className="lt-clear" disabled={saving || !entry.lastSeq} onClick={()=>{
        if (window.confirm('清空「'+entry.title+'」的聊天记录？仅清空本人视图，保留未发送的草稿。'))
          update({clearSeq:entry.lastSeq});
      }}><Trash2 size={16}/>清空聊天记录</button>
    </section>
  </div>;
}

const date = new Intl.DateTimeFormat('sv-SE',{
  timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',
});
function sentAt(value:string) {
  const time=date.format(new Date(value));
  return time.slice(0,10)===date.format(new Date()).slice(0,10)?time.slice(11):time;
}
function highlight(text:string,q:string) {
  const index=text.toLowerCase().indexOf(q.toLowerCase());
  return !q || index<0 ? text : <>{text.slice(0,index)}<mark>{text.slice(index,index+q.length)}</mark>{text.slice(index+q.length)}</>;
}

export function RoomSearch({room,route,data,go,user,label,pager}:Thread & {label:string;pager:ReactNode}) {
  const members = route.messageTab==='members';
  const q = route.q || '';
  const names = data.members.filter(p=>p.name.toLowerCase().includes(q.toLowerCase()));
  const search = (q:string)=>go({...route,q:q.trim()||undefined,offset:0},true);
  return <div className="lt-panel">
    <form role="search" className="lt-query" onSubmit={event=>{
      event.preventDefault();
      search(String(new FormData(event.currentTarget).get('q') || ''));
    }}>
      <button type="submit" aria-label="搜索"><Search size={17}/></button>
      <input type="search" name="q" maxLength={60} aria-label={label} placeholder={label} key={q}
        defaultValue={q} onChange={event=>{if (!event.target.value && q) search('');}}/>
      {q && <button type="button" onClick={()=>search('')} aria-label="清除搜索"><X size={17}/></button>}
    </form>
    <div className="lt-count">{members?'会话成员 · '+names.length+' 人':(q?'找到 ':'共 ')+data.total+' 条消息'}</div>
    <section className="lt-sheet" role={members?undefined:'log'} aria-label={members?'会话成员':'聊天记录'}>
      {members ? names.map(person=><div className="lt-row" key={person.memberId}>
        <MessageFace name={person.name} size={36}/><span>{highlight(person.name,q)}</span><em>{person.role==='teacher'?'教师':'学生'}</em>
      </div>) : [...data.items].reverse().map(item=><button type="button" key={item.id} className="lt-hit"
        onClick={()=>go({page:'messages',room,focusSeq:item.seq})}>
        <MessageFace name={item.sender} size={36}/>
        <span><strong>{item.senderId===user.active?.memberId?'我':item.sender}
          <time dateTime={item.createdAt}>{sentAt(item.createdAt)}</time>
        </strong><span>{highlight(item.body,q)}</span></span>
      </button>)}
    </section>
    {pager}
    {!(members?names:data.items).length && <div className="lt-empty">
      <span aria-hidden className="letter-pet pose-mail"/>{members?'未找到该成员':'没有匹配的记录'}
    </div>}
  </div>;
}

const notices={notice:'班级通知',lesson:'课堂通知',task:'作业提醒',text:''};

export function Bubble({room,item,mine,group,go,previous,last,user,focused}: Pick<Thread,'room'|'go'|'user'> & {
  item:Message; previous?:Message; mine:boolean; group:boolean; last:boolean; focused:boolean;
}) {
  const when=sentAt(item.createdAt);
  const prefix=item.body.match(/^【([^】]{2,12})】\s*([\s\S]+)$/);
  const tag=notices[item.kind] || prefix?.[1];
  const task=!mine && item.recipientId && user.active?.role==='student';
  const Icon=item.kind==='task'?Bell:item.kind==='text'?FileText:Megaphone;
  return <article data-me={mine} data-found={focused}>
    {(!previous || when!==sentAt(previous.createdAt)) && <time dateTime={item.createdAt}>{when}</time>}
    {tag ? <button type="button" className="lt-card" data-kind={item.kind==='text'?'file':'notice'}
      aria-label={task?'打开作业':'查看通知与分享'}
      onClick={()=>go(task ? {page:'answer',recipientId:item.recipientId} : {page:'messages',room,messageTab:'shared'})}>
      <strong><Icon size={16}/>{tag}</strong>
      <span className={'letter-pet '+(item.kind==='text'?'pose-headset':'pose-mail')} aria-hidden/>
      <p>{prefix && prefix[1]===tag ? prefix[2] : item.body}</p>
      <small>{mine?'我':item.sender}<span>{task && <><BookOpen size={15}/>打开作业</>}<ChevronRight size={15}/></span></small>
    </button> : <div className="lt-line">
      <MessageFace name={item.sender} size={34} warm={!mine && group}/>
      <div>{group && !mine && <span>{item.sender}</span>}<p className="lt-bubble">{item.body}</p></div>
    </div>}
    {mine && last && <small className="lt-read"><Check size={12}/>已发送</small>}
  </article>;
}

export function RoomEntry({draft,room,submit,drawer,select,replies,tools}:{
  draft:ReturnType<typeof useDraft>;room:Room; submit:()=>void; drawer:Drawer;
  select:(v:Drawer)=>void; replies:string[]; tools:Tools;
}) {
  const input=useRef<HTMLTextAreaElement>(null);
  const {value,error,saving}=draft;
  const typed=!!value.trim();
  useLayoutEffect(()=>{
    if (!input.current) return;
    input.current.style.height='auto';
    input.current.style.height=input.current.scrollHeight+2+'px';
  },[value]);
  const insert=(body:string)=>{
    draft.change(value+body);
    select(undefined);
    input.current?.focus();
  };
  return <footer className="lt-dock">
    {error && <p role="alert" className="mat-error">{error} 草稿已保留。</p>}
    <form onSubmit={event=>{event.preventDefault();submit();}}>
      <button type="button" aria-label="快捷短语" aria-expanded={drawer==='quick'}
        onClick={()=>select(drawer==='quick'?undefined:'quick')}><MessageSquareText size={22}/></button>
      <textarea ref={input} rows={1} aria-label="消息内容" value={value} maxLength={2000} disabled={saving}
        placeholder={room.kind==='direct'?'发消息给 '+room.title+'…':'发一条群消息…'}
        onFocus={()=>select(undefined)} onChange={event=>draft.change(event.target.value)}
        onKeyDown={event=>{
          if (event.key==='Enter' && !event.nativeEvent.isComposing && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            submit();
          }
        }}/>
      {typed ? <button type="submit" className="lt-send" aria-label={saving?'发送中':error?'重试发送':'发送'}
        disabled={saving}><ArrowUp size={21}/></button> :
        <button type="button" aria-label="快捷回复与工具" aria-expanded={drawer==='tools'}
          onClick={()=>select(drawer==='tools'?undefined:'tools')}>{drawer==='tools'?<X size={22}/>:<Plus size={23}/>}</button>}
    </form>
    {drawer==='quick' && <div className="lt-quick">
      <h4>快捷回复<small>填入草稿</small></h4>
      {replies.map(body=><button key={body} disabled={saving || value.length+body.length>2000}
        onClick={()=>insert(body)}>{body}<Send size={15}/></button>)}
    </div>}
    {drawer==='tools' && <div className="lt-tools">
      {tools.map(([Icon,label,body])=>(body!=='【课堂通知】' || room.kind!=='class' || canNotify(room)) &&
        <button key={label} disabled={saving || value.length+body.length>2000}
          onClick={()=>insert(body)}><span><Icon size={23}/></span>{label}</button>)}
    </div>}
  </footer>;
}
