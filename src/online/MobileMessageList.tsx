import { useEffect, useRef } from 'react';
import {
  Bell, BellOff, ChevronLeft, Megaphone, PenLine, Pin, RefreshCw, Search, SwatchBook, UsersRound, X,
} from 'lucide-react';
import { entryKey, canNotify, type MailList, type MessageProps, type Room } from './message-data';
import { MessageFace } from './MobileMessageFace';
import { PAGE_SIZE, Pager, SearchField } from './StudyTools';

type ListProps = MessageProps & { list:MailList; reload:()=>void };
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
const noticeLabel={notice:'公告',lesson:'课堂',task:'作业',text:''};

// Match PersonalPages.Inbox. Keep room ids and unread watermarks from the live account.
export function MobileInbox({list,route,go,user,drafts,back,reload,studio,onAppearance,rootTab}:ListProps) {
  const {kind='all',q='',offset=0}=route;
  const teacher=user.active?.role==='teacher';
  const canPost=teacher && list.items.some(canNotify);
  const tabs=teacher ? ['all','unread','student','class','teacher'] as const :
    ['all','unread','direct','group'] as const;
  const searching=!!route.mailSearch || !!q;
  const grouped=studio && !searching && kind==='all';
  const needle=q.trim().toLocaleLowerCase();
  const draftOf=(r:Room)=>drafts.get(entryKey(r.room));
  const rank=(r:Room)=>r.pinned?3:grouped && r.unread?2:r.lastAt || draftOf(r) || r.kind!=='direct'?1:0;
  const sections=['班级联系人','最近联系','未读消息','置顶'];
  // Empty direct rooms are the school directory, not recent conversations.
  // They remain available by name, group or role, even with no message history.
  const active=(r:Room)=>r.pinned || r.lastAt || draftOf(r) || r.kind==='team';
  const recentOnly=kind==='all' && !searching && list.items.some(active);
  const shown=list.items.filter(r=>(!recentOnly || active(r)) && matches(r,kind) && (!needle ||
    [r.title,r.group,r.lastText,draftOf(r)].some(value=>value?.toLocaleLowerCase().includes(needle))))
    .sort((a,b)=>rank(b)-rank(a));
  const duplicates=new Set<string>();
  const seen=new Set<string>();
  for (const r of shown) {
    if (seen.has(r.title)) duplicates.add(r.title);
    seen.add(r.title);
  }
  const selected=kind==='team' || !teacher && kind==='class' ? teacher?'class':'group' : kind;
  const filter=(value:string)=>go({...route,kind:value,offset:0},true);
  const closeSearch=()=>go({...route,q:undefined,mailSearch:false,offset:0},true);
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if (searching) input.current?.focus({preventScroll:true});
  },[searching]);
  useEffect(()=>{
    if (!route.messageTab && offset && offset>=shown.length) go({...route,offset:0},true);
  },[offset,shown.length,route,go]);
  const tools=<div className="mail-actions" role="group" aria-label="消息工具">
    <button onClick={()=>go({page:'messages',messageTab:'notifications'})}><Bell size={17}/>系统通知</button>
    <button onClick={()=>go({...route,messageTab:'team'})}><UsersRound size={18}/>新建小组</button>
    <button aria-label="刷新消息" title="刷新消息" onClick={reload}><RefreshCw size={17}/></button>
    <button aria-label="切换外观" title="切换外观" onClick={onAppearance}><SwatchBook size={18}/></button>
  </div>;
  const rows=shown.slice(offset,offset+PAGE_SIZE);
  return <div className="sun-inbox">
    <div className="sun-inbox-top">
      <div className="sun-inbox-bar">
        {!rootTab && <button aria-label="返回" data-trial-back="page" onClick={back}><ChevronLeft/></button>}
        <h1>消息</h1>
        <div aria-hidden className="letter-pet pose-mail"/>
        <button aria-label={searching?'关闭搜索':'搜索会话'} data-trial-back={searching?'prompt':undefined}
          onClick={()=>searching ? closeSearch() : go({...route,mailSearch:true,offset:0},true)}>
          {searching?<X/>:<Search/>}
        </button>
        {canPost && <button className="inbox-create" onClick={()=>go({...route,messageTab:'notice'})}>
          <Megaphone/>发通知</button>}
        {!teacher && <button className="inbox-create" aria-label="发起同问"
          onClick={()=>go({page:'research',researchTab:'ask',groupId:route.groupId})}><PenLine/>提问</button>}
      </div>
      {searching && <div className="inbox-search" role="search">
        <Search size={18}/>
        <input ref={input} aria-label="搜索会话或最新消息" value={q} maxLength={80} enterKeyHint="search"
          onKeyDown={e=>{if (e.key==='Escape') closeSearch();}}
          onChange={e=>go({...route,mailSearch:true,q:e.target.value,offset:0},true)}
          placeholder={teacher?'搜索学生、班级或同事':'搜索联系人或群消息'}/>
        {q && <button aria-label="清空搜索" onClick={()=>{go({...route,q:'',mailSearch:true,offset:0},true);input.current?.focus();}}>
          <X size={17}/></button>}
      </div>}
      <nav aria-label="筛选消息">
        {tabs.map(tab=><button key={tab} aria-pressed={tab===selected} aria-label={labels[tab]}
          aria-description={tab==='unread'?list.unread+' 条未读':undefined} onClick={()=>filter(tab)}>
          {labels[tab]}{tab==='unread' && list.unread>0 && <sup>{list.unread>99?'99+':list.unread}</sup>}
        </button>)}
      </nav>
    </div>
    {searching && tools}
    {(selected==='group'||selected==='class') && <div role="group" aria-label="群聊类型" className="mail-subtabs">
      {!teacher && <button aria-pressed={kind==='class'} onClick={()=>filter(kind==='class'?'group':'class')}>班级群</button>}
      <button aria-pressed={kind==='team'} onClick={()=>filter(kind==='team'?(teacher?'class':'group'):'team')}>小组</button>
      <button onClick={()=>go({...route,messageTab:'team'})}>创建学习小组</button>
    </div>}
    <div className="sun-inbox-list msg-index" key={kind}>
      {!shown.length && <div className="inbox-zero">
        <div className="letter-pet pose-mail"/>
        <b>{needle?'没有匹配的会话':kind==='unread'?'消息都读完了':'暂无会话'}</b>
        <button onClick={()=>go({page:'messages'},true)}>查看全部</button>
      </div>}
      {rows.map((item,i)=>{
        const draft=draftOf(item);
        const tag=!draft && item.lastKind ? noticeLabel[item.lastKind] : '';
        const heading=grouped && (!i || rank(rows[i-1])!==rank(item)) ? sections[rank(item)] : '';
        const parts=item.group.split(' · ');
        const course=teacher?parts.at(-1):parts[0];
        const duplicate=duplicates.has(item.title);
        const sameName=item.kind==='class' && shown.some(other=>other.kind==='class' &&
          item.room!==other.room && (teacher?other.group.split(' · ').at(-1):other.group.split(' · ')[0])===course);
        const name=item.kind==='class' ? (sameName?item.group:course)+' · 课程群' :
          duplicate?item.title+' · '+parts.at(-1):item.title;
        return <div key={item.room} className="mail-row">
          {heading && <h2 className="shore-inbox-label">{heading}</h2>}
          <button className={'sun-letter msg-preview'+(item.pinned?' is-pinned':'')}
            aria-label={'打开会话 '+item.title+' '+item.group}
            aria-description={[draft?'草稿':tag,item.lastText,item.unread?item.unread+' 条未读':'',item.muted?'免打扰':'',item.pinned?'已置顶':''].filter(Boolean).join(' ')}
            onClick={()=>go({page:'messages',room:item.room})}>
            <MessageFace name={item.title} kind={item.kind} warm={teacher && item.role==='teacher'}/>
            <span className="sun-letter-copy">
              <span><strong>{name}</strong>
                {item.muted && <BellOff size={13} aria-label="免打扰"/>}{item.pinned && <Pin size={13} aria-label="已置顶"/>}
                {item.lastAt && <time dateTime={item.lastAt} title={calendar.format(new Date(item.lastAt))}>{shortDate(item.lastAt)}</time>}
              </span>
              <span>{(draft||tag) && <em>{draft?'草稿':tag}</em>}
                <span>{draft||item.lastText||(item.kind==='class'?'班级群':item.group)}</span>
                {!!item.unread && <i className={item.muted?'quiet':''} aria-label={item.unread+' 条未读'}/>}
              </span>
            </span>
          </button>
        </div>;
      })}
    </div>
    <Pager route={route} go={go} total={shown.length}/>
    {!searching && tools}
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
        <strong>{room.kind==='direct'?room.title+' · ':''}{room.group}</strong><span>{n.preview}</span>
      </button>;
    })}
    {!list.notifications?.length && <p role="status">{route.q?'没有匹配的通知':'暂无通知'}</p>}
    <Pager route={route} go={go} total={list.notificationTotal??0}/>
  </div>;
}
