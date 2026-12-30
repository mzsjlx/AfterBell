import { useState, type ReactNode } from 'react';
import {
  Award, BookOpen, Check, ChevronRight, Download, FileSpreadsheet, ListFilter,
  MessageCircleQuestion, Printer, RefreshCw, Search, SlidersHorizontal, X,
} from 'lucide-react';
import { AppearanceLink, PaperSheet, PaperTop } from './MobilePaperUI';
import { Pager } from './StudyTools';
import type { Navigate, Route } from './study';
import { recordStates, type LedgerDto, type LedgerRowDto } from './ledger-api';
import { deltaText, groupOf, names, parts, ruleName, states, visibleToStudent } from './ledger-utils';
import '../components/mobile/sun-ledger.css';
import './mobile-teacher-grades.css';

export type Handset = { back:()=>void; onAppearance:()=>void; preferences:ReactNode };
type Props = Handset & {
  book:LedgerDto; route:Route; go:Navigate; reload:()=>void;
  exportRows:(format:'csv'|'print')=>void; release:()=>void; saving:boolean; error:string;
};
const ranges = ['<60','60–69','70–79','80–89','90+'];
const orders = [
  ['bonus','加分优先','课堂加分优先'],['high','高分优先','总评由高到低'],
  ['low','低分优先','总评由低到高'],['number','学号顺序','按学号排序'],['name','姓名顺序','按姓名排序'],
] as const;
const attendance = (row:LedgerRowDto) => row.meetings ? row.attended+'/'+row.meetings : '—';
function Face({name}:{name:string}) {
  return <i className="tg-face" aria-hidden="true" data-tint={name.charCodeAt(0)%4}>{Array.from(name).at(-1)}</i>;
}
function trailOf(row:LedgerRowDto) {
  const performance = row.bonuses.map(b=>({
    at:b.createdAt, title:'课堂互动表现 '+deltaText(b.delta)+' 分', detail:b.title,
  }));
  for (const t of row.tasks) {
    performance.push({
      at:t.submittedAt ?? '', title:t.title,
      detail:row.values.missingIds.includes(t.recipientId) ? '缺交 0 分' :
        t.returned ? '已退回 · 待重交' : !t.submittedAt ? '尚未提交' : (t.late?'迟交':'已提交')+' · 第 '+t.attempt+' 次'+
        (t.score===null ? ' · 待批阅' : ' · '+t.score+' 分'+(t.published?'':'（未发布）')),
    });
  }
  return performance.sort((a,b)=>b.at.localeCompare(a.at)).slice(0,3);
}
function Individual({row,book,go,dismiss}:{row:LedgerRowDto; book:LedgerDto; go:Navigate; dismiss:()=>void}) {
  const group = groupOf(book)!;
  const {memberId, scores, topics} = row;
  const groupId = group.id;
  const recent = trailOf(row);
  const focus = [...topics].filter(t=>t.errors).sort((a,b)=>b.errors-a.errors)[0]?.name || group.course;
  function contact(practice:boolean) {
    const followUp = practice
      ? '关于「'+focus+'」，请用自己的话概括关键条件，再举一个例子说明解题步骤。把过程回复给我吧。'
      : '请核对一下「'+group.course+'」最近的出勤和作业记录，有疑问可以直接回复我。';
    go({page:'messages',memberId,groupId,followUp});
  }
  return <PaperSheet title="个人平时分" kind="tg-individual" dismiss={dismiss}>
    <section className="tg-file">
      <div className="tg-student">
        <Face name={row.name}/>
        <div><h2>{row.name}</h2><small>{row.number} · 出勤 {attendance(row)}</small></div>
        <span><button type="button" aria-label="成绩管理" title="成绩管理"
          onClick={()=>go({page:'ledger',groupId,memberId})}>总评 <b>{scores.total ?? '—'}</b></button></span>
      </div>
      {(!visibleToStudent(row) || row.stale) && <p className="tg-notice">{states[row.status]}{row.stale && ' · 来源已更新'}</p>}
      <div className="tg-marks">
        {parts.map(part=><div key={part}>
          <label>{names[part]} <small>{row.rule.weights[part]}%</small></label>
          <span><i style={{width:(scores[part]??0)+'%'}}/></span><b data-decimal={String(scores[part]??'').length>3}>{scores[part]??'—'}</b>
        </div>)}
        <p><Award size={16}/>课堂加分<b>{deltaText(row.bonus)}</b></p>
      </div>
      <section className="tg-trail">
        <h3>近期表现</h3>
        {recent.map((item,i)=><div key={i}>
          {item.at && <time dateTime={item.at}>{new Date(item.at).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'}).slice(0,16)}</time>}
          <b>{item.title}</b><p>{item.detail}</p>
        </div>)}
        {!recent.length && <p>暂无课堂加分和作业记录</p>}
      </section>
    </section>
    <footer className="tg-actions">
      <button onClick={()=>contact(false)}>发送提醒</button>
      <button onClick={()=>go({page:'agent',groupId,q:'请围绕「'+focus+'」给出三条针对性的复习建议和一道巩固题。'})}>
        <MessageCircleQuestion size={15}/>问小铃</button>
      <button className="tg-primary" onClick={()=>contact(true)}>定向巩固</button>
    </footer>
  </PaperSheet>;
}
function Weights({book,open}:{book:LedgerDto;open:()=>void}) {
  const {weights,revision} = book.rule;
  let end = 0;
  const stops = parts.map((part,i)=>{
    const start=end;
    end+=weights[part];
    return 'var(--c'+(i+1)+') '+start+'% '+end+'%';
  });
  return <>
    <p className="tg-export-sub">{ruleName(revision)} · 已发布成绩按各自的历史规则计算</p>
    <section className="tg-weights">
      <div style={{background:'conic-gradient('+stops.join(',')+')'}}><b>{end}<small>%</small></b></div>
      <section>{parts.map(k=><p key={k}><i/>{names[k]}<b>{weights[k]}%</b></p>)}</section>
    </section>
    <button className="tg-option" onClick={open}>计分规则<ChevronRight size={16}/></button>
  </>;
}

export function MobileTeacherGrades({book,route,go,back,reload,release,exportRows,error,saving,onAppearance,preferences}:Props) {
  const [sheet,show] = useState<'sort'|'weights'|'export'|LedgerRowDto|undefined>(route.gradeExport && book.canEdit?'export':undefined);
  const [query,setQuery] = useState(route.q??'');
  const close = ()=>{
    show(undefined);
    if (route.gradeExport) go({...route,gradeExport:undefined},true);
  };
  const group = groupOf(book)!;
  const groupId = group.id;
  const siblings = book.groups.filter(g=>g.course===group.course && g.term===group.term);
  const counts = book.bands ?? [0,0,0,0,0];
  const max = Math.max(1,...counts);
  const graded = counts.reduce((a,b)=>a+b,0);
  const order = route.gradeOrder ?? 'bonus';
  const change = (next:Partial<Route>)=>{ show(undefined); go({...route,groupId,gradeExport:undefined,offset:0,...next},true); };
  const switchGroup = (id:string)=>go({page:'ledger',groupId:id},true);
  const rules = ()=>go({page:'ledger',groupId,ledgerTab:'rules'});
  return <main className="mp-page tg-page tg-gradebook">
    <PaperTop title="班级平时分" back={back} right={book.canEdit ?
      <button className="tg-share" disabled={saving} onClick={()=>show('export')}><Download size={16}/>导出</button> : undefined}/>
    <div className="tg-reading">
      {siblings.length>1 && <nav className="tg-tabs tg-classes" aria-label="同课教学班">
        {siblings.map(g=><button key={g.id} aria-pressed={g.id===groupId} onClick={()=>switchGroup(g.id)}>
          {g.name}{g.id===groupId && <i/>}
        </button>)}
      </nav>}
      <section className="tg-grade">
        <div>
          <small title={group.course+' · '+group.name+' · '+group.term}>
            <span className="tg-class-label">{group.name}</span>{siblings.length>1 && <span className="tg-all">全班</span>} · {book.rosterTotal??book.total} 人
            <select value={groupId} aria-label="成绩班级" onChange={event=>switchGroup(event.target.value)}>
              {book.groups.map(g=><option key={g.id} value={g.id}>{g.course} · {g.name} · {g.term}</option>)}
            </select>
          </small>
          <h1 data-decimal={String(book.average??'').length>3}>{book.average??'—'}<span>均分</span></h1>
          <button onClick={()=>show('weights')}>评分构成<ChevronRight size={14}/></button>
        </div>
        <figure aria-label="按已发布总评分数筛选">
          {ranges.map((label,i)=><button key={label} aria-pressed={route.band===i} disabled={!counts[i] && route.band!==i}
            aria-label={label+'分 · '+counts[i]+' 人'} onClick={()=>change({band:route.band===i?undefined:i})}>
            <b>{counts[i]}</b><i style={{height:4+43*counts[i]/max}}/><span>{label}</span>
          </button>)}
        </figure>
      </section>
      <div className="tg-sticky">
        <form className="tg-controls" role="search" onSubmit={e=>{ e.preventDefault(); change({q:query.trim()||undefined,band:undefined}); }}>
          <label><button aria-label="搜索"><Search size={17}/></button>
            <input aria-label="搜索姓名或学号" maxLength={80} value={query} enterKeyHint="search"
              onChange={e=>setQuery(e.target.value)} placeholder="搜索姓名或学号"/>
            {query && <button type="button" aria-label="清空搜索" onClick={()=>{setQuery('');change({q:undefined,band:undefined});}}><X size={16}/></button>}
          </label>
          <button type="button" onClick={()=>show('sort')}><SlidersHorizontal size={15}/>{orders.find(o=>o[0]===order)?.[1]}</button>
        </form>
        {(route.classId || route.kind || route.q || route.band!=null || graded!==book.total) && <div className="tg-note">
          <small>{route.classId && '行政班筛选 · '}{route.band!=null?ranges[route.band]+' 分 · ':''}{route.kind && states[route.kind as LedgerRowDto['status']]} {book.total} 人 · 已发布 {route.band!=null?book.total:graded} 人</small>
          {(route.classId || route.kind || route.q || route.band!=null) && <button onClick={()=>{setQuery('');change({classId:undefined,kind:undefined,q:undefined,band:undefined});}}>清除筛选</button>}
        </div>}
        <div className="tg-columns"><span>学生</span><span>出勤</span><span>加分</span><span>总评</span></div>
      </div>
      <div className="tg-rows">
        {book.rows.map(row=><button type="button" className="tg-grade-row" key={row.memberId} aria-label={'查看成绩 '+row.number} onClick={()=>show(row)}>
          <span><Face name={row.name}/><span><b>{row.name}</b><small>{row.number}</small>
            {(!visibleToStudent(row) || row.stale) && <small>{states[row.status]}{row.stale && ' · 来源已更新'}</small>}</span></span>
          <span>{attendance(row)}</span><span><b>{deltaText(row.bonus)}</b></span>
          <strong data-decimal={String(row.scores.total??'').length>3}>{row.scores.total??'—'}</strong><ChevronRight size={14}/>
        </button>)}
        {!book.rows.length && <div className="tg-empty">暂无匹配的成绩记录</div>}
      </div>
      <Pager route={route} go={go} total={book.total}/>
    </div>
    {error && <p className="mat-error" role="alert">{error}</p>}
    <div className="tg-tools">
      <button onClick={rules}><ListFilter size={17}/>计分规则</button>
      <button onClick={()=>go({...route,groupId,ledgerTab:'topics',offset:0})}><BookOpen size={17}/>知识点分析</button>
      <button aria-label="刷新成绩" onClick={reload}><RefreshCw size={17}/></button>
    </div>
    {book.canEdit && <button className="tg-primary" disabled={!book.releasableIds.length || saving}
      onClick={release}>发布已确认成绩（{book.releasableIds.length} 人）</button>}
    {preferences}
    <AppearanceLink onAppearance={onAppearance}/>
    {typeof sheet==='object' && <Individual {...{book,go}} row={sheet} dismiss={close}/>}
    {sheet==='weights' && <PaperSheet title="评分构成" dismiss={close}><Weights book={book} open={rules}/></PaperSheet>}
    {sheet==='sort' && <PaperSheet title="排序与筛选" dismiss={close}>
      {orders.map(([key,,text])=><button key={key} className="tg-option" aria-pressed={order===key} onClick={()=>change({gradeOrder:key})}>
        {text}{order===key && <Check size={17}/>}</button>)}
      <label className="tg-state">成绩状态<select aria-label="成绩状态" value={route.kind??''}
        onChange={event=>change({kind:event.target.value||undefined,band:undefined})}>
        <option value="">全部状态</option>{recordStates.map(k=><option key={k} value={k}>{states[k]}</option>)}
      </select></label>
    </PaperSheet>}
    {sheet==='export' && <PaperSheet title="导出成绩" dismiss={close}>
      <p className="tg-export-sub">{group.course} · {group.name} · 当前筛选共 {book.total} 人</p>
      <button className="tg-option" disabled={!book.total || saving} onClick={()=>{close();exportRows('csv');}}><FileSpreadsheet size={19}/>导出 CSV</button>
      <button className="tg-option" disabled={!book.total || saving} onClick={()=>{close();exportRows('print');}}><Printer size={19}/>打印 PDF</button>
    </PaperSheet>}
  </main>;
}
