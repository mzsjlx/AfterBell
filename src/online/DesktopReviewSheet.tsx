import {useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {
  ArrowLeft, ArrowUpRight, BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight,
  ChevronUp, ChevronsLeft, ChevronsRight, Copy, Expand, Maximize2, Minimize2,
  Minus, Plus, RefreshCw, RotateCw, Save, SwatchBook, X, ZoomIn, ZoomOut,
} from 'lucide-react';
import type {Controls} from './auth';
import type {ReviewAttempt, ReviewDetail, ReviewMark, ReviewQuestion, ReviewRecord, ReviewRoster, ReviewRow} from './grade-api';
import {useAcademic, type Navigate, type Route} from './study';
import {Pending} from './StudyTools';
import {kinds, localDeadline, paperTypes} from './teacher-paper';
import {extensionQuestions} from './student-paper';
import {ReviewAnswer, ReviewRecordView, reviewLabel} from './ReviewPhoto';
import {SeriesRC} from '../components/mobile/QuestionDiagram';
import {desktopReviewRows} from './DesktopReviewInbox';
import './desktop-review-sheet.css';
import './desktop-review-revisions.css';

type SheetProps = {
  data:ReviewDetail; auth:Controls; route:Route; go:Navigate; back:()=>void; onAppearance?:()=>void;
  leave?:string; attemptIdx:number; setAttempt:(n:number)=>void; index:number; jump:(n:number)=>void;
  marks:ReviewMark[]; edit:(patch:Partial<ReviewMark>)=>void; total:number; feedback:string; comment:(v:string)=>void;
  dirty:boolean; saving:boolean; editable:boolean; stale:boolean; pending:boolean; canCheck:boolean;
  mode:'normal'|'correct'|'return'|'extend'; reason:string; until:string; error:string; reset:()=>void; notice:ReactNode;
  editor:ReactNode; assistant:ReactNode; historyPanel:ReactNode; decision:ReactNode;
  cancelReturn:()=>void; submitReturn:()=>void; setReason:(s:string)=>void; setUntil:(s:string)=>void;
  startReturn:()=>void; draft:()=>void; precheck:()=>void; confirm:(after?:()=>void)=>void;
  restore:(record:ReviewRecord)=>void;
};

const pad=(n:number)=>String(n).padStart(2,'0');
const questionName=(i:number)=>'第 '+(i+1)+' 题';
const shortTime=(iso:string)=>localDeadline(iso).slice(5,16).replace('-','月').replace('T','日 ');
const choice=(i:number)=>String.fromCharCode(65+i);
function contentOf(q:ReviewQuestion) {
  const parts=q.prompt.split(/\r?\n[ \t]*\r?\n/);
  const prompt=parts.pop()!;
  const heading=parts.length>1 && parts[0].length<=40 ? parts.shift() : undefined;
  return {parts,prompt,heading};
}

function Questions({p}:{p:SheetProps}) {
  const {data,index,jump}=p;
  const active=useRef<HTMLButtonElement>(null);
  useLayoutEffect(()=>{active.current?.scrollIntoView({block:'nearest',inline:'nearest'});},[index]);
  return <div role="group" aria-label="题号" className="pcr-numbers">
    {data.questions.map((q,i)=><button type="button" key={q.id} ref={i===index?active:undefined}
      aria-current={i===index?'step':undefined} aria-label={questionName(i)}
      onClick={()=>jump(i)}>{i+1}</button>)}
  </div>;
}
function Pager({p}:{p:SheetProps}) {
  const {index,jump,data:{questions}}=p;
  return <div className="pcr-pager">
    <button type="button" disabled={!index} onClick={()=>jump(index-1)}><ChevronLeft/>上一题</button>
    <span>{index+1} / {questions.length}</span>
    <button type="button" disabled={index+1===questions.length} onClick={()=>jump(index+1)}>下一题<ChevronRight/></button>
  </div>;
}

function Reference({q}:{q:ReviewQuestion}) {
  return <div className="pcr-reference">
    {q.answer && <><b>参考要点</b><p>{q.answer}</p></>}
    {q.rubric && <><b>评分标准</b><p>{q.rubric}</p></>}
    {q.knowledge && <small>知识点　{q.knowledge}</small>}
  </div>;
}

// Read the frozen teacher-visible question version, never a later edit in the bank.
function Original({p}:{p:SheetProps}) {
  const [small,collapse]=useState(true);
  const {data:{row,questions},index}=p;
  const q=questions[index];
  const {parts,prompt,heading}=contentOf(q);
  const extra=q.extension && extensionQuestions(q);
  return <div className="pcr-original">
    <div className="pcr-meta">
      <h2>{row.title}</h2>
      <small>{paperTypes[row.paperType || 'homework']} · {questions.length} 题　·　{shortTime(row.dueAt)} 截止
        {row.minutes!=null && (row.minutes?'　·　'+row.minutes+' 分钟':'　·　不限时')}</small>
    </div>
    <div className="pcr-original-grid" data-small={small}>
      <div className="pcr-directory">
        <button type="button" aria-label={small?'展开题目目录':'收起题目目录'} onClick={()=>collapse(!small)}>
          {small?<ChevronsRight/>:<ChevronsLeft/>}{!small && '题目目录'}</button>
        <Questions p={p}/>
      </div>
      <div className="pcr-material" key={q.id}>
        {parts.length?<><small>阅读材料</small>
          <article>{heading && <h2>{heading}</h2>}{parts.map((part,i)=><p key={i}>{part}</p>)}</article>
          {q.kind==='text' && <div className="pcr-art" aria-hidden="true"/>}
        </>:<><small>原题</small><h2>{prompt}</h2></>}
        {q.diagram==='rc' && <SeriesRC/>}
        {q.options.map((option,i)=><p key={i}>{choice(i)}　{option}</p>)}
        {q.parts.map((part,i)=><p key={i}>（{i+1}）{part}</p>)}
      </div>
      <section>
        <div key={q.id} className="pcr-scroll">
          <h2>{pad(index+1)}　{kinds[q.kind]}</h2>
          {!!parts.length && <h3>{prompt}</h3>}
          <Reference q={q}/>
          {extra && <details open><summary>选做拓展　·　{extra.length} 问</summary>
            {extra.map((item,i)=><p key={i}><b>{pad(i+1)}</b>{item}</p>)}</details>}
        </div>
        <Pager p={p}/>
      </section>
    </div>
  </div>;
}

function Photo({p,attempt,fileId,number,open}:{p:SheetProps;attempt:ReviewAttempt;fileId:string;number:number;
  open?:(id:string)=>void}) {
  const result=useAcademic<Blob>(p.auth,'/grades/photo',{
    recipientId:p.data.row.recipientId,submissionId:attempt.submissionId,fileId,
  });
  const [url,setUrl]=useState('');
  useEffect(()=>{
    if (!result.data) return;
    const src=URL.createObjectURL(result.data);
    setUrl(src);
    return ()=>URL.revokeObjectURL(src);
  },[result.data]);
  if (!url) return <Pending {...result}/>;
  const image=<img src={url} draggable={false} alt={'答题图片 '+number}/>;
  return open?<button type="button" className="pcr-image" aria-label={'放大附件 '+number} onClick={()=>open(fileId)}>
    {image}<ZoomIn/></button>:image;
}
function fileList(q:ReviewQuestion,attempt:ReviewAttempt) {
  return attempt.answers.filter(d=>d.questionId===q.id && !d.extension).sort((a,b)=>a.part-b.part).flatMap(d=>d.fileIds);
}

function Viewer({p,attempt,id,close,open}:{
  p:SheetProps;attempt:ReviewAttempt;id:string;close:()=>void;open:(id:string)=>void;
}) {
  const {row,questions}=p.data;
  const files=fileList(questions[p.index],attempt);
  const n=files.indexOf(id);
  const [zoom,scale]=useState(100);
  const [turn,rotate]=useState(0);
  const canvas=useRef<HTMLDivElement>(null);
  const drag=useRef<{x:number;y:number}|undefined>(undefined);
  useEffect(()=>{
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape') close();};
    window.addEventListener('keydown',escape);
    return ()=>window.removeEventListener('keydown',escape);
  },[close]);
  useLayoutEffect(()=>{
    const node=canvas.current;
    if (node) {
      node.scrollLeft=(node.scrollWidth-node.clientWidth)/2;
      node.scrollTop=(node.scrollHeight-node.clientHeight)/2;
    }
  },[turn,zoom]);
  return <div className="pcr-viewer">
    <button type="button" aria-label={'返回第 '+(p.index+1)+' 题'} onClick={close}><ArrowLeft/>回到第 {p.index+1} 题</button>
    <div className="pcr-line"><b>{row.student}　/　答卷附件</b>
      <button type="button" aria-label="上一张" disabled={n<=0} onClick={()=>open(files[n-1])}><ChevronLeft/></button>
      <span>{n+1} / {files.length}</span>
      <button type="button" aria-label="下一张" disabled={n+1>=files.length} onClick={()=>open(files[n+1])}><ChevronRight/></button>
    </div>
    <div ref={canvas} className="pcr-photo-canvas" onPointerDown={e=>{
      const target=e.currentTarget;
      drag.current={x:e.clientX+target.scrollLeft,y:e.clientY+target.scrollTop};
      target.setPointerCapture(e.pointerId);
    }} onPointerMove={e=>{
      if (!drag.current) return;
      e.currentTarget.scrollLeft=drag.current.x-e.clientX;
      e.currentTarget.scrollTop=drag.current.y-e.clientY;
    }} onLostPointerCapture={()=>{drag.current=undefined;}}>
      <div style={{width:zoom+'%',height:zoom+'%'}}>
        <div className="pcr-scaled" data-turned={turn%180!==0} style={{transform:'rotate('+turn+'deg)'}}>
          <Photo p={p} attempt={attempt} fileId={id} number={n+1}/>
        </div>
      </div>
    </div>
    <div className="pcr-zoom">
      <button type="button" aria-label="缩小" disabled={zoom<=50} onClick={()=>scale(zoom-25)}><ZoomOut/></button>
      <span>{zoom}%</span>
      <button type="button" aria-label="放大" disabled={zoom>=300} onClick={()=>scale(zoom+25)}><ZoomIn/></button>
      <button type="button" onClick={()=>rotate((turn+90)%360)}><RotateCw/>旋转 90°</button>
      <button type="button" onClick={()=>{scale(100);rotate(0);}}><Expand/>适合窗口</button>
    </div>
  </div>;
}

function AnswerBlock({p,i,attempt,open,original}:{p:SheetProps;i:number;attempt:ReviewAttempt;
  open:(id:string)=>void;original:()=>void}) {
  const {data:{questions},index}=p;
  const q=questions[i];
  const {parts,prompt}=contentOf(q);
  const files=fileList(q,attempt);
  const answers=attempt.answers.filter(a=>a.questionId===q.id && !a.extension);
  const body=answers[0]?.body;
  const mark=p.editable?p.marks[i]:attempt.history.at(-1)?.marks.find(m=>m.questionId===q.id);
  const graded=mark?.points;
  const objective=q.kind!=='text' && !q.parts.length;
  const correct=graded===q.points;
  return <section className="pcr-block" data-selected={i===index}
    onClick={event=>{
      if (i!==index && !(event.target as Element).closest('button') && !window.getSelection()?.toString()) p.jump(i);
    }}>
    <div className="pcr-line">
      <button type="button" className="pcr-qtitle" onClick={()=>p.jump(i)}>
        <b>{pad(i+1)}</b>{kinds[q.kind]}{i!==index && <small>切到本题</small>}</button>
      {parts.length>0 && <button type="button" onClick={original}>阅读材料<ArrowUpRight/></button>}
      {objective && graded!=null && <strong data-right={correct}>{correct?<Check/>:<X/>}
        {correct?'正确':graded?'部分得分':'错误'}</strong>}
    </div>
    <h3>{prompt}</h3>
    {q.diagram==='rc' && <SeriesRC/>}
    {!!q.options.length && <div className="pcr-options">
      {q.options.map((option,n)=>{
        const expected=q.answer===option;
        const chosen=body===option;
        return <div key={n} data-expected={expected} data-wrong={chosen && !expected}>
          <b>{choice(n)}</b><span>{option}</span>
          {chosen && <small>{expected?<Check/>:<X/>}学生作答</small>}
          {expected && <small><Check/>正确答案</small>}
        </div>;
      })}
      {!body && <small>未选答案</small>}
    </div>}
    {q.kind==='blank' && !q.parts.length && <div className="pcr-blank">
      <span>学生作答　<b>{body || '未填写文字'}</b></span><span>参考答案　<b>{q.answer}</b></span>
    </div>}
    {q.kind==='text' && <small className="pcr-tag">学生作答</small>}
    {(q.parts.length?q.parts.map((_,k)=>k+1):[0]).map(part=>{
      const answer=answers.find(a=>a.part===part);
      return <div key={part}>
        {part>0 && <b>（{part}）{q.parts[part-1]}</b>}
        {(q.kind==='text' || !!part) && <p className="pcr-body-text">{answer?.body || (!answer?.fileIds.length && '未作答')}</p>}
        {answer?.fileIds.map(id=><Photo key={id} {...{p,attempt,open}} fileId={id} number={files.indexOf(id)+1}/>)}
      </div>;
    })}
    {q.kind==='text' && !parts.length?<Reference q={q}/>:
      (!!q.rubric || !!q.knowledge || q.kind==='text') && <details><summary>参考要点</summary><Reference q={q}/></details>}
    {!!parts.length && q.kind==='text' && <div className="pcr-reading-end">
      <div className="pcr-art"/><button type="button" onClick={original}>对照原文<ArrowUpRight/></button>
    </div>}
  </section>;
}

function Feedback({p,large,toggle}:{p:SheetProps;large:boolean;toggle:()=>void}) {
  const {comment,feedback,saving}=p;
  return <label className="pcr-feedback">
    <span className="pcr-line"><strong>{large?'教师评语':'评语或订正说明'}</strong>
      <small>{large?'发布后学生可见':'选填'}</small>
      <button type="button" aria-label={large?'收起评语':'展开评语'} title={large?'收起评语':'展开评语'} onClick={toggle}>
        {large?<Minimize2/>:<Maximize2/>}</button>
    </span>
    <textarea aria-label="总评" placeholder="写下评语或订正说明…" value={feedback} maxLength={2000}
      disabled={saving} onChange={e=>comment(e.target.value)}/>
  </label>;
}

function Scoring({p,next,large,toggle}:{p:SheetProps;next?:()=>void;large:boolean;toggle:()=>void}) {
  const {data:{questions,attempts,row},index,total,marks,saving,dirty,canCheck}=p;
  const mark=marks[index];
  const q=questions[index];
  const label=questionName(index);
  const active=mark.points??0;
  const history=attempts.at(-1)!.history;
  const saved=history.at(-1);
  const estimate=history.find(h=>h.state==='ai'||h.state==='objective');
  const baseline=estimate??saved;
  const prior=attempts[p.attemptIdx-1]?.history.find(r=>r.state==='returned');
  const [menu,show]=useState(false);
  const popup=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if (!menu) return;
    function outside(event:PointerEvent) { if (!popup.current?.contains(event.target as Node)) show(false); }
    function escape(event:KeyboardEvent) { if(event.key==='Escape') show(false); }
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[menu]);
  function adjust(delta:number) {
    p.edit({points:Math.max(0,Math.min(q.points,+(active+delta).toFixed(2)))});
  }
  function confirm(after?:()=>void) {
    show(false);
    p.confirm(after);
  }
  return <>
    <div className="pcr-score-top pcr-line">
      <h2>{prior?'复核订正':'批阅'}</h2>
      {dirty && <small>● 未确认</small>}
      {canCheck && !dirty && <button type="button" disabled={saving} onClick={p.precheck}>客观题初核</button>}
      <button type="button" disabled={saving} onClick={p.draft} aria-label="保存批阅草稿" title="保存批阅草稿">
        <Save/>保存草稿</button>
    </div>
    <div className="pcr-score-body">
      {prior && !baseline && <div className="pcr-base pcr-line"><b>上次暂记</b>
        <strong>{prior.score==null?'未评分':prior.score+' 分'}</strong></div>}
      {baseline && <div className="pcr-base">
        <div className="pcr-line"><b>{reviewLabel[baseline.state]}</b>
          {baseline.score!=null && <strong>{baseline.score} 分</strong>}</div>
        {!large && baseline.feedback && <p>{baseline.feedback}</p>}
      </div>}
      <div className="pcr-total">
        <div className="pcr-line"><b>教师总分{large && <small>　调整{label}</small>}</b>
          {baseline && baseline.score!=null && baseline.score!==total && <button type="button"
            onClick={()=>p.restore(baseline)} disabled={saving} title="恢复各题分数，保留当前评语">恢复 {baseline.score} 分</button>}
        </div>
        <div className="pcr-stepper">
          <button type="button" aria-label="本题减一分" disabled={saving || active<=0} onClick={()=>adjust(-1)}><Minus/></button>
          <output aria-label="教师总分">{total}<small> / {row.total}</small></output>
          <button type="button" aria-label="本题加一分" disabled={saving || active>=q.points} onClick={()=>adjust(1)}><Plus/></button>
        </div>
      </div>
      {!large && <fieldset disabled={saving} className="pcr-per-question">
        <div className="pcr-line">
          <label>{label}
            <input type="number" aria-label={label+'得分'} min="0" max={q.points} step="0.01" value={mark.points??''}
              placeholder="得分" onChange={e=>p.edit({points:e.target.value===''?null:+e.target.value})}/>
            / {q.points}</label>
          <button type="button" aria-pressed={mark.points===q.points} onClick={()=>p.edit({points:q.points})}>全对</button>
          <button type="button" aria-pressed={mark.points===0} onClick={()=>p.edit({points:0})}>零分</button>
        </div>
        <textarea key={q.id} rows={1} maxLength={1000} aria-label={label+'评语'} placeholder="本题评语"
          value={mark.comment} onChange={e=>p.edit({comment:e.target.value})}/>
      </fieldset>}
      <Feedback {...{p,large,toggle}}/>
    </div>
    <div className="pcr-actions">
      <button type="button" className="pcr-outline" disabled={saving} onClick={p.startReturn}>退回订正</button>
      <div className="pcr-action-popup" ref={popup}>
        <button type="button" className="pcr-solid" disabled={saving} aria-expanded={menu} onClick={()=>show(!menu)}>
          确认批阅{menu?<ChevronUp/>:<ChevronDown/>}</button>
        {menu && <div>
          <button type="button" onClick={()=>confirm()}>确认评分</button>
          <button type="button" onClick={()=>confirm(p.back)}>确认并返回名单</button>
          <button type="button" disabled={!next} onClick={()=>confirm(next)}>确认并批下一份<ArrowLeft className="pcr-forward"/></button>
        </div>}
      </div>
    </div>
  </>;
}

// PC06-D. The server checks recipient, submission and revision once more on confirmation.
function ReturnDialog({p}:{p:SheetProps}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const {row}=p.data;
  useLayoutEffect(()=>{
    const node=dialog.current!;
    node.showModal();
    return ()=>node.close();
  },[]);
  return <dialog aria-label="退回订正" className="pcr-return" ref={dialog}
    onCancel={event=>{event.preventDefault();if (!p.saving) p.cancelReturn();}}>
    <div className="pcr-line"><h2>退回订正</h2>
      <button type="button" aria-label="关闭" disabled={p.saving} onClick={p.cancelReturn}><X/></button>
    </div>
    <div className="pcr-recipient"><b>{row.student}</b>　{row.number}　·　{row.name}</div>
    <p>{row.title}</p>
    <label className="pcr-reason">
      <span className="pcr-line"><b>订正说明</b><small>学生可见</small></span>
      <textarea aria-label="退回原因" disabled={p.saving} maxLength={500} value={p.reason}
        onChange={event=>p.setReason(event.target.value)} placeholder="写下需要订正的题目和原因" autoFocus/>
    </label>
    <label className="pcr-line"><span>订正截止 <small>北京时间</small></span>
      <input type="datetime-local" aria-label="订正截止时间" value={p.until} disabled={p.saving}
        onChange={event=>p.setUntil(event.target.value)}/>
    </label>
    <small>{p.marks.some(m=>m.points!==null)?'本次暂记 '+p.total+' 分，':''}等待重新提交。</small>
    {p.error && <p role="alert" className="pcr-err">{p.error}</p>}
    <footer>
      <button type="button" className="pcr-outline" disabled={p.saving} onClick={p.cancelReturn}>继续批阅</button>
      <button type="button" className="pcr-solid" disabled={p.saving} onClick={p.submitReturn}>确认退回</button>
    </footer>
  </dialog>;
}

// Compare the immediately preceding attempt to the selected attempt, never to a different student's answer.
function RevisionPair({p,previous,attempt,open,original}:{p:SheetProps;previous:ReviewAttempt;
  attempt:ReviewAttempt;open:(id:string)=>void;original:()=>void}) {
  const q=p.data.questions[p.index];
  const {parts,prompt}=contentOf(q);
  const returned=previous.history.find(r=>r.state==='returned');
  const returnedMark=returned?.marks.find(m=>m.questionId===q.id);
  const files=fileList(q,attempt);
  const count=q.parts.length?q.parts.map((_,n)=>n+1):[0];
  return <section className="pcr-block pcr-comparison" aria-label="重交版本对照">
    <div className="pcr-line">
      <strong className="pcr-qtitle"><b>{pad(p.index+1)}</b>　{kinds[q.kind]}</strong>
      {parts.length>0 && <button type="button" onClick={original}>阅读材料<ArrowUpRight/></button>}
    </div>
    <h3>{prompt}</h3>
    {q.diagram==='rc' && <SeriesRC/>}
    {!!q.options.length && <div>{q.options.map((option,i)=><p key={i}>{choice(i)}. {option}</p>)}</div>}
    <div className="pcr-pair">
      <section aria-label="上次作答">
        <div className="pcr-line"><b>{previous.attempt===1?'初次提交':'上次提交'}</b><small>{shortTime(previous.submittedAt)}</small></div>
        <ReviewAnswer auth={p.auth} recipientId={p.data.row.recipientId} question={q} attempt={previous}/>
        {returned && <div className="pcr-guidance">
          <b>上次订正说明</b><p>{returned.reason}</p>
          {returnedMark?.comment && <p>本题评语　{returnedMark.comment}</p>}
          {returned.feedback && <p>总评　{returned.feedback}</p>}
          {previous.history.at(-1)!==returned && <small>延期原因　{previous.history.at(-1)?.reason}</small>}
        </div>}
      </section>
      <section aria-label="本次订正">
        <div className="pcr-line"><b>本次订正</b><small>{shortTime(attempt.submittedAt)}</small></div>
        {count.map(part=>{
          const answer=attempt.answers.find(d=>d.part===part && d.questionId===q.id && !d.extension);
          const old=previous.answers.find(d=>d.part===part && d.questionId===q.id && !d.extension);
          const lines=new Set((old?.body || '').split('\n').map(s=>s.trim()));
          return <div key={part}>
            {part>0 && <b>（{part}）{q.parts[part-1]}</b>}
            {answer?.body?<p>{answer.body.split('\n').map((line,j)=><span key={j}>
              {j>0 && '\n'}{line.trim() && !lines.has(line.trim())?<mark>{line}</mark>:line}
            </span>)}</p>:!answer?.fileIds.length && <small>未作答</small>}
            {answer?.fileIds.map(id=><Photo key={id} {...{p,attempt,open}} fileId={id} number={files.indexOf(id)+1}/>)}
          </div>;
        })}
      </section>
    </div>
    {(q.answer || q.rubric || q.knowledge) && <details><summary>查看参考要点</summary><Reference q={q}/></details>}
  </section>;
}

function Superseded({p,attempt}:{p:SheetProps;attempt:ReviewAttempt}) {
  const {row,questions}=p.data;
  const q=questions[p.index];
  const reason=p.mode!=='normal' && p.reason ? ({return:'退回',extend:'延期',correct:'更正'}[p.mode]+'原因　'+p.reason) : '';
  const deadline=['return','extend'].includes(p.mode) && p.until ? '订正截止　'+p.until.replace('T',' ') : '';
  const notes=p.marks.map((m,i)=>questionName(i)+'　'+(m.points==null?'未评分':m.points+' 分')+(m.comment?'　'+m.comment:''));
  const copy=[...notes,p.feedback,reason,deadline].filter(Boolean).join('\n');
  async function copyComment() {
    try {
      await navigator.clipboard.writeText(copy);
      p.auth.notify('已复制评语');
    } catch { p.auth.notify('请选中页面中的评语复制'); }
  }
  return <div className="pcr-stale">
    <div role="alert" className="pcr-line"><strong>{p.error || '答卷已有更新，当前评分仍保留在本页。'}</strong>
      <button type="button" onClick={p.reset}>查看新版<ChevronRight/></button></div>
    <div className="pcr-stale-cols">
      <section>
        <h2>{questionName(p.index)} · {kinds[q.kind]}</h2>
        <div><h3>{q.prompt}</h3>
          <ReviewAnswer auth={p.auth} recipientId={row.recipientId} attempt={attempt} question={q}/>
        </div>
        <Questions p={p}/>
      </section>
      <section><h2>本次批阅　<small>旧版本</small></h2>
        <div>
          {row.score!=null && <p>{reviewLabel[row.state]}　{row.score} 分</p>}
          <p>教师总分　{p.total} 分</p>
          <textarea aria-label="总评" readOnly value={p.feedback}/>
          {reason && <p>{reason}</p>}{deadline && <p>{deadline}</p>}
          {notes.map((note,n)=><p key={p.marks[n].questionId}>{note}</p>)}
          <button type="button" disabled={!copy} onClick={copyComment}>复制评语<Copy/></button>
        </div>
      </section>
    </div>
    <div className="pcr-line">
      <button type="button" className="pcr-outline" onClick={p.back}>放弃旧稿并返回</button>
      <button type="button" className="pcr-solid" disabled>无法确认旧版本</button>
    </div>
  </div>;
}


export function DesktopReviewSheet(p:SheetProps) {
  const {data:{row,questions,attempts},route,index,attemptIdx,auth,go,back,saving,editable,pending,stale}=p;
  const attempt=attempts[attemptIdx];
  const record=attempt.history.at(-1);
  const previous=attempts[attemptIdx-1];
  const q=questions[index];
  const [original,showOriginal]=useState(false);
  const [large,expand]=useState(false);
  const [photo,view]=useState<string>();
  const body=useRef<HTMLDivElement>(null);
  const people=route.reviewPeople || route.desktopPeople;
  const {data:roster}=useAcademic<ReviewRoster>(auth,'/grades/roster',{
    groupId:route.groupId || (people ? undefined : row.groupId),
    assignmentId:route.assignmentId || (people ? undefined : row.assignmentId),
  });
  const list=desktopReviewRows(roster?.items||[],route).filter(item=>item.submissionId);
  const pos=list.findIndex(item=>item.recipientId===row.recipientId);
  const next=pos<0?undefined:list.slice(pos+1).find(item=>['none','draft','ai','objective'].includes(item.state));
  function move(item:ReviewRow) {
    go({...route,recipientId:item.recipientId},true);
  }
  useLayoutEffect(()=>{
    body.current?.scrollTo(0,0);
    view(id=>id && fileList(questions[index],attempts[attemptIdx]).includes(id)?id:undefined);
  },[index,attemptIdx,questions,attempts]);
  useEffect(()=>{
    if(p.error) expand(false);
    if(stale) showOriginal(false);
  },[p.error,stale]);
  const open=()=>showOriginal(true);
  const returning=pending && p.mode==='return';
  const showScore=pending && (p.mode==='normal' || returning);
  const [compare,setCompare]=useState(true);
  const number=questionName(index);
  const status=record?reviewLabel[record.state]:'待过目';
  const prompt=contentOf(q);
  const old=attemptIdx!==attempts.length-1;
  const openNext=next?()=>move(next):undefined;
  return <div className="sp-stack pcr-sheet" data-large={large && showScore} data-paper-leave={p.leave}>
    <header className="pc-head sp-header pcr-sheet-head">
      <button type="button" disabled={saving} aria-label={original?'返回答卷':'返回名单'}
        onClick={original?()=>showOriginal(false):back}>
        <ArrowLeft/>{original?'返回答卷':'返回名单'}
      </button>
      <div title={row.name+' · '+row.title}>{row.name}　/　<strong>{row.title}</strong></div>
      {original?<b>原题与答案　·　只读</b>:<>
        <small>{stale?row.student+'　·　'+row.number:status}</small>
        {!stale && <button type="button" disabled={saving} aria-label="刷新答卷" title="刷新答卷" onClick={p.reset}><RefreshCw/></button>}
        {!stale && <button type="button" className="pcr-original-btn" onClick={open}><BookOpen/>查看原题</button>}
      </>}
      <button type="button" aria-label="切换外观" title="切换外观" onClick={p.onAppearance}><SwatchBook/></button>
    </header>
    {stale?<Superseded {...{p,attempt}}/>:original?<Original p={p}/>:<>
      {returning && <ReturnDialog p={p}/>}
      {p.error && showScore && !returning && <div className="pcr-err" role="alert">{p.error}</div>}
      <div className="pcr-columns-sheet">
        <div className="pcr-submission">
          <div className="pcr-reader-head">
            <div className="pcr-line">
              <h2>{row.student}</h2><span>{row.number}</span>
              <small>{shortTime(attempt.submittedAt)} {previous?'重交':attempt.late?'补交':'提交'}</small>
              {pos>=0 && <div className="pcr-students">
                <button type="button" aria-label="上一份" disabled={!pos || saving} onClick={()=>move(list[pos-1])}><ChevronLeft/></button>
                {route.kind==='pending'?'待过目':'答卷'}　{pos+1} / {list.length}
                <button type="button" aria-label="下一份" disabled={pos+1>=list.length || saving} onClick={()=>move(list[pos+1])}><ChevronRight/></button>
              </div>}
            </div>
            {attempts.length>1 && <div className="pcr-attempts" role="group" aria-label="交卷记录">
              {attempts.map((a,i)=><button key={a.submissionId} type="button" aria-pressed={attemptIdx===i}
                onClick={()=>p.setAttempt(i)} disabled={saving}>第 {a.attempt} 次答卷</button>)}
            </div>}
            <div className="pcr-line pcr-track">
              <b>题号</b><Questions p={p}/>
              {previous && <button className="pcr-switch" type="button" role="switch" aria-checked={compare}
                onClick={()=>{setCompare(!compare);view(undefined);body.current?.scrollTo(0,0);}}>对照上次作答<span/></button>}
              <button type="button" aria-label="上一题" disabled={!index} onClick={()=>p.jump(index-1)}><ChevronLeft/></button>
              <button type="button" aria-label="下一题" disabled={index+1===questions.length}
                onClick={()=>p.jump(index+1)}><ChevronRight/></button>
            </div>
          </div>
          {photo && fileList(q,attempt).includes(photo)?
            <Viewer key={photo} p={p} attempt={attempt} id={photo} open={view} close={()=>view(undefined)}/>:
            <div className="pcr-script" ref={body} key={attempt.submissionId+q.id}>
              {previous && compare ? <RevisionPair {...{p,previous,attempt}} open={view} original={open}/> :
              <AnswerBlock p={p} i={index} attempt={attempt} open={view} original={open}/>}
              {!previous && q.kind!=='text' && !prompt.parts.length && questions[index+1] && questions[index+1].kind!=='text' &&
                <AnswerBlock p={p} i={index+1} attempt={attempt} open={id=>{p.jump(index+1);view(id);}} original={()=>{p.jump(index+1);open();}}/>}
              {p.historyPanel}
            </div>}
        </div>
        <section className="pcr-grading" aria-label="教师批阅">
          {showScore?<Scoring {...{p,large}} toggle={()=>expand(!large)} next={openNext}/>:
          <div className="pcr-decision" data-mode={p.mode}>
            <h2>{old?'历史答卷':p.mode==='correct'?'更正成绩':p.mode==='extend'?'延长订正时间':status}</h2>
            <div className="pcr-release">
              <div className="pcr-line"><span>第 {attempt.attempt} 次答卷</span>
                {record?.score!=null && <strong>{editable?p.total:record.score} / {row.total} 分</strong>}</div>
              {!old && record?.state==='confirmed' && <small>尚未发布，学生暂时看不到成绩</small>}
            </div>
            <b>{number}　{q.points} 分</b>
            {p.notice}
            {!editable && record && <ReviewRecordView value={record} questionId={q.id}/>}
            {editable && p.editor}
            {p.decision}
          </div>}
          {!large && <div className="pcr-tools">
            {p.assistant}
            {editable && <span>已评 {p.marks.filter(m=>m.points!==null).length} / {questions.length} 题</span>}
          </div>}
        </section>
      </div>
    </>}
  </div>;
}
