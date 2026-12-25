import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  FlaskConical,
  Layers,
  MessageCircle,
  NotebookPen,
  PenLine,
  PlayCircle,
  Send,
  UsersRound,
} from 'lucide-react';
import type { AppState, StudentProfile, QuestionItem, LabSlot } from '../../types';
import { Compose, useDeskDrafts, type Post } from './DesktopInbox';
import { Empty, Find, matches, usePager, WindowPane } from './CourseUI';
import { Return } from './DesktopTools';
import { Select, Tabs } from './ProgressUI';

type Common = { state: AppState; back: () => void };
type Learner = {
  student: StudentProfile;
  ask: (q: Post) => boolean;
  book: (id: string, booked: boolean) => boolean;
  vote: (id: string) => void;
  confirm: (id: string, result: 'understood' | 'still_confused') => void;
};
type Teacher = { student?: undefined; answer: (id: string, text: string, previous?: string) => boolean };
type Props = Common & (Learner | Teacher);

export function ResearchDesk(props: Props) {
  const { state, student, back } = props;
  const [tab, switchTab] = useState(student ? 0 : 1);
  const [compose, show] = useState(false),
    [full, expand] = useState(false),
    [msg, status] = useState('');
  const { drafts, save } = useDeskDrafts(state, student, status);
  const [query, search] = useState(''),
    [classId, scope] = useState(''),
    [kpId, topic] = useState(''),
    [category, choose] = useState(''),
    [sort, order] = useState('hot');
  const [current, select] = useState('');
  const classes = new Map(state.classes.map((c) => [c.id, c.name]));
  const topics = new Map(state.knowledgePoints.map((k) => [k.id, k.shortLabel]));
  const questions = state.questions.filter(
    (q) =>
      (!classId || q.classId === classId) &&
      (!kpId || q.kpId === kpId) &&
      (!category || q.questionType === category) &&
      (sort !== 'waiting' || q.status !== 'teacher_answered') &&
      (sort !== 'confused' || q.studentConfirmed === 'still_confused') &&
      matches(query, q.clusterTitle, q.content, q.questionType, topics.get(q.kpId), q.officialReply)
  );
  if (sort === 'hot') questions.sort((a, b) => b.upvotes - a.upvotes);
  // Like the mobile feed, new posts are prepended. Older timestamps can be relative strings.
  const { items, controls, go, page } = usePager(questions, 7);
  const active = questions.find((q) => q.id === current) ?? items[0];
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    select('');
    list.current?.scrollTo(0, 0);
  }, [page]);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => status(''), 3600);
    return () => clearTimeout(id);
  }, [msg]);
  function reset() {
    go(0);
    select('');
    list.current?.scrollTo(0, 0);
  }
  function all() {
    search('');
    scope('');
    topic('');
    choose('');
    order('hot');
    reset();
  }
  const set = (change: (v: string) => void) => (value: string) => {
    change(value);
    reset();
  };
  const close = () => {
    show(false);
    expand(false);
  };
  const posted = () => {
    close();
    all();
    order('latest');
    status('已发布到同问广场');
  };
  const title = student ? '研学实践' : '同问答疑';
  if (student && compose)
    return (
      <Compose
        from="同问广场"
        {...{ state, student, full, expand, drafts, close }}
        ask={props.ask}
        write={save}
        done={posted}
        audience={student.classId}
        count={0}
        pick={() => {}}
        preview={() => {}}
      />
    );
  return (
    <>
      {msg && (
        <div className="cu-toast" role="status">
          {msg}
        </div>
      )}
      <header className="cu-head rs-head">
        <Return back={back} />
        <h1>{title}</h1>
        {student ? (
          <Tabs labels={['实验工坊', '同问广场']} tab={tab} choose={switchTab} />
        ) : (
          <Select
            label="答疑班级"
            value={classId}
            change={set(scope)}
            options={[['', '全部班级'], ...classes]}
          />
        )}
        <div className="cu-end">
          {tab === 1 && student ? (
            <button className="cu-btn main" onClick={() => show(true)}>
              <PenLine />
              发起同问
            </button>
          ) : (
            <small>{state.opsConfig.courseTitle}</small>
          )}
        </div>
      </header>
      {student && tab === 0 ? (
        <Lab {...props} status={status} />
      ) : (
        <>
          <div className="rs-tools">
            <Find label="搜索提问或解答" value={query} change={set(search)} />
            <Select
              label="知识点"
              value={kpId}
              change={set(topic)}
              options={[['', '全部知识点'], ...topics]}
            />
            <Select
              label="问题分类"
              value={category}
              change={set(choose)}
              options={[
                ['', '全部类型'],
                ...['概念辨析', '计算求解', '实验现象', '考试真题'].map((t): [string, string] => [t, t]),
              ]}
            />
            <Select
              label="提问排序"
              value={sort}
              change={set(order)}
              options={[
                ['hot', '最多同问'],
                ['latest', '最新发布'],
                ['waiting', '待解答'],
                ['confused', '仍有疑问'],
              ]}
            />
          </div>
          {active ? (
            <div className="pg-split rs-forum">
              <section className="pg-column">
                <div className="pg-scroll" ref={list}>
                  {items.map((q) => (
                    <button
                      key={q.id}
                      className="rs-question"
                      onClick={() => select(q.id)}
                      aria-pressed={q === active}
                    >
                      <span>
                        <b>{q.clusterTitle}</b>
                        <small>
                          {topics.get(q.kpId) || q.questionType}　·　
                          {q.studentConfirmed === 'still_confused'
                            ? '仍有疑问'
                            : q.officialReply
                              ? '已解答'
                              : '待解答'}
                        </small>
                      </span>
                      <span>
                        <UsersRound />
                        {q.upvotes}
                      </span>
                    </button>
                  ))}
                </div>
                {controls}
              </section>
              <article className="pg-column rs-reader" key={active.id}>
                <div className="pg-scroll">
                  <div className="rs-meta">
                    {active.questionType}
                    <i />
                    <span title={classes.get(active.classId)}>{classes.get(active.classId)}</span>
                    <time>{active.createdAt}</time>
                  </div>
                  <h2>{active.clusterTitle}</h2>
                  <p>{active.content}</p>
                  <div className="pg-row">
                    <small>{active.isAnonymous ? '匿名同学' : active.authorName}</small>
                    {student ? (
                      <button
                        className="cu-btn"
                        aria-pressed={!!active.upvotedByMe}
                        onClick={() => {
                          select(active.id);
                          props.vote(active.id);
                        }}
                      >
                        <UsersRound />
                        {active.upvotedByMe ? '已同问' : '同问'} {active.upvotes}
                      </button>
                    ) : (
                      <small>{active.upvotes} 人同问</small>
                    )}
                  </div>
                  {active.officialReply && (
                    <section className="rs-response">
                      <h3>
                        <MessageCircle />
                        教师解答
                      </h3>
                      <p>{active.officialReply}</p>
                    </section>
                  )}
                  {active.aiDraftReply && (
                    <section className="rs-response guide">
                      <h3>
                        <BookOpen />
                        启发思路
                      </h3>
                      <p>{active.aiDraftReply}</p>
                    </section>
                  )}
                </div>
                {student ? (
                  <footer>
                    <button
                      className="cu-btn"
                      aria-pressed={active.studentConfirmed === 'still_confused'}
                      onClick={() => props.confirm(active.id, 'still_confused')}
                    >
                      <CircleHelp />
                      还有点懵
                    </button>
                    <button
                      className="cu-btn"
                      aria-pressed={active.studentConfirmed === 'understood'}
                      onClick={() => props.confirm(active.id, 'understood')}
                    >
                      <Check />
                      懂了
                    </button>
                  </footer>
                ) : (
                  <Answer
                    q={active}
                    send={props.answer}
                    value={drafts['answer-' + active.id]}
                    edit={(v) => save(v, 'answer-' + active.id)}
                    status={status}
                  />
                )}
              </article>
            </div>
          ) : (
            <Empty text="暂无相关提问" reset={all} />
          )}
        </>
      )}
    </>
  );
}

function Answer({
  q,
  send,
  value,
  edit,
  status,
}: {
  q: QuestionItem;
  send: Teacher['answer'];
  value?: string;
  edit: (v: string) => void;
  status: (v: string) => void;
}) {
  const [preview, show] = useState(false);
  const [base, since] = useState(q.officialReply);
  const changed = base !== q.officialReply;
  const text = value ?? '';
  return (
    <>
      <div className="rs-editor">
        <textarea
          aria-label="教师解答"
          value={text}
          onChange={(e) => edit(e.target.value)}
          placeholder="写下你的解答…"
        />
        <div className="pg-row">
          {changed ? (
            <button onClick={() => since(q.officialReply)}>已更新，核对后继续</button>
          ) : q.officialReply && !text ? (
            <button onClick={() => edit(q.officialReply || '')}>
              <PenLine />
              修改解答
            </button>
          ) : (
            <small>{text.length} 字</small>
          )}
          <button
            className="cu-btn main"
            disabled={!text.trim() || changed || text.trim() === q.officialReply}
            onClick={() => show(true)}
          >
            预览答复
          </button>
        </div>
      </div>
      {preview && (
        <WindowPane title="发布到同问广场" close={() => show(false)}>
          <h3>{q.clusterTitle}</h3>
          <p className="im-preview">{text}</p>
          {changed && <p role="alert">解答已更新，请返回核对。</p>}
          <footer>
            <button className="cu-btn" onClick={() => show(false)}>
              返回修改
            </button>
            <button
              className="cu-btn main"
              disabled={changed}
              onClick={() => {
                show(false);
                if (send(q.id, text, base)) {
                  since(text.trim());
                  edit('');
                  status('解答已发布');
                } else status('未能发布，请核对后重试。草稿已保留。');
              }}
            >
              <Send />
              确认发布
            </button>
          </footer>
        </WindowPane>
      )}
    </>
  );
}
const icons = { 仿真实验: FlaskConical, 实践案例: Layers, 实验视频: PlayCircle, 项目预习: NotebookPen };
function Lab({
  state,
  book,
  status,
}: {
  state: AppState;
  book: Learner['book'];
  status: (v: string) => void;
}) {
  const [kind, choose] = useState(0),
    [query, search] = useState(''),
    [mine, onlyMine] = useState(false),
    [slot, review] = useState<LabSlot>();
  const kinds = ['全部', ...Object.keys(icons)];
  const topics = new Map(state.knowledgePoints.map((k) => [k.id, k.title]));
  const rows = state.labExperiments.filter(
    (e) => (!kind || e.kind === kinds[kind]) && matches(query, e.title, e.summary, topics.get(e.kpId))
  );
  const labs = usePager(rows, 6);
  const bookings = usePager(
    state.labSlots.filter((x) => !mine || x.booked),
    7
  );
  const close = () => review(undefined);
  return (
    <div className="pg-split rs-lab">
      <section className="pg-column">
        <div className="rs-banner">
          <div>
            <small>{state.labExperiments.length} 项实践</small>
            <h2>探索与实践</h2>
          </div>
          <Find
            label="搜索实验或知识点"
            value={query}
            change={(v) => {
              search(v);
              labs.go(0);
            }}
          />
        </div>
        <Tabs
          labels={kinds}
          tab={kind}
          choose={(n) => {
            choose(n);
            labs.go(0);
          }}
        />
        <div className="pg-scroll" key={labs.page + ':' + kind + ':' + query}>
          {labs.items.map((e) => {
            const Icon = icons[e.kind];
            return (
              <article key={e.id} className="rs-experiment">
                <Icon />
                <div>
                  <small>
                    {e.kind}　·　{e.duration}
                  </small>
                  <h3>{e.title}</h3>
                  <p>{e.summary}</p>
                  {e.externalUrl && (
                    <a href={e.externalUrl} target="_blank" rel="noreferrer">
                      进入仿真 <ArrowUpRight />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
          {!rows.length && (
            <Empty
              text="没有符合条件的实验"
              reset={() => {
                choose(0);
                search('');
              }}
            />
          )}
        </div>
        {labs.controls}
      </section>
      <aside className="pg-column">
        <div className="pg-row">
          <h2>
            <CalendarDays />
            工位预约
          </h2>
          <button
            aria-pressed={mine}
            onClick={() => {
              onlyMine(!mine);
              bookings.go(0);
            }}
          >
            {mine ? '全部时段' : '我的预约'}
            <ChevronRight />
          </button>
        </div>
        <div className="pg-scroll" key={bookings.page + ':' + mine}>
          {bookings.items.map((x) => (
            <button
              className="rs-slot"
              key={x.id}
              disabled={!x.booked && x.seatsLeft <= 0}
              aria-pressed={x.booked}
              onClick={() => review(x)}
            >
              <span>
                <b>
                  {x.dayLabel}
                  {!x.dayLabel.includes('-') && x.dateNum ? ' · ' + x.dateNum : ''}
                </b>
                <small>
                  {x.timeRange}　{x.labRoom}
                </small>
              </span>
              <em>{x.booked ? '已预约' : x.seatsLeft ? '余 ' + x.seatsLeft + ' 位' : '已满'}</em>
              <ChevronRight />
            </button>
          ))}
          {!bookings.items.length && <Empty text={mine ? '暂无预约' : '暂无可预约时段'} />}
        </div>
        {bookings.controls}
      </aside>
      {slot && (
        <WindowPane title={slot.booked ? '取消预约？' : '预约工位'} close={close}>
          <h2>{slot.labRoom}</h2>
          <div className="pg-row">
            <Clock3 />
            {slot.dayLabel}　{slot.timeRange}
          </div>
          <footer>
            <button className="cu-btn" onClick={close}>
              返回
            </button>
            <button
              className="cu-btn main"
              onClick={() => {
                const ok = book(slot.id, slot.booked);
                status(!ok ? '预约状态有变化，请刷新后重试' : slot.booked ? '已取消预约' : '预约成功');
                close();
              }}
            >
              {slot.booked ? '确认取消' : '确认预约'}
            </button>
          </footer>
        </WindowPane>
      )}
    </div>
  );
}
