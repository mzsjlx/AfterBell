import { useEffect, useRef, useState } from 'react';
import { MonitorUp } from 'lucide-react';
import type { Lesson } from './lesson';
import './projection.css';

type Screen = {
  win: Window; text: HTMLElement; title: HTMLElement;
  mode: 'code' | 'quiz'; value: string; ready: Promise<boolean>;
};

// The separate document never mounts the app, receives the roster, or makes API requests.
// Its own watchdog blanks a stale presentation even when the source tab stops running.
function openScreen() {
  const win = window.open('about:blank', '_blank', 'popup,width=1080,height=720');
  if (!win) return;
  win.opener = null;
  const doc = win.document;
  doc.title = '铃后 · 课堂投影';
  doc.documentElement.lang = 'zh-CN';
  doc.body.style.cssText = 'background:#fbfaf8;color:#202124;margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;font-family:system-ui,sans-serif';
  const title = doc.createElement('div');
  title.style.cssText = 'font-size:clamp(16px,3vw,40px);color:#635e57;letter-spacing:.08em';
  const text = doc.createElement('div');
  doc.body.append(title,text);
  const script = doc.createElement('script');
  const ready = new Promise<boolean>(resolve => {
    script.onload = () => resolve(doc.body.dataset.watching === 'true');
    script.onerror = () => resolve(false);
  });
  const screen: Screen = { win, text, title, mode: 'quiz', value: '', ready };
  reset(screen);
  script.src = new URL('./projection-watch.js?no-inline', import.meta.url).href;
  doc.head.append(script);
  return screen;
}
function reset(screen: Screen) {
  if (screen.win.closed) return;
  screen.value = '';
  delete screen.text.dataset.quiz;
  screen.title.textContent = '铃后';
  screen.text.textContent = '等待投影';
  screen.text.style.cssText = 'font-size:6vw;margin-top:4vh;font-weight:600';
  screen.text.ownerDocument.body.dataset.until = '0';
}

export function Projection({ lesson, offline }: { lesson: Lesson; offline: boolean }) {
  const current = useRef<Screen | undefined>(undefined);
  const [error, setError] = useState('');
  const quiz = lesson.activity.rounds.find(r => r.kind === 'quiz' && !r.closedAt);
  const code = lesson.code;
  const received = useRef(Date.now());
  useEffect(() => { received.current = Date.now(); }, [lesson.serverTime]);
  function expiry() {
    const life = lesson.expiresAt ? Date.parse(lesson.expiresAt)-Date.parse(lesson.serverTime) : Infinity;
    return received.current + Math.min(7500, current.current?.mode === 'code' ? life : Infinity);
  }
  async function show(mode: Screen['mode']) {
    const value = mode === 'code' ? code : quiz?.prompt;
    if (!value || offline || lesson.endedAt) return;
    const existing = current.current;
    const screen = existing && !existing.win.closed ? existing : openScreen();
    setError(screen ? '' : '请允许此站点打开投影窗口');
    if (!screen) return;
    current.current = screen;
    screen.mode = mode;
    screen.value = value;
    const ready = await screen.ready;
    if (screen.win.closed || current.current !== screen || screen.value !== value || screen.mode !== mode) return;
    if (!ready) {
      reset(screen);
      current.current = undefined;
      setError('投影保护未就绪，请重试');
      return;
    }
    if (expiry() <= Date.now()) return reset(screen);
    screen.title.textContent = mode === 'code' ? '课堂签到' : '课堂快问';
    screen.text.toggleAttribute('data-quiz', mode === 'quiz');
    screen.text.style.cssText = 'margin:4vh auto 0;max-width:90vw;white-space:pre-wrap;overflow-wrap:anywhere;font-weight:650;' +
      (mode === 'code' ? 'font-size:24vw;letter-spacing:.08em;font-variant-numeric:tabular-nums' :
        'width:90vw;font-size:clamp(18px,8vw,114px);line-height:1.4');
    screen.text.textContent = value;
    screen.text.ownerDocument.body.dataset.until = String(expiry());
  }
  useEffect(() => {
    const blank = () => { if (current.current) reset(current.current); };
    window.addEventListener('offline',blank);
    window.addEventListener('pagehide',blank);
    // Changes of mode, code, question, lesson or connection must be presented afresh.
    return () => {
      blank();
      window.removeEventListener('offline',blank);
      window.removeEventListener('pagehide',blank);
    };
  }, [lesson.id, lesson.endedAt, offline, code, quiz?.id]);
  useEffect(() => {
    const screen = current.current;
    if (!screen || screen.win.closed || !screen.value) return;
    const doc = screen.text.ownerDocument;
    if (!Number(doc.body.dataset.until)) return;
    if (Number(doc.body.dataset.until) < Date.now()) reset(screen);
    else doc.body.dataset.until = String(expiry());
  }, [lesson.serverTime]);
  if (offline || lesson.endedAt || (!code && !quiz)) return null;
  return <div className="ls-projection">
    {code && <button type="button" onClick={() => show('code')}><MonitorUp size={16} />投影口令</button>}
    {quiz && <button type="button" onClick={() => show('quiz')}><MonitorUp size={16} />投影题面</button>}
    {error && <span role="alert">{error}</span>}
  </div>;
}
