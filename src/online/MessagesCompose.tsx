import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Bell, ChevronLeft, RefreshCw, X } from 'lucide-react';
import { RequestFailure } from './auth';
import { useAcademic } from './study';
import { Pending } from './StudyTools';
import { ComposePage, DesktopReminder, NoticeEditor, ReturnState } from './DesktopMessageCompose';
import {
  box, entryKey, forbidden, forget, useDraft, useMessages, type Detail, type MessageProps,
  type Preview, type Receipt, type Room, type Sent,
} from './message-data';

export function Reminder(props: MessageProps) {
  const { route, auth, back, user } = props;
  const { assignmentId, groupId, recipientId } = route;
  const scope = { assignmentId, groupId, recipientId };
  const result = useAcademic<Preview>(auth, box('preview'), scope);
  const { data, reload } = result;
  const [changed, change] = useState(false);
  const [sent, finish] = useState<number>();
  const draft = useDraft(props, entryKey(JSON.stringify(scope), 'remind'), '还没有收到你的作业，请及时提交。有困难可以私信我。');
  const { saving, value, error } = draft;
  if (props.desktop && (sent !== undefined || !data || user.active?.role !== 'teacher')) {
    return <ReturnState back={back}>{sent !== undefined ? <strong role="status">已分别私信 {sent} 人</strong> :
      user.active?.role !== 'teacher' ? '仅教师可以发起提醒。' : <Pending {...result}/>}</ReturnState>;
  }
  if (user.active?.role !== 'teacher') return <div className="edu-empty">仅教师可以发起提醒。</div>;
  if (sent !== undefined) return <div className="mat-panel">
    <strong role="status">已分别私信 {sent} 人</strong>
    <button className="mat-link" onClick={back}>返回作业</button>
  </div>;
  if (!data) return <Pending {...result} />;
  const { title, items, token } = data;
  function remind() {
    if (!window.confirm('将「' + title + '」的提交提醒分别私信给名单中的 ' + items.length + ' 人？')) return;
    void draft.send<Sent>('remind', { ...scope, token, body: value.trim() }, result => finish(result.sent), e => {
      if (e instanceof RequestFailure && e.status === 409) {
        change(true);
        reload();
        return true;
      }
      if (forbidden(e)) { reload(); return true; }
      return false;
    });
  }
  if (props.desktop) return <DesktopReminder data={data} sender={user.name} {...{changed, draft, reload, remind, back}}/>;
  return <>
    <div className="msg-top"><strong>{title}</strong>
      <button className="mat-action" onClick={reload} disabled={saving}><RefreshCw size={16} />刷新名单</button>
    </div>
    {changed && <p role="alert" className="mat-error">名单已更新，尚未发送。请重新核对。</p>}
    {!items.length ? <div className="edu-quiet">当前没有需要提醒的学生</div> :
      <div className="msg-pair">
        <section className="mat-panel">
          <strong>未交名单 · {items.length} 人</strong>
          <div className="msg-members">{items.map(item => <div key={item.recipientId}>
            <span>{item.student}<small>{item.number}</small></span>
            <small>{item.group}</small>
          </div>)}</div>
        </section>
        <section className="mat-panel">
          <label className="mat-field">私信内容
            <textarea rows={5} maxLength={2000} aria-label="私信内容" value={value} disabled={saving}
              onChange={e => draft.change(e.target.value)} /></label>
          <small>逐人发送，不在班群显示名单。</small>
          {error && <p role="alert" className="mat-error">{error}</p>}
          <button className="mat-primary" disabled={saving || !value.trim()} onClick={remind}>
            <Bell size={16} />{saving ? '发送中…' : error ? '重试提醒' : '确认提醒 ' + items.length + ' 人'}</button>
        </section>
      </div>}
    <button className="mat-link" onClick={back}><ChevronLeft size={17} />返回作业</button>
  </>;
}

function ClassForm(props: MessageProps & { target: Room; team: boolean }) {
  const { target, team, auth, user, go, drafts } = props;
  const { room, groupId } = target;
  const result = useMessages<Detail>(auth, 'detail', { room, limit: 1 });
  const { data, deny, denied } = result;
  const [selected, select] = useState<string[]>([]);
  const [q, search] = useState('');
  const draft = useDraft(props, entryKey(room, team ? 'team' : 'notice'));
  const { value, saving, error } = draft;
  useEffect(() => {
    if (denied) forget(drafts, room);
  }, [denied, drafts, room]);
  if (denied) return <div className="edu-empty" role="alert">已无权向此班级发送消息。</div>;
  if (!data) return <Pending {...result} />;
  const others = data.members.filter(member => member.memberId !== user.active?.memberId);
  const stale = selected.some(id => !others.some(m => m.memberId === id));
  function send() {
    const payload = team ? { groupId, title: value.trim(), memberIds: selected } :
      { room, body: value.trim(), kind: 'notice' };
    if ((!props.desktop || team) && !window.confirm(team ? '在「' + target.group + '」新建 ' + (selected.length + 1) + ' 人小组？' :
      '向「' + target.group + '」发送班级通知？\n' + value.trim())) return;
    void draft.send<Receipt>(team ? 'team' : 'send', payload, ({ room }) => {
      auth.notify(team ? '小组已创建' : '已发布班级通知');
      go({ page: 'messages', room }, true);
    }, e => {
      if (!forbidden(e)) return false;
      deny();
      return true;
    });
  }
  if (props.desktop && !team) return <NoticeEditor target={data.room} {...{data, auth, draft, send}}
    retry={result.reload} readError={result.error} deny={deny}/>;
  const fields = <>
    {team ? <>
      <label className="mat-field">小组名称
        <input aria-label="小组名称" maxLength={30} value={value} disabled={saving} onChange={e => draft.change(e.target.value)} />
      </label>
      <label className="mat-field">选择成员 · 已选 {selected.length} 人
        <input type="search" aria-label="搜索班级成员" placeholder="搜索班级成员" value={q} onChange={e => search(e.target.value)} />
      </label>
      <div className="msg-members">
        {others.filter(m => m.name.includes(q.trim())).map(member => {
          const id = member.memberId;
          const checked = selected.includes(id);
          return <label key={id}>
            <input type="checkbox" disabled={saving || (!checked && selected.length >= 49)}
              checked={checked} onChange={() => select(checked ? selected.filter(value => value !== id) : [...selected, id])} />
            <span>{member.name}</span><small>{member.role === 'teacher' ? '教师' : '学生'}</small>
          </label>;
        })}
      </div>
      {stale && <button className="mat-link" onClick={() => select(selected.filter(id => others.some(m => m.memberId === id)))}>
        名单有变化，移除失效成员</button>}
    </> : <label className="mat-field">{!props.mobile && '通知内容'}
      <textarea aria-label="通知内容" placeholder={props.mobile?'写下通知内容…':undefined}
        rows={props.mobile?3:6} maxLength={2000} value={value} disabled={saving}
        onChange={e => draft.change(e.target.value)} /></label>}
    {result.error && <p className="mat-error" role="alert">{result.error}</p>}
    {error && <p className="mat-error" role="alert">{error}</p>}
    <button type={props.mobile?'submit':'button'} className={props.mobile?'mail-submit':'mat-primary'}
      aria-label={!team && !saving?'发送班级通知':undefined} onClick={e=>{e.preventDefault();send();}}
      disabled={saving || !value.trim() || (team && (!selected.length || stale))}>
      {saving ? '提交中…' : team ? '创建小组' : props.mobile?'发送通知':'发送班级通知'}</button>
  </>;
  if (props.desktop) return <section className="pmc-team">{fields}</section>;
  return props.mobile ? fields : <section className="mat-panel">{fields}</section>;
}

export function Compose(props: MessageProps & { rooms: Room[]; participants?:Room[] }) {
  const { rooms, route, user } = props;
  const [id, choose] = useState(route.groupId || ((props.mobile || props.desktop) && rooms[0]?.groupId) || '');
  const team = route.messageTab === 'team';
  const target = rooms.find(r => r.groupId === id);
  const dialog=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const panel=dialog.current;
    if (!panel) return;
    panel.showModal();
    return ()=>panel.close();
  },[props.mobile]);
  if (props.mobile) return <dialog className="mail-dialog" ref={dialog} aria-labelledby="mail-sheet-title"
    onClick={e=>{if (e.target===e.currentTarget) props.back();}}
    onCancel={e=>{e.preventDefault();props.back();}}>
    <form className="compose-sun" onSubmit={e=>e.preventDefault()}>
      <div className="compose-handle"/>
      <div className="compose-header">
        <div><b id="mail-sheet-title">{team?'新建小组':'发布班级通知'}</b>
          <small>{team?'从同一教学班选择成员':'发送至班级群与学生消息中心'}</small></div>
        <button type="button" aria-label="关闭" onClick={props.back}><X size={18}/></button>
      </div>
      {!!rooms.length && <div className="compose-classes" role="group" aria-label="选择班级">
        {rooms.map(item=>{
          const name=item.group.split(' · ').at(-1);
          const unique=!rooms.some(r=>r.room!==item.room && r.group.split(' · ').at(-1)===name);
          return <button key={item.room} type="button" aria-label={item.group} aria-pressed={item.groupId===id}
            onClick={()=>choose(item.groupId)}>{unique?name:item.group}</button>;
        })}
      </div>}
      {target ? <ClassForm key={target.room} {...props} target={target} team={team}/> :
        <p role="status">{rooms.length?'请重新选择接收班级':'暂无可选班级'}</p>}
    </form>
  </dialog>;
  if (!team && user.active?.role !== 'teacher') return <div className="edu-empty">仅教师可以发送班级通知。</div>;
  if (props.desktop) return <ComposePage {...{rooms,id,team}} back={props.back}
    choose={next=>{
      if (next===id) return;
      choose(next);
      // Carry the current audience across the desktop/mobile breakpoint.
      props.go({...route,groupId:next},true);
    }}
    teacher={user.active?.role==='teacher'} participants={props.participants}>
    {target ? <ClassForm key={target.room} {...props} target={target} team={team}/> :
      <p role="status">{rooms.length?'请重新选择接收班级':'暂无可选班级'}</p>}
  </ComposePage>;
  return <>
    <div className="msg-top">
      <strong>{team ? '新建小组' : '发班级通知'}</strong>
      <div className="edu-controls">
        <select aria-label="选择班级" value={target?.groupId || ''} onChange={event => choose(event.target.value)}>
          <option value="">{rooms.length ? '选择一个班级' : '暂无可选班级'}</option>
          {rooms.map(item => <option key={item.groupId} value={item.groupId}>{item.group}</option>)}
        </select>
      </div>
    </div>
    {target && <ClassForm key={target.room} {...props} target={target} team={team} />}
  </>;
}
