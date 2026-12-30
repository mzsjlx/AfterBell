import { useState } from 'react';
import {
  ArrowUpRight, Award, Check, CircleCheckBig, PenLine, Plus, Search, Send, ThumbsUp, Undo2, Users, X,
} from 'lucide-react';
import { useDraft, type Interact, type Reply, type Round } from './activity';
import type { Lesson } from './lesson';
import './mobile-quiz.css';

type Panel = { lesson: Lesson; teacher: boolean; saving: boolean; interact: Interact };
type RoundProps = Panel & { round: Round; closed: boolean };

// Only the optional prompts from the original classroom are shared. Importing
// TeacherLiveClassView would also bring the demo state into the online bundle.
const circuits = [
  ['戴维南外加电源法', '含受控源单口网络求等效电阻 R_eq 时，为什么要保留受控源并外加测试电源？'],
  ['换路电容电流跃变', '换路瞬间电容电压不能突变，但为什么电容电流可以发生跃变？请简述依据。'],
  ['串联谐振过压', '串联谐振时电感和电容两端电压为何会远大于电源电压？工程上如何防范？'],
];
const common = [
  ['概括要点', '用自己的话概括本节课最重要的一个观点。'],
  ['举例说明', '你能举一个例子，说明这个知识点怎样应用吗？'],
  ['提出疑问', '这节课有哪些地方你还想进一步了解？'],
];

function Question({ lesson, saving, interact, active, back, sent }:
  Panel & { active?: Round; back?: () => void; sent: () => void }) {
  const [draft, set] = useDraft(lesson.id + ':prompt:quiz');
  const text = draft?.text ?? '';
  const prompts = lesson.groups.every(g => g.name.includes('电路原理')) ? circuits : common;
  const fill = (text: string) => set({ text, revision: 0 });
  return <section className="dl-qa">
    <div className="dl-row dl-heading">
      <h2>随堂快问</h2>
      {back ? <button type="button" className="dl-link" onClick={back}>返回上一题</button> :
        <span className="dl-tag"><Users size={16}/>{lesson.total} 人</span>}
    </div>
    <div className="dl-paper">
      <div className="dl-row"><b><PenLine size={16}/>开放题</b><small>{text.trim().length} 字</small></div>
      <textarea rows={4} value={text} onChange={e => fill(e.target.value)} aria-label="快问题面" placeholder="输入你的问题…"
        maxLength={500} readOnly={saving}/>
    </div>
    {active ? <button type="button" className="dl-silent mq-collect" disabled={saving}
      onClick={() => interact('collect', { activityId: active.id })}>收卷第 {active.round} 轮</button> :
      <button type="button" className="dl-main" disabled={saving || !text.trim()}
        onClick={() => interact('launch', { kind: 'quiz', prompt: text.trim() }, () => { set(); sent(); })}>
        <Send size={17}/>发给全班
      </button>}
    <h3 className="dl-heading">常用提问</h3>
    <div className="dl-prompts">{prompts.map(([label, question], i) =>
      <button type="button" key={label} onClick={() => fill(question)} aria-pressed={question === text} disabled={saving}>
        <span>{String(i + 1).padStart(2, '0')}</span>
        <div><b>{label}</b><p>{question}</p></div>
        {question === text ? <Check size={17}/> : <ArrowUpRight size={17}/>}
      </button>)}</div>
  </section>;
}

function StudentAnswer({ lesson, round, closed, saving, interact }: RoundProps) {
  const [draft, edit] = useDraft(lesson.id + ':answer:' + round.id);
  const [editing, start] = useState(false);
  const mine = round.responses[0];
  const revision = mine?.revision ?? 0;
  const text = draft?.text ?? mine?.answer ?? '';
  const changed = draft !== undefined && draft.revision !== revision && draft.text.trim() !== mine?.answer;
  const canAnswer = !closed && lesson.status === 'present';
  const writing = canAnswer && (!mine || editing || !!draft);
  const canSubmit = writing && !saving && !changed && !!text.trim() && text.trim() !== mine?.answer;
  const reset = () => { edit(); start(false); };
  return <>
    <div className="dl-row">
      <span className="dl-dot" data-off={closed}>{closed ? '快答已收卷' : '随堂快答'}</span>
      <small>第 {round.round} 轮</small>
    </div>
    <h2>{round.prompt}</h2>
    {mine && (!writing || changed) && <article className="dl-answer">
      <div className="dl-row">
        <span className="dl-tag"><CircleCheckBig size={16}/>已提交作答</span>
        {mine.points > 0 && <strong className="dl-bonus"><Award size={15}/>+{mine.points} 分</strong>}
      </div>
      <p>{mine.answer}</p>
      <div className="dl-row">
        <small>{mine.label}</small>
        {canAnswer && !writing && <button type="button" className="dl-link" onClick={() => start(true)}>
          <PenLine size={16}/>修改快答
        </button>}
      </div>
    </article>}
    {closed && !mine && <p className="dl-empty">本轮未提交</p>}
    {closed && draft?.text.trim() && draft.text.trim() !== mine?.answer && <div className="ia-draft">
      <small>未提交的草稿 · 刷新或退出后清除</small><p className="ia-text">{text}</p>
      <button type="button" className="dl-link" onClick={reset}>丢弃草稿</button>
    </div>}
    {!closed && !canAnswer && <p className="dl-empty">签到后可以回答</p>}
    {writing && <form onSubmit={e => {
      e.preventDefault();
      if (canSubmit) interact('answer', { activityId: round.id, answer: text.trim(), revision }, reset);
    }}>
      <div className="dl-paper">
        <div className="dl-row"><b><PenLine size={16}/>我的回答</b><small>{text.trim().length} 字</small></div>
        <textarea aria-label="我的回答" rows={6} value={text} maxLength={6000} readOnly={saving}
          placeholder="从你的想法写起…" onChange={e => edit({ text: e.target.value, revision: draft?.revision ?? revision })}/>
      </div>
      {changed && <div className="ia-draft" role="alert">
        <p>已提交的回答有更新，请先核对。</p>
        <div className="dl-actions">
          <button type="button" className="dl-link" disabled={saving} onClick={() => edit({ text, revision })}>保留我的草稿</button>
          <button type="button" className="dl-link" disabled={saving} onClick={reset}>采用已提交内容</button>
        </div>
      </div>}
      <div className="dl-actions">
        {mine && !changed && <button type="button" className="dl-silent" disabled={saving} onClick={reset}>取消</button>}
        <button type="submit" className="dl-main" disabled={!canSubmit}><Send size={17}/>提交快答</button>
      </div>
    </form>}
  </>;
}

function Submission({ reply, number, closed, lesson, saving, interact }: RoundProps & { reply: Reply; number?: string }) {
  const { id, revision, name, label, points, status } = reply;
  const canScore = closed && !lesson.endedAt && status === 'answered';
  const evaluate = (next: number, note = label) =>
    interact('evaluate', { responseId: id, revision, points: next, label: note });
  return <article className="dl-response ia-response">
    <div className="dl-row">
      <i>{Array.from(name).at(-1)}</i>
      <b>{name}</b>
      <small>{number}</small>
      {!lesson.endedAt && <button type="button" className="dl-like" disabled={!canScore || saving || points >= 10}
        title={!canScore ? '收卷后可加分' : undefined} aria-label={canScore ? '加分 ' + name : '收卷后可给' + name + '加分'}
        onClick={() => evaluate(points + 1)}><ThumbsUp size={15}/>+1</button>}
    </div>
    <p>{reply.answer}</p>
    {(canScore || points > 0 || label) && <div className="mq-scoring">
      {canScore ? <select aria-label={'评价 ' + name} value={label} disabled={saving} onChange={e => evaluate(points, e.target.value)}>
        <option value="">未评价</option>
        {[...new Set(['流畅', '需引导', '思路清晰', '继续努力', label])].filter(Boolean)
          .map(s => <option key={s}>{s}</option>)}
      </select> : label && <span>{label}</span>}
      {points > 0 && <strong>+{points} 分</strong>}
      {canScore && points > 0 && <button type="button" className="dl-link" aria-label={'撤分 ' + name}
        disabled={saving} onClick={() => evaluate(0)}><Undo2 size={16}/>撤分</button>}
    </div>}
  </article>;
}

function Collection(props: RoundProps & { compose: () => void }) {
  const { lesson, round, closed, saving, interact, compose } = props;
  const [limit, more] = useState(16);
  const [query, search] = useState('');
  const numbers = new Map(lesson.roster?.map(s => [s.memberId, s.number]));
  const term = query.trim().toLocaleLowerCase();
  const shown = round.responses.filter(r => !term ||
    [r.name, numbers.get(r.memberId), r.answer].some(value => value?.toLocaleLowerCase().includes(term)));
  const filter = (text: string) => { search(text); more(16); };
  return <>
    <div className="dl-row">
      <span className="dl-dot" data-off={closed}>{closed ? '已收卷' : '收集中'}</span>
      {!lesson.endedAt && <div className="dl-group">
        {!closed && <button type="button" className="dl-silent" disabled={saving}
          onClick={() => interact('collect', { activityId: round.id })}>收卷</button>}
        <button type="button" className="dl-main" disabled={saving} onClick={compose}><Plus size={16}/>新问题</button>
      </div>}
    </div>
    <h2>{round.prompt}</h2>
    <div className="dl-answerbar">
      <div className="dl-meter"><i style={{ width: Math.min(100, round.count / Math.max(lesson.total, 1) * 100) + '%' }}/></div>
      <div className="dl-row">
        <strong>已收 {round.count} / {lesson.total} 份</strong>
        <label className="dl-search">
          <Search size={15}/><input value={query} aria-label="查找课堂回答" onChange={e => filter(e.target.value)}
            placeholder="姓名或关键词"/>
          {query && <button type="button" aria-label="清空搜索" onClick={() => filter('')}><X size={15}/></button>}
        </label>
      </div>
    </div>
    {!shown.length && <div className="dl-empty">{query ? '没有匹配的回答' : '等待同学提交作答…'}</div>}
    {shown.slice(0, limit).map(reply =>
      <Submission {...props} key={reply.id} reply={reply} number={numbers.get(reply.memberId)}/>)}
    {shown.length > limit && <button type="button" className="dl-link mq-more" onClick={() => more(limit + 16)}>显示更多回答</button>}
  </>;
}

export function MobileQuiz(props: Panel) {
  const { lesson, teacher } = props;
  const [selected, pick] = useState('');
  const [creating, compose] = useState(false);
  const all = lesson.activity.rounds.filter(r => r.kind === 'quiz').sort((a, b) => b.round - a.round);
  const active = all.find(r => !r.closedAt);
  const current = all.find(r => r.id === selected) ?? all[0];
  if (teacher && !lesson.endedAt && (!current || creating)) {
    return <Question {...props} active={active} back={current ? () => compose(false) : undefined}
      sent={() => { pick(''); compose(false); }}/>;
  }
  if (!current) return <section className="dl-nothing">
    <i className="pet mq-pet" aria-hidden="true"/>
    <h2>{lesson.endedAt ? '本节没有记录' : '等待老师出题'}</h2>
    <p>{lesson.groups.map(g => g.name).join('、')}</p>
  </section>;
  const panel = { ...props, round: current, closed: !!current.closedAt || !!lesson.endedAt };
  return <section className="dl-qa">
    {all.length > 1 && <div className="mq-round">
      <select aria-label="查看轮次" value={current.id} onChange={e => pick(e.target.value === all[0]?.id ? '' : e.target.value)}>
        {all.map(r => <option key={r.id} value={r.id}>第 {r.round} 轮 · {r.closedAt ? '已结束' : '进行中'}</option>)}
      </select>
      {active && active.id !== current.id && <button type="button" className="dl-link"
        onClick={() => pick('')}>返回进行中的第 {active.round} 轮</button>}
    </div>}
    {teacher ? <Collection key={current.id} {...panel} compose={() => compose(true)}/> :
      <StudentAnswer key={current.id} {...panel}/>}
  </section>;
}
