import { useState } from 'react';
import { Ellipsis, RefreshCw, SwatchBook } from 'lucide-react';
import { SoftCheckIcon, SoftSendIcon } from '../components/mobile/MuseIcons';
import { groupName, stamp } from './MaterialTools';
import { PaperSheet, PaperSteps, PaperSummary, PaperTop } from './MobilePaperUI';
import type { Assignment, Paper, PaperGroup, PaperPreview } from './paper-api';
import { useAcademic } from './study';
import { duration, localDeadline, paperTypes, sourceNames, type TeacherProps } from './teacher-paper';
import './mobile-paper-release.css';

type Dates = Record<string, string>;
type Props = TeacherProps & {
  paper: Paper; groups: PaperGroup[]; initial?: PaperGroup; defaultDate: string; serverTime: string;
  dates: Dates; update: (next: Dates) => void; unavailable: string[]; refresh: () => void;
  input: { versionId: string; targets: {groupId: string; dueAt: string}[] };
  preview?: PaperPreview; receipt?: Assignment; saving: boolean; uncertain: boolean; error: string;
  confirm: (value: PaperPreview) => void; publish: () => void; reset: () => void; cancel: () => void;
};

const shown = (value: string) => value.replace('T', ' ');

function TargetSummary({ targets, total }: Pick<PaperPreview, 'targets' | 'total'>) {
  return <div className="pr-targets">
    <strong>共 {targets.length} 个班 · {total} 名学生</strong>
    {targets.map(t => <div key={t.groupId}>
      <span>{t.course} · {t.name} · {t.count} 人</span>
      <small>{shown(localDeadline(t.dueAt))} 截止</small>
    </div>)}
    <small>北京时间 · 跨班学生分别作答，总人数只计一次。</small>
  </div>;
}

export function MobilePaperRelease(props: Props) {
  const { auth, paper, groups, initial, dates, defaultDate, input, serverTime, unavailable, update, refresh,
    error, confirm, preview, saving, uncertain, reset, publish, receipt, back, go, cancel, onAppearance } = props;
  const [course, filter] = useState(initial?.course || '');
  const [settings, show] = useState(false);
  const courses = [...new Set(groups.map(g => g.course))];
  const visible = groups.filter(g => !course || g.course === course);
  // Within a course, keep the starting group first, then larger rosters, then empty groups.
  // Selection never changes the order under the teacher's finger.
  if (course) visible.sort((a,b)=>Number(b.id===initial?.id)-Number(a.id===initial?.id)
    || (b.count ?? 0)-(a.count ?? 0));
  const available = visible.filter(g => g.count !== 0);
  const selected = groups.filter(g => g.id in dates && g.count !== 0);
  const count = selected.length;
  const inView = available.filter(g => g.id in dates).length;
  const all = available.length > 0 && available.every(g => g.id in dates);
  const invalid = input.targets.some(t => !t.dueAt || Date.parse(t.dueAt) <= Date.parse(serverTime));
  const canCheck = !!count && !invalid && !unavailable.length && !settings && !preview && !receipt;
  // Use the server's distinct recipient count. The token is frozen at the
  // confirmation step, and the shared publish handler preserves it on retry.
  const check = useAcademic<PaperPreview>(auth, '/papers/preview', input, canCheck);
  const plan = preview ?? check.data;
  const dueDates = new Set(Object.values(dates));
  const deadline = dueDates.size > 1 ? '各班单独截止' :
    shown([...dueDates][0] || defaultDate) + ' 截止';
  const locked = saving || uncertain;
  const issue = invalid ? '请为每个班设置有效的未来截止时间。' : error || check.error;
  function toggle(ids: string[], enabled: boolean) {
    const next = { ...dates };
    for (const id of ids) {
      if (enabled) next[id] ??= defaultDate;
      else delete next[id];
    }
    update(next);
  }

  if (receipt) return <div className="mp-page pr-page">
    <PaperTop title="已发放" back={back} />
    <PaperSummary eyebrow={'已发放 · 第 ' + receipt.revision + ' 版'} title={receipt.title}
      meta={stamp(receipt.createdAt) + ' 发放'} />
    <TargetSummary {...receipt} />
    <button type="button" className="pr-action" onClick={back}>返回来源</button>
    <div className="mp-bottom">
      <button type="button" className="mp-primary"
        onClick={() => go({page:'issued',assignmentId:receipt.assignmentId},true)}>查看发放详情</button>
    </div>
  </div>;
  return <div className="mp-page pr-page">
    <PaperTop title="选择发放班级" back={cancel} right={
      <button type="button" className="pr-more" aria-label="发放设置" aria-haspopup="dialog" onClick={()=>show(true)}>
        <Ellipsis size={21}/>
      </button>
    }/>
    <PaperSteps active={3}/>
    <PaperSummary eyebrow={[sourceNames[paper.source],paperTypes[paper.paperType || 'homework'],paper.count + ' 题'].join(' · ')}
      title={paper.title} meta={<button type="button" className="pr-deadline" aria-haspopup="dialog"
        onClick={()=>show(true)}>{deadline}</button>} />
    {props.route.groupId && !initial && <p role="alert" className="pr-error">原班级已不可发放，请重新核对目标班级。</p>}
    {!!unavailable.length && <div role="alert" className="pr-error">
      已选的 {unavailable.length} 个班无法继续接收。
      <button type="button" onClick={()=>toggle(unavailable,false)}>移除失效班级</button>
    </div>}
    <div className="pr-header">
      <strong>接收班级 · {inView}/{visible.length}</strong>
      {!!available.length && <button type="button" className="pr-action" disabled={!all && count-inView+available.length > 50}
        onClick={()=>toggle(available.map(g=>g.id),!all)}>{all?'取消全选':'全选'}</button>}
    </div>
    {count > inView && <button type="button" className="pr-action" onClick={()=>filter('')}>
      其他课程已选 {count-inView} 班 · 查看全部
    </button>}
    {groups.length > 50 && <small>一次最多选择 50 个班</small>}
    {!visible.length && <p>当前没有可发放的班级。</p>}
    <div className="pr-classes">
      {visible.map(g=>{
        const picked = g.count !== 0 && g.id in dates;
        const full = !picked && (count>=50 || g.count===0);
        const name = !course && courses.length>1 ? groupName(g) : g.name;
        return <button type="button" key={g.id} disabled={full} aria-label={'选择 '+g.name}
          aria-pressed={picked} onClick={()=>toggle([g.id],!picked)}>
          <span><strong>{name}{/班$/.test(name) ? '' : ' 班'}</strong>
            <small>{[g.count!=null && g.count+' 名学生',g.room].filter(Boolean).join(' · ')}</small>
            {picked && dueDates.size>1 && <small>{shown(dates[g.id])} <span className="pr-unit">截止</span></small>}
          </span>
          <b>{picked && <SoftCheckIcon size={13}/>}
            {picked ? '已选择' : g.count===0 ? '空班' : '选择'}</b>
        </button>;
      })}
    </div>
    {issue && !preview && <div role="alert" className="pr-error">{issue}
      <button type="button" onClick={()=>show(true)}>核对班级与时间</button>
    </div>}
    <div className="mp-bottom">
      <button type="button" className="mp-primary" disabled={!canCheck || (!plan && !check.error)}
        onClick={()=>{ if (plan) confirm(plan); else check.reload(); }}>
        <SoftSendIcon size={16}/>
        {!count ? '请选择班级' : invalid ? '请修改截止时间' : plan ? '确认发放 · '+count+' 班 '+plan.total+' 人' :
          check.error ? '重新预检' : unavailable.length ? '请移除失效班级' : '正在核对名单…'}
      </button>
    </div>

    {settings && <PaperSheet kind="pr-sheet" title="发放设置" dismiss={()=>show(false)}>
      <label>筛选课程
        <select aria-label="筛选课程" value={course} onChange={event=>filter(event.target.value)}>
          <option value="">全部课程</option>
          {courses.map(name=><option key={name}>{name}</option>)}
        </select>
      </label>
      {!!selected.length && <small>各班截止时间 · 北京时间</small>}
      {selected.map(g=><label key={g.id}>{groupName(g)}
        <input type="datetime-local" aria-label={'截止时间 '+g.name} value={dates[g.id]}
          onChange={event=>update({...dates,[g.id]:event.target.value})}/>
      </label>)}
      {invalid && <p role="alert" className="pr-error">请设置有效的未来截止时间。</p>}
      <div className="pr-actions">
        <button type="button" onClick={refresh}><RefreshCw size={16}/>重新读取班级</button>
        {onAppearance && <button type="button" onClick={()=>{ show(false); onAppearance(); }}><SwatchBook size={16}/>切换外观</button>}
      </div>
      <button type="button" className="mp-primary" onClick={()=>show(false)}>完成</button>
    </PaperSheet>}
    {preview && <PaperSheet kind="pr-sheet" title="确认发放范围" disabled={locked} dismiss={reset}>
      <div>{paper.title} · 第 {paper.revision} 版 · {duration(paper.minutes)}{paper.extension && ' · 含选做拓展'}</div>
      <TargetSummary {...preview} />
      <small>这一版只能发放一次，原资料的共享范围保持不变。</small>
      {error && <p role="alert" className="pr-error">{error}</p>}
      <button type="button" className="mp-primary" disabled={saving} onClick={publish}>
        {saving ? '正在核对发放结果…' : uncertain ? '重试本次发放' : '确认发放'}
      </button>
      <button type="button" className="pr-action" disabled={locked} onClick={reset}>修改班级与时间</button>
    </PaperSheet>}
  </div>;
}
