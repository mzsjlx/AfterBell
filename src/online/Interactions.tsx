import { useState, type ReactNode } from 'react';
import {
  Award, Bookmark, Check, ClipboardCheck, Hand, History, MessageCircle, MessageCircleQuestion,
  NotebookPen, RefreshCw, Send, Shuffle, Undo2, UserRoundCheck,
} from 'lucide-react';
import { classKinds, useDraft, type ActivityState, type Feedback, type Interact, type Pace, type Reply,
  type Round } from './activity';
import type { Lesson } from './lesson';
import type { Controls } from './auth';
import type { Navigate } from './study';
import { MobileHand, MobileRecap } from './MobileDiscussion';
import './interactions.css';

export type Tool = 'attendance' | 'hand' | 'quiz' | 'feedback' | 'recap';
export type Panel = {
  lesson: Lesson;
  teacher: boolean;
  saving: boolean;
  interact: Interact;
};
type ResponseProps = Pick<Panel, 'teacher' | 'saving' | 'interact'> & {
  reply: Reply; closed: boolean; ended: boolean; number?: string;
};
const tools = [
  ['attendance', '出勤', ClipboardCheck], ['hand', '抢答', Hand], ['quiz', '快问', NotebookPen],
  ['feedback', '反馈', MessageCircle], ['recap', '复盘', History],
] as const;

const captions = { raised: '已举手', withdrawn: '已撤回', approved: '待确认', confirmed: '已确认回答', answered: '已提交' };
const paceOptions: [Pace, string][] = [['fast', '太快了'], ['good', '刚刚好'], ['slow', '太慢了']];
const currentRound = (a: ActivityState) => a.rounds.reduce((n, r) => Math.max(n, r.round), 0);

export function LessonTools({ lesson, active, choose, teacher }: {
  lesson: Lesson; active: Tool; choose: (next: Tool) => void; teacher: boolean;
}) {
  const { rounds, questions } = lesson.activity;
  const busy = (key: Tool) => {
    if (lesson.endedAt) return false;
    if (key === 'attendance') return teacher && lesson.roster?.some(s => s.status === 'pending');
    if (key === 'feedback') return teacher && questions.some(q => !q.resolved);
    return rounds.some(r => r.kind === key && !r.closedAt);
  };
  return <div role="group" className="ia-tools" aria-label="课堂工具">
    {tools.map(([key, title, Icon]) => <button key={key} aria-pressed={key === active} type="button"
      onClick={() => choose(key)} data-new={!!busy(key)}><Icon size={18} />{key==='quiz' && !teacher ? '快答' : title}</button>)}
  </div>;
}

function Response({ reply, number, teacher, closed, ended, saving, interact }: ResponseProps) {
  const { id, name, revision, status, points, label } = reply;
  const target = { responseId: id, revision };
  const score = (next: number, note = label) => interact('evaluate', { ...target, points: next, label: note });
  const canScore = teacher && !ended && (status === 'confirmed' || (closed && status === 'answered'));
  return <div className="ia-response">
    <div className="ia-heading">
      <b>{teacher ? name : status === 'answered' ? '我的提交' : '我的抢答'}</b>
      <small>{teacher && number ? number + ' · ' : ''}{captions[status]}</small>
    </div>
    {reply.answer && <p className="ia-text">{reply.answer}</p>}
    {status === 'raised' && teacher && !closed && <button type="button" className="ia-button"
      disabled={saving} aria-label={'批准抢答 ' + name} onClick={() => interact('approve', target)}>批准抢答</button>}
    {!teacher && !closed && status === 'approved' && <button type="button" disabled={saving} className="primary"
      onClick={() => interact('confirm', target)}><Check size={18} />确认回答</button>}
    {!teacher && !closed && status === 'raised' && <button type="button" disabled={saving} className="ia-button"
      onClick={() => interact('withdraw', target)}><Undo2 size={16} />撤回举手</button>}
    {(points > 0 || label || canScore) && <div className="ia-actions ia-score">
      {canScore ? <>
        <select aria-label={'评价 ' + name} value={label} disabled={saving} onChange={e => score(points, e.target.value)}>
          <option value="">未评价</option>
          {['流畅','需引导','思路清晰','继续努力',label].filter((s, i, all) => s && all.indexOf(s) === i)
            .map(s => <option key={s}>{s}</option>)}
        </select>
        <button className="ia-button" type="button" aria-label={'加分 ' + name} disabled={saving || points >= 10}
          onClick={() => score(points + 1)}><Award size={16} />加 1 分</button>
        {points > 0 && <button type="button" aria-label={'撤分 ' + name} disabled={saving}
          onClick={() => score(0)}><Undo2 size={16} />撤分</button>}
      </> : label && <span>{label}</span>}
      {points > 0 && <strong>+{points} 分</strong>}
    </div>}
  </div>;
}

function Compose({ lesson, saving, interact, kind }: Panel & { kind: Round['kind'] }) {
  const [draft, setDraft] = useDraft(lesson.id + ':prompt:' + kind);
  const hand = kind === 'hand';
  const text = draft?.text || '';
  return <section className="ia-card">
    <div className="ia-heading"><strong>{hand ? '新一轮抢答' : '新一轮快问'}</strong><small>{text.length} / 500</small></div>
    <textarea value={text} aria-label={hand ? '抢答题面' : '快问题面'} maxLength={500}
      readOnly={saving} rows={hand ? 2 : 4} placeholder={hand ? '题面选填，也可以口头提问' : '输入要发给同学的问题'}
      onChange={e => setDraft({ text: e.target.value, revision: 0 })} />
    <button type="button" className="primary" disabled={saving || (!hand && !text.trim())}
      onClick={() => interact('launch', { kind, prompt: text.trim() }, () => setDraft())}>
      {hand ? <Hand size={18} /> : <Send size={18} />}{hand ? '开始抢答' : '发出快问'}
    </button>
  </section>;
}

function Answer({ lesson, round, interact, saving }: Panel & { round: Round }) {
  const [draft, edit] = useDraft(lesson.id + ':answer:' + round.id);
  const mine = round.responses[0];
  const revision = mine?.revision ?? 0;
  const text = draft?.text ?? mine?.answer ?? '';
  const changed = draft !== undefined && draft.revision !== revision && draft.text.trim() !== mine?.answer;
  const closed = !!round.closedAt || !!lesson.endedAt;
  return <>
    {mine && <Response reply={mine} teacher={false} closed={closed} ended={!!lesson.endedAt} saving={saving} interact={interact} />}
    {closed ? <>
      {!mine && <small>本轮未提交</small>}
      {draft?.text.trim() && draft.text.trim() !== mine?.answer && <div className="ia-draft">
        <small>未提交的草稿 · 刷新或退出后清除</small><p className="ia-text">{text}</p>
        <button type="button" className="ia-button" onClick={() => edit()}>丢弃草稿</button>
      </div>}
    </> : lesson.status !== 'present' ? <p>签到后可以回答</p> : <>
      <div className="ia-heading"><strong>{mine ? '编辑回答' : '我的回答'}</strong><small>{text.length} / 6000</small></div>
      <textarea rows={6} aria-label="我的回答" placeholder="写下你的思路…" maxLength={6000} readOnly={saving}
        value={text} onChange={e => edit({ text: e.target.value, revision: draft?.revision ?? revision })} />
      {changed && <div className="ia-draft" role="alert">
        <p>已提交的回答有更新，请先核对。</p>
        <div className="ia-actions">
          <button className="ia-button" type="button" onClick={() => edit({ text, revision })}>保留我的草稿</button>
          <button className="ia-button" type="button" onClick={() => edit()}>采用已提交内容</button>
        </div>
      </div>}
      <button type="button" className="primary" disabled={saving || changed || !text.trim() || text.trim() === mine?.answer}
        onClick={() => interact('answer', { activityId: round.id, answer: text.trim(), revision }, () => edit())}>
        <Send size={18} />{mine ? '修改回答' : '提交回答'}</button>
    </>}
  </>;
}

function CallStudent({ lesson, saving, round, interact }: Panel & { round: Round }) {
  const [who, select] = useState('');
  const unavailable = new Set(round.responses.filter(r => r.status === 'approved' || r.status === 'confirmed').map(r => r.memberId));
  const eligible = lesson.roster?.filter(s => s.status === 'present' && !unavailable.has(s.memberId)) || [];
  const selected = eligible.some(s => s.memberId === who) ? who : '';
  return <div className="ia-call">
    <select aria-label="点名学生" disabled={saving} value={selected} onChange={e => select(e.target.value)}>
      <option value="">{eligible.length ? '选择已到学生' : '暂无可点名学生'}</option>
      {eligible.map(s => <option value={s.memberId} key={s.memberId}>{s.name} · {s.number}</option>)}
    </select>
    <div className="ia-actions">
      <button type="button" disabled={saving || !selected} className="ia-button"
        onClick={() => interact('call', { activityId: round.id, memberId: selected }, () => select(''))}>
        <UserRoundCheck size={16} />指定点名</button>
      <button type="button" disabled={saving || !eligible.length} className="ia-button"
        onClick={() => interact('call', { activityId: round.id })}><Shuffle size={16} />随机点名</button>
    </div>
  </div>;
}

function Responses(props: Panel & { round: Round }) {
  const { round, teacher, lesson, saving, interact } = props;
  const [limit, more] = useState(16);
  const [query, search] = useState('');
  const hand = round.kind === 'hand';
  const closed = !!round.closedAt || !!lesson.endedAt;
  const mine = round.responses[0];
  if (!teacher && !hand) return <Answer {...props} />;
  const numbers = new Map(lesson.roster?.map(s => [s.memberId, s.number]));
  const shown = round.responses.filter(r => !teacher || r.status !== 'withdrawn')
    .filter(r => (r.name + ' ' + numbers.get(r.memberId)).includes(query.trim()));
  return <>
    {teacher && hand && !closed && <CallStudent {...props} />}
    {!teacher && !closed && (!mine || mine.status === 'withdrawn') &&
      <button type="button" disabled={saving || lesson.status !== 'present'} className="primary"
        onClick={() => interact('raise', { activityId: round.id })}>
        <Hand size={18} />{lesson.status === 'present' ? '举手抢答' : '签到后可抢答'}
      </button>}
    {teacher && round.responses.length > 16 && <input type="search" value={query} aria-label="查找课堂回答" placeholder="姓名或学号"
      onChange={e => { search(e.target.value); more(16); }} />}
    {teacher && !shown.length && <small>{query ? '没有匹配的回答' : hand ? '暂无举手' : '暂无回答'}</small>}
    {shown.slice(0, limit).map(reply => <Response key={reply.id} {...{reply,teacher,closed,saving,interact}}
      number={numbers.get(reply.memberId)} ended={!!lesson.endedAt} />)}
    {shown.length > limit && <button type="button" className="ia-button" onClick={() => more(limit + 16)}>显示更多回答</button>}
  </>;
}

function Rounds(props: Panel & { kind: Round['kind'] }) {
  const { lesson, teacher, kind, saving, interact } = props;
  const [selected, pick] = useState('');
  const all = lesson.activity.rounds.filter(r => r.kind === kind).sort((a, b) => b.round - a.round);
  const current = all.find(r => r.id === selected) ?? all[0];
  const active = all.find(r => !r.closedAt);
  const hand = kind === 'hand';
  return <>
    {teacher && !active && !lesson.endedAt && <Compose {...props} />}
    {!teacher && !current && <div className="ia-card ia-empty">{lesson.endedAt ? '本节没有记录' : '等待老师发起' + (hand ? '抢答' : '快问')}</div>}
    {current && <section className="ia-card">
      <div className="ia-heading">
        <select aria-label="查看轮次" value={current.id} onChange={e => pick(e.target.value === all[0]?.id ? '' : e.target.value)}>
          {all.map(r => <option key={r.id} value={r.id}>第 {r.round} 轮 · {r.closedAt ? '已结束' : '进行中'}</option>)}
        </select>
        {teacher && <small>{hand ? '已参与' : '已收'} {current.count} 人</small>}
      </div>
      {active && active.id !== current.id && <button type="button" className="ia-button"
        onClick={() => pick('')}>返回进行中的第 {active.round} 轮</button>}
      {current.prompt && <strong className="ia-text ia-prompt">{current.prompt}</strong>}
      {teacher && !current.closedAt && !lesson.endedAt && <button type="button" disabled={saving}
        className="ia-button" onClick={() => interact('collect', { activityId: current.id })}>{hand ? '结束抢答' : '收卷'}</button>}
      <Responses key={current.id} {...props} round={current} />
    </section>}
  </>;
}

function paceText(stats?: Feedback) {
  return !stats || !(stats.fast + stats.good + stats.slow) ? '暂无反馈'
    : paceOptions.map(([key, label]) => label + ' ' + stats[key] + ' 人').join(' · ');
}

function Discussion({ lesson, teacher, saving, interact,questionsOnly }: Panel & {questionsOnly?:boolean}) {
  const { activity } = lesson;
  const round = currentRound(activity);
  const stats = activity.feedback.find(f => f.round === round);
  const answered = stats ? stats.good + stats.slow + stats.fast : 0;
  const [question, edit] = useDraft(lesson.id + ':ask');
  const text = question?.text || '';
  const anonymous = !!question?.anonymous;
  const live = !lesson.endedAt;
  const [unresolved, filter] = useState(false);
  const [limit, more] = useState(16);
  const questions = activity.questions.filter(q => !unresolved || !q.resolved).sort((a, b) => b.votes - a.votes);
  return <>
    <div className="ia-column">
      {!questionsOnly && <section className="ia-card">
        <div className="ia-heading"><strong>课堂节奏</strong><small>{round ? '第 ' + round + ' 轮' : '课前'}</small></div>
        {teacher || !live ? answered && stats ? paceOptions.map(([pace, label]) =>
          <div key={pace} className="ia-bar">
            <span>{label}</span><progress max={answered} value={stats[pace]} /><b>{stats[pace]} 人</b>
          </div>) : <p>暂无反馈</p> :
          <div className="ia-actions ia-pace">{paceOptions.map(([pace, label]) =>
            <button type="button" key={pace} className="ia-button" disabled={saving} aria-pressed={stats?.mine === pace}
              onClick={() => interact('pace', { round, pace })}>{label}</button>)}</div>}
      </section>}
      {!teacher && live && <section className="ia-card">
        <div className="ia-heading"><strong>向老师提问</strong><small>{text.length} / 500</small></div>
        <textarea value={text} aria-label="我的问题" maxLength={500} readOnly={saving} rows={3}
          placeholder="还有哪些地方不明白？" onChange={e => edit({ text: e.target.value, revision: 0, anonymous })} />
        <label className="ia-check"><input type="checkbox" checked={anonymous} disabled={saving}
          onChange={e => edit({ text, revision: 0, anonymous: e.target.checked })} />匿名提问</label>
        <button type="button" className="primary" disabled={saving || !text.trim()}
          onClick={() => interact('ask', { round, body: text.trim(), anonymous }, () => edit())}><Send size={17} />提交问题</button>
      </section>}
    </div>
    <section className="ia-card">
      <div className="ia-heading"><strong>{questionsOnly?'课堂疑问':'课堂疑问 · '+questions.length}</strong>
        <button type="button" aria-pressed={unresolved} className="ia-control" onClick={() => filter(!unresolved)}>
          {unresolved ? '查看全部' : '只看待讲'}</button>
      </div>
      {!questions.length && <p>{unresolved ? '暂无待讲问题' : '暂无提问'}</p>}
      {questions.slice(0, limit).map(q => <div key={q.id} className="ia-response">
        <div className="ia-heading"><small>{q.anonymous ? '匿名同学' : q.author}{q.own && ' · 我'}</small>
          <small>{q.round ? '第 ' + q.round + ' 轮' : '首轮前'}</small>
          <small><span>{q.resolved ? '已讲' : '待讲'}</span> · {q.votes} 人同问</small></div>
        <p className="ia-text">{q.body}</p>
        {!q.resolved && live && (teacher
          ? <button type="button" className="ia-button" disabled={saving}
            onClick={() => interact('resolve', { questionId: q.id })}><Check size={17} />标记已讲</button>
          : !q.own && <button type="button" aria-pressed={q.voted} className="ia-button" disabled={saving || q.voted}
            onClick={() => interact('vote', { questionId: q.id })}><MessageCircleQuestion size={17} />{q.voted ? '已同问' : '同问'}</button>)}
      </div>)}
      {questions.length > limit && <button type="button" className="ia-button" onClick={() => more(limit + 16)}>显示更多问题</button>}
    </section>
  </>;
}

function questionStats(questions: ActivityState['questions'], round: number) {
  const list = questions.filter(q => q.round === round);
  return list.length ? '疑问 ' + list.length + ' 条，已讲 ' + list.filter(q => q.resolved).length + ' 条' : '';
}

// Only aggregate values are included in the shared summary. The original
// answers and student names remain inside the role-scoped response views.
export function summarise(lesson: Lesson) {
  const { questions, rounds, feedback } = lesson.activity;
  const lines = [
    lesson.groups[0].name + ' · ' + lesson.present + ' 人已到',
    '课堂疑问 ' + questions.length + ' 条，已讲解 ' + questions.filter(q => q.resolved).length + ' 条。',
  ];
  if (!rounds.length) lines.push('本节未发起抢答或快问。');
  const notes = feedback.find(f => f.round === 0);
  const initial = questionStats(questions, 0);
  if (notes || initial || !rounds.length) lines.push(['首轮前 · ' + paceText(notes), initial].filter(Boolean).join('\n'));
  for (const r of [...rounds].sort((a,b) => a.round - b.round)) {
    const answers = r.responses.filter(s => s.answer?.trim()).length;
    const headline = r.kind === 'hand' ? '抢答 · ' + r.count + ' 人参与' :
      '快问 · 已收 ' + r.count + ' 份，含文字回答 ' + answers + ' 份';
    lines.push(['第 ' + r.round + ' 轮 · ' + headline, paceText(feedback.find(f => f.round === r.round)),
      questionStats(questions, r.round)].filter(Boolean).join('\n'));
  }
  let out = '';
  for (const line of lines) {
    if (out.length + line.length >= 1980) return out + '\n其余轮次见课堂明细。';
    out += (out ? '\n\n' : '') + line;
  }
  return out;
}

function Recap({ lesson, teacher, saving, interact, links, mobile }: Panel & { links: ReactNode; mobile?: boolean }) {
  const { recap, saved, score } = lesson.activity;
  const [draft, write] = useDraft(lesson.id + ':recap');
  const kind = draft?.kind || recap?.kind || lesson.kind || classKinds[0];
  const revision = recap?.revision || 0;
  const text = draft?.text ?? recap?.summary ?? '';
  const stale = !!draft && draft.revision !== revision;
  const regenerate = () => write({ text: summarise(lesson), kind, revision });
  if (mobile && teacher && !draft && !recap) return <div className="dl-brief">
    <div className="dl-illustrated">
      <h3>课堂回顾</h3>
      <p>快答 {lesson.activity.rounds.reduce((n,r) => n + (r.kind === 'quiz' ? r.count : 0), 0)} 份</p>
      <p>未解决疑问 {lesson.activity.questions.filter(q => !q.resolved).length} 个</p>
    </div>
    <button type="button" className="dl-main" disabled={saving} onClick={regenerate}>
      <NotebookPen size={18}/>生成复盘
    </button>
  </div>;
  return <>
    <section className="ia-card">
      <div className="ia-heading"><strong>{teacher ? '课堂复盘' : '本节小结'}</strong>
        {!teacher && <button type="button" className="ia-control" aria-pressed={saved} disabled={saving}
          onClick={() => interact('bookmark', { saved: !saved })}>
          <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />{saved ? '取消收藏' : '收藏本节'}
        </button>}
      </div>
      {!teacher && <small>本节互动加分　{score} 分</small>}
      {teacher ? <>
        {!draft && !recap ? <button type="button" className="primary" disabled={saving}
          onClick={regenerate}><NotebookPen size={18} />生成复盘</button> : <>
          <div className="ia-heading">
            <select aria-label="复盘课型" value={kind} disabled={saving} onChange={e =>
              write({ text, kind: e.target.value, revision: draft?.revision ?? revision })}>
              {classKinds.map(s => <option key={s}>{s}</option>)}
            </select>
            <button type="button" className="ia-control" disabled={saving} onClick={regenerate}>
              <RefreshCw size={15} />重新生成
            </button>
          </div>
          <textarea rows={10} aria-label="复盘内容" maxLength={2000} readOnly={saving} value={text}
            onChange={e => write({ text: e.target.value, revision: draft?.revision ?? revision, kind })} />
          <small>{text.length} / 2000　·　保存后学生可见</small>
          {stale && <div className="ia-draft" role="alert">
            <p>复盘已有更新，请先核对。</p>
            <p className="ia-text">{recap?.summary}</p>
            <div className="ia-actions">
              <button type="button" className="ia-button" onClick={() => write({ text, kind, revision })}>保留我的草稿</button>
              <button type="button" className="ia-button" onClick={() => write()}>采用最新复盘</button>
            </div>
          </div>}
          <button type="button" className="primary" disabled={!text.trim() || saving || stale}
            onClick={() => interact('recap', { summary: text.trim(), kind, revision }, () => write())}>
            <Check size={18} />保存复盘</button>
          {recap && !draft && <small role="status">已保存 · 第 {revision} 版</small>}
        </>}
      </> : recap ? <><small>{kind}</small><p className="ia-text">{recap.summary}</p></> : <p>老师还未发布小结</p>}
      {!mobile && links}
    </section>
    {!mobile && <RoundDetails lesson={lesson} teacher={teacher}/>}
  </>;
}

export function RoundDetails({lesson,teacher,mobile}: Pick<Panel,'lesson'|'teacher'> & {mobile?:boolean}) {
  const {rounds,feedback,questions}=lesson.activity;
  const initial = questionStats(questions, 0);
  const firstPace = feedback.find(f => f.round === 0);
  return <section className="ia-card">
      <strong>互动明细</strong>
      {(!rounds.length || initial || firstPace) && <div className="ia-response">
        <b>首轮前</b>
        <small>{paceText(firstPace)}</small>
        {initial && <small>{initial}</small>}
      </div>}
      {rounds.map(r => <div className="ia-response" key={r.id}>
        <b>第 {r.round} 轮 · {r.kind === 'hand' ? '抢答' : !teacher ? '快答' : '快问'}</b>
        {r.prompt && <p className="ia-text">{r.prompt}</p>}
        {teacher ? <small>{r.kind === 'hand' ? '已参与 ' + r.count + ' 人' : '已收 ' + r.count + ' 份 · 可查看原文 ' +
          r.responses.filter(s => s.answer?.trim()).length + ' 份'}</small> : !r.responses.length
          ? <small>{r.kind === 'hand' ? '本轮未参与' : '本轮未提交'}</small> : r.responses.map(response =>
          <p className="ia-text" key={response.id}>{response.answer || captions[response.status]}</p>)}
        <small>{paceText(feedback.find(f => f.round === r.round))}</small>
        <small>{questionStats(questions, r.round)}</small>
      </div>)}
    </section>
}

export function Interactions(props: Panel & {
  active: Exclude<Tool, 'attendance'>; links: ReactNode;
  mobile?: boolean; auth?:Controls; go?:Navigate; choose?:(next:Tool)=>void;
}) {
  const { active, mobile, auth, go, choose, lesson, teacher } = props;
  if (mobile && choose) {
    if (active === 'hand') return <MobileHand {...props} feedback={()=>choose('feedback')}
      composer={<Compose {...props} kind="hand"/>}
      response={(reply,closed,number)=><Response key={reply.id} {...props} {...{reply,closed,number}} ended={!!lesson.endedAt}/>}/>;
    const discussion=<Discussion {...props} questionsOnly={active==='recap'} saving={props.saving || (!teacher && lesson.status!=='present')}/>;
    if (active==='feedback') return <div className="md-panel">
      <div className="dl-row"><h2>课堂反馈</h2>
        <button type="button" className="dl-link" onClick={()=>choose('hand')}><Hand size={17}/>抢答</button>
      </div>
      {discussion}
    </div>;
    if (active==='recap' && auth && go) return <MobileRecap {...props} auth={auth} go={go}
      discussion={discussion} editor={<Recap {...props}/>} details={<RoundDetails {...{lesson,teacher,mobile}}/>}/>;
  }
  return <div className="ia-panels">
    {active === 'feedback' ? <Discussion {...props} /> : active === 'recap' ? <Recap {...props} /> :
      <Rounds key={active} {...props} kind={active} />}
  </div>;
}
