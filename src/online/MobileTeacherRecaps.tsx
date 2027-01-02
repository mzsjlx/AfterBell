import { useEffect, useRef, useState } from 'react';
import {useMobileEnd} from './useMobileEnd';
import {useCourseRows} from './desktop-catalog-data';
import {errorText} from './study';
import {
  Award, Check, ChevronDown, ChevronRight, Clock3, Lightbulb, NotebookPen, RefreshCw, ScanSearch, ThumbsUp,
} from 'lucide-react';
import { classKinds } from './activity';
import { lectureTitle as title, pacePercent } from './classroom-summary';
import type { Controls } from './auth';
import { useLessons, type Lesson, type LessonList, type LessonSummary } from './lesson';
import { PaperSheet, PaperTop } from './MobilePaperUI';
import { useAcademic, type Catalog, type Navigate, type Route } from './study';
import { PAGE_SIZE, Pager, Pending } from './StudyTools';
import '../components/mobile/sun-ledger.css';
import './mobile-teacher-recaps.css';

type Props = {auth:Controls; route:Route; go:Navigate; back:()=>void; onAppearance:()=>void};
type Round = Lesson['activity']['rounds'][number];
const dateTime = (iso:string) => new Date(Date.parse(iso)+8*3600000).toISOString().slice(0,16).replace('T',' ');
const byGroup = (item:LessonSummary,id?:string) => item.groups.find(g=>g.id===id) || item.groups[0];
const caption = (item:LessonSummary) => [item.groups.map(g=>g.groupName).join('、'),item.kind].filter(Boolean).join(' · ');
function Diary({auth,route,go,back}:Props) {
  const {groupId,month,kind}=route;
  const catalog=useCourseRows(auth,false,undefined,true);
  const classes=catalog.data?.items.filter(g=>g.status==='approved') ?? [];
  const [items,show]=useState<LessonSummary[]>([]);
  const [total,count]=useState<number>();
  const [busy,wait]=useState(false);
  const [error,report]=useState('');
  const current=useRef<AbortController|null>(null);
  const filter=(values:Partial<Route>)=>go({...route,...values,offset:0},true);
  async function load(offset:number,retain=0) {
    if(current.current)return;
    const ctrl=new AbortController();
    current.current=ctrl;
    wait(true);report('');
    try {
      const batch:LessonSummary[]=[];
      let size=0;
      do {
        const page=await auth.academic<LessonList>('/lessons/list',{
          groupId,history:true,teaching:true,month,kind,offset:offset+batch.length,limit:30,
        },ctrl.signal);
        if (ctrl.signal.aborted) return;
        size=page.total;
        batch.push(...page.items);
        if(!page.items.length) break;
      } while(batch.length<Math.min(size,retain));
      show(old=>Array.from(new Map([...(offset?old:[]),...batch].map(r=>[r.id,r])).values()));
      count(size);
    } catch(e) {if(!ctrl.signal.aborted)report(errorText(e));}
    finally {if(current.current===ctrl){current.current=null;wait(false);}}
  }
  useEffect(()=>{
    show([]);count(undefined);void load(0);
    return ()=>{current.current?.abort();current.current=null;};
  },[groupId,month,kind]);
  const more=total!==undefined && items.length<total;
  // At the end, refresh from the latest session without retaining revoked records.
  const advance=()=>more ? load(items.length) : load(0,items.length);
  useMobileEnd(advance);
  const monthTitle=(value:string)=>Number(value.slice(0,4))+' 年 '+Number(value.slice(5,7))+' 月';
  const activeClass=classes.find(g=>g.id===groupId);
  return <div className="mp-page tr-page tr-library">
    <PaperTop title="课堂复盘" back={back}/>
    <div className="tr-filter-row">
      <label><span>{activeClass?.groupName || (groupId?'当前班级':'全部班级')}</span><ChevronDown size={14}/>
        <select value={groupId || ''} aria-label="按班级筛选" onChange={e=>filter({groupId:e.target.value || undefined,initialGroup:undefined})}>
          <option value="">全部班级</option>
          {classes.map(g=><option key={g.id} value={g.id}>{g.name}　{g.groupName}　{catalog.data?.terms.find(t=>t.id===g.termId)?.name}</option>)}
        </select></label>
      <label><span>{kind || '全部课型'}</span><ChevronDown size={14}/>
        <select aria-label="筛选课型" value={kind || ''} onChange={e=>filter({kind:e.target.value || undefined})}>
          <option value="">全部课型</option>{classKinds.map(k=><option key={k}>{k}</option>)}
        </select></label>
      <label><span>{month?Number(month.slice(5))+' 月':'月份'}</span><ChevronDown size={14}/>
        <input type="month" aria-label="筛选月份" min="2000-01" max="2199-12" value={month || ''}
          onClick={e=>{try{e.currentTarget.showPicker?.();}catch{/* Native input can still open. */}}}
          onChange={e=>filter({month:e.target.value||undefined})}/></label>
    </div>
    {catalog.error && <Pending {...catalog}/>}
    {(groupId || month || kind) && <div className="tr-filters-active">
      <span>{total!=null && total+' 堂课'}</span><button onClick={()=>go({page:'history'},true)}>清除筛选</button>
    </div>}
    <div className="tr-entries">
      {items.map((item,index)=>{
        const [day,time]=dateTime(item.startedAt).split(' ');
        const group=byGroup(item,groupId);
        const first=!index || dateTime(items[index-1].startedAt).slice(0,7)!==day.slice(0,7);
        const names=item.groups.map(g=>g.groupName).join('、');
        return <section key={item.id}>
          {first && <h2>{monthTitle(day)}</h2>}
          <button type="button" aria-label={'查看课堂记录 '+day+' '+time+' '+names+' '+group.name}
            onClick={()=>go({page:'history',groupId:group.id,lessonId:item.id})}>
            <span><b>{group.name}</b>{names!==group.name && <small>{names}</small>}</span>
            <time dateTime={item.startedAt}>{Number(day.slice(5,7))}月{Number(day.slice(8))}日　{time}</time>
          </button>
        </section>;
      })}
      {error?<Pending error={error} reload={advance}/>:busy?<p role="status">正在读取…</p>:
        !items.length && <p>暂无课堂记录</p>}
    </div>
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
  useMobileEnd(reload,!!lesson);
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
