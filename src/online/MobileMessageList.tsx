import { useEffect, useRef, useState } from 'react';
import {
  Bell, BellOff, ChevronLeft, ChevronRight, Pin, Plus, Search, X,
} from 'lucide-react';
import { entryKey, box, forbidden, type MailList, type MessageProps, type Room } from './message-data';
import { MessageFace, roomName } from './MobileMessageFace';
import { DesktopMessageFace } from './DesktopMessageFace';
import { Pager, SearchField } from './StudyTools';
import { useMutation } from './study';
import { Discover } from './MobileDiscover';

type ListProps = MessageProps & { list:MailList; reload:()=>void; selectedRoom?:string };
const tabs = { all:'全部', contacts:'通讯录', discover:'发现' };
const labels = {all:'全部', unread:'未读', direct:'私信', group:'课程与小组', class:'班级群',
  teacher:'同事', student:'学生', team:'小组'};
const calendar = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',
  day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function shortDate(time:string) {
  const value=calendar.format(new Date(time));
  const day=value.slice(0,10);
  if (day===calendar.format(new Date()).slice(0,10)) return value.slice(11,16);
  if (day===calendar.format(new Date(Date.now()-86400000)).slice(0,10)) return '昨天';
  return Number(day.slice(5,7))+'月'+Number(day.slice(8))+'日';
}
function matches(item:Room,kind:string) {
  if (kind==='all') return true;
  if (kind==='unread') return !!item.unread;
  if (kind==='group') return item.kind!=='direct';
  if (kind==='teacher'||kind==='student') return item.kind==='direct' && item.role===kind;
  return item.kind===kind;
}

// Save a favourite only within the current school directory. Never merge room
// keys across classes or change the user's separate choice to pin a chat.
export function AddContact({list,auth,reload,back,desktop}:ListProps) {
  const [query,search]=useState('');
  const [status,report]=useState('');
  const {write,saving}=useMutation(auth);
  const needle=query.trim().toLowerCase();
  const directory=new Map<string,Room[]>();
  for (const r of list.items) {
    if (r.kind!=='direct'||!r.peerId) continue;
    const entries=directory.get(r.peerId);
    if (entries) entries.push(r);
    else directory.set(r.peerId,[r]);
  }
  const contacts=Array.from(directory.values()).flatMap(rooms=>{
    const match=rooms.find(r=>[r.title,r.group].some(s=>s.toLowerCase().includes(needle)));
    return match ? [rooms.find(r=>r.contact) ?? match] : [];
  })
    .sort((a,b)=>a.title.localeCompare(b.title,'zh-CN'));
  const change=(r:Room)=>{
    report('');
    void write(box('update'),{room:r.room,contact:!r.contact},()=>{
      report(r.contact?'已从常用联系人移除':'已添加到常用联系人');
      reload();
    },e=>{
      report(forbidden(e)?'该联系人已不可用':'设置未同步，请重试');
      reload();
    });
  };
  return <div className="sun-inbox mail-add">
    <div className="sun-inbox-top">
      <div className="sun-inbox-bar">
        <button aria-label="返回" data-trial-back="page" onClick={back}><ChevronLeft/></button>
        <h1>添加联系人</h1>
      </div>
      <div className="inbox-search" role="search">
        <Search size={18}/>
        <input aria-label="搜索联系人" type="search" value={query} maxLength={80} enterKeyHint="search"
          placeholder="搜索姓名或班级" onChange={e=>search(e.target.value)}/>
      </div>
      <p role="status">{status || '添加到常用联系人'}</p>
    </div>
    <div className="sun-inbox-list">
      {!contacts.length && <div className="inbox-zero">{needle?'没有匹配的联系人':'暂无可添加的联系人'}</div>}
      {contacts.map(r=><div key={r.room} className="mail-contact">
        {desktop?<DesktopMessageFace name={r.title}/>:<MessageFace name={r.title}/>}
        <div><b>{r.title}</b></div>
        <button disabled={saving} aria-pressed={r.contact}
          aria-label={(r.contact?'移除 ':'添加 ')+r.title+' '+r.group}
          onClick={()=>change(r)}>{r.contact?'移除':'添加'}</button>
      </div>)}
    </div>
  </div>;
}

export function MobileInbox(props:ListProps) {
  const {list,route,go,user,drafts,back,rootTab,desktop,selectedRoom}=props;
  const {kind='all',q=''}=route;
  const teacher=user.active?.role==='teacher';
  const contacts=kind==='contacts';
  const tab=kind==='discover' || contacts?kind:'all';
  const inFeed=desktop && tab==='discover';
  const showNotices=kind==='all' && !route.mailSearch && !q;
  const latest=list.notifications?.[0];
  const searching=!!route.mailSearch || !!q || kind!==tab;
  const needle=q.trim().toLowerCase();
  const draftOf=(r:Room)=>drafts.get(entryKey(r.room));
  const active=(r:Room)=>r.contact || r.pinned || r.lastAt || draftOf(r) || r.kind==='team';
  const recentOnly=(inFeed || kind==='all') && !searching && list.items.some(active);
  const filtered=list.items.filter(r=>(!recentOnly || active(r) || r.room===selectedRoom) && (inFeed || contacts || matches(r,kind)) && (!needle ||
    [r.title,r.group,...(contacts?[]:[r.lastText,draftOf(r)])].some(value=>value?.toLowerCase().includes(needle))));
  // The same person may share several classes with me. Keep their separate,
  // authorised histories, but only list their name once in the directory.
  const peers=new Map<string,Room[]>();
  const shown=filtered.filter(r=>{
    if ((contacts || (!recentOnly && !searching)) && r.kind==='direct' && r.peerId) {
      const rooms=peers.get(r.peerId);
      if (rooms) {rooms.push(r);return false;}
      peers.set(r.peerId,[r]);
    }
    return true;
  });
  const [pick,setPick]=useState<string>();
  const chooser=useRef<HTMLDialogElement>(null);
  const choices=pick?peers.get(pick):undefined;
  useEffect(()=>{
    if (pick && choices?.length) chooser.current?.showModal();
    else chooser.current?.close();
  },[pick,choices?.length]);
  const saved=(r:Room)=>r.contact || !!(r.peerId && peers.get(r.peerId)?.some(x=>x.contact));
  const groupOf=(r:Room)=>r.kind!=='direct'?'群聊':saved(r)?'常用联系人':'联系人';
  if (contacts) {
    const rank=(r:Room)=>r.kind!=='direct'?2:saved(r)?0:1;
    shown.sort((a,b)=>rank(a)-rank(b) || roomName(a).localeCompare(roomName(b),'zh-CN'));
  }
  const select=(value:string)=>go({...route,kind:value,q:undefined,mailSearch:false,offset:0},true);
  const input=useRef<HTMLInputElement>(null);
  const menu=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if (searching) input.current?.focus({preventScroll:true});
  },[searching]);
  if (route.messageTab==='contacts') return <AddContact {...props}/>;
  return <div className="sun-inbox">
    <div className="sun-inbox-top">
      <div className="sun-inbox-bar">
        {!rootTab && <button aria-label="返回" data-trial-back="page" onClick={back}><ChevronLeft/></button>}
        <h1>消息</h1>
        <div aria-hidden className="letter-pet pose-mail"/>
        <button aria-label={searching?'关闭搜索':'搜索会话'} data-trial-back={searching?'prompt':undefined}
          onClick={()=>searching ? select(tab) : go({...route,kind:contacts?'contacts':'all',mailSearch:true,offset:0},true)}>
          {searching?<X/>:<Search/>}
        </button>
        <button aria-label="添加" aria-haspopup="dialog" onClick={e=>{
          const bounds=e.currentTarget.getBoundingClientRect();
          const panel=menu.current!;
          panel.style.top=bounds.bottom+4+'px';
          panel.style.right=Math.max(10,document.documentElement.clientWidth-bounds.right)+'px';
          panel.showModal();
        }}><Plus/></button>
        <dialog ref={menu} className="mail-plus" aria-label="添加"
          onClick={e=>{if(e.target===e.currentTarget)menu.current?.close();}}>
          <button onClick={()=>{menu.current?.close();go({page:'messages',messageTab:'contacts'});}}>添加联系人</button>
          <button onClick={()=>{menu.current?.close();go({page:'messages',messageTab:'team'});}}>新建小组</button>
        </dialog>
      </div>
      <nav aria-label="筛选消息">
        {Object.entries(tabs).map(([id,label])=><button key={id} aria-pressed={tab===id} aria-label={label}
          aria-description={id==='all'?list.unread+' 条未读':undefined} onClick={()=>select(id)}>
          {label}{id==='all' && list.unread>0 && <sup>{list.unread>99?'99+':list.unread}</sup>}
        </button>)}
      </nav>
      {searching && <div className="inbox-search" role="search">
        {!contacts && <select aria-label="筛选类型" value={kind}
          onChange={e=>go({...route,kind:e.target.value,mailSearch:true,offset:0},true)}>
          {Object.entries(labels).map(([value,label])=><option key={value} value={value}>
            {!teacher && value==='teacher'?'教师':label}</option>)}
        </select>}
        <input ref={input} aria-label="搜索会话或最新消息" value={q} maxLength={80} enterKeyHint="search"
          onKeyDown={e=>{if (e.key==='Escape') select(tab);}}
          onChange={e=>go({...route,mailSearch:true,q:e.target.value,offset:0},true)}
          placeholder={contacts?'搜索联系人或群聊':'搜索会话或消息'}/>
        {q && <button aria-label="清空搜索" onClick={()=>{go({...route,q:'',mailSearch:true,offset:0},true);input.current?.focus();}}>
          <X size={17}/></button>}
      </div>}
    </div>
    {tab==='discover' && !desktop?<Discover {...props} key={list.items.filter(r=>r.kind==='class').map(r=>r.room).sort().join()}/>:<div className="sun-inbox-list msg-index" key={kind}>
      {showNotices && <div className="mail-row">
        <button className="sun-letter msg-preview" aria-label="系统通知"
          onClick={()=>go({page:'messages',messageTab:'notifications'})}>
          <span className="sun-letter-pic mail-bell" aria-hidden="true"><Bell size={21}/></span>
          <span className="sun-letter-copy">
            <span><strong>系统通知</strong>
              {latest && <time dateTime={latest.createdAt}>{shortDate(latest.createdAt)}</time>}
            </span>
            {latest && <span><span>{latest.preview}</span>{latest.unread && <i aria-label="未读"/>}</span>}
          </span>
        </button>
      </div>}
      {!showNotices && !shown.length && <div className="inbox-zero">
        <div className="letter-pet pose-mail"/>
        <b>{needle?'没有匹配的会话':kind==='unread'?'消息都读完了':contacts?'暂无联系人':'暂无会话'}</b>
        {searching && <button onClick={()=>select(tab)}>查看全部</button>}
      </div>}
      {shown.map((item,i)=>{
        const draft=selectedRoom===item.room?undefined:draftOf(item);
        const name=roomName(item);
        const preview=!contacts && (draft || item.lastText);
        const multiple=!!item.peerId && (peers.get(item.peerId)?.length??0)>1;
        const selected=selectedRoom && (item.room===selectedRoom || (multiple && peers.get(item.peerId!)?.some(r=>r.room===selectedRoom)));
        const heading=contacts && (!i || groupOf(shown[i-1])!==groupOf(item)) && groupOf(item);
        return <div key={item.room} className="mail-row">
          {heading && <h2 className="mail-heading">{heading}</h2>}
          <button className={'sun-letter msg-preview'+(contacts?' is-contact':item.pinned?' is-pinned':'')}
            aria-current={selected?'true':undefined}
            aria-label={multiple?'选择会话 '+name:'打开会话 '+item.title+' '+item.group}
            aria-description={[draft?'草稿':'',item.lastText,item.unread?item.unread+' 条未读':'',item.muted?'免打扰':'',item.pinned?'已置顶':''].filter(Boolean).join(' ')}
            onClick={()=>multiple?setPick(item.peerId):go({page:'messages',room:item.room})}>
            {desktop?<DesktopMessageFace name={name} kind={item.kind}/>:<MessageFace name={name} kind={item.kind} warm={teacher && item.role==='teacher'}/>}
            <span className="sun-letter-copy">
              <span><strong>{name}</strong>
                {!contacts && item.muted && <BellOff size={13} aria-label="免打扰"/>}
                {!contacts && item.pinned && <Pin size={13} aria-label="已置顶"/>}
                {!contacts && item.lastAt && <time dateTime={item.lastAt} title={calendar.format(new Date(item.lastAt))}>{shortDate(item.lastAt)}</time>}
              </span>
              {preview && <span>{draft && <em>草稿</em>}
                <span>{preview}</span>
                {!!item.unread && <i className={item.muted?'quiet':''} aria-label={item.unread+' 条未读'}/>}
              </span>}
            </span>
          </button>
        </div>;
      })}
    </div>}
    <dialog className="mail-peer" aria-label="选择会话" ref={chooser} onClose={()=>setPick(undefined)}
      onClick={e=>{if(e.target===e.currentTarget)chooser.current?.close();}}>
      <div>
        <header><strong>{choices?.[0]?.title}</strong>
          <button aria-label="关闭" onClick={()=>chooser.current?.close()}><X size={19}/></button></header>
        {choices?.map(item=><button key={item.room} aria-label={'打开会话 '+item.title+' '+item.group}
          onClick={()=>{chooser.current?.close();go({page:'messages',room:item.room});}}>
          <span>{item.group.replaceAll(' · ','　')}</span><ChevronRight size={16}/>
        </button>)}
      </div>
    </dialog>
  </div>;
}

export function Notifications({list,go,route,back}:ListProps) {
  const rooms=new Map(list.items.map(r=>[r.room,r]));
  return <div className="mail-notifications">
    <header><button aria-label="返回" data-trial-back="page" onClick={back}><ChevronLeft/></button>
      <h2>系统通知</h2></header>
    <SearchField {...{go,route}} label="搜索通知内容"/>
    {list.notifications?.map(n=>{
      const room=rooms.get(n.room);
      if (!room) return null;
      return <button key={n.room+':'+n.seq} onClick={()=>go({page:'messages',room:n.room,focusSeq:n.seq})}>
        <span><b>{n.mine?'我发布的':''}{n.kind==='task'?'作业提醒':n.kind==='notice'?'班级通知':'课堂通知'}</b>
          {n.unread && <i aria-label="未读"/>}<time dateTime={n.createdAt}>{shortDate(n.createdAt)}</time></span>
        <strong>{room.kind==='direct'?room.title+'　':''}{room.group.replaceAll(' · ',' ')}</strong><span>{n.preview}</span>
      </button>;
    })}
    {!list.notifications?.length && <p role="status">{route.q?'没有匹配的通知':'暂无通知'}</p>}
    <Pager route={route} go={go} total={list.notificationTotal??0}/>
  </div>;
}
