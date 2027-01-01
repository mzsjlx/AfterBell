import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bell, BellOff, ChevronRight, ContactRound, Megaphone, Palette, PenLine, Pin, RefreshCw, Search, UserRoundPlus, X } from 'lucide-react';
import { PAGE_SIZE, Pager, Pending, SearchField } from './StudyTools';
import { canNotify, entryKey, forget, useMessages, type MailList, type MessageProps, type Room } from './message-data';
import { Compose, Reminder } from './MessagesCompose';
import { Conversation } from './MessagesRoom';
import { DesktopMessageFace, SampleFaces } from './DesktopMessageFace';
import './desktop-messages.css';

const filters = {all:'全部',unread:'未读',direct:'私信',group:'课程与小组',class:'班级群',team:'小组',
  teacher:'同事',student:'学生',contacts:'通讯录'};
const calendar = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',
  day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function shortDate(time:string) {
  const value=calendar.format(new Date(time));
  const day=value.slice(0,10);
  if(day===calendar.format(new Date()).slice(0,10)) return value.slice(11,16);
  if(day===calendar.format(new Date(Date.now()-86400000)).slice(0,10)) return '昨天';
  return Number(day.slice(5,7))+'月'+Number(day.slice(8))+'日';
}
function matches(r:Room,kind:string) {
  if(kind==='unread') return !!r.unread;
  if(kind==='teacher'||kind==='student') return r.kind==='direct' && r.role===kind;
  if(kind==='group') return r.kind!=='direct';
  return kind==='contacts' || kind==='all' || r.kind===kind;
}

type IndexProps = MessageProps & { list:MailList; current?:Room; reload:()=>void };
function Directory({list,current,reload,user,route,go,drafts,onAppearance}:IndexProps) {
  const teacher=user.active?.role==='teacher';
  const kind=route.inboxKind ?? 'all';
  const [query,setQuery]=useState(route.inboxQuery ?? '');
  useEffect(()=>setQuery(route.inboxQuery??''),[route.inboxQuery]);
  const needle=query.trim().toLowerCase();
  const update=(next:string,q=query)=>go({...route,inboxKind:next,inboxQuery:q},true);
  const tabs=teacher ? ['all','unread','student','class','teacher'] as const : ['all','unread','direct','group'] as const;
  const draft=(r:Room)=>drafts.get(entryKey(r.room));
  const recent=(r:Room)=>r.pinned || r.lastAt || draft(r) || r.kind==='team';
  const recentOnly=kind==='all' && !needle && list.items.some(recent);
  const shown=list.items.filter(r=>matches(r,kind) && (!recentOnly || recent(r) || r.room===current?.room) &&
    (!needle || [r.title,r.group,r.lastText,draft(r)].some(s=>s?.toLowerCase().includes(needle))));
  const labelOf=(r:Room)=>r.kind!=='class'?r.title:teacher?r.group.split(' · ').at(-1) || r.title:r.group.split(' · ')[0]+' · 课程群';
  const counts=new Map<string,number>();
  for(const item of shown) {
    const label=labelOf(item);
    counts.set(label,(counts.get(label) || 0)+1);
  }
  const [limit,more]=useState(40);
  const scroll=useRef<HTMLDivElement>(null);
  useEffect(()=>{more(40);scroll.current?.scrollTo(0,0);},[kind,needle]);
  const group=current?.kind==='class'?current:undefined;
  const open=(r:Room)=>{
    if(current?.room===r.room && !route.focusSeq) return;
    go({page:'messages',room:r.room,inboxKind:kind,inboxQuery:query},!!route.room || !!route.memberId);
  };
  return <section className="pmi-list" aria-label="会话目录">
    <div className="pmi-heading"><h1>消息</h1>
      <div className="pmi-actions">
        <button title="系统通知" aria-label="系统通知" onClick={()=>go({page:'messages',messageTab:'notifications'})}><Bell/></button>
        <button title="新建小组" aria-label="新建小组" onClick={()=>go({page:'messages',messageTab:'team',groupId:group?.groupId})}><UserRoundPlus/></button>
      </div>
      {teacher ? list.items.some(canNotify) && <button className="pmi-action" onClick={()=>go({
        page:'messages',messageTab:'notice',groupId:group?.canPublish?group.groupId:undefined})}><Megaphone/>发通知</button> :
        <button className="pmi-action" aria-label="发起同问" onClick={()=>go({page:'research',researchTab:'ask',groupId:group?.groupId})}>
          <PenLine/>提问</button>}
    </div>
    <form className="pmi-search" role="search" onSubmit={e=>{e.preventDefault();update(kind);}}>
      <button type="submit" aria-label="搜索"><Search/></button>
      <input aria-label="搜索会话或最新消息" placeholder="搜索会话或消息" value={query} onChange={e=>setQuery(e.target.value)}
        onBlur={()=>{if(query!==(route.inboxQuery??''))update(kind);}}/>
      {query && <button aria-label="清空搜索" type="button" onClick={()=>{setQuery('');update(kind,'');}}><X/></button>}
    </form>
    <div className="pmi-tabs" role="group" aria-label="消息类型">
      {tabs.map(k=><button key={k} aria-pressed={kind===k || k===(teacher?'class':'group') && (kind==='team'||kind==='class')}
        onClick={()=>update(k)}>{filters[k]}</button>)}
    </div>
    {(kind==='class'||kind==='group'||kind==='team') && <div className="pmi-sub">
      {(!teacher ? ['class','team'] as const : ['team'] as const).map(k=>
        <button key={k} aria-pressed={kind===k} onClick={()=>update(kind===k?(teacher?'class':'group'):k)}>{filters[k]}</button>)}
    </div>}
    <div className="msg-index pmi-rows" ref={scroll}>
      {shown.slice(0,limit).map(r=>{
        const text=r.room!==current?.room && draft(r);
        const label=labelOf(r);
        const duplicate=(counts.get(label)??0)>1;
        const summary=text?'草稿 · '+text:r.lastText || (r.role==='teacher'?'教师 · ':r.role==='student'?'学生 · ':'')+r.group;
        return <button key={r.room} className="msg-preview pmi-contact" aria-pressed={r.room===current?.room}
          aria-label={'打开会话 '+r.title+' '+r.group} title={r.title+' · '+r.group} onClick={()=>open(r)}>
          <DesktopMessageFace name={r.title} kind={r.kind}/>
          <span className="pmi-contact-text"><b>{label}</b><small>{duplicate && r.lastText && r.group+' · '}{summary}</small></span>
          <span className="pmi-meta">{r.lastAt && <time dateTime={r.lastAt}>{shortDate(r.lastAt)}</time>}
            <span>{r.pinned && <Pin aria-label="已置顶"/>}{r.muted && <BellOff aria-label="免打扰"/>}
            {!!r.unread && <i data-muted={r.muted} aria-label={r.unread+' 条未读'}/>}</span></span>
        </button>;
      })}
      {shown.length>limit && <button className="pmi-more" onClick={()=>more(n=>n+40)}>更多会话 · {shown.length-limit}</button>}
      {!shown.length && <div className="pmi-empty" role="status"><i/><b>{needle?'没找到相关会话':kind==='unread'?'已全部读完':'暂无匹配的会话'}</b>
        <button onClick={()=>{setQuery('');update(needle?kind:'all','');}}>{needle?'清除搜索':'查看全部'}</button></div>}
    </div>
    <div className="pmi-foot">
      <button aria-label="通讯录" title="通讯录" aria-pressed={kind==='contacts'} onClick={()=>update(kind==='contacts'?'all':'contacts')}><ContactRound/>通讯录</button>
      <span>{list.unread>0?list.unread+' 条未读':''}</span>
      <button aria-label="刷新消息" title="刷新消息" onClick={reload}><RefreshCw/></button>
      <button aria-label="切换外观" title="切换外观" onClick={onAppearance}><Palette/></button>
    </div>
  </section>;
}

function Alerts({list,route,go,back}:IndexProps) {
  const rooms=new Map(list.items.map(r=>[r.room,r]));
  return <div className="pmi-alerts">
    <div className="pmi-alert-head"><button aria-label="返回" onClick={back}><ArrowLeft/> 消息</button><span>/</span><h1>系统通知</h1></div>
    <div className="pmi-alert-page">
      <SearchField {...{go,route}} label="搜索通知内容" placeholder="搜索通知内容"/>
      {list.notifications?.map(n=>{
        const r=rooms.get(n.room);
        if(!r)return null;
        return <button className="pmi-alert-row" key={n.room+':'+n.seq}
          onClick={()=>go({page:'messages',room:n.room,focusSeq:n.seq})}>
          <DesktopMessageFace name={r.title} kind={r.kind}/>
          <span><b>{n.mine?'我发布的':''}{n.kind==='task'?'作业提醒':n.kind==='notice'?'班级通知':'课堂通知'}
          {n.unread && <i aria-label="未读"/>}</b>
          <small>{r.kind==='direct'?r.title+' · ':''}{r.group}</small><span>{n.preview}</span></span>
          <time>{shortDate(n.createdAt)}</time><ChevronRight/>
        </button>;
      })}
      {!list.notifications?.length && <div className="pmi-empty" role="status"><i/>{route.q?'没有匹配的通知':'暂无通知'}</div>}
      <Pager {...{go,route}} total={list.notificationTotal??0}/>
    </div>
  </div>;
}

function Inbox(props:MessageProps) {
  const {route,auth,drafts,back}=props;
  const tab=route.messageTab;
  const notices=tab==='notifications';
  const composing=tab==='notice'||tab==='team';
  const result=useMessages<MailList>(auth,'list',notices?
    {notifications:true,q:route.q,offset:route.offset,limit:PAGE_SIZE}:{});
  const {data,denied,error,reload}=result;
  // A just-created group can precede the next directory poll.
  const absent=!!(route.room && data && !data.items.some(r=>r.room===route.room));
  useEffect(()=>{if(absent)reload();},[absent,route.room,reload]);
  useEffect(()=>{
    if (denied) drafts.clear();
    if (!data) return;
    const rooms=new Set(data.items.map(r=>r.room));
    for(const key of drafts.keys()){
      if(key.endsWith(':request')) continue;
      const [room,purpose]=JSON.parse(key);
      if(purpose!=='remind'&&!rooms.has(room)) forget(drafts,room);
    }
  },[denied,data,drafts]);
  if(denied || !data) return <div className="pmi-main pmi-connecting">
    {(denied||error)&&<button onClick={back}>返回</button>}
    {denied?<p role="alert">当前身份无法访问消息。</p>:<Pending {...result}/>}
  </div>;
  const current=route.room ? data.items.find(r=>r.room===route.room) :
    route.memberId && route.groupId ? data.items.find(r=>r.kind==='direct'&&r.peerId===route.memberId&&r.groupId===route.groupId):undefined;
  const missing=!!(route.room || route.memberId) && !current;
  const listProps={...props,list:data,reload,current};
  // Never mark a thread read until the user explicitly opens it.
  return <>
    {!composing && !notices && <Directory {...listProps}/>}
    <div className="pmi-main">
      {error && <p role="alert" className="mat-error">{error}<button className="mat-link" onClick={reload}>重新连接</button></p>}
      {notices?<Alerts {...listProps}/>:composing?
        <Compose {...props} key={tab} participants={data.items} rooms={data.items.filter(r=>tab==='team'?r.kind==='class':canNotify(r))}/>:
        missing?<div className="pmi-empty"><i/><p role="alert">{route.room?'该会话已不可访问，请返回消息中心。':'当前班级没有此联系人。'}</p>
          <button onClick={()=>{reload();back();}}>返回</button></div>:
        current?<Conversation {...props} room={current.room} key={current.room} refreshList={reload}/>:
        <div className="pmi-start">
          <button className="pmi-back" aria-label="返回" onClick={back}><ArrowLeft/></button>
          <div><i/><h2>{data.unread?data.unread+' 条未读消息':'选择会话开始聊天'}</h2>
          {data.unread>0 && <button onClick={()=>props.go({...route,inboxKind:'unread',inboxQuery:''},true)}>查看未读</button>}</div>
        </div>}
    </div>
  </>;
}
export function DesktopMessages(props:MessageProps) {
  const {messageTab,assignmentId,recipientId,groupId}=props.route;
  return <SampleFaces.Provider value={props.user.active?.workspaceName==='铃后示范大学'}>
    <div className="edu-body msg-body pmi">
      {messageTab==='remind'?<div className="pmi-main"><Reminder {...props} key={JSON.stringify([assignmentId,recipientId,groupId])}/></div>:
        <Inbox {...props}/>}
    </div>
  </SampleFaces.Provider>;
}
