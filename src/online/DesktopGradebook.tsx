import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowUp, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, ChevronUp,
  Download, FileSpreadsheet, FileText, Info, Palette, Printer, RefreshCw, Search, Send, X,
} from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import type { Controls, User } from './auth';
import { recordStates, type LedgerDto, type LedgerGroupDto, type LedgerRowDto, type RecordState } from './ledger-api';
import { deltaText, names, parts, ruleName, states, weightLine } from './ledger-utils';
import { errorText, useAcademic, type Navigate, type Roster, type Route } from './study';
import './desktop-gradebook.css';

type Props = {
  auth:Controls; user:User; route:Route; go:Navigate; back:()=>void; onAppearance:()=>void;
  book:LedgerDto; group:LedgerGroupDto; reload:()=>void; error:string; saving:boolean;
  preferences:ReactNode; exportRows:(format:'csv'|'print')=>void; release:()=>void;
};
type Row = LedgerRowDto;
const bands=['低于 60','60–69','70–79','80–89','90 及以上'];
const orders={number:'学号升序',name:'姓名顺序',high:'总评从高到低',low:'总评从低到高',bonus:'加分优先'};
const score=(v:number|null|undefined)=>v??'—';
const shortDate=(iso:string)=>new Date(Date.parse(iso)+8*3600000).toISOString().slice(5,10).replace('-','.');
const threshold=72;
const weak=(r:Row)=>[...r.topics].sort((a,b)=>a.percent-b.percent)[0];
// Submissions keep changing after a grade is confirmed. Keep the grade itself on its recorded revision.
const liveTasks=(row:Row)=>row.current?.tasks??row.tasks;
const hasFilter=(r:Route)=>!!(r.q || r.kind || r.classId || r.band!=null);

function Pages({count,page,turn}:{count:number;page:number;turn:(next:number)=>void}){
  if(count<=1)return null;
  const first=Math.max(0,Math.min(page-2,count-5));
  return <div className="pgb-pages" role="navigation" aria-label="分页">
    <button disabled={!page} aria-label="上一页" onClick={()=>turn(page-1)}><ChevronLeft/></button>
    {Array.from({length:Math.min(count,5)},(_,i)=>first+i).map(n=>
      <button key={n} aria-current={page===n?'page':undefined} onClick={()=>turn(n)}>{n+1}</button>)}
    <button disabled={page>=count-1} aria-label="下一页" onClick={()=>turn(page+1)}><ChevronRight/></button>
  </div>;
}

function GroupSelect({book,group,go,route,saving}:Props) {
  return <select aria-label="成绩班级" title={group.course+' · '+group.name+' · '+group.term}
    disabled={saving} value={group.id} onChange={e=>go({page:'ledger',ledgerTab:route.ledgerTab,groupId:e.target.value},true)}>
    {book.groups.map(g=><option key={g.id} value={g.id}>
      {g.name}{g.id!==group.id || book.groups.some(x=>x.id!==g.id && x.name===g.name)?' · '+g.course+' · '+g.term:''}
    </option>)}
  </select>;
}
function Utilities({saving, reload,onAppearance}:Props){
  return <>
    <button onClick={reload} disabled={saving} aria-label="刷新成绩" title="刷新成绩"><RefreshCw/></button>
    <button onClick={onAppearance} aria-label="切换外观" title="切换外观"><Palette/></button>
  </>;
}

function ExportDialog({p,close,classLabel}:{p:Props;close:()=>void;classLabel?:string}){
  const {book,group,route,exportRows,saving}=p;
  const [format,set]=useState<'csv'|'print'>('csv');
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const node=ref.current!;
    node.showModal();
    return ()=>node.close();
  },[]);
  const filters=[route.band!=null && bands[route.band],classLabel,route.kind && states[route.kind as RecordState],route.q].filter(Boolean);
  return <dialog ref={ref} className="pgb-export" aria-label="导出成绩单" onCancel={e=>{e.preventDefault();close();}}>
    <div className="pgb-line"><h2>导出成绩单</h2><button aria-label="关闭" onClick={close}><X/></button></div>
    <p>{group.course}　/　{group.name}</p>
    <div className="pgb-scope"><span><small>当前筛选</small>
      {filters.join(' · ') || '全部分数段'}　·　共 {Math.ceil(book.total/(route.limit??6))} 页</span>
      <b>{book.total} 人</b></div>
    <p>导出全部筛选结果，按{orders[route.gradeOrder??'number']}排列。</p>
    <h3>文件格式</h3>
    {(['csv','print'] as const).map(f=>{
      const title=f==='csv'?'CSV 表格':'打印成绩单';
      return <label key={f}>{f==='csv'?<FileSpreadsheet/>:<Printer/>}
        <span>{title}<small>{f==='csv'?'可用 Excel 打开，含分项成绩与加分':'可打印或另存为 PDF'}</small></span>
        <input type="radio" name="format" aria-label={title} checked={f===format} onChange={()=>set(f)}/>
      </label>;
    })}
    <div className="pgb-end"><button className="pgb-outline" onClick={close}>取消</button>
      <button className="pgb-action" disabled={!book.canEdit || !book.total || saving}
        onClick={()=>{close();exportRows(format);}}>{format==='csv'?'导出':'打印'} {book.total} 人</button>
    </div>
  </dialog>;
}

// Loading another class or page unmounts List. Only remember an explicit choice in this tab.
const simpleByTeacher=new Map<string,boolean>();

function List(p:Props) {
  const {route,book,group,auth,back,go,preferences,release,error,saving}=p;
  const {band,gradeOrder='number',q,kind,classId,offset=0,limit=6}=route;
  const {total,rows,canEdit,rule,releasableIds}=book;
  const groupId=group.id;
  const [open,show]=useState(!!route.gradeExport && !!total && canEdit);
  const teacher=p.user.active?.memberId??p.user.id;
  const [preference,setPreference]=useState(()=>simpleByTeacher.get(teacher));
  const simple=preference??(!!q || (book.rosterTotal??0)>99);
  const toggleColumns=()=>{
    simpleByTeacher.set(teacher,!simple);
    setPreference(!simple);
  };
  const groups=useAcademic<Roster>(auth,'members',{groupId,metrics:true,limit:1});
  const courses=Array.from(new Set(book.groups.map(g=>g.course)));
  const classLabel=classId?groups.data?.classes.find(x=>x.id===classId)?.name??'已选行政班':undefined;
  const filtered=hasFilter(route);
  const change=(patch:Partial<Route>)=>go({...route,groupId,gradeExport:undefined,offset:0,...patch},true);
  const clear=()=>change({band:undefined,q:undefined,kind:undefined,classId:undefined});
  const close=()=>{
    show(false);
    if(route.gradeExport)go({...route,gradeExport:undefined},true);
  };
  const exportButton=canEdit && <button className="pgb-action" disabled={saving||!total} onClick={()=>show(true)}>
    <Download/>导出成绩单</button>;
  const gradeLine=book.bands?.reduce((s,n)=>s+n,0)??0;
  const openMember=(memberId:string)=>go({...route,groupId,memberId,gradeExport:undefined});
  const changeBand=(i:number)=>change({band:band===i?undefined:i});
  const filters=<>
    <select aria-label="筛选行政班" value={classId??''} disabled={saving || !groups.data}
      onChange={e=>change({classId:e.target.value||undefined,band:undefined})}>
      <option value="">全部行政班</option>
      {classId && !groups.data?.classes.some(x=>x.id===classId) && <option value={classId}>已选行政班</option>}
      {groups.data?.classes.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
    {groups.error && <button onClick={groups.reload} title={groups.error}>重试</button>}
    <select aria-label="成绩状态" disabled={saving} value={kind??''} onChange={e=>change({kind:e.target.value||undefined,band:undefined})}>
      <option value="">全部状态</option>
      {recordStates.map(k=><option key={k} value={k}>{states[k]}</option>)}
    </select>
    <select aria-label="成绩排序" disabled={saving} value={gradeOrder} onChange={e=>change({gradeOrder:e.target.value as Route['gradeOrder']})}>
      {Object.entries(orders).map(([k,v])=><option key={k} value={k}>{v}</option>)}
    </select>
  </>;
  return <>
    <header className="pgb-head"><button aria-label="返回" onClick={back}><ArrowLeft/></button><h1>平时分台账</h1>
      <span className="pgb-space"/>
      <select aria-label="筛选课程" value={group.course} disabled={saving}
        onChange={e=>go({page:'ledger',groupId:book.groups.find(g=>g.course===e.target.value)?.id},true)}>
        {courses.map(value=><option key={value}>{value}</option>)}
      </select>
      <GroupSelect {...p}/><Utilities {...p}/>
    </header>
    <div className="pgb-toolbar" title={ruleName(rule.revision)+' · '+weightLine(rule.weights)}>
      <span>全班 {book.rosterTotal??total} 人</span>
      <span title={'当前搜索范围中已有 '+gradeLine+' 人发布总评'}>已发布均分 {score(book.average)}</span>
      <span className="pgb-space"/>
      <button onClick={()=>go({...route,groupId,ledgerTab:'analysis',gradeExport:undefined,offset:0})}>班级数据<ArrowUpRight/></button>
      <button onClick={()=>go({...route,groupId,gradeExport:undefined,ledgerTab:'topics',offset:0})}>知识点分析</button>
      <button onClick={()=>go({page:'ledger',groupId,ledgerTab:'rules'})}>计分规则<Info/></button>
      {!simple && exportButton}
    </div>
    {!simple && <div role="group" aria-label="已发布总评分段" className="pgb-bands">
      {bands.map((label,i)=><button key={i} disabled={saving} aria-pressed={band===i} data-band={i}
        title="按已发布的总评分段筛选" onClick={()=>changeBand(i)}>{label}<span>{book.bands?.[i]??0} 人</span></button>)}
    </div>}
    <div className="pgb-controls">
      <form role="search" onSubmit={e=>{e.preventDefault();change({q:String(new FormData(e.currentTarget).get('q')??'').trim()||undefined});}}>
        <button aria-label="搜索" type="submit" disabled={saving}><Search/></button>
        <input type="search" name="q" aria-label="搜索姓名或学号" placeholder="搜索姓名或学号" key={q??''}
          defaultValue={q} maxLength={60} disabled={saving} onChange={e=>{if(!e.target.value && q)change({q:undefined});}}/>
      </form>
      {filtered && <button aria-label="清除筛选" disabled={saving} onClick={clear}>
        <span>匹配 {total} 人</span><X/></button>}
      {filters}
      <button className="pgb-switch" onClick={toggleColumns} aria-expanded={!simple}>{simple?'完整台账':'精简列'}</button>
    </div>
    {error && <p className="pgb-error" role="alert">{error}</p>}
    {rows.length?<div className="pgb-scroll pgb-table" data-simple={simple} key={offset}>
      <div className="pgb-row pgb-title">
        <button onClick={()=>change({gradeOrder:'number'})}>学号{gradeOrder==='number'&&<ArrowUp/>}</button>
        <button onClick={()=>change({gradeOrder:'name'})}>姓名{gradeOrder==='name'&&<ArrowUp/>}</button>
        <span>出勤</span>
        {!simple && parts.map(k=><span key={k} title={rule.weights[k]+'%'}>{names[k]}</span>)}
        <button onClick={()=>change({gradeOrder:'bonus'})}>{simple?'课堂加分':'加分'}{gradeOrder==='bonus'&&<ArrowDown/>}</button>
        <button onClick={()=>change({gradeOrder:gradeOrder==='high'?'low':'high'})}>总评{gradeOrder==='high'?<ArrowDown/>:gradeOrder==='low'?<ArrowUp/>:null}</button>
        <span/>
      </div>
      {rows.map(row=><button key={row.memberId} data-member={row.memberId} className="pgb-row"
        aria-label={'查看成绩 '+row.number} onClick={()=>openMember(row.memberId)}>
        <span title={row.number}>{row.number}</span>
        <b title={row.name}>{row.name}</b><span>{row.meetings?row.attended+'/'+row.meetings:'—'}</span>
        {!simple && parts.map(k=><span key={k}>{score(row.scores[k])}</span>)}
        <em>{deltaText(row.bonus)}</em>
        <b>{score(row.scores.total)}<small>{states[row.status]}{row.stale?' · 来源已更新':''}</small></b><ChevronRight/>
      </button>)}
    </div>:<div className="pgb-empty">
      <i aria-hidden="true"/><b>{offset?'本页已无记录':filtered?'没有匹配的学生':'本班暂无学生'}</b>
      {filtered && <small>换个姓名、学号或筛选条件试试</small>}
      {(filtered || !!offset) && <button className="pgb-action" onClick={clear}>清除搜索</button>}
    </div>}
    <div className="pgb-bottom">
      <span>{total?Math.min(offset+1,total)+'–'+Math.min(offset+limit,total)+' / ':''}{total} 人</span>
      <select aria-label="每页人数" value={limit} onChange={e=>change({limit:Number(e.target.value)})}>
        {[...new Set([6,9,24,48,limit])].map(n=><option value={n} key={n}>{n} 人 / 页</option>)}
      </select>
      <span className="pgb-space"/>
      <Pages page={Math.floor(offset/limit)} count={Math.ceil(total/limit)} turn={page=>change({offset:page*limit})}/>
      {simple && exportButton}
    </div>
    <div className="pgb-foot">
      {preferences}<span className="pgb-space"/>
      {canEdit?<><span>{releasableIds.length} 人可发布</span>
        <button className="pgb-outline" disabled={!releasableIds.length || saving} onClick={release}><Send/>发布已确认成绩</button>
      </>:<span>只读</span>}
    </div>
    {open && <ExportDialog p={p} close={close} classLabel={classLabel}/>}
  </>;
}


type AnalysisProps=Props & {people:Row[]};
const atRisk=(r:Row)=>(r.scores.total!=null && r.scores.total<threshold) || (weak(r)?.percent??100)<threshold;
function Trend({people}:{people:Row[]}) {
  const id=useId();
  const data=useMemo(()=>{
    // A date, never a mutable assignment title, is the fallback for old snapshots.
    const tasks=people.flatMap(liveTasks).filter(t=>!t.returned && t.submittedAt && t.score!=null);
    const dated=tasks.some(t=>!t.assignmentId);
    const groups=new Map<string,{stamp:number;name:string;total:number;n:number}>();
    for(const t of tasks) {
      const stamp=Date.parse(t.submittedAt!);
      const day=new Date(stamp+8*3600000).toISOString().slice(0,10);
      const key=dated?day:t.assignmentId!;
      const bucket=groups.get(key)??{stamp,name:dated?day:t.title,total:0,n:0};
      bucket.total+=t.score!;
      bucket.n++;
      bucket.stamp=Math.max(bucket.stamp,stamp);
      groups.set(key,bucket);
    }
    const points=[...groups.values()].sort((a,b)=>a.stamp-b.stamp).slice(-6);
    const scores=points.map(p=>Math.round(p.total*10/p.n)/10);
    const min=Math.max(0,Math.min(80,Math.floor((Math.min(...scores)-4)/5)*5));
    const step=Math.ceil((Math.min(100,Math.max(...scores)+4)-min)/20)*5;
    const coords=scores.map((value,i)=>({
      x:scores.length===1?500:65+870*i/(scores.length-1), y:195-(value-min)/(4*step)*152, value,
      label:dated?shortDate(points[i].name):points[i].name, count:points[i].n,
    }));
    return {coords,min,step,dated};
  },[people]);
  const {coords:pts,min,step}=data;
  const path=pts.map(({x,y},i)=>(i?'L':'M')+x+' '+y).join(' ');
  const delta=pts.length>1?Math.round((pts.at(-1)!.value-pts[0].value)*10)/10:null;
  return <section className="pgb-trend">
    <div className="pgb-line"><h2>成绩趋势</h2>
      {delta!=null && <em>较首{data.dated?'日':'次'} {deltaText(delta)} 分</em>}
      <span className="pgb-space"/><small>{data.dated?'按交卷日':'按作业'} · 已评分均分</small>
    </div>
    {!pts.length?<p className="pgb-mute">暂无已评分作业</p>:
      <svg viewBox="0 0 1000 245" role="img" aria-label={pts.map(p=>p.label+' '+p.value+' 分').join('，')}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity=".19"/>
          <stop offset="1" stopColor="currentColor" stopOpacity=".02"/>
        </linearGradient></defs>
        <path d="M60 35V195H968" fill="none" stroke="var(--pgb-stroke)"/>
        {Array.from({length:5},(_,i)=><text x={43} y={201-i*38} textAnchor="end" key={i}>{min+i*step}</text>)}
        {pts.length>1 && <><path d={path+' L935 195H65Z'} fill={'url(#'+id+')'}/>
          <path d={path} fill="none" stroke="currentColor" strokeWidth={2.5}/></>}
        {pts.map((pt,i)=><g key={i}><title>{pt.label} · {pt.count} 份 · {pt.value} 分</title>
          <text className="pgb-number" x={pt.x} y={pt.y-15} textAnchor="middle">{pt.value}</text>
          <circle cx={pt.x} cy={pt.y} r={6} strokeWidth={2} stroke="currentColor" fill={i===pts.length-1?'#ffaf27':'white'}/>
          <text x={pt.x} y={231} textAnchor="middle">{pt.label.length>6?pt.label.slice(0,5)+'…':pt.label}</text>
        </g>)}
      </svg>}
  </section>;
}

type Topic=LedgerDto['topics'][number];
function Mastery({p,expanded}:{p:AnalysisProps;expanded:boolean}) {
  const {book,people,group,route,go}=p;
  const [page,turn]=useState(0);
  const [asc,sort]=useState(true);
  const ranked=[...book.topics].sort((a,b)=>(a.percent-b.percent)*(asc?1:-1));
  const size=expanded?3:8;
  const current=Math.min(page,Math.max(0,Math.ceil(ranked.length/size)-1));
  const open=(topic:Topic)=>go({...route,groupId:group.id,ledgerTab:'topic',gradeTopic:topic.name});
  return <section className="pgb-mastery">
    {!ranked.length?<p className="pgb-mute">暂无标注知识点的作答</p>:<>
      <div className="pgb-mrow pgb-title">
        <span>知识点</span><button onClick={()=>{sort(!asc);turn(0);}}>平均掌握度 {asc?<ArrowUp/>:<ArrowDown/>}</button>
        <span>薄弱人数</span>
      </div>
      {ranked.slice(current*size,(current+1)*size).map(topic=>
        <div className="pgb-mrow" key={topic.name}>
          <button title={topic.name} data-topic={topic.name} onClick={()=>open(topic)}>{topic.name}</button>
          <button onClick={()=>open(topic)}><meter min={0} max={100} value={topic.percent}/>{topic.percent}%</button>
          <button onClick={()=>open(topic)}>{people.filter(r=>r.topics.some(t=>t.name===topic.name && t.percent<threshold)).length} 人</button>
          <button onClick={()=>p.go({page:'compose',groupId:group.id,archivePrompt:topic.name})}>出题<ArrowUpRight/></button>
        </div>)}
      <Pages page={current} count={Math.ceil(ranked.length/size)} turn={turn}/>
    </>}
    {!!book.chapters.length && <details className="pgb-chapters">
      <summary>查看章节汇总 · {book.chapters.length} 章</summary>
      {book.chapters.map(c=><div key={c.name} className="pgb-line">
        <b>{c.name}</b><span className="pgb-space"/><small>{c.count} 次作答</small>
        <meter min={0} max={100} value={c.percent}/>{c.percent}%
      </div>)}
    </details>}
  </section>;
}

function Questions({p}: {p:AnalysisProps}) {
  const {book,group,go}=p;
  const [page,turn]=useState(0);
  const [desc,sort]=useState(true);
  const [target,choose]=useState('');
  const all=book.questions??[];
  const lessons=[...new Map(all.map(q=>[q.lessonId,q])).values()];
  const list=all.filter(q=>!target || q.lessonId===target).sort((a,b)=>(b.votes-a.votes)*(desc?1:-1));
  const caption=(item:typeof all[number])=>item.lectureNo?'第 '+item.lectureNo+' 讲':shortDate(item.startedAt);
  return <section className="pgb-questions">
    <div className="pgb-line">
      <h2>班级提问</h2><small>{group.term} · 全教学班</small><span className="pgb-space"/>
      <select aria-label="选择提问课次" value={target} onChange={e=>{choose(e.target.value);turn(0);}}>
        <option value="">全部课次</option>
        {lessons.map(l=><option value={l.lessonId} key={l.lessonId}>{caption(l)}　{l.lectureTitle}</option>)}
      </select>
      <button onClick={()=>{sort(!desc);turn(0);}}>同问最多{desc?<ArrowDown/>:<ArrowUp/>}</button>
    </div>
    {!list.length && <p className="pgb-mute">暂无课堂提问</p>}
    {list.slice(page*5,page*5+5).map(q=>
      <button className="pgb-qrow" key={q.id} data-question={q.id}
        onClick={()=>go({page:'history',groupId:group.id,lessonId:q.lessonId,archiveTab:'doubts',archiveItem:q.id})}>
        <span><em>{q.votes}</em> 人同问</span>
        <span><b title={q.body}>{q.body}</b><small>{[q.lectureTitle,q.resolved?'课堂已讲':'课后跟进'].filter(Boolean).join(' · ')}</small></span>
        <span>{caption(q)} <ArrowUpRight/></span>
      </button>)}
    <Pages page={page} count={Math.ceil(list.length/5)} turn={turn}/>
  </section>;
}


type ProfileProps={p:AnalysisProps; row:Row; label:string};
function ProfileHead({p,row,label}:{p:AnalysisProps;row:Row;label:string}) {
  return <div className="pgb-line">
    <h2 title={row.name}>{row.name}</h2><small title={row.number}>{row.number}</small><span className="pgb-space"/>
    <button aria-label={label} onClick={()=>p.go(label==='个人台账'
      ?{...p.route,groupId:p.group.id,memberId:row.memberId,ledgerTab:undefined,gradeTopic:undefined}
      :{page:'student',groupId:p.group.id,memberId:row.memberId})}>
      <FileText/>{label}<ArrowUpRight/></button>
  </div>;
}
function Follow({p,row,label}:{p:AnalysisProps;row:Row;label:string}) {
  const groupId=p.group.id;
  const focus=label || p.group.course;
  return <div className="pgb-end">
    <button className="pgb-outline" onClick={()=>p.go({page:'agent',groupId,
      q:'请针对「'+focus+'」给出常见易错点和教学建议。'})}>问小铃</button>
    <button className="pgb-action" onClick={()=>p.go({page:'messages',groupId,memberId:row.memberId,
      followUp:'请复习「'+focus+'」，对照批阅记录再做一次练习。有疑问可以直接告诉我。'})}>定向巩固 <ArrowUpRight/></button>
  </div>;
}

function Attention({p}: {p:AnalysisProps}) {
  const [page,turn]=useState(0);
  const [desc,sort]=useState(false);
  const [selected,choose]=useState('');
  const list=p.people.filter(atRisk).sort((a,b)=>{
    if(a.scores.total==null || b.scores.total==null)return Number(a.scores.total==null)-Number(b.scores.total==null);
    return (a.scores.total-b.scores.total)*(desc?-1:1);
  });
  const rows=list.slice(page*6,page*6+6);
  const row=rows.find(r=>r.memberId===selected)??rows[0];
  const topic=row && weak(row);
  return <section className="pgb-attention pgb-split">
    <div>
      <div className="pgb-line"><h2 title="总评或任一知识点掌握度低于 72">近期需关注　{list.length} 人</h2><span className="pgb-space"/>
        <button onClick={()=>{sort(!desc);turn(0);}}>总评 {desc?<ArrowDown/>:<ArrowUp/>}</button>
      </div>
      {rows.map(item=><button key={item.memberId} data-member={item.memberId}
        className="pgb-person" onClick={()=>choose(item.memberId)}
        aria-pressed={row===item} title={item.name+' · '+item.number}>
        <b>{item.name}</b><span>{weak(item)?.name??'—'}</span>
        <b>{score(item.scores.total)}</b><ChevronRight/>
      </button>)}
      {!rows.length && <p className="pgb-mute">暂无低于关注标准的学生</p>}
      <Pages page={page} count={Math.ceil(list.length/6)} turn={turn}/>
    </div>
    {row && <div className="pgb-side">
      <ProfileHead {...{p,row}} label="个人档案"/>
      <div className="pgb-sidebody" key={row.memberId}>
        <div className="pgb-line"><BunnyIcon/><b>学习表现</b><small>仅教师可见</small></div>
        <h3>{topic?topic.name+'　'+topic.percent+'%':'平时分　'+score(row.scores.total)}</h3>
        {topic && <p>共 {topic.count} 次作答，{topic.errors} 次失分。</p>}
        <button onClick={()=>p.go({...p.route,groupId:p.group.id,memberId:row.memberId,ledgerTab:undefined})}>
          个人台账<ArrowUpRight/></button>
        <h4>相关记录</h4>
        {liveTasks(row).filter(t=>!!t.submittedAt).slice(0,6).map(t=><button key={t.recipientId} className="pgb-task"
          onClick={()=>p.go({page:'reviews',recipientId:t.recipientId,groupId:p.group.id})}>
          <small>{shortDate(t.submittedAt!)}</small><span>{t.title}</span><ChevronRight/></button>)}
      </div>
      <Follow {...{p,row}} label={topic?.name??''}/>
    </div>}
  </section>;
}

function Mistake({p,row,label}:ProfileProps) {
  const problem=p.book.problems.find(q=>q.topic===label && q.students.some(s=>s.memberId===row.memberId));
  const recipientId=problem?.students.find(s=>s.memberId===row.memberId)?.recipientId;
  const result=useAcademic<import('./grade-api').ReviewDetail>(p.auth,'/grades/detail',{recipientId},!!recipientId);
  const detail=result.data;
  const question=detail?.questions.find(q=>q.id===problem?.key.split(':').at(-1));
  const attempt=detail?.attempts.find(a=>a.submissionId===detail.row.submissionId);
  const answer=attempt?.answers.filter(a=>!a.extension && a.questionId===question?.id)
    .sort((a,b)=>a.part-b.part).map(a=>a.body).filter(Boolean).join('、');
  const mark=attempt?.history.find(h=>h.revision===detail?.row.revision)?.marks.find(m=>m.questionId===question?.id);
  const open=()=>p.go({page:'reviews',groupId:p.group.id,recipientId});
  const value=(raw:string)=>question?.kind==='choice' && /^\d+$/.test(raw) && question.options[Number(raw)] ?
    String.fromCharCode(65+Number(raw))+'　'+question.options[Number(raw)]:raw;
  return <div className="pgb-mistake pgb-sidebody">
    <small>相关错题</small>
    {problem?<><h3>{problem.title}</h3>
      {row.stale && <small>失分记录来自台账，作答与批注以最新答卷为准。</small>}
      <p>{question?.prompt??problem.prompt}</p>
      {result.error?<button onClick={result.reload}>读取失败，重试</button>:question && <>
        {answer && <div className="pgb-answer"><small>学生作答</small><span>{value(answer)}</span></div>}
        {question.answer && <div className="pgb-answer"><small>参考答案</small><span>{value(question.answer)}</span></div>}
        {mark?.comment && <p className="pgb-comment">{mark.comment}</p>}
      </>}
      {recipientId && <button onClick={open}>查看答卷<ArrowUpRight/></button>}
    </>:<p>高频失分题中暂无相关记录</p>}
  </div>;
}

function TopicDetail(p:AnalysisProps){
  const {book,group,go,route,people}=p;
  const topic=book.topics.find(t=>t.name===route.gradeTopic)??book.topics[0];
  const byStudent=people.flatMap(row=>{
    const match=row.topics.find(t=>t.name===topic?.name);
    return match?[{row,value:match.percent}]:[];
  });
  const below=byStudent.filter(t=>t.value<threshold);
  const [all,toggle]=useState(!below.length);
  const [page,turn]=useState(0);
  const [selected,choose]=useState('');
  const [asc,sort]=useState(true);
  const list=[...(all?byStudent:below)].sort((a,b)=>a.row.number.localeCompare(b.row.number)*(asc?1:-1));
  const rows=list.slice(page*6,page*6+6);
  const row=rows.find(t=>t.row.memberId===selected)?.row??rows[0]?.row;
  return <section className="pgb-topic">
    <header className="pgb-head">
      <button aria-label="返回" onClick={p.back}><ArrowLeft/>班级数据</button><span>/</span>
      <b>{group.name}</b><span>/</span><h2>知识点明细</h2><span className="pgb-space"/>
      <select value={topic?.name??''} aria-label="选择知识点"
        onChange={e=>go({...route,gradeTopic:e.target.value},true)}>
        {book.topics.map(t=><option key={t.name}>{t.name}</option>)}
      </select><Utilities {...p}/>
    </header>
    {!topic?<p className="pgb-mute">暂无知识点</p>:<>
      <div className="pgb-topicintro pgb-line">
        <div><h1 title={topic.name}>{topic.name}</h1><span>平均掌握度 {topic.percent}%　·　{byStudent.length} 人</span></div>
        <span className="pgb-space"/>
        <button className="pgb-action" onClick={()=>go({page:'compose',groupId:group.id,archivePrompt:topic.name})}>按知识点出题<ArrowUpRight/></button>
      </div>
      <div className="pgb-split">
        <div>
          <div className="pgb-tabs">
            <button aria-pressed={!all} onClick={()=>{toggle(false);turn(0);}}>低于 {threshold}%　{below.length} 人</button>
            <button aria-pressed={all} onClick={()=>{toggle(true);turn(0);}}>全部　{byStudent.length} 人</button>
          </div>
          <div className="pgb-person pgb-title"><span>姓名</span>
            <button onClick={()=>{sort(!asc);turn(0);}}>学号 {asc?<ArrowUp/>:<ArrowDown/>}</button><span>掌握度</span>
          </div>
          {rows.map(item=><button data-member={item.row.memberId} key={item.row.memberId} className="pgb-person"
            aria-pressed={row===item.row} onClick={()=>choose(item.row.memberId)}>
            <b>{item.row.name}</b><span>{item.row.number}</span><b>{item.value}%</b><ChevronRight/>
          </button>)}
          {!list.length && <p className="pgb-mute">暂无低于 {threshold}% 的学生</p>}
          <Pages page={page} count={Math.ceil(list.length/6)} turn={turn}/>
        </div>
        {row && <div className="pgb-side">
          <ProfileHead {...{p,row}} label="个人台账"/>
          <Mistake {...{p,row}} key={row.memberId} label={topic.name}/>
          <Follow {...{p,row}} label={topic.name}/>
        </div>}
      </div>
    </>}
  </section>;
}


// Keep one snapshot for the whole analysis. Never combine two tabs from different grade revisions.
function Analysis(p:Props) {
  const {auth,route,book,group,go}=p;
  const {ledgerTab:tab}=route;
  const [more,setMore]=useState<{book:LedgerDto;people?:Row[];error?:string}>();
  const [open,toggle]=useState(tab==='analysis');
  const lookup=useRef(auth.academic);
  lookup.current=auth.academic;
  const {q,kind,gradeOrder='number',band,classId,offset=0}=route;
  const complete=book.total===book.rows.length;
  useEffect(()=>{
    if(complete)return;
    const controller=new AbortController();
    const {signal}=controller;
    async function run() {
      const rows=offset?[]:book.rows.slice();
      while(rows.length<book.total) {
        const read=await lookup.current<LedgerDto>('/grades/ledger',{groupId:group.id,q,status:kind,gradeOrder,band,
          classId,metrics:true,offset:rows.length,limit:100},signal);
        if(signal.aborted)return;
        if(read.token!==book.token || read.total!==book.total || read.groupId!==group.id || !read.rows.length)
          throw Error('名单或成绩已更新，请刷新后核对。');
        rows.push(...read.rows);
      }
      if(rows.length!==book.total || new Set(rows.map(v=>v.memberId)).size!==book.total)
        throw Error('名单已变化，请重新读取。');
      setMore({book,people:rows});
    }
    run().catch(err=>{if(!signal.aborted)setMore({book,error:errorText(err)});});
    return ()=>controller.abort();
  },[book,group.id,offset,complete,gradeOrder,band,q,kind,classId]);
  const people=complete?book.rows:more?.book===book?more.people:undefined;
  const expanded=open && tab==='analysis';
  useEffect(()=>toggle(tab==='analysis'),[tab]);
  if(!people)return <div className="pgb-line">
    <button aria-label="返回" onClick={p.back}><ArrowLeft/>平时分台账</button>
    {more?.book===book && more.error ? <button onClick={p.reload}>{more.error}　重试</button>:<span>正在读取班级数据…</span>}
  </div>;
  const tasks=people.flatMap(liveTasks);
  const count=tasks.filter(t=>!!t.submittedAt).length;
  const avg=people.flatMap(r=>r.scores.total==null?[]:[r.scores.total]);
  const data={...p,people};
  if(tab==='topic')return <TopicDetail {...data} key={route.gradeTopic}/>;
  const tabs=[['analysis','章节掌握'],['attention','重点关注'],['questions','高频提问']] as const;
  return <>
    <header className="pgb-head">
      <button aria-label="返回" onClick={p.back}><ArrowLeft/>平时分台账</button><span>/</span>
      <b>{group.name}</b><span>/</span><h2>班级数据</h2><span className="pgb-space"/>
      <GroupSelect {...p}/><Utilities {...p}/>
    </header>
    <div className="pgb-stats" data-expanded={expanded}>
      <div title={'按当前筛选中 '+avg.length+' 份台账快照统计，含预估。新作业不会自动改写已确认成绩。'}>总评均分（含预估）
        <b>{avg.length?Math.round(avg.reduce((a,b)=>a+b,0)*10/avg.length)/10:'—'}</b></div>
      <div title="按最新作业记录统计，有提交记录的作业占全部作业的比例">作业完成率<b>{tasks.length?Math.round(count/tasks.length*100)+'%':'—'}</b></div>
      <div>{hasFilter(route)?'已筛选':'班级成员'}<b>{people.length} 人</b></div>
      {expanded?<div title="按最新作业记录统计，每人每份作业计一次">累计提交<b>{count} 份</b></div>:
        <button onClick={()=>{toggle(true);if(tab!=='analysis')go({...route,ledgerTab:'analysis'},true);}}>展开趋势<ChevronDown/></button>}
    </div>
    {expanded && <Trend people={people}/>}
    <div className="pgb-tabs" role="group" aria-label="班级分析">
      {tabs.map(([key,name])=><button aria-pressed={tab===key} key={key}
        onClick={()=>go({...route,ledgerTab:key,groupId:group.id,offset:0},true)}>{name}</button>)}
      <span className="pgb-space"/>
      {tab==='analysis' && <><small>掌握度低于 {threshold}% 需巩固</small>
        {expanded && <button onClick={()=>toggle(false)}>收起趋势<ChevronUp/></button>}</>}
    </div>
    {tab==='questions'?<Questions p={data}/>:tab==='attention'?<Attention p={data}/>:<Mastery p={data} expanded={expanded}/>}
  </>;
}
export function DesktopGradebook(p:Props){
  const home=!p.route.ledgerTab;
  return <div className={'edu-body lg-body pgb '+(home?'pgb-list':'pgb-analysis')} data-group={p.group.id}>
    {home?<List {...p} key={p.user.active?.memberId}/>:<Analysis {...p}/>}
  </div>;
}
