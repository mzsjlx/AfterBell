import { useState } from 'react';
import { QuestionDiagram } from '../mobile/QuestionDiagram';
import {
  ArrowUpRight,
  ArrowRight,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Rabbit,
  FileText,
} from 'lucide-react';
import type { ClassGroup, StudentProfile, KnowledgePoint } from '../../types';
import type { TeacherHomeView as View } from '../mobile/TeacherHomeFlow';
import { avg, lectures, mistakes, activities } from '../../services/progress';
import { Empty, Trail, usePager } from './CourseUI';
import { LessonArchive } from './LessonArchive';
import { RecapDetail } from './RecapDetail';
import { GradeLedger } from './GradeLedger';
import { Meter, Select, Tabs, Trend, type ProgressProps } from './ProgressUI';

type Props = ProgressProps<View> & { nudge: (id: string, context?: string) => void };
export type ClassProps = Props & {
  cls: ClassGroup;
  students: StudentProfile[];
  chooser: React.ReactNode;
  personal: (s: StudentProfile, list: StudentProfile[]) => void;
  target: (s?: StudentProfile, k?: KnowledgePoint) => void;
};
export function TeacherProgress(props: Props) {
  const { state, view, open, back, replace } = props;
  if (view.level === 'class_recaps') {
    const selected = view.classId;
    return (
      <LessonArchive
        back={props.nested ? back : undefined}
        key={selected || '*'}
        lessons={lectures(state, selected)}
        state={state}
        switcher={
          <Select
            label="筛选班级"
            options={[['', '全部班级'], ...state.classes.map((c): [string, string] => [c.id, c.name])]}
            value={selected || ''}
            change={(id) => replace({ level: 'class_recaps', classId: id || undefined })}
          />
        }
        show={(l, sequence) =>
          open({ level: 'class_recap_detail', classId: l.classId, recapId: l.id, sequence })
        }
      />
    );
  }
  const l =
    view.level === 'class_recap_detail'
      ? lectures(state, view.classId).find((l) => l.id === view.recapId)
      : undefined;
  const cls = state.classes.find((c) => c.id === (l?.classId || ('classId' in view && view.classId)));
  if (!cls) return <Empty text="找不到班级" reset={back} />;
  const students = state.students.filter((s) => s.classId === cls.id);
  const personal = (s: StudentProfile, list: StudentProfile[]) =>
    open({ level: 'class_performance', classId: cls.id, studentId: s.id, sequence: list.map((x) => x.id) });
  const target = (s?: StudentProfile, k?: KnowledgePoint) => {
    const topics = k ? [k] : state.knowledgePoints.filter((point) => s?.wrongKpIds.includes(point.id));
    const ids = state.resources
      .filter((f) => !f.removedFromLibrary && topics.some((point) => point.id === f.kpId))
      .map((f) => f.id);
    open({
      level: 'quiz_setup',
      classId: cls.id,
      ids,
      origin: 'lesson_post',
      note:
        (topics.length ? '围绕「' + topics.map((point) => point.title).join('、') + '」' : '针对本课薄弱点') +
        '设计巩固练习',
    });
  };
  const chooser = (
    <Select
      label="切换班级"
      value={cls.id}
      options={state.classes.map((c) => [c.id, c.name])}
      change={(classId) =>
        replace({
          level: view.level === 'class_performance' ? 'class_performance' : 'class_analytics',
          classId,
        })
      }
    />
  );
  const common = { ...props, students, cls, personal, target, chooser };
  if (view.level === 'class_recap_detail')
    return l ? (
      <RecapDetail {...common} key={l.id} view={view} lesson={l} />
    ) : (
      <Empty text="找不到课堂记录" reset={back} />
    );
  if (view.level === 'class_performance')
    return <GradeLedger key={view.studentId || cls.id} {...common} view={view} />;
  if (view.level !== 'class_analytics') return null;
  const k = state.knowledgePoints.find((k) => k.id === view.kpId);
  return k ? <TopicPage key={k.id} {...common} kp={k} /> : <Analytics key={cls.id} {...common} />;
}

function Analytics(props: ClassProps) {
  const { state, cls, back, open, students, chooser, target } = props;
  const [tab, set] = useState(0),
    [show, toggle] = useState(true),
    [asc, sort] = useState(true);
  const mean = avg(students.map((s) => s.predictedGrade));
  const expanded = show && mean != null;
  const rows = state.knowledgePoints
    .map((k) => ({
      k,
      mean: avg(students.map((s) => s.mastery[k.id]).filter(Number.isFinite)),
      count: students.filter((s) => s.mastery[k.id] < 72).length,
    }))
    .sort((a, b) => ((a.mean ?? 101) - (b.mean ?? 101)) * (asc ? 1 : -1));
  const { items, controls, go } = usePager(rows, expanded ? 4 : 8);
  return (
    <>
      <Trail back={back} items={[['我的课程'], [cls.name], ['班级数据']]}>
        {chooser}
      </Trail>
      <div className={'pg-stats' + (expanded ? '' : ' compact')}>
        <div>
          本讲均分（估算）<b>{mean ?? '—'}</b>
        </div>
        <div>
          作业完成率<b>{mean != null ? avg(students.map((s) => s.taskCompletionRate)) + '%' : '—'}</b>
        </div>
        <div>
          班级成员<b>{students.length} 人</b>
        </div>
        {expanded && (
          <div>
            累计提交<b>{students.reduce((sum, s) => sum + s.submittedCount, 0)} 份</b>
          </div>
        )}
        {mean != null && (
          <button
            aria-expanded={expanded}
            onClick={() => {
              toggle(!expanded);
              go(0);
            }}
          >
            {expanded ? '收起趋势' : '展开趋势'}
            {expanded ? <ChevronUp /> : <ChevronDown />}
          </button>
        )}
      </div>
      {expanded && (
        <section className="pg-classchart">
          <Trend score={mean} teacher />
        </section>
      )}
      <Tabs
        tab={tab}
        choose={(i) => {
          set(i);
          toggle(!i);
          go(0);
        }}
        labels={['章节掌握', '重点关注', '高频提问']}
      >
        {!tab && <small>掌握度低于 72% 计为薄弱</small>}
        <button onClick={() => open({ level: 'class_performance', classId: cls.id })}>
          平时分台账 <ArrowUpRight />
        </button>
      </Tabs>
      {tab === 0 ? (
        <>
          <div className="pg-scroll pg-grid pg-kps">
            <div>
              <span>知识点</span>
              <button
                onClick={() => {
                  sort(!asc);
                  go(0);
                }}
              >
                平均掌握度 {asc ? '↑' : '↓'}
              </button>
              <span>薄弱人数</span>
            </div>
            {items.map(({ k, mean, count }) => (
              <div key={k.id}>
                <button onClick={() => open({ level: 'class_analytics', classId: cls.id, kpId: k.id })}>
                  <strong>{k.shortLabel}</strong>
                  <Meter value={mean ?? undefined} />
                  <span>
                    {count} 人　
                    <ChevronRight size={15} />
                  </span>
                </button>
                <button onClick={() => target(undefined, k)}>
                  出题 <ArrowUpRight size={16} />
                </button>
              </div>
            ))}
            {!rows.length && <Empty text="暂无章节记录" />}
          </div>
          {controls}
        </>
      ) : tab === 1 ? (
        <Focus {...props} />
      ) : (
        <Questions {...props} />
      )}
    </>
  );
}

function Focus({ state, students, ask, personal, target, open }: ClassProps) {
  const [id, choose] = useState('');
  const list = [...students].sort((a, b) => a.predictedGrade - b.predictedGrade).slice(0, 6),
    s = list.find((x) => x.id === id) || list[0];
  if (!s) return <Empty text="暂无班级成员" />;
  const weak = (s: StudentProfile) =>
    state.knowledgePoints
      .filter((k) => s.mastery[k.id] != null)
      .sort((a, b) => s.mastery[a.id] - s.mastery[b.id])[0];
  const k = weak(s),
    logs = activities(state, s);
  return (
    <div className="pg-split">
      <section className="pg-scroll">
        <div className="pg-row">
          <h2>近期需关注　{list.length} 人</h2>
          <small>估算成绩 ↑</small>
        </div>
        {list.map((x) => (
          <button key={x.id} aria-pressed={x === s} className="pg-item" onClick={() => choose(x.id)}>
            <strong>{x.name}</strong>
            <span>{weak(x)?.shortLabel}</span>
            <b>{x.predictedGrade}</b>
            <ChevronRight />
          </button>
        ))}
      </section>
      <aside className="pg-column">
        <div className="pg-scroll" key={s.id}>
          <div className="pg-row">
            <h2>{s.name}</h2>
            <small>{s.studentNo}</small>
            <button onClick={() => personal(s, list)}>
              <FileText size={17} />
              个人档案 <ArrowUpRight size={15} />
            </button>
          </div>
          <h3 className="pg-gap">小铃分析</h3>
          <blockquote>{s.aiDiagnosis || s.recentActivity}</blockquote>
          <h3>相关记录</h3>
          {logs.slice(0, 4).map((a) => (
            <button
              key={a.id}
              className="pg-item"
              onClick={() =>
                a.lesson
                  ? open({ level: 'class_recap_detail', classId: s.classId, recapId: a.lesson.id })
                  : a.taskId
                    ? open({
                        level: 'class_review_detail',
                        classId: s.classId,
                        packageId: a.taskId,
                        submissionId: a.subId,
                      })
                    : personal(s, list)
              }
            >
              <small>{a.date.slice(0, 10)}</small>
              <span>{a.title}</span>
              <ChevronRight />
            </button>
          ))}
        </div>
        <footer>
          <button
            className="cu-btn"
            onClick={() => ask('请结合' + s.name + '的学习情况给出辅导建议。' + s.aiDiagnosis)}
          >
            继续问小铃
          </button>
          <button className="cu-btn main" onClick={() => target(s, k)}>
            定向巩固 <ArrowRight />
          </button>
        </footer>
      </aside>
    </div>
  );
}

function Questions({ state, cls, open, ask }: ClassProps) {
  const [filter, select] = useState(''),
    [asc, toggle] = useState(false);
  const base = state.questions
    .filter((q) => q.classId === cls.id)
    .map((q) => ({
      id: q.id,
      text: q.content,
      label: q.clusterTitle,
      kpId: q.kpId,
      num: q.upvotes,
      lesson: '',
      source: q.questionType,
    }));
  const doubts = lectures(state, cls.id).flatMap((l) =>
    l.doubtsSummary.map((d) => ({
      id: d.id,
      lesson: l.id,
      text: d.text,
      label: l.lessonTitle,
      kpId: '',
      num: d.upvotes,
      source: '课堂疑问',
    }))
  );
  const list = [...base, ...doubts]
    .filter((q) => !filter || (filter === 'recap' ? q.lesson : q.kpId === filter))
    .sort((a, b) => (b.num - a.num) * (asc ? -1 : 1));
  const { items, controls, go } = usePager(list, 6);
  return (
    <>
      <div className="pg-row">
        <h2>跨课次提问</h2>
        <Select
          label="提问来源"
          value={filter}
          change={(v) => {
            select(v);
            go(0);
          }}
          options={[
            ['', '全部提问'],
            ['recap', '课堂疑问'],
            ...state.knowledgePoints.map((k): [string, string] => [k.id, k.shortLabel]),
          ]}
        />
        <button
          onClick={() => {
            toggle(!asc);
            go(0);
          }}
        >
          同问人数 {asc ? '↑' : '↓'}
        </button>
      </div>
      <div className="pg-scroll">
        {items.map((q) => (
          <button
            key={q.lesson + '-' + q.id}
            className="pg-item"
            onClick={() =>
              q.lesson
                ? open({ level: 'class_recap_detail', recapId: q.lesson, classId: cls.id, doubtId: q.id })
                : ask('请给出这个高频问题的讲解思路。' + q.text)
            }
          >
            <em>{q.num}</em>人同问
            <span>
              <b>{q.text}</b>
              <small>
                {q.label}　·　{q.source}
              </small>
            </span>
            {q.lesson ? '查看答疑' : '问小铃'}
            <ArrowUpRight />
          </button>
        ))}
        {!items.length && <Empty text="暂无相关提问" />}
      </div>
      {controls}
    </>
  );
}

function TopicPage({
  state,
  students,
  cls,
  kp: k,
  personal,
  replace,
  target,
  ask,
  back,
  open,
}: ClassProps & { kp: KnowledgePoint }) {
  const all = students.slice().sort((a, b) => (a.mastery[k.id] ?? 101) - (b.mastery[k.id] ?? 101)),
    weak = all.filter((s) => s.mastery[k.id] < 72);
  const [tab, set] = useState(weak.length ? 0 : 1),
    [id, choose] = useState('');
  const list = tab ? all : weak,
    { items, controls, go } = usePager(list, 7);
  const s = items.find((x) => x.id === id) || items[0],
    mean = avg(all.map((s) => s.mastery[k.id]).filter(Number.isFinite));
  const errors = s ? mistakes(state, s, k.id) : [];
  return (
    <>
      <Trail back={back} items={[['班级数据', back], [cls.name], ['知识点明细']]}>
        <Select
          label="切换知识点"
          options={state.knowledgePoints.map((p) => [p.id, p.shortLabel])}
          value={k.id}
          change={(kpId) => replace({ level: 'class_analytics', classId: cls.id, kpId })}
        />
      </Trail>
      <div className="pg-title">
        <div>
          <h1>{k.title}</h1>
          <small>
            班级平均掌握度 {mean == null ? '—' : mean + '%'}　·　{all.length} 人
          </small>
        </div>
        <button className="cu-btn main" onClick={() => target(undefined, k)}>
          按知识点出题 <ArrowUpRight />
        </button>
      </div>
      <div className="pg-split">
        <section className="pg-column">
          <Tabs
            labels={['低于 72%　' + weak.length + ' 人', '全班 ' + all.length + ' 人']}
            tab={tab}
            choose={(i) => {
              set(i);
              go(0);
            }}
          />
          <div className="pg-scroll pg-grid pg-people">
            <div>
              <span>姓名</span>
              <span>学号</span>
              <span>掌握度</span>
            </div>
            {items.map((x) => (
              <button key={x.id} aria-pressed={s === x} onClick={() => choose(x.id)}>
                <b>{x.name}</b>
                <span>{x.studentNo}</span>
                <span>{x.mastery[k.id] == null ? '—' : x.mastery[k.id] + '%'}</span>
                <ChevronRight />
              </button>
            ))}
            {!items.length && <Empty text="该范围内暂无学生" />}
          </div>
          {controls}
        </section>
        <aside className="pg-column">
          {s && (
            <>
              <div className="pg-scroll" key={s.id}>
                <div className="pg-row">
                  <h2>{s.name}</h2>
                  <button onClick={() => personal(s, list)}>
                    <FileText size={16} />
                    个人台账 <ArrowUpRight size={16} />
                  </button>
                </div>
                <h3 className="pg-gap">相关错题　{errors.length}</h3>
                {errors.map(({ pkg, q, index, value, sub }) => (
                  <article key={pkg.id + q.id}>
                    <button
                      className="pg-item"
                      onClick={() =>
                        open({
                          level: 'class_review_detail',
                          classId: cls.id,
                          packageId: pkg.id,
                          submissionId: sub.id,
                          questionIndex: index,
                        })
                      }
                    >
                      <span>
                        <b>
                          {pkg.title} · 第 {index + 1} 题
                        </b>
                      </span>
                      <ArrowUpRight />
                    </button>
                    <p>{q.prompt}</p>
                    <QuestionDiagram prompt={q.prompt} />
                    <div className="pg-row pg-correction">
                      <span>学生作答</span> <b>{q.options?.[Number(value)] ?? value}</b>
                    </div>
                    <div className="pg-row pg-correction">
                      <span>正确答案</span> <b>{q.options?.[q.correctIndex!] ?? q.referenceAnswer}</b>
                    </div>
                    {q.explanation && <blockquote>{q.explanation}</blockquote>}
                  </article>
                ))}
                {!errors.length && (
                  <>
                    <p>暂无可关联的客观错题</p>
                    <h3 className="pg-gap">常见易错点</h3>
                    <blockquote>{k.commonPitfall}</blockquote>
                  </>
                )}
              </div>
              <footer>
                <button
                  className="cu-btn"
                  onClick={() => ask('请给出帮助' + s.name + '理解「' + k.title + '」的教学建议。')}
                >
                  <Rabbit />
                  问小铃
                </button>
                <button className="cu-btn main" onClick={() => target(s, k)}>
                  定向巩固 <ArrowRight />
                </button>
              </footer>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
