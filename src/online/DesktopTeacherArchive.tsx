import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, BookOpen, ChevronLeft, ChevronRight, RefreshCw,
  Search, SwatchBook } from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import { activityTime, classKinds, type Round } from './activity';
import { RequestFailure, type Controls } from './auth';
import { pacePercent } from './classroom-summary';
import { useLessons, type Lesson, type LessonList, type LessonSummary } from './lesson';
import { useAcademic, type Catalog, type Route, type Navigate } from './study';
import { useLibraryRead } from './MaterialTools';
import type { MaterialList } from './material-api';
import { Pending } from './StudyTools';
import './desktop-teacher-archive.css';

type Props = { auth:Controls; go:Navigate; back:()=>void; route:Route; onAppearance:()=>void };
type Group = LessonSummary['groups'][number];
type Entry = Props & {lesson:Lesson; group:Group};
const groupFor = (row:LessonSummary,id?:string)=>row.groups.find(g=>g.id===id) ?? row.groups[0];
const lecture = (group:Group)=>group.lectureNo?'第 '+group.lectureNo+' 讲':'';
const date = (iso:string)=>new Date(Date.parse(iso)+8*3600000).toISOString().slice(0,10);
const kinds = ['讲授课','习题课',...classKinds.filter(k=>!['讲授课','习题课'].includes(k))];
const points = (value:number)=>(value>0?'+':'')+value+' 分';

function Tools({reload,onAppearance}:{reload:()=>void;onAppearance:()=>void}) {
  return <>
    <button aria-label="刷新" title="刷新" onClick={reload}><RefreshCw/></button>
    <button aria-label="切换外观" title="切换外观" onClick={onAppearance}><SwatchBook/></button>
  </>;
}

function Journal({route,auth,go,back,onAppearance}:Props) {
  const {offset=0,limit=4,groupId,termId,kind,month,q,archiveAscending:ascending}=route;
  const [start,setStart]=useState(0);
  const groups=useAcademic<Catalog>(auth,'catalog',{termId,offset:start,limit:100});
  const list=useAcademic<LessonList>(auth,'/lessons/list',{history:true,teaching:true,offset,limit,month,q,kind,groupId,ascending});
  const {data}=list;
  const catalog=groups.data;
  const selected=catalog?.items.find(g=>g.id===groupId);
  const shown=groupId && data?.items[0]?.groups.find(g=>g.id===groupId);
  const filter=(patch:Partial<Route>)=>go({...route,offset:0,...patch},true);
  const page=Math.floor(offset/limit);
  const pages=Math.ceil((data?.total || 0)/limit);
  const first=Math.max(0,Math.min(page-2,pages-5));
  const turn=(n:number)=>filter({offset:Math.max(0,n)*limit});
  const clear=()=>{setStart(0);go({page:'history'},true);};
  const navigate=(row:LessonSummary)=>go({page:'history',groupId:groupFor(row,groupId).id,lessonId:row.id});
  return <div className="edu-body ptj ptj-list">
    <header className="ptj-head">
      <button aria-label="返回" onClick={back}><ArrowLeft/></button>
      <h1>课堂复盘</h1><span className="ptj-space"/>
      <form role="search" onSubmit={event=>{
        event.preventDefault();
        const value=String(new FormData(event.currentTarget).get('query') || '').trim();
        filter({q:value || undefined});
      }}>
        <button aria-label="搜索" type="submit"><Search/></button>
        <input name="query" key={q || ''} type="search" aria-label="搜索课次或主题" placeholder="搜索课次或主题"
          maxLength={80} defaultValue={q} onChange={e=>{if(!e.target.value && q)filter({q:undefined});}}/>
      </form>
      {catalog && <select aria-label="查找学期的班级" value={termId || catalog.termId || ''}
        onChange={e=>{setStart(0);filter({termId:e.target.value || undefined,groupId:undefined});}}>
        {!catalog.termId && <option value="">选择学期</option>}
        {catalog.terms.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
      </select>}
      <select aria-label="筛选教学班" title={selected?.groupName} value={groupId || ''} disabled={!catalog}
        onChange={e=>filter({groupId:e.target.value || undefined})}>
        <option value="">全部教学班</option>
        {groupId && !selected && <option value={groupId}>{shown && shown.groupName || '当前教学班'}</option>}
        {catalog?.items.filter(g=>g.status==='approved').map(g=>
          <option key={g.id} value={g.id}>{g.name} · {g.groupName}</option>)}
      </select>
      {catalog && catalog.total>100 && <>
        <button disabled={!start} onClick={()=>setStart(start-100)}>上一组</button>
        <button disabled={start+100>=catalog.total} onClick={()=>setStart(start+100)}>下一组</button>
      </>}
      <Tools reload={list.reload} onAppearance={onAppearance}/>
    </header>
    {groups.error && <Pending {...groups}/>}
    <section className="ptj-cover">
      <p>{(shown && shown.name) || selected?.name || '全部课程'}{month && '　/　'+month}</p>
      <h2>教学手记</h2>
      <p>{data ? <>{data.total} 堂课　·　{data.unresolvedCount?
        data.unresolvedCount+' 个疑问待跟进':(data.handCount ?? 0)+' 次互动'}</>:'正在读取…'}</p>
    </section>
    <div className="ptj-filters">
      <div role="group" className="ptj-tabs" aria-label="课堂类型">
        {['全部',...kinds.slice(0,4)].map((name,i)=><button key={name} aria-pressed={i?kind===name:!kind}
          onClick={()=>filter({kind:i?name:undefined})}>{name}</button>)}
      </div>
      <span className="ptj-space"/>
      <select aria-label="筛选课型" value={kind || ''} onChange={e=>filter({kind:e.target.value || undefined})}>
        <option value="">全部课型</option>
        {kinds.map(name=><option key={name}>{name}</option>)}
      </select>
      <input type="month" aria-label="筛选月份" min="2000-01" max="2199-12" value={month || ''}
        onChange={e=>filter({month:e.target.value || undefined})}/>
      {(groupId || month || q || kind || termId) && <button onClick={clear}>清除筛选</button>}
      <button onClick={()=>filter({archiveAscending:!ascending})} aria-label="按时间" aria-pressed={!!ascending}>
        按时间{ascending?<ArrowUp/>:<ArrowDown/>}
      </button>
    </div>
    {!data?<Pending {...list}/>:!data.items.length?<div className="ptj-quiet">暂无课堂记录
      {offset>0 && <button onClick={()=>turn(0)}>回到第一页</button>}</div>:
      <div className="ptj-rows">{data.items.map(row=>{
        const group=groupFor(row,groupId);
        const groupNames=row.groups.map(g=>g.groupName).join('、');
        const caption=group.lectureTitle || group.name;
        const day=date(row.startedAt);
        const time=activityTime.format(new Date(row.startedAt));
        return <button key={row.id} data-lesson={row.id}
          aria-label={['查看课堂记录',day,time,groupNames,lecture(group),caption].join(' ')}
          onClick={()=>navigate(row)}>
          <time dateTime={row.startedAt} title={day}><b>{day.slice(5).replace('-','.')}</b><small>{time}</small></time>
          <div><span>{lecture(group) && <b>{lecture(group)}</b>}<strong title={caption}>{caption}</strong></span>
            <small title={groupNames}>{[row.kind,groupNames].filter(Boolean).join('　·　')}</small></div>
          <span>{row.present}/{row.total} 到课</span>
          <span data-hot={!!row.unresolved}>{row.unresolved?row.unresolved+' 个待跟进':
            row.pacePercent==null?'暂无反馈':row.pacePercent+'% 同频'}</span><ChevronRight/>
        </button>;
      })}</div>}
    {pages>1 && <div role="navigation" className="ptj-pages" aria-label="课堂记录分页">
      <button aria-label="上一页" disabled={!page} onClick={()=>turn(page-1)}><ChevronLeft/></button>
      {Array.from({length:Math.min(5,pages)},(_,i)=>i+first).map(n=>
        <button key={n} aria-current={n===page?'page':undefined} onClick={()=>turn(n)}>{n+1}</button>)}
      <button aria-label="下一页" disabled={page>=pages-1} onClick={()=>turn(page+1)}><ChevronRight/></button>
    </div>}
  </div>;
}

// Locate the previous session of this group even when opened from an unfiltered,
// merged or paginated list. Cancel an outstanding lookup when leaving this entry.
function Previous({auth,group,lesson,go}:Entry) {
  const active=useRef<AbortController | null>(null);
  const [state,set]=useState<'idle'|'reading'|'none'|'error'>('idle');
  useEffect(()=>()=>active.current?.abort(),[]);
  const find=async()=>{
    if(active.current && state==='reading')return;
    const controller=new AbortController();
    active.current=controller;
    set('reading');
    try {
      for(let offset=0; ;offset+=100){
        const data=await auth.academic<LessonList>('/lessons/list',{history:true,groupId:group.id,offset,limit:100},controller.signal);
        if(controller.signal.aborted)return;
        const index=data.items.findIndex(row=>row.id===lesson.id);
        const prev=data.items[index+1];
        if(index!==-1 && prev) {
          go({page:'history',lessonId:prev.id,groupId:group.id},true);
          return;
        }
        if(offset+data.items.length>=data.total || !data.items.length)break;
        if(index!==-1) {
          const more=await auth.academic<LessonList>('/lessons/list',{history:true,groupId:group.id,offset:offset+index+1,limit:1},controller.signal);
          if(controller.signal.aborted)return;
          if(more.items[0] && more.items[0].id!==lesson.id) {
            go({page:'history',lessonId:more.items[0].id,groupId:group.id},true);
            return;
          }
          break;
        }
      }
      set('none');
    } catch { if(!controller.signal.aborted)set('error'); }
  };
  return <button disabled={state==='reading'||state==='none'} onClick={find}><ChevronLeft/>
    {state==='none'?'已是首讲':state==='error'?'重试上一讲':state==='reading'?'查找中…':'上一讲'}
  </button>;
}

function Overview({entry,select,consolidate}:{entry:Entry; select:(value:string)=>void;consolidate:()=>void}) {
  const {lesson,group,go}=entry;
  const {feedback,recap,questions,rounds}=lesson.activity;
  const unresolved=questions.filter(q=>!q.resolved);
  const all=feedback.reduce((acc,item)=>({good:acc.good+item.good,fast:acc.fast+item.fast,slow:acc.slow+item.slow}),
    {good:0,fast:0,slow:0});
  const count=all.good+all.fast+all.slow;
  const answers=rounds.reduce((n,r)=>n+(r.kind==='quiz'?r.count:0),0);
  const analyse=()=>go({page:'agent',groupId:group.id,lessonId:lesson.id,kind:'outline'});
  // The published text is authoritative. Do not turn missing model output into a synthetic conclusion.
  const matched=recap?.summary.match(/^课堂亮点[：:]\s*([\s\S]+?)\n薄弱(?:卡)?点[：:]\s*([\s\S]+?)\n下节建议[：:]\s*([\s\S]+)$/);
  return <div className="ptj-overview">
    <section className="ptj-notes">
      <div>
        {matched ? ['课堂亮点','薄弱点','下节建议'].map((name,i)=>
          <section key={name}><h2>{name}</h2><p>{matched[i+1]}</p></section>) : <>
          {recap?<section><h2>已发布小结</h2><p>{recap.summary}</p></section>:<section><h2>尚未生成 AI 复盘</h2></section>}
          <section><h2>课堂记录</h2>
            <p>到课 {lesson.present}/{lesson.total} 人，随堂快问收到 {answers} 份作答。</p></section>
          <section><h2>待跟进</h2><p>{unresolved[0]?.body ?? (questions.length?'课堂疑问已全部讲解。':'暂无课堂疑问。')}</p></section>
        </>}
      </div>
      <footer>{lesson.recapUpdatedAt && <small>更新于 {date(lesson.recapUpdatedAt)} {activityTime.format(new Date(lesson.recapUpdatedAt))}</small>}
        <button onClick={analyse}><RefreshCw/>{recap?'重新分析':'生成 AI 复盘'}</button></footer>
    </section>
    <section className="ptj-side">
      <h2>课堂节奏</h2>
      {count ? <>
        <div className="ptj-bar"><meter min={0} max={count} value={all.good} aria-label="节奏正好"/>{all.good}/{count}</div>
        <div className="ptj-rhythm"><span>节奏正好　{all.good}</span><span>慢一点　{all.fast}</span>
          <span>快一点　{all.slow}</span><small>共 {count} {feedback.length>1?'人次':'人'}</small></div>
      </>:<p className="ptj-muted">暂无反馈</p>}
      <button onClick={()=>select('doubts')}>{unresolved.length} 个疑问待跟进<ChevronRight/></button>
      <button onClick={()=>select('quiz')}>快答原文<ChevronRight/></button>
      <button className="ptj-action" onClick={consolidate}>生成课后巩固<ArrowRight/></button>
    </section>
  </div>;
}

// Attendance is deduplicated across a combined lesson. Its historical roster
// does not tell us which of those classes the student is still enrolled in.
function MemberLink({entry,memberId,page}:{entry:Entry;memberId:string;page:'student'|'ledger'}) {
  const {auth,lesson,group,go}=entry;
  const controller=useRef<AbortController | null>(null);
  const [working,setWorking]=useState(false);
  const [message,report]=useState('');
  useEffect(()=>()=>controller.current?.abort(),[]);
  async function open() {
    const operation=new AbortController();
    controller.current=operation;
    setWorking(true);
    report('');
    for(const target of [group,...lesson.groups.filter(g=>g.id!==group.id)]) {
      if(operation.signal.aborted)return;
      try {
        const ref={memberId,groupId:target.id};
        await auth.academic('member',ref,operation.signal);
        if(!operation.signal.aborted)go({page,...ref});
        return;
      } catch(reason) {
        if(operation.signal.aborted)return;
        if(reason instanceof RequestFailure && reason.status===404)continue;
        setWorking(false);
        report('未能核对所在班级，请重试');
        return;
      }
    }
    setWorking(false);
    report('该学生已不在本课教学班中');
  }
  return <>{message && <small role="status">{message}</small>}
    <button disabled={working} onClick={open}>{page==='student'?'查看学习档案':'查看个人台账'}<ArrowUpRight/></button>
  </>;
}

type Segment = {entry:Entry; update:(patch:Partial<Route>)=>void};
function Answers({entry,update,quizzes,quiz}:Segment & {quizzes:Round[];quiz?:Round}) {
  const {lesson,route}=entry;
  const [search,setSearch]=useState('');
  const query=search.trim().toLocaleLowerCase();
  const roster=new Map(lesson.roster?.map(m=>[m.memberId,m]));
  const replies=quiz?.responses.filter(r=>r.status!=='withdrawn') ?? [];
  const rows=replies.filter(r=>[r.name,r.answer,roster.get(r.memberId)?.number].some(v=>v?.toLocaleLowerCase().includes(query)));
  const current=Math.max(0,rows.findIndex(r=>r.id===route.archiveItem));
  const response=rows[current];
  const active=useRef<HTMLButtonElement>(null);
  useEffect(()=>{ active.current?.scrollIntoView({block:'nearest'}); },[response?.id]);
  if (!quiz)return <div className="ptj-quiet">本堂未发起随堂快问</div>;
  return <section className="ptj-answers">
    <div className="ptj-prompt">
      <h2>{quiz.prompt}</h2>
      {quizzes.length>1 && <select aria-label="选择快问轮次" value={quiz.id}
        onChange={e=>{setSearch('');update({archiveRound:e.target.value,archiveItem:undefined});}}>
        {quizzes.map((round,i)=><option key={round.id} value={round.id} title={round.prompt}>第 {i+1} 轮</option>)}
      </select>}
    </div>
    <div className="ptj-columns">
      <div className="ptj-responses">
        <div>已收 {quiz.count} 份　·　原文 {replies.length} 份</div>
        <label><Search/><input type="search" aria-label="搜索姓名或回答" placeholder="搜索姓名或回答"
          value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <div className="ptj-replies">
          {rows.map(r=><button key={r.id} data-reply={r.id} aria-pressed={r===response}
            ref={r===response?active:undefined} onClick={()=>update({archiveItem:r.id})}>
            <span><b>{r.name}</b><small>{r.answer}</small></span><ChevronRight/>
          </button>)}
        </div>
      </div>
      {response?<article className="ptj-answer">
        <div><h2>{response.name}</h2><small>{roster.get(response.memberId)?.number}</small>
          <span className="ptj-space"/>{current+1} / {rows.length}</div>
        <div key={response.id}>
          <small>随堂快答原文</small>
          <p>{response.answer}</p>
          {(response.points!==0 || response.label) && <small>{response.label}　{points(response.points)}</small>}
        </div>
        <footer>
          <MemberLink key={entry.group.id+response.memberId} entry={entry} memberId={response.memberId} page="student"/>
          <span className="ptj-space"/>
          <button disabled={current===0} onClick={()=>update({archiveItem:rows[current-1].id})}><ChevronLeft/>上一份</button>
          <button disabled={current>=rows.length-1} onClick={()=>update({archiveItem:rows[current+1].id})}>下一份<ChevronRight/></button>
        </footer>
      </article>:<div className="ptj-quiet">{query?'没有匹配的回答':'本轮暂无快答'}</div>}
    </div>
  </section>;
}

function Points({entry,update,hands}:Segment & {hands:Round['responses']}) {
  const [reverse,setReverse]=useState(false);
  const rows=reverse?[...hands].reverse():hands;
  const {route}=entry;
  const selected=rows.find(r=>r.id===route.archiveItem) || rows[0];
  if(!selected)return <div className="ptj-quiet">本堂暂无互动记录</div>;
  const total=hands.reduce((sum,r)=>sum+r.points,0);
  return <section className="ptj-points">
    <header><h2>课堂加分</h2><small>{rows.length} 次互动</small><span className="ptj-space"/>合计 <strong>{points(total)}</strong></header>
    <div className="ptj-scoreboard">
      <div><button onClick={()=>setReverse(v=>!v)}>时间{reverse?<ArrowDown/>:<ArrowUp/>}</button>
        <b>姓名</b><b>方式</b><b>评价</b><b>加分</b></div>
      {rows.map(reply=><button key={reply.id} data-point={reply.id} aria-pressed={selected===reply}
        onClick={()=>update({archiveItem:reply.id})}>
        <span>{reply.createdAt?activityTime.format(new Date(reply.createdAt)):'—'}</span>
        <b>{reply.name}</b><span>抢答</span>
        <span>{reply.label || (reply.status==='confirmed'?'已确认':reply.status==='approved'?'已批准':'已举手')}</span>
        <strong>{reply.points>0?'+':''}{reply.points}</strong><ChevronRight/>
      </button>)}
    </div>
    <footer><b>{selected.name}　·　抢答 {points(selected.points)}</b><span className="ptj-space"/>
      <MemberLink key={entry.group.id+selected.memberId} entry={entry} memberId={selected.memberId} page="ledger"/>
    </footer>
  </section>;
}

function Doubts({entry,update}:Segment) {
  const {lesson,group,go,route}=entry;
  const {questions}=lesson.activity;
  const [order,sort]=useState('votes');
  const rows=[...questions].sort((a,b)=>order==='votes'?b.votes-a.votes:Number(a.resolved)-Number(b.resolved));
  const selected=rows.find(q=>q.id===route.archiveItem) || rows[0];
  const context={lessonId:lesson.id,groupId:group.id};
  const files=useLibraryRead<MaterialList>(entry.auth,'list',{library:'course',...context,orderBy:'category',limit:1});
  const suggestion=lesson.activity.recap?.summary.match(/(?:^|\n)下节建议[：:]\s*([^\n]+)/)?.[1];
  return <section className="ptj-doubts">
    <header><h2>课堂疑问</h2><strong>{questions.filter(q=>!q.resolved).length} 个待跟进</strong>
      <span className="ptj-space"/>
      <button onClick={()=>go({page:'research',researchTab:'questions',...context})}>课后答疑<ArrowUpRight/></button>
      <select value={order} onChange={e=>sort(e.target.value)} aria-label="疑问排序">
        <option value="votes">同问最多</option><option value="pending">待跟进优先</option>
      </select>
    </header>
    {selected?<div className="ptj-panes">
      <div>{rows.map(item=>
        <button key={item.id} data-question={item.id} aria-pressed={item===selected} onClick={()=>update({archiveItem:item.id})}>
          <span><strong>{item.votes}</strong>人同问</span>
          <span>{item.body}<small>{item.author}　·　{item.resolved?'课堂已讲':'课后跟进'}</small></span>
        </button>)}</div>
      <section className="ptj-side">
        <div><BunnyIcon size={42}/><b>小铃备课建议</b></div>
        <div className="ptj-thread" key={selected.id}>
          <h3>{selected.body}</h3>
          {suggestion && <p><small>本讲复盘 · 下节建议</small><br/>{suggestion}</p>}
          <button onClick={()=>go({page:'agent',...context,q:'请针对课堂问题「'+selected.body+'」给出下一讲的备课建议。'})}>
            请小铃分析<ArrowUpRight/></button>
          <button onClick={()=>go({page:'materials',library:'course',...context})}><BookOpen/>{files.data?.items[0]?.title || '本节课件'}{(files.data?.total ?? 0)>1 && ' 等 '+files.data?.total+' 份'}<ArrowUpRight/></button>
        </div>
        <button className="ptj-action" onClick={()=>go({page:'compose',...context,archivePrompt:selected.body.slice(0,500)})}>
          用这道问题出题<ArrowRight/></button>
      </section>
    </div>:<div className="ptj-quiet">本堂暂无课堂疑问</div>}
  </section>;
}
function RecordEntry(p:Props & {lessonId:string}) {
  const {auth,route,back,onAppearance,go,lessonId}=p;
  const {lesson,reload,error,offline}=useLessons(auth,lessonId);
  if (!lesson)return <div className="edu-body ptj ptj-detail">
    <header className="ptj-head"><button onClick={back} aria-label="返回"><ArrowLeft/>课堂复盘</button></header>
    <Pending error={error} reload={reload}/>
  </div>;
  const group=groupFor(lesson,route.groupId);
  const entry={...p,lesson,group};
  const {questions,rounds,feedback}=lesson.activity;
  const quizzes=rounds.filter(r=>r.kind==='quiz');
  const quiz=quizzes.find(r=>r.id===route.archiveRound) || quizzes.at(-1);
  const hands=rounds.filter(r=>r.kind==='hand').flatMap(r=>r.responses.filter(a=>a.status!=='withdrawn'));
  const pace=pacePercent(feedback);
  const minutes=lesson.endedAt?Math.floor((Date.parse(lesson.endedAt)-Date.parse(lesson.startedAt))/60000):null;
  const tabs=[['ai','AI 复盘',null],['quiz','快问',quiz?.count || 0],['hand','互动',hands.length],['doubts','疑问',questions.length]] as const;
  const tab=tabs.find(([name])=>route.archiveTab===name)?.[0] ?? 'ai';
  const update=(patch:Partial<Route>)=>go({...route,...patch},true);
  const select=(archiveTab:string)=>update({archiveTab,archiveItem:undefined});
  const context={groupId:group.id,lessonId};
  const consolidate=()=>go({page:'compose',...context});
  return <div className="edu-body ptj ptj-detail" data-lesson={lessonId} data-tab={tab} data-version={lesson.version}>
    <header className="ptj-head">
      <button onClick={back} aria-label="返回"><ArrowLeft/>课堂复盘</button><small>/</small>
      {lesson.groups.length>1?<select aria-label="查看班级" value={group.id} onChange={e=>update({groupId:e.target.value})}>
        {lesson.groups.map(g=><option key={g.id} value={g.id}>{g.groupName}</option>)}
      </select>:<b>{group.groupName}</b>}
      <small>/</small><b title={group.name}>{lecture(group) || group.name}</b>
      <span className="ptj-space"/>
      <button onClick={()=>go({page:'lesson',lessonTool:'recap',...context})}>课堂详情<ArrowUpRight/></button>
      <Tools reload={reload} onAppearance={onAppearance}/>
      {tab==='ai'?<Previous key={group.id} {...entry}/>:<button className="ptj-compact" onClick={consolidate}>
        生成课后巩固<ArrowRight/></button>}
    </header>
    {(error || offline) && <p role="alert">{error || '连接已中断，正在重连'}</p>}
    {tab==='ai' && <section className="ptj-title">
      <h1>{group.lectureTitle || group.name}</h1>
      <p>{lesson.kind && lesson.kind+'　·　'}{date(lesson.startedAt)} {activityTime.format(new Date(lesson.startedAt))}
        {minutes!==null && <>　·　{minutes?minutes+' 分钟':'不足 1 分钟'}　·　<span>课堂已结束</span></>}
        {lesson.groups.length>1 && '　·　合班统计'}</p>
      <div><span>到课 <b>{lesson.present}</b>/{lesson.total}</span>
        <span>互动 <b>{hands.length}</b> 次</span>
        <span>快答 <b>{quizzes.reduce((n,r)=>n+r.count,0)}</b> 份</span>
        <span>同频 {pace==null?'暂无反馈':<><b>{pace}</b>%</>}</span></div>
    </section>}
    <div role="group" className="ptj-tabs" aria-label="复盘内容">
      {tabs.map(([key,label,count])=><button key={key} aria-label={label} aria-pressed={tab===key}
        onClick={()=>select(key)}>{label}{count!==null && ' '+count}</button>)}
    </div>
    {tab==='ai'?<Overview {...{entry,select,consolidate}}/>:tab==='quiz'?<Answers {...{entry,update,quizzes,quiz}}/>:
      tab==='hand'?<Points {...{entry,update,hands}}/>:<Doubts {...{entry,update}}/>}
  </div>;
}

export function DesktopTeacherArchive(props:Props) {
  const {lessonId}=props.route;
  return lessonId?<RecordEntry key={lessonId} {...props} lessonId={lessonId}/>:<Journal {...props}/>;
}
