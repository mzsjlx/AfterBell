import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Keyboard,
  Maximize2,
  Minimize2,
  PenLine,
  BookOpen,
} from 'lucide-react';
import { MuseSubpageHeader } from './MobileHomeChrome';
import { QuestionDiagram } from './QuestionDiagram';
import { BunnyIcon } from '../assistant/Bunny';
import type { TaskPackage, TaskQuestion, TaskQuestionKind } from '../../types';

const suggestions = [
  '试着换一种方法回答原题，你会从哪里入手？',
  '如果改变一个条件，你的答案会有什么不同？',
  '举一个例子，说明你的理解。',
];

export function promptsOf(question: TaskQuestion) {
  return question.extensions?.length ? question.extensions : suggestions;
}
export function countExtensions(pkg: TaskPackage) {
  return pkg.questions.reduce((sum, question) => sum + promptsOf(question).length, 0);
}
export const answerKey = (question: TaskQuestion, i: number) => question.id + '-ext-' + i;

interface Props {
  framed: boolean;
  pkg: TaskPackage;
  cursor: [number, number];
  setCursor: (position: [number, number]) => void;
  labels: Record<TaskQuestionKind, string>;
  onReturn: () => void;
  onSave?: (id: string, key: string, content: string) => void;
  onAsk: (prompt: string) => void;
}

// Keep the cursor and writing tools in the visible area on mobile browsers
// that overlay the keyboard instead of resizing the layout viewport.
function useWritingViewport(root: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const view = window.visualViewport;
    const el = root.current;
    if (!el || !view) return;
    const update = () => {
      const overlay = innerWidth < 768 && view.scale === 1;
      const top = overlay ? Math.round(view.offsetTop) : 0;
      const bottom = overlay ? Math.max(0, Math.round(innerHeight - view.height) - top) : 0;
      el.style.setProperty('--writing-top', top + 'px');
      el.style.setProperty('--writing-bottom', bottom + 'px');
      // A landscape phone preview can be wide while its writing area is only 264px tall.
      const minHeight = el.closest('.is-framed') ? 640 : 520;
      el.toggleAttribute('data-compact', bottom + top > 100 || el.clientHeight < minHeight);
    };
    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(el);
    view.addEventListener('resize', update);
    view.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      view.removeEventListener('resize', update);
      view.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [root]);
}

export function ExtensionNotebook({
  framed,
  pkg,
  cursor,
  setCursor,
  labels,
  onReturn,
  onSave,
  onAsk,
}: Props) {
  const questionIndex = Math.min(cursor[0], Math.max(0, pkg.questions.length - 1));
  const question = pkg.questions[questionIndex];
  const prompts = question ? promptsOf(question) : [];
  const part = Math.min(cursor[1], Math.max(0, prompts.length - 1));
  const key = question ? answerKey(question, part) : '';
  const answers = pkg.extensionAnswers ?? {};
  const answer = answers[key] ?? '';
  const remaining = part < prompts.length - 1;
  const hasNext = remaining || questionIndex + 1 < pkg.questions.length;
  const hasPrev = part > 0 || questionIndex > 0;
  const [focusMode, setFocusMode] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const bases = useRef<HTMLElement>(null);
  const parts = useRef<HTMLElement>(null);
  const hasAnswer = (q: TaskQuestion, n: number) => !!answers[answerKey(q, n)]?.trim();
  const count = Array.from(answer.replace(/\s+/gu, '')).length;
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
    const textarea = field.current;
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
    if (focusMode) {
      setFocusMode(false);
      field.current?.blur();
    } else onReturn();
  };
  useEffect(() => {
    if (!focusMode) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing && root.current?.offsetHeight) {
        setFocusMode(false);
        field.current?.blur();
      }
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [focusMode]);

  const move = (q: number, n: number) => {
    if (!pkg.questions[q]) return;
    setCursor([q, n]);
    setExpanded(false);
    setPromptOpen(false);
  };
  const next = () => (remaining ? move(questionIndex, part + 1) : move(questionIndex + 1, 0));
  const previous = () => {
    if (part > 0) move(questionIndex, part - 1);
    else if (questionIndex > 0)
      move(questionIndex - 1, promptsOf(pkg.questions[questionIndex - 1]).length - 1);
  };
  const focus = () => {
    setExpanded(false);
    setPromptOpen(false);
    setFocusMode(true);
    field.current?.focus({ preventScroll: true });
  };
  if (!question)
    return (
      <div className="muse-subpage st-page">
        <MuseSubpageHeader title="拓展问答" framed={framed} onBack={onReturn} />
        <p className="st-empty">暂无拓展题</p>
      </div>
    );
  return (
    <div
      ref={root}
      className="muse-subpage st-page writing"
      data-focus={focusMode}
      data-editing={editing}
    >
      <MuseSubpageHeader
        framed={framed}
        title={focusMode ? '专注书写' : '拓展问答'}
        onBack={leave}
        rightSlot={
          focusMode ? (
            <button className="writing-top" onClick={leave}>
              <Minimize2 size={17} />
              收起
            </button>
          ) : (
            <>
              <button className="writing-top writing-done" onClick={onReturn}>
                完成返回
              </button>
              <button className="writing-top writing-expand" onClick={focus} aria-label="展开专注书写">
                <Maximize2 size={16} />
                专注
              </button>
            </>
          )
        }
      />
      {!focusMode && (
        <>
          <nav className="writing-bases" aria-label="切换原题" ref={bases}>
            {pkg.questions.map((q, i) => (
              <button key={q.id} aria-pressed={questionIndex === i} onClick={() => move(i, 0)}>
                第 {i + 1} 题
                {promptsOf(q).every((_, n) => hasAnswer(q, n)) && <Check size={14} aria-label="已完成" />}
              </button>
            ))}
          </nav>
          <div className="writing-ref">
            <button
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
              aria-label={expanded ? '收起原题' : '展开原题'}
            >
              <BookOpen size={16} />
              原题<span>{labels[question.kind]}</span>
              <ChevronDown size={17} />
            </button>
            <div className="writing-ref-text" data-open={expanded} onClick={() => setExpanded(!expanded)}>
              <p>{question.prompt}</p>
              {expanded && <QuestionDiagram prompt={question.prompt} />}
              {expanded &&
                question.options?.map((text, i) => (
                  <p key={i}>
                    {String.fromCharCode(65 + i)}. {text}
                  </p>
                ))}
            </div>
          </div>
          <nav className="writing-parts" aria-label="切换拓展问题" ref={parts}>
            {prompts.map((_, n) => (
              <button key={n} aria-pressed={part === n} onClick={() => move(questionIndex, n)}>
                拓展 {n + 1}
                {hasAnswer(question, n) && <Check aria-label="已填写" size={14} />}
              </button>
            ))}
          </nav>
        </>
      )}
      <div className="writing-prompt" data-expanded={promptOpen}>
        {focusMode && (
          <small>
            第 {questionIndex + 1} 题　/　拓展 {part + 1}
          </small>
        )}
        <h2 id="writing-question" onClick={() => setPromptOpen(!promptOpen)}>
          {prompts[part]}
        </h2>
      </div>
      <div className="writing-paper">
        <header>
          <label htmlFor="writing-draft">
            <PenLine size={16} />
            我的想法
          </label>
          {!focusMode && (
            <button onClick={focus} aria-label="展开专注书写">
              <Maximize2 size={16} />
              展开书写
            </button>
          )}
          {focusMode && <span>选做</span>}
        </header>
        <textarea
          id="writing-draft"
          key={key}
          ref={field}
          value={answer}
          aria-label="拓展作答"
          aria-describedby="writing-question"
          placeholder="写下你的思路…"
          readOnly={!onSave}
          rows={7}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          onChange={(e) => onSave?.(pkg.id, key, e.target.value)}
        />
      </div>
      <div className="writing-save">
        <span>{count} 字</span>
        {count > 0 && (
          <span>
            <Check size={14} />
            已暂存
          </span>
        )}
        {editing ? (
          <button
            aria-label="收起键盘"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => field.current?.blur()}
          >
            <Keyboard size={18} />
            收起键盘
          </button>
        ) : (
          <button
            onClick={() =>
              onAsk('关于原题「' + question.prompt + '」，我想继续探讨这个拓展问题：' + prompts[part])
            }
          >
            <BunnyIcon size={19} />
            和小铃探讨
          </button>
        )}
      </div>
      <footer>
        <button onClick={previous} disabled={!hasPrev}>
          <ChevronLeft size={17} />
          上一问
        </button>
        <button className="writing-next" onClick={hasNext ? next : onReturn}>
          {hasNext ? (remaining ? '下一问' : '下一题拓展') : '完成返回'}
          {hasNext && <ChevronRight size={17} />}
        </button>
      </footer>
    </div>
  );
}
