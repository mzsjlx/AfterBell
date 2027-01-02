import { useEffect } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { PAGE_SIZE, Pager, Pending, SearchField } from './StudyTools';
import { canNotify, forget, useMessages, type MailList, type MessageProps, type Room } from './message-data';
import { Compose, Reminder } from './MessagesCompose';
import { Conversation } from './MessagesRoom';
import { DesktopMessageFace, SampleFaces } from './DesktopMessageFace';
import { MobileInbox, AddContact } from './MobileMessageList';
import { Discover } from './MobileDiscover';
import type { Navigate } from './study';
import './desktop-messages.css';

const calendar = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',
  day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function shortDate(time:string) {
  const value=calendar.format(new Date(time));
  const day=value.slice(0,10);
  if(day===calendar.format(new Date()).slice(0,10)) return value.slice(11,16);
  if(day===calendar.format(new Date(Date.now()-86400000)).slice(0,10)) return '昨天';
  return Number(day.slice(5,7))+'月'+Number(day.slice(8))+'日';
}
type IndexProps = MessageProps & { list:MailList; current?:Room; reload:()=>void };

// Keep the directory's search separate from the open thread's paging and search.
// Opening another room replaces only the right pane, never marks other chats read.
function Directory(props:IndexProps) {
  const {route,go,current}=props;
  const kind=route.inboxKind ?? route.kind ?? 'all';
  const q=route.inboxQuery ?? (route.room ? undefined : route.q);
  const directoryGo:Navigate=(next,replace)=>{
    if (replace) {
      go({...route,kind:undefined,inboxKind:next.kind,inboxQuery:next.q??'',mailSearch:next.mailSearch,
        messageTab:route.messageTab==='contacts'?undefined:route.messageTab},true);
    } else if (next.room) {
      if (current?.room===next.room && !route.focusSeq && kind!=='discover' && !route.messageTab) return;
      go({...next,inboxKind:kind==='discover'?'all':kind,inboxQuery:q,mailSearch:route.mailSearch},
        !!current || route.messageTab==='contacts');
    } else if (next.messageTab==='team' && current?.kind==='class') {
      go({...next,groupId:current.groupId});
    } else go(next);
  };
  return <section className="pmi-list msg-mobile" aria-label="会话目录">
    <MobileInbox {...props} rootTab route={{page:'messages',kind,q,mailSearch:route.mailSearch}}
      go={directoryGo} selectedRoom={kind==='discover' || route.messageTab ? undefined : current?.room}/>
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
          <small>{r.kind==='direct'?r.title+'　':''}{r.group.replaceAll(' · ',' ')}</small><span>{n.preview}</span></span>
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
  const adding=tab==='contacts';
  const discovering=(route.inboxKind??route.kind)==='discover' && !adding;
  const composing=tab==='notice'||tab==='team';
  const result=useMessages<MailList>(auth,'list',notices?
    {notifications:true,q:route.q,offset:route.offset,limit:PAGE_SIZE}:{notifications:true,limit:1});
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
      if(purpose==='remind' || rooms.has(room)) continue;
      if(purpose==='post'||purpose.startsWith('reply-')) {
        drafts.delete(key);
        drafts.delete(key+':request');
      } else forget(drafts,room);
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
        adding?<div className="pmi-social msg-mobile"><AddContact {...listProps}/></div>:
        discovering?<div className="pmi-social msg-mobile">
          <Discover {...listProps} key={data.items.filter(r=>r.kind==='class').map(r=>r.room).sort().join()}/>
        </div>:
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
