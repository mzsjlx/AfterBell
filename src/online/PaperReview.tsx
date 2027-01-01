import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { RequestFailure } from './auth';
import { errorText, useAcademic, useMutation } from './study';
import { Pending } from './StudyTools';
import { stamp } from './MaterialTools';
import type { Assignment, Paper, PaperCatalog, PaperPreview } from './paper-api';
import { kinds, localDeadline, tomorrow, toISO, type TeacherProps } from './teacher-paper';
import { useMobileViewport } from './mobile-navigation';
import { DesktopPaperPreview } from './DesktopPaperPreview';
import { DesktopPaperRelease } from './DesktopPaperRelease';
import { MobilePaperRelease } from './MobilePaperRelease';
import { PaperTop, SavedReview } from './MobilePaperUI';

export function QuestionJump({ questions }: Pick<Paper, 'questions'>) {
  if (questions.length < 4) return null;
  return <select aria-label="跳转到题目" className="tp-jump" value="" onChange={e => {
    const item = document.getElementById('tp-question-' + e.target.value);
    item?.focus({ preventScroll: true });
    item?.scrollIntoView({ block: 'start' });
  }}>
    <option value="" disabled>跳题</option>
    {questions.map((q, i) => <option key={q.id} value={q.id}>
      第 {i + 1} 题 · {kinds[q.kind]}{q.prompt && ' · ' + Array.from(q.prompt).slice(0, 18).join('')}
    </option>)}
  </select>;
}

export function TargetList({ targets, total }: Pick<PaperPreview, 'targets' | 'total'>) {
  return <section className="mat-panel">
    <strong>共 {targets.length} 个班 · {total} 名学生</strong>
    {targets.map(t => <div className="tp-target" key={t.groupId}>
      <span>{t.course} · {t.name} · {t.count} 人</span>
      <small>{stamp(t.dueAt)} 截止</small>
    </div>)}
    <small>截止时间为北京时间。跨班学生按班分别作答，总人数只计一次。</small>
  </section>;
}

type Props = TeacherProps & { paper: Paper; edit: () => void; initialChoosing?: boolean };

type Dates = Record<string, string>;

function Release({ auth, user, paper, go, back, route, catalog, selected, change, cancel, reload, onAppearance, onLibraryReturn }: Props & {
  catalog: PaperCatalog; cancel: () => void; reload: () => void;
  selected?: Dates; change: (next: Dates) => void;
}) {
  const mobile = useMobileViewport();
  const groups = catalog.groups.filter(g => g.canPublish);
  const initial = groups.find(g => g.id === route.groupId);
  const defaultDate = paper.defaultDueAt ? localDeadline(paper.defaultDueAt) : tomorrow(catalog.serverTime);
  const dates = selected ?? (initial && initial.count !== 0 ? { [initial.id]: defaultDate } : {});
  const unavailable = Object.keys(dates).filter(id => !groups.some(g => g.id === id && g.count !== 0));
  const [preview, verify] = useState<PaperPreview>();
  const [receipt, finish] = useState<Assignment>();
  const [error, report] = useState('');
  const [uncertain, flag] = useState(false);
  const { write, saving } = useMutation(auth);
  const [opened] = useState(() => Date.now());
  // The browser's wall clock may be in a different time zone or out of sync.
  const expired = () => Object.values(dates).some(date =>
    !toISO(date) || Date.parse(toISO(date)) <= Date.parse(catalog.serverTime) + Date.now() - opened);
  useEffect(() => { if (!mobile || receipt) window.scrollTo(0, 0); }, [preview, receipt, mobile]);
  const payload = () => ({
    versionId: paper.versionId,
    targets: Object.entries(dates).map(([groupId, date]) => ({ groupId, dueAt: toISO(date) })),
  });
  const reset = () => { verify(undefined); report(''); };
  const publish = () => {
    if (!preview) return;
    // A lost response can mean the server already committed. Never replace an
    // uncertain request with a fresh preflight, even if its deadline passed.
    if (!uncertain && expired()) {
      verify(undefined);
      report('请为每个班设置有效的未来截止时间。');
      return;
    }
    write<Assignment>('/papers/publish', { ...payload(), token: preview.token }, finish, failed);
  };
  if (mobile) return <MobilePaperRelease
    {...{auth,user,paper,go,back,route,groups,initial,defaultDate,dates,unavailable,cancel,preview,receipt,
      saving,uncertain,error,reset,publish,onAppearance}}
    input={payload()} serverTime={catalog.serverTime} refresh={() => { change(dates); reload(); }}
    update={next => { change(next); report(''); }} confirm={checked => { verify(checked); report(''); }} />;
  function failed(reason: unknown) {
    // When the server might have committed, keep the exact request and key.
    // Editing the batch is safe only after a definitive refusal.
    if (preview && (!(reason instanceof RequestFailure) || !reason.status || reason.status >= 500)) {
      flag(true);
      report('暂未收到发放回执。请重试本次发放，系统会核对原回执。');
      return;
    }
    verify(undefined);
    flag(false);
    report('待核对 · ' + errorText(reason));
    window.scrollTo(0, 0);
  }
  return <DesktopPaperRelease
    {...{paper, go, back, groups, dates, defaultDate, unavailable, preview, receipt, error, saving, onLibraryReturn,
      uncertain, publish, reset, cancel, onAppearance}}
    missing={!!route.groupId && (!initial || initial.count === 0)}
    refresh={() => { change(dates); reload(); }}
    update={next => { change(next); report(''); }}
    check={() => {
      if (saving || unavailable.length || !Object.keys(dates).length || Object.keys(dates).length > 50) return;
      if (expired()) return report('请为每个班设置有效的未来截止时间。');
      // Freeze the exact selection if it still came from the default class.
      change(dates);
      report('');
      write<PaperPreview>('/papers/preview', payload(), verify, failed);
    }}/>;
}

function SelectGroups(props: Props & { cancel: () => void; selected?: Dates; change: (next: Dates) => void }) {
  const mobile = useMobileViewport();
  const result = useAcademic<PaperCatalog>(props.auth, '/papers/catalog', {});
  if (!result.data && mobile) return <div className="mp-page">
    <PaperTop title="选择发放班级" back={props.cancel} />
    <Pending {...result} />
  </div>;
  if (!result.data) return <Pending {...result} />;
  return <Release {...props} catalog={result.data} reload={result.reload} />;
}

export function PaperReview(props: Props) {
  const { paper, edit, go, back } = props;
  const mobile = useMobileViewport();
  const [choosing, select] = useState(!!props.initialChoosing && !paper.assignmentId);
  // Keep dates across review and roster refresh, including revoked groups
  // until the teacher explicitly acknowledges their removal.
  const [selected, change] = useState<Dates>();
  useEffect(() => { window.scrollTo(0, 0); }, [choosing]);
  if (choosing) return <SelectGroups {...props} selected={selected} change={change} cancel={() => select(false)} />;
  if (mobile) return <SavedReview {...props} choose={() => select(true)} />;
  return <DesktopPaperPreview paper={paper} back={back} backLabel="返回来源" onAppearance={props.onAppearance}>
    {!paper.assignmentId && props.route.agentTab==='draft' && <button type="button"
      onClick={() => go({page:'agent',agentTab:'approval',groupId:props.route.groupId,
        agentVersion:paper.versionId,agentTargets:props.route.agentTargets},true)}>用小铃预览发放</button>}
    <button type="button" onClick={edit}>编辑试卷</button>
    {paper.assignmentId ? <button type="button" className="pcrl-action"
      onClick={() => go({ page: 'issued', assignmentId: paper.assignmentId! })}>查看发放详情</button> :
      <button type="button" className="pcrl-action" onClick={() => select(true)}>
        选择班级<ChevronRight size={17}/></button>}
  </DesktopPaperPreview>;
}
