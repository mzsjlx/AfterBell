import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowLeft, Check, ChevronRight, Maximize2, Minimize2, PenLine, RefreshCw, ThumbsUp, X } from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import { ResearchHeader, type DesktopResearchProps as Props } from './DesktopResearchShell';
import { answers, endpoint, questions, type Question, type Receipt } from './research-data';
import { questionText, useQuestionActions } from './ResearchQuestions';
import { errorText, useMutation, type Route } from './study';
import { stamp } from './MaterialTools';
import { Pager, SearchField } from './StudyTools';
import './desktop-research-forum.css';

// In-app navigation checks data-paper-leave. Browser refresh needs its own guard.
function usePendingPost(dirty:boolean) {
  useEffect(()=>{
    if(!dirty)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true;};
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[dirty]);
}

function Forum(p:Props) {
  const {route,group,data,go,teacher,back,reload}=p;
  const {lessonId,topic,kind}=route;
  const common={page:'research',groupId:group.id,lessonId} as const;
  const update=(patch:Partial<Route>)=>go({...route,...common,offset:0,...patch},true);
  const order=route.researchOrder ?? 'latest';
  const projects=()=>go({page:'research',groupId:group.id,researchTab:'projects'},true);
  return <>
    <ResearchHeader {...p} title={lessonId?'本讲答疑':'课后同问'} parent={lessonId?'课堂':'实验与研学'}
      onBack={lessonId?back:projects} select={!lessonId}
      actions={!teacher && <button className="prc-primary" onClick={()=>go({...common,researchTab:'ask',topic,kind})}>
        <PenLine size={17}/>发起同问</button>}/>
    <div className="prf-list">
      <div className="prf-filters">
        <select aria-label="筛选知识点" value={topic || ''} onChange={e=>update({topic:e.target.value || undefined})}>
          <option value="">全部知识点</option>
          {data.topics.map(t=><option key={t}>{t}</option>)}
        </select>
        <select aria-label="筛选类型" value={kind || ''} onChange={e=>update({kind:e.target.value || undefined})}>
          <option value="">全部题型</option>
          {Object.entries(questions).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </select>
        <SearchField route={{...route,...common}} go={go} label="搜索提问或解答" placeholder="搜索问题"/>
      </div>
      <div className="prf-order">
        {([['hot','最热'],['latest','最新'],['waiting','待解答']] as const).map(([key,label])=>
          <button key={key} aria-pressed={order===key} onClick={()=>update({researchOrder:key})}>{label}</button>)}
        <select aria-label="排序与状态" value={order} onChange={e=>update({researchOrder:e.target.value})}>
          <option value="latest">最新发布</option><option value="hot">最多同问</option>
          {!teacher && <option value="mine">我的提问</option>}
          {Object.entries(answers).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </select>
        <button onClick={reload} aria-label="刷新研学" title="刷新研学"><RefreshCw size={17}/></button>
      </div>
      <div className="prf-items" key={[group.id,order,topic,kind,route.q,route.offset].join('/')}>
        {data.questions.map(item=><button className="prf-row" key={item.id} data-question={item.id}
          onClick={()=>go({...common,researchTab:'question',researchId:item.id})}>
          <span title={item.author+' · '+stamp(item.createdAt)+'\n'+item.body}><strong>{item.body.split('\n')[0]}</strong>
            <small>{item.topic}　·　{questions[item.kind]}</small></span>
          <span className="prf-tag" data-state={item.status}>{answers[item.status]}</span>
          <span className="prf-count" data-voted={item.voted}><ThumbsUp size={16}/>{item.votes}</span>
        </button>)}
        {!data.questions.length && <div className="prf-empty">暂无匹配的提问
          <button className="prc-link" onClick={()=>go({...common,researchTab:'questions'},true)}>清除筛选</button></div>}
      </div>
      <footer>共 {data.total} 条同问<Pager route={{...route,...common}} go={go} total={data.total}/>
        <button aria-label={lessonId?'返回课堂':'实验工坊'} className="prc-link" onClick={lessonId?back:projects}>
          {lessonId?'返回课堂':'返回实验与研学'}</button>
      </footer>
    </div>
  </>;
}

function Ask(p:Props) {
  const {auth,route,group,go,back,data}=p;
  const {saving,write}=useMutation(auth);
  const [topic,setTopic]=useState(route.topic || '');
  const [kind,setKind]=useState(route.kind || 'concept');
  const [title,setTitle]=useState('');
  const [body,setBody]=useState('');
  const [anonymous,setAnonymous]=useState(false);
  const [expanded,expand]=useState(false);
  const [error,fail]=useState('');
  const [dirty,touch]=useState(false);
  usePendingPost(dirty);
  const combined=[title.trim(),body.trim()].filter(Boolean).join('\n');
  const valid=combined.length>0 && combined.length<=3000 && !!topic.trim();
  return <>
    <ResearchHeader {...p} title="发起同问" parent={p.fromMessage?'消息':route.lessonId?'本讲答疑':'课后同问'}
      onBack={back} select={(!route.groupId || route.chooseResearchGroup) && !route.lessonId}/>
    <form className="prf-ask" data-expanded={expanded}
      data-paper-leave={dirty?'提问尚未发布，确认放弃？':undefined}
      onChange={()=>touch(true)} onSubmit={event=>{
        event.preventDefault();
        if(!valid || saving || !window.confirm('向「'+group.name+'」'+(anonymous?'匿名':'实名')+'发布这条提问？'))return;
        fail('');
        const groupId=group.id, lessonId=route.lessonId;
        write<Receipt>(endpoint('post'),{groupId,lessonId,kind,body:combined,topic,anonymous},result=>{
          flushSync(()=>touch(false));
          auth.notify('提问已发布');
          go({page:'research',researchTab:'question',groupId,lessonId,researchId:result.id},true);
        },err=>fail(errorText(err)));
      }}>
      <fieldset disabled={saving}>
        <div className="prf-options">
          <label>知识点<input required aria-label="知识点" value={topic} list="prf-topics" maxLength={80} placeholder="输入或选择"
            onChange={e=>setTopic(e.target.value)}/></label>
          <datalist id="prf-topics">{data.topics.map(t=><option key={t} value={t}/>)}</datalist>
          <div>提问类型
            <div className="prf-kinds">
              {Object.entries(questions).map(([key,label])=>kind===key?
                <label className="prf-active" key={key}><Check size={18}/>
                  <select aria-label="问题类型" value={kind} onChange={e=>setKind(e.target.value)}>
                    {Object.entries(questions).map(([k,v])=><option key={k} value={k}>{v}</option>)}
                  </select></label>:
                <button type="button" key={key} onClick={()=>{setKind(key);touch(true);}}>{label}</button>)}
            </div>
          </div>
        </div>
        <div className="prf-paper">
          <input aria-label="问题标题" maxLength={80} placeholder="用一句话概括问题" value={title} onChange={e=>setTitle(e.target.value)}/>
          <textarea aria-label="问题内容" maxLength={3000} placeholder="写下你的疑问…" value={body} onChange={e=>setBody(e.target.value)}/>
          <div>{combined.length>=2600 && <small>{combined.length} / 3000</small>}
            <button type="button" aria-label={expanded?'收起编辑区':'展开编辑区'} onClick={()=>expand(!expanded)}>
              {expanded?<Minimize2/>:<Maximize2/>}</button></div>
        </div>
        {error && <p role="alert" className="mat-error">{error}</p>}
        {combined.length>3000 && <p role="alert" className="mat-error">标题与正文合计最多 3000 字。</p>}
        <div className="prf-controls"><label><input type="checkbox" aria-label="匿名提问" checked={anonymous}
          onChange={e=>setAnonymous(e.target.checked)}/>匿名发布</label>
          <button className="prc-plain" type="button" onClick={back}>取消</button>
          <button className="prc-primary" aria-label="发布问题" disabled={!valid}>发布同问</button></div>
      </fieldset>
    </form>
  </>;
}

// Standalone equations can scroll within the reading column, without moving the sidebar.
function Answer({text}:{text:string}) {
  return <div className="prf-answer">{text.split(/\r?\n/).map((line,i)=>
    /^(?:\$\$.*\$\$|[^。！？；，\u4e00-\u9fff]+[=≈≤≥].+)$/u.test(line.trim())?
      <div className="prf-equation" key={i} tabIndex={0}>{line}</div>:<p key={i}>{line || <br/>}</p>)}</div>;
}

function Preview({p,item,body,close,publish}:{p:Props;item:Question;body:string;close:()=>void;publish:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} className="prf-preview" aria-label="发布到同问广场" onCancel={e=>{e.preventDefault();close();}}>
    <div className="prf-line"><h2>发布到同问广场</h2><button onClick={close} aria-label="关闭"><X/></button></div>
    <small>{p.group.course} · {p.group.name}</small>
    <div className="prf-scroll">
      <strong>原问题</strong><Answer text={item.body}/>
      <strong>教师解答</strong><Answer text={body}/>
    </div>
    <div className="prf-controls"><button className="prc-plain" onClick={close}>返回修改</button>
      <button className="prc-primary" onClick={publish}>确认发布</button></div>
  </dialog>;
}

function Detail(p:Props & {item:Question}) {
  const {item,teacher,group,back,go,reload}=p;
  const {title,description}=questionText(item);
  const [body,setBody]=useState(item.answer);
  const [editing,edit]=useState(!item.answer);
  const [preview,show]=useState(false);
  const dirty=editing && body!==item.answer;
  usePendingPost(dirty);
  const {submit,saving,error}=useQuestionActions(p);
  const refresh=()=>{if(!dirty || window.confirm('刷新会放弃未发布的解答，确认继续？'))reload();};
  return <>
    <ResearchHeader {...p} title="问题详情" parent={p.fromMessage?'消息':p.route.lessonId?'本讲答疑':'课后同问'} onBack={back}
      actions={<button aria-label="刷新答疑" title="刷新答疑" disabled={saving} onClick={refresh}><RefreshCw size={17}/></button>}/>
    <div className="prf-detail" data-paper-leave={dirty?'解答尚未发布，确认放弃？':undefined}>
      <article>
        <span className="prf-tag" data-state="topic">{item.topic}</span>
        <h2>{title}</h2>
        <small>{item.author}　·　{questions[item.kind]}　·　{stamp(item.createdAt)}</small>
        {description && <p>{description}</p>}
        {teacher?<small className="prf-count">{item.votes} 人同问</small>:
          <button className="prf-count" disabled={saving} aria-pressed={item.voted}
            onClick={()=>submit(item,'vote',{active:!item.voted})}>
            <ThumbsUp size={16}/>{item.voted?'已同问':'同问'} {item.votes}</button>}
        {item.answer?<div className="prf-response">
          <strong>{item.teacher}</strong><span className="prf-tag" data-state={item.status}>{answers[item.status]}</span>
          <Answer text={item.answer}/>
        </div>:<div className="prf-response"><small>{answers[item.status]}</small></div>}
      </article>
      <section className="prf-side">
        {!teacher && <button className="prf-hint" aria-label="看小铃思路" disabled={saving}
          onClick={()=>go({page:'agent',kind:'hint',groupId:group.id,researchId:item.id})}>
          <strong><BunnyIcon/>小铃的思路</strong><span>请小铃带我分析这道题<ChevronRight size={17}/></span>
        </button>}
        {item.mine && item.answer && <div>
          <h3>这次听懂了吗？</h3>
          <div className="prf-controls">
            {(['confused','solved'] as const).map(status=><button key={status} aria-pressed={item.status===status}
              aria-label={answers[status]} disabled={saving || item.status===status}
              className={status==='solved'?'prc-primary':'prc-plain'}
              onClick={()=>submit(item,'feedback',{revision:item.revision,status})}>
              {status==='solved'?<><Check size={18}/>我懂了</>:'还有疑问'}
            </button>)}
          </div>
        </div>}
        {group.canPublish && (editing?<div className="prf-compose">
          <label>教师解答<textarea aria-label="教师解答" value={body} maxLength={4000} rows={9}
            disabled={saving} placeholder="写下解答…" onChange={e=>setBody(e.target.value)}/></label>
          <small>{body.length} / 4000</small>
          <div className="prf-controls">
            {item.answer && <button className="prc-plain" disabled={saving}
              onClick={()=>{setBody(item.answer);edit(false);}}>取消修改</button>}
            <button className="prc-primary" disabled={saving || !dirty || !body.trim()} onClick={()=>show(true)}>预览答复</button>
          </div>
          {preview && <Preview p={p} item={item} body={body} close={()=>show(false)}
            publish={()=>{show(false);submit(item,'answer',{body,revision:item.revision});}}/>}
        </div>:<button className="prc-primary" onClick={()=>edit(true)}>修改解答</button>)}
        {error && <p role="alert" className="mat-error">{error}</p>}
        <footer><button className="prc-link" onClick={back}><ArrowLeft size={18}/>{p.fromMessage?'返回消息':'返回问题列表'}</button></footer>
      </section>
    </div>
  </>;
}

export function DesktopResearchForum(p:Props) {
  if(p.route.researchTab==='ask' && !p.teacher)return <Ask {...p}/>;
  if(p.route.researchTab==='questions')return <Forum {...p}/>;
  const item=p.data.questions[0];
  if(p.route.researchTab==='question' && p.route.researchId && item?.id===p.route.researchId)
    return <Detail {...p} key={item.id} item={item}/>;
  return <div className="prf-empty">当前操作不可用<button onClick={p.back}>返回</button></div>;
}
