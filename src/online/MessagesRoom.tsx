import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Bell, BellOff, BookOpen, CircleHelp, FileText, Image, Megaphone, Pin, Plus, RefreshCw,
  Search, Send, Trash2, UsersRound,
} from 'lucide-react';
import { stamp } from './MaterialTools';
import { useMutation } from './study';
import { Pager, Pending, SearchField } from './StudyTools';
import { DesktopMessageRoom } from './DesktopMessageRoom';
import { DesktopMessageFace } from './DesktopMessageFace';
import {
  RoomBar, RoomInfo, RoomSearch, RoomEntry, Bubble, type Drawer,
} from './MobileMessageRoom';
import {
  box, canNotify, entryKey, forbidden, forget, useDraft, useMessages, type Detail, type MessageProps,
  type Receipt, type Room,
} from './message-data';

type Props = MessageProps & { room: string; refreshList?: () => void };
type Live = Props & { data: Detail; deny: () => void; reload: () => void };
const shortcuts = {
  teacher: ['收到，我课后会补充一道同类例题。', '先把思路写下来，我们一起看看卡在哪一步。', '记得按时交作业，有疑问随时来问我。', '下节课我们再用五分钟讲讲这道题。'],
  student: ['收到老师，我马上对照课件核对一遍！', '老师，这一步可以再讲讲吗？', '谢谢老师，我明白啦！', '好的，我会提前整理好预习笔记。'],
};
const tools = {
  teacher: [[FileText, '发送课件', '【课件分享】'], [Bell, '作业提醒', '【作业提醒】'],
    [BookOpen, '课堂通知', '【课堂通知】'], [Image, '解题图示', '【解题图示】']],
  student: [[Image, '发送手写稿', '【作业草稿】'], [BookOpen, '分享笔记', '【课堂笔记】'],
    [FileText, '求助例题', '【答疑请教】'], [Bell, '请假报备', '【课堂报备】']],
} as const;
const labels = { notice: '班级通知', task: '作业提醒', lesson: '课堂通知', text: '' };

function Composer(props: Live & {drawer?: Drawer; selectDrawer?: (value: Drawer) => void}) {
  const { user, room, reload, deny, data } = props;
  const followUp = data.room.kind==='direct' && props.route.memberId && user.active?.role==='teacher'
    ? props.route.followUp : undefined;
  // A cleared desktop suggestion should not suppress the next explicit action
  // from the roster. Non-empty drafts always take precedence over suggestions.
  const draft = useDraft(props, entryKey(room), followUp, props.mobile || !followUp);
  const { saving, value, error } = draft;
  const [expanded, open] = useState(false);
  const text = useRef<HTMLTextAreaElement>(null);
  const role = user.active?.role === 'teacher' ? 'teacher' : 'student';
  const lesson = canNotify(data.room) && role === 'teacher' && value.trim().startsWith('【课堂通知】');
  function insert(body: string) {
    draft.change(value + body);
    open(false);
    text.current?.focus();
  }
  function refresh() {
    open(false);
    props.selectDrawer?.(undefined);
    props.refreshList?.();
    if ((props.desktop || props.mobile) && (props.route.offset || props.route.focusSeq))
      props.go(props.desktop
        ? {...props.route,room,messageTab:undefined,offset:undefined,focusSeq:undefined,inboxRecord:undefined}
        : {page:'messages',room},true);
    else reload();
  }
  function submit() {
    if (!value.trim() || saving) return;
    if (lesson && !window.confirm('向「' + data.room.group + '」发送课堂通知？')) return;
    void draft.send<Receipt>('send', { room, kind: lesson ? 'lesson' : 'text', body: value.trim() }, refresh, e => {
      if (!forbidden(e)) return false;
      deny();
      return true;
    });
  }
  if (props.mobile || props.desktop) return <RoomEntry desktop={props.desktop} auth={props.auth} deny={deny} refresh={refresh} draft={draft} submit={submit} room={data.room}
    drawer={props.drawer} select={props.selectDrawer!} replies={shortcuts[role]} tools={tools[role]}/>;
  return <div className="msg-compose">
    {expanded && <section className="msg-tools">
      <div>{tools[role].map(([Icon, label, body]) =>
        (body !== '【课堂通知】' || data.room.kind !== 'class' || canNotify(data.room)) &&
        <button key={label} disabled={saving || body.length + value.length > 2000} onClick={() => insert(body)}>
          <Icon size={17} />{label}</button>)}</div>
      <strong>快捷回复</strong>
      {shortcuts[role].map(reply => <button key={reply} disabled={saving || reply.length + value.length > 2000}
        onClick={() => insert(reply)}>{reply}</button>)}
    </section>}
    {error && <p className="mat-error" role="alert">{error} 草稿已保留。</p>}
    <div className="msg-entry">
      <button className="mat-action" aria-label="快捷回复与工具" aria-expanded={expanded}
        onClick={() => open(!expanded)}><Plus size={21} /></button>
      <textarea ref={text} aria-label="消息内容" placeholder="写消息…" value={value} disabled={saving}
        maxLength={2000} rows={2} onChange={event => draft.change(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing && (event.ctrlKey || event.metaKey)) {
            event.preventDefault(); submit();
          }
        }} />
      <button className="mat-primary" disabled={saving || !value.trim()} onClick={submit}>
        <Send size={16} />{saving ? '发送中' : error ? '重试发送' : '发送'}</button>
    </div>
  </div>;
}

function Options(props: Live) {
  const { auth, room, reload, go, deny, data, user } = props;
  const { pinned, muted, groupId, lastSeq, title } = data.room;
  const { write, saving } = useMutation(auth);
  function update(value: Partial<Pick<Room, 'pinned' | 'muted'>> | { clearSeq: number }) {
    void write(box('update'), { room, ...value }, () => {
      if (props.mobile && 'clearSeq' in value) props.back();
      reload();
    }, e => {
      if (forbidden(e)) deny();
      else auth.notify('设置未同步，请重试。');
    });
  }
  if (props.mobile) return <RoomInfo {...props} update={update} saving={saving}/>;
  return <div className="msg-options">
    <button aria-label="会话成员" onClick={() => go({ page: 'messages', room, messageTab: 'members' })}>
      <UsersRound size={17} />会话成员<small>{data.members.length}</small></button>
    <button onClick={() => go({ page: 'messages', room, messageTab: 'history' })}>
      <Search size={17} />查找聊天记录</button>
    <button onClick={() => go({ page: 'messages', room, messageTab: 'shared' })}>
      <Megaphone size={17} />通知与分享</button>
    {user.active?.role === 'student' && <button onClick={() => go({ page: 'research', researchTab: 'ask', groupId })}>
      <CircleHelp size={17} />发起同问</button>}
    <button aria-label="置顶会话" disabled={saving} aria-pressed={pinned} onClick={() => update({ pinned: !pinned })}>
      <Pin size={17} />置顶会话<small>{pinned ? '已开启' : '未开启'}</small></button>
    <button aria-label="消息免打扰" disabled={saving} aria-pressed={muted} onClick={() => update({ muted: !muted })}>
      <BellOff size={17} />消息免打扰<small>{muted ? '已开启' : '未开启'}</small></button>
    <button disabled={saving || !lastSeq} onClick={() => {
      if (window.confirm('清空「' + title + '」的聊天记录？仅清空本人视图，保留未发送的草稿。'))
        update({ clearSeq: lastSeq });
    }}><Trash2 size={17} />清空聊天记录</button>
  </div>;
}

function Timeline({ user, data, go, route, room, auth, deny, mobile, desktop, refreshList,
  closeDrawer, showShared, searching }: Live & {
  closeDrawer?:()=>void; showShared?:()=>void; searching?:boolean;
}) {
  const { items } = data;
  const last = items.at(-1);
  const latest = (desktop || !route.messageTab) && !(data.offset ?? route.offset);
  const log = useRef<HTMLDivElement>(null);
  const viewed = useRef(0);
  const bottom = useRef(true);
  const [caughtUp, catchUp] = useState(!route.focusSeq);
  const memberId = user.active?.memberId;
  useLayoutEffect(() => {
    const el = log.current;
    if (!el || (!mobile && !desktop)) return;
    if (route.focusSeq) {
      const match = el.querySelector<HTMLElement>('[data-found="true"]');
      if (match) {
        el.scrollTop += match.getBoundingClientRect().top - el.getBoundingClientRect().top
          - Math.max(0,(el.clientHeight - match.clientHeight)/2);
        bottom.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 24;
        catchUp(bottom.current);
      }
    }
    // Keep the latest reply above a multiline draft, tool tray or soft keyboard.
    const resize = new ResizeObserver(() => {
      if (bottom.current) el.scrollTop = el.scrollHeight;
    });
    resize.observe(el);
    return () => resize.disconnect();
  }, [mobile, desktop, route.focusSeq]);
  useLayoutEffect(() => {
    const el = log.current;
    if (!el || ((mobile || desktop) && route.focusSeq)) return;
    if (bottom.current || last?.senderId === memberId) el.scrollTop = el.scrollHeight;
  }, [last?.id, last?.senderId, memberId, route.focusSeq, mobile, desktop]);
  useEffect(() => {
    if (!latest || !last || !caughtUp || !data.room.unread || last.seq <= viewed.current) return;
    const seq = last.seq;
    if (document.hidden) return;
    viewed.current = seq;
    void auth.academic(box('update'), { room, readSeq: seq }).then(()=>refreshList?.()).catch(e => {
      viewed.current = 0;
      if (forbidden(e)) deny();
    });
  }, [auth, last, latest, caughtUp, room, data.room.unread, deny, refreshList]);
  return <div className={desktop?'msg-log lt-river':mobile?'lt-river':'msg-log'}
    role={searching?'region':'log'} aria-label="聊天记录" ref={log}
    onLoadCapture={event=>{
      if (bottom.current && !route.focusSeq && !searching && event.target instanceof HTMLImageElement)
        event.currentTarget.scrollTop=event.currentTarget.scrollHeight;
    }}
    onClick={closeDrawer} onScroll={event => {
    const el = event.currentTarget;
    bottom.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 24;
    catchUp(bottom.current);
  }}>
    {!items.length && <div className={mobile || desktop?'lt-empty':'edu-quiet'}>
      {(mobile || desktop) && <span aria-hidden className="letter-pet pose-mail"/>}
      {route.messageTab ? '没有匹配的记录' : '暂无消息'}</div>}
    {items.map((item,index) => {
      const mine = item.senderId === memberId;
      if (mobile || desktop) return <Bubble key={item.id} {...{item,mine,go,user,room,auth,showShared}}
        avatar={desktop && <DesktopMessageFace name={item.sender} size={42}/>}
        group={data.room.kind!=='direct'} previous={items[index-1]} last={item===last} focused={item.seq===route.focusSeq}/>;
      return <article key={item.id} data-own={mine}>
        <small>{mine ? '我' : item.sender} · {stamp(item.createdAt)}</small>
        <div>
          {item.kind !== 'text' && <strong>{labels[item.kind]}</strong>}
          <p>{item.body}</p>
          {!mine && item.recipientId && user.active?.role === 'student' &&
            <button className="mat-link" onClick={() => go({ page: 'answer', recipientId: item.recipientId })}>
              <BookOpen size={16} />打开作业</button>}
        </div>
      </article>;
    })}
  </div>;
}

function Content(props: Live) {
  const { route, data, reload, go, back, mobile } = props;
  const { room, members } = data;
  const { messageTab = undefined, q = '', focusSeq } = route;
  const offset = data.offset ?? route.offset;
  const pager = <Pager route={{ ...route, focusSeq:undefined, offset, limit:30 }} go={go} total={data.total}/>;
  const [options, toggle] = useState(false);
  const [drawer, change] = useState<Drawer>();
  const people = messageTab === 'members';
  const history = messageTab === 'history' || messageTab === 'shared';
  const label = people ? '搜索成员姓名' : messageTab === 'shared' ? '搜索通知与分享' : '搜索聊天记录';
  if (focusSeq && !data.items.some(item=>item.seq===focusSeq)) return <div className="edu-empty" role="alert">
    <p>该消息已清空或不可见。</p><button type="button" aria-label="返回" data-trial-back="page" onClick={back}>返回</button>
  </div>;
  if (props.desktop) return <DesktopMessageRoom {...props} pager={pager}
    composer={<Composer {...props} drawer={drawer} selectDrawer={change}/>}
    timeline={(showShared,searching)=><Timeline {...props} key={JSON.stringify([offset,focusSeq])}
      showShared={showShared} searching={searching} closeDrawer={()=>change(undefined)}/>}/>;
  if (mobile) return <div className="lt-room" data-page={messageTab==='history'?'search':messageTab==='shared'?'notices':messageTab || 'thread'}>
    <RoomBar {...props} back={drawer ? ()=>change(undefined) : back}/>
    {messageTab==='info' ? <Options {...props}/> : people || history ?
      <RoomSearch {...props} label={label} pager={history && pager}/> :
      <>
        {pager}
        <Timeline {...props} key={JSON.stringify([offset,focusSeq])} closeDrawer={()=>change(undefined)}/>
        <Composer {...props} drawer={drawer} selectDrawer={change}/>
      </>}
  </div>;
  const info = messageTab==='info';
  return <>
    <div className="msg-top">
      <div><strong>{room.title}</strong><small>{room.kind === 'class' ? '班级群' : room.group}</small></div>
      <div className="mat-actions">
        <button className="mat-action" aria-label="刷新会话" onClick={reload}><RefreshCw size={17} /></button>
        {(!messageTab || info) && <button className="mat-action msg-toggle" aria-expanded={options} onClick={() => toggle(!options)}>
          会话详情</button>}
      </div>
    </div>
    {messageTab && !info && <SearchField route={route} go={go} label={label} />}
    {people ? <div className="mat-panel">
      <strong>会话成员 · {members.length} 人</strong>
      <div className="msg-members">
        {members.filter(m => m.name.includes(q.trim())).map(m =>
          <div key={m.memberId}><span>{m.name}</span><small>{m.role === 'teacher' ? '教师' : '学生'}</small></div>)}
      </div>
    </div> : <div className="msg-pair" data-single={history}>
      <section className="msg-thread mat-panel">
        {pager}
        <Timeline key={JSON.stringify([offset, q, messageTab])} {...props} />
        {(!messageTab || info) && <Composer {...props} />}
      </section>
      {(!messageTab || info) && <section data-open={options} className="mat-panel msg-more"><Options {...props} /></section>}
    </div>}
  </>;
}

export function Conversation(props: Props) {
  const { auth, route, drafts, room } = props;
  const { messageTab, q, offset } = route;
  // Desktop search is a separate query. The conversation must keep its own cursor and live updates.
  const result = useMessages<Detail>(auth, 'detail', { room, q: props.desktop || messageTab === 'members' ? undefined : q,
    shared: !props.desktop && messageTab === 'shared' || undefined, offset, focusSeq:route.focusSeq, limit: 30 });
  const { data, denied, error, reload, deny } = result;
  useEffect(() => {
    if (denied) forget(drafts, room);
  }, [denied, room, drafts]);
  if (denied || !data) return <>
    {props.mobile && <RoomBar {...props} />}
    {props.desktop && (denied || error) && <button className="mat-link" onClick={props.back}>返回</button>}
    {denied ? <div role="alert" className="edu-empty">该会话已不可访问，请返回消息中心。</div> :
      <Pending {...result} />}
  </>;
  return <>
    {error && <p role="alert" className="mat-error">{error}<button className="mat-link" onClick={reload}>重新连接</button></p>}
    <Content {...props} data={data} deny={deny} reload={reload} />
  </>;
}
