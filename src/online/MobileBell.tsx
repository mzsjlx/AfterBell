import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { BookOpen, ChevronLeft, Ellipsis, RefreshCw } from 'lucide-react';
import { AssistantChat } from '../components/assistant/AssistantChat';
import type { Controls, User } from './auth';
import type { CourseChoice } from './MobileStart';
import { useAcademic, useMutation, errorText, type Catalog, type Navigate, type Route } from './study';
import { Pending } from './StudyTools';
import { useAgentRequest, type Context, type Group, type Run } from './agent-request';
import './mobile-bell.css';

// Only the signed-in Account owns this map. Restore answers from authorized IDs, never cached text.
export type BellSessions=Map<string,{draft?:string; ids:string[]}>;
type Props={auth:Controls; user:User; route:Route; go:Navigate; back:()=>void; choice:CourseChoice; studio:boolean;
  drafts:BellSessions};
type ChatProps=Props & {group:Group; context:Context; count?:number; courseChange:(id:string)=>void};
type ChatMessage=ComponentProps<typeof AssistantChat>['messages'][number];

function questions(course:string,teacher:boolean,explain:boolean) {
  if (explain) return ['我的第一步错在哪里？','能换个角度讲解吗？','如何检查这道题的结果？'];
  if (teacher) return ['核对未交作业名单','汇总最近课堂复盘高频卡点','生成下节课 10 分钟复讲提纲'];
  if (/电路原理|电路分析/.test(course)) return ['换路瞬间什么量保持连续？','如何理解戴维南等效？','相量法怎样处理正弦电压？'];
  if (/语文|文学鉴赏/.test(course)) return ['第一人称有什么局限？','举个倒叙的例子吧','怎么理解诗歌里的意象？'];
  return ['帮我梳理本节课的重点','用一个例子解释难点','给我一道巩固练习'];
}

function Evidence({item,auth,go}:{item:Run;auth:Controls;go:Navigate}) {
  const [checks,change]=useState({checked:item.checked,revision:item.revision});
  const {saving,write}=useMutation(auth);
  const [error,fail]=useState('');
  function toggle(index:number) {
    const checked=checks.checked.includes(index)?checks.checked.filter(i=>i!==index):[...checks.checked,index];
    fail('');
    write<{revision:number}>('/agent/check',{id:item.id,revision:checks.revision,checked},
      result=>change({checked,revision:result.revision}),e=>fail(errorText(e)));
  }
  const recipientId=item.source.recipientId;
  return <div className="bell-evidence">
    {recipientId && !!item.checklist?.length && <div className="bell-steps">
      <strong>{item.title}</strong>
      {item.checklist.map((line,i)=><label key={i}>
        <input type="checkbox" disabled={saving} checked={checks.checked.includes(i)} onChange={()=>toggle(i)}/>
        <span>{i+1}.</span>{line}
      </label>)}
      {error && <p role="alert">{error}</p>}
    </div>}
    <small>{item.mode==='model'?'模型辅助':'本地模板'}{!recipientId && ' · '+item.title}</small>
    <details>
      <summary>{recipientId?'原题与作答':'查看依据'+(item.checklist?.length?'与清单':'')}</summary>
      <p>{item.label}</p>
      {item.original && <p>{item.original}</p>}
      {recipientId && <button type="button" onClick={()=>go({page:'reviews',groupId:item.groupId,recipientId})}>
        <BookOpen size={16}/>查看答卷</button>}
      {!recipientId && item.checklist?.map((line,i)=><label key={i}><input type="checkbox" disabled={saving}
        checked={checks.checked.includes(i)} onChange={()=>toggle(i)}/>{line}</label>)}
      {!recipientId && error && <p role="alert">{error}</p>}
    </details>
  </div>;
}

function Conversation(props:ChatProps) {
  const {auth,context,user,group,route,count,go,courseChange,drafts}=props;
  const recipientId=route.recipientId;
  const teacher=user.active?.role==='teacher';
  const kind=recipientId?'explain':'ask';
  const draftKey=JSON.stringify([group.id,recipientId,route.q]);
  const [draft,edit]=useState(()=>drafts.get(draftKey)?.draft??route.q??'');
  const [answers,setAnswers]=useState<Run[]>([]);
  const [asking,ask]=useState('');
  const [error,fail]=useState('');
  const [checking,check]=useState(()=>!!drafts.get(draftKey)?.ids.length);
  const allowance=useAcademic<Context>(auth,'/agent/context',{});
  const {busy,start,cancel}=useAgentRequest(auth,fail,allowance.reload);
  const available=allowance.data??context;
  const model=available.mode==='model';
  const reason=available.mode==='off'?'本空间未启用生成':
    !available.groups.some(g=>g.id===group.id) || !available.tools.some(t=>t.name===kind)?'当前课程或任务不可用':
    !available.remaining?'过去 24 小时的生成次数已用完':'';
  const request=useRef(auth.academic);
  request.current=auth.academic;
  useEffect(()=>{
    let read:AbortController|undefined;
    async function reload() {
      const ids=drafts.get(draftKey)?.ids;
      if (!ids?.length) return;
      read?.abort();
      read=new AbortController();
      const {signal}=read;
      check(true);
      try {
        const runs=await Promise.all(ids.map(id=>request.current<Run>('/agent/result',{id},signal)));
        if (signal.aborted) return;
        if (runs.some(run=>run.groupId!==group.id || run.source.recipientId!==recipientId)) throw Error('原对话已不可访问');
        setAnswers(runs);
      } catch(e) {
        if (signal.aborted) return;
        setAnswers([]);
        drafts.delete(draftKey);
        fail(errorText(e));
      } finally { if (!signal.aborted) check(false); }
    }
    function resume() {
      if (!document.hidden && !busy) {
        allowance.reload();
        void reload();
      }
    }
    if (!busy && checking) void reload();
    document.addEventListener('visibilitychange',resume);
    return ()=>{read?.abort();document.removeEventListener('visibilitychange',resume);};
  },[draftKey,drafts,group.id,recipientId,busy,allowance.reload]);
  function update(value:string) {
    edit(value);fail('');
    drafts.set(draftKey,{draft:value,ids:drafts.get(draftKey)?.ids??[]});
  }
  async function send(prompt:string) {
    if (reason || busy || checking) return;
    if (model && !window.confirm('使用模型辅助？问题、个人偏好和所选来源的必要文本可能交给模型服务。')) return;
    ask(prompt);
    await start({kind,groupId:group.id,prompt,recipientId},run=>{
      if (run.state!=='completed') {
        fail(run.state==='cancelled'?'已取消生成':'暂时无法生成，请重试');return;
      }
      const ids=[...answers.map(row=>row.id),run.id];
      drafts.set(draftKey,{ids});
      setAnswers(previous=>[...previous,run]);
      update('');
    });
  }
  const messages:ChatMessage[]=checking?[]:answers.flatMap((item):ChatMessage[]=>[
    {id:item.id+'-question',role:'user',content:item.prompt},
    {id:item.id,role:'assistant',content:(item.answer||'').replace(/^本地模板 · [^\n]+\n/,''),
      action:<Evidence {...{item,auth,go}}/>},
  ]);
  if (busy) messages.push({id:'pending',role:'user',content:asking});
  const course=<label className="bell-course" title={group.course+' · '+group.name}>
    <BookOpen size={19}/>
    <select aria-label="当前教学班" value={group.id} disabled={busy || checking} onChange={e=>courseChange(e.target.value)}>
      {context.groups.map(g=><option key={g.id} value={g.id}>{g.course} · {g.name}</option>)}
    </select>
  </label>;
  const note=checking?'正在核对来源…':error || reason;
  const subject='《'+group.course+'》';
  return <AssistantChat audience={teacher?'teacher':'student'}
    greeting={teacher?user.name.slice(0,1)+'老师好，我是小铃':'你好呀，我是小铃'}
    subtitle={teacher?subject+'· '+group.name+(count!=null?'（共 '+count+' 人）':'')+'，今天想从哪里开始？':
      recipientId?'对照'+subject+'的原题与作答，继续追问':'今天想一起弄懂'+subject+'的哪一题？'}
    prompts={questions(group.course,teacher,!!recipientId)} messages={messages} busy={busy}
    draft={busy?'':draft} onDraft={update} onSend={send}
    live={{course,cancel,blocked:!!reason || checking,limit:1500,
      notice:note?<p className="bell-warning" role="status">{note}</p>:undefined}}/>;
}

export function MobileBell(props:Props) {
  const {auth,go,route,choice,back,studio}=props;
  const state=useAcademic<Context>(auth,'/agent/context',{});
  const courses=useAcademic<Catalog>(auth,'tool',{name:'list_my_courses',offset:choice.offset,limit:100});
  const {data}=state;
  const local=courses.data?.items;
  const today=new Date(new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())+'T00:00:00Z').getUTCDay()||7;
  const wanted=choice.id??local?.find(g=>g.weekday===today)?.id??local?.[0]?.id;
  const group=route.groupId?data?.groups.find(g=>g.id===route.groupId):
    data?.groups.find(g=>g.id===wanted)??data?.groups[0];
  const waiting=!data || !courses.data && !courses.error;
  const courseChange=(id:string)=>{
    if (id!==group?.id) go({page:'assistant',groupId:id},true);
  };
  return <div className="mobile-appearance live-bell" data-theme={studio?'studio':'sunny'}>
    <div className="mobile-viewport"><div className="mobile-chat-surface">
      <button type="button" className="bell-back" aria-label="返回" data-trial-back="page" onClick={back}><ChevronLeft size={23}/></button>
      <button type="button" className="bell-more" aria-label="小铃工作台" title="小铃工作台"
        onClick={()=>go({page:'agent',groupId:group?.id,kind:route.kind,recipientId:route.recipientId})}><Ellipsis size={23}/></button>
      {waiting?<Pending {...{...state,reload:()=>{state.reload();courses.reload();}}}/>:
        !group?<div className="edu-empty" role="status"><p>{route.groupId?'当前教学班已不可访问':'暂无可使用的课程'}</p>
          <button className="mat-link" onClick={state.reload}><RefreshCw size={16}/>重新读取</button>
          <button className="mat-link" onClick={()=>go({page:'assistant',tool:true})}>查询我的课程</button></div>:
          <Conversation {...props} key={JSON.stringify([group.id,route.recipientId])} group={group} context={data}
            courseChange={courseChange} count={local?.find(g=>g.id===group.id)?.memberCount}/>}
    </div></div>
  </div>;
}
