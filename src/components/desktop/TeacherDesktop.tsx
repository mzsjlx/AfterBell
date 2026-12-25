import { useState } from 'react';
import { lectures } from '../../services/progress';
import {
  ArrowRight,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronRight,
  FileText,
  FolderClosed,
  GraduationCap,
  MonitorPlay,
  SquarePen,
} from 'lucide-react';
import { usePreferences } from '../../preferences';
import type { AppState, LiveClassActions } from '../../types';
import type { TeacherHomeView } from '../mobile/TeacherHomeFlow';
import { ClassPicker, DesktopShell, HeroArt, type NavItem, type ShellActions } from './DesktopShell';

function schedule(value: string) {
  const [, day, time] = value.match(/(\d{4}-\d\d-\d\d)\s+(\d{1,2}:\d\d)/) || [];
  const date = day ? new Date(day + 'T12:00:00') : null;
  return {
    day: date ? date.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' }) : '待定',
    time: time || '待定',
    topic: value.split('·').slice(1).join('·').trim(),
  };
}

export function TeacherDesktop({
  state,
  open,
  liveActions,
  pending,
  ...actions
}: ShellActions & {
  state: AppState;
  open: (view: TeacherHomeView) => void;
  liveActions: LiveClassActions;
  pending: number;
}) {
  const { theme } = usePreferences();
  const [picked, setPicked] = useState('');
  const live = state.liveSession?.active ? state.liveSession : null;
  const classes = state.classes;
  const current = classes.find((c) => c.id === (live?.classId || picked)) || classes[0];
  const sizes = new Map<string, number>();
  for (const student of state.students) sizes.set(student.classId, (sizes.get(student.classId) || 0) + 1);
  const lesson = schedule(current?.nextLesson || '');
  const review = () => open({ level: 'global_review_list' });
  const courses = () => open({ level: 'courses' });
  const menu: NavItem[] = [
    { label: '我的课程', icon: GraduationCap, action: courses },
    { label: '我的资料', icon: FolderClosed, action: () => open({ level: 'materials' }) },
    { label: '作业批阅', icon: SquarePen, badge: pending, action: review },
    { label: '课堂复盘', icon: MonitorPlay, action: () => open({ level: 'class_recaps' }) },
    {
      label: '平时分台账',
      icon: ChartNoAxesColumn,
      action: () => (current ? open({ level: 'class_performance', classId: current.id }) : courses()),
    },
  ];
  const tasks = (state.taskPackages || [])
    .map((p) => {
      const subs = p.classSubmissions || [];
      return {
        p,
        submitted: subs.length,
        size: sizes.get(p.classId) || 0,
        count: subs.filter((s) => s.reviewStatus === 'needs_teacher').length,
        className: classes.find((c) => c.id === p.classId)?.name || p.className,
        action: () => open({ level: 'class_review_detail', classId: p.classId, packageId: p.id }),
      };
    })
    .sort((a, b) => Number(b.count > 0) - Number(a.count > 0));
  const entries = [
    { kind: '课程', label: state.opsConfig.courseTitle, action: courses },
    ...classes.map((c) => ({
      kind: '班级',
      label: c.name,
      action: () => open({ level: 'class_hub', classId: c.id }),
    })),
    ...tasks.map(({ p, action, className }) => ({
      kind: p.category,
      label: p.title + ' · ' + className,
      action,
    })),
    ...state.resources.map((r) => ({
      kind: '资料',
      label: r.name,
      action: () => open({ level: 'materials', initialMaterialId: r.id }),
    })),
    ...lectures(state).map((r) => ({
      kind: '复盘',
      label: r.lessonTitle + ' · ' + r.className,
      action: () => open({ level: 'class_recap_detail', recapId: r.id, classId: r.classId }),
    })),
  ];
  const enter = () => {
    if (!current) return;
    if (!live) liveActions.startClass(current.id);
    open({ level: 'class_live', classId: current.id });
  };
  const agenda = [...classes].sort((a, b) => a.nextLesson.localeCompare(b.nextLesson));
  const studio = theme === 'studio';
  return (
    <DesktopShell
      role="teacher"
      name={state.opsConfig.teacherName}
      menu={menu}
      entries={entries}
      {...actions}
    >
      <div className="pc-work">
        <section className="pc-hero">
          <HeroArt />
          <div className="pc-hero-copy">
            {current ? (
              <>
                <p>
                  {live ? '授课中' : lesson.time}　 ·　{state.opsConfig.courseTitle}
                </p>
                {live ? (
                  <h2>{current.name}</h2>
                ) : (
                  <ClassPicker current={current.id} options={classes} choose={setPicked} />
                )}
                <p>
                  {[live?.lessonTitle || lesson.topic, current.room, (sizes.get(current.id) || 0) + ' 人']
                    .filter(Boolean)
                    .join('　·　')}
                </p>
                <button className="pc-cta" onClick={enter}>
                  {live ? '回到课堂' : '开始上课'}
                  <ArrowRight />
                </button>
              </>
            ) : (
              <>
                <h2>暂无班级</h2>
                <button className="pc-cta" onClick={courses}>
                  我的课程
                  <ArrowRight />
                </button>
              </>
            )}
          </div>
        </section>
        <section className="pc-card pc-agenda">
          <div className="pc-heading">
            <h2>
              <button onClick={courses}>{studio && <CalendarDays />}近期课表</button>
            </h2>
          </div>
          <div className="pc-timeline">
            {!agenda.length && <p>暂无排课</p>}
            {agenda.map((c, i) => {
              const when = schedule(c.nextLesson);
              const group = !i || when.day !== schedule(agenda[i - 1].nextLesson).day;
              return (
                <div key={c.id}>
                  {group && <small>{when.day}</small>}
                  <button onClick={() => open({ level: 'class_hub', classId: c.id })}>
                    <time>{when.time}</time>
                    <strong title={c.name}>{c.name}</strong>
                    <span>{c.room}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
        <section className="pc-card pc-grading">
          <div className="pc-heading">
            <h2>批阅进度</h2>
            {pending > 0 && <strong>{pending} 份待过目</strong>}
            <button onClick={review}>
              全部批阅
              <ChevronRight />
            </button>
          </div>
          {!tasks.length && <p>暂无作业</p>}
          {!studio && !!tasks.length && (
            <div className="pc-table-head">
              <span>作业名称</span>
              <span>班级</span>
              <span>提交进度</span>
              <span>待过目</span>
              <span>截止时间</span>
            </div>
          )}
          {tasks.slice(0, 5).map(({ p, submitted, size, count, className, action }) => (
            <button key={p.id} className="pc-review" onClick={action}>
              {studio && <FileText />}
              <span>
                <strong title={p.title}>{p.title}</strong>
                {studio && (
                  <small>
                    {className}　·　{submitted}/{size} 已交
                  </small>
                )}
              </span>
              {!studio && (
                <>
                  <span title={className}>{className}</span>
                  <span>
                    {submitted}/{size}
                    <progress max={size || 1} value={submitted} />
                  </span>
                </>
              )}
              <b className={count ? 'due' : ''}>{count ? count + ' 份' : submitted ? '已批阅' : '待提交'}</b>
              {!studio && <time>{p.deadline.replace(/^\d{4}-(\d\d)-(\d\d)/, '$1月$2日')}</time>}
              <span className={count ? 'due' : ''}>
                {!studio && (count ? '去批阅' : '查看')}
                <ChevronRight />
              </span>
            </button>
          ))}
        </section>
      </div>
    </DesktopShell>
  );
}
