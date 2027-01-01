import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronLeft, RefreshCw, Send } from 'lucide-react';
import { RequestFailure, type Controls, type User } from './auth';
import { DesktopDirectApproval } from './DesktopMessageCompose';
import type { components } from './generated/api';
import { stamp } from './MaterialTools';
import type { PaperCatalog } from './paper-api';
import { PAGE_SIZE, Pending } from './StudyTools';
import { errorText, type Navigate, type Roster, type Student, useAcademic, useMutation } from './study';
import { tomorrow, toISO } from './teacher-paper';
import './agent-approval.css';
import './desktop-agent-execute.css';

type Receipt = components['schemas']['ApprovalReceiptDto'];
type Kind = 'paper' | 'notice' | 'direct';
type Target = { groupId: string; dueAt: string };
type Props = {
  auth: Controls; groupId: string; versionId?: string; go: Navigate; initialTargets?: Target[]; kind?: Kind;
  desktopSender?:User;
};
const modes = { paper: '发放作业', notice: '班级通知', direct: '定向私信' };
const sent = { paper: '作业已发放', notice: '班级通知已发送', direct: '私信已发送' };
const path = (name:string) => '/agent/approval-' + name;
const localTime = (value:string) => {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time + 8 * 3600000).toISOString().slice(0, 19) : '';
};

// Uncertain delivery must be resolved with a read before allowing another write.
function CheckReceipt({ auth, approvalId, receive }: {
  auth: Controls; approvalId: string; receive: (result: Receipt) => void;
}) {
  const result = useAcademic<Receipt>(auth, path('receipt'), { approvalId });
  useEffect(() => { if (result.data) receive(result.data); }, [receive, result.data]);
  return <div role="status">{result.error ? <>
    回执暂不可用，先不要重新发送。
    <button className="mat-link" type="button" onClick={result.reload}><RefreshCw size={16} />查询回执</button>
  </> : '正在核对操作回执…'}</div>;
}

// The same school can have several students with the same name. Keep the
// number visible during selection and approval without storing it in receipts.
function Recipients({ auth, groupId, selected, select }: {
  auth: Controls; groupId: string; selected: Student[]; select: (list: Student[]) => void;
}) {
  const [query, search] = useState('');
  const [q, apply] = useState('');
  const [offset, page] = useState(0);
  const result = useAcademic<Roster>(auth,'members',{groupId,limit:PAGE_SIZE,offset,q});
  const {data} = result;
  const find = () => { page(0); apply(query.trim()); };
  return <>
    <div className="mat-actions aa-find">
      <input type="search" aria-label="搜索姓名或学号" placeholder="搜索姓名或学号" maxLength={80}
        value={query} onChange={e=>search(e.target.value)}
        onKeyDown={e=>{if (e.key==='Enter' && !e.nativeEvent.isComposing) find();}} />
      <button type="button" className="mat-link" onClick={find}>搜索学生</button>
      <small>已选 {selected.length} 人 · 逐人私信</small>
    </div>
    {!data ? <Pending {...result} /> : <>
      <div className="aa-people">
        {!data.items.length && <small>没有匹配的学生</small>}
        {data.items.map(p => <label key={p.memberId}>
          <input type="checkbox" aria-label={'选择学生 ' + p.name} checked={selected.some(s=>s.memberId===p.memberId)}
            onChange={e=>select(e.target.checked ? [...selected,p] : selected.filter(s=>s.memberId!==p.memberId))} />
          {p.name}<small>{p.number}</small></label>)}
      </div>
      {(offset>0 || data.total>PAGE_SIZE) && <div className="mat-actions">
        <button type="button" className="mat-link" disabled={!offset}
          onClick={()=>page(offset-PAGE_SIZE)}>上一页</button>
        <span>{offset/PAGE_SIZE+1} / {Math.ceil(data.total/PAGE_SIZE)}</span>
        <button type="button" className="mat-link" disabled={offset+PAGE_SIZE>=data.total}
          onClick={()=>page(offset+PAGE_SIZE)}>下一页</button>
      </div>}
    </>}
  </>;
}

function Form({ auth, groupId, versionId, initialTargets, go, catalog, kind, refresh, mode, desktopSender, body, edit }: Props & {
  catalog: PaperCatalog; kind: Kind; refresh: () => void; mode: (kind:Kind)=>void;
  body: string; edit: (body: string) => void;
}) {
  const groups = catalog.groups.filter(g => g.canPublish);
  const drafts = catalog.papers.filter(p => !p.assignmentId);
  const [version, choose] = useState(versionId ?? '');
  const [dates, change] = useState<Record<string,string>>(() =>
    initialTargets?.length ? Object.fromEntries(initialTargets.map(t => [t.groupId,localTime(t.dueAt)])) :
      groupId ? { [groupId]: tomorrow(catalog.serverTime) } : {});
  const [members, select] = useState<Student[]>([]);
  const [result, set] = useState<Receipt>();
  const [checking, check] = useState(false);
  const [error, report] = useState('');
  const { saving, write } = useMutation(auth);
  const current = drafts.find(p => p.versionId === version);
  const groupName = (id:string) => {
    const g=groups.find(item=>item.id === id);
    return g ? g.course + ' · ' + g.name : '';
  };
  const targets = Object.entries(dates).map(([groupId, due]) => ({ groupId, dueAt: toISO(due) }));
  const unavailable = targets.some(t => !groupName(t.groupId));
  const payload = kind === 'paper' ? { kind, versionId: version, targets } :
    { kind, groupId, body: body.trim(), ...(kind === 'direct' && { memberIds: members.map(p=>p.memberId) }) };
  const ready = kind === 'paper' ? !!current && targets.length && !unavailable && targets.every(t =>
    t.dueAt && Date.parse(t.dueAt) > Date.parse(catalog.serverTime)) :
    !!groupName(groupId) && !!body.trim() && (kind === 'notice' || !!members.length);
  const complete = result?.status === 'completed';
  // A matching head count alone is insufficient. Confirm the exact student
  // identities, or the paper revision and each class's own deadline.
  function matchesPreview(preview:Receipt) {
    if (preview.kind !== kind) return false;
    if (kind === 'paper') {
      return preview.versionId === version && preview.revision === current?.revision &&
        preview.targets.length === targets.length && targets.every(t => preview.targets.some(r =>
          r.groupId === t.groupId && r.dueAt && Date.parse(r.dueAt) === Date.parse(t.dueAt)));
    }
    const [target] = preview.targets;
    if (preview.targets.length !== 1 || target.groupId !== groupId || target.count !== preview.total) return false;
    if (kind === 'notice') return true;
    const ids = new Set(preview.memberIds);
    return preview.total === members.length && preview.memberIds?.length === members.length &&
      members.every(m => ids.has(m.memberId));
  }
  const matches = !result || complete || matchesPreview(result);
  function receive(data:Receipt) {
    check(false);
    set(data.status === 'invalid' ? undefined : data);
    report(data.status === 'invalid' ? '原确认已失效，请重新预览。' :
      checking && data.status === 'pending' ? '暂未执行，可按原内容再次确认。' : '');
  }
  function send() {
    if (checking || saving || complete || !ready || !matches) return;
    report('');
    const input = result ? { ...payload, approvalId: result.approvalId, confirmed: true } : payload;
    void write<Receipt>(path(result ? 'confirm' : 'preview'), input, receive, e => {
      if (result && (!(e instanceof RequestFailure) || !e.status || e.status >= 500 || e.status === 408)) {
        check(true);
        return;
      }
      if (e instanceof RequestFailure && e.status && e.status < 500) set(undefined);
      report(errorText(e));
    });
  }
  function chooseGroup(id:string, checked:boolean) {
    const next = { ...dates };
    if (checked) next[id] = tomorrow(catalog.serverTime);
    else delete next[id];
    change(next);
  }
  const warning=checking || saving ? '正在核对执行结果，离开后请先查收件记录或发放详情。确认离开？' :
    result && !complete ? '预览尚未确认，离开后需要重新核对。确认离开？' : undefined;
  if (desktopSender && kind==='direct' && result && !complete) {
    return <div data-paper-leave={warning}><DesktopDirectApproval group={groupName(groupId)} sender={desktopSender} message={body.trim()}
      members={members.map(m=>({id:m.memberId,name:m.name,number:m.number}))}
      back={()=>{ set(undefined); report(''); }} disabled={checking || saving}
      note={'请在 '+stamp(result.expiresAt)+' 前确认'}
      warning={!matches?<p role="alert">接收范围已变更，请重新选择。</p>:error?<p role="alert">{error}</p>:null}
      action={checking?<CheckReceipt auth={auth} approvalId={result.approvalId} receive={receive}/>:
        <button type="button" className="pmc-primary" aria-label="确认发送"
          disabled={saving || !ready || !matches} onClick={send}>{saving?'核对中…':'分别发送'}<Send/></button>}/></div>;
  }
  return <>
    <div className="mat-tabs" role="group" aria-label="选择操作" data-paper-leave={warning}>
      {(Object.keys(modes) as Kind[]).map(k => <button key={k} type="button" disabled={saving || checking}
        aria-pressed={kind===k} onClick={()=>mode(k)}>{modes[k]}</button>)}
    </div>
    {result ? <>
      {complete ? <strong className="mat-label aa-summary" role="status"><CheckCircle2 size={18} />{sent[kind]}</strong> :
        <strong className="aa-summary">核对{modes[kind]} · {result.total} 人</strong>}
      {kind === 'paper' && <p>{current?.title} · 第 {result.revision} 版 · {current?.count} 题</p>}
      {result.targets.map(t => <div className="aa-item aa-destination" key={t.groupId}>
        <strong>{groupName(t.groupId)} · {t.count} 人</strong>
        {t.dueAt && <small>截止 {localTime(t.dueAt).replace('T',' ')}（北京时间）</small>}
      </div>)}
      {kind === 'direct' && <p>分别私信给 {members.map(p=>p.name+'（'+p.number+'）').join('、')}</p>}
      {kind !== 'paper' && <p className="mat-text">{body.trim()}</p>}
      {!complete && <small className="aa-expires">请在 {stamp(result.expiresAt)} 前确认</small>}
    </> : <fieldset disabled={saving}>
      {kind === 'paper' ? <>
        <label className="mat-field">试卷版本
          <select aria-label="选择试卷版本" value={version} onChange={e => choose(e.target.value)}>
            <option value="">{drafts.length ? '选择未发放的试卷' : '暂无未发放的试卷'}</option>
            {drafts.map(p => <option key={p.versionId} value={p.versionId}>
              {p.title} · 第 {p.revision} 版 · {p.count} 题
            </option>)}
          </select>
        </label>
        {version && !current && <p role="alert">原版本已更新或已发放，请重新选择。</p>}
        {current && <button type="button" className="mat-link" onClick={() =>
          go({page:'compose',paperId:current.paperId,groupId})}>审阅题目与答案</button>}
        <strong>班级与截止时间 · 北京时间</strong>
        {unavailable && <button type="button" className="mat-link" onClick={() =>
          change(Object.fromEntries(Object.entries(dates).filter(([id])=>groupName(id))))}>
          移除已无权限的班级</button>}
        {groups.map(g => <div className="aa-item aa-class" key={g.id}>
          <label><input type="checkbox" aria-label={'选择班级 ' + g.name} checked={g.id in dates}
            onChange={e => chooseGroup(g.id,e.target.checked)} />{groupName(g.id)}</label>
          {g.id in dates && <input type="datetime-local" step="1" aria-label={'截止时间 ' + g.name}
            value={dates[g.id]} onChange={e => change({...dates,[g.id]:e.target.value})} />}
        </div>)}
      </> : <>
        <strong className="aa-group">{groupName(groupId) || '请选择有发布权的教学班'}</strong>
        {kind === 'direct' && !!groupName(groupId) &&
          <Recipients auth={auth} groupId={groupId} selected={members} select={select} />}
        <label className="mat-field">消息正文<textarea rows={5} maxLength={2000} value={body}
          data-edited={!!body && !complete} aria-label="消息正文" onChange={e=>edit(e.target.value)} /></label>
      </>}
    </fieldset>}
    {!matches && <p className="mat-error" role="alert">预览与所选内容不一致，请返回修改并重新预览。</p>}
    {error && <p className="mat-error" role="alert">{error}</p>}
    {checking && result ? <CheckReceipt auth={auth} approvalId={result.approvalId} receive={receive} /> :
      <div className="mat-actions aa-actions">
        {complete ? <>
          <button type="button" className="mat-link" onClick={()=>{edit('');refresh();}}>新操作</button>
          <button type="button" className="mat-primary" onClick={() => result.assignmentId ?
            go({page:'issued',assignmentId:result.assignmentId}) : go({page:'messages'})}>
            {result.assignmentId ? '查看发放详情' : '查看消息'}</button>
        </> : <>
          {result ? <button type="button" className="mat-link" disabled={saving}
            onClick={()=>{ set(undefined); report(''); }}><ChevronLeft size={16} />返回修改</button> :
            <button type="button" className="mat-link" disabled={saving} onClick={refresh}>
              <RefreshCw size={16} />更新范围</button>}
          <button type="button" className="mat-primary" disabled={!ready || saving || !matches} onClick={send}>
            <Send size={16} />{saving ? '核对中…' : !result ? '预览操作' : kind==='paper' ? '确认发放' : '确认发送'}
          </button>
        </>}
      </div>}
  </>;
}

function Actions(props:Props) {
  const [kind, choose] = useState<Kind>(props.kind ?? 'paper');
  // Updating the permissible audience clears the selection, not the text.
  // A new action or class still starts with a blank draft.
  const [body, edit] = useState('');
  const catalog = useAcademic<PaperCatalog>(props.auth,'/papers/catalog',{});
  if (!catalog.data) return <Pending {...catalog} />;
  return <section className="mat-body mat-panel agent-approval">
    <Form key={kind} {...props} kind={kind} body={body} edit={edit} catalog={catalog.data}
      mode={next=>{if (next!==kind) {edit('');choose(next);}}}
      refresh={catalog.reload} />
  </section>;
}

export function AgentApproval(props:Props) {
  return <Actions {...props} key={JSON.stringify([props.groupId,props.versionId,props.initialTargets,props.kind])} />;
}
