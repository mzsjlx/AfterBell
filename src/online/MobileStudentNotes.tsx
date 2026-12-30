import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import {
  BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, Keyboard, Maximize2, Minimize2, Paperclip, PenLine,
} from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import { SoftBackIcon } from '../components/mobile/MuseIcons';
import { SeriesRC } from '../components/mobile/QuestionDiagram';
import { Conflicts, Panel, Photos, SaveStatus } from './StudentPaperEditor';
import { extensionQuestions, field, keyOf, kinds, readDraft, type PaperSession } from './student-paper';
import type { Controls } from './auth';
import type { PaperQuestion } from './paper-api';
import '../components/mobile/extension-notebook.css';
import './mobile-student-notes.css';

type Props = {
  session: PaperSession;
  auth: Controls;
  index: number; part: number; select: (next: { index: number; part: number }) => void;
  back: () => void;
  onAppearance?: () => void;
  history?: () => void;
  onDiscuss?: (question: PaperQuestion) => void;
};

// Keep the cursor and writing tools in the visible area on mobile browsers
// that overlay the keyboard instead of resizing the layout viewport.
function useWritingViewport(root: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const view = window.visualViewport;
    const el = root.current;
    if (!el || !view) return;
    const update = () => {
      const compact = view.scale === 1;
      const top = compact ? Math.round(view.offsetTop) : 0;
      const bottom = compact ? Math.max(0, Math.round(innerHeight - view.height) - top) : 0;
      el.style.setProperty('--writing-top', top + 'px');
      el.style.setProperty('--writing-bottom', bottom + 'px');
      el.toggleAttribute('data-compact', compact && (bottom + top > 100 || view.height < 520));
    };
    update();
    view.addEventListener('resize', update);
    view.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      view.removeEventListener('resize', update);
      view.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [root]);
}

// Match the two reading modes of ExtensionNotebook. The answers and
// attachments stay in the same online session as the submitted paper.
export function MobileStudentNotes({ session, auth, index: questionIndex, part, select, back, onAppearance, history, onDiscuss }: Props) {
  const { book, busy, error, conflicts, offline, locked } = session;
  const { paper } = book;
  const questions = paper.questions.filter(q => q.extension);
  const question = questions[questionIndex];
  const prompts = question ? extensionQuestions(question) : [];
  const draft = question && readDraft(book, field(question, part, true));
  const key = draft ? keyOf(draft) : '';
  const remaining = part < prompts.length - 1;
  const hasNext = remaining || questionIndex + 1 < questions.length;
  const hasPrev = part > 0 || questionIndex > 0;
  const [focusMode, setFocusMode] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  const [options, setOptions] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const bases = useRef<HTMLElement>(null);
  const parts = useRef<HTMLElement>(null);
  const hasAnswer = (q: PaperQuestion, n: number) => {
    const note = readDraft(book, field(q, n, true));
    return !!(note.body.trim() || note.fileIds.length);
  };
  useWritingViewport(root);

  // Only scroll the corresponding horizontal list. scrollIntoView can move
  // the whole page while a virtual keyboard is onscreen.
  useLayoutEffect(() => {
    for (const row of [bases.current, parts.current]) {
      const selected = row?.querySelector<HTMLButtonElement>('[aria-pressed=true]');
      if (row && selected) {
        const item = selected.getBoundingClientRect();
        const frame = row.getBoundingClientRect();
        if (item.right > frame.right || item.left < frame.left) {
          row.scrollLeft += item.left - frame.left - (frame.width - item.width) / 2;
        }
      }
    }
  }, [key, focusMode]);

  // The textarea is the only scrolling surface on the paper. Keep the
  // end of the draft visible when the keyboard or focus mode resizes it.
  useLayoutEffect(() => {
    const textarea = editor.current;
    if (!textarea || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (textarea.selectionStart === textarea.value.length) {
        textarea.scrollTop = textarea.scrollHeight;
      }
    });
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [key]);

  const leave = () => {
    if (!focusMode) return back();
    setFocusMode(false);
    editor.current?.blur();
  };
  useEffect(() => {
    if (!focusMode) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing && !document.querySelector('dialog[open]')) {
        setFocusMode(false);
        editor.current?.blur();
      }
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [focusMode]);

  const move = (q: number, n: number) => {
    select({ index: q, part: n });
    setExpanded(false);
    setPromptOpen(false);
  };
  const next = () => remaining ? move(questionIndex, part + 1) : move(questionIndex + 1, 0);
  const previous = () => {
    if (part > 0) move(questionIndex, part - 1);
    else if (questionIndex > 0)
      move(questionIndex - 1, extensionQuestions(questions[questionIndex - 1]).length - 1);
  };
  const focus = () => {
    setExpanded(false);
    setPromptOpen(false);
    setFocusMode(true);
    editor.current?.focus({ preventScroll: true });
  };
  if (!question) return <button type="button" data-trial-back="page" onClick={back}>暂无拓展题，返回</button>;
  const title = (q: PaperQuestion) => '第 ' + (paper.questions.indexOf(q) + 1) + ' 题';
  const label = (n: number) => question.parts.length ? n ? '第 ' + n + ' 小问' : '原题' : '拓展 ' + (n + 1);
  const prompt = question.parts.length && part ? question.extension + '\n' + prompts[part] : prompts[part];
  const count = Array.from(draft.body.replace(/\s+/gu, '')).length;
  const status = conflicts.length ? '核对草稿' : error ? '同步失败' : offline ? '离线' :
    book.edits.has(key) ? busy === 'save' ? '保存中' : '待同步' : draft.revision ? '笔记已保存' : '';

  return <>
    <div ref={root} className="muse-subpage st-page writing ms-notes" data-focus={focusMode} data-editing={editing}>
      <header>
        <div className="muse-sub-header">
          <button type="button" className="mn-back" data-trial-back="page" aria-label="返回" onClick={leave}>
            <SoftBackIcon size={22} />
          </button>
          <h1>{focusMode ? '专注书写' : '拓展问答'}</h1>
          {focusMode ? (
            <button type="button" className="writing-top" onClick={leave}>
              <Minimize2 size={17} />收起
            </button>
          ) : (
            <>
              <button type="button" className="writing-top writing-done" onClick={back}>完成返回</button>
              <button type="button" className="writing-top writing-expand" onClick={focus} aria-label="展开专注书写">
                <Maximize2 size={16} />专注
              </button>
            </>
          )}
        </div>
      </header>
      {!focusMode && <>
        <nav className="writing-bases" aria-label="切换原题" ref={bases}>
          {questions.map((q, i) => <button type="button" key={q.id} aria-pressed={questionIndex === i}
            aria-label={title(q)} onClick={() => move(i, 0)}>
            {title(q)}
            {extensionQuestions(q).every((_, n) => hasAnswer(q, n)) && <Check size={14} aria-label="已完成" />}
          </button>)}
        </nav>
        <div className="writing-ref">
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
            aria-label={expanded ? '收起原题' : '展开原题'}>
            <BookOpen size={16} />原题<span>{question.kind === 'choice' ? '选择题' : kinds[question.kind]}</span>
            <ChevronDown size={17} />
          </button>
          <div className="writing-ref-text" data-open={expanded} onClick={() => setExpanded(!expanded)}>
            <p>{question.prompt}</p>
            {expanded && question.diagram === 'rc' && <SeriesRC />}
            {expanded && question.options.map((text, i) => <p key={i}>{String.fromCharCode(65 + i)}. {text}</p>)}
            {expanded && question.parts.map((text, i) => <p key={i}>（{i + 1}）{text}</p>)}
          </div>
        </div>
        <nav className="writing-parts" aria-label="切换拓展问题" ref={parts}>
          {prompts.map((_, n) => <button type="button" key={n} aria-pressed={part === n}
            aria-label={label(n)} onClick={() => move(questionIndex, n)}>
            {label(n)}{hasAnswer(question, n) && <Check aria-label="已填写" size={14} />}
          </button>)}
        </nav>
      </>}
      <div className="writing-prompt" data-expanded={promptOpen}>
        {focusMode && <small>{title(question)}　/　{label(part)}</small>}
        <h2 key={key} id="writing-question" onClick={() => setPromptOpen(!promptOpen)}>{prompt}</h2>
      </div>
      <div className="writing-paper">
        <header>
          <label htmlFor="writing-draft"><PenLine size={16} />我的想法</label>
          {focusMode ? <span>选做</span> :
            <button type="button" onClick={focus} aria-label="展开专注书写">
              <Maximize2 size={16} />展开书写
            </button>}
        </header>
        <textarea id="writing-draft" key={key} ref={editor} value={draft.body} aria-label="拓展作答"
          aria-describedby="writing-question" placeholder="写下你的思路…" readOnly={locked} rows={7} maxLength={30000}
          onFocus={() => setEditing(true)} onBlur={() => setEditing(false)}
          onChange={e => session.edit({ ...draft, body: e.currentTarget.value })} />
      </div>
      <div className="writing-save">
        <button type="button" className="mn-options" aria-label="书写选项" aria-haspopup="dialog"
          onClick={() => setOptions(true)}>
          <span>{count} 字</span>
          <span role="status" data-warning={!!(conflicts.length || error)}>
            {status === '笔记已保存' && <Check size={14} />}{status}
          </span>
          <span><Paperclip size={15} />{draft.fileIds.length || null}</span>
        </button>
        {editing ? <button type="button" aria-label="收起键盘" onMouseDown={e => e.preventDefault()}
          onClick={() => editor.current?.blur()}>
          <Keyboard size={18} />收起键盘
        </button> : onDiscuss && <button type="button"
          onClick={() => onDiscuss({ ...question, prompt: '拓展问题「' + prompt + '」原题「' + question.prompt + '」' })}>
          <BunnyIcon size={19} />和小铃探讨
        </button>}
      </div>
      <footer>
        <button type="button" onClick={previous} disabled={!hasPrev}><ChevronLeft size={17} />上一问</button>
        <button type="button" className="writing-next" onClick={hasNext ? next : back}>
          {hasNext ? remaining ? '下一问' : '下一题拓展' : '完成返回'}
          {hasNext && <ChevronRight size={17} />}
        </button>
      </footer>
    </div>
    {options && <Panel title="书写选项" close={() => setOptions(false)}>
      <strong>{title(question)} · {label(part)}</strong>
      <Photos auth={auth} recipientId={paper.recipientId} draft={draft} edit={locked ? undefined : session.edit} />
      {error && <p role="alert">{error}</p>}
      <Conflicts auth={auth} session={session} />
      <SaveStatus session={session} extension />
      <div className="sp-tools">
        <button type="button" className="sp-button" disabled={!!busy || offline}
          onClick={() => session.run('view')}>刷新状态</button>
        {onAppearance && <button type="button" className="sp-button"
          onClick={() => { setOptions(false); onAppearance(); }}>切换外观</button>}
        {history && <button type="button" className="sp-button"
          onClick={() => { setOptions(false); history(); }}>批阅与历史</button>}
      </div>
    </Panel>}
  </>;
}
