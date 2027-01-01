import { useEffect, useState } from 'react';
import { ChevronRight, ClipboardCheck, Layers, RefreshCw } from 'lucide-react';
import type { Controls, User } from './auth';
import type { components } from './generated/api';
import type { ReviewBatch, ReviewRoster } from './grade-api';
import { stamp } from './MaterialTools';
import { errorText, useAcademic, useMutation, type Navigate, type Route } from './study';
import { PAGE_SIZE, Pager, Pending, SearchField } from './StudyTools';
import { ReviewsSheet } from './ReviewsSheet';
import { reviewLabel } from './ReviewPhoto';
import { MobileReviewInbox, stage, type Selection } from './MobileReviewInbox';
import { DesktopReviewBatch, DesktopReviewInbox } from './DesktopReviewInbox';
import { PaperTop, AppearanceLink } from './MobilePaperUI';
import { useMobileViewport } from './mobile-navigation';
import './review.css';

type Props = { onPending: (count:number)=>void; setPaperRail: (active:boolean)=>void; auth: Controls; route: Route; user: User; go: Navigate; back: () => void; onAppearance: () => void };

const stages = { pending: '待过目', done: '已批改', returned: '待订正', missing: '未交' };

function Batch({ auth, selection, close, finish }: {
  auth: Controls;
  selection: Selection;
  close: () => void;
  finish: (result: ReviewBatch) => void;
}) {
  const [source, choose] = useState(selection.source);
  const mobile = useMobileViewport();
  const [selected, select] = useState(() => new Set(selection.preselect || []));
  const [page, move] = useState(0);
  const [error, report] = useState('');
  const { write, saving } = useMutation(auth);
  // Keep the exact selection snapshot until the server rechecks each revision.
  const allowed = selection.items.filter(row => row.state === source && row.submissionId && row.attempt === 1);
  const current = allowed.slice(page, page + PAGE_SIZE);
  function sourceTab(kind: Selection['source'], label: string) {
    return <button type="button" aria-pressed={kind === source} disabled={saving} onClick={() => {
      if (kind === source) return;
      choose(kind); select(new Set()); move(0); report('');
    }}>{label}</button>;
  }
  function commit() {
    const items = allowed.filter(r => selected.has(r.recipientId))
      .map(({ recipientId, submissionId, revision }) => ({ recipientId, submissionId, revision }));
    if (!items.length || items.length > 500 || !window.confirm('确认采纳所选 ' + items.length + ' 份初审结果？成绩需另行发布。')) return;
    report('');
    write<ReviewBatch>('/grades/batch', { source, items }, finish, e => report(errorText(e)));
  }
  if (!mobile) return <DesktopReviewBatch {...{selection,source,selected,allowed,saving,error,close,commit,select,sourceTab}}/>;
  const controls = <>
    <PaperTop title="批量采纳" back={close} disabled={saving}/>
    <div className="mat-tabs" role="group" aria-label="初审来源">
      {sourceTab('ai', 'AI 初审')}{sourceTab('objective', '客观题初核')}
    </div>
    <section className="mat-panel" aria-label="采纳范围">
      <strong>可采纳 {allowed.length} 份 · 已排除 {selection.items.length - allowed.length} 份</strong>
      <small>只显示当前筛选范围内的首次初审。已退回、重交、已复核及有批阅草稿的答卷均不参与。</small>
      {allowed.length ? <>
        <div className="mat-actions">
          <button className="mat-action" type="button" disabled={saving || allowed.length > 500}
            onClick={() => select(new Set(allowed.map(r => r.recipientId)))}>全选可采纳项</button>
          <button className="mat-link" type="button" disabled={saving || !selected.size}
            onClick={() => select(new Set())}>清空选择</button>
        </div>
        {allowed.length > 500 && <small>一次最多采纳 500 份，可先缩小筛选范围。</small>}
        {current.map(r => <label key={r.recipientId} className="rv-check">
          <input type="checkbox" checked={selected.has(r.recipientId)}
            disabled={saving || (selected.size >= 500 && !selected.has(r.recipientId))} onChange={e => {
              const next = new Set(selected);
              if (e.target.checked) next.add(r.recipientId); else next.delete(r.recipientId);
              select(next);
            }} />
          <span>{r.student} · {r.number}<small>{r.course} · {r.name} · {r.title}</small></span>
          <b>{r.score} / {r.total}</b>
        </label>)}
        {allowed.length > PAGE_SIZE && <div className="edu-pages">
          <button className="mat-link" disabled={saving || page === 0} onClick={() => move(page - PAGE_SIZE)}>上一页</button>
          <span>{page + 1}–{page + current.length} / {allowed.length}</span>
          <button className="mat-link" disabled={saving || page + PAGE_SIZE >= allowed.length}
            onClick={() => move(page + PAGE_SIZE)}>下一页</button>
        </div>}
      </> : <div className="edu-quiet">{source === 'ai' ? '暂无 AI 初审结果' : '暂无客观题初核结果'}</div>}
      {!!error && <p className="mat-error" role="alert">{error}</p>}
      <div className="mat-actions"><small className="mat-label">已选 {selected.size} 份</small>
        <button className="mat-action mat-primary" type="button" disabled={saving || !selected.size}
          onClick={commit}>{saving ? '正在核对…' : '确认采纳'}</button>
      </div>
    </section>
  </>;
  return <div className="mp-page ri-controls">{controls}</div>;
}

function Inbox(props: Props) {
  const { auth, route, go, back, onAppearance } = props;
  const mobile = useMobileViewport();
  const { groupId, assignmentId, kind, q, offset = 0, limit = PAGE_SIZE } = route;
  const { data: roster, reload, error } = useAcademic<ReviewRoster>(auth, '/grades/roster', { groupId, assignmentId });
  const { onPending } = props;
  // A scoped roster cannot tell the sidebar how many papers remain across all classes.
  const scoped = !!(groupId || assignmentId);
  const summary = useAcademic<components['schemas']['SummaryDto']>(auth, '/grades/summary',
    { dashboard:true }, !mobile && scoped && !!roster);
  useEffect(() => {
    if (mobile || !roster) return;
    if (!scoped) onPending(roster.items.filter(item => stage(item)==='pending').length);
    else if (summary.data) onPending(summary.data.pending);
  }, [mobile, scoped, summary.data, roster, onPending]);
  const [batch, start] = useState<Selection>();
  const [result, completed] = useState<ReviewBatch>();
  const [reminder, setReminder] = useState<'idle'|'selected'|'sending'>('idle');
  useEffect(() => {
    // A reload unmounts the reminder, including its per-recipient retry keys and receipts.
    function resume() { if (!document.hidden && !batch && reminder==='idle') reload(); }
    document.addEventListener('visibilitychange', resume);
    return () => document.removeEventListener('visibilitychange', resume);
  }, [batch, reload, reminder]);
  if (!roster) return mobile ? <div className="mp-page ri-controls">
    <PaperTop title={assignmentId ? '提交与批阅' : '作业与批阅'} back={back}/>
    <Pending error={error} reload={reload}/>
  </div> : <Pending error={error} reload={reload} />;
  // The API's groups include unrelated classes. Keep the scoped roster request and
  // allow switching via “本次全部班级”, which reloads the authorized assignment across classes.
  const assigned = !mobile && assignmentId ? new Set(roster.items.map(row => row.groupId)) : null;
  const data = assigned ? {...roster, groups:roster.groups.filter(g => assigned.has(g.id))} : roster;
  const overlay = batch && <Batch auth={auth} selection={batch} close={() => { start(undefined); reload(); }}
    finish={value => { completed(value); start(undefined); reload(); }} />;
  if (mobile && overlay) return overlay;
  const receipt = result && <section role="status" className="mat-panel">
      <div className="mat-actions"><strong className="mat-label">已确认 {result.accepted.length} 份 · 跳过 {result.skipped.length} 份</strong>
        <button type="button" className="mat-link" onClick={() => completed(undefined)}>收起</button></div>
      {result.skipped.map(({ recipientId, reason }) => {
        const row = data.items.find(r => r.recipientId === recipientId);
        return <p key={recipientId}>{row ? row.student + ' · ' + row.title : '不可访问的答卷'}　{reason}</p>;
      })}
    </section>;
  function openBatch(selection: Selection) {
    completed(undefined);
    start(selection);
    if (mobile) window.scrollTo(0, 0);
  }
  if (mobile && !route.reviewPeople) return <MobileReviewInbox {...props} data={data}
    receipt={receipt} start={openBatch} reload={reload}/>;
  const clearPeople: Route = {page:'reviews',reviewPeople:route.reviewPeople,desktopPeople:!mobile};
  const update = (patch: Partial<Route>) => go({ ...route, offset: 0, ...patch }, true);
  const matches = data.items.filter(row => (!groupId || row.groupId === groupId) &&
    (!assignmentId || row.assignmentId === assignmentId) &&
    (!route.reviewSource || route.reviewSource === row.source) && (!route.paperType || route.paperType === row.paperType) &&
    (!q || [row.title, row.student, row.number, row.course, row.name].some(s => s.toLocaleLowerCase().includes(q.toLocaleLowerCase()))));
  const filtered = matches.filter(row => !kind || stage(row) === kind);
  const people = <>
    <div className="mat-actions">
      <strong className="mat-label">{assignmentId ? data.items[0]?.title || '本次发放' : '全部答卷'}</strong>
      <button className="mat-action" type="button" aria-label="刷新批阅" onClick={reload}><RefreshCw size={16} /></button>
      <button className="mat-action" type="button" disabled={!filtered.length}
        onClick={() => openBatch({ items: filtered, source: 'ai' })}>
        <Layers size={16} />批量采纳
      </button>
    </div>
    {receipt}
    <div className="sp-tabs rv-stages" role="group" aria-label="批阅状态">
      {Object.entries(stages).map(([value, title]) =>
        <button key={value} type="button" aria-pressed={kind === value} onClick={() => update({ kind: kind === value ? undefined : value })}>
          {title}<span>{matches.filter(r => stage(r) === value).length}</span>
        </button>)}
    </div>
    <div className="edu-controls">
      <SearchField route={route} go={go} label="查找学生、学号或试卷" />
      <select aria-label="批阅班级" value={groupId || ''} onChange={e => update({ groupId: e.target.value || undefined })}>
        <option value="">{!mobile && assignmentId ? '本次全部班级' : '全部教学班'}</option>
        {groupId && !data.groups.some(g => g.id === groupId) && <option value={groupId}>原教学班</option>}
        {data.groups.map(g => <option key={g.id} value={g.id}>{g.course} · {g.name}</option>)}
      </select>
    </div>
    <div className="edu-heading">
      <small>{kind ? stages[kind as keyof typeof stages] : '全部状态'} · {filtered.length} 份</small>
      {(q || kind || assignmentId || groupId || route.reviewSource || route.paperType || offset > 0) &&
        <button type="button" onClick={() => go(clearPeople, true)}>清除筛选</button>}
    </div>
    {filtered.length > offset ? <div className="edu-list rv-rows">
      {filtered.slice(offset, offset + limit).map(row =>
        <button key={row.recipientId} type="button" aria-label={(row.submissionId ? '批阅 ' : '提醒提交 ') + row.student + ' ' + row.title}
          onClick={() => go(row.submissionId ? { ...route, recipientId: row.recipientId } :
            { page: 'messages', messageTab: 'remind', groupId: row.groupId,
              assignmentId: row.assignmentId, recipientId: row.recipientId })}>
          <div><strong>{row.student}</strong> <small>{row.number}</small>
            <p>{row.title}</p>
            <small>{row.name} · {row.submittedAt ? stamp(row.submittedAt) : stamp(row.dueAt) + ' 截止'}</small>
          </div>
          <span><b>{!row.submissionId ? '未交' : reviewLabel[row.state]}</b>
            {!row.submissionId && <small>提醒提交</small>}
            {row.score !== null && <small>{row.score} / {row.total}</small>}
            {row.attempt > 1 && <small>第 {row.attempt} 次</small>}
          </span>
          <ChevronRight size={17} />
        </button>)}
    </div> : <div className="edu-quiet"><ClipboardCheck size={24} />暂无匹配的答卷</div>}
    <Pager route={route} go={go} total={filtered.length} />
  </>;
  return mobile ? <div className="mp-page ri-controls">
    <PaperTop title="按人查看" back={back}/>{people}
    <div className="mp-tools"><AppearanceLink onAppearance={onAppearance}/></div>
  </div> : <DesktopReviewInbox {...props} {...{data,receipt,reload,overlay,people,reminder,setReminder}} start={openBatch}/>;
}

export function Reviews(props: Props) {
  const teacher = props.user.active?.role === 'teacher';
  const { recipientId } = props.route;
  useEffect(() => { window.scrollTo(0, 0); }, [recipientId]);
  return <div className="edu-body mat-body sp-body rv-body">
    {recipientId ? <ReviewsSheet key={recipientId} {...props} recipientId={recipientId} teacher={teacher} /> :
      teacher ? <Inbox {...props} /> : <div className="edu-empty">请从我的作业查看批阅与历史。</div>}
  </div>;
}
