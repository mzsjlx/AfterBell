import { useEffect, useState, type ReactNode } from 'react';
import { Bell, CalendarDays, ChevronDown, Search, SwatchBook } from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import { SoftBackIcon } from '../components/mobile/MuseIcons';
import { trialVersion } from './AndroidTrial';
import './mobile-chrome.css';

interface HomeBarProps {
  title: string;
  course: string;
  name: string;
  teacher: boolean;
  unread: number;
  disabled?: boolean;
  onAppearance: () => void;
  onCourses: () => void;
  onSearch: () => void;
  onSchedule: () => void;
  onAlerts: () => void;
  onProfile: () => void;
}

function MailDot({ count }: { count: number }) {
  return count > 0 ? <b className="mail-alert" aria-hidden="true">{count > 99 ? '99+' : count}</b> : null;
}

// UserDto has no photo field. Never put a sample student's portrait on an account.
export function MobileHomeBar({
  title, course, name, teacher, unread, disabled,
  onAppearance, onCourses, onSearch, onSchedule, onAlerts, onProfile,
}: HomeBarProps) {
  return <header className="fusion-homebar" data-teacher={teacher}>
    <h1>{title}</h1>
    <button type="button" className="fusion-wordmark" aria-label="切换外观" title="切换外观"
      disabled={disabled} onClick={onAppearance}>
      <i aria-hidden="true" />铃后
    </button>
    <button type="button" className="fusion-course" aria-label="切换课程" aria-haspopup="dialog"
      title={course} disabled={disabled} onClick={onCourses}>
      <span>{course || '选课'}</span><ChevronDown size={15} />
    </button>
    <button type="button" aria-label="搜索" onClick={onSearch} disabled={disabled}><Search size={20} /></button>
    <button type="button" aria-label="查看课表" onClick={onSchedule} disabled={disabled}><CalendarDays size={20} /></button>
    <button type="button" aria-label="消息中心" onClick={onAlerts} disabled={disabled}
      aria-description={unread ? unread + ' 条未读' : undefined}>
      <Bell size={20} /><MailDot count={unread} />
    </button>
    <button type="button" aria-label="个人资料" title={name} onClick={onProfile} disabled={disabled}>
      <span className="fusion-avatar">{Array.from(name.trim())[0] || (teacher ? '师' : '学')}</span>
    </button>
  </header>;
}

interface PageBarProps {
  title: string;
  heading?: string;
  subtitle?: string;
  onBack?: () => void;
  hiddenBack?: boolean;
  onAppearance?: () => void;
  actions?: ReactNode;
  disabled?: boolean;
}

export function MobilePageBar({ title, heading, subtitle, onBack, hiddenBack, onAppearance, actions, disabled }: PageBarProps) {
  return <header className="fusion-pagebar" data-root={!onBack || hiddenBack}>
    {onBack && <button type="button" hidden={hiddenBack} aria-label="返回" disabled={disabled}
      data-trial-back={trialVersion && 'page'} onClick={onBack}>
      <SoftBackIcon size={24} />
    </button>}
    <h1 aria-label={heading ? title : undefined}>{heading || title}{subtitle && <small>{subtitle}</small>}</h1>
    <div>{actions}{onAppearance && <button type="button" aria-label="切换外观" title="切换外观"
      onClick={onAppearance} disabled={disabled}><SwatchBook size={21} /></button>}</div>
  </header>;
}

// The original MobileDock paths without its demo routing or animation runtime.
const tabs = [
  ['home', '首页'],
  ['messages', '消息'],
  ['assistant', '小铃'],
  ['profile', '我的'],
] as const;
export type MobileTab = typeof tabs[number][0];

const outlines = {
  home: <path d="M3.7 13c0-2 .7-3.4 2.2-4.6l4.9-3.7a5.2 5.2 0 0 1 6.4 0l4.9 3.7c1.5 1.2 2.2 2.6 2.2 4.6v6.2c0 3.4-1.8 5.3-5.3 5.3h-1.1c-.7 0-1.1-.5-1.1-1.2v-3a2.8 2.8 0 0 0-5.6 0v3c0 .7-.4 1.2-1.1 1.2H9c-3.5 0-5.3-1.9-5.3-5.3Z" />,
  messages: <>
    <path d="M14 3.9c6.8 0 11.2 3.8 11.2 9.6 0 6.1-5.3 10.1-12.4 9.5-2.5-.2-4.4 1.5-7.6 1.4-1.1 0-1.4-.8-.9-1.6 1.2-2 .7-2.8-.2-4.3a9.7 9.7 0 0 1-1.3-5C2.8 7.7 7.2 3.9 14 3.9Z" />
    <path d="M9.7 13.4h.02M14 13.4h.02m4.28 0h.02" strokeWidth="2.65" />
  </>,
  profile: <>
    <circle cx="14" cy="8.4" r="5" />
    <path d="M4.8 21.7c.3-3.3 4-5.3 9.2-5.3s8.9 2 9.2 5.3c.2 2.1-1.3 2.9-3.9 2.9H8.7c-2.6 0-4.1-.8-3.9-2.9Z" />
  </>,
};

// WebView adjustResize changes the layout viewport. Other mobile browsers
// shrink only the visual viewport. Avoid hiding navigation on pinch zoom.
function useKeyboard() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    let height = window.innerHeight;
    let width = window.innerWidth;
    const update = () => {
      if (viewport && viewport.scale !== 1) return;
      const editing = document.activeElement?.matches('textarea, input, [contenteditable="true"]');
      if (width !== window.innerWidth || !editing) {
        width = window.innerWidth;
        height = window.innerHeight;
      }
      const available = viewport?.height ?? window.innerHeight;
      setVisible(!!editing && Math.max(height, window.innerHeight) - available > 100);
    };
    window.addEventListener('resize', update);
    viewport?.addEventListener('resize', update);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);
    return () => {
      window.removeEventListener('resize', update);
      viewport?.removeEventListener('resize', update);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
    };
  }, []);
  return visible;
}

interface TabBarProps {
  active: MobileTab;
  onSelect: (tab: MobileTab) => void;
  unread: number;
  disabled?: boolean;
}

export function MobileTabBar({ active, onSelect, unread, disabled }: TabBarProps) {
  const editing = useKeyboard();
  const index = tabs.findIndex(([key]) => key === active);
  return <div className="fusion-dock-wrap" hidden={editing}>
    <div className="fusion-dock-rail">
      <nav className="fusion-dock" aria-label="底部导航">
        <i aria-hidden="true" style={{ transform: 'translateX(' + index * 100 + '%)' }} />
        {tabs.map(([key, label]) => {
          const badge = key === 'messages' && active !== key ? unread : 0;
          return <button key={key} type="button" aria-label={label} disabled={disabled}
            data-trial-back={trialVersion && key==='home' && active==='messages' ? 'page' : undefined}
            aria-description={badge ? badge + ' 条未读' : undefined}
            aria-current={key === active ? 'page' : undefined} onClick={() => onSelect(key)}>
            <span>
              {key === 'assistant' ? <BunnyIcon size={24} /> :
                <svg width="24" height="24" viewBox="0 0 28 28" aria-hidden="true"
                  fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                  {outlines[key]}
                </svg>}
              <MailDot count={badge} />
            </span>
            {label}
          </button>;
        })}
      </nav>
    </div>
  </div>;
}
