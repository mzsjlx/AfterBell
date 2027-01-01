import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, Check, FileText, Pencil, RefreshCw, Send } from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import { RequestFailure, requestKey, type Controls } from './auth';
import type { Group } from './agent-request';
import type { ReviewRoster, ReviewRow } from './grade-api';
import { box, forbidden, type Preview, type Sent } from './message-data';
import { errorText, useAcademic, type Navigate } from './study';
import { Pending } from './StudyTools';
import { localDeadline } from './teacher-paper';
import './desktop-bell-missing.css';

type Props = {auth:Controls;group:Group;go:Navigate;children:ReactNode};
type Delivery = {
  request: string;
  body: {assignmentId:string; groupId:string; recipientId?:string; token:string; body:string};
  people: ReviewRow[];
};
const deadline = (row:ReviewRow) => localDeadline(row.dueAt).replace('T',' ');
const changed = '未交名单已变化，请重新核对后再发送。';

// Only use a group token when the teacher chose the entire visible missing roster.
// For a subset, obtain one single-recipient token per person before showing the preview.
async function prepare(auth:Controls, selected:ReviewRow[], total:number, body:string, signal:AbortSignal) {
  const deliveries:Delivery[]=[];
  const batches=selected.length===total ? [selected] : selected.map(person=>[person]);
  for (const people of batches) {
    const {assignmentId,groupId,title}=people[0];
    const target={assignmentId,groupId,recipientId:people.length===1?people[0].recipientId:undefined};
    const preview=await auth.academic<Preview>(box('preview'),target,signal);
    signal.throwIfAborted();
    const lookup=new Map(preview.items.map(item=>[item.recipientId,item]));
    if (preview.title!==title || preview.items.length!==people.length || people.some(row=>{
      const item=lookup.get(row.recipientId);
      return !item || item.student!==row.student || item.number!==row.number || item.group!==row.name;
    })) throw new RequestFailure('REMINDER_CHANGED',changed,409);
    deliveries.push({request:requestKey(),body:{...target,token:preview.token,body},people});
  }
  return deliveries;
}

export function DesktopBellMissing(props:Props) {
  return <Missing key={props.group.id} {...props}/>;
}

function Missing({auth,group,go,children}:Props) {
  const roster=useAcademic<ReviewRoster>(auth,'/grades/roster',{groupId:group.id},group.canPublish);
  const [assignment,choose]=useState('');
  const [checked,select]=useState(new Set<string>());
  const [sent,record]=useState(new Set<string>());
  const [drafts,edit]=useState<Record<string,string>>({});
  const [preview,show]=useState<Delivery[]>([]);
  const [busy,wait]=useState(false);
  const [uncertain,hold]=useState(false);
  const [error,report]=useState('');
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>active.current?.abort(),[]);

  const tasks=new Map<string,ReviewRow[]>();
  for (const row of roster.data?.items||[]) {
    if (row.groupId!==group.id) continue;
    if (!tasks.has(row.assignmentId)) tasks.set(row.assignmentId,[]);
    tasks.get(row.assignmentId)!.push(row);
  }
  const groups=[...tasks.values()];
  const rows=tasks.get(assignment) || groups.find(task=>task.some(r=>!r.submissionId)) || groups[0] || [];
  const task=rows[0];
  const missing=rows.filter(r=>!r.submissionId);
  const selected=missing.filter(r=>checked.has(r.recipientId) && !sent.has(r.recipientId));
  const delivered=rows.filter(r=>sent.has(r.recipientId)).length;
  const text=task ? drafts[task.assignmentId] ?? '《'+task.title+'》截止时间为 '+deadline(task)+'。如需帮助，请联系老师。' : '';
  const reviewing=preview.length>0;
  const visible=reviewing ? preview.flatMap(item=>item.people) : missing;
  function toggle(id:string) {
    const next=new Set(checked);
    if (next.has(id)) next.delete(id); else next.add(id);
    select(next);
    report('');
  }

  async function proceed() {
    if (active.current || !group.canPublish || !selected.length || !text.trim()) return;
    const controller=new AbortController();
    const {signal}=controller;
    active.current=controller;
    wait(true);
    report('');
    try {
      if (!reviewing) {
        // Pin the assignment across retries. Refreshing a class can change
        // which task would otherwise be picked as the first unfinished one.
        choose(task.assignmentId);
        const next=await prepare(auth,selected,missing.length,text.trim(),signal);
        if (!signal.aborted) show(next);
        return;
      }
      // Keep the exact payload and request ID after a lost response. A successful
      // prefix is removed immediately so it cannot be delivered twice on retry.
      for (const item of preview) {
        const result=await auth.academic<Sent>(box('remind'),item.body,signal,item.request);
        if (signal.aborted) return;
        if (result.sent!==item.people.length) throw new Error('发送结果与预览不符，请核对私信记录。');
        record(previous=>new Set([...previous,...item.people.map(row=>row.recipientId)]));
        show(previous=>previous.slice(1));
        hold(false);
      }
      select(new Set());
    } catch (e) {
      if (signal.aborted) return;
      if (forbidden(e) || (e instanceof RequestFailure && e.status===409)) {
        show([]);
        hold(false);
        report(forbidden(e)?'当前名单已不可用，请重新核对授权。':changed);
        roster.reload();
      } else {
        hold(reviewing);
        report(errorText(e));
      }
    } finally {
      active.current=null;
      if (!signal.aborted) wait(false);
    }
  }

  const scene=!group.canPublish ? '当前班级没有发放权限。' :
    !roster.data ? <Pending {...roster}/> : !task ? '本班暂无已发放的作业。' : null;
  const remaining=task && roster.data ? Date.parse(task.dueAt)-Date.parse(roster.data.serverTime) : 0;
  const days=Math.floor(remaining/86400000);
  return <div className="db-missing"
    data-edited={!!task && !delivered && drafts[task.assignmentId]!==undefined}
    data-paper-leave={busy && reviewing ? '提醒正在发送，离开可能中断发送。确认离开？' :
      uncertain ? '发送结果尚未核对，离开后请先查询私信。确认离开？' : undefined}>
    <div className="dbm-chat">
      <div className="dbm-conversation">
        <p>帮我核对这次作业的未交名单。</p>
        <h3><BunnyIcon/>小铃</h3>
        {task && <>
          <p>应交 {rows.length} 人，已交 {rows.length-missing.length} 人，还有 {missing.length} 人未交。</p>
          <p>{remaining<=0?'已过截止时间。':days?'距截止还有 '+days+' 天。':'距截止不足一天。'}</p>
          <div className="dbm-task">
            <FileText/>
            <select aria-label="选择任务" value={task.assignmentId} title={task.title} disabled={busy||reviewing}
              onChange={e=>{choose(e.target.value);select(new Set());report('');}}>
              {groups.map(([row])=><option key={row.assignmentId} value={row.assignmentId}>{row.title} · {deadline(row)}</option>)}
            </select>
            <button type="button" aria-label="查看作业批阅" disabled={busy||uncertain}
              onClick={()=>go({page:'reviews',assignmentId:task.assignmentId,groupId:group.id,kind:'missing'})}><ArrowUpRight/></button>
          </div>
        </>}
      </div>
      {children}
    </div>
    <div className="dbm-stage">
      <div className="dbm-paper">
        {scene ? <div className="dbm-state">{scene}</div> : <>
          <div className="dbm-heading">
            <h2>{reviewing?'预览提醒':'核对提醒名单'}</h2>
            <small>{task.name}　·　{deadline(task)} 截止</small>
          </div>
          <div className="dbm-count">
            <b>{reviewing?'收件人':'未交学生'}　{visible.length} 人</b>
            {!reviewing && <><span>已选 {selected.length} 人</span>
              <button type="button" aria-label="刷新名单" title="刷新名单" disabled={busy}
                onClick={()=>{choose(task.assignmentId);report('');roster.reload();}}><RefreshCw/></button></>}
          </div>
          <div className="db-missing-list" key={task.assignmentId+String(reviewing)} tabIndex={0} aria-label={reviewing?'收件人':'未交学生'}>
            {visible.map(row=><label key={row.recipientId}>
              {reviewing ? <Check/> : <input type="checkbox" aria-label={'选择 '+row.student+' '+row.number}
                checked={checked.has(row.recipientId) && !sent.has(row.recipientId)}
                disabled={busy||sent.has(row.recipientId)} onChange={()=>toggle(row.recipientId)}/>}
              <strong>{row.student}</strong><span>{row.number}</span>
              {sent.has(row.recipientId) && <small>已提醒</small>}
            </label>)}
            {!visible.length && <p>本次作业已全部提交。</p>}
          </div>
          {missing.length>0 && <div className="dbm-draft">
            <h3><Pencil/>{reviewing?'私信内容':'提醒草稿'}</h3>
            {reviewing ? <p>{preview[0].body.body}</p> :
              <textarea aria-label="提醒草稿" maxLength={2000} value={text} rows={2} disabled={busy}
                onChange={e=>edit({...drafts,[task.assignmentId]:e.target.value})}/>}
          </div>}
          <div className="dbm-footer">
            <small role="status">{delivered?'已分别私信 '+delivered+' 人':!uncertain?'尚未发送':''}
              {reviewing&&uncertain && ' 发送结果待核对'}</small>
            {reviewing && <button type="button" onClick={()=>{show([]);report('');}} disabled={busy||uncertain}>返回修改</button>}
            {missing.length>0 && <button type="button" className="dbm-go" disabled={busy||!selected.length||!text.trim()}
              onClick={proceed}>
              {reviewing ? <>{busy?'发送中…':uncertain?'重试提醒':'分别发送'}<Send/></> : <>{busy?'核对中…':'预览提醒'}<ArrowRight/></>}
            </button>}
          </div>
        </>}
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  </div>;
}
