import { useEffect } from 'react';
import { ArrowUpRight, BookOpen, Check, X } from 'lucide-react';
import { SeriesRC } from '../components/mobile/QuestionDiagram';
import type { Controls } from './auth';
import type { Group, Run } from './agent-request';
import type { ReviewDetail } from './grade-api';
import { ReviewAnswer } from './ReviewPhoto';
import { useAcademic, type Navigate } from './study';
import { Pending } from './StudyTools';
import './desktop-bell-source.css';

type Props = { auth:Controls; group:Group; go:Navigate; item:Run };

function useSource<T>(auth:Controls, action:string, request:object) {
  const result=useAcademic<T>(auth,action,request);
  const {reload}=result;
  useEffect(()=>{
    const resume=()=>{if(!document.hidden)reload();};
    document.addEventListener('visibilitychange',resume);
    return ()=>document.removeEventListener('visibilitychange',resume);
  },[reload]);
  return result;
}

function Mistakes({auth,group,go,recipientId}:Props & {recipientId:string}) {
  const result=useSource<ReviewDetail>(auth,'/grades/detail',{recipientId});
  if (!result.data) return <Pending {...result}/>;
  const {row,questions,attempts}=result.data;
  const attempt=attempts.at(-1);
  const record=attempt?.history.at(-1);
  // Only the latest, released attempt is available to the student's explanation.
  if (!attempt || !record || row.groupId!==group.id || row.recipientId!==recipientId ||
      row.submissionId!==attempt.submissionId || row.state!==record.state ||
      !['published','corrected'].includes(record.state))
    return <p role="status">当前答卷未开放</p>;
  const mistakes=questions.flatMap((question,index)=>{
    const mark=record.marks.find(m=>m.questionId===question.id);
    if (mark?.points==null || mark.points>=question.points) return [];
    const answer=attempt.answers.find(a=>a.questionId===question.id && !a.part && !a.extension);
    const key=record.revealAnswers ? question.answer : undefined;
    const choice=question.kind==='choice';
    const adjusted=key && (answer?.body===key || mark.points>0);
    return <section key={question.id}>
      <small>{row.title}　·　第 {index+1} 题</small>
      <h2>{question.prompt}</h2>
      {question.diagram==='rc' && <SeriesRC/>}
      {choice && <div className="dbs-options">{question.options.map((option,i)=>{
        const selected=option===answer?.body;
        const standard=!!key && option===key;
        const wrong=selected && !!key && !adjusted;
        return <div key={i} data-mark={standard?'key':wrong?'wrong':selected?'chosen':undefined}>
          <b>{String.fromCharCode(65+i)}</b><span>{option}</span>
          {standard ? <strong>{adjusted ? (selected?'我的选择 · 标准答案':'标准答案') :
            <><Check/>正确答案</>}</strong> : selected && <strong>{wrong && <X/>}我的选择</strong>}
        </div>;
      })}</div>}
      {(!choice || !answer || !question.options.includes(answer.body) || answer.fileIds.length>0 || question.parts.length>0) &&
        <div className="dbs-entry"><small>我的作答</small><ReviewAnswer {...{auth,recipientId,question,attempt}}/></div>}
      {!choice && key && <div className="dbs-entry"><small>标准答案</small><p>{key}</p></div>}
      {!key && <small>标准答案暂未开放</small>}
      {mark.comment && <div className="dbs-entry"><small>教师反馈</small><p>{mark.comment}</p></div>}
    </section>;
  });
  return <div className="dbs-paper">
    <div>{mistakes.length ? mistakes : <p role="status">当前答卷已无失分题</p>}</div>
    <button type="button" onClick={()=>go({page:'reviews',recipientId,groupId:group.id})}>
      <BookOpen/>回到原答卷<ArrowUpRight/>
    </button>
  </div>;
}

function Reading({auth,group,item,materialId}:Props & {materialId:string}) {
  // Recheck the stored reference, including revision and grants. The library's
  // "detail" route would count opening a conversation as a new document read.
  const result=useSource<Run>(auth,'/agent/result',{id:item.id,materialId});
  const current=result.data;
  if (!current) return <Pending {...result}/>;
  if (current.groupId!==group.id || current.source.materialId!==materialId ||
      current.source.revision!==item.source.revision || !current.original)
    return <p role="status">引用内容已变化，请重新选择资料</p>;
  const text=current.original.trim();
  const extract=[...current.prompt.matchAll(/[「“"]([^」”"\n]{2,})[」”"]/g)]
    .map(m=>m[1]).find(value=>text.includes(value));
  const start=extract ? text.indexOf(extract) : -1;
  return <article className="dbs-reading">
    <div>
      <h2>{current.title}</h2>
      {current.label.includes('摘要') && <small>{current.label}</small>}
      <p>{extract ? <>{text.slice(0,start)}<mark>{extract}</mark>{text.slice(start+extract.length)}</> : text}</p>
    </div>
  </article>;
}

export function DesktopBellSource(props:Props) {
  const {item,group}=props;
  const {materialId,recipientId}=item.source;
  if (item.groupId!==group.id) return null;
  return <section className="dbs-source" key={item.id} aria-label={materialId?'引用原文':'原题与作答'}>
    {materialId ? <Reading {...props} materialId={materialId}/> :
      recipientId && <Mistakes {...props} recipientId={recipientId}/>}
  </section>;
}
