import { useState, type ReactNode } from 'react';
import { ArrowUpRight, BookOpenCheck, ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import type { Controls } from './auth';
import type { LedgerDto, LedgerRowDto, LedgerTopicDto } from './ledger-api';
import { deltaText, groupOf, names, parts, ruleName, states, visibleToStudent } from './ledger-utils';
import { ScoreHistory, Sources, Topics } from './LedgerDetail';
import { AppearanceLink, PaperTop } from './MobilePaperUI';
import type { StudentTasks } from './paper-api';
import { Pending } from './StudyTools';
import { useAcademic, type Navigate, type Route } from './study';
import { stamp } from './MaterialTools';
import './mobile-learning.css';

type Props = {
  auth: Controls; route: Route; go: Navigate; back: () => void; onAppearance: () => void;
  book?: LedgerDto; mine?: LedgerRowDto; error?: string; reload: () => void; preferences: ReactNode;
};

function Results({row,book}:{row:LedgerRowDto;book:LedgerDto}) {
  const weights = row.rule.weights;
  const total = String(row.scores.total ?? '—');
  const submitted = row.tasks.filter(t => t.submittedAt).length;
  return <>
    <section className="st-results">
      <div className="st-score" data-length={total.length}>
        <svg viewBox="0 0 140 140" aria-hidden="true">
          {parts.map((key,i) => <circle key={key} cx="70" cy="70" r="61" fill="none" pathLength="100"
            strokeWidth={11} strokeLinecap={weights[key] < 5 ? 'butt' : 'round'} transform="rotate(-90 70 70)"
            strokeDasharray={Math.max(0,weights[key] - (weights[key] < 5 ? 0 : 4)) + ' 100'}
            strokeDashoffset={-parts.slice(0,i).reduce((sum,k) => sum + weights[k],0)}/>)}
        </svg>
        <small>综合平时分</small><strong>{total}</strong><span>含互动 {deltaText(row.bonus)}</span>
      </div>
      <ul>{parts.map(k => <li key={k}><i/>{names[k]}<small>{weights[k]}%</small><strong>{row.scores[k] ?? '—'}</strong></li>)}</ul>
    </section>
    <div className="shore-bands" aria-hidden="true">{parts.map(k => <i key={k} style={{flex:weights[k]}}/>)}</div>
    <div className="st-facts">
      <span>出勤 <b>{book.meetings ? book.attended + '/' + book.meetings : '—'}</b></span>
      <span>任务完成 <b>{row.tasks.length ? Math.round(100*submitted/row.tasks.length)+'%' : '—'}</b></span>
    </div>
  </>;
}

function Trend({row,go}:{row:LedgerRowDto;go:Navigate}) {
  const [id,select] = useState('');
  const results = row.tasks.filter(t => t.published && t.score != null && t.submittedAt)
    .sort((a,b) => Date.parse(a.submittedAt!) - Date.parse(b.submittedAt!));
  const points = results.slice(-6);
  const current = points.find(t => t.recipientId===id) ?? points.at(-1);
  const label = (i:number) => i===points.length-1 ? '最新' : '第'+(results.length-points.length+i+1)+'份';
  return <>
    <div className="st-section"><h2>近期成绩</h2>
      {current && <span>{label(points.indexOf(current))} · <b>{current.score} 分</b></span>}
    </div>
    {current ? <div className="st-histogram">
      {points.map((t,i) => <button key={t.recipientId} aria-pressed={current===t}
        aria-label={t.title+' '+t.score+' 分'} onClick={() => select(t.recipientId)}>
        <b>{t.score}</b><i style={{height:Math.max(2,Math.round(t.score! * .92))}}/>{label(i)}
      </button>)}
    </div> : <p className="lr-empty">暂无已发布的作业成绩</p>}
    {id && current && <button className="lr-selected" onClick={()=>go({page:'reviews',recipientId:current.recipientId})}>
      {current.title}<ChevronRight size={16}/></button>}
  </>;
}

function Mastery({items,practice}:{items:LedgerTopicDto[];practice:(name:string)=>void}) {
  const [limit,more] = useState(12);
  return <>
    {items.slice(0,limit).map(item => <div className="st-mastery" key={item.name}>
      <strong>{item.name}</strong>
      <div className="st-complete"><i><b style={{width:item.percent+'%',
        background:item.percent>=80?'var(--shore-blue,#7c9bc1)':'var(--shore-gold,#ffbb5d)'}}/></i>{item.percent}%</div>
      <button onClick={()=>practice(item.name)}>去练习<ArrowUpRight size={14}/></button>
    </div>)}
    {limit < items.length && <button className="mp-aux" onClick={()=>more(limit+12)}>查看更多<ChevronDown size={16}/></button>}
  </>;
}

// Corrections follow the currently released attempt. The course report above is a separate, frozen publication.
function Practice({auth,groupId,go}:{auth:Controls;groupId:string;go:Navigate}) {
  const tasks = useAcademic<StudentTasks>(auth,'/papers/tasks',{groupId});
  const [limit,more] = useState(8);
  if (!tasks.data) return <Pending {...tasks}/>;
  const items = tasks.data.items.map(t => ({
    task:t, extension:t.extension && t.status!=='open' && !t.returned,
    missed:t.status==='graded' && t.publishedScore!=null && t.possibleScore!=null && t.publishedScore<t.possibleScore,
  })).filter(t=>t.missed || t.extension);
  return <section className="lr-practice">
    <div className="st-section"><h2>错题与拓展</h2><span>{items.length} 份</span></div>
    {!items.length && <p className="lr-empty">暂无错题与拓展记录</p>}
    {items.slice(0,limit).map(({task:t,missed,extension}) => <div className="lr-task" key={t.recipientId}>
      <strong>{t.title}</strong>
      <div>
        {missed && <button onClick={()=>go({page:'reviews',recipientId:t.recipientId,openMistakes:true})}>查看错题</button>}
        {extension && <button onClick={()=>go({page:'answer',recipientId:t.recipientId,openNotes:true})}>拓展问答</button>}
      </div>
    </div>)}
    {limit < items.length && <button className="mp-aux" onClick={()=>more(limit+8)}>更多作业<ChevronDown size={16}/></button>}
  </section>;
}

function Course({auth,book,route,go,row}:{auth:Controls;book:LedgerDto;route:Route;go:Navigate;row?:LedgerRowDto}) {
  const group = groupOf(book)!;
  const groupId = group.id;
  if (!row || !visibleToStudent(row)) return <>
    <p className="lr-empty">本班暂未发布你的成绩</p>
    <Practice {...{auth,groupId,go}}/>
  </>;
  const mastery = book.chapters.length ? book.chapters : row.topics;
  const weak = (row.topics.length ? row.topics : mastery).filter(t=>t.percent<80);
  const active = route.learningTab ?? 'mastery';
  const practice = (topic:string) => go({page:'agent',groupId,q:'帮我针对「'+topic+'」出一道巩固题并分步讲解'});
  return <>
    <Results {...{row,book}}/>
    <Trend {...{row,go}}/>
    <div className="st-tabs" role="group" aria-label="学情分析">
      {([['mastery','章节掌握'],['weak','待巩固 '+weak.length],['logs','表现记录']] as const).map(([key,title]) =>
        <button key={key} aria-pressed={active===key} onClick={()=>active!==key && go({...route,learningTab:key},true)}>{title}</button>)}
    </div>
    {active==='logs' ? <>
      {!row.bonuses.length && <p className="lr-empty">暂无加分或撤销记录</p>}
      {row.bonuses.map((b,i)=><div key={i} className="lr-task">
        <span>{b.title}<small>{stamp(b.createdAt)}</small></span><b>{deltaText(b.delta)}</b></div>)}
    </> : active==='weak' ? <>
      <Practice {...{auth,groupId,go}}/>
      {weak.length ? <Mastery key="weak" items={weak} practice={practice}/> : <p className="lr-empty">暂无待巩固的知识点</p>}
    </> : mastery.length ? <Mastery key="chapters" items={mastery} practice={practice}/> : <p className="lr-empty">暂无章节掌握记录</p>}
    <details className="lg-fold lr-fold"><summary>已发布成绩明细<ChevronDown size={16}/></summary>
      <small>{row.name} · {row.number} · {states[row.status]} · {ruleName(row.rule.revision)}</small>
      <Sources source={row} label="成绩来源"/>
      <Topics topics={row.topics}/>
      {!!book.chapters.length && <Topics topics={book.chapters} chapter/>}
    </details>
    <details className="lg-fold lr-fold"><summary>成绩记录<ChevronDown size={16}/></summary>
      <ScoreHistory row={row} compact/>
    </details>
  </>;
}

export function MobileLearning({auth,book,mine,route,back,go,error,reload,onAppearance,preferences}:Props) {
  const group = book && groupOf(book);
  const detail = !!route.groupId;
  const groups = [...book?.groups ?? []].sort((a,b)=>Number(a.releasedScore==null)-Number(b.releasedScore==null));
  function refresh() {
    if (!document.querySelector('.lg-body [data-paper-leave]') || window.confirm('刷新后会放弃未保存的输入，确认继续？')) reload();
  }
  return <div className={'mp-page lr-page '+(detail?'ml-course':'ml-overview')}>
    <PaperTop title={detail?'平时分与学情':'我的学情'} subtitle={group?.course} back={back}/>
    <div className="st-scroll">
      {!book ? <Pending {...{error,reload}}/> : detail && group ?
        <Course key={group.id} {...{auth,book,route,go}} row={mine}/> :
        <>
          <div className="st-section"><h2>我的课程</h2><span>{groups.length} 门</span></div>
          {!groups.length && <p className="lr-empty">暂无班课成绩</p>}
          {groups.map(g=><button key={g.id} className="lr-class" onClick={()=>go({page:'ledger',groupId:g.id})}
            aria-label={'查看学情 '+g.course+' '+g.name+' '+g.term}>
            <span><strong>{g.course}</strong><small>{g.name} · {g.term}</small></span>
            {g.releasedScore==null?<small>未发布</small>:<b>{g.releasedScore}</b>}
            <ChevronRight size={17}/>
          </button>)}
        </>}
      {group && <div className="lr-group"><BookOpenCheck size={16}/><select aria-label="成绩班级" value={group.id}
        onChange={e=>go({page:'ledger',groupId:e.target.value},true)}>
        {groups.map(g=><option key={g.id} value={g.id}>{g.course} · {g.name} · {g.term}</option>)}
      </select></div>}
      {book && preferences}
      <div className="lr-actions">
        <button className="mp-aux" onClick={refresh}><RefreshCw size={16}/>刷新成绩</button>
        <AppearanceLink onAppearance={onAppearance}/>
      </div>
      {error && detail && <button className="mp-aux" onClick={()=>go({page:'ledger'},true)}>重新选择班级</button>}
    </div>
  </div>;
}
