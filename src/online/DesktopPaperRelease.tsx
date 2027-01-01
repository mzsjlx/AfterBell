import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Search, Send } from 'lucide-react';
import { DesktopPaperBar, DesktopPaperPreview } from './DesktopPaperPreview';
import { stamp } from './MaterialTools';
import type { Assignment, Paper, PaperGroup, PaperPreview } from './paper-api';
import { duration, localDeadline, sourceNames, typeSuffix, type TeacherProps } from './teacher-paper';

type Dates = Record<string, string>;
type Props = Pick<TeacherProps, 'onLibraryReturn'|'go'|'back'|'onAppearance'> & {
  paper: Paper; groups: PaperGroup[]; missing: boolean; dates: Dates; defaultDate: string; unavailable: string[];
  update: (dates: Dates) => void; refresh: () => void; check: () => void; reset: () => void; cancel: () => void;
  preview?: PaperPreview; receipt?: Assignment; error: string; saving: boolean; uncertain: boolean; publish: () => void;
};

const perPage = 6;
const limit = 50;
const displayDate = (value: string) => value.replace('T',' ');

function Receipt({ receipt, onLibraryReturn, back, go }: Pick<Props,'onLibraryReturn'|'back'|'go'> & {receipt: Assignment}) {
  const { assignmentId, targets, total, title } = receipt;
  return <div className="pcrl-receipt">
    <section role="status">
      <Send aria-hidden="true"/>
      <div><h2>《{title}》已发放</h2>
        <p>{targets.length} 个班 · 共 {total} 名学生 · 第 {receipt.revision} 版 · {stamp(receipt.createdAt)} 发放</p>
      </div>
      <button type="button" className="pcrl-action" onClick={() => go({page:'reviews',assignmentId})}>
        查看批阅<ChevronRight size={16}/></button>
    </section>
    <div className="pcrl-heading"><h2>发放回执</h2><small>北京时间 · 跨班分别作答，总人数只计一次</small></div>
    <div className="pcrl-roster">
      {targets.map(t => <div key={t.groupId}>
        <b>{t.name}</b><span>{t.course}</span><span>{t.count} 人</span>
        <time>{displayDate(localDeadline(t.dueAt))} 截止</time>
      </div>)}
    </div>
    <footer className="pcrl-footer">
      <button type="button" className="pcrl-back" onClick={()=>{
        onLibraryReturn?.({assignmentId,title,groups:targets.map(t=>t.name).join('、'),total});
        back();
      }}>返回来源</button>
      <span className="pcrl-spacer"/>
      <button type="button" className="pcrl-action" onClick={() => go({page:'issued',assignmentId},true)}>查看发放详情</button>
    </footer>
  </div>;
}

function ReleaseSummary({ paper, preview, selected, dates, read, children }: Pick<Props,'paper'|'preview'|'dates'> & {
  selected: PaperGroup[]; read: () => void; children: ReactNode;
}) {
  const recipients = preview?.targets ?? selected;
  const courses = new Set(recipients.map(g => g.course));
  const datesSet = new Set(preview?.targets.map(t => localDeadline(t.dueAt)) ?? Object.values(dates));
  const counts = recipients.map(g => g.count);
  const enrollment = counts.reduce<number>((sum,c) => sum + (c ?? 0),0);
  const verified = preview && enrollment === preview.total;
  return <section className="pcrl-summary">
    <div className="pcrl-heading"><h2>发放内容</h2>
      <button type="button" onClick={read}>预览原题<ChevronRight size={17}/></button>
    </div>
    <section>
      <p>{courses.size === 1 && [...courses][0] + '　·　'}{sourceNames[paper.source]}{typeSuffix(paper.paperType)}</p>
      <h3>{paper.title}</h3>
      <p>共 {paper.count} 题　·　{duration(paper.minutes)}{paper.extension && '　·　含拓展'}</p>
    </section>
    <dl>
      <div><dt>截止时间</dt><dd>{datesSet.size > 1 ? '各班单独截止' : displayDate([...datesSet][0] || '待设置')}</dd></div>
      <div><dt>接收班级</dt><dd>{recipients.length} 个班</dd></div>
      <div><dt>接收学生</dt><dd>{preview ? <>
        {verified && counts.length > 1 && counts.length <= 4 && counts.join(' + ') + ' = '}
        {preview.total} 人</> : enrollment && counts.every(c => c != null) ? enrollment + ' 人次 · 待预检' : '待预检'}</dd></div>
    </dl>
    {!preview && !!selected.length && <section className="pcrl-picked">
      <strong>接收班级</strong>
      {selected.map(g=><p key={g.id}>{g.name}</p>)}
    </section>}
    {preview && <small>{!verified && '跨班分别作答，总人数已去重。'}此版本仅能发放一次，原资料共享范围不变。</small>}
    {children}
  </section>;
}

export function DesktopPaperRelease(props: Props) {
  const { groups, paper, dates, update, unavailable, missing, error, refresh, defaultDate, check,
    preview, saving, uncertain, cancel, reset, publish, onAppearance } = props;
  const [course, setCourse] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [reading, read] = useState(false);
  const [selectedOnly, showSelected] = useState(false);
  if (props.receipt) return <Receipt {...props} receipt={props.receipt}/>;
  if (reading) return <DesktopPaperPreview paper={paper} back={() => read(false)}
    backLabel="返回发放" onAppearance={onAppearance}/>;
  const selected = groups.filter(g => g.id in dates && g.count !== 0);
  const query = search.trim().toLowerCase();
  const visible = (selectedOnly ? selected : groups).filter(g => (!course || g.course === course)
    && (g.name + ' ' + g.course + ' ' + (g.room || '')).toLowerCase().includes(query));
  const eligible = visible.filter(g => g.count !== 0);
  const all = !!eligible.length && eligible.every(g => g.id in dates);
  const maxed = selected.length + eligible.filter(g => !(g.id in dates)).length > limit;
  const pages = Math.ceil(visible.length / perPage);
  const current = Math.min(page, Math.max(0, pages - 1));
  const locked = saving || uncertain;
  const back = preview ? reset : cancel;
  function toggle(ids: string[], pick: boolean) {
    const next = { ...dates };
    for (const id of ids) {
      if (pick) next[id] ??= defaultDate;
      else delete next[id];
    }
    update(next);
  }
  return <div className="pcrl-page" data-phase={preview?'confirm':'select'}>
    <DesktopPaperBar parent="出题审阅" title="确认发放" back={locked ? undefined : back} onAppearance={onAppearance}>
      {!preview && <select aria-label="筛选课程" value={course} disabled={saving} onChange={e => {
        setCourse(e.target.value); setPage(0);
      }}>
        <option value="">全部课程</option>
        {[...new Set(groups.map(g => g.course))].map(c => <option key={c} value={c}>{c}</option>)}
      </select>}
    </DesktopPaperBar>
    {!preview && <div className="pcrl-steps" aria-label="当前步骤">
      <button type="button" aria-label="返回审阅" disabled={locked} onClick={cancel}><ChevronLeft size={18}/>返回审题</button>
      <span>出题设置</span><span>审阅题目</span><strong aria-current="step">选择班级</strong>
    </div>}
    <div className="pcrl-grid">
      <section className="pcrl-groups">
        <div className="pcrl-heading">
          <h2>接收班级</h2>
          {preview ? <span className="pcrl-badge">共 {preview.targets.length} 个班 · {preview.total} 名学生</span> :
            <button type="button" className="pcrl-badge" aria-pressed={selectedOnly}
              title={selectedOnly ? '显示全部班级' : '只看已选班级'}
              onClick={() => { setCourse(''); setSearch(''); showSelected(!selectedOnly); setPage(0); }}>
              {selectedOnly ? '查看全部' : '已选 ' + selected.length + ' / ' + groups.filter(g => g.count !== 0).length}
            </button>}
        </div>
        {error && <p role="alert" className="pcrl-error">{error}</p>}
        {preview ? <div className="pcrl-verified">
          {preview.targets.map(t => <div key={t.groupId} className="pcrl-row">
            <div><strong>{t.name}</strong><small>{t.course}</small></div>
            <time>{displayDate(localDeadline(t.dueAt))} 截止</time><span>{t.count} 人</span>
          </div>)}
          <small>北京时间 · 跨班学生按班分别作答，总人数只计一次。</small>
        </div> : <>
          <div className="pcrl-tools">
            <label><Search size={18}/><input type="search" aria-label="搜索班级" placeholder="搜索班级"
              value={search} onChange={e => { setSearch(e.target.value); setPage(0); }}/></label>
            <button type="button" disabled={!eligible.length || saving || maxed} title={maxed ? '一次最多选择 50 个班' : '全部匹配的非空班级'}
              onClick={() => toggle(eligible.map(g => g.id),!all)}>{all ? '取消全选' : '全选'}</button>
            <button type="button" disabled={saving} aria-label="重新读取班级" title="重新读取班级"
              onClick={refresh}><RefreshCw size={17}/></button>
          </div>
          {missing && <p role="alert" className="pcrl-error">原班级已不可发放，请重新核对目标班级。</p>}
          {!!unavailable.length && <div role="alert" className="pcrl-error">
            已选的 {unavailable.length} 个班无法继续接收，请移除后重新预检。
            <button type="button" onClick={() => toggle(unavailable,false)}>移除失效班级</button>
          </div>}
          {groups.length > limit && <small>一次最多选择 {limit} 个班</small>}
          {!visible.length && <p>{!groups.length ? '当前没有可发放的班级。' : '没有匹配的班级'}</p>}
          {visible.slice(current*perPage,(current+1)*perPage).map(g => {
            const picked = g.id in dates && g.count !== 0;
            return <div className="pcrl-row" key={g.id}>
              <label>
                <input type="checkbox" aria-label={'选择 ' + g.name} checked={picked}
                  disabled={saving || g.count === 0 || (!picked && selected.length >= limit)}
                  onChange={e => toggle([g.id],e.target.checked)}/>
                <span><strong>{g.name}</strong><small>{[g.course,g.room].filter(Boolean).join(' · ')}</small></span>
              </label>
              {picked && <label className="pcrl-time">截止时间 · 北京时间
                <input type="datetime-local" aria-label={'截止时间 ' + g.name} required value={dates[g.id]}
                  disabled={saving} onChange={e => update({...dates,[g.id]:e.target.value})}/>
              </label>}
              <span>{g.count === 0 ? '空班' : g.count == null ? '待预检' : g.count + ' 人'}</span>
            </div>;
          })}
          {pages > 1 && <div className="pcrl-pager">
            <button type="button" aria-label="上一页" disabled={!current} onClick={() => setPage(current-1)}><ChevronLeft size={17}/></button>
            {current + 1} / {pages}
            <button type="button" aria-label="下一页" disabled={current >= pages-1} onClick={() => setPage(current+1)}><ChevronRight size={17}/></button>
          </div>}
        </>}
      </section>
      <ReleaseSummary {...{paper, preview, selected, dates}} read={() => read(true)}>
        {!preview && <button type="button" className="pcrl-action" aria-label="整批预检" onClick={check}
          disabled={saving || !selected.length || !!unavailable.length}>
          <Send size={18}/>整批预检{selected.length ? ' · '+selected.length+' 班' : ''}</button>}
      </ReleaseSummary>
    </div>
    {preview ? <footer className="pcrl-footer">
      <button type="button" className="pcrl-back" disabled={locked} onClick={back}>修改班级与时间</button>
      <span className="pcrl-spacer"/>
      <span>{saving ? '处理中' : uncertain ? '待核对' : '未发送'}</span>
      <button type="button" className="pcrl-action" disabled={saving} onClick={publish}
        aria-label={uncertain ? '重试本次发放' : '确认发放'}>
        {uncertain ? '重试本次发放' : '确认发放给 ' + preview.total + ' 人'}</button>
    </footer> : <small className="pcrl-hint">仅发放试卷，原资料的共享范围不变。</small>}
  </div>;
}
