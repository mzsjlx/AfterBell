import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MonitorUp, Pause } from 'lucide-react';
import type { Lesson } from './lesson';
import type { Appearance } from './Appearance';
import displayStyles from './projection-display.css?inline';
import './projection.css';

type Mode = 'code' | 'quiz';
type Theme = Appearance['theme'];
type Screen = {
  win: Window; doc: Document; title: HTMLElement; text: HTMLElement; caption: HTMLElement;
  ready: Promise<boolean>; turn: number;
};

// Never mount the app, attach its session or copy a lesson into the public window.
// The child has its own clock. Only static artwork, a theme and the approved text go in.
function openScreen(theme: Theme) {
  const win = window.open('about:blank', '_blank', 'popup,width=1080,height=720');
  if (!win) return;
  win.opener = null;
  const doc = win.document;
  doc.title = '铃后 · 课堂投影';
  doc.documentElement.lang = 'zh-CN';
  doc.body.dataset.theme = theme;
  const style = doc.createElement('style');
  style.textContent = displayStyles;
  doc.head.append(style);
  const title = doc.createElement('header');
  const text = doc.createElement('main');
  const caption = doc.createElement('footer');
  title.dataset.projectionTitle = '';
  text.dataset.projectionValue = '';
  text.setAttribute('aria-live','polite');
  const scene = doc.createElement('aside');
  scene.setAttribute('aria-hidden','true');
  // Original 3-02 artwork and two overlapping, text-free regions from 3-07.
  for (const src of [
    new URL('../../public/student-assets/desktop/sun-class.webp',import.meta.url).href,
    new URL('../../public/student-assets/desktop/projection-bunny.png',import.meta.url).href,
    new URL('../../public/student-assets/desktop/projection-cloud.png',import.meta.url).href,
  ]) {
    const art = doc.createElement('img');
    art.alt = '';
    art.src = src;
    scene.append(art);
  }
  doc.body.append(scene,title,text,caption);
  const script = doc.createElement('script');
  const ready = new Promise<boolean>(resolve => {
    script.onload = () => resolve(doc.body.dataset.watching === 'true');
    script.onerror = () => resolve(false);
    win.setTimeout(() => resolve(false), 5000);
  });
  const screen: Screen = { win, doc, title, text, caption, ready, turn: 0 };
  reset(screen);
  script.src = new URL('./projection-watch.js?no-inline', import.meta.url).href;
  doc.head.append(script);
  return screen;
}

function attached(s: Screen) {
  try { return !s.win.closed && s.win.document === s.doc; }
  catch { return false; } // The window may have navigated away.
}

function reset(s: Screen) {
  s.turn++;
  if (!attached(s)) return;
  s.doc.body.dataset.until = '0';
  s.doc.body.dataset.mode = 'idle';
  delete s.text.dataset.quiz;
  s.title.textContent = '铃后';
  s.text.textContent = '等待投影';
  s.caption.textContent = '';
}

function CheckQuestion({prompt, theme, cancel, confirm}: {
  prompt:string; theme:Theme; cancel:()=>void; confirm:()=>void;
}) {
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return createPortal(<dialog ref={ref} data-theme={theme} className="projection-check"
    aria-labelledby="projection-check-title" onCancel={cancel}>
    <h2 id="projection-check-title">核对投影题面</h2>
    <p tabIndex={0}>{prompt}</p>
    <small>全班都能看到这段文字，请检查姓名、学号等个人信息。</small>
    <footer>
      <button type="button" onClick={cancel}>取消</button>
      <button type="button" onClick={confirm}>确认投影</button>
    </footer>
  </dialog>,document.body);
}

export function Projection({ lesson, offline }: { lesson: Lesson; offline: boolean }) {
  return useProjection(lesson, offline).controls;
}

export function useProjection(lesson: Lesson, offline: boolean, theme:Theme='sunny', hasPause=false) {
  const [projecting, setProjecting] = useState<Mode>();
  const [review, setReview] = useState(false);
  const [error, setError] = useState('');
  const current = useRef<Screen | undefined>(undefined);
  const quiz = lesson.activity.rounds.find(r => r.kind === 'quiz' && !r.closedAt);
  const code = lesson.code;
  const received = useRef(Date.now());
  const expiry = (mode: Mode) => {
    const life = mode==='code' && lesson.expiresAt ? Date.parse(lesson.expiresAt)-Date.parse(lesson.serverTime) : Infinity;
    return received.current + Math.min(7500,life);
  };

  function pause() {
    if (current.current) reset(current.current);
    setProjecting(undefined);
    setReview(false);
  }
  async function present(mode: Mode) {
    setReview(false);
    const value = mode === 'code' ? code : quiz?.prompt;
    if (!value || offline || lesson.endedAt) return;
    const existing = current.current;
    const screen = existing && attached(existing) ? existing : openScreen(theme);
    setError(screen ? '' : '请允许此站点打开投影窗口');
    if (!screen) return;
    current.current = screen;
    reset(screen);
    setProjecting(undefined);
    screen.win.focus();
    const turn = screen.turn;
    const ready = await screen.ready;
    if (current.current!==screen || screen.turn!==turn || !attached(screen)) return;
    if (!ready) {
      current.current = undefined;
      setError('投影保护未就绪，请重试');
      return;
    }
    const until = expiry(mode);
    if (!(until > Date.now())) {
      setError('课堂信息已过期，请更新后重试');
      return;
    }
    screen.title.textContent = mode==='code' ? '签到口令' : '随堂快答';
    screen.text.toggleAttribute('data-quiz',mode==='quiz');
    screen.text.textContent = value;
    screen.caption.textContent = mode==='code' ? '打开课堂　·　输入口令' : '收集中';
    screen.doc.body.dataset.until = String(until);
    screen.doc.body.dataset.mode = mode;
    setProjecting(mode);
  }
  function show(mode:Mode) {
    if (mode==='quiz') setReview(true);
    else void present(mode);
  }

  useLayoutEffect(()=>{
    if (current.current && attached(current.current)) current.current.doc.body.dataset.theme = theme;
  },[theme]);
  useLayoutEffect(()=>{
    setError('');
    window.addEventListener('offline',pause);
    window.addEventListener('pagehide',pause);
    // Also invalidates an in-flight script load or a pending question confirmation.
    return ()=>{
      pause();
      window.removeEventListener('offline',pause);
      window.removeEventListener('pagehide',pause);
    };
  },[lesson.id,lesson.endedAt,offline,code,quiz?.id,quiz?.prompt]);
  useLayoutEffect(()=>{
    received.current = Date.now();
    const screen = current.current;
    if (!screen || !attached(screen)) return;
    const {dataset} = screen.doc.body;
    const mode = dataset.mode;
    if (mode!=='code' && mode!=='quiz') return;
    const until = expiry(mode);
    // Never resurrect a stale slide when polling catches up.
    if (!(Math.min(Number(dataset.until),until)>Date.now())) pause();
    else dataset.until=String(until);
  },[lesson.serverTime]);
  useEffect(()=>{
    if (!projecting) return;
    const timer = window.setInterval(()=>{
      const s=current.current;
      if (!s || !attached(s)) setProjecting(undefined);
      else if (!(Number(s.doc.body.dataset.until)>Date.now())) {
        if (s.doc.body.dataset.mode!=='idle') reset(s);
        setProjecting(undefined);
      }
    },350);
    return ()=>window.clearInterval(timer);
  },[projecting]);

  const controls = offline || lesson.endedAt || (!code && !quiz) ? null : <div className="ls-projection">
    {code && <button type="button" aria-pressed={projecting==='code'} onClick={()=>show('code')}><MonitorUp size={16}/>投影口令</button>}
    {quiz && <button type="button" aria-pressed={projecting==='quiz'} onClick={()=>show('quiz')}><MonitorUp size={16}/>投影题面</button>}
    {projecting && !hasPause && <button type="button" onClick={pause}><Pause size={16}/>暂停投影</button>}
    {error && <span role="alert">{error}</span>}
    {review && quiz?.prompt && <CheckQuestion theme={theme} prompt={quiz.prompt}
      cancel={()=>setReview(false)} confirm={()=>void present('quiz')}/>}
  </div>;
  return { controls, show, projecting, pause };
}
