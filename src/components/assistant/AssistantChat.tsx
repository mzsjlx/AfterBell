import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUp, Calculator, Workflow, AudioWaveform, Plus, Mic, ArrowUpRight, BookOpen, ListRestart, PencilLine, ClipboardList, Presentation, ChartNoAxesColumn, Copy, Check } from 'lucide-react';
import { softPress } from '../shared/SoftPress';
import { Bunny } from './Bunny';
import { Reply, SoftReply } from './SoftReply';
import { Dictation } from './Dictation';

interface AssistantChatProps {
  audience: 'student' | 'teacher';
  greeting?: string;
  subtitle?: string;
  prompts: string[];
  messages: { id: string; role: 'user' | 'assistant'; content: string; action?: ReactNode }[];
  busy: boolean;
  draft: string;
  onDraft: (text: string) => void;
  onSend: (text: string) => void;
  live?: {
    notice?: ReactNode;
    context?: ReactNode;
    cancel: () => void;
    blocked: boolean;
    limit: number;
  };
}

export function AssistantChat({ audience, greeting, subtitle='', prompts, messages, busy, draft, onDraft, onSend, live }: AssistantChatProps) {
  const [showPrompts, setShowPrompts] = useState(false);
  const [voiceError, setVoiceError] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const last = messages.at(-1);
  const started = Boolean(last);
  // A restored conversation is already complete. Only newly arrived answers play.
  const [finished, setFinished] = useState(last?.id);
  const revealing = last?.role === 'assistant' && last.id !== finished;
  const finish = useCallback(() => setFinished(last?.id), [last?.id]);
  const mood = busy ? 'thinking' : draft.trim() ? 'listening' : revealing ? 'answering' : 'idle';
  const submit = (text: string) => {
    if (!text.trim() || busy || live?.blocked) return;
    setShowPrompts(false);
    onSend(text.trim());
  };
  useEffect(() => {
    if (!voiceError) return;
    const timeout = window.setTimeout(() => setVoiceError(false), 3200);
    return () => clearTimeout(timeout);
  }, [voiceError]);
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }, [draft]);
  useLayoutEffect(() => {
    const el = log.current;
    if (!el || !thread.current) return;
    // A new question resumes following. Respect scrolling while waiting for its answer.
    if (last?.role === 'user') follow.current = true;
    if (follow.current) el.scrollTop = el.scrollHeight;
    let frame = 0;
    const glide = () => {
      const delta = el.scrollHeight - el.clientHeight - el.scrollTop;
      if (!follow.current || delta < 1) { frame = 0; return; }
      el.scrollTop += Math.max(1, delta * .23);
      frame = requestAnimationFrame(glide);
    };
    const observer = new ResizeObserver(() => {
      if (!frame && follow.current) frame = requestAnimationFrame(glide);
    });
    observer.observe(el);
    observer.observe(thread.current);
    let previous = el.scrollTop;
    const track = () => {
      if (el.scrollTop < previous - 1) follow.current = false;
      if (el.scrollHeight - el.clientHeight - el.scrollTop < 12) follow.current = true;
      previous = el.scrollTop;
    };
    el.addEventListener('scroll', track);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', track);
    };
  }, [last?.id, last?.role]);

  const [copied, setCopied] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  useEffect(() => {
    if (!copied && !copyFailed) return;
    const timeout = setTimeout(() => { setCopied(null); setCopyFailed(false); }, 2200);
    return () => clearTimeout(timeout);
  }, [copied, copyFailed]);
  const copyAnswer = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content.replace(/\*\*/g, ''));
      setCopied(id);
    } catch { setCopyFailed(true); }
  };
  const icons = audience === 'teacher'
    ? [ClipboardList,ChartNoAxesColumn,Presentation]
    : prompts.some(text => /电[压阻流容感路源]|等效|谐振|换路|相量/.test(text))
      ? [Calculator, Workflow, AudioWaveform]
      : [BookOpen, ListRestart, PencilLine];
  const choices = (
    <div className="bell-choices">
      {live?.context}
      {prompts.map((p,i) => {
        const Icon = icons[i%icons.length];
        return <button key={p} type="button" onClick={() => submit(p)} disabled={busy || live?.blocked}>
          {!live && <span><Icon size={20} strokeWidth={1.75}/></span>}{p}{!live && <ArrowUpRight size={16}/>}
        </button>;
      })}
    </div>
  );
  return (
    <section className={live ? 'bell-chat bell-live-chat' : 'bell-chat bell-mobile'} aria-label="小铃对话" data-started={started} data-audience={audience}
      onClickCapture={event => {
        const btn = (event.target as Element).closest('button');
        if (btn && !btn.classList.contains('bell-bunny')) softPress(btn, btn.closest('.bell-choices') ? .4 : 1);
      }}>
      <div className="bell-intro">
        {!live && !started && <svg className="listen-flight" viewBox="0 0 390 225" fill="none" aria-hidden="true">
          <path d="M-16 153C23 186 105 141 64 119C26 98 39 193 116 155C199 108 244 172 290 139Q320 118 323 85" stroke="white" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 7"/>
          <g transform="translate(302,50) rotate(-16)">
            <path d="M0 10L39 2L22 27L15 18Z" fill="#fff"/>
            <path d="M15 18L39 2L19 20L15 27Z" fill="#93bddc"/>
            <path d="M15 27L19 20L22 27Z" fill="#fff1bd"/>
          </g>
          <circle cx="75" cy="75" r="4" fill="#fff"/><circle cx="321" cy="167" r="3" fill="#fff"/>
        </svg>}
        <Bunny mood={mood} compact={started} />
        {live ? <strong>小铃</strong> : started
          ? <strong>{busy ? '思考中' : '小铃'}</strong>
          : <>
              <h2>{greeting}</h2>
              <p>{audience === 'teacher' && subtitle.includes('，') ?
                <>{subtitle.slice(0,subtitle.indexOf('，'))}<br/>{subtitle.slice(subtitle.indexOf('，')+1)}</> :
                audience === 'student' && subtitle.includes('《') ?
                <>{subtitle.slice(0, subtitle.indexOf('《'))}<span className="shore-course-subtitle">{subtitle.slice(subtitle.indexOf('《'))}</span></> :
                subtitle}</p>
            </>}
      </div>
      {started && <div className="bell-log" ref={log}>
        <div ref={thread} className="bell-thread" role="log" aria-label="消息记录">
          {messages.map(m => {
            const active = revealing && m.id === last.id;
            return (
              <article key={m.id} className={'bell-message bell-' + m.role}>
                {m.role === 'user' ? m.content : active
                  ? <SoftReply text={m.content} onComplete={finish} />
                  : <Reply text={m.content} />}
                {!active && m.action}
                {!active && m.role === 'assistant' && <button type="button" className="listen-copy" aria-label="复制回答"
                  onClick={() => copyAnswer(m.id, m.content)}>
                  {copied === m.id ? <><Check size={15}/>已复制</> : <><Copy size={14}/>复制</>}
                </button>}
              </article>
            );
          })}
          {busy && <div className="bell-pending" role="status" aria-label="正在思考"><i/><i/><i/></div>}
        </div>
      </div>}
      <div className="bell-compose">
        {copyFailed && <div className="bell-note" role="status">请长按回答，选择文字后复制。</div>}
        {voiceError && <div className="bell-note" role="status">语音暂不可用，请检查麦克风权限或用键盘输入。</div>}
        {((!live && !started) || showPrompts) && choices}
        {live?.notice}
        <div className="bell-field">
          {(live || started) && <button type="button" className="bell-plus" aria-label="常用提问" aria-expanded={showPrompts}
            onClick={() => setShowPrompts(open => !open)}><Plus size={25} /></button>}
          <textarea ref={input} rows={1} maxLength={live?.limit} readOnly={live && busy} value={draft}
            onChange={e => onDraft(e.target.value)}
            aria-label="给小铃发消息" placeholder={live ? '消息' : audience === 'teacher' ? '和小铃聊聊教学…' : '给小铃发消息…'}
            onFocus={live ? () => setShowPrompts(false) : undefined}
            enterKeyHint="send"
            onKeyDown={e => {
              if (e.key === 'Escape') setShowPrompts(false);
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                e.preventDefault();
                submit(draft);
              }
            }}
          />
          {live && busy
            ? <button type="button" className="bell-send" aria-label="取消生成" onClick={live.cancel}><span className="bell-finish" /></button>
            : draft.trim()
            ? <button type="button" className="bell-send" aria-label="发送" disabled={busy || live?.blocked}
                onClick={() => submit(draft)}><ArrowUp size={22} strokeWidth={2.6}/></button>
            : revealing
              ? <button type="button" className="bell-send" aria-label="立即显示完整回复" title="立即显示完整回复"
                  onClick={finish}><span className="bell-finish" /></button>
              : <Dictation icon={live ? <Mic size={23}/> : undefined}
                  onText={live ? text=>onDraft(text.slice(0,live.limit)) : onDraft} onUnavailable={() => setVoiceError(true)} />}
        </div>
      </div>
    </section>
  );
}
