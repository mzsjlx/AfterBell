import { useLayoutEffect, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronRight,
  ContactRound,
  Expand,
  FileText,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  PenLine,
  Pin,
  PlusCircle,
  Search,
  Send,
  Trash2,
  UsersRound,
  VolumeX,
  X,
} from 'lucide-react';
import type { AppState, StudentProfile, PeerMessage, QuestionCategory } from '../../types';
import { type MailDispatch, roomFeed, roomKey } from '../../services/mailbox';
import { STUDENT_ASSET_BASE } from '../student/StudentDuskAssets';
import { type ChatPrefs } from '../mobile/PersonalPages';
import {
  STUDENT_TOOLS,
  TEACHER_TOOLS,
  STUDENT_QUICK_REPLIES,
  TEACHER_QUICK_REPLIES,
  parseGroupPeerSender,
  parseRichNotice,
  highlight,
} from '../mobile/AfterBellChatView';
import { Find, Empty, Trail, WindowPane, matches, usePager } from './CourseUI';
import { Select, Tabs } from './ProgressUI';
import { Return } from './DesktopTools';

type Row = {
  id: string;
  name: string;
  roleLabel: string;
  category: 'direct' | 'student' | 'group' | 'colleague';
  avatarSrc?: string;
  preview: string;
  time: string;
  unread: boolean;
  messages: PeerMessage[];
  linkedFriendId?: string;
  linkedThreadId?: string;
  studentId?: string;
  classId?: string;
};
export type Post = {
  title: string;
  content: string;
  kpId: string;
  isAnonymous: boolean;
  questionType: QuestionCategory;
};
type Props = {
  state: AppState;
  student?: StudentProfile;
  rows: Row[];
  dispatch: MailDispatch;
  back: () => void;
  prefs: Record<string, ChatPrefs>;
  setPrefs: Dispatch<SetStateAction<Record<string, ChatPrefs>>>;
  hideHistory: (row: Row) => void;
  notice: (id: string) => void;
  ask?: (p: Post) => boolean;
};
export function mailRows(s: AppState, base: Row[], student?: StudentProfile): Row[] {
  const rows = base.slice();
  if (student) {
    const cls = s.classes.find((c) => c.id === student.classId);
    if (cls)
      rows.splice(1, 0, {
        id: roomKey(cls.id),
        name: cls.name + ' · 课程群',
        category: 'group',
        time: '',
        preview: '暂无消息',
        roleLabel: s.opsConfig.courseTitle + ' · 班级群',
        messages: [],
        unread: false,
      });
    for (const f of s.friends) {
      const i = rows.findIndex(
        (c) =>
          c.linkedFriendId === f.id ||
          c.id ===
            (
              { 'fr-teacher': 'conv-zhou', 'fr-shen': 'conv-shen', 'fr-xu': 'conv-xu' } as Record<
                string,
                string
              >
            )[f.id]
      );
      const seed = rows[i],
        newest = f.messages.at(-1);
      // Some older mobile threads have additional, local-only messages.
      const messages =
        seed?.linkedFriendId === f.id
          ? f.messages
          : [
              ...(seed?.messages || []),
              ...f.messages.filter((m) => !seed?.messages.some((o) => o.id === m.id)),
            ];
      const row: Row = {
        ...seed,
        id: seed?.id || 'friend-' + f.id,
        linkedFriendId: f.id,
        name: f.name,
        category: 'direct',
        roleLabel: seed?.roleLabel || f.subtitle,
        unread: f.unread > 0,
        preview: newest?.text || seed?.preview || '开始对话',
        time: newest?.time || seed?.time || '',
        messages,
      };
      if (i === -1) rows.push(row);
      else rows[i] = row;
    }
  }
  return rows.map((r) => {
    if (r.category !== 'group') {
      const thread = s.teacherInbox.find((t) => t.id === r.linkedThreadId);
      return thread ? { ...r, studentId: thread.studentId, unread: thread.unread > 0 } : r;
    }
    const cls = s.classes.find((c) => roomKey(c.id) === r.id);
    const feed = roomFeed(s, r.id, !student),
      last = feed.messages.at(-1);
    const messages = [...r.messages, ...feed.messages];
    return {
      ...r,
      classId: cls?.id,
      roleLabel: cls
        ? s.opsConfig.courseTitle + ' · ' + s.students.filter((x) => x.classId === cls.id).length + ' 人'
        : r.roleLabel,
      messages,
      preview: last?.text || r.preview,
      time: last?.time || r.time,
      unread: last ? feed.unread : r.unread && !s.lastSeen?.[s.currentStudentId + ':' + r.id],
    };
  });
}
type Panel = 'info' | 'members' | 'notices' | 'search' | 'contacts' | 'requests' | 'system' | 'person';
type Modal = 'clear' | 'tools' | 'compose' | 'preview';
const photo = (name: string) =>
  (({ 林清晏: 'lin', 周明远: 'zhou', 沈知行: 'shen', 许嘉宁: 'xu' }) as Record<string, string>)[name];
function Face({ name, src, group }: { name: string; src?: string; group?: boolean }) {
  const avatar = photo(name);
  const file = src || (avatar ? `${STUDENT_ASSET_BASE}/avatar-${avatar}.png` : '');
  return group ? (
    <span className="im-group" />
  ) : file ? (
    <img className="im-face" src={file} alt="" />
  ) : (
    <span className="im-letter">{name.slice(-2)}</span>
  );
}
const labels = {
  info: '聊天详情',
  members: '群成员',
  notices: '通知与分享',
  search: '查找聊天记录',
  contacts: '通讯录',
  requests: '好友申请',
  system: '系统通知',
  person: '联系人资料',
};
const describe = (m: PeerMessage, group: boolean) =>
  parseGroupPeerSender(m.text, group && m.sender === 'peer');
function rich(text: string) {
  return (
    parseRichNotice(text) ||
    (/通知|课件|分享|已更新|巩固题/.test(text) ? { tag: '课程动态', body: text } : null)
  );
}
export function useDeskDrafts(
  state: AppState,
  student: StudentProfile | undefined,
  status: (text: string) => void
) {
  const account = student?.id || 'teacher';
  const saveKey =
    'afterbell.desk.drafts.' +
    JSON.stringify([account, state.opsConfig.courseTitle, state.opsConfig.inviteCode]);
  const [drafts, edit] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(saveKey) || '{}') || {};
    } catch {
      return {};
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(saveKey, JSON.stringify(drafts));
    } catch {
      status('草稿仅保留在当前页面');
    }
  }, [drafts, saveKey, status]);

  const save = (v: string, id: string) => edit((old) => ({ ...old, [id]: v }));
  return { drafts, save };
}
export function DesktopInbox({
  state,
  student,
  rows,
  back,
  prefs,
  setPrefs,
  hideHistory,
  notice,
  dispatch,
  ask,
}: Props) {
  const teacher = !student;
  const [saved, status] = useState(''),
    [filter, choose] = useState(0),
    [query, search] = useState(''),
    [panel, detail] = useState<Panel>(),
    [modal, show] = useState<Modal>(),
    [person, see] = useState<Row>(),
    [at, focus] = useState('');
  const { drafts, save } = useDeskDrafts(state, student, status);
  const [selected, open] = useState<Row | undefined>(
    () =>
      rows.find((c) => prefs[c.id]?.pinned) || rows.find((c) => teacher && c.category === 'group') || rows[0]
  );
  const current =
    rows.find(
      (r) => r.id === selected?.id || (!!selected?.studentId && r.studentId === selected.studentId)
    ) || selected;
  const log = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null);
  const key = current?.id || '',
    last = current?.messages.at(-1),
    draft = drafts[current?.studentId ? 'to-' + current.studentId : key] || '',
    group = current?.category === 'group';
  const pref = prefs[key] || { pinned: false, muted: false };
  const [audience, pick] = useState(state.classes[0]?.id || '');
  const [full, expand] = useState(false);
  const filters = teacher ? ['全部', '未读', '学生', '班级群', '同事'] : ['全部', '未读', '私信', '群聊'];
  const list = rows
    .filter(
      (c) =>
        matches(query, c.name, c.roleLabel, c.preview) &&
        (!filter ||
          (filter === 1
            ? c.unread
            : c.category ===
              (teacher ? ['', '', 'student', 'group', 'colleague'] : ['', '', 'direct', 'group'])[filter]))
    )
    .sort((a, b) => Number(!!prefs[b.id]?.pinned) - Number(!!prefs[a.id]?.pinned));
  const contacts = teacher
    ? state.students
        .map(
          (s): Row =>
            rows.find((r) => r.studentId === s.id) || {
              id: 'contact-' + s.id,
              studentId: s.id,
              category: 'student',
              name: s.name,
              roleLabel: s.major,
              time: '',
              messages: [],
              preview: '',
              unread: false,
            }
        )
        .concat(rows.filter((r) => r.category === 'colleague'))
    : rows.filter((r) => r.category === 'direct');
  const requests = state.friendRequests.filter((r) => r.status === 'pending');
  const members: Row[] = current?.classId
    ? state.students
        .filter((s) => s.classId === current.classId)
        .map((s) => {
          const chat = contacts.find((c) =>
            teacher
              ? c.studentId === s.id
              : c.name === s.name &&
                c.linkedFriendId &&
                s.id !== student?.id &&
                state.students.filter((m) => m.name === s.name).length === 1
          );
          return (
            chat || {
              id: 'member-' + s.id,
              name: s.name,
              studentId: s.id,
              category: 'student',
              roleLabel: s.major,
              time: '',
              preview: '',
              messages: [],
              unread: false,
            }
          );
        })
    : contacts.filter((c) =>
        current?.id === 'conv-course-group'
          ? ['conv-shen', 'conv-xu', 'conv-zhou'].includes(c.id)
          : ['conv-shen', 'conv-xu'].includes(c.id)
      );
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => status(''), 3000);
    return () => clearTimeout(timer);
  }, [saved]);
  useEffect(() => {
    if (!current?.unread) return;
    dispatch({
      kind: 'read',
      channel: group ? 'room' : teacher ? 'teacher' : 'friend',
      id: current.linkedThreadId || current.linkedFriendId || key,
      last: last?.id,
    });
  }, [key, last?.id, current?.unread]);
  // Keep only one window in the DOM. History search always covers the complete conversation.
  const [anchor, jump] = useState<string>();
  const messages = current?.messages || [];
  const windowSize = 80;
  const lastStart = Math.max(0, messages.length - windowSize);
  const target = anchor ? messages.findIndex((m) => m.id === anchor) : -1;
  const start = target === -1 ? lastStart : Math.min(target, lastStart);
  const end = start + windowSize;
  const showingLatest = end >= messages.length;
  const move = (offset: number) => {
    focus('');
    jump(offset >= lastStart ? undefined : messages[Math.max(0, offset)]?.id);
  };
  useLayoutEffect(() => {
    const el = log.current;
    if (!el) return;
    const selected = el.querySelector<HTMLElement>('article[data-focus=true]');
    if (selected) selected.scrollIntoView({ block: 'center' });
    else el.scrollTop = showingLatest ? el.scrollHeight : 0;
  }, [key, at, anchor, showingLatest, showingLatest ? last?.id : undefined, modal]);
  const write = (v: string, id = current?.studentId ? 'to-' + current.studentId : key) => save(v, id);
  function change(c: Row) {
    open(c);
    jump(undefined);
    focus('');
    detail(undefined);
    expand(false);
  }
  function locate(id: string) {
    const index = messages.findIndex((m) => m.id === id);
    if (index === -1) return;
    jump(messages[Math.max(0, Math.min(lastStart, index - windowSize / 2))]?.id);
    focus(id);
    if (at === id)
      log.current?.querySelector('article[data-focus=true]')?.scrollIntoView({ block: 'center' });
  }
  function send() {
    if (!current || !draft.trim()) return;
    const text = draft.trim();
    const ok = group
      ? dispatch({ kind: 'room', id: key, text })
      : current.linkedFriendId
        ? dispatch({ kind: 'student', id: current.linkedFriendId, text })
        : current.linkedThreadId
          ? dispatch({ kind: 'reply', id: current.linkedThreadId, text })
          : !!current.studentId && dispatch({ kind: 'teacher', ids: [current.studentId], text });
    if (ok) {
      write('');
      jump(undefined);
      focus('');
      expand(false);
      input.current?.focus();
    } else status('发送失败，草稿已保留');
  }
  function toggle(k: keyof ChatPrefs) {
    setPrefs((old) => ({ ...old, [key]: { ...pref, [k]: !pref[k] } }));
  }
  const broadcast = drafts['notice-' + audience] || '';
  const text = (s: string) => {
    write(draft + (draft ? '\n' : '') + s);
    show(undefined);
    requestAnimationFrame(() => input.current?.focus());
  };
  const myName = student?.name || state.opsConfig.teacherName;
  const sender = (m: PeerMessage) =>
    m.sender === 'me' ? myName : describe(m, group).senderName || current!.name;
  const cls = state.classes.find((c) => c.id === audience);
  const count = state.students.filter((s) => s.classId === audience).length;
  return (
    <>
      {saved && (
        <div role="status" className="cu-toast">
          {saved}
        </div>
      )}
      {modal === 'compose' || modal === 'preview' ? (
        <Compose
          {...{ state, student, ask, full, expand, audience, pick, count }}
          close={() => {
            show(undefined);
            expand(false);
          }}
          drafts={drafts}
          write={write}
          done={() => {
            show(undefined);
            expand(false);
            status('已发布到同问广场');
          }}
          preview={() => show('preview')}
        />
      ) : (
        <div className={'im-layout' + (panel ? ' details' : '')}>
          {!panel && (
            <aside className="im-list pg-column">
              <header>
                <Return back={back} />
                <h1>消息</h1>
                <button
                  className="cu-btn main"
                  onClick={() => {
                    pick(current?.classId || audience);
                    expand(false);
                    show('compose');
                  }}
                >
                  <PenLine />
                  {teacher ? '发通知' : '提问'}
                </button>
              </header>
              <div className="im-search">
                <Find label="搜索消息或联系人" value={query} change={search} />
                <button
                  className="cu-icon"
                  title="通讯录"
                  aria-label="通讯录"
                  onClick={() => detail('contacts')}
                >
                  <ContactRound />
                  {!teacher && !!requests.length && <i />}
                </button>
                <button
                  className="cu-icon"
                  aria-label="系统通知"
                  title="系统通知"
                  onClick={() => detail('system')}
                >
                  <Bell />
                  {state.systemNotices.some((n) => n.unread) && <i />}
                </button>
              </div>
              <Tabs labels={filters} choose={choose} tab={filter} />
              <div className="pg-scroll">
                {list.map((c) => (
                  <button
                    key={c.id}
                    className="im-contact"
                    aria-pressed={c.id === key}
                    onClick={() => change(c)}
                  >
                    <Face name={c.name} group={c.category === 'group'} src={c.avatarSrc} />
                    <span>
                      <b>{c.name}</b>
                      <small>{c.preview || '暂无消息'}</small>
                    </span>
                    <span>
                      <small>{c.time.length === 10 ? c.time.slice(5) : c.time.slice(-5)}</small>
                      {c.unread ? (
                        <i />
                      ) : prefs[c.id]?.pinned ? (
                        <Pin />
                      ) : prefs[c.id]?.muted ? (
                        <VolumeX />
                      ) : null}
                    </span>
                  </button>
                ))}
                {!list.length && (
                  <Empty
                    text={query ? '没找到相关会话' : '暂无相关会话'}
                    reset={() => {
                      search('');
                      choose(0);
                    }}
                  />
                )}
              </div>
            </aside>
          )}
          {current ? (
            <section className="im-thread pg-column">
              <header>
                <div>
                  <h3>{current.name}</h3>
                  <small>{current.roleLabel}</small>
                </div>
                <button className="cu-icon" aria-label="查找聊天记录" onClick={() => detail('search')}>
                  <Search />
                </button>
                <button
                  className="cu-icon"
                  aria-label="聊天详情"
                  onClick={() => detail(panel === 'info' ? undefined : 'info')}
                >
                  <MoreHorizontal />
                </button>
              </header>
              <div className="pg-scroll im-log" ref={log} key={key} role="log">
                {start > 0 && (
                  <button className="im-jump" onClick={() => move(start - windowSize)}>
                    查看更早消息
                  </button>
                )}
                {messages.slice(start, end).map((m) => {
                  const mine = m.sender === 'me',
                    name = sender(m),
                    body = describe(m, group).content,
                    n = parseRichNotice(body);
                  return (
                    <article
                      key={m.id}
                      data-message={m.id}
                      data-focus={at === m.id}
                      className={mine ? 'mine' : ''}
                    >
                      <Face name={name} src={!mine && !group ? current.avatarSrc : undefined} />
                      <div>
                        <small>
                          {!mine && group ? name + '　' : ''}
                          {m.time}
                        </small>
                        <p>
                          {n ? (
                            <>
                              <b>
                                <FileText />
                                {n.tag}
                              </b>
                              {n.body}
                            </>
                          ) : (
                            body
                          )}
                        </p>
                      </div>
                    </article>
                  );
                })}
                {!current.messages.length && <Empty text="暂无聊天记录" />}
              </div>
              {!showingLatest && (
                <div className="im-tail">
                  <button className="im-jump" onClick={() => move(end)}>
                    查看较新消息
                  </button>
                  <button className="im-jump" onClick={() => move(lastStart)}>
                    回到最新消息
                  </button>
                </div>
              )}
              <div className={'im-editor' + (full ? ' full' : '')}>
                <div>
                  <button onClick={() => show('tools')}>
                    <PlusCircle />
                    快捷回复与工具
                  </button>
                  <button aria-label={full ? '收起输入框' : '展开输入框'} onClick={() => expand(!full)}>
                    {full ? <Minimize2 /> : <Maximize2 />}
                  </button>
                </div>
                <textarea
                  ref={input}
                  aria-label="消息正文"
                  value={draft}
                  onChange={(e) => write(e.target.value)}
                  placeholder="发一条消息…"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                      e.preventDefault();
                      send();
                    }
                  }}
                />
                <div>
                  <small>Shift + Enter 换行</small>
                  <button className="cu-btn main" disabled={!draft.trim()} onClick={send}>
                    发送 <ArrowRight />
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <Empty text="暂无会话" />
          )}
          {panel && (
            <aside className="im-info pg-column">
              <header>
                {!['info', 'contacts', 'system'].includes(panel) && (
                  <button
                    className="cu-icon"
                    aria-label="返回详情"
                    onClick={() => detail(panel === 'requests' || panel === 'person' ? 'contacts' : 'info')}
                  >
                    <ArrowLeft />
                  </button>
                )}
                <h3>{panel === 'info' && group ? '群聊详情' : labels[panel]}</h3>
                <button className="cu-icon" aria-label="关闭详情" onClick={() => detail(undefined)}>
                  <X />
                </button>
              </header>
              {panel === 'info' && current && (
                <div className="pg-scroll">
                  <div className="im-id">
                    <Face name={current.name} src={current.avatarSrc} group={group} />
                    <div>
                      <h3>{current.name}</h3>
                      <small>{current.roleLabel}</small>
                    </div>
                  </div>
                  {group && (
                    <button className="de-line" onClick={() => detail('members')}>
                      <UsersRound />
                      群成员<small>{current?.classId ? members.length + ' 人' : '已知联系人'}</small>
                      <ChevronRight />
                    </button>
                  )}
                  <button className="de-line" onClick={() => detail('search')}>
                    <Search />
                    查找聊天记录
                    <ChevronRight />
                  </button>
                  <button className="de-line" onClick={() => detail('notices')}>
                    <Bell />
                    通知与分享
                    <ChevronRight />
                  </button>
                  <button
                    className="de-line"
                    role="switch"
                    aria-checked={pref.pinned}
                    onClick={() => toggle('pinned')}
                  >
                    <Pin />
                    置顶聊天
                    <i />
                  </button>
                  <button
                    className="de-line"
                    role="switch"
                    aria-checked={pref.muted}
                    onClick={() => toggle('muted')}
                  >
                    <VolumeX />
                    消息免打扰
                    <i />
                  </button>
                  <button className="de-line danger" onClick={() => show('clear')}>
                    <Trash2 />
                    清空聊天记录
                  </button>
                </div>
              )}
              {(panel === 'members' || panel === 'contacts') && (
                <>
                  {panel === 'contacts' && !teacher && (
                    <button className="de-line" onClick={() => detail('requests')}>
                      <ContactRound />
                      好友申请<small>{requests.length} 条待处理</small>
                      <ChevronRight />
                    </button>
                  )}
                  <Directory
                    key={panel}
                    rows={panel === 'members' ? members : contacts}
                    state={state}
                    choose={(r) => {
                      if (panel === 'members') change(r);
                      else {
                        see(r);
                        detail('person');
                      }
                    }}
                  />
                </>
              )}
              {panel === 'person' && person && (
                <>
                  <div className="im-id">
                    <Face name={person.name} src={person.avatarSrc} />
                    <div>
                      <h2>{person.name}</h2>
                      <small>{person.roleLabel}</small>
                      <small>{state.students.find((s) => s.id === person.studentId)?.studentNo}</small>
                    </div>
                  </div>
                  <button className="cu-btn main" onClick={() => change(person)}>
                    发消息 <ArrowRight />
                  </button>
                </>
              )}
              {panel === 'requests' && (
                <div className="pg-scroll">
                  {state.friendRequests.map((r) => (
                    <section key={r.id} className="im-info-row">
                      <h3>{r.name}</h3>
                      <small>{r.major}</small>
                      <p>{r.note}</p>
                      {r.status === 'pending' ? (
                        <div className="pg-row">
                          {[false, true].map((accept) => (
                            <button
                              key={String(accept)}
                              className={'cu-btn' + (accept ? ' main' : '')}
                              onClick={() => {
                                if (!dispatch({ kind: 'request', id: r.id, accept }))
                                  status('未保存，请重试');
                              }}
                            >
                              {accept ? '接受' : '忽略'}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <small>{r.status === 'accepted' ? '已添加' : '已忽略'}</small>
                      )}
                    </section>
                  ))}
                  {!state.friendRequests.length && <Empty text="暂无好友申请" />}
                </div>
              )}
              {panel === 'system' && (
                <div className="pg-scroll">
                  {state.systemNotices.map((n) => (
                    <button key={n.id} className="im-info-row" onClick={() => notice(n.id)}>
                      <small>
                        {n.time}　{n.unread ? '未读' : '已读'}
                      </small>
                      <h3>{n.title}</h3>
                      <p>{n.summary}</p>
                    </button>
                  ))}
                  {!state.systemNotices.length && <Empty text="暂无系统通知" />}
                </div>
              )}
              {current && (panel === 'search' || panel === 'notices') && (
                <History
                  key={panel}
                  row={current}
                  notices={panel === 'notices'}
                  sender={sender}
                  locate={locate}
                />
              )}
            </aside>
          )}
        </div>
      )}
      {modal === 'tools' && (
        <WindowPane title="消息工具" close={() => show(undefined)}>
          <div className="im-tools">
            {(teacher ? TEACHER_TOOLS : STUDENT_TOOLS).map(({ icon: Icon, label, text: v }) => (
              <button key={label} onClick={() => text(v)}>
                <Icon />
                {label}
              </button>
            ))}
          </div>
          <div className="pg-row">
            <h3>快捷回复</h3>
            <small>点选后可编辑</small>
          </div>
          {(teacher ? TEACHER_QUICK_REPLIES : STUDENT_QUICK_REPLIES).map((v) => (
            <button key={v} className="de-line" onClick={() => text(v)}>
              {v}
              <ArrowUpRight />
            </button>
          ))}
        </WindowPane>
      )}
      {modal === 'clear' && current && (
        <WindowPane title="清空聊天记录？" close={() => show(undefined)}>
          <p>仅在本次会话隐藏「{current.name}」的历史消息，不影响对方和未发送的草稿。</p>
          <footer>
            <button className="cu-btn" onClick={() => show(undefined)}>
              取消
            </button>
            <button
              className="cu-btn danger"
              onClick={() => {
                hideHistory(current);
                show(undefined);
              }}
            >
              确认清空
            </button>
          </footer>
        </WindowPane>
      )}
      {modal === 'preview' && cls && (
        <WindowPane title="确认班级通知" close={() => show('compose')}>
          <div className="im-id">
            <Face name={cls.name} group />
            <div>
              <b>{cls.name}</b>
              <small>全班 {count} 人</small>
            </div>
          </div>
          <p className="im-preview">{broadcast}</p>
          <footer>
            <button className="cu-btn" onClick={() => show('compose')}>
              返回修改
            </button>
            <button
              className="cu-btn main"
              disabled={!count || !broadcast.trim()}
              onClick={() => {
                const c = rows.find((r) => r.classId === audience);
                if (c && dispatch({ kind: 'room', id: c.id, text: '【教师通知】' + broadcast.trim() })) {
                  write('', 'notice-' + audience);
                  show(undefined);
                  change(c);
                  status('已发布班级通知');
                } else status('发送失败，草稿已保留');
              }}
            >
              发送班级通知
            </button>
          </footer>
        </WindowPane>
      )}
    </>
  );
}

function Directory({ rows, state, choose }: { rows: Row[]; state: AppState; choose: (r: Row) => void }) {
  const [q, search] = useState('');
  const no = (r: Row) => state.students.find((x) => x.id === r.studentId)?.studentNo;
  const list = rows.filter((r) => matches(q, r.name, r.roleLabel, no(r)));
  const { items, go, controls } = usePager(list, 9);
  return (
    <>
      <Find
        value={q}
        change={(v) => {
          search(v);
          go(0);
        }}
        label="搜索姓名或学号"
      />
      <div className="pg-scroll">
        {items.map((r) => (
          <button
            className="de-line im-member"
            key={r.id}
            disabled={r.id.startsWith('member-')}
            onClick={() => choose(r)}
          >
            <Face name={r.name} src={r.avatarSrc} />
            <b>{r.name}</b>
            <small>{no(r) || r.roleLabel}</small>
            {!r.id.startsWith('member-') && <ChevronRight />}
          </button>
        ))}
        {!list.length && <Empty text="未找到联系人" />}
      </div>
      {controls}
    </>
  );
}
function History({
  row,
  notices,
  sender,
  locate,
}: {
  row: Row;
  notices: boolean;
  sender: (m: PeerMessage) => string;
  locate: (id: string) => void;
}) {
  const [q, search] = useState('');
  const list = row.messages
    .filter(
      (m) =>
        (!notices || rich(describe(m, row.category === 'group').content)) && matches(q, m.text, sender(m))
    )
    .reverse();
  const { items, controls, page, go } = usePager(list, 12);
  return (
    <>
      <Find
        value={q}
        change={(s) => {
          search(s);
          go(0);
        }}
        label={notices ? '搜索通知或分享' : '搜索聊天记录'}
      />
      <small>共 {list.length} 条记录</small>
      <div className="pg-scroll" key={page}>
        {items.map((m) => (
          <button key={m.id} className="im-info-row" onClick={() => locate(m.id)}>
            <small>
              {sender(m)}　{m.time}
            </small>
            <p>{highlight(describe(m, row.category === 'group').content, q)}</p>
            <em>
              定位原消息 <ArrowUpRight />
            </em>
          </button>
        ))}
        {!list.length && <Empty text="没有匹配的消息" />}
      </div>
      {list.length > 12 && controls}
    </>
  );
}
export function Compose({
  from = '消息',
  state,
  student,
  ask,
  full,
  expand,
  audience,
  pick,
  count,
  close,
  drafts,
  write,
  done,
  preview,
}: Pick<Props, 'state' | 'student' | 'ask'> & {
  from?: string;
  full: boolean;
  expand: (b: boolean) => void;
  audience: string;
  pick: (v: string) => void;
  count: number;
  close: () => void;
  drafts: Record<string, string>;
  write: (s: string, id: string) => void;
  done: () => void;
  preview: () => void;
}) {
  const [failed, fail] = useState(false);
  const types: QuestionCategory[] = ['概念辨析', '计算求解', '实验现象', '考试真题'];
  const kpId = state.knowledgePoints.find((k) => k.id === drafts.kp)?.id || state.knowledgePoints[0]?.id;
  const type = types.find((t) => t === drafts.type) || types[0];
  const title = drafts.title || '',
    key = student ? 'body' : 'notice-' + audience,
    body = drafts[key] || '',
    anon = drafts.anon !== 'no';
  return (
    <>
      <Trail back={close} items={[[from, close], [student ? '发起同问' : '发班级通知']]}>
        <small>{state.opsConfig.courseTitle}</small>
      </Trail>
      {failed && <p role="alert">保存失败，请重试。草稿已保留。</p>}
      <div className={'im-form' + (full ? ' expanded' : '')}>
        {!student && !full && (
          <aside className="pg-scroll">
            <h2>选择班级</h2>
            {state.classes.map((c) => (
              <button
                className="pg-item"
                key={c.id}
                aria-pressed={audience === c.id}
                onClick={() => pick(c.id)}
              >
                <span>
                  <b>{c.name}</b>
                  <small>{state.students.filter((s) => s.classId === c.id).length} 人</small>
                </span>
                {c.id === audience && <Check />}
              </button>
            ))}
          </aside>
        )}
        <section className="pg-column">
          {student && !full && (
            <div className="im-categories">
              <Select
                label="知识点"
                options={state.knowledgePoints.map((k) => [k.id, k.shortLabel])}
                value={kpId}
                change={(v) => write(v, 'kp')}
              />
              {types.map((t) => (
                <button key={t} aria-pressed={type === t} onClick={() => write(t, 'type')}>
                  {t}
                </button>
              ))}
            </div>
          )}
          {!student && <h2>通知正文</h2>}
          <div className="im-paper">
            {student && (
              <input
                aria-label="问题标题"
                value={title}
                placeholder="用一句话说说你的疑问"
                onChange={(e) => write(e.target.value, 'title')}
              />
            )}
            <textarea
              value={body}
              aria-label={student ? '问题描述' : '通知正文'}
              onChange={(e) => write(e.target.value, key)}
              placeholder={student ? '写下思路，或卡住的那一步…' : '写一条班级通知…'}
            />
            <div className="pg-row">
              <small>{body.length} 字</small>
              <button
                className="cu-icon"
                aria-label={full ? '收起编辑区' : '展开编辑区'}
                onClick={() => expand(!full)}
              >
                {full ? <Minimize2 /> : <Expand />}
              </button>
            </div>
          </div>
          <footer>
            {student ? (
              <label>
                <input type="checkbox" checked={anon} onChange={() => write(anon ? 'no' : 'yes', 'anon')} />{' '}
                匿名发布
              </label>
            ) : (
              <small>
                {state.classes.find((c) => c.id === audience)?.name}　·　{count} 人
              </small>
            )}
            <button className="cu-btn" onClick={close}>
              取消
            </button>
            {student ? (
              <button
                className="cu-btn main"
                disabled={!ask || !title.trim() || !body.trim() || !kpId}
                onClick={() => {
                  if (
                    !ask?.({
                      kpId,
                      title: title.trim(),
                      content: body.trim(),
                      questionType: type,
                      isAnonymous: anon,
                    })
                  ) {
                    fail(true);
                    return;
                  }
                  write('', 'title');
                  write('', 'body');
                  done();
                }}
              >
                发布同问 <Send />
              </button>
            ) : (
              <button className="cu-btn main" disabled={!count || !body.trim()} onClick={preview}>
                预览通知 <ArrowRight />
              </button>
            )}
          </footer>
        </section>
      </div>
    </>
  );
}
