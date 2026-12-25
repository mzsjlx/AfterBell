import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  FilePenLine,
  LoaderCircle,
  Palette,
  Send,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { AppState, ResourceFile, TaskPackage, TaskQuestion } from '../../types';
import type { TeacherHomeView } from '../mobile/TeacherHomeFlow';
import { formatDefaultDeadline } from '../../utils/dateFormat';
import { usePreferences } from '../../preferences';
import { generateTaskPackageFromMaterial } from '../../services/aiService';
import {
  kinds,
  circuitExamples,
  durationFor,
  taskTitleFor,
  forClasses,
  problem,
} from '../../services/authoring';
import { WindowPane } from './CourseUI';
import { BellMark } from './DesktopShell';
import { QuizSetup, QuizAudience, type Settings, type Mode } from './QuizSetup';
import { QuizPaper } from './QuizPaper';

type Request = Extract<TeacherHomeView, { level: 'quiz_setup' }>;
type Prompt = 'leave' | 'discard' | 'remove' | 'replace' | 'restore' | 'load';
type Snapshot = {
  form: Settings;
  step: number;
  selected: string[];
  index: number;
  editing: TaskQuestion | null;
  paper?: { draft: TaskPackage; settings: Settings; version: string; changes: string[] };
};
const steps = ['出题设置', '审阅题目', '选择班级'];
const icons = [SlidersHorizontal, FilePenLine, Send];
const sources = (state: AppState, ids: string[]) =>
  ids.map((id) => state.resources.find((r) => r.id === id)).filter((r) => !!r);
const version = (files: ResourceFile[]) =>
  JSON.stringify(files.map((f) => [f.id, f.name, f.chapter, f.modifiedAt, f.summary]));
const numberOf = (qs: TaskQuestion[]) => kinds.map((kind) => qs.filter((q) => q.kind === kind).length);
function read(key: string): Snapshot | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || 'null') as Snapshot | null;
    if (value?.form?.ids && (!value.step || value.paper?.draft?.questions?.[value.index])) return value;
  } catch {}
  return null;
}

export function TeacherQuiz({
  state,
  request,
  from,
  publish,
  close,
}: {
  state: AppState;
  request: Request;
  from: string;
  publish: (p: TaskPackage[]) => boolean;
  close: (message?: string) => void;
}) {
  const { theme, openTheme } = usePreferences();
  const dialog = useRef<HTMLDialogElement>(null);
  const source = request.origin || 'material_self';
  const course = state.opsConfig.courseTitle;
  const [key] = useState(() =>
    JSON.stringify([
      'afterbell.teacher.paper.v1',
      course,
      request.classId,
      request.ids,
      source,
      request.lesson,
      request.note,
      ...(request.recapId?[request.recapId]:[]),
    ]),
  );
  const [saved] = useState(() => read(key));
  const [prompt, ask] = useState<Prompt | null>(saved ? 'load' : null);
  const [data, set] = useState<Snapshot>(() => ({
    form: {
      ids: request.ids,
      title: taskTitleFor(state, sources(state, request.ids), '作业', source),
      category: '作业',
      origin: source,
      deadline: formatDefaultDeadline(3),
      duration: durationFor('作业'),
      counts: [3, 1, 1],
      extension: false,
      note: request.note || '',
    },
    selected: [request.classId || state.classes[0]?.id].filter(Boolean),
    index: 0,
    step: 0,
    editing: null,
  }));
  const { step, selected, index, editing, paper, form } = data;
  const draft = paper?.draft;
  const [dirty, mark] = useState(false);
  const [warning, warn] = useState('');
  const [error, fail] = useState('');
  const [busy, loading] = useState(false);
  const [proposed, propose] = useState<Mode>('manual');
  const running = useRef<AbortController | null>(null);
  const sent = useRef(false);
  const files = sources(state, form.ids);
  const latest = useRef(state);
  latest.current = state;
  const chosen = state.classes.filter((c) => selected.includes(c.id));
  const missing = files.length !== form.ids.length;
  const mode: Mode =
    state.aiConfig.mode === 'custom' ? 'model' : circuitExamples(course, files) ? 'examples' : 'manual';
  const total = form.counts.reduce((a, b) => a + b, 0);
  const validDate = !!form.deadline && new Date(form.deadline.replace(' ', 'T')).getTime() > Date.now();
  const settingsIssue = !files.length
    ? '请添加资料'
    : missing
      ? '有资料已移除，请更新资料'
      : !total
        ? '至少设置 1 题'
        : !form.title.trim()
          ? '请填写标题'
          : !validDate
            ? '请选择未来的截止时间'
            : !form.duration.trim()
              ? '请填写时长'
              : '';
  const issue =
    paper && (missing || version(files) !== paper.version)
      ? '资料已变更，请回到出题设置重新核对。'
      : !validDate
        ? '截止时间已过，请回到出题设置。'
        : '';
  const patch = (part: Partial<Snapshot>) => {
    mark(true);
    fail('');
    set((old) => ({ ...old, ...part }));
  };
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => {
      running.current?.abort();
      el.close();
    };
  }, []);
  useEffect(() => {
    if (!dirty || sent.current) return;
    try {
      sessionStorage.setItem(key, JSON.stringify(data));
      warn('');
    } catch {
      warn('草稿暂时只能保留在当前页面');
    }
  }, [data, dirty, key]);
  const clear = () => {
    try {
      sessionStorage.removeItem(key);
    } catch {}
  };
  const leave = () => {
    if (busy) return;
    if (dirty) ask('leave');
    else close();
  };
  function update(change: Partial<Settings>) {
    const next = { ...form, ...change };
    if (change.ids || change.category || change.origin) {
      const before = taskTitleFor(state, files, form.category, form.origin);
      if (form.title === before)
        next.title = taskTitleFor(state, sources(state, next.ids), next.category, next.origin);
    }
    patch({ form: next });
  }
  function go(n: number) {
    if (editing || busy) return;
    if (n === 0 && paper)
      patch({
        step: 0,
        form: { ...paper.settings, counts: numberOf(paper.draft.questions), title: paper.draft.title },
      });
    else if (n === 1 && paper) patch({ step: 1, form: paper.settings });
    else if (
      n === 2 &&
      draft &&
      !issue &&
      draft.title.trim() &&
      !draft.questions.some((q) => problem(q, draft.enableExtension))
    )
      patch({ step: 2 });
  }
  const countFor = step === 1 && draft ? numberOf(draft.questions) : form.counts;
  // Scheduling changes must never require replacing a teacher's edited questions.
  const keepQuestions =
    paper &&
    !settingsIssue &&
    !issue &&
    paper.settings.category === form.category &&
    paper.settings.extension === form.extension &&
    paper.settings.note === form.note &&
    numberOf(paper.draft.questions).every((n, i) => n === form.counts[i]);
  function applySchedule() {
    if (!keepQuestions || !paper) return;
    const next = {
      ...paper.draft,
      title: form.title.trim(),
      deadline: form.deadline,
      durationLabel: form.duration.trim(),
      taskOrigin: form.origin,
    };
    patch({ step: 1, paper: { ...paper, settings: form, draft: next } });
  }
  async function generate(method: Mode) {
    if (running.current || settingsIssue || !files.length) return;
    const seed = state.classes.find((c) => c.id === request.classId) || state.classes[0];
    if (!seed) {
      fail('暂无班级，请先添加班级。');
      return;
    }
    const controller = new AbortController();
    running.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 60000);
    const title = (step === 1 && draft ? draft.title : form.title).trim();
    const settings = { ...form, title, counts: countFor };
    const startVersion = version(files);
    loading(true);
    fail('');
    try {
      const result = await generateTaskPackageFromMaterial({
        classGroup: seed,
        materials: files,
        courseName: course,
        category: form.category,
        taskOrigin: form.origin,
        lessonTitle: request.lesson || files[0]?.lessonTitle,
        title,
        deadline: form.deadline,
        durationLabel: form.duration.trim(),
        choiceCount: countFor[0],
        blankCount: countFor[1],
        shortCount: countFor[2],
        enableExtension: form.extension,
        lessonNote: form.note,
        knowledgePoints: state.knowledgePoints,
        config: state.aiConfig,
        authoring: method,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (
        version(sources(latest.current, form.ids)) !== startVersion ||
        latest.current.opsConfig.courseTitle !== course
      )
        throw Error('资料或课程已变更，请重新核对。');
      if (
        method === 'model' &&
        !/电路/.test(course) &&
        result.questions.some((q) => /基尔霍夫|阻容串联电路|电阻电感|戴维南等效/.test(q.prompt))
      )
        throw Error('题目可能与当前课程不符，请核对资料后重试。');
      patch({
        step: 1,
        form: settings,
        paper: { draft: { ...result, recapId:request.recapId }, settings, version: startVersion, changes: [] },
        index: 0,
        editing: method === 'manual' ? result.questions[0] : null,
      });
    } catch (err) {
      if (running.current === controller)
        fail(
          (controller.signal.aborted
            ? '生成超时，请重试。'
            : err instanceof Error
              ? err.message
              : '未能生成题目。') + (paper ? '原稿已保留。' : ''),
        );
    } finally {
      clearTimeout(timer);
      if (running.current === controller) {
        running.current = null;
        loading(false);
      }
    }
  }
  function requestGeneration(method: Mode) {
    if (!paper) {
      void generate(method);
      return;
    }
    propose(method);
    ask('replace');
  }
  function changeDraft(next: TaskPackage, change?: string) {
    if (!paper) return;
    patch({
      paper: {
        ...paper,
        draft: next,
        changes: change ? Array.from(new Set([...paper.changes, change])) : paper.changes,
      },
      editing: null,
      index: Math.min(index, next.questions.length - 1),
    });
  }
  function send() {
    if (
      sent.current ||
      !draft ||
      !chosen.length ||
      issue ||
      editing ||
      !draft.title.trim() ||
      draft.questions.some((q) => problem(q, draft.enableExtension))
    )
      return;
    if (new Date(draft.deadline.replace(' ', 'T')).getTime() <= Date.now()) {
      fail('已超过截止时间，请重新设置。');
      return;
    }
    const packages = forClasses({ ...draft, title: draft.title.trim() }, chosen);
    sent.current = true;
    if (!publish(packages)) {
      sent.current = false;
      fail('未能保存任务，请检查班级和本机存储后重试。草稿已保留。');
      return;
    }
    clear();
    close(
      '已向 ' +
        chosen.length +
        ' 个班发放《' +
        draft.title.trim() +
        '》 · ' +
        chosen.reduce((n, c) => n + c.studentCount, 0) +
        ' 人',
    );
  }
  const heading = {
    leave: '离开出题',
    discard: '取消本题编辑',
    remove: '移除第 ' + (index + 1) + ' 题',
    replace: '替换整份试卷',
    restore: '返回原稿',
    load: '继续上次出题',
  } as const;
  const action = () => {
    const p = prompt;
    ask(null);
    if (!p) return;
    if (p === 'load' && saved) {
      mark(true);
      set(saved);
    }
    if (p === 'leave') close();
    if (p === 'discard') patch({ editing: null });
    if (p === 'remove' && draft && draft.questions.length > 1)
      changeDraft(
        { ...draft, questions: draft.questions.filter((_, i) => index !== i) },
        '移除第 ' + (index + 1) + ' 题',
      );
    if (p === 'replace') void generate(proposed);
    if (p === 'restore') go(1);
  };
  return (
    <dialog
      ref={dialog}
      aria-label="出题工作台"
      className={'pc-shell pc-teacher qa-shell pc-' + theme}
      onCancel={(e) => {
        e.preventDefault();
        if (!prompt) leave();
      }}
    >
      <aside className="qa-rail">
        <BellMark />
        {icons.map((Icon, i) => (
          <span key={i} aria-current={i === step ? 'step' : undefined} title={steps[i]}>
            <Icon />
          </span>
        ))}
        <button title="个性化" aria-label="个性化" onClick={openTheme}>
          <Palette />
        </button>
        <button title="关闭" aria-label="关闭" disabled={busy} onClick={leave}>
          <X />
        </button>
      </aside>
      <section className="cu-page">
        <header className="qa-top qa-row">
          <button className="qa-link" disabled={busy} onClick={() => (step === 2 ? go(1) : leave())}>
            <ArrowLeft />
            {step === 2 ? '返回审题' : from}
          </button>
          <nav aria-label="出题进度">
            {steps.map((label, i) => (
              <button
                aria-current={i === step ? 'step' : undefined}
                key={label}
                disabled={busy || !!editing || i >= step}
                onClick={() => go(i)}
              >
                <i>{i < step ? <Check /> : i + 1}</i>
                {label}
              </button>
            ))}
          </nav>
          <span title={course}>{course}</span>
        </header>
        {(error || warning) && (
          <div className="qa-row qa-warn" role="alert">
            {error || warning}
            {error && (
              <button className="cu-icon" aria-label="关闭提示" onClick={() => fail('')}>
                <X />
              </button>
            )}
          </div>
        )}
        {step === 0 ? (
          <QuizSetup
            form={form}
            files={files}
            library={state.resources}
            change={update}
            mode={mode}
            generate={requestGeneration}
            resume={paper ? () => ask('restore') : undefined}
            applySchedule={keepQuestions ? applySchedule : undefined}
            block={settingsIssue}
          />
        ) : step === 1 && paper ? (
          <QuizPaper
            draft={paper.draft}
            files={files}
            index={index}
            go={(n) => patch({ index: n })}
            editing={editing}
            edit={(q) => patch({ editing: q })}
            change={(next) => patch({ paper: { ...paper, draft: next } })}
            commit={(q) =>
              changeDraft(
                {
                  ...paper.draft,
                  questions: paper.draft.questions.map((item, i) => (i === index ? q : item)),
                },
                '第 ' + (index + 1) + ' 题',
              )
            }
            discard={() =>
              JSON.stringify(editing) === JSON.stringify(paper.draft.questions[index])
                ? patch({ editing: null })
                : ask('discard')
            }
            remove={() => ask('remove')}
            renew={() => requestGeneration(mode)}
            next={() => go(2)}
            block={issue}
          />
        ) : (
          draft && (
            <QuizAudience
              draft={draft}
              state={state}
              ids={selected}
              setIds={(v) => patch({ selected: v })}
              send={send}
              block={issue}
            />
          )
        )}
        {prompt && (
          <WindowPane
            title={heading[prompt]}
            close={() => {
              if (prompt === 'load') close();
              else ask(null);
            }}
          >
            <div className="qa-scroll qa-prose">
              {prompt === 'load' && (
                <p>本标签页有未发放的《{saved?.paper?.draft.title || saved?.form.title}》。</p>
              )}
              {prompt === 'leave' && (
                <p>
                  {warning ? '离开后会丢失当前编辑。' : '保留后，在本标签页从相同入口再次出题可继续编辑。'}
                </p>
              )}
              {prompt === 'discard' && <p>将放弃本题尚未确认的修改。</p>}
              {prompt === 'restore' && <p>恢复原题和对应设置，放弃本次设置变更。</p>}
              {prompt === 'remove' && (
                <p>{draft?.questions[index].prompt || '移除后，其余题目将重新编号。'}</p>
              )}
              {prompt === 'replace' && (
                <>
                  <p>
                    《{draft?.title}》 · {draft?.questions.length} 题
                  </p>
                  <p>
                    {proposed === 'manual' ? '将换成空白试卷。' : '新试卷生成后将替换原稿。'}
                    {paper?.changes.length ? '涉及修改　' + paper.changes.join('、') : ''}
                  </p>
                </>
              )}
            </div>
            <footer className="qa-actions">
              {prompt === 'leave' && (
                <button
                  className="qa-link qa-danger"
                  onClick={() => {
                    clear();
                    close();
                  }}
                >
                  放弃草稿
                </button>
              )}
              <button
                className="cu-btn"
                onClick={() => {
                  if (prompt === 'load') clear();
                  ask(null);
                }}
              >
                {prompt === 'load' ? '新建试卷' : prompt === 'replace' ? '保留原稿' : '取消'}
              </button>
              {!(warning && prompt === 'leave') && (
                <button className="cu-btn main" onClick={action}>
                  {
                    {
                      load: '继续编辑',
                      replace: proposed === 'manual' ? '换成空白试卷' : '确认重新生成',
                      leave: '保留草稿并离开',
                      discard: '放弃修改',
                      remove: '确认移除',
                      restore: '返回原稿',
                    }[prompt]
                  }
                </button>
              )}
            </footer>
          </WindowPane>
        )}
        {busy && (
          <WindowPane title="正在生成题目" busy close={() => {}}>
            <div className="qa-progress">
              <LoaderCircle />
              <h3>
                {countFor.reduce((a, b) => a + b, 0)} 题　·　{files.length} 份资料
              </h3>
              <p>{form.title}</p>
            </div>
            <footer className="qa-actions">
              <button
                className="cu-btn"
                onClick={() => {
                  running.current?.abort();
                  running.current = null;
                  loading(false);
                }}
              >
                取消生成
              </button>
            </footer>
          </WindowPane>
        )}
      </section>
    </dialog>
  );
}
