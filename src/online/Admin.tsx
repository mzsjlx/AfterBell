import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, Check, ClipboardList, Copy, GraduationCap, Mail, RefreshCw } from 'lucide-react';
import { requestKey, type Controls, type Member } from './auth';
import './Admin.css';

type Group = { id: string; course: string; name: string; term: string };
type Teacher = { memberId: string; number: string; name: string };
type Assignment = {
  id: string; groupId: string; memberId: string; kind: 'lead' | 'teacher';
  canPublish: boolean; status: 'pending' | 'approved';
};
type Overview = {
  classes: { id: string; name: string; college: string; major: string; size: number }[];
  terms: { id: string; name: string; startsOn: string; endsOn: string }[];
  groups: Group[];
  teachers: Teacher[];
  assignments: Assignment[];
  invitations: { id: string; number: string; role: string; name: string | null; expiresAt: string }[];
};
type Row = { number: string; name: string };
type Preview = { rows: (Row & { line: number; reason: string })[]; valid: boolean; version: string | null };
type Action = <T = { id: string }>(action: string, body: object, done: (value: T) => string) => void;
type Props = { data: Overview; run: Action; busy: boolean };
const tabs = [
  ['teaching', '任教审核', BookOpen],
  ['people', '成员邀请', Mail],
  ['import', '名单导入', ClipboardList],
  ['school', '教务设置', GraduationCap],
] as const;
type Tab = typeof tabs[number][0];

const title = (group: Group) => [group.course, group.name, group.term].join(' · ');
const teacherLabel = (person: Teacher) => person.name + ' · ' + person.number;
function fields(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
}

export function hasSchoolDraft(root: HTMLElement | null) {
  return !!root && [...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    '[data-draft] input, [data-draft] textarea, [data-draft] select[name]'
  )].some(node => node instanceof HTMLInputElement && node.type === 'checkbox' ? node.checked : !!node.value.trim());
}

export function Admin({ auth, member }: { auth: Controls; member: Member }) {
  const [tab, setTab] = useState<Tab>('teaching');
  const [data, setData] = useState<Overview>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const active = useRef<AbortController | null>(null);
  const lastAttempt = useRef<{ request: string; key: string } | null>(null);

  function run<T>(action: string, body: object, done: (value: T) => string) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError('');
    const request = JSON.stringify({ action, body });
    const key = lastAttempt.current?.request === request ? lastAttempt.current.key : requestKey();
    lastAttempt.current = { request, key };
    auth.academic<T>('admin-' + action, body, controller.signal, key).then(async value => {
      if (controller.signal.aborted) return;
      lastAttempt.current = null;
      const message = done(value);
      if (message) auth.notify(message);
      if (action !== 'overview' && action !== 'preview') {
        const next = await auth.academic<Overview>('admin-overview', {}, controller.signal);
        if (!controller.signal.aborted) setData(next);
      }
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '网络不可用，请稍后再试。');
    }).finally(() => {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    });
  }

  function reload() {
    run<Overview>('overview', {}, next => { setData(next); return ''; });
  }
  useEffect(() => {
    reload();
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [member.memberId, member.workspaceId]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!hasSchoolDraft(root.current)) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  function switchTab(next: Tab) {
    if (tab === next) return;
    if (hasSchoolDraft(root.current) && !window.confirm('输入尚未提交，确认放弃并切换？')) return;
    setError('');
    lastAttempt.current = null;
    setTab(next);
  }

  const props = data ? { data, run, busy } : null;
  return <div className="school-admin" ref={root} aria-busy={busy}>
    <div className="school-subtitle">
      <strong>{member.workspaceName}</strong>
      <button type="button" className="school-minor" disabled={busy} onClick={reload}><RefreshCw size={15} />刷新</button>
    </div>
    <nav aria-label="学校管理选项">
      {tabs.map(([key, label, Icon]) => <button key={key} type="button" aria-pressed={tab === key}
        onClick={() => switchTab(key)} disabled={busy}><Icon size={17} />{label}</button>)}
    </nav>
    {error && <div role="alert" className="school-alert">{error}</div>}
    {!data && busy && <p>正在读取学校数据…</p>}
    {props && tab === 'teaching' && <Teaching {...props} />}
    {props && tab === 'people' && <People {...props} />}
    {props && tab === 'import' && <Import {...props} />}
    {props && tab === 'school' && <School {...props} />}
  </div>;
}

function Teaching({ data, run, busy }: Props) {
  const [groupId, chooseGroup] = useState('');
  const [replaceId, replace] = useState('');
  const grant = useRef<HTMLFormElement>(null);
  const discardGrant = () => !hasSchoolDraft(grant.current) ||
    window.confirm('任教安排尚未提交，确认放弃？');
  const group = data.groups.find(g => g.id === groupId) ?? data.groups[0];
  const byGroup = data.assignments.filter(a => a.groupId === group?.id);
  const teacher = (id: string) => {
    const person = data.teachers.find(t => t.memberId === id);
    return person ? teacherLabel(person) : '成员身份已失效';
  };
  const pending = data.assignments.filter(a => a.status === 'pending');
  const current = byGroup.filter(a => a.status === 'approved');
  const available = data.teachers.filter(t => !byGroup.some(a => a.memberId === t.memberId));
  function review(a: Assignment, status: 'approved' | 'rejected' | 'revoked', canPublish: boolean, label: string) {
    const course = data.groups.find(g => g.id === a.groupId);
    if (!course || !discardGrant() || !window.confirm(label + '？\n' + teacher(a.memberId) + '\n' + title(course))) return;
    run('review', { id: a.id, status, canPublish }, () => {
      grant.current?.reset();
      replace('');
      return '任教关系已更新';
    });
  }

  return <>
    <section className="school-panel">
      <h3>待审核 · {pending.length}</h3>
      {!pending.length ? <p>暂无任教申请</p> : <ul className="school-list">
        {pending.map(a => {
          const course = data.groups.find(g => g.id === a.groupId);
          return <li key={a.id}>
            <div>{teacher(a.memberId)}<small>{course && title(course)}</small></div>
            <div className="school-subtitle">
              <button type="button" disabled={busy} className="school-alert"
                onClick={() => review(a, 'rejected', false, '拒绝任教申请')}>拒绝</button>
              <button type="button" disabled={busy}
                onClick={() => review(a, 'approved', false, '批准任教，暂不开通发放权')}>批准任教</button>
            </div>
          </li>;
        })}
      </ul>}
    </section>
    <section className="school-panel">
      <h3>任教安排</h3>
      {!group ? <p>暂无教学班</p> : <>
        <label>教学班<select disabled={busy} value={group.id} onChange={event => {
          if (discardGrant()) { chooseGroup(event.target.value); replace(''); }
        }}>
          {data.groups.map(g => <option key={g.id} value={g.id}>{title(g)}</option>)}
        </select></label>
        {!current.length ? <p>暂无已批准的教师</p> : <ul className="school-list">
          {current.map(a => <li key={a.id}>
            <div>{teacher(a.memberId)}<small>{a.kind === 'lead' ? '课程负责人' : '授课教师'} · {a.canPublish ? '可发放' : '无发放权'}</small></div>
            <div className="school-subtitle">
              <button type="button" disabled={busy} onClick={() => review(a, 'approved', !a.canPublish,
                a.canPublish ? '收回发放权' : '授予发放权')}>{a.canPublish ? '收回发放权' : '授予发放权'}</button>
              <button type="button" disabled={busy || !available.length} onClick={() => { if (a.id !== replaceId && discardGrant()) replace(a.id); }}>换教师</button>
              <button type="button" className="school-alert" disabled={busy}
                onClick={() => review(a, 'revoked', false, '撤销任教')}>撤销任教</button>
            </div>
          </li>)}
        </ul>}
        {available.length > 0 && <form ref={grant} data-draft className="school-grant" key={group.id + replaceId} onSubmit={event => {
          const form = event.currentTarget;
          const { memberId, canPublish } = fields(event);
          const target = teacher(String(memberId));
          const subject = current.find(a => a.id === replaceId);
          const prompt = subject ? '替换 ' + teacher(subject.memberId) + ' 为 ' + target : '指定 ' + target + ' 任教';
          if (!window.confirm(prompt + '？\n' + title(group) + (canPublish ? '\n同时授予发放权' : ''))) return;
          run('assign', { groupId: group.id, memberId, canPublish: !!canPublish, replaceId: replaceId || undefined }, () => {
            form.reset();
            replace('');
            return '任教安排已保存';
          });
        }}>
          <label>{replaceId ? '接任教师' : '新增教师'}
            <select disabled={busy} required name="memberId" defaultValue=""><option value="">选择本校教师</option>
              {available.map(t => <option key={t.memberId} value={t.memberId}>{teacherLabel(t)}</option>)}
            </select>
          </label>
          <label className="school-check"><input disabled={busy} type="checkbox" name="canPublish" />授予该班发放权</label>
          <button className="primary" disabled={busy}>{replaceId ? '确认换教师' : '指定任教'}</button>
          {replaceId && <button className="school-minor" type="button" disabled={busy} onClick={() => { if (discardGrant()) replace(''); }}>取消替换</button>}
        </form>}
      </>}
    </section>
  </>;
}

function People({ data, run, busy }: Props) {
  const [role, chooseRole] = useState('student');
  const [issued, setIssued] = useState<{ id: string; invite: string }>();
  const [copied, setCopied] = useState(false);
  return <>
    <form data-draft className="school-panel" method="post" onSubmit={event => {
      const form = event.currentTarget;
      const body = fields(event);
      run<{ id: string; invite: string }>('invite', { ...body, role }, result => {
        form.reset();
        setIssued(result);
        setCopied(false);
        return '邀请已生成';
      });
    }}>
      <h3>邀请加入学校</h3>
      <div className="school-grid">
        <label>身份<select disabled={busy} value={role} onChange={event => chooseRole(event.target.value)}>
          <option value="student">学生</option><option value="teacher">教师</option>
        </select></label>
        <label>姓名<input disabled={busy} autoComplete="off" name="name" required maxLength={60} /></label>
        <label>{role === 'student' ? '学号' : '工号'}
          <input disabled={busy} autoComplete="off" name="number" required maxLength={40} pattern="[A-Za-z0-9_\-]+" />
        </label>
        {role === 'student' && <label>行政班<select disabled={busy} name="classId">
          <option value="">暂不分班</option>
          {data.classes.map(c => <option key={c.id} value={c.id}>{c.major} · {c.name}</option>)}
        </select></label>}
      </div>
      <button type="submit" className="primary" disabled={busy}>生成邀请</button>
      {issued && <div className="school-note">
        <strong>邀请码仅显示一次 · 24 小时有效</strong>
        <code>{issued.invite}</code>
        <button className="school-minor" type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(issued.invite); setCopied(true); }
          catch { window.getSelection()?.selectAllChildren(document.querySelector('.school-note code')!); }
        }}>
          {copied ? <><Check size={17} />已复制</> : <><Copy size={17} />复制邀请码</>}
        </button>
      </div>}
    </form>
    <section className="school-panel">
      <h3>待使用 · {data.invitations.length}</h3>
      {!data.invitations.length ? <p>暂无有效邀请</p> : <ul className="school-list">
        {data.invitations.map(item => <li key={item.id}>
          <div>{item.name || (item.role === 'teacher' ? '教师' : '学生')} · {item.number}
            <small>{item.role === 'teacher' ? '教师' : '学生'} · {new Date(item.expiresAt).toLocaleString('zh-CN')} 到期</small>
          </div>
          <button type="button" disabled={busy} className="school-alert" onClick={() => {
            if (window.confirm('确认撤销编号 ' + item.number + ' 的邀请？')) run('revoke', { id: item.id }, () => {
              if (issued?.id === item.id) setIssued(undefined);
              return '邀请已撤销';
            });
          }}>撤销邀请</button>
        </li>)}
      </ul>}
    </section>
  </>;
}

function Import({ data, run, busy }: Props) {
  const [groupId, select] = useState('');
  const [raw, change] = useState('');
  const [preview, show] = useState<Preview>();
  const [problem, warn] = useState('');
  const readId = useRef(0);
  const [reading, setReading] = useState(false);
  const group = data.groups.find(g => g.id === groupId) ?? data.groups[0];

  function check() {
    const lines = raw.replace(/^\uFEFF/, '').split(/\r?\n/);
    while (lines.length && !lines.at(-1)?.trim()) lines.pop();
    if (!lines.length || lines.length > 200) return warn('每次可导入 1 至 200 行。');
    const rows: Row[] = [];
    for (const [index, line] of lines.entries()) {
      const values = line.split(/[,，\t]/).map(v => v.trim());
      if (values.length !== 2 || values.some(value => value.length > 100)) {
        return warn('第 ' + (index + 1) + ' 行格式有误，请用逗号或制表符分隔学号与姓名。');
      }
      rows.push({ number: values[0], name: values[1] });
    }
    run<Preview>('preview', { groupId: group.id, rows }, result => {
      show(result);
      return '';
    });
  }
  return <section data-draft className="school-panel">
    <h3>导入本校学生</h3>
    {!group ? <p>请先创建教学班。</p> : <>
      <label>教学班<select value={group.id} onChange={event => {
        select(event.target.value); show(undefined);
      }} disabled={busy || reading}>
        {data.groups.map(g => <option key={g.id} value={g.id}>{title(g)}</option>)}
      </select></label>
      <label>学号与姓名 · 最多 200 行
        <textarea rows={6} maxLength={22000} disabled={busy} value={raw} placeholder="每行填写学号,姓名，或从表格粘贴两列"
          onChange={event => { readId.current++; setReading(false); change(event.target.value); show(undefined); warn(''); }} />
      </label>
      <label>从文件读取 · UTF-8，无表头
        <input type="file" accept=".csv,.txt,.tsv" disabled={busy} onChange={async event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          const id = ++readId.current;
          show(undefined);
          setReading(true);
          try {
            if (file.size > 64000) return warn('单次文件请控制在 64 KB 以内。');
            const text = await file.text();
            if (readId.current === id) { change(text); warn(''); }
          } catch {
            if (readId.current === id) warn('读取失败，请重新选择文件。');
          } finally {
            if (readId.current === id) setReading(false);
          }
        }} />
      </label>
      {problem && <p role="alert" className="school-alert">{problem}</p>}
      <button type="button" className="primary" disabled={busy || reading || !!problem || !raw.trim()} onClick={check}>{reading ? '读取中…' : '预览名单'}</button>
      {preview && <>
        <h3>{preview.valid ? '可导入 ' + preview.rows.length + ' 人' :
          preview.rows.filter(r => r.reason).length + ' 行需要处理'}</h3>
        <ol className="school-list">
          {preview.rows.map(row => <li key={row.line}>
            <span>第 {row.line} 行 · {row.number} · {row.name}</span>
            {row.reason ? <span className="school-alert">{row.reason}</span> : <Check size={18} aria-label="通过" />}
          </li>)}
        </ol>
        <button type="button" className="primary" disabled={!preview.valid || busy} onClick={() => {
          const rows = preview.rows.map(({ number, name }) => ({ number, name }));
          run<{ imported: number }>('import', { groupId: group.id, version: preview.version, rows }, result => {
            change(''); show(undefined);
            return '已导入 ' + result.imported + ' 名学生';
          });
        }}>确认导入</button>
        <button type="button" disabled={busy} className="school-minor" onClick={() => {
          show(undefined); change(''); warn('');
        }}>取消导入</button>
      </>}
    </>}
  </section>;
}

function School({ data, run, busy }: Props) {
  function save(event: FormEvent<HTMLFormElement>, action: string) {
    const form = event.currentTarget;
    const params = fields(event);
    run(action, params, () => { form.reset(); return '已保存'; });
  }
  return <>
    <section className="school-panel">
      <h3>院系与行政班</h3>
      <form data-draft className="school-admin" method="post" onSubmit={event => save(event, 'class')}>
        <div className="school-grid">
          <label>学院<input disabled={busy} name="college" required maxLength={60} list="admin-colleges" /></label>
          <label>专业<input disabled={busy} name="major" required maxLength={60} list="admin-majors" /></label>
        </div>
        <datalist id="admin-colleges">{[...new Set(data.classes.map(c => c.college))].map(value => <option key={value}>{value}</option>)}</datalist>
        <datalist id="admin-majors">{[...new Set(data.classes.map(c => c.major))].map(value => <option key={value}>{value}</option>)}</datalist>
        <label>行政班名称<input disabled={busy} name="name" required maxLength={60} /></label>
        <button type="submit" className="primary" disabled={busy}>创建行政班</button>
      </form>
      <ul className="school-list">{data.classes.map(c => <li key={c.id}>
        <div>{c.name}<small>{c.college} · {c.major}</small></div>{c.size} 人
      </li>)}</ul>
    </section>
    <section className="school-panel">
      <h3>学期</h3>
      <form data-draft className="school-admin" method="post" onSubmit={event => save(event, 'term')}>
        <label>学期名称<input disabled={busy} name="name" required maxLength={60} /></label>
        <div className="school-grid">
          <label>开始日期<input disabled={busy} name="startsOn" required type="date" /></label>
          <label>结束日期<input disabled={busy} name="endsOn" required type="date" /></label>
        </div>
        <button type="submit" className="primary" disabled={busy}>创建学期</button>
      </form>
      <ul className="school-list">{data.terms.map(term => <li key={term.id}>
        {term.name}<small>{term.startsOn} 至 {term.endsOn}</small>
      </li>)}</ul>
    </section>
  </>;
}
