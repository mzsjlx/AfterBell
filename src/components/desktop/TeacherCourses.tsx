import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Folder,
  MapPin,
  NotebookPen,
  Users,
} from 'lucide-react';
import type { AppState, ClassGroup, LiveClassActions, StudentProfile } from '../../types';
import { computeStudentGradeBreakdown } from '../../data/rosterGenerator';
import { sharedWith } from '../../services/materialLibrary';
import type { TeacherHomeView } from '../mobile/TeacherHomeFlow';
import { TeacherClassMembersAndGradesView } from '../mobile/TeacherClassGradesAndRecaps';
import { Empty, Find, matches, Trail, usePager } from './CourseUI';
import { TeacherLibrary, type LibraryActions } from './TeacherLibrary';

type Props = LibraryActions & {
  state: AppState;
  view: TeacherHomeView;
  open: (view: TeacherHomeView) => void;
  back: () => void;
  root: () => void;
  replace: (view: TeacherHomeView) => void;
  liveActions: LiveClassActions;
  nudge: (id: string, context?: string) => void;
};
const pending = (state: AppState, id: string) =>
  (state.taskPackages || [])
    .filter((p) => p.classId === id)
    .reduce(
      (sum, p) => sum + (p.classSubmissions || []).filter((s) => s.reviewStatus === 'needs_teacher').length,
      0
    );
const when = (cls: ClassGroup) => {
  const [at, ...parts] = cls.nextLesson.split(/\s*·\s*/);
  const [date, clock] = at.split(' ');
  const day = /^\d{4}-\d\d-\d\d$/.test(date)
    ? new Date(date + 'T12:00:00').toLocaleDateString('zh-CN', {
        month: 'long',
        day: 'numeric',
        weekday: 'short',
      })
    : date;
  return { day, time: clock || '待定', topic: parts.join(' · ') };
};

export function TeacherCourses(props: Props) {
  const { view, state, back, root, open, ask, nudge } = props;
  const cls = 'classId' in view && state.classes.find((c) => c.id === view.classId);
  if (view.level === 'courses') return <TeachingPlan {...props} />;
  if (view.level === 'materials') return <TeacherLibrary {...props} initialId={view.initialMaterialId} />;
  if (!cls) return <Empty text="未找到班级" reset={root} />;
  if (view.level === 'class_materials') return <TeacherLibrary {...props} cls={cls} key={cls.id} />;
  if (view.level === 'class_members') {
    const target = (st: StudentProfile) => {
      const file = state.resources.find((r) => st.wrongKpIds.includes(r.kpId)) || state.resources[0];
      if (file)
        open({
          level: 'quiz_setup',
          classId: cls.id,
          ids: [file.id],
          origin: 'lesson_post',
          note: '针对 ' + st.name + ' 等同学的薄弱点定向巩固',
        });
      else open({ level: 'class_materials', classId: cls.id });
    };
    return (
      <>
        <Trail back={back} items={[['我的课程', root], [cls.name, back], ['班级成员']]} />
        <TeacherClassMembersAndGradesView
          desktopTable
          framed={false}
          cls={cls}
          courseTitle={state.opsConfig.courseTitle}
          semester={state.opsConfig.semester}
          teacherName={state.opsConfig.teacherName}
          students={state.students.filter((s) => s.classId === cls.id)}
          packages={(state.taskPackages || []).filter((p) => p.classId === cls.id)}
          onBack={back}
          onAskAssistant={ask}
          onTriggerNudge={nudge}
          onOpenTargetedQuiz={target}
        />
      </>
    );
  }
  return <ClassHub {...props} cls={cls} />;
}

function TeachingPlan({ state, open }: Props) {
  const [q, search] = useState('');
  const { opsConfig: ops } = state;
  const rows = state.classes
    .filter((c) => matches(q, c.name, c.nextLesson, c.room, ops.courseTitle, ops.teacherName))
    .sort((a, b) => a.nextLesson.localeCompare(b.nextLesson));
  const { items, controls, go } = usePager(rows, 6);
  const sizes = new Map<string, number>();
  state.students.forEach((s) => sizes.set(s.classId, (sizes.get(s.classId) || 0) + 1));
  return (
    <>
      <header className="cu-head">
        <h1>我的课程</h1>
        <small>{ops.semester}</small>
        <Find
          label="搜索课程或班级"
          value={q}
          change={(v) => {
            search(v);
            go(0);
          }}
        />
      </header>
      <div className="cu-plan">
        <section>
          <div className="cu-volume">
            <h2>{ops.courseTitle}</h2>
            <p>{ops.teacherName}</p>
          </div>
          <p>
            {state.classes.length} 个班级　 · 　
            {state.classes.reduce((sum, c) => sum + (sizes.get(c.id) || 0), 0)} 人
          </p>
        </section>
        <div className="cu-list">
          <div className="cu-section">
            <h2>授课安排</h2>
            <button onClick={() => open({ level: 'global_review_list' })}>
              全部批阅
              <ChevronRight />
            </button>
          </div>
          <div className="cu-scroll">
            {!items.length && (
              <Empty
                text={state.classes.length ? '未找到匹配班级' : '暂无授课班级'}
                reset={q ? () => search('') : undefined}
              />
            )}
            {items.map((c, i) => {
              const { day, time, topic } = when(c),
                count = pending(state, c.id);
              const live = state.liveSession?.active && state.liveSession.classId === c.id;
              return (
                <div key={c.id}>
                  {(!i || when(items[i - 1]).day !== day) && <h3 className="cu-day">{day}</h3>}
                  <button className="cu-class" onClick={() => open({ level: 'class_hub', classId: c.id })}>
                    <time>{time}</time>
                    <span>
                      <strong title={c.name}>{c.name}</strong>
                      <small>{topic}</small>
                      <small>
                        {c.room}　·　{sizes.get(c.id) || 0} 人
                      </small>
                    </span>
                    <em>{live ? '授课中' : count ? count + ' 份待过目' : ''}</em>
                    <ChevronRight />
                  </button>
                </div>
              );
            })}
          </div>
          {controls}
        </div>
      </div>
    </>
  );
}

function ClassHub({ state, cls, back, root, open, replace, liveActions }: Props & { cls: ClassGroup }) {
  const id = cls.id,
    live = state.liveSession?.active ? state.liveSession : null;
  const students = state.students.filter((s) => s.classId === id);
  const scores = students.map((s) => computeStudentGradeBreakdown(s).finalRegularScore);
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const completion = students.length
    ? Math.round(students.reduce((n, s) => n + s.taskCompletionRate, 0) / students.length)
    : null;
  const histogram = [0, 60, 70, 80, 90].map(
    (v, i) => scores.filter((s) => s >= v && s < [60, 70, 80, 90, 101][i]).length
  );
  const packages = (state.taskPackages || []).filter((p) => p.classId === id);
  const waiting = pending(state, id);
  const graded = packages.reduce((n, p) => n + (p.classSubmissions || []).length, 0) - waiting;
  const lesson = when(cls);
  const go = (
    level: 'class_analytics' | 'class_members' | 'class_review_list' | 'class_materials' | 'class_recaps'
  ) => open({ level, classId: id });
  return (
    <>
      <Trail back={back} items={[['我的课程', root], [state.opsConfig.courseTitle, root], ['班级主页']]}>
        <select
          aria-label="切换班级"
          value={id}
          onChange={(e) => replace({ level: 'class_hub', classId: e.target.value })}
        >
          {state.classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Trail>
      <div className="cu-scroll">
        <section className="cu-scene cu-classroom">
          <div>
            <h1>{cls.name}</h1>
            <p>
              {state.opsConfig.courseTitle}　·　{lesson.topic}
            </p>
            <p>
              <CalendarDays />
              {lesson.day} {lesson.time}　<MapPin />
              {cls.room}
            </p>
            <button
              className="cu-btn main"
              onClick={() => {
                if (!live) liveActions.startClass(id);
                open({ level: 'class_live', classId: live?.classId || id });
              }}
            >
              {live ? (live.classId === id ? '回到课堂' : '返回授课班级') : '开始上课'}
              <ArrowRight />
            </button>
          </div>
        </section>
        <div className="cu-columns">
          <section>
            <div className="cu-section">
              <h2>班级事务</h2>
            </div>
            <button className="cu-link" onClick={() => go('class_review_list')}>
              <NotebookPen />
              <span>
                作业与批阅
                <small>
                  {packages.length} 项作业　·　已批 {graded} 份
                </small>
              </span>
              {waiting > 0 && <em>{waiting} 份待过目</em>}
              <ChevronRight />
            </button>
            <button className="cu-link" onClick={() => go('class_materials')}>
              <Folder />
              课程资料<small>{state.resources.filter((r) => sharedWith(r, 'class', id)).length} 份</small>
              <ChevronRight />
            </button>
            <button className="cu-link" onClick={() => go('class_recaps')}>
              <BookOpen />
              课堂复盘<small>{(state.lessonRecaps || []).filter((r) => r.classId === id).length} 讲</small>
              <ChevronRight />
            </button>
            <button className="cu-link" onClick={() => go('class_members')}>
              <Users />
              班级成员<small>{students.length} 人</small>
              <ChevronRight />
            </button>
          </section>
          <section>
            <div className="cu-section">
              <h2>班级数据</h2>
              <button onClick={() => go('class_analytics')}>
                查看详情
                <ChevronRight />
              </button>
            </div>
            <div className="cu-metrics">
              <span>
                <b>{avg ?? '—'}</b>平时均分
              </span>
              <span>
                <b>{completion === null ? '—' : completion + '%'}</b>作业完成率
              </span>
            </div>
            <h3 className="cu-divider">平时分布</h3>
            <div className="cu-chart">
              {histogram.map((n, i) => (
                <div key={i}>
                  {n}
                  <i style={{ height: Math.max(2, (82 * n) / Math.max(1, ...histogram)) + '%' }} />
                  <small>{['<60', '60–69', '70–79', '80–89', '90+'][i]}</small>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
