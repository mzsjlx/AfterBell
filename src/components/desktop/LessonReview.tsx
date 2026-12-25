import { useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronRight,
  CircleHelp,
  FileText,
  Flag,
  GraduationCap,
  Plus,
  RotateCw,
  Send,
  ThumbsUp,
} from 'lucide-react';
import {
  filesForLesson,
  lessonId,
  paceOf,
  pollCount,
  recapText,
  roundsOf,
  tasksForLesson,
} from '../../services/lesson';
import { pureStudentTakeaways } from '../mobile/StudentLiveClassView';
import { resolveStudentPkgStatus } from '../mobile/StudentHomeFlow';
import { useLessonField } from '../useLessonField';
import { DownloadButton, Find, WindowPane, matches } from './CourseUI';
import { UploadForm } from './TeacherLibrary';
import type { RoomData, SummaryTab } from './LiveRoom';
import type { ResourceFile } from '../../types';

export function LessonReview(data: RoomData & { section: SummaryTab; tab: (s: SummaryTab) => void }) {
  const { room: r, state, student, students, section, tab } = data;
  const files = filesForLesson(state.resources, r.classId, r.lessonTitle);
  const rounds = roundsOf(r);
  const pace = paceOf(r);
  const totals = student
    ? [
        ['考勤', r.presentIds.includes(student.id) ? '已出勤' : data.ended ? '未签到' : '待签到'],
        [
          '互动加分',
          '+' +
            r.rollHistory
              .filter((i) => i.studentId === student.id)
              .reduce((n, i) => n + (i.bonusPoints || 0), 0) +
            ' 分',
        ],
        [
          '随堂快答',
          !rounds.length
            ? '未发题'
            : rounds.filter((p) => p.votes[student.id]).length + ' / ' + rounds.length + ' 轮',
        ],
        [
          '快答精选',
          '+' +
            rounds.reduce(
              (n, p) => n + (p.responses?.find((a) => a.studentId === student.id)?.bonusAwarded || 0),
              0
            ) +
            ' 分',
        ],
      ]
    : [
        ['出勤', r.presentIds.length + ' / ' + students.length],
        ['互动', r.rollHistory.length + ' 次'],
        ['快答', rounds.reduce((n, p) => n + pollCount(p), 0) + ' 份'],
        ['同频', pace.count ? pace.pct + '%' : '暂无反馈'],
      ];
  const sections: [SummaryTab, string][] = [
    ['notes', student ? '核心要点' : 'AI 复盘'],
    ['doubts', (student ? '提问 ' : '疑问 ') + r.doubts.length],
    ['materials', '资料 ' + files.length],
  ];
  if (student) sections.push(sections.splice(1, 1)[0]);
  return (
    <section className="lc-column lc-summary">
      <div className="lc-head">
        <h1>{student ? '课堂小结' : '课堂复盘'}</h1>
        <button
          className="lc-link"
          onClick={() =>
            student
              ? data.open({ level: 'lesson_summaries', courseId: 'course-circuits' })
              : data.open({ level: 'class_recaps', classId: r.classId })
          }
        >
          {student ? '往期小结' : '往期复盘'}
          <ChevronRight />
        </button>
      </div>
      <div className="lc-stats">
        {totals.map(([l, v]) => (
          <span key={l}>
            {l}
            <b>{v}</b>
          </span>
        ))}
        {!student && !!pace.count && <small>{pace.count} 人反馈</small>}
      </div>
      <div className="lc-tabs">
        {sections.map(([v, name]) => (
          <button key={v} aria-pressed={section === v} onClick={() => tab(v)}>
            {name}
          </button>
        ))}
      </div>
      {section === 'notes' ? (
        <Notes {...data} />
      ) : section === 'doubts' ? (
        <Doubts {...data} />
      ) : (
        <Files data={data} files={files} />
      )}
    </section>
  );
}

function Notes(data: RoomData) {
  const { student, room: r, state, actions: a, students, ended } = data;
  const [notice, notify] = useState('');
  const saved = ended
    ? state.lessonRecaps?.find((x) => x.id === lessonId(r))?.studentTakeawaySaved
    : r.studentNoteSaved;
  if (student)
    return (
      <div className="lc-split lc-notes">
        <section className="lc-column">
          <div className="lc-row">
            <h2>课堂笔记</h2>
            <button
              className="lc-link"
              aria-pressed={!!saved}
              onClick={() =>
                ended ? a.toggleRecapTakeawaySaved?.(lessonId(r)) : a.toggleStudentLessonNoteSaved()
              }
            >
              <Bookmark fill={saved ? 'currentColor' : 'none'} />
              {saved ? '已收藏' : '收藏笔记'}
            </button>
          </div>
          <div className="cu-scroll">
            {pureStudentTakeaways(r.lessonTitle).map((text, i) => (
              <article className="lc-preset" key={i}>
                <i>0{i + 1}</i>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="lc-column">
          <div className="lc-illustration">
            <button
              className="cu-btn main"
              onClick={() => data.ask('结合《' + r.lessonTitle + '》的核心要点，出 1 道理解自测题考我')}
            >
              让小铃出一道自测题
              <ArrowRight />
            </button>
          </div>
          <h3>听课节奏</h3>
          <div className="lc-row">
            {(['good', 'slow'] as const).map((v) => (
              <button
                className="cu-btn"
                disabled={!r.active}
                key={v}
                aria-pressed={r.paceVotes[student.id] === v}
                onClick={() => a.studentVotePace(v)}
              >
                {v === 'good' ? '节奏正好' : '想慢一点'}
                {r.paceVotes[student.id] === v && <Check />}
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  const draft = recapText(r, students.length, '');
  const parts = [
    { icon: ThumbsUp, label: '课堂亮点', text: draft.highlights },
    { icon: CircleHelp, label: '薄弱点', text: draft.painPoints },
    { icon: Flag, label: '下节建议', text: draft.nextAdvice },
  ];
  return (
    <div className="lc-split lc-notes">
      <section className="lc-column">
        <div className="lc-row">
          <h2>小铃复盘</h2>
          <button
            className="lc-link"
            onClick={() => {
              notify('');
              a.generateAIRecap();
            }}
          >
            <RotateCw />
            {r.aiRecapDraft ? '重新生成' : '生成复盘'}
          </button>
        </div>
        <small role="status">
          {notice ||
            (r.aiRecapDraft ? '上次生成于 ' + r.aiRecapDraft.generatedAt : '本堂数据预览 · 模板生成')}
        </small>
        <div className="cu-scroll">
          {parts.map(({ icon: Icon, label, text }) => (
            <article className="lc-insight" key={label}>
              <Icon />
              <div>
                <h3>{label}</h3>
                <p>{text}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="lc-column">
        <div className="lc-illustration lc-review-art">
          <h3>{r.lessonTitle}</h3>
          <button
            className="cu-btn main"
            onClick={() => notify(a.saveRecapSnapshot() ? '复盘卡片已保存' : '复盘未保存，请重试')}
          >
            保存复盘卡片
          </button>
        </div>
      </section>
    </div>
  );
}

function Doubts({ room: r, student, actions: a }: RoomData) {
  const [mode, filter] = useState('all');
  const [sort, order] = useState(student ? 'latest' : 'votes');
  const [q, search] = useState('');
  const [draft, edit] = useLessonField('doubt.' + (student?.id || '') + '.' + r.startedAtMs, '');
  const list = useRef<HTMLDivElement>(null);
  const open = r.doubts.filter((d) => !d.resolved).length;
  const rows = r.doubts.filter(
    (d) => matches(q, d.text, d.studentName) && (mode === 'all' || d.resolved === (mode === 'done'))
  );
  if (sort === 'votes') rows.sort((a, b) => b.upvoterIds.length - a.upvoterIds.length);
  const [failure, error] = useState(false);
  return (
    <div className={student ? 'lc-split lc-doubts' : 'lc-column'}>
      <section className="lc-column">
        <div className="lc-row">
          <h2>{student ? '同学提问' : '课堂疑问'}</h2>
          {!student && (
            <div className="lc-filters">
              {[
                ['all', '全部', r.doubts.length],
                ['open', '待讲', open],
                ['done', '已讲', r.doubts.length - open],
              ].map(([v, t, n]) => (
                <button key={v} aria-pressed={v === mode} onClick={() => filter(String(v))}>
                  {t} {n}
                </button>
              ))}
            </div>
          )}
          <select aria-label="提问排序" value={sort} onChange={(e) => order(e.target.value)}>
            <option value="latest">最新发布</option>
            <option value="votes">同问最多</option>
          </select>
        </div>
        {r.doubts.length > 6 && <Find label="搜索提问或姓名" value={q} change={search} />}
        <div className="cu-scroll" key={mode + sort + q} ref={list}>
          {rows.map((d) => {
            const voted = student && d.upvoterIds.includes(student.id);
            return (
              <article key={d.id} className="lc-doubt">
                {!student && (
                  <aside>
                    <b>{d.upvoterIds.length}</b>
                    <small>人同问</small>
                  </aside>
                )}
                <div>
                  <small>
                    {d.studentName}　{d.time}
                    {student && d.resolved && '　·　已讲解'}
                  </small>
                  <h3>{d.text}</h3>
                </div>
                {student ? (
                  <button
                    className="cu-btn"
                    aria-pressed={!!voted}
                    disabled={!r.active}
                    onClick={(e) => {
                      const el = e.currentTarget,
                        top = el.getBoundingClientRect().top;
                      a.studentUpvoteDoubt(d.id);
                      requestAnimationFrame(() => {
                        if (list.current && el.isConnected)
                          list.current.scrollTop += el.getBoundingClientRect().top - top;
                      });
                    }}
                  >
                    {voted ? <Check /> : <ThumbsUp />}
                    {voted ? '已同问' : '我也同问'} · {d.upvoterIds.length}
                  </button>
                ) : (
                  <button className="cu-btn" aria-pressed={d.resolved} onClick={() => a.resolveDoubt(d.id)}>
                    {d.resolved ? (
                      <>
                        <Check />
                        已讲
                      </>
                    ) : (
                      '标为已讲'
                    )}
                  </button>
                )}
              </article>
            );
          })}
          {!rows.length && <p className="lc-empty">暂无相关提问</p>}
        </div>
      </section>
      {student && (
        <section className="lc-column">
          <h2>我的提问</h2>
          <small>发到班级，显示姓名</small>
          <textarea
            className="lc-question"
            disabled={!r.active}
            aria-label="我的提问"
            placeholder="写下还没弄懂的地方…"
            value={draft}
            onChange={(e) => edit(e.target.value)}
          />
          {failure && <p role="alert">发送失败，草稿已保留</p>}
          <footer>
            <button
              className="cu-btn main"
              disabled={!r.active || !draft.trim()}
              onClick={() => {
                const ok = a.studentSubmitDoubt(draft);
                error(!ok);
                if (ok) {
                  edit('');
                  order('latest');
                  search('');
                  list.current?.scrollTo(0, 0);
                }
              }}
            >
              <Send />
              提问
            </button>
          </footer>
        </section>
      )}
    </div>
  );
}

function Files({ data, files }: { data: RoomData; files: ResourceFile[] }) {
  const { state, student, room: r } = data;
  const [show, upload] = useState(false);
  const [fileId, select] = useState('');
  const file = files.find((f) => f.id === fileId);
  const [q, search] = useState('');
  const tasks = tasksForLesson(state.taskPackages, r.classId, r.lessonTitle);
  return (
    <section className="lc-column">
      <div className="lc-row">
        <h2>{student ? '本节资料' : '本节课件'}</h2>
        <Find label="搜索本节资料" value={q} change={search} />
        {!student && (
          <button className="cu-btn main" onClick={() => upload(true)}>
            <Plus />
            上传资料
          </button>
        )}
      </div>
      <div className="cu-scroll">
        {files
          .filter((f) => matches(q, f.name, f.chapter))
          .map((f) => (
            <div key={f.id} className="lc-person">
              <FileText />
              <button
                className="lc-name"
                onClick={() =>
                  student
                    ? data.open({
                        level: 'course_materials',
                        courseId: 'course-circuits',
                        initialMaterialId: f.id,
                      })
                    : select(f.id)
                }
              >
                <h3>{f.name}</h3>
                <small>
                  {f.chapter}　·　{f.fileType}
                </small>
              </button>
              {student ? (
                <ChevronRight />
              ) : (
                <button
                  className="cu-btn"
                  onClick={() =>
                    data.open({
                      level: 'quiz_setup',
                      recapId:lessonId(r),
                      classId: r.classId,
                      origin: 'lesson_post',
                      lesson: r.lessonTitle,
                      ids: [f.id],
                    })
                  }
                >
                  用这份资料出题
                </button>
              )}
            </div>
          ))}
        {!files.length && <p className="lc-empty">本节暂无共享资料</p>}
        {student &&
          tasks
            .filter((t) => matches(q, t.title))
            .map((t) => (
              <div className="lc-person" key={t.id}>
                <GraduationCap />
                <h3>{t.title}</h3>
                <button
                  className="cu-btn"
                  onClick={() => data.open({ level: 'task_detail', packageId: t.id })}
                >
                  {resolveStudentPkgStatus(t, student.id).stage === 'pending' ? '查看练习' : '查看答卷'}
                </button>
              </div>
            ))}
      </div>
      {!student && show && (
        <UploadForm
          state={state}
          group="课堂课件"
          cls={state.classes.find((c) => c.id === r.classId)}
          close={() => upload(false)}
          done={(f) => {
            data.upload(f);
            upload(false);
            search('');
          }}
        />
      )}
      {file && (
        <WindowPane title="本节课件" side close={() => select('')}>
          <h2>{file.name}</h2>
          <div className="cu-scroll">
            <p>{file.textContent || file.summary}</p>
          </div>
          <footer>
            <DownloadButton file={file} />
          </footer>
        </WindowPane>
      )}
    </section>
  );
}
