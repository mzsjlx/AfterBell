import { useState } from 'react';
import { Activity, Check, ChevronDown, ChevronRight, Hand, Send, ThumbsUp } from 'lucide-react';
import { activityTime, useDraft, type Pace, type Question } from './activity';
import { attendance, pacePercent } from './classroom-summary';
import type { DesktopToolProps } from './DesktopInteractions';
import './desktop-feedback.css';

const options: [Pace,string][] = [['fast','太快了'],['good','刚刚好'],['slow','太慢了']];
const roundName = (n: number) => n ? '第 '+n+' 轮' : '首轮前';
type Filter = 'all' | 'open' | 'done';

function Tempo({lesson,teacher,saving,interact}: DesktopToolProps) {
  const {feedback,rounds} = lesson.activity;
  const [choice,set] = useState('');
  const round = choice ? Number(choice) : rounds.at(-1)?.round ?? 0;
  const stats = feedback.find(f=>f.round===round);
  const people = stats ? stats.fast+stats.good+stats.slow : 0;
  const percent = stats ? pacePercent([stats]) : null;
  const readOnly = teacher || !!lesson.endedAt || !!choice;
  return <section className="pcf-tempo">
    <div className="pcf-line">
      <h2>课堂节奏</h2>
      {rounds.length>0 && <select aria-label="反馈轮次" value={choice} onChange={e=>set(e.target.value)}>
        <option value="">当前 · {roundName(rounds.at(-1)!.round)}</option>
        {rounds.slice(0,-1).reverse().map(r=><option key={r.id} value={r.round}>{roundName(r.round)}</option>)}
        <option value="0">首轮前</option>
      </select>}
    </div>
    <div className="pcf-pace-board">
      <b><Activity size="1.5em"/>学生反馈</b>
      <strong>{percent==null?'暂无反馈':'同频 '+percent+'%'}</strong>
      <span>{people ? people+' 人反馈' : '收到反馈后显示比例。'}</span>
    </div>
    {options.map(([pace,label])=><div className="pcf-meter" key={pace}>
      {label}{people>0 && <progress max={people} value={stats?.[pace]??0} aria-label={label}/>}
      <span>{stats?.[pace]??0} 人</span>
    </div>)}
    {!readOnly && <div className="pcf-choices">
      {options.map(([pace,label])=><button type="button" key={pace} disabled={saving || lesson.status!=='present'}
        aria-pressed={stats?.mine===pace} onClick={()=>interact('pace',{round,pace})}>{label}</button>)}
    </div>}
  </section>;
}

function QuestionRow({q,room}: {q:Question;room:DesktopToolProps}) {
  const {lesson,teacher,saving,interact}=room;
  const canVote=!q.own && !q.resolved && !lesson.endedAt;
  return <article className="pcf-question">
    {teacher && <div className="pcf-votes"><b>{q.votes}</b>人同问</div>}
    <div className="pcf-text">
      <div>
        <strong>{q.anonymous?'匿名同学':q.author}</strong>
        {q.own && <span>我</span>}
        {!q.anonymous && q.createdAt && <time dateTime={q.createdAt}>{activityTime.format(new Date(q.createdAt))}</time>}
        <span>{roundName(q.round)}</span>
        {!teacher && q.resolved && <small><Check size="1em"/>已讲 · {q.votes} 人同问</small>}
      </div>
      <p>{q.body}</p>
    </div>
    {teacher ? q.resolved ? <span className="pcf-resolved"><Check/>已讲解</span> :
      !lesson.endedAt && <button type="button" aria-label="标记已讲" disabled={saving}
        onClick={()=>interact('resolve',{questionId:q.id})}>标为已讲</button>
      : canVote ? <button type="button" aria-label={q.voted?'已同问':'同问'} aria-pressed={q.voted}
          disabled={saving || q.voted || lesson.status!=='present'} onClick={()=>interact('vote',{questionId:q.id})}>
          {q.voted?<Check/>:<ThumbsUp/>}{q.voted?'已同问':'我也想问'} · {q.votes}
        </button> : !q.resolved && <span>{q.votes} 人同问</span>}
  </article>;
}

export function DesktopFeedback(room:DesktopToolProps) {
  const {lesson,teacher,saving,interact,choose,go}=room;
  const {activity,groups}=lesson;
  const {rounds,questions,feedback}=activity;
  const [draft,edit]=useDraft(lesson.id+':ask');
  const text=draft?.text??'';
  const anonymous=!!draft?.anonymous;
  const round=rounds.at(-1)?.round??0;
  const stats=feedback.find(f=>f.round===round);
  const ratio=stats ? pacePercent([stats]) : null;
  const quizzes=rounds.filter(r=>r.kind==='quiz');
  const answered=quizzes.at(-1)?.responses.some(r=>r.status==='answered');
  const [filter,setFilter]=useState<Filter>('all');
  const [sort,order]=useState(teacher?'votes':'latest');
  const [limit,more]=useState(16);
  const [showPace,toggle]=useState(false);
  const waiting=questions.filter(q=>!q.resolved).length;
  const filters: [Filter,string,number][]=[['all','全部',questions.length],['open','待讲',waiting],['done','已讲',questions.length-waiting]];
  // The server supplies questions in chronological order. Keep that source array immutable.
  const rows=questions.filter(q=>filter==='all' || q.resolved===(filter==='done')).reverse();
  if (sort==='votes') rows.sort((a,b)=>b.votes-a.votes);
  const disabled=saving || lesson.status!=='present';
  const history=()=>go({page:'history',groupId:groups[0].id,initialGroup:groups[0].id});
  const empty=teacher && questions.length===0;
  const action=<button type="button" className="pcf-hand" onClick={()=>choose('hand')}><Hand size="1.1em"/>抢答</button>;
  const paceButtons=!lesson.endedAt && <div className="pcf-choices" role="group" aria-label="本轮匿名反馈">
    {options.map(([pace,label])=><button type="button" key={pace} disabled={disabled}
      aria-pressed={stats?.mine===pace} onClick={()=>interact('pace',{round,pace})}>{label}</button>)}
  </div>;
  const list=<section className="pcf-questions">
    <div className="pcf-line">
      <h2>{teacher?'课堂疑问':'同学提问'}</h2>
      {teacher && !!questions.length && <div className="pcf-filters" role="group" aria-label="疑问状态">
        {filters.map(([value,label,count])=><button type="button" key={value} aria-label={label} aria-pressed={filter===value}
          onClick={()=>{setFilter(value);more(16);}}>{label} {count}</button>)}
      </div>}
      {!teacher && !!questions.length && <button type="button" className="pcf-pending" aria-pressed={filter==='open'}
        onClick={()=>{setFilter(filter==='open'?'all':'open');more(16);}}>{filter==='open'?'查看全部':'只看待讲'}</button>}
      {!empty && <select aria-label="提问排序" value={sort} onChange={e=>{order(e.target.value);more(16);}}>
        <option value="latest">最新发布</option><option value="votes">同问最多</option>
      </select>}
    </div>
    {!rows.length && <div className="pcf-empty">
      <i aria-hidden="true"/><b>{filter==='open'?'暂无待讲问题':filter==='done'?'暂无已讲问题':'还没有提问'}</b>
      {empty && <span>同学提交的问题将在这里汇总。</span>}
    </div>}
    {rows.slice(0,limit).map(q=><QuestionRow key={q.id} q={q} room={room}/>)}
    {rows.length>limit && <button type="button" className="pcf-more" onClick={()=>more(limit+16)}>显示更多问题</button>}
  </section>;
  if (empty) return <div className="pcf pcf-zero">
    <div className="pcf-zero-body"><Tempo {...room}/>{list}</div>
    <footer>{action}<span>{groups.map(g=>g.groupName).join('、')}</span>
      <button type="button" onClick={history}>查看往期复盘</button>
      <button type="button" onClick={()=>choose('recap')}>课堂复盘</button>
    </footer>
  </div>;
  return <div className="pcf" data-student={!teacher}>
    <div className="pcf-line">
      <h1>{teacher?'课堂复盘':'课堂小结'}</h1>
      <button type="button" onClick={history}>{teacher?'往期复盘':'往期小结'}<ChevronRight size="1em"/></button>
    </div>
    <div className="pcf-totals">
      {teacher ? <>
        <span>出勤 <b>{lesson.present} / {lesson.total}</b></span>
        <span>互动 <b>{rounds.filter(r=>r.kind==='hand').reduce((n,r)=>n+r.count,0)} 次</b></span>
        <span>快答 <b>{quizzes.reduce((n,r)=>n+r.count,0)} 份</b></span>
        <button type="button" aria-expanded={showPace} aria-label="课堂节奏" onClick={()=>toggle(!showPace)}>
          同频 <b>{ratio==null?'暂无反馈':ratio+'%'}</b>
          {stats && <small>{stats.good+stats.fast+stats.slow} 人反馈</small>}<ChevronDown size="1em"/>
        </button>
      </> : <>
        <span>考勤 <b>{attendance(lesson.status)}</b></span>
        <span>互动加分 <b className="pcf-points">{activity.score>0?'+':''}{activity.score} 分</b></span>
        <span>随堂快答 <b>{answered?'已提交':quizzes.length?'未提交':'未发起'}</b></span>
        {paceButtons}
      </>}
    </div>
    {(showPace || (!teacher && lesson.endedAt)) && <Tempo {...room}/>}
    <div className="pcf-tabs">
      <button type="button" onClick={()=>choose('recap')}>{teacher?'课堂总结':'核心要点'}</button>
      {teacher && <span>疑问 {questions.length}</span>}
      {groups.length===1 && <button type="button" disabled={saving} onClick={()=>go({page:'materials',groupId:groups[0].id,library:'course',lessonId:lesson.id})}>资料</button>}
      {!teacher && <span>提问 {questions.length}</span>}
      {action}
    </div>
    <div className={teacher?'pcf-teacher':'pcf-student'}>
      {list}
      {!teacher && <section className="pcf-editor">
        <h2>我的提问</h2>
        <div className="pcf-line">
          <span>{lesson.endedAt?'课堂已结束':lesson.status!=='present'?'签到后可提问':anonymous?'发到班级 · 匿名':'发到班级 · 显示姓名'}</span>
          <label><input type="checkbox" checked={anonymous} disabled={disabled || !!lesson.endedAt}
            onChange={e=>edit({text,revision:0,anonymous:e.target.checked})}/>匿名提问</label>
        </div>
        <textarea value={text} aria-label="我的问题" maxLength={500} readOnly={disabled || !!lesson.endedAt}
          placeholder="写下还没弄懂的地方…" onChange={e=>edit({text:e.target.value,revision:0,anonymous})}/>
        <footer><small>{text.length} / 500</small>
          {!lesson.endedAt && <button type="button" aria-label="提交问题" disabled={disabled || !text.trim()} onClick={()=>
            interact('ask',{round,body:text.trim(),anonymous},()=>{edit();setFilter('all');order('latest');more(16);})}>
            <Send size="1.14em"/>提问</button>}
        </footer>
      </section>}
    </div>
  </div>;
}
