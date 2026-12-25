import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ChevronLeft, ChevronRight, Maximize, Minimize, Monitor, MonitorPause } from 'lucide-react';
import { WindowPane } from './CourseUI';

// Keep this payload independent of the teacher session. Only these two screens
// may cross the window boundary, with no names, counts, answers or annotations.
export type Slide =
  | { course: string; kind: 'code'; group: string; code: string }
  | { course: string; kind: 'poll'; question: string; choices: string[] };
const prefix = 'afterbell.projection.v1';
const origin = window.location.origin;
export function ProjectionControls({ slide, identity }: { slide: Slide | null; identity: string }) {
  const popup = useRef<Window | null>(null);
  const [preview, show] = useState(false);
  const [sharing, setSharing] = useState('');
  const [blocked, warn] = useState(false);
  const [connected, connect] = useState(false);
  const key = slide ? identity + JSON.stringify(slide) : '';
  const live = !!key && sharing === key;
  const packet = JSON.stringify(live ? slide : null);
  useLayoutEffect(() => {
    if (!live) setSharing('');
    show(false);
    warn(false);
  }, [key]);
  useLayoutEffect(() => {
    const send = (data: string) => {
      if (popup.current && !popup.current.closed) popup.current.postMessage({ type: prefix, data }, origin);
    };
    const ready = (e: MessageEvent) => {
      if (e.origin !== origin || !popup.current || e.source !== popup.current) return;
      if (e.data === prefix + '.ready') {
        connect(true);
        send(packet);
      }
      if (e.data === prefix + '.bye') {
        setSharing('');
        connect(false);
      }
    };
    const pause = () => send('null');
    window.addEventListener('message', ready);
    window.addEventListener('pagehide', pause);
    send(packet);
    const timer = window.setInterval(() => {
      if (popup.current?.closed) {
        popup.current = null;
        setSharing('');
        connect(false);
      } else send(packet);
    }, 700);
    return () => {
      window.removeEventListener('message', ready);
      window.removeEventListener('pagehide', pause);
      clearInterval(timer);
      pause();
    };
  }, [packet]);
  function publish() {
    if (!key) return;
    if (!popup.current || popup.current.closed || !connected) {
      const url = new URL(location.href);
      url.hash = 'projection';
      popup.current = window.open(url, '_blank', 'popup,width=1200,height=760');
    }
    if (!popup.current) {
      warn(true);
      return;
    }
    setSharing(key);
    show(false);
    popup.current.focus();
  }
  return (
    <>
      {live ? (
        <button className="cu-btn lc-on" onClick={() => setSharing('')}>
          <MonitorPause />
          {connected ? '暂停投影' : '取消连接'}
        </button>
      ) : slide ? (
        <button className="cu-btn" onClick={() => show(true)}>
          <Monitor />
          {connected ? '继续投影' : '投影预览'}
        </button>
      ) : connected ? (
        <span className="lc-link">
          <Monitor />
          投影待机
        </span>
      ) : null}
      {preview && slide && (
        <WindowPane title="投影预览" close={() => show(false)}>
          <div className="lc-preview">
            <PublicSlide slide={slide} />
          </div>
          <small>请使用扩展屏或只共享投影窗口。切换课堂工具时自动暂停。</small>
          {blocked && <p role="alert">浏览器阻止了投影窗口。请允许本站打开弹窗后重试。</p>}
          <footer>
            <button className="cu-btn" onClick={() => show(false)}>
              取消
            </button>
            <button className="cu-btn main" onClick={publish}>
              <Monitor />
              开始投影
            </button>
          </footer>
        </WindowPane>
      )}
    </>
  );
}

function Question({ content }: { content: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pages, split] = useState([content]);
  // Keep the first visible character in view when a projector enters fullscreen.
  const [anchor, mark] = useState(0);
  let end = 0;
  const page = Math.max(
    0,
    pages.findIndex((part) => (end += part.length) > anchor)
  );
  useLayoutEffect(() => mark(0), [content]);
  useLayoutEffect(() => {
    const box = ref.current!;
    const frame = box.parentElement!;
    const layout = () => {
      if (!box.clientWidth || !box.clientHeight) return;
      // Chromium can resolve cqw one frame after the box resizes. Measure and
      // display with the same font size, even mid-transition to fullscreen.
      frame.style.setProperty('--pr-font', `${frame.getBoundingClientRect().width * 0.045}px`);
      const chars = Array.from(content);
      const list: string[] = [];
      // Measure the actual font, newlines and wrapping in the available area.
      for (let start = 0; start < chars.length;) {
        let lo = start + 1,
          hi = Math.min(chars.length, start + 1024);
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2);
          box.textContent = chars.slice(start, mid).join('');
          if (box.scrollHeight <= box.clientHeight + 1) lo = mid;
          else hi = mid - 1;
        }
        list.push(chars.slice(start, lo).join(''));
        start = lo;
      }
      box.textContent = '';
      split((prev) => (list.length === prev.length && list.every((s, i) => s === prev[i]) ? prev : list));
    };
    layout();
    const refresh = () => flushSync(layout);
    const observer = new ResizeObserver(refresh);
    observer.observe(box);
    document.fonts.addEventListener('loadingdone', refresh);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', refresh);
    };
  }, [content]);
  const step = (n: number) => {
    const next = Math.max(0, Math.min(pages.length - 1, page + n));
    mark(pages.slice(0, next).reduce((sum, p) => sum + p.length, 0));
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') step(-1);
      if (e.key === 'ArrowRight' || e.key === 'PageDown') step(1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [pages, page]);
  return (
    <>
      <div className="pr-text" ref={ref} aria-hidden="true" />
      <div className="pr-text">{pages[page]}</div>
      {pages.length > 1 && (
        <div className="pr-pages">
          <button aria-label="上一屏" disabled={!page} onClick={() => step(-1)}>
            <ChevronLeft />
          </button>
          {page + 1} / {pages.length}
          <button aria-label="下一屏" disabled={page + 1 === pages.length} onClick={() => step(1)}>
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  );
}
function PublicSlide({ slide }: { slide: Slide | null }) {
  return (
    <div className="pr-wrap">
      {!slide ? (
        <div className="pr-wait">
          <i />
          铃后
        </div>
      ) : slide.kind === 'code' ? (
        <div className="pr-code">
          <div>签到口令</div>
          <b>{slide.code}</b>
          <div>
            {slide.course}　·　{slide.group}
          </div>
        </div>
      ) : (
        <div className="pr-poll">
          <div>
            随堂快答　/　{slide.course}
            <span>● 收集中</span>
          </div>
          <Question content={[slide.question, ...slide.choices].join('\n')} />
        </div>
      )}
    </div>
  );
}

// This entry point does not mount App or read any school data from localStorage.
export function ProjectionDisplay() {
  const [slide, render] = useState<Slide | null>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    document.title = '铃后 · 课堂投影';
    const source = window.opener as Window | null;
    let last = 0,
      previous = '';
    function receive(e: MessageEvent) {
      if (
        !source ||
        e.source !== source ||
        e.origin !== origin ||
        e.data?.type !== prefix ||
        typeof e.data.data !== 'string'
      )
        return;
      last = Date.now();
      if (e.data.data !== previous) {
        previous = e.data.data;
        render(JSON.parse(previous));
      }
    }
    const clear = () => {
      previous = '';
      render(null);
    };
    const leave = () => {
      clear();
      source?.postMessage(prefix + '.bye', origin);
    };
    const fullscreen = () => setFull(!!document.fullscreenElement);
    window.addEventListener('message', receive);
    window.addEventListener('pagehide', leave);
    document.addEventListener('fullscreenchange', fullscreen);
    source?.postMessage(prefix + '.ready', origin);
    const timer = window.setInterval(() => {
      if (source?.closed || Date.now() - last > 5000) clear();
    }, 500);
    return () => {
      clearInterval(timer);
      window.removeEventListener('message', receive);
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('fullscreenchange', fullscreen);
    };
  }, []);
  return (
    <main className="pr-screen">
      <PublicSlide slide={slide} />
      {document.fullscreenEnabled && (
        <button
          className="pr-full"
          aria-label={full ? '退出全屏' : '全屏'}
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void document.documentElement.requestFullscreen().catch(() => {});
          }}
        >
          {full ? <Minimize /> : <Maximize />}
        </button>
      )}
    </main>
  );
}
