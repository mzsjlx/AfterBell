import { useLayoutEffect, useRef, type ReactNode } from 'react';
import {
  BookOpen, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Columns2, MessageCircle, Undo2,
} from 'lucide-react';
import type { Controls } from './auth';
import type { StudentPaper } from './paper-api';
import type { ReviewDetail } from './grade-api';
import type { DesktopEditorProps } from './DesktopStudentEditor';
import { ReviewPhoto } from './ReviewPhoto';
import { useAcademic } from './study';
import { Pending } from './StudyTools';
import { localDeadline } from './teacher-paper';
import { kinds } from './student-paper';
import './desktop-student-revision.css';

type Previous = { auth:Controls; paper:StudentPaper };
const when = (iso:string) => localDeadline(iso).slice(5).replace('-','月').replace('T','日 ');

// The server reuses the previous answers as editable drafts. Only the frozen submission,
// including its own file IDs, can serve as the student's read-only comparison.
export function ReturnNotice({auth,paper,editor,side}: Previous & {editor?:DesktopEditorProps; side?:boolean}) {
  const result = useAcademic<ReviewDetail>(auth, '/grades/detail', {recipientId:paper.recipientId});
  const {data} = result;
  if (!data) return <Pending {...result}/>;
  const previous = data.attempts.at(-1);
  const records = previous?.history.filter(record=>record.state==='returned') || [];
  const [first] = records;
  const latest = records.at(-1);
  if (data.row.recipientId!==paper.recipientId || !previous || previous.attempt!==paper.attempt ||
      !first || !latest || latest.returnUntil!==paper.deadline) {
    return <p role="alert">答卷或订正期限已更新，请刷新状态。</p>;
  }
  const notice = <>
    <p>{first.reason}</p>
    {latest!==first && <p>延期原因　{latest.reason}</p>}
  </>;
  if (!editor) return <div className="psr-notice">{notice}</div>;
  const {q,part} = editor;
  const entry = previous.answers.find(a=>a.questionId===q.id && a.part===part && !a.extension);
  const comment = first.marks.find(mark=>mark.questionId===q.id)?.comment;
  const feedback = <div className="psr-reason">
    {notice}
    {comment && comment!==first.reason && <p>本题评语　{comment}</p>}
    {first.feedback && first.feedback!==comment && first.feedback!==first.reason && <p>总评　{first.feedback}</p>}
  </div>;
  const frozen = <div className="psr-frozen">
    {entry?.body ? <p>{entry.body}</p> : !entry?.fileIds.length && <small>未作答</small>}
    {!!entry?.fileIds.length && <div className="sp-photos">{entry.fileIds.map((fileId,i)=>
      <div key={fileId}>
        <ReviewPhoto {...{auth,fileId}} number={i+1} recipientId={paper.recipientId} submissionId={previous.submissionId}/>
      </div>)}</div>}
    <small>{when(previous.submittedAt)} 提交</small>
  </div>;
  if (side) return <>
    <h3>上次回答<small>只读</small></h3>
    <div className="psr-summary">{frozen}<small>教师评语</small>{feedback}</div>
  </>;
  return <>
    <section className="psr-comment">
      <h3><MessageCircle/>老师的订正说明</h3>
      {feedback}
    </section>
    <details key={q.id+'/'+part} open className="psr-summary">
      <summary><ClipboardList/>上次作答<ChevronDown/></summary>
      {frozen}
    </details>
  </>;
}

// 4-07. Both layouts retain the same answer session, cursor, attachments and submit guard.
export function DesktopStudentRevision({p,side,switchLayout,requestExit,open,submit,auxiliary,children}: {
  p:DesktopEditorProps; side:boolean; switchLayout:()=>void; requestExit:()=>void; open:()=>void;
  submit:ReactNode; auxiliary:ReactNode; children:ReactNode;
}) {
  const {auth,session:{book:{paper},busy},q,list,index,part,jump,readOnly}=p;
  const current=useRef<HTMLButtonElement>(null);
  const left=useRef<HTMLDivElement>(null);
  const right=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    current.current?.scrollIntoView({block:'nearest',inline:'nearest'});
    left.current?.scrollTo(0,0);
    right.current?.scrollTo(0,0);
  },[q.id,part,side]);
  const title='第 '+(index+1)+' 题';
  const parts=q.prompt.split(/\r?\n[ \t]*\r?\n/);
  const prompt=parts.at(-1);
  const original=<button type="button" onClick={open}><BookOpen/>查看原题</button>;
  const layout=<button type="button" onClick={switchLayout}>
    <Columns2/>{side?'返回订正':'并排对照'}
  </button>;
  const controls=<div className="psr-control">
    <button type="button" aria-label="上一题" title="上一题" disabled={index===0} onClick={()=>jump(list[index-1])}>
      <ChevronLeft/></button>
    <button type="button" aria-label="下一题" title="下一题" disabled={index+1===list.length} onClick={()=>jump(list[index+1])}>
      <ChevronRight/></button>
  </div>;
  return <div className="psr-revision" data-layout={side?'side':'compare'}>
    {side ? <div className="psr-banner">
      <Undo2/><span>{readOnly?'订正已截止':'老师已退回'}，原答已保留。</span>
      <small>{when(paper.deadline)} 订正截止</small>
      {layout}
    </div> : <>
      <div className="psr-title">
        <h2 title={paper.title}>{paper.title}</h2>
        <b>{readOnly?'订正已截止':'待订正'}</b>
        <small>{when(paper.deadline)} 订正截止</small>
      </div>
      <div className="psr-track">
        <div className="psr-index" role="group" aria-label="题号">
          {list.map((item,i)=><button key={item.id} type="button" aria-label={'第 '+(i+1)+' 题'}
            ref={index===i?current:undefined} aria-current={index===i?'step':undefined}
            onClick={()=>jump(item)}>{i+1}</button>)}
        </div>
        {layout}
      </div>
      <div className="psr-question">
        <h3><b>{title}</b>{prompt}</h3>
        {(parts.length>1 || q.diagram) && original}
      </div>
    </>}
    {!!q.parts.length && <div className="psr-parts">
      <div>{q.parts.map((_,n)=><button key={n} type="button" aria-pressed={part===n+1}
        onClick={()=>jump(q,n+1)}>第 {n+1} 小问</button>)}</div>
      <p>{q.parts[part-1]}</p>
    </div>}
    <div className="psr-columns">
      <div className="psr-previous" ref={left}>
        <ReturnNotice key={paper.attempt+'/'+paper.deadline} {...{auth,paper,side}} editor={p}/>
      </div>
      <section className="psr-edit" ref={right} aria-label="本次订正">
        {q.kind==='choice' && <h3>本次订正</h3>}
        {children}
      </section>
    </div>
    <footer className="psr-footer">
      {side && <span>{title}　·　{kinds[q.kind]}</span>}
      {controls}
      {side ? original : auxiliary}
      <div className="psr-submit">
        <button type="button" className="psa-outline" onClick={requestExit} disabled={!!busy}>
          {readOnly?'返回详情':'暂存退出'}
        </button>
        {submit}
      </div>
    </footer>
  </div>;
}
