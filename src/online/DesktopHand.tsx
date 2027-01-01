import { useState, useEffect, type ReactNode } from 'react';
import { Check, ChevronRight, CornerDownLeft, Hand, History, MessageCircle, Search, Send, Shuffle } from 'lucide-react';
import { activityTime, useDraft, type Reply, type Round } from './activity';
import type { DesktopToolProps } from './DesktopInteractions';
import './desktop-hand.css';

const tags = ['思路清晰','推导严谨','直觉敏锐','积极互动','需课后引导'];
const stateText = {raised:'已举手',withdrawn:'已撤回',approved:'待确认',confirmed:'已确认回答',answered:'已提交'};
const target = (reply:Reply)=>({responseId:reply.id,revision:reply.revision});
type HandView = DesktopToolProps & {
  round?:Round; open:boolean; tools:ReactNode; feedback:ReactNode;
};

function Student({lesson, saving, interact, round, open, tools, feedback, choose, rounds, show}:HandView & {
  rounds:Round[]; show:(id:string)=>void;
}) {
  const reply = round?.responses[0];
  const [raisedId,remember] = useState('');
  useEffect(()=>{
    if (reply?.status==='raised') remember(reply.id);
    if (reply?.status==='withdrawn') remember('');
  },[reply?.id,reply?.status]);
  const present = lesson.status==='present';
  const approved = reply?.status==='approved';
  const raised = reply?.status==='raised';
  const confirmed = reply?.status==='confirmed';
  const title = !open ? lesson.endedAt ? '本堂互动已结束' : round ? '本轮抢答已结束' : '等待老师发起抢答' :
    !present ? '签到后可抢答' : approved ? raisedId===reply.id ? '老师已同意你的抢答' : '老师邀请你发言' :
    confirmed ? '已确认回答' : raised ? '已举手，等待老师回应' : '准备好发言了吗？';
  // Student snapshots only include this person's replies, never a public roll.
  const history = rounds.filter(item=>item.responses.length);
  return <div className="pch pch-student">
    <section className="pch-stage">
      <b>课堂互动</b>
      <h1 aria-live="polite">{title}</h1>
      {round?.prompt && <p>{round.prompt}</p>}
      <div className="pch-podium" aria-hidden="true"><i/><span/></div>
      {open && round && !confirmed && <button type="button" className="pch-main" disabled={saving || !present}
        aria-label={approved?'确认回答':raised?'撤回举手':'举手抢答'}
        onClick={()=>{
          if (approved) interact('confirm',target(reply));
          else if (raised) interact('withdraw',target(reply));
          else interact('raise',{activityId:round.id});
        }}>{approved ? <>我准备好了<CornerDownLeft/></> : <><Hand/>{raised?'取消举手':'举手抢答'}</>}</button>}
      {open && !present && <button type="button" onClick={()=>choose('attendance')}>去签到<ChevronRight/></button>}
      {feedback}
    </section>
    <section className="pch-record">
      <div className="pch-row"><h2>互动记录 <small>{history.length}</small></h2>{tools}</div>
      {!history.length && <p>暂无互动记录</p>}
      {history.map(item=>{
        const r=item.responses[0];
        return <button type="button" className="pch-event" key={item.id} onClick={()=>show(item.id)}
          aria-pressed={item===round}>
          <b>第 {item.round} 轮　{r.name}</b>
          {r.points>0 && <strong>+{r.points} 分</strong>}
          <span>{r.createdAt && <time dateTime={r.createdAt}>{activityTime.format(new Date(r.createdAt))} · </time>}{stateText[r.status]}{r.label && ' · '+r.label}{item.closedAt && ' · 已结束'}</span>
        </button>;
      })}
    </section>
  </div>;
}

function Score({reply,saving,interact}:Pick<DesktopToolProps,'saving'|'interact'> & {reply:Reply}) {
  const {points,label,name}=reply;
  const update=(value:number,note=label)=>interact('evaluate',{...target(reply),points:value,label:note});
  return <>
    <div className="pch-row pch-points">
      <h3>本轮加分</h3>
      {[1,2,3].map(value=><button type="button" key={value}
        aria-label={name+' 本轮设为 '+value+' 分'} disabled={saving} aria-pressed={points===value}
        onClick={()=>update(value)}>+{value} 分</button>)}
    </div>
    <div className="pch-row pch-sub">
      <h3>课堂评价</h3>
      <select aria-label={'评价 '+name} disabled={saving} value={label} onChange={e=>update(points,e.target.value)}>
        <option value="">未评价</option>
        {[...new Set([...tags,'流畅','需引导','继续努力',label])].filter(Boolean).map(s=><option key={s}>{s}</option>)}
      </select>
      <button type="button" disabled={saving || points>=10} aria-label={'加分 '+name}
        onClick={()=>update(points+1)}>加 1 分</button>
      {points>0 && <button type="button" disabled={saving} aria-label={'撤分 '+name} onClick={()=>update(0)}>撤分</button>}
    </div>
    <div className="pch-tags">{tags.map(tag=><button key={tag} disabled={saving} type="button"
      aria-pressed={label===tag} onClick={()=>update(points,label===tag?'':tag)}>
      {tag}{label===tag && <Check size={18}/>}</button>)}</div>
  </>;
}

function Teacher({lesson,round,saving,interact,tools,open,feedback,compose}:HandView & {compose:ReactNode}) {
  const [history,toggle]=useState(false);
  const [person,focus]=useState('');
  const [query,search]=useState('');
  const [limit,more]=useState(16);
  const [who,select]=useState('');
  const [expanded,expand]=useState(false);
  const replies=round?.responses.filter(r=>r.status!=='withdrawn')||[];
  const called=replies.filter(r=>r.status==='confirmed' || r.status==='approved');
  const speaker=called.find(r=>r.id===person) ?? called.at(-1);
  const numbers=new Map(lesson.roster?.map(s=>[s.memberId,s.number]));
  const unavailable=new Set(called.map(r=>r.memberId));
  const eligible=lesson.roster?.filter(s=>s.status==='present' && !unavailable.has(s.memberId)) || [];
  const selected=eligible.some(s=>s.memberId===who)?who:'';
  const present=new Set(eligible.map(s=>s.memberId));
  const call=(memberId?:string)=>interact('call',{activityId:round?.id,memberId},activity=>{
    select('');
    // A call can reuse an earlier hand raise, so the newest row need not be the new speaker.
    const invited=activity.rounds.find(item=>item.id===round?.id)?.responses.filter(r=>
      (r.status==='approved' || r.status==='confirmed') && (memberId ? r.memberId===memberId : !unavailable.has(r.memberId)));
    if (invited?.length===1) focus(invited[0].id);
  });
  const queue=replies.filter(r=>r.status==='raised');
  const records=!open || history;
  const term=query.trim().toLowerCase();
  const matches=(row:{name:string;memberId:string})=>(row.name+' '+numbers.get(row.memberId)).toLowerCase().includes(term);
  const people=eligible.filter(matches);
  const found=replies.filter(matches);
  const reset=()=>{search('');more(16);expand(false);};
  return <div className="pch pch-teacher">
    <section className="pch-panel">
      <div className="pch-row pch-header">
        <h1>课堂互动</h1>
        {feedback}
        {open && <button type="button" disabled={saving}
          onClick={()=>interact('collect',{activityId:round?.id})}>结束抢答</button>}
      </div>
      {compose}
      {round?.prompt && <p className="pch-prompt">{round.prompt}</p>}
      {(open || speaker) && <div className="pch-speaker">
        <Send className="pch-plane" strokeWidth={1.45} aria-hidden="true"/><div className="pch-pet" aria-hidden="true"/>
        <b>{!open?'互动记录':speaker?.status==='approved'?'等待学生确认':speaker?'抢答发言中':'课堂点名'}</b>
        <strong title={speaker?.name}>{speaker?.name || '邀请发言'}</strong>
        {speaker && <small>{numbers.get(speaker.memberId)}{speaker.points>0 && '　+'+speaker.points+' 分'}{speaker.label && ' · '+speaker.label}</small>}
        {open && <button type="button" aria-label="随机点名" disabled={saving || !eligible.length}
          onClick={()=>call()}><Shuffle size={20}/>{speaker?'换一位':'随机点名'}</button>}
      </div>}
      {speaker?.status==='confirmed' && !lesson.endedAt && <Score reply={speaker} {...{saving,interact}}/>}
    </section>
    <section className="pch-side">
      <div className="pch-row">
        <h2>{records?'互动记录':'正在抢答'}　{records?replies.length:queue.length} 人</h2>
        {tools}
      </div>
      {open && <button type="button" className="pch-history" aria-pressed={history}
        onClick={()=>{reset();toggle(!history);}}><History size={18}/>{history?'返回点名':'互动记录 '+replies.length}</button>}
      {!records && !expanded && <>
        <div className="pch-queue">
          {!queue.length && <p>暂无举手</p>}
          {queue.map((r,i)=><div key={r.id} className="pch-line">
            <span>{String(i+1).padStart(2,'0')}</span><b>{r.name}<small>{numbers.get(r.memberId)}</small></b>
            <button type="button" disabled={saving || !present.has(r.memberId)} aria-label={'批准抢答 '+r.name}
              onClick={()=>interact('approve',target(r),()=>focus(r.id))}>{present.has(r.memberId)?'同意回答':'未签到'}</button>
          </div>)}
        </div>
      </>}
      {!records && <div className="pch-row pch-directed">
        <h2>指定互动</h2>
        <button type="button" aria-expanded={expanded} onClick={()=>expand(!expanded)}>
          {expanded?'收起':'全部'}<ChevronRight size={19}/></button>
      </div>}
      {round && <label className="pch-find"><Search/><input type="search" value={query}
        aria-label={records?'查找课堂回答':'搜索点名名单'} placeholder="搜索姓名或学号"
        onChange={e=>{search(e.target.value);more(16);}}/></label>}
      <div className="pch-people">
        {records ? <>
          {found.slice(0,limit).map(r=><div key={r.id} className="pch-line">
            <b>{r.name}<small>{numbers.get(r.memberId)} · {stateText[r.status]} {r.label} {r.points>0 && '+'+r.points+' 分'}</small></b>
            {r.status==='raised' && open && <button type="button" disabled={saving || !present.has(r.memberId)} aria-label={'批准抢答 '+r.name}
              onClick={()=>interact('approve',target(r),()=>focus(r.id))}>{present.has(r.memberId)?'同意回答':'未签到'}</button>}
            {(r.status==='approved'||r.status==='confirmed') && <button type="button" aria-pressed={speaker===r}
              aria-label={'查看互动 '+r.name} onClick={()=>focus(r.id)}>{r.status==='confirmed'&&!lesson.endedAt?'评价':'查看'}</button>}
          </div>)}
          {!found.length && <p>{term?'没有匹配的回答':'暂无互动记录'}</p>}
        </> : <>
          {people.slice(0,limit).map(row=><div key={row.memberId} className="pch-line">
            <b>{row.name}<small>{row.number}</small></b>
            <button type="button" aria-label={'点名 '+row.name+' · '+row.number} disabled={saving}
              onClick={()=>call(row.memberId)}>点名</button>
          </div>)}
          {!people.length && <p>{term?'没有找到这位同学':'暂无可点名学生'}</p>}
        </>}
        {(records?found:people).length>limit && <button type="button" onClick={()=>more(limit+16)}>
          {records?'显示更多回答':'显示更多学生'}</button>}
      </div>
      {!records && <div className="pch-row pch-manual">
        <select aria-label="点名学生" value={selected} disabled={saving || !eligible.length} onChange={e=>select(e.target.value)}>
          <option value="">按学号点名</option>
          {eligible.map(s=><option key={s.memberId} value={s.memberId}>{s.name} · {s.number}</option>)}
        </select>
        <button type="button" disabled={saving || !selected} onClick={()=>call(selected)}>指定点名</button>
      </div>}
    </section>
  </div>;
}

export function DesktopHand(props:DesktopToolProps) {
  const {lesson,teacher,saving,interact,choose}=props;
  const [id,pick]=useState('');
  const [draft,edit]=useDraft(lesson.id+':prompt:hand');
  const text=draft?.text || '';
  const rounds=lesson.activity.rounds.filter(r=>r.kind==='hand').sort((a,b)=>b.round-a.round);
  const active=rounds.find(r=>!r.closedAt && !lesson.endedAt);
  const round=rounds.find(r=>r.id===id) ?? rounds[0];
  const open=!!active && active===round;
  const show=(key:string)=>pick(key===rounds[0]?.id?'':key);
  const tools=round && <div className="pch-round">
    <select aria-label="查看轮次" value={round.id} onChange={e=>show(e.target.value)}>
      {rounds.map(r=><option key={r.id} value={r.id}>第 {r.round} 轮 · {r.closedAt?'已结束':'进行中'}</option>)}
    </select>
    {active && !open && <button type="button" onClick={()=>pick('')}>返回进行中的第 {active.round} 轮</button>}
  </div>;
  const feedback=<button type="button" aria-label="反馈" className="pch-feedback" onClick={()=>choose('feedback')}>
    <MessageCircle size={19}/>反馈
    {teacher && lesson.activity.questions.some(q=>!q.resolved) && <i/>}
  </button>;
  const compose=teacher && !active && !lesson.endedAt && <div className="pch-compose">
    <h3>新一轮抢答</h3>
    <textarea aria-label="抢答题面" maxLength={500} rows={3} readOnly={saving} value={text}
      placeholder="题面选填，也可以口头提问" onChange={e=>edit({text:e.target.value,revision:0})}/>
    <div className="pch-row"><span>{text.length} / 500</span>
      <button type="button" className="pch-main" disabled={saving}
        onClick={()=>interact('launch',{kind:'hand',prompt:text.trim()},()=>{edit();pick('');})}>
        <Hand size={20}/>开始抢答</button>
    </div>
  </div>;
  const view={...props,round,open,tools,feedback};
  return teacher ? <Teacher key={round?.id} {...view} compose={compose}/> : <Student {...view} rounds={rounds} show={show}/>;
}
