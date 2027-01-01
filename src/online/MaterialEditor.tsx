import { createContext, lazy, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Bookmark, Check, CloudOff, CloudUpload, Download, FileUp, History, LockKeyhole, NotebookPen, RefreshCw, Trash2, Upload } from 'lucide-react';
import { TEACHER_MATERIAL_GROUPS } from '../types';
import { BunnyIcon } from '../components/assistant/Bunny';
import { useCourseRows } from './desktop-catalog-data';
import { read } from './Fields';
import { dayNames, errorText, timeText, useAcademic, useMutation } from './study';
import { Pending } from './StudyTools';
import type { MaterialDetail, MaterialList } from './material-api';
import {
  Format, QuizCheck, accessChanged, fileSize, groupName, libraries, refFor, stamp, useLibraryRead,
  type MaterialGroup, type MaterialProps,
} from './MaterialTools';
import {
  DeliverMaterial, InMaterialSheet, MobileFileDetail, MobileTargets, MobileUploadStart, type Delivery,
} from './MobileMaterialEditor';
import './desktop-material-editor.css';
export { MobileMaterialSheet } from './MobileMaterialEditor';

const DesktopMaterialReader = lazy(() => import('./DesktopMaterialReader').then(m => ({ default: m.DesktopMaterialReader })));

type Grant = MaterialDetail['grants'][number];
type Rights = Pick<Grant, 'download' | 'retrieve' | 'quiz'>;
type Editor = MaterialProps & { data: MaterialList; previous?: MaterialDetail };
const grantNames = { download: '下载', retrieve: '小铃检索', quiz: '出题' };
const keys = Object.keys(grantNames) as (keyof Rights)[];
const primary = (item: MaterialDetail) => item.grants.find(g => g.groupId === item.groupId);
const rights = (form: HTMLFormElement): Rights => {
  const get = read(form);
  return { download: !!get('download'), retrieve: !!get('retrieve'), quiz: !!get('quiz') };
};
function rightsText(values: Rights) {
  const labels = keys.filter(k => values[k]).map(k => grantNames[k]);
  return labels.length ? '允许查看、' + labels.join('、') : '仅允许查看';
}
function Permissions({ values, desktop }: { values?: Rights; desktop?: boolean }) {
  return <div className="mat-permissions">
    {keys.map(key => <label key={key} data-right={key}>
      {desktop && (key === 'retrieve' ? <BunnyIcon size={20}/> : key === 'download' ? <Download size={18}/> : <NotebookPen size={18}/>)}
      <input type="checkbox" name={key} defaultChecked={values?.[key] ?? true} />允许{grantNames[key]}
    </label>)}
  </div>;
}

function EditorColumn({ desktop, children }: { desktop?: boolean; children: ReactNode }) {
  return desktop ? <div className="pc-mat-column">{children}</div> : <>{children}</>;
}

// Publishing is authorized by the materials API. The timetable supplies
// enrollment counts and distinguishes classes with identical names.
type CourseRows = ReturnType<typeof useCourseRows>;
const ClassCatalog = createContext<CourseRows | undefined>(undefined);
function WithClasses({ auth, children }: Pick<MaterialProps, 'auth'> & { children: ReactNode }) {
  const rows = useCourseRows(auth, false, undefined, true);
  return <ClassCatalog.Provider value={rows}>{children}</ClassCatalog.Provider>;
}

function classLabel(groups: MaterialGroup[], rows?: CourseRows) {
  if (!rows) return groupName;
  const catalog = new Map(rows.data?.items.map(g => [g.id, g]));
  const repeated = (values: string[]) => {
    const seen = new Set<string>();
    const duplicates = new Set<string>();
    for (const value of values) {
      if (seen.has(value)) duplicates.add(value);
      seen.add(value);
    }
    return duplicates;
  };
  const duplicates = repeated(groups.map(groupName));
  if (!duplicates.size) return groupName;
  const qualified = (g: MaterialGroup) => {
    const info = catalog.get(g.id);
    return !duplicates.has(groupName(g)) || !info ? groupName(g) :
      [groupName(g), info.termName, dayNames[info.weekday] + ' ' + timeText(info.startMin), info.room].filter(Boolean).join(' · ');
  };
  const collisions = repeated(groups.map(qualified));
  const suffixes = repeated(groups.map(g => g.id.slice(-6)));
  return (g: MaterialGroup) => {
    const name = qualified(g);
    const tail = g.id.slice(-6);
    return !collisions.has(name) ? name : name + ' · 班级标识 ' + (suffixes.has(tail) ? g.id : tail);
  };
}

function DesktopTargets({ label, groups, selected, toggle, editing }: {
  groups: MaterialGroup[]; selected: string[]; toggle: (id: string) => void; editing?: string; label: typeof groupName;
}) {
  const { data, error, reload } = useContext(ClassCatalog) || {};
  const catalog = new Map(data?.items.map(g => [g.id, g]));
  const unique = new Set(groups.map(g => g.name)).size === groups.length;
  const members = selected.map(id => catalog.get(id)?.memberCount);
  const total = members.length && members.every(n => n !== undefined) ?
    members.reduce((sum, n) => sum + n, 0) : undefined;
  return <div className="pc-mat-targets">
    <div className="pc-mat-heading">
      <strong>{editing === undefined ? '下发班级' : '班级共享'}</strong>
      <small>{editing === undefined ? '已选 ' + selected.length + ' / ' + groups.length : selected.length + ' 个班'}</small>
    </div>
    <div className="pc-mat-classes">
      {groups.map(g => {
        const info = catalog.get(g.id);
        const checked = selected.includes(g.id);
        return <button key={g.id} type="button" aria-pressed={editing === undefined ? checked : editing === g.id}
          aria-label={label(g)} onClick={() => toggle(g.id)} data-shared={checked}>
          <i aria-hidden="true">{checked && <Check size={16}/>}</i>
          <span>{unique && label(g) === groupName(g) ? g.name : label(g)}</span>
          <small>{!g.canPublish ? '共享已失效' : info && info.memberCount + ' 人'}</small>
        </button>;
      })}
    </div>
    {editing === undefined && total !== undefined && <b>{selected.length} 个班　·　{total} 人次</b>}
    {error && <button type="button" onClick={reload}>重新读取班级人数</button>}
  </div>;
}

async function checkFile(file: File) {
  const invalid = '文件不完整或格式不符，请检查原件。';
  if (file.size > 12 * 1024 * 1024) return '单个文件不能超过 12 MiB。';
  if (!file.size || !/^.+\.(txt|md|pdf|docx|pptx|xlsx|png|jpe?g)$/i.test(file.name)) return invalid;
  if (/\.(txt|md)$/i.test(file.name)) {
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      if (!text.trim() || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)) return invalid;
      if (text.length > 60000) return '纯文本资料限 60000 字符，请分篇上传。';
    } catch { return invalid; }
  }
  return '';
}

function UploadForm({ auth, route, go, user, data, previous, desktop, back }: Editor) {
  const { library, groupId } = route;
  const mobile = useContext(InMaterialSheet);
  const catalog = useContext(ClassCatalog);
  const label = useMemo(() => classLabel(data.groups, catalog), [data.groups, catalog]);
  const { saving, write } = useMutation(auth);
  const [file, choose] = useState<File>();
  const [checked, inspected] = useState<{ file: File; error: string }>();
  const [title, name] = useState(previous?.title || '');
  const [problem, report] = useState('');
  const [dirty, edit] = useState(false);
  const [category, changeCategory] = useState(previous?.category || route.category || '课堂课件');
  const [selected, select] = useState<string[]>([]);
  const [delivery, deliver] = useState<Delivery>();
  useEffect(() => {
    if (!file) return;
    let current = true;
    void checkFile(file).then(error => { if (current) inspected({ file, error }); });
    return () => { current = false; };
  }, [file]);
  const fileError = checked?.file === file ? checked?.error : '';
  const checking = !!file && file !== checked?.file;
  if (!library || library === 'tool' || !data.canUpload || (previous && !previous.manage))
    return <div className="edu-quiet">当前身份没有上传权限</div>;
  if (delivery) return <DeliverMaterial delivery={delivery} auth={auth} go={go} desktop={desktop}/>;
  const choices = (mobile || desktop) && library === 'personal' && !previous ? data.groups.filter(g => g.canPublish) : [];
  const groups = choices.filter(g => selected.includes(g.id));
  const course = data.groups.find(g => g.id === groupId);
  const shared = data.groups.filter(g => g.canPublish && previous?.grants.some(grant =>
    grant.active && grant.groupId === g.id && g.id !== previous.groupId)).map(label);
  const target = course ? label(course) : library === 'school' ? user.active?.workspaceName + ' · 全校' :
    shared.length ? '个人资料 · 本人权限' : '仅自己可见';
  const auto = !!file && /\.(txt|md)$/i.test(file.name);
  const lessonId = previous?.lessonId || route.lessonId;
  const categories = [...new Set([...TEACHER_MATERIAL_GROUPS, ...data.categories])];
  const filename = (file?: File) => file?.name.replace(/\.[^.]+$/, '').slice(0, 120) || '';
  function pick(next?: File) {
    if (!title.trim() || (!previous && title === filename(file))) name(filename(next));
    choose(next);
  }
  function changed() { edit(true); report(''); }
  function setCategory(value: string) {
    if (value === '私人草稿' && category !== value) select([]);
    changeCategory(value);
  }
  const toggle = (id: string) => {
    changed();
    select(ids => ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id]);
  };
  const submit = groups.length ? '上传并下发 ' + groups.length + ' 个班' : '确认上传';
  return <form className={desktop ? 'mat-editor pc-mat-upload' : 'mat-editor'} method="post" data-draft={dirty ? '' : undefined}
    onChange={changed} onSubmit={event => {
      event.preventDefault();
      if (!file || checking || fileError) return;
      const form = event.currentTarget;
      const get = read(form);
      const permissions = rights(form);
      const meta = {
        library, groupId, lessonId: get('lessonId') || undefined, id: previous?.id, revision: previous?.revision,
        title: title.trim(), folder: get('folder').trim(), category: get('category').trim(),
        summary: get('summary').trim() || undefined, body: auto ? undefined : get('body').trim() || undefined,
        ...permissions,
      };
      if (!meta.title || !meta.folder || !meta.category) return report('请填写资料名称、目录和分类。');
      const lesson = data.lessons.find(l => l.id === meta.lessonId);
      const scope = groups.length ? '个人资料 · 同步至 ' + groups.map(label).join('、') :
        target + (lesson ? ' · ' + stamp(lesson.startedAt) : '');
      const replace = shared.length ? '\n同步新版本至 ' + shared.join('、') + '，沿用各班权限。' : '';
      if (!window.confirm('确认上传「' + meta.title + '」' + (previous ? '的新版本' : '') + '？\n' +
        scope + '\n' + rightsText(meta) + replace)) return;
      const body = new FormData();
      body.append('meta', JSON.stringify(meta));
      body.append('file', file);
      report('');
      write<MaterialDetail>('/materials/upload', body, item => {
        if (groups.length) {
          deliver({ item, groups, rights: permissions, labels: desktop ? groups.map(label) : undefined });
          return;
        }
        go({ page: 'material', materialId: item.id, groupId: item.groupId || undefined }, true);
        auth.notify('资料已上传');
      }, e => report(errorText(e)));
    }}>
    <fieldset className="fields" disabled={saving}>
      {desktop && (problem || saving || fileError) &&
        <div className="pc-mat-notice" role={saving ? 'status' : 'alert'}>
          {saving ? <CloudUpload size={20}/> : <CloudOff size={20}/>}
          <span>{saving ? '正在上传并校验…' : problem || fileError}</span>
          {file && <small>{fileSize(file.size)}</small>}
        </div>}
      <EditorColumn desktop={desktop}>
        {desktop && <div className="pc-mat-heading"><strong>资料信息</strong>
          <small>{file ? file.name.split('.').at(-1)?.toUpperCase() : libraries[library]}</small></div>}
        {mobile ? <MobileUploadStart {...{ file, fileError, pick, title, name, category, setCategory }}
          target={previous ? target + ' · V' + previous.revision + ' → V' + (previous.revision + 1) :
            groups.length ? '按所选班级同步' : target} edit={changed} /> : <>
          {!desktop && <div className="mat-target"><small>{libraries[library]}{previous && ' · V' + previous.revision + ' → V' +
            (previous.revision + 1)}</small><strong>{target}</strong>
            {shared.length > 0 && <small>新版本将同步到 {shared.join('、')}。</small>}
          </div>}
          <label className="mat-file">
            <FileUp size={26} />
            <strong>{file ? file.name : '选择本机文件'}</strong>
            <small>{file ? file.name.split('.').at(-1)?.toUpperCase() + ' · ' + fileSize(file.size) + (desktop ? '' : ' · 点击重选') :
              'TXT、MD、PDF、DOCX、PPTX、XLSX、PNG、JPG、JPEG'}</small>
            {desktop ? <b>{file ? '重新选择' : '选择文件'}</b> : <small>单份上限 12 MiB · 空间总额 512 MiB</small>}
            <input type="file" required aria-label="选择本机文件" accept=".txt,.md,.pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg"
              onChange={e => pick(e.target.files?.[0])} />
          </label>
          {!desktop && fileError && <p role="alert" className="mat-error">{fileError}</p>}
          <label className="mat-field">资料名称
            <input name="title" aria-label="资料名称" required value={title} maxLength={120} onChange={e => name(e.target.value)} />
          </label>
        </>}
        {mobile && shared.length > 0 && <small>新版本将同步到 {shared.join('、')}。</small>}
        <div className="mat-pair" hidden={mobile && !file && !previous}>
          <label className="mat-field">目录
            <input name="folder" required maxLength={60} aria-label="目录" list="mat-folders"
              defaultValue={previous?.folder || route.folder || '未分组'} />
            <datalist id="mat-folders">{data.folders.map(f => <option key={f} value={f} />)}</datalist>
          </label>
          <label className="mat-field">{mobile ? '自定义分类' : '分类'}
            <input name="category" required maxLength={40} aria-label="分类" list="mat-categories"
              value={category} onChange={e => setCategory(e.target.value)} />
            <datalist id="mat-categories">{categories.map(c => <option key={c} value={c} />)}</datalist>
          </label>
        </div>
        {course && <label className="mat-field">关联课次
          <select name="lessonId" aria-label="关联课次" defaultValue={lessonId || ''}>
            <option value="">不关联课次</option>
            {data.lessons.map(l => <option key={l.id} value={l.id}>{stamp(l.startedAt)}</option>)}
          </select>
        </label>}
        {mobile && !file && <div className="me-types" aria-label="支持的文件格式">
          {['PPTX','PDF','DOCX','XLSX','图片','TXT','MD'].map(type=><span key={type}>{type}</span>)}
        </div>}
        {mobile && choices.length > 0 && <MobileTargets groups={choices} selected={selected} toggle={toggle}/>}
        {mobile && file && <small>单份上限 12 MiB · 空间总额 512 MiB</small>}
        <label className="mat-field" hidden={mobile && !file}>摘要
          <textarea rows={2} name="summary" aria-label="摘要" maxLength={1000} placeholder="选填，供阅读时快速了解内容" />
        </label>
        {auto ? <p>将自动提取 UTF-8 文本作为正文，最多 60000 字符。</p> :
          <label className="mat-field" hidden={mobile && !file}>正文
            <textarea rows={4} name="body" aria-label="正文" maxLength={60000}
              placeholder="选填，粘贴原文供检索。仅 TXT、MD 自动提取正文。" />
          </label>}
      </EditorColumn>
      <EditorColumn desktop={desktop}>
        {desktop && (choices.length ? <DesktopTargets label={label} groups={choices} selected={selected} toggle={toggle}/> :
          <div className="pc-mat-scope">
            <div className="pc-mat-heading"><strong>{libraries[library]}</strong>
              {previous && <small>V{previous.revision} → V{previous.revision + 1}</small>}
            </div>
            <b>{target}</b>
            {shared.length > 0 && <small>同步至 {shared.join('、')}，沿用各班权限。</small>}
          </div>)}
        {(!mobile || !!file || !!previous) && <Permissions desktop={desktop} values={previous && primary(previous)} />}
        {desktop && choices.length > 0 && !groups.length && <small>仅自己可见</small>}
      </EditorColumn>
      {!desktop && problem && <p role="alert" className="mat-error">{problem}</p>}
      <EditorColumn desktop={desktop}>
        {desktop && <><small>单份上限 12 MiB · 空间总额 512 MiB</small>
          <button type="button" onClick={back}>取消</button></>}
        <button type="submit" className="primary" disabled={checking || !!fileError || desktop && !file}
          aria-label={desktop && problem ? submit : undefined}>
          {!mobile && (desktop && problem ? <RefreshCw size={18}/> : <Upload size={18} />)}
          {checking ? '正在检查文件…' : saving ? '正在上传并校验…' : desktop && problem ? '重试上传' : submit}
        </button>
      </EditorColumn>
    </fieldset>
  </form>;
}

function ReplaceMaterial(props: Editor) {
  const { route, auth } = props;
  const result = useAcademic<MaterialDetail>(auth, '/materials/detail', { id: route.materialId, groupId: route.groupId });
  return result.data ? <UploadForm {...props} previous={result.data} /> : <Pending {...result} />;
}

export function UploadMaterial(props: MaterialProps) {
  const { auth, route } = props;
  const result = useAcademic<MaterialList>(auth, '/materials/list', {
    library: route.library, groupId: route.groupId, limit: 1,
  });
  if (!result.data) return <Pending {...result} />;
  const form = route.materialId ? <ReplaceMaterial {...props} data={result.data} /> : <UploadForm {...props} data={result.data} />;
  return props.desktop ? <WithClasses auth={auth}>{form}</WithClasses> : form;
}

type Manager = MaterialProps & {
  item: MaterialDetail; saving: boolean; chosen: string; choose: (id: string) => void;
  save: (groupId: string | undefined, active: boolean, values: Rights) => void;
};

function GrantManager({ item, auth, user, saving, save, chosen, choose, desktop }: Manager) {
  const { library } = item;
  const catalog = useContext(ClassCatalog);
  const result = useAcademic<MaterialList>(auth, '/materials/list', {
    library, groupId: item.groupId || undefined, limit: 1,
  });
  if (!result.data) return <Pending {...result} />;
  const label = classLabel(result.data.groups, catalog);
  const personal = library === 'personal';
  const assigned = (id: string) => item.grants.some(g => g.groupId === id && g.active);
  const groups = result.data.groups.filter(g => g.canPublish || personal && assigned(g.id));
  const shared = personal ? groups.filter(g => g.canPublish && assigned(g.id)) : [];
  const groupId = personal ? chosen || undefined : item.groupId || undefined;
  const course = groups.find(g => g.id === groupId);
  const target = course ? label(course) : personal ? '个人资料' : user.active?.workspaceName + ' · 全校';
  const grant = item.grants.find(g => g.groupId === (groupId || null));
  const share = personal && !!groupId;
  const action = share && !grant?.active ? '下发到班级' : '保存权限';
  const valid = !groupId || !!course?.canPublish;
  return <form className="mat-panel" onSubmit={event => {
    event.preventDefault();
    const values = rights(event.currentTarget);
    if (valid && window.confirm('确认' + action + '？\n「' + item.title + '」 · V' + item.revision +
        '\n' + target + '\n' + rightsText(values))) save(groupId, true, values);
  }}>
    <fieldset disabled={saving} className="fields">
      {desktop && personal && groups.length ?
        <DesktopTargets label={label} groups={groups} selected={shared.map(g => g.id)} toggle={choose} editing={chosen}/> :
        <strong className="mat-label"><LockKeyhole size={17} />权限与共享</strong>}
      {personal && <label className="mat-field">下发班级
        <select aria-label="下发班级" value={chosen} onChange={e => choose(e.target.value)}>
          <option value="">个人资料 · 本人权限</option>
          {groups.map(g => <option key={g.id} value={g.id}>
            {label(g)}{!g.canPublish ? ' · 共享已失效' : assigned(g.id) ? ' · 已共享' : ''}
          </option>)}
        </select>
      </label>}
      {!desktop && !!shared.length && <small>已共享至 {shared.map(groupName).join('、')}</small>}
      {!personal && <p>{target}</p>}
      {valid ? <Permissions desktop={desktop} key={groupId || 'root'} values={grant?.active ? grant : primary(item)} /> :
        <p>已失去对这个班级的发放权限。</p>}
      <div className="mat-actions">
        {valid && <button type="submit" className="mat-action"><Check size={17} />{action}</button>}
        {share && grant?.active && course && <button type="button" className="mat-danger" onClick={() => {
          if (window.confirm('确认解除「' + item.title + '」对' + target + '的共享？')) save(groupId, false, grant);
        }}>解除共享</button>}
      </div>
    </fieldset>
  </form>;
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function MaterialReader(props: MaterialProps) {
  const { route, auth, go } = props;
  const mobile = useContext(InMaterialSheet);
  const result = useLibraryRead<MaterialDetail>(auth, 'detail', { id: route.materialId, groupId: route.groupId });
  const { saving, write } = useMutation(auth);
  const [chosen, choose] = useState('');
  const { data: item, reload } = result;
  if (!item) return <Pending {...result} />;
  const { id, revision, library } = item;
  const ref = refFor(item);
  const groupId = ref.groupId;
  const fail = (e: unknown) => {
    auth.notify(errorText(e));
    if (accessChanged(e)) reload();
  };
  const download = () => write<Blob>('/materials/download', ref, blob => triggerDownload(blob, item.filename), fail);
  const bookmark = () => write('/materials/bookmark', { id, groupId, saved: !item.saved }, reload, fail);
  const management = item.manage && <>
    <div className="mat-panel">
      <div className="mat-actions"><strong className="mat-label"><History size={18} />版本记录</strong>
        <button type="button" className="mat-action" disabled={saving} onClick={() => go({
          page: 'upload', materialId: id, library, groupId,
        })}><Upload size={16} />上传新版本</button>
      </div>
      {item.versions.map(v => <div key={v.revision} className="mat-version">
        <span>V{v.revision} · {v.filename}</span><small>{stamp(v.createdAt)}</small>
      </div>)}
    </div>
    <GrantManager {...props} item={item} saving={saving} chosen={chosen} choose={choose}
      save={(groupId, active, values) => write('/materials/grant', {
        id, revision, groupId, active, download: values.download, retrieve: values.retrieve, quiz: values.quiz,
      }, () => { reload(); auth.notify(active ? '权限已保存' : '已解除共享'); }, fail)} />
    <button type="button" className="edu-drop" disabled={saving} onClick={() => {
      if (!window.confirm('确认从所有范围撤回「' + item.title + '」？撤回后将无法继续查看或下载。')) return;
      write('/materials/withdraw', { id, revision }, () => {
        go({ page: 'materials', library, groupId }, true);
        auth.notify('资料已撤回');
      }, fail);
    }}><Trash2 size={16} />撤回资料</button>
  </>;
  if (props.desktop && !mobile) return <DesktopMaterialReader {...props} {...{ item, saving, bookmark, download, reload }}
    management={management && <WithClasses auth={auth}><div className="pc-mat-management">{management}</div></WithClasses>} />;
  return <>
    {mobile ? <MobileFileDetail {...{ auth, user:props.user, item, saving, bookmark, download, go }} /> : <>
    <header className="mat-title">
      <Format format={item.format} />
      <div><small>{groupId ? '课程资料' : libraries[library]} · {item.folder || '未分组'} / {item.category || '未分类'}</small>
        <strong>{item.title}</strong>
        {item.lessonAt && <small>关联课次 · {stamp(item.lessonAt)}</small>}
      </div>
    </header>
    <div className="mat-panel">
      <strong>原件 · V{revision}</strong>
      <div>{item.filename}<small>{fileSize(item.byteSize)} · {stamp(item.updatedAt)} 更新</small></div>
      <div className="mat-actions">
        {item.download ? <button type="button" className="mat-action mat-primary" disabled={saving}
          onClick={download}>
          <Download size={17} />下载原件</button> : <small>未开放原件下载</small>}
        <button type="button" className="mat-action" disabled={saving} aria-pressed={item.saved}
          onClick={bookmark}>
          <Bookmark size={16} fill={item.saved ? 'currentColor' : 'none'} />{item.saved ? '取消收藏' : '收藏'}</button>
        {item.quiz && <QuizCheck auth={auth} go={go} items={[ref]} invalidate={reload} />}
      </div>
    </div>
    <article className="mat-panel">
      <strong>摘要</strong>
      <p className="mat-text">{item.summary || '暂无摘要'}</p>
      <strong>{/^(txt|md)$/i.test(item.format) ? '解析正文' : '补充正文'}</strong>
      <p className="mat-text">{item.body || '暂无正文'}</p>
      {item.retrieve && groupId && (item.body || item.summary) && <button type="button" className="mat-action"
        onClick={()=>go({page:'agent',kind:'outline',groupId,materialId:id,agentRevision:revision})}>小铃导读</button>}
      <small>{item.retrieve && item.body ? '允许小铃检索正文' : '小铃无法检索此资料的正文'}</small>
    </article>
    </>}
    {mobile && auth.message && <div className="me-notice" role="status">{auth.message}</div>}
    {mobile && item.quiz && <div className="mat-actions">
      <QuizCheck auth={auth} go={go} items={[ref]} invalidate={reload} />
    </div>}
    {management}
  </>;
}
