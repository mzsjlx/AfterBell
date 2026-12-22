import { useLayoutEffect, useRef, type RefObject } from 'react';
import { usePreferences } from './preferences';

/** Animate the existing view only. Keep the user's editor, navigation history and scroll node mounted. */
export function usePageMotion(phone: RefObject<HTMLElement | null>, view: string, depth: number) {
  const { theme } = usePreferences();
  const previous = useRef({ view, depth });
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = { view, depth };
    const host = phone.current;
    if (
      !host ||
      from.view === view ||
      theme !== 'studio' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const layer = Array.from(
      host.querySelectorAll<HTMLElement>(
        '.sun-home,.muse-subpage,.acc-page,.sun-inbox,.bell-chat.bell-mobile,.acc-shell,.campus-page'
      )
    ).find((node) => node.getClientRects().length);
    if (!layer || !layer.animate) return;
    const dx = depth > from.depth ? 20 : depth < from.depth ? -12 : 0;
    const motion = layer.animate(
      [
        { translate: dx + 'px ' + (dx ? 0 : 5) + 'px', opacity: 0.54 },
        { translate: '0px 0px', opacity: 1 },
      ],
      { duration: dx ? 245 : 190, easing: 'cubic-bezier(.2,.72,.22,1)' }
    );
    return () => motion.cancel();
  }, [phone, view, depth, theme]);
}
