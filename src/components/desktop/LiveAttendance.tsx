import { useRef, useState } from 'react';
import { ArrowRight, BadgeCheck, Check, Hand, History, RotateCw, Shuffle, Users } from 'lucide-react';
import { Find, matches, WindowPane } from './CourseUI';
import { EVAL_TAGS } from '../mobile/TeacherLiveClassView';
import type { RoomData, SummaryTab } from './LiveRoom';
import type { StudentProfile } from '../../types';

export function TeacherCheckin({ room: r, students, actions: a }: RoomData) {
  const [view, choose] = useState('absent');
  const [q, search] = useState('');
  const signed = new Set(r.presentIds),
    late = new Set(r.lateRequestIds);
  const rows = students
    .filter(
      (s) =>
        matches(q, s.name, s.studentNo) &&
        (view === 'late' ? late.has(s.id) : signed.has(s.id) === (view === 'present'))
    )
    .sort((a, b) => Number(late.has(b.id)) - Number(late.has(a.id)));
  const rate = students.length ? Math.round((100 * signed.size) / students.length) : 0;
  return (
    <div className="lc-split">
      <section className="lc-column">
        <div className="lc-head">
          <h1>课堂签到</h1>
          <small>{r.checkinOpen ? '签到中' : '已结束签到'}</small>
        </div>
        <div className="lc-pass">
          <div>
            <span>{r.checkinOpen ? '签到口令' : '考勤'}</span>
            {r.checkinOpen ? (
              <b aria-label={'签到口令 ' + r.checkinCode}>{r.checkinCode}</b>
            ) : (
              <strong>签到已结束</strong>
            )}
            <span>
              {r.courseName}　·　{r.className}
            </span>
          </div>
        </div>
        <div className="lc-row">
          <button className="cu-btn" onClick={a.refreshCheckinCode}>
            <RotateCw />
            {r.checkinOpen ? '换口令' : '换口令并重开'}
          </button>
          <button className="cu-btn main" onClick={a.toggleCheckinOpen}>
            {r.checkinOpen ? '结束签到' : '重新签到'}
          </button>
        </div>
        <div className="lc-progress">
          <div className="lc-row">
            <h3>到课进度</h3>
            <b>
              已到 {signed.size} / {students.length}
            </b>
            <b>{rate}%</b>
          </div>
          <progress value={rate} max={100} />
        </div>
      </section>
      <section className="lc-column">
        <div className="lc-head">
          <h2>签到名单</h2>
          <Users />
        </div>
        <div className="lc-tabs">
          {[
            ['absent', '未签', students.length - signed.size],
            ['present', '已签', signed.size],
            ['late', '补签申请', late.size],
          ].map(([v, t, n]) => (
            <button key={v} aria-pressed={view === v} onClick={() => choose(String(v))}>
              {t} {n}
            </button>
          ))}
        </div>
        <Find label="搜索姓名或学号" value={q} change={search} />
        <div key={view + q} className="cu-scroll">
          {rows.map((s) => (
            <div className="lc-person" key={s.id}>
              <Identity s={s} />
              {late.has(s.id) && <em>申请中</em>}
              <button
                className={'cu-btn' + (late.has(s.id) ? ' main' : '')}
                onClick={() => a.toggleStudentPresent(s.id)}
              >
                {signed.has(s.id) ? '撤销签到' : late.has(s.id) ? '同意补签' : '补签'}
              </button>
            </div>
          ))}
          {!rows.length && (
            <p className="lc-empty">
              {q
                ? '未找到同学'
                : view === 'absent'
                  ? '全员已到'
                  : view === 'late'
                    ? '暂无补签申请'
                    : '暂无签到'}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

function Identity({ s }: { s: StudentProfile }) {
  return (
    <div>
      <h3>{s.name}</h3>
      <small>{s.studentNo}</small>
    </div>
  );
}

export function StudentCheckin({
  room: r,
  student,
  students,
  actions: a,
  review,
  ended,
}: RoomData & { review: (s: SummaryTab) => void }) {
  const [code, change] = useState('');
  const [err, error] = useState('');
  const input = useRef<HTMLInputElement>(null);
  if (!student) return null;
  const signed = r.presentIds.includes(student.id),
    sent = r.lateRequestIds?.includes(student.id);
  const entry = r.active && !signed && r.checkinOpen;
  return (
    <div className="lc-arrival">
      <div className="lc-stage-art">
        <i />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!entry || code.length !== 4) return;
          const result = a.studentCheckin(code);
          change('');
          error(result.reason || '');
          input.current?.focus();
        }}
      >
        <em>
          {signed ? (
            <>
              <BadgeCheck />
              已签到
            </>
          ) : r.active ? (
            '课堂签到'
          ) : (
            r.room
          )}
        </em>
        <h1>
          {!r.active
            ? ended
              ? signed
                ? '本堂已签到'
                : '本堂未签到'
              : '等老师开课'
            : signed
              ? student.name
              : entry
                ? '输入签到口令'
                : '签到已结束'}
        </h1>
        {entry ? (
          <>
            <label className="lc-digits">
              <input
                ref={input}
                autoFocus
                value={code}
                aria-label="四位签到口令"
                inputMode="numeric"
                autoComplete="one-time-code"
                onChange={(e) => {
                  change(e.target.value.normalize('NFKC').replace(/\D/g, '').slice(0, 4));
                  error('');
                }}
              />
              {Array.from({ length: 4 }, (_, i) => (
                <b key={i} data-next={i === Math.min(3, code.length)}>
                  {code[i]}
                </b>
              ))}
            </label>
            {err && <p role="alert">{err}</p>}
            <button className="cu-btn main" disabled={code.length !== 4}>
              确认签到
              <ArrowRight />
            </button>
          </>
        ) : (
          <>
            <p>{r.lessonTitle}</p>
            {r.active && !signed ? (
              <button
                type="button"
                className="cu-btn main"
                disabled={sent}
                onClick={a.studentRequestLateCheckin}
              >
                {sent ? '已申请补签' : '申请补签'}
              </button>
            ) : (
              <button
                type="button"
                className="cu-btn main"
                onClick={() => review(r.active || ended ? 'notes' : 'materials')}
              >
                {r.active || ended ? '查看本堂小结' : '先看本节资料'}
                <ArrowRight />
              </button>
            )}
          </>
        )}
        {(r.active || ended) && (
          <small>
            已签 {r.presentIds.length} / {students.length} 人
          </small>
        )}
      </form>
    </div>
  );
}

function Timeline({ room: r }: RoomData) {
  return (
    <div className="cu-scroll">
      {!r.rollHistory.length && <p className="lc-empty">暂无互动记录</p>}
      {r.rollHistory.map((rec, i) => (
        <article key={rec.id} className="lc-step">
          <div className="lc-row">
            <div>
              <time>{rec.time}</time>　<b>{rec.studentName}</b>
            </div>
            {!!rec.bonusPoints && <em>+{rec.bonusPoints} 分</em>}
          </div>
          <small>
            {rec.mode === 'rush' ? '抢答' : rec.mode === 'random' ? '随机点名' : '指定发言'}　·　
            {rec.tag || (r.active && !i ? '当前发言' : '已发言')}
          </small>
        </article>
      ))}
    </div>
  );
}

export function Discussion(data: RoomData) {
  const { room: r, students, actions: a, student, ended } = data;
  const [q, search] = useState('');
  const [modal, open] = useState<'list' | 'history' | null>(null);
  const raised = new Set(r.raisedHandIds);
  const now = r.currentRollCall;
  const calling = student && now?.studentId === student.id;
  const waiting = !!student && raised.has(student.id);
  const people = students.filter((s) => matches(q, s.name, s.studentNo));
  const queue = (r.raisedHandIds || [])
    .map((id) => students.find((s) => s.id === id))
    .filter((s): s is StudentProfile => !!s);
  const roster = (
    <div className="cu-scroll" key={q}>
      {people.map((s) => (
        <div className="lc-person" key={s.id}>
          <Identity s={s} />
          <button
            className="cu-btn"
            onClick={() => {
              a.rollCallStudent(s.id, 'direct');
              open(null);
            }}
          >
            点名
          </button>
        </div>
      ))}
      {!people.length && <p className="lc-empty">未找到同学</p>}
    </div>
  );
  const random = () => {
    const eligible = students.length > 1 ? students.filter((s) => s.id !== now?.studentId) : students;
    const target = eligible[Math.floor(Math.random() * eligible.length)];
    if (target) a.rollCallStudent(target.id, 'random');
  };
  if (student)
    return (
      <div className="lc-split lc-speaking">
        <section className="lc-column lc-hand">
          <em>课堂互动</em>
          <h1>
            {!r.active
              ? ended
                ? '本堂互动已结束'
                : '等老师开课'
              : waiting
                ? '已举手，等待老师回应'
                : calling
                  ? now.mode === 'rush'
                    ? '老师已同意你的抢答'
                    : '老师点到你了'
                  : now
                    ? '当前发言 · ' + now.studentName
                    : '准备好发言了吗？'}
          </h1>
          <div className="lc-podium">
            <i />
          </div>
          {calling && (
            <h3>
              {now.tag}
              {!!now.bonusPoints && '　+' + now.bonusPoints + ' 分'}
            </h3>
          )}
          {r.active && calling && !waiting && !now.acknowledged && (
            <button className="cu-btn main" onClick={a.studentAckRollCall}>
              我准备好了
              <ArrowRight />
            </button>
          )}
          {r.active && (
            <button
              className={'cu-btn' + (calling && !waiting && !now.acknowledged ? '' : ' main')}
              onClick={a.studentToggleRaiseHand}
            >
              <Hand />
              {waiting ? '取消举手' : calling ? '再次举手' : '举手抢答'}
            </button>
          )}
        </section>
        <section className="lc-column">
          <div className="lc-head">
            <h2>互动记录　{r.rollHistory.length}</h2>
          </div>
          <Timeline {...data} />
        </section>
      </div>
    );
  return (
    <div className="lc-split lc-interact">
      <section className="lc-column">
        <div className="lc-head">
          <h1>课堂互动</h1>
          <button className="lc-link" onClick={() => open('history')}>
            <History />
            互动记录 {r.rollHistory.length}
          </button>
        </div>
        <div className="lc-speaker">
          <span>
            {now
              ? (now.mode === 'rush' ? '抢答' : now.mode === 'random' ? '随机点名' : '指定发言') +
                (now.acknowledged ? ' · 已回应' : ' · 待回应')
              : '课堂点名'}
          </span>
          <strong>{now?.studentName || '邀请发言'}</strong>
          <button className="cu-btn" onClick={random} disabled={!students.length}>
            <Shuffle />
            {now ? '换一位' : '随机点名'}
          </button>
        </div>
        <div className="lc-points">
          <h3>本轮加分</h3>
          {[1, 2, 3].map((n) => (
            <button
              className="cu-btn"
              disabled={!now}
              aria-pressed={now?.bonusPoints === n}
              key={n}
              onClick={() =>
                now && a.evaluateRollCall(now.id, { bonusPoints: now.bonusPoints === n ? 0 : n })
              }
            >
              +{n} 分
            </button>
          ))}
        </div>
        <h3>课堂评价</h3>
        <div className="lc-tags">
          {EVAL_TAGS.map((tag) => (
            <button
              className="cu-btn"
              disabled={!now}
              aria-pressed={now?.tag === tag}
              key={tag}
              onClick={() => now && a.evaluateRollCall(now.id, { tag })}
            >
              {tag}
              {now?.tag === tag && <Check />}
            </button>
          ))}
        </div>
      </section>
      <section className="lc-column">
        <div className="lc-head">
          <h2>正在抢答　{queue.length} 人</h2>
        </div>
        <div className="cu-scroll lc-queue">
          {queue.map((s, i) => (
            <div className="lc-person" key={s.id}>
              <small>{String(i + 1).padStart(2, '0')}</small>
              <b>{s.name}</b>
              <button className="cu-btn" onClick={() => a.approveStudentRush(s.id)}>
                同意回答
              </button>
            </div>
          ))}
          {!queue.length && <p className="lc-empty">暂无举手</p>}
        </div>
        <div className="lc-row">
          <h2>指定互动</h2>
          <button className="lc-link" onClick={() => open('list')}>
            全部 {students.length}
            <ArrowRight />
          </button>
        </div>
        <Find label="搜索姓名或学号" value={q} change={search} />
        {roster}
      </section>
      {modal && (
        <WindowPane title={modal === 'list' ? '指定互动' : '互动记录'} side close={() => open(null)}>
          {modal === 'list' ? (
            <>
              <Find label="搜索姓名或学号" value={q} change={search} />
              {roster}
            </>
          ) : (
            <Timeline {...data} />
          )}
        </WindowPane>
      )}
    </div>
  );
}
