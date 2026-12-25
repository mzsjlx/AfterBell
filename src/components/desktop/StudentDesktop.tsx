import { useState } from 'react';
import { lectures } from '../../services/progress';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  LibraryBig,
  SquarePen,
} from 'lucide-react';
import { usePreferences } from '../../preferences';
import type { AppState, StudentProfile } from '../../types';
import { getStudentCourses, resolveStudentPkgStatus, type StudentHomeView } from '../mobile/StudentHomeFlow';
import { DesktopShell, HeroArt, type ShellActions, type NavItem } from './DesktopShell';

type Courses = ReturnType<typeof getStudentCourses>;
type Open = (view: StudentHomeView) => void;

function dayKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}
function clock(text: string) {
  return text.match(/\b\d{1,2}:\d{2}\b/)?.[0] || '待定';
}
function Agenda({ courses, open, showAll }: { courses: Courses; open: Open; showAll: () => void }) {
  const { theme } = usePreferences();
  const [selected, setSelected] = useState(() => {
    const today = dayKey(new Date());
    return courses.some((c) => c.time.startsWith(today))
      ? today
      : courses[0].time.match(/^\d{4}-\d\d-\d\d/)?.[0] || today;
  });
  const date = new Date(selected + 'T12:00:00');
  const offset = (date.getDay() + 6) % 7;
  const shift = (days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  const lessons = courses
    .filter((c) => c.time.startsWith(selected))
    .sort((a, b) => a.time.localeCompare(b.time));
  const today = selected === dayKey(new Date());
  const label = date.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' });
  return (
    <section className="pc-card pc-agenda">
      <div className="pc-heading">
        <h2>
          <button title="完整课表" onClick={showAll}>
            {today ? '今日课表' : '课程日历'}
            {theme === 'studio' && <ChevronRight size={19} />}
          </button>
        </h2>
        {theme === 'sunny' && (
          <time>
            <CalendarDays size={19} />
            {label}
          </time>
        )}
      </div>
      {theme === 'sunny' ? (
        <div className="pc-week">
          <button aria-label="上一周" onClick={() => setSelected(dayKey(shift(-7)))}>
            <ChevronLeft size={16} />
          </button>
          {Array.from('一二三四五六日', (day, i) => {
            const d = shift(i - offset);
            const key = dayKey(d);
            return (
              <button
                key={key}
                aria-label={key}
                aria-pressed={selected === key}
                onClick={() => setSelected(key)}
              >
                {day}
                <b>{d.getDate()}</b>
              </button>
            );
          })}
          <button aria-label="下一周" onClick={() => setSelected(dayKey(shift(7)))}>
            <ChevronRight size={16} />
          </button>
        </div>
      ) : (
        <time>{label}</time>
      )}
      <div className="pc-timeline">
        {!lessons.length && <p>当天没有排课</p>}
        {lessons.map((c) => (
          <button key={c.id} onClick={() => open({ level: 'course_detail', courseId: c.id })}>
            <time>{clock(c.time)}</time>
            <strong>{c.title}</strong>
            <span>{c.room}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function CourseShelf({
  courses,
  open,
  list,
  setList,
}: {
  courses: Courses;
  open: Open;
  list: boolean;
  setList: (value: boolean) => void;
}) {
  const { theme } = usePreferences();
  const studio = theme === 'studio';
  return (
    <section className="pc-card pc-shelf">
      <div className="pc-heading">
        <h2>
          <button onClick={() => open({ level: 'courses' })}>我的课程</button>
        </h2>
        <div className="pc-tabs">
          <button aria-label="书架" title="书架" aria-pressed={!list} onClick={() => setList(false)}>
            <LibraryBig />
            {!studio && '书架'}
          </button>
          <button aria-label="课表" title="课表" aria-pressed={list} onClick={() => setList(true)}>
            <CalendarDays />
            {!studio && '课表'}
          </button>
        </div>
      </div>
      <div className={list || studio ? 'pc-course-list' : 'pc-books'}>
        {(list ? [...courses].sort((a, b) => a.time.localeCompare(b.time)) : courses).map((c) => (
          <button key={c.id} onClick={() => open({ level: 'course_detail', courseId: c.id })}>
            <div className={'pc-cover pc-cover-' + (courses.indexOf(c) % 4)}>
              {!list && !studio && <strong>{c.title}</strong>}
              <svg viewBox="0 0 140 130" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0 80Q44 68 68 40T140 10V130H0Z" fill="currentColor" opacity=".24" />
                <path d="M0 52C52 42 78 96 140 23V130H0Z" fill="currentColor" opacity=".29" />
                <path d="M0 110Q60 86 85 67T140 66V130H0Z" fill="currentColor" opacity=".38" />
                <path
                  d={
                    [
                      'M0 108H36V96H64V66H140',
                      'M0 84Q18 118 37 56T79 44T116 74T140 60',
                      'M0 100H38V70H60V92H84V66H140',
                      'M9 130Q14 40 140 19',
                    ][courses.indexOf(c) % 4]
                  }
                  fill="none"
                  stroke="white"
                  strokeWidth="1.5"
                />
              </svg>
            </div>
            {(list || studio) && (
              <>
                <span>
                  <strong>{c.title}</strong>
                  {list && (
                    <small>
                      {c.time} · {c.room}
                    </small>
                  )}
                </span>
                <ChevronRight size={17} />
              </>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}

export function StudentDesktop({
  state,
  student,
  open,
  research,
  ...actions
}: ShellActions & {
  state: AppState;
  student: StudentProfile;
  open: Open;
  research: () => void;
}) {
  const { theme } = usePreferences();
  const [list, setList] = useState(false);
  const [slide, setSlide] = useState(0);
  const courses = getStudentCourses(state, student);
  const course = courses[0];
  const tasks = (state.taskPackages || []).filter((p) => !p.classId || p.classId === student.classId);
  const recaps = lectures(state, student.classId);
  const activity = tasks.map((p) => ({ p, ...resolveStudentPkgStatus(p, student.id) }));
  const pending = activity.filter((a) => a.stage === 'pending');
  const latest = [
    ...new Set([
      pending[0],
      activity.find((a) => a.stage === 'ungraded'),
      activity.find((a) => a.stage === 'graded'),
      ...activity,
    ]),
  ]
    .filter((a) => a !== undefined)
    .slice(0, 3);
  const live = state.liveSession?.active ? state.liveSession : null;
  const lessonDate = course.time.match(/^(\d{4})-(\d\d)-(\d\d)/);
  const scheduleHint =
    lessonDate && lessonDate[0] < dayKey(new Date()) ? lessonDate[2] + '月' + lessonDate[3] + '日' : '下节课';
  const homework = () => open({ level: 'homework' });
  const summary = () => open({ level: 'lesson_summaries' });
  const menu: NavItem[] = [
    { label: '我的课程', icon: GraduationCap, action: () => open({ level: 'courses' }) },
    { label: '我的作业', icon: SquarePen, action: homework },
    { label: '往期小结', icon: BookOpen, action: summary },
    {
      label: '我的学情',
      icon: ChartNoAxesColumn,
      action: () => open({ level: 'course_analytics', courseId: course.id }),
    },
  ];
  const entries = [
    ...courses.map((c) => ({
      kind: '课程',
      label: c.title,
      action: () => open({ level: 'course_detail', courseId: c.id }),
    })),
    ...tasks.map((p) => ({
      kind: p.category,
      label: p.title,
      action: () => open({ level: 'task_detail', packageId: p.id }),
    })),
    ...state.resources.map((r) => ({
      kind: '资料',
      label: r.name,
      action: () => open({ level: 'course_materials', courseId: course.id, initialMaterialId: r.id }),
    })),
    ...recaps.map((r) => ({
      kind: '小结',
      label: r.lessonTitle,
      action: () => open({ level: 'lesson_summary_detail', recapId: r.id }),
    })),
    { label: '课堂签到', action: () => open({ level: 'live_class' }) },
    { label: '课程资料', action: () => open({ level: 'course_materials', courseId: course.id }) },
    { label: '研学实践 · 实验工坊与同问广场', action: research },
  ];
  const slides = [
    {
      title: live?.courseName || course.title,
      hint: live
        ? live.presentIds.includes(student.id)
          ? '授课中 · 已签到'
          : '正在上课'
        : scheduleHint + '　' + clock(course.time),
      sub: [live?.lessonTitle || course.chapter, live?.room || course.room].join('　·　'),
      action: () => open({ level: 'live_class' }),
      button: live?.presentIds.includes(student.id) ? '回到课堂' : '进入课堂',
    },
    {
      title: '我的作业',
      hint: pending.length + ' 份未完成',
      sub: pending[0]?.p.title || '回看作业与批阅',
      action: homework,
      button: '查看作业',
    },
    {
      title: '往期小结',
      hint: recaps.length + ' 节课',
      sub: recaps[0]?.lessonTitle || course.title,
      action: summary,
      button: '查看小结',
    },
  ];
  const index = live || theme === 'studio' ? 0 : slide;
  const hero = slides[index];
  return (
    <DesktopShell role="student" name={student.name} menu={menu} entries={entries} {...actions}>
      <div className="pc-top">
        <section className="pc-hero">
          <HeroArt />
          <div className="pc-hero-copy">
            <p>{hero.hint}</p>
            <h2 title={hero.title}>{hero.title}</h2>
            <p title={hero.sub}>{hero.sub}</p>
            <button className="pc-cta" onClick={hero.action}>
              {hero.button}
              {theme === 'sunny' ? <ArrowRight /> : <ArrowUpRight />}
            </button>
          </div>
          {!live && theme === 'sunny' && (
            <div className="pc-dots">
              {slides.map((s, i) => (
                <button
                  key={i}
                  aria-label={'切换至' + s.title}
                  aria-pressed={index === i}
                  onClick={() => setSlide(i)}
                />
              ))}
            </div>
          )}
        </section>
        <Agenda courses={courses} open={open} showAll={() => setList(true)} />
      </div>
      <div className="pc-bottom">
        <CourseShelf courses={courses} open={open} list={list} setList={setList} />
        <section className="pc-card pc-activity">
          <div className="pc-heading">
            <h2>学习动态</h2>
            <button onClick={homework}>
              全部作业
              <ChevronRight />
            </button>
          </div>
          {!latest.length && <p>暂无作业</p>}
          {latest.map(({ p, stage, sub, finalScore }) => {
            const due = stage === 'pending';
            const date = (due ? p.deadline : sub?.submittedAt || p.submittedAt) || '';
            const match = date.match(/(\d{2})-(\d{2})\s+(\d\d:\d\d)/);
            const day = match ? match[1] + '.' + match[2] : '';
            const stamp = match ? match[3] : date;
            return (
              <button
                key={p.id}
                className={'pc-task' + (due ? ' due' : '')}
                onClick={() => open({ level: 'task_detail', packageId: p.id })}
              >
                {theme === 'studio' && day ? <time>{day}</time> : <CalendarDays />}
                <span>
                  <strong title={p.title}>{p.title}</strong>
                  <small>
                    {theme === 'sunny' ? day : p.category} · {stamp} {due ? '截止' : '提交'}
                  </small>
                </span>
                <b>
                  {due ? (
                    <>
                      {sub?.reviewStatus === 'needs_revision' ? '待订正' : '去完成'}
                      {theme === 'studio' ? <ArrowUpRight /> : <ChevronRight />}
                    </>
                  ) : stage === 'ungraded' ? (
                    '待批改'
                  ) : finalScore === null ? (
                    '已批改'
                  ) : (
                    (sub?.reviewStatus === 'ai_passed' ? '预评 ' : '') + finalScore + ' 分'
                  )}
                </b>
              </button>
            );
          })}
        </section>
      </div>
    </DesktopShell>
  );
}
