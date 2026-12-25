import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronRight,
  FileText,
  Folder,
  GraduationCap,
  LibraryBig,
  List,
  ListTree,
  NotebookPen,
  Rabbit,
} from 'lucide-react';
import {
  getStudentCourses,
  resolveStudentPkgStatus,
  type StudentHomeView,
  type useStudentShelf,
} from '../mobile/StudentHomeFlow';
import type { AppState, StudentProfile, ResourceFile } from '../../types';
import { computeStudentGradeBreakdown } from '../../data/rosterGenerator';
import { materialFormat } from '../../services/materialLibrary';
import { Cover, Empty, Find, matches, Trail, usePager, WindowPane, DownloadButton } from './CourseUI';
import { usePreferences } from '../../preferences';

type Props = {
  view: StudentHomeView;
  state: AppState;
  student: StudentProfile;
  shelf: ReturnType<typeof useStudentShelf>;
  back: () => void;
  open: (view: StudentHomeView) => void;
  replace: (view: StudentHomeView) => void;
  root: () => void;
  ask: (text: string) => void;
  research: () => void;
};
type Courses = ReturnType<typeof getStudentCourses>;
type Course = Courses[number];

export function StudentCourses(props: Props) {
  const { state, student, view } = props;
  const courses = getStudentCourses(state, student);
  if (view.level === 'courses') return <Catalog {...props} courses={courses} />;
  const course = 'courseId' in view && courses.find((c) => c.id === view.courseId);
  if (!course) return <Empty text="未找到课程" reset={props.root} />;
  if (view.level === 'course_detail')
    return <Details {...props} courses={courses} course={course} key={course.id} />;
  if (view.level === 'course_materials')
    return <Library {...props} course={course} initialId={view.initialMaterialId} key={course.id} />;
  return null;
}

function Catalog({ state, open, courses }: Props & { courses: Courses }) {
  const [q, search] = useState('');
  const [time, setTime] = useState(false);
  const filtered = courses.filter((c) => matches(q, c.title, c.teacher, c.chapter, c.room));
  if (time) filtered.sort((a, b) => a.time.localeCompare(b.time));
  const { go, items, controls } = usePager(filtered, 8);
  const live = state.liveSession?.active;
  return (
    <>
      <header className="cu-head">
        <h1>我的课程</h1>
        <small>{filtered.length} 门</small>
        <Find
          label="搜索课程或老师"
          value={q}
          change={(v) => {
            go(0);
            search(v);
          }}
        />
      </header>
      <div className="cu-bar">
        <div className="pc-tabs">
          <button aria-pressed={!time} onClick={() => setTime(false)}>
            <LibraryBig />
            书架
          </button>
          <button aria-pressed={time} onClick={() => setTime(true)}>
            <CalendarDays />
            课表
          </button>
        </div>
        <small className="cu-end">{state.opsConfig.semester}</small>
        {live && (
          <button className="cu-btn main" onClick={() => open({ level: 'live_class' })}>
            进入课堂
          </button>
        )}
      </div>
      <div className="cu-scroll">
        {!items.length && <Empty text="没有匹配的课程" reset={() => search('')} />}
        {time ? (
          <div className="cu-schedule">
            {items.map((c) => (
              <button key={c.id} onClick={() => open({ level: 'course_detail', courseId: c.id })}>
                <time>{c.time}</time>
                <span>
                  <strong>{c.title}</strong>
                  <small>{c.chapter}</small>
                </span>
                <span>{c.teacher}</span>
                <span>{c.room}</span>
                <ChevronRight />
              </button>
            ))}
          </div>
        ) : (
          [items.slice(0, 4), items.slice(4)].map((row, i) =>
            row.length ? (
              <div className="cu-shelf" key={i}>
                {row.map((c) => (
                  <button
                    key={c.id}
                    aria-label={c.title + ' · ' + c.teacher + ' · ' + c.progress + '%'}
                    onClick={() => open({ level: 'course_detail', courseId: c.id })}
                  >
                    <Cover name={c.title} index={courses.indexOf(c)} sub={c.teacher} />
                    <span>
                      {live && c.isPrimaryCircuitCourse ? '正在上课' : c.room}
                      <b>{c.progress}%</b>
                    </span>
                  </button>
                ))}
              </div>
            ) : null
          )
        )}
      </div>
      {controls}
    </>
  );
}

function Details({
  state,
  student,
  course: c,
  courses,
  back,
  open,
  root,
  replace,
  shelf,
  research,
}: Props & { courses: Courses; course: Course }) {
  const [lesson, showLesson] = useState(false);
  const primary = c.isPrimaryCircuitCourse;
  const cls = state.classes.find((x) => x.id === student.classId);
  const session = primary && state.liveSession?.active ? state.liveSession : null;
  const resources = primary ? state.resources : [];
  const recent = shelf.recentRead.map((id) => resources.find((r) => r.id === id)).find(Boolean);
  const lead = recent || resources[0];
  const tasks = primary
    ? (state.taskPackages || []).filter((p) => !p.classId || p.classId === student.classId)
    : [];
  const pending = tasks.filter((p) => resolveStudentPkgStatus(p, student.id).stage === 'pending');
  const summaries = primary
    ? (state.lessonRecaps || []).filter((r) => !r.classId || r.classId === student.classId)
    : [];
  const grade = computeStudentGradeBreakdown(student);
  const courseId = c.id;
  const files = (id?: string) => open({ level: 'course_materials', courseId, initialMaterialId: id });
  const work = () => open({ level: 'course_tasks', courseId });
  return (
    <>
      <Trail back={back} items={[['我的课程', root], [c.title]]}>
        <select
          aria-label="切换课程"
          value={courseId}
          onChange={(e) => replace({ level: 'course_detail', courseId: e.target.value })}
        >
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.title}
            </option>
          ))}
        </select>
      </Trail>
      <div className="cu-scroll">
        <section className="cu-scene cu-study">
          <div>
            <p>
              {c.title}
              {primary && cls && '　·　' + cls.name}
            </p>
            <h1>{session?.lessonTitle || c.chapter}</h1>
            <p>
              {c.teacher}　·　{c.time}　·　{session?.room || c.room}
            </p>
            <button
              className="cu-btn main"
              onClick={() => (primary ? open({ level: 'live_class' }) : showLesson(true))}
            >
              {session ? '进入实时课堂' : primary ? '进入课堂' : '本节安排'}
              <ArrowRight />
            </button>
          </div>
        </section>
        <div className="cu-columns">
          <section>
            <div className="cu-section">
              <h2>{recent ? '继续学习' : '课程资料'}</h2>
              <button onClick={() => files()}>
                全部资料
                <ChevronRight />
              </button>
            </div>
            {lead ? (
              <button className="cu-lead" onClick={() => files(lead.id)}>
                <Cover name={lead.chapter} />
                <span>
                  <strong>{lead.name}</strong>
                  <small>
                    {materialFormat(lead)}　·　{lead.lessonTitle || lead.chapter}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ) : (
              <p className="cu-muted">暂无资料</p>
            )}
            <div className="cu-section">
              <h2>本课练习</h2>
              {pending.length > 0 && <em>{pending.length} 项待做</em>}
              <button onClick={work}>
                全部练习
                <ChevronRight />
              </button>
            </div>
            {Array.from(new Set([...pending, ...tasks]))
              .slice(0, 2)
              .map((t) => (
                <button
                  className="cu-link"
                  key={t.id}
                  onClick={() => open({ level: 'task_detail', packageId: t.id })}
                >
                  <NotebookPen />
                  <span>
                    {t.title}
                    <small>
                      {t.questions.length} 题　·　{pending.includes(t) ? t.deadline + ' 截止' : '查看作答'}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
            {!tasks.length && <p className="cu-muted">暂无练习</p>}
          </section>
          <section>
            <div className="cu-section">
              <h2>学习档案</h2>
              <small>课程进度 {c.progress}%</small>
            </div>
            <button className="cu-link" onClick={() => files()}>
              <Folder />
              课程资料<small>{resources.length} 份</small>
              <ChevronRight />
            </button>
            <button className="cu-link" onClick={() => open({ level: 'lesson_summaries', courseId })}>
              <BookOpen />
              往期小结<small>{summaries.length} 讲</small>
              <ChevronRight />
            </button>
            <button className="cu-link" onClick={() => open({ level: 'course_analytics', courseId })}>
              <ChartNoAxesColumn />
              平时分与学情<small>{primary ? grade.finalRegularScore + ' 分' : c.progress + '%'}</small>
              <ChevronRight />
            </button>
            {primary && (
              <button className="cu-link" onClick={research}>
                <GraduationCap />
                研学实践<small>实验工坊与同问</small>
                <ChevronRight />
              </button>
            )}
          </section>
        </div>
      </div>
      {lesson && (
        <WindowPane title={c.title} close={() => showLesson(false)}>
          <h3>{c.chapter}</h3>
          <p>暂未开课</p>
          <p>
            {c.time}　·　{c.room}
          </p>
          <footer>
            <button className="cu-btn" onClick={() => showLesson(false)}>
              返回课程
            </button>
            <button
              className="cu-btn main"
              onClick={() => {
                showLesson(false);
                open({ level: 'live_class' });
              }}
            >
              进入{state.opsConfig.courseTitle}课堂
            </button>
          </footer>
        </WindowPane>
      )}
    </>
  );
}

function Library({
  course,
  initialId,
  student,
  shelf,
  state,
  back,
  root,
  open,
  ask,
}: Props & { course: Course; initialId?: string }) {
  const { theme } = usePreferences();
  const files = course.isPrimaryCircuitCourse ? state.resources : [];
  const [filter, setFilter] = useState('全部资料');
  const [query, setQuery] = useState('');
  const [chapter, setChapter] = useState('');
  const [desc, setDesc] = useState(true);
  const [groups, setGroups] = useState(false);
  const [id, setId] = useState(initialId || '');
  const [preview, setPreview] = useState(theme === 'sunny' || !!initialId);
  const { stuBookmarkedIds: stars, setStuBookmarkedIds, recentRead, setRecentRead, setStuReadIds } = shelf;
  const book = (key: string) => setStuBookmarkedIds((prev) => ({ ...prev, [key]: !prev[key] }));
  const chapters = Array.from(new Set(files.map((r) => r.chapter))).filter(Boolean);
  const sorted = [...files].sort((a, b) => (desc ? -1 : 1) * a.uploadedAt.localeCompare(b.uploadedAt));
  const rows = sorted.filter((r) => {
    if (chapter && chapter !== r.chapter) return false;
    const group = r.materialGroup || '课堂课件';
    if (filter === '已收藏' && !stars[r.id]) return false;
    if (filter === '课件讲义' && !['课堂课件', '平时补充', '拓展阅读'].includes(group)) return false;
    if (filter === '习题参考' && !['习题试卷', '参考答案', '实验指导'].includes(group)) return false;
    return matches(query, r.name, r.chapter, r.lessonTitle);
  });
  const { items, controls, go, page } = usePager(
    rows,
    8,
    rows.findIndex((r) => r.id === initialId)
  );
  const selected = items.find((r) => r.id === id) || items[0];
  const tasks = (state.taskPackages || []).filter(
    (p) =>
      selected &&
      (!p.classId || p.classId === student.classId) &&
      (p.sourceMaterialIds?.includes(selected.id) ?? (p.sourceMaterialName === selected.name || p.sourceMaterialNames?.includes(selected.name)))
  );
  const recent = recentRead
    .map((key) => files.find((f) => f.id === key))
    .filter((r) => !!r)
    .slice(0, 2);
  const readingId = preview && selected?.id === id ? id : '';
  useEffect(() => {
    if (!readingId) return;
    setRecentRead((prev) => [readingId, ...prev.filter((key) => key !== readingId)]);
    setStuReadIds((prev) => ({ ...prev, [readingId]: true }));
  }, [readingId, setRecentRead, setStuReadIds]);
  function choose(r: ResourceFile) {
    setId(r.id);
    setPreview(true);
  }
  function reset() {
    go(0);
    setId('');
  }
  const openGroups = new Map<string, ResourceFile[]>();
  for (const r of items) {
    const key = groups ? r.lessonTitle || r.chapter : '';
    openGroups.set(key, [...(openGroups.get(key) || []), r]);
  }
  return (
    <>
      <Trail back={back} items={[['我的课程', root], [course.title, back], ['课程资料']]}>
        <Find
          label="搜索资料或章节"
          value={query}
          change={(v) => {
            setQuery(v);
            reset();
          }}
        />
      </Trail>
      <header className="cu-head small">
        <h1>课程资料</h1>
        <small>{rows.length} 份</small>
      </header>
      {theme === 'studio' && !preview && !!recent.length && (
        <div className="cu-recent">
          {recent.map((r, i) => (
            <button
              className="cu-lead"
              key={r.id}
              onClick={() => {
                setFilter('全部资料');
                setChapter('');
                setQuery('');
                go(Math.floor(sorted.indexOf(r) / 8));
                choose(r);
              }}
            >
              <Cover name={r.chapter} index={i} />
              <span>
                <small>最近阅读</small>
                <strong>{r.name}</strong>
              </span>
              <ArrowRight />
            </button>
          ))}
        </div>
      )}
      <div className="cu-bar">
        <div className="cu-tabs">
          {['全部资料', '课件讲义', '习题参考', '已收藏'].map((name) => (
            <button
              key={name}
              aria-pressed={filter === name}
              onClick={() => {
                setFilter(name);
                reset();
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <select
          className="cu-end"
          aria-label="筛选章节"
          value={chapter}
          onChange={(e) => {
            setChapter(e.target.value);
            reset();
          }}
        >
          <option value="">全部章节</option>
          {chapters.map((ch) => (
            <option key={ch}>{ch}</option>
          ))}
        </select>
        <button
          className="cu-icon"
          aria-label="切换目录和列表"
          title="切换目录和列表"
          aria-pressed={groups}
          onClick={() => setGroups(!groups)}
        >
          {groups ? <List /> : <ListTree />}
        </button>
      </div>
      {!items.length ? (
        <Empty
          text={files.length ? '没有匹配的资料' : '暂无课程资料'}
          reset={
            files.length
              ? () => {
                  setQuery('');
                  setFilter('全部资料');
                  setChapter('');
                  reset();
                }
              : undefined
          }
        />
      ) : (
        <div className={'cu-split' + (preview ? '' : ' full')}>
          <div className="cu-list cu-reading">
            <div className="cu-tabletop">
              <span>资料名称</span>
              {!preview && (
                <>
                  <span>章节</span>
                  <span>大小</span>
                </>
              )}
              <button
                onClick={() => {
                  setDesc(!desc);
                  reset();
                }}
              >
                更新时间 {desc ? '↓' : '↑'}
              </button>
            </div>
            <div className="cu-scroll" key={page}>
              {Array.from(openGroups, ([key, group]) => (
                <div key={key}>
                  {key && <h3 className="cu-divider">{key}</h3>}
                  {group.map((r) => (
                    <div className="cu-file" key={r.id} data-active={preview && r.id === selected?.id}>
                      <button onClick={() => choose(r)}>
                        <FileText />
                        <span title={r.name}>{r.name}</span>
                        {!preview && (
                          <>
                            <small title={r.chapter}>{r.chapter}</small>
                            <small>{r.sizeLabel}</small>
                          </>
                        )}
                        <time>{r.uploadedAt}</time>
                      </button>
                      <button
                        className="cu-icon"
                        aria-pressed={!!stars[r.id]}
                        aria-label={'收藏 ' + r.name}
                        onClick={() => book(r.id)}
                      >
                        <Bookmark fill={stars[r.id] ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            {controls}
          </div>
          {preview && selected && (
            <section className="cu-side">
              <div className="cu-scroll" key={selected.id}>
                <Cover name={selected.name} sub={selected.chapter} index={files.indexOf(selected)} />
                <div className="cu-section">
                  <h3>{selected.name}</h3>
                  <button
                    className="cu-icon"
                    aria-label="收藏当前资料"
                    aria-pressed={!!stars[selected.id]}
                    onClick={() => book(selected.id)}
                  >
                    <Bookmark fill={stars[selected.id] ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <small>
                  {materialFormat(selected)}　·　{selected.sizeLabel}　·　
                  {selected.materialGroup || '课堂课件'}
                </small>
                <h3 className="cu-divider">内容摘要</h3>
                <p>{selected.summary}</p>
                {!!tasks.length && <h3 className="cu-divider">关联练习</h3>}
                {tasks.map((p) => (
                  <button
                    className="cu-link"
                    key={p.id}
                    onClick={() => open({ level: 'task_detail', packageId: p.id })}
                  >
                    <NotebookPen />
                    <span>{p.title}</span>
                    <ChevronRight />
                  </button>
                ))}
              </div>
              <footer>
                <button
                  className="cu-icon"
                  title="收起详情"
                  aria-label="收起详情"
                  onClick={() => setPreview(false)}
                >
                  <List />
                </button>
                <DownloadButton file={selected} />
                <button
                  className="cu-btn main"
                  onClick={() => ask('帮我讲讲《' + selected.name + '》的重点内容')}
                >
                  <Rabbit />
                  小铃导读
                </button>
              </footer>
            </section>
          )}
        </div>
      )}
    </>
  );
}
