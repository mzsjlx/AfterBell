import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Ellipsis, History, MessageSquareText, PencilLine, X } from 'lucide-react';
import { SeriesRC } from '../components/mobile/QuestionDiagram';
import type { Controls } from './auth';
import type { ReviewAttempt, ReviewDetail, ReviewMark, ReviewQuestion, ReviewRecord } from './grade-api';
import { AppearanceLink, PaperSheet, PaperTop } from './MobilePaperUI';
import { ReviewAnswer, ReviewRecordView, reviewLabel } from './ReviewPhoto';
import { kinds, localDeadline } from './teacher-paper';
import './mobile-review-script.css';

type Props = {
  data: ReviewDetail; auth: Controls; back: () => void; onAppearance?: () => void; leave?: string;
  index: number; jump: (index: number) => void; attemptIdx: number; setAttempt: (index: number) => void;
  marks: ReviewMark[]; total: number; edit: (patch: Partial<ReviewMark>) => void;
  feedback: string; comment: (value: string) => void; editable: boolean; pending: boolean;
  saving: boolean; stale: boolean; error: string; reset: () => void;
  editor: ReactNode; tools: ReactNode; history: ReactNode; decision: ReactNode; notice: ReactNode;
  confirm: () => void; startReturn: () => void; cancelReturn: () => void;
  canExtend: boolean; canPublish: boolean; released: boolean;
  invalidMark?: {index:number}; beginExtension: () => void; beginCorrection: () => void;
  mode: 'normal'|'return'|'correct'|'extend';
};

function result(question: ReviewQuestion, mark?: ReviewMark) {
  if (question.kind === 'text' || mark?.points == null) return 'null';
  return mark.points === question.points ? 'true' : mark.points === 0 ? 'false' : 'null';
}

function Submission({ question, attempt, previous, auth, recipientId }: {
  question: ReviewQuestion; attempt: ReviewAttempt; previous?: ReviewAttempt; auth: Controls; recipientId: string;
}) {
  const answers = attempt.answers.filter(a => a.questionId === question.id && !a.extension);
  const selected = answers[0]?.body;
  const before = previous?.history.find(r => r.state === 'returned');
  return <>
    <h3>{question.prompt}</h3>
    {question.diagram === 'rc' && <SeriesRC/>}
    {!!question.options.length && <ol>{question.options.map((option, i) => {
      const right = option === question.answer;
      const chosen = option === selected;
      return <li key={i} data-answer={right ? 'right' : chosen ? 'wrong' : undefined}>
        <i>{String.fromCharCode(65 + i)}</i>{option}{(chosen || right) && <small>{chosen ? '作答' : '正确'}</small>}
      </li>;
    })}</ol>}
    <div className="tg-written">
      {(!selected || !question.options.includes(selected) || answers.some(a => a.fileIds.length) || !!question.parts.length) &&
        <section><b>学生作答</b><ReviewAnswer {...{auth, recipientId, question, attempt}}/></section>}
      {(question.answer || question.rubric || question.knowledge) && <section>
        {question.answer && <p><b>标准答案</b>　{question.answer}</p>}
        {question.rubric && <p><b>评分标准</b>　{question.rubric}</p>}
        {question.knowledge && <p><b>知识点</b>　{question.knowledge}</p>}
      </section>}
    </div>
    {previous && <details className="rv-compare">
      <summary><History size={17}/>对照上次作答</summary>
      <ReviewAnswer {...{auth, recipientId, question}} attempt={previous}/>
      {before && <p className="sp-text">退回原因　{before.reason}</p>}
      {previous.history.at(-1) && <ReviewRecordView value={previous.history.at(-1)!} questionId={question.id}/>}
    </details>}
  </>;
}

function reviewNote(record?: ReviewRecord) {
  return record?.feedback || record?.marks.find(m => m.comment)?.comment;
}

// Same question strip, continuous reading area and scoring rail as TeacherClassGradesAndRecaps.
// The live grade is the sum of individual marks, so +/- always targets the active question.
export function MobileReviewScript(props: Props) {
  const { data: { row, questions, attempts }, auth, back, index, jump, attemptIdx, setAttempt,
    editable, pending, marks, total, feedback, mode, saving, stale, error } = props;
  const [panel, open] = useState<'tools'|'mark'|'decision'>();
  const body = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const attempt = attempts[attemptIdx];
  const record = attempt.history.at(-1);
  const note = reviewNote(record);
  const score = editable ? total : record?.score;
  const q = questions[index];
  const label = '第 ' + (index + 1) + ' 题';
  const active = marks[index].points ?? 0;
  const disabled = saving || stale;
  const markAt = (i:number) => editable ? marks[i] : record?.marks.find(m => m.questionId === questions[i].id);
  const title = props.canExtend ? '延长订正时间' : mode === 'return' ? '退回订正' :
    props.released ? '更正成绩' : '发布成绩';
  const decision = props.canPublish || props.released || props.canExtend;
  function select(i: number) {
    jump(i);
    const area = body.current!;
    const target = area.querySelectorAll('article')[i];
    if (target) area.scrollTop += target.getBoundingClientRect().top - area.getBoundingClientRect().top;
  }
  function scroll() {
    const area = body.current!;
    if (panel || area.scrollHeight <= area.clientHeight) return;
    const top = area.getBoundingClientRect().top;
    const articles = area.querySelectorAll('article');
    let focus = 0;
    if (area.scrollTop + area.clientHeight >= area.scrollHeight - 2) focus = articles.length - 1;
    else while (focus + 1 < articles.length && articles[focus+1].getBoundingClientRect().top <= top + 42) focus++;
    if (index !== focus) jump(focus);
  }
  useLayoutEffect(() => {
    const strip = track.current!;
    const current = strip.querySelector('button[aria-current]')!;
    const bounds = current.getBoundingClientRect();
    const edge = strip.getBoundingClientRect();
    if (bounds.left < edge.left + 4 || bounds.right > edge.right - 4)
      strip.scrollLeft += bounds.left - edge.left - edge.width / 2;
  }, [index]);
  useLayoutEffect(() => {
    if (props.invalidMark) {
      select(props.invalidMark.index);
      open('mark');
    }
  }, [props.invalidMark]);
  function dismiss() {
    if (panel === 'decision' && mode === 'return') props.cancelReturn();
    open(undefined);
  }
  function adjust(delta: number) {
    props.edit({points: Math.min(q.points, Math.max(0, +(active + delta).toFixed(2)))});
  }
  const alert = error && <div role="alert" className="tg-error">{error}
    {stale && <button type="button" onClick={props.reset}>重新读取批阅</button>}</div>;
  return <div className="mp-page tg-paper" data-paper-leave={props.leave}>
    <PaperTop title={row.student+' · 答卷'} subtitle={row.number} back={back}
      right={<button type="button" className="mp-balance" aria-label="批阅选项" onClick={() => open('tools')}><Ellipsis size={20}/></button>}/>
    <div className="tg-index" ref={track}>
      <span>题号</span>{questions.map((item,i) => <button type="button" key={item.id}
        aria-label={'第 '+(i+1)+' 题'} aria-current={i === index ? 'step' : undefined}
        data-result={result(item, markAt(i))} onClick={() => select(i)}>{i+1}</button>)}
    </div>
    <div className="tg-reading" ref={body} onScroll={scroll}>
      <section className="tg-script-heading">
        <div><span>{pending ? '待过目' : record ? reviewLabel[record.state] : '待过目'}
          {attempts.length > 1 && ' · 第 '+attempt.attempt+' 次答卷'}</span>
          <h2>{row.title}</h2><time>{localDeadline(attempt.submittedAt).replace('T',' ')} {attempt.late ? '补交' : '提交'}</time>
        </div>
        {score != null && <strong>{score}<small>分</small></strong>}
        {note && <p><MessageSquareText size={16}/>{note}</p>}
      </section>
      {props.notice}
      <div className="tg-questions" key={attempt.submissionId}>
        {questions.map((item,i) => {
          const mark = markAt(i);
          const state = result(item,mark);
          return <article key={item.id}>
            <header><b>{String(i+1).padStart(2,'0')}</b>{item.kind==='choice' ? '选择题' : kinds[item.kind]}
              <span data-result={state}>{state==='true' ? <><Check size={14}/>正确</> :
                state==='false' ? <><X size={14}/>有误</> : mark?.points == null ? '待评分' : item.kind==='text' ? '主观题' : '部分得分'}</span>
            </header>
            <Submission question={item} {...{attempt,auth}} previous={attempts[attemptIdx-1]} recipientId={row.recipientId}/>
            {mark?.comment && <p className="tg-mark-note">本题评语　{mark.comment}</p>}
            {editable ? <button type="button" className="tg-edit" aria-label={'编辑第 '+(i+1)+' 题评分'}
              onClick={() => { jump(i); open('mark'); }}><PencilLine size={16}/>本题得分　{mark?.points ?? '待评'} / {item.points}</button> :
              <p className="tg-mark-note">本题得分　{mark?.points ?? '待评'} / {item.points}</p>}
          </article>;
        })}
      </div>
    </div>
    <footer className="tg-checkbar">
      {!panel && alert}
      {editable && <div>
        <div className="tg-stepper">
          <button type="button" aria-label={label+'减一分'} disabled={disabled || active<=0} onClick={() => adjust(-1)}>−</button>
          <button type="button" aria-label={'总分 '+total+' 分，编辑'+label+'得分'} onClick={() => open('mark')}>{total}</button>
          <button type="button" aria-label={label+'加一分'} disabled={disabled || active>=q.points} onClick={() => adjust(1)}>+</button>
        </div>
        <textarea rows={1} aria-label="总评" placeholder="评语或订正说明（选填）" maxLength={2000}
          value={feedback} onChange={event => props.comment(event.target.value)} disabled={disabled}/>
      </div>}
      {pending ? <div>
        <button type="button" disabled={disabled} onClick={() => { props.startReturn(); open('decision'); }}>退回订正</button>
        <button type="button" disabled={disabled} className="tg-primary" aria-label="确认评分" onClick={props.confirm}>
          <Check size={16}/>确认批阅 · {total} 分</button>
      </div> : <div>
        <button type="button" onClick={() => open('tools')}>批阅记录</button>
        {attemptIdx !== attempts.length-1 ?
          <button type="button" className="tg-primary" onClick={() => {setAttempt(attempts.length-1);jump(0);body.current!.scrollTop=0;}}>最新答卷</button> :
          decision ?
          <button type="button" className="tg-primary" disabled={disabled} onClick={() => {
            if (props.released && mode !== 'correct') { props.beginCorrection(); return; }
            if (props.canExtend && mode !== 'extend') props.beginExtension();
            open('decision');
          }}>
            {record?.state==='confirmed' ? '发布成绩' : props.canExtend ? '延长订正时间' : mode==='correct' ? '确认更正' : '更正成绩'}</button> :
          <span>{record?.state==='returned' ? '等待学生重新提交' : '只读答卷'}</span>}
      </div>}
    </footer>
    {panel && <PaperSheet title={panel==='tools' ? '批阅选项' : panel==='mark' ? label+'评分' : title}
      kind="tg-panel" dismiss={dismiss} disabled={saving}>
      {panel==='mark' && <>
        {props.editor}
        <div className="tg-navigate">
          <button type="button" disabled={!index} onClick={() => select(index-1)}>上一题</button>
          <button type="button" className="mp-primary" onClick={dismiss}>完成</button>
          <button type="button" disabled={index===questions.length-1} onClick={() => select(index+1)}>下一题</button>
        </div>
      </>}
      {panel==='tools' && <>
        <div className="mp-tools" role="group" aria-label="交卷记录">
          {attempts.map((item,i) => <button className="mp-aux" type="button" key={item.submissionId} disabled={saving}
            aria-pressed={i===attemptIdx} onClick={() => {setAttempt(i);jump(0);body.current!.scrollTop=0;dismiss();}}>
            第 {item.attempt} 次答卷</button>)}
        </div>
        {props.tools}
        {props.history}
        <AppearanceLink onAppearance={props.onAppearance}/>
      </>}
      {panel==='decision' && props.decision}
      {alert}
    </PaperSheet>}
  </div>;
}
