import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Bell, BookOpen, ChevronRight, ClipboardList, FilePenLine, FolderOpen, Library, Plus, RefreshCw, Search,
} from 'lucide-react';
import type { Assignment, PaperCatalog, PaperRecipient } from './paper-api';
import { errorText, useAcademic, useMutation, type Route } from './study';
import { PAGE_SIZE, Pager, Pending, SearchField } from './StudyTools';
import { groupName, stamp } from './MaterialTools';
import { PaperComposer } from './PaperComposer';
import { TargetList } from './PaperReview';
import { DesktopPaperPreview } from './DesktopPaperPreview';
import { IssuedOriginal, PaperTop } from './MobilePaperUI';
import { useMobileViewport } from './mobile-navigation';
import { duration, sourceNames, typeSuffix, tomorrow, toISO, type TeacherProps } from './teacher-paper';
import './teacher-paper.css';
import './desktop-paper-release.css';

// Recheck authorized class lists and student names when a background tab resumes.
function usePaperRead<T>(auth: TeacherProps['auth'], command: string, body: object) {
  const result = useAcademic<T>(auth, '/papers/' + command, body);
  const { reload } = result;
  useEffect(() => {
    const resume = () => { if (!document.hidden) reload(); };
    document.addEventListener('visibilitychange', resume);
    return () => document.removeEventListener('visibilitychange', resume);
  }, [reload]);
  return result;
}

function Catalog({ route, auth, go }: TeacherProps) {
  const { groupId, lessonId, q, kind, offset = 0, paperTab } = route;
  const result = usePaperRead<PaperCatalog>(auth, 'catalog', { groupId, lessonId });
  const { data, reload } = result;
  const bank = paperTab === 'bank';
  const from = (values: Partial<Route>) => go({ ...route, offset: 0, ...values }, true);
  const group = data?.groups.find(g => g.id === groupId);
  const rows = (bank ? data?.papers : data?.assignments)?.filter(row =>
    (!kind || row.source === kind) && (!q || row.title.toLocaleLowerCase().includes(q.toLocaleLowerCase())) &&
    (!lessonId || !('lessonId' in row) || row.lessonId === lessonId)) || [];
  return <>
    <div className="mat-actions">
      <strong className="mat-label">{lessonId ? '本节练习' : bank ? '我的题库' : group ? groupName(group) : '我的练习'}</strong>
      <button type="button" className="mat-action" aria-label="刷新试卷" onClick={reload}><RefreshCw size={16} /></button>
      <button type="button" className="mat-action mat-primary" onClick={() => go({ page: 'compose', groupId, lessonId })}>
        <Plus size={17} />{lessonId ? '生成课后巩固' : '新建练习'}</button>
    </div>
    <div className="mat-tabs">
      <button type="button" aria-pressed={!bank} onClick={() => from({ paperTab: 'issued' })}>已发作业</button>
      <button type="button" aria-pressed={bank} onClick={() => from({ paperTab: 'bank' })}>题库</button>
    </div>
    <div className="edu-controls">
      <SearchField route={route} go={go} label="搜索试卷" />
      <select value={kind || ''} aria-label="筛选来源" onChange={e => from({ kind: e.target.value || undefined })}>
        <option value="">全部来源</option>
        {Object.entries(sourceNames).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select>
      {!bank && !lessonId && <select aria-label="筛选教学班" value={groupId || ''}
        onChange={e => from({ groupId: e.target.value || undefined })}>
        <option value="">全部教学班</option>
        {groupId && !group && <option value={groupId}>当前教学班</option>}
        {data?.groups.map(g => <option key={g.id} value={g.id}>{groupName(g)}</option>)}
      </select>}
    </div>
    {bank && <small>题库显示{lessonId ? '本节课' : '本人'}保存的最新版本。发放后修改题库，学生仍使用发放时的原卷。</small>}
    {!data ? <Pending {...result} /> : !rows.length ? <div className="edu-quiet">
      <FolderOpen size={25} />{kind || q ? '没有匹配的试卷' : bank ? '题库暂无试卷' : '暂无已发作业'}
    </div> : <>
      <div className="edu-list tp-rows">{rows.slice(offset, offset + PAGE_SIZE).map(row => 'paperId' in row ?
        <button type="button" key={row.paperId} aria-label={'打开试卷 ' + row.title}
          onClick={() => go({ page: 'compose', paperId: row.paperId, groupId })}>
          <FilePenLine size={20} /><div><small>{sourceNames[row.source]}{typeSuffix(row.paperType)} · 第 {row.revision} 版 · {row.assignmentId ? '已发' : '未发'}</small>
            <strong>{row.title}</strong><small>{row.count} 题 · {duration(row.minutes)} · {stamp(row.createdAt)} 保存</small></div>
          <ChevronRight size={17} /></button> :
        <button type="button" key={row.assignmentId} aria-label={'查看发放 ' + row.title}
          onClick={() => go({ page: 'issued', assignmentId: row.assignmentId, groupId })}>
          <ClipboardList size={20} /><div><small>{sourceNames[row.source]}{typeSuffix(row.paperType)} · 第 {row.revision} 版 · {stamp(row.createdAt)} 发放</small>
            <strong>{row.title}</strong>
            <small>{row.targets.map(t => t.name).join('、')} · 已交 {row.submitted} / {row.total} 人</small></div>
          <ChevronRight size={17} /></button>)}</div>
      <Pager route={route} go={go} total={rows.length} />
    </>}
    <button type="button" className="edu-wide" onClick={() => go({
      page: 'materials', library: groupId ? 'course' : 'personal', groupId, lessonId: groupId ? lessonId : undefined,
    })}><Library size={19} />{groupId ? '从本班资料出题' : '从我的资料出题'}<span /><ChevronRight size={17} /></button>
    <button type="button" className="edu-wide" onClick={() => go(lessonId ?
      { page: 'lesson', lessonId, lessonTool: 'recap' } : { page: 'history', groupId })}>
      <BookOpen size={19} />{lessonId ? '查看课堂复盘' : '从课堂复盘出题'}<span /><ChevronRight size={17} /></button>
  </>;
}

function Recipient({ person, now, disabled, decide }: {
  person: PaperRecipient; now: string; disabled: boolean; decide: (approve: boolean, date: string) => void;
}) {
  const [date, setDate] = useState(() => tomorrow(now));
  const { student, number, course, name, reason, submittedAt, exception, extraUntil } = person;
  const valid = Date.parse(toISO(date)) > Date.parse(now);
  const decision = { none: '', requested: '补交待审批', approved: '已批准补交', rejected: '已拒绝补交' }[exception];
  return <section className="tp-person">
    <div className="ia-heading"><strong>{student}</strong><span>{person.returned ? person.expired ? '订正已截止' : '待订正' : submittedAt ? '已交' : person.expired ? '已超时' : '未交'}</span></div>
    <small>{number} · {course} · {name}</small>
    {submittedAt && <small>{stamp(submittedAt)} 提交</small>}
    {person.returned && person.correctionUntil && <small>订正截止　{stamp(person.correctionUntil)}</small>}
    {decision && <p>{decision}{extraUntil && ' · 截至 ' + stamp(extraUntil)}</p>}
    {reason && <p className="tp-text">申请原因　{reason}</p>}
    {exception === 'requested' && !submittedAt && <fieldset disabled={disabled} className="mat-actions">
      <label className="mat-field">补交截止时间（北京时间）
        <input type="datetime-local" required aria-label={'补交截止时间 ' + student} value={date} aria-invalid={!valid}
          onChange={e => setDate(e.target.value)} />
        {!valid && <small className="mat-error">请设置晚于当前时间的截止时间。</small>}
      </label>
      <button type="button" className="mat-action" aria-label={'拒绝补交 ' + student}
        onClick={() => decide(false, date)}>拒绝</button>
      <button type="button" className="mat-action mat-primary" disabled={!valid} aria-label={'批准补交 ' + student}
        onClick={() => decide(true, date)}>批准补交</button>
    </fieldset>}
  </section>;
}

function AssignmentDetail({ route, auth, go, back, onAppearance }: TeacherProps) {
  const mobile = useMobileViewport();
  const result = usePaperRead<Assignment>(auth, 'assignment', { assignmentId: route.assignmentId });
  const { data, reload } = result;
  const { write, saving } = useMutation(auth);
  const [filter, setFilter] = useState('');
  const [selected, setGroup] = useState(route.groupId || '');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(24);
  const [error, setError] = useState('');
  const [original, showOriginal] = useState(false);
  const detailOffset = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (data && !original && detailOffset.current !== null) {
      window.scrollTo(0, detailOffset.current);
      detailOffset.current = null;
    }
  }, [mobile, data, original]);
  const top = <PaperTop title="发放详情" back={back} disabled={auth.busy}/>;
  if (!data) return mobile ? <div className="mp-page mp-detail">{top}<Pending {...result}/></div> :
    <Pending {...result} />;
  const { paper, targets, recipients } = data;
  const groupId = targets.some(t => t.groupId === selected) ? selected : '';
  const rows = recipients.filter(p => (!groupId || p.groupId === groupId) &&
    (p.student + ' ' + p.number).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) &&
    (!filter || (filter === 'pending' ? p.exception === 'requested' :
      filter === 'sent' ? p.status !== 'open' : filter === 'returned' ? p.returned : p.status === 'open' && !p.returned)));
  const pending = recipients.filter(p => p.exception === 'requested').length;
  function decide(person: PaperRecipient, approve: boolean, date: string) {
    const extraUntil = approve ? toISO(date) : undefined;
    const action = extraUntil ? '批准补交至 ' + stamp(extraUntil) + '（北京时间）' : '拒绝补交';
    if (!window.confirm(person.student + '（' + person.number + '） · ' + person.course + ' · ' + person.name + ' · ' + action + '？')) return;
    setError('');
    write('/papers/decide', { recipientId: person.recipientId, approve, extraUntil }, () => {
      auth.notify('已处理补交申请'); reload();
    }, reason => {
      setError(errorText(reason)); reload();
    });
  }
  const detail = <>
    <header className="edu-hero"><small>{sourceNames[paper.source]}{typeSuffix(paper.paperType)} · 第 {paper.revision} 版 · {stamp(data.createdAt)} 发放</small>
      <strong>{paper.title}</strong><span>已交 {data.submitted} / {data.total} 人 · {pending} 份补交申请待处理</span>
      {recipients.length > data.total && <small>按班统计　已交 {recipients.filter(p => p.status !== 'open').length} / {recipients.length} 份</small>}
    </header>
    <button type="button" className="edu-wide" onClick={() => go({
      page: 'reviews', assignmentId: data.assignmentId, groupId: groupId || undefined,
    })}><FilePenLine size={19} />查看批阅<span /><ChevronRight size={17} /></button>
    <TargetList targets={targets} total={data.total} />
    <button type="button" className="edu-wide" onClick={() => {
      detailOffset.current = window.scrollY;
      showOriginal(true);
    }}><BookOpen size={19}/>查看已发原题<span/><ChevronRight size={17}/></button>
    <section className="mat-panel">
      <div className="mat-actions"><strong className="mat-label">接收名单 · {rows.length} 条</strong>
        <button type="button" className="mat-action" disabled={saving} onClick={() => go({
          page: 'messages', messageTab: 'remind', groupId: groupId || undefined, assignmentId: route.assignmentId,
        })}><Bell size={16} />提醒未交</button>
        <button type="button" className="mat-action" onClick={reload} disabled={saving}><RefreshCw size={16} />刷新名单</button></div>
      <div className="edu-controls">
        <label className="edu-search"><Search size={16} /><input aria-label="搜索接收人" type="search" value={search}
          onChange={e => { setSearch(e.target.value); setLimit(24); }} placeholder="姓名或学号" /></label>
        {targets.length > 1 && <select aria-label="接收班级" value={groupId} onChange={e => { setGroup(e.target.value); setLimit(24); }}>
          <option value="">全部班级</option>
          {targets.map(t => <option key={t.groupId} value={t.groupId}>{t.course} · {t.name}</option>)}
        </select>}
        <select aria-label="提交状态" value={filter} onChange={e => { setFilter(e.target.value); setLimit(24); }}>
          <option value="">全部状态</option><option value="pending">补交待审批</option>
          <option value="sent">已交</option><option value="returned">待订正</option><option value="open">未交</option>
        </select>
      </div>
      {error && <p role="alert" className="mat-error">{error}</p>}
      {!rows.length && <p>没有匹配的学生</p>}
      {rows.slice(0, limit).map(p => <Recipient key={p.recipientId} person={p} now={data.serverTime} disabled={saving}
        decide={(approve, date) => decide(p, approve, date)} />)}
      {limit < rows.length && <button type="button" className="mat-action" onClick={() => setLimit(limit + 24)}>显示更多</button>}
    </section>
  </>;
  if (!mobile) return <>
    {original && <DesktopPaperPreview paper={paper} original onAppearance={onAppearance} backLabel="返回发放详情"
      back={() => showOriginal(false)}>
      <button type="button" className="pcrl-action" onClick={() => go({
        page: 'compose', paperId: paper.paperId, groupId: groupId || undefined,
      })}>打开题库最新版</button>
    </DesktopPaperPreview>}
    <div className="pcrl-issued" hidden={original}>{detail}</div>
  </>;
  // Preserve recipient filters, pagination and any unsubmitted extra-time edits.
  return <>
    {original && <IssuedOriginal data={data} groupId={groupId || undefined}
      back={() => showOriginal(false)} go={go} onAppearance={onAppearance}/>}
    <div className="mp-page mp-detail" style={original ? { display: 'none' } : undefined}>
      {!original && top}
      <div className="edu-body mat-body">{detail}</div>
    </div>
  </>;
}

export function TeacherPapers(props: TeacherProps) {
  const { page } = props.route;
  const mobile = useMobileViewport();
  return <div className={'edu-body mat-body tp-body' + (mobile ? '' : ' pc-papers')}>
    {page === 'issued' ? <AssignmentDetail {...props} /> :
      page === 'compose' ? <PaperComposer {...props} /> :
      mobile ? <Catalog {...props}/> : <div className="pcrl-catalog"><Catalog {...props}/></div>}
  </div>;
}
