import { MobileStudentNotes } from './MobileStudentNotes';
import { MobileSolve, type SolveActions } from './MobileSolve';
import { DesktopStudentEditor } from './DesktopStudentEditor';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Cloud, CloudOff, ImagePlus, Maximize2, Minimize2, PenLine, Save, X, ZoomIn,
} from 'lucide-react';
import { requestKey, type Controls } from './auth';
import { useAcademic } from './study';
import { Pending } from './StudyTools';
import { useMobileViewport } from './mobile-navigation';
import type { PaperQuestion } from './paper-api';
import {
  extensionQuestions, field, keyOf, missingParts, partsOf, readDraft, type Draft, type PaperSession, type Photo,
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

type PhotoSelection = { active: boolean; select: () => void };
export function Preview({ file, number, selection }: { file: Blob; number: number; selection?: PhotoSelection }) {
  const [src, setSrc] = useState('');
  const [expanded, show] = useState(false);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const alt = '答题图片 ' + number;
  return src && <>
    {selection?.active && <button type="button" className="psa-photo-large" aria-label="放大当前图片" onClick={() => show(true)}>
      <img src={src} alt="" /><ZoomIn size={20}/>
    </button>}
    <button type="button" className="sp-thumb" aria-label={'查看' + alt} aria-current={selection?.active}
      onClick={() => { selection?.select(); show(true); }}>
      <img src={src} alt={alt} />
    </button>
    {expanded && <Panel title={alt} close={() => show(false)}><img className="sp-zoom" src={src} alt={alt} /></Panel>}
  </>;
}

function SavedPhoto({ auth, recipientId, fileId, number, selection }: {
  auth: Controls; recipientId: string; fileId: string; number: number; selection?: PhotoSelection;
}) {
  const result = useAcademic<Blob>(auth, '/papers/photo', { recipientId, fileId });
  return result.data ? <Preview file={result.data} number={number} selection={selection} /> : <Pending {...result} />;
}

export function Photos({ auth, recipientId, draft, edit, gallery }: {
  auth: Controls; recipientId: string; draft: Draft; edit?: (next: Draft) => void; gallery?: boolean;
}) {
  const [selected, select] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const { fileIds } = draft;
  function add(files: File[]) {
    if (!files.length) return;
    if (files.length + fileIds.length > 6) return auth.notify('每问最多添加 6 张图片。');
    if (files.some(file => !['image/jpeg', 'image/png'].includes(file.type) || !file.size || file.size > 5 * 1024 ** 2))
      return auth.notify('请选择每张不超过 5 MiB 的 JPG 或 PNG 图片。');
    const added: Photo[] = files.map(file => ({ file, requestId: requestKey() }));
    edit?.({ ...draft, fileIds: [...fileIds, ...added] });
  }
  return <>
    {!!fileIds.length && <div className="sp-photos" data-gallery={gallery}>
      {fileIds.map((photo, i) => {
        const selection = gallery ? { active: i === Math.min(selected, fileIds.length - 1), select: () => select(i) } : undefined;
        return <div key={typeof photo === 'string' ? photo : photo.requestId}>
          {typeof photo === 'string' ?
            <SavedPhoto auth={auth} recipientId={recipientId} fileId={photo} number={i + 1} selection={selection}/> :
            <Preview file={photo.file} number={i + 1} selection={selection}/>}
          {edit && <button type="button" aria-label={'移除图片 ' + (i + 1)} onClick={() => {
            if (gallery && selected >= i) select(Math.max(0, selected - 1));
            edit({ ...draft, fileIds: fileIds.filter((_, j) => i !== j) });
          }}><X size={15} />移除</button>}
        </div>;
      })}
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

export type PaperCursor = { index: number; part?: number };
export function StudentPaperEditor(props: Props & SolveActions & {
  extension: boolean; position?: PaperCursor; select: (position: PaperCursor) => void;
}) {
  const { session, auth, extension, position, select } = props;
  const { book } = session;
  const mobile = useMobileViewport();
  const { paper } = book;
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
  const address = field(q, part, extension);
  const draft = readDraft(book, address);
  const readOnly = !extension && (!!paper.receipt || paper.expired);
  const choice = !extension && q.kind === 'choice';
  const jump = (question: PaperQuestion, n = partsOf(question, extension)[0]) => select({ index: list.findIndex(item => item.id === question.id), part: n });
  if (mobile && props.back) {
    if (extension) return <MobileStudentNotes {...{session, auth}} back={props.back} history={props.history}
      index={index} part={part} select={select} onDiscuss={props.ask} onAppearance={props.onAppearance}/>;
    return <MobileSolve {...props} {...{index,part,q,draft,list,readOnly,jump}}
      input={!readOnly && !choice ? <Compose {...{draft,session,q}}/> : null}/>;
  }
  return <DesktopStudentEditor {...props} {...{index,part,q,draft,list,readOnly,jump}}/>;
}
