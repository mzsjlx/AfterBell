import { useState, type CSSProperties, type ReactNode } from 'react';
import { BookOpen, ChevronRight, Layers, Plus, RefreshCw, Search, SlidersHorizontal, Users } from 'lucide-react';
import type { ReviewRoster, ReviewRow } from './grade-api';
import type { Assignment } from './paper-api';
import { AppearanceLink, IssuedOriginal, PaperSheet, PaperTop } from './MobilePaperUI';
import { ReviewPhoto, reviewLabel } from './ReviewPhoto';
import { useAcademic, type Route } from './study';
import { PAGE_SIZE, Pager, Pending } from './StudyTools';
import { localDeadline, paperTypes, sourceNames, type TeacherProps } from './teacher-paper';
import './mobile-review-inbox.css';

export type Selection = { items: ReviewRow[]; source: 'ai' | 'objective'; preselect?: string[] };
type Props = TeacherProps & {
  data: ReviewRoster; receipt: ReactNode; reload: () => void; start: (selection: Selection) => void;
};
const names = { pending: '待过目', done: '已批改', missing: '未提交', returned: '待订正' };
export function stage(item: ReviewRow) {
  if (!item.submissionId) return 'missing';
  if (item.state === 'returned') return 'returned';
  return ['confirmed', 'published', 'corrected'].includes(item.state) ? 'done' : 'pending';
}

const time = (value: string) => localDeadline(value).replace('T', ' ');
const group = (row: ReviewRow) => row.name + (/班$/.test(row.name) ? '' : ' 班');
const type = (row: ReviewRow) => paperTypes[row.paperType || 'homework'];
const matches = (row: ReviewRow, q?: string) => !q || [row.student, row.number, row.title, row.course, row.name]
  .some(s => s.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()));
const counts = (rows: ReviewRow[]) => {
  const result = { pending: 0, done: 0, returned: 0, missing: 0 };
  for (const row of rows) result[stage(row)]++;
  return result;
};

// One assignment can be sent to different groups with different deadlines.
// Search selects whole groups. Never shrink the submission denominator to a search result.
function tasks(rows: ReviewRow[], route: Route) {
  const groups = new Map<string, ReviewRow[]>();
  for (const row of rows) {
    if (route.reviewSource && row.source !== route.reviewSource) continue;
    if (route.paperType && row.paperType !== route.paperType) continue;
    const key = row.assignmentId + '/' + row.groupId;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  return [...groups.values()].filter(items => items.some(row =>
    (!route.kind || stage(row) === route.kind) && matches(row, route.q)));
}

function ReviewFilters({ data, route, go, dismiss }: Pick<Props, 'data'|'go'|'route'> & { dismiss: () => void }) {
  const [draft, set] = useState(route);
  function choices(key: 'paperType'|'reviewSource'|'kind', label: string, options: Record<string,string>) {
    return <fieldset><legend>{label}</legend>
      {Object.entries({ '': '全部', ...options }).map(([value, text]) =>
        <button key={value} type="button" aria-pressed={(draft[key] || '') === value}
          onClick={() => set({ ...draft, [key]: value || undefined })}>{text}</button>)}
    </fieldset>;
  }
  return <PaperSheet title="筛选任务" dismiss={dismiss} kind="ri-filter">
    <form onSubmit={e => {
      e.preventDefault(); dismiss();
      go({ ...draft, q: draft.q?.trim() || undefined, offset: 0 }, true);
    }}>
      <label className="ri-find"><Search size={15}/><input type="search" maxLength={60}
        placeholder="查找学生、学号或试卷" aria-label="查找学生、学号或试卷"
        value={draft.q || ''} onChange={e => set({ ...draft, q: e.target.value })}/></label>
      <select aria-label="批阅班级" value={draft.groupId || ''}
        onChange={e => set({ ...draft, groupId: e.target.value || undefined })}>
        <option value="">全部教学班</option>
        {draft.groupId && !data.groups.some(g => g.id === draft.groupId) && <option value={draft.groupId}>原教学班</option>}
        {data.groups.map(g => <option key={g.id} value={g.id}>{g.course} · {g.name}</option>)}
      </select>
      {choices('paperType', '类型', paperTypes)}
      {choices('reviewSource', '来源', sourceNames)}
      {choices('kind', '批阅状态', names)}
      <div className="ri-actions">
        <button type="button" onClick={() => set({ page: 'reviews' })}>重置</button>
        <button type="submit" className="mp-primary">完成</button>
      </div>
    </form>
  </PaperSheet>;
}

function Tools({ props, rows }: { props: Props; rows: ReviewRow[] }) {
  const { reload, route, go, start, onAppearance } = props;
  const [open, show] = useState(false);
  return <>
    <button className="ri-more" type="button" onClick={() => show(true)}>更多操作</button>
    {open && <PaperSheet title="更多操作" dismiss={() => show(false)}>
    <div className="mp-tools ri-tools">
    <button type="button" onClick={reload} aria-label="刷新批阅"><RefreshCw size={15}/>刷新</button>
    <button type="button" onClick={() => go({ ...route, reviewPeople: true, offset: 0 })}><Users size={15}/>按人查看</button>
    <button type="button" disabled={!rows.length} onClick={() => start({ items: rows, source: 'ai' })}>
      <Layers size={15}/>批量采纳</button>
    {route.assignmentId && <button type="button" onClick={() => go({ page: 'issued', assignmentId: route.assignmentId,
      groupId: route.groupId })}>发放详情</button>}
    <AppearanceLink onAppearance={() => {show(false); onAppearance?.();}}/>
    </div></PaperSheet>}
  </>;
}

function TaskList(props: Props) {
  const { data, back, go, route, receipt } = props;
  const { groupId, reviewSource, offset = 0, limit = PAGE_SIZE } = route;
  const [filter, show] = useState(false);
  const list = tasks(data.items, route);
  const filtered = list.flat().filter(r => (!route.kind || route.kind === stage(r)) && matches(r, route.q));
  const filterCount = [groupId, route.kind, route.q, route.paperType, reviewSource === 'manual', route.assignmentId].filter(Boolean).length;
  return <div className="mp-page ri-inbox">
    <PaperTop title="作业与批阅" back={back} right={<button type="button" className="ri-link" aria-label="筛选"
      onClick={() => show(true)}><SlidersHorizontal size={13}/>筛选{filterCount ? ' (' + filterCount + ')' : ''}</button>}/>
    <div role="group" className="ri-tabs" aria-label="任务来源">
      {([undefined,'lesson','materials'] as const).map(source => <button type="button" key={source || 'all'}
        aria-pressed={reviewSource === source} onClick={() => go({ ...route, reviewSource: source, offset: 0 }, true)}>
        {source ? sourceNames[source] : '全部任务'}</button>)}
    </div>
    <div className="ri-tally">
      <div><b>{counts(filtered).pending}</b> 份待过目</div>
      <button type="button" onClick={() => go({ page: 'materials', library: groupId ? 'course' : 'personal', groupId })}>
        <Plus size={15}/>去出题</button>
    </div>
    {receipt}
    {list.slice(offset, offset + limit).map(rows => {
      const row = rows[0];
      const { pending, missing, returned, done } = counts(rows);
      const received = pending + done;
      const label = pending ? pending + ' 份待过目' : returned ? returned + ' 份待订正' : done ? '已批完' : '尚未提交';
      return <button type="button" className="ri-task" key={row.assignmentId + '/' + row.groupId}
        aria-label={'查看批阅 ' + row.name + ' ' + row.title} data-pending={!!pending}
        onClick={() => go({ page: 'reviews', groupId: row.groupId, assignmentId: row.assignmentId, kind: route.kind, q: route.q })}>
        <span className="ri-ring" style={{ '--completion': Math.round(100 * received / rows.length) + '%' } as CSSProperties}>
          <b>{received}</b><small>共{rows.length}人</small>
        </span>
        <span className="ri-work">
          <small>{group(row)} · {type(row)}</small>
          <strong>{row.title}</strong>
          <time>{time(row.dueAt)} 截止</time>
          <span>{missing} 人未交{pending > 0 && returned > 0 && ' · ' + returned + ' 人待订正'}<b>{label}</b></span>
        </span>
        <ChevronRight size={17}/>
      </button>;
    })}
    {!list.length && <div className="edu-quiet">当前筛选下暂无任务</div>}
    <Pager route={route} go={go} total={list.length}/>
    <Tools props={props} rows={filtered}/>
    {filter && <ReviewFilters {...props} dismiss={() => show(false)}/>}
  </div>;
}

function Original({ auth, go, onAppearance, back, row }: Pick<Props,'auth'|'go'|'back'|'onAppearance'> & { row: ReviewRow }) {
  const { data, error, reload } = useAcademic<Assignment>(auth, '/papers/assignment', { assignmentId: row.assignmentId });
  if (!data) return <div className="mp-page ri-controls"><PaperTop title="原题与答案" back={back}/>
    <Pending error={error} reload={reload}/></div>;
  return <IssuedOriginal data={data} groupId={row.groupId} back={back} go={go} onAppearance={onAppearance}/>;
}

function PendingCard({ row, props, mixed }: { row: ReviewRow; props: Props; mixed: boolean }) {
  const { auth, route, go, start } = props;
  const source = row.state === 'ai' || row.state === 'objective' ? row.state : undefined;
  return <article className="ri-card">
    <header>
      <div><strong>{row.student}</strong>
        <small>{row.number}{row.submittedAt && ' · ' + time(row.submittedAt)}
          {row.attempt > 1 && ' · 第 ' + row.attempt + ' 次'}{row.late && ' · 迟交'}
          {mixed && ' · ' + reviewLabel[row.state]}</small>
      </div>
      {row.score !== null && <b aria-label={row.score + ' 分，满分 ' + row.total + ' 分'}>{row.score}<small> 分</small></b>}
    </header>
    {row.feedback && <p>{row.feedback}</p>}
    {row.previewFileId && row.submissionId && <div className="ri-photo">
      <ReviewPhoto auth={auth} recipientId={row.recipientId} submissionId={row.submissionId} fileId={row.previewFileId} number={1}/>
    </div>}
    <div className="ri-actions">
      <button type="button" className="mp-primary" aria-label={'批阅 ' + row.student + ' ' + row.title}
        onClick={() => go({ ...route, recipientId: row.recipientId })}>查看完整答卷</button>
      {source && row.score !== null && row.attempt === 1 &&
        <button type="button" onClick={() => start({ items: [row], source, preselect: [row.recipientId] })}>
          采纳 {row.score} 分</button>}
    </div>
  </article>;
}

function Queue(props: Props) {
  const { data, route, go, back, start, receipt } = props;
  const { q, offset = 0, limit = PAGE_SIZE } = route;
  const first = data.items[0];
  const [original, show] = useState(false);
  const totals = counts(data.items);
  const kinds = (Object.keys(names) as (keyof typeof names)[]).filter(k =>
    k !== 'returned' || totals.returned || route.kind === k);
  const found = data.items.filter(row => matches(row, q));
  const active = kinds.find(k => k === route.kind) || kinds.find(k => found.some(r => stage(r) === k)) || 'pending';
  const rows = found.filter(r => stage(r) === active);
  const current = rows.slice(offset, offset + limit);
  const mixed = rows.some(row => row.state !== rows[0].state);
  const source = rows[0]?.state;
  const allowed = rows.filter(row => row.attempt === 1 && (row.state === 'ai' || row.state === 'objective'));
  const update = (patch: Partial<Route>) => go({ ...route, kind: active, offset: 0, ...patch }, true);
  const remind = (recipientId?: string) => go({ page: 'messages', messageTab: 'remind',
    groupId: first.groupId, assignmentId: first.assignmentId, recipientId });
  if (original) return <Original {...props} row={first} back={() => show(false)}/>;
  return <div className="mp-page ri-inbox ri-queue">
    <PaperTop title="提交与批阅" subtitle={group(first)} back={back} right={<button type="button" className="ri-link"
      onClick={() => show(true)}><BookOpen size={13}/>原题</button>}/>
    <section className="ri-info">
      <div><time>{type(first)} · {time(first.dueAt)} 截止</time><h2>{first.title}</h2></div>
      <div><b>{totals.pending + totals.done}<small> / {data.items.length}</small></b>已交</div>
    </section>
    <div role="group" className="ri-tabs" aria-label="批阅状态">
      {kinds.map(k => <button key={k} type="button" aria-pressed={k === active}
        onClick={() => update({ kind: k, q: undefined })}>{names[k]} {totals[k]}</button>)}
    </div>
    {receipt}
    {(active !== 'pending' || !!q || totals.pending > 1) && <div className="ri-search">
      <label className="ri-find"><Search size={14}/><input type="search" aria-label="搜索学生姓名或学号" maxLength={60}
        placeholder={'搜索' + names[active] + ' ' + totals[active] + ' 人'} value={q || ''}
        onChange={e => update({ q: e.target.value || undefined })}/></label>
      {active === 'missing' && totals.missing > 0 && <button type="button" onClick={() => remind()}>全部提醒</button>}
    </div>}
    {active === 'pending' && !!rows.length && <div className="ri-queue-label">
      <span>{mixed ? '待过目' : source === 'ai' ? 'AI 初审存疑' : reviewLabel[source]}</span>
      {allowed.length > 0 && <button type="button" onClick={() => start({ items: rows,
        source: allowed[0].state === 'ai' ? 'ai' : 'objective',
        preselect: !mixed && allowed.length <= 500 ? allowed.map(r => r.recipientId) : undefined })}>
        {mixed || allowed.length !== rows.length || allowed.length > 500 ? '批量采纳' :
          source === 'ai' ? '全部采纳 AI 预评' : '全部采纳客观题初核'}</button>}
    </div>}
    {current.map(row => active === 'pending' ? <PendingCard key={row.recipientId} row={row} props={props} mixed={mixed}/> :
      <button type="button" key={row.recipientId} className="ri-row"
        aria-label={(row.submissionId ? '批阅 ' : '提醒提交 ') + row.student + ' ' + row.title}
        onClick={() => row.submissionId ? go({ ...route, recipientId: row.recipientId }) : remind(row.recipientId)}>
        <i data-tint={row.student.charCodeAt(0) % 4}>{row.student.slice(-1)}</i>
        <span>{row.student}<small>{row.number}{row.attempt > 1 && ' · 第 ' + row.attempt + ' 次'}</small></span>
        {!row.submissionId ? <em>提醒提交</em> : <>
          <small>{reviewLabel[row.state]}</small>{row.score !== null && <b>{row.score}</b>}<ChevronRight size={15}/>
        </>}
      </button>)}
    {!rows.length && <div className="edu-quiet">{q ? '没有匹配的学生' : '暂无' + names[active] + '答卷'}</div>}
    <Pager route={route} go={go} total={rows.length}/>
    <Tools props={props} rows={rows}/>
  </div>;
}

export function MobileReviewInbox(props: Props) {
  const { route, data } = props;
  const single = route.assignmentId && data.items.length &&
    data.items.every(row => row.groupId === data.items[0].groupId);
  return single ? <Queue {...props}/> : <TaskList {...props}/>;
}
