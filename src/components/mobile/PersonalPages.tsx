import { usePreferences, themeNames } from '../../preferences';
import React, { useState } from 'react';
import {
  SwatchBook,
  Search,
  BellOff,
  Pin,
  X,
  ChevronRight,
  Settings2,
  Check,
  Copy,
  PenLine,
  Megaphone,
  BookOpen,
  UsersRound,
  FolderOpen,
  NotepadText,
  ClipboardCheck,
  History,
  GraduationCap,
  ChartNoAxesCombined,
  ArrowUpRight,
} from 'lucide-react';
import { STANDARD_GENERAL_SERVICE_ENTRIES, type ServiceRoute } from './AfterBellSettingsViews';
import { STUDENT_ASSET_BASE } from '../student/StudentDuskAssets';
import { PhoneStatusBar } from '../shared/MobileLayout';
export type ChatPrefs = { pinned: boolean; muted: boolean };
type ThreadRow = {
  id: string;
  name: string;
  avatarSrc?: string;
  initialChar?: string;
  category: string;
  time: string;
  unread: boolean;
  preview: string;
  avatarKind: string;
};
function shortDate(t: string) {
  const day = t.match(/^(\d{4})-(\d{2})-(\d{2})(?: (\d\d:\d\d))?/);
  if (!day) return t;
  const now = new Date();
  const age =
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(+day[1], +day[2] - 1, +day[3])) /
    86400000;
  return age === 0 ? day[4] || '今天' : age === 1 ? '昨天' : +day[2] + '月' + +day[3] + '日';
}
export function Inbox({
  teacher,
  framed,
  visible,
  all,
  open,
  search,
  setSearch,
  searching,
  setSearching,
  filter,
  filterBy,
  create,
  prefs,
}: {
  teacher: boolean;
  framed: boolean;
  visible: ThreadRow[];
  all: ThreadRow[];
  open: (id: string) => void;
  search: string;
  setSearch: (txt: string) => void;
  searching: boolean;
  setSearching: (value: boolean) => void;
  filter: string;
  filterBy: (str: string) => void;
  create: () => void;
  prefs: Record<string, ChatPrefs>;
}) {
  const tabs = [
    ['all', '全部'],
    ['unread', '未读'],
    ...(teacher
      ? [
          ['student', '学生'],
          ['group', '班级群'],
          ['colleague', '同事'],
        ]
      : [
          ['direct', '私信'],
          ['group', '课程与小组'],
        ]),
  ];
  const { theme } = usePreferences();
  const grouped = theme === 'studio' && filter === 'all' && !searching;
  const priority = (row: ThreadRow) => (prefs[row.id]?.pinned ? 2 : grouped && row.unread ? 1 : 0);
  const rows = visible.slice().sort((a, b) => priority(b) - priority(a));
  const sections = ['最近联系', '未读消息', '置顶'];
  const unread = all.filter((c) => c.unread).length;
  return (
    <div className="sun-inbox">
      {framed && <PhoneStatusBar tone="dark" />}
      <div className="sun-inbox-top">
        <div className="sun-inbox-bar">
          <h1>消息</h1>
          <div aria-hidden className="letter-pet pose-mail" />
          <button
            aria-label={searching ? '关闭搜索' : '搜索会话'}
            onClick={() => {
              setSearching(!searching);
              if (searching) setSearch('');
            }}
          >
            {searching ? <X /> : <Search />}
          </button>
          <button
            className="inbox-create"
            aria-label={teacher ? '发布班级通知' : '发起提问或新消息'}
            onClick={create}
          >
            {teacher ? <Megaphone /> : <PenLine />}
            {teacher ? '发通知' : '提问'}
          </button>
        </div>
        {searching && (
          <label className="inbox-search">
            <Search size={18} />
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={teacher ? '搜索学生、班级或同事' : '搜索联系人或群消息'}
            />
            {search && (
              <button aria-label="清空搜索" onClick={() => setSearch('')}>
                <X size={17} />
              </button>
            )}
          </label>
        )}
        <nav aria-label="筛选消息">
          {tabs.map(([id, label]) => (
            <button key={id} aria-pressed={id === filter} onClick={() => filterBy(id)}>
              {label}
              {id === 'unread' && unread > 0 && <sup>{unread}</sup>}
            </button>
          ))}
        </nav>
      </div>
      <div className="sun-inbox-list" key={filter}>
        {!rows.length && (
          <div className="inbox-zero">
            <div className="letter-pet pose-mail" />
            <b>{search ? '没有匹配的会话' : filter === 'unread' ? '消息都读完了' : '暂无会话'}</b>
            <button
              onClick={() => {
                setSearch('');
                filterBy('all');
              }}
            >
              查看全部
            </button>
          </div>
        )}
        {rows.map((conv, index) => {
          const group = conv.category === 'group',
            pin = prefs[conv.id]?.pinned,
            muted = prefs[conv.id]?.muted;
          const tone =
            conv.avatarKind === 'group_peach' ||
            conv.avatarKind === 'group_amber' ||
            conv.category === 'colleague';
          const notice = /^【[^】]*(?:通知|提醒)】/;
          const marked = notice.test(conv.preview);
          const groupStart = grouped && (!index || priority(rows[index - 1]) !== priority(conv));
          return (
            <React.Fragment key={conv.id}>
              {groupStart && <h2 className="shore-inbox-label">{sections[priority(conv)]}</h2>}
              <button className={'sun-letter' + (pin ? ' is-pinned' : '')} onClick={() => open(conv.id)}>
                <span className={'sun-letter-pic' + (group ? ' is-group' : '') + (tone ? ' warm' : '')}>
                  {conv.avatarSrc ? (
                    <img src={conv.avatarSrc} alt="" />
                  ) : group ? (
                    tone ? (
                      <UsersRound />
                    ) : (
                      <BookOpen />
                    )
                  ) : (
                    conv.initialChar || conv.name.slice(-1)
                  )}
                </span>
                <span className="sun-letter-copy">
                  <span>
                    <strong>{conv.name}</strong>
                    {muted && <BellOff size={13} />}
                    {pin && <Pin size={13} />}
                    <time title={conv.time}>{shortDate(conv.time)}</time>
                  </span>
                  <span>
                    {marked && <em>公告</em>}
                    <span>{conv.preview.replace(notice, '') || '暂无消息'}</span>
                    {conv.unread && <i className={muted ? 'quiet' : ''} aria-label="未读" />}
                  </span>
                </span>
              </button>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
type SpaceItem = { key: string; label: string; onClick: () => void };
export function MySpace({
  teacher,
  framed,
  user,
  code,
  codeLabel,
  avatarSrc,
  description,
  counts,
  items,
  primary,
  viewAll,
  service,
}: {
  teacher: boolean;
  framed: boolean;
  user: string;
  code: string;
  codeLabel?: string;
  avatarSrc?: string;
  description: string;
  counts: Record<string, number>;
  items: SpaceItem[];
  primary: () => void;
  viewAll?: () => void;
  service: (v: ServiceRoute) => void;
}) {
  const { openTheme, theme } = usePreferences();
  const [copied, setCopied] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied('已复制');
    } catch {
      setCopied('长按选中');
    }
    setTimeout(() => setCopied(''), 1700);
  };
  const icons: Record<string, typeof BookOpen> = {
    courses: BookOpen,
    materials: FolderOpen,
    homework: ClipboardCheck,
    notes: History,
    mistakes: teacher ? UsersRound : NotepadText,
    report: ChartNoAxesCombined,
  };
  const identity = codeLabel || (teacher ? '工号' : '学号');
  const ordered = (teacher ? ['courses', 'materials', 'notes'] : ['courses', 'notes', 'homework'])
    .map((key) => items.find((i) => i.key === key))
    .filter((item): item is SpaceItem => Boolean(item));
  const remainder = items.filter((item) => !ordered.includes(item));
  const homework = items.find((item) => item.key === 'homework');
  const role = (
    <>
      <GraduationCap size={17} />
      {teacher ? '教师' : '学生'}
    </>
  );
  return (
    <div className="campus-page">
      {framed && <PhoneStatusBar tone="dark" />}
      <div className="campus-wrap">
        <div className="campus-top">
          <h1>我的</h1>
          <button aria-label="设置" onClick={() => service({ level: 'settings_hub' })}>
            <Settings2 size={22} />
          </button>
        </div>
        <div className={'campus-pass ' + (teacher ? 'warm' : '')}>
          <div className="campus-id">
            <img
              src={avatarSrc || STUDENT_ASSET_BASE + (teacher ? '/avatar-zhou.png' : '/avatar-lin.png')}
              alt=""
            />
            <div>
              <b>
                {user}
                {theme === 'studio' && <span className="campus-role">{role}</span>}
              </b>
              <span>{description}</span>
              {code && (
                <div>
                  <span>
                    {identity} {code}
                  </span>
                  <button onClick={copy} aria-label={'复制' + identity}>
                    {copied ? (
                      <>
                        {copied === '已复制' && <Check size={13} />}
                        {copied}
                      </>
                    ) : (
                      <Copy size={13} />
                    )}
                  </button>
                </div>
              )}
            </div>
            {theme !== 'studio' && <div className="campus-role">{role}</div>}
          </div>
          <div className="campus-stats">
            {ordered.map((i) => (
              <button key={i.key} onClick={i.key === 'homework' && viewAll ? viewAll : i.onClick}>
                <b>{counts[i.key]}</b>
                {i.label}
              </button>
            ))}
          </div>
        </div>
        <button className="campus-report" onClick={primary}>
          <div>
            <b>{teacher ? '平时分台账' : '我的学情档案'}</b>
            <span>{teacher ? counts.students + ' 名学生 · 成绩导出' : '平时分 · 知识掌握 · 课堂记录'}</span>
          </div>
          <div className="letter-pet pose-medal" />
          <i>
            <ArrowUpRight size={18} />
          </i>
        </button>
        <section className="campus-links">
          {remainder.map((i) => {
            const Icon = icons[i.key] || BookOpen;
            return (
              <button key={i.key} onClick={i.onClick}>
                <Icon />
                {i.label}
              </button>
            );
          })}
        </section>
        <section className="campus-services">
          {homework && (teacher ? counts.pending > 0 : viewAll) && (
            <button onClick={homework.onClick}>
              <ClipboardCheck size={19} />
              {teacher ? counts.pending + ' 份答卷待过目' : '待提交作业'}
              <ChevronRight size={16} />
            </button>
          )}
          <button onClick={openTheme}>
            <SwatchBook size={19} />
            个性化<small style={{ marginLeft: 'auto', color: 'var(--line-icon)' }}>{themeNames[theme]}</small>
            <ChevronRight style={{ marginLeft: 0 }} size={16} />
          </button>
          {STANDARD_GENERAL_SERVICE_ENTRIES.map(({ key, label, icon: Icon }) => (
            <button key={key} onClick={() => service({ level: key } as ServiceRoute)}>
              <Icon size={19} strokeWidth={1.75} />
              {label}
              <ChevronRight size={16} />
            </button>
          ))}
        </section>
      </div>
    </div>
  );
}
