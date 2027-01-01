import { useState, type ReactNode } from 'react';
import { ChevronDown, History } from 'lucide-react';
import type { Controls } from './auth';
import { errorText, useMutation } from './study';
import type { LedgerDto, LedgerRowDto, LedgerSourceDto, LedgerTopicDto } from './ledger-api';
import {
  deltaText, displayScore, estimate, gradeInput, groupOf, names, parts, project,
  ruleName, states, visibleToStudent, weightLine,
} from './ledger-utils';

type Props = { auth: Controls; book: LedgerDto; reload: () => void };
const date = (value: string) => new Date(value).toLocaleString('zh-CN', {
  timeZone: 'Asia/Shanghai', dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23',
});

export function Rules({ auth, book, reload, desktop, preferences }: Props & {desktop?:boolean; preferences?:ReactNode}) {
  const { rule, groupId, token, canEdit } = book;
  const [values, setValues] = useState(() => parts.map(k => String(rule.weights[k])));
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');
  const { saving, write } = useMutation(auth);
  const weights = { ...rule.weights };
  parts.forEach((k, i) => { weights[k] = Number(values[i]); });
  const sum = parts.reduce((total, k) => total + weights[k], 0);
  const valid = values.every(n => n.trim() && Number.isInteger(+n) && +n >= 0 && +n <= 100) && sum === 100;
  const changed = parts.some((k, i) => String(rule.weights[k]) !== values[i]);
  const sample = project({ classroom: 92, homework: 95, test: 80, exam: 88 }, weights);
  return <><form className="mat-panel" aria-busy={saving} data-paper-leave={changed || checked ? '规则尚未保存，确定离开？' : undefined}
    onSubmit={event => {
      event.preventDefault();
      if (!valid || !canEdit || !checked || saving) return;
      if (desktop && event.currentTarget.parentElement?.querySelector('.pgr-assist [data-paper-leave]')) {
        setError('请先保存助教偏好，再确认规则。');
        return;
      }
      if (!window.confirm('为' + groupOf(book)?.name + '确认本次权重？已发布成绩保留原规则。')) return;
      setError('');
      write('/grades/rule', { groupId, token, weights, confirmed: true }, () => {
        auth.notify('已确认本班计分规则'); reload();
      }, e => setError(errorText(e)));
    }}>
    <div className="lg-line"><strong>计分规则</strong><small>{ruleName(rule.revision)}</small></div>
    {desktop && <div className="pgr-rulebar">
      <div>{parts.map(key=><span key={key} data-part={key} style={{width:Math.max(0,Math.min(100,weights[key]))+'%'}}/>)}</div>
      <b>合计 {sum}%</b>
    </div>}
    <fieldset className="lg-parts" disabled={!canEdit || saving}>
      {parts.map((key, index) => <label key={key} className="mat-field" data-part={key}>
        {desktop ? <><span>{['课堂表现与出勤','课后作业','随堂与章节测试','阶段综合考试'][index]}</span>
          <input type="range" min="0" max="100" step="1" value={weights[key]} aria-label={names[key]+'比例滑块'}
            onChange={event=>{setChecked(false);setError('');setValues(values.map((v,i)=>i===index?event.target.value:v));}}/>
          </> : names[key]+'（%）'}
        <input type="number" min="0" max="100" inputMode="numeric" required aria-label={names[key] + '权重'}
          value={values[index]} onChange={event => {
            setChecked(false); setError('');
            setValues(values.map((n, i) => i === index ? event.target.value : n));
          }} />{desktop && <span>%</span>}
      </label>)}
    </fieldset>
    {!valid && <p className="mat-error" role="alert">权重需为整数，合计 100%。当前 {sum}%</p>}
    <section className="lg-sample">
      <small>核算样表 · 课堂 90 分，加 2 分</small>
      <b>{valid ? displayScore(sample.total) : '—'}</b>
      <p>{parts.map(k => sample[k] + ' × ' + weights[k] + '%').join(' ＋ ')}</p>
    </section>
    <ul className="lg-guide">
      <li>课堂加分和撤销计入课堂项，最低 0 分，最高 100 分。</li>
      <li>作业按各卷百分制均分。订正只计最终成绩，获批补交不扣分。</li>
      <li>逾期未交须逐人确认才计零分。缺考暂留空，待核后再计分。</li>
      <li>各卷、作业均分和总评四舍五入至两位小数。已发布成绩沿用原规则。</li>
    </ul>
    {canEdit && <>
      <label className="ia-check"><input type="checkbox" checked={checked} disabled={!valid || saving}
        onChange={event => setChecked(event.target.checked)} />已核对样表和计分规则</label>
      {error && <p role="alert" className="mat-error">{error}</p>}
      <button className="mat-action mat-primary" type="submit" disabled={!checked || !valid || saving ||
        (rule.revision > 0 && !changed)}>确认规则</button>
    </>}
  </form>
  {desktop && <fieldset className="pgr-assist" disabled={saving}>{preferences}</fieldset>}
  </>;
}

export function Topics({ topics, filtered, chapter }: { topics: LedgerTopicDto[]; filtered?: boolean; chapter?: boolean }) {
  const [count, setCount] = useState(12);
  const label = chapter ? '章节' : '知识点';
  return <section className="mat-panel">
    <div className="lg-line"><strong>{label}分析</strong><small>{filtered && '当前筛选 · '}{topics.length} 项</small></div>
    {!topics.length ? <small>暂无带{label}的评分记录</small> : <>
      <small>按失分次数排序，条形长度表示平均得分率。</small>
      {topics.slice(0, count).map(item => <div className="lg-topic" key={item.name}>
        <div className="lg-line"><b>{item.name}</b><span>{item.percent}%</span></div>
        <progress aria-label={(chapter ? '章节 ' : '') + item.name + '得分率'} max={100} value={item.percent} />
        <small>{item.count} 条作答 · 失分 {item.errors} 次</small>
      </div>)}
      {count < topics.length && <button type="button" className="mat-action" onClick={() => setCount(count + 12)}>更多{label}</button>}
    </>}
  </section>;
}

const manual = ['classroom', 'test', 'exam'] as const;

export function Editor({ auth, book, row, reload }: Props & { row: LedgerRowDto }) {
  const { saving, write } = useMutation(auth);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const correcting = visibleToStudent(row);
  const source = { ...row, ...row.current };
  const original = source.values;
  const [marks, setMarks] = useState(() => ({
    classroom: String(original.classroom ?? ''), test: String(original.test ?? ''), exam: String(original.exam ?? ''),
  }));
  const [missing, setMissing] = useState(() => new Set(source.tasks.filter(t =>
    t.canMarkMissing && original.missingIds.includes(t.recipientId)).map(t => t.recipientId)));
  const changed = reason || manual.some(k => marks[k] !== String(original[k] ?? '')) ||
    original.missingIds.length !== missing.size || original.missingIds.some(id => !missing.has(id));
  const projected = estimate(source, marks, missing);
  const invalid = manual.some(k => marks[k] !== '' && gradeInput(marks[k]) === null);
  const waiting = row.rule.weights.homework > 0 && source.tasks.some(t => t.score === null && !missing.has(t.recipientId));
  const blocked = !row.rule.revision ? '请先在班级台账确认计分规则。' : waiting ?
    '仍有作业待提交或待核分，请先核对。' : projected.total === null ? '请补齐计入总评的分项。' : '';
  const permitted = !invalid && !saving && !blocked;
  function save(status: 'provisional'|'confirmed'|'corrected') {
    if (saving || invalid || (status !== 'provisional' && blocked)) return;
    if (status !== 'provisional' && !window.confirm(row.name + '（' + row.number + '）总评 ' +
      displayScore(projected.total) + ' 分，' + (correcting ? '确认更正并发布？' : '确认成绩？'))) return;
    const values = { classroom: gradeInput(marks.classroom), test: gradeInput(marks.test),
      exam: gradeInput(marks.exam), missingIds: [...missing] };
    setError('');
    write('/grades/record', {
      groupId: book.groupId, token: book.token, status, memberId: row.memberId, values, reason: reason.trim(),
    }, () => { auth.notify('成绩' + states[status]); reload(); }, e => setError(errorText(e)));
  }
  return <section className="mat-panel" data-paper-leave={changed ? '成绩更改尚未保存，确定离开？' : undefined}>
    <div className="lg-line"><strong>{correcting ? '更正成绩' : '分项录入'}</strong>
      <small>{ruleName(row.rule.revision)}</small></div>
    <fieldset className="lg-marks" disabled={saving}>
      {manual.map(k => {
        const label = k === 'classroom' ? '课堂基础分' : names[k] + '分';
        return <label className="mat-field" key={k}>{label}
          <input type="number" aria-label={label} min={0} max={100} step={0.01} placeholder="待核"
            inputMode="decimal" value={marks[k]} onChange={event => setMarks({ ...marks, [k]: event.target.value })} />
        </label>;
      })}
    </fieldset>
    <small>缺考或待核分项请留空。</small>
    {source.tasks.some(t => t.canMarkMissing) && <fieldset disabled={saving} className="lg-missing">
      <legend>确认缺交并计零分</legend>
      {source.tasks.filter(t => t.canMarkMissing).map(t => <label key={t.recipientId} className="ia-check">
        <input type="checkbox" checked={missing.has(t.recipientId)} onChange={event => {
          const selected = new Set(missing);
          if (event.target.checked) selected.add(t.recipientId);
          else selected.delete(t.recipientId);
          setMissing(selected);
        }} />{t.title}
      </label>)}
    </fieldset>}
    <div className="lg-sample">
      <small>预估总评 · 课堂加分 {deltaText(source.bonus)}</small>
      <b>{invalid ? '—' : displayScore(projected.total)}</b>
      <p>课堂 {displayScore(projected.classroom)} 分 · 作业 {displayScore(projected.homework)} 分</p>
    </div>
    {correcting && <label className="mat-field">更正原因
      <textarea aria-label="更正原因" value={reason} onChange={event => setReason(event.target.value)}
        maxLength={500} required disabled={saving} rows={2} /></label>}
    {invalid ? <p role="alert" className="mat-error">请输入 0 至 100 的分数，最多两位小数。</p> :
      blocked && <p>{blocked}</p>}
    {error && <p role="alert" className="mat-error">{error}</p>}
    <div className="mat-actions">
      {correcting ? <button type="button" className="mat-primary" disabled={!permitted || !reason.trim()}
        onClick={() => save('corrected')}>更正并发布</button> : <>
        <button type="button" className="mat-action" disabled={invalid || saving} onClick={() => save('provisional')}>暂记</button>
        <button type="button" className="mat-primary" disabled={!permitted} onClick={() => save('confirmed')}>确认成绩</button>
      </>}
    </div>
  </section>;
}

export function Sources({ source, label }: { source: LedgerSourceDto; label: string }) {
  const results = source.tasks.filter(t => t.score !== null && t.submittedAt)
    .sort((a, b) => Date.parse(a.submittedAt!) - Date.parse(b.submittedAt!));
  return <section className="mat-panel">
    <strong>{label}</strong>
    {results.length > 1 && <div className="lg-trend">
      <small>作业趋势 · 最近 8 份，按交卷时间排列</small>
      <div>{results.slice(-8).map(row => <span key={row.recipientId} title={row.title}
        aria-label={row.title + ' ' + row.score + ' 分'}>
        <b>{row.score}</b><i style={{ height: row.score + '%' }} />
      </span>)}</div>
    </div>}
    <details className="lg-fold">
      <summary>作业明细 · {source.tasks.length} 份<ChevronDown size={16} /></summary>
      {source.tasks.length === 0 && <small>暂无作业</small>}
      {source.tasks.map(task => <div className="lg-line lg-item" key={task.recipientId}>
        <span>{task.title}<small>{task.attempt ? '第 ' + task.attempt + (task.returned ? ' 次已退回' : ' 次提交') : '未交'}
          {task.late && ' · 补交'}{task.submittedAt && ' · ' + date(task.submittedAt)}</small></span>
        <b>{source.values.missingIds.includes(task.recipientId) ? '缺交 0 分' :
          task.returned ? '待重交' : task.score === null ? '待核' : displayScore(task.score) + ' 分'}</b>
      </div>)}
    </details>
    <details className="lg-fold">
      <summary>课堂加分 · {deltaText(source.bonus)}<ChevronDown size={16} /></summary>
      <small>基础分 {displayScore(source.values.classroom)}</small>
      {source.bonuses.map((item, index) => <div key={index} className="lg-line lg-item">
        <span>{item.title}<small>{date(item.createdAt)}</small></span><b>{deltaText(item.delta)}</b>
      </div>)}
      {!source.bonuses.length && <small>暂无加分或撤销记录</small>}
    </details>
  </section>;
}

export function Detail({ row, teacher, ...props }: Props & { row: LedgerRowDto; teacher: boolean }) {
  return <>
    <section className="edu-hero lg-heading">
      <small>{row.name} · {row.number}</small>
      <div className="lg-line"><strong>{displayScore(row.scores.total)}<span> 分</span></strong>
        <b>{states[row.status]}</b></div>
      <div className="lg-parts">
        {parts.map(k => <div key={k}><small>{names[k]} {row.rule.weights[k]}%</small>
          <b>{displayScore(row.scores[k])}</b></div>)}
      </div>
      <small>{ruleName(row.rule.revision)}</small>
    </section>
    {teacher && row.stale && <p className="lg-alert" role="status">{visibleToStudent(row) ?
      '计分来源已更新。已发布分数保留原值，可核对最新来源后更正。' : '计分来源已更新，请重新核对成绩。'}</p>}
    {teacher && props.book.canEdit && <Editor {...props} row={row} />}
    {teacher && row.current && row.stale && <Sources source={row.current} label="最新计分来源" />}
    <Sources source={row} label={visibleToStudent(row) ? '已发布成绩明细' : '计分明细'} />
    <Topics topics={row.topics} />
    {!!props.book.chapters.length && <Topics chapter topics={props.book.chapters} />}
    <ScoreHistory row={row} />
  </>;
}

export function ScoreHistory({row,compact=false}:{row:LedgerRowDto;compact?:boolean}) {
  return <section className="mat-panel">
      {!compact && <strong className="mat-label"><History size={17} />成绩记录</strong>}
      {!row.history.length ? <small>暂无成绩变更</small> :
        [...row.history].sort((a, b) => b.revision - a.revision).map(item =>
          <details className="lg-fold" key={item.revision}>
            <summary>{states[item.status]} · {displayScore(item.scores.total)}
              <small>{date(item.createdAt)}</small><ChevronDown size={16} /></summary>
            <p>{item.teacher} · {ruleName(item.rule.revision)}</p>
            <small>{weightLine(item.rule.weights)}</small>
            <p>{parts.map(k => names[k] + ' ' + displayScore(item.scores[k])).join(' · ')}</p>
            {item.reason && <p className="lg-reason">更正原因　{item.reason}</p>}
          </details>)}
    </section>;
}
