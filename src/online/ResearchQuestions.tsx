import { useMobileEnd } from './useMobileEnd';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { Check, ChevronRight, MessageCircle, RefreshCw, ThumbsUp, UsersRound } from 'lucide-react';
import { errorText, useMutation } from './study';
import { stamp } from './MaterialTools';
import { PaperSheet } from './MobilePaperUI';
import { answers, endpoint, questions, type Question, type Receipt, type ResearchProps } from './research-data';

export function QuestionEditor({ auth, route, group, go, data }: ResearchProps) {
  const { saving, write } = useMutation(auth);
  const [dirty, touch] = useState(false);
  const [error, fail] = useState('');
  const [topic, setTopic] = useState(route.topic || '');
  const [body, setBody] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  return <form className="mat-panel" onChange={() => touch(true)}
    data-paper-leave={dirty ? '提问尚未发布，确认放弃？' : undefined}
    onSubmit={e => {
      e.preventDefault();
      const kind = new FormData(e.currentTarget).get('kind');
      if (!body.trim() || !topic.trim() || saving) return;
      const groupId = group.id, lessonId = route.lessonId;
      if (!window.confirm('向「' + group.name + '」' + (anonymous ? '匿名' : '实名') + '发布这条提问？')) return;
      fail('');
      write<Receipt>(endpoint('post'), { groupId, lessonId, kind, body, topic, anonymous }, result => {
        flushSync(() => touch(false));
        auth.notify('提问已发布');
        go({ page: 'research', researchTab: 'question', groupId, lessonId, researchId: result.id }, true);
      }, err => fail(errorText(err)));
    }}>
    <strong>{route.lessonId ? '本讲答疑' : '发起同问'}</strong>
    <fieldset disabled={saving} className="rs-fields">
      <div className="mat-pair">
        <label className="mat-field">知识点<input required maxLength={80} placeholder="输入或选择" list="rs-topics"
          value={topic} onChange={e => setTopic(e.target.value)} /></label>
        <datalist id="rs-topics">{data.topics.map(name => <option key={name} value={name} />)}</datalist>
        <label className="mat-field">问题类型<select name="kind" defaultValue={route.kind || 'concept'}>
          {Object.entries(questions).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
        </select></label>
      </div>
      <label className="mat-field">问题内容<textarea value={body} required maxLength={3000} rows={7}
        placeholder="写下你的疑问…" onChange={e => setBody(e.target.value)} /></label>
      <div className="rs-line">
        <label className="ia-check"><input type="checkbox" checked={anonymous}
          onChange={e => setAnonymous(e.target.checked)} />匿名提问</label>
        <button className="mat-primary" disabled={!body.trim() || !topic.trim()}>发布问题</button>
      </div>
    </fieldset>
    {error && <p role="alert" className="mat-error">{error}</p>}
  </form>;
}

export function useQuestionActions({ auth, group, reload }: ResearchProps) {
  const { saving, write } = useMutation(auth);
  const [error, fail] = useState('');
  function submit(item: Question, action: string, params: object) {
    fail('');
    write<Receipt>(endpoint(action), { groupId: group.id, id: item.id, ...params },
      reload, err => fail(errorText(err)));
  }
  return { saving, error, submit };
}

// The connected question has one text field. Use an author's first line when
// available and keep the complete text, including subsequent paragraphs.
export function questionText(item: Question) {
  const [first, ...rest] = item.body.trim().split(/\r?\n/);
  return first.length <= 80
    ? { title: first, description: rest.join('\n').trim() }
    : { title: item.topic, description: item.body };
}

type QuestionProps = { item: Question; actions: ReturnType<typeof useQuestionActions> };
export function QuestionVote({ item, actions }: QuestionProps) {
  return <button className="lab-option lab-like" disabled={actions.saving} aria-pressed={item.voted}
    aria-label={(item.voted ? '已同问 ' : '同问 ') + item.votes}
    onClick={() => actions.submit(item,'vote',{ active: !item.voted })}>
    <ThumbsUp size={12}/>{item.votes}
  </button>;
}

function MobileQuestion({ item, actions, group, go, reload }: ResearchProps & QuestionProps) {
  const { title, description } = questionText(item);
  return <div className="lab-main">
    <h2>{title}</h2>
    {description && <p>{description}</p>}
    <section className="lab-response">
      <b>AI 启发参考思路</b>
      <button disabled={actions.saving} onClick={() => go({ page:'agent',kind:'hint',groupId:group.id,researchId:item.id })}>
        看小铃思路<ChevronRight size={16}/>
      </button>
    </section>
    {item.answer && <section className="lab-response"><b>教师权威解答</b><p>{item.answer}</p></section>}
    {item.answer && item.mine && <div className="lab-feedback">
      {(['solved','confused'] as const).map(status => <button key={status} className="lab-option"
        aria-label={answers[status]} aria-pressed={item.status === status} disabled={actions.saving || item.status === status}
        onClick={() => actions.submit(item,'feedback',{ revision:item.revision, status })}>
        {status === 'solved' ? '懂了' : '还有点懵'}<span className="lab-sr">{answers[status]}</span>
      </button>)}
    </div>}
    {actions.error && <p className="mat-error" role="alert">{actions.error}</p>}
    <div className="lab-meta">
      <div className="lab-tags"><span>{item.topic}</span><b>{answers[item.status]}</b></div>
      <p>{item.author} · {stamp(item.createdAt)}{item.answer && item.teacher && ' · 解答 ' + item.teacher}</p>
      <p>{group.course} · {group.name}</p>
      <div className="lab-line">
        <QuestionVote item={item} actions={actions}/>
      </div>
    </div>
  </div>;
}

export function QuestionDetail(props: ResearchProps & { item: Question; mobile?: boolean }) {
  const { group, go, item, teacher, reload, mobile } = props;
  const [body, setBody] = useState(item.answer);
  const [editing, edit] = useState(!item.answer);
  const [preview, showPreview] = useState(false);
  const actions = useQuestionActions(props);
  useMobileEnd(reload,!!mobile && !actions.saving && body===item.answer);
  if (mobile && !teacher && !group.canPublish) return <MobileQuestion {...props} actions={actions}/>;
  const { saving, error } = actions;
  const dirty = editing && body !== item.answer;
  const refresh = () => {
    if (!dirty || window.confirm('刷新会放弃未发布的解答，确认继续？')) reload();
  };
  const send = (action: string, params: object) => actions.submit(item,action,params);
  const publish = () => send('answer',{ body, revision: item.revision });
  const { title, description } = questionText(item);
  return <>
    <section className="mat-panel lab-subject" data-paper-leave={dirty ? '解答尚未发布，确认放弃？' : undefined}>
      <div className="rs-line"><strong>{item.topic}</strong><small>{answers[item.status]}</small></div>
      <small>{questions[item.kind]} · {item.author} · {stamp(item.createdAt)}</small>
      {mobile && teacher ? <><h2>{title}</h2>{description && <p className="mat-text">{description}</p>}</> :
        <p className="mat-text">{item.body}</p>}
      <div className="rs-line">
        {teacher ? <small>{item.votes} 人同问</small> :
          <button className="mat-action" disabled={saving} aria-pressed={item.voted}
            onClick={() => send('vote',{ active: !item.voted })}>
            <UsersRound size={16} />{item.voted ? '已同问' : '同问'} {item.votes}
          </button>}
        {!mobile && <button className="mat-link" disabled={saving} onClick={refresh}><RefreshCw size={15} />刷新答疑</button>}
      </div>
    </section>
    {!teacher && <button className="mat-action" disabled={saving}
      onClick={()=>go({page:'agent',kind:'hint',groupId:group.id,researchId:item.id})}>看小铃思路</button>}
    {item.answer && <section className="mat-panel rs-response">
      <strong>教师解答 · {item.teacher}</strong><p className="mat-text">{item.answer}</p>
      {item.mine && <div className="mat-actions">
        {(['confused','solved'] as const).map(status => <button className="mat-action"
          key={status} aria-pressed={item.status === status} disabled={saving || item.status === status}
          onClick={() => send('feedback',{ revision: item.revision, status })}>
          {status === 'solved' ? <Check size={17} /> : <MessageCircle size={17} />}{answers[status]}
        </button>)}
      </div>}
      {group.canPublish && !editing && <button className="mat-link" onClick={() => edit(true)}>修改解答</button>}
    </section>}
    {group.canPublish && editing && <section className="mat-panel lab-compose">
      <label className="mat-field">教师解答<textarea aria-label="教师解答" maxLength={4000} rows={6} value={body} disabled={saving}
        placeholder="写下解答…" onChange={e => setBody(e.target.value)} /></label>
      {mobile && teacher && <small>{body.length} / 4000</small>}
      <div className="mat-actions">
        {item.answer && <button className="mat-action" disabled={saving}
          onClick={() => { edit(false); setBody(item.answer); }}>取消修改</button>}
        <button className="mat-primary" disabled={saving || !body.trim() || !dirty} onClick={() => {
          if (mobile && teacher) showPreview(true);
          else if (window.confirm('向「' + group.name + '」发布解答？')) publish();
        }}>{mobile && teacher ? '预览答复' : '发布解答'}</button>
      </div>
      {preview && <PaperSheet kind="lab-preview" title="发布到同问广场" dismiss={() => showPreview(false)}>
        <small>{group.course} · {group.name}</small>
        <strong>{title}</strong>
        <p className="mat-text">{body}</p>
        <div className="mat-actions">
          <button className="mat-action" onClick={() => showPreview(false)}>返回修改</button>
          <button className="mat-primary" disabled={saving || !body.trim() || !dirty}
            onClick={() => { showPreview(false); publish(); }}>确认发布</button>
        </div>
      </PaperSheet>}
    </section>}
    {error && <p role="alert" className="mat-error">{error}</p>}
  </>;
}
