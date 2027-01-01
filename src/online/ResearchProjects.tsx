import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { CalendarDays, ExternalLink, Paperclip, Plus, RefreshCw } from 'lucide-react';
import { errorText, useAcademic, useMutation } from './study';
import { accessChanged, stamp } from './MaterialTools';
import { Pending } from './StudyTools';
import type { MaterialItem, MaterialList } from './material-api';
import { toISO, tomorrow } from './teacher-paper';
import { projects, endpoint, type Project, type Receipt, type ResearchProps, type Resource } from './research-data';

const slotTime = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: 'numeric', day: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function Attach({ auth, group, selected, choose }: Pick<ResearchProps,'auth'|'group'> & {
  selected?: MaterialItem; choose: (file?: MaterialItem) => void;
}) {
  const [offset, setOffset] = useState(0);
  const [q, search] = useState('');
  const result = useAcademic<MaterialList>(auth, '/materials/list', { library: 'course', groupId: group.id, q, offset, limit: 8 });
  const { data } = result;
  return <details className="rs-files">
    <summary><Paperclip size={16} />{selected ? selected.title + ' · V' + selected.revision : '选择课程资料'}</summary>
    <div className="rs-fields">
      <label className="mat-field"><input type="search" aria-label="查找预习资料" value={q} placeholder="查找预习资料"
        maxLength={60} onChange={e => { search(e.target.value); setOffset(0); }} /></label>
      {selected && <button type="button" className="mat-link" onClick={() => choose()}>移除附件</button>}
      {!data ? <Pending {...result} /> : !data.items.length ? <small>暂无匹配资料</small> : <>
        {data.items.map(m => <button type="button" key={m.id} className="mat-action" aria-pressed={selected?.id === m.id}
          onClick={() => choose(m)}>{m.title} · V{m.revision}</button>)}
        <div className="rs-line">
          <button type="button" className="mat-link" disabled={!offset} onClick={() => setOffset(offset-8)}>上一页</button>
          <button type="button" className="mat-link" disabled={offset+8 >= data.total} onClick={() => setOffset(offset+8)}>下一页</button>
        </div>
      </>}
    </div>
  </details>;
}

export function ProjectEditor({ auth, data, group, go }: ResearchProps) {
  const [slots, update] = useState<number[]>([]);
  const [material, choose] = useState<MaterialItem>();
  const [dirty, touch] = useState(false);
  const [kind, setKind] = useState('preview');
  const [error, fail] = useState('');
  const { saving, write } = useMutation(auth);
  const requiresLink = kind === 'simulation' || kind === 'video';
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  return <form className="mat-panel lab-new-project" onChange={() => touch(true)}
    data-paper-leave={dirty ? '项目尚未发布，确认放弃？' : undefined}
    onSubmit={e => {
      e.preventDefault();
      if (saving) return;
      const fields = new FormData(e.currentTarget);
      const read = (k: string) => String(fields.get(k) || '').trim();
      const times = slots.map(k => ({ room: read('room'+k), capacity: +read('count'+k),
        startsAt: toISO(read('start'+k)), endsAt: toISO(read('end'+k)) }));
      if (times.some(s => !s.room || !s.startsAt || !s.endsAt || Date.parse(s.startsAt)<=Date.parse(data.serverTime) ||
          s.startsAt >= s.endsAt)) return fail('请核对教室、开始和结束时间。');
      const title = read('title'), body = read('body');
      const url = read('url');
      const expiresAt = read('expires') ? toISO(read('expires')) : undefined;
      if (!title || !body) return fail('请填写标题和项目说明。');
      if (url && !url.startsWith('https://')) return fail('请使用 HTTPS 资源链接。');
      if (expiresAt && Date.parse(expiresAt)<=Date.parse(data.serverTime)) return fail('请设置未来的资源截止时间。');
      if (!window.confirm('向「' + group.name + '」发布「' + title + '」' +
        (slots.length ? '和 ' + slots.length + ' 个预约时段' : '') + '？')) return;
      fail('');
      const groupId = group.id;
      write<Receipt>(endpoint('create'), { groupId, title, body, kind, url, expiresAt, slots: times,
        materialId: material?.id, revision: material?.revision }, result => {
        flushSync(() => touch(false));
        auth.notify('项目已发布');
        go({ page: 'research', groupId, researchTab: 'project', researchId: result.id }, true);
      }, err => fail(errorText(err)));
    }}>
    <strong>新建项目</strong>
    <fieldset className="rs-fields" disabled={saving}>
      <div className="mat-pair">
        <label className="mat-field">项目类型<select value={kind} onChange={e => setKind(e.target.value)}>
          {Object.entries(projects).map(([k,v]) => <option value={k} key={k}>{v}</option>)}
        </select></label>
        <label className="mat-field">项目标题<input name="title" required maxLength={100} /></label>
      </div>
      <label className="mat-field">项目说明<textarea name="body" required rows={5} maxLength={4000} /></label>
      <label className="mat-field">资源链接{!requiresLink && '（选填）'}
        <input name="url" placeholder="https://" type="url" maxLength={1600} required={requiresLink} /></label>
      <Attach auth={auth} group={group} selected={material} choose={m => { choose(m); touch(true); }} />
      <label className="mat-field">资源截止时间（选填，北京时间）<input type="datetime-local" name="expires" /></label>
      <div className="rs-line"><strong>工位预约</strong>
        <button type="button" className="mat-action" disabled={slots.length>=30} onClick={() => {
          update([...slots,(slots.at(-1) || 0)+1]); touch(true);
        }}><Plus size={16} />添加时段</button>
      </div>
      {slots.map((k,i) => <section className="rs-slot" key={k}>
        <div className="rs-line"><small>时段 {i+1} · 北京时间</small>
          <button type="button" className="mat-link" onClick={() => update(slots.filter(n => n !== k))}>移除时段</button>
        </div>
        <div className="mat-pair">
          <label className="mat-field">教室<input name={'room'+k} required maxLength={80} /></label>
          <label className="mat-field">工位数<input name={'count'+k} required type="number" min="1" max="500" /></label>
          <label className="mat-field">开始时间<input type="datetime-local" required name={'start'+k}
            defaultValue={tomorrow(data.serverTime)} /></label>
          <label className="mat-field">结束时间<input type="datetime-local" required name={'end'+k}
            defaultValue={tomorrow(new Date(Date.parse(data.serverTime)+3600000).toISOString())} /></label>
        </div>
      </section>)}
    </fieldset>
    {error && <p className="mat-error" role="alert">{error}</p>}
    <button className="mat-primary" disabled={saving}>发布项目</button>
  </form>;
}

export function useProjectResource({ auth, group, go }: ResearchProps) {
  const [error, fail] = useState('');
  const { write, saving } = useMutation(auth);
  function open(item: Project, external: boolean) {
    fail('');
    write<Resource>(endpoint('resource'), { groupId: group.id, id: item.id }, verified => {
      if (external && verified.url) {
        const link = document.createElement('a');
        link.href = verified.url;
        link.target = '_blank';
        link.rel = 'noreferrer noopener';
        link.click();
      } else if (verified.materialId) go({ page:'material', materialId:verified.materialId, groupId:group.id });
    }, err => fail(accessChanged(err) ? '资源已失效或无法访问。' : errorText(err)));
  }
  return { error, saving, open };
}

export function ResourceLinks(props: ResearchProps & { item: Project }) {
  const { auth, group, item } = props;
  const result = useAcademic<Resource>(auth,endpoint('resource'),{ groupId: group.id, id: item.id });
  const { reload, data } = result;
  useEffect(() => {
    const resume = () => { if (!document.hidden) reload(); };
    document.addEventListener('visibilitychange', resume);
    return () => document.removeEventListener('visibilitychange', resume);
  }, [reload]);
  const { error, saving, open } = useProjectResource(props);
  if (!data) return result.error ? <p className="mat-error" role="alert">资源已失效或无法访问。
    <button className="mat-link" onClick={result.reload}>重新检查</button></p> : <Pending {...result} />;
  return <>
    <div className="mat-actions">
      {data.materialId && <button className="mat-action" disabled={saving} onClick={() => open(item, false)}>
        <Paperclip size={16} />打开预习资料</button>}
      {data.url && <button className="mat-action" disabled={saving} onClick={() => open(item, true)}>
        <ExternalLink size={16} />{item.kind === 'video' ? '观看实验视频' : item.kind === 'simulation' ? '进入仿真' : '打开资源'}
      </button>}
    </div>
    {data.url && <small>外部资源 · {new URL(data.url).hostname}</small>}
    {error && <p role="alert" className="mat-error">{error}</p>}
  </>;
}

export function useProjectBooking({ auth, group, reload }: ResearchProps) {
  const { saving, write } = useMutation(auth);
  const [error, fail] = useState('');
  function book(slot: Project['slots'][number], title?: string, confirmedInDialog = false) {
    const cancel = !!slot.bookingId;
    const label = cancel ? '取消预约' : '预约工位';
    if (saving || slot.closed || (!cancel && !slot.remaining)) return;
    if (!confirmedInDialog && !window.confirm('确认' + label + '？' + (title ? '\n' + title + '\n' : '') + slot.room + ' · ' + stamp(slot.startsAt))) return;
    fail('');
    write(endpoint(cancel ? 'cancel' : 'book'), { groupId: group.id, id: slot.bookingId || slot.id },
      () => { auth.notify(cancel ? '预约已取消' : '预约成功'); reload(); }, err => fail(errorText(err)));
  }
  return { error, saving, book };
}

export function ProjectDetail(props: ResearchProps & { item: Project }) {
  const { group, item, teacher, reload } = props;
  const { error, saving, book } = useProjectBooking(props);
  return <>
    <section className="mat-panel lab-project">
      <small>{projects[item.kind]}</small><strong>{item.title}</strong><p className="mat-text">{item.body}</p>
      {(item.linked || item.attached) && (item.expired ? <p className="mat-error">资源已失效</p> :
        <ResourceLinks {...props} />)}
      {item.expiresAt && <small>资源截止 · {stamp(item.expiresAt)}</small>}
    </section>
    {!!item.slots.length && <section className="mat-panel lab-roster">
      <div className="rs-line"><strong>工位预约</strong>
        <button className="mat-link" disabled={saving} onClick={reload}><RefreshCw size={15} />刷新余位</button></div>
      <small>北京时间</small>
      {item.slots.map(slot => {
        const cancel = !!slot.bookingId;
        const label = cancel ? '取消预约' : '预约工位';
        return <section key={slot.id} className="rs-slot">
          <div className="rs-line"><strong>{slot.room}</strong><small>余 {slot.remaining} / {slot.capacity} 位</small></div>
          <p><CalendarDays size={15} /> {slotTime.formatRange?.(new Date(slot.startsAt), new Date(slot.endsAt))
            ?? `${stamp(slot.startsAt)} 至 ${stamp(slot.endsAt)}`}</p>
          {group.canPublish && !!slot.attendees.length && <details className="rs-files">
            <summary>预约名单 · {slot.attendees.length} 人</summary>
            {slot.attendees.map(name => <p key={name}>{name}</p>)}
          </details>}
          {slot.closed ? <small>{cancel ? '已预约 · ' : ''}预约已截止</small> :
            !teacher && <button className={cancel ? 'mat-action' : 'mat-primary'} disabled={saving || (!cancel && !slot.remaining)}
              onClick={() => book(slot)}>{!cancel && !slot.remaining ? '已满' : label}</button>}
        </section>;
      })}
      {error && <p role="alert" className="mat-error">{error}</p>}
    </section>}
  </>;
}
