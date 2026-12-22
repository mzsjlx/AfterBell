import { useCallback, useState } from 'react';
import type { ChatPrefs } from './PersonalPages';

type Thread = { id: string; messages: { id: string; text: string }[]; preview: string };

// Keep these display choices local to the active account. Never remove messages from the source thread.
export function useConversationDisplay() {
  const [prefs, setPrefs] = useState<Record<string, ChatPrefs>>({});
  const [hidden, setHidden] = useState<Record<string, Set<string>>>({});
  const hideHistory = (row: Thread) => {
    setHidden((previous) => ({
      ...previous,
      [row.id]: new Set([...(previous[row.id] || []), ...row.messages.map((m) => m.id)]),
    }));
  };
  const localChat = useCallback(
    <T extends Thread>(row: T): T => {
      const excluded = hidden[row.id];
      if (!excluded) return row;
      const messages = row.messages.filter((m) => !excluded.has(m.id));
      return { ...row, messages, preview: messages.at(-1)?.text || '' };
    },
    [hidden]
  );
  return { prefs, setPrefs, hideHistory, localChat };
}
