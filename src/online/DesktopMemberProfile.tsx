import { Bell, ChevronRight, MessageCircle, Rabbit, X } from 'lucide-react';
import type { Controls } from './auth';
import type { LedgerDto, LedgerRowDto } from './ledger-api';
import { deltaText, names, parts, states, visibleToStudent } from './ledger-utils';
import { Pending } from './StudyTools';
import { useAcademic, type Group, type Navigate, type Route, type Student } from './study';
import './desktop-member-profile.css';

type Props = {
  auth: Controls; go: Navigate; route: Route; group?: Group; student: Student;
  preview?: boolean; onClose?: () => void;
};

function Recent({ row, preview }: { row: LedgerRowDto; preview: boolean }) {
  const live = row.current ?? row;
  const recent = [
    ...live.bonuses.map(b => ({ at: b.createdAt, title: b.title, mark: deltaText(b.delta) })),
    ...live.tasks.map(t => ({
      at: t.submittedAt || '', title: t.title,
      mark: live.values.missingIds.includes(t.recipientId) ? '缺交 0 分' :
        t.returned ? '待重交' : !t.submittedAt ? '待提交' : t.score === null ? '待批阅' :
        t.score + ' 分' + (t.published ? '' : ' · 未发布'),
    })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, preview ? 2 : 3);
  return <section className="pcmp-trail">
    <h3>近期表现</h3>
    {!recent.length && <p>暂无课堂加分和作业记录</p>}
    {recent.map((item, i) => {
      const stamp = item.at && new Date(item.at).toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' });
      return <div key={i}>
        {stamp && <time dateTime={item.at}>{stamp.slice(5, preview ? 10 : 16).replace('-', '.')}</time>}
        <strong title={item.title}>{item.title}</strong><b>{item.mark}</b>
      </div>;
    })}
  </section>;
}

function Breakdown({ row }: { row: LedgerRowDto }) {
  return <table className="pcmp-breakdown">
    <thead><tr><th>项目</th><th>分项成绩</th><th>权重</th><th>折算分</th></tr></thead>
    <tbody>
      {parts.map(k => {
        const score = row.scores[k];
        const percent = row.rule.weights[k];
        return <tr key={k}><th scope="row">{names[k]}</th><td>{score ?? '—'}</td>
          <td>{percent}%</td><td>{score === null ? '—' : Math.round(score * 100) * percent / 10000}</td></tr>;
      })}
    </tbody>
    <tfoot><tr><th colSpan={3}>加权成绩</th><td>{row.scores.total ?? '—'}</td></tr>
      <tr><th colSpan={3}>课堂加分 <small>{visibleToStudent(row) ? '发布时计入' + (row.current && row.current.bonus!==row.bonus ? '，当前 '+deltaText(row.current.bonus) : '') : '计入课堂分项'}</small></th><td>{deltaText(row.bonus)}</td></tr></tfoot>
  </table>;
}

export function DesktopMemberProfile({ auth, go, route, group, student, preview = false, onClose }: Props) {
  const { groupId } = route;
  const { memberId } = student;
  const matched = !!groupId && groupId === group?.id && (preview || memberId === route.memberId);
  // Ask for a single scoped record. Never show the previous selection during a change or failed authorization.
  const ledger = useAcademic<LedgerDto>(auth, '/grades/ledger', { groupId, memberId, metrics: true }, matched);
  const row = matched && ledger.data?.groupId === groupId && ledger.data?.rows.find(r => r.memberId === memberId);
  if (!group || !matched) return null;
  if (!row) return <Pending error={ledger.data ? '成员信息已变化，请刷新。' : ledger.error} reload={ledger.reload}/>;
  const attendance = row.meetings ? row.attended + '/' + row.meetings : '—';
  const focus = [...(row.current ?? row).topics].filter(t => t.errors).sort((a,b) => b.errors - a.errors)[0]?.name || group.name;
  const chat = (followUp?: string) => go({ page: 'messages', groupId, memberId, followUp });
  const score = () => go({ page: 'ledger', groupId, memberId });
  const summary = <div className="pcmp-links">
    <button type="button" onClick={() => chat()}><MessageCircle size={16}/>发私信</button>
    <button type="button" onClick={score}>个人平时分<ChevronRight size={16}/></button>
    {preview && <button type="button" aria-label="成员详情"
      onClick={() => go({ page: 'student', groupId, memberId })}>成员详情<ChevronRight size={16}/></button>}
  </div>;
  return <article className="pc-member-profile" data-preview={preview} data-member={memberId}>
    <header>
      <div className="pcmp-name"><h2>{student.name}</h2><span>{student.number}</span>
        {preview && onClose && <button type="button" aria-label="关闭预览" onClick={onClose}><X size={21}/></button>}
      </div>
      <div className="pcmp-meta">
        <span>教学班　{group.groupName}</span><span>行政班　{student.className || '未设置'}</span>
        {!preview && <><span>专业　{student.major || '未设置'}</span><span>学院　{student.college || '未设置'}</span></>}
      </div>
      {!preview && <><p>{group.name}　·　出勤 {attendance}　·　{states[row.status]}{row.stale && ' · 近期记录已更新'}</p>
        <div className="pcmp-total">综合平时分 <b>{row.scores.total ?? '—'}</b></div></>}
    </header>
    {preview ? <>
      <div className="pcmp-metrics">
        <span><b>{row.scores.total ?? '—'}</b>{visibleToStudent(row) ? '平时总评' : '总评 · ' + states[row.status]}</span>
        <span><b>{attendance}</b>出勤</span>
        <span><b>{deltaText(row.current?.bonus ?? row.bonus)}</b>课堂加分</span>
      </div>
      {row.stale && <p className="pcmp-stale">{visibleToStudent(row) ? '总评保留发布值 · 近期记录已更新' : '近期记录已更新'}</p>}
      <div className="pcmp-bars">{parts.map(k => <div key={k}>
        {names[k]}<span><i style={{ width: (row.scores[k] ?? 0) + '%' }}/></span><b>{row.scores[k] ?? '—'}</b>
      </div>)}</div>
      <Recent row={row} preview/>
      {summary}
    </> : <div className="pcmp-columns">
      <section>
        <div className="pcmp-rules"><h3>成绩构成</h3><button type="button"
          onClick={() => go({ page: 'ledger', groupId, ledgerTab: 'rules' })}>计分规则<ChevronRight size={18}/></button></div>
        <Breakdown row={row}/>
      </section>
      <Recent row={row} preview={false}/>
    </div>}
    <footer>
      {!preview && summary}
      <div className="pcmp-actions">
        <button type="button" onClick={() => chat('请核对一下「' + group.name + '」最近的出勤和作业记录，有疑问可以直接回复我。')}>
          <Bell size={18}/>发送提醒</button>
        <button type="button" onClick={() => go({ page: 'agent', groupId,
          q: '请围绕「' + focus + '」给出三条针对性的复习建议和一道巩固题。' })}><Rabbit size={18}/>问小铃</button>
        <button type="button" onClick={() => chat('关于「' + focus + '」，请用自己的话概括关键条件，再举一个例子说明解题步骤。把过程回复给我吧。')}>
          定向巩固</button>
      </div>
    </footer>
  </article>;
}
