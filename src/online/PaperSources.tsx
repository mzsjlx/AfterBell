import { useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import type { Controls } from './auth';
import type { Lesson } from './lesson';
import type { MaterialItem, MaterialList } from './material-api';
import { groupName, libraries, refFor, stamp, useLibraryRead } from './MaterialTools';
import { Pager, Pending } from './StudyTools';
import { useAcademic, type MaterialRef, type Route } from './study';

type Props = {
  auth: Controls;
  groupId?: string;
  items: MaterialRef[];
  replace: (items: MaterialRef[]) => void;
};

export function Picker({ auth, groupId, items, replace }: Props) {
  const [route, browse] = useState<Route>({
    page: 'materials', library: groupId ? 'course' : 'personal', groupId, limit: 6,
  });
  const [search, type] = useState('');
  const course = route.library === 'course';
  const choose = course && !route.groupId;
  const result = useLibraryRead<MaterialList>(auth, 'list', choose ? { library: 'school', limit: 1 } : {
    library: route.library, groupId: route.groupId, limit: route.limit, offset: route.offset, q: route.q,
  });
  const data = result.data;
  const filter = (q: string) => browse({ ...route, q: q.trim() || undefined, offset: 0 });
  return <div className="tp-picker">
    <div className="edu-controls">
      <select value={route.library} aria-label="资料范围" onChange={e => {
        const library = e.target.value as MaterialItem['library'];
        browse({ ...route, library, groupId: library === 'course' ? groupId : undefined, offset: 0 });
      }}>
        {Object.entries(libraries).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      {course && <select aria-label="资料所属班级" value={route.groupId || ''}
        onChange={e => browse({ ...route, groupId: e.target.value || undefined, offset: 0 })}>
        <option value="">选择教学班</option>
        {data?.groups.map(g => <option key={g.id} value={g.id}>{groupName(g)}</option>)}
      </select>}
      <label className="edu-search"><input type="search" aria-label="搜索出题资料" placeholder="搜索出题资料" maxLength={80}
        value={search} onChange={e => { type(e.target.value); if (!e.target.value) filter(''); }}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); filter(search); } }} />
        <button type="button" aria-label="查找资料" onClick={() => filter(search)}><Search size={16} /></button>
      </label>
    </div>
    {!data ? <Pending {...result} /> : choose ? <small>请先选择教学班。</small> : <>
      {!data.items.length && <small>没有符合条件的资料。</small>}
      {data.items.map(item => {
        const picked = items.some(i => i.id === item.id);
        return <label className="ia-check" key={item.id}>
          <input type="checkbox" aria-label={'追加 ' + item.title} checked={picked}
            disabled={!picked && (!item.quiz || items.length >= 100)} onChange={() =>
              replace(picked ? items.filter(i => i.id !== item.id) : [...items, refFor(item)])} />
          {item.title} · V{item.revision}{!item.quiz && ' · 未开放出题'}
        </label>;
      })}
      <Pager route={route} go={browse} total={data.total} />
    </>}
  </div>;
}

function Chosen({ auth, items, replace }: Props) {
  const result = useLibraryRead<{ items: MaterialItem[] }>(auth, 'quiz', { items });
  if (!result.data) return <>
    <Pending {...result} />
    {result.error && <button type="button" className="mat-link" onClick={() => replace([])}>清空后重新选材</button>}
  </>;
  return <div>{result.data.items.map(item => <div className="tp-source" key={item.id}>
    <span>{item.title} · V{item.revision}</span>
    <button type="button" aria-label={'移除 ' + item.title} onClick={() => replace(items.filter(i => i.id !== item.id))}>
      <X size={17} /></button>
  </div>)}</div>;
}

export function LessonSource({ auth, lessonId }: { auth: Controls; lessonId: string }) {
  const result = useAcademic<Lesson>(auth, '/lessons/detail', { lessonId });
  const lesson = result.data;
  if (!lesson) return <Pending {...result} />;
  return <small>关联课堂　{lesson.groups[0].name} · {lesson.groups.map(g => g.groupName).join('、')} · {stamp(lesson.startedAt)}</small>;
}

export function PaperSources(props: Props & { lessonId?: string }) {
  const [open, toggle] = useState(false);
  return <>
    {props.lessonId && <LessonSource auth={props.auth} lessonId={props.lessonId} />}
    <div className="mat-actions">
      <strong className="mat-label">出题资料 · {props.items.length} 份</strong>
      <button type="button" className="mat-action" aria-expanded={open} onClick={() => toggle(!open)}>
        {!open && <Plus size={16} />}{open ? '收起选材' : '追加资料'}</button>
    </div>
    {props.items.length > 0 && <Chosen {...props} />}
    {open && <Picker {...props} />}
  </>;
}
