import { useEffect, useState } from 'react';
import { ArrowLeft, Check, CircleCheck, FilePenLine, ListChecks, Send, UsersRound } from 'lucide-react';
import { RequestFailure } from './auth';
import { errorText, useAcademic, useMutation } from './study';
import { Pending } from './StudyTools';
import { groupName, stamp } from './MaterialTools';
import type { Assignment, Paper, PaperCatalog, PaperPreview } from './paper-api';
import { duration, kinds, localDeadline, points, sourceNames, tomorrow, toISO, type TeacherProps } from './teacher-paper';
import { useMobileViewport } from './mobile-navigation';
import { SeriesRC } from '../components/mobile/QuestionDiagram';
import { MobilePaperRelease } from './MobilePaperRelease';
import { PaperTop, SavedReview } from './MobilePaperUI';

export function QuestionJump({ questions }: Pick<Paper, 'questions'>) {
  if (questions.length < 4) return null;
  return <select aria-label="跳转到题目" className="tp-jump" value="" onChange={e => {
    const item = document.getElementById('tp-question-' + e.target.value);
    item?.focus({ preventScroll: true });
    item?.scrollIntoView({ block: 'start' });
  }}>
    <option value="" disabled>跳题</option>
    {questions.map((q, i) => <option key={q.id} value={q.id}>
      第 {i + 1} 题 · {kinds[q.kind]}{q.prompt && ' · ' + Array.from(q.prompt).slice(0, 18).join('')}
    </option>)}
  </select>;
}

export function Original({ paper }: { paper: Paper }) {
  return <div className="tp-questions">
    <small>{paper.count} 题 · 满分 {points(paper.questions)} 分 · {duration(paper.minutes)}
      {paper.extension && ' · 交卷后可做拓展'}</small>
    {paper.focus && <p className="tp-text">命题重点　{paper.focus}</p>}
    {paper.questions.map((q, i) => <article key={q.id} className="tp-question" id={'tp-question-' + q.id} tabIndex={-1}>
      <small>第 {i + 1} 题 · {kinds[q.kind]} · {q.points} 分</small>
      <strong className="tp-text">{q.prompt}</strong>
      {q.diagram==='rc' && <SeriesRC/>}
      {q.options.map((o, j) => <p key={j} className="tp-text">{String.fromCharCode(65 + j)}. {o}</p>)}
      {q.parts.map((part, j) => <p key={j} className="tp-text">（{j + 1}）{part}</p>)}
      <div className="tp-answer">
        <p className="tp-text"><b>标准答案</b>　{q.answer}</p>
        {q.chapter && <p className="tp-text"><b>章节</b>　{q.chapter}</p>}
        {q.knowledge && <p className="tp-text"><b>知识点</b>　{q.knowledge}</p>}
        {q.rubric && <p className="tp-text"><b>评分标准</b>　{q.rubric}</p>}
        {paper.extension && q.extension && <p className="tp-text"><b>选做拓展</b>　{q.extension}</p>}
      </div>
    </article>)}
  </div>;
}

export function TargetList({ targets, total }: Pick<PaperPreview, 'targets' | 'total'>) {
  return <section className="mat-panel">
    <strong>共 {targets.length} 个班 · {total} 名学生</strong>
    {targets.map(t => <div className="tp-target" key={t.groupId}>
      <span>{t.course} · {t.name} · {t.count} 人</span>
      <small>{stamp(t.dueAt)} 截止</small>
    </div>)}
    <small>截止时间为北京时间。跨班学生按班分别作答，总人数只计一次。</small>
  </section>;
}

type Props = TeacherProps & { paper: Paper; edit: () => void; initialChoosing?: boolean };

type Dates = Record<string, string>;

function Release({ auth, user, paper, go, back, route, catalog, selected, change, cancel, reload, onAppearance }: Props & {
  catalog: PaperCatalog; cancel: () => void; reload: () => void;
  selected?: Dates; change: (next: Dates) => void;
}) {
  const mobile = useMobileViewport();
  const groups = catalog.groups.filter(g => g.canPublish);
  const initial = groups.find(g => g.id === route.groupId);
  const defaultDate = paper.defaultDueAt ? localDeadline(paper.defaultDueAt) : tomorrow(catalog.serverTime);
  const dates = selected ?? (initial && !(mobile && initial.count === 0) ? { [initial.id]: defaultDate } : {});
  const unavailable = Object.keys(dates).filter(id => !groups.some(g => g.id === id && (!mobile || g.count !== 0)));
  const [preview, verify] = useState<PaperPreview>();
  const [receipt, finish] = useState<Assignment>();
  const [error, report] = useState('');
  const [uncertain, flag] = useState(false);
  const { write, saving } = useMutation(auth);
  const count = Object.keys(dates).length;
  const all = count === groups.length;
  useEffect(() => { if (!mobile || receipt) window.scrollTo(0, 0); }, [preview, receipt, mobile]);
  const payload = () => ({
    versionId: paper.versionId,
    targets: Object.entries(dates).map(([groupId, date]) => ({ groupId, dueAt: toISO(date) })),
  });
  const reset = () => { verify(undefined); report(''); };
  const publish = () => {
    if (!preview) return;
    write<Assignment>('/papers/publish', { ...payload(), token: preview.token }, finish, failed);
  };
  if (mobile) return <MobilePaperRelease
    {...{auth,user,paper,go,back,route,groups,initial,defaultDate,dates,unavailable,cancel,preview,receipt,
      saving,uncertain,error,reset,publish,onAppearance}}
    input={payload()} serverTime={catalog.serverTime} refresh={() => { change(dates); reload(); }}
    update={next => { change(next); report(''); }} confirm={checked => { verify(checked); report(''); }} />;
  if (receipt) return <>
    <section className="edu-hero" role="status">
      <small><CircleCheck size={18} /> 已发放 · 第 {receipt.revision} 版</small>
      <strong>{receipt.title}</strong>
      <span>{stamp(receipt.createdAt)} 发放</span>
    </section>
    <TargetList {...receipt} />
    <button type="button" className="primary" onClick={() =>
      go({ page: 'issued', assignmentId: receipt.assignmentId }, true)}>查看发放详情</button>
    <button type="button" className="mat-link" onClick={back}><ArrowLeft size={17} />返回来源</button>
  </>;
  function failed(reason: unknown) {
    // When the server might have committed, keep the exact request and key.
    // Editing the batch is safe only after a definitive refusal.
    if (preview && (!(reason instanceof RequestFailure) || (reason.status || 0) >= 500)) {
      flag(true);
      report('暂未收到发放回执。请重试本次发放，系统会核对原回执。');
      return;
    }
    verify(undefined);
    flag(false);
    report('待核对 · ' + errorText(reason));
    window.scrollTo(0, 0);
  }
  return <>
    <div className="mat-actions">
      <strong className="mat-label">{preview ? '确认发放范围' : '选择接收班级'}</strong>
      <button type="button" className="mat-link" disabled={saving || uncertain} onClick={preview ? reset : cancel}>
        <ArrowLeft size={16} />{preview ? '修改班级与时间' : '返回审阅'}</button>
    </div>
    <section className="edu-hero">
      <small>练习 · {sourceNames[paper.source]} · 第 {paper.revision} 版</small>
      <strong>{paper.title}</strong>
      <span>{paper.count} 题 · {duration(paper.minutes)} · {paper.extension ? '含选做拓展' : '无拓展'}</span>
    </section>
    {error && <div role="alert" className="ls-warning">{error}</div>}
    {preview ? <>
      <TargetList {...preview} />
      <small>请核对班级、人数和截止时间。这一版只能发放一次，原资料的共享范围保持不变。</small>
      <button type="button" className="primary" disabled={saving} onClick={publish}>
        <Send size={18} />{uncertain ? '重试本次发放' : '确认发放'}</button>
    </> : <>
      {route.groupId && !initial && <p role="alert" className="mat-error">原班级已不可发放，请重新核对目标班级。</p>}
      <form onSubmit={e => {
        e.preventDefault();
        if (!count || unavailable.length) return;
        const input = payload();
        if (input.targets.some(t => !t.dueAt || Date.parse(t.dueAt) <= Date.parse(catalog.serverTime))) {
          return report('请为每个班设置有效的未来截止时间。');
        }
        report('');
        write<PaperPreview>('/papers/preview', input, verify, failed);
      }}>
        <fieldset disabled={saving} className="mat-panel">
          <div className="mat-actions">
            <strong className="mat-label">已选 {count - unavailable.length} / {groups.length} 班</strong>
            <button type="button" className="mat-link" onClick={() => { change(dates); reload(); }}>重新读取班级</button>
            {!!groups.length && groups.length <= 50 && !unavailable.length && <button type="button" className="mat-action" onClick={() => {
              change(all ? {} : Object.fromEntries(groups.map(g => [g.id, dates[g.id] ?? defaultDate])));
              report('');
            }}>{all ? '取消全选' : '全选'}</button>}
          </div>
          {!!unavailable.length && <div role="alert" className="mat-error">
            已选的 {unavailable.length} 个班无法继续接收，请移除后重新预检。
            <button type="button" className="mat-link" onClick={() => {
              change(Object.fromEntries(Object.entries(dates).filter(([id]) => !unavailable.includes(id))));
              report('');
            }}>移除失效班级</button>
          </div>}
          <small>{groups.length ? '按班设置截止时间（北京时间），一次最多选择 50 个班。' : '当前没有可发放的班级。'}</small>
          {groups.map(g => <div key={g.id} className="tp-target">
            <label className="ia-check">
              <input type="checkbox" aria-label={'选择 ' + g.name} checked={g.id in dates}
                disabled={!(g.id in dates) && count >= 50} onChange={e => {
                  const next = { ...dates };
                  if (e.target.checked) next[g.id] = defaultDate;
                  else delete next[g.id];
                  change(next); report('');
                }} />{groupName(g)}
            </label>
            {g.id in dates && <label className="mat-field">截止时间
              <input type="datetime-local" required aria-label={'截止时间 ' + g.name} value={dates[g.id]}
                onChange={e => { change({ ...dates, [g.id]: e.target.value }); report(''); }} />
            </label>}
          </div>)}
        </fieldset>
        <button type="submit" className="primary" disabled={saving || !count || !!unavailable.length}>
          <ListChecks size={18} />整批预检</button>
      </form>
    </>}
  </>;
}

function SelectGroups(props: Props & { cancel: () => void; selected?: Dates; change: (next: Dates) => void }) {
  const mobile = useMobileViewport();
  const result = useAcademic<PaperCatalog>(props.auth, '/papers/catalog', {});
  if (!result.data && mobile) return <div className="mp-page">
    <PaperTop title="选择发放班级" back={props.cancel} />
    <Pending {...result} />
  </div>;
  if (!result.data) return <Pending {...result} />;
  return <Release {...props} catalog={result.data} reload={result.reload} />;
}

export function PaperReview(props: Props) {
  const { paper, edit, go, back } = props;
  const mobile = useMobileViewport();
  const [choosing, select] = useState(!!props.initialChoosing && !paper.assignmentId);
  // Keep dates across review and roster refresh, including revoked groups
  // until the teacher explicitly acknowledges their removal.
  const [selected, change] = useState<Dates>();
  useEffect(() => { window.scrollTo(0, 0); }, [choosing]);
  if (choosing) return <SelectGroups {...props} selected={selected} change={change} cancel={() => {
    if (!mobile) change(undefined);
    select(false);
  }} />;
  if (mobile) return <SavedReview {...props} choose={() => select(true)} />;
  return <>
    <header className="edu-hero">
      <small>整卷审阅 · {sourceNames[paper.source]} · 第 {paper.revision} 版</small>
      <strong>{paper.title}</strong>
      <span>{paper.assignmentId ? '已发放，编辑后将另存新版本' : '已保存至题库，尚未发放'}</span>
    </header>
    <section className="mat-panel"><Original paper={paper} /></section>
    <div className="mat-actions tp-footer">
      <button type="button" className="mat-link" onClick={back}><ArrowLeft size={16} />返回来源</button>
      <QuestionJump questions={paper.questions} />
      {!paper.assignmentId && props.route.agentTab==='draft' && <button type="button" className="mat-action"
        onClick={() => go({page:'agent',agentTab:'approval',groupId:props.route.groupId,
          agentVersion:paper.versionId,agentTargets:props.route.agentTargets},true)}>用小铃预览发放</button>}
      <button type="button" className="mat-action" onClick={edit}><FilePenLine size={17} />编辑试卷</button>
      {paper.assignmentId ? <button type="button" className="mat-action mat-primary"
        onClick={() => go({ page: 'issued', assignmentId: paper.assignmentId! })}><Check size={17} />查看发放详情</button> :
        <button type="button" className="mat-action mat-primary" onClick={() => select(true)}>
          <UsersRound size={17} />选择班级</button>}
    </div>
  </>;
}
