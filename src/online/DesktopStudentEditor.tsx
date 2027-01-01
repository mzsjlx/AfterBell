import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft, ArrowRight, BookOpen, Check, ChevronLeft, ChevronRight, ChevronsLeft,
  CloudOff, Flag, Grip, ImageIcon, LockKeyhole, Maximize, Minimize, Pencil, Rabbit, RefreshCw, SwatchBook, X,
} from 'lucide-react';
import type { Controls } from './auth';
import type { PaperQuestion } from './paper-api';
import type { SolveActions } from './MobileSolve';
import { Conflicts, Photos, SaveStatus } from './StudentPaperEditor';
import { SeriesRC } from '../components/mobile/QuestionDiagram';
import { extensionQuestions, field, keyOf, kinds, partsOf, readDraft, type Draft, type PaperSession } from './student-paper';
import { DesktopStudentRevision } from './DesktopStudentRevision';
import bell from './bell.svg';
import './desktop-student-editor.css';

type Props = SolveActions & {
  session: PaperSession; auth: Controls; extension: boolean; readOnly: boolean;
  q: PaperQuestion; list: PaperQuestion[]; part: number; draft: Draft; index: number;
  jump: (q: PaperQuestion, n?: number) => void;
};
export type DesktopEditorProps = Props;
type Row = {
  question: PaperQuestion; number: number; entries: Draft[]; missed: number[]; photos: number;
  pending: boolean; flagged: boolean;
};
const pad = (n: number) => String(n).padStart(2,'0');
const name = (n: number) => '第 '+n+' 题';
const types = Object.keys(kinds) as PaperQuestion['kind'][];
const letter = (i:number)=>String.fromCharCode(65+i);

function Modal({label,close,children}: {label:string;close:()=>void;children:ReactNode}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} aria-label={label} className="psa-modal" onCancel={e=>{e.preventDefault();close();}}>
    <button type="button" aria-label="关闭" onClick={close}><X/></button>
    {children}
  </dialog>;
}

// Only use the text attached to this version. The teacher's source library is private.
function passage(q:PaperQuestion) {
  const parts=q.prompt.split(/\r?\n[ \t]*\r?\n/);
  const hasArticle=parts.length>1;
  const prompt=hasArticle ? parts.pop()! : q.prompt;
  const title=parts.length>1 && parts[0].length<=40 ? parts.shift() : undefined;
  return {title,parts:hasArticle?parts:[],prompt,hasArticle};
}
function Source({q,excerpt=false,full=false}: {q:PaperQuestion; excerpt?:boolean;full?:boolean}) {
  const {title,parts,prompt}=passage(q);
  const course=q.kind==='choice';
  const paragraphs=excerpt && parts.length>3?[parts[0],parts[1],parts.at(-1)!]:parts;
  return <article className="psa-source" data-lecture={course}>
    {course && <small><BookOpen size={19}/>来源资料</small>}
    <div>
      {title && <h2>{title}</h2>}
      {paragraphs.map((para,i)=><p key={i} data-formula={course && para.length<70 && /[=＝]/.test(para)}>
        {excerpt && i===paragraphs.length-1?<mark>{para}</mark>:para}
      </p>)}
      {(!parts.length || full) && <p>{prompt}</p>}
      {full && q.diagram==='rc' && <SeriesRC/>}
      {full && q.options.map((opt,i)=><p key={i}>{letter(i)}. {opt}</p>)}
      {full && q.parts.map((part,i)=><p key={i}>（{i+1}）{part}</p>)}
    </div>
    {!course && parts.length>0 && !excerpt && <div className="psa-art" aria-hidden="true"/>}
  </article>;
}

function AnswerCard({rows,q,visit,toggle,footer}:{
  rows:Row[];q:PaperQuestion;visit:(r:Row)=>void;toggle:()=>void;footer:ReactNode;
}) {
  const answered=rows.filter(r=>!r.missed.length).length;
  const missing=rows.filter(r=>r.missed.length);
  return <section className="psa-map" aria-label="答题卡">
    <div className="psa-row"><h2>答题卡</h2>
      <small>已答 {answered} / {rows.length}</small>
      <button type="button" onClick={toggle} aria-label="收起题卡" title="收起题卡"><ChevronsLeft size={18}/></button>
    </div>
    <progress aria-label="已答题目" max={rows.length} value={answered}/>
    <div className="psa-groups">
      {types.map(kind=>{
        const items=rows.filter(r=>r.question.kind===kind);
        return items.length>0 && <section key={kind}>
          <h3>{kinds[kind]}</h3>
          <div>{items.map(r=><button key={r.question.id} type="button" onClick={()=>visit(r)}
            aria-label={name(r.number)} data-done={!r.missed.length} data-pending={r.pending}
            title={r.pending?'待同步':r.missed.length?'未答':'已答'} aria-current={r.question.id===q.id?'step':undefined}>
            {pad(r.number)}{r.flagged && <Flag size={13}/>}
            {!!r.photos && <small><ImageIcon size={14}/>{r.photos}</small>}
          </button>)}</div>
        </section>;
      })}
    </div>
    <div className="psa-map-end">
      <small>{missing.length?'未答　'+missing.map(r=>pad(r.number)).join('、'):'✓ 已完成全部 '+rows.length+' 题'}</small>
      {footer}
    </div>
  </section>;
}

function Review({p,rows,timed,visit}:{
  p:Props;rows:Row[];timed:boolean;visit:(row:Row)=>void;
}) {
  const {session,auth}=p;
  const {busy,offline,cancelCheck,run,book:{paper}}=session;
  const missed=rows.filter(r=>r.missed.length);
  const pictures=rows.reduce((sum,r)=>sum+r.photos,0);
  const close=()=>{if(!busy) cancelCheck();};
  // Condense consecutive short answers, but keep photos, subquestions and omissions individually addressable.
  const groups:Row[][]=[];
  for (const row of rows) {
    const last=groups.at(-1);
    const compact=(r:Row)=>r.question.kind!=='text' && !r.photos && !r.missed.length && r.entries.length===1;
    if (timed && last && last[0].question.kind===row.question.kind && compact(last[0]) && compact(row)) {
      last.push(row);
    } else groups.push([row]);
  }
  const content=<div className="psa-check">
    <h2>{timed?'交卷检查':'提交前检查'}</h2>
    <p>{timed? (rows.length-missed.length)+' 题已答完，'+pictures+' 张图片已上传。':
      paper.title+'　·　已答 '+(rows.length-missed.length)+' / '+rows.length+' 题'}</p>
    <div className="psa-review-list">
      {timed && <div className="psa-check-head"><b>题型</b><b>已答</b><b>作答摘要</b><b>复查</b></div>}
      {groups.map(group=>{
        const [r]=group;
        const {number:n,question:item,entries,photos,missed:missing}=r;
        if (group.length>1) return <div className="psa-review-item psa-compact" key={item.id}>
          <b>{kinds[item.kind]}</b><span>{group.length} / {group.length}</span>
          <div>{group.map(row=>{
            const body=row.entries[0].body;
            const option=row.question.options.indexOf(body);
            return <button type="button" key={row.question.id} aria-label={name(row.number)} title={name(row.number)}
              onClick={()=>visit(row)} disabled={!!busy}><span>{option>=0?letter(option):body}</span></button>;
          })}</div>
          <button type="button" onClick={()=>visit(r)} disabled={!!busy}>查看<ChevronRight size={17}/></button>
        </div>;
        const answer=item.kind==='choice'?item.options.indexOf(entries[0].body):-1;
        const sample=answer>=0?letter(answer):entries.map(e=>e.body.trim()).filter(Boolean).join(' · ');
        return <div className="psa-review-item" key={item.id} data-missed={!!missing.length}>
          <button type="button" aria-label={name(n)} disabled={!!busy} onClick={()=>visit(r)}>
            <b>{pad(n)}　{kinds[item.kind]}</b>
            {timed && <span>{entries.length-missing.length} / {entries.length}</span>}
            <span>{timed && <span className="psa-sample">{sample}</span>}
              {photos>0 && <small><ImageIcon size={17}/> {photos} 张图片</small>}</span>
            <span>{missing.length?<>{'未作答'}<ChevronRight size={17}/></>:timed?<>查看<ChevronRight size={17}/></>:<><Check size={17}/>已答</>}</span>
          </button>
          {missing.length>0 && item.parts.length>0 && <div className="psa-row">
            {missing.map(k=><button type="button" disabled={!!busy} key={k} onClick={()=>{close();p.jump(item,k);}}>
              {name(n)} · 第 {k} 小问</button>)}
          </div>}
          {timed && entries.filter(d=>d.fileIds.length).map(d=>
            <Photos key={keyOf(d)} draft={d} auth={auth} recipientId={paper.recipientId}/>)}
        </div>;
      })}
    </div>
    <small><LockKeyhole size={14}/> 交卷后不能修改原答，提交时间以服务器回执为准。</small>
    <div className="psa-check-actions">
      {missed.length>0 && <small role="alert">还有 {missed.length} 题未答</small>}
      {offline && <small role="alert">请联网后交卷</small>}
      <button type="button" aria-label="返回作答" className="psa-outline" onClick={close} disabled={!!busy}>返回作答</button>
      <button type="button" aria-label="确认交卷" className={missed.length?'psa-outline':'psa-main'}
        disabled={!!busy || offline} onClick={()=>run('submit')}>{busy?'核对中…':missed.length?'仍然提交':'确认交卷'}</button>
      {!!missed.length && <button type="button" className="psa-main" disabled={!!busy}
        onClick={()=>visit(missed[0])}>去答第 {missed[0].number} 题<ArrowRight size={17}/></button>}
    </div>
  </div>;
  return timed?content:<Modal label="提交前检查" close={close}>{content}</Modal>;
}

// All modes edit the same session address. No additional browser storage or independent submit path.
function Writer({p,focus,toggle,ask,wide}:{p:Props;focus:boolean;toggle:()=>void;ask:ReactNode;wide:boolean}) {
  const {auth,draft,session,readOnly,q,extension}=p;
  const {body,fileIds}=draft;
  const choice=!extension && q.kind==='choice';
  const blank=!extension && q.kind==='blank';
  const label=extension?'拓展作答':blank?'填空作答':'简答作答';
  const split=wide && fileIds.length>0 && !focus && !extension && session.book.paper.paperType!=='exam';
  const photos=<div className="psa-photos" data-populated={!!fileIds.length}>
    {split && <h3>答题图片　{fileIds.length}</h3>}
    <Photos draft={draft} auth={auth} gallery={split} recipientId={session.book.paper.recipientId}
      edit={session.locked || readOnly?undefined:session.edit}/>
  </div>;
  return <div className="psa-writer" data-column={split} data-focus={focus}>
    <div className="psa-box" data-kind={extension?'notes':q.kind}>
      {!choice && !focus && <div className="psa-row">
        <strong><Pencil size={18}/>{extension?'我的想法':session.book.paper.returned?'本次订正':blank?'填入答案':'我的作答'}</strong>
        {!readOnly && !blank && <button type="button" aria-label="专注书写" title="专注书写" onClick={toggle}>
          <Maximize size={18}/>{extension && '专注书写'}</button>}
      </div>}
      {choice ? <div className="psa-options">
        {q.options.map((option,i)=><button key={i} type="button" aria-label={'选项 '+letter(i)}
          aria-pressed={body===option} disabled={session.locked || readOnly}
          onClick={()=>session.edit({...draft,body:body===option?'':option})}>
          <b>{letter(i)}</b><span>{option}</span>{body===option && <Check/>}
        </button>)}
      </div> : readOnly ? <div className="psa-copy">{body || '未填写文字'}</div> :
      <textarea aria-label={label} autoComplete="off" maxLength={30000} value={body} readOnly={session.locked}
        placeholder={extension?'写下你的思路…':'填写答案…'}
        onChange={e=>session.edit({...draft,body:e.target.value})}/>}
      {!split && photos}
      {!readOnly && !choice && <div className="psa-count">
        <small>{body.length} / 30000 字</small>{extension && ask}
      </div>}
    </div>
    {split && photos}
  </div>;
}

function ExitCheck({p,close}:{p:Props;close:()=>void}) {
  const {session,extension,back}=p;
  const [leaving,setLeaving]=useState(false);
  const {offline,busy,dirty}=session;
  const item=session.book.edits.get(keyOf(p.draft)) || [...session.book.edits.values()][0];
  const n=item?session.book.paper.questions.findIndex(q=>q.id===item.questionId)+1:0;
  const acted=useRef(false);
  useEffect(()=>{
    if (!leaving || busy || acted.current) return;
    if (dirty) {setLeaving(false);return;}
    acted.current=true;
    close();
    back?.();
  },[leaving,busy,dirty,back,close]);
  return <Modal label="退出书写" close={close}>
    <div className="psa-exit">
      <h2>{dirty?'还有内容没有保存':'更改已保存'}</h2>
      <p>{dirty?'离开前要保留这次修改吗？':'现在可以安全返回。'}</p>
      {item && <div>
        <small>{name(n)}{extension?'　·　拓展 '+(item.part+1):item.part?'　·　第 '+item.part+' 小问':''}</small>
        <p>{item.body}</p>
        {!!item.fileIds.length && <small>{item.fileIds.length} 张图片</small>}
        {session.book.edits.size>1 && <small>共 {session.book.edits.size} 处更改</small>}
      </div>}
      {dirty && offline && <small>当前离线，未同步内容仅保留在本页。</small>}
      {session.error && <p role="alert">{session.error}</p>}
      <div className="psa-row">
        {dirty && <button type="button" aria-label="放弃并退出" disabled={!!busy || leaving}
          onClick={()=>{
            session.book.edits.forEach(d=>session.resolve(d,false));
            setLeaving(true);
          }}>放弃修改</button>}
        <button type="button" aria-label="暂不退出" onClick={close}>继续写</button>
        <button type="button" aria-label="保存后退出" className="psa-main"
          disabled={!!busy || leaving || (dirty && !session.canSave)}
          onClick={()=>{setLeaving(true); if (dirty) void session.run('save');}}>
          {dirty?'保存并退出':'退出书写'}</button>
      </div>
    </div>
  </Modal>;
}

function NoteSource({p,rows,excerpt,change,open}:{p:Props;rows:Row[];excerpt:boolean;change:()=>void;open:()=>void}) {
  const {q,session,jump}=p;
  const {paper}=session.book;
  const {prompt,hasArticle}=passage(q);
  const byId=new Map(rows.map(row=>[row.question.id,row]));
  const slots=rows.flatMap(r=>r.entries);
  const recorded=slots.filter(d=>{
    const saved=session.book.saved.get(keyOf(d));
    return saved && (saved.body.trim() || saved.fileIds.length);
  }).length;
  return <section className="psa-note-source">
    <div className="psa-row"><h2>{excerpt?'对照原文':'原题'}</h2><small>已记录 {recorded} / {slots.length} 问</small></div>
    <div className="psa-pick">
      {paper.questions.map((question,i)=>{
        const row=byId.get(question.id);
        const state=!row?'无拓展':row.pending?'待同步':row.missed.length?'待答':'已记录';
        return <button type="button" key={question.id} disabled={!row} aria-label={name(i+1)}
          aria-current={q.id===question.id?'step':undefined} data-pending={row?.pending}
          title={state} onClick={()=>jump(question)}>{pad(i+1)}{state==='已记录' && <Check size={14}/>}</button>;
      })}
    </div>
    <div className="psa-article" key={q.id}>
      {hasArticle && <strong>{prompt}</strong>}
      <Source q={q} excerpt={excerpt}/>
      {q.diagram==='rc' && <SeriesRC/>}
      {q.options.map((s,i)=><p key={i}>{letter(i)}. {s}</p>)}
    </div>
    <div className="psa-row">
      <button type="button" onClick={change}><BookOpen size={17}/>{excerpt?'展开原文':'收起原文'}</button>
      <button type="button" onClick={open}>阅读全文<ArrowRight size={16}/></button>
    </div>
  </section>;
}

function Notes({p,focus,excerpt,open,toggle,ask}:{
  p:Props;focus:boolean;excerpt:boolean;open:()=>void;toggle:()=>void;ask:ReactNode;
}) {
  const {q,part,jump,index,list}=p;
  const prompts=extensionQuestions(q);
  const n=p.session.book.paper.questions.indexOf(q)+1;
  const prev=part>0 || index>0;
  const next=part+1<prompts.length || index+1<list.length;
  function move(delta:number) {
    if (prompts[part+delta]!=null) return jump(q,part+delta);
    const target=list[index+delta];
    if (target) jump(target,delta<0 ? extensionQuestions(target).length-1 : 0);
  }
  return <div className="psa-note">
    {focus?<div className="psa-row">
      <b>{name(n)}　/　{q.parts.length?(part?'第 '+part+' 小问':'原题'):'拓展 '+(part+1)}</b>
      <button type="button" onClick={open}><BookOpen size={18}/>查看原题</button>
    </div>:<div className="psa-tabs">
      {prompts.map((_,i)=><button key={i} type="button" aria-pressed={part===i} onClick={()=>jump(q,i)}>
        {q.parts.length?i?'第 '+i+' 小问':'原题':'拓展 '+(i+1)}
      </button>)}
      <small>选做 · 不计分</small>
    </div>}
    <section key={keyOf(p.draft)} className="psa-note-body">
      {q.parts.length>0 && part>0 && <small>{q.extension}</small>}
      <h2>{prompts[part]}</h2>
      <Writer {...{p,focus,toggle,ask}} wide={false}/>
    </section>
    <div className="psa-nav">
      <button type="button" onClick={()=>move(-1)} disabled={!prev} className="psa-outline">
        <ChevronLeft size={18}/>上一问</button>
      {next?<button type="button" onClick={()=>move(1)} className="psa-main">
        下一问<ChevronRight size={18}/></button>:<button type="button" onClick={p.back} className="psa-main">完成书写</button>}
    </div>
  </div>;
}

export function DesktopStudentEditor(p:Props) {
  const {session,auth,extension,q,index,part,list,jump,readOnly,back,ask,history,onAppearance,clock}=p;
  const {busy,book,offline,error,conflicts,dirty,locked,checking,run}=session;
  const {paper}=book;
  const revising=paper.returned && !extension && !paper.receipt;
  const timed=paper.paperType==='exam' && !extension && !readOnly && !revising;
  const [card,setCard]=useState(timed);
  const [focus,setFocus]=useState(false);
  const [excerpt,setExcerpt]=useState(false);
  const [original,showOriginal]=useState(false);
  const [exiting,setExiting]=useState(false);
  const [side,setSide]=useState(false);
  const [flags,setFlags]=useState<Set<string>>(()=>new Set());
  const scroller=useRef<HTMLDivElement>(null);
  const toggle=()=>setFocus(value=>!value);
  const open=()=>showOriginal(true);
  const requestExit=()=>dirty?setExiting(true):back?.();
  useLayoutEffect(()=>{
    scroller.current?.scrollTo(0,0);
    if (focus) scroller.current?.querySelector('textarea')?.focus({preventScroll:true});
  },[q.id,part,focus]);
  useEffect(()=>{
    if(!focus) return;
    const escape=(e:KeyboardEvent)=>{
      if(e.key==='Escape' && !document.querySelector('dialog[open]')) setFocus(false);
    };
    window.addEventListener('keydown',escape);
    return ()=>window.removeEventListener('keydown',escape);
  },[focus]);
  const rows:Row[]=list.map((question,i)=>{
    const entries=partsOf(question,extension).map(n=>readDraft(book,field(question,n,extension)));
    return {question,number:extension?paper.questions.indexOf(question)+1:i+1,entries,
      missed:entries.filter(e=>!e.body.trim() && !e.fileIds.length).map(e=>e.part),
      photos:entries.reduce((total,e)=>total+e.fileIds.length,0),
      pending:entries.some(e=>book.edits.has(keyOf(e))),flagged:flags.has(question.id)};
  });
  const missing=rows.filter(r=>r.missed.length).length;
  function visit(row:Row) {
    if (checking && busy) return;
    if (checking) session.cancelCheck();
    if (revising) setCard(false);
    jump(row.question,row.missed[0]);
  }
  const {hasArticle,prompt}=passage(q);
  const reading=!extension && !timed && !card && !focus && hasArticle;
  const askButton=ask && paper.paperType!=='exam' && <button type="button" onClick={()=>ask(q)}><Rabbit size={21}/>{extension?'和小铃探讨':'问小铃'}</button>;
  const submit=!readOnly && !extension && <button type="button" aria-label="检查并提交"
    disabled={locked || offline || !!busy || !!conflicts.length} className={timed?'psa-outline':'psa-main'}
    onClick={()=>run('check')}>{revising?(side?'检查并重交':'重新提交'):timed?'检查试卷':'检查并提交'}{!timed && <ArrowRight size={17}/>}</button>;
  const resume=rows.find(r=>r.missed.length && r.question.id!==q.id);
  const showMap=card && !extension && !focus;
  const map=showMap && <AnswerCard {...{rows,q,visit}} toggle={()=>setCard(false)}
    footer={checking?<button type="button" className="psa-outline" disabled={!!busy} onClick={session.cancelCheck}>
      <ChevronLeft size={16}/>回到答题</button>:revising?null:submit}/>;
  const review=checking && <Review {...{p,rows,timed,visit}}/>;
  const pendingPhotos=[...book.edits.values()].reduce((sum,d)=>sum+d.fileIds.filter(f=>typeof f!=='string').length,0);
  const flagButton=<button type="button" aria-pressed={flags.has(q.id)} onClick={()=>setFlags(prev=>{
    const next=new Set(prev);
    if (next.has(q.id)) next.delete(q.id); else next.add(q.id);
    return next;
  })}><Flag size={18}/>{flags.has(q.id)?'已标记':'标记'}</button>;
  return <div className="psa" data-mode={revising?'revision':extension?'notes':timed?'exam':'solve'}
    data-immersive={timed || (focus && !excerpt)} data-focus={focus} data-excerpt={excerpt} data-offline={offline}>
    <header className="pc-head sp-header psa-header">
      {(timed || (focus && !excerpt)) && <b className="psa-brand"><img src={bell} alt=""/>铃后</b>}
      <button type="button" aria-label="返回" title="返回" onClick={requestExit}><ArrowLeft size={21}/></button>
      <div className="psa-title">
        {!timed && !focus && <span>{extension?(paper.status==='graded'?'批阅结果':'交卷回执'):'我的作业'}　/　{!extension && !(revising && side) && paper.course+'　/　'}</span>}
        <strong title={paper.title}>{revising && !focus ? side ? '等待订正' : '订正' : paper.title}</strong>{extension && !focus && <span>　/　拓展问答</span>}
      </div>
      {clock}
      {readOnly?<small>{paper.receipt?'已交原卷':'已截止'}</small>:<SaveStatus {...{session,extension}}/>}
      <button type="button" aria-label="刷新状态" title="刷新状态" disabled={!!busy || offline} onClick={()=>run('view')}><RefreshCw size={17}/></button>
      {history && !focus && <button type="button" onClick={history}>批阅与历史</button>}
      {onAppearance && <button type="button" aria-label="切换外观" title="切换外观" onClick={onAppearance}><SwatchBook size={18}/></button>}
      {focus?<button type="button" onClick={toggle}><Minimize size={18}/>退出专注</button>:
        !extension && !card && <button type="button" aria-label="展开题卡" title="展开题卡" onClick={()=>setCard(true)}>
          <Grip size={21}/>答题卡　{rows.length-missing} / {rows.length}</button>}
    </header>
    {paper.returned && paper.expired && <div className="psa-alert" role="status">订正已截止，本次不能再交卷。</div>}
    {(offline || error || conflicts.length>0) && <div className="psa-alert">
      {offline && <p role="status"><CloudOff size={18}/>网络已断开　{dirty?'更改仅保留在本页':''}
        {pendingPhotos>0 && '　'+pendingPhotos+' 张图片待上传'}
        <button type="button" disabled={auth.busy} onClick={()=>auth.refresh()}>重新连接</button></p>}
      {error && <p role="alert">{error}</p>}
      <Conflicts session={session} auth={auth}/>
    </div>}
    {revising && !focus ? <>
      <DesktopStudentRevision {...{p,side,open,submit,requestExit}}
        switchLayout={()=>setSide(value=>!value)}
        auxiliary={paper.paperType==='exam' && !readOnly ? flagButton : askButton}>
        <Writer key={keyOf(p.draft)} {...{p,focus,toggle}} wide={false} ask={null}/>
      </DesktopStudentRevision>
      {showMap && <Modal label="答题卡" close={()=>setCard(false)}>{map}</Modal>}
    </> : <div className="psa-layout">
      {timed && map}
      {reading && <div key={q.id} className="psa-reading"><Source q={q}/></div>}
      {extension && !focus && <NoteSource {...{p,rows,excerpt,open}} change={()=>setExcerpt(value=>!value)}/>}
      {timed && checking?review:extension?
        <div className="psa-notes" ref={scroller}>
          <Notes {...{focus,excerpt,open,toggle}} p={{...p,back:requestExit}} ask={askButton}/>
        </div>:
        <div className="psa-answer">
          <div className="psa-canvas" ref={scroller}>
            <div className="psa-row psa-heading">
              <h2><b>{pad(index+1)}</b>{kinds[q.kind]}</h2>
              <small>{q.points} 分</small>
              {!reading && hasArticle && <button type="button" onClick={open}><BookOpen size={20}/>查看资料</button>}
              {timed?flagButton:reading?askButton:
                <small>已答 {rows.length-missing} / {rows.length}</small>}
            </div>
            <h3>{reading?prompt:q.prompt}</h3>
            {q.diagram==='rc' && <SeriesRC/>}
            {!!q.parts.length && <div className="psa-parts">
              <div className="psa-tabs">{q.parts.map((_,i)=><button key={i} type="button" aria-pressed={part===i+1}
                onClick={()=>jump(q,i+1)}>第 {i+1} 小问</button>)}</div>
              <p>{q.parts[part-1]}</p>
            </div>}
            <Writer key={keyOf(p.draft)} {...{p,focus,toggle}} wide={!reading} ask={null}/>
            {!reading && !focus && askButton && <div className="psa-ask">{askButton}</div>}
          </div>
          <div className="psa-nav">
            <button type="button" className={timed?'psa-outline':''} disabled={index===0}
              onClick={()=>jump(list[index-1])}><ChevronLeft size={18}/>上一题</button>
            {index+1<list.length && !timed && !card && !readOnly &&
              <button type="button" onClick={()=>jump(list[index+1])}>跳过</button>}
            {index+1<list.length?<button type="button" className={card && !timed?'psa-outline':'psa-main'}
              onClick={()=>jump(list[index+1])}>下一题<ChevronRight size={18}/></button>:
              !showMap && !readOnly && <small>{missing?'还有 '+missing+' 题未答':'全部已答'}</small>}
            {showMap && timed && index+1===list.length && resume && <button type="button" className="psa-main"
              onClick={()=>visit(resume)}>去答第 {resume.number} 题<ArrowRight size={17}/></button>}
            {!showMap && (index+1===list.length || timed) && submit}
            {index+1===list.length && readOnly && <button type="button" className="psa-main" onClick={requestExit}>返回详情</button>}
          </div>
        </div>}
      {!timed && map}
    </div>}
    {!timed && review}
    {original && <Modal label="查看原题" close={()=>showOriginal(false)}><Source q={q} full/></Modal>}
    {exiting && <ExitCheck p={p} close={()=>setExiting(false)}/>}
  </div>;
}
