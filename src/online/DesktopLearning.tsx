import { useEffect, type ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, BookOpen, ChevronDown,
  ChevronRight, MessageCircle, NotebookPen, Palette, RefreshCw, Search } from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import type { Controls, User } from './auth';
import type { Lesson } from './lesson';
import { useAcademic, lectureText, type Group, type Navigate, type Route } from './study';
import type { LedgerDto, LedgerRowDto, LedgerTopicDto, LedgerGroupDto, LedgerTaskDto } from './ledger-api';
import { deltaText, groupOf, names, parts, project, ruleName, states, visibleToStudent, weightedPart } from './ledger-utils';
import { ScoreHistory, Sources, Topics } from './LedgerDetail';
import type { StudentTasks } from './paper-api';
import { Pending } from './StudyTools';
import './desktop-learning.css';

type Props = {
  auth:Controls; user:User; route:Route; go:Navigate; back:()=>void; onAppearance:()=>void;
  book?:LedgerDto; mine?:LedgerRowDto; reload:()=>void; error?:string; preferences:ReactNode;
};
type Course = Props & {book:LedgerDto;group:LedgerGroupDto};
type Released = Course & {row:LedgerRowDto};
type RecentTask = Pick<LedgerTaskDto,'recipientId'|'title'|'attempt'|'submittedAt'|'returned'|'published'|'score'>;
type Activity = Released & {tasks:RecentTask[]};
const date=(iso:string)=>new Date(Date.parse(iso)+8*3600000).toISOString();
const day=(iso:string)=>date(iso).slice(0,10);
const stamp=(iso:string)=>day(iso).slice(5).replace('-',' 月 ')+' 日　'+date(iso).slice(11,16);
const sorted=(items:LedgerTopicDto[])=>items.filter(t=>t.count>0).sort((a,b)=>a.percent-b.percent);
const buttonIcon=<ArrowUpRight/>;
function report(route:Route) {
  if(route.kind==='score')return '平时分构成';
  if(route.kind==='sources')return '已发布成绩明细';
  if(route.kind==='practice')return '错题与拓展';
  if(route.learningTab==='logs')return '表现记录';
  if(route.learningTab)return '章节掌握';
  return '';
}

export function DesktopLearning(p:Props) {
  const {book,go,route,mine,reload,error,back,onAppearance,user}=p;
  const group=book && groupOf(book);
  // The first learning response contains only the student's available groups.
  // Pin a real group to the route so that returning restores the same report.
  const first=book?.groups.find(g=>g.releasedScore!=null) ?? book?.groups[0];
  useEffect(()=>{
    if(!route.groupId && !group && first)go({page:'ledger',groupId:first.id},true);
  },[route.groupId,first,group,go]);
  const row=mine && mine.memberId===user.active?.memberId && visibleToStudent(mine) ? mine : undefined;
  const title=report(route);
  const refresh=()=>{
    if(!document.querySelector('.plb [data-paper-leave]') || window.confirm('刷新后会放弃未保存的输入，确认继续？'))reload();
  };
  const change=(groupId:string)=>groupId===group?.id ? refresh() : go({page:'ledger',groupId},true);
  const course=book && group ? {...p,book,group} : undefined;
  const terms=[...new Set(book?.groups.map(g=>g.term))];
  return <div className="edu-body lg-body plb" data-group={group?.id}>
    <header className="plb-head">
      <button type="button" aria-label="返回" onClick={back}><ArrowLeft/>{title && '我的学情'}</button>
      {title && <><span>/</span><b>{group?.course}</b><span>/</span></>}
      <h1>{title || '我的学情'}</h1>
      <div className="plb-spacer"/>
      {group && !title && <>
        <label className="plb-select">{group.term}<ChevronDown/>
          <select aria-label="成绩学期" value={group.term} onChange={e=>{
            const next=book.groups.find(g=>g.term===e.target.value);
            if(next)change(next.id);
          }}>{terms.map(t=><option key={t}>{t}</option>)}</select>
        </label>
        <label className="plb-select" title={group.name}>
          <b>{group.course}{book.groups.some(g=>g.id!==group.id && g.course===group.course && g.term===group.term) && ' · '+group.name}</b><ChevronDown/>
          <select aria-label="成绩班级" value={group.id} onChange={e=>change(e.target.value)}>
            {book.groups.map(g=><option key={g.id} value={g.id}>{g.course} · {g.name} · {g.term}</option>)}
          </select>
        </label>
      </>}
      {title && !route.learningTab && <small>{group?.term}</small>}
      {(route.learningTab==='mastery' || route.learningTab==='weak') && <label className="plb-find">
        <Search/><input type="search" aria-label="搜索知识点" placeholder="搜索知识点" value={route.q || ''}
          onChange={e=>go({...route,q:e.target.value,topic:undefined},true)}/>
      </label>}
      <button aria-label="刷新成绩" title="刷新成绩" onClick={refresh}><RefreshCw/></button>
      <button aria-label="切换外观" title="切换外观" onClick={onAppearance}><Palette/></button>
    </header>
    {course ? <Selected key={course.group.id} {...course} row={row}/> :
      !book || first ? <><Pending {...{error,reload}}/>{error && route.groupId &&
        <button onClick={()=>go({page:'ledger'},true)}>重新选择班级</button>}</> :
      <div className="plb-empty"><h2>暂无班课成绩</h2><button onClick={()=>go({page:'courses'})}>我的课程<ArrowRight/></button>{p.preferences}</div>}
  </div>;
}

function Selected(p:Course & {row?:LedgerRowDto}) {
  const {row,route}=p;
  // Share the student's own task list across tabs. The grade and its sources stay frozen.
  const result=useAcademic<StudentTasks>(p.auth,'/papers/tasks',{groupId:p.group.id},!!row || route.kind==='practice');
  if(route.kind==='practice')return <Practice {...p} result={result}/>;
  if(!row)return <Empty {...p}/>;
  if(route.kind==='score')return <Score {...p} row={row}/>;
  if(route.kind==='sources')return <Details {...p} row={row}/>;
  const tasks:RecentTask[]=result.data?.items.map(t=>{
    const published=t.status==='graded' && !t.returned && t.publishedScore!=null;
    const score=published && t.possibleScore ? Math.round(Math.round(t.publishedScore!*100)*100/t.possibleScore)/100 : null;
    return {...t,published,score,submittedAt:t.submittedAt ?? null};
  }) ?? row.tasks;
  const activity={...p,row,tasks};
  return <>
    {result.error && <button onClick={result.reload}>作业数据截至成绩发布时，点击重试</button>}
    {route.learningTab==='logs' ? <Records {...activity}/> : route.learningTab ? <Mastery {...activity}/> : <Home {...activity}/>}
  </>;
}

function Trend({tasks,go}:Activity) {
  const graded=tasks.filter(t=>t.published && !t.returned && t.score!=null && t.submittedAt)
    .sort((a,b)=>Date.parse(a.submittedAt!)-Date.parse(b.submittedAt!));
  const items=graded.slice(-6);
  if(!items.length)return <div className="plb-fill">暂无已发布的作业成绩</div>;
  const min=Math.max(0,Math.min(60,Math.floor(Math.min(...items.map(t=>t.score!))/20)*20));
  const x=(i:number)=>items.length===1?50:6+i*88/(items.length-1);
  const y=(score:number)=>100*(100-score)/(100-min);
  const points=items.map((t,i)=>x(i)+','+y(t.score!)).join(' ');
  return <div className="plb-trend" aria-label="按交卷时间排列的近期已发布作业成绩">
    <div className="plb-chart">
      {Array.from({length:9},(_,n)=><div className="plb-tick" key={n} style={{top:(n*12.5)+'%'}}>
        <span>{100-n*(100-min)/8}</span></div>)}
      {items.length>1 && <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="plb-ink" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--plb-shade)" stopOpacity=".7"/><stop offset="1" stopColor="var(--plb-shade)" stopOpacity=".16"/>
        </linearGradient></defs>
        <polygon fill="url(#plb-ink)" points={'6,100 '+points+' 94,100'}/>
        <polyline points={points} fill="none" vectorEffect="non-scaling-stroke" stroke="currentColor" strokeWidth="2.5"/>
      </svg>}
      {items.map((t,i)=><button key={t.recipientId} data-recipient={t.recipientId} title={t.title}
        aria-label={t.title+' '+t.score+' 分'} style={{left:x(i)+'%'}} onClick={()=>go({page:'reviews',recipientId:t.recipientId})}>
        <i style={{top:y(t.score!)+'%'}}><b>{t.score}</b></i>
        <span>{i===items.length-1?'最新':'第'+(graded.length-items.length+i+1)+'份'}</span>
      </button>)}
    </div>
  </div>;
}

function Home(p:Activity) {
  const {group,go,row,book,preferences,tasks}=p;
  const groupId=group.id;
  const total=String(row.scores.total ?? '—');
  const done=tasks.filter(t=>t.submittedAt && !t.returned).length;
  const weak=sorted(book.topics.length?book.topics:book.chapters).filter(t=>t.percent<80);
  const open=(kind:string)=>go({page:'ledger',groupId,kind});
  const chapters=(topic?:string)=>go({page:'ledger',groupId,learningTab:topic?'weak':'mastery',topic});
  return <div className="plb-home">
    <section className="plb-hero">
      <button aria-label="查看构成" onClick={()=>open('score')}>
        <span>综合平时分 <ChevronRight/></span>
        <strong data-long={total.length>2}>{total}<small> / 100</small></strong>
        <b>查看构成 <ArrowRight/></b>
      </button>
      <div>出勤<strong data-long={(book.meetings ?? 0)>=100}>{book.meetings ? <>{book.attended ?? '—'}<small> / {book.meetings}</small></> : '—'}</strong></div>
      <div>任务完成<strong>{tasks.length?Math.round(100*done/tasks.length)+'%':'—'}</strong></div>
    </section>
    <div className="plb-split">
      <section>
        <div className="plb-line"><h2>成绩趋势</h2><button onClick={()=>open('sources')}>已发布成绩明细</button></div>
        <Trend {...p}/>
        <div className="plb-line"><button aria-label="查看表现记录" onClick={()=>go({page:'ledger',groupId,learningTab:'logs'})}>
          查看表现记录{buttonIcon}</button>{preferences}</div>
      </section>
      <section>
        <div className="plb-line"><h2>待巩固　{weak.length}</h2>
          <button aria-label="全部章节" onClick={()=>chapters()}>全部章节<ChevronRight/></button></div>
        <div className="plb-scroll">
          {!weak.length && <p>{book.topics.length || book.chapters.length?'目前没有低于 80% 的章节':'暂无章节掌握记录'}</p>}
          {weak.map(t=><button key={t.name} className="plb-weak" onClick={()=>chapters(t.name)}>
            <span><b>{t.name}　{t.percent}%</b><small>共 {t.count} 题　·　失分 {t.errors} 题</small></span>去练习<ChevronRight/></button>)}
        </div>
        <div className="plb-line"><button onClick={()=>go({page:'agent',groupId,q:'请根据本学期的学习情况，给出复习建议。'+
          weak.map(t=>t.name+' '+t.percent+'%').join('、')})}><BunnyIcon/>让小铃讲解{buttonIcon}</button>
          <button onClick={()=>open('practice')}>错题与拓展<ChevronRight/></button></div>
      </section>
    </div>
  </div>;
}

// The recorded total is authoritative. Subtract the hypothetical pre-bonus
// total so rounding and capped classroom points are both accounted for.
function composition(row:LedgerRowDto) {
  const raw={...row.scores,classroom:row.values.classroom};
  const base=project(raw,row.rule.weights).total;
  const delta=base!=null && row.scores.total!=null ? Math.round(100*(row.scores.total-base))/100 : null;
  return {raw,base,delta};
}

function Score({row,group,go}:Released) {
  const {raw,base,delta}=composition(row);
  const weights=row.rule.weights,groupId=group.id;
  return <div className="plb-score">
    <div className="plb-equation" data-long={String(row.scores.total).length>3 || String(base).length>4}>
      <div><span>加权成绩</span><b>{base ?? '—'}</b></div><i>{delta!=null && delta<0?'−':'+'}</i>
      <div><span>互动折算</span><b>{delta!=null?Math.abs(delta):'—'}</b></div><i>=</i>
      <div><span>综合平时分</span><b>{row.scores.total ?? '—'}<small>分</small></b></div>
    </div>
    <div className="plb-split">
      <section className="plb-scroll">
        <h2>四项成绩</h2>
        <div className="plb-weights" aria-hidden="true">
          {parts.map(k=><i key={k} style={{width:weights[k]+'%'}}/>)}
        </div>
        <table><thead><tr><th>项目</th><th>原始分</th><th>权重</th><th>折算分</th></tr></thead>
          <tbody>{parts.map(k=><tr key={k}><td><i/>{names[k]}</td><td>{raw[k] ?? '—'}</td><td>{weights[k]}%</td>
            <td>{raw[k]==null?'—':weightedPart(raw[k],weights[k]).toFixed(2)}</td></tr>)}</tbody>
          <tfoot><tr><td>合计</td><td colSpan={3}>{base ?? '—'}</td></tr></tfoot>
        </table>
      </section>
      <section>
        <h2>互动加分</h2>
        <small>课堂项权重 {weights.classroom}%　·　加分后最高 100 分</small>
        <div className="plb-scroll">
          {row.bonuses.map((b,i)=><button key={i} className="plb-bonus" onClick={()=>go({page:'history',groupId,lessonId:b.lessonId})}>
            <span><small>{stamp(b.createdAt)}</small><b>{b.delta<0?'撤销加分':'课堂互动'}</b><small>{b.title}</small></span>
            <strong>{deltaText(b.delta)}</strong>
          </button>)}
          {!row.bonuses.length && <p>暂无加分或撤销记录</p>}
          <button onClick={()=>go({page:'ledger',groupId,learningTab:'logs'})}>查看课堂记录{buttonIcon}</button>
        </div>
      </section>
    </div>
    <div className="plb-line"><small>{ruleName(row.rule.revision)}　·　按发布时的权重计算，总评保留两位小数</small>
      <button onClick={()=>go({page:'ledger',groupId,kind:'sources'})}>已发布成绩明细<ChevronRight/></button></div>
  </div>;
}

function Details({row,book}:Released) {
  return <div className="plb-scroll plb-detail">
    <div className="plb-line"><h2>{row.name}　{row.number}</h2><small>{states[row.status]} · {ruleName(row.rule.revision)}</small></div>
    <div className="plb-grid">
      <section><Sources source={row} label="成绩来源"/><ScoreHistory row={row}/></section>
      <section><Topics topics={book.topics}/>{!!book.chapters.length && <Topics chapter topics={book.chapters}/>}</section>
    </div>
  </div>;
}

function Mastery({book,group,route,go,row,tasks}:Activity) {
  const groupId=group.id;
  const chapters=book.chapters.length?book.chapters:book.topics;
  const topics=book.topics.length?book.topics:chapters;
  const weak=route.learningTab==='weak';
  const search=(t:LedgerTopicDto)=>t.name.toLocaleLowerCase().includes((route.q ?? '').trim().toLocaleLowerCase());
  const all=sorted(chapters.filter(search));
  const focus=sorted(topics.filter(t=>t.percent<80 && search(t)));
  const rows=weak?focus:all;
  if(route.archiveAscending===false)rows.reverse();
  const active=rows.find(t=>t.name===route.topic) ?? rows[0];
  const choose=(target:boolean)=>go({...route,topic:undefined,learningTab:target?'weak':'mastery'},true);
  const prompt=(question:string)=>go({page:'agent',groupId,q:question});
  const sources=active?.sources || [];
  const latest=new Map(tasks.map(t=>[t.recipientId,t]));
  const changed=row.stale || row.tasks.some(t=>{
    const task=latest.get(t.recipientId);
    return t.published && (!task?.published || task.attempt!==t.attempt || task.score!==t.score);
  });
  const lessonId=sources.find(t=>t.lessonId)?.lessonId;
  return <div className="plb-split plb-mastery">
    <section>
      <div className="plb-tabs" role="group" aria-label="学情分析">
        <button aria-pressed={!weak} onClick={()=>choose(false)}>全部 {all.length}</button>
        <button aria-pressed={weak} onClick={()=>choose(true)}>待巩固 {focus.length}</button>
        <div className="plb-spacer"/><button aria-label="按掌握度排序" onClick={()=>go({...route,archiveAscending:route.archiveAscending===false},true)}>
          掌握度{route.archiveAscending===false?<ArrowDown/>:<ArrowUp/>}
        </button>
      </div>
      <div className="plb-scroll">
        {rows.map(t=><button key={t.name} data-topic={t.name} className="plb-topic" aria-pressed={active===t}
          onClick={()=>go({...route,topic:t.name},true)}>
          <b>{t.name}</b><i><span style={{width:t.percent+'%'}} data-weak={t.percent<80}/></i><span>{t.percent}%</span><ChevronRight/>
        </button>)}
        {!rows.length && <p>{route.q?'未找到匹配内容':weak?'暂无待巩固的知识点':'暂无章节掌握记录'}</p>}
      </div>
      <div className="plb-line"><small>低于 80% 列入待巩固</small>
        <button onClick={()=>go({page:'ledger',groupId,kind:'practice'})}>错题与拓展<ChevronRight/></button></div>
    </section>
    <section>
      {active && <>
        <div className="plb-scroll">
          <small>{group.course}　·　{weak || !book.chapters.length?'知识点':'章节'}　/　{active.count} 题</small>
          <div className="plb-line plb-large"><h2>{active.name}</h2><strong>{active.percent}%</strong></div>
          <h3>易错点</h3>
          <p>{active.errors?'本项失分 '+active.errors+' 题':'本项暂无失分题'}</p>
          {sources[0] && <blockquote>{sources[0].prompt}</blockquote>}
          {!!sources.length && <h3>回到本课</h3>}
          {!!sources.length && changed && <small>错题按平时分发布时记录，打开的是最新答卷。</small>}
          {lessonId && <button className="plb-link" onClick={()=>go({page:'history',groupId,lessonId})}><BookOpen/>本讲小结{buttonIcon}</button>}
          {sources.map((source,i)=>{
            const task=latest.get(source.recipientId);
            return <button className="plb-link" key={i} title={source.prompt} disabled={!task}
              onClick={()=>go(task?.published ? {page:'reviews',recipientId:source.recipientId,openMistakes:true}
                : {page:'answer',recipientId:source.recipientId})}>
              <NotebookPen/>{source.title}{buttonIcon}
            </button>;
          })}
        </div>
        <div className="plb-line">
          <button className="plb-primary" onClick={()=>prompt('帮我针对「'+active.name+'」出一道巩固题并分步讲解')}>专项突破<ArrowRight/></button>
          <button onClick={()=>prompt('请讲解「'+active.name+'」的要点和易错点。'+(sources[0]?.prompt||''))}><BunnyIcon/>问小铃</button>
        </div>
      </>}
    </section>
  </div>;
}

type LogEntry = {id:string;when:string;title:string;info:string;delta?:number;lessonId?:string;recipientId?:string};

function InteractionDetail({item,auth,row,group,go}:Released & {item:LogEntry}) {
  const groupId=group.id;
  const view=useAcademic<Lesson>(auth,'/lessons/detail',{lessonId:item.lessonId},!!item.lessonId);
  const lecture=view.data?.groups.find(g=>g.id===groupId);
  const round=view.data?.activity.rounds.find(r=>item.info.startsWith('第 '+r.round+' 轮 ·'));
  const reply=round?.responses.find(t=>t.memberId===row.memberId);
  const title=item.delta!=null && item.delta>0 && round ? (round.kind==='quiz'?'随堂快答':'课堂抢答'):item.title;
  return <section className="plb-scroll plb-selected">
    <small>{stamp(item.when)}</small>
    <div className="plb-line plb-large"><h2>{title}</h2>{item.delta!=null && <strong>{deltaText(item.delta)}</strong>}</div>
    <p>{lecture?.lectureNo?'第 '+lecture.lectureNo+' 讲　·　':''}{lecture?.lectureTitle || item.info}</p>
    {item.lessonId && <>
      <h3><MessageCircle/>{reply?.label?'教师评价':'互动记录'}</h3>
      <blockquote>{reply?.label || item.info}</blockquote>
      <p>本讲变动 {deltaText(item.delta!)} 分　·　课堂权重 {row.rule.weights.classroom}%</p>
      <button onClick={()=>go({page:'ledger',groupId,kind:'score'})}>查看计分规则{buttonIcon}</button>
      <div><button className="plb-primary" onClick={()=>go({page:'history',groupId,lessonId:item.lessonId})}>回到本讲小结<ArrowRight/></button></div>
    </>}
    {item.recipientId && <button className="plb-primary" onClick={()=>go({page:'reviews',recipientId:item.recipientId})}>查看批阅<ArrowRight/></button>}
  </section>;
}

function Records(p:Activity) {
  const {row,route,go,tasks}=p;
  const entries:LogEntry[]=[
    ...row.bonuses.map((b,i)=>({id:'bonus-'+i,when:b.createdAt,title:b.delta<0?'撤销加分':'课堂互动',info:b.title,delta:b.delta,lessonId:b.lessonId})),
    ...tasks.filter(t=>t.submittedAt && t.published && !t.returned).map(t=>({id:t.recipientId,when:t.submittedAt!,title:t.title,
      info:'已批改'+(t.score!=null?'　·　'+t.score+' 分':''),recipientId:t.recipientId})),
  ].sort((a,b)=>Date.parse(b.when)-Date.parse(a.when));
  const months=[...new Set(entries.map(t=>day(t.when).slice(0,7)))];
  const filter=(patch:Partial<Route>)=>go({...route,...patch,archiveItem:undefined},true);
  const filtered=entries.filter(t=>(!route.month || day(t.when).startsWith(route.month)) &&
    (!route.kind || (route.kind==='class'?!!t.lessonId:!!t.recipientId)));
  if(route.archiveAscending)filtered.reverse();
  const active=filtered.find(t=>t.id===route.archiveItem) ?? filtered.find(t=>t.lessonId) ?? filtered[0];
  return <div className="plb-records">
    <div className="plb-line">
      <h2>学习档案</h2><div className="plb-spacer"/>
      <label className="plb-select">{route.month || '全部月份'}<ChevronDown/>
        <select aria-label="筛选月份" value={route.month || ''} onChange={e=>filter({month:e.target.value || undefined})}>
          <option value="">全部月份</option>{months.map(m=><option key={m}>{m}</option>)}
        </select>
      </label>
      <button onClick={()=>filter({archiveAscending:!route.archiveAscending})}>按日期{route.archiveAscending?<ArrowUp/>:<ArrowDown/>}</button>
    </div>
    <div className="plb-tabs" role="group" aria-label="表现记录类别">
      {([['','全部记录'],['class','课堂互动'],['tasks','作业与测试']] as const).map(([key,label])=>
        <button key={key} aria-pressed={(route.kind||'')===key} onClick={()=>filter({kind:key||undefined})}>{label}</button>)}
    </div>
    <div className="plb-split">
      <section className="plb-scroll">
        {filtered.map((item,i)=><div key={item.id}>
          {(!i || day(filtered[i-1].when)!==day(item.when)) && <h3>{day(item.when).replace('-',' 年 ').replace('-',' 月 ')} 日</h3>}
          <button className="plb-event" aria-pressed={active===item} onClick={()=>go({...route,archiveItem:item.id},true)}>
            <time>{date(item.when).slice(11,16)}</time>
            <span><b>{item.title}{item.delta!=null && <em>　{deltaText(item.delta)}</em>}</b>
              <small>{item.info} <ChevronRight/></small>
            </span>
          </button>
        </div>)}
        {!filtered.length && <p>暂无匹配的表现记录</p>}
      </section>
      {active && <InteractionDetail {...p} item={active}/>}
    </div>
  </div>;
}

function Practice({group,go,result}:Course & {result:ReturnType<typeof useAcademic<StudentTasks>>}) {
  const tasks=(result.data?.items || []).map(t=>({
    item:t,missed:!t.returned && t.status==='graded' && t.publishedScore!=null && t.possibleScore!=null && t.publishedScore<t.possibleScore,
    extension:t.extension && !t.returned && t.status!=='open',
  })).filter(t=>t.missed || t.extension);
  return <section className="plb-practice plb-scroll">
    <div className="plb-line"><h2>{group.course}</h2><small>{tasks.length} 份</small></div>
    {!result.data?<Pending {...result}/>:!tasks.length?<p>暂无错题与拓展记录</p>:tasks.map(({item,missed,extension})=>
      <div key={item.recipientId} className="plb-line">
        <span><b>{item.title}</b><small>{item.submittedAt && stamp(item.submittedAt)}　·　{item.count} 题</small></span>
        <div className="plb-spacer"/>
        {extension && <button onClick={()=>go({page:'answer',recipientId:item.recipientId,openNotes:true})}>拓展问答{buttonIcon}</button>}
        {missed && <button className="plb-primary" onClick={()=>go({page:'reviews',recipientId:item.recipientId,openMistakes:true})}>查看错题<ArrowRight/></button>}
      </div>)}
  </section>;
}

function Empty({group,go,auth,book,preferences}:Course) {
  const groupId=group.id;
  const course=useAcademic<Group>(auth,'detail',{groupId});
  const {data}=course;
  return <section className="plb-empty">
    <div className="plb-caption">
      <small>{group.course}　·　{data?.teacherNames.join('、') || group.name}</small>
      <h2>{data?.lectureTitle && data.lectureOn===data.nextOn?lectureText(data):group.name}</h2>
      {data && <div className="plb-line"><span>学期进度</span><i><span style={{width:data.termProgress+'%'}}/></i>{data.termProgress}%</div>}
      {course.error && <button onClick={course.reload}>重试读取课程</button>}
    </div>
    <div className="plb-blank">
      <div>
        <h2>暂无平时分记录</h2>
        <p>本班暂未发布你的成绩</p>
        <div className="plb-line">
          <button className="plb-primary" onClick={()=>go({page:'detail',groupId})}>回到课程<ArrowRight/></button>
          <label className="plb-select">切换课程<ChevronDown/>
            <select aria-label="切换课程" value={groupId} onChange={e=>go({page:'ledger',groupId:e.target.value},true)}>
              {book.groups.map(g=><option key={g.id} value={g.id}>{g.course} · {g.name} · {g.term}</option>)}
            </select>
          </label>
        </div>
        <div className="plb-line">
          <button onClick={()=>go({page:'ledger',groupId,kind:'practice'})}>错题与拓展<ChevronRight/></button>{preferences}
        </div>
      </div>
    </div>
  </section>;
}
