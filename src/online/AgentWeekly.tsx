import { useEffect, useState } from 'react';
import { CalendarDays, LockKeyhole, RefreshCw } from 'lucide-react';
import type { Controls } from './auth';
import type { components } from './generated/api';
import { errorText, useAcademic, useMutation } from './study';
import { Pending } from './StudyTools';
import './agent-weekly.css';

type List = components['schemas']['WeeklyListDto'];
type Props = {auth:Controls; groupId:string};
const states = {active:'已开启', paused:'已暂停', cancelled:'已取消', expired:'已到期', revoked:'授权已撤销', exhausted:'额度已用完'};
const clock = (value:string, timeZone:string) => new Intl.DateTimeFormat('zh-CN',{
  timeZone, month:'numeric', day:'numeric', weekday:'short', hour:'2-digit', minute:'2-digit', hourCycle:'h23',
}).format(new Date(value));

export function AgentWeekly(props:Props) {
  if (!props.groupId) return <p className="edu-empty">请选择教学班</p>;
  // Changing classes discards any pending consent and the previous class's history.
  return <WeeklyPanel key={props.groupId} {...props} />;
}

function WeeklyPanel({auth,groupId}:Props) {
  const [offset,page] = useState(0);
  const {data,error,reload} = useAcademic<List>(auth,'/agent/weekly-list',{groupId,offset});
  const {write,saving} = useMutation(auth);
  const [pendingCancel,confirm] = useState<{id:string;revision:number}>();
  const [message,report] = useState('');
  const plan = data?.schedule;
  // A history page load can return a different or already renewed plan.
  const cancel = !!pendingCancel && plan?.id===pendingCancel.id && plan.revision===pendingCancel.revision;
  const active = plan?.state==='active';
  const open = active || plan?.state==='paused';
  const waiting = active && plan && Date.parse(plan.nextAt)<Date.parse(plan.expiresAt);
  useEffect(()=>{
    if (!plan || !open || saving || cancel) return;
    const target = Date.parse(waiting ? plan.nextAt : plan.expiresAt);
    const timer = window.setTimeout(reload,Math.min(86400000, Math.max(5000,target-Date.now()+1000)));
    return ()=>window.clearTimeout(timer);
  },[plan,open,saving,cancel,waiting,reload]);

  function save(action:string, params:object) {
    report('');
    write('/agent/weekly-'+action,{groupId,...params},()=>{
      page(0);
      confirm(undefined);
      reload();
    },e=>report(errorText(e)));
  }
  if (!data) return <Pending error={error} reload={reload} />;
  function change(action:string) {
    if (plan) save(action,{id:plan.id,revision:plan.revision});
  }
  return <section className="mat-body mat-panel weekly-panel" aria-label="每周教学周报" data-paper-leave={saving?'周报授权更新中，确认离开？':undefined}>
    <div className="mat-actions">
      <h2 className="mat-label"><CalendarDays size={19}/>周报草稿</h2>
      <button className="mat-link" type="button" disabled={saving} onClick={()=>{confirm(undefined);report('');reload();}}>
        <RefreshCw size={15}/> 刷新</button>
    </div>
    <div className="weekly-scope"><strong>{data.group}</strong><span><LockKeyhole size={14}/>仅自己可见</span></div>
    {plan && <div className="weekly-plan" data-state={plan.state}>
      <div className="weekly-scope"><strong>{states[plan.state]}</strong><span>已用 {plan.used} / {plan.quota} 份</span></div>
      {open && <>
        {waiting && <p>{Date.parse(plan.nextAt)<=Date.now() ? '正在排队生成' : '下次生成 · '+clock(plan.nextAt,plan.timeZone)}</p>}
        {active && !waiting && <p>到期前暂无下一次生成</p>}
        <small>{clock(plan.expiresAt,plan.timeZone)} 到期 · {plan.timeZone}</small>
        <div className="mat-actions">
          {cancel ? <>
            <span>停止后保留已有草稿</span>
            <button className="mat-action" type="button" disabled={saving} onClick={()=>confirm(undefined)}>返回</button>
            <button className="mat-primary" type="button" disabled={saving} onClick={()=>change('cancel')}>确认取消</button>
          </> : <>
            <button className="mat-action" type="button" disabled={saving} onClick={()=>change(active?'pause':'resume')}>
              {active?'暂停':'恢复'}</button>
            <button className="mat-link" type="button" disabled={saving}
              onClick={()=>confirm({id:plan.id,revision:plan.revision})}>取消计划</button>
          </>}
        </div>
      </>}
    </div>}
    {!open && <Consent data={data} saving={saving} submit={body=>save('create',body)} />}
    {message && <p role="alert">{message}</p>}
    {data.runs.length>0 && <div role="region" aria-label="生成记录" className="weekly-history">
      {data.runs.map(run=><article className="weekly-run" key={run.id}>
        <small>{clock(run.createdAt,run.timeZone)} · {run.status==='ready' ? '草稿' : '生成失败，未扣额度'}</small>
        {run.status==='ready' && <p>{run.summary}</p>}
      </article>)}
    </div>}
    {(offset>0 || data.more) && <div className="mat-actions">
      <button className="mat-action" type="button" disabled={!offset||saving} onClick={()=>page(offset-8)}>上一页</button>
      <button className="mat-action" type="button" disabled={!data.more||saving} onClick={()=>page(offset+8)}>下一页</button>
    </div>}
  </section>;
}

function Consent({data,saving,submit}:{data:List;saving:boolean;submit:(body:object)=>void}) {
  const [timeZone,zone] = useState(()=>Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai');
  const zones = new Set([timeZone,'Asia/Shanghai','UTC',...(Intl.supportedValuesOf?.('timeZone') ?? [])]);
  const [quota,count] = useState(4);
  const [days,duration] = useState(28);
  const [authorized,agree] = useState(false);
  // Keep the exact same body if a connection drops after the server commits.
  const [started] = useState(Date.now);
  const expiresAt = new Date(started+days*86400000).toISOString();
  return <form className="weekly-consent" onSubmit={event=>{
    event.preventDefault();
    if (authorized && !saving) submit({authorized,timeZone,quota,expiresAt});
  }}>
    <div className="weekly-options">
      <label className="mat-field">时区<select value={timeZone} disabled={saving} onChange={e=>{zone(e.target.value);agree(false);}}>
        {[...zones].map(z=><option key={z}>{z}</option>)}
      </select></label>
      <label className="mat-field">授权时长<select value={days} disabled={saving} onChange={e=>{duration(+e.target.value);agree(false);}}>
        {[7,28,56,84].map(n=><option key={n} value={n}>{n} 天</option>)}
      </select></label>
      <label className="mat-field">生成上限<select value={quota} disabled={saving} onChange={e=>{count(+e.target.value);agree(false);}}>
        {Array.from({length:12},(_,i)=><option key={i} value={i+1}>{i+1} 份</option>)}
      </select></label>
    </div>
    <small>首次{Date.parse(data.availableAt)>started+60000 ? ' · '+clock(data.availableAt,timeZone) : '立即排队'}，之后每周同一时间。{clock(expiresAt,timeZone)} 到期</small>
    <label className="weekly-check">
      <input type="checkbox" required checked={authorized} disabled={saving} onChange={e=>agree(e.target.checked)} />
      <span>授权小铃按周汇总「{data.group}」中我的课堂和作业数量，只生成私密草稿。</span>
    </label>
    <button className="mat-primary" disabled={saving||!authorized} type="submit">授权并开启周报</button>
  </form>;
}
