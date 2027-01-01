import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bell, CheckCircle2, BookOpen, Check, ChevronLeft, ChevronRight,
  FileText, MessageSquareMore, Plus, RefreshCw, SwatchBook, X,
} from 'lucide-react';
import { requestKey } from './auth';
import { box, type Preview, type Sent } from './message-data';
import type { ReviewDetail, ReviewRoster, ReviewRow } from './grade-api';
import { DesktopPaperPreview } from './DesktopPaperPreview';
import { ReviewPhoto, reviewLabel } from './ReviewPhoto';
import { stage, type Selection } from './MobileReviewInbox';
import { localDeadline, paperTypes, sourceNames, type TeacherProps } from './teacher-paper';
import type { Assignment } from './paper-api';
import { errorText, useAcademic, type Route } from './study';
import { Pending, SearchField } from './StudyTools';
import './desktop-review-inbox.css';

// PC's all-submissions view and mobile's explicit “按人查看” have separate entry points.

type Props = TeacherProps & {
  route: Route;
  data: ReviewRoster; receipt: ReactNode; reload: () => void; start: (value: Selection) => void;
  reminder: 'idle'|'selected'|'sending'; setReminder: (value: Props['reminder']) => void;
  overlay?: ReactNode; people: ReactNode;
};
const stages = { pending: '待过目', done: '已批改', returned: '待订正', missing: '未提交' };
const stateKeys = Object.keys(stages) as (keyof typeof stages)[];
function taskMatches(row: ReviewRow, q: string) {
  return [row.title,row.name,row.course].some(value=>value.toLocaleLowerCase().includes(q.toLocaleLowerCase()));
}
function matches(row: ReviewRow, route: Route, includeTask = false) {
  const { q, groupId, assignmentId, kind, reviewSource, paperType } = route;
  return (!groupId || row.groupId === groupId) && (!assignmentId || row.assignmentId === assignmentId)
    && (!reviewSource || reviewSource === row.source) && (!paperType || paperType === row.paperType)
    && (!kind || stage(row) === kind)
    && (kind!=='done' || !route.reviewResult || route.reviewResult===row.state)
    && (!q || [row.student,row.number].some(v => v.toLocaleLowerCase().includes(q.toLocaleLowerCase()))
      || (includeTask && taskMatches(row,q)));
}

// The full sheet and the inbox must advance through the same class, assignment, search and sort order.
export function desktopReviewRows(items: ReviewRow[], route: Route) {
  const people = route.reviewPeople || route.desktopPeople;
  const filtered = items.filter(row => matches(row, route, people));
  if (people) return filtered;
  return filtered.sort((a,b) => {
    if (!a.submittedAt || !b.submittedAt) return a.number.localeCompare(b.number, 'zh-CN', { numeric: true });
    const difference = Date.parse(a.submittedAt) - Date.parse(b.submittedAt);
    return difference ? (route.reviewAscending ? difference : -difference) : a.number.localeCompare(b.number);
  });
}
function counts(rows: ReviewRow[]) {
  const sums = { pending: 0, done: 0, missing: 0, returned: 0 };
  for (const row of rows) sums[stage(row)]++;
  return sums;
}
function date(value: string) {
  const local = localDeadline(value);
  return Number(local.slice(5,7))+'月'+Number(local.slice(8,10))+'日 '+local.slice(11);
}
const pageLength = 6;
function Pages({ total, offset, size, move, label }: {
  total: number; offset: number; size: number; move: (next: number) => void; label: string;
}) {
  const pages = Math.ceil(total / size);
  const here = Math.floor(offset / size);
  const start = Math.min(Math.max(0, here-1), Math.max(0, pages-4));
  return <div className="pcr-pages">
    <span>{label}</span>
    {pages > 1 && <>
      <button type="button" aria-label="上一页" disabled={here === 0} onClick={() => move((here-1)*size)}><ChevronLeft/></button>
      {Array.from({length: Math.min(pages, 4)}, (_,i) => i+start).map(n =>
        <button key={n} type="button" aria-label={'第 '+(n+1)+' 页'} aria-current={n === here ? 'page' : undefined}
          onClick={() => move(n*size)}>{n+1}</button>)}
      <button type="button" aria-label="下一页" disabled={here >= pages-1} onClick={() => move((here+1)*size)}><ChevronRight/></button>
    </>}
  </div>;
}

function GroupChoice({ data, route, go }: Props) {
  const { groupId, assignmentId } = route;
  return <select aria-label="批阅班级" value={groupId || ''}
    onChange={e => go({ ...route, groupId: e.target.value || undefined, offset: 0, reviewStudent: undefined }, true)}>
    <option value="">{assignmentId ? '本次全部班级' : '全部班级'}</option>
    {groupId && !data.groups.some(g => g.id === groupId) && <option value={groupId}>原教学班</option>}
    {data.groups.map(g => <option key={g.id} value={g.id}>{g.course} · {g.name}</option>)}
  </select>;
}

function Actions({ props }: { props: Props }) {
  return <>
    <button type="button" aria-label="刷新批阅" title="刷新批阅" disabled={props.reminder==='sending'} onClick={props.reload}><RefreshCw/></button>
    <button type="button" aria-label="切换外观" title="切换外观" onClick={props.onAppearance}><SwatchBook/></button>
  </>;
}

function Header({ props, queue, original }: { props: Props; queue?: ReviewRow; original?: () => void }) {
  const { go, back, route } = props;
  return <header className="pc-head pcr-inbox-head" data-roster={!!queue}>
    <button type="button" aria-label="返回" onClick={back}><ArrowLeft/></button>
    <h1>作业批阅</h1>
    {queue ? <>
      <span>/</span>
      <label title={queue.course+' · '+queue.name}>{queue.name}<GroupChoice {...props}/></label>
      <span>/</span><strong>提交与批阅</strong>
      <button type="button" className="pcr-outline" disabled={props.reminder==='sending'} onClick={original}><BookOpen/>查看原题</button>
      <button type="button" aria-label="发放详情" title="发放详情" onClick={()=>go({page:'issued',
        assignmentId:queue.assignmentId,groupId:queue.groupId})}><FileText/></button>
    </> : route.reviewPeople || route.desktopPeople ? <strong>全部答卷</strong> : <>
      <SearchField route={route} go={go} label="查找学生、学号或试卷" placeholder="搜索任务名称"/>
      <button type="button" className="pcr-primary" onClick={() => go({ page: 'materials',
        library: route.groupId ? 'course' : 'personal', groupId: route.groupId })}><Plus/>去出题</button>
    </>}
    <Actions props={props}/>
  </header>;
}

function TaskOverview({ props }: { props: Props }) {
  const { data, route, go, receipt } = props;
  const { groupId, assignmentId, kind, paperType, reviewSource, q } = route;
  const update = (patch: Partial<Route>) => go({ ...route, ...patch, offset: 0 }, true);
  // Group only after applying teacher authorization. A student's search hit never narrows the class denominator.
  const grouped = new Map<string,ReviewRow[]>();
  for (const row of data.items) {
    const key = row.groupId+'/'+row.assignmentId;
    if (!grouped.has(key)) grouped.set(key,[]);
    grouped.get(key)!.push(row);
  }
  const tasks = [...grouped.values()].filter(rows => rows.some(row=>matches(row,route,true)))
    .map(rows => ({ row:rows[0], total:rows.length, ...counts(rows) }));
  const next = tasks.find(task=>task.pending);
  const target = next || tasks[0];
  const slice = route.limit || 4;
  const offset = (route.offset || 0) < tasks.length ? (route.offset || 0) : 0;
  const open = (row: ReviewRow) => go({ page:'reviews', assignmentId:row.assignmentId, groupId:row.groupId,
    q:q && taskMatches(row,q) ? undefined : q, kind });
  const peopleRoute: Route = {...route,desktopPeople:true,offset:0};
  return <>
    <Header props={props}/>
    {receipt}
    <section className="pcr-banner">
      <div>
        <h2><b>{tasks.reduce((n,task)=>n+task.pending,0)}</b> 份待过目</h2>
        {target && <p title={target.row.title}>{target.row.name}　·　{target.row.title}</p>}
      </div>
      {target && <button type="button" onClick={() => open(target.row)}>{next?'继续批阅':'查看名单'}<ArrowRight/></button>}
    </section>
    <div className="pcr-filters">
      <div className="pcr-tabs" role="group" aria-label="任务来源">
        {([undefined,'lesson','materials','manual'] as const).map(s =>
          <button type="button" key={s || 'all'} aria-pressed={s === reviewSource} onClick={()=>update({reviewSource:s})}>
            {s ? sourceNames[s] : '全部任务'}</button>)}
      </div>
      <GroupChoice {...props}/>
      <select aria-label="作业类型" value={paperType || ''} onChange={e=>update({paperType:e.target.value as Route['paperType'] || undefined})}>
        <option value="">全部类型</option>
        {Object.entries(paperTypes).map(([k,t]) => <option key={k} value={k}>{t}</option>)}
      </select>
    </div>
    {(q || kind || groupId || assignmentId || reviewSource || paperType) && <div className="pcr-applied">
      {kind && stages[kind as keyof typeof stages]}
      <button type="button" onClick={()=>go({page:'reviews'},true)}>清除筛选<X/></button>
    </div>}
    {tasks.length ? <div className="pcr-tasks">
      <div className="pcr-columns"><span>任务名称</span><span>班级</span><span>已交 / 应交</span>
        <span>未交</span><span>待过目</span><span>截止时间</span></div>
      {tasks.slice(offset, offset + slice).map(({row,total,pending,missing,returned}) =>
        <button type="button" key={row.groupId+'/'+row.assignmentId} aria-label={'查看批阅 '+row.name+' '+row.title}
          onClick={()=>open(row)}>
          <div><strong title={row.title}>{row.title}</strong><small>{paperTypes[row.paperType || 'homework']}
            {returned ? ' · '+returned+' 份待订正' : ''}</small></div>
          <span title={row.course+' · '+row.name}>{row.name}</span>
          <span>{total-missing} / {total}</span><span>{missing} 人</span>
          <b data-pending={pending>0}>{pending} 份</b><time>{date(row.dueAt)}</time><ChevronRight/>
        </button>)}
    </div> : <div className="pcr-empty">当前筛选下暂无任务</div>}
    <footer className="pcr-task-bottom">
      <button type="button" className="pcr-link" onClick={()=>go(peopleRoute)}>全部答卷</button>
      <Pages total={tasks.length} label={'共 '+tasks.length+' 项'} size={slice} offset={offset} move={offset=>go({...route,offset},true)}/>
    </footer>
  </>;
}

function SheetPreview({ props, row, open }: { props: Props; row: ReviewRow; open: () => void }) {
  const { auth, start } = props;
  const { recipientId, submissionId, state, score } = row;
  const detail=useAcademic<ReviewDetail>(auth, '/grades/detail', {recipientId}, !!submissionId);
  const [photo, setPhoto] = useState(0);
  const {data} = detail;
  const attempt = data?.attempts.find(a=>a.submissionId===submissionId);
  const answers=attempt?.answers.filter(a=>!a.extension) || [];
  const files=answers.flatMap(a=>a.fileIds);
  const chosen=answers.find(a=>a.fileIds.length) || answers.find(a=>a.body.trim());
  const number = data?.questions.findIndex(q=>q.id===chosen?.questionId) ?? -1;
  const changed=!!data && (!attempt || data.row.submissionId!==submissionId || data.row.revision!==row.revision);
  return <div className="pcr-preview" aria-label="答卷预览">
    <div className="pcr-identity">
      <div><strong>{row.student}</strong>
        <small>{row.number}{row.submittedAt && '　·　'+date(row.submittedAt)+' 提交'}{row.attempt>1 && ' · 第 '+row.attempt+' 次'}</small></div>
      {score!==null && <b title={'满分 '+row.total}>{score} 分</b>}
    </div>
    {changed ? <div className="pcr-warning" role="alert">答卷已有更新，请刷新批阅。</div> :
      !data ? <Pending {...detail}/> : <>
        <div className="pcr-comment"><b><MessageSquareMore/>{reviewLabel[state]}</b>
          {row.feedback && <p>{row.feedback}</p>}
        </div>
        {files.length && submissionId ? <div className="pcr-picture">
          <ReviewPhoto auth={auth} recipientId={recipientId} submissionId={submissionId} fileId={files[photo]} number={photo+1}/>
          <div>
            <button type="button" aria-label="上一张" disabled={!photo} onClick={()=>setPhoto(photo-1)}><ChevronLeft/></button>
            <span>答卷附件　{photo+1} / {files.length}</span>
            <button type="button" aria-label="下一张" disabled={photo+1>=files.length} onClick={()=>setPhoto(photo+1)}><ChevronRight/></button>
          </div>
        </div> : <div className="pcr-text">
          {number>=0 && <b>第 {number+1} 题{chosen?.part ? ' · 第 '+chosen.part+' 小问' : ''}</b>}
          <p>{chosen?.body || '未填写文字'}</p>
        </div>}
      </>}
    <div className="pcr-actions">
      <button type="button" className="pcr-primary" onClick={open}>查看完整答卷<ArrowRight/></button>
      {(state==='ai'||state==='objective') && row.attempt===1 && score!==null && !changed &&
        <button className="pcr-outline" type="button" disabled={!data}
          onClick={()=>start({items:[row],source:state,preselect:[recipientId]})}>采纳 {score} 分</button>}
    </div>
  </div>;
}

function Missing({ props, rows, page, total }: { props: Props; rows: ReviewRow[]; page: ReviewRow[]; total: number }) {
  const { go, auth, setReminder } = props;
  const [ids, choose] = useState(new Set<string>());
  const [sent, done] = useState(new Set<string>());
  const [error, report] = useState('');
  const [saving, setSaving] = useState(false);
  const active = useRef<AbortController|null>(null);
  const attempts = useRef(new Map<string,string>());
  useLayoutEffect(()=>{
    setReminder(saving?'sending':ids.size || sent.size ? 'selected':'idle');
    return ()=>setReminder('idle');
  },[setReminder,saving,ids.size,sent.size]);
  useEffect(()=>()=>active.current?.abort(),[]);
  const available=rows.filter(r=>!sent.has(r.recipientId));
  const selected=available.filter(r=>ids.has(r.recipientId));
  const all=selected.length>0 && selected.length===available.length;
  const assignment = rows[0];
  const body='《'+assignment.title+'》截止时间为 '+date(assignment.dueAt)+'。如需帮助，请联系老师。';
  function toggle(id:string) {
    const next=new Set(ids);
    if (next.has(id)) next.delete(id); else next.add(id);
    choose(next);
  }
  // The API accepts a whole group or a single recipient. Never send to a broader group than selected.
  async function submit() {
    if (!selected.length || active.current || !window.confirm('将作业提醒分别私信给所选 '+selected.length+' 人？')) return;
    const control=new AbortController();
    active.current=control;
    const {signal}=control;
    setSaving(true);
    report('');
    try {
      const scopes=selected.length===total ? [selected] : selected.map(r=>[r]);
      for (const scope of scopes) {
        const { assignmentId, groupId } = scope[0];
        const target={assignmentId,groupId,recipientId:scope.length===1?scope[0].recipientId:undefined};
        const preview=await auth.academic<Preview>(box('preview'),target,signal);
        const recipients=new Set(scope.map(r=>r.recipientId));
        if (preview.items.length!==scope.length || !preview.items.every(r=>recipients.has(r.recipientId)))
          throw new Error('未交名单已变化，请刷新名单后再核对。');
        const operation={...target,token:preview.token,body};
        const key=JSON.stringify(operation);
        const id=attempts.current.get(key) || requestKey();
        attempts.current.set(key,id);
        const result=await auth.academic<Sent>(box('remind'),operation,signal,id);
        if (signal.aborted) return;
        if (result.sent!==scope.length) throw new Error('提醒结果与选择不符，请核对私信记录。');
        attempts.current.delete(key);
        done(before=>new Set([...before,...recipients]));
      }
      choose(new Set());
    } catch(e) {
      if (!signal.aborted) report(errorText(e));
    } finally {
      active.current=null;
      if (!signal.aborted) setSaving(false);
    }
  }
  return <>
    <section className="pcr-missing" data-paper-leave={saving?'提醒发送中，离开可能中断发送。确认离开？':undefined}>
      <div><h3>未交名单</h3>
        <button type="button" aria-label="选择全部" disabled={saving || !available.length}
          onClick={()=>choose(new Set(all ? [] : available.map(r=>r.recipientId)))}>
          {all?'取消全选':'选择全部 '+available.length+' 人'}<ChevronRight/></button>
      </div>
      <div className="pcr-columns"><span>姓名</span><span>学号</span><span>操作</span></div>
      {page.map(r=><div className="pcr-target" key={r.recipientId}>
        <label><input type="checkbox" aria-label={'选择 '+r.student+' '+r.number} checked={ids.has(r.recipientId) && !sent.has(r.recipientId)}
          disabled={saving || sent.has(r.recipientId)} onChange={()=>toggle(r.recipientId)}/>{r.student}</label>
        <span>{r.number}</span>
        <button type="button" aria-label={'提醒提交 '+r.student+' '+r.title} disabled={saving || sent.has(r.recipientId)}
          onClick={()=>go({page:'messages',messageTab:'remind',assignmentId:r.assignmentId,
            groupId:r.groupId,recipientId:r.recipientId})}>{sent.has(r.recipientId)?'已提醒':'提醒'}</button>
      </div>)}
    </section>
    <section className="pcr-remind">
      <h3>提交提醒</h3>
      <span>收件人　{selected.length} 人</span>
      <div className="pcr-chips">{selected.map(r=>
        <button type="button" aria-label={'移除 '+r.student+' '+r.number} title={r.number} key={r.recipientId}
          disabled={saving} onClick={()=>toggle(r.recipientId)}>{r.student}<X/></button>)}</div>
      <small>消息预览</small>
      <div className="pcr-text"><b><Bell/>作业提醒</b><p>{body}</p></div>
      {sent.size>0 && <small role="status">已分别私信 {sent.size} 人</small>}
      {error && <p role="alert" className="pcr-warning">{error}</p>}
      <div className="pcr-actions">
        <button type="button" className="pcr-outline" disabled={saving || !ids.size} onClick={()=>choose(new Set())}>清空选择</button>
        <button type="button" className="pcr-primary" disabled={saving || !selected.length}
          onClick={submit}>{saving?'发送中…':'提醒 '+selected.length+' 人'}</button>
      </div>
    </section>
  </>;
}

const reviewed = ['confirmed','published','corrected'] as const;

// The list endpoint only supplies the latest grade. Never label a teacher score as an AI estimate.
function Results({items,page,offset,size,route,update,view}:{items:ReviewRow[];page:ReviewRow[];
  offset:number;size:number;route:Route;update:(patch:Partial<Route>)=>void;view:(r:ReviewRow)=>void}) {
  const filters=[undefined,...reviewed];
  const visible=route.reviewResult?items.filter(item=>item.state===route.reviewResult):items;
  return <section className="pcr-results" aria-label="成绩与反馈">
    <div className="pcr-line">
      <div className="pcr-tabs" role="group" aria-label="成绩状态">
        {filters.map(state=><button key={state||'all'} type="button" aria-pressed={state===route.reviewResult}
          onClick={()=>update({reviewResult:state})}>{state?reviewLabel[state]:'全部'} {state?items.filter(r=>r.state===state).length:items.length}</button>)}
      </div>
      <select aria-label="提交时间排序" value={route.reviewAscending?'asc':'desc'}
        onChange={e=>update({reviewAscending:e.target.value==='asc'})}>
        <option value="desc">按提交时间</option><option value="asc">最早提交优先</option>
      </select>
    </div>
    <div className="pcr-results-row"><span>学生</span><span>状态</span><span>提交时间</span><span>教师评分</span><span>评语</span></div>
    {page.map(r=><button type="button" className="pcr-results-row" key={r.recipientId}
      aria-label={'查看批阅 '+r.student+' '+r.title} onClick={()=>view(r)}>
      <span><b>{r.student}</b><small>{r.number}</small></span>
      <span><CheckCircle2/>{reviewLabel[r.state]}</span>
      <span>{r.submittedAt?date(r.submittedAt):'—'}</span>
      <strong>{r.score==null?'—':r.score+' 分'}</strong>
      <span title={r.feedback}>{r.feedback || '—'}</span><ChevronRight/>
    </button>)}
    {!visible.length && <p className="pcr-no-results">暂无符合条件的答卷</p>}
    <Pages total={visible.length} label={'共 '+visible.length+' 份'} offset={offset} size={size} move={offset=>update({offset})}/>
  </section>;
}

function Queue({ props, first }: { props: Props; first: ReviewRow }) {
  const { route, data, go, receipt, start, auth, onAppearance } = props;
  const [original, show] = useState(false);
  const assignment = useAcademic<Assignment>(auth, '/papers/assignment', {assignmentId:first.assignmentId}, original);
  const totals=counts(data.items);
  const received=data.items.length-totals.missing;
  const found=data.items.filter(row=>matches(row,{...route,kind:undefined}));
  const active=stateKeys.find(k=>k===route.kind) ||
    (!received && !route.q ? 'pending' : stateKeys.find(k=>found.some(r=>stage(r)===k)) || 'pending');
  const rows=desktopReviewRows(data.items,{...route,kind:active});
  const offset=(route.offset || 0)<rows.length ? route.offset || 0 : 0;
  const size=route.limit || pageLength;
  const page=rows.slice(offset,offset+size);
  const current=page.find(r=>r.recipientId===route.reviewStudent) || page[0];
  const update=(patch:Partial<Route>)=>go({...route,kind:active,reviewStudent:undefined,offset:0,...patch},true);
  const view=(r:ReviewRow)=>go({...route,assignmentId:r.assignmentId,groupId:r.groupId,kind:active,recipientId:r.recipientId});
  if (original) return <div className="pc-papers pcr-original">
    {assignment.data?<DesktopPaperPreview paper={assignment.data.paper} original backLabel="返回提交名单"
      onAppearance={onAppearance} back={()=>show(false)}/>:
      <><button type="button" onClick={()=>show(false)}>返回</button><Pending {...assignment}/></>}
  </div>;
  return <>
    <Header props={props} queue={first} original={()=>show(true)}/>
    {receipt}
    <div className="pcr-title" data-compact={first.title.length>22 || !received}>
      <div><h2 className="mat-label">{first.title}</h2>
        <small>{first.course}　·　{paperTypes[first.paperType || 'homework']}　·　{date(first.dueAt)} 截止</small></div>
      <div><span><b>{received}</b> / {data.items.length} 已交</span>
        <progress max={data.items.length} value={received} aria-label="提交进度"/></div>
    </div>
    <div className="pcr-filters">
      <div role="group" className="pcr-tabs" aria-label="批阅状态">
        {stateKeys.map(k=>(k!=='returned'||totals.returned>0||active==='returned') &&
          <button type="button" key={k} aria-label={stages[k]} aria-pressed={active===k}
            onClick={()=>update({kind:k,q:undefined,reviewResult:undefined})}>{stages[k]} <b>{totals[k]}</b></button>)}
      </div>
      {(received>0 || active==='missing' || route.q) && <SearchField route={{...route,kind:active}} go={go}
        label="搜索学生姓名或学号" placeholder="搜索姓名或学号"/>}
      {active==='pending' && received>0 && <button type="button" className="pcr-outline" disabled={!rows.length}
        onClick={()=>start({items:rows,source:'ai'})}>批量采纳</button>}
    </div>
    {active==='done' ? <Results items={found.filter(r=>stage(r)==='done')} {...{page,offset,size,route,update,view}}/> :
      !current ? <div className="pcr-empty">
      <div className="pcr-wait"/>
      <h3>{!received && !route.q?'还没有收到答卷':'暂无匹配的答卷'}</h3>
      <span>{first.name}　·　{data.items.length} 人　·　{date(first.dueAt)} 截止</span>
      {route.q ? <button type="button" onClick={()=>update({q:undefined})}>清除筛选</button> :
        <button type="button" className="pcr-outline" onClick={()=>show(true)}>查看原题与答案</button>}
    </div> : <div className="pcr-split" data-missing={active==='missing'}>
      {active==='missing' ? <Missing key={first.assignmentId+'/'+first.groupId+'/'+(route.q || '')}
        {...{props,rows,page}} total={totals.missing}/> : <>
        <div className="pcr-roster">
          <div className="pcr-columns">
            <span>学生</span>
            <button type="button" onClick={()=>update({reviewAscending:!route.reviewAscending})}>
              提交时间{route.reviewAscending?<ArrowUp/>:<ArrowDown/>}</button>
            <span>{rows.every(r=>r.state==='ai')?'AI 预评':'得分'}</span><span>批阅情况</span>
          </div>
          {page.map(r=><button type="button" aria-label={'预览 '+r.student+' '+r.title} key={r.recipientId}
            aria-current={r.recipientId===current.recipientId} onClick={()=>update({offset,reviewStudent:r.recipientId})}>
            <div><strong>{r.student}</strong><small>{r.number}</small></div>
            <time>{r.submittedAt ? date(r.submittedAt) : '—'}</time>
            <b>{r.score===null ? '—' : r.score+' 分'}</b>
            <span title={r.feedback || reviewLabel[r.state]}>{r.feedback || reviewLabel[r.state]}</span>
          </button>)}
        </div>
        <SheetPreview key={current.recipientId+'/'+current.revision} props={props} row={current} open={()=>view(current)}/>
      </>}
      <Pages total={rows.length} label={'共 '+rows.length+' 份'+stages[active]} offset={offset} size={size}
        move={offset=>update({offset})}/>
    </div>}
  </>;
}

export function DesktopReviewInbox(props: Props) {
  const { route, data, people, overlay }=props;
  const single=route.assignmentId && data.items.length && data.items.every(row=>row.groupId===data.items[0].groupId);
  return <div className="pcr-inbox">
    {route.reviewPeople || route.desktopPeople ? <><Header props={props}/><div className="pcr-people">{people}</div></> :
      single ? <Queue props={props} first={data.items[0]}/> : <TaskOverview props={props}/>}
    {overlay}
  </div>;
}

type BatchProps = {
  selection: Selection; source: Selection['source']; selected:Set<string>; allowed:ReviewRow[];
  saving:boolean; error:string; close:()=>void; commit:()=>void; select:(value:Set<string>)=>void;
  sourceTab:(source:Selection['source'], label:string)=>ReactNode;
};

export function DesktopReviewBatch({selection,source,selected,allowed,saving,error,close,commit,select,sourceTab}:BatchProps) {
  const ref=useRef<HTMLDialogElement>(null);
  const [expanded,expand]=useState(false);
  const [page,move]=useState(0);
  const first=selection.items[0];
  const same=first && selection.items.every(row=>row.groupId===first.groupId && row.assignmentId===first.assignmentId);
  const offset=page>=allowed.length?0:page;
  const all=selected.size===allowed.length && !!allowed.length;
  useLayoutEffect(()=>{
    const modal=ref.current!;
    modal.showModal();
    return ()=>modal.close();
  },[]);
  useEffect(()=>move(0),[source]);
  return <dialog ref={ref} className={expanded?'pcr-scope':'pcr-batch'} aria-label="批量采纳"
    onCancel={e=>{e.preventDefault(); if(!saving)close();}}>
    <div className="pcr-dialog-head">
      <h2>{expanded?'批量采纳范围':source==='ai'?'批量采纳 AI 预评':'采纳客观题初核'}</h2>
      <button type="button" aria-label="关闭" disabled={saving} onClick={close}><X/></button>
    </div>
    <p>{same ? first.name+'　·　'+first.title : '当前筛选范围'}</p>
    <div className="pcr-dialog-body">
      <div><h3>选择范围</h3>
        <button className="pcr-link" type="button" disabled={saving} onClick={()=>expand(!expanded)}>
          {expanded?'收起名单':'查看名单'}<ChevronRight/></button>
      </div>
      <div className="pcr-origins" role="group" aria-label="初审来源">
        {sourceTab('ai','AI 初审')}{sourceTab('objective','客观题初核')}
      </div>
      <div className="pcr-all">
        <button type="button" aria-label="全选可采纳项" aria-pressed={all}
          disabled={saving || !allowed.length || allowed.length>500}
          onClick={()=>select(new Set(all?[]:allowed.map(row=>row.recipientId)))}>
          <i>{all && <Check/>}</i>全选可采纳项</button>
        <b>{allowed.length} 份</b>
      </div>
      {!allowed.length && <small>{source==='ai'?'暂无 AI 初审结果':'暂无客观题初核结果'}</small>}
      {allowed.length>500 && <small>一次最多采纳 500 份，请按人选择或缩小筛选范围。</small>}
      {expanded && <>
        {allowed.slice(offset,offset+pageLength).map(row=>
          <label key={row.recipientId} className="pcr-accept">
            <input type="checkbox" checked={selected.has(row.recipientId)}
              disabled={saving || (selected.size>=500 && !selected.has(row.recipientId))}
              onChange={e=>{
                const next=new Set(selected);
                if (e.target.checked) next.add(row.recipientId); else next.delete(row.recipientId);
                select(next);
              }}/>
            <span>{row.student}　{row.number}<small>{row.course} · {row.name} · {row.title}</small></span>
            <b>{row.score} / {row.total}</b>
          </label>)}
        <Pages total={allowed.length} size={pageLength} offset={offset} move={move}
          label={'共 '+allowed.length+' 份可采纳'}/>
      </>}
      <div className="pcr-excluded">
        <span>已排除　{selection.items.length-allowed.length} 份</span>
        <button type="button" disabled={saving || !selected.size} onClick={()=>select(new Set())}>清空选择</button>
      </div>
      <p>只确认所选首次初审结果，成绩需另行发布。</p>
      {error && <p role="alert" className="pcr-warning">{error}</p>}
    </div>
    <footer>
      <span>已选 {selected.size} 份</span>
      <button type="button" disabled={saving} className="pcr-outline" onClick={close}>取消</button>
      <button type="button" aria-label="确认采纳" disabled={saving || !selected.size} className="pcr-primary" onClick={commit}>
        {saving?'正在核对…':'确认采纳 '+selected.size+' 份'}</button>
    </footer>
  </dialog>;
}
