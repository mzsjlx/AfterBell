import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Rabbit,
  FileText,
  NotebookPen,
  BookOpen,
} from 'lucide-react';
import type { StudentProfile, LessonRecapRecord as Lesson } from '../../types';
import { computeStudentGradeBreakdown } from '../../data/rosterGenerator';
import {
  activities,
  contribution,
  lecture,
  lectures,
  mistakes,
  myBonus,
  polls,
  resourcesFor,
  tasksFor,
  topic,
  weighted,
} from '../../services/progress';
import { getStudentCourses, type StudentHomeView } from '../mobile/StudentHomeFlow';
import { deriveTakeawaysForLesson } from '../mobile/StudentLessonSummariesView';
import { Empty, Find, matches, Trail, usePager } from './CourseUI';
import { LessonArchive, Month } from './LessonArchive';
import {
  ActivityList,
  GradeTable,
  Meter,
  Rules,
  Save,
  Select,
  Tabs,
  Trend,
  type ProgressProps,
} from './ProgressUI';

type Props = ProgressProps<StudentHomeView> & { student: StudentProfile };
type Analytics = Extract<StudentHomeView, { level: 'course_analytics' }>;
type Course = ReturnType<typeof getStudentCourses>[number];
type StudyProps = Props & { course: Course; view: Analytics; lessons: Lesson[] };

export function StudentProgress(props: Props) {
  const { state, view, student, back, replace, open, actions } = props;
  const courses = getStudentCourses(state, student);
  const course = courses.find((c) => c.id === (('courseId' in view && view.courseId) || courses[0].id));
  if (!course) return <Empty text="找不到这门课" reset={back} />;
  const lessons = course.isPrimaryCircuitCourse ? lectures(state, student.classId) : [];
  const switcher = (
    <Select
      label="切换课程"
      options={courses.map((c) => [c.id, c.title])}
      value={course.id}
      change={(courseId) =>
        replace({
          level: view.level === 'course_analytics' ? 'course_analytics' : 'lesson_summaries',
          courseId,
        })
      }
    />
  );
  if (view.level === 'lesson_summaries')
    return (
      <LessonArchive
        back={props.nested ? back : undefined}
        key={course.id}
        state={state}
        lessons={lessons}
        student={student}
        actions={actions}
        switcher={switcher}
        show={(l) => open({ level: 'lesson_summary_detail', recapId: l.id, courseId: course.id })}
      />
    );
  if (view.level === 'lesson_summary_detail') {
    const l = lessons.find((l) => l.id === view.recapId);
    return l ? (
      <Summary {...props} lesson={l} courseId={course.id} />
    ) : (
      <Empty text="找不到这堂课的小结" reset={back} />
    );
  }
  if (view.level !== 'course_analytics') return null;
  const common = { ...props, view, course, lessons };
  if (course.isPrimaryCircuitCourse && view.page) {
    if (view.page === 'chapters') return <Chapters {...common} />;
    if (view.page === 'records') return <Records {...common} />;
    return <Score {...common} />;
  }
  return (
    <>
      <header className="cu-head">
        {props.nested && (
          <button aria-label="返回" className="cu-icon" onClick={back}>
            <ArrowLeft />
          </button>
        )}
        <h1>我的学情</h1>
        <small className="cu-end">{state.opsConfig.semester}</small>
        {switcher}
      </header>
      {course.isPrimaryCircuitCourse ? (
        <Overview key={course.id} {...common} />
      ) : (
        <>
          <section className="pg-ungraded">
            <small>
              {course.title}　·　{course.teacher}
            </small>
            <h2>{course.chapter}</h2>
            <Meter value={course.progress} />
          </section>
          <div className="pg-blank">
            <div className="pg-pose" />
            <div>
              <h1>暂无平时分记录</h1>
              <button
                className="cu-btn main"
                onClick={() => open({ level: 'course_detail', courseId: course.id })}
              >
                回到课程 <ArrowRight />
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}

function Summary({
  lesson: l,
  courseId,
  state,
  student,
  actions,
  open,
  ask,
  back,
}: Props & { lesson: Lesson; courseId: string }) {
  const [tab, set] = useState(0),
    [round, choose] = useState(0),
    [selected, select] = useState('');
  const bonus = myBonus(l, student.id);
  const docs = resourcesFor(state, l),
    tasks = tasksFor(state, l),
    rounds = polls(l),
    poll = rounds[round];
  const answer = poll?.studentResponses.find((r) => r.studentId === student.id);
  const doubts = l.doubtsSummary.slice().sort((a, b) => b.upvotes - a.upvotes);
  const active = doubts.find((d) => d.id === selected) || doubts[0];
  const questions = (
    <>
      <div className="pg-row">
        <h2>本讲答疑</h2>
        {tab !== 2 && !!doubts.length && (
          <button onClick={() => set(2)}>
            查看全部 <ChevronRight size={16} />
          </button>
        )}
      </div>
      {doubts.map((d) => (
        <button
          key={d.id}
          className="pg-item"
          aria-pressed={tab === 2 && active === d}
          onClick={() => {
            select(d.id);
            set(2);
          }}
        >
          <span>
            <b>{d.text}</b>
            <small>
              {d.upvotes} 人同问　·　{d.resolved ? '课堂已讲' : '课后跟进'}
            </small>
          </span>
          <ChevronRight />
        </button>
      ))}
      {!doubts.length && <p>课堂没有留下疑问</p>}
    </>
  );
  return (
    <>
      <Trail back={back} items={[['往期小结'], [l.courseName], [lecture(l)]]}>
        <Save lesson={l} actions={actions} full />
      </Trail>
      <div className="pg-title">
        <div>
          <h1>{topic(l)}</h1>
          <small>{[l.dateLabel, l.durationLabel, l.room].filter(Boolean).join('　·　')}</small>
        </div>
        {!!bonus && (
          <button
            onClick={() => open({ level: 'course_analytics', courseId, page: 'records', recapId: l.id })}
          >
            互动 +{bonus} 分 <ChevronRight />
          </button>
        )}
      </div>
      <Tabs tab={tab} choose={set} labels={['课堂要点', '我的快答', '课堂答疑 ' + doubts.length]} />
      <div className="pg-split wide" key={tab}>
        {tab === 0 ? (
          <>
            <article className="pg-scroll pg-notes">
              {deriveTakeawaysForLesson(l).map((t, i) => (
                <div key={i}>
                  <i>{('0' + (i + 1)).slice(-2)}</i>
                  <p>{t}</p>
                </div>
              ))}
              <button
                className="cu-btn main"
                onClick={() => ask('请围绕「' + l.lessonTitle + '」考我一道题，等我回答后再讲解。')}
              >
                <Rabbit />
                小铃，考我一题 <ArrowRight />
              </button>
            </article>
            <aside className="pg-scroll">
              <h2>配套课件　{docs.length}</h2>
              {docs.map((f) => (
                <button
                  className="pg-item"
                  key={f.id}
                  onClick={() => open({ level: 'course_materials', courseId, initialMaterialId: f.id })}
                >
                  <FileText />
                  <span>
                    <b>{f.name}</b>
                    <small>
                      {f.fileType}　·　{f.sizeLabel}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
              <h2 className="pg-gap">课后巩固　{tasks.length}</h2>
              {tasks.map((t) => (
                <button
                  className="pg-item"
                  key={t.id}
                  onClick={() => open({ level: 'task_detail', packageId: t.id })}
                >
                  <NotebookPen />
                  <span>
                    <b>{t.title}</b>
                    <small>
                      {t.questions.length} 题　{t.deadline}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
            </aside>
          </>
        ) : tab === 1 ? (
          <>
            <article className="pg-scroll">
              {poll ? (
                <>
                  <div className="pg-row">
                    <em>随堂快答</em>
                    {rounds.length > 1 && (
                      <Select
                        label="快答轮次"
                        value={String(round)}
                        change={(v) => choose(+v)}
                        options={rounds.map((_, i) => [String(i), '第 ' + (i + 1) + ' 轮'])}
                      />
                    )}
                  </div>
                  <h2 className="pg-question">{poll.question}</h2>
                  <h3>我的回答</h3>
                  <blockquote>{answer?.answerLabel || '未找到我的作答记录'}</blockquote>
                  <button
                    className="cu-btn main"
                    onClick={() =>
                      ask(
                        '请讲解这道快答题「' +
                          poll.question +
                          '」' +
                          (answer ? '，我的回答是 ' + answer.answerLabel : '')
                      )
                    }
                  >
                    请小铃讲解 <ArrowRight />
                  </button>
                </>
              ) : (
                <Empty text="本讲没有快答记录" />
              )}
            </article>
            <aside className="pg-scroll">{questions}</aside>
          </>
        ) : (
          <>
            <article className="pg-scroll">{questions}</article>
            <aside className="pg-scroll">
              {active && (
                <>
                  <small>{topic(l)}</small>
                  <h2 className="pg-question">{active.text}</h2>
                  <p>{active.resolved ? '课堂已讲' : '待课后跟进'}</p>
                  <button
                    className="cu-btn main pg-gap"
                    onClick={() => ask('请结合「' + l.lessonTitle + '」帮我理解这个疑问 ' + active.text)}
                  >
                    <Rabbit />
                    问小铃
                  </button>
                </>
              )}
            </aside>
          </>
        )}
      </div>
    </>
  );
}

function Overview({ student: s, state, view, ask, open }: StudyProps) {
  const g = computeStudentGradeBreakdown(s);
  const weak = state.knowledgePoints
    .filter((k) => s.mastery[k.id] < 80)
    .sort((a, b) => s.mastery[a.id] - s.mastery[b.id]);
  return (
    <>
      <section className="pg-hero">
        <button onClick={() => open({ ...view, page: 'score' })}>
          <span>
            综合平时分 <ChevronRight size={16} />
          </span>
          <b>
            {g.finalRegularScore}
            <small> / 100</small>
          </b>
          查看构成　→
        </button>
        <div>
          <span>本学期出勤</span>
          <b>{g.attendanceLabel}</b>
        </div>
        <div>
          <span>任务完成</span>
          <b>{s.taskCompletionRate}%</b>
        </div>
        <div className="pg-pose" />
      </section>
      <div className="pg-split pg-overview">
        <article className="pg-column">
          <Trend score={s.predictedGrade} completion={s.taskCompletionRate} />
          <button className="pg-link" onClick={() => open({ ...view, page: 'records' })}>
            查看表现记录 <ArrowUpRight />
          </button>
        </article>
        <aside className="pg-column">
          <div className="pg-row">
            <h2>待巩固　{weak.length}</h2>
            <button onClick={() => open({ ...view, page: 'chapters' })}>
              全部章节 <ChevronRight size={16} />
            </button>
          </div>
          <div className="pg-scroll">
            {weak.map((k) => (
              <button
                key={k.id}
                className="pg-item"
                onClick={() => open({ ...view, page: 'chapters', kpId: k.id })}
              >
                <span>
                  <b>
                    {k.shortLabel}　{s.mastery[k.id]}%
                  </b>
                  <small>{k.title}</small>
                </span>
                去巩固 <ChevronRight />
              </button>
            ))}
            {!weak.length && <p>目前没有低于 80% 的章节</p>}
          </div>
          <button
            className="pg-link"
            onClick={() =>
              ask(
                '请帮我分析本学期的学习情况，给出复习建议。' +
                  weak.map((k) => k.title + ' ' + s.mastery[k.id] + '%').join('、')
              )
            }
          >
            <Rabbit />
            让小铃讲解 <ArrowUpRight />
          </button>
        </aside>
      </div>
    </>
  );
}
function Score({ course, state, student: s, back, open, view }: StudyProps) {
  const g = computeStudentGradeBreakdown(s),
    rows = activities(state, s).filter((a) => a.bonus);
  return (
    <>
      <Trail back={back} items={[['我的学情'], [course.title], ['平时分构成']]}>
        <Rules />
      </Trail>
      <div className="pg-equation">
        <div>
          加权成绩<b>{weighted(g).toFixed(2)}</b>
        </div>
        +
        <div>
          互动折算
          <b>
            <em>{contribution(g.classroomBonus)}</em>
          </b>
        </div>
        ≈
        <div>
          综合平时分
          <b>
            {g.finalRegularScore}
            <small>分</small>
          </b>
        </div>
      </div>
      <div className="pg-split">
        <section className="pg-scroll">
          <h2>四项成绩</h2>
          <GradeTable g={g} />
        </section>
        <aside className="pg-column">
          <h2>互动加分</h2>
          <small>每 1 分计入总评 0.8 分</small>
          <div className="pg-scroll">
            <ActivityList
              rows={rows}
              click={(a) => open({ ...view, page: 'records', recapId: a.lesson?.id, activityId: a.id })}
            />
          </div>
          <button className="pg-link" onClick={() => open({ ...view, page: 'records' })}>
            查看全部记录 <ArrowUpRight />
          </button>
        </aside>
      </div>
    </>
  );
}

function Chapters({ student: s, state, course, lessons, view, back, open, ask }: StudyProps) {
  const [tab, choose] = useState(0),
    [q, search] = useState(''),
    [id, select] = useState(view.kpId),
    [asc, toggle] = useState(true);
  const all = state.knowledgePoints
    .filter((k) => matches(q, k.title, k.shortLabel, k.chapter))
    .sort((a, b) => ((s.mastery[a.id] ?? 101) - (s.mastery[b.id] ?? 101)) * (asc ? 1 : -1));
  const weak = all.filter((k) => s.mastery[k.id] < 80),
    rows = tab ? weak : all;
  const { items, controls, go } = usePager(
    rows,
    7,
    rows.findIndex((k) => k.id === id)
  );
  const k = items.find((k) => k.id === id) || items[0];
  const related = k
    ? lessons.filter(
        (l) => resourcesFor(state, l).some((f) => f.kpId === k.id) || l.lessonTitle.includes(k.shortLabel)
      )
    : [];
  return (
    <>
      <Trail back={back} items={[['我的学情'], [course.title], ['章节掌握']]}>
        <Find
          label="搜索知识点"
          value={q}
          change={(v) => {
            search(v);
            go(0);
          }}
        />
      </Trail>
      <div className="pg-split">
        <section className="pg-column">
          <Tabs
            tab={tab}
            choose={(n) => {
              choose(n);
              go(0);
            }}
            labels={['全部 ' + all.length, '待巩固 ' + weak.length]}
          >
            <button
              onClick={() => {
                toggle(!asc);
                go(0);
              }}
            >
              掌握度 {asc ? '↑' : '↓'}
            </button>
          </Tabs>
          <div className="pg-scroll">
            {items.map((x) => (
              <button key={x.id} className="pg-item" aria-pressed={k === x} onClick={() => select(x.id)}>
                <strong>{x.shortLabel}</strong>
                <Meter value={s.mastery[x.id]} limit={80} />
                <ChevronRight />
              </button>
            ))}
            {!k && <Empty text="暂无符合条件的知识点" />}
          </div>
          {controls}
          <small>低于 80% 列入待巩固</small>
        </section>
        <aside className="pg-column">
          {k && (
            <>
              <div className="pg-scroll" key={k.id}>
                <small>{k.chapter}</small>
                <div className="pg-title">
                  <h1>{k.title}</h1>
                  <em>{s.mastery[k.id] != null ? s.mastery[k.id] + '%' : '暂无记录'}</em>
                </div>
                <h3>易错点</h3>
                <p>{k.commonPitfall}</p>
                <blockquote>{k.keyTakeaway}</blockquote>
                {related.map((l) => (
                  <button
                    className="pg-item"
                    key={l.id}
                    onClick={() =>
                      open({ level: 'lesson_summary_detail', recapId: l.id, courseId: course.id })
                    }
                  >
                    <BookOpen />
                    <span>{l.lessonTitle}</span>
                    <ArrowUpRight />
                  </button>
                ))}
                {mistakes(state, s, k.id).map(({ pkg, index }) => (
                  <button
                    className="pg-item"
                    key={pkg.id + index}
                    onClick={() =>
                      open({ level: 'task_solving', packageId: pkg.id, readOnly: true, questionIndex: index })
                    }
                  >
                    <NotebookPen />
                    <span>
                      {pkg.title} · 第 {index + 1} 题
                    </span>
                    <ArrowUpRight />
                  </button>
                ))}
              </div>
              <footer>
                <button className="pg-link" onClick={() => ask('请举例讲解「' + k.title + '」的易错点。')}>
                  <Rabbit />
                  问小铃
                </button>
                <button
                  className="cu-btn main"
                  onClick={() => ask('帮我针对「' + k.title + '」出一道巩固题并分步讲解')}
                >
                  专项突破 <ArrowRight />
                </button>
              </footer>
            </>
          )}
        </aside>
      </div>
    </>
  );
}

function Records({ state, view, course, student: s, open, back }: StudyProps) {
  const all = activities(state, s);
  const [id, select] = useState(
      view.activityId || all.find((r) => r.lesson?.id === view.recapId && !!view.recapId && r.bonus)?.id
    ),
    [month, change] = useState(''),
    [tab, choose] = useState(0),
    [asc, reverse] = useState(false);
  const rows = all.filter(
    (a) => a.date.startsWith(month) && (!tab || a.type === (tab === 1 ? '课堂' : '作业'))
  );
  if (asc) rows.reverse();
  const { items, controls, go } = usePager(
      rows,
      7,
      rows.findIndex((r) => r.id === id)
    ),
    active = items.find((r) => r.id === id) || items[0];
  return (
    <>
      <Trail back={back} items={[['我的学情'], [course.title], ['表现记录']]}>
        <Month
          values={all.map((a) => a.date)}
          value={month}
          change={(v) => {
            change(v);
            go(0);
          }}
        />
      </Trail>
      <h1>学习档案</h1>
      <Tabs
        labels={['全部记录', '课堂互动', '作业与测试']}
        tab={tab}
        choose={(v) => {
          choose(v);
          go(0);
        }}
      >
        <button
          onClick={() => {
            reverse(!asc);
            go(0);
          }}
        >
          按日期 {asc ? '↑' : '↓'}
        </button>
      </Tabs>
      <div className="pg-split">
        <section className="pg-column">
          <div className="pg-scroll">
            <ActivityList rows={items} click={(a) => select(a.id)} current={active?.id} />
          </div>
          {controls}
        </section>
        <aside className="pg-scroll">
          {active && (
            <>
              <small>{active.date}</small>
              <div className="pg-title">
                <h1>{active.title}</h1>
                {!!active.bonus && <em>+{active.bonus}</em>}
              </div>
              <blockquote>{active.detail}</blockquote>
              {!!active.bonus && (
                <div className="pg-row">
                  计入平时分 <em>+{contribution(active.bonus)} 分</em>
                  <Rules />
                </div>
              )}
              {active.lesson && (
                <button
                  className="cu-btn main pg-gap"
                  onClick={() =>
                    open({ level: 'lesson_summary_detail', courseId: course.id, recapId: active.lesson!.id })
                  }
                >
                  回到本讲小结 <ArrowRight />
                </button>
              )}
              {active.taskId && (
                <button
                  className="cu-btn main pg-gap"
                  onClick={() => open({ level: 'task_detail', packageId: active.taskId! })}
                >
                  查看作业 <ArrowRight />
                </button>
              )}
            </>
          )}
        </aside>
      </div>
    </>
  );
}
