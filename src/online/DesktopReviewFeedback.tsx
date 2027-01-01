import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Check, ChevronLeft, ChevronRight, Grip,
  History, RefreshCw, SwatchBook, Undo2, X } from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import { SeriesRC } from '../components/mobile/QuestionDiagram';
import type { Controls } from './auth';
import type { ReviewAttempt, ReviewDetail, ReviewQuestion, ReviewRecord } from './grade-api';
import type { StudentTasks } from './paper-api';
import { ReviewAnswer, ReviewRecordView } from './ReviewPhoto';
import { extensionQuestions, kinds } from './student-paper';
import { type Navigate, type Route, useAcademic } from './study';
import { localDeadline } from './teacher-paper';
import './desktop-review-feedback.css';

type Props = {
  data: ReviewDetail; auth: Controls; route: Route; go: Navigate; back: () => void;
  onAppearance?: () => void; reload: () => void; expired: boolean;
  attemptIdx: number; setAttempt: (i: number) => void; index: number; jump: (i: number) => void;
  setPaperRail: (compact: boolean) => void;
};

const pad = (n: number) => String(n + 1).padStart(2, '0');
const number = (n: number) => '第 ' + (n + 1) + ' 题';
const released = (r?: ReviewRecord) => r?.state === 'published' || r?.state === 'corrected';
function date(iso: string, year = false) {
  const raw = localDeadline(iso);
  return (year ? raw.slice(0, 4) + ' 年 ' : '') + Number(raw.slice(5,7)) + ' 月 ' +
    Number(raw.slice(8,10)) + ' 日 ' + raw.slice(11);
}

function adjustedChoice(q: ReviewQuestion, attempt: ReviewAttempt, record?: ReviewRecord) {
  if (q.kind!=='choice' || !released(record) || !record?.revealAnswers || !q.answer) return false;
  const awarded=record.marks.find(m=>m.questionId===q.id)?.points;
  const selected=attempt.answers.find(a=>a.questionId===q.id && !a.part && !a.extension);
  return awarded!=null && (selected?.body===q.answer ? awarded<q.points : awarded>0);
}

function outcome(q: ReviewQuestion, attempt: ReviewAttempt, record?: ReviewRecord) {
  const points = record?.marks.find(m=>m.questionId === q.id)?.points;
  if (!released(record) || points == null) return '';
  if (q.kind === 'text') return '已批阅';
  if (adjustedChoice(q,attempt,record)) return points+' / '+q.points+' 分';
  return points === q.points ? '正确' : !points ? '答错' : '部分得分';
}

function QuestionList({ questions, attempt, record, open }: {
  questions: ReviewQuestion[]; attempt: ReviewAttempt; record?: ReviewRecord; open: (n: number) => void;
}) {
  return <div className="pdfb-list">{questions.map((q,n)=>{
    const result = outcome(q,attempt,record);
    return <button type="button" key={q.id} aria-label={number(n)} onClick={()=>open(n)}>
      <b>{pad(n)}</b><span>{kinds[q.kind]}</span>
      <strong data-result={result}>{result==='正确'?<Check/>:result==='答错'?<X/>:null}{result}</strong><ChevronRight/>
    </button>;
  })}</div>;
}

function AnswerCard({p,record,open,dismiss}: {
  p: Props; record?: ReviewRecord; open: (n:number)=>void; dismiss: ()=>void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const node=ref.current!;
    node.showModal();
    return ()=>node.close();
  },[]);
  return <dialog className="pdfb-dialog" ref={ref} aria-label="答题卡"
    onCancel={e=>{e.preventDefault();dismiss();}} onClick={e=>{if(e.target===e.currentTarget)dismiss();}}>
    <div className="pdfb-line"><h2>答题卡</h2><button type="button" aria-label="关闭" onClick={dismiss}><X/></button></div>
    <QuestionList questions={p.data.questions} attempt={p.data.attempts[p.attemptIdx]} {...{record,open}}/>
  </dialog>;
}

function AttemptTabs({p}: {p: Props}) {
  const {attemptIdx,setAttempt,data:{attempts}}=p;
  const active=useRef<HTMLButtonElement>(null);
  useLayoutEffect(()=>{
    active.current?.scrollIntoView({inline:'nearest',block:'nearest'});
  },[attemptIdx]);
  if(attempts.length<2) return null;
  return <div className="pdfb-attempts" role="group" aria-label="交卷记录">
    {attempts.map((item,n)=><button type="button" key={item.submissionId} ref={n===attemptIdx?active:undefined}
      aria-pressed={n===attemptIdx} onClick={()=>setAttempt(n)}>第 {item.attempt} 次答卷</button>)}
  </div>;
}

function ReturnNote({attempt,expired}: {attempt: ReviewAttempt;expired:boolean}) {
  const first=attempt.history.find(r=>r.state==='returned');
  const current=attempt.history.at(-1);
  if(!first || current?.state!=='returned') return null;
  return <div className="pdfb-note">
    <p>退回原因　{first.reason}</p>
    {current!==first && <p>延期原因　{current.reason}</p>}
    {current.feedback && <p>{current.feedback}</p>}
    {current.returnUntil && <small>{expired?'订正已截止':'订正截止'}　{date(current.returnUntil,true)}（北京时间）</small>}
  </div>;
}

function ReadAnswer({p,attempt,q,standard}: {
  p: Props; attempt: ReviewAttempt; q: ReviewQuestion; standard?: string;
}) {
  const choice=q.kind==='choice';
  const answer=attempt.answers.find(a=>a.questionId===q.id && !a.part && !a.extension);
  const adjusted=adjustedChoice(q,attempt,attempt.history.at(-1));
  return <>
    {q.diagram==='rc' && <SeriesRC/>}
    {choice && <div className="pdfb-options">{q.options.map((opt,i)=>{
      const selected=opt===answer?.body;
      const key=!!standard && standard===opt;
      return <div key={i} data-mark={key?'key':selected && standard && !adjusted?'wrong':selected?'selected':undefined}>
        <b>{String.fromCharCode(65+i)}</b><span>{opt}</span>
        {key?<strong>{adjusted ? (selected?'我的选择 · 标准答案':'标准答案') :
          <><Check/>{selected?'我的选择 · 正确':'正确答案'}</>}</strong>:
          selected && <strong>{standard && !adjusted && <X/>}我的选择</strong>}
      </div>;
    })}</div>}
    {(!choice || !answer || !q.options.includes(answer.body) || !!answer.fileIds.length || !!q.parts.length) &&
      <div className="pdfb-answer"><small>我的作答</small>
        <ReviewAnswer auth={p.auth} recipientId={p.data.row.recipientId} question={q} attempt={attempt}/>
      </div>}
  </>;
}

function AnswerDetail({p,attempt,record,ask}: {
  p: Props; attempt: ReviewAttempt; record?: ReviewRecord; ask?: ()=>void;
}) {
  const {auth,index,jump,go,data:{row,questions,attempts},attemptIdx}=p;
  const {recipientId,groupId}=row;
  const q=questions[index];
  const previous=attempts[attemptIdx-1];
  const priorComment=previous?.history.at(-1)?.marks.find(m=>m.questionId===q.id)?.comment;
  const mark=record?.marks.find(m=>m.questionId===q.id);
  const result=outcome(q,attempt,record);
  // A key can be open for a later submission while this historical answer is still returned.
  const standard=released(record) && record?.revealAnswers ? q.answer : undefined;
  const history=attempt.history.filter(r=>released(r)||r.state==='returned');
  const source=useAcademic<StudentTasks>(auth,'/papers/tasks',{groupId},row.source==='materials');
  const title=source.data?.items.find(item=>item.recipientId===recipientId)?.sourceTitle;
  const selected=useRef<HTMLButtonElement>(null);
  useLayoutEffect(()=>{
    selected.current?.scrollIntoView({block:'nearest',inline:'center'});
  },[index]);
  return <div className="pdfb-panes">
    <section>
      <div className="pdfb-scroll" key={attempt.submissionId+q.id}>
        <div className="pdfb-question"><b>{pad(index)}</b><h2>{kinds[q.kind]}</h2>
          <strong data-result={result}>{result}</strong></div>
        <h3 data-long={q.prompt.length>100}>{q.prompt}</h3>
        <ReadAnswer {...{p,attempt,q,standard}}/>
      </div>
      <div className="pdfb-pager">
        <button type="button" disabled={!index} onClick={()=>jump(index-1)}><ChevronLeft/>上一题</button>
        <div>{questions.map((item,n)=><button type="button" key={item.id} aria-label={number(n)}
          aria-current={index===n?'step':undefined} ref={index===n?selected:undefined} onClick={()=>jump(n)}>{pad(n)}</button>)}</div>
        <button type="button" disabled={index===questions.length-1} onClick={()=>jump(index+1)}>下一题<ChevronRight/></button>
      </div>
    </section>
    <section>
      <div className="pdfb-scroll" key={attempt.submissionId+q.id}>
        <div className="pdfb-line"><small>{released(record)?'本题解析':record?'老师的订正说明':'提交记录'}</small>
          {released(record) && mark?.points!=null && <b>本题得分　{mark.points} / {q.points}</b>}</div>
        {record?.state==='returned' && <ReturnNote attempt={attempt} expired={p.expired && attemptIdx===attempts.length-1}/>}
        {!record && <h2>等待老师批改</h2>}
        {mark?.comment && <div className="pdfb-comment">
          {mark.comment.split(/\r?\n\s*\r?\n/).map((text,n)=>
            n===0 && text.length<=25 ? <strong key={n}>{text}</strong> :
              <span key={n} data-equation={/^[a-zA-Z]\s*=/.test(text)}>{text}</span>)}
        </div>}
        {standard && <div className="pdfb-standard"><small>标准答案</small><p>{standard}</p></div>}
        {released(record) && !standard && <small>标准答案暂未开放</small>}
        {q.knowledge && <p>知识点　{q.knowledge}</p>}
        {title && <div className="pdfb-material">
          <BookOpen/><span><b>搜索来源资料</b>{title}
            <span>{(['course','school'] as const).map(library=>
              <button type="button" key={library} onClick={()=>go({page:'materials',library,
                groupId:library==='course'?groupId:undefined,q:title.slice(0,60)})}>
                {library==='course'?'课程资料':'学校资料'}<ArrowUpRight/>
              </button>)}</span>
          </span>
        </div>}
        {released(record) && record?.feedback && <p>总评　{record.feedback}</p>}
        {record?.state==='corrected' && <p>更正原因　{record.reason}</p>}
        <small>{attempt.late?'补交':'提交'}于 {date(attempt.submittedAt,true)}　·　{row.name}</small>
        {previous && <details className="rv-compare"><summary><History/>对照上次作答</summary>
          <ReviewAnswer {...{auth,recipientId}} attempt={previous} question={q}/>
          {priorComment && <p>上次题评　{priorComment}</p>}
          <ReturnNote attempt={previous} expired={false}/>
        </details>}
        {history.length>1 && <details>
          <summary><History/>历次批阅 · {number(index)}</summary>
          {history.slice(0,-1).reverse().map(r=><ReviewRecordView key={r.revision} value={r} questionId={q.id}
            returnLabel={r===history[0]?'退回原因':'延期原因'}/>)}
        </details>}
      </div>
      {ask && <div className="pdfb-assistant"><BunnyIcon size={44}/><button type="button" className="pdfb-primary"
        aria-label="小铃讲解错题" onClick={ask}>小铃讲解错题</button></div>}
    </section>
  </div>;
}

export function DesktopReviewFeedback(p: Props) {
  const {data:{row,questions,attempts},attemptIdx,index,jump,go,back,onAppearance,route,setPaperRail}=p;
  const {recipientId,groupId}=row;
  const attempt=attempts[attemptIdx];
  const latest=attemptIdx===attempts.length-1;
  const entry=attempt.history.at(-1);
  const record=entry && (released(entry) || entry.state==='returned') ? entry : undefined;
  const graded=released(record);
  const score=graded?record?.score:null;
  const returned=record?.state==='returned';
  const expired=latest && p.expired;
  const [reading,read]=useState(!!route.openMistakes && graded);
  const [card,showCard]=useState(false);
  const initial=useRef(reading);
  const view=reading?'detail':returned?'returned':graded?'result':'waiting';
  const open=(n:number)=>{jump(n);read(true);showCard(false);};
  const firstMiss=questions.findIndex(item=>{
    const value=record?.marks.find(m=>m.questionId===item.id)?.points;
    return value!=null && value<item.points;
  });
  useLayoutEffect(()=>{
    if(initial.current){initial.current=false;jump(Math.max(0,firstMiss));}
  },[firstMiss,jump]);
  useLayoutEffect(()=>{
    if(!reading) return;
    setPaperRail(true);
    return ()=>setPaperRail(false);
  },[reading,setPaperRail]);
  const ask=latest && score!=null && score<row.total && (row.state==='corrected'||row.state==='published') ?
    ()=>go({page:'agent',kind:'explain',groupId,recipientId}) : undefined;
  const images=attempt.answers.reduce((count,a)=>count+(a.extension?0:a.fileIds.length),0);
  const extras=latest && !returned && row.extension ?
    questions.reduce((count,item)=>count+(item.extension?extensionQuestions(item).length:0),0):0;
  const notes=extras>0 && <button type="button" aria-label="去做拓展" className="pdfb-notes"
    onClick={()=>go({page:'answer',recipientId,openNotes:true})}>
    <BookOpen/><b>拓展问答</b><span>选做 · {extras} 问{!graded && ' · 不计分'}</span>
    {graded?<ChevronRight/>:<strong>开始探索<ArrowUpRight/></strong>}
  </button>;
  const title=reading?(graded?'批改详情':'我的作答'):returned?(latest?'等待订正':'历史答卷'):graded?'批阅结果':'提交记录';
  return <div className="pcf-feedback" data-view={view}>
    <header className="pdfb-head">
      <button type="button" onClick={reading?()=>read(false):back} aria-label={reading?'完成':'返回'}>
        <ArrowLeft/>{reading?(graded?'批阅结果':'提交记录'):'我的作业'}</button>
      <span>/</span><b title={reading?row.title:row.course}>{reading?row.title:row.course}</b>
      <span>/</span><strong>{title}</strong>
      {reading && score!=null && <span className="pdfb-total">作业总分 {score} 分</span>}
      {reading && <button type="button" onClick={()=>showCard(true)}><Grip/>答题卡</button>}
      {latest && !returned && !reading && <button type="button" className="pdfb-receipt"
        onClick={route.fromReceipt?back:()=>go({page:'answer',recipientId})}>交卷回执</button>}
      <button type="button" onClick={p.reload} aria-label="重新读取" title="重新读取"><RefreshCw/></button>
      {onAppearance && <button type="button" onClick={onAppearance} aria-label="切换外观" title="切换外观"><SwatchBook/></button>}
    </header>
    <AttemptTabs p={p}/>
    {reading?<AnswerDetail {...{p,attempt,record,ask}}/>:returned?<div className="pdfb-return">
      <div className="pdfb-alert"><Undo2/>{latest?expired?'订正已截止':'老师已退回，原答已保留。':'历史答卷 · 已退回'}</div>
      <h1>{row.title}</h1>
      <div className="pdfb-columns">
        <section><h2>老师的订正说明</h2>
          <ReturnNote {...{attempt,expired}}/>
          <div className="pdfb-actions">
            {latest && !expired && <button type="button" className="pdfb-primary" onClick={()=>go({page:'answer',recipientId})}>
              去订正<ArrowRight/></button>}
            <button type="button" onClick={()=>open(index)}>查看作答</button>
          </div>
        </section>
        <section><div className="pdfb-line"><h2>上次回答</h2><small>只读</small></div>
          <QuestionList {...{questions,attempt,record,open}}/>
        </section>
      </div>
    </div>:graded?<div className="pdfb-result">
      <div className="pdfb-hero">
        <div><b>{record?.state==='corrected'?'成绩已更正':'教师已复核'}</b>
          <h1 data-long={row.title.length>10}>{row.title}</h1></div>
        <div><small>作业总分</small><span><b>{score}</b> / {row.total}</span></div>
      </div>
      <div className="pdfb-columns">
        <section>
          <div className="pdfb-line"><h2>教师评语</h2><small>{record?.reviewer}老师</small></div>
          <div className="pdfb-letter">
            {record?.feedback ? record.feedback.split(/\r?\n\s*\r?\n/).map((line,i)=><p key={i}>{line}</p>):
              <small>老师未填写总评</small>}
            {record?.state==='corrected' && <p>更正原因　{record.reason}</p>}
          </div>
          {notes}
        </section>
        <section>
          <div className="pdfb-line"><h2>我的答卷</h2><small>共 {questions.length} 题</small></div>
          <QuestionList {...{questions,attempt,record,open}}/>
          <button type="button" className="pdfb-primary" onClick={()=>open(0)}>查看完整答卷<ArrowRight/></button>
        </section>
      </div>
    </div>:<>
      <section className="pdfb-wait">
        <div><b><Check/>已提交</b><h1>等待老师批改</h1><h2>{row.title}</h2>
          <small>{date(attempt.submittedAt)}　·　{questions.length} 题{images>0 && '　·　'+images+' 张图片'}</small>
          <div className="pdfb-path"><Check/>已提交<i/><b>2</b>待批改<i/><b>3</b><span>查看成绩</span></div>
          <div className="pdfb-actions"><button type="button" className="pdfb-primary" onClick={()=>open(index)}>查看作答</button>
            <button type="button" onClick={()=>go({page:'papers'})}>返回我的作业<ArrowRight/></button></div>
        </div>
      </section>
      {notes}
    </>}
    {card && <AnswerCard {...{p,record,open}} dismiss={()=>showCard(false)}/>}
  </div>;
}
