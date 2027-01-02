import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowUp, Bell, BellOff, BookOpen, Check, ChevronLeft, ChevronRight, CircleHelp, Ellipsis,
  FileText, Megaphone, Keyboard, Mic, Pin, Plus, Search, Send,
  Trash2, X, type LucideIcon,
} from 'lucide-react';
import { canNotify, type Detail, type MessageProps, type Room, type useDraft } from './message-data';
import { ChatMedia, MediaPreview, VoiceButton, photoPreview } from './ChatMedia';
import { MessageFace, roomName } from './MobileMessageFace';
import './mobile-message-room.css';

type Thread = MessageProps & {room:string; data:Detail};
type Message = Detail['items'][number];
export type Drawer = 'tools' | 'quick' | 'more' | 'voice' | 'emoji' | undefined;
type Tools = readonly (readonly [LucideIcon,string,string])[];

export function RoomBar({room,route,go,back,data}:MessageProps & {room:string;data?:Detail}) {
  const {messageTab:tab} = route;
  const group = data?.room.kind!=='direct';
  const title = tab==='info' ? group?'群聊详情':'聊天详情' : tab==='members' ? '会话成员' :
    tab==='history'?'查找聊天记录':tab==='shared'?'通知与分享':'消息';
  const open = (messageTab:string)=>go({page:'messages',room,messageTab});
  return <header className="lt-top">
    <button type="button" aria-label="返回" data-trial-back="page" onClick={back}><ChevronLeft size={24}/></button>
    <h2>{tab || !data ? title : roomName(data.room)}</h2>
    {!tab && data && <button type="button" aria-label="会话详情" onClick={()=>open('info')}><Ellipsis size={23}/></button>}
  </header>;
}

export function RoomInfo({room,data,user,go,update,saving,reload,onAppearance}:Thread & {
  update: (next:Partial<Pick<Room,'pinned'|'muted'>> | {clearSeq:number})=>void;
  saving:boolean; reload:()=>void;
}) {
  const {room:entry,members} = data;
  const title=roomName(entry);
  const detail=entry.kind==='class' ? entry.group.split(' · ')[0] : entry.group.replaceAll(' · ',' ');
  const open = (messageTab:string)=>go({page:'messages',room,messageTab});
  return <div className="lt-panel">
    <section className="lt-id">
      <MessageFace name={title} kind={entry.kind} size={60}/>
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
    <div className="lt-count">{members?'共 '+names.length+' 人':(q?'找到 ':'共 ')+data.total+' 条消息'}</div>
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

export const notices={notice:'班级通知',lesson:'课堂通知',task:'作业提醒',text:''};
export function messageTag(item:Message) {
  return notices[item.kind] || item.body.match(/^【([^】]{2,12})】(?=[\s\S]+)/)?.[1];
}

export function Bubble({room,auth,item,mine,group,go,previous,last,user,focused,avatar,showShared}: Pick<Thread,'room'|'go'|'user'|'auth'> & {
  item:Message; previous?:Message; mine:boolean; group:boolean; last:boolean; focused:boolean;
  avatar?:ReactNode; showShared?:()=>void;
}) {
  const when=sentAt(item.createdAt);
  const tag=messageTag(item);
  const prefix=tag && item.body.startsWith('【'+tag+'】')?'【'+tag+'】':'';
  const task=!mine && item.recipientId && user.active?.role==='student';
  const Icon=item.kind==='task'?Bell:item.kind==='text'?FileText:Megaphone;
  return <article data-me={mine} data-own={showShared ? mine : undefined} data-found={focused}>
    {(!previous || when!==sentAt(previous.createdAt)) && <time dateTime={item.createdAt}>{when}</time>}
    {tag ? <button type="button" className="lt-card" data-kind={item.kind==='text'?'file':'notice'}
      aria-label={task?'打开作业':'查看通知与分享'}
      onClick={()=>{
        if (task) go({page:'answer',recipientId:item.recipientId});
        else if (showShared) showShared();
        else go({page:'messages',room,messageTab:'shared'});
      }}>
      <span className={'letter-pet '+(item.kind==='text'?'pose-headset':'pose-mail')} aria-hidden/>
      {/* Keep the original desktop share prefix selectable with the message body. */}
      {showShared && prefix ? <p><strong><Icon size={16}/>{prefix}</strong>{item.body.slice(prefix.length)}</p> : <>
        <strong><Icon size={16}/>{tag}</strong>
        <p>{prefix ? item.body.slice(prefix.length).trimStart() : item.body}</p>
      </>}
      <small>{mine?'我':item.sender}<span>{task && <><BookOpen size={15}/>打开作业</>}<ChevronRight size={15}/></span></small>
    </button> : <div className="lt-line">
      {avatar || <MessageFace name={item.sender} size={42} warm={!mine && group}/>}
      <div>{group && !mine && <span>{item.sender}</span>}{item.mediaType?
        <ChatMedia auth={auth} room={room} item={item}/>:<p className="lt-bubble">{item.body}</p>}</div>
    </div>}
    {mine && last && <small className="lt-read"><Check size={12}/>已发送</small>}
  </article>;
}

const faces=['😀','😄','😂','🥹','😊','😎','😉','🤔','😅','😭','🤝','👍','👏','🙌','💪','👌','❤️','🎉','💡','🐰'];
const tray=[
  ['相册','M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm0 2v8l4-4 6 6 2-3 2 2V6ZM14 9a1.6 1.6 0 1 0 3.2 0 1.6 1.6 0 1 0-3.2 0'],
  ['拍摄','M2 8a2 2 0 0 1 2-2h3l1.6-2.5h6.8L17 6h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Zm5 4.5a5 5 0 1 0 10 0 5 5 0 1 0-10 0Zm2 0a3 3 0 1 1 6 0 3 3 0 1 1-6 0Z'],
  ['表情','M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0Zm5.5-2.5a1.3 1.6 0 1 1 2.6 0 1.3 1.6 0 1 1-2.6 0Zm6.4 0a1.3 1.6 0 1 1 2.6 0 1.3 1.6 0 1 1-2.6 0ZM7 14q5 4 10 0-5 8-10 0Z'],
  ['更多','M2 12a2.2 2.2 0 1 1 4.4 0 2.2 2.2 0 1 1-4.4 0Zm7.8 0a2.2 2.2 0 1 1 4.4 0 2.2 2.2 0 1 1-4.4 0Zm7.8 0a2.2 2.2 0 1 1 4.4 0 2.2 2.2 0 1 1-4.4 0Z']
] as const;

export function RoomEntry({draft,room,submit,drawer,select,replies,tools,auth,deny,refresh,desktop}:{
  draft:ReturnType<typeof useDraft>;room:Room; submit:()=>void; drawer:Drawer;
  select:(v:Drawer)=>void; replies:string[]; tools:Tools;refresh:()=>void;deny:()=>void;
} & Pick<MessageProps,'auth'|'desktop'>) {
  const input=useRef<HTMLTextAreaElement>(null);
  const album=useRef<HTMLInputElement>(null);
  const camera=useRef<HTMLInputElement>(null);
  const panel=useRef<HTMLDivElement>(null);
  const [file,preview]=useState<Blob>();
  const [preparing,prepare]=useState(false);
  const [warning,warn]=useState('');
  const {value,error,saving}=draft;
  const typed=!!value.trim();
  const voice=drawer==='voice';
  const expanded=!!drawer && !voice;
  const dock=desktop?'lt-dock msg-compose pmr-compose':'lt-dock';
  useLayoutEffect(()=>{
    if (!input.current) return;
    input.current.style.height='auto';
    input.current.style.height=input.current.scrollHeight+2+'px';
  },[value,voice,file]);
  // Opening a submenu removes the focused tray button. Keep Tab and Escape in the composer.
  useLayoutEffect(()=>{
    if (desktop && panel.current) {
      const target=panel.current.querySelector<HTMLButtonElement>('button:enabled') ?? panel.current;
      target.focus();
    }
  },[desktop,drawer]);
  const insert=(body:string)=>{
    const field=desktop ? input.current : null;
    const start=field?.selectionStart??value.length;
    const end=field?.selectionEnd??start;
    draft.change(value.slice(0,start)+body+value.slice(end));
    select(undefined);
    input.current?.focus();
    if (field) requestAnimationFrame(()=>field.setSelectionRange(start+body.length,start+body.length));
  };
  async function choose(source:HTMLInputElement){
    const photo=source.files?.[0];
    source.value='';
    if (!photo) return;
    warn('');prepare(true);
    try {preview(await photoPreview(photo));select(undefined);}
    catch(e){warn(e instanceof Error && !(e instanceof DOMException)?e.message:'无法读取图片，请换一张');}
    finally{prepare(false);}
  }
  if (file) return <footer className={dock}>
    <MediaPreview file={file} room={room.room} auth={auth} deny={deny} close={()=>preview(undefined)}
      done={()=>{preview(undefined);refresh();}}/>
  </footer>;
  return <footer className={dock} onKeyDown={event=>{
    if (desktop && drawer && event.key==='Escape' && !event.nativeEvent.isComposing) {
      event.stopPropagation();select(undefined);
      requestAnimationFrame(()=>input.current?.focus());
    }
  }}>
    {error && <p role="alert" className="mat-error">{error} 草稿已保留。</p>}
    {warning && <p role="alert" className="mat-error">{warning}</p>}
    {preparing && <p role="status">正在处理图片</p>}
    <form onSubmit={event=>{event.preventDefault();if(!voice && !preparing)submit();}}>
      <button type="button" aria-label={voice?'切换文字':'切换语音'} disabled={saving||preparing}
        onClick={()=>{warn('');select(voice?undefined:'voice');}}>{voice?<Keyboard/>:<Mic/>}</button>
      {voice?<VoiceButton ready={blob=>{preview(blob);select(undefined);}}/>:
        <textarea ref={input} rows={1} aria-label="消息内容" value={value} maxLength={2000} disabled={saving}
          title={desktop?'Enter 发送，Shift + Enter 换行':undefined}
          placeholder="消息" onFocus={()=>select(undefined)} onChange={event=>draft.change(event.target.value)}
          onKeyDown={event=>{
            if (event.key==='Enter' && !event.nativeEvent.isComposing && event.nativeEvent.keyCode!==229 &&
                (desktop ? !event.shiftKey : event.ctrlKey || event.metaKey)) {
              event.preventDefault();
              if (!event.repeat && !preparing) submit();
            }
          }}/>}
      {typed && !voice && <button type="submit" className="lt-send" aria-label={saving?'发送中':error?'重试发送':'发送'}
        disabled={saving||preparing}><ArrowUp size={21}/></button>}
      <button type="button" aria-label="更多功能" aria-expanded={expanded} disabled={saving||preparing}
        onClick={()=>{warn('');select(expanded?undefined:'tools');}}>{expanded?<X/>:<Plus/>}</button>
    </form>
    {desktop && !voice && value.length>=1800 && <small className="pmr-counter">{value.length} / 2000</small>}
    <input hidden ref={album} type="file" aria-label="选择照片" accept="image/jpeg,image/png,image/webp" onChange={e=>choose(e.target)}/>
    <input hidden ref={camera} type="file" aria-label="拍照" accept="image/*" capture="environment" onChange={e=>choose(e.target)}/>
    {drawer==='tools' && <div className="chat-tray">
      {tray.map(([label,path],index)=><button key={label} disabled={saving||preparing}
        onClick={()=>[()=>album.current?.click(),()=>camera.current?.click(),()=>select('emoji'),()=>select('more')][index]()}>
        <span><svg width="30" height="30" viewBox="0 0 24 24" aria-hidden><path fillRule="evenodd" d={path}/></svg></span>{label}
      </button>)}
    </div>}
    {drawer==='emoji' && <div className="chat-emoji" ref={panel} tabIndex={-1}>{faces.map(face=>
      <button key={face} disabled={saving || value.length+face.length>2000} onClick={()=>insert(face)}>{face}</button>)}</div>}
    {drawer==='quick' && <div className="lt-quick" ref={panel} tabIndex={-1}>
      {replies.map(body=><button key={body} disabled={saving || value.length+body.length>2000}
        onClick={()=>insert(body)}>{body}<Send size={15}/></button>)}
    </div>}
    {drawer==='more' && <div className="chat-more" ref={panel} tabIndex={-1}>
      {tools.map(([,label,body])=>(body!=='【课堂通知】' || room.kind!=='class' || canNotify(room)) &&
        <button key={label} disabled={saving || value.length+body.length>2000}
          onClick={()=>insert(body)}>{label}</button>)}
      <button onClick={()=>select('quick')}>快捷短语</button>
    </div>}
  </footer>;
}
