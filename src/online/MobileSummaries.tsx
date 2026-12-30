import { useState } from 'react';
import {
  Bookmark, BookOpen, Check, CheckCheck, ChevronRight, Clock3, FileText, MapPin, MessageCircle,
  NotebookPen, Paperclip, PenLine, RefreshCw,
} from 'lucide-react';
import { MuseFileTypeIcon } from '../components/mobile/MuseFileIcon';
import type { Controls } from './auth';
import { useLessons, type Lesson, type LessonList, type LessonSummary } from './lesson';
import { attendance } from './classroom-summary';
import { fileSize, useLibraryRead } from './MaterialTools';
import type { MaterialList } from './material-api';
import { AppearanceLink, PaperTop } from './MobilePaperUI';
import type { StudentTasks } from './paper-api';
import { errorText, useAcademic, useMutation, type Navigate, type Route } from './study';
import { PAGE_SIZE, Pager, Pending } from './StudyTools';
import '../components/mobile/st-journal.css';
import './mobile-summaries.css';

type Props = { auth:Controls; go:Navigate; back:()=>void; route:Route; onAppearance:()=>void };
type JournalGroup = LessonSummary['groups'][number];
const interaction = (score:number) => '互动 '+(score>0?'+':'')+score;
const lecture = (group:JournalGroup) => group.lectureNo?'第 '+group.lectureNo+' 讲':'课堂笔记';
const title = (group:JournalGroup) => group.lectureTitle || group.name;
const selected = (item:LessonSummary,groupId?:string) => item.groups.find(g=>g.id===groupId) || item.groups[0];
const fileIcons: Partial<Record<string,'PPT'|'实践案例'|'DOC'|'PDF'>> = {
  pptx:'PPT',xlsx:'实践案例',docx:'DOC',pdf:'PDF',
};
// Use the same calendar day as the history filter, independent of the device time zone.
const dateTime = (iso:string) => new Date(Date.parse(iso)+8*3600000).toISOString().slice(0,16).replace('T',' ');

function JournalList({auth,go,back,route,onAppearance}:Props) {
  const { groupId,month,kind,savedOnly,offset,limit=PAGE_SIZE } = route;
  const result = useAcademic<LessonList>(auth,'/lessons/list',{
    groupId,history:true,journal:true,offset,limit,month,kind,savedOnly,
  });
  const {data,reload}=result;
  const filter = (next:Partial<Route>) => go({...route,...next,offset:0},true);
  const first = data?.items[0];
  const scope = first && selected(first,groupId);
  const sameCourse = scope && data.items.every(item=>selected(item,groupId).name===scope.name) &&
    (groupId || (!offset && data.items.length===data.total));
  return <div className="mp-page mj-page st-journal-list">
    <PaperTop title="课堂小结" subtitle={sameCourse?scope.name:groupId?'本课程':'全部课程'} back={back}/>
    <div className="st-tabs" role="group" aria-label="课堂小结筛选">
      <button type="button" aria-label="全部" aria-pressed={!savedOnly} onClick={()=>filter({savedOnly:undefined})}>
        全部 <span>{data?.allCount}</span>
      </button>
      <button type="button" aria-label="已收藏" aria-pressed={!!savedOnly} onClick={()=>filter({savedOnly:true})}>
        已收藏 <span>{data?.savedCount}</span>
      </button>
    </div>
    {month && <button type="button" className="mp-chip" onClick={()=>filter({month:undefined})}>{month} ×</button>}
    {!data ? <Pending {...result}/> : <>
      <div className="mj-list">
        {!data.total && <p className="mj-empty">{savedOnly?'还没有收藏的小结':'还没有课堂小结'}</p>}
        {data.items.map((item,index)=>{
          const group=selected(item,groupId);
          const [day,time]=dateTime(item.startedAt).split(' ');
          return <button className="st-journal" key={item.id} type="button"
            aria-label={['查看课堂记录',day,time,group.name,group.groupName,lecture(group),title(group)].join(' ')}
            onClick={()=>go({page:'history',groupId:group.id,lessonId:item.id})}>
            <header>
              <time dateTime={day} aria-label={day}><strong>{day.slice(-2)}</strong><em>{Number(day.slice(5,7))} 月</em></time>
              <small>{time}</small>
            </header>
            <article data-tint={index%2}>
              <div><BookOpen size={16}/>{lecture(group)}<span/>{item.saved?
                <Bookmark className="st-flag" fill="currentColor" aria-label="已收藏" size={21}/>:<ChevronRight size={17}/>}</div>
              {!sameCourse && <small>{group.name} · {group.groupName}</small>}
              <h2>{title(group)}</h2>
              <p>{item.preview?.split(/\r?\n/).find(line=>line.trim()) || '老师还未发布小结'}</p>
              <footer><small><Paperclip size={14}/>资料 {item.materialCount ?? '—'}</small>
                <small><NotebookPen size={14}/>巩固 {item.taskCount ?? '—'}</small></footer>
              <span className="mj-attendance">{item.myStatus==='present'?<CheckCheck size={15}/>:<Clock3 size={15}/>}
                {attendance(item.myStatus)}{!!item.score && <span>{interaction(item.score)}</span>}</span>
            </article>
          </button>;
        })}
        <Pager {...{route,go}} total={data.total}/>
      </div>
    </>}
    <div className="mj-tools">
      <label>筛选月份<input type="month" min="2000-01" max="2199-12" aria-label="筛选月份"
        value={month || ''} onChange={e=>filter({month:e.target.value || undefined})}/></label>
      {(groupId || month || kind) && <button type="button"
        onClick={()=>filter({groupId:undefined,month:undefined,kind:undefined})}>清除筛选</button>}
      <button type="button" onClick={reload}><RefreshCw size={16}/>刷新</button>
      <AppearanceLink onAppearance={onAppearance}/>
    </div>
  </div>;
}

function JournalResources({auth,go,lessonId,groupId}:{auth:Controls;go:Navigate;lessonId:string;groupId:string}) {
  const context={groupId,lessonId};
  const materials=useLibraryRead<MaterialList>(auth,'list',{
    library:'course',...context,orderBy:'category',limit:PAGE_SIZE,
  });
  const tasks=useAcademic<StudentTasks>(auth,'/papers/tasks',context);
  return <>
    <div className="st-section"><h2>配套课件<sup>{materials.data?.total}</sup></h2></div>
    {!materials.data ? <Pending {...materials}/> : !materials.data.total ? <small>本节暂无课件</small> :
      <section className="st-journal-mats">
        {materials.data.items.map(item=>{
          const type=fileIcons[item.format.toLowerCase()];
          return <button key={item.id} type="button"
            onClick={()=>go({page:'material',materialId:item.id,groupId:item.groupId || undefined})}>
            {type?<MuseFileTypeIcon fileType={type} size={38}/>:<FileText size={28}/>}
            <div><strong>{item.title}</strong><small>{item.format.toUpperCase()} · {fileSize(item.byteSize)}</small></div>
            <ChevronRight size={17}/>
          </button>;
        })}
      </section>}
    <div className="st-section"><h2>课后巩固<sup>{tasks.data?.items.length}</sup></h2></div>
    {!tasks.data ? <Pending {...tasks}/> : !tasks.data.items.length ? <small>本节暂无练习</small> :
      <section className="st-journal-mats">
        {tasks.data.items.slice(0,PAGE_SIZE).map(item=>
          <button key={item.recipientId} type="button"
            onClick={()=>go({page:item.status==='graded'?'reviews':'answer',recipientId:item.recipientId})}>
            <span className="st-journal-task"><NotebookPen size={22}/></span>
            <div><strong>{item.title}</strong><small>{item.count} 题 · {item.returned?'待订正':item.status==='graded'?
              '已批改':item.status==='submitted'?'待批改':item.expired?'已截止':'待提交'}</small></div>
            <ChevronRight size={17}/>
          </button>)}
      </section>}
    <div className="mj-tools">
      <button type="button" onClick={()=>go({page:'materials',library:'course',...context})}>课堂资料<ChevronRight size={16}/></button>
      <button type="button" onClick={()=>go({page:'papers',...context})}>本节作业<ChevronRight size={16}/></button>
    </div>
  </>;
}

function JournalEntry({auth,go,route,back,onAppearance}:Props & {route:Route & {lessonId:string}}) {
  const {lessonId}=route;
  const {lesson,accept,offline,error,reload,failed}=useLessons(auth,lessonId);
  const {write,saving}=useMutation(auth);
  const [duration,showDuration]=useState(false);
  const [failure,tell]=useState('');
  if (!lesson) return <div className="mp-page mj-page">
    <PaperTop title="小结详情" back={back}/><Pending error={error} reload={reload}/>
  </div>;
  const {saved,score,recap,questions,rounds}=lesson.activity;
  const group=selected(lesson,route.groupId);
  const context={groupId:group.id,lessonId};
  const minutes=lesson.endedAt?Math.floor((Date.parse(lesson.endedAt)-Date.parse(lesson.startedAt))/60000):null;
  const answers=rounds.filter(r=>r.kind==='quiz').flatMap(r=>r.responses
    .filter(response=>response.answer).map(response=>({prompt:r.prompt,response})));
  function bookmark() {
    tell('');
    write<Lesson>('/lessons/interact',{action:'bookmark',lessonId,saved:!saved},accept,
      reason=>{if(!failed(reason))tell(errorText(reason));});
  }
  return <div className="mp-page mj-page st-journal-entry" data-version={lesson.version}>
    <PaperTop title="小结详情" back={back} disabled={saving} right={
      <button className="st-filter" type="button" aria-label={saved?'已收藏，取消收藏笔记':'收藏笔记'}
        aria-pressed={saved} disabled={saving || offline} onClick={bookmark}>
        <Bookmark size={15} fill={saved?'currentColor':'none'}/>{saved?'已收藏':'收藏'}
      </button>}/>
    {(failure || offline) && <p className="mat-error" role="alert">{failure || '连接已中断，正在重连'}</p>}
    <header className="st-record">
      <div><em><BookOpen size={16}/>{lecture(group)}</em>
        <button type="button" aria-label={duration?'显示我的考勤':'显示课堂时长'} onClick={()=>showDuration(!duration)}>
          <small>{duration?(minutes===null?'进行中':minutes?minutes+' 分钟':'不足 1 分钟'):
            <>{lesson.status==='present' && <Check size={14}/>}{attendance(lesson.status)}</>}
            {!!score && <b>{interaction(score)} 分</b>}</small>
        </button>
      </div>
      <h1>{title(group)}</h1>
      <small><Clock3 size={14}/><time dateTime={lesson.startedAt}>{dateTime(lesson.startedAt)}</time>
        {group.room && <><MapPin size={14}/>{group.room}</>}</small>
      <span className="st-note-flag" data-on={saved} aria-hidden="true"/>
    </header>
    <section className="st-notes">
      <h2><PenLine size={17}/>课堂要点</h2>
      {recap?<ol>{recap.summary.split(/\r?\n/).filter(line=>line.trim()).map((line,i)=>
        <li key={i}><i>{i+1}</i><p>{line}</p></li>)}</ol>:<small>老师还未发布小结</small>}
      <button type="button" onClick={()=>go({page:'agent',groupId:group.id,
        q:'围绕《'+title(group)+'》的核心知识点，帮我出 1 道自测巩固题'})}>
        <span className="letter-pet pose-headset" aria-hidden="true"/>小铃，考我一题<ChevronRight size={17}/>
      </button>
    </section>
    <JournalResources {...{auth,go,...context}}/>
    {!!answers.length && <>
      <div className="st-section"><h2>我的快答</h2></div>
      {answers.map(({prompt,response})=><article className="st-journal-answer" key={response.id}>
        <h3><MessageCircle size={17}/>{prompt}</h3><p>{response.answer}</p>
      </article>)}
    </>}
    {!!questions.length && <>
      <div className="st-section"><h2>课堂答疑</h2></div>
      {questions.map(q=><article className="mj-question" key={q.id}>
        <h3>{q.body}</h3><small>{q.votes} 人同问 · {q.resolved?'课堂已讲':'课后跟进'}</small>
      </article>)}
    </>}
    <div className="mj-tools">
      <small>{group.name} · {group.groupName}{lesson.kind && ' · '+lesson.kind} · 已到 {lesson.present}/{lesson.total}</small>
      <button type="button" onClick={()=>go({page:'lesson',lessonId,lessonTool:'recap'})}>查看课堂记录<ChevronRight size={16}/></button>
      <button type="button" onClick={()=>go({page:'research',researchTab:'ask',...context})}>课后答疑<ChevronRight size={16}/></button>
      <button type="button" onClick={()=>go({page:'agent',kind:'outline',...context})}>小铃回顾本课<ChevronRight size={16}/></button>
      <button type="button" onClick={reload}><RefreshCw size={16}/>刷新</button>
      <AppearanceLink onAppearance={onAppearance}/>
    </div>
  </div>;
}

export function MobileSummaries(props:Props) {
  const {lessonId}=props.route;
  return lessonId?<JournalEntry key={lessonId} {...props} route={{...props.route,lessonId}}/>:<JournalList {...props}/>;
}
