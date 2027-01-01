import { lazy, Suspense, useEffect, useState } from 'react';
import {
  Bookmark, ChevronDown, ChevronRight, Files, FolderOpen, Library, RefreshCw, Upload,
} from 'lucide-react';
import type { MaterialHit, MaterialItem, MaterialList } from './material-api';
import type { Route } from './study';
import { PAGE_SIZE, Pager, Pending, SearchField } from './StudyTools';
import {
  Format, QuizCheck, fileSize, groupName, libraries, refFor, stamp, useLibraryRead, type MaterialProps,
} from './MaterialTools';
import { MobileMaterialList } from './MobileMaterialList';
import { useMobileViewport } from './mobile-navigation';
import { MaterialReader, MobileMaterialSheet, UploadMaterial } from './MaterialEditor';
import './materials.css';

const DesktopLibrary = lazy(() => import('./DesktopLibrary'));

function Filter({ name, value, options, change }: {
  name: string; value?: string; options: string[]; change: (v?: string) => void;
}) {
  return <select aria-label={'筛选' + name} value={value || ''} onChange={e => change(e.target.value || undefined)}>
    <option value="">全部{name}</option>
    {value && !options.includes(value) && <option value={value}>{value}</option>}
    {options.map(option => <option value={option} key={option}>{name === '格式' ? option.toUpperCase() : option}</option>)}
  </select>;
}

function FilesBySection({ route, data, go, user }: MaterialProps & { data: MaterialList }) {
  const chosen = route.selected || [];
  const teacher = user.active?.role === 'teacher';
  const byLesson = route.orderBy === 'lesson';
  const sections = new Map<string, MaterialItem[]>();
  for (const item of data.items) {
    const key = byLesson ? item.lessonId || '' : item.category;
    if (!sections.has(key)) sections.set(key, []);
    sections.get(key)!.push(item);
  }
  const rows = Array.from(sections, ([id, items]) => {
    const heading = byLesson ? (items[0].lessonAt ? stamp(items[0].lessonAt) : '未关联课次') : id || '未分类';
    return <details className="mat-section" open key={id}>
      <summary><ChevronDown size={17} />{heading}<small>本页 {items.length} 份</small></summary>
      {items.map(item => {
        const checked = chosen.some(c => c.id === item.id && c.revision === item.revision);
        return <div className="mat-row" key={item.id}>
          {teacher && item.quiz && <label className="mat-pick">
            <input type="checkbox" aria-label={'选择资料 ' + item.title} checked={checked}
              disabled={!checked && chosen.length >= 100} onChange={() => {
                const others = chosen.filter(c => c.id !== item.id);
                go({ ...route, selected: checked ? others : [...others, refFor(item)] }, true);
              }} />
          </label>}
          <button type="button" aria-label={'打开资料 ' + item.title}
            onClick={() => go({ page: 'material', materialId: item.id, groupId: item.groupId || undefined })}>
            <Format format={item.format} />
            <span><strong>{item.title}</strong><small>
              {item.folder || '未分组'}{byLesson && item.category && ' · ' + item.category} · {fileSize(item.byteSize)} · V{item.revision}
              {teacher && !item.quiz && ' · 未开放出题'}
            </small></span>
            {item.saved && <Bookmark size={16} fill="currentColor" aria-label="已收藏" />}
            <ChevronRight size={17} />
          </button>
        </div>;
      })}
    </details>;
  });
  return <>{rows}</>;
}

function LibraryView(props: MaterialProps) {
  const { route, user, go, auth } = props;
  const { library, groupId, lessonId, folder, category, format, orderBy, offset, q, savedOnly, selected = [] } = route;
  const chooseGroup = library === 'course' && !groupId;
  const limit = route.limit || PAGE_SIZE;
  const result = useLibraryRead<MaterialList>(auth, 'list', chooseGroup ? { library: 'school', limit: 1 } : {
    library, groupId, lessonId, folder, category, format, orderBy: orderBy || 'category', offset, limit, q, savedOnly,
  });
  const { data, reload } = result;
  const role = user.active?.role;
  const filters = (patch: Partial<Route>) => go({ ...route, offset: 0, ...patch }, true);
  const filtered = !!(lessonId || folder || category || format || q || savedOnly);
  const changeScope = (library: MaterialItem['library'], groupId?: string) =>
    go({ page: 'materials', library, groupId, limit }, true);
  const switcher = <div className="mat-tabs">
    {(Object.keys(libraries) as MaterialItem['library'][]).map(scope =>
      (scope === 'personal' && role !== 'teacher' || scope === 'course' && role === 'admin') ? null :
        <button key={scope} type="button" aria-pressed={scope === library}
          onClick={() => scope === library ? reload() : changeScope(scope)}>{libraries[scope]}</button>)}
  </div>;
  // Off-page selections keep only identifiers and revisions. The server must
  // authorize the full batch again before a quiz can use any of it.
  useEffect(() => {
    if (!data || !selected.length) return;
    const valid = selected.filter(c => !data.items.some(i => i.id === c.id && (!i.quiz || i.revision !== c.revision)));
    if (valid.length !== selected.length) go({ ...route, selected: valid }, true);
  }, [data, selected, go, route]);
  if (!data) return <>{switcher}<Pending {...result} /></>;
  const course = library === 'course';
  const current = data.groups.find(g => g.id === groupId);
  const lesson = data.lessons.find(l => l.id === lessonId);
  return <>
    {switcher}
    {course && <div className="edu-controls mat-group">
      <Library size={19} />
      <select aria-label="选择教学班" value={groupId || ''}
        onChange={e => changeScope('course', e.target.value || undefined)}>
        <option value="">选择教学班</option>
        {groupId && !current && <option value={groupId}>当前教学班</option>}
        {data.groups.map(g => <option key={g.id} value={g.id}>{groupName(g)}</option>)}
      </select>
    </div>}
    {chooseGroup ? <div className="edu-quiet">{data.groups.length ? '选择教学班后查看课程资料' : '暂无可查看的教学班'}</div> : <>
      <div className="edu-controls mat-tools">
        <SearchField route={route} go={(r, replace) => r.q === q && !offset ? reload() : go(r, replace)} label="搜索资料" />
        <button type="button" className="mat-action" aria-pressed={!!savedOnly}
          onClick={() => filters({ savedOnly: savedOnly ? undefined : true })}>
          <Bookmark size={16} fill={savedOnly ? 'currentColor' : 'none'} />已收藏</button>
        <button type="button" className="mat-action" aria-label="刷新资料" onClick={reload}><RefreshCw size={16} /></button>
        {data.canUpload && <button type="button" className="edu-action mat-primary"
          onClick={() => go({ page: 'upload', library, groupId, lessonId, category, folder })}>
          <Upload size={16} />上传资料</button>}
      </div>
      <div className="edu-controls mat-filters">
        <Filter name="目录" options={data.folders} value={folder} change={folder => filters({ folder })} />
        <Filter name="分类" options={data.categories} value={category} change={category => filters({ category })} />
        <Filter name="格式" options={data.formats} value={format} change={format => filters({ format })} />
        {course && <select aria-label="筛选课次" value={lessonId || ''}
          onChange={e => filters({ lessonId: e.target.value || undefined })}>
          <option value="">全部课次</option>
          {lessonId && !lesson && <option value={lessonId}>本节课</option>}
          {data.lessons.map(l => <option key={l.id} value={l.id}>{stamp(l.startedAt)}</option>)}
        </select>}
        {filtered && <button className="mat-link" type="button" onClick={() => filters({
          savedOnly: undefined, lessonId: undefined, category: undefined, folder: undefined, format: undefined, q: undefined,
        })}>清除筛选</button>}
      </div>
      <div className="mat-count edu-controls">
        <span>共 {data.total} 份</span>
        {course && <div className="mat-sort">
          <button type="button" aria-pressed={orderBy !== 'lesson'} onClick={() => filters({ orderBy: 'category' })}>按分类</button>
          <button type="button" aria-pressed={orderBy === 'lesson'} onClick={() => filters({ orderBy: 'lesson' })}>按课次</button>
        </div>}
        <select aria-label="每页资料" value={limit} onChange={e => filters({ limit: Number(e.target.value) })}>
          {[3, 12, 24, 48].map(n => <option key={n} value={n}>每页 {n} 份</option>)}
        </select>
      </div>
      {!!selected.length && <div className="mat-selection">
        <strong>已选 {selected.length} 份</strong>
        <button type="button" className="mat-link" onClick={() => go({ ...route, selected: [] }, true)}>清空选择</button>
        <QuizCheck auth={auth} go={go} items={selected} key={JSON.stringify(selected)}
          invalidate={() => { go({ ...route, selected: [] }, true); reload(); }} />
      </div>}
      {data.items.length ? <FilesBySection {...props} data={data} /> :
        <div className="edu-empty"><FolderOpen size={30} />
          {offset ? '本页已无资料' : filtered ? '没有匹配的资料' : '暂无资料'}
          {!!offset && <button type="button" onClick={() => filters({})}>回到首页</button>}
        </div>}
      <Pager route={route} go={go} total={data.total} />
    </>}
  </>;
}

function Matches({ route, auth, go }: MaterialProps) {
  const result = useLibraryRead<{ items: MaterialHit[] }>(auth, 'retrieve', { q: route.q, groupId: route.groupId });
  if (!result.data) return <Pending {...result} />;
  if (!result.data.items.length) return <div className="edu-empty"><Files size={28} />没有匹配的资料</div>;
  return <div className="edu-list mat-matches">
    {result.data.items.map(item => <button type="button" key={item.id + item.groupId}
      aria-label={'打开资料 ' + item.title}
      onClick={() => go({ page: 'material', materialId: item.id, groupId: item.groupId || undefined })}>
      <span><strong>{item.title} · V{item.revision}</strong><small>{item.excerpt}</small></span>
      <ChevronRight size={17} />
    </button>)}
  </div>;
}

function Retrieval(props: MaterialProps) {
  const { route, go } = props;
  const [attempt, repeat] = useState(0);
  return <>
    <div className="edu-assistant"><i className="pet" /><div><strong>小铃检索</strong>
      <p>只检索当前空间内已授权的资料正文。</p></div></div>
    <SearchField route={route} go={(next, replace) => next.q === route.q ? repeat(n => n + 1) : go(next, replace)}
      label="检索关键词" submit="检索" />
    {route.q && <Matches key={attempt} {...props} />}
  </>;
}

export function Materials(props: MaterialProps) {
  const { route, previousRoute, back, auth, onAppearance } = props;
  const narrow = useMobileViewport();
  const mobile = (route.uploadNarrow ?? narrow) && props.user.active?.role !== 'admin';
  if (mobile && route.library !== 'tool') {
    if (route.page === 'materials') return <MobileMaterialList {...props} />;
    const upload = route.page === 'upload';
    // A live, read-only backdrop keeps the correct scope and filters without
    // retaining a stale list (or a copy of the original file) between routes.
    return <>
      {previousRoute?.page === 'materials' && previousRoute.library !== 'tool' &&
        <div inert aria-hidden="true"><MobileMaterialList {...props} route={previousRoute} backdrop /></div>}
      <MobileMaterialSheet title={upload ? '上传资料' : '资料详情'} back={back} busy={auth.busy} onAppearance={onAppearance}>
        {upload ? <UploadMaterial {...props} /> : <MaterialReader {...props} />}
      </MobileMaterialSheet>
    </>;
  }
  if (props.desktop && route.page === 'materials' && route.library !== 'tool')
    return <Suspense fallback={<div role="status">正在加载资料…</div>}><DesktopLibrary {...props}/></Suspense>;
  return <div className="edu-body mat-body">
    {route.page === 'upload' ? <UploadMaterial {...props} /> :
      route.page === 'material' ? <MaterialReader {...props} /> :
      route.library === 'tool' ? <Retrieval {...props} /> : <LibraryView {...props} />}
  </div>;
}
