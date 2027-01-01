import { lazy, useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { BookOpen, ChevronDown, ChevronRight, Download, ListFilter, Printer, RefreshCw, Send } from 'lucide-react';
import type { Controls, User } from './auth';
import type { GradePreference } from './grade-api';
import { errorText, useAcademic, useMutation, type Navigate, type Route } from './study';
import { PAGE_SIZE, Pager, Pending, SearchField } from './StudyTools';
import { recordStates, type LedgerDto } from './ledger-api';
import { displayScore, downloadLedger, groupOf, names, parts, ruleName, states, weightLine } from './ledger-utils';
import { Detail, Rules, Topics } from './LedgerDetail';
import { useMobileViewport } from './mobile-navigation';
import { MobileLearning } from './MobileLearning';
import './ledger.css';
import { MobileTeacherGrades, type Handset } from './MobileTeacherGrades';
import { PaperTop } from './MobilePaperUI';

const DesktopLearning=lazy(()=>import('./DesktopLearning').then(m=>({default:m.DesktopLearning})));
const DesktopGradebook=lazy(()=>import('./DesktopGradebook').then(m=>({default:m.DesktopGradebook})));
const DesktopGradeDetail=lazy(()=>import('./DesktopGradeDetail').then(m=>({default:m.DesktopGradeDetail})));

type Props = { user: User; auth: Controls; route: Route; go: Navigate; back: () => void; onAppearance: () => void };

function PreferenceForm({ auth, teacher, pref, reload }: {
  auth: Controls; teacher: boolean; pref: GradePreference; reload: () => void;
}) {
  const [minutes, setMinutes] = useState(String(pref.studyMinutes));
  const [assist, setAssist] = useState(pref.assist);
  const [error, setError] = useState('');
  const { write, saving } = useMutation(auth);
  const dirty = teacher ? assist !== pref.assist : minutes !== String(pref.studyMinutes);
  return <form className="lg-pref" data-paper-leave={dirty ? '偏好尚未保存，确定离开？' : undefined}
    onSubmit={event => {
      event.preventDefault();
      setError('');
      write('/grades/preference', { revision: pref.revision, studyMinutes: Number(minutes), assist },
        () => { auth.notify('偏好已保存'); reload(); }, e => setError(errorText(e)));
    }}>
    {teacher ? <>
      <label className="ia-check"><input type="checkbox" checked={assist} disabled={saving}
        onChange={event => setAssist(event.target.checked)} />允许助教提供初审建议</label>
      <small>只保存偏好，成绩仍由教师复核与发布。</small>
    </> : <label className="mat-field">每日自习时长（分钟）
      <input aria-label="每日自习时长" value={minutes} required type="number" inputMode="numeric" min={0} max={600}
        disabled={saving} onChange={event => setMinutes(event.target.value)} /></label>}
    {error && <p className="mat-error" role="alert">{error}</p>}
    <button type="submit" className="mat-action" disabled={!dirty || saving}>保存偏好</button>
  </form>;
}

function Preferences({ auth, teacher, expanded }: { auth: Controls; teacher: boolean; expanded?:boolean }) {
  const prefs = useAcademic<GradePreference>(auth, '/grades/preferences', {});
  return <details open={expanded} className="mat-section lg-fold">
    <summary>{teacher ? '助教偏好' : '自习目标'}<ChevronDown size={16} /></summary>
    {prefs.data ? <PreferenceForm auth={auth} pref={prefs.data} teacher={teacher} reload={prefs.reload} /> : <Pending {...prefs} />}
  </details>;
}

// Print the authorized export response, never the visible page or hidden student details.
function PrintSheet({ data }: { data: LedgerDto }) {
  const group = groupOf(data);
  return createPortal(<div className="lg-print">
    <h1>成绩台账</h1>
    <p>{group?.term}　{group?.course} · {group?.name}　共 {data.rows.length} 人</p>
    <table>
      <thead><tr><th>学号</th><th>姓名</th><th>状态</th><th>规则</th>{data.bands && <><th>出勤</th><th>加分</th></>}
        {parts.map(k => <th key={k}>{names[k]}（权重）</th>)}<th>总评</th></tr></thead>
      <tbody>{data.rows.map(row => <tr key={row.memberId}>
        <td>{row.number}</td><td>{row.name}</td><td>{states[row.status]}{row.stale && ' · 来源已更新'}</td>
        <td>{ruleName(row.rule.revision)}</td>
        {data.bands && <><td>{row.meetings ? row.attended+'/'+row.meetings : '—'}</td><td>{row.bonus}</td></>}
        {parts.map(k => <td key={k}>{displayScore(row.scores[k])}（{row.rule.weights[k]}%）</td>)}
        <td>{displayScore(row.scores.total)}</td>
      </tr>)}</tbody>
    </table>
  </div>, document.body);
}

const metrics = (route:Route) => ({metrics:true,gradeOrder:route.gradeOrder??'bonus',band:route.band,classId:route.classId});

function Roster({ book, auth, go, route, reload, handset, desktop }: {
  desktop?:Props;
  handset?: Handset;
  book: LedgerDto; auth: Controls; go: Navigate; route: Route; reload: () => void;
}) {
  const { canEdit, rows, total, releasableIds, rule, token } = book;
  const { saving, write } = useMutation(auth);
  const [printing, setPrinting] = useState<LedgerDto>();
  const [error, setError] = useState('');
  const group = groupOf(book)!;
  const groupId = group.id;
  const base = { token, groupId };
  const filters = { status: route.kind, q: route.q, ...(book.bands && metrics(desktop ? {...route,gradeOrder:route.gradeOrder ?? 'number'} : route)) };
  function fail(e: unknown) { setError(errorText(e)); }

  function exportRows(format: 'csv'|'print') {
    setError('');
    write<LedgerDto>('/grades/export', { ...base, ...filters, format }, data => {
      if (data.groupId !== groupId || data.rows.length !== total) {
        setError('名单发生变化，请刷新后重新导出。');
        return;
      }
      try {
        if (format === 'csv') downloadLedger(data);
        else {
          flushSync(() => setPrinting(data));
          try { window.print(); } finally { setPrinting(undefined); }
        }
      } catch { setError('导出未完成，请检查浏览器是否支持下载或打印。'); }
    }, fail);
  }
  function release() {
    if (!window.confirm(group.course + ' · ' + group.name + '，确认发布所选范围内 ' + releasableIds.length +
      ' 人的已确认成绩？学生将看到本人的总评和分项。')) return;
    setError('');
    write('/grades/release', { ...base, memberIds: releasableIds },
      () => { auth.notify('已发布 ' + releasableIds.length + ' 人的成绩'); reload(); }, fail);
  }

  if (desktop) return <>
    <DesktopGradebook {...desktop} {...{book,group,reload,error,saving,release,exportRows}}
      preferences={<Preferences auth={auth} teacher/>}/>
    {printing && <PrintSheet data={printing}/>}
  </>;
  if (handset) return <>
    <MobileTeacherGrades {...handset} {...{book,go,route,reload,exportRows,release,error,saving}}/>
    {printing && <PrintSheet data={printing}/>}
  </>;
  return <>
    <section className="edu-hero lg-heading">
      <small>{group.term} · {group.name}</small>
      <strong>{group.course}</strong>
      <div className="lg-meta">{ruleName(rule.revision)} · {canEdit ? '可编辑' : '只读'}</div>
      <small>{weightLine(rule.weights)}</small>
      <div className="mat-actions">
        <button type="button" className="mat-action" onClick={() => go({ page: 'ledger', groupId, ledgerTab: 'rules' })}>
          <ListFilter size={17} />计分规则</button>
        <button type="button" className="mat-action"
          onClick={() => go({ page: 'ledger', groupId, ledgerTab: 'topics', ...route.q && { q: route.q }, kind: route.kind,band:route.band,classId:route.classId })}>
          <BookOpen size={17} />知识点分析</button>
      </div>
    </section>
    <div className="edu-controls">
      <SearchField route={route} go={go} label="搜索姓名或学号" />
      <select aria-label="成绩状态" value={route.kind || ''}
        onChange={event => go({ ...route, kind: event.target.value || undefined, offset: 0 }, true)}>
        <option value="">全部状态</option>
        {recordStates.map(state => <option key={state} value={state}>{states[state]}</option>)}
      </select>
    </div>
    <div className="mat-actions lg-export">
      <strong className="mat-label">{route.q || route.kind || route.band!=null || route.classId ? '匹配' : '全班'} {total} 人</strong>
      {(route.classId || route.band!=null) && <button className="mat-link" onClick={()=>go({page:'ledger',groupId},true)}>清除名单筛选</button>}
      {canEdit && <>
        <button type="button" className="mat-action" disabled={!total || saving} onClick={() => exportRows('csv')}>
          <Download size={16} />导出 CSV</button>
        <button type="button" className="mat-action" disabled={!total || saving} onClick={() => exportRows('print')}>
          <Printer size={16} />打印 PDF</button>
      </>}
    </div>
    {error && <p className="mat-error" role="alert">{error}</p>}
    {rows.length ? <section className="edu-list lg-roster">
      <div className="lg-row lg-labels"><span>学生</span><span>状态</span>
        {parts.map(part => <span className="lg-cell" key={part}>{names[part]}</span>)}
        <span>总评</span></div>
      {rows.map(row => <button type="button" className="lg-row" aria-label={'查看成绩 ' + row.number}
        onClick={() => go({ page: 'ledger', groupId, memberId: row.memberId })} key={row.memberId}>
        <span><b>{row.name}</b><small>{row.number}</small></span>
        <span>{states[row.status]}{row.stale && <small className="lg-accent">来源已更新</small>}</span>
        {parts.map(k => <span className="lg-cell" key={k}>{displayScore(row.scores[k])}</span>)}
        <b>{displayScore(row.scores.total)}</b><ChevronRight size={16} />
      </button>)}
    </section> : <div className="edu-quiet">暂无匹配的成绩记录</div>}
    <Pager route={route} go={go} total={total} />
    {canEdit && <div className="mat-actions lg-release">
      <small className="mat-label">{releasableIds.length} 人可发布</small>
      <button type="button" className="mat-action mat-primary" disabled={!releasableIds.length || saving}
        onClick={release}><Send size={16} />发布已确认成绩</button>
    </div>}
    {printing && <PrintSheet data={printing} />}
  </>;
}

function MissedQuestion({ item, open }: {
  item: LedgerDto['problems'][number]; open: (memberId: string) => void;
}) {
  const [limit, setLimit] = useState(12);
  return <details className="lg-fold">
    <summary>{item.title}<small>{item.errors} / {item.count} 次失分</small><ChevronDown size={16} /></summary>
    <p>{item.prompt}</p>
    <small>待跟进 · {item.students.length} 人</small>
    {item.students.slice(0, limit).map(student =>
      <button type="button" key={student.memberId} className="edu-wide" onClick={() => open(student.memberId)}
        aria-label={'跟进学生 ' + student.number}>
        {student.name}<span>{student.number}</span><ChevronRight size={16} />
      </button>)}
    {item.students.length > limit && <button type="button" className="mat-link"
      onClick={() => setLimit(n => n + 12)}>查看更多学生</button>}
  </details>;
}

export function Ledger(props: Props & {desktop:boolean}) {
  const {auth,user,route,go,back,onAppearance}=props;
  const viewportMobile=useMobileViewport();
  // Never unmount a dirty editor just because the window crossed a breakpoint.
  const layout=useRef({desktop:props.desktop,mobile:viewportMobile,route});
  if (layout.current.route!==route || !document.querySelector('.lg-body [data-paper-leave]'))
    layout.current={desktop:props.desktop,mobile:viewportMobile,route};
  const {desktop,mobile}=layout.current;
  const teacher = user.active?.role === 'teacher';
  const { groupId, memberId, ledgerTab, kind, q, offset = 0, limit = PAGE_SIZE } = route;
  const home = !ledgerTab && !memberId;
  // The shared topic drilldown has no paging controls. Keep its request stable across breakpoints.
  const topicReport = ledgerTab==='topics' && !memberId;
  const hasMetrics = teacher && ledgerTab!=='rules' && (desktop || (!memberId &&
    ((mobile && home) || route.band!=null || route.gradeOrder || route.classId)));
  const desktopFilters=memberId ? {memberId,metrics:true} : {
    q,status:kind,offset,limit:route.limit ?? 6,
    ...(hasMetrics && metrics({...route,gradeOrder:route.gradeOrder ?? 'number'})),
    ...(ledgerTab==='questions' && {questions:true})
  };
  const result = useAcademic<LedgerDto>(auth, '/grades/ledger', {
    groupId, ...((mobile || desktop) && !teacher && { learning:true }),
    ...(teacher && (topicReport ? {q,status:kind,...metrics(route)} :
      desktop ? desktopFilters : {memberId,q,status:kind,offset,limit,...(hasMetrics && metrics(route))})),
  });
  const { data: book, reload } = result;
  const group = book && groupOf(book);
  const mine = book?.rows.find(row => row.memberId === (teacher ? memberId : user.active?.memberId));
  useEffect(() => { window.scrollTo(0, 0); }, [groupId, ledgerTab, memberId, offset, kind, q]);
  const reset = () => go({ page: 'ledger' }, true);
  if (mobile && !teacher) return <div className="edu-body mat-body lg-body">
    <MobileLearning {...{auth,route,go,back,onAppearance,book,mine,reload}} error={result.error}
      preferences={<Preferences auth={auth} teacher={false} />} />
  </div>;
  const refresh = ()=>{
    if (document.querySelector('.lg-body [data-paper-leave]') && !window.confirm('刷新后会放弃未保存的输入，确认继续？')) return;
    reload();
  };
  if (desktop && !teacher) return <DesktopLearning {...props} {...{book,mine,reload}} error={result.error}
    preferences={<Preferences auth={auth} teacher={false}/>}/>;
  if (desktop && (ledgerTab!=='topics' || memberId)) {
    if (!book || !group || (memberId && !mine)) return <div className="edu-body lg-body">
      <button type="button" className="mat-link" aria-label="返回" onClick={back}>返回台账</button>
      {!book ? <Pending {...result}/> : <div className="edu-quiet">{group?'未找到该学生':'暂无班课成绩'}</div>}
      {groupId && (result.error || book) && <button className="mat-link" onClick={reset}>重新选择班级</button>}
    </div>;
    if (memberId || ledgerTab==='rules') return <DesktopGradeDetail key={memberId ?? group.id} {...props}
      {...{book,group,row:mine}} reload={refresh} commit={reload} preferences={<Preferences auth={auth} teacher expanded/>}/>;
    return <Roster desktop={props} {...{book,auth,go,route}} reload={refresh}/>;
  }
  if (mobile && home && book && group) return <div className="edu-body mat-body lg-body">
    <Roster {...{book,auth,go,route}} reload={refresh}
      handset={{back,onAppearance,preferences:<Preferences auth={auth} teacher/>}}/>
  </div>;
  const content = <>
    {!book ? <>
      <Pending {...result} />
      {result.error && groupId && <button className="mat-link" onClick={reset}>重新选择班级</button>}
    </> : <>
      <div className="edu-controls mat-group">
        {home ? <select value={book.groupId ?? ''} aria-label="成绩班级" disabled={!book.groups.length}
          onChange={event => go({ page: 'ledger', groupId: event.target.value }, true)}>
          {!book.groups.length && <option value="">暂无可查看的班级</option>}
          {book.groups.map(g => <option key={g.id} value={g.id}>{g.course} · {g.name} · {g.term}</option>)}
        </select> : <strong className="lg-trail">{group?.course} · {group?.name} · {group?.term}</strong>}
        <button className="mat-action" type="button" aria-label="刷新成绩" onClick={refresh}><RefreshCw size={17} /></button>
      </div>
      {!group ? <div className="edu-quiet">暂无班课成绩</div> :
        teacher && ledgerTab === 'rules' ? <Rules {...{ auth, book, reload }} /> :
        ledgerTab === 'topics' ? <>
          <Topics topics={book.topics} filtered={!!(kind || q || route.band!=null || route.classId)} />
          {!!book.chapters.length && <Topics chapter topics={book.chapters} filtered={!!(kind || q || route.band!=null || route.classId)} />}
          {teacher && <section className="mat-panel">
            <div className="lg-line"><strong>高频失分题</strong><small>按失分次数取前 10 题</small></div>
            {!book.problems.length && <small>暂无失分记录</small>}
            {book.problems.map(item => <MissedQuestion key={item.key} item={item}
              open={student => go({page:'ledger',groupId:group.id,memberId:student})} />)}
          </section>}
        </> :
        teacher && !memberId ? <Roster {...{ book, auth, go, route, reload }} /> :
        mine && (teacher || mine.status === 'published' || mine.status === 'corrected')
          ? <Detail {...{ auth, book, teacher, reload }} row={mine} /> :
          <div className="edu-quiet">{teacher ? '未找到该学生' : '本班暂未发布你的成绩'}</div>}
      {!home && <button type="button" className="mat-link" onClick={back}>返回台账</button>}
    </>}
    {home && <Preferences {...{ auth, teacher }} />}
  </>;
  const title = home?'班级平时分':ledgerTab==='rules'?'计分规则':ledgerTab==='topics'?'知识点分析':'成绩管理';
  // Preserve the editor and its unsaved values across a viewport change.
  return <div className={'edu-body mat-body lg-body'+(viewportMobile?' mp-page tg-record':'')}>
    {viewportMobile && <PaperTop title={title} back={back}/>}
    {content}
  </div>;
}
