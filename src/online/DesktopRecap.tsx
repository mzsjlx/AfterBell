import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Bookmark, Check, ChevronRight, CircleHelp, Flag,
  NotebookPen, Pencil, RefreshCw, ThumbsUp, X } from 'lucide-react';
import { classKinds, type Pace } from './activity';
import { RoundDetails } from './Interactions';
import { attendance, lectureTitle, pacePercent } from './classroom-summary';
import { useRecap, type RecapRoom, type RecapState } from './use-recap';
import type { Lesson } from './lesson';
import './desktop-recap.css';

type View = RecapRoom & {state:RecapState};

function totals(lesson:Lesson) {
  const {rounds,feedback,questions}=lesson.activity;
  const count=(kind:'hand'|'quiz')=>rounds.reduce((n,r)=>r.kind===kind?n+r.count:n,0);
  return {hands:count('hand'),answers:count('quiz'),pace:pacePercent(feedback),
    votes:feedback.reduce((n,f)=>n+f.good+f.fast+f.slow,0),unresolved:questions.filter(q=>!q.resolved).length};
}

function Notes({text,teacher}:{text:string;teacher:boolean}) {
  // Keep paragraphs without headings intact, including line breaks in a teacher's own notes.
  const rows=text.trim().split(/\n\s*\n|\n(?=[^：:\n]{1,14}[：:])/u);
  const icons=[ThumbsUp,CircleHelp,Flag];
  return <div className="pcc-notes" tabIndex={0} aria-label={teacher?'复盘要点':'课堂笔记正文'}>
    {rows.map((line,index)=>{
      const match=/^([^：:\n]{1,14})[：:]\s*([\s\S]+)$/u.exec(line);
      const Icon=icons[index]??NotebookPen;
      return <article key={index}>
        {teacher?<Icon/>:<i>{String(index+1).padStart(2,'0')}</i>}
        <div>{match && <h3>{match[1]}</h3>}<p>{match?.[2] ?? line}</p></div>
      </article>;
    })}
  </div>;
}

function Review({lesson,state}:View) {
  const {text,kind,stale,edit,open,submit,generate,saving,writing}=state;
  const {hands,answers,unresolved}=totals(lesson);
  const {questions,recap}=lesson.activity;
  const group=lesson.groups[0];
  return <section className="pcc pcc-review">
    <div className="pcc-line pcc-crumb">课堂复盘 <span>/</span> <b>保存课堂复盘</b></div>
    <div className="pcc-columns">
      <section>
        <div className="pcc-line"><h2>{lectureTitle(group)}</h2><small>{state.dirty?'草稿':'复核'}</small></div>
        <div className="pcc-banner">
          <strong>{group.lectureTitle || group.name}</strong>
          <span>到课 {lesson.present} / {lesson.total} 人　·　快答 {answers} 份</span>
        </div>
        <dl>{[['课堂互动',hands+' 次'],['学生疑问',questions.length+' 个'],['课后跟进',unresolved+' 个问题']].map(([title,value])=>
          <div className="pcc-line" key={title}><dt>{title}</dt><dd>{value}</dd></div>)}</dl>
        {stale && <div className="pcc-diff" role="alert">
          <h3>复盘已有更新 · 第 {recap?.revision} 版</h3>
          <p>{recap?.summary}</p>
          <button disabled={writing} onClick={state.keep}>保留我的草稿</button>
          <button disabled={writing} onClick={state.acceptLatest}>采用最新复盘</button>
        </div>}
      </section>
      <section>
        <div className="pcc-line"><h2>复盘要点</h2>
          <select aria-label="复盘课型" disabled={writing} value={kind} onChange={e=>edit(text,e.target.value)}>
            {classKinds.map(k=><option key={k}>{k}</option>)}
          </select>
        </div>
        <textarea aria-label="复盘内容" maxLength={2000} value={text} readOnly={writing}
          placeholder="记录课堂亮点、薄弱点和下节建议" onChange={e=>edit(e.target.value)}/>
        <div className="pcc-line pcc-counter"><span>{text.length} / 2000</span>
          <button disabled={writing || stale} onClick={generate}><RefreshCw/>重新生成</button>
        </div>
        <p className="pcc-hint">根据课堂统计整理，保存后学生可见。</p>
        {state.message && <p role="status">{state.message}</p>}
      </section>
    </div>
    <footer className="pcc-line">
      <button disabled={writing} onClick={()=>open(false)}>保留草稿</button>
      <button className="pcc-action" disabled={saving || stale || !text.trim()}
        onClick={()=>submit('save')}>保存复盘</button>
    </footer>
  </section>;
}

function Rhythm({lesson,state,interact}:View) {
  const {rounds,feedback}=lesson.activity;
  const round=rounds.at(-1)?.round ?? 0;
  const mine=feedback.find(f=>f.round===round)?.mine;
  const options:[Pace,string][]=[['good','节奏正好'],['fast','想慢一点'],['slow','想快一点']];
  return <section className="pcc-rhythm">
    <h3>听课节奏</h3>
    <div>{options.map(([pace,label])=><button key={pace} disabled={state.saving || lesson.status!=='present'}
      aria-pressed={mine===pace} onClick={()=>interact('pace',{pace,round})}>{label}{mine===pace && <Check/>}</button>)}</div>
  </section>;
}

function Summary(view:View) {
  const {lesson,teacher,state,choose,go,interact}=view;
  const {present,total,activity,groups}=lesson;
  const {rounds,questions,saved,recap}=activity;
  const {hands,answers,pace,votes}=totals(lesson);
  const group=groups[0];
  const [groupId,selectGroup]=useState(group.id);
  const selected=groups.find(g=>g.id===groupId)??group;
  const last=rounds.filter(r=>r.kind==='quiz').at(-1);
  const {text,open,generate,saving}=state;
  const showReview=()=>open(true);
  return <section className="pcc pcc-main" data-role={teacher?'teacher':'student'}>
    <div className="pcc-line pcc-heading">
      <h1>{teacher?'课堂复盘':'课堂小结'}</h1>
      {groups.length>1 && <select aria-label="查看班级" value={selected.id} onChange={e=>selectGroup(e.target.value)}>
        {groups.map(g=><option key={g.id} value={g.id}>{g.groupName}</option>)}
      </select>}
      <button onClick={()=>go({page:'history',groupId:selected.id,initialGroup:selected.id})}>
        {teacher?'往期复盘':'往期小结'}<ChevronRight/>
      </button>
    </div>
    <div className="pcc-metrics">
      {teacher ? <>
        <span>出勤 <b>{present} / {total}</b></span><span>互动 <b>{hands} 次</b></span>
        <span>快答 <b>{answers} 份</b></span>
        <span>同频 <b>{pace==null?'暂无反馈':pace+'%'}</b>{votes>0 && <em>{votes} {activity.feedback.length>1?'人次':'人'}反馈</em>}</span>
      </> : <>
        <span>考勤 <b>{attendance(lesson.status)}</b></span>
        <span>互动加分 <b className="pcc-points">{activity.score>0?'+':''}{activity.score} 分</b></span>
        <span>随堂快答 <b>{!last?'未发起':last.responses.length?'已提交':'未提交'}</b></span>
      </>}
    </div>
    <div className="pcc-tabs">
      <strong>{teacher?'课堂总结':'核心要点'}</strong>
      <button className="pcc-questions" onClick={()=>choose('feedback')}>{teacher?'疑问':'提问'} {questions.length}</button>
      <button disabled={saving} onClick={()=>go({page:'materials',library:'course',groupId:selected.id,lessonId:lesson.id})}>资料</button>
      <button onClick={()=>choose('hand')}>抢答</button>
    </div>
    <div className="pcc-spread">
      <section className="pcc-paper">
        <div className="pcc-line">
          <h2>{teacher?'小铃复盘':'课堂笔记'}</h2>
          {teacher ? <>
            {(state.hasDraft || recap) && <button disabled={saving} onClick={showReview}><Pencil/>编辑复盘</button>}
            <button disabled={saving || state.stale} onClick={generate}><RefreshCw/>{state.hasDraft || recap?'重新生成':'生成复盘'}</button>
          </> : <button aria-label={saved?'取消收藏':'收藏本节'} aria-pressed={saved} disabled={saving}
            onClick={()=>interact('bookmark',{saved:!saved})}><Bookmark fill={saved?'currentColor':'none'}/>{saved?'取消收藏':'收藏笔记'}</button>}
        </div>
        {text.trim()?<Notes text={text} teacher={teacher}/>:<div className="pcc-empty">
          <NotebookPen/><b>{teacher?'还没有复盘内容':'老师还未发布小结'}</b>
          {teacher && <button onClick={showReview}>手动填写</button>}
        </div>}
      </section>
      {teacher ? <div className="pcc-cover">
        <div title={lectureTitle(selected)}>{selected.lectureNo && <span>第 {selected.lectureNo} 讲</span>}
          <b>{selected.lectureTitle || selected.name}</b>
        </div>
        <div className="pcc-reading" aria-hidden="true"/>
        <button className="pcc-action" disabled={saving} onClick={state.hasDraft || recap?showReview:generate}>
          {state.stale?'核对最新版':state.dirty?(text.trim()?'保存复盘卡片':'继续编辑'):recap?'查看已保存复盘':'生成复盘卡片'}
        </button>
      </div> : <div className="pcc-study">
        <div className="pcc-book"/>
        <button className="pcc-action" disabled={saving} onClick={()=>go({page:'agent',groupId:selected.id,
          q:'结合《'+(selected.lectureTitle || selected.name)+'》的核心要点，出 1 道理解自测题考我。'})}>让小铃出一道自测题<ArrowUpRight/></button>
        {lesson.endedAt ? <button onClick={()=>choose('feedback')}>查看听课节奏<ChevronRight/></button> : <Rhythm {...view}/>}
      </div>}
    </div>
    {teacher && (state.stale || recap || state.dirty) && <p className="pcc-status" role="status">
      {state.stale?'复盘已有更新，请先核对。':state.dirty?'本页草稿 · 尚未发布':'已保存 · 第 '+recap?.revision+' 版'}
    </p>}
    <details className="pcc-detail"><summary>各轮记录</summary><RoundDetails lesson={lesson} teacher={teacher}/></details>
  </section>;
}

function Confirm({lesson,state,choose,dismiss}:View) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  const {hands,answers}=totals(lesson);
  const {saving,writing,dirty,stale,retry,submit,cancel}=state;
  const open=lesson.activity.rounds.filter(r=>!r.closedAt);
  const pending=lesson.roster?.filter(s=>s.status==='pending').length;
  const blocked=saving || !!pending || !!lesson.endedAt;
  const publish=dirty && !stale && !!state.text.trim();
  const saveFailed=retry?.phase==='recap';
  return <dialog ref={ref} className={'pcc-dialog '+(retry?'pcc-retry':'pcc-finish')} aria-labelledby="pcc-confirm-title"
    onCancel={e=>{e.preventDefault();cancel();}}>
    <button className="pcc-x" aria-label="关闭" disabled={writing} onClick={cancel}><X/></button>
    {retry ? <>
      <h2 id="pcc-confirm-title">{saveFailed?'复盘还没有保存':'下课结果待确认'}</h2>
      <p>{saveFailed?'本次课堂内容仍在当前页。可以返回检查，也可以重新保存。':'将先核对本节课堂状态，已下课的记录不会再次提交。'}</p>
      <div role="alert">{retry.message}</div>
      <footer>
        <button disabled={writing} onClick={cancel}>返回检查</button>
        <button className="pcc-action" disabled={saving} onClick={()=>submit(retry.intent)}>
          {writing?'正在核对…':saveFailed?'重新保存':'重新下课'}
        </button>
      </footer>
    </> : <>
      <h2 id="pcc-confirm-title">结束本堂授课？</h2>
      <p>{lesson.groups[0].name}　/　{lesson.groups.map(g=>g.groupName).join('、')}</p>
      <div className="pcc-counts">
        <span><b>{lesson.present} / {lesson.total}</b>出勤</span>
        <span><b>{hands} 次</b>互动</span>
        <span><b>{answers} 份</b>快答</span>
      </div>
      <p>考勤、加分和快答将自动归档。</p>
      {open.length>0 && <p>{open.map(r=>r.kind==='quiz'?'快问未收卷':'抢答进行中').join('，')}，下课时将自动结束。</p>}
      {state.message && <p role="status">{state.message}</p>}
      {lesson.endedAt ? <p>课堂已结束</p> : pending ? <>
        <p>还有 {pending} 份补签申请待审批。</p>
        <button className="pcc-action" onClick={()=>{dismiss();choose('attendance');}}>处理补签</button>
      </> : <>
        {dirty && <p>{publish?'保存后学生可见本次复盘。选择「仅下课」不会发布草稿。':'复盘内容待核对，请先返回检查。'}</p>}
        <button className="pcc-action" disabled={blocked || (dirty && !publish)} onClick={()=>submit('practice')}>
          下课并去布置巩固练习<ArrowRight/>
        </button>
        {publish && <button className="pcc-border" disabled={blocked} onClick={()=>submit('finish')}>仅保存复盘并下课</button>}
        <button className={dirty?'pcc-quiet':'pcc-border'} disabled={blocked} onClick={()=>submit('only')}>
          {dirty?'仅下课，不发布草稿':'仅下课'}
        </button>
      </>}
      <button className="pcc-quiet" disabled={writing} onClick={cancel}>取消</button>
    </>}
  </dialog>;
}

export default function DesktopRecap(room:RecapRoom) {
  const state=useRecap(room);
  const view={...room,state};
  return <>
    {room.active==='recap' && (room.teacher && state.review ? <Review {...view}/> : <Summary {...view}/>)}
    {state.dialog && <Confirm {...view}/>}
  </>;
}
