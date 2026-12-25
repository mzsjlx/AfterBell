import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BookOpen,
  BookOpenText,
  ChartNoAxesCombined,
  Check,
  ChevronRight,
  LibraryBig,
  SlidersHorizontal,
  SquarePen,
  X,
} from 'lucide-react';

export const themeNames = { sunny: '晴日', studio: '光序' } as const;
type Theme = keyof typeof themeNames;
type Sheet = 'subject' | 'theme' | null;
type Preferences = {
  desktop: boolean;
  theme: Theme;
  courseTitle: string;
  openTheme: () => void;
  openSubject: (onCourses?: () => void) => void;
};
const storageKey = 'afterbell.mobile.appearance.v1';
const Context = createContext<Preferences>({
  desktop: false,
  theme: 'sunny',
  courseTitle: '',
  openTheme: () => {},
  openSubject: () => {},
});
export const usePreferences = () => useContext(Context);

function readAppearance(): Theme {
  try {
    if (localStorage.getItem(storageKey) === 'studio') return 'studio';
  } catch {
    /* Private mode can disable local storage. */
  }
  return 'sunny';
}

// The same mobile tree stays mounted when the appearance changes, including editors and the live room.
export function MobileAppearance({
  teacher = false,
  children,
  desktop = false,
  framed,
  courseTitle,
}: {
  children: ReactNode;
  teacher?: boolean;
  desktop?: boolean;
  framed: boolean;
  courseTitle: string;
}) {
  const [theme, apply] = useState(readAppearance);
  const [sheet, show] = useState<Sheet>(null);
  const courses = useRef<(() => void) | undefined>(undefined);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const close = () => show(null);
  function open(next: Sheet) {
    if (!sheet && document.activeElement instanceof HTMLElement) opener.current = document.activeElement;
    show(next);
  }
  const setTheme = (value: Theme) => {
    apply(value);
    try {
      localStorage.setItem(storageKey, value);
    } catch {
      /* Keep this session's selection. */
    }
  };
  useEffect(() => {
    if (framed) return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    const initial = meta.content;
    meta.content = theme === 'studio' ? '#ffffff' : '#fffdf9';
    return () => {
      meta.content = initial;
    };
  }, [framed, theme]);
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === storageKey || e.key === null) apply(readAppearance());
    }
    window.addEventListener('storage', sync);
    window.addEventListener('hashchange', close);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('hashchange', close);
    };
  }, []);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!sheet) {
      if (el.open) el.close();
      opener.current?.focus({ preventScroll: true });
      opener.current = null;
      return;
    }
    // An editor opened with showModal() sits above ordinary dialogs and makes
    // them inert. Keep the framed mobile sheet local when no modal is active.
    if (!el.open) {
      if (document.querySelector('.mobile-content dialog[open]')) el.showModal();
      else el.show();
    }
    el.querySelector('button')?.focus({ preventScroll: true });
    function keydown(e: KeyboardEvent) {
      if (e.key === 'Escape') close();
      if (e.key !== 'Tab') return;
      const buttons = dialog.current?.querySelectorAll('button');
      if (!buttons?.length) return;
      const first = buttons[0],
        last = buttons[buttons.length - 1];
      if (document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [sheet]);

  return (
    <Context.Provider
      value={{
        desktop,
        courseTitle,
        theme,
        openSubject: (onCourses) => {
          courses.current = onCourses;
          open('subject');
        },
        openTheme: () => open('theme'),
      }}
    >
      <div
        className={'mobile-appearance' + (desktop ? ' is-desktop' : framed ? ' is-framed' : '')}
        data-theme={theme}
      >
        <div className="mobile-viewport">
          <div className="mobile-content" inert={!!sheet}>
            {children}
          </div>
          <dialog
            ref={dialog}
            aria-modal="true"
            aria-labelledby="appearance-title"
            className={'pref-modal ' + (sheet || '')}
            onCancel={(event) => {
              event.preventDefault();
              close();
            }}
            onClick={(event) => {
              if (event.target === dialog.current) close();
            }}
          >
            <div className="pref-paper">
              <header>
                <h1 id="appearance-title">{sheet === 'theme' ? '个性化' : '我的课程'}</h1>
                <button aria-label="关闭" onClick={close}>
                  <X size={21} />
                </button>
              </header>
              {desktop && sheet === 'theme' ? (
                <section className="de-appearance">
                  <div className="de-preview" data-view={theme} aria-hidden="true">
                    <aside>
                      <b>铃后</b>
                      {[
                        '首页',
                        '我的课程',
                        teacher ? '我的资料' : '我的作业',
                        teacher ? '课堂复盘' : '往期小结',
                        '消息',
                        '小铃',
                        '个人中心',
                      ].map((t) => (
                        <span key={t}>{t}</span>
                      ))}
                    </aside>
                    <article>
                      <strong>个人中心</strong>
                      <div>
                        <b>{teacher ? '教学空间' : '学习空间'}</b>
                        {courseTitle}
                      </div>
                      <section>
                        {[
                          teacher ? '平时分台账' : '我的学情档案',
                          '我的课程',
                          teacher ? '作业批阅' : '我的作业',
                          '个性化',
                          '消息通知',
                          '通用设置',
                        ].map((t) => (
                          <span key={t}>
                            {t}
                            <ChevronRight size={13} />
                          </span>
                        ))}
                      </section>
                    </article>
                  </div>
                  <div>
                    <h2>选择外观</h2>
                    {(['sunny', 'studio'] as const).map((t) => (
                      <button
                        type="button"
                        key={t}
                        className={'view-' + t}
                        aria-pressed={theme === t}
                        onClick={() => setTheme(t)}
                      >
                        <i />
                        <b>{themeNames[t]}</b>
                        {theme === t && <Check size={19} />}
                      </button>
                    ))}
                    <p>此设备上的师生端共用</p>
                    <button className="pref-done" onClick={close}>
                      完成
                    </button>
                  </div>
                </section>
              ) : sheet === 'theme' ? (
                <>
                  <h2>外观</h2>
                  <div className="pref-themes">
                    {(['sunny', 'studio'] as const).map((t) => (
                      <button
                        key={t}
                        className={'view-' + t}
                        aria-pressed={theme === t}
                        onClick={() => setTheme(t)}
                      >
                        <div className="mini-scene" aria-hidden="true">
                          <div>
                            <b>铃后</b>
                            <strong>{courseTitle}</strong>
                            <em />
                          </div>
                          <i />
                          <footer>
                            {t === 'sunny' ? (
                              <>
                                <span />
                                <span />
                                <span />
                                <span />
                              </>
                            ) : (
                              <>
                                <LibraryBig size={13} />
                                <SquarePen size={13} />
                                <BookOpenText size={13} />
                                <ChartNoAxesCombined size={13} />
                              </>
                            )}
                          </footer>
                        </div>
                        <div className="mini-label">
                          {themeNames[t]}
                          {theme === t && <Check size={17} />}
                        </div>
                      </button>
                    ))}
                  </div>
                  <button className="pref-done" onClick={close}>
                    完成
                  </button>
                </>
              ) : (
                <>
                  <div className="pref-subject">
                    <button
                      onClick={() => {
                        close();
                        courses.current?.();
                      }}
                    >
                      <BookOpen size={23} />
                      <span>
                        {courseTitle}
                        <small>查看全部课程</small>
                      </span>
                      <ChevronRight size={17} />
                    </button>
                  </div>
                  <button className="open-pref" onClick={() => open('theme')}>
                    <SlidersHorizontal size={19} />
                    个性化<span>{themeNames[theme]}</span>
                    <ChevronRight size={15} />
                  </button>
                </>
              )}
            </div>
          </dialog>
        </div>
      </div>
    </Context.Provider>
  );
}
