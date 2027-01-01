import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft, ArrowRight, BookOpen, Check, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight,
  LoaderCircle, Minus, PenLine, Plus, RefreshCw, Save, SwatchBook, Trash2, X,
} from 'lucide-react';
import { SeriesRC } from '../components/mobile/QuestionDiagram';
import { MaterialCover } from './MaterialCover';
import { fileSize, useLibraryRead } from './MaterialTools';
import { History, type Settings } from './MobilePaperSettings';
import { Picker, LessonSource } from './PaperSources';
import { Pending } from './StudyTools';
import type { MaterialDetail, MaterialItem } from './material-api';
import type { TeacherQuestion } from './paper-api';
import { duration, paperTypes, points, type PaperType } from './teacher-paper';
import './desktop-composer.css';

type Props = Settings & {
  warning?: string; questions: TeacherQuestion[]; selected?: TeacherQuestion;
  settings: boolean; generated: boolean; generating: boolean; generationError: string;
  dirty: boolean; stale: boolean; editor?: ReactNode;
  clearFailure: () => void; choose: (id: string, modify?: boolean) => void;
  show: () => void; save: (choose?: boolean) => void; remove: (q: TeacherQuestion) => void;
};
const kinds = {choice:'选择题', blank:'填空题', text:'简答题'};
const types = Object.keys(kinds) as (keyof typeof kinds)[];
const number = (n:number) => String(n).padStart(2,'0');
const letter = (i:number) => String.fromCharCode(65+i);
const deadline = (due:string) => due ? due.slice(5).replace('-',' 月 ').replace('T',' 日 ') : '发放时设置';

function Modal({label,close,children}: {label:string;close:()=>void;children:ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const node=ref.current!;
    node.showModal();
    return ()=>node.close();
  },[]);
  return <dialog ref={ref} aria-label={label} className="pcs-modal" onCancel={close}>
    {children}
  </dialog>;
}

function Sources({p,waiting}: {p:Props;waiting:boolean}) {
  const [picker, pick]=useState(false);
  return <section className="pcs-sources">
    <h2>出题资料 <small>{p.materials.length} 份</small></h2>
    {p.lessonId && <LessonSource auth={p.auth} lessonId={p.lessonId}/>}
    {p.names?.map(item=><div className="pcs-source" key={item.id}>
      <MaterialCover item={item}/>
      <div><strong>{item.title}</strong><small>{item.format.toUpperCase()}　·　{fileSize(item.byteSize)}　·　V{item.revision}</small></div>
      {!waiting && <button type="button" aria-label={'移除 '+item.title} onClick={()=>p.replace(p.materials.filter(m=>m.id!==item.id))}><X size={19}/></button>}
    </div>)}
    {!waiting ? <>
      {p.materials.length>0 && !p.names && (p.error
        ? <button type="button" onClick={()=>p.replace([])}>清空后重新选材</button> : <p>正在读取资料…</p>)}
      <button className="pcs-append" type="button" onClick={()=>pick(true)}><Plus size={20}/>追加资料</button>
      {picker && <Modal label="追加资料" close={()=>pick(false)}>
        <div className="pcs-line"><h2>追加资料</h2><button type="button" aria-label="收起选材" onClick={()=>pick(false)}><X/></button></div>
        <Picker auth={p.auth} groupId={p.route.groupId} items={p.materials} replace={p.replace}/>
        <button type="button" className="pcs-primary" onClick={()=>pick(false)}>完成 · {p.materials.length} 份</button>
      </Modal>}
    </> : <div className="pcs-facts">
      <h2>本次设置</h2>
      <p>类型<span>{paperTypes[p.type]}</span></p>
      <p>题型<span>{types.filter(k=>p.counts[k]>0).map(k=>kinds[k]+' '+p.counts[k]).join(' · ')}</span></p>
      <p>作答时长<span>{duration(+p.minutes)}</span></p>
      <p>截止时间<span>{deadline(p.due)}</span></p>
    </div>}
  </section>;
}

function Setup({p,request}: {p:Props; request:()=>void}) {
  const [history, pick]=useState(false);
  const valid=p.total>0 && p.total<=50 && types.every(k=>Number.isInteger(p.counts[k]) && p.counts[k]>=0);
  return <div className={'pcs-setup'+(p.generating?' pcs-progress':'')}>
    <Sources p={p} waiting={p.generating}/>
    {p.generating ? <section className="pcs-wait" role="status">
      <h2>{p.title}</h2><div aria-hidden="true"/>
      <h3><LoaderCircle/>小铃正在生成题目与答案…</h3>
      <span>{p.materials.length} 份资料　·　{p.total} 道题</span>
    </section> : <section className="pcs-form">
      <h2>出题设置</h2>
      <div className="pcs-row">来源<div className="pcs-segment">
        <button type="button" aria-pressed={!p.lessonId} onClick={()=>p.link()}>资料专题</button>
        <button type="button" aria-pressed={!!p.lessonId} onClick={()=>pick(true)}>课后巩固</button>
      </div></div>
      {history && <Modal label="关联课堂" close={()=>pick(false)}>
        <div className="pcs-line"><h2>关联课堂</h2><button type="button" aria-label="关闭" onClick={()=>pick(false)}><X/></button></div>
        <History {...p} link={id=>{p.link(id);pick(false);}}/>
      </Modal>}
      <div className="pcs-row">类型<div className="pcs-segment">
        {(Object.keys(paperTypes) as PaperType[]).map(key=><button type="button" key={key} aria-pressed={p.type===key}
          onClick={()=>p.setType(key)}>{paperTypes[key]}</button>)}
      </div></div>
      <label className="pcs-row">标题<input aria-label="试卷标题" maxLength={120} value={p.title}
        onChange={e=>p.setTitle(e.target.value)} placeholder="输入试卷标题"/></label>
      <div className="pcs-dates">
        <label className="pcs-row">截止时间<input aria-label="默认截止时间" type="datetime-local" value={p.due} onChange={e=>p.setDue(e.target.value)}/></label>
        <label className="pcs-row">时长<span>
          <input type="number" min={0} max={1440} aria-label="作答时长" placeholder="不限时"
            value={p.minutes==='0'?'':p.minutes} onChange={e=>p.setMinutes(e.target.value)}/>
          {+p.minutes>0 && <small>分钟</small>}
        </span></label>
      </div>
      <div className="pcs-counts">
        <div className="pcs-line"><h3>题型与数量</h3><span>{valid?'共 '+p.total+' 题':'请输入 1 至 50 题'}</span></div>
        <div className="pcs-line">{types.map(k=>{
          const count=p.counts[k];
          const set=(n:number)=>p.setCounts({...p.counts,[k]:Math.min(50,Math.max(0,Math.trunc(n)))});
          return <div key={k}>{kinds[k]}<div className="pcs-stepper">
            <button type="button" disabled={!count} aria-label={'减少'+kinds[k]} onClick={()=>set(count-1)}><Minus size={18}/></button>
            <input type="number" min={0} max={50} aria-label={kinds[k]+'题量'} value={count} onChange={e=>set(+e.target.value)}/>
            <button type="button" disabled={p.total>=50} aria-label={'增加'+kinds[k]} onClick={()=>set(count+1)}><Plus size={18}/></button>
          </div></div>;
        })}</div>
      </div>
      <label className="pcs-extra">选做拓展 <small>交卷后开放</small>
        <input type="checkbox" aria-label="选做拓展" checked={p.extension} onChange={p.toggle}/>
      </label>
      <label className="pcs-focus">命题侧重点
        <textarea rows={2} value={p.focus} aria-label="命题重点" maxLength={500}
          onChange={e=>p.setFocus(e.target.value)} placeholder="选填"/></label>
      <div className="pcs-bottom">
        <small>{p.type==='exam'?'考试按普通练习发放。':''}本地模板生成，请逐题核对</small>
        {p.existing ? <button type="button" onClick={p.dismiss}>返回审题</button>
          : <button type="button" onClick={p.manual}>手动命题</button>}
        <button className="pcs-primary" type="button" aria-label="生成题目" disabled={!valid} onClick={request}>
          {p.existing?'重新生成':'生成'} {p.total} 题 <ArrowRight size={20}/></button>
      </div>
    </section>}
  </div>;
}

function TextSource({auth,item}: {auth:Props['auth'];item:MaterialItem}) {
  const result=useLibraryRead<MaterialDetail>(auth,'detail',{id:item.id,groupId:item.groupId || undefined});
  if (!result.data) return <Pending {...result}/>;
  const {title,body,summary,revision}=result.data;
  return <article className="pcs-text">
    <h2>{title}</h2>
    {revision!==item.revision ? <p role="alert">资料已更新，请重新选材。</p> :
      <p>{body || (summary?'摘要　'+summary:'暂无可阅读的正文或摘要')}</p>}
  </article>;
}

// Only split the presentation. A single prompt, including all original whitespace, is saved.
function Passage({p,parts}: {p:Props;parts:string[]}) {
  const [id,setId]=useState('');
  const item=p.names?.find(m=>m.id===id);
  const heading=parts.length>1 && parts[0].length<=40;
  return <section className="pcs-passage">
    <div className="pcs-line">阅读材料
      {!!p.names?.length && <select aria-label="切换阅读材料" value={item?.id || ''} onChange={e=>setId(e.target.value)}>
        <option value="">题干原文</option>
        {p.names.map(m=><option value={m.id} key={m.id}>{m.title}</option>)}
      </select>}
    </div>
    {item ? <TextSource auth={p.auth} item={item}/> : <article className="pcs-text">
      <h2>{heading ? parts[0] : p.title}</h2>
      {parts.slice(heading?1:0).map((part,i)=><p key={i}>{part}</p>)}
    </article>}
    <div aria-hidden="true"/>
  </section>;
}

function Question({p,q,reading}: {p:Props;q:TeacherQuestion;reading:boolean}) {
  const i=p.questions.indexOf(q);
  const label='第 '+(i+1)+' 题';
  const answer=q.options.indexOf(q.answer);
  const parts=q.prompt.split(/\n\s*\n/);
  const prompt=reading && parts.length>1 ? parts.pop() : q.prompt;
  const extensions=p.extension ? q.extension.split(/\n+/).filter(s=>s.trim()) : [];
  const solution=<section className="pcs-solution">
    <div className="pcs-line"><h2>{reading?'参考答案与评分要点':'标准答案'}</h2>
      {answer>=0 && <strong>{letter(answer)}</strong>}
    </div>
    {answer<0 && <p>{q.answer || '待填写'}</p>}
    {q.rubric && <><h3>{q.kind==='choice'?'解析':'评分要点'}</h3><p>{q.rubric}</p></>}
    {!!(q.knowledge||q.chapter) && <small>{[q.chapter,q.knowledge].filter(Boolean).join(' · ')}</small>}
    {extensions.length>0 && <details open={!reading}>
      <summary>选做拓展　·　{extensions.length} 问</summary>
      <ol>{extensions.map((item,i)=><li key={i}>{item}</li>)}</ol>
    </details>}
  </section>;
  return <>
    {reading && <Passage p={p} parts={parts}/>}
    <section className="pcs-question">
      <div className="pcs-line">
        <h2>{number(i+1)}　{kinds[q.kind]}</h2>
        <small>{q.points} 分</small>
        <button type="button" aria-label={'编辑'+label} onClick={()=>p.choose(q.id,true)}><PenLine size={17}/>编辑</button>
        <button type="button" aria-label={'删除'+label} onClick={()=>{if(window.confirm('确认删除'+label+'？')) p.remove(q);}}><Trash2 size={17}/>移除</button>
      </div>
      <p>{prompt || '待填写题干'}</p>
      {q.diagram==='rc' && <SeriesRC/>}
      {q.parts.map((part,j)=><p key={j}>{j+1}. {part}</p>)}
      {q.options.map((opt,j)=><div key={j} className="pcs-option" data-key={answer===j}>
        <span>{letter(j)}</span>{opt}
      </div>)}
      {reading && solution}
      <div className="pcs-line pcs-pager">
        <button type="button" disabled={!i} onClick={()=>p.choose(p.questions[i-1].id)}><ChevronLeft size={20}/>上一题</button>
        <span>{i+1} / {p.questions.length}</span>
        <button type="button" disabled={i+1===p.questions.length} onClick={()=>p.choose(p.questions[i+1].id)}>下一题<ChevronRight size={20}/></button>
      </div>
    </section>
    {!reading && solution}
  </>;
}

function Review({p,q,request}: {p:Props;q:TeacherQuestion;request:()=>void}) {
  const [slim,collapse]=useState<boolean>();
  const [reading,read]=useState(false);
  const editing=!!p.editor;
  const compact=slim ?? (editing || reading);
  const failure=!!p.generationError;
  const directory=useRef<HTMLElement>(null);
  useEffect(()=>{
    directory.current?.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'});
  },[q.id,compact]);
  const title=p.title || '未命名试卷';
  return <div className="pcs-review" data-failed={failure}>
    {!failure && <div className="pcs-title">
      <div>
        <button type="button" title="修改试卷设置" onClick={p.show}><strong>{title}</strong><PenLine size={20}/></button>
        <small>{[paperTypes[p.type],p.questions.length+' 题',points(p.questions)+' 分',
          p.due?deadline(p.due)+' 截止':'',duration(+p.minutes),p.materials.length+' 份资料'].filter(Boolean).join('　·　')}</small>
      </div>
      <div className="pcs-buttons">
        <button type="button" title="整卷重新生成" onClick={request}><RefreshCw size={18}/>整卷重新生成</button>
        <button type="button" aria-label="选择发放班级" className="pcs-primary" onClick={()=>p.save(true)}>
          {p.stale?'另存并选班':'选择班级'}<ArrowRight size={19}/></button>
      </div>
    </div>}
    <div className="pcs-main" data-compact={compact} data-view={editing?'edit':reading?'read':'normal'}>
      {!failure && <nav ref={directory} aria-label="题目目录" className="pcs-index">
        <div className="pcs-line">
          {!compact && <h2>题目目录</h2>}
          <button type="button" aria-label={compact?'展开目录':'收起目录'} onClick={()=>collapse(!compact)}>
            {compact?<ChevronsRight/>:<ChevronsLeft/>}
          </button>
        </div>
        {p.questions.map((item,j)=>{
          const name=item.knowledge || item.prompt || '待填写';
          return <div key={item.id}>
            {!compact && item.kind!==p.questions[j-1]?.kind && <small>{kinds[item.kind]}</small>}
            <button type="button" title={name} aria-label={'查看第 '+(j+1)+' 题'} aria-current={item===q?'true':undefined}
              onClick={()=>p.choose(item.id)}>
              {number(j+1)}{!compact && <span>{name}</span>}
            </button>
          </div>;
        })}
      </nav>}
      {p.editor || <Question key={q.id} p={p} q={q} reading={reading && !failure}/>}
    </div>
    <div className="pcs-tools">
      <button type="button" disabled={p.questions.length>=50} onClick={p.manual}><Plus size={18}/>添加题目</button>
      {!editing && !failure && <button type="button" onClick={()=>{read(!reading);collapse(undefined);}}><BookOpen size={18}/>{reading?'退出阅读':'阅读模式'}</button>}
      {p.generated && <small>本地模板，请逐题核对</small>}
      <button type="button" disabled={!p.dirty} onClick={()=>p.save()}><Save size={18}/>{p.stale?'另存为新试卷':'保存试卷'}</button>
      {failure && <button type="button" className="pcs-primary" onClick={p.clearFailure}>继续审阅<ArrowRight size={18}/></button>}
    </div>
  </div>;
}

export function DesktopComposer(p:Props) {
  const [confirm,ask]=useState(false);
  const request=()=>{
    if (p.existing && p.title.trim() && p.total>0 && p.total<=50) ask(true);
    else { p.show(); p.generate(); }
  };
  const setup=p.generating || !p.selected || (p.settings && !p.generationError);
  const source=p.previousRoute?.page==='materials'?'我的资料':(p.previousRoute?.page==='lesson' || p.previousRoute?.page==='history')?'课堂复盘':'返回来源';
  return <div data-paper-leave={p.warning} className="pcs-editor">
    <header className="pcs-head">
      <button type="button" aria-label="返回" disabled={p.busy} onClick={p.back}><ArrowLeft size={21}/>{source}</button>
      <div>
        <button type="button" aria-label="出题设置" aria-current={setup?'step':undefined} disabled={p.busy} onClick={p.show}>
          <b>{setup?1:<Check size={17}/>}</b>出题设置</button>
        <button type="button" aria-label="审阅题目" aria-current={!setup?'step':undefined} disabled={p.busy || !p.selected} onClick={p.generationError?p.clearFailure:p.dismiss}><b>2</b>审阅题目</button>
        <span><b>3</b>选择班级</span>
      </div>
      <button type="button" aria-label="切换外观" onClick={p.onAppearance}><SwatchBook size={18}/>外观</button>
    </header>
    {p.generationError && <div className="pcs-error" role="alert">
      <strong>{p.existing?'重新生成失败，已保留原稿。':'生成失败，已保留设置。'}</strong>
      <span>{p.generationError}</span>
      <button type="button" onClick={p.generate}>重试<RefreshCw size={17}/></button>
    </div>}
    {p.error && <p className="pcs-error" role="alert">{p.error}</p>}
    <fieldset disabled={p.busy} className="pcs-space">
      {setup || !p.selected ? <Setup p={p} request={request}/> : <Review p={p} q={p.selected} request={request}/>}
    </fieldset>
    {confirm && <Modal label="重新生成" close={()=>ask(false)}>
      <h2><RefreshCw size={28}/>重新生成整份{paperTypes[p.type]}？</h2>
      <p>生成成功后，新题将替换当前 {p.questions.length} 道题和答案，手动修改也会被覆盖。</p>
      <small>生成失败时会保留当前稿。</small>
      <div className="pcs-buttons">
        <button type="button" onClick={()=>ask(false)}>保留原稿</button>
        <button type="button" aria-label="重新生成" onClick={()=>{ask(false);p.generate();}}>重新生成 {p.total} 题</button>
      </div>
    </Modal>}
  </div>;
}
