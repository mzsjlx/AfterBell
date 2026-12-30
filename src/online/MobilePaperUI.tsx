import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Check, ChevronRight, FilePenLine, SwatchBook } from 'lucide-react';
import { SoftBackIcon, SoftCloseIcon } from '../components/mobile/MuseIcons';
import { SeriesRC } from '../components/mobile/QuestionDiagram';
import type { Assignment, Paper, TeacherQuestion } from './paper-api';
import { duration, kinds, localDeadline, paperTypes, points, sourceNames, type TeacherProps } from './teacher-paper';
import './mobile-paper.css';

// Same structure as FolioSteps / tf-lead / tf-questions in TeacherHomeFlow.
export function PaperSteps({active,settings}:{active:1|2|3;settings?:()=>void}) {
  return <ol className="mp-steps" aria-label="命题进度">
    {['设置','审题','发放'].map((label,i)=><li key={label} data-done={i+1<active}
      aria-current={i+1===active?'step':undefined}><i>{i+1<active?<Check size={14}/>:i+1}</i>{i===0 && settings ? <button type="button" onClick={settings}>{label}</button> : label}</li>)}
  </ol>;
}

export function PaperTop({title,back,right,subtitle,disabled}:{
  title:string;back:()=>void;right?:ReactNode;subtitle?:string;disabled?:boolean;
}) {
  return <header className="mp-top">
    <button type="button" aria-label="返回" data-trial-back="page" onClick={back} disabled={disabled}>
      <SoftBackIcon size={24}/>
    </button>
    <div><h1>{title}</h1>{subtitle && <small>{subtitle}</small>}</div>
    {right || <span className="mp-balance"/>}
  </header>;
}

export function PaperSummary({eyebrow,title,meta,children,onTitle}:{
  eyebrow:string;title:string;meta:ReactNode;children?:ReactNode;onTitle?:(value:string)=>void;
}) {
  return <section className="mp-summary">
    <small>{eyebrow}</small>
    {onTitle ? <label><input aria-label="任务名称" maxLength={120} placeholder="输入练习名称"
      value={title} onChange={e=>onTitle(e.target.value)}/><FilePenLine size={16}/></label> : <h2>{title}</h2>}
    <p>{meta}</p>{children}
  </section>;
}

export function PaperSheet({title,dismiss,children,kind='',disabled}:{
  title:string;dismiss:()=>void;children:ReactNode;kind?:string;disabled?:boolean;
}) {
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const el=ref.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  return <dialog ref={ref} aria-label={title} className={'mp-sheet mat-body tp-body '+kind}
    onCancel={event=>{event.preventDefault();if(!disabled)dismiss();}}
    onClick={event=>{
      if(!disabled && event.target===event.currentTarget && event.clientY<event.currentTarget.getBoundingClientRect().top) dismiss();
    }}>
    <div className="mp-grip"/>
    <div className="mp-sheet-head"><strong>{title}</strong>
      <button type="button" aria-label="关闭" onClick={dismiss} disabled={disabled}><SoftCloseIcon size={18}/></button>
    </div>
    {children}
  </dialog>;
}

export function AppearanceLink({onAppearance}: Pick<TeacherProps,'onAppearance'>) {
  return onAppearance ? <button className="mp-aux" type="button" onClick={onAppearance}><SwatchBook size={16}/>切换外观</button> : null;
}

export function QuestionBody({q,extension,original=false}:{q:TeacherQuestion;extension:boolean;original?:boolean}) {
  const choice=q.kind==='choice';
  const index=q.options.indexOf(q.answer);
  const answer=choice && index>=0 ? String.fromCharCode(65+index) : q.answer;
  return <>
    <p className="mp-prompt">{q.prompt || '待填写题干'}</p>
    {q.diagram==='rc' && <SeriesRC/>}
    {q.parts.map((part,k)=><p className="mp-part" key={k}>（{k+1}）{part}</p>)}
    {choice && <ol className="mp-options">
      {q.options.map((option,k)=><li key={k} data-correct={index===k && !!answer}>
        <b>{String.fromCharCode(65+k)}</b><span>{option}</span>
      </li>)}
    </ol>}
    <div className="mp-solution" data-empty={!answer}>标准答案：{answer || '待填写'}</div>
    {extension && q.extension && <div className="mp-extra">
      <strong>拓展问答（选做）</strong>
      {q.extension.split(/(?:\r?\n){2,}/).map((part,i)=><p key={i}>{part}</p>)}
    </div>}
    {(original || q.knowledge || q.chapter || q.rubric) && <details className="mp-marking">
      <summary>{q.points} 分 · 评分信息</summary>
      {q.chapter && <p>章节　{q.chapter}</p>}
      {q.knowledge && <p>知识点　{q.knowledge}</p>}
      <p>评分标准　{q.rubric || '未单独设置'}</p>
    </details>}
  </>;
}

export function QuestionHead({q,i,children}:{q:TeacherQuestion;i:number;children?:ReactNode}) {
  return <div className="mp-qhead">
    <strong><b>{String(i+1).padStart(2,'0')}</b>{q.kind==='choice'?'选择题':kinds[q.kind]}</strong>
    {children}
  </div>;
}

export function ReviewQuestions({paper,original=false}:{paper:Paper;original?:boolean}) {
  return <div className="mp-questions" data-original={original}>
    {paper.questions.map((q,i)=><article id={'tp-question-'+q.id} tabIndex={-1} key={q.id}>
      <QuestionHead q={q} i={i}/>
      <QuestionBody q={q} extension={paper.extension} original={original}/>
    </article>)}
  </div>;
}

export function PaperInfoLine({paper}:{paper:Paper}) {
  return <div className="mp-details">
    <strong>第 {paper.revision} 版 · {paper.count} 题 · {points(paper.questions)} 分</strong>
    {paper.focus && <p>命题重点　{paper.focus}</p>}
  </div>;
}

export function Jump({questions}:{questions:TeacherQuestion[]}) {
  return questions.length>=4 ? <select className="mp-jump" aria-label="跳转到题目" value="" onChange={e=>{
    const el=document.getElementById('tp-question-'+e.target.value);
    el?.focus({preventScroll:true});el?.scrollIntoView({block:'start'});
  }}>
    <option value="" disabled>跳题</option>
    {questions.map((q,i)=><option key={q.id} value={q.id}>第 {i+1} 题 · {kinds[q.kind]} · {q.prompt.slice(0,20)}</option>)}
  </select> : null;
}

export function SavedReview({paper,route,edit,choose,go,back,onAppearance}:TeacherProps & {
  paper:Paper;edit:()=>void;choose:()=>void;
}) {
  useEffect(()=>{window.scrollTo(0,0);},[]);
  return <div className="mp-page">
    <PaperTop title="题目与答案过目" back={back} right={<button type="button" className="mp-chip" onClick={edit}>
      <FilePenLine size={15}/>编辑试卷</button>}/>
    <PaperSteps active={2}/>
    <PaperSummary eyebrow={[sourceNames[paper.source],paperTypes[paper.paperType || 'homework'],paper.count+' 题'].join(' · ')}
      title={paper.title} meta={(paper.defaultDueAt?localDeadline(paper.defaultDueAt).replace('T',' ')+' 截止 · ':'')+duration(paper.minutes)}>
      <p>第 {paper.revision} 版 · {paper.assignmentId?'已发放，编辑将另存新版本':'已保存至题库，尚未发放'}</p>
    </PaperSummary>
    <ReviewQuestions paper={paper}/>
    <PaperInfoLine paper={paper}/>
    <div className="mp-tools">
      <button type="button" onClick={back}>返回来源</button><Jump questions={paper.questions}/>
      <AppearanceLink onAppearance={onAppearance}/>
      {!paper.assignmentId && route.agentTab==='draft' && <button type="button" onClick={()=>go({
        page:'agent',agentTab:'approval',groupId:route.groupId,agentVersion:paper.versionId,agentTargets:route.agentTargets,
      },true)}>用小铃预览发放</button>}
    </div>
    <div className="mp-bottom">
      {paper.assignmentId?<button type="button" className="mp-primary"
        onClick={()=>go({page:'issued',assignmentId:paper.assignmentId!})}>查看发放详情</button> :
        <button type="button" className="mp-primary" onClick={choose}>选择发放班级<ChevronRight size={17}/></button>}
    </div>
  </div>;
}

export function IssuedOriginal({data,groupId,back,go,onAppearance}:Pick<TeacherProps,'back'|'go'|'onAppearance'> & {
  data:Assignment;groupId?:string;
}) {
  const {paper,targets}=data;
  const target=targets.find(t=>t.groupId===groupId) || (targets.length===1 ? targets[0] : undefined);
  const group=target ? target.name+(/班$/.test(target.name)?'':' 班') : targets.length+' 个班';
  const times=new Set(targets.map(t=>t.dueAt));
  const due=target?.dueAt || (times.size===1 ? targets[0].dueAt : '');
  useLayoutEffect(()=>{window.scrollTo(0,0);},[]);
  return <div className="mp-page mp-original">
    <PaperTop title={paperTypes[paper.paperType || 'homework']+'原题与答案'} subtitle={group} back={back}/>
    <PaperSummary eyebrow={[group,sourceNames[paper.source],paper.count+' 题'].join(' · ')}
      title={paper.title} meta={(due?localDeadline(due).replace('T',' ')+' 截止':'各班截止时间不同')+' · '+duration(paper.minutes)}/>
    <ReviewQuestions paper={paper} original/>
    <PaperInfoLine paper={paper}/>
    <div className="mp-tools">
      <Jump questions={paper.questions}/>
      <button type="button" onClick={()=>go({page:'compose',paperId:paper.paperId,groupId:groupId || undefined})}>
        打开题库最新版</button>
      <AppearanceLink onAppearance={onAppearance}/>
    </div>
  </div>;
}
