import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Expand,
  History,
  Minimize2,
  PenLine,
  Plus,
  Send,
  ThumbsUp,
  Users,
} from 'lucide-react';
import type { LivePoll, LiveQuickAnswer, StudentProfile } from '../../types';
import { pollCount, roundsOf } from '../../services/lesson';
import { lessonField, useLessonField } from '../useLessonField';
import { QUICK_QUESTION_TEMPLATES } from '../mobile/TeacherLiveClassView';
import { Find, matches, WindowPane } from './CourseUI';
import type { RoomData } from './LiveRoom';

function replies(poll: LivePoll, students: StudentProfile[]): LiveQuickAnswer[] {
  if (poll.responses?.length) return poll.responses;
  return Object.entries(poll.votes).map(([studentId, value]) => ({
    studentId,
    studentName: students.find((s) => s.id === studentId)?.name || '同学',
    time: poll.sentAt,
    text: poll.options.find((o) => o.id === value)?.label || value,
  }));
}

export function PollArchive({
  polls,
  students,
  student,
  close,
}: {
  polls: LivePoll[];
  students: StudentProfile[];
  student?: StudentProfile;
  close: () => void;
}) {
  const [i, select] = useState(polls.length - 1);
  const [q, search] = useState('');
  const poll = polls[i];
  if (!poll) return null;
  const answers = replies(poll, students).filter((a) =>
    student ? a.studentId === student.id : matches(q, a.studentName, a.text)
  );
  const copy = student ? lessonField('answer.' + student.id + '.' + poll.id, '') : '';
  return (
    <WindowPane title="快问记录" side close={close}>
      <select
        aria-label="选择快问轮次"
        value={i}
        onChange={(e) => {
          select(Number(e.target.value));
          search('');
        }}
      >
        {polls.map((p, j) => (
          <option key={p.id} value={j}>
            第 {j + 1} 轮　{p.sentAt}　{p.active ? '收集中' : '已收卷'}
          </option>
        ))}
      </select>
      {!student && <Find label="搜索姓名或关键词" value={q} change={search} />}
      <div className="cu-scroll" key={i}>
        <h2>{poll.question}</h2>
        {answers.map((a) => (
          <article key={a.studentId} className="lc-reply">
            <b>{student ? '已提交的回答' : a.studentName}</b>
            <small>
              {a.time}
              {a.simulated ? ' · 演示' : ''} {a.bonusAwarded ? ' · +' + a.bonusAwarded + ' 分' : ''}
            </small>
            <p>{a.text}</p>
          </article>
        ))}
        {!answers.length && <p>{student ? '未作答' : '暂无回答'}</p>}
        {copy && copy !== answers[0]?.text && (
          <article className="lc-reply">
            <b>未提交草稿</b>
            <p>{copy}</p>
          </article>
        )}
      </div>
    </WindowPane>
  );
}

export function QuickAsk(data: RoomData & { composing: boolean; compose: (v: boolean) => void }) {
  const { room: r, students, actions: a, composing, compose } = data;
  const poll = r.activePoll;
  const templates =
    r.courseName === '电路原理'
      ? QUICK_QUESTION_TEMPLATES
      : [
          { label: '核心观点', question: '用自己的话概括本节课的核心观点。' },
          { label: '举例说明', question: '你能用一个生活中的例子来说明今天学到的概念吗？' },
          { label: '还有哪些疑问', question: '哪一步最让你困惑？请写出你的思考过程。' },
        ];
  const [question, edit] = useLessonField('question.' + r.startedAtMs, templates[0].question);
  const [confirm, ask] = useState(false);
  const [history, view] = useState(false);
  const archive = poll && (
    <button className="lc-link" onClick={() => view(true)}>
      <History />
      快问记录
    </button>
  );
  function send() {
    if (a.pushPoll(question, [])) {
      ask(false);
      compose(false);
    }
  }
  return (
    <>
      {!poll || composing ? (
        <div className="lc-split">
          <section className="lc-column">
            <div className="lc-head">
              <h1>随堂快问</h1>
              {poll && (
                <button className="lc-link" onClick={() => compose(false)}>
                  <ArrowLeft />
                  返回本轮
                </button>
              )}
            </div>
            <div className="lc-compose">
              <div className="lc-row">
                <b>
                  <PenLine />
                  开放题
                </b>
                <small>{question.trim().length} 字</small>
              </div>
              <textarea
                aria-label="快问题目"
                placeholder="写下你的问题…"
                value={question}
                onChange={(e) => edit(e.target.value)}
              />
              <Send aria-hidden="true" />
            </div>
            <div className="lc-row">
              <b>
                <Users />
                {r.className}　·　{students.length} 人
              </b>
              <button
                className="cu-btn main"
                disabled={!question.trim()}
                onClick={() => (poll?.active ? ask(true) : send())}
              >
                <Send />
                发给全班
              </button>
            </div>
          </section>
          <section className="lc-column">
            <div className="lc-head">
              <h2>常用提问</h2>
              {archive}
            </div>
            <div className="cu-scroll">
              {templates.map((x, i) => (
                <button
                  className="lc-preset"
                  key={x.label}
                  aria-pressed={x.question === question}
                  onClick={() => edit(x.question)}
                >
                  <i>{String(i + 1).padStart(2, '0')}</i>
                  <div>
                    <h3>{x.label}</h3>
                    <p>{x.question}</p>
                  </div>
                  {x.question === question ? <Check /> : <ChevronRight />}
                </button>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <Collector data={data} key={poll.id} poll={poll} archive={archive} />
      )}
      {confirm && (
        <WindowPane title="收起本轮并发送新问题？" close={() => ask(false)}>
          <p>本轮已收 {pollCount(poll)} 份。发送后可在快问记录中查看本轮回答。</p>
          <footer>
            <button className="cu-btn" onClick={() => ask(false)}>
              取消
            </button>
            <button className="cu-btn main" onClick={send}>
              收卷并发送
            </button>
          </footer>
        </WindowPane>
      )}
      {history && <PollArchive polls={roundsOf(r)} students={students} close={() => view(false)} />}
    </>
  );
}

function Collector({
  data,
  poll,
  archive,
}: {
  data: RoomData & { compose: (v: boolean) => void };
  poll: LivePoll;
  archive: React.ReactNode;
}) {
  const { students, actions: a, compose, room: r } = data;
  const [q, search] = useState('');
  const [index, go] = useState(0);
  const responses = replies(poll, students);
  const [pinned, pin] = useState<string[] | null>(null);
  const lookup = new Map(responses.map((x) => [x.studentId, x]));
  const ordered = pinned
    ? pinned.map((id) => lookup.get(id)).filter((x): x is LiveQuickAnswer => !!x)
    : responses;
  const rows = ordered.filter((x) => matches(q, x.studentName, x.text));
  const pages = Math.max(1, Math.ceil(rows.length / 3));
  const page = Math.min(index, pages - 1);
  const added = responses.length - ordered.length;
  const select = (i: number) => {
    go(i);
    pin(i === 0 ? null : ordered.map((x) => x.studentId));
  };
  return (
    <div className="lc-split lc-collect">
      <section className="lc-column">
        <div className="lc-head">
          <h1>随堂快问</h1>
          <small>{poll.active ? '收集中' : '已收卷'}</small>
        </div>
        <div className="lc-compose">
          <div className="lc-row">
            <b>
              <Send />第 {roundsOf(r).length} 轮
            </b>
            {archive}
          </div>
          <div className="cu-scroll">
            <h2>{poll.question}</h2>
            {poll.options.map((o) => (
              <p key={o.id}>{o.label}</p>
            ))}
          </div>
        </div>
        <div className="lc-progress">
          <h3>
            已收 {responses.length} / {students.length} 份
          </h3>
          <progress value={responses.length} max={students.length || 1} />
        </div>
        <div className="lc-row">
          <button className="cu-btn" onClick={() => compose(true)}>
            <Plus />
            新问题
          </button>
          {poll.active && (
            <button className="cu-btn main" onClick={a.closePoll}>
              收卷
            </button>
          )}
        </div>
      </section>
      <section className="lc-column">
        <div className="lc-head">
          <h2>学生回答</h2>
          <Find
            label="搜索姓名或关键词"
            value={q}
            change={(v) => {
              search(v);
              select(0);
            }}
          />
        </div>
        <div
          className="cu-scroll"
          key={q + ':' + page}
          onScroll={(e) => {
            if (!pinned && e.currentTarget.scrollTop > 12) pin(ordered.map((x) => x.studentId));
          }}
        >
          {rows.slice(page * 3, page * 3 + 3).map((x) => (
            <article className="lc-reply" key={x.studentId}>
              <div className="lc-row">
                <div>
                  <b>{x.studentName}</b>
                  <time>
                    {x.time}
                    {x.simulated ? ' · 演示' : ''}
                  </time>
                </div>
                {poll.kind !== 'choice' && (
                  <button
                    className="cu-btn"
                    aria-pressed={!!x.bonusAwarded}
                    onClick={() => a.awardQuickAnswerBonus?.(x.studentId, 1)}
                  >
                    <ThumbsUp />
                    {x.bonusAwarded ? '已 +1' : '+1'}
                  </button>
                )}
              </div>
              <p>{x.text}</p>
            </article>
          ))}
          {!rows.length && <p className="lc-empty">{q ? '没有匹配的回答' : '正在等待回答'}</p>}
        </div>
        <footer className="lc-pagination">
          {added > 0 && (
            <button className="lc-link" onClick={() => select(0)}>
              查看新增 {added} 份
            </button>
          )}
          <button aria-label="上一页" disabled={!page} onClick={() => select(page - 1)}>
            <ChevronLeft />
          </button>
          {page + 1} / {pages}
          <button aria-label="下一页" disabled={page + 1 === pages} onClick={() => select(page + 1)}>
            <ChevronRight />
          </button>
        </footer>
      </section>
    </div>
  );
}

export function QuickAnswer(data: RoomData) {
  const poll = data.room.activePoll;
  if (!poll)
    return (
      <div className="lc-idle">
        <i />
        <h1>{data.ended ? '本堂没有快问' : '等待老师发题'}</h1>
      </div>
    );
  return <Answer data={data} poll={poll} key={poll.id} />;
}
function Answer({ data, poll }: { data: RoomData; poll: LivePoll }) {
  const { student, actions: a, room: r, students } = data;
  const sid = student!.id;
  const mine = replies(poll, students).find((x) => x.studentId === sid);
  const active = r.active && poll.active;
  const key = sid + '.' + poll.id;
  const [text, change] = useLessonField('answer.' + key, mine?.text || '');
  const [editing, edit] = useLessonField('editing.' + key, false);
  const [err, error] = useState('');
  const [expanded, expand] = useState(false);
  const [history, view] = useState(false);
  const writing = active && (!mine || editing);
  const choice = !!poll.options.length && poll.kind !== 'free_text';
  function save() {
    if (!active) return;
    if (a.studentSubmitQuickAnswer?.(text.trim())) {
      change(text.trim());
      edit(false);
      expand(false);
      error('');
    } else error('未能提交，草稿已保留。请检查收卷状态和本机存储。');
  }
  return (
    <section className={'lc-column lc-answer' + (expanded && writing ? ' wide' : '')}>
      <div className="lc-row">
        <em>随堂快答　·　{active ? '收集中' : '已收卷'}</em>
        <button className="lc-link" onClick={() => view(true)}>
          <History />
          快问记录
        </button>
      </div>
      <h1 className="lc-prompt" tabIndex={0}>
        {poll.question}
      </h1>
      {choice ? (
        <div className="cu-scroll">
          {poll.options.map((o, i) => (
            <button
              className="lc-option"
              disabled={!active}
              key={o.id}
              aria-pressed={poll.votes[sid] === o.id}
              onClick={() => a.studentVotePoll(o.id)}
            >
              {String.fromCharCode(65 + i)}　{o.label}
            </button>
          ))}
        </div>
      ) : writing ? (
        <>
          <div className="lc-editor">
            <div className="lc-row">
              <h3>
                <PenLine />
                我的回答
              </h3>
              {editing && <small>修改中</small>}
              <small>{text.trim().length} 字</small>
              <button aria-label={expanded ? '收起作答' : '展开作答'} onClick={() => expand(!expanded)}>
                {expanded ? <Minimize2 /> : <Expand />}
              </button>
            </div>
            <textarea
              aria-label="快答内容"
              placeholder="写下你的想法…"
              value={text}
              onChange={(e) => change(e.target.value)}
            />
          </div>
          {err && <p role="alert">{err}</p>}
          <footer>
            {mine && (
              <button
                className="cu-btn"
                onClick={() => {
                  edit(false);
                  change(mine.text);
                  expand(false);
                }}
              >
                取消修改
              </button>
            )}
            <button className="cu-btn main" disabled={!text.trim()} onClick={save}>
              <Send />
              {editing ? '重新提交' : '提交快答'}
            </button>
          </footer>
        </>
      ) : (
        <div className="cu-scroll">
          <article className="lc-reply">
            <div className="lc-row">
              <h3>{mine ? '已提交的回答' : '本轮未提交'}</h3>
              {mine && <small>{mine.time}</small>}
              {!!mine?.bonusAwarded && <em>老师精选 +{mine.bonusAwarded} 分</em>}
              {active && mine && (
                <button
                  className="cu-btn"
                  onClick={() => {
                    change(mine.text);
                    edit(true);
                  }}
                >
                  <PenLine />
                  修改我的回答
                </button>
              )}
            </div>
            <p>{mine?.text}</p>
          </article>
          {!active && text.trim() && text !== mine?.text && (
            <article className="lc-reply">
              <h3>未提交草稿</h3>
              <p>{text}</p>
            </article>
          )}
        </div>
      )}
      {history && (
        <PollArchive polls={roundsOf(r)} student={student} students={students} close={() => view(false)} />
      )}
    </section>
  );
}
