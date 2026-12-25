import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChartNoAxesColumn,
  ChevronRight,
  ClipboardList,
  History,
  MessageCircle,
  NotebookPen,
  PlusCircle,
  Presentation,
  SquarePen,
} from 'lucide-react';
import type { AppState, StudentProfile, TaskPackage } from '../../types';
import { lectures, mistakes, topic } from '../../services/progress';
import { sharedWith } from '../../services/materialLibrary';
import { missingStudents } from '../../services/taskSubmission';
import type { MailDispatch } from '../../services/mailbox';
import { Bunny } from '../assistant/Bunny';
import { Reply, SoftReply } from '../assistant/SoftReply';
import { Dictation } from '../assistant/Dictation';
import { QuestionDiagram } from '../mobile/QuestionDiagram';
import { Empty, Find, matches, Trail } from './CourseUI';
import { Select } from './ProgressUI';
import { CopyText, Return } from './DesktopTools';
import type { Bell, ReadingPoint } from './useBell';

type Props = {
  state: AppState;
  student?: StudentProfile;
  bell: Bell;
  back: () => void;
  dispatch: MailDispatch;
  paper?: (id: string, i: number) => void;
  read?: (id: string) => void;
  recap?: (id: string, cls: string, doubtId: string) => void;
  quiz?: (cls: string, note: string) => void;
};
type Mode = 'history' | 'prompts' | 'mistake' | 'reading' | 'doubts' | 'plan' | 'missing';
const modes = {
  history: '最近对话',
  prompts: '常用提问',
  mistake: '错题讲解',
  reading: '阅读讨论',
  doubts: '高频卡点',
  plan: '复讲提纲',
  missing: '未交名单',
};
export function BellDesk(props: Props) {
  const { student: s, state, bell, back, dispatch } = props;
  const { active, history } = bell;
  const [mode, view] = useState<Mode | undefined>(bell.resume?.mode),
    [q, search] = useState(''),
    [selected, select] = useState(bell.resume?.selected || ''),
    [quote, mark] = useState(bell.resume?.quote || ''),
    [archive, filter] = useState('all');
  useEffect(() => {
    bell.remember(undefined);
  }, [bell.remember]);
  const teacher = !s;
  const scope = active.scope;
  const classes = state.classes;
  const label = (scope: string) => classes.find((c) => c.id === scope)?.name || '全部班级';
  const course = state.opsConfig.courseTitle;
  const rooms = classes.map((c): [string, string] => [c.id, c.name]);
  const options: [string, string][] = [['all', '全部班级'], ...rooms];
  const target = scope === 'all' ? classes[0]?.id : scope;
  const students = state.students.filter((x) => x.classId === target);
  const last = active.messages.at(-1);
  const workspace = mode || last || active.busy;
  const errors = s ? state.knowledgePoints.flatMap((k) => mistakes(state, s, k.id)) : [];
  const errorKey = (e: (typeof errors)[number]) => e.pkg.id + ':' + e.q.id;
  const error = errors.find((x) => errorKey(x) === selected) || errors[0];
  const files = s ? state.resources.filter((f) => sharedWith(f, 'class', s.classId)) : [];
  const file = files.find((f) => f.id === selected) || files.find((f) => f.textContent) || files[0];
  const list = lectures(state, target)
    .flatMap((l) => l.doubtsSummary.map((d) => ({ l, d })))
    .sort((a, b) => b.d.upvotes - a.d.upvotes);
  const focus = list.find((x) => x.d.id === selected) || list[0];
  const point: ReadingPoint | undefined =
    mode === 'reading' && file
      ? { mode, selected: file.id, quote }
      : mode === 'mistake' && error
        ? { mode, selected: errorKey(error) }
        : (mode === 'plan' || mode === 'doubts') && focus
          ? { mode, selected: focus.d.id }
          : undefined;
  const append = (s: string) => bell.draft(active.input ? active.input + '\n' + s : s);
  const setPage = (name?: Mode) => {
    view(name);
    select('');
    mark('');
    search('');
  };
  const start = () => {
    bell.start();
    setPage();
  };
  const sorted = history.filter(
    (t) =>
      (mode !== 'history' || archive === 'all' || archive === t.scope) &&
      matches(q, t.input, ...t.messages.map((m) => m.content))
  );
  const prompts = teacher
    ? ['核对未交作业名单', '汇总最近课堂复盘高频卡点', '生成下节课 10 分钟复讲提纲']
    : ['讲讲我最近的错题', '结合课程资料讨论', '帮我梳理最近的薄弱点'];
  const icons = teacher
    ? [ClipboardList, ChartNoAxesColumn, Presentation]
    : [NotebookPen, BookOpen, MessageCircle];
  const changes: Mode[] = teacher ? ['missing', 'doubts', 'plan'] : ['mistake', 'reading'];
  const suggestions = (
    <>
      {prompts.map((p, i) => {
        const Icon = icons[i];
        return (
          <button
            className="de-line"
            key={p}
            onClick={() => {
              if (teacher && scope === 'all' && target) bell.changeScope(target);
              setPage(changes[i]);
              if (!changes[i]) append(p);
            }}
          >
            <Icon />
            {p}
            <ArrowUpRight />
          </button>
        );
      })}
    </>
  );
  const chats = (n: number) =>
    sorted.slice(0, n).map((t) => (
      <button
        className="de-line bd-entry"
        key={t.id}
        onClick={() => {
          bell.select(t.id);
          setPage(t.point?.mode);
          select(t.point?.selected || '');
          mark(t.point?.quote || '');
        }}
      >
        <MessageCircle />
        <span>{t.messages[0]?.content || t.input}</span>
        <small>
          {t.busy ? '思考中' : t.input ? '草稿' : teacher ? label(t.scope) : course}　·　
          {new Date(t.at).toLocaleDateString('zh-CN')}
        </small>
        <ChevronRight />
      </button>
    ));
  const recent = (
    <button
      className="pg-link"
      onClick={() => {
        filter('all');
        setPage('history');
      }}
    >
      <History />
      最近对话
    </button>
  );
  const scopePicker = teacher ? (
    <Select
      label="助教班级"
      options={mode && ['doubts', 'plan', 'missing'].includes(mode) ? rooms : options}
      value={scope}
      change={(id) => {
        bell.changeScope(id);
        select('');
      }}
    />
  ) : (
    <small title={course}>{course}</small>
  );
  const title = mode ? modes[mode] : '对话';
  const context =
    mode === 'reading' && file
      ? '《' + file.name + '》\n' + (quote || file.textContent?.slice(0, 1600) || '')
      : mode === 'mistake' && error
        ? error.q.prompt +
          '\n我的回答 ' +
          (error.q.options?.[Number(error.value)] ?? error.value) +
          '\n' +
          (error.q.explanation || '')
        : focus && mode === 'plan'
          ? focus.l.lessonTitle + '\n' + focus.d.text
          : '';
  const conversation = (
    <Chat
      key={active.id}
      bell={bell}
      point={point}
      context={context}
      prompts={() => setPage('prompts')}
      teacher={teacher}
      placeholder={
        mode === 'reading' ? '和小铃讨论选中的段落…' : mode === 'mistake' ? '哪一步没想明白？' : undefined
      }
    />
  );
  if (!workspace)
    return (
      <div className="bd-home">
        <header className="cu-head">
          <Return back={back} />
          <h1>小铃</h1>
          <div className="cu-end">{recent}</div>
          {scopePicker}
        </header>
        <div className="bd-welcome">
          <div>
            <i />
            <h1>{s ? '你好呀，我是小铃' : state.opsConfig.teacherName.slice(0, 1) + '老师好，我是小铃'}</h1>
            <p>
              {s
                ? '今天想一起弄懂哪一道题？'
                : label(scope) +
                  '　·　' +
                  (scope === 'all' ? state.students.length : students.length) +
                  ' 人'}
            </p>
          </div>
          <div className="bd-art" />
        </div>
        {conversation}
        <div className="pg-scroll bd-suggestions">
          <div className="pg-row">
            <h3>常用提问</h3>
            <button onClick={() => setPage('prompts')}>
              全部 <ChevronRight />
            </button>
          </div>
          {suggestions}
          {!!history.length && (
            <>
              <h3 className="pg-gap">接着上次聊</h3>
              {chats(3)}
            </>
          )}
        </div>
      </div>
    );
  const plan = focus
    ? [
        ['0–2 分钟', '回看课堂疑问', focus.d.text],
        [
          '2–5 分钟',
          '找出分歧',
          focus.l.aiRecap?.painPoints || '请同学各写一个判断，标出两种解释中不同的条件。',
        ],
        [
          '5–8 分钟',
          '对照例子',
          focus.l.aiRecap?.nextAdvice || '沿用本讲例子，只改变一个条件，请学生解释结果的变化。',
        ],
        [
          '8–10 分钟',
          '随堂快问',
          focus.l.pollSummary?.question || '换一个例子，刚才的判断还成立吗？请说明理由。',
        ],
      ]
    : [];
  const outline = plan.map((r) => r.join('　')).join('\n');
  return (
    <>
      <Trail back={() => (mode ? setPage() : bell.start())} items={[['小铃', start], [title]]}>
        {mode !== 'history' && scopePicker}
        {mode !== 'history' && recent}
        <button className="pg-link" onClick={start}>
          <SquarePen />
          新对话
        </button>
      </Trail>
      {mode === 'history' ? (
        <section className="bd-library pg-column">
          <div className="pg-row">
            <Find label="搜索对话" value={q} change={search} />
            {teacher && <Select label="筛选班级" options={options} value={archive} change={filter} />}
          </div>
          <div className="pg-scroll">
            {chats(sorted.length)}
            {!sorted.length && <Empty text="暂无相关对话" />}
          </div>
        </section>
      ) : mode === 'prompts' ? (
        <section className="bd-library pg-scroll">
          <div className="de-theme">
            <div>
              <h2>{course}</h2>
              <small>{teacher ? label(scope) : '常用提问'}</small>
            </div>
            <div className="de-mascot" />
          </div>
          {suggestions}
          {s &&
            state.knowledgePoints.map((k) => (
              <button
                className="de-line"
                key={k.id}
                onClick={() => {
                  append('请用一个例子讲讲「' + k.title + '」的易错点。');
                  setPage();
                }}
              >
                <BookOpen />
                {k.title}
                <ArrowUpRight />
              </button>
            ))}
        </section>
      ) : mode === 'missing' ? (
        <Missing key={target} state={state} cls={target} students={students} dispatch={dispatch} />
      ) : mode === 'doubts' ? (
        <div className="pg-split">
          <article className="pg-scroll">
            <h2>{label(target)}</h2>
            {list.map((x) => (
              <button
                className="pg-item"
                key={x.l.id + x.d.id}
                aria-pressed={x === focus}
                onClick={() => select(x.d.id)}
              >
                <span>
                  <b>{x.d.text}</b>
                  <small>{topic(x.l)}</small>
                </span>
                <em>{x.d.upvotes}</em>人
              </button>
            ))}
            {!focus && <Empty text="该班暂无归档的课堂疑问" />}
          </article>
          <aside className="pg-column">
            {focus && (
              <>
                <section className="pg-scroll bd-insight">
                  <small>小铃　·　备课建议</small>
                  <h2>{focus.d.text}</h2>
                  <p>{focus.l.aiRecap?.nextAdvice || '结合本讲资料拆解问题，邀请学生对照例子再说一遍。'}</p>
                  <button
                    className="pg-link"
                    onClick={() => {
                      bell.remember(point);
                      props.recap?.(focus.l.id, target, focus.d.id);
                    }}
                  >
                    <BookOpen />
                    查看本讲疑问 <ArrowUpRight />
                  </button>
                </section>
                <button className="cu-btn main" onClick={() => view('plan')}>
                  生成 10 分钟复讲提纲 <ArrowRight />
                </button>
              </>
            )}
          </aside>
        </div>
      ) : mode === 'plan' ? (
        <div className="pg-split reverse bd-two">
          {conversation}
          <aside className="pg-scroll bd-paper">
            {focus ? (
              <>
                <div className="pg-row">
                  <small>复讲提纲　·　草稿</small>
                  <CopyText value={outline} />
                </div>
                <h1>{topic(focus.l)}</h1>
                {plan.map(([t, h, b]) => (
                  <div className="bd-interval" key={t}>
                    <em>{t}</em>
                    <div>
                      <h3>{h}</h3>
                      <p>{b}</p>
                    </div>
                  </div>
                ))}
                <button className="cu-btn main" onClick={() => props.quiz?.(target, outline)}>
                  带入出题 <ArrowRight />
                </button>
              </>
            ) : (
              <Empty text="暂无可用课堂疑问" />
            )}
          </aside>
        </div>
      ) : mode === 'reading' || mode === 'mistake' ? (
        <div className="pg-split bd-two">
          <article className="pg-scroll bd-document">
            {mode === 'reading' ? (
              file ? (
                <>
                  <Select
                    label="阅读资料"
                    value={file.id}
                    options={files.map((f) => [f.id, f.name])}
                    change={(id) => {
                      select(id);
                      mark('');
                    }}
                  />
                  <h2>{file.name}</h2>
                  {file.textContent?.trim() ? (
                    file.textContent
                      .split(/\n+/)
                      .filter(Boolean)
                      .map((p, i) => (
                        <button
                          className="bd-paragraph"
                          key={i}
                          aria-pressed={quote === p}
                          onClick={() => mark(p === quote ? '' : p)}
                        >
                          {p}
                        </button>
                      ))
                  ) : (
                    <p>
                      {file.chapter}　·　{file.fileType}　·　{file.sizeLabel}
                    </p>
                  )}
                  <button
                    className="pg-link"
                    onClick={() => {
                      bell.remember(point);
                      props.read?.(file.id);
                    }}
                  >
                    <BookOpen />
                    打开课程资料 <ArrowUpRight />
                  </button>
                </>
              ) : (
                <Empty text="暂无可阅读的资料" />
              )
            ) : error ? (
              <>
                <Select
                  label="选择错题"
                  value={errorKey(error)}
                  change={select}
                  options={errors.map((x) => [errorKey(x), x.pkg.title + '　·　第 ' + (x.index + 1) + ' 题'])}
                />
                <h2>{error.q.prompt}</h2>
                <QuestionDiagram prompt={error.q.prompt} />
                {error.q.options?.map((o, i) => (
                  <div
                    className="bd-option"
                    key={i}
                    data-mark={i === error.value ? 'wrong' : i === error.q.correctIndex ? 'right' : ''}
                  >
                    <b>{String.fromCharCode(65 + i)}</b>
                    <span>{o}</span>
                    {i === error.value ? '我的选择' : i === error.q.correctIndex ? '正确答案' : ''}
                  </div>
                )) || (
                  <blockquote>
                    我的作答　{error.value}
                    <br />
                    参考答案　{error.q.referenceAnswer}
                  </blockquote>
                )}
                <p>{error.q.explanation}</p>
                <button
                  className="pg-link"
                  onClick={() => {
                    bell.remember(point);
                    props.paper?.(error.pkg.id, error.index);
                  }}
                >
                  回到原答卷 <ArrowUpRight />
                </button>
              </>
            ) : (
              <Empty text="暂无可关联的已批错题" />
            )}
          </article>
          <aside className="pg-column">
            {quote && <blockquote className="bd-quote">引用原文　{quote}</blockquote>}
            {conversation}
          </aside>
        </div>
      ) : (
        conversation
      )}
    </>
  );
}
function Chat({
  bell,
  context,
  teacher,
  prompts,
  placeholder,
  point,
}: {
  bell: Bell;
  point?: ReadingPoint;
  context: string;
  teacher: boolean;
  prompts: () => void;
  placeholder?: string;
}) {
  const {
    active: { messages, input, busy },
    send,
    draft,
    failed,
  } = bell;
  const last = messages.at(-1);
  const [done, finish] = useState(last?.id),
    [error, notify] = useState(false);
  const revealing = last?.role === 'assistant' && last.id !== done;
  const end = useCallback(() => finish(last?.id), [last?.id]);
  const log = useRef<HTMLDivElement>(null),
    body = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useEffect(() => {
    const el = log.current;
    if (!el || !body.current) return;
    if (last?.role === 'user') follow.current = true;
    const observer = new ResizeObserver(() => {
      if (follow.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(body.current);
    observer.observe(el);
    return () => observer.disconnect();
  }, [last?.id]);
  const submit = () => {
    if (!busy && input.trim()) send(input, bell.active.scope, context, point);
  };
  return (
    <div className="bd-chat pg-column">
      {!!messages.length && (
        <div
          className="pg-scroll bd-log"
          ref={log}
          onScroll={(e) => {
            const el = e.currentTarget;
            follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 54;
          }}
        >
          <div ref={body} role="log">
            {messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="bd-me">
                  {m.content}
                </div>
              ) : (
                <section className="bd-reply" key={m.id}>
                  <div>
                    <Bunny mood={revealing ? 'answering' : 'idle'} compact />
                    <b>小铃</b>
                  </div>
                  {revealing && m === last ? (
                    <SoftReply text={m.content} onComplete={end} />
                  ) : (
                    <>
                      <Reply text={m.content} />
                      <CopyText value={m.content.replace(/\*\*/g, '')} label="复制回答" />
                    </>
                  )}
                </section>
              )
            )}
            {busy && (
              <div className="pg-row" role="status">
                <Bunny mood="thinking" compact />
                思考中…
              </div>
            )}
          </div>
        </div>
      )}
      {!messages.length && !input && context && (
        <div className="bd-hint">
          <b>
            {teacher ? '一起打磨这份提纲' : point?.mode === 'reading' ? '一起读这份资料' : '从哪一步开始？'}
          </b>
          {(teacher
            ? ['换一个更直观的例子', '设计一道随堂快问']
            : point?.mode === 'reading'
              ? ['梳理这份资料的重点', '结合一个例子讲解这段内容']
              : ['帮我找出错因', '分步骤提示，先不说答案']
          ).map((text) => (
            <button className="de-line" key={text} onClick={() => draft(input ? input + '\n' + text : text)}>
              {text}
              <ArrowUpRight />
            </button>
          ))}
        </div>
      )}
      <div className="bd-composer">
        <textarea
          placeholder={placeholder || (teacher ? '和小铃聊聊教学…' : '给小铃发消息…')}
          aria-label="给小铃发消息"
          value={input}
          onChange={(e) => {
            draft(e.target.value);
            notify(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <div className="pg-row">
          <button className="pg-link" onClick={prompts}>
            <PlusCircle />
            常用提问
          </button>
          {(error || failed) && (
            <small role="status">{error ? '听写不可用，请检查麦克风权限' : '本次对话未能保存'}</small>
          )}
          {revealing ? (
            <button onClick={end}>立即显示完整回复</button>
          ) : (
            <Dictation onText={draft} onUnavailable={() => notify(true)} />
          )}
          <button aria-label="发送" className="cu-btn main" disabled={busy || !input.trim()} onClick={submit}>
            <ArrowUp />
          </button>
        </div>
      </div>
    </div>
  );
}

function Missing({
  state,
  cls,
  students,
  dispatch,
}: {
  state: AppState;
  cls: string;
  students: StudentProfile[];
  dispatch: MailDispatch;
}) {
  const tasks = state.taskPackages.filter(
    (p) => p.classId === cls && (!p.courseName || p.courseName === state.opsConfig.courseTitle)
  );
  const pending = (task: TaskPackage) => missingStudents(task, students);
  const [id, change] = useState(() => tasks.find((t) => pending(t).length)?.id);
  const pkg = tasks.find((t) => t.id === id) || tasks[0];
  const [selection, set] = useState<string[]>([]),
    [preview, show] = useState(false),
    [note, inform] = useState(''),
    [words, write] = useState<string>();
  if (!pkg) return <Empty text="该班暂无作业" />;
  const people = pending(pkg),
    chosen = people.filter((s) => selection.includes(s.id));
  const text =
    words ?? '《' + pkg.title + '》尚未提交，截止时间为 ' + pkg.deadline + '。如有疑问，欢迎随时联系我。';
  return (
    <>
      <div className="pg-row">
        <h2>{preview ? '分别私信 ' + chosen.length + ' 位同学' : '核对未交名单'}</h2>
        <Select
          label="选择任务"
          value={pkg.id}
          options={tasks.map((t) => [t.id, t.title])}
          change={(v) => {
            change(v);
            show(false);
            set([]);
            write(undefined);
            inform('');
          }}
        />
      </div>
      <div className="pg-split">
        <section className="pg-column">
          <div className="pg-row">
            <h3>{preview ? '收件人' : '未交学生　' + people.length + ' 人'}</h3>
            <small>已选 {chosen.length} 人</small>
          </div>
          <div className="pg-scroll">
            {(preview ? chosen : people).map((s) => (
              <label key={s.id} className="de-line">
                {!preview && (
                  <input
                    type="checkbox"
                    checked={selection.includes(s.id)}
                    onChange={(e) =>
                      set(e.target.checked ? [...selection, s.id] : selection.filter((id) => id !== s.id))
                    }
                  />
                )}{' '}
                {s.name}
                <small>{s.studentNo}</small>
              </label>
            ))}
            {!people.length && <Empty text="本班已全部提交" />}
          </div>
        </section>
        <aside className="pg-column">
          <h3>{preview ? '对方看到的消息' : '编辑提醒'}</h3>
          <small>每人单独收到一条私信</small>
          {preview ? (
            <blockquote className="pg-scroll">{text}</blockquote>
          ) : (
            <textarea
              aria-label="提醒正文"
              className="bd-remind"
              value={text}
              onChange={(e) => write(e.target.value)}
            />
          )}
          {note && <p role="status">{note}</p>}
          <footer>
            {preview && (
              <button className="cu-btn" onClick={() => show(false)}>
                返回修改
              </button>
            )}
            <button
              className="cu-btn main"
              disabled={!chosen.length || !text.trim()}
              onClick={() => {
                if (!preview) {
                  show(true);
                  return;
                }
                if (
                  dispatch({
                    kind: 'teacher',
                    ids: chosen.map((s) => s.id),
                    classId: cls,
                    task: pkg.id,
                    text: text.trim(),
                  })
                ) {
                  inform('已分别发送 ' + chosen.length + ' 条提醒');
                  set([]);
                  show(false);
                } else {
                  inform('未能发送，请重新核对名单');
                  show(false);
                }
              }}
            >
              {preview ? '分别发送' : '预览提醒'} <ArrowRight />
            </button>
          </footer>
        </aside>
      </div>
    </>
  );
}
