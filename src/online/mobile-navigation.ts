import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import type { Route } from './study';
import type { MobileTab } from './MobileChrome';

const mobile = window.matchMedia('(max-width: 1023px)');
function subscribe(change: () => void) {
  mobile.addEventListener('change', change);
  return () => mobile.removeEventListener('change', change);
}
export function useMobileViewport() {
  return useSyncExternalStore(subscribe, () => mobile.matches);
}

// Route objects belong to one Account instance. Keep scroll state off requests and storage.
export function useViewPosition(enabled: boolean, dock: boolean, content: RefObject<HTMLDivElement | null>,
  tab: MobileTab, page: string, route?: Route) {
  const key = route ?? tab + '/' + page;
  const pages = useRef(new WeakMap<Route, number>());
  const roots = useRef(new Map<string, number>());
  const restore = useRef(false);
  // Dock tabs have their own scrollport. Detail pages keep document scrolling.
  const scroller = () => (dock && content.current?.parentElement) || document.scrollingElement!;
  function remember(returning: boolean, replacement?: Route) {
    if (!enabled) return;
    const y = scroller().scrollTop;
    if (typeof key === 'string') roots.current.set(key, y);
    else pages.current.set(key, y);
    if (replacement) pages.current.set(replacement,y);
    restore.current = returning;
  }
  useLayoutEffect(() => {
    if (!enabled) return;
    const saved = typeof key === 'string' ? roots.current.get(key) : pages.current.get(key);
    const position = restore.current ? saved || 0 : 0;
    restore.current = false;
    const viewport = scroller();
    viewport.scrollTop = position;
    if (!position || !content.current) return;
    // Lazy chunks and remote lists may not be tall enough on the first paint.
    const target = content.current;
    let frame = 0;
    const observer = new ResizeObserver(retry);
    function retry() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        viewport.scrollTop = position;
        if (Math.abs(viewport.scrollTop - position) < 1) stop();
      });
    }
    const events = ['pointerdown', 'wheel', 'touchstart', 'keydown'];
    function stop() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      for (const event of events) window.removeEventListener(event, stop);
    }
    observer.observe(target);
    for (const event of events) window.addEventListener(event, stop, { passive: true });
    const timer = window.setTimeout(stop, 6000);
    return () => { stop(); window.clearTimeout(timer); };
  }, [enabled, dock, key, content]);
  useEffect(() => {
    if (!enabled) window.scrollTo(0, 0);
  }, [enabled, page]);
  return remember;
}
