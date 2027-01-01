import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft, ArrowRight, CheckCircle2, Circle, Maximize2, Minimize2, Pencil, RefreshCw, Send, UsersRound, X,
} from 'lucide-react';
import type { Controls, User } from './auth';
import { DesktopMessageFace, SampleFaces } from './DesktopMessageFace';
import { box, canNotify, forbidden, type Detail, type Preview, type Room, type useDraft } from './message-data';
import { errorText } from './study';
import './desktop-message-compose.css';

type Draft = ReturnType<typeof useDraft>;
type ReturnProps = {back:()=>void; children:ReactNode};
const nameOf=(room:Room)=>room.group.split(' · ').at(-1) || room.group;
const courseOf=(room:Room)=>room.group.split(' · ').slice(0,-1).join(' · ');

function Header({back, reminder, title, busy, approval}:{
  back:()=>void; reminder?:boolean; title:string; busy?:boolean; approval?:boolean;
}) {
  return <header className="pmc-head">
    <button type="button" aria-label={approval?'返回定向私信':reminder?'返回作业':'返回'} onClick={back} disabled={busy}>
      <ArrowLeft/>{approval?'定向私信':reminder?'未交名单':'消息'}
    </button>
    <span>/</span><h1>{title}</h1>
    <small>{reminder?'尚未发送':'草稿'}</small>
  </header>;
}

export function ReturnState({back,children}:ReturnProps) {
  return <section className="pmc pmc-state">{children}
    <button type="button" className="pmc-quiet" onClick={back}><ArrowLeft/>返回作业</button>
  </section>;
}

export function ComposePage({rooms,id,choose,team,back,children,teacher,participants}:ReturnProps & {
  rooms:Room[];id:string;choose:(groupId:string)=>void;team:boolean;teacher:boolean;participants?:Room[];
}) {
  // The directory has one direct thread per peer and class. The sender is also a member.
  const counts=new Map(rooms.map(r=>[r.groupId,{total:1,teachers:teacher?1:0}]));
  for (const r of participants??[]) {
    const count=counts.get(r.groupId);
    if (!count || r.kind!=='direct') continue;
    count.total++;
    if (r.role==='teacher') count.teachers++;
  }
  return <div className="pmc">
    <Header title={team?'新建小组':'发班级通知'} back={back}/>
    <div className="pmc-sheet">
      <section className="pmc-groups" role="group" aria-label="选择班级">
        <h2>{team?'所在班级':'接收班级'}</h2>
        <div>{rooms.map(r=>{
          const active=r.groupId===id,duplicate=rooms.some(row=>row!==r && nameOf(row)===nameOf(r));
          const Control=active?CheckCircle2:Circle;
          const {total,teachers}=counts.get(r.groupId)!;
          return <button type="button" key={r.room} aria-pressed={active} aria-label={r.group}
            title={participants?r.group+' · 教师 '+teachers+' 人 · 学生 '+(total-teachers)+' 人':r.group}
            onClick={()=>choose(r.groupId)}>
            <span><b>{nameOf(r)}</b><small>
              {(duplicate || !participants) && courseOf(r)}{duplicate && participants && ' · '}
              {participants && '师生 '+total+' 人'}
            </small></span><Control/>
          </button>;
        })}</div>
      </section>
      <div className="pmc-fields">{children}</div>
    </div>
  </div>;
}

// Keep the exact audience visible at the moment the teacher opens the preview.
// A different member replacing another can leave the headcount unchanged.
function audience({room,members}:Detail) {
  return JSON.stringify([room.room,room.groupId,room.group,room.canPublish,
    members.map(m=>JSON.stringify([m.memberId,m.role,m.name])).sort()]);
}

type NoticeProps={
  target:Room;data:Detail;auth:Controls;draft:Draft;send:()=>void;
  retry:()=>void;readError?:string;deny:()=>void;
};

function NoticePreview({target,data,auth,draft,send,retry,deny,close}:NoticeProps & {close:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const request=useRef<AbortController|null>(null);
  const [audienceAtOpen]=useState(()=>audience(data));
  const [headcount]=useState(()=>data.members.length);
  const [checking,wait]=useState(false);
  const [message,report]=useState('');
  const [stale,invalidate]=useState(false);
  const changed=stale || audience(data)!==audienceAtOpen;
  const busy=checking || draft.saving;
  useLayoutEffect(()=>{
    const node=dialog.current!;
    const position=()=>node.style.setProperty('--pmc-left',
      Math.max(0,node.closest('.account-body')?.getBoundingClientRect().left??0)+'px');
    position();
    window.addEventListener('resize',position);
    node.showModal();
    return ()=>{
      window.removeEventListener('resize',position);
      request.current?.abort();
      node.close();
    };
  },[]);
  async function approve() {
    if (busy || request.current || changed) return;
    const check=new AbortController();
    request.current=check;
    wait(true);
    report('');
    try {
      const live=await auth.academic<Detail>(box('detail'),{room:target.room,limit:1},check.signal);
      if (check.signal.aborted) return;
      if (!canNotify(live.room)) {deny();return;}
      if (audience(live)!==audienceAtOpen) {invalidate(true);retry();return;}
      send();
    } catch (e) {
      if (check.signal.aborted) return;
      if (forbidden(e)) deny();
      else report(errorText(e));
    } finally {
      request.current=null;
      if (!check.signal.aborted) wait(false);
    }
  }
  const problem=changed?'班级成员已更新，请返回修改后重新预览。':message || draft.error;
  return <dialog ref={dialog} className="pmc-modal" aria-label="确认班级通知"
    onCancel={e=>{e.preventDefault();if(!busy) close();}}>
    <div className="pmc-row"><h2>确认班级通知</h2>
      <button type="button" aria-label="关闭" disabled={busy} onClick={close}><X/></button></div>
    <div className="pmc-owner"><DesktopMessageFace name={target.group} kind="class" size={48}/>
      <div><b>{nameOf(target)}</b><small>{courseOf(target)} · 师生 {headcount} 人</small></div></div>
    <p>{draft.value.trim()}</p>
    {problem && <small role="alert">{problem}</small>}
    <div className="pmc-actions">
      <small>{draft.saving?'发送中…':draft.error?'请核对发送结果':'尚未发送'}</small>
      <button type="button" className="pmc-quiet" disabled={busy} onClick={close}>返回修改</button>
      <button type="button" className="pmc-primary" disabled={busy || changed} aria-label="发送班级通知"
        onClick={approve}>{checking?'核对中…':draft.saving?'发送中…':'发到班级群'}</button>
    </div>
  </dialog>;
}

export function NoticeEditor(props:NoticeProps) {
  const {data,target,draft,readError,retry}=props;
  const [large,expand]=useState(false);
  const [preview,show]=useState(false);
  const textarea=useRef<HTMLTextAreaElement>(null);
  const Expand=large?Minimize2:Maximize2;
  const allowed=canNotify(data.room);
  return <section className="pmc-notice" data-expanded={large}>
    <div className="pmc-row"><h2>通知正文</h2><small>{courseOf(target)}</small></div>
    <div className="pmc-paper">
      <textarea ref={textarea} aria-label="通知内容" maxLength={2000} disabled={draft.saving || !allowed}
        value={draft.value} onChange={e=>draft.change(e.target.value)} placeholder="写下通知内容…" />
      <div className="pmc-row">
        <small>{draft.value.length} 字</small>
        <button type="button" aria-label={large?'收起编辑区':'展开编辑区'}
          onClick={()=>{expand(!large);textarea.current?.focus();}}><Expand/></button>
      </div>
    </div>
    {(readError || !allowed) && <small role="alert">
      {readError || '当前已无此班级的发布权限。'} <button type="button" onClick={retry}>刷新</button>
    </small>}
    {draft.error && !preview && <small role="alert">{draft.error}</small>}
    <div className="pmc-row pmc-scope">
      <span><UsersRound/>{nameOf(target)} · 师生 {data.members.length} 人</span>
      <button type="button" className="pmc-primary" disabled={!allowed || draft.saving || !draft.value.trim()}
        onClick={()=>show(true)}>预览通知<ArrowRight/></button>
    </div>
    {preview && <NoticePreview {...props} close={()=>{show(false);textarea.current?.focus();}}/>}
  </section>;
}

type Person={id:string;name:string;number:string;group?:string};
type PrivateProps={
  group:string; sender:string; members:Person[]; note:string;
  message:ReactNode; action:ReactNode; edit:()=>void; disabled:boolean;
  warning?:ReactNode; controls?:ReactNode;
};

function PrivateRecipients({group,sender,members,note,message,action,edit,disabled,warning,controls}:PrivateProps) {
  return <div className="pmc-direct">
    <strong>{group}</strong>
    <div className="pmc-row pmc-target"><h2>分别私信 {members.length} 位同学</h2>
      <div className="pmc-actions">{controls}<button type="button" className="pmc-quiet"
        onClick={edit} disabled={disabled}><Pencil/>修改名单</button></div></div>
    <span>{note}</span>
    {warning}
    <div className="pmc-columns">
      <section><h3>收件人</h3>
        <div className="pmc-recipients">
          {members.map(m=><div key={m.id}>
            <DesktopMessageFace name={m.name} size={41}/>
            <span>{m.name}{m.group && <small>{m.group}</small>}</span>
            <small>{m.number}</small>
          </div>)}
        </div>
        <small>每人仅看到自己的提醒。</small>
      </section>
      <section><h3>对方看到的消息</h3>
        <div className="pmc-bubble">
          <div className="pmc-owner"><DesktopMessageFace name={sender} size={41}/><b>{sender}</b></div>
          {message}
        </div>
      </section>
    </div>
    <div className="pmc-actions pmc-send">
      <button type="button" disabled={disabled} className="pmc-quiet" onClick={edit}>返回修改</button>
      {action}
    </div>
  </div>;
}

export function DesktopDirectApproval({sender,back,...props}:Omit<PrivateProps,'sender'|'edit'> & {
  sender:User;back:()=>void;
}) {
  return <SampleFaces.Provider value={sender.active?.workspaceName==='铃后示范大学'}>
    <div className="pmc pmc-confirm-direct">
      <Header title="预览私信" reminder back={back} busy={props.disabled} approval/>
      <PrivateRecipients {...props} sender={sender.name} edit={back} message={<p>{props.message}</p>}/>
    </div>
  </SampleFaces.Provider>;
}

export function DesktopReminder({data,sender,draft,changed,remind,reload,back}:{
  data:Preview;sender:string;draft:Draft;changed:boolean;remind:()=>void;reload:()=>void;back:()=>void;
}) {
  const {items,title}=data;
  const {saving,error,value}=draft;
  const classes=[...new Set(items.map(m=>m.group))];
  const refresh=<button type="button" aria-label="刷新名单" title="刷新名单" onClick={reload} disabled={saving}><RefreshCw/></button>;
  const warning=<>
    {changed && <p role="alert">名单已更新，尚未发送。请重新核对。</p>}
    {error && <p role="alert">{error}</p>}
  </>;
  return <div className="pmc pmc-reminder">
    <Header title="预览提醒" back={back} reminder busy={saving}/>
    {!items.length?<div className="pmc-state">{warning}当前没有需要提醒的学生{refresh}</div>:
      <PrivateRecipients sender={sender} note={title} group={classes.length===1?classes[0]:classes.length+' 个教学班'}
        edit={back} disabled={saving} warning={warning} controls={refresh}
        members={items.map(m=>({id:m.recipientId,name:m.student,number:m.number,group:classes.length>1?m.group:undefined}))}
        message={<textarea aria-label="私信内容" maxLength={2000} value={value} rows={3} disabled={saving}
          onChange={e=>draft.change(e.target.value)}/>}
        action={<button type="button" aria-label={error?'重试提醒':'确认提醒 '+items.length+' 人'}
          className="pmc-primary" disabled={saving || !value.trim()} onClick={remind}>
          {saving?'发送中…':error?'重试提醒':'分别发送'}<Send/></button>}/>}
  </div>;
}
