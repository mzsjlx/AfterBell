import { useEffect } from 'react';
import {
  BellOff, BookOpen, CircleHelp, Megaphone, Pin, RefreshCw, UserRound, UsersRound, UserRoundPlus,
} from 'lucide-react';
import { stamp } from './MaterialTools';
import { PAGE_SIZE, Pager, Pending, SearchField } from './StudyTools';
import { canNotify, entryKey, forget, useMessages, type MailList, type MessageProps, type Room } from './message-data';
import { Compose, Reminder } from './MessagesCompose';
import { Conversation } from './MessagesRoom';
import { MobileInbox, Notifications } from './MobileMessageList';
import './messages.css';
import './mobile-messages.css';
import { DesktopMessages } from './DesktopMessages';

const filters = {
  all: '全部', unread: '未读', direct: '私信', class: '班级群', team: '小组', teacher: '同事', student: '学生',
};
function matches(item: Room, kind = 'all') {
  if (kind === 'all') return true;
  if (kind === 'unread') return item.unread > 0;
  if (kind === 'group') return item.kind !== 'direct';
  if (kind === 'teacher' || kind === 'student') return item.kind === 'direct' && item.role === kind;
  return item.kind === kind;
}

function Inbox(props: MessageProps & { list: MailList; reload: () => void }) {
  const { list, reload, route, go, drafts, user } = props;
  const { q = '', kind = 'all', offset = 0 } = route;
  const teacher = user.active?.role === 'teacher';
  const shown = list.items.filter(item => matches(item, kind) &&
    [item.title, item.group, item.lastText].some(value => value.toLowerCase().includes(q.toLowerCase())));
  const tabs = teacher ? ['all', 'unread', 'student', 'class', 'teacher', 'team'] as const :
    ['all', 'unread', 'direct', 'class', 'team'] as const;
  return <>
    <div className="msg-top">
      <div><strong>{list.unread ? list.unread + ' 条未读' : '暂无未读'}</strong>
        <small>{list.items.length} 个会话与联系人</small></div>
      <div className="mat-actions">
        <button className="mat-action" onClick={reload} aria-label="刷新消息"><RefreshCw size={17} /></button>
        <button className="mat-action" onClick={() => go({ page: 'messages', messageTab: 'team' })}>
          <UserRoundPlus size={17} />新建小组</button>
        {teacher ? list.items.some(canNotify) && <button className="mat-primary" onClick={() => go({ page: 'messages', messageTab: 'notice' })}>
          <Megaphone size={17} />发通知</button> :
          <button className="mat-primary" onClick={() => go({ page: 'research', researchTab: 'ask', groupId: route.groupId })}>
            <CircleHelp size={17} />发起同问</button>}
      </div>
    </div>
    <div className="edu-controls msg-controls">
      <div className="mat-tabs" role="group" aria-label="消息类型">
        {tabs.map(tab => <button key={tab} aria-pressed={kind === tab} onClick={() =>
          go({ ...route, kind: tab, offset: 0 }, true)}>{filters[tab]}</button>)}
      </div>
      <SearchField route={route} go={go} label="搜索会话或最新消息" />
    </div>
    <div className="msg-index edu-list">
      {shown.slice(offset, offset + PAGE_SIZE).map(item => {
        const Icon = item.kind === 'direct' ? UserRound : item.kind === 'team' ? UsersRound : BookOpen;
        const draft = drafts.get(entryKey(item.room));
        return <button key={item.room} className="msg-preview" aria-label={'打开会话 ' + item.title + ' ' + item.group}
          onClick={() => go({ page: 'messages', room: item.room })}>
          <Icon size={22} />
          <div><span><b>{item.title}</b>
            {item.pinned && <Pin size={15} aria-label="已置顶" />}
            {item.muted && <BellOff size={15} aria-label="免打扰" />}</span>
            <small>{item.kind === 'class' ? '班级群' : item.group}{item.role && (item.role === 'teacher' ? ' · 教师' : ' · 学生')}</small>
            {(draft || item.lastText) && <p>{draft ? '草稿 · ' + draft : item.lastText}</p>}</div>
          <div className="msg-meta">
            {item.lastAt && <small>{stamp(item.lastAt)}</small>}
            {!!item.unread && <b data-muted={item.muted}>{item.unread} 未读</b>}
          </div>
        </button>;
      })}
      {!shown.length && <div className="edu-quiet">{kind === 'unread' && !q ? '已全部读完' : '暂无匹配的会话'}</div>}
    </div>
    <Pager route={route} go={go} total={shown.length} />
  </>;
}

function Directory(props: MessageProps) {
  const { route, drafts, auth } = props;
  const notices = route.messageTab === 'notifications';
  const result = useMessages<MailList>(auth, 'list', notices ?
    {notifications:true,q:route.q,offset:route.offset,limit:PAGE_SIZE} : props.mobile ? {notifications:true,limit:1} : {});
  const { data, denied, reload, error } = result;
  useEffect(() => {
    if (denied) drafts.clear();
    if (!data) return;
    const rooms = new Set(data.items.map(room => room.room));
    for (const key of drafts.keys()) {
      if (key.endsWith(':request')) continue;
      const [room, purpose] = JSON.parse(key);
      if (purpose !== 'remind' && !rooms.has(room)) {
        // Revoked class membership also retires its unpublished posts and replies.
        if (purpose==='post' || purpose.startsWith('reply-')) {
          drafts.delete(key);
          drafts.delete(key+':request');
        } else forget(drafts, room);
      }
    }
  }, [data, denied, drafts]);
  const leave = props.mobile && !props.rootTab && <button className="mail-return" data-trial-back="page"
    onClick={props.back}>返回</button>;
  if (denied) return <>{leave}<div className="edu-empty" role="alert">当前身份无法访问消息。</div></>;
  if (!data) return <>{leave}<Pending {...result} /></>;
  if (route.memberId && route.groupId) {
    const target = data.items.find(r => r.kind === 'direct' && r.peerId === route.memberId && r.groupId === route.groupId);
    return target ? <Conversation {...props} room={target.room} key={target.room} /> :
      <>{leave}<div className="edu-empty" role="alert">当前班级没有此联系人。</div></>;
  }
  const composing = route.messageTab === 'notice' || route.messageTab === 'team';
  const listProps={...props,list:data,reload};
  return <>
    {error && <p role="alert" className="mat-error">{error}<button className="mat-link" onClick={reload}>重新连接</button></p>}
    {notices ? <Notifications {...listProps}/> : <>
      {props.mobile ? <MobileInbox {...listProps} rootTab={props.rootTab || composing}/> :
        !composing && <Inbox {...listProps}/>}
      {composing && <Compose {...props}
        rooms={data.items.filter(item => route.messageTab === 'team' ? item.kind === 'class' : canNotify(item))}/>}
    </>}
  </>;
}

export function Messages(props: MessageProps) {
  const { route } = props;
  const { messageTab, room, assignmentId, recipientId } = route;
  useEffect(() => { if (!props.mobile) { window.scrollTo(0, 0); } }, [props.mobile, messageTab, room, route.offset]);
  if (props.desktop) return <DesktopMessages {...props} />;
  const content = messageTab === 'remind' ?
    <Reminder {...props} key={JSON.stringify([assignmentId, recipientId, route.groupId])} /> :
    room ? <Conversation {...props} room={room} key={room} /> :
    <Directory {...props} key={messageTab==='notifications'?'notifications':'list'} />;
  if (!props.mobile || messageTab==='remind') return <div className="edu-body mat-body msg-body">{content}</div>;
  return <div className="mobile-appearance" data-theme={props.studio?'studio':'sunny'}>
    <div className={'mobile-viewport msg-mobile'+(room || route.memberId ? ' msg-room-shell' : '')}>
      {content}
    </div>
  </div>;
}
