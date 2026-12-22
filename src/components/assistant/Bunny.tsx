import { useLayoutEffect, useRef, useState } from 'react';
import './bunny.css';

export function BunnyIcon({ size = 26, strokeWidth = 2 }: { size?: number; strokeWidth?: number }) {
  return <svg className="bell-outline rabbit-mark" width={size} height={size} viewBox="0 0 28 28" fill="none" stroke="currentColor"
    strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7.3 11.1C4.8 6.8 5.5 2.5 8.1 2.5c2.6 0 4.1 3 4.5 6.5l2.4-.1C17 4.1 20.6 3 23.2 5.1c2.8 2.4 1.1 5.5-1.3 4.6l-1.6-.8-.6 1.9c3.9 1.6 5.8 4.4 5.4 8.1-.5 4.9-5.6 6.5-11.1 6.5s-10.5-1.6-11.1-6.3c-.5-3.7 1.3-6.4 4.4-8Z" />
    <path d="M9.9 17.1v.7m8.2-.7v.7" strokeWidth={strokeWidth + .7}/>
    <path d="M13 19.5q1 1.2 2 0" strokeWidth="1.5" />
  </svg>;
}

export function Bunny({ mood, compact }: {
  mood: 'idle' | 'listening' | 'thinking' | 'answering';
  compact: boolean;
}) {
  const [wave, setWave] = useState(false);
  const bunny = useRef<HTMLButtonElement>(null);
  const previous = useRef<DOMRect | null>(null);
  useLayoutEffect(() => {
    const el = bunny.current!;
    const rect = el.getBoundingClientRect();
    const before = previous.current;
    previous.current = rect;
    if (!before || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const y = before.top - rect.top + (before.height - rect.height) / 2;
    el.animate([
      { transform: 'translateY(' + y + 'px) scale(' + before.width / rect.width + ')' },
      { transform: 'translateY(-3px) scale(.98)', offset: .8 },
      { transform: 'none' },
    ], { duration: 550, easing: 'cubic-bezier(.26,.7,.25,1)' });
  }, [compact]);
  return <button ref={bunny} type="button" aria-label="和小铃打招呼" className="bell-bunny"
    data-state={wave ? 'wave' : mood} onClick={() => setWave(true)}
    onAnimationEnd={e => { if (e.animationName === 'bunny-greet') setWave(false); }}>
    <span className="bunny-pose" />
  </button>;
}
