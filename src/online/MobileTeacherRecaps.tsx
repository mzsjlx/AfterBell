import { useState } from 'react';
import {
  Award, Check, ChevronDown, ChevronRight, Clock3, Lightbulb, NotebookPen, RefreshCw, ScanSearch, ThumbsUp,
} from 'lucide-react';
import { classKinds } from './activity';
import { lectureTitle as title, pacePercent } from './classroom-summary';
import type { Controls } from './auth';
import { useLessons, type Lesson, type LessonList, type LessonSummary } from './lesson';
import { AppearanceLink, PaperSheet, PaperTop } from './MobilePaperUI';
import { useAcademic, type Catalog, type Navigate, type Route } from './study';
import { PAGE_SIZE, Pager, Pending } from './StudyTools';
import '../components/mobile/sun-ledger.css';
import './mobile-teacher-recaps.css';

type Props = {auth:Controls; route:Route; go:Navigate; back:()=>void; onAppearance:()=>void};
type Round = Lesson['activity']['rounds'][number];
const dateTime = (iso:string) => new Date(Date.parse(iso)+8*3600000).toISOString().slice(0,16).replace('T',' ');
const byGroup = (item:LessonSummary,id?:string) => item.groups.find(g=>g.id===id) || item.groups[0];
const caption = (item:LessonSummary) => [item.groups.map(g=>g.groupName).join('、'),item.kind].filter(Boolean).join(' · ');
const kinds = ['讲授课','习题课','实验课',...classKinds.filter(k=>!['讲授课','习题课','实验课'].includes(k))];

function Diary({auth,route,go,back,onAppearance}:Props) {
  const {groupId,month,kind,offset,limit=PAGE_SIZE}=route;
  const [selecting,open]=useState(false);
  const [termId,term]=useState(route.termId);
  const [start,page]=useState(0);
  const groups=useAcademic<Catalog>(auth,'catalog',{termId,offset:start,limit:100},selecting || !!groupId);
  const records=useAcademic<LessonList>(auth,'/lessons/list',{groupId,history:true,teaching:true,month,kind,offset,limit});
  const {data}=records;
  const {data:catalog}=groups;
  const filter=(values:Partial<Route>)=>go({...route,...values,offset:0},true);
  const groupName=groupId && (catalog?.items.find(g=>g.id===groupId)?.groupName ||
    data?.items[0]?.groups.find(g=>g.id===groupId)?.groupName || '当前教学班');
  const clear=()=>{open(false);term(undefined);page(0);go({page:'history'},true);};
  const choose=(id?:string)=>{open(false);filter({groupId:id,termId:catalog?.termId ?? undefined});};
  return <div className="mp-page tr-page tg-page">
    <PaperTop title="课堂复盘" back={back}/>
    <div className="tg-reading">
      <div className="tg-archive">
        <button type="button" onClick={()=>open(true)}><span>{groupName || '全部班级'}</span><ChevronDown size={16}/></button>
        <h1>教学手记</h1>
        {data && <p>{data.total} 堂课 <span>·</span> {data.unresolvedCount ? data.unresolvedCount+' 个疑问待跟进':
          data.handCount+' 次互动'}{month && ' · '+month}</p>}
      </div>
      <nav className="tg-tabs tg-types" aria-label="课堂类型">
        {['全部',...kinds].map((label,i)=>{
          const value=i?label:undefined;
          return <button type="button" key={label} aria-pressed={kind===value} onClick={()=>filter({kind:value})}>
            {label}{kind===value && <i/>}
          </button>;
        })}
      </nav>
      {!data ? <Pending {...records}/> : <>
        {!data.total && <div className="tg-empty"><NotebookPen size={28}/>暂无课堂记录
          {(month || kind || groupId) && <button type="button" onClick={clear}>查看全部</button>}
        </div>}
        <div className="tg-diary">
          {data.items.map(item=>{
            const [day,time]=dateTime(item.startedAt).split(' ');
            const group=byGroup(item,groupId);
            return <button key={item.id} type="button" aria-label={'查看课堂记录 '+day+' '+time+' '+caption(item)+' '+title(group)}
              onClick={()=>go({page:'history',groupId:group.id,lessonId:item.id})}>
              <time aria-label={dateTime(item.startedAt)} dateTime={item.startedAt}>
                <small>{day.slice(0,7)}</small><b>{day.slice(-2)}</b>{time}
              </time>
              <span>
                <small>{caption(item)}</small><strong>{title(group)}</strong>
                <span>{item.present}/{item.total} 到课 <em/>
                  {item.unresolved ? <b>{item.unresolved} 个待跟进</b> :
                    item.pacePercent==null?'暂无反馈':item.pacePercent+'% 同频'}
                </span>
              </span>
              <ChevronRight size={16}/>
            </button>;
          })}
        </div>
        <Pager {...{route,go}} total={data.total}/>
      </>}
      <div className="tr-tools">
        <select aria-label="筛选课型" value={kind || ''} onChange={e=>filter({kind:e.target.value || undefined})}>
          <option value="">全部课型</option>
          {kinds.map(k=><option key={k}>{k}</option>)}
        </select>
        {(kind || groupId || month) && <button type="button" onClick={clear}>清除筛选</button>}
        <button type="button" onClick={records.reload}><RefreshCw size={16}/>刷新</button>
        <AppearanceLink onAppearance={onAppearance}/>
      </div>
    </div>
    {selecting && <PaperSheet title="按班级筛选" kind="tr-filters" dismiss={()=>open(false)}>
      <label>筛选月份<input type="month" aria-label="筛选月份" min="2000-01" max="2199-12" value={month || ''}
        onChange={e=>filter({month:e.target.value || undefined})}/></label>
      {!catalog ? <Pending {...groups}/> : <>
        <label>查找学期的班级<select value={termId || catalog.termId || ''} aria-label="查找学期的班级"
          onChange={e=>{term(e.target.value || undefined);page(0);}}>
          {!catalog.termId && <option value="">选择学期</option>}
          {catalog.terms.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
        </select></label>
        <div role="group" aria-label="筛选教学班">
          <button type="button" aria-pressed={!groupId} onClick={()=>choose()}>全部班级{!groupId && <Check size={17}/>}</button>
          {catalog.items.filter(g=>g.status==='approved').map(g=>
            <button key={g.id} type="button" aria-pressed={groupId===g.id} onClick={()=>choose(g.id)}>
              {g.name} · {g.groupName}{groupId===g.id && <Check size={17}/>}
            </button>)}
        </div>
        {catalog.total>100 && <div className="tr-tools">
          <button type="button" disabled={!start} onClick={()=>page(start-100)}>上一组</button>
          <button type="button" disabled={start+100>=catalog.total} onClick={()=>page(start+100)}>下一组</button>
        </div>}
      </>}
    </PaperSheet>}
  </div>;
}

function Face({name}:{name:string}) {
  return <i className="tg-face" data-tint={name.charCodeAt(0)%4}>{name.slice(-1)}</i>;
}

function Questions({rounds,round,select}:{rounds:Round[];round?:Round;select:(id:string)=>void}) {
  if (!round) return <div className="tg-empty"><NotebookPen size={28}/>本堂未发起随堂快问</div>;
  return <div className="tg-responses">
    {rounds.length>1 && <select aria-label="选择快问轮次" value={round.id} onChange={e=>select(e.target.value)}>
      {rounds.map((q,i)=><option key={q.id} value={q.id}>第 {i+1} 轮　{q.prompt}</option>)}
    </select>}
    <section>
      <b>随堂快问 <small>{round.count} 份作答</small></b>
      <h3>{round.prompt}</h3>
    </section>
    {round.responses.filter(a=>a.status!=='withdrawn').map(a=>
      <article key={a.id}>
        <Face name={a.name}/>
        <div><b>{a.name}</b><p>{a.answer}</p>
          {(a.label || !!a.points) && <small>{a.label}{a.points>0?' +'+a.points:a.points || ''}</small>}
        </div>
      </article>)}
  </div>;
}

// Only use the teacher's saved paragraphs when they are explicitly labelled.
// For free-form summaries the complete text stays available alongside the classroom counts.
function Insights({lesson,analyse,pace}:{lesson:Lesson;analyse:()=>void;pace:number|null}) {
  const {questions,rounds,recap}=lesson.activity;
  const pending=questions.filter(q=>!q.resolved);
  const answers=rounds.reduce((n,r)=>n+(r.kind==='quiz'?r.count:0),0);
  const sections=[
    [ThumbsUp,'课堂亮点','全班到课 '+lesson.present+'/'+lesson.total+' 人'+(pace==null?'':'，同频度 '+pace+'%')+'。随堂快问收到 '+answers+' 份作答。'],
    [ScanSearch,'薄弱卡点',pending.length?pending.length+' 个疑问待跟进。'+pending[0].body:
      questions.length?'本节 '+questions.length+' 个疑问已讲解。':'本节暂无课堂疑问。'],
    [Lightbulb,'下节建议',pending.length?'课前回顾未解疑问，再用一道快问确认理解。':
      answers?'结合快问原文选取不同解法，邀请同学对照讲解。':'用一道随堂快问了解学生掌握情况。'],
  ] as const;
  const published=recap?.summary.match(/^课堂亮点[：:]\s*([\s\S]+?)\n薄弱卡点[：:]\s*([\s\S]+?)\n下节建议[：:]\s*([\s\S]+)$/);
  if (!recap) return <div className="tg-empty"><NotebookPen size={28}/>尚未生成 AI 复盘
    <button type="button" onClick={analyse}>生成 AI 复盘</button>
  </div>;
  return <div className="tg-insights">
    {sections.map(([Icon,label,body],i)=><section key={label}>
      <i><Icon size={18}/></i><div><h3>{label}</h3><p>{published?.[i+1] || body}</p></div>
    </section>)}
    <div>
      {lesson.recapUpdatedAt && <time>更新于 {dateTime(lesson.recapUpdatedAt)}</time>}
      <button type="button" onClick={analyse}><RefreshCw size={14}/>重新分析</button>
    </div>
    {!published && <details><summary>已发布小结</summary><p>{recap.summary}</p></details>}
  </div>;
}

function RecordEntry({auth,route,back,go,onAppearance,lessonId}:Props & {lessonId:string}) {
  const {lesson,reload,error,offline}=useLessons(auth,lessonId);
  const [tab,change]=useState('ai');
  const [selected,select]=useState('');
  if (!lesson) return <div className="mp-page tr-page">
    <PaperTop title="复盘详情" back={back}/><Pending error={error} reload={reload}/>
  </div>;
  const group=byGroup(lesson,route.groupId);
  const context={lessonId,groupId:group.id};
  const {rounds,questions,feedback}=lesson.activity;
  const quizzes=rounds.filter(r=>r.kind==='quiz');
  const quiz=quizzes.find(r=>r.id===selected) || quizzes.at(-1);
  const hands=rounds.filter(r=>r.kind==='hand').flatMap(r=>r.responses.filter(a=>a.status!=='withdrawn'));
  const pace=pacePercent(feedback);
  const minutes=lesson.endedAt?Math.floor((Date.parse(lesson.endedAt)-Date.parse(lesson.startedAt))/60000):null;
  const tabs=[['ai','AI 复盘',null],['quiz','快问',quiz?.count || 0],
    ['hand','互动',hands.length],['doubts','疑问',questions.length]] as const;
  return <div className="mp-page tr-page tg-page tr-record">
    <PaperTop title="复盘详情" back={back}/>
    <div className="tg-reading tg-detail">
      <div className="tr-review">
        {(offline || error) && <p role="alert" className="mat-error">{error || '连接已中断，正在重连'}</p>}
        <section className="tg-heading">
          <span>{caption(lesson)}</span>
          <h1>{title(group)}</h1>
          <small><Clock3 size={14}/>{dateTime(lesson.startedAt)} · {minutes===null?'上课中':minutes?minutes+' 分钟':'不足 1 分钟'}</small>
          <div className="tg-facts">
            <div><b>{lesson.present}<sub>/{lesson.total}</sub></b>到课</div>
            <div><b>{hands.length}<sub> 次</sub></b>互动</div>
            <div><b>{pace==null?<small>暂无反馈</small>:<>{pace}<sub>%</sub></>}</b>同频</div>
          </div>
        </section>
        <nav className="tg-tabs tg-overview">
          {tabs.map(([key,label,count])=><button type="button" key={key} aria-pressed={key===tab} onClick={()=>change(key)}>
            {label}{count!==null && <small>{count}</small>}{tab===key && <i/>}
          </button>)}
        </nav>
        <div className="tg-segment" key={tab}>
          {tab==='ai' && <Insights lesson={lesson} pace={pace}
            analyse={()=>go({page:'agent',kind:'outline',...context})}/>}
          {tab==='quiz' && <Questions rounds={quizzes} round={quiz} select={select}/>}
          {tab==='hand' && (!hands.length ? <div className="tg-empty"><Award size={22}/>本堂暂无互动记录</div>:
            <div className="tg-interactions">
              <h3><Award size={19}/>抢答互动<span>合计 {hands.reduce((n,a)=>n+a.points,0)} 分</span></h3>
              {hands.map(a=><article key={a.id}>
                <Face name={a.name}/><div><b>{a.name}</b><small>
                  {a.status==='confirmed'?'已确认':a.status==='approved'?'已批准':'已举手'}{a.label && ' · '+a.label}
                </small></div>
                {!!a.points && <strong>{a.points>0?'+':''}{a.points} <small>分</small></strong>}
              </article>)}
            </div>)}
          {tab==='doubts' && (!questions.length?<div className="tg-empty"><NotebookPen size={28}/>本堂暂无课堂疑问</div>:
            <div className="tg-doubts">{questions.map(q=>
              <article key={q.id}>
                <b>{q.votes}<small>同问</small></b>
                <div><h3>{q.body}</h3><p>{q.author}
                  <span data-pending={!q.resolved}>{q.resolved?<><Check size={14}/>课堂已讲</>:<><Clock3 size={13}/>课后跟进</>}</span>
                </p></div>
              </article>)}</div>)}
        </div>
      </div>
      <div className="tr-tools">
        <button type="button" onClick={()=>go({page:'lesson',lessonTool:'recap',...context})}>
          进入课堂记录<ChevronRight size={16}/></button>
        <button type="button" onClick={()=>go({page:'research',researchTab:'questions',...context})}>课后答疑</button>
        <button type="button" onClick={reload}><RefreshCw size={16}/>刷新</button>
        <AppearanceLink onAppearance={onAppearance}/>
      </div>
    </div>
    <footer className="tg-recap-foot mp-bottom">
      <button type="button" className="tg-primary" onClick={()=>go({page:'compose',...context})}>
        <NotebookPen size={17}/>基于本讲生成课后巩固
      </button>
    </footer>
  </div>;
}

export function MobileTeacherRecaps(props:Props) {
  const {lessonId}=props.route;
  return lessonId?<RecordEntry key={lessonId} {...props} lessonId={lessonId}/>:<Diary {...props}/>;
}
