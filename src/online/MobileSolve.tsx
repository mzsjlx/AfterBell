import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Grid2X2, Paperclip, RefreshCw, SwatchBook, X } from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import { SoftBackIcon } from '../components/mobile/MuseIcons';
import { SeriesRC } from '../components/mobile/QuestionDiagram';
import type { Controls } from './auth';
import { Conflicts, Photos, SaveStatus } from './StudentPaperEditor';
import type { PaperQuestion } from './paper-api';
import { field, keyOf, kinds, missingParts, partsOf, readDraft, type Draft, type PaperSession } from './student-paper';
import { paperTypes } from './teacher-paper';
import './mobile-solve.css';

export type SolveActions = {
  back?:()=>void; clock?:ReactNode;
  history?:()=>void; onAppearance?:()=>void; ask?:(question:PaperQuestion)=>void;
};
type Props = SolveActions & {
  session:PaperSession; auth:Controls; index:number; part:number; q:PaperQuestion; list:PaperQuestion[];
  draft:Draft; readOnly:boolean; jump:(q:PaperQuestion,n?:number)=>void; input:ReactNode;
};

function SolvePanel({name,variant,close,children}:{
  name:string;variant:string;close:()=>void;children:ReactNode;
}) {
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const element=ref.current!;
    element.showModal();
    return ()=>element.close();
  },[]);
  return <dialog ref={ref} className={'sl-panel '+variant} aria-label={name}
    onCancel={e=>{e.preventDefault();close();}}
    onClick={e=>{
      if(e.target!==e.currentTarget)return;
      const rect=e.currentTarget.getBoundingClientRect();
      if(e.clientY<rect.top || e.clientY>rect.bottom || e.clientX<rect.left || e.clientX>rect.right)close();
    }}>
    {children}
  </dialog>;
}

function SubmitReview({session,list,jump}:Pick<Props,'session'|'list'|'jump'>) {
  const {book,run,busy,offline,cancelCheck}=session;
  // The check endpoint flushed all pending edits. Use only its acknowledged snapshot.
  const rows=list.map(q=>missingParts(book,q));
  const skipped=rows.flatMap((parts,i)=>parts.length?[i]:[]);
  const close=()=>{if(!busy)cancelCheck();};
  const revisit=(i:number,n?:number)=>{close();jump(list[i],n);};
  return <SolvePanel name="提交前检查" variant="sl-review" close={close}>
    <h2>提交{paperTypes[book.paper.paperType || 'homework']}</h2>
    <div className="sl-check-grid">
      {rows.map((parts,i)=><button type="button" key={i} disabled={!!busy} data-done={!parts.length}
        aria-label={'回到第 '+(i+1)+' 题'} onClick={()=>revisit(i,parts[0])}>{i+1}</button>)}
    </div>
    {skipped.length ? <div className="sl-missing" role="alert">
      <span>还有 {skipped.length} 题未答</span>
      <div>{skipped.map(i=>rows[i].map(n=><button key={i+'/'+n} disabled={!!busy} type="button"
        onClick={()=>revisit(i,n)}>第 {i+1} 题{n?' · 第 '+n+' 小问':''}</button>))}</div>
    </div> : <p>已答完全部 {list.length} 题。</p>}
    {offline && <p role="alert">当前离线，恢复连接后再交卷</p>}
    <div className="sl-confirm">
      <button type="button" aria-label="返回作答" disabled={!!busy} onClick={close}>取消</button>
      <button type="button" aria-label="确认交卷" disabled={!!busy || offline}
        onClick={()=>run('submit')}>{busy?'核对中…':'确认提交'}</button>
    </div>
  </SolvePanel>;
}

export function MobileSolve(props:Props) {
  const {session,auth,index,part,q,list,draft,readOnly,jump,back,clock,ask,input,onAppearance,history}=props;
  const {book,busy,locked,offline,checking,conflicts,error,dirty,uncertain,run}=session;
  const {paper}=book;
  const title=paperTypes[paper.paperType || 'homework'];
  const [panel,open]=useState<'card'|'actions'>();
  const close=()=>open(undefined);
  const sheet=useRef<HTMLElement>(null);
  const track=useRef<HTMLDivElement>(null);
  const swipe=useRef<{id:number;x:number;y:number;start:number;index:number}|null>(null);
  const choice=q.kind==='choice';
  const last=index===list.length-1;
  const blocked=!!busy || offline || locked || !!conflicts.length;
  const next=()=>{if(!last) jump(list[index+1]); else open('card');};
  const check=()=>{close();void run('check');};
  const pending=offline || !!error || !!conflicts.length || uncertain;
  // Show immediate local progress while leaving submission checks server-authoritative.
  const rows=list.map(question=>partsOf(question,false).every(n=>{
    const answer=readDraft(book,field(question,n,false));
    return !!(answer.body.trim() || answer.fileIds.length);
  }));
  const answered=rows.filter(Boolean).length;
  useLayoutEffect(()=>{
    if(sheet.current) sheet.current.scrollTop=0;
    const rail=track.current;
    const active=rail?.children[index] as HTMLElement|undefined;
    if(rail && active && rail.scrollWidth>rail.clientWidth)
      rail.scrollLeft=active.offsetLeft-(rail.clientWidth-active.clientWidth)/2;
  },[index]);
  useLayoutEffect(()=>{
    if (error || conflicts.length || uncertain) {
      open(undefined);
      if (sheet.current) sheet.current.scrollTop=0;
    }
  },[error,conflicts.length,uncertain]);
  const photos=<Photos key={keyOf(draft)} {...{auth,draft}} recipientId={paper.recipientId}
    edit={readOnly || locked ? undefined : session.edit}/>;
  return <div className="sl-page">
    <header className="sl-top">
      <button type="button" aria-label="返回" data-trial-back="page" disabled={!!busy && busy!=='save'} onClick={()=>{
        if(dirty && session.leave && !window.confirm('草稿尚未同步。返回详情后请先保存，直接离开后会丢失未保存的内容。确认返回详情？'))return;
        back?.();
      }}><SoftBackIcon size={24}/></button>
      <h1>{readOnly?'查看答卷':title}</h1>
      <div><strong>{index+1}<span>/{list.length}</span></strong>
        <button type="button" aria-label="答题卡" aria-haspopup="dialog" onClick={()=>open('card')}>
          <Grid2X2 size={20} strokeWidth={1.75}/></button>
      </div>
    </header>
    <div ref={track} className="sl-track" aria-label="答题进度">
      {list.map((item,i)=><button key={item.id} aria-label={'第 '+(i+1)+' 题'} type="button"
        title={rows[i]?'已作答':'未作答'} data-done={rows[i]} aria-current={i===index?'step':undefined}
        onClick={()=>jump(item)}/>)}
    </div>
    <section ref={sheet} className="sl-sheet sp-question" aria-label={'第 '+(index+1)+' 题作答'}
      onPointerDown={event => {
        swipe.current = null;
        if (!event.isPrimary || event.pointerType !== 'touch' || event.button !== 0 ||
          (event.target as Element).closest('textarea,input,button,select,summary,label,a,dialog,[contenteditable]')) return;
        swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY, start: event.timeStamp, index };
      }}
      onPointerCancel={() => { swipe.current = null; }}
      onPointerMove={event => {
        const point = swipe.current;
        if (!point || point.id !== event.pointerId) return;
        const dy = Math.abs(event.clientY - point.y);
        if (dy > 8 && dy > Math.abs(event.clientX - point.x)) swipe.current = null;
      }}
      onPointerUp={event => {
        const point = swipe.current;
        swipe.current = null;
        if (!point || point.id !== event.pointerId || point.index !== index ||
          checking || window.getSelection()?.isCollapsed === false) return;
        const dx = event.clientX - point.x;
        const distance = Math.abs(dx);
        const speed = distance / Math.max(8, event.timeStamp - point.start);
        if (distance < 40 || distance < Math.abs(event.clientY - point.y) * 1.5 ||
          (distance < 160 && speed < .5)) return;
        const next = list[index + (dx < 0 ? 1 : -1)];
        if (next) jump(next);
      }}>
      <div className="sl-work">
        {pending && <div className="sl-errors">
          {offline && <p role="status">当前离线，修改暂存本页</p>}
          {uncertain && <p role="alert">交卷回执尚未收到，请先核实。</p>}
          {error && <p role="alert">{error}</p>}
          <Conflicts {...{session,auth}}/>
          {!readOnly && !uncertain && <SaveStatus session={session} extension={false}/>}
          <button type="button" disabled={offline || !!busy} onClick={()=>run('view')}>{uncertain?'查询回执':'刷新状态'}</button>
        </div>}
        <div className="sl-no"><b>{String(index+1).padStart(2,'0')}</b>
          <span>{choice?'选择题':kinds[q.kind]}</span>{clock}
        </div>
        <p className="sl-prompt">{q.prompt}</p>
        {q.diagram==='rc' && <SeriesRC/>}
        {!!q.parts.length && <>
          <div className="sl-parts">{partsOf(q,false).map(n=><button key={n} type="button"
            aria-pressed={n===part} onClick={()=>jump(q,n)}>第 {n} 小问</button>)}</div>
          <p className="sl-part">{q.parts[part-1]}</p>
        </>}
        {choice ? <div className="sl-options">
          {q.options.map((o,i)=>{
            const letter=String.fromCharCode(65+i),picked=draft.body===o;
            return <button key={i} type="button" aria-label={'选项 '+letter} aria-pressed={picked} disabled={readOnly || locked}
              onClick={()=>session.edit({...draft,body:picked?'':o})}><i>{letter}</i><span>{o}</span>{picked && <Check size={18}/>}</button>;
          })}
        </div> : readOnly ? <p className="sl-answer">{draft.body || '未填写文字'}</p> : input}
        {(!choice || !!draft.fileIds.length) && <div className="sl-photos">{photos}</div>}
        {!pending && !readOnly && !choice && <SaveStatus session={session} extension={false}/>}
      </div>
      <div className="sl-coach">
        <button type="button" aria-label="作答选项" onClick={()=>open('actions')}>
          <span>{paper.title}</span>{choice && !readOnly && <Paperclip size={14}/>}
        </button>
        {ask && <button type="button" disabled={!!busy || dirty} onClick={()=>ask(q)}>
          <BunnyIcon size={18}/>问小铃</button>}
      </div>
      {choice && !readOnly && !pending && <span role="status" className="sl-sr">
        {dirty?'待同步 · 仅本页保留':paper.drafts.length?'草稿已保存':'填写后自动保存'}
      </span>}
    </section>
    <footer className="sl-footer">
      <button type="button" disabled={!index} onClick={()=>jump(list[index-1])}>上一题</button>
      {!last && !readOnly && <button type="button" onClick={next}>跳过</button>}
      {last ? readOnly ? <button type="button" onClick={()=>back?.()}>完成</button> :
        <button type="button" disabled={blocked} aria-label="检查并提交" onClick={check}>{busy==='check'?'核对中…':'提交'}</button>
        : <button type="button" onClick={next}>下一题</button>}
    </footer>
    {panel==='actions' && <SolvePanel name="作答选项" variant="sl-actions" close={close}>
      <div className="sl-title"><strong>第 {index+1} 题 · {q.points} 分</strong>
        <button type="button" aria-label="关闭" onClick={close}><X size={19}/></button>
      </div>
      <p>{paper.title}</p>
      {choice && !draft.fileIds.length && photos}
      {!readOnly && <SaveStatus session={session} extension={false}/>}
      <div className="sl-actions-row">
        <button type="button" disabled={offline || !!busy} onClick={()=>run('view')}><RefreshCw size={16}/>刷新状态</button>
        {onAppearance && <button type="button" onClick={()=>{close();onAppearance();}}><SwatchBook size={16}/>切换外观</button>}
        {history && (readOnly || paper.returned) && <button type="button" onClick={history}>批阅与历史</button>}
      </div>
    </SolvePanel>}
    {panel==='card' && <SolvePanel name="答题卡" variant="sl-card" close={close}>
      <button className="sl-grip" type="button" aria-label="关闭" onClick={close}/>
      <div className="sl-title">
        <strong>答题卡（{answered}/{list.length}）</strong>
        <span><i/>已作答<i/>未作答</span>
      </div>
      <div className="sl-grid">
        {list.map((item,i)=><button type="button" key={item.id} aria-label={'前往第 '+(i+1)+' 题'}
          data-done={rows[i]} aria-current={i===index?'step':undefined}
          onClick={()=>{jump(item,missingParts(book,item)[0]);close();}}>{i+1}</button>)}
      </div>
      {readOnly?<button type="button" className="sl-main" onClick={close}>继续查看</button>:
        <button type="button" className="sl-main" disabled={blocked} aria-label="检查并提交" onClick={check}>提交{title}</button>}
    </SolvePanel>}
    {checking && <SubmitReview {...{session,list,jump}}/>}
  </div>;
}
