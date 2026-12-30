import { MobileStudentNotes } from './MobileStudentNotes';
import { MobileSolve, type SolveActions } from './MobileSolve';
import { SeriesRC } from '../components/mobile/QuestionDiagram';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Check, ChevronLeft, ChevronRight, Cloud, CloudOff, ImagePlus, Maximize2, Minimize2, PenLine, Save, X,
} from 'lucide-react';
import { requestKey, type Controls } from './auth';
import { useAcademic } from './study';
import { Pending } from './StudyTools';
import { useMobileViewport } from './mobile-navigation';
import type { PaperQuestion } from './paper-api';
import {
  extensionQuestions, field, keyOf, kinds, missingParts, partsOf, readDraft, type Draft, type PaperSession, type Photo,
} from './student-paper';

export function Panel({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={ref} className="sp-panel" aria-label={title} onCancel={e => { e.preventDefault(); close(); }}>
    <div className="sp-stack">
      <div className="sp-row"><strong>{title}</strong>
        <button type="button" className="sp-icon" aria-label="关闭" onClick={close}><X size={19} /></button>
      </div>
      {children}
    </div>
  </dialog>;
}

export function Preview({ file, number }: { file: Blob; number: number }) {
  const [src, setSrc] = useState('');
  const [expanded, show] = useState(false);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const alt = '答题图片 ' + number;
  return src && <>
    <button type="button" className="sp-thumb" aria-label={'查看' + alt} onClick={() => show(true)}>
      <img src={src} alt={alt} />
    </button>
    {expanded && <Panel title={alt} close={() => show(false)}><img className="sp-zoom" src={src} alt={alt} /></Panel>}
  </>;
}

function SavedPhoto({ auth, recipientId, fileId, number }: {
  auth: Controls; recipientId: string; fileId: string; number: number;
}) {
  const result = useAcademic<Blob>(auth, '/papers/photo', { recipientId, fileId });
  return result.data ? <Preview file={result.data} number={number} /> : <Pending {...result} />;
}

export function Photos({ auth, recipientId, draft, edit }: {
  auth: Controls; recipientId: string; draft: Draft; edit?: (next: Draft) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { fileIds } = draft;
  function add(files: File[]) {
    if (files.length + fileIds.length > 6) return auth.notify('每问最多添加 6 张图片。');
    if (files.some(file => !['image/jpeg', 'image/png'].includes(file.type) || !file.size || file.size > 5 * 1024 ** 2))
      return auth.notify('请选择每张不超过 5 MiB 的 JPG 或 PNG 图片。');
    const added: Photo[] = files.map(file => ({ file, requestId: requestKey() }));
    edit?.({ ...draft, fileIds: [...fileIds, ...added] });
  }
  return <>
    {!!fileIds.length && <div className="sp-photos">
      {fileIds.map((photo, i) => <div key={typeof photo === 'string' ? photo : photo.requestId}>
        {typeof photo === 'string' ? <SavedPhoto auth={auth} recipientId={recipientId} fileId={photo} number={i + 1} /> :
          <Preview file={photo.file} number={i + 1} />}
        {edit && <button type="button" aria-label={'移除图片 ' + (i + 1)} onClick={() =>
          edit({ ...draft, fileIds: fileIds.filter((_, j) => i !== j) })}><X size={15} />移除</button>}
      </div>)}
    </div>}
    {edit && <div className="sp-tools">
      <input hidden type="file" multiple ref={input} accept="image/jpeg,image/png" aria-label="答题图片"
        onChange={e => { add(Array.from(e.target.files || [])); e.target.value = ''; }} />
      <button type="button" className="sp-button" disabled={fileIds.length >= 6} onClick={() => input.current?.click()}>
        <ImagePlus size={17} />添加图片
      </button>
      <small>JPG / PNG · 每张 ≤ 5 MiB · {fileIds.length} / 6</small>
    </div>}
  </>;
}

type Props = { session: PaperSession; auth: Controls };

export function Conflicts({ session, auth }: Props) {
  const { conflicts, resolve, busy, book } = session;
  const { paper, saved } = book;
  return <>{conflicts.map(draft => {
    const key = keyOf(draft);
    const server = saved.get(key);
    const number = paper.questions.findIndex(q => q.id === draft.questionId) + 1;
    const numbered=draft.extension && !paper.questions[number-1]?.parts.length;
    const submitted = paper.receipt && !draft.extension;
    const pausedNote = paper.returned && draft.extension;
    return <section key={key} className="sp-card sp-warning" role="alert">
      <strong>第 {number} 题{numbered ? ' · 拓展 '+(draft.part+1) :
        (draft.part ? ' · 第 ' + draft.part + ' 小问' : '')+(draft.extension ? ' · 拓展' : '')}
        {pausedNote ? ' 订正期间暂停同步拓展，请先复制保留' : submitted ? ' 已在另一台设备交卷' : ' 有更新，请核对两份草稿'}</strong>
      <small>本页待同步</small><p className="sp-text">{draft.body || '未填写文字'}</p>
      <Photos auth={auth} recipientId={paper.recipientId} draft={draft} />
      <small>{submitted ? '已交答卷' : '云端草稿'}</small><p className="sp-text">{server?.body || '未填写文字'}</p>
      {server && <Photos auth={auth} recipientId={paper.recipientId} draft={server} />}
      <div className="sp-tools">
        {!submitted && !pausedNote && <button type="button" className="sp-button" disabled={!!busy} onClick={() =>
          resolve(draft, true)}>保留本页草稿</button>}
        <button type="button" className="sp-button" disabled={!!busy} onClick={() => resolve(draft, false)}>
          {submitted ? '丢弃本页未交草稿' : '采用云端草稿'}
        </button>
      </div>
    </section>;
  })}</>;
}

export function SaveStatus({ session, extension }: { session: PaperSession; extension: boolean }) {
  const { book, offline, busy, dirty, canSave, run } = session;
  const noun = extension ? '笔记' : '草稿';
  return <div className="sp-row sp-sync">
    <small role="status">
      {offline ? <CloudOff size={17} /> : !dirty && <Cloud size={17} />}
      {busy === 'save' ? '正在保存' + noun + '…' : dirty ? '待同步 · 仅本页保留' :
        book.paper.drafts.some(d => d.extension === extension) ? noun + '已保存' : '填写后自动保存'}
    </small>
    <button type="button" className="sp-button" disabled={!canSave} onClick={() => run('save')}>
      <Save size={16} />{session.error && dirty ? '重试保存' : '保存' + noun}
    </button>
  </div>;
}

function Compose({ draft, session, q }: { draft: Draft; session: PaperSession; q: PaperQuestion }) {
  const [focus, setFocus] = useState(false);
  const { body, extension, part } = draft;
  const label = extension ? '拓展作答' : q.kind === 'blank' ? '填空作答' : '简答作答';
  const text = <div className="sp-compose">
    <div className="sp-row">
      <strong><PenLine size={16} />{extension ? '我的想法' : '我的作答'}</strong>
      <small>{body.length} / 30000</small>
    </div>
    <textarea key={keyOf(draft)} autoComplete="off" aria-label={label} maxLength={30000} value={body}
      rows={focus ? 13 : !extension && q.kind === 'blank' ? 2 : 7} readOnly={session.locked}
      placeholder={extension ? '写下你的思路…' : '填写答案…'}
      onChange={e => session.edit({ ...draft, body: e.target.value })} />
  </div>;
  if (!extension) return text;
  if (focus) return <Panel title="专注书写" close={() => setFocus(false)}>
    <strong className="sp-text">{q.parts.length ? q.extension : extensionQuestions(q)[part]}</strong>
    {!!q.parts.length && !!part && <p className="sp-text">{q.parts[part - 1]}</p>}
    {text}
    {session.error && <p role="alert">{session.error}</p>}
    {!!session.conflicts.length && <p role="alert">另一台设备更新了笔记，收起后请先核对。</p>}
    <SaveStatus session={session} extension />
    <button type="button" className="sp-button" onClick={() => setFocus(false)}><Minimize2 size={16} />收起</button>
  </Panel>;
  return <>
    <button type="button" className="sp-button sp-focus" onClick={() => setFocus(true)}>
      <Maximize2 size={16} />专注书写
    </button>
    {text}
  </>;
}

function Review({ session, jump }: { session: PaperSession; jump: (q: PaperQuestion, part: number) => void }) {
  const { book, run, busy, offline, cancelCheck } = session;
  const missed = book.paper.questions.flatMap((q, i) =>
    missingParts(book, q).map(part => ({ q, index: i + 1, part })));
  return <Panel title="提交前检查" close={() => { if (!busy) cancelCheck(); }}>
    <strong>{book.paper.title}</strong>
    {missed.length ? <>
      <p role="alert">还有 {missed.length} 处未作答。点题号返回补答，或确认按当前内容交卷。</p>
      <div className="sp-tools">
        {missed.map(({ q, index, part }) => <button type="button" key={q.id + '/' + part} className="sp-button"
          disabled={!!busy} onClick={() => { cancelCheck(); jump(q, part); }}>
          第 {index} 题{part ? ' · 第 ' + part + ' 小问' : ''}
        </button>)}
      </div>
    </> : <p>已答完全部 {book.paper.count} 题。</p>}
    <p>交卷后不能修改原答。提交时间以服务器回执为准。</p>
    <div className="sp-row">
      <button type="button" className="sp-button" disabled={!!busy} onClick={cancelCheck}>返回作答</button>
      <button type="button" className="primary" disabled={!!busy || offline} onClick={() => run('submit')}>
        {busy ? '核对中…' : '确认交卷'}
      </button>
    </div>
  </Panel>;
}

export type PaperCursor = { index: number; part?: number };
export function StudentPaperEditor(props: Props & SolveActions & {
  extension: boolean; position?: PaperCursor; select: (position: PaperCursor) => void;
}) {
  const { session, auth, extension, position, select } = props;
  const { book, busy, locked, offline, checking, conflicts } = session;
  const mobile = useMobileViewport();
  const { paper, edits } = book;
  const list = paper.questions.filter(q => !extension || q.extension);
  const index = position && list[position.index] ? position.index :
    mobile && extension ? 0 : Math.max(0, list.findIndex(q => missingParts(book, q, extension).length));
  const q = list[index];
  const parts = q ? partsOf(q, extension) : [];
  const part = position?.part != null && parts.includes(position.part) ? position.part :
    q && !(mobile && extension) ? missingParts(book, q, extension)[0] ?? parts[0] : parts[0];
  useEffect(() => {
    if (q && (position?.index !== index || position.part !== part)) select({ index, part });
  }, [q, index, part, position, select]);
  if (!q) return null;
  const original = (question: PaperQuestion) => paper.questions.findIndex(candidate => candidate.id === question.id) + 1;
  const address = field(q, part, extension);
  const draft = readDraft(book, address);
  const readOnly = !extension && (!!paper.receipt || paper.expired);
  const complete = (question: PaperQuestion) => !missingParts(book, question, extension).length;
  const answered = list.filter(complete).length;
  const choice = !extension && q.kind === 'choice';
  const jump = (question: PaperQuestion, n = partsOf(question, extension)[0]) => select({ index: list.findIndex(item => item.id === question.id), part: n });
  if (mobile && props.back) {
    if (extension) return <MobileStudentNotes {...{session, auth}} back={props.back} history={props.history}
      index={index} part={part} select={select} onDiscuss={props.ask} onAppearance={props.onAppearance}/>;
    return <MobileSolve {...props} {...{index,part,q,draft,list,readOnly,jump}}
      input={!readOnly && !choice ? <Compose {...{draft,session,q}}/> : null}/>;
  }
  return <>
    <section className="sp-card">
      <div className="sp-row">
        <strong>{extension ? '选择原题' : '答题卡'}</strong>
        <small>{extension ? '已记录' : '已答'} {answered} / {list.length} 题{!readOnly && edits.size > 0 && ' · 按已保存内容统计'}</small>
      </div>
      <div className="sp-map">
        {list.map(question => {
          const done = complete(question);
          const pending = !readOnly && partsOf(question, extension).some(n => edits.has(keyOf(field(question, n, extension))));
          return <button key={question.id} type="button" aria-label={'第 ' + original(question) + ' 题'}
            aria-current={q.id === question.id ? 'step' : undefined} data-done={done} data-pending={pending}
            title={pending ? '待同步' : done ? '已答' : '待答'} onClick={() => jump(question)}>
            {original(question)}{done && !pending && <Check size={12} />}
          </button>;
        })}
      </div>
    </section>
    <section className="sp-card sp-question" aria-label={'第 ' + original(q) + ' 题作答'}>
      <div className="sp-row">
        <b>第 {original(q)} 题 · {extension ? '选做拓展' : kinds[q.kind]}</b>
        <small>{extension ? '仅写入拓展笔记' : q.points + ' 分'}</small>
      </div>
      {extension ? <>
        <details key={q.id}>
          <summary>查看原题</summary><p className="sp-text">{q.prompt}</p>{q.diagram==='rc' && <SeriesRC/>}
          {q.options.map((s, i) => <p key={i}>{String.fromCharCode(65 + i)}. {s}</p>)}
        </details>
        <strong className="sp-text">{q.parts.length ? q.extension : extensionQuestions(q)[part]}</strong>
      </> : <><strong className="sp-text">{q.prompt}</strong>{q.diagram==='rc' && <SeriesRC/>}</>}
      {(q.parts.length > 0 || parts.length > 1) && <div className="sp-tools">
        {parts.map(n => <button type="button" key={n} className="sp-button" aria-pressed={n === part}
          onClick={() => jump(q, n)}>{extension && !q.parts.length ? '拓展 '+(n+1) : n ? '第 ' + n + ' 小问' : '原题'}</button>)}
      </div>}
      {!!q.parts.length && !!part && <p className="sp-text">{q.parts[part - 1]}</p>}
      {choice ? <div className="sp-options">{q.options.map((option, i) => {
        const letter = String.fromCharCode(65 + i);
        return <button key={i} type="button" aria-label={'选项 ' + letter} aria-pressed={draft.body === option}
          disabled={readOnly || locked} onClick={() => session.edit({ ...draft, body: draft.body === option ? '' : option })}>
          <b>{letter}</b><span>{option}</span>{draft.body === option && <Check size={18} />}
        </button>;
      })}</div> : readOnly ? <p className="sp-text">{draft.body || '未填写文字'}</p> :
        <Compose draft={draft} session={session} q={q} />}
      <Photos key={keyOf(draft)} draft={draft} recipientId={paper.recipientId} auth={auth}
        edit={readOnly || locked ? undefined : session.edit} />
      {!readOnly && <SaveStatus session={session} extension={extension} />}
      <div className="sp-row">
        <button type="button" className="sp-button" disabled={index <= 0}
          onClick={() => jump(list[index - 1])}><ChevronLeft size={16} />上一题</button>
        <button type="button" className="sp-button" disabled={index >= list.length - 1}
          onClick={() => jump(list[index + 1])}>下一题<ChevronRight size={16} /></button>
      </div>
      {!extension && !readOnly && <button type="button" className="primary"
        disabled={!!busy || locked || offline || !!conflicts.length} onClick={() => session.run('check')}>
        {busy === 'check' ? '正在核对草稿…' : '检查并提交'}
      </button>}
    </section>
    {checking && <Review session={session} jump={jump} />}
  </>;
}
