import { useRef, useState, type ReactNode } from 'react';
import {
  ArrowUpRight, Check, ChevronLeft, ChevronRight, Maximize, Minimize, Pencil,
  Plus, Search, Send, ThumbsUp, Undo2, UsersRound,
} from 'lucide-react';
import { activityTime, useDraft, type Reply, type Round } from './activity';
import type { DesktopToolProps } from './DesktopInteractions';
import { circuits, common } from './quiz-prompts';
import './desktop-quiz.css';

type QuizProps = DesktopToolProps & { round: Round; switcher: ReactNode };

function Compose({lesson, saving, interact, current, back, sent}: DesktopToolProps & {
  current?:Round; back?:()=>void; sent:()=>void;
}) {
  const [draft,edit] = useDraft(lesson.id+':prompt:quiz');
  const text = draft?.text ?? '';
  const prompts = lesson.groups.every(g=>g.name.includes('电路原理')) ? circuits : common;
  const field = useRef<HTMLTextAreaElement>(null);
  const change = (value:string) => edit(value ? {text:value,revision:0} : undefined);
  const groupNames = lesson.groups.map(g=>g.groupName).join('、');
  function pick(question:string) {
    if (text.trim() && text!==question && !window.confirm('用这条常用提问替换正在编辑的题面？')) return;
    change(question);
    field.current?.focus();
  }
  return <div className="pcq pcq-compose">
    <section className="pcq-left">
      <div className="pcq-title"><h1>随堂快问</h1>
        {back && <button type="button" disabled={saving} onClick={back}>返回上一题</button>}
      </div>
      <div className="pcq-sheet">
        <div className="pcq-line"><Pencil/>开放题<small>{text.length}{text.length>=450?' / 500':''} 字</small></div>
        <textarea ref={field} aria-label="快问题面" value={text} readOnly={saving} maxLength={500}
          placeholder="输入你的问题…" onChange={e=>change(e.target.value)}/>
        <Send aria-hidden="true" className="pcq-plane"/>
      </div>
      <div className="pcq-actions">
        <div className="pcq-class"><UsersRound/><span title={groupNames}>{groupNames}</span> · {lesson.total} 人</div>
        {current ? <button type="button" className="pcq-primary" disabled={saving}
          onClick={()=>interact('collect',{activityId:current.id})}>先收卷第 {current.round} 轮</button> :
          <button type="button" className="pcq-primary" aria-label="发出快问" disabled={saving || !text.trim()}
            onClick={()=>interact('launch',{kind:'quiz',prompt:text.trim()},()=>{edit();sent();})}>
            <Send/>发给全班
          </button>}
      </div>
    </section>
    <section className="pcq-side">
      <div className="pcq-title"><h2>常用提问</h2></div>
      {prompts.map(([name,question],i)=><button type="button" key={name} className="pcq-template"
        aria-pressed={text===question} disabled={saving} onClick={()=>pick(question)}>
        <i>0{i+1}</i><span><b>{name}</b><span>{question}</span></span>
        {text===question ? <Check/> : <ArrowUpRight/>}
      </button>)}
    </section>
  </div>;
}

function Mark({reply, saving, interact}: Pick<DesktopToolProps,'saving'|'interact'> & {reply:Reply}) {
  const {id,name,revision,points,label} = reply;
  const grade = (next:number,note=label)=>interact('evaluate',{responseId:id,revision,points:next,label:note});
  return <div className="pcq-mark">
    <select aria-label={'评价 '+name} disabled={saving} value={label} onChange={e=>grade(points,e.target.value)}>
      <option value="">未评价</option>
      {Array.from(new Set(['流畅','需引导','思路清晰','继续努力',label])).filter(Boolean).map(x=><option key={x}>{x}</option>)}
    </select>
    <button type="button" data-scored={points>0} aria-label={'加分 '+name} disabled={saving || points>=10}
      title={points>=10?'已达 10 分':'加 1 分'} onClick={()=>grade(points+1)}>
      <ThumbsUp/>{points>0 ? '已 +'+points : '+1'}
    </button>
    {points>0 && <button type="button" aria-label={'撤分 '+name} disabled={saving}
      onClick={()=>grade(0)} title="撤分"><Undo2/></button>}
  </div>;
}

function Responses({lesson, round, saving, interact}: QuizProps) {
  const [query,search]=useState('');
  const [page,setPage]=useState(0);
  const list=useRef<HTMLDivElement>(null);
  const numbers=new Map(lesson.roster?.map(m=>[m.memberId,m.number]));
  const lowered=query.trim().toLocaleLowerCase();
  const answers=round.responses.filter(r=>[r.name,numbers.get(r.memberId),r.answer]
    .some(value=>value?.toLocaleLowerCase().includes(lowered))).reverse();
  const pages=Math.max(1,Math.ceil(answers.length/3));
  const index=Math.min(page,pages-1);
  const turn=(n:number)=>{ setPage(n); list.current?.scrollTo(0,0); };
  return <section className="pcq-side">
    <div className="pcq-title">
      <h2>学生回答</h2>
      <label className="pcq-search"><Search/>
        <input type="search" value={query} placeholder="搜索姓名或关键词" aria-label="搜索姓名或关键词"
          onChange={e=>{search(e.target.value);turn(0);}}/>
      </label>
    </div>
    <div className="pcq-list" ref={list}>
      {answers.slice(index*3,index*3+3).map(reply=>
        <article className="pcq-response" key={reply.id}>
          <div className="pcq-line">
            <strong>{reply.name}</strong>
            <small>{numbers.get(reply.memberId)}</small>
            {reply.createdAt && <time title="首次提交时间" dateTime={reply.createdAt}>{activityTime.format(new Date(reply.createdAt))}</time>}
            {round.closedAt && !lesson.endedAt ? <Mark {...{reply,saving,interact}}/> :
              <span className="pcq-rating">{reply.label}{reply.points>0 && ' +'+reply.points}</span>}
          </div>
          <p>{reply.answer}</p>
        </article>)}
      {!answers.length && <p className="pcq-empty">{lowered ? '没有匹配的回答' : round.closedAt?'本轮无人提交':'等待学生回答'}</p>}
    </div>
    <div className="pcq-pager">
      <button type="button" aria-label="上一页" disabled={!index} onClick={()=>turn(index-1)}><ChevronLeft/></button>
      <span aria-live="polite">{index+1} / {pages}</span>
      <button type="button" aria-label="下一页" disabled={index+1>=pages} onClick={()=>turn(index+1)}><ChevronRight/></button>
    </div>
  </section>;
}

function Collection(props: QuizProps & {compose:()=>void}) {
  const {lesson,round,projection,compose,interact,saving,switcher}=props;
  const [prompt]=useDraft(lesson.id+':prompt:quiz');
  const open=!round.closedAt && !lesson.endedAt;
  return <div className="pcq pcq-collect">
    <section className="pcq-left">
      <div className="pcq-title"><h1>随堂快问</h1>
        <span className="pcq-state" data-live={open}>{open?'收集中':'已收卷'}</span>{switcher}
      </div>
      <div className="pcq-sheet">
        <div className="pcq-line"><Send/>已发给全班</div>
        <p tabIndex={0} className="pcq-prompt">{round.prompt}</p>
        {open && projection}
      </div>
      <div className="pcq-progress">
        已收 <b>{round.count}</b> / {lesson.total} 份
        <progress aria-label="收卷进度" value={round.count} max={lesson.total || 1}/>
      </div>
      {!lesson.endedAt && <div className="pcq-actions">
        <button type="button" className="pcq-secondary" disabled={saving} onClick={compose}>{prompt?.text.trim() ? <><Pencil/>继续编辑</> : <><Plus/>新问题</>}</button>
        {open && <button type="button" className="pcq-primary" disabled={saving}
          onClick={()=>interact('collect',{activityId:round.id})}>收卷</button>}
      </div>}
    </section>
    <Responses {...props}/>
  </div>;
}

function Answer({round, lesson, saving, interact, switcher, choose}:QuizProps) {
  const [draft,edit]=useDraft(lesson.id+':answer:'+round.id);
  const [editing,setEditing]=useState(false);
  const [expanded,expand]=useState(false);
  const mine=round.responses[0];
  const revision=mine?.revision ?? 0;
  const text=draft?.text ?? mine?.answer ?? '';
  const changed=!!draft && draft.revision!==revision && text.trim()!==mine?.answer;
  const closed=!!round.closedAt || !!lesson.endedAt;
  const eligible=lesson.status==='present' && !closed;
  const writing=eligible && (!mine || editing || !!draft);
  const reset=()=>{edit();setEditing(false);expand(false);};
  const canSend=writing && !saving && !changed && text.trim() && text.trim()!==mine?.answer;
  const leftover=!!draft?.text.trim() && draft.text.trim()!==mine?.answer;
  return <section className="pcq pcq-answer" data-expanded={writing && expanded}
    onKeyDown={e=>{if (expanded && e.key==='Escape') {e.stopPropagation();expand(false);}}}>
    <div className="pcq-line"><h2>随堂快答</h2>{switcher}</div>
    <h1 className="pcq-prompt" tabIndex={0}>{round.prompt}</h1>
    {writing ? <form onSubmit={e=>{
      e.preventDefault();
      if (canSend) interact('answer',{activityId:round.id,answer:text.trim(),revision},reset);
    }}>
      <div className="pcq-pad">
        <div className="pcq-line">
          <Pencil/><b>我的回答</b>{mine && <span>修改中</span>}
          <small>{text.length}{text.length>=5500?' / 6000':''} 字</small>
          <button type="button" aria-label={expanded?'收起编辑':'展开编辑'} onClick={()=>expand(!expanded)}>
            {expanded ? <Minimize/> : <Maximize/>}
          </button>
        </div>
        <textarea aria-label="我的回答" rows={3} maxLength={6000} placeholder="写下你的思路…" value={text}
          readOnly={saving} onChange={e=>edit({text:e.target.value,revision:draft?.revision ?? revision})}/>
      </div>
      {changed && <div className="pcq-conflict" role="alert">
        <b>已提交的回答有更新</b><p>{mine?.answer}</p>
        <button type="button" disabled={saving} onClick={()=>edit({text,revision})}>保留我的草稿</button>
        <button type="button" disabled={saving} onClick={reset}>采用已提交内容</button>
      </div>}
      <div className="pcq-actions">
        {mine && !changed && <button type="button" disabled={saving} onClick={reset}>取消</button>}
        <button type="submit" disabled={!canSend} className="pcq-primary"><Send/>提交快答</button>
      </div>
    </form> : <>
      {mine ? <div className="pcq-pad">
        <div className="pcq-line"><Check/><b>已提交</b>{!closed && <span>第 {revision} 版</span>}
          <small>{mine.label}{mine.points>0 && ' +'+mine.points+' 分'}</small>
        </div>
        <p>{mine.answer}</p>
      </div> : <p className="pcq-empty">{closed?'本轮未提交':'签到后可以回答'}</p>}
      {leftover && <div className="ia-draft pcq-conflict">
        <b>未提交的草稿 · 刷新或退出后清除</b><p>{text}</p>
        <button type="button" onClick={reset}>丢弃草稿</button>
      </div>}
      <div className="pcq-actions">
        {closed ? <span>已收卷</span> : !eligible ?
          <button type="button" className="pcq-primary" onClick={()=>choose('attendance')}>去签到</button> :
          <button type="button" className="pcq-primary" disabled={saving} onClick={()=>setEditing(true)}>
            <Pencil/>修改快答
          </button>}
      </div>
    </>}
  </section>;
}

export function DesktopQuiz(props: DesktopToolProps) {
  const {lesson,teacher}=props;
  const [selected,pick]=useState('');
  const [composing,compose]=useState(false);
  const all=lesson.activity.rounds.filter(r=>r.kind==='quiz').sort((a,b)=>b.round-a.round);
  const current=all.find(r=>r.id===selected) ?? all[0];
  const live=all.find(r=>!r.closedAt);
  if (teacher && !lesson.endedAt && (!current || composing)) {
    return <Compose {...props} current={live} back={current ? ()=>compose(false) : undefined}
      sent={()=>{pick('');compose(false);}}/>;
  }
  if (!current) return <section className="pcq pcq-wait"><Send/><h1>{lesson.endedAt?'本节没有快答记录':'等待老师发起快问'}</h1></section>;
  const switcher=all.length>1 && <div className="pcq-round">
    <select aria-label="查看轮次" value={current.id} onChange={e=>pick(e.target.value===all[0].id?'':e.target.value)}>
      {all.map(r=><option key={r.id} value={r.id}>第 {r.round} 轮{r.closedAt?' · 已收卷':' · 收集中'}</option>)}
    </select>
    {live && current.id!==live.id && <button type="button" onClick={()=>pick('')}>返回当前轮</button>}
  </div>;
  return teacher ? <Collection key={current.id} {...props} round={current} switcher={switcher} compose={()=>compose(true)}/> :
    <Answer key={current.id} {...props} round={current} switcher={switcher}/>;
}
