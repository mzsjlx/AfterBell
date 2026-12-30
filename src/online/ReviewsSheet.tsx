import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock3, History, RefreshCw, Save } from 'lucide-react';
import { RequestFailure, type Controls } from './auth';
import type { ReviewDetail, ReviewMark, ReviewQuestion, ReviewRecord } from './grade-api';
import { stamp } from './MaterialTools';
import { type Navigate, type Route, errorText, useAcademic, useMutation } from './study';
import { Pending } from './StudyTools';
import { kinds, tomorrow, toISO } from './teacher-paper';

import { ReviewAnswer as Answer, ReviewRecordView as Record, reviewLabel } from './ReviewPhoto';
import { useMobileViewport } from './mobile-navigation';
import { MobileReviewScript } from './MobileReviewScript';
import { MobileFeedback } from './MobileFeedback';
import { PaperTop } from './MobilePaperUI';

type Action = 'precheck' | 'draft' | 'confirmed' | 'published' | 'corrected' | 'returned';
const actionLabel: Record<Action, string> = {
  precheck: '客观题初核', draft: '保存批阅草稿', confirmed: '确认评分',
  published: '发布成绩', corrected: '确认更正', returned: '确认退回',
};

type Props = { go: Navigate; auth: Controls; recipientId: string; teacher: boolean; route: Route; back: () => void; onAppearance?: () => void };
function toMarks(questions: ReviewQuestion[], record?: ReviewRecord): ReviewMark[] {
  return questions.map(q => record?.marks.find(m => m.questionId === q.id) ||
    { questionId: q.id, points: null, comment: '' });
}

function validMark(points: number | null, maximum: number) {
  return points === null || (Number.isFinite(points) && points >= 0 && points <= maximum && +points.toFixed(2) === points);
}

function Sheet({ route, back, onAppearance, data, auth, go, teacher, recipientId, reload, update }: Props & {
  data: ReviewDetail; reload: () => void; update: (next: ReviewDetail) => void;
}) {
  const mobile = useMobileViewport();
  const { questions, attempts, row } = data;
  const [attemptIdx, setAttempt] = useState(attempts.length - 1);
  const [index, jump] = useState(0);
  const [dirty, touch] = useState(false);
  const [mode, change] = useState<'normal' | 'correct' | 'return' | 'extend'>('normal');
  const [reason, explain] = useState('');
  const [until, setUntil] = useState(() => tomorrow(data.serverTime));
  const [error, report] = useState('');
  const [invalidMark, pointToMark] = useState<{index:number}>();
  const [blocked, setBlocked] = useState(false);
  const [stale, setStale] = useState(false);
  const latest = attempts.at(-1)!;
  const current = latest.history.at(-1);
  const deadline = current?.returnUntil;
  const [expired, setExpired] = useState(() => !!deadline && Date.parse(deadline) <= Date.parse(data.serverTime));
  useEffect(() => {
    if (!deadline || expired) return;
    const remaining = Date.parse(deadline) - Date.parse(data.serverTime);
    const start = performance.now();
    let timer: number;
    function check() {
      const left = remaining - (performance.now() - start);
      if (left <= 0) setExpired(true);
      else timer = window.setTimeout(check, Math.min(left, 2_000_000_000));
    }
    timer = window.setTimeout(check, Math.min(remaining, 2_000_000_000));
    return () => window.clearTimeout(timer);
  }, [deadline, expired, data.serverTime]);
  const [marks, setMarks] = useState(() => toMarks(questions, current));
  const [feedback, setFeedback] = useState(current?.feedback || '');
  const [reveal, setReveal] = useState(!!current?.revealAnswers);
  const { saving, write } = useMutation(auth);
  const attempt = attempts[attemptIdx];
  const previous = attempts[attemptIdx - 1];
  const previousReturn = previous?.history.find(r => r.state === 'returned');
  const history = attempt.history;
  const record = history.at(-1);
  const originalReturn = history.find(r => r.state === 'returned');
  const q = questions[index];
  const label = '第 ' + (index + 1) + ' 题';
  const mark = marks[index];
  const canReview = teacher && attempt === latest;
  const pending = canReview && ['none', 'objective', 'ai', 'draft'].includes(row.state);
  const released = canReview && ['published', 'corrected'].includes(row.state);
  const editable = pending || (released && mode === 'correct');
  const canPublish = canReview && row.state === 'confirmed';
  const canExtend = canReview && row.state === 'returned' && expired;
  const extending = canExtend && mode === 'extend';
  const canCheck = pending && row.state === 'none' && latest.attempt === 1 &&
    questions.every(question => question.kind !== 'text') && latest.answers.every(d => !d.fileIds.length);
  const total = marks.reduce((sum, m) => sum + Math.round((m.points || 0) * 100), 0) / 100;
  const leave = saving ? '请求正在提交，离开前请等待结果。确认离开？' :
    dirty ? '本页批阅尚未保存，确认放弃并离开？' : undefined;
  useEffect(() => {
    if (!leave) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [leave]);

  // A background tab must check the current assignment and revision without
  // silently replacing an unsaved grade or exposing a revoked student's work.
  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      if (saving || document.hidden || blocked) return;
      try {
        const now = await auth.academic<ReviewDetail>('/grades/detail', { recipientId }, controller.signal);
        if (controller.signal.aborted) return;
        if (now.row.submissionId === row.submissionId && now.row.revision === row.revision &&
            now.row.state === row.state && now.attempts.at(-1)?.history.at(-1)?.returnUntil === deadline) return;
        if (dirty) { setStale(true); report('这份答卷或批阅已有更新，请保留本页评语再重新读取。'); }
        else update(now);
      } catch (failure) {
        if (!controller.signal.aborted && failure instanceof RequestFailure &&
          [403, 404].includes(failure.status || 0)) setBlocked(true);
      }
    }
    document.addEventListener('visibilitychange', check);
    return () => { controller.abort(); document.removeEventListener('visibilitychange', check); };
  }, [auth, saving, blocked, row, recipientId, dirty, update, deadline]);

  function edit(patch: Partial<ReviewMark>) {
    if (invalidMark && !stale) { pointToMark(undefined); report(''); }
    setMarks(items => items.map((item, i) => i === index ? { ...item, ...patch } : item));
    touch(true);
  }
  function reset() {
    if (dirty && !window.confirm('放弃本页变更并重新读取批阅？')) return;
    reload();
  }
  function fail(message: string, at?: number) {
    report(message);
    if (at !== undefined) {
      jump(at);
      if (mobile) pointToMark({index:at});
    }
  }
  function save(action: Action) {
    if (saving || !canReview || stale) return;
    const precheck = action === 'precheck';
    const returning = action === 'returned';
    const label = extending ? '确认延期' : actionLabel[action];
    const publishing = action === 'published';
    const correcting = action === 'corrected';
    const complete = correcting || action === 'confirmed';
    const returnUntil = returning ? toISO(until) : undefined;
    if (returning && (!returnUntil || Date.parse(returnUntil) <= Date.parse(data.serverTime) ||
        (extending && deadline && Date.parse(returnUntil) <= Date.parse(deadline))))
      return fail('请设置有效的订正截止时间。');
    if ((returning || correcting) && !reason.trim())
      return fail(extending ? '请填写延期原因。' : returning ? '请填写退回原因。' : '请填写更正原因。');
    if (!publishing && !precheck && !extending) {
      const invalid = marks.findIndex((m, i) => !validMark(m.points, questions[i].points));
      if (invalid !== -1) return fail('第 ' + (invalid + 1) + ' 题得分须在 0 至 ' +
        questions[invalid].points + ' 之间，最多两位小数。', invalid);
      const missing = marks.findIndex(m => m.points === null);
      if (complete && missing !== -1) return fail('请填写第 ' + (missing + 1) + ' 题得分。', missing);
    }
    const summary = returning ? '，订正截止 ' + stamp(returnUntil!) :
      publishing || complete ? '，' + total + ' / ' + row.total + ' 分' +
        (publishing || correcting ? reveal ? '，开放标准答案' : '，不开放标准答案' : '') : '';
    if (action !== 'draft' && !window.confirm(row.student + '（' + row.number + '） · ' + row.title + ' · ' +
        label + summary + '？')) return;
    const base = { recipientId, submissionId: latest.submissionId, revision: row.revision };
    const body = precheck ? base : extending ? { ...base, state: action, reason: reason.trim(), returnUntil } :
      { ...base, state: action, revealAnswers: (publishing || correcting) && reveal,
      ...(!publishing && { marks, feedback, reason: returning || correcting ? reason.trim() : '', returnUntil }) };
    report('');
    write<ReviewDetail>(precheck ? '/grades/precheck' : '/grades/review', body, next => {
      auth.notify(label + '成功');
      update(next);
    }, failure => {
      const code = failure instanceof RequestFailure ? failure.status : undefined;
      if (code === 403 || code === 404) { setBlocked(true); return; }
      if (code === 409) setStale(true);
      report(errorText(failure));
    });
  }
  if (blocked) return <>{mobile && <PaperTop title="答卷" back={back}/>}
    <div className="edu-empty" role="alert">这份答卷已不可访问，请返回名单重新核对。</div></>;
  if (mobile && !teacher) return <MobileFeedback {...{data, auth, go, back, onAppearance, reload, attemptIdx, setAttempt,
    index, jump, expired}} fromReceipt={route.fromReceipt} openMistakes={route.openMistakes}/>;

  const editor = <>
    {editable && <fieldset className="rv-edit" disabled={saving || stale}>
        <div className="mat-actions">
          <label className="mat-field rv-point">得分 / {q.points}
            <input aria-label={label + '得分'} type="number" min="0" max={q.points} step="0.01" value={mark.points ?? ''}
              aria-invalid={!validMark(mark.points, q.points)} onChange={e => edit({ points: e.target.value ? +e.target.value : null })} />
          </label>
          <button type="button" className="mat-action" aria-pressed={mark.points === q.points}
            onClick={() => edit({ points: q.points })}>全对</button>
          <button type="button" className="mat-action" aria-pressed={mark.points === 0}
            onClick={() => edit({ points: 0 })}>零分</button>
        </div>
        <label className="mat-field">本题评语
          <textarea aria-label={label + '评语'} rows={2} maxLength={1000} value={mark.comment}
            onChange={e => edit({ comment: e.target.value })} />
        </label>
      </fieldset>}
  </>;
  const notice = <>
    {record?.state === 'returned' && <div className="rv-note">
        <strong>退回原因</strong><p className="mat-text">{originalReturn?.reason}</p>
        {record !== originalReturn && <><strong>延期原因</strong><p className="mat-text">{record.reason}</p></>}
        {record.returnUntil && <small>{attempt === latest && expired ? '订正已截止' : '订正截止'}　{stamp(record.returnUntil)}（北京时间）</small>}
      </div>}
  </>;
  const assistant = <>
    {(teacher || (['published','corrected'].includes(row.state) && record?.score!=null && record.score<row.total)) &&
      <button type="button" className="sp-button" disabled={saving || dirty || attemptIdx!==attempts.length-1}
        onClick={()=>go({page:'agent',kind:teacher?'review':'explain',groupId:row.groupId,recipientId})}>
        {teacher?'小铃批改建议':'小铃讲解错题'}</button>}
  </>;
  const historyPanel = <>
    {history.length > (editable ? 0 : 1) && <details key={attempt.submissionId} className="mat-section">
      <summary><History size={16} />历次批阅 · {label}</summary>
      {history.slice(0, editable ? history.length : -1).reverse().map(r =>
        <Record key={r.revision} value={r} questionId={q.id} returnLabel={r === originalReturn ? '退回原因' : '延期原因'} />)}
    </details>}
  </>;
  function beginExtension() {
    if (!dirty && deadline && Date.parse(deadline) > Date.parse(data.serverTime)) setUntil(tomorrow(deadline));
    change('extend');
  }
  const decision = <>
    {extending && <section className="mat-panel">
      <label className="mat-field">延期原因
        <textarea maxLength={500} rows={2} value={reason} disabled={saving || stale}
          onChange={e => { explain(e.target.value); touch(true); }} />
      </label>
      <label className="mat-field">新订正截止时间（北京时间）
        <input type="datetime-local" aria-label="新订正截止时间" value={until} disabled={saving || stale}
          onChange={e => { setUntil(e.target.value); touch(true); }} />
      </label>
    </section>}
    {editable && <section className="mat-panel">
      <div className="sp-row"><strong>整卷评分</strong><strong>{total} / {row.total}</strong></div>
      <label className="mat-field">总评
        <textarea rows={3} maxLength={2000} aria-label="总评" value={feedback} disabled={saving || stale}
          onChange={e => { setFeedback(e.target.value); touch(true); }} />
      </label>
      {mode !== 'normal' && <label className="mat-field">{mode === 'return' ? '退回原因' : '更正原因'}
        <textarea aria-label={mode === 'return' ? '退回原因' : '更正原因'} maxLength={500} rows={2} value={reason}
          disabled={saving || stale} onChange={e => { explain(e.target.value); touch(true); }} />
      </label>}
      {mode === 'return' && <label className="mat-field">订正截止时间（北京时间）
        <input type="datetime-local" aria-label="订正截止时间" value={until} disabled={saving || stale}
          onChange={e => { setUntil(e.target.value); touch(true); }} />
      </label>}
    </section>}
    {(canPublish || (released && mode === 'correct')) && <label className="rv-check mat-panel">
      <input type="checkbox" checked={reveal} disabled={saving || stale || !!current?.revealAnswers}
        onChange={e => { setReveal(e.target.checked); touch(true); }} />向学生开放标准答案
    </label>}
    {!mobile && error && <section role="alert" className="mat-panel"><p className="mat-error">{error}</p>
      {stale && <button type="button" className="mat-action" onClick={reset}>重新读取批阅</button>}
    </section>}
    {!stale && (pending || canPublish || released || canExtend) && <fieldset className="mat-actions rv-actions" disabled={saving}>
      {canExtend && !extending && <button type="button" className="mat-action" onClick={beginExtension}>延长订正时间</button>}
      {extending && <>
        <button type="button" className="mat-action" onClick={reset}>取消延期</button>
        <button type="button" className="mat-action mat-primary" onClick={() => save('returned')}>确认延期</button>
      </>}
      {pending && mode === 'normal' && <>
        {canCheck && !dirty && <button type="button" className="mat-action" onClick={() => save('precheck')}>客观题初核</button>}
        <button type="button" className="mat-action" onClick={() => save('draft')}><Save size={16} />保存批阅草稿</button>
        <button type="button" className="mat-action" onClick={() => change('return')}>退回订正</button>
        <button type="button" className="mat-action mat-primary" onClick={() => save('confirmed')}>确认评分</button>
      </>}
      {mode === 'return' && <>
        {!mobile && <button type="button" className="mat-action" onClick={() => change('normal')}>取消退回</button>}
        <button type="button" className="mat-action mat-primary" onClick={() => save('returned')}>确认退回</button>
      </>}
      {canPublish && <button type="button" className="mat-action mat-primary" onClick={() => save('published')}>发布成绩</button>}
      {released && mode !== 'correct' && <button type="button" className="mat-action" onClick={() => change('correct')}>更正成绩</button>}
      {released && mode === 'correct' && <>
        <button type="button" className="mat-action" onClick={reset}>取消更正</button>
        <button type="button" className="mat-action mat-primary" onClick={() => save('corrected')}>确认更正</button>
      </>}
    </fieldset>}
  </>;

  if (mobile) return <MobileReviewScript {...{data, auth, back, onAppearance, leave, index, jump, attemptIdx, setAttempt,
    marks, total, edit, feedback, editable, pending, saving, stale, error, reset, editor, mode, notice, decision,
    canExtend, canPublish, released, invalidMark, beginExtension}}
    beginCorrection={() => change('correct')}
    comment={value => { setFeedback(value); touch(true); }}
    confirm={() => save('confirmed')} startReturn={() => change('return')} cancelReturn={() => change('normal')}
    tools={<>
      <div className="sp-row"><strong>{row.course} · {row.name}</strong>{(editable || record?.score != null) && <small>{editable ? total : record?.score} / {row.total} 分</small>}</div>
      {editable && <small>已评 {marks.filter(m => m.points !== null).length} / {questions.length} 题</small>}
      {pending && mode === 'normal' && <>
        {canCheck && !dirty && <button type="button" className="mp-aux" disabled={saving || stale} onClick={() => save('precheck')}>客观题初核</button>}
        <button type="button" className="mp-primary" disabled={saving || stale} onClick={() => save('draft')}><Save size={16}/>保存批阅草稿</button>
      </>}
      {assistant}
      <button type="button" className="mp-aux" disabled={saving} onClick={reset}><RefreshCw size={15}/>重新读取</button>
    </>}
    history={<>
      {!editable && record && <Record value={record} questionId={q.id}/>}
      {historyPanel}
    </>}/>;

  return <div className="sp-stack" data-paper-leave={leave}>
    <header className="sp-card sp-header">
      <small>{row.course} · {row.name} · {row.title}</small>
      <div className="sp-row">
        <strong>{teacher ? row.student + ' · ' + row.number : '我的答卷'}</strong>
        <button type="button" className="sp-button" disabled={saving} onClick={reset}>
          <RefreshCw size={15} />重新读取</button>
      </div>
      <span>{record ? reviewLabel[record.state] : teacher ? '待过目' : '等待批阅'}
        {record?.score != null && ' · ' + record.score + ' / ' + row.total + ' 分'}</span>
    </header>
    {assistant}
    <div className="sp-tools" role="group" aria-label="交卷记录">
      {attempts.map((item, i) => <button type="button" className="sp-button" key={item.submissionId}
        disabled={saving} aria-pressed={i === attemptIdx} onClick={() => setAttempt(i)}>
        第 {item.attempt} 次答卷
      </button>)}
    </div>
    <section className="mat-panel">
      <div className="sp-row">
        <small className="mat-label"><Clock3 size={15} />{attempt.late ? '补交' : '提交'}于 {stamp(attempt.submittedAt)}</small>
        {editable && <b>已评 {marks.filter(m => m.points !== null).length} / {questions.length} 题</b>}
      </div>
      {notice}
    <div className="sp-map">{questions.map((question, i) => {
        const value = editable ? marks[i] : record?.marks.find(m => m.questionId === question.id);
        return <button type="button" key={question.id} data-done={value?.points != null}
          aria-label={'第 ' + (i + 1) + ' 题'} aria-current={i === index ? 'step' : undefined}
          onClick={() => jump(i)}>{i + 1}</button>;
      })}</div>
    </section>
    <section className="mat-panel" key={attempt.submissionId + '/' + q.id}>
      <div className="sp-row"><strong>{label} · {kinds[q.kind]}</strong><small>{q.points} 分</small></div>
      {q.knowledge && <small>知识点　{q.knowledge}</small>}
      <p className="mat-text">{q.prompt}</p>
      {!!q.options.length && <div className="rv-options">{q.options.map((v, i) =>
        <p key={i}>{String.fromCharCode(65 + i)}. {v}</p>)}</div>}
      <b>{teacher ? '学生作答' : '我的作答'}</b>
      <Answer {...{ auth, recipientId, attempt }} question={q} />
      {q.answer && <div className="rv-note">
        <p className="sp-text"><b>标准答案</b>　{q.answer}</p>
        {teacher && q.rubric && <p className="sp-text"><b>评分标准</b>　{q.rubric}</p>}
      </div>}
      {previous && <details className="rv-compare">
        <summary><History size={17} />对照上次作答</summary>
        <Answer {...{ auth, recipientId }} attempt={previous} question={q} />
        {previousReturn && <p className="sp-text">退回原因　{previousReturn.reason}</p>}
        {previous.history.at(-1) && <Record value={previous.history.at(-1)!} questionId={q.id} />}
      </details>}
      {editor}
    {!editable && record && <Record value={record} questionId={q.id} />}
      {questions.length > 1 && <div className="sp-row">
        <button type="button" className="sp-button" disabled={!index} onClick={() => jump(index - 1)}>
          <ChevronLeft size={16} />上一题</button>
        <button type="button" className="sp-button" disabled={index === questions.length - 1} onClick={() => jump(index + 1)}>
          下一题<ChevronRight size={16} /></button>
      </div>}
    </section>
    {historyPanel}
    {decision}

  </div>;
}

function Loaded({ value, reload, ...props }: Props & { value: ReviewDetail; reload: () => void }) {
  const [data, update] = useState(value);
  const mobile = useMobileViewport();
  if (!data.attempts.length || !data.questions.length) return <>
    {mobile && <PaperTop title="答卷" back={props.back}/>}<div className="edu-quiet">暂无已提交的答卷</div></>;
  return <Sheet key={[data.row.submissionId, data.row.revision, data.row.state, data.attempts.at(-1)?.history.at(-1)?.returnUntil].join('/')}
    {...props} {...{ data, update, reload }} />;
}

export function ReviewsSheet(props: Props) {
  const mobile = useMobileViewport();
  const result = useAcademic<ReviewDetail>(props.auth, '/grades/detail', { recipientId: props.recipientId });
  return result.data ? <Loaded {...props} value={result.data} reload={result.reload} /> : <>
    {mobile && <PaperTop title="答卷" back={props.back}/>}<Pending {...result} /></>;
}
