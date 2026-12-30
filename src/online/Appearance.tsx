import { useEffect, useState } from 'react';
import { Sun, SwatchBook } from 'lucide-react';
import bell from './bell.svg';

const themeKey = 'afterbell.mobile.appearance.v1';
type Theme = 'sunny' | 'studio';

export function useAppearance(publicSession?: string) {
  const [deviceTheme, setTheme] = useState<Theme>(() => {
    try { return localStorage.getItem(themeKey) === 'studio' ? 'studio' : 'sunny'; }
    catch { return 'sunny'; }
  });
  const [temporary, setTemporary] = useState<{ session:string; theme:Theme }>();
  const theme = publicSession && temporary?.session === publicSession ? temporary.theme : deviceTheme;
  useEffect(() => { setTemporary(undefined); }, [publicSession]);
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === themeKey || event.key === null) setTheme(event.newValue === 'studio' ? 'studio' : 'sunny');
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'studio' ? '#ffffff' : '#fcf9f6';
  }, [theme]);
  function choose(value: Theme) {
    if (publicSession) {
      setTemporary({session:publicSession,theme:value});
      return;
    }
    setTheme(value);
    try { localStorage.setItem(themeKey, value); }
    catch { /* Private windows can keep the selection in memory. */ }
  }
  return { theme, label: theme === 'sunny' ? '晴日' : '光序', choose };
}

export type Appearance = ReturnType<typeof useAppearance>;

export function ThemeButton({ appearance }: { appearance: Appearance }) {
  const sunny = appearance.theme === 'sunny';
  const Icon = sunny ? Sun : SwatchBook;
  return <button type="button" aria-label="切换外观" title={'切换至' + (sunny ? '光序' : '晴日')} className="theme-button"
    onClick={() => appearance.choose(sunny ? 'studio' : 'sunny')}>
    <Icon size={18} />{appearance.label}
  </button>;
}

export function Brand() {
  return <div className="brand"><img src={bell} alt="" />铃后 <span>AfterBell</span></div>;
}
