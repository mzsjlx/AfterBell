import { useLayoutEffect, useRef, useState, type ComponentProps } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Printer,
  Send,
  Rabbit,
} from 'lucide-react';
import { computeStudentGradeBreakdown } from '../../data/rosterGenerator';
import type { StudentProfile } from '../../types';
import { activities, avg, type Activity } from '../../services/progress';
import { submissionOf } from '../../services/taskSubmission';
import { TeacherClassMembersAndGradesView } from '../mobile/TeacherClassGradesAndRecaps';
import type { TeacherHomeView } from '../mobile/TeacherHomeFlow';
import type { DesktopMembers } from './DesktopMembers';
import type { ClassProps } from './TeacherProgress';
import { ActivityList, GradeTable, Rules, Select, Step, Tabs } from './ProgressUI';
import { Empty, Find, Trail, WindowPane, usePager } from './CourseUI';

type Props = ClassProps & { view: Extract<TeacherHomeView, { level: 'class_performance' }> };
type LedgerProps = ComponentProps<typeof DesktopMembers>;
export function GradeLedger(props: Props) {
  const { state, cls, students, view, ask, target, nudge, back, chooser } = props;
  const { courseTitle, semester, teacherName } = state.opsConfig;
  if (view.studentId) {
    const student = students.find((s) => s.id === view.studentId);
    return student ? <Personal {...props} s={student} /> : <Empty text="找不到这位学生" reset={back} />;
  }
  return (
    <>
      <header className="cu-head">
        {props.nested && (
          <button aria-label="返回" className="cu-icon" onClick={back}>
            <ArrowLeft />
          </button>
        )}
        <h1>平时分台账</h1>
        <small className="cu-end" title={courseTitle}>{courseTitle}</small>
        {chooser}
      </header>
      <TeacherClassMembersAndGradesView
        framed={false}
        cls={cls}
        courseTitle={courseTitle}
        semester={semester}
        teacherName={teacherName}
        students={students}
        packages={state.taskPackages.filter((p) => p.classId === cls.id)}
        onBack={back}
        onAskAssistant={ask}
        onTriggerNudge={nudge}
        onOpenTargetedQuiz={(s) => target(s)}
        initialFocus="performance"
        renderLedger={(data) => <Ledger {...data} info={props} />}
      />
    </>
  );
}

const sorting: [LedgerProps['sort'], string][] = [
  ['no', '学号升序'],
  ['bonus', '加分优先'],
  ['score_desc', '总评从高到低'],
  ['score_asc', '总评从低到高'],
];
function Ledger({
  info,
  filtered,
  total,
  brackets,
  band,
  filter,
  sort,
  order,
  query,
  search,
  csv,
  pdf,
  message,
}: LedgerProps & { info: Props }) {
  const [modal, set] = useState(false),
    [format, choose] = useState('csv');
  const table = useRef<HTMLDivElement>(null);
  const [size, resize] = useState(8);
  useLayoutEffect(() => {
    const node = table.current!;
    const observer = new ResizeObserver(() => {
      // Retain the previous page size when the student's full record covers the ledger.
      if (!node.clientHeight || !node.firstElementChild) return;
      const available = node.clientHeight - node.firstElementChild.clientHeight - 2;
      const row = parseFloat(getComputedStyle(node).fontSize) * 3.55;
      resize(Math.min(18, Math.max(4, Math.floor(available / row))));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const { items, go, controls } = usePager(filtered, size);
  const count = filtered.length,
    seq = filtered.map((r) => r.student);
  const { students, cls, state, personal } = info;
  return (
    <>
      <div className="pg-row">
        <h3>
          全班 {total} 人　·　均分{' '}
          {avg(students.map((s) => computeStudentGradeBreakdown(s).finalRegularScore)) ?? '—'}
        </h3>
        {message && <small role="status">{message}</small>}
        <div className="pg-row">
          <Rules />
          <button className="cu-btn main" disabled={!count} onClick={() => set(true)}>
            <Download />
            导出成绩单
          </button>
        </div>
      </div>
      <div className="pg-bands">
        {brackets.map((b, i) => (
          <button
            key={i}
            aria-pressed={i === band}
            onClick={() => {
              filter(i === band ? null : i);
              go(0);
            }}
          >
            {b.label}
            <b>{b.count} 人</b>
          </button>
        ))}
      </div>
      <div className="pg-row pg-filter">
        <Find
          value={query}
          change={(q) => {
            search(q);
            go(0);
          }}
          label="搜索姓名或学号"
        />
        {(band != null || query) && (
          <button
            onClick={() => {
              filter(null);
              search('');
              go(0);
            }}
          >
            已筛选 {count} 人　×
          </button>
        )}
        <Select
          label="成绩排序"
          options={sorting}
          value={sort}
          change={(v) => {
            order(v as LedgerProps['sort']);
            go(0);
          }}
        />
      </div>
      <div ref={table} className="pg-grid pg-ledger pg-scroll">
        <div>
          {['学号', '姓名', '出勤', '课堂', '作业', '测试', '考试', '加分', '总评'].map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        {items.map(({ student: s, gb: g }) => (
          <button key={s.id} onClick={() => personal(s, seq)}>
            <span>{s.studentNo}</span>
            <b>{s.name}</b>
            <span>{g.attendanceLabel}</span>
            <span>{g.classroomScore}</span>
            <span>{g.homeworkScore}</span>
            <span>{g.testScore}</span>
            <span>{g.examScore}</span>
            <em>+{g.classroomBonus}</em>
            <b>{g.finalRegularScore}</b>
            <ChevronRight />
          </button>
        ))}
        {!count && (
          <Empty
            text="没有符合条件的学生"
            reset={() => {
              filter(null);
              search('');
              go(0);
            }}
          />
        )}
      </div>
      {controls}
      {modal && (
        <WindowPane title="导出成绩单" close={() => set(false)}>
          <p>
            {state.opsConfig.courseTitle}　/　{cls.name}
          </p>
          <div className="pg-highlight">
            <div>
              <small>当前筛选</small>
              <b>
                {band == null ? '全部分数段' : brackets[band].label + ' 分'}
                {query ? '　' + query : ''}　·　共 {Math.ceil(count / size)} 页
              </b>
            </div>
            <h2>{count} 人</h2>
          </div>
          <p>导出全部筛选结果，按{sorting.find(([v]) => v === sort)?.[1]}排列。</p>
          <h3 className="pg-gap">文件格式</h3>
          {['csv', 'pdf'].map((f) => (
            <label key={f} className="pg-format">
              {f === 'csv' ? <FileSpreadsheet /> : <Printer />}
              <span>
                {f === 'csv' ? 'CSV 表格' : '打印成绩单'}
                <small>{f === 'csv' ? '可用 Excel 打开，含分项成绩与加分' : '可打印或另存为 PDF'}</small>
              </span>
              <input type="radio" name="format" checked={format === f} onChange={() => choose(f)} />
            </label>
          ))}
          <footer>
            <button className="cu-btn" onClick={() => set(false)}>
              取消
            </button>
            <button
              className="cu-btn main"
              disabled={!count}
              onClick={() => {
                set(false);
                if (format === 'csv') csv();
                else pdf();
              }}
            >
              {format === 'csv' ? '导出' : '打印'} {count} 人
            </button>
          </footer>
        </WindowPane>
      )}
    </>
  );
}
function Personal({
  state,
  cls,
  students,
  s,
  view,
  open,
  back,
  replace,
  ask,
  nudge,
  target,
}: Props & { s: StudentProfile }) {
  const [dialog, set] = useState<'records' | 'reminder' | null>(null),
    [tab, choose] = useState(0),
    [recent, select] = useState<Activity>(),
    [sent, done] = useState('');
  const roster = new Set(students.map((s) => s.id));
  const ids = (view.sequence || Array.from(roster)).filter((id) => roster.has(id));
  const rows = activities(state, s),
    filtered = rows.filter((r) => !tab || r.type === (tab === 1 ? '课堂' : '作业'));
  const pending = state.taskPackages.filter(
    (p) =>
      p.classId === s.classId &&
      (!p.courseName || p.courseName === state.opsConfig.courseTitle) &&
      !submissionOf(p, s.id)
  );
  const [pkg, change] = useState(pending[0]?.id);
  const task = pending.find((p) => p.id === pkg);
  const g = computeStudentGradeBreakdown(s);
  function detail(a: Activity) {
    if (a.lesson || a.taskId) {
      set(null);
      if (a.lesson) open({ level: 'class_recap_detail', classId: s.classId, recapId: a.lesson.id });
      else if (a.taskId)
        open({
          level: 'class_review_detail',
          packageId: a.taskId,
          classId: s.classId,
          submissionId: a.subId,
        });
    } else select(a);
  }
  return (
    <>
      <Trail back={back} items={[['平时分台账'], [cls.name], ['个人平时分']]}>
        <Step
          index={ids.indexOf(s.id)}
          total={ids.length}
          change={(i) => replace({ ...view, studentId: ids[i] })}
        />
      </Trail>
      <div className="pg-title pg-person">
        <div>
          <h1>
            {s.name}　<small>{s.studentNo}</small>
          </h1>
          <small>
            {state.opsConfig.courseTitle}　·　出勤 {g.attendanceLabel}　·　任务完成 {s.taskCompletionRate}%
          </small>
        </div>
        <span>
          综合平时分　<b>{g.finalRegularScore}</b>
        </span>
      </div>
      <div className="pg-split">
        <section className="pg-scroll">
          <div className="pg-row">
            <h2>成绩构成</h2>
            <Rules />
          </div>
          <GradeTable g={g} />
        </section>
        <aside className="pg-column">
          <div className="pg-row">
            <h2>近期表现</h2>
            <button onClick={() => set('records')}>
              全部记录 <ArrowUpRight size={16} />
            </button>
          </div>
          <div className="pg-scroll">
            <ActivityList rows={rows.slice(0, 5)} click={detail} />
          </div>
        </aside>
      </div>
      <footer>
        {sent && <small role="status">{sent}</small>}
        <button className="pg-link" onClick={() => set('reminder')}>
          <Send />
          发送提醒
        </button>
        <button
          className="pg-link"
          onClick={() => ask('请分析' + s.name + '的四项成绩和薄弱点，给出教学建议。')}
        >
          <Rabbit />
          问小铃
        </button>
        <button className="cu-btn main" onClick={() => target(s)}>
          定向巩固 <ArrowRight />
        </button>
      </footer>
      {dialog === 'reminder' && (
        <WindowPane title="发送提醒" close={() => set(null)}>
          <h3>
            {s.name}　{cls.name}
          </h3>
          {pending.length ? (
            <>
              <p>提醒学生完成尚未提交的作业</p>
              <Select
                label="选择作业"
                options={pending.map((p) => [p.id, p.title])}
                value={pkg}
                change={change}
              />
              <p>截止时间　{task?.deadline}</p>
              <footer>
                <button className="cu-btn" onClick={() => set(null)}>
                  取消
                </button>
                <button
                  disabled={!task}
                  className="cu-btn main"
                  onClick={() => {
                    nudge(s.id, task?.title);
                    done('已发送提醒');
                    set(null);
                  }}
                >
                  确认发送
                </button>
              </footer>
            </>
          ) : (
            <p>没有待提交的作业</p>
          )}
        </WindowPane>
      )}
      {dialog === 'records' && (
        <WindowPane side title={s.name + ' · 表现记录'} close={() => set(null)}>
          <Tabs tab={tab} choose={choose} labels={['全部', '课堂互动', '作业与测试']} />
          <div className="pg-scroll">
            <ActivityList rows={filtered} click={detail} />
          </div>
        </WindowPane>
      )}
      {recent && (
        <WindowPane title={recent.title} close={() => select(undefined)}>
          <small>{recent.date}</small>
          <blockquote>{recent.detail}</blockquote>
        </WindowPane>
      )}
    </>
  );
}
