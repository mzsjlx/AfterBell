import { useEffect, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, Bookmark, Check,
  ChevronDown, ChevronLeft, ChevronRight, File, Palette, PenLine, RefreshCw } from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import type { Controls } from './auth';
import { useLessons, type Lesson, type LessonList, type LessonSummary } from './lesson';
import { attendance } from './classroom-summary';
import { fileSize, useLibraryRead } from './MaterialTools';
import type { MaterialList } from './material-api';
import type { StudentTasks } from './paper-api';
import { errorText, useAcademic, useMutation, type Catalog, type Navigate, type Route } from './study';
import { Pending, SearchField } from './StudyTools';
import './desktop-student-archive.css';

type Props = { auth:Controls; go:Navigate; back:()=>void; route:Route; onAppearance:()=>void };
type Group = LessonSummary['groups'][number];
const selected=(item:LessonSummary,id?:string)=>item.groups.find(g=>g.id===id) || item.groups[0];
const topic=(g:Group)=>g.lectureTitle || g.name;
const literature=(g:Group)=>/语文|文学|写作|散文/.test(g.name+topic(g));
const lecture=(g:Group)=>g.lectureNo?'第 '+g.lectureNo+' 讲':'课堂笔记';
const bonus=(score:number)=>'互动 '+(score>0?'+':'')+score;
function date(iso:string) {
  const value=new Date(Date.parse(iso)+8*3600000).toISOString();
  return {day:value.slice(0,10),time:value.slice(11,16),short:value.slice(5,10).replace('-','.'),
    label:Number(value.slice(5,7))+' 月 '+Number(value.slice(8,10))+' 日'};
}
function duration(item:LessonSummary) {
  if (!item.endedAt) return '进行中';
  const mins=Math.floor((Date.parse(item.endedAt)-Date.parse(item.startedAt))/60000);
  return mins?mins+' 分钟':'不足 1 分钟';
}

function Appearance({onAppearance}:Pick<Props,'onAppearance'>) {
  return <button type="button" aria-label="切换外观" title="切换外观" onClick={onAppearance}><Palette/></button>;
}

function ClassFilter({auth,route,go}:Props) {
  const [start,setStart]=useState(0);
  const [term,choose]=useState(route.termId);
  const result=useAcademic<Catalog>(auth,'catalog',{termId:term,offset:start,limit:100});
  const {groupId}=route;
  const {data}=result;
  const groups=data?.items.filter(g=>g.status==='approved') || [];
  return <div className="psj-class">
    {result.error && <button type="button" title={result.error} onClick={result.reload}>重试班级</button>}
    {data && data.terms.length>1 && <select aria-label="查找学期的班级" value={term || data.termId || ''}
      onChange={e=>{choose(e.target.value);setStart(0);}}>
      {data.terms.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
    </select>}
    {!!start && <button type="button" aria-label="上一组" onClick={()=>setStart(start-100)}><ChevronLeft/></button>}
    <select aria-label="筛选教学班" value={groupId || ''} title={groups.find(g=>g.id===groupId)?.groupName}
      onChange={e=>go({...route,groupId:e.target.value || undefined,termId:data?.termId || undefined,offset:0},true)}>
      <option value="">全部课程</option>
      {groupId && !groups.some(g=>g.id===groupId) && <option value={groupId}>当前教学班</option>}
      {groups.map(g=><option key={g.id} value={g.id}>{g.name} · {g.groupName}</option>)}
    </select>
    {data && start+100<data.total && <button type="button" aria-label="下一组" onClick={()=>setStart(start+100)}><ChevronRight/></button>}
  </div>;
}

function Pager({go,route,total,limit}:{go:Navigate;route:Route;total:number;limit:number}) {
  const page=Math.floor((route.offset || 0)/limit);
  const count=Math.ceil(total/limit);
  const start=Math.max(0,Math.min(page-2,count-5));
  const visit=(index:number)=>go({...route,offset:index*limit},true);
  if(count<=1) return null;
  return <div className="psj-pages">
    <button type="button" aria-label="上一页" disabled={!page} onClick={()=>visit(page-1)}><ChevronLeft/></button>
    {Array.from({length:Math.min(count,5)},(_,i)=>start+i).map(n=>
      <button type="button" key={n} aria-current={n===page?'page':undefined} onClick={()=>visit(n)}>{n+1}</button>)}
    <button type="button" aria-label="下一页" disabled={page+1>=count} onClick={()=>visit(page+1)}><ChevronRight/></button>
  </div>;
}

function Archive(props:Props) {
  const {auth,route,go,back}=props;
  const {groupId,month,kind,offset=0,limit=4,savedOnly,q,archiveAscending:ascending}=route;
  const filter=(patch:Partial<Route>)=>go({...route,...patch,offset:0},true);
  const criteria={history:true,journal:true,groupId,month,kind,q,savedOnly};
  const result=useAcademic<LessonList>(auth,'/lessons/list',{...criteria,offset,limit,ascending});
  const {data,reload,error}=result;
  const {write,saving}=useMutation(auth);
  const otherPage=!!offset || !!ascending;
  const recent=useAcademic<LessonList>(auth,'/lessons/list',{...criteria,limit:1},otherPage && !!data?.total);
  const latest=otherPage?recent.data?.items[0]:data?.items[0];
  const filtered=!!(month || kind || q || groupId);
  const state=error?'failed':!data?'loading':data.total?'ready':'empty';
  const read=(item:LessonSummary)=>go({page:'history',lessonId:item.id,groupId:selected(item,groupId).id});
  const reset=()=>go({page:'history'},true);
  // Removing the last saved entry on a page must not strand the reader there.
  useEffect(()=>{
    if(data && offset && !data.items.length) go({...route,offset:Math.max(0,Math.ceil(data.total/limit)-1)*limit},true);
  },[data,offset,limit,go,route]);
  const save=(item:LessonSummary)=>write<Lesson>('/lessons/interact',
    {lessonId:item.id,action:'bookmark',saved:!item.saved},()=>{reload();recent.reload();});
  const header=<>
    <SearchField {...{route,go}} label="搜索小结"/>
    <ClassFilter {...props}/>
  </>;
  return <div className="psj-list" data-state={state}>
    <header className="psj-bar">
      <button type="button" aria-label="返回" onClick={back}><ArrowLeft/></button>
      <h1>往期小结</h1>{header}<Appearance {...props}/>
    </header>
    {!data?<div className="psj-transient">
      <div className="psj-line"><b>课堂记录</b>{!error && <small>正在加载…</small>}</div>
      {error?<div className="psj-empty" role="alert">
        <i className="psj-bunny" aria-hidden="true"/>
        <b>课堂记录暂时没有加载出来</b><small>网络恢复后，可以从当前筛选继续。</small>
        <button type="button" className="psj-fill" onClick={reload}><RefreshCw/>重新加载</button>
      </div>:<div className="psj-skeleton" aria-hidden="true">{[1,2,3,4,5].map(n=><div key={n}><i/><span><i/><i/></span><i/></div>)}</div>}
    </div>:<>
      {latest && <section className="psj-hero">
        <span>最近一讲　 /　 {date(latest.startedAt).label}</span>
        <h2 title={topic(selected(latest,groupId))}>{topic(selected(latest,groupId))}</h2>
        <button type="button" className="psj-fill" onClick={()=>read(latest)}>阅读小结<ArrowRight/></button>
      </section>}
      {otherPage && recent.error && <Pending {...recent}/>}
      <div className="psj-tabs" role="group" aria-label="课堂小结筛选">
        <button type="button" aria-label="全部" aria-pressed={!savedOnly} onClick={()=>filter({savedOnly:undefined})}>全部 {data.allCount}</button>
        <button type="button" aria-label="已收藏" aria-pressed={!!savedOnly} onClick={()=>filter({savedOnly:true})}>已收藏 {data.savedCount}</button>
        <div className="psj-tools">
          {filtered && <button type="button" onClick={reset}>清除筛选</button>}
          <label className="psj-month">{month || '全部月份'}<ChevronDown/>
            <input type="month" aria-label="筛选月份" min="2000-01" max="2199-12" value={month || ''}
              onChange={e=>filter({month:e.target.value || undefined})}/>
          </label>
          <button type="button" aria-label="按时间" aria-pressed={!!ascending} onClick={()=>filter({archiveAscending:!ascending})}>
            按时间{ascending?<ArrowUp/>:<ArrowDown/>}</button>
          <button type="button" aria-label="刷新" title="刷新" onClick={()=>{reload();recent.reload();}}><RefreshCw/></button>
        </div>
      </div>
      {data.total?<div className="psj-rows" key={offset}>
        {data.items.map(item=>{
          const group=selected(item,groupId),stamp=date(item.startedAt);
          return <div className="psj-row" key={item.id}>
            <button type="button" className="psj-record" data-lesson={item.id}
              aria-label={['查看课堂记录',stamp.day,stamp.time,group.name,group.groupName,lecture(group),topic(group)].join(' ')}
              title={item.preview || '老师还未发布小结'} onClick={()=>read(item)}>
              <time dateTime={item.startedAt}>{stamp.short}</time><span>{lecture(group)}</span>
              <div><strong>{topic(group)}</strong>
                <small>{[!groupId && group.groupName,stamp.time,duration(item),'资料 '+(item.materialCount ?? '—'),
                  '巩固 '+(item.taskCount ?? '—'),!!item.score && bonus(item.score)].filter(Boolean).join('  ·  ')}</small>
              </div>
              <ChevronRight/>
            </button>
            <button type="button" className="psj-bookmark" aria-pressed={item.saved} disabled={saving}
              aria-label={(item.saved?'取消收藏 ':'收藏 ')+topic(group)} onClick={()=>save(item)}>
              <Bookmark fill={item.saved?'currentColor':'none'}/>
            </button>
          </div>;
        })}
      </div>:<div className="psj-empty">
        <b>{savedOnly?'还没有收藏的小结':filtered?'没有符合条件的课堂':'还没有课堂小结'}</b>
        {(savedOnly||filtered) && <button type="button" className="psj-fill" onClick={reset}>查看全部</button>}
      </div>}
      <Pager {...{route,go,limit}} total={data.total}/>
    </>}
  </div>;
}

// Prefer authored paragraph breaks. Short plain summaries can also be a line per point.
function Notes({text,literature}:{text:string;literature:boolean}) {
  const blocks=text.trim().split(/\r?\n\s*\r?\n/);
  const rows=blocks.length===1?text.split(/\r?\n/).filter(Boolean):blocks;
  const quoted=literature && /[—《「]/.test(rows[0]);
  const excerpt=quoted?rows[0].split(/\r?\n/):[];
  const credit=excerpt.at(-1)?.startsWith('—')?excerpt.pop():undefined;
  const annotations=quoted?rows.slice(1):rows;
  return <div className="psj-notes" data-prose={quoted}>
    {quoted && <div className="psj-excerpt"><p>{excerpt.join('\n')}</p>{credit && <small>{credit}</small>}</div>}
    {quoted && annotations.length>0 && <h3><PenLine/>课堂批注</h3>}
    {annotations.map((part,i)=>{
      const [first,...lines]=part.split(/\r?\n/);
      const head=first.length<=42 && !first.includes('=');
      return <article key={i}>
        {!quoted && <em>{String(i+1).padStart(2,'0')}</em>}
        <div>{head && <h3>{first}</h3>}
          {(head?lines:[first,...lines]).map((line,n)=>
            <p key={n} data-formula={/^[a-zA-Z(φω].*=/.test(line)}>{line}</p>)}
        </div>
      </article>;
    })}
  </div>;
}

type EntryProps=Props & {lesson:Lesson;group:Group};
function Resources({auth,lesson,group,go}:EntryProps) {
  const context={lessonId:lesson.id,groupId:group.id};
  const files=useLibraryRead<MaterialList>(auth,'list',{library:'course',...context,orderBy:'category',limit:12});
  const tasks=useAcademic<StudentTasks>(auth,'/papers/tasks',context);
  // Use the published lesson excerpt for the cover. Fetching /detail would count an unread file as opened.
  const cover=literature(group) && files.data?.total===1 ? files.data.items[0] : undefined;
  const excerpt=lesson.activity.recap?.summary.split(/\r?\n/)[0];
  return <>
    <h3><button type="button" aria-label="课堂资料" onClick={()=>go({page:'materials',library:'course',...context})}>
      配套课件 {files.data?.total}<ArrowUpRight/></button></h3>
    {!files.data?<Pending {...files}/>:!files.data.total?<small>本节暂无课件</small>:
      files.data.items.map(file=>
        <button type="button" key={file.id} className="psj-material" data-material={file.id}
          onClick={()=>go({page:'material',materialId:file.id,groupId:file.groupId || undefined})}>
          {file===cover && <span className="psj-cover" aria-hidden="true">
            <small>{group.name}　/　{lecture(group)}</small>
            <b>{file.title}</b>
            {excerpt && <span>本讲摘录<br/>{excerpt.slice(0,60)}</span>}
          </span>}
          <File/><span><b>{file.title}</b><small>{file.format.toUpperCase()}　·　{fileSize(file.byteSize)}</small></span><ChevronRight/>
        </button>)}
    {files.data && files.data.total>files.data.items.length && <button type="button"
      onClick={()=>go({page:'materials',library:'course',...context})}>全部课件<ChevronRight/></button>}
    <h3><button type="button" aria-label="本节作业" onClick={()=>go({page:'papers',...context})}>
      课后巩固 {tasks.data?.items.length}<ArrowUpRight/></button></h3>
    {!tasks.data?<Pending {...tasks}/>:!tasks.data.items.length?<small>本节暂无练习</small>:
      tasks.data.items.map(task=>{
        const due=date(task.deadline);
        return <button type="button" key={task.recipientId} className="psj-task" data-recipient={task.recipientId}
          onClick={()=>go({page:task.status==='graded'?'reviews':'answer',recipientId:task.recipientId})}>
          <File/><span><b>{task.title}</b><small>{task.count} 题　·　{task.status==='graded'?'已批改':task.status==='submitted'?'待批改':
            task.expired?'已截止':(task.returned?'待订正　':'')+due.label+' '+due.time+' 截止'}</small>
            <small>{task.status==='graded'?'查看批阅':task.returned?'查看订正':task.startedAt && !task.expired &&
              task.status==='open'?'继续作答':'查看详情'} <ArrowUpRight/></small></span>
        </button>;
      })}
  </>;
}

function Questions({lesson,route,go,group,all=false}:EntryProps & {all?:boolean}) {
  const questions=[...lesson.activity.questions].sort((a,b)=>b.votes-a.votes);
  const active=questions.find(q=>q.id===route.archiveItem) || questions[0];
  return <>
    <div className="psj-line"><h3>本讲答疑</h3>
      {!all && <button type="button" onClick={()=>go({...route,archiveTab:'doubts'},true)}>查看全部<ChevronRight/></button>}
    </div>
    {!questions.length && <small>本讲暂无疑问</small>}
    {questions.map(q=><button type="button" key={q.id} className="psj-doubt"
      aria-pressed={all && q.id===active?.id} onClick={()=>go({...route,archiveItem:q.id,archiveTab:'doubts'},true)}>
      <span><b>{q.body}</b><ChevronRight/></span>
      <span><small>{q.votes} 人同问</small><small data-pending={!q.resolved}>{q.resolved?<><Check/>课堂已讲</>:'● 课后跟进'}</small></span>
    </button>)}
    {all && active && <button type="button" onClick={()=>go({page:'research',researchTab:'ask',groupId:group.id,lessonId:lesson.id})}>
      前往课后答疑<ArrowUpRight/></button>}
  </>;
}

function Contents(props:EntryProps) {
  const {lesson,group,go,route}=props;
  const {rounds,recap,questions}=lesson.activity;
  const quizzes=rounds.filter(r=>r.kind==='quiz');
  const round=quizzes.find(r=>r.id===route.archiveRound) || quizzes[0];
  const response=round?.responses.find(r=>r.status==='answered');
  const active=questions.find(q=>q.id===route.archiveItem) || [...questions].sort((a,b)=>b.votes-a.votes)[0];
  const tabs=[['notes','课堂要点'],...(quizzes.length?[['answers','我的快答']]:[]),['doubts','课堂答疑']];
  const tab=tabs.find(([key])=>key===route.archiveTab)?.[0] || 'notes';
  const explain=tab==='answers'?round?.prompt:active?.body;
  const ask=()=>go({page:'agent',lessonId:lesson.id,groupId:group.id,q:tab==='notes'?
    '围绕《'+topic(group)+'》的核心知识点，帮我出 1 道自测巩固题':
    '请讲解这道课堂问题。'+explain});
  return <>
    <div className="psj-tabs" role="group" aria-label="小结内容">
      {tabs.map(([key,label])=><button key={key} type="button" aria-label={label} aria-pressed={tab===key}
        onClick={()=>go({...route,archiveTab:key},true)}>{label}{key==='doubts'?' '+questions.length:''}</button>)}
    </div>
    <div key={tab} className="psj-panes" data-section={tab}>
      <section className="psj-content">
        <div className="psj-scroll" key={tab==='answers'?round.id:undefined}>
          {tab==='notes'?(recap?<Notes text={recap.summary} literature={literature(group)}/>:
            <small>老师还未发布小结</small>):tab==='answers'?<>
            <div className="psj-line"><em>随堂快问</em>
              {quizzes.length>1 && <select aria-label="选择快答轮次" value={round.id}
                onChange={e=>go({...route,archiveRound:e.target.value},true)}>
                {quizzes.map((r,n)=><option key={r.id} value={r.id}>第 {n+1} 轮</option>)}
              </select>}
            </div>
            <h2>{round.prompt}</h2>
            <div className="psj-line"><h3><PenLine/>我的回答</h3><small>{response?'已提交':'未提交'}</small></div>
            {response && <p className="psj-reply">{response.answer}</p>}
            {response?.label && <small>{response.label}</small>}
          </>:<Questions {...props} all/>}
        </div>
        {(tab==='notes' || explain) && <div className="psj-assist"><BunnyIcon strokeWidth={1.5}/>
          <button type="button" className="psj-fill" onClick={ask}>{tab==='notes'?'小铃，考我一题':'请小铃讲解'}
            {tab==='notes'?<ArrowRight/>:<ArrowUpRight/>}</button></div>}
      </section>
      <section className="psj-scroll psj-related">
        {tab==='notes'?<Resources {...props}/>:tab==='answers'?<Questions {...props}/>:active?<>
          <h3>课堂疑问</h3><p className="psj-reply">{active.body}</p>
          <small>{active.author}　·　{active.votes} 人同问　·　{active.resolved?'课堂已讲':'课后跟进'}</small>
        </>:<small>本讲暂无疑问</small>}
      </section>
    </div>
  </>;
}

function Entry(props:Props & {lessonId:string}) {
  const {auth,lessonId,route,go,back}=props;
  const {lesson,error,offline,accept,reload,failed}=useLessons(auth,lessonId);
  const {saving,write}=useMutation(auth);
  const [failure,tell]=useState('');
  if(!lesson) return <div className="psj-detail">
    <header className="psj-bar"><button type="button" aria-label="返回" onClick={back}><ArrowLeft/>往期小结</button></header>
    <Pending {...{error,reload}}/>
  </div>;
  const group=selected(lesson,route.groupId);
  const {saved,score}=lesson.activity;
  const context={lessonId,groupId:group.id};
  const stamp=date(lesson.startedAt);
  const bookmark=()=>{
    tell('');
    write<Lesson>('/lessons/interact',{action:'bookmark',lessonId,saved:!saved},accept,
      reason=>{if(!failed(reason))tell(errorText(reason));});
  };
  return <div className="psj-detail" data-version={lesson.version} data-lesson={lessonId}>
    <header className="psj-bar">
      <button type="button" aria-label="返回" onClick={back} disabled={saving}><ArrowLeft/>往期小结</button>
      <span>/</span><b>{group.name}</b><span>/</span><strong>{lecture(group)}</strong>
      <button type="button" className="psj-bookmark" aria-label={saved?'已收藏，取消收藏笔记':'收藏笔记'}
        aria-pressed={saved} disabled={saving || offline} onClick={bookmark}>
        <Bookmark fill={saved?'currentColor':'none'}/>{saved?'已收藏':'收藏'}
      </button>
      <button type="button" aria-label="刷新" title="刷新" onClick={reload}><RefreshCw/></button>
      <Appearance {...props}/>
    </header>
    {(failure || offline) && <p className="mat-error" role="alert">{failure || '连接已中断，正在重连'}</p>}
    <div className="psj-line">
      <h1 title={topic(group)}>{topic(group)}</h1>
      <button type="button" aria-label="查看课堂记录" onClick={()=>go({page:'lesson',lessonId,lessonTool:'recap'})}>
        {bonus(score)} 分<ChevronRight/></button>
    </div>
    <div className="psj-meta">
      <small>{[stamp.label+' '+stamp.time,duration(lesson),group.room,attendance(lesson.status),group.groupName]
        .filter(Boolean).join('　·　')}</small>
      <button type="button" onClick={()=>go({page:'research',researchTab:'ask',...context})}>课后答疑<ArrowUpRight/></button>
      <button type="button" onClick={()=>go({page:'agent',kind:'outline',...context})}>小铃回顾本课<ArrowUpRight/></button>
    </div>
    <Contents {...props} {...{lesson,group}}/>
  </div>;
}

export function DesktopStudentArchive(props:Props) {
  const {lessonId}=props.route;
  return <div className="edu-body psj" data-academic-page="history">
    {lessonId?<Entry key={lessonId} {...props} lessonId={lessonId}/>:<Archive {...props}/>}
  </div>;
}
