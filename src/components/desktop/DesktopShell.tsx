import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  ChevronRight,
  House,
  Compass,
  MessagesSquare,
  MessageCircle,
  Palette,
  Rabbit,
  Search,
  Settings,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { usePreferences } from '../../preferences';
import { STUDENT_ASSET_BASE } from '../student/StudentDuskAssets';

export const ClassroomNav = createContext<HTMLElement | null>(null);

export interface ShellActions {
  tools?: { name: string; page: ReactNode; leave: () => void };
  workspace?: { section: string; pages: ReactNode; home: () => void };
  panel: boolean;
  unread: number;
  close: () => void;
  community: () => void;
  messages: () => void;
  assistant: () => void;
  askBell: (query: string) => void;
  settings: () => void;
  profile: () => void;
  switchRole?: () => void;
}

export type Entry = { label: string; action: () => void; kind?: string };
export type NavItem = Entry & { icon: LucideIcon; badge?: number };

export function BellMark() {
  return (
    <svg className="pc-logo" viewBox="0 0 48 50" aria-hidden="true">
      <defs>
        <linearGradient id="gold" x2="1" y2=".18">
          <stop stopColor="#9f4504" />
          <stop offset=".15" stopColor="#ff9909" />
          <stop offset=".45" stopColor="#fff4a1" />
          <stop offset=".72" stopColor="#ffab17" />
          <stop offset=".92" stopColor="#df7003" />
          <stop offset="1" stopColor="#ffcc49" />
        </linearGradient>
        <radialGradient id="shine" cx=".32" cy=".15" r=".83">
          <stop stopColor="#fff9d5" />
          <stop offset=".48" stopColor="#ffc547" />
          <stop offset=".8" stopColor="#ee8303" />
          <stop offset="1" stopColor="#bf5700" />
        </radialGradient>
      </defs>
      <circle cx="24" cy="8" r="5" stroke="url(#gold)" strokeWidth="3.6" fill="none" />
      <path d="M4 34Q5 10 24 9Q43 10 44 34Q28 28 4 34" fill="url(#shine)" />
      <ellipse cx="24" cy="35" rx="20" ry="6.2" fill="#793407" stroke="url(#gold)" strokeWidth="3.5" />
      <circle cx="24" cy="39" r="7" fill="url(#shine)" />
      <path d="M10 24Q12 17 18 15" stroke="#fff8d0" strokeWidth="2.7" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function Finder({ entries, askBell }: { entries: Entry[] } & Pick<ShellActions, 'askBell'>) {
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const query = value.trim().toLowerCase();
  const [limit, more] = useState(12);
  const hits =
    open && query ? entries.filter((e) => [e.kind, e.label].join(' ').toLowerCase().includes(query)) : [];
  function pick(match: Entry) {
    setOpen(false);
    setValue('');
    match.action();
  }
  return (
    <div
      className="pc-find"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <Search size={21} />
      <input
        type="search"
        aria-label="搜索课程、作业或资料"
        placeholder="搜索课程、作业或资料"
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          more(12);
          setValue(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && query && hits.length) pick(hits[0]);
        }}
      />
      {open && query && (
        <div className="pc-pop pc-results">
          {!hits.length && (
            <>
              <p>没有找到相关内容</p>
              <button onClick={() => pick({ label: '问小铃', action: () => askBell(value.trim()) })}>
                <Rabbit size={18} />
                <span>带到小铃提问</span>
                <ChevronRight size={16} />
              </button>
            </>
          )}
          {hits.slice(0, limit).map((e, i) => (
            <button key={i} title={e.label} onClick={() => pick(e)}>
              <small>{e.kind || '入口'}</small>
              <span>{e.label}</span>
              <ChevronRight size={16} />
            </button>
          ))}
          {hits.length > limit && (
            <button className="pc-more" onClick={() => more((n) => n + 24)}>
              查看更多　{limit} / {hits.length}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function DesktopShell({
  role,
  name,
  menu,
  entries,
  children,
  panel,
  workspace,
  tools,
  unread,
  close,
  community,
  messages,
  assistant,
  askBell,
  settings,
  profile,
  switchRole,
}: ShellActions & {
  role: 'student' | 'teacher';
  name: string;
  menu: NavItem[];
  entries: Entry[];
  children: ReactNode;
}) {
  const teacher = role === 'teacher';
  const { theme, openTheme } = usePreferences();
  const [rail, setRail] = useState<'auto' | 'small' | 'large'>('auto');
  const [account, setAccount] = useState(false);
  const [nav, setNav] = useState<HTMLElement | null>(null);
  const inClass = !tools && workspace?.section === '实时课堂';
  const main = useRef<HTMLElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const last = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (panel) {
      setAccount(false);
      if (document.activeElement instanceof HTMLElement && main.current?.contains(document.activeElement))
        last.current = document.activeElement;
      back.current?.focus({ preventScroll: true });
    } else {
      last.current?.focus({ preventScroll: true });
      last.current = null;
    }
  }, [panel]);
  const home = () => {
    workspace?.home();
    main.current?.scrollTo({ top: 0 });
  };
  const primary = [{ icon: House, label: '首页', action: home }, ...menu];
  const utilities: NavItem[] = [
    { icon: teacher ? MessagesSquare : Compass, label: teacher ? '同问答疑' : '研学实践', action: community },
    { icon: MessageCircle, label: '消息', action: messages, badge: unread },
    { icon: Rabbit, label: '小铃', action: assistant },
  ];
  function item({ label, action, icon: Icon, badge }: NavItem) {
    return (
      <button
        key={label}
        onClick={() => {
          setAccount(false);
          if (primary.some((i) => i.label === label)) tools?.leave();
          action();
        }}
        title={label}
        aria-label={label}
        aria-current={label === (tools?.name ?? workspace?.section ?? '首页') ? 'page' : undefined}
      >
        <Icon />
        <span>{label}</span>
        {!!badge && <b className={label === '消息' ? 'pc-dot' : 'pc-count'}>{badge > 99 ? '99+' : badge}</b>}
      </button>
    );
  }
  return (
    <>
      <div
        className={'pc-shell pc-' + role + ' pc-' + theme}
        data-rail={rail}
        data-lesson={inClass || undefined}
        inert={panel}
      >
        <aside className="pc-sidebar">
          <div className="pc-brand">
            <BellMark />
            <strong>铃后</strong>
            <button aria-label="折叠导航" title="折叠导航" onClick={() => setRail('small')}>
              <ChevronsLeft />
            </button>
            <button aria-label="展开导航" title="展开导航" onClick={() => setRail('large')}>
              <ChevronsRight />
            </button>
          </div>
          {inClass ? (
            <nav key="live" ref={setNav} aria-label="课堂导航" />
          ) : (
            <nav key="normal" aria-label="主导航">
              {primary.map(item)}
              <hr />
              {utilities.map(item)}
            </nav>
          )}
          <div
            className="pc-account"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setAccount(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setAccount(false);
            }}
          >
            <hr />
            <div>
              {item({ label: '设置', action: settings, icon: Settings })}
              <button onClick={openTheme} aria-label="个性化" title="个性化">
                <Palette />
              </button>
            </div>
            <button
              aria-label="账户菜单"
              aria-current={tools?.name === '个人中心' ? 'page' : undefined}
              aria-expanded={account}
              onClick={() => setAccount(!account)}
            >
              <img src={STUDENT_ASSET_BASE + (teacher ? '/avatar-zhou.png' : '/avatar-lin.png')} alt="" />
              <span>{name}</span>
              <ChevronDown size={17} />
            </button>
            {account && (
              <div className="pc-pop">
                <button
                  onClick={() => {
                    setAccount(false);
                    profile();
                  }}
                >
                  <UserRound />
                  个人中心
                </button>
                <button
                  onClick={() => {
                    setAccount(false);
                    openTheme();
                  }}
                >
                  <Palette />
                  个性化
                </button>
                {switchRole && (
                  <button onClick={switchRole}>
                    <ArrowLeftRight />
                    {teacher ? '切换至学生端' : '切换至教师端'}
                  </button>
                )}
              </div>
            )}
          </div>
        </aside>
        <main ref={main} className="pc-main">
          <div className="pc-page" hidden={!!workspace || !!tools}>
            <header className="pc-head">
              <h1>{teacher ? '教学工作台' : '学习首页'}</h1>
              {teacher && (
                <time>
                  {new Date().toLocaleDateString('zh-CN', {
                    month: 'long',
                    day: 'numeric',
                    weekday: 'short',
                  })}
                </time>
              )}
              <Finder askBell={askBell} entries={[...menu, ...utilities, ...entries]} />
            </header>
            {children}
          </div>
          <ClassroomNav.Provider value={nav}>{workspace?.pages}</ClassroomNav.Provider>
          {tools && <section className="cu-page de-page">{tools.page}</section>}
        </main>
      </div>
      {panel && (
        <div className="pc-veil">
          <button
            ref={back}
            onClick={close}
            title={workspace ? '关闭面板' : '返回首页'}
            aria-label={workspace ? '关闭面板' : '返回首页'}
          >
            <X size={23} />
          </button>
        </div>
      )}
    </>
  );
}

export function HeroArt() {
  const { theme } = usePreferences();
  if (theme === 'sunny') return null;
  return (
    <div className="pc-art" aria-hidden="true">
      <svg viewBox="0 0 900 125" preserveAspectRatio="none">
        <defs>
          <linearGradient id="pearl">
            <stop stopColor="white" stopOpacity="0" />
            <stop offset=".42" stopColor="#eef1fa" />
            <stop offset=".72" stopColor="#d6dded" />
            <stop offset=".88" stopColor="#fff6eb" />
            <stop offset=".93" stopColor="#e1e6f6" />
            <stop offset="1" stopColor="#ffefd9" />
          </linearGradient>
          <linearGradient id="rim">
            <stop stopColor="white" />
            <stop offset=".43" stopColor="#dee5f3" />
            <stop offset=".55" stopColor="#ffc97d" />
            <stop offset=".65" stopColor="white" />
            <stop offset=".86" stopColor="#b3c5de" />
            <stop offset="1" stopColor="#f7c184" />
          </linearGradient>
        </defs>
        <path
          d="M0 89 Q640 65 774 24 C871 -7 892 58 858 88 C882 34 770 75 637 76 L0 102Z"
          fill="url(#pearl)"
          stroke="#fff"
        />
        <path d="M0 102 Q570 85 771 62 Q917 42 833 107" stroke="url(#rim)" strokeWidth="2" fill="none" />
      </svg>
      <i />
    </div>
  );
}

export function ClassPicker({
  options,
  current,
  choose,
}: {
  options: { id: string; name: string }[];
  current: string;
  choose: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.id === current);
  const [query, search] = useState('');
  const matches = options.filter((o) => o.name.toLowerCase().includes(query.trim().toLowerCase()));
  useEffect(() => {
    if (!open) search('');
  }, [open]);
  return (
    <div
      className="pc-picker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <button aria-label="切换班级" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span title={selected?.name}>{selected?.name}</span>
        <ChevronDown />
      </button>
      {open && (
        <div className="pc-pop">
          {options.length > 8 && (
            <input
              aria-label="搜索班级"
              type="search"
              placeholder="搜索班级"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          )}
          {!matches.length && <p>未找到班级</p>}
          {matches.map((o) => (
            <button
              key={o.id}
              onClick={() => {
                choose(o.id);
                setOpen(false);
              }}
            >
              <span title={o.name}>{o.name}</span>
              {current === o.id && <Check size={18} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
