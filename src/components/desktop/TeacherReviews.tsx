import { useState, useEffect } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Minus,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import type { AppState, TaskPackage, TaskClassSubmission as Sub, StudentProfile } from '../../types';
import type { Review, BatchReview } from '../../services/taskSubmission';
import type { TeacherHomeView } from '../mobile/TeacherHomeFlow';
import { promptsOf } from '../mobile/ExtensionNotebook';
import { Empty, Find, Trail, WindowPane, matches, usePager } from './CourseUI';
import {
  Tabs,
  KindFilter,
  Photos,
  Picker,
  Prompt,
  ReadAnswer,
  Reference,
  scoreOf,
  statusLabels,
  failure,
} from './PaperUI';

type Props = {
  state: AppState;
  view: TeacherHomeView;
  back: () => void;
  open: (v: TeacherHomeView) => void;
  review: Review;
  batch: BatchReview;
  nudge: (studentId: string, context?: string) => void;
};
type PaperProps = Props & { pkg: TaskPackage };
type Draft = { score: string; comment: string; signature: string };
const signature = (s: Sub) => JSON.stringify([s.reviewStatus, s.teacherScore, s.teacherComment]);
const draftKey = (p: TaskPackage, s: Sub) => 'afterbell.review.v1.' + p.id + '.' + s.id;
function draft(p: TaskPackage, s: Sub): Draft | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(draftKey(p, s)) || 'null');
    return saved?.signature === signature(s) ? saved : undefined;
  } catch {
    return undefined;
  }
}
function saveDraft(p: TaskPackage, s: Sub, d?: Draft) {
  try {
    const key = draftKey(p, s);
    if (d) sessionStorage.setItem(key, JSON.stringify(d));
    else sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
const allImages = (s: Sub) =>
  s.questionImages ? Object.values(s.questionImages).flat() : s.attachmentImages || [];
function roster(p: TaskPackage, state: AppState) {
  const papers = p.classSubmissions || [],
    sent = new Set(papers.map((s) => s.studentId));
  const missing = state.students.filter((s) => s.classId === p.classId && !sent.has(s.id));
  const pending = papers.filter((s) => s.reviewStatus === 'needs_teacher');
  const graded = papers.filter((s) => s.reviewStatus !== 'needs_teacher');
  return { papers, missing, pending, graded, total: papers.length + missing.length };
}
function className(p: TaskPackage, state: AppState) {
  return state.classes.find((c) => c.id === p.classId)?.name || p.className || '当前班级';
}

export function TeacherReviews(props: Props) {
  const { view, state, back } = props;
  if (view.level === 'class_review_detail') {
    const pkg = state.taskPackages.find((p) => p.id === view.packageId && p.classId === view.classId);
    return pkg ? <Submissions {...props} pkg={pkg} key={pkg.id} /> : <Empty text="未找到作业" reset={back} />;
  }
  return <Overview {...props} />;
}

function Overview({ state, open, view, back }: Props) {
  const cls = view.level === 'class_review_list' ? state.classes.find((c) => c.id === view.classId) : null;
  const [scope, choose] = useState(cls?.id || '');
  const [kind, category] = useState('');
  const [source, tab] = useState('');
  const [q, search] = useState('');
  const rows = state.taskPackages
    .filter(
      (p) =>
        (!scope || p.classId === scope) &&
        (!kind || p.category === kind) &&
        (!source || (p.taskOrigin || 'material_self') === source) &&
        matches(q, p.title, p.courseName, p.lessonTitle, className(p, state))
    )
    .map((p) => ({ p, ...roster(p, state) }))
    .sort((a, b) => Number(b.pending.length > 0) - Number(a.pending.length > 0));
  const { items, controls, go, page } = usePager(rows, 6);
  const next = rows.find((r) => r.pending.length);
  const show = (p: TaskPackage) =>
    open({ level: 'class_review_detail', packageId: p.id, classId: p.classId });
  return (
    <>
      {cls && <Trail back={back} items={[[cls.name, back], ['作业与批阅']]} />}
      <header className={'cu-head' + (cls ? ' small' : '')}>
        <h1>作业批阅</h1>
        <Find
          value={q}
          label="搜索任务名称"
          change={(v) => {
            search(v);
            go(0);
          }}
        />
        <button
          className="cu-btn main"
          onClick={() => open(cls ? { level: 'class_materials', classId: cls.id } : { level: 'materials' })}
        >
          <Plus />
          去出题
        </button>
      </header>
      {next && (
        <section className="hw-banner">
          <div>
            <h2>
              <em>{next.pending.length}</em> 份待过目
            </h2>
            <p title={next.p.title}>
              {className(next.p, state)}　·　{next.p.title}
            </p>
          </div>
          <button className="cu-btn" onClick={() => show(next.p)}>
            继续批阅
            <ArrowRight />
          </button>
        </section>
      )}
      <div className="cu-bar">
        <Tabs
          items={[
            ['', '全部任务'],
            ['lesson_post', '课后巩固'],
            ['material_self', '资料专题'],
          ]}
          value={source}
          change={(v) => {
            tab(v);
            go(0);
          }}
        />
        <div className="cu-end" />
        {!cls && (
          <select
            aria-label="筛选班级"
            value={scope}
            onChange={(e) => {
              choose(e.target.value);
              go(0);
            }}
          >
            <option value="">全部班级</option>
            {state.classes.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        <KindFilter
          value={kind}
          change={(v) => {
            category(v);
            go(0);
          }}
        />
      </div>
      <div className="hw-assignment cu-tabletop">
        <span>任务名称</span>
        <span>班级</span>
        <span>已交 / 应交</span>
        <span>未交</span>
        <span>待过目</span>
        <span>截止时间</span>
      </div>
      <div className="cu-scroll" key={page}>
        {items.map(({ p, papers, total, missing, pending }) => (
          <button key={p.id} className="hw-assignment" onClick={() => show(p)}>
            <span title={p.title}>
              <strong>{p.title}</strong>
              <small>
                {p.category}　·　{p.questions.length} 题
              </small>
            </span>
            <span title={className(p,state)}>{className(p, state)}</span>
            <span>
              {papers.length} / {total}
            </span>
            <span>{missing.length} 人</span>
            {pending.length ? <em>{pending.length} 份</em> : <span>—</span>}
            <time>{p.deadline}</time>
            <ChevronRight />
          </button>
        ))}
        {!items.length && (
          <Empty
            text="没有匹配的任务"
            reset={() => {
              category('');
              tab('');
              choose(cls?.id || '');
              search('');
              go(0);
            }}
          />
        )}
      </div>
      {controls}
    </>
  );
}
function Original({ pkg, close, initial = 0 }: { pkg: TaskPackage; close: () => void; initial?: number }) {
  const [i, go] = useState(initial);
  const q = pkg.questions[i];
  return (
    <WindowPane title="查看原题" close={close}>
      <Picker pkg={pkg} index={i} change={go} />
      <div className="cu-scroll" key={i}>
        {q ? (
          <>
            <Prompt q={q} index={i} />
            {q.options?.map((o, j) => (
              <p key={j}>
                {String.fromCharCode(65 + j)}　{o}
              </p>
            ))}
            <Reference q={q} />
            {pkg.enableExtension && (
              <>
                <h3>选做拓展</h3>
                {promptsOf(q).map((text, j) => (
                  <p key={j}>
                    {j + 1}. {text}
                  </p>
                ))}
              </>
            )}
          </>
        ) : (
          <p>暂无题目</p>
        )}
      </div>
    </WindowPane>
  );
}
function Submissions(props: PaperProps) {
  const { pkg, state, back, review, batch, nudge } = props;
  const { papers, missing, pending, graded, total } = roster(pkg, state);
  const direct = props.view.level === 'class_review_detail' ? props.view.submissionId : undefined;
  const [mode, tab] = useState(direct ? (pending.some(p=>p.id===direct) ? 'pending':'graded') : pending.length ? 'pending' : graded.length ? 'graded' : 'missing');
  const [q, search] = useState('');
  const [sort, reverse] = useState(false);
  const [selected, pick] = useState('');
  const [paper, inspect] = useState(direct || '');
  const [modal, show] = useState<'batch' | 'original' | 'remind' | null>(null);
  const [targets, choose] = useState<string[]>([]);
  const [sent, record] = useState<string[]>([]);
  const [note, notify] = useState('');
  useEffect(() => {
    if (note) {
      const id = setTimeout(() => notify(''), 3200);
      return () => clearTimeout(id);
    }
  }, [note]);
  const outstanding = mode === 'missing';
  const absent = missing.filter((s) => matches(q, s.name, s.studentNo));
  const byDate = (a: Sub, b: Sub) => (sort ? 1 : -1) * a.submittedAt.localeCompare(b.submittedAt);
  const pageSize = 7;
  const list = (mode === 'pending' ? pending : graded)
    .filter((s) => matches(q, s.studentName, s.studentNo))
    .sort(byDate);
  const { go, page, items, controls } = usePager<Sub | StudentProfile>(outstanding ? absent : list, pageSize);
  const rows = outstanding ? [] : (items as Sub[]);
  const current = rows.find((s) => s.id === selected) || rows[0];
  const revisions = pending.filter((s) => s.previous);
  const showRevisions = !q && !current && mode === 'graded' && revisions.length > 0;
  // Follow a returned paper by its new submission ID and the current sort order.
  function reviewRevision() {
    const ordered = [...pending].sort(byDate);
    const index = ordered.findIndex((s) => s.previous);
    if (index < 0) return;
    const next = ordered[index];
    change('pending');
    go(Math.floor(index / pageSize));
    pick(next.id);
    enter(next.id);
  }
  const focus = papers.find((s) => s.id === paper);
  const ready = missing.filter((s) => targets.includes(s.id) && !sent.includes(s.id));
  function reset() {
    go(0);
    pick('');
  }
  function change(v: string) {
    tab(v);
    reset();
    search('');
  }
  function returnToList() {
    if (direct) return back();
    inspect('');
    if (mode === 'pending' && !pending.length) change('graded');
  }
  function confirmed(s: Sub, next?: Sub, returned = false) {
    const last = mode === 'pending' && pending.length === 1;
    const remaining = list.filter((x) => x.id !== s.id);
    const target = next || remaining[Math.min(list.indexOf(s), remaining.length - 1)];
    if (last) change('graded');
    else if (target) {
      const order = mode === 'pending' ? remaining : list;
      go(Math.floor(order.indexOf(target) / pageSize));
      pick(target.id);
    }
    inspect(next?.id || '');
    notify(
      returned ? '已退回订正' : last ? '本次待过目答卷已全部处理' : '已确认 ' + s.studentName + ' 的答卷'
    );
  }
  function enter(id: string) {
    notify('');
    inspect(id);
  }
  const preview = (
    <button className="cu-btn" onClick={() => show('original')}>
      <BookOpen />
      查看原题
    </button>
  );
  return (
    <>
      {note && !showRevisions && (
        <div className="cu-toast" role="status">
          {note}
        </div>
      )}
      {paper && focus ? (
        <Grade
          {...props}
          key={paper}
          sub={focus}
          list={list}
          close={returnToList}
          inspect={(id) => {
            pick(id);
            inspect(id);
            go(Math.floor(list.findIndex((s) => s.id === id) / pageSize));
          }}
          confirmed={confirmed}
        />
      ) : paper ? (
        <>
          <Trail back={returnToList} items={[[pkg.title]]} />
          <div className="hw-note">
            <h2>答卷已更新</h2>
            <p>请返回名单，打开最新提交。</p>
            <button className="cu-btn" onClick={returnToList}>
              返回名单
            </button>
          </div>
        </>
      ) : (
        <>
          <Trail back={back} items={[['作业批阅', back], [className(pkg, state)], ['提交与批阅']]}>
            {preview}
          </Trail>
          <header className="hw-title">
            <div>
              <h1 title={pkg.title}>{pkg.title}</h1>
              <small>
                {pkg.courseName || state.opsConfig.courseTitle}　·　{pkg.category}　·　{pkg.deadline} 截止
              </small>
            </div>
            <div>
              <b>{papers.length}</b> / {total} 已交
              <progress value={papers.length} max={total || 1} />
            </div>
          </header>
          <div className="cu-bar">
            <Tabs
              items={[
                ['pending', '待过目', pending.length],
                ['graded', '已批改', graded.length],
                ['missing', '未提交', missing.length],
              ]}
              value={mode}
              change={change}
            />
            <div className="cu-end" />
            <Find
              label="搜索姓名或学号"
              value={q}
              change={(v) => {
                search(v);
                reset();
              }}
            />
            {outstanding ? (
              <button className="cu-btn" onClick={() => show('remind')} disabled={!ready.length}>
                提醒 {ready.length} 人
              </button>
            ) : (
              <button className="cu-btn" onClick={() => show('batch')}>
                批量采纳
              </button>
            )}
          </div>
          {outstanding ? (
            <div className="cu-list">
              <div className="cu-tabletop">
                <label>
                  <input
                    type="checkbox"
                    checked={
                      !!absent.length && absent.every((s) => sent.includes(s.id) || targets.includes(s.id))
                    }
                    onChange={(e) =>
                      choose(
                        e.target.checked
                          ? Array.from(new Set([...targets, ...absent.map((s) => s.id)]))
                          : targets.filter((id) => !absent.some((s) => s.id === id))
                      )
                    }
                  />
                  全选筛选结果
                </label>
                <span>{absent.length} 人未提交</span>
              </div>
              <div className="cu-scroll" key={page}>
                {(items as StudentProfile[]).map((s) => (
                  <div className="hw-absent" key={s.id}>
                    <label>
                      <input
                        type="checkbox"
                        disabled={sent.includes(s.id)}
                        checked={ready.includes(s)}
                        onChange={(e) =>
                          choose(e.target.checked ? [...targets, s.id] : targets.filter((id) => id !== s.id))
                        }
                      />
                      {s.name}　<small>{s.studentNo}</small>
                    </label>
                    <button
                      className="cu-btn"
                      disabled={sent.includes(s.id)}
                      onClick={() => {
                        choose([s.id]);
                        show('remind');
                      }}
                    >
                      <MessageCircle />
                      {sent.includes(s.id) ? '已提醒' : '发送提醒'}
                    </button>
                  </div>
                ))}
                {!items.length && <Empty text="没有符合条件的未交学生" />}
              </div>
              {controls}
            </div>
          ) : showRevisions ? (
            <Empty text={revisions.length === 1
              ? revisions[0].studentName + ' 已重新提交答卷'
              : revisions.length + ' 份订正答卷待复核'}>
              <button className="cu-btn main" onClick={reviewRevision}>
                复核订正答卷 <ArrowRight />
              </button>
            </Empty>
          ) : !current ? (
            <Empty
              text={q ? '未找到学生' : mode === 'pending' ? '没有待过目的答卷' : '暂无已批改答卷'}
              reset={q ? () => search('') : undefined}
            >
              {!q && mode === 'graded' && pending.length > 0 && (
                <button className="cu-btn" onClick={() => change('pending')}>查看待过目答卷 <ArrowRight /></button>
              )}
            </Empty>
          ) : (
            <div className="cu-split hw-roster">
              <div className="cu-list">
                <div className="hw-person cu-tabletop">
                  <span>学生</span>
                  <button
                    onClick={() => {
                      reverse(!sort);
                      reset();
                    }}
                  >
                    提交时间 {sort ? '↑' : '↓'}
                  </button>
                  <span>{mode === 'pending' ? '预评' : '分数'}</span>
                  <span>{mode === 'pending' ? '待核对内容' : '状态'}</span>
                </div>
                <div className="cu-scroll" key={page}>
                  {rows.map((s) => (
                    <button
                      key={s.id}
                      className="hw-person"
                      aria-pressed={current === s}
                      onClick={() => pick(s.id)}
                      onDoubleClick={() => enter(s.id)}
                    >
                      <span>
                        <strong>{s.studentName}</strong>
                        <small>{s.studentNo}</small>
                      </span>
                      <time>{s.submittedAt.replace(/^\d{4}-/, '')}</time>
                      <b>
                        {s.reviewStatus === 'needs_revision' ? '暂记 ' : ''}
                        {scoreOf(s)}
                      </b>
                      <span title={s.uncertainReason}>
                        {draft(pkg, s)
                          ? '有草稿'
                          : s.previous && s.reviewStatus === 'needs_teacher'
                            ? '重新提交'
                            : s.reviewStatus === 'needs_teacher'
                              ? s.uncertainReason || '请复核'
                              : statusLabels[s.reviewStatus]}
                      </span>
                    </button>
                  ))}
                </div>
                {controls}
              </div>
              <aside className="cu-side hw-preview" key={current.id}>
                <div className="cu-scroll">
                  <div className="cu-section">
                    <h2>{current.studentName}</h2>
                    <em className="cu-end">
                      {current.reviewStatus === 'needs_revision' ? '暂记 ' : ''}
                      {scoreOf(current)} 分
                    </em>
                  </div>
                  <small>
                    {current.studentNo}　·　{current.submittedAt}　·　{statusLabels[current.reviewStatus]}
                  </small>
                  <h3>
                    AI 预评　<small>演示 · {current.aiScore} 分</small>
                  </h3>
                  <p>{current.uncertainReason || current.aiNote}</p>
                  {!!current.teacherComment && (
                    <div className="hw-note">
                      <small>{current.reviewStatus === 'needs_revision' ? '订正说明' : '教师评语'}</small>
                      <p>{current.teacherComment}</p>
                    </div>
                  )}
                  <Photos images={allImages(current)} />
                  {current.shortAnswerText && <p>{current.shortAnswerText}</p>}
                </div>
                <footer>
                  <button className="cu-btn main" onClick={() => enter(current.id)}>
                    查看完整答卷
                    <ArrowRight />
                  </button>
                  {['needs_teacher', 'ai_passed'].includes(current.reviewStatus) && !draft(pkg, current) && (
                    <button
                      className="cu-btn"
                      onClick={() => {
                        if (review(pkg.id, current.id, 'teacher_confirmed', current.aiScore))
                          confirmed(current);
                        else notify(failure);
                      }}
                    >
                      采纳 {current.aiScore} 分
                    </button>
                  )}
                </footer>
              </aside>
            </div>
          )}
          {modal === 'original' && <Original pkg={pkg} close={() => show(null)} />}
          {modal === 'batch' && (
            <Batch
              pkg={pkg}
              close={() => show(null)}
              batch={batch}
              done={(n) => {
                show(null);
                notify('已确认 ' + n + ' 份答卷');
                change('graded');
              }}
            />
          )}
          {modal === 'remind' && (
            <WindowPane title="确认发送提醒" close={() => show(null)}>
              <p>
                {pkg.title}　·　{ready.length} 人
              </p>
              <div className="cu-scroll">
                {ready.map((s) => (
                  <button
                    className="cu-link"
                    key={s.id}
                    aria-label={'移除 ' + s.name}
                    onClick={() => choose(targets.filter((id) => id !== s.id))}
                  >
                    {s.name}
                    <small>{s.studentNo}</small>
                    <X className="cu-end" />
                  </button>
                ))}
              </div>
              <footer>
                <button className="cu-btn" onClick={() => show(null)}>
                  取消
                </button>
                <button
                  className="cu-btn main"
                  disabled={!ready.length}
                  onClick={() => {
                    ready.forEach((s) => nudge(s.id, pkg.title));
                    record([...sent, ...ready.map((s) => s.id)]);
                    choose([]);
                    show(null);
                    notify('已提醒 ' + ready.length + ' 人');
                  }}
                >
                  确认提醒 {ready.length} 人
                </button>
              </footer>
            </WindowPane>
          )}
        </>
      )}
    </>
  );
}

function Batch({
  pkg,
  batch,
  done,
  close,
}: {
  pkg: TaskPackage;
  batch: BatchReview;
  done: (n: number) => void;
  close: () => void;
}) {
  const [snapshot] = useState(() => pkg.classSubmissions || []);
  const [auto, include] = useState(true),
    [manual, includeManual] = useState(false),
    [err, error] = useState('');
  const eligible = snapshot.filter((s) => !draft(pkg, s));
  const ai = eligible.filter((s) => s.reviewStatus === 'ai_passed'),
    pending = eligible.filter((s) => s.reviewStatus === 'needs_teacher');
  const selected = [...(auto ? ai : []), ...(manual ? pending : [])];
  const confirm = () => {
    const current = new Map(pkg.classSubmissions?.map((s) => [s.id, s]));
    if (
      !selected.length ||
      selected.some((s) => current.get(s.id)?.reviewStatus !== s.reviewStatus || draft(pkg, s)) ||
      !batch(
        pkg.id,
        selected.map((s) => s.id)
      )
    )
      error(failure);
    else done(selected.length);
  };
  return (
    <WindowPane title="批量采纳 AI 预评" close={close}>
      <p>
        {pkg.className}　·　{pkg.title}
      </p>
      <div className="cu-scroll hw-batch">
        <label>
          <input
            type="checkbox"
            checked={auto}
            disabled={!ai.length}
            onChange={(e) => include(e.target.checked)}
          />
          AI 初审 <b>{ai.length} 份</b>
        </label>
        <label>
          <input
            type="checkbox"
            checked={manual}
            disabled={!pending.length}
            onChange={(e) => includeManual(e.target.checked)}
          />
          待过目 <b>{pending.length} 份</b>
        </label>
        <small>已排除复核、退回与有批阅草稿的答卷。范围为本次任务全部分页。</small>
        <details>
          <summary>核对名单（{selected.length}）</summary>
          {selected.map((s) => (
            <p key={s.id}>
              {s.studentName}　{s.studentNo}　{s.aiScore} 分
            </p>
          ))}
        </details>
      </div>
      {err && <p role="alert">{err}</p>}
      <footer>
        <button className="cu-btn" onClick={close}>
          取消
        </button>
        <button className="cu-btn main" disabled={!selected.length} onClick={confirm}>
          确认采纳 {selected.length} 份
        </button>
      </footer>
    </WindowPane>
  );
}

function Grade({
  view,
  pkg,
  sub,
  list,
  review,
  close,
  inspect,
  confirmed,
}: PaperProps & {
  sub: Sub;
  list: Sub[];
  close: () => void;
  inspect: (id: string) => void;
  confirmed: (s: Sub, next?: Sub, returned?: boolean) => void;
}) {
  const linked = view.level === 'class_review_detail' && !!view.submissionId;
  const initial = linked && view.submissionId === sub.id ? view.questionIndex ?? 0 : 0;
  const [i, go] = useState(pkg.questions[initial] ? initial : 0);
  const [modal, show] = useState<'original' | 'return' | 'comment' | null>(null);
  const [err, error] = useState('');
  const [prior, compare] = useState(0);
  const [snapshot] = useState(() => signature(sub));
  const versions: Sub[] = [];
  for (let s = sub.previous; s; s = s.previous) versions.push(s);
  const original = { comment: sub.teacherComment || '', score: String(scoreOf(sub)), signature: snapshot };
  const [form, edit] = useState(() => draft(pkg, sub) || original);
  const changed = form.score !== original.score || form.comment !== original.comment;
  const score = Number(form.score);
  const valid = !!form.score.trim() && Number.isFinite(score) && score >= 0 && score <= 100;
  const locked = sub.reviewStatus === 'needs_revision' || signature(sub) !== snapshot;
  const q = pkg.questions[i];
  const j = list.findIndex((s) => s.id === sub.id);
  const next = list[j + 1];
  function update(patch: Partial<Draft>) {
    const d = { ...form, ...patch };
    edit(d);
    error(
      saveDraft(pkg, sub, d.comment === original.comment && d.score === original.score ? undefined : d)
        ? ''
        : '本页草稿未保存，请勿关闭。'
    );
  }
  function commit(returned = false, more = false) {
    if (!valid || locked || (returned && !form.comment.trim())) return;
    if (
      !review(pkg.id, sub.id, returned ? 'needs_revision' : 'teacher_confirmed', score, form.comment.trim())
    ) {
      error(failure);
      show(null);
      return;
    }
    saveDraft(pkg, sub);
    confirmed(sub, more ? next : undefined, returned);
  }
  const field = (
    <textarea
      aria-label="教师评语"
      readOnly={locked}
      value={form.comment}
      onChange={(e) => update({ comment: e.target.value })}
      placeholder="填写评语或订正说明…"
    />
  );
  return (
    <>
      <Trail back={close} items={[[linked ? '返回来源页' : '返回名单', close], [pkg.className || '提交与批阅'], [pkg.title]]}>
        <button className="cu-btn" onClick={() => show('original')}>
          <BookOpen />
          查看原题
        </button>
      </Trail>
      <div className="hw-work hw-grading">
        <article className="cu-list">
          <div className="cu-section">
            <h2>{sub.studentName}</h2>
            <small>
              {sub.studentNo}　·　{sub.submittedAt}
            </small>
            <button
              className="cu-icon cu-end"
              disabled={j <= 0}
              aria-label="上一份"
              onClick={() => inspect(list[j - 1].id)}
            >
              <ChevronLeft />
            </button>
            <small>
              {j + 1} / {list.length}
            </small>
            <button className="cu-icon" disabled={!next} aria-label="下一份" onClick={() => inspect(next.id)}>
              <ChevronRight />
            </button>
          </div>
          <Picker pkg={pkg} index={i} change={go} />
          <div className="cu-scroll hw-question-body" key={i}>
            {q && (
              <>
                <Prompt q={q} index={i} />
                {!!versions.length && (
                  <div className="hw-note">
                    <div className="cu-section">
                      <b>上次作答</b>
                      <select aria-label="历史版本" value={prior} onChange={(e) => compare(+e.target.value)}>
                        {versions.map((s, k) => (
                          <option key={s.id} value={k}>
                            第 {versions.length - k} 次　{s.submittedAt}
                          </option>
                        ))}
                      </select>
                      <small>暂记 {scoreOf(versions[prior])} 分</small>
                    </div>
                    <p>{versions[prior].teacherComment}</p>
                    <ReadAnswer q={q} sub={versions[prior]} correct={false} />
                  </div>
                )}
                <ReadAnswer q={q} sub={sub} />
                <Reference q={q} />
              </>
            )}
          </div>
        </article>
        <aside className="cu-side hw-grader">
          <div className="cu-section">
            <h2>批阅</h2>
            <small className="cu-end">{changed ? '草稿 · 未确认' : statusLabels[sub.reviewStatus]}</small>
          </div>
          <div className="cu-scroll">
            <div className="cu-section">
              <b>
                AI 预评　<small>演示</small>
              </b>
              <em className="cu-end">{sub.aiScore} 分</em>
            </div>
            <p>{sub.uncertainReason || sub.aiNote}</p>
            <div className="cu-section">
              <b>{sub.reviewStatus === 'needs_revision' ? '暂记分' : '教师总分'}</b>
              {!locked && (
                <button onClick={() => update({ score: original.score })}>
                  <RotateCcw />
                  恢复 {original.score} 分
                </button>
              )}
            </div>
            <div className="hw-score">
              <button
                aria-label="减一分"
                disabled={locked || !valid || score <= 0}
                onClick={() => update({ score: String(Math.max(0, score - 1)) })}
              >
                <Minus />
              </button>
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                aria-label="教师总分"
                readOnly={locked}
                value={form.score}
                onChange={(e) => update({ score: e.target.value })}
              />
              <button
                aria-label="加一分"
                disabled={locked || !valid || score >= 100}
                onClick={() => update({ score: String(Math.min(100, score + 1)) })}
              >
                <Plus />
              </button>
            </div>
            {!valid && <p role="alert">请输入 0 到 100 分</p>}
            <div className="cu-section">
              <b>评语或订正说明</b>
              <button aria-label="展开评语" onClick={() => show('comment')}>
                展开
              </button>
            </div>
            {modal !== 'comment' && field}
          </div>
          {err && <p role="alert">{err}</p>}
          {locked ? (
            <p>{signature(sub) !== snapshot ? '答卷状态已变化，请返回名单重新打开。' : '等待学生重新提交'}</p>
          ) : (
            <footer>
              {changed && <button onClick={() => update(original)}>放弃更改</button>}
              <button className="cu-btn" disabled={!valid} onClick={() => show('return')}>
                退回订正
              </button>
              <button className="cu-btn" disabled={!valid} onClick={() => commit()}>
                确认并返回名单
              </button>
              {next && (
                <button className="cu-btn main" disabled={!valid} onClick={() => commit(false, true)}>
                  确认并批下一份
                  <ArrowRight />
                </button>
              )}
            </footer>
          )}
        </aside>
      </div>
      {modal === 'original' && <Original pkg={pkg} initial={i} close={() => show(null)} />}
      {modal === 'comment' && (
        <WindowPane title="评语或订正说明" close={() => show(null)}>
          <div className="hw-comment">{field}</div>
          <footer>
            <button className="cu-btn main" onClick={() => show(null)}>
              完成编辑
            </button>
          </footer>
        </WindowPane>
      )}
      {modal === 'return' && (
        <WindowPane title="退回订正" close={() => show(null)}>
          <p>
            {sub.studentName}　{sub.studentNo}　·　暂记 {form.score} 分
          </p>
          <div className="hw-comment">{field}</div>
          <footer>
            <button className="cu-btn" onClick={() => show(null)}>
              取消
            </button>
            <button className="cu-btn main" disabled={!form.comment.trim()} onClick={() => commit(true)}>
              确认退回
            </button>
          </footer>
        </WindowPane>
      )}
    </>
  );
}
