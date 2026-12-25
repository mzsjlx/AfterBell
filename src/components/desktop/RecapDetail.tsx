import { useState } from 'react';
import { ArrowRight, ArrowUpRight, ChevronRight, RefreshCw, FileText, Rabbit } from 'lucide-react';
import type { LessonRecapRecord as Lesson } from '../../types';
import type { TeacherHomeView } from '../mobile/TeacherHomeFlow';
import {
  interactions,
  lectures,
  lecture,
  topic,
  resourcesFor,
  polls,
  contribution,
  tasksFor,
} from '../../services/progress';
import type { ClassProps } from './TeacherProgress';
import { Empty, Find, matches, Trail, usePager } from './CourseUI';
import { Meter, Step, Select, Tabs } from './ProgressUI';

type Props = ClassProps & { lesson: Lesson; view: Extract<TeacherHomeView, { level: 'class_recap_detail' }> };
export function RecapDetail(props: Props) {
  const { lesson: l, view, state, students, actions, open, back, replace } = props;
  const [tab, set] = useState(view.doubtId ? 3 : 0);
  const all = lectures(state),
    sequence = view.sequence || all.filter((r) => r.classId === l.classId).map((r) => r.id);
  const order = sequence.map((id) => all.find((r) => r.id === id)).filter((r): r is Lesson => !!r);
  const rounds = polls(l, students),
    responses = rounds.reduce((sum, r) => sum + r.answeredCount, 0),
    records = interactions(l);
  const doubts = l.doubtsSummary,
    waiting = doubts.filter((d) => !d.resolved),
    ai = l.aiRecap;
  const files = resourcesFor(state, l),
    tasks = tasksFor(state, l);
  const quiz = (note?: string) =>
    open({
      level: 'quiz_setup',
      classId: l.classId,
      ids: files.map((f) => f.id),
      origin: 'lesson_post',
      recapId: l.id,
      lesson: l.lessonTitle,
      note,
    });
  const button = (
    <button className="cu-btn main" onClick={() => quiz()}>
      生成课后巩固 <ArrowRight />
    </button>
  );
  return (
    <>
      <Trail back={back} items={[['课堂复盘'], [l.className], [lecture(l)]]}>
        {tab !== 0 && button}
        <Step
          index={order.indexOf(l)}
          total={order.length}
          noun="讲"
          change={(i) =>
            replace({
              level: 'class_recap_detail',
              recapId: order[i].id,
              classId: order[i].classId,
              sequence,
            })
          }
        />
      </Trail>
      {!tab && (
        <>
          <div className="pg-title">
            <div>
              <h1>{topic(l)}</h1>
              <small>
                {[l.lessonType, l.dateLabel, l.durationLabel, l.room].filter(Boolean).join('　·　')}
              </small>
            </div>
          </div>
          <div className="pg-stats compact">
            <div>
              到课{' '}
              <b>
                {l.presentCount} / {l.totalCount}
              </b>
            </div>
            <div>
              互动 <b>{records.length} 次</b>
            </div>
            <div>
              快答 <b>{responses} 份</b>
            </div>
            <div>
              同频 <b>{l.paceCount === 0 ? '暂无反馈' : l.paceGoodPct + '%'}</b>
            </div>
          </div>
        </>
      )}
      <Tabs
        tab={tab}
        choose={set}
        labels={['AI 复盘', '快答 ' + responses, '互动 ' + records.length, '疑问 ' + doubts.length]}
      />
      {!tab && (
        <div className="pg-split wide pg-recap">
          <article className="pg-scroll">
            {ai ? (
              <>
                {[
                  ['课堂亮点', ai.highlights],
                  ['薄弱点', ai.painPoints],
                  ['下节建议', ai.nextAdvice],
                ].map(([t, v]) => (
                  <section key={t}>
                    <h2>{t}</h2>
                    <p>{v}</p>
                  </section>
                ))}
              </>
            ) : (
              <p>还没有生成本堂课的复盘。</p>
            )}
            <div className="pg-row">
              <small>{ai ? '更新于 ' + ai.generatedAt + '　·　' : ''}本地课堂记录</small>
              <button onClick={() => actions?.generateAIRecap(l.id)}>
                <RefreshCw size={16} />
                {ai ? '重新分析' : '生成复盘'}
              </button>
            </div>
          </article>
          <aside className="pg-column">
            <div className="pg-scroll">
              <h2>课堂节奏</h2>
              {l.paceCount === 0 ? (
                <p>暂无反馈</p>
              ) : (
                <>
                  <Meter value={l.paceGoodPct} />
                  <small>
                    {l.paceCount != null && l.paceGoodCount != null
                      ? '正好 ' +
                        l.paceGoodCount +
                        ' 人　·　慢一点 ' +
                        (l.paceCount - l.paceGoodCount) +
                        ' 人　·　共 ' +
                        l.paceCount +
                        ' 人'
                      : '节奏正好　·　' + (l.paceCount != null ? l.paceCount + ' 人反馈' : '未记录反馈人数')}
                  </small>
                </>
              )}
              <button className="pg-item" onClick={() => set(3)}>
                <span>{waiting.length} 个疑问待跟进</span>
                <ChevronRight />
              </button>
              <button className="pg-item" onClick={() => set(1)}>
                <span>快答原文　{rounds.reduce((v, r) => v + r.studentResponses.length, 0)} 份</span>
                <ChevronRight />
              </button>
              {tasks.map((t) => (
                <button
                  key={t.id}
                  className="pg-item"
                  onClick={() => open({ level: 'class_review_detail', packageId: t.id, classId: l.classId })}
                >
                  <span>{t.title}</span>
                  <ArrowUpRight />
                </button>
              ))}
            </div>
            {button}
          </aside>
        </div>
      )}
      {tab === 1 && <Answers {...props} />}
      {tab === 2 && <Interactions {...props} />}
      {tab === 3 && <Doubts {...props} quiz={quiz} />}
    </>
  );
}

function Answers({ lesson: l, students, personal }: Props) {
  const rounds = polls(l, students);
  const [round, change] = useState(0),
    [query, search] = useState(''),
    [id, choose] = useState('');
  const poll = rounds[round];
  if (!poll) return <Empty text="本讲未发起快答" />;
  const rows = poll.studentResponses.filter((r) => matches(query, r.studentName, r.answerLabel));
  const index = Math.max(
      0,
      rows.findIndex((x) => x.studentId === id)
    ),
    answer = rows[index];
  const roster = students.filter((s) => rows.some((r) => r.studentId === s.id && s.name === r.studentName));
  const student = roster.find((s) => s.id === answer?.studentId);
  return (
    <>
      <div className="pg-title">
        <h2>{poll.question}</h2>
        {rounds.length > 1 && (
          <Select
            label="快答轮次"
            options={rounds.map((_, i) => [String(i), '第 ' + (i + 1) + ' 轮'])}
            value={String(round)}
            change={(s) => {
              change(+s);
              choose('');
              search('');
            }}
          />
        )}
      </div>
      <div className="pg-split reverse">
        <section className="pg-column">
          <small>
            已收 {poll.answeredCount} 份　·　原文 {poll.studentResponses.length} 份
          </small>
          <Find
            label="搜索姓名或回答"
            value={query}
            change={(s) => {
              search(s);
              choose('');
            }}
          />
          <div className="pg-scroll">
            {rows.map((r) => (
              <button
                key={r.studentId}
                className="pg-item"
                aria-pressed={r === answer}
                onClick={() => choose(r.studentId)}
              >
                <span>
                  <b>{r.studentName}</b>
                  <small className="pg-cut">{r.answerLabel}</small>
                </span>
                <ChevronRight />
              </button>
            ))}
            {!answer && <p>{query ? '未找到匹配的回答' : '没有归档的快答原文'}</p>}
          </div>
        </section>
        <aside className="pg-column">
          {answer && (
            <>
              <div className="pg-row">
                <h2>{answer.studentName}</h2>
                <small>{student?.studentNo}</small>
                <Step index={index} total={rows.length} change={(i) => choose(rows[i].studentId)} noun="份" />
              </div>
              <small>随堂快答原文</small>
              <div className="pg-scroll" key={answer.studentId}>
                <blockquote className="pg-answer">{answer.answerLabel}</blockquote>
              </div>
              {student && (
                <button
                  className="pg-link"
                  onClick={() =>
                    personal(
                      student,
                      rows.flatMap((r) => roster.filter((s) => s.id === r.studentId))
                    )
                  }
                >
                  查看学习档案 <ArrowUpRight />
                </button>
              )}
            </>
          )}
        </aside>
      </div>
    </>
  );
}
function Interactions({ lesson: l, personal, students }: Props) {
  const [asc, toggle] = useState(true),
    [index, choose] = useState(-1);
  const rows = interactions(l)
    .map((r, i) => ({ ...r, i }))
    .sort((a, b) => ((a.time || '').localeCompare(b.time || '') || a.i - b.i) * (asc ? 1 : -1));
  const { items, controls, go } = usePager(rows, 7),
    active = items.find((r) => r.i === index) || items[0];
  const roster = Array.from(
    new Set(rows.flatMap((r) => students.filter((s) => s.id === r.studentId && s.name === r.studentName)))
  );
  const student = roster.find((s) => s.id === active?.studentId);
  return (
    <>
      <div className="pg-title">
        <h1>课堂加分</h1>
        <h3>
          合计　<em>+{rows.reduce((v, r) => v + r.bonusPoints, 0)} 分</em>
        </h3>
      </div>
      <div className="pg-scroll pg-grid pg-bonus">
        <div>
          <button
            onClick={() => {
              toggle(!asc);
              go(0);
            }}
          >
            时间 {asc ? '↑' : '↓'}
          </button>
          <span>姓名</span>
          <span>方式</span>
          <span>评价</span>
          <span>加分</span>
        </div>
        {items.map((r) => (
          <button key={r.i} aria-pressed={r === active} onClick={() => choose(r.i)}>
            <span>{r.time || '未记录'}</span>
            <b>{r.studentName}</b>
            <span>{r.modeLabel}</span>
            <span>{r.tag || '—'}</span>
            <em>+{r.bonusPoints}</em>
            <ChevronRight />
          </button>
        ))}
        {!rows.length && <Empty text="本讲没有互动记录" />}
      </div>
      {controls}
      {active && (
        <div className="pg-highlight">
          <b>
            {active.studentName}　·　{active.modeLabel} +{active.bonusPoints}
          </b>
          <span>折算到平时分　+{contribution(active.bonusPoints)} 分</span>
          {student && (
            <button onClick={() => personal(student, roster)}>
              查看个人台账 <ArrowUpRight />
            </button>
          )}
        </div>
      )}
    </>
  );
}

function Doubts({
  lesson: l,
  state,
  view,
  actions,
  ask,
  open,
  quiz,
}: Props & { quiz: (note: string) => void }) {
  const [id, choose] = useState(view.doubtId),
    [sort, change] = useState('all');
  const list = l.doubtsSummary
    .filter((d) => sort === 'all' || (sort === 'done') === d.resolved)
    .sort((a, b) => b.upvotes - a.upvotes);
  const d = list.find((d) => d.id === id) || list[0];
  const files = resourcesFor(state, l);
  return (
    <>
      <div className="pg-title">
        <h1>课堂疑问</h1>
        <Select
          label="疑问状态"
          options={[
            ['all', '同问最多'],
            ['pending', '待跟进'],
            ['done', '已讲解'],
          ]}
          value={sort}
          change={change}
        />
      </div>
      <div className="pg-split wide">
        <section className="pg-scroll">
          {list.map((x) => (
            <button key={x.id} className="pg-item" aria-pressed={x === d} onClick={() => choose(x.id)}>
              <div>
                <em>{x.upvotes}</em>
                <small>人同问</small>
              </div>
              <span>
                <b>{x.text}</b>
                <small>
                  {x.studentName}　·　{x.resolved ? '课堂已讲' : '课后跟进'}
                </small>
              </span>
              <ChevronRight />
            </button>
          ))}
          {!d && <Empty text="暂无相关疑问" />}
        </section>
        <aside className="pg-column">
          {d && (
            <>
              <div className="pg-scroll">
                <div className="pg-row">
                  <h3>备课建议</h3>
                  <button onClick={() => actions?.setArchivedDoubt?.(l.id, d.id, !d.resolved)}>
                    {d.resolved ? '重新跟进' : '标为已讲解'}
                  </button>
                </div>
                <blockquote>{d.text}</blockquote>
                {l.aiRecap && <p>{l.aiRecap.nextAdvice}</p>}
                {files.map((f) => (
                  <button
                    key={f.id}
                    className="pg-item"
                    onClick={() => open({ level: 'materials', initialMaterialId: f.id })}
                  >
                    <FileText />
                    <span>{f.name}</span>
                    <ArrowUpRight />
                  </button>
                ))}
                <button className="pg-link" onClick={() => ask('请给出这道课堂疑问的讲解思路。' + d.text)}>
                  <Rabbit />
                  问小铃
                </button>
              </div>
              <button className="cu-btn main" onClick={() => quiz('围绕课堂疑问出题。' + d.text)}>
                用这道问题出题 <ArrowRight />
              </button>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
