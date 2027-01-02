import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { BookOpen, ChevronLeft, Menu, RefreshCw, X, SquarePen, Search, History, NotepadText, PanelsTopLeft } from 'lucide-react';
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

const reviewPrompt='核对未交作业名单';
const historyPrompt='查看本班课堂复盘';
const outlinePrompt='生成下节课 10 分钟复讲提纲';
function questions(course:string,teacher:boolean,explain:boolean,canPublish:boolean) {
  if (explain) return ['我的第一步错在哪里？','能换个角度讲解吗？','如何检查这道题的结果？'];
  if (teacher) return [canPublish?reviewPrompt:'查看课程资料',historyPrompt,outlinePrompt];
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
    <details>
      <summary>{recipientId?'原题与作答':'查看依据'+(item.checklist?.length?'与清单':'')}</summary>
      <small>{item.mode==='model'?'模型辅助':'本地模板'}</small>
      {!recipientId && <p>{item.title}</p>}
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

function RecentChats({auth,group,recipientId,open,locked}:{
  auth:Controls;group:Group;recipientId?:string;open:(id:string)=>void;locked?:boolean;
}) {
  const [text,type]=useState('');
  const [q,search]=useState('');
  useEffect(()=>{
    const timer=window.setTimeout(()=>search(text.trim()),220);
    return ()=>clearTimeout(timer);
  },[text]);
  const result=useAcademic<{items:Run[];more:boolean}>(auth,'/agent/history',{groupId:group.id,offset:0,limit:10,q});
  const recent=result.data?.items.filter(r=>r.state==='completed' && r.source.recipientId===recipientId);
  return <div className="bell-recent">
    <label><Search size={17}/><input type="search" maxLength={60} value={text} aria-label="搜索对话"
      placeholder="搜索对话" onChange={e=>type(e.target.value)}/></label>
    <h3>{text?'搜索结果':'最近对话'}</h3>
    {!recent?<Pending {...result}/>:recent.length?recent.map(r=>
      <button type="button" key={r.id} disabled={locked} onClick={()=>open(r.id)}>
        <span>{r.prompt || r.title}</span>
      </button>):<p>{q?'没有匹配的对话':'暂无对话'}</p>}
  </div>;
}

function BellMenu({auth,go,back,route,group,locked,change}:
  Pick<Props,'auth'|'go'|'back'|'route'> & {group?:Group;locked?:boolean;change?:(id?:string)=>boolean}) {
  const panel=useRef<HTMLDialogElement>(null);
  const [shown,show]=useState(false);
  const close=()=>panel.current?.close();
  function workbench(agentTab?:string) {
    close();
    go({page:'agent',groupId:group?.id,kind:route.kind,recipientId:route.recipientId,agentTab});
  }
  function select(id?:string) { if(change?.(id))close(); }
  return <>
    <button type="button" className="bell-menu" aria-label="小铃菜单" aria-haspopup="dialog"
      onClick={()=>{show(true);panel.current?.showModal();}}><Menu size={22}/></button>
    <dialog ref={panel} className="bell-drawer" aria-label="小铃菜单" onClose={()=>show(false)} onClick={event=>{
      if (event.target===event.currentTarget) close();
    }}>
      <div className="bell-drawer-body">
        <header><strong>小铃</strong>
          <button type="button" aria-label="关闭菜单" onClick={close}><X size={21}/></button>
        </header>
        {change && <button type="button" className="bell-new" disabled={locked} onClick={()=>select()}><SquarePen size={19}/>新对话</button>}
        {group && <button type="button" onClick={()=>workbench('history')}><History size={19}/>对话历史</button>}
        <button type="button" onClick={()=>workbench('memory')}><NotepadText size={19}/>个人记忆</button>
        <button type="button" onClick={()=>workbench()}><PanelsTopLeft size={19}/>小铃工作台</button>
        {shown && group && <RecentChats {...{auth,group,locked}} recipientId={route.recipientId} open={select}/>}
        <button type="button" className="bell-leave" data-trial-back="page" onClick={()=>{close();back();}}>
          <ChevronLeft size={20}/>返回</button>
      </div>
    </dialog>
  </>;
}

function Conversation(props:ChatProps) {
  const {auth,context,user,group,route,go,drafts}=props;
  const recipientId=route.recipientId;
  const teacher=user.active?.role==='teacher';
  const kind=recipientId?'explain':'ask';
  const draftKey=JSON.stringify([group.id,recipientId,route.q]);
  const [draft,edit]=useState(()=>drafts.get(draftKey)?.draft??route.q??'');
  const [answers,setAnswers]=useState<Run[]>([]);
  const [asking,ask]=useState('');
  const [error,fail]=useState('');
  const [session,reset]=useState(0);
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
  },[draftKey,drafts,group.id,recipientId,busy,allowance.reload,session]);
  function update(value:string) {
    edit(value);fail('');
    drafts.set(draftKey,{draft:value,ids:drafts.get(draftKey)?.ids??[]});
  }
  async function send(prompt:string) {
    if (reason || busy || checking) return;
    // Open authorised class views directly. Rosters never enter model prompts.
    if (teacher && !recipientId) {
      if (prompt===reviewPrompt && group.canPublish)
        return go({page:'reviews',groupId:group.id,kind:'missing',reviewPeople:true});
      if (prompt===historyPrompt)
        return go({page:'history',groupId:group.id,initialGroup:group.id});
      if (prompt==='查看课程资料')
        return go({page:'materials',groupId:group.id,library:'course'});
    }
    if (model && !window.confirm('使用模型辅助？问题、个人偏好和所选来源的必要文本可能交给模型服务。')) return;
    ask(prompt);
    const task=teacher && !recipientId && prompt===outlinePrompt?'outline':kind;
    await start({kind:task,groupId:group.id,prompt,recipientId},run=>{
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
  const note=checking?'正在核对来源…':error || reason;
  return <>
    <BellMenu {...props} locked={busy || checking} change={id=>{
      if (busy || checking || (draft.trim() && !window.confirm('当前还有未发送的文字，确定清空输入框吗？'))) return false;
      drafts.set(draftKey,{ids:id?[id]:[]});
      edit('');setAnswers([]);fail('');check(!!id);reset(n=>n+1);
      return true;
    }}/>
    <AssistantChat key={session} audience={teacher?'teacher':'student'}
      prompts={questions(group.course,teacher,!!recipientId,group.canPublish)} messages={messages} busy={busy}
      draft={busy?'':draft} onDraft={update} onSend={send}
      live={{cancel,blocked:!!reason || checking,limit:1500,
        context:!recipientId && context.groups.length>1 ? <label className="bell-course">
          <select aria-label="当前教学班" value={group.id} disabled={busy || checking}
            onChange={e=>props.courseChange(e.target.value)}>
            {context.groups.map(g=><option key={g.id} value={g.id}>{g.course}　{g.name}</option>)}
          </select></label>:undefined,
        notice:note?<p className="bell-warning" role="status">{note}</p>:undefined}}/>
  </>;
}

export function MobileBell(props:Props) {
  const {auth,go,route,choice,studio}=props;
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
      {waiting && !state.error ? <button type="button" hidden data-trial-back="page" onClick={props.back}>返回</button> :
        !group && <BellMenu {...props}/>}
      {waiting?<Pending {...{...state,reload:()=>{state.reload();courses.reload();}}}/>:
        !group?<div className="edu-empty" role="status"><p>{route.groupId?'当前教学班已不可访问':'暂无可使用的课程'}</p>
          <button className="mat-link" onClick={state.reload}><RefreshCw size={16}/>重新读取</button>
          <button className="mat-link" onClick={()=>go({page:'assistant',tool:true})}>查询我的课程</button></div>:
          <Conversation {...props} key={JSON.stringify([group.id,route.recipientId])} group={group} context={data}
            courseChange={courseChange} count={local?.find(g=>g.id===group.id)?.memberCount}/>}
    </div></div>
  </div>;
}
