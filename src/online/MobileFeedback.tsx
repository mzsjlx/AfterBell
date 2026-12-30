import { useLayoutEffect, useRef, useState } from 'react';
import { Check, Clock3, Grid2X2, History, NotebookPen, PencilLine, RefreshCw, Timer } from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import { SoftBackIcon } from '../components/mobile/MuseIcons';
import { SeriesRC } from '../components/mobile/QuestionDiagram';
import type { Controls } from './auth';
import type { ReviewAttempt, ReviewDetail, ReviewQuestion, ReviewRecord } from './grade-api';
import { stamp } from './MaterialTools';
import { AppearanceLink, PaperSheet, PaperTop } from './MobilePaperUI';
import { ReviewAnswer, ReviewRecordView } from './ReviewPhoto';
import type { Navigate } from './study';
import { localDeadline, paperTypes } from './teacher-paper';
import './mobile-student-tasks.css';
import './mobile-solve.css';
import './mobile-feedback.css';

type Props = {
  data: ReviewDetail; auth: Controls; go: Navigate; back: () => void;
  onAppearance?: () => void; reload: () => void; fromReceipt?: boolean; openMistakes?: boolean;
  attemptIdx: number; setAttempt: (i: number) => void; index: number; jump: (i: number) => void; expired: boolean;
};
const sources = { lesson: '课后巩固', materials: '资料练习', manual: '手动命题' };
const kinds = { choice: '选择题', blank: '填空题', text: '简答题' };
const labels = { yes: '回答正确', no: '回答有误', partial: '部分得分', short: '主观题', filled: '已作答', empty: '未作答' };
const date = (value: string) => localDeadline(value).replace('T', ' ');
const published = (record?: ReviewRecord) => record?.state === 'published' || record?.state === 'corrected';

// Use the actual marks on this submission. Never infer or expose a withheld key from another attempt.
function resultFor(q: ReviewQuestion, attempt: ReviewAttempt) {
  const record = attempt.history.at(-1);
  const points = record?.marks.find(mark => mark.questionId === q.id)?.points;
  if (published(record) && points != null) {
    if (q.kind === 'text') return 'short';
    return points === q.points ? 'yes' : points === 0 ? 'no' : 'partial';
  }
  const answers = attempt.answers.filter(answer => answer.questionId === q.id && !answer.extension);
  const filled = (part: number) => answers.some(a => a.part === part && (a.body.trim() || a.fileIds.length));
  return (q.parts.length ? q.parts.every((_, i) => filled(i + 1)) : filled(0)) ? 'filled' : 'empty';
}

function FeedbackCover({ data: { row, questions }, score }: { data: ReviewDetail; score?: number | null }) {
  return <section className="mt-cover fb-cover" data-graded={score != null} data-wide={String(score).length > 3}>
    <div>
      {score != null && <em><b>{score}</b>分</em>}
      <small>{[row.source && sources[row.source], paperTypes[row.paperType ?? 'homework'], questions.length + ' 题']
        .filter(Boolean).join('　·　')}</small>
      <strong>{row.title}</strong>
      <span>{row.course}</span>
    </div>
    <div>
      <span><Clock3 size={15}/>{date(row.dueAt)} 截止</span>
      {row.minutes != null && <span><Timer size={15}/>{row.minutes ? '限时 ' + row.minutes + ' 分钟' : '不限时'}</span>}
    </div>
  </section>;
}

function ReturnNote({ attempt, expired }: { attempt: ReviewAttempt; expired: boolean }) {
  const record = attempt.history.at(-1)!;
  const original = attempt.history.find(r => r.state === 'returned');
  return <section className="fb-letter">
    <h3><PencilLine size={17}/>已退回</h3>
    <p>退回原因　{original?.reason}</p>
    {record !== original && <p>延期原因　{record.reason}</p>}
    {record.feedback && <p>{record.feedback}</p>}
    {record.returnUntil && <small>{expired ? '订正已截止' : '订正截止'}　{date(record.returnUntil)}（北京时间）</small>}
  </section>;
}

function ChoiceOptions({ question, value, standard }: {
  question: ReviewQuestion; value: string; standard?: string;
}) {
  return <div className="sl-options">
    {question.options.map((option, i) => {
      const selected = value === option;
      const correct = !!standard && standard === option;
      return <button key={i} type="button" disabled aria-pressed={selected}
        data-mark={correct ? 'yes' : selected && standard ? 'no' : undefined}>
        <i>{String.fromCharCode(65 + i)}</i><span>{option}</span>
        {selected ? <em>你的选择</em> : correct && <em>正确</em>}
      </button>;
    })}
  </div>;
}

function QuestionFeedback({ question, attempt, auth, recipientId }: {
  question: ReviewQuestion; attempt: ReviewAttempt; auth: Controls; recipientId: string;
}) {
  const record = attempt.history.at(-1);
  const standard = published(record) && record?.revealAnswers ? question.answer : undefined;
  const mark = record?.marks.find(m => m.questionId === question.id);
  const choice = question.kind === 'choice';
  const answers = attempt.answers.filter(a => a.questionId === question.id && !a.extension);
  const selected = answers.find(a => !a.part)?.body || '';
  const letter = (value: string) => {
    const i = question.options.indexOf(value);
    return i === -1 ? value : String.fromCharCode(65 + i);
  };
  return <>
    {choice && <ChoiceOptions question={question} value={selected} standard={standard}/>}
    {(!choice || answers.some(a => a.fileIds.length)) && <div className="fb-answer">
      <b>我的作答</b>
      <ReviewAnswer {...{ question, attempt, auth, recipientId }}/>
    </div>}
    {(choice || standard || mark?.comment) && <section className="fb-analysis">
      {choice && <>你的答案： <b data-mark={standard ? selected === standard ? 'yes' : 'no' : undefined}>
        {letter(selected) || '未作答'}</b>　</>}
      {standard && <>标准答案： <b data-mark="yes">{choice ? letter(standard) : standard}</b></>}
      {mark?.comment && <p><b>{choice ? '解析' : '本题评语'}</b>　{mark.comment}</p>}
    </section>}
  </>;
}

export function MobileFeedback(props: Props) {
  const { data, auth, go, back, onAppearance, reload, fromReceipt, attemptIdx, setAttempt, index, jump, expired } = props;
  const { row, questions, attempts } = data;
  const { recipientId } = row;
  const attempt = attempts[attemptIdx];
  const latest = attemptIdx === attempts.length - 1;
  const previous = attempts[attemptIdx - 1];
  const { history } = attempt;
  const record = history.at(-1);
  const graded = published(record);
  const returned = record?.state === 'returned';
  const score = graded ? record?.score : null;
  const extension = latest && !returned && row.extension && questions.some(q => q.extension);
  const explain = latest && score != null && score < row.total && (row.state === 'published' || row.state === 'corrected');
  const q = questions[index];
  const mark = record?.marks.find(m => m.questionId === q.id);
  const results = questions.map(question => resultFor(question, attempt));
  const count = (key: typeof results[number]) => results.filter(result => result === key).length;
  const right = count('yes'), wrong = count('no'), partial = count('partial'), answered = count('filled');
  const mistake = results.findIndex(result => result === 'no' || result === 'partial');
  // Only enter from the learning report once. Switching attempts keeps the student's own navigation.
  const enter = useRef(props.openMistakes && graded);
  const [reading, setReading] = useState(!!enter.current);
  const ask = () => {
    const target = reading ? q : questions[mistake];
    go({page:'assistant',kind:'explain',groupId:row.groupId,recipientId,
      q:target ? ('请帮我分析这道题的解题思路和我的作答。' + target.prompt).slice(0,1500) : undefined});
  };
  useLayoutEffect(() => {
    if (!enter.current) return;
    enter.current = false;
    const lost = questions.findIndex(q => {
      const points = record?.marks.find(mark => mark.questionId === q.id)?.points;
      return points != null && points < q.points;
    });
    jump(Math.max(0, lost));
  }, [questions, record, jump]);
  const [card, setCard] = useState(false);
  const open = (i: number) => { jump(i); setCard(false); setReading(true); };
  const leave = () => setReading(false);
  const track = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const touch = useRef<{ id: number; x: number; y: number; time: number } | null>(null);
  useLayoutEffect(() => {
    if (sheet.current) sheet.current.scrollTop = 0;
    const rail = track.current;
    const active = rail?.children[index] as HTMLElement | undefined;
    if (rail && active && rail.scrollWidth > rail.clientWidth)
      rail.scrollLeft = active.offsetLeft - (rail.clientWidth - active.clientWidth) / 2;
  }, [reading, index, attemptIdx]);

  const map = <>
    <div className="mt-heading">
      <strong>{graded ? '批改答题卡' : '答题卡'}</strong>
      {graded ? <div className="fb-key"><span>正确</span><span>错误</span>{!!partial && <span>部分</span>}<span>主观</span></div>
        : <small>{answered} / {questions.length} 已答</small>}
    </div>
    {!graded && <div className="mt-meter"><i style={{ width: (100 * answered / questions.length) + '%' }}/></div>}
    {(['choice', 'blank', 'text'] as const).map(kind => {
      const group = questions.map((item, i) => ({ item, i })).filter(({ item }) => item.kind === kind);
      return !!group.length && <section key={kind} className="mt-kind">
        <div><strong>{kinds[kind]}</strong><small>{group.length} 题</small></div>
        <div>{group.map(({ item, i }) => <button type="button" key={item.id} aria-label={'第 ' + (i + 1) + ' 题'}
          title={labels[results[i]]} data-result={results[i]} aria-current={reading && i === index ? 'step' : undefined}
          onClick={() => open(i)}>{i + 1}
          {results[i] === 'yes' ? <sup>✓</sup> : results[i] === 'no' ? <sup>×</sup> : null}
        </button>)}</div>
      </section>;
    })}
  </>;
  const tabs = <div className="mp-tools fb-versions" role="group" aria-label="交卷记录">
    {attempts.map((item, i) => <button type="button" key={item.submissionId} aria-pressed={i === attemptIdx}
      onClick={() => setAttempt(i)}>第 {item.attempt} 次答卷</button>)}
  </div>;
  const actions = <div className="mp-tools">
    {latest && !returned && <>
      <button type="button" onClick={() => go({ page: 'answer', recipientId, openAnswers: true })}>查看答卷</button>
      <button type="button" onClick={fromReceipt ? back : () => go({ page: 'answer', recipientId })}>交卷回执</button>
    </>}
    {explain && <button type="button" onClick={ask}><BunnyIcon size={17}/>小铃讲解错题</button>}
    <button type="button" onClick={reload}><RefreshCw size={16}/>重新读取</button>
    <AppearanceLink onAppearance={onAppearance}/>
  </div>;
  const earlier = history.length > 1 && <details key={attempt.submissionId} className="fb-earlier">
    <summary><History size={16}/>历次批阅 · 第 {index + 1} 题</summary>
    {history.slice(0, -1).reverse().map(r => <ReviewRecordView key={r.revision} value={r} questionId={q.id}
      returnLabel={r === history[0] ? '退回原因' : '延期原因'}/>)}
  </details>;

  if (!reading) return <div className="mp-page mt-page fb-page">
    <PaperTop title="作业信息" back={back}/>
    <FeedbackCover data={data} score={score}/>
    {graded && fromReceipt ? <div className="mt-notice"><NotebookPen size={17}/>
      <span>已由{record?.reviewer}老师批改完成，点击下方题号圆圈或「{mistake >= 0 ? '查看错题与解析' : '查看答案与解析'}」核对对错。</span>
    </div> : questions.some(item => item.kind === 'text') &&
      <div className="mt-notice"><NotebookPen size={17}/><span>简答题支持拍照上传。</span></div>}
    {returned ? <ReturnNote attempt={attempt} expired={latest && expired}/> :
      graded ? <section className="fb-letter">
        <h3><PencilLine size={17}/>批改反馈</h3>
        {record?.feedback && <p>{record.feedback}</p>}
        {record?.state === 'corrected' && <p>更正原因　{record.reason}</p>}
        {!!(right || wrong || partial) && <small>客观题　答对 {right} 题　·　答错 {wrong} 题{partial ? '　·　部分得分 ' + partial + ' 题' : ''}</small>}
        {!record?.feedback && !(right || wrong || partial) && <small>已批改，点击题号查看逐题得分</small>}
      </section> : <div className="fb-received"><i><Check size={14}/></i>已提交<span/><i>2</i>等待老师批改<span/><i>3</i>查看成绩</div>}
    {map}
    <section className="fb-submissions">
      <div className="mt-heading"><strong>批阅与历史</strong><small>{row.name}</small></div>
      {tabs}
      <small>{attempt.late ? '补交' : '提交'}于 {stamp(attempt.submittedAt)}（北京时间）</small>
      {score != null && <small>{record?.reviewer} · {stamp(record!.createdAt)}　{score} / {row.total} 分</small>}
      {attempts.length > 1 && <div className="fb-answer">
        <button type="button" onClick={() => open(index)}>第 {index + 1} 题 · {kinds[q.kind]}</button>
        <ReviewAnswer {...{ auth, recipientId, attempt }} question={q}/>
        {record && <ReviewRecordView value={record} questionId={q.id}/>}
      </div>}
      {earlier}
      {actions}
    </section>
    <footer className="mp-bottom">
      <button type="button" className="mp-primary" onClick={() => open(mistake < 0 ? 0 : mistake)}>
        {graded ? mistake >= 0 ? '查看错题与解析' : '查看答案与解析' : '查看作答'}
      </button>
      {extension && <button type="button" className="mt-secondary" onClick={() => go({ page: 'answer', recipientId, openNotes: true })}>拓展问答</button>}
      {latest && returned && !expired && <button type="button" className="mt-secondary"
        onClick={() => go({ page: 'answer', recipientId })}>去订正</button>}
    </footer>
  </div>;

  const status = results[index];
  return <div className="sl-page fb-solve">
    <header className="sl-top">
      <button type="button" aria-label="返回" data-trial-back="page" onClick={leave}><SoftBackIcon size={24}/></button>
      <h1>{score != null ? '解析 · ' + score + ' 分' : '查看答卷'}</h1>
      <div><strong>{index + 1}<span>/{questions.length}</span></strong>
        <button type="button" aria-label="答题卡" aria-haspopup="dialog" onClick={() => setCard(true)}>
          <Grid2X2 size={20} strokeWidth={1.75}/></button>
      </div>
    </header>
    <div className="sl-track" ref={track} aria-label="答题进度">
      {questions.map((item, i) => <button type="button" key={item.id} aria-label={'第 ' + (i + 1) + ' 题'}
        aria-current={i === index ? 'step' : undefined} onClick={() => jump(i)}/>)}
    </div>
    <section className="sl-sheet sp-question" ref={sheet} aria-label={'第 ' + (index + 1) + ' 题作答'}
      onPointerDown={event => {
        touch.current = null;
        if (!event.isPrimary || event.pointerType !== 'touch' ||
          (event.target as Element).closest('button:not(:disabled),summary,dialog,a')) return;
        touch.current = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
      }}
      onPointerCancel={() => { touch.current = null; }}
      onPointerUp={event => {
        const point = touch.current;
        touch.current = null;
        if (!point || point.id !== event.pointerId || window.getSelection()?.isCollapsed === false) return;
        const dx = event.clientX - point.x, distance = Math.abs(dx);
        const next = index + (dx < 0 ? 1 : -1);
        if (distance < 40 || distance < Math.abs(event.clientY - point.y) * 1.5 ||
          (distance < 160 && distance / Math.max(8, event.timeStamp - point.time) < .5)) return;
        if (questions[next]) jump(next);
      }}>
      <div className="sl-work">
        <div className="sl-no"><b>{String(index + 1).padStart(2, '0')}</b>
          <span>{kinds[q.kind]}</span><span>{labels[status]}</span>
        </div>
        <p className="sl-prompt">{q.prompt}</p>
        {q.diagram === 'rc' && <SeriesRC/>}
        <QuestionFeedback {...{ attempt, auth, recipientId }} question={q}/>
        <div className="sl-coach">
          <button type="button" onClick={leave}><span>{row.title}</span></button>
          {explain && <button type="button" onClick={ask}><BunnyIcon size={18}/>
            {status === 'no' || status === 'partial' ? '问小铃这道错题' : '问小铃'}</button>}
        </div>
        <section className="fb-submissions">
          <small>本题{mark?.points != null ? '得分　' + mark.points + ' / ' : '　'}{q.points} 分</small>
          {q.knowledge && <small>知识点　{q.knowledge}</small>}
          {tabs}
          {returned && <ReturnNote attempt={attempt} expired={latest && expired}/>}
          {previous && <details key={q.id + previous.submissionId} className="rv-compare">
            <summary><History size={17}/>对照上次作答</summary>
            <ReviewAnswer {...{ auth, recipientId }} attempt={previous} question={q}/>
            {previous.history.map((review, i) => <ReviewRecordView key={review.revision} value={review} questionId={q.id}
              returnLabel={i ? '延期原因' : '退回原因'}/>)}
          </details>}
          {earlier}
        </section>
      </div>
    </section>
    <footer className="sl-footer">
      <button type="button" disabled={!index} onClick={() => jump(index - 1)}>上一题</button>
      {index + 1 < questions.length ? <button type="button" onClick={() => jump(index + 1)}>下一题</button>
        : <button type="button" onClick={leave}>完成</button>}
    </footer>
    {card && <PaperSheet title="答题卡" kind="mt-page fb-page fb-card" dismiss={() => setCard(false)}>{map}{actions}</PaperSheet>}
  </div>;
}
