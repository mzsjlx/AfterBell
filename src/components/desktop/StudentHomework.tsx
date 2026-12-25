import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ImagePlus,
  Maximize2,
  Minimize2,
  PenLine,
  Rabbit,
} from 'lucide-react';
import type { AppState, StudentProfile, TaskPackage, TaskQuestion } from '../../types';
import {
  resolveStudentPkgStatus,
  isQuestionAnswered,
  checkObjectiveCorrect,
  getStudentCourses,
  type StudentHomeView,
} from '../mobile/StudentHomeFlow';
import { answerKey, promptsOf, countExtensions } from '../mobile/ExtensionNotebook';
import { Empty, Find, Trail, WindowPane, usePager, matches, DownloadButton } from './CourseUI';
import {
  numberOf,
  types,
  origin,
  KindFilter,
  Tabs,
  Prompt,
  Reference,
  Options,
  Photos,
  Picker,
  ReadAnswer,
  failure,
} from './PaperUI';

type Props = {
  view: StudentHomeView;
  state: AppState;
  student: StudentProfile;
  open: (v: StudentHomeView) => void;
  back: (n?: number) => void;
  root: () => void;
  replace: (v: StudentHomeView) => void;
  ask: (text: string) => void;
  save?: (pkgId: string, id: string, a: string | number) => void;
  photos?: (pkgId: string, id: string, a: string[]) => void;
  extend?: (pkgId: string, id: string, a: string) => void;
  submit?: (id: string) => boolean;
};
type PaperProps = Props & { pkg: TaskPackage };
const done = (pkg: TaskPackage, q: TaskQuestion) =>
  isQuestionAnswered(q, pkg.studentAnswers, pkg.studentAttachments);
const count = (pkg: TaskPackage) => pkg.questions.filter((q) => done(pkg, q)).length;
const firstEmpty = (pkg: TaskPackage) =>
  Math.max(
    0,
    pkg.questions.findIndex((q) => !done(pkg, q))
  );
const stageLabel = { pending: '待完成', graded: '已批改', ungraded: '待批改' };
function label(p: TaskPackage, id: string) {
  const st = resolveStudentPkgStatus(p, id);
  return st.sub?.reviewStatus === 'needs_revision'
    ? '待订正'
    : st.stage === 'graded' && st.finalScore !== null
      ? (st.sub?.reviewStatus === 'ai_passed' ? '预评 ' : '') + st.finalScore + ' 分'
      : stageLabel[st.stage];
}
function start(p: TaskPackage, i: number, readOnly = false): StudentHomeView {
  return { level: 'task_solving', packageId: p.id, questionIndex: i, readOnly };
}
export function StudentHomework(props: Props) {
  const { state, view, student, root } = props;
  const packages = state.taskPackages.filter((p) => !p.classId || p.classId === student.classId);
  if (view.level === 'homework' || view.level === 'course_tasks')
    return <TaskList {...props} packages={packages} />;
  const pkg = 'packageId' in view && packages.find((p) => p.id === view.packageId);
  if (!pkg) return <Empty text="未找到作业" reset={root} />;
  const paper = { ...props, pkg };
  if (view.level === 'task_submitted') return <Receipt {...paper} />;
  if (!pkg.questions.length)
    return (
      <>
        <Trail back={() => props.back()} items={[[pkg.title]]} />
        <Empty text="暂无题目" />
      </>
    );
  if (view.level === 'task_extensions') return <Notebook {...paper} />;
  if (view.level === 'task_solving') return <Solve {...paper} initial={view.questionIndex || 0} />;
  return <Overview {...paper} />;
}
function TaskList({ packages, state, view, student, back, open }: Props & { packages: TaskPackage[] }) {
  const course =
    view.level === 'course_tasks'
      ? getStudentCourses(state, student).find((c) => c.id === view.courseId)
      : null;
  const [stage, tab] = useState<string>(
    course ? 'all' : (view.level === 'homework' && view.initialStatus) || 'pending'
  );
  const [source, filter] = useState('');
  const [type, category] = useState('');
  const [q, search] = useState('');
  const [id, select] = useState('');
  const [asc, order] = useState(true);
  const [starting, setStarting] = useState<TaskPackage | null>(null);
  const rows = (course && !course.isPrimaryCircuitCourse ? [] : packages)
    .filter(
      (p) =>
        (!type || type === p.category) &&
        (!source || source === (p.taskOrigin || 'material_self')) &&
        matches(q, p.title, p.courseName, p.lessonTitle, p.sourceMaterialName)
    )
    .map((p) => ({ p, ...resolveStudentPkgStatus(p, student.id) }));
  const list = rows
    .filter((r) => stage === 'all' || stage === r.stage)
    .sort((a, b) => (asc ? 1 : -1) * a.p.deadline.localeCompare(b.p.deadline));
  const { go, page, items, controls } = usePager(list, 6);
  const current = items.find((r) => r.p.id === id) || items[0],
    p = current?.p;
  const reset = () => {
    go(0);
    select('');
  };
  const show = (pkg: TaskPackage) => open({ level: 'task_detail', packageId: pkg.id });
  return (
    <>
      {course && <Trail back={() => back()} items={[[course.title, () => back()], ['课程练习']]} />}
      <header className={'cu-head' + (course ? ' small' : '')}>
        <h1>{course ? '课程练习' : '我的作业'}</h1>
        <Find
          label="搜索作业或课程"
          value={q}
          change={(v) => {
            search(v);
            reset();
          }}
        />
      </header>
      <div className="cu-bar">
        <Tabs
          items={[
            ['all', '全部', rows.length],
            ...Object.entries(stageLabel).map(([s, name]): [string, string, number] => [
              s,
              name,
              rows.filter((r) => r.stage === s).length,
            ]),
          ]}
          value={stage}
          change={(v) => {
            tab(v);
            reset();
          }}
        />
        <select
          aria-label="任务来源"
          className="cu-end"
          value={source}
          onChange={(e) => {
            filter(e.target.value);
            reset();
          }}
        >
          <option value="">全部来源</option>
          <option value="lesson_post">课后巩固</option>
          <option value="material_self">资料练习</option>
        </select>
        <KindFilter
          value={type}
          change={(v) => {
            category(v);
            reset();
          }}
        />
      </div>
      {!p ? (
        <Empty
          text="暂无匹配的任务"
          reset={() => {
            tab('all');
            filter('');
            category('');
            search('');
            reset();
          }}
        />
      ) : (
        <div className="cu-split hw-list">
          <div className="cu-list">
            <div className="cu-tabletop">
              <button
                onClick={() => {
                  order(!asc);
                  reset();
                }}
              >
                截止时间 {asc ? '↑' : '↓'}
              </button>
              <span>共 {list.length} 项</span>
            </div>
            <div className="cu-scroll" key={page}>
              {items.map(({ p: r, stage: status, sub }) => {
                const [day, clock] = r.deadline.split(' ');
                return (
                  <button
                    className="hw-entry"
                    key={r.id}
                    aria-pressed={p.id === r.id}
                    onClick={() => select(r.id)}
                    onDoubleClick={() => show(r)}
                  >
                    <time>
                      <b>{day.replace(/^\d{4}-/, '').replace('-', '.')}</b>
                      {clock}
                    </time>
                    <span>
                      <strong title={r.title}>{r.title}</strong>
                      <small title={r.courseName || state.opsConfig.courseTitle}>
                        {r.courseName || state.opsConfig.courseTitle}　·　{r.category}　·　
                        {r.questions.length} 题
                      </small>
                    </span>
                    <em>
                      {status === 'pending' && sub?.reviewStatus !== 'needs_revision'
                        ? count(r)
                          ? '已答 ' + count(r) + ' / ' + r.questions.length
                          : '未开始'
                        : label(r, student.id)}
                    </em>
                  </button>
                );
              })}
            </div>
            {controls}
          </div>
          <aside className="cu-side hw-task">
            <div className="cu-scroll" key={p.id}>
              <div className="hw-art" />
              <small>
                {origin(p)}　·　{p.durationLabel || '不限时'}
              </small>
              <h2>{p.title}</h2>
              {current.stage === 'pending' ? (
                <>
                  <div className="cu-section">
                    已答 {count(p)} / {p.questions.length}
                    <em>{current.sub ? '待订正' : ''}</em>
                  </div>
                  <progress value={count(p)} max={p.questions.length || 1} />
                </>
              ) : (
                <h3>{label(p, student.id)}</h3>
              )}
              {current.comment && <p>{current.comment}</p>}
            </div>
            <footer>
              <button className="cu-btn" onClick={() => show(p)}>
                作业详情
              </button>
              <button
                className="cu-btn main"
                onClick={() => {
                  if (current.stage === 'pending' && !count(p) && !current.sub) setStarting(p);
                  else {
                    show(p);
                    open(
                      start(p, current.stage === 'pending' ? firstEmpty(p) : 0, current.stage !== 'pending')
                    );
                  }
                }}
              >
                {current.stage === 'graded'
                  ? '查看答卷'
                  : current.stage === 'ungraded'
                    ? '查看作答'
                    : current.sub
                      ? '开始订正'
                      : count(p)
                        ? '继续做题'
                        : '开始做题'}
                <ArrowRight />
              </button>
            </footer>
          </aside>
        </div>
      )}
      {starting && (
        <StartDialog
          pkg={starting}
          close={() => setStarting(null)}
          begin={() => {
            show(starting);
            open(start(starting, 0));
            setStarting(null);
          }}
        />
      )}
    </>
  );
}
function MapGrid({
  pkg,
  student,
  jump,
  index,
}: {
  pkg: TaskPackage;
  student: StudentProfile;
  jump: (i: number) => void;
  index?: number;
}) {
  const { stage, sub } = resolveStudentPkgStatus(pkg, student.id);
  const answers = stage === 'pending' ? pkg.studentAnswers : sub?.answers || pkg.studentAnswers;
  return (
    <div className="hw-map">
      {(['choice', 'blank', 'short'] as const).map((k) => {
        const items = pkg.questions.map((q, i) => ({ q, i })).filter((v) => v.q.kind === k);
        if (!items.length) return null;
        return (
          <section key={k}>
            <small>
              {types[k]}　·　{items.length} 题
            </small>
            <div className="hw-grid">
              {items.map(({ q, i }) => {
                const right = stage === 'graded' ? checkObjectiveCorrect(q, answers?.[q.id]) : null;
                return (
                  <button
                    key={q.id}
                    onClick={() => jump(i)}
                    aria-label={'第 ' + (i + 1) + ' 题'}
                    title={right === null ? undefined : right ? '答对' : '答错或未答'}
                    data-mark={right === false ? 'no' : right === true ? 'yes' : undefined}
                    data-done={isQuestionAnswered(
                      q,
                      answers,
                      stage === 'pending'
                        ? pkg.studentAttachments
                        : sub?.questionImages || pkg.studentAttachments
                    )}
                    aria-current={index === i ? 'step' : undefined}
                  >
                    {numberOf(i)}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
function Overview({ pkg, back, open, root, student }: PaperProps) {
  const { stage, sub, comment } = resolveStudentPkgStatus(pkg, student.id);
  const pending = stage === 'pending',
    revise = sub?.reviewStatus === 'needs_revision';
  const [confirm, set] = useState<number | null>(null);
  const jump = (i: number) => (pending && !revise && !count(pkg) ? set(i) : open(start(pkg, i, !pending)));
  const results =
    stage === 'graded'
      ? pkg.questions.map((q) => checkObjectiveCorrect(q, (sub?.answers || pkg.studentAnswers)?.[q.id]))
      : [];
  const wrong = results.indexOf(false);
  const correct = results.filter((v) => v === true).length;
  const total = results.filter((v) => v !== null).length;
  return (
    <>
      <Trail
        back={() => back()}
        items={[['我的作业', root], [pkg.courseName || pkg.category], [pending ? '作业详情' : '我的答卷']]}
      />
      <div className="cu-split hw-overview">
        <div className="cu-scroll">
          <div className="hw-paperhead">
            <small>
              {origin(pkg)}　·　{pkg.category}
            </small>
            <h1>{pkg.title}</h1>
            <p>
              {pkg.questions.length} 题　 ·　{pkg.durationLabel || '不限时'}　 ·　{pkg.deadline} 截止
            </p>
          </div>
          {comment && (
            <section className="hw-note">
              <small>
                {revise
                  ? '老师的订正说明'
                  : stage === 'ungraded'
                    ? '已提交'
                    : sub?.reviewStatus === 'ai_passed'
                      ? 'AI 预评 · 演示'
                      : sub?.teacherComment
                        ? '教师反馈'
                        : '批阅结果'}
              </small>
              <h2>{label(pkg, student.id)}</h2>
              <p>{comment}</p>
            </section>
          )}
          {sub?.previous && !pending && (
            <details className="hw-record">
              <summary>
                上次订正说明
                {sub.previous.teacherScore != null && <small>当时暂记 {sub.previous.teacherScore} 分</small>}
              </summary>
              <small>上次提交于 {sub.previous.submittedAt}</small>
              {sub.previous.teacherComment && <p>{sub.previous.teacherComment}</p>}
            </details>
          )}
          {pkg.notice && (pending && !revise ? (
            <>
              <h3>作答说明</h3>
              <p>{pkg.notice}</p>
            </>
          ) : (
            <details className="hw-record">
              <summary>作答说明</summary>
              <p>{pkg.notice}</p>
            </details>
          ))}
          {pkg.sourceMaterialNames?.length ? (
            <>
              <h3>来源资料</h3>
              <p>{pkg.sourceMaterialNames.join('、')}</p>
            </>
          ) : null}
          {sub && <small>提交于 {sub.submittedAt}</small>}
        </div>
        <section className="cu-side">
          <div className="cu-section">
            <h2>答题卡</h2>
            {total > 0 && (
              <small>
                客观题答对 {correct} / {total} 题
              </small>
            )}
            {pending && (
              <small>
                已答 {count(pkg)} / {pkg.questions.length}
              </small>
            )}
          </div>
          <div className="cu-scroll">
            <MapGrid {...{ pkg, student, jump }} />
          </div>
          <footer>
            {!pending && pkg.enableExtension && (
              <button
                className="cu-btn"
                onClick={() => open({ level: 'task_extensions', packageId: pkg.id })}
              >
                拓展问答
              </button>
            )}
            <button
              className="cu-btn main"
              onClick={() => jump(pending ? firstEmpty(pkg) : stage === 'graded' ? Math.max(wrong, 0) : 0)}
            >
              {pending
                ? revise
                  ? '开始订正'
                  : count(pkg)
                    ? '继续做题'
                    : '开始做题'
                : stage === 'graded'
                  ? wrong >= 0
                    ? '查看错题与解析'
                    : '查看答案与解析'
                  : '查看作答'}
              <ArrowRight />
            </button>
          </footer>
        </section>
      </div>
      {confirm !== null && (
        <StartDialog
          pkg={pkg}
          close={() => set(null)}
          begin={() => {
            open(start(pkg, confirm));
            set(null);
          }}
        />
      )}
    </>
  );
}
function StartDialog({ pkg, begin, close }: { pkg: TaskPackage; begin: () => void; close: () => void }) {
  return (
    <WindowPane title={'开始' + pkg.category} close={close}>
      <div className="cu-scroll">
        <h3>{pkg.title}</h3>
        <p>
          {pkg.questions.length} 题　·　{pkg.durationLabel || '不限时'}　·　{pkg.deadline} 截止
        </p>
        <p>{pkg.notice}</p>
      </div>
      <footer>
        <button className="cu-btn" onClick={close}>
          取消
        </button>
        <button className="cu-btn main" onClick={begin}>
          开始
        </button>
      </footer>
    </WindowPane>
  );
}
function Receipt({ pkg, back, student, replace }: PaperProps) {
  const { stage, sub } = resolveStudentPkgStatus(pkg, student.id);
  return (
    <div className="cu-scroll hw-receipt">
      <div className="hw-art" />
      <h1>
        {stage === 'pending'
          ? '已退回，请订正'
          : stage === 'ungraded'
            ? '已提交，等待老师复核'
            : '已提交，批改结果可查看'}
      </h1>
      <p>
        {pkg.title}　·　{sub?.submittedAt || pkg.submittedAt}
      </p>
      <div className="cu-section">
        <button className="cu-btn" onClick={() => back(2)}>
          返回列表
        </button>
        <button className="cu-btn main" onClick={() => back()}>
          查看答卷
        </button>
      </div>
      {pkg.enableExtension && (
        <button className="cu-link" onClick={() => replace({ level: 'task_extensions', packageId: pkg.id })}>
          选做拓展　·　{countExtensions(pkg)} 问<ChevronRight />
        </button>
      )}
    </div>
  );
}

function Solve({
  student,
  pkg,
  state,
  back,
  save,
  photos,
  submit,
  replace,
  ask,
  initial,
  view,
}: PaperProps & { initial: number }) {
  const [i, go] = useState(Math.min(initial, pkg.questions.length - 1));
  const [aside, panel] = useState<'card' | 'source' | 'none'>('none');
  const [confirm, set] = useState(false);
  const [busy, loading] = useState(false);
  const [err, error] = useState('');
  const { stage, sub, comment } = resolveStudentPkgStatus(pkg, student.id);
  const revision = sub?.reviewStatus === 'needs_revision';
  const readOnly = stage !== 'pending' || (view.level === 'task_solving' && view.readOnly);
  const graded = stage === 'graded';
  const q = pkg.questions[i];
  const answers = (readOnly && sub?.answers) || pkg.studentAnswers || {};
  const val = answers[q.id];
  const images = (readOnly && sub?.questionImages?.[q.id]) || pkg.studentAttachments?.[q.id] || [];
  const available = state.resources.filter(
    (r) => pkg.sourceMaterialIds?.includes(r.id) ?? (pkg.sourceMaterialNames?.includes(r.name) || r.name === pkg.sourceMaterialName)
  );
  const total = pkg.questions.length,
    n = count(pkg);
  const word = typeof val === 'string' ? val : '';
  const input = useRef<HTMLInputElement>(null);
  const withAside = aside !== 'none' || graded || revision;
  const edit = (a: string | number) => save?.(pkg.id, q.id, a);
  const imageList = (a: string[]) => photos?.(pkg.id, q.id, a);
  const exit = () => back();
  function jump(idx: number) {
    go(idx);
    set(false);
    error('');
  }
  async function add(files: File[]) {
    if (!files.length || busy) return;
    loading(true);
    error('');
    try {
      const data = await Promise.all(
        files.map(
          (file) =>
            new Promise<string>((ok, fail) => {
              const reader = new FileReader();
              if (!file.type.startsWith('image/')) return fail();
              reader.onload = () => ok(String(reader.result));
              reader.onerror = reader.onabort = fail;
              reader.readAsDataURL(file);
            })
        )
      );
      imageList([...images, ...data]);
    } catch {
      error('图片未读入，请重新选择。');
    } finally {
      loading(false);
    }
  }
  return (
    <>
      <Trail
        back={exit}
        items={[
          ['返回答题卡', exit],
          [pkg.title],
          [revision ? '订正' : graded ? '批改详情' : readOnly ? '我的作答' : pkg.category],
        ]}
      >
        <small>{readOnly ? label(pkg, student.id) : '已答 ' + n + ' / ' + total}</small>
        {available.length > 0 && (
          <button
            className="hw-tool"
            aria-pressed={aside === 'source'}
            onClick={() => panel(aside === 'source' ? 'none' : 'source')}
          >
            <BookOpen />
            查看资料
          </button>
        )}
        <button
          className="hw-tool"
          aria-pressed={aside === 'card'}
          onClick={() => panel(aside === 'card' ? 'none' : 'card')}
        >
          <ClipboardList />
          答题卡
        </button>
      </Trail>
      <div className={'hw-work' + (withAside ? '' : ' solo')}>
        <section className="cu-list hw-problem">
          <Picker
            pkg={pkg}
            index={i}
            change={jump}
            done={(j) => isQuestionAnswered(pkg.questions[j], answers, pkg.studentAttachments)}
          />
          <div className="cu-scroll hw-question-body" key={q.id}>
            <Prompt q={q} index={i} />
            {q.kind === 'choice' ? (
              <Options q={q} value={val} change={readOnly ? undefined : edit} correct={graded} />
            ) : readOnly ? (
              <div className="hw-read">
                <small>我的作答</small>
                <p>{word || (!sub?.answers && sub?.shortAnswerText) || '未填写文字'}</p>
                <Photos images={images} />
              </div>
            ) : q.kind === 'blank' ? (
              <label className="hw-blank">
                填入答案
                <input value={word} onChange={(e) => edit(e.target.value)} placeholder="输入答案" />
              </label>
            ) : (
              <div className={'hw-compose' + (withAside ? ' narrow' : '')}>
                <label className="hw-text">
                  <strong>
                    <PenLine />
                    我的作答<small>{Array.from(word.trim()).length} 字</small>
                  </strong>
                  <textarea
                    aria-label="简答作答"
                    placeholder="写下你的思路和答案…"
                    value={word}
                    onChange={(e) => edit(e.target.value)}
                  />
                </label>
                <section className="hw-images">
                  <div className="cu-section">
                    <strong>答题图片　{images.length}</strong>
                    <button
                      disabled={busy || images.includes('./teacher-assets/hw-preview-lin.png')}
                      onClick={() => imageList([...images, './teacher-assets/hw-preview-lin.png'])}
                    >
                      手写示例
                    </button>
                  </div>
                  <Photos
                    images={images}
                    remove={busy ? undefined : (j) => imageList(images.filter((_, k) => k !== j))}
                  />
                  <input
                    ref={input}
                    type="file"
                    hidden
                    multiple
                    accept="image/*"
                    aria-label="答题图片"
                    onChange={(e) => {
                      add(Array.from(e.target.files || []));
                      e.target.value = '';
                    }}
                  />
                  <button className="cu-btn" disabled={busy} onClick={() => input.current?.click()}>
                    <ImagePlus />
                    {busy ? '读取中…' : '上传图片'}
                  </button>
                </section>
              </div>
            )}
            {readOnly && !sub?.questionImages && !!sub?.attachmentImages?.length && (
              <>
                <small>整卷附件</small>
                <Photos images={sub.attachmentImages} />
              </>
            )}
            {err && <p role="alert">{err}</p>}
          </div>
          <footer>
            <button className="cu-btn" disabled={i === 0} onClick={() => jump(i - 1)}>
              <ChevronLeft />
              上一题
            </button>
            <button className="hw-tool" onClick={() => ask('请帮助我理解这道题的思路：' + q.prompt)}>
              <Rabbit />
              问小铃
            </button>
            {!readOnly && i < total - 1 && (
              <button className="cu-end" onClick={() => jump(i + 1)}>
                跳过
              </button>
            )}
            {i < total - 1 && (
              <button className={'cu-btn ' + (readOnly ? 'cu-end main' : '')} onClick={() => jump(i + 1)}>
                下一题
                <ChevronRight />
              </button>
            )}
            {!readOnly ? (
              <button
                className={'cu-btn main ' + (i === total - 1 ? 'cu-end' : '')}
                disabled={busy}
                onClick={() => set(true)}
              >
                检查并提交
              </button>
            ) : (
              i === total - 1 && (
                <button className="cu-btn cu-end" onClick={exit}>
                  返回答题卡
                </button>
              )
            )}
          </footer>
        </section>
        {withAside && (
          <section className="cu-side hw-aside">
            <div className="cu-scroll" key={aside + i}>
              {aside === 'card' ? (
                <>
                  <h2>答题卡</h2>
                  <MapGrid pkg={pkg} student={student} jump={jump} index={i} />
                </>
              ) : aside === 'source' ? (
                <>
                  <h2>来源资料</h2>
                  {available.map((r) => (
                    <article key={r.id}>
                      <h3>{r.name}</h3>
                      <p>{r.textContent || r.summary}</p>
                      <DownloadButton file={r} />
                    </article>
                  ))}
                </>
              ) : revision ? (
                <>
                  <div className="hw-note">
                    <h3>老师的订正说明</h3>
                    <p>{comment}</p>
                  </div>
                  <h3>上次提交　{sub.submittedAt}</h3>
                  <ReadAnswer q={q} sub={sub} correct={false} />
                </>
              ) : (
                <>
                  <h2>本题解析</h2>
                  <Reference q={q} />
                  {comment && (
                    <div className="hw-note">
                      <small>{sub?.reviewStatus === 'ai_passed' ? 'AI 预评 · 演示' : '教师反馈'}</small>
                      <p>{comment}</p>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        )}
      </div>
      {confirm && (
        <WindowPane title="提交前检查" close={() => set(false)}>
          <p>
            {pkg.title}　·　已答 {n} / {total}
          </p>
          <div className="cu-scroll">
            {pkg.questions.map((x, j) => (
              <button className="cu-link" key={x.id} data-empty={!done(pkg, x)} onClick={() => jump(j)}>
                {numberOf(j)}　{types[x.kind]}
                <small>
                  {!!pkg.studentAttachments?.[x.id]?.length &&
                    pkg.studentAttachments[x.id].length + ' 张图片'}
                </small>
                <span className="cu-end">{done(pkg, x) ? '已答' : '未作答'}</span>
                <ChevronRight />
              </button>
            ))}
          </div>
          {err && <p role="alert">{err}</p>}
          <footer>
            {n < total && (
              <button className="cu-btn main" onClick={() => jump(firstEmpty(pkg))}>
                去答第 {firstEmpty(pkg) + 1} 题
              </button>
            )}
            <button
              className={n < total ? 'cu-btn' : 'cu-btn main'}
              disabled={busy}
              onClick={() => {
                if (!submit?.(pkg.id)) {
                  error(failure);
                  return;
                }
                replace({ level: 'task_submitted', packageId: pkg.id });
              }}
            >
              {n < total ? '仍然提交' : revision ? '重新提交' : '确认提交'}
            </button>
          </footer>
        </WindowPane>
      )}
    </>
  );
}
function Notebook({ pkg, student, extend, ask, back }: PaperProps) {
  const [qi, go] = useState(0),
    [part, set] = useState(0),
    [focus, expand] = useState(false);
  const q = pkg.questions[qi],
    prompts = promptsOf(q),
    key = answerKey(q, part),
    answers = pkg.extensionAnswers || {};
  const text = answers[key] || '';
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) expand(false);
    };
    if (focus) window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [focus]);
  const jump = (i: number, k = 0) => {
    go(i);
    set(k);
  };
  const end = qi === pkg.questions.length - 1 && part === prompts.length - 1;
  const leave = () => (focus ? expand(false) : back());
  if (!pkg.enableExtension || resolveStudentPkgStatus(pkg, student.id).stage === 'pending')
    return (
      <>
        <Trail back={() => back()} items={[[pkg.title]]} />
        <Empty text="暂无可用拓展" />
      </>
    );
  return (
    <>
      <Trail back={leave} items={[[pkg.title, leave], ['拓展问答']]}>
        <small>选做　·　不计分</small>
      </Trail>
      <div className={'hw-notebook' + (focus ? ' focused' : '')}>
        <aside className="cu-list">
          <h3>原题</h3>
          <Picker
            pkg={pkg}
            index={qi}
            change={(i) => jump(i)}
            done={(j) =>
              promptsOf(pkg.questions[j]).every((_, k) => !!answers[answerKey(pkg.questions[j], k)]?.trim())
            }
          />
          <div className="cu-scroll" key={qi}>
            <Prompt q={q} index={qi} />
            {q.options?.map((v, j) => (
              <p key={j}>
                {String.fromCharCode(65 + j)}　{v}
              </p>
            ))}
            <div className="hw-art" />
          </div>
        </aside>
        <section className="cu-side">
          <div className="cu-bar">
            <Tabs
              value={String(part)}
              change={(v) => set(+v)}
              items={prompts.map((_, j) => [
                String(j),
                '拓展 ' + (j + 1) + (answers[answerKey(q, j)]?.trim() ? ' ✓' : ''),
              ])}
            />
          </div>
          <div className="hw-prompt">
            {focus && (
              <small>
                原题 {qi + 1}　{q.prompt}
              </small>
            )}
            <h3>{prompts[part]}</h3>
          </div>
          <div className="hw-text">
            <strong>
              <PenLine />
              我的想法
              <button
                className="cu-end hw-tool"
                onClick={() => {
                  expand(!focus);
                  field.current?.focus();
                }}
              >
                {focus ? <Minimize2 /> : <Maximize2 />}
                {focus ? '退出专注' : '专注书写'}
              </button>
            </strong>
            <textarea
              ref={field}
              key={key}
              aria-label="拓展作答"
              value={text}
              placeholder="写下你的想法…"
              onChange={(e) => extend?.(pkg.id, key, e.target.value)}
            />
            <div className="cu-section">
              <small>{Array.from(text.replace(/\s+/gu, '')).length} 字</small>
              <button
                onClick={() =>
                  ask('原题：' + q.prompt + '\n拓展问题：' + prompts[part] + '\n我的想法：' + text)
                }
              >
                <Rabbit />
                和小铃探讨
              </button>
            </div>
          </div>
          <footer>
            <button
              disabled={!qi && !part}
              className="cu-btn"
              onClick={() =>
                part ? set(part - 1) : jump(qi - 1, promptsOf(pkg.questions[qi - 1]).length - 1)
              }
            >
              <ChevronLeft />
              上一问
            </button>
            <button
              className="cu-btn main cu-end"
              onClick={() => (end ? back() : part === prompts.length - 1 ? jump(qi + 1) : set(part + 1))}
            >
              {end ? '完成' : '下一问'}
              <ChevronRight />
            </button>
          </footer>
        </section>
      </div>
    </>
  );
}
