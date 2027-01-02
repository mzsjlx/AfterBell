import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BookOpen, ChartNoAxesColumn, ChevronDown, ChevronLeft, ChevronsLeft, ChevronsRight,
  Compass, FolderClosed, GraduationCap, House, IdCard, LogOut, MessageCircle, MessagesSquare,
  MonitorPlay, Palette, Settings, Shield, SlidersHorizontal, SquarePen, UserRound, type LucideIcon,
} from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import { ThemeButton, type Appearance } from './Appearance';
import type { User } from './auth';
import bell from './bell.svg';
import './desktop-chrome.css';

// Account owns the authenticated destinations and guards for drafts and identity changes.
export type DesktopTarget =
  | 'home' | 'courses' | 'materials' | 'reviews' | 'papers' | 'history' | 'ledger'
  | 'research' | 'messages' | 'agent' | 'settings' | 'appearance'
  | 'profile' | 'spaces' | 'security' | 'preferences' | 'logout';
type Item = [DesktopTarget, string, LucideIcon | typeof BunnyIcon, number?];
const accountItems: Item[] = [
  ['profile', '个人中心', UserRound],
  ['spaces', '身份管理', IdCard],
  ['security', '登录安全', Shield],
  ['settings', '设置', Settings],
  ['appearance', '个性化', Palette],
  ['preferences', '通用设置', SlidersHorizontal],
  ['logout', '退出登录', LogOut],
];

// The appearance preview renders the same role-specific navigation without badges or actions.
export function desktopNavigation(teacher: boolean, pending?: number, unread?: number) {
  const courses: Item[] = teacher ? [
    ['materials', '我的资料', FolderClosed],
    ['reviews', '作业批阅', SquarePen, pending],
    ['history', '课堂复盘', MonitorPlay],
    ['ledger', '平时分台账', ChartNoAxesColumn],
  ] : [
    ['papers', '我的作业', SquarePen],
    ['history', '往期小结', BookOpen],
    ['ledger', '我的学情', ChartNoAxesColumn],
  ];
  const primary: Item[] = [
    ['home', '首页', House],
    ['courses', '我的课程', GraduationCap],
    ...courses,
  ];
  const secondary: Item[] = [
    teacher ? ['research', '同问答疑', MessagesSquare] : ['research', '研学实践', Compass],
    ['messages', '消息', MessageCircle, unread],
    ['agent', '小铃', BunnyIcon],
  ];
  return { primary, secondary };
}

export function DesktopSidebar({ user, current, navigate, unread, pending, busy, roomRail, compactDefault }: {
  compactDefault?: boolean; roomRail?: (node: HTMLDivElement|null) => void;
  user: User; current: string; navigate: (key: DesktopTarget) => void;
  unread: number; pending?: number; busy: boolean;
}) {
  const teacher = user.active?.role === 'teacher';
  const identity = [user.name, user.active?.workspaceName, teacher ? '教师' : '学生'].join(' · ');
  const [media] = useState(() => window.matchMedia('(max-width: 1399px)'));
  const [compact, setCompact] = useState(media.matches);
  const [manual, setManual] = useState<boolean>();
  const collapsed = manual ?? (compactDefault || compact);
  const toggleLabel = collapsed ? '展开导航' : '折叠导航';
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const update = () => setCompact(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [media]);
  useEffect(() => {
    if (open) popup.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [open]);

  const { primary, secondary } = desktopNavigation(teacher, pending, unread);
  function closeMenu() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  function item([target, label, Icon, badge]: Item) {
    const count = badge && badge > 0 ? badge : 0;
    return <button type="button" key={target} aria-label={label} disabled={busy}
      aria-current={current === target ? 'page' : undefined}
      title={count ? label + ' · ' + count : label}
      onClick={() => {
        if (open) closeMenu();
        navigate(target);
      }}>
      <Icon size={24} />
      <span>{label}</span>
      {count > 0 && <b className={target === 'messages' ? 'pc-dot' : 'pc-count'}>{count > 99 ? '99+' : count}</b>}
    </button>;
  }
  return <aside className="pc-sidebar" data-rail={collapsed ? 'small' : 'large'}>
    <div className="pc-brand">
      <img src={bell} className="pc-logo" alt="" />
      <strong>铃后</strong>
      <button type="button" aria-label={toggleLabel} title={toggleLabel} aria-expanded={!collapsed}
        onClick={() => setManual(!collapsed)}>
        {collapsed ? <ChevronsRight /> : <ChevronsLeft />}
      </button>
    </div>
    {roomRail ? <div className="pcr-slot" ref={roomRail}/> : <nav aria-label="主导航">
      {primary.map(item)}
      <hr />
      {secondary.map(item)}
    </nav>}
    <div className="pc-account">
      <hr />
      <div className="pc-identity"
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
        onKeyDown={event => {
          if (event.key === 'Escape' && open) {
            event.preventDefault();
            closeMenu();
          }
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          if (!open) return setOpen(true);
          const buttons = Array.from(popup.current?.querySelectorAll('button') ?? []);
          const index = buttons.findIndex(button => button === event.target);
          buttons[(index + buttons.length + (event.key === 'ArrowDown' ? 1 : -1)) % buttons.length]?.focus();
        }}>
        <button type="button" ref={trigger} aria-label="账户菜单" aria-expanded={open} title={identity}
          disabled={busy} onClick={() => setOpen(!open)}
          aria-current={accountItems.some(([key]) => key === current) ? 'page' : undefined}>
          <b aria-hidden="true">{Array.from(user.name.trim())[0] || '铃'}</b>
          <span>{user.name}</span><ChevronDown />
        </button>
        {open && <div className="pc-pop" ref={popup}>
          <small>{user.name} · {teacher?'教师':'学生'}<br/>{user.active?.workspaceName}</small>
          {accountItems.map(item)}
        </div>}
      </div>
    </div>
  </aside>;
}

export function DesktopHeader({ title, appearance, finder, back, busy, teacher }: {
  title: string; appearance: Appearance; finder?: ReactNode; back?: () => void; busy: boolean; teacher: boolean;
}) {
  return <header className="pc-head page-title">
    {back && <button type="button" aria-label="返回" onClick={back} disabled={busy}><ChevronLeft size={22} /></button>}
    <h1>{title}</h1>
    {!back && teacher && <time>{new Date().toLocaleDateString('zh-CN', {
      timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', weekday: 'short',
    })}</time>}
    {finder}
    <ThemeButton appearance={appearance} />
  </header>;
}
