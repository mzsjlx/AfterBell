import { useState } from 'react';

// The same tab can switch between narrow and desktop layouts while typing.
// Drafts are local to this tab and never become a poll response before submission.
export function lessonField<T>(key: string, initial: T): T {
  try {
    const stored = sessionStorage.getItem('afterbell.lesson.' + key);
    return stored === null ? initial : JSON.parse(stored);
  } catch {
    return initial;
  }
}
export function useLessonField<T>(key: string, initial: T) {
  const [entry, set] = useState(() => ({ key, value: lessonField(key, initial) }));
  if (entry.key !== key) set({ key, value: lessonField(key, initial) });
  const update = (value: T) => {
    set({ key, value });
    try {
      sessionStorage.setItem('afterbell.lesson.' + key, JSON.stringify(value));
    } catch {
      /* keep editing in memory */
    }
  };
  return [entry.key === key ? entry.value : initial, update] as const;
}
