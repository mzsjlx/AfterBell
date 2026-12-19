import { memo, useLayoutEffect, useMemo, useState } from 'react';

const segmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('zh', { granularity: 'grapheme' })
  : null;

function timeline(text: string) {
  const characters: string[] = [];
  const bold: boolean[] = [];
  text.split(/(\*\*[^\n]+?\*\*)/g).forEach((run, index) => {
    const strong = index % 2 === 1;
    const content = strong ? run.slice(2, -2) : run;
    const symbols = segmenter ? Array.from(segmenter.segment(content), part => part.segment) : Array.from(content);
    for (const char of symbols) {
      characters.push(char);
      bold.push(strong);
    }
  });
  let at = 0;
  const pace = Math.min(38, 7200 / characters.length);
  const schedule = characters.map(char => {
    const start = at;
    at += pace * (/[，、；]/.test(char) ? 1.8 : /[。！？\n]/.test(char) ? 2.8 : /[a-z\d ]/i.test(char) ? .55 : 1);
    return start;
  });
  return { characters, schedule, bold };
}

export const Reply = memo(function Reply({ text }: { text: string }) {
  return <>{text.split(/(\*\*[^\n]+?\*\*)/g).map((part, index) =>
    index % 2 ? <strong key={index}>{part.slice(2, -2)}</strong> : part
  )}</>;
});

export function SoftReply({ text, onComplete }: { text: string; onComplete: () => void }) {
  const { characters, schedule, bold } = useMemo(() => timeline(text), [text]);
  const [count, setCount] = useState(0);
  useLayoutEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !schedule.length) {
      onComplete();
      return;
    }
    const start = performance.now();
    let frame = 0;
    let shown = 0;
    const tick = (now: number) => {
      const elapsed = now - start;
      if (elapsed > schedule[schedule.length - 1] + 260) {
        onComplete();
        return;
      }
      const before = shown;
      while (shown < schedule.length && schedule[shown] <= elapsed) shown++;
      if (shown !== before) setCount(shown);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [schedule, onComplete]);

  // Animate just the tip of the text. Keep the rest in ordinary text nodes.
  const nodes = [];
  const stable = Math.max(0, count - 20);
  for (let i = 0; i < count;) {
    const start = i++;
    if (start >= stable) {
      nodes.push(<span key={start} className="bell-letter" style={bold[start] ? { fontWeight: 600 } : undefined}>{characters[start]}</span>);
    } else {
      while (i < stable && bold[i] === bold[start]) i++;
      const run = characters.slice(start, i).join('');
      nodes.push(bold[start] ? <strong key={'b'+start}>{run}</strong> : run);
    }
  }
  return <span aria-hidden="true">{nodes}</span>;
}
