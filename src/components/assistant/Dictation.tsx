import { useEffect, useRef, useState, type ReactNode } from 'react';

type Speech = {
  lang: string;
  start(): void;
  abort(): void;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: () => void;
  onend: () => void;
};
type SpeechWindow = Window & Partial<Record<'SpeechRecognition' | 'webkitSpeechRecognition', new () => Speech>>;

export function Dictation({ onText, onUnavailable, icon }: { onText: (text: string) => void; onUnavailable: () => void; icon?:ReactNode }) {
  const [listening, setListening] = useState(false);
  const current = useRef<Speech | null>(null);
  const latest = useRef(onText);
  latest.current = onText;
  useEffect(() => () => {
    const active = current.current;
    current.current = null;
    active?.abort();
  }, []);

  function toggle() {
    if (current.current) {
      const active = current.current;
      current.current = null;
      active.abort();
      setListening(false);
      return;
    }
    const api = window as SpeechWindow;
    const SpeechAPI = api.SpeechRecognition ?? api.webkitSpeechRecognition;
    if (!SpeechAPI) return onUnavailable();
    let recognizer: Speech;
    try { recognizer = new SpeechAPI(); } catch { return onUnavailable(); }
    current.current = recognizer;
    recognizer.lang = 'zh-CN';
    recognizer.onresult = event => {
      if (current.current === recognizer) latest.current(event.results[0][0].transcript);
    };
    recognizer.onend = () => {
      if (current.current === recognizer) {
        current.current = null;
        setListening(false);
      }
    };
    recognizer.onerror = () => {
      if (current.current === recognizer) onUnavailable();
      recognizer.onend();
    };
    try {
      setListening(true);
      recognizer.start();
    } catch { recognizer.onerror(); }
  }

  return <button type="button" aria-label={listening ? '停止听写' : icon ? '开始听写' : '语音输入'} aria-pressed={listening}
    className="bell-voice" onClick={toggle}>
    {icon ?? <svg width="26" height="26" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.7">
      {[5, 13, 20, 11, 5].map((length, index) =>
        <path key={index} d={`M${4+index*5} ${14-length/2}v${length}`} style={{ animationDelay: index * -0.16 + 's' }} />
      )}
    </svg>}
  </button>;
}
