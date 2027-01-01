import { lazy, useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Check, Copy, History, RefreshCw, Send } from 'lucide-react';
import { type Controls, type User } from './auth';
import { errorText, useAcademic, useMutation, type Route, type Navigate } from './study';
import { Pending } from './StudyTools';
import type { components } from './generated/api';
import { BunnyIcon } from '../components/assistant/Bunny';
import { AgentApproval } from './AgentApproval';
import { trialVersion } from './AndroidTrial';
import { AgentFinish } from './AgentFinish';
import { AgentWeekly } from './AgentWeekly';
import './agent.css';
import './mobile-bell-work.css';
import './mobile-agent-tools.css';
import { useAgentRequest, type Run, type Context, type Group } from './agent-request';

const DesktopAgent=lazy(()=>import('./DesktopAgent'));
export type Props={desk?:{back:()=>void;onAppearance:()=>void};auth:Controls;user:User;route:Route;go:Navigate;mobile?:boolean;drafts?:Map<string,string>};
type Ref=Run['source'];
type Source=Ref & {title:string;label:string};
export type Board=Props & {group:Group;context:Context};
const labels:Record<string,string>={ask:'请举一个生活中的例子，帮我理解这节课。',quiz:'根据本课内容拟两道简答题，写出答案和评分依据。',
  outline:'把学习重点整理成一份提纲。',review:'对照题目和作答，给出批改建议。',plan:'按先后顺序列出复习步骤。',
  hint:'给我一个解题方向，先不说答案。',explain:'对照我的作答，指出应该从哪一步重新检查。'};
const endpoint=(action:string)=>'/agent/'+action;
const stamp=(value:string)=>new Intl.DateTimeFormat('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(value));

export function Memory({auth}:{auth:Controls}) {
  type Value=components['schemas']['AgentMemoryDto'];
  const data=useAcademic<Value>(auth,endpoint('memory'),{});
  const {saving,write}=useMutation(auth);
  const [error,fail]=useState('');
  const current=data.data;
  if (!current) return <Pending {...data} />;
  function change(value:Value,remove:boolean,body?:string) {
    if (remove && !window.confirm('删除这个空间里的个人记忆？')) return;
    fail('');
    write(endpoint(remove?'memory-delete':'memory-save'),{id:value.id,revision:value.revision,body},()=>{
      data.reload();
      auth.notify(remove?'个人记忆已删除':'记忆已保存');
    },e=>fail(errorText(e)));
  }
  return <form className="mat-panel ag-stack" onSubmit={e=>{
    e.preventDefault();
    change(current,false,String(new FormData(e.currentTarget).get('memo')).trim());
  }}>
    <strong>个人记忆</strong><small>仅用于当前空间的模型回答。请勿填写姓名、联系方式或账号信息。</small>
    <label className="mat-field">学习与教学偏好<textarea aria-label="学习与教学偏好" rows={5} name="memo"
      onChange={event=>{event.target.dataset.edited=String(event.target.value!==event.target.defaultValue);}}
      key={current.revision} defaultValue={current.body} maxLength={500} required placeholder="例如，先举例，再解释概念。" /></label>
    {error && <p role="alert" className="mat-error">{error}<button className="mat-link" type="button" onClick={data.reload}>重新读取</button></p>}
    <div className="mat-actions">
      <button className="mat-primary" disabled={saving}>保存记忆</button>
      {current.id && <button type="button" className="mat-link" disabled={saving} onClick={()=>change(current,true)}>删除记忆</button>}
    </div>
  </form>;
}

// Suggestions only populate the editable form. Never infer a whole class from a partial number.
function targets(prompt:string,groups:Group[]) {
  const clean=(s:string)=>s.replace(/\s/g,'');
  const names=groups.filter(g=>g.canPublish && clean(prompt).includes(clean(g.name)));
  if (!names.length || names.some(g=>groups.filter(h=>clean(h.name)===clean(g.name)).length!==1)) return;
  const when=prompt.match(/(\d{4}-\d{2}-\d{2})[ T]+([01]\d|2[0-3])[:：]([0-5]\d)/);
  if (!when) return;
  const dueAt=when[1]+'T'+when[2]+':'+when[3]+':00+08:00';
  if (!(Date.parse(dueAt)>Date.now())) return;
  return names.map(g=>({groupId:g.id,dueAt}));
}

export function Reply({item,auth,go,context,animate=false,refresh,desk,user}:Board & {item:Run;animate?:boolean;refresh:()=>void}) {
  const answer=(item.answer || '').replace(/^本地模板 · [^\n]+\n/,'');
  const [n,show]=useState(animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:answer.length);
  const [ticks,mark]=useState(item.checked);
  const [revision,update]=useState(item.revision);
  const [error,fail]=useState('');
  const {saving,write}=useMutation(auth);
  useEffect(()=>{
    if (n>=answer.length) return;
    const timer=window.setTimeout(()=>show(n+Math.max(3,Math.ceil(answer.length/80))),26);
    return ()=>window.clearTimeout(timer);
  },[n,answer]);
  function toggle(i:number) {
    const checked=ticks.includes(i)?ticks.filter(v=>v!==i):[...ticks,i];
    fail('');
    write<{revision:number}>(endpoint('check'),{id:item.id,revision,checked},r=>{
      mark(checked);update(r.revision);
    },e=>fail(errorText(e)));
  }
  const {source,groupId}=item;
  const link:Route|undefined=source.materialId?{page:'material',groupId,materialId:source.materialId}:
    source.lessonId?{page:'lesson',groupId,lessonId:source.lessonId}:
    source.recipientId?{page:'reviews',groupId,recipientId:source.recipientId}:
    source.questionId?{page:'research',researchTab:'question',groupId,researchId:source.questionId}:undefined;
  const paired=desk && (source.materialId || (source.recipientId && user.active?.role==='student'));
  const outline=desk && item.kind==='outline' && !paired && user.active?.role==='teacher';
  // The template returns plain text. Attach a suggested timing only to an explicit
  // ten-minute request. Never reinterpret or reorder a model's own outline.
  const timed=outline && item.mode==='template' && /(?:^|[^0-9])(?:10|十)\s*分钟/.test(item.prompt);
  const [heading,...steps]=answer.split('\n');
  const focus=item.prompt.match(/「([^」]+)」/)?.[1] || item.title;
  const minutes=timed ? [
    ['0–2 分钟','回看问题',focus],
    ['2–5 分钟','梳理概念',steps[0] || heading],
    ['5–8 分钟','举例验证',steps[1] || '围绕这个问题，换一个例子验证判断。'],
    ['8–10 分钟','随堂快问',steps.slice(2).join('\n') || '如果改变一个条件，你的结论还成立吗？'],
  ] : undefined;
  const copyText=minutes?[heading,...minutes.map(row=>row.join('　'))].join('\n'):answer;
  return <section className="mat-panel ag-stack ag-answer" data-outline={!!outline}>
    <div className="ag-line"><strong>{desk && <BunnyIcon size={30}/>}{item.kind==='hint'?'小铃思路':item.kind==='review'?'批改建议':'小铃'}</strong>
      <small>{stamp(item.createdAt)} · {item.mode==='model'?'模型辅助':'本地模板'}</small></div>
    <p className="ag-quote">{item.prompt}</p>
    {outline && <small className="db-note">{timed?'10 分钟复讲提纲':'教学提纲'}　·　{item.mode==='model'?'模型辅助':'本地模板'}　·　草稿</small>}
    {link?<button className="mat-link" onClick={()=>go(link)}><BookOpen size={16}/>{item.title} · {item.label}</button>
      :<small>{item.title} · {item.label}</small>}
    {item.state==='completed'?<>
      <div className={item.original && !paired?'ag-pair':''}>
        {item.original && !paired && <article><strong>原题与作答</strong><p className="mat-text">{item.original}</p></article>}
        <article>{outline && <h2>{timed?focus:item.title}</h2>}
          {minutes && n>=answer.length ? <div className="db-timeline">
            {minutes.map(([time,title,line])=><div key={time}><b>{time}</b>
              <div><strong>{title}</strong><p>{line.replace(/^\d+．/,'')}</p></div>
            </div>)}
          </div>:<p className="mat-text">{answer.slice(0,n)}</p>}
          <div className="mat-actions">
            {n<answer.length && <button className="mat-link" onClick={()=>show(answer.length)}>跳过逐字显示</button>}
            <button className="mat-link" onClick={async()=>{
              try { await navigator.clipboard.writeText(copyText);auth.notify('已复制'); }
              catch { auth.notify(desk?'请选中回答文字后复制':'请长按回答文字复制'); }
            }}><Copy size={15}/>复制回答</button>
          </div>
        </article>
      </div>
      {!!item.checklist?.length && <div className="ag-list">
        {item.checklist.map((line,i)=><label key={i}><input type="checkbox" disabled={saving} checked={ticks.includes(i)}
          onChange={()=>toggle(i)}/><span>{line}</span></label>)}
      </div>}
      {outline && <button className="db-primary" onClick={()=>go({page:'compose',groupId,lessonId:source.lessonId,
        archivePrompt:copyText.slice(0,500)})}>带入出题 <ArrowRight size={16}/></button>}
      {item.paperId && <button className="mat-primary" onClick={()=>go({page:'compose',paperId:item.paperId,groupId,
        agentTab:'draft',agentTargets:targets(item.prompt,context.groups)})}>审阅并改题 <ArrowRight size={16}/></button>}
      {item.mode==='model' && <small>{item.durationMs} 毫秒 · {item.usage} tokens</small>}
    </>:<p role="status">{item.state==='running'?'正在生成…':item.state==='cancelled'?'任务已取消':'生成失败，未执行发放。可重试或使用手动操作。'}</p>}
    {error && <p role="alert" className="mat-error">{error}<button type="button" className="mat-link" onClick={refresh}>重新读取</button></p>}
  </section>;
}

function HistoryList(props:Board) {
  const [offset,change]=useState(0);
  const result=useAcademic<{items:Run[];more:boolean}>(props.auth,endpoint('history'),{groupId:props.group.id,offset,limit:6});
  const {reload,data}=result;
  useEffect(()=>{
    const update=()=>{if(!document.hidden)reload();};
    document.addEventListener('visibilitychange',update);
    return ()=>document.removeEventListener('visibilitychange',update);
  },[reload]);
  if (!data) return <Pending {...result}/>;
  return <div className="ag-stack">
    <div className="ag-line"><strong>本班的对话</strong><button className="mat-link" onClick={reload}><RefreshCw size={15}/>刷新</button></div>
    {!data.items.length && <div className="edu-quiet">暂无可查看的对话</div>}
    {data.items.map(item=><details className="ag-history" key={item.id}>
      <summary>{item.prompt} <small>{stamp(item.createdAt)}</small></summary>
      <Reply {...props} item={item} refresh={reload} />
    </details>)}
    {(offset>0 || data.more) && <div className="mat-actions">
      <button className="mat-action" disabled={!offset} onClick={()=>change(offset-6)}>上一页</button>
      <button className="mat-action" disabled={!data.more} onClick={()=>change(offset+6)}>下一页</button>
    </div>}
  </div>;
}

export function useAsk(props:Board) {
  const {auth,context,route,group,drafts}=props;
  const [kind,choose]=useState(route.kind || 'ask');
  const preset=route.materialId || route.lessonId || route.recipientId || route.researchId;
  const [source,setSource]=useState<Ref|undefined>(preset?{materialId:route.materialId,revision:route.agentRevision,
    lessonId:route.lessonId,recipientId:route.recipientId,questionId:route.researchId}:undefined);
  const [offset,next]=useState(0);
  const [q,search]=useState('');
  // Drafts live in the current Account only. A new search may suggest a
  // prompt, but must never overwrite the user's unfinished question.
  const keyFor=(task:string,ref?:Ref)=>JSON.stringify([group.id,task,ref?.materialId,ref?.revision,
    ref?.lessonId,ref?.recipientId,ref?.questionId]);
  const draftKey=keyFor(kind,source);
  const [prompt,showPrompt]=useState(()=>drafts?.get(draftKey) ?? (route.q?.slice(0,1500) || (preset?labels[kind]:'')));
  const [preserved,clearNotice]=useState(!!route.q && prompt!==route.q);
  function edit(value:string) {
    clearNotice(false);
    showPrompt(value);
    if (value) drafts?.set(draftKey,value);
    else drafts?.delete(draftKey);
  }
  function changeSource(ref?:Ref) {
    const target=keyFor(kind,ref);
    if (target===draftKey) return;
    const saved=drafts?.get(target);
    if (saved) showPrompt(saved);
    else if (!sourceId && ref && drafts?.has(draftKey)) {
      // Choosing a source after typing should keep the current text.
      drafts.delete(draftKey);
      drafts.set(target,prompt);
    } else showPrompt('');
    lookup.current?.abort();
    set(undefined);
    fail('');
    setSource(ref);
    clearNotice(false);
  }
  const [reply,set]=useState<Run>();
  const [past,fromHistory]=useState(false);
  function open(task:string,ref?:Ref,example='',item?:Run) {
    lookup.current?.abort();
    choose(task);setSource(ref);next(0);search('');set(item);fail('');fromHistory(!!item);
    const draft=drafts?.get(keyFor(task,ref));
    showPrompt(draft ?? example);
    clearNotice(!!example && !!draft && draft!==example);
  }
  const [error,fail]=useState('');
  // The quota belongs to the member across classes. Re-read it after a request
  // (including cancellation), on opening Ask and when the document becomes visible.
  const allowance=useAcademic<Pick<Context,'remaining'>>(auth,endpoint('context'),{});
  const remaining=allowance.data?.remaining??context.remaining;
  const lookup=useRef<AbortController|undefined>(undefined);
  const result=useAcademic<{items:Source[];total:number}>(auth,endpoint('sources'),{kind,groupId:group.id,q,offset,limit:12});
  const must=['explain','hint','review'].includes(kind);
  const idOf=(x:Ref)=>x.materialId??x.questionId??x.recipientId??x.lessonId??'';
  const sourceId=source?idOf(source):'';
  const items=result.data?.items??[];
  const tools=context.tools.filter(t=>t.level==='draft' && (t.name!=='quiz'||group.canPublish));
  useEffect(()=>()=>{lookup.current?.abort();},[]);
  function refresh() {
    allowance.reload();
    result.reload();
    if (reply) {
      const id=reply.id;
      set(undefined);
      lookup.current?.abort();
      const read=new AbortController();
      lookup.current=read;
      auth.academic<Run>(endpoint('result'),{id},read.signal).then(data=>{
        if(!read.signal.aborted) set(data);
      },()=>{if (!read.signal.aborted) fail('来源已变更或不可访问。');});
    }
  }
  useEffect(()=>{
    const resume=()=>{if(!document.hidden)refresh();};
    document.addEventListener('visibilitychange',resume);
    return ()=>document.removeEventListener('visibilitychange',resume);
  });
  const {busy,start:run,cancel}=useAgentRequest(auth,fail,allowance.reload);
  function start() {
    if (busy || !prompt.trim() || !ready) return;
    lookup.current?.abort();
    set(undefined);
    fromHistory(false);
    return run({groupId:group.id,kind,prompt:prompt.trim(),...source},item=>{
      if (item.state==='completed' && drafts?.get(draftKey)===prompt) drafts.delete(draftKey);
      if (props.desk && item.state==='completed') showPrompt('');
      set(item);
    });
  }
  const ready=tools.some(t=>t.name===kind) && (!must || sourceId) && context.mode!=='off' && remaining>0;
  const selectors=<>
        <label className="mat-field">任务类型<select aria-label="任务类型" value={kind} onChange={e=>{
          open(e.target.value);
        }}>{tools.map(t=><option key={t.name} value={t.name}>{t.title}</option>)}</select></label>
        <label className="mat-field">参考来源<select aria-label="参考来源" value={sourceId} onChange={e=>{
          const x=items.find(i=>idOf(i)===e.target.value);
          changeSource(x?{materialId:x.materialId,revision:x.revision,questionId:x.questionId,lessonId:x.lessonId,recipientId:x.recipientId}:undefined);
        }}>
          <option value="">{must?'请选择来源':group.course+' · 课程主题'}</option>
          {sourceId && !items.some(i=>idOf(i)===sourceId) && <option value={sourceId}>从原页面带入 · 提交时复核</option>}
          {items.map(x=><option key={idOf(x)} value={idOf(x)}>{x.title} · {x.label}</option>)}
        </select></label>
        {result.error && <div className="mat-error" role="alert">{result.error}<button className="mat-link" type="button" onClick={result.reload}>重试</button></div>}
        {(q || offset>0 || (result.data?.total||0)>12) && <div className="ag-search">
          <input type="search" placeholder="查找来源" aria-label="查找来源" onKeyDown={e=>{
              if(e.key==='Enter' && !e.nativeEvent.isComposing)e.preventDefault();
            }} value={q} maxLength={60}
            onChange={e=>{search(e.target.value);next(0);}} />
          <button type="button" className="mat-link" disabled={!offset} onClick={()=>next(offset-12)}>上一页</button>
          <button type="button" className="mat-link" disabled={offset+12>=(result.data?.total||0)} onClick={()=>next(offset+12)}>下一页</button>
        </div>}
        {preserved && <small role="status">已保留本班未发送的提问</small>}
  </>;
  return {kind,source,prompt,edit,open,reply,past,refresh,remaining,error,busy,cancel,ready,start,selectors};
}

function Ask({a,...props}:Board & {a:ReturnType<typeof useAsk>}) {
  const {group,context}=props;
  const {kind,prompt,edit,reply,refresh,remaining,error,busy,cancel,ready,start,selectors}=a;
  return <div className="ag-work">
    <form className="mat-panel ag-stack" onSubmit={e=>{e.preventDefault();void start();}}>
      <fieldset disabled={busy} className="ag-stack">
        {selectors}
        <label className="mat-field">给小铃的要求<textarea aria-label="给小铃的要求" value={prompt} required maxLength={1500}
          rows={4} placeholder={labels[kind]} onChange={e=>edit(e.target.value)}/></label>
        <button className="mat-link ag-starter" type="button" onClick={()=>edit('关于「'+group.course+'」，'+labels[kind])}>
          {labels[kind]}<ArrowRight size={15}/></button>
      </fieldset>
      {error && <div role="alert" className="mat-error">{error}</div>}
      {busy?<div className="ag-line"><span role="status">正在生成…</span><button type="button" className="mat-action" onClick={cancel}>取消生成</button></div>:
        <button type="submit" className="mat-primary" disabled={!ready || !prompt.trim()}><Send size={16}/>生成草稿</button>}
      <small>{context.mode==='off'?'本空间未启用生成，可继续手动操作。':
        (context.mode==='template'?'本地模板 · 不联网调用模型':'模型辅助 · 核对后使用')+' · 24 小时内还可生成 '+remaining+' 次'}</small>
    </form>
    {reply?<Reply key={reply.id} {...props} item={reply} animate refresh={refresh}/>:<div className="ag-intro">
      <i className="pet"/><strong>{group.course}</strong><span>{group.name}</span>
      <button className="mat-link" onClick={()=>props.go({page:'detail',groupId:group.id,tool:true})}>打开课程 <ArrowRight size={15}/></button>
    </div>}
  </div>;
}

export function Agent(props:Props) {
  const {auth,route}=props;
  const result=useAcademic<Context>(auth,endpoint('context'),{});

  const data=result.data;
  if (!data) return <Pending {...result}/>;
  return <DesktopAgent key={JSON.stringify(route)} {...props} context={data}/>;
}

// Both layouts keep the same keyed tool subtree mounted during a viewport change.
export function mobileWorkbench(props:Props,data:Context,select:(id:string)=>void,tab:string,change:(key:string)=>void,
    group?:Group,a?:ReturnType<typeof useAsk>) {
  const {auth,go,user,route}=props;
  const teacher=user.active?.role==='teacher';

  const entries=[['ask','问小铃'],['history','对话历史'],['memory','个人记忆'],
    ...(teacher && group?.canPublish?[['approval','审批执行'],['weekly','私有周报']]:[]),
    ...(teacher?[['finish','课堂结束']]:[])];
  const same=group?.id===route.groupId || !route.groupId;
  const active=group?{...props,route:same?route:{page:'agent' as const},context:data,group}:undefined;
  return <div className="edu-body mat-body ag-root bell-work">
    <div className="ag-head"><i className="pet" aria-hidden="true"/>
      <label className="mat-field">当前教学班<select aria-label="当前教学班" value={group?.id??''}
        onChange={e=>{select(e.target.value);change('ask');}}>
        {!group && <option value="">请选择可访问的教学班</option>}
        {data.groups.map(g=><option key={g.id} value={g.id}>{g.course} · {g.name}</option>)}
      </select></label>
      {props.mobile && <button className="mat-link bell-catalog" type="button"
        onClick={()=>go({page:'assistant',tool:true})}><BookOpen size={16}/>查询我的课程</button>}
      <button type="button" className="mat-link" onClick={()=>go({page:'materials',library:'tool'})}>检索资料 <ArrowRight size={15}/></button>
    </div>
    <div role="group" className="ag-tabs" aria-label="小铃功能">
      {entries.map(([k,v])=><button key={k} aria-pressed={tab===k} onClick={()=>change(k)}>
        {k==='history' && <History size={15}/>}{k==='approval' && <Check size={15}/>}{v}</button>)}
    </div>
    {tab==='memory'?<Memory auth={auth}/>:!active?<p className="edu-quiet">暂无可使用的课程，请重新选择教学班。</p>:
      <div key={tab}>
        {tab==='approval' && teacher?<AgentApproval auth={auth} go={go} groupId={active.group.id}
          desktopSender={!props.mobile && !trialVersion?user:undefined}
          versionId={same?route.agentVersion:undefined} initialTargets={same?route.agentTargets:undefined}/>:
        tab==='finish' && teacher?<AgentFinish auth={auth} groupId={active.group.id} go={go}/>:
        tab==='weekly' && teacher?<AgentWeekly auth={auth} groupId={active.group.id}/>:
        tab==='history'?<HistoryList {...active}/>:a && <Ask {...active} a={a}/>}
      </div>}
  </div>;
}
