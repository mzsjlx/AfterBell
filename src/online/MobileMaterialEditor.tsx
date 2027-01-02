import { createContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Bookmark, Check, ChevronRight, CloudOff, CloudUpload, Download, NotebookPen, RefreshCw, SwatchBook } from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import { BookCoverArt } from '../components/mobile/BookCoverArt';
import { SoftCloseIcon, SoftFolderPlusIcon } from '../components/mobile/MuseIcons';
import { requestKey } from './auth';
import type { MaterialDetail } from './material-api';
import { fileSize, groupName, stamp, type MaterialGroup, type MaterialProps } from './MaterialTools';
import { errorText, useAcademic } from './study';
import type { StudentTasks } from './paper-api';
import './mobile-material-editor.css';

export const InMaterialSheet = createContext(false);

export function MobileMaterialSheet({ title, busy, back, onAppearance, children }: {
  title: string; busy: boolean; children: ReactNode;
} & Pick<MaterialProps, 'back' | 'onAppearance'>) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const sheet = ref.current!;
    sheet.showModal();
    return () => sheet.close();
  }, []);
  function dismiss() {
    if (!busy && !ref.current?.querySelector('[data-delivering], .mat-editor fieldset:disabled')) back();
  }
  return <dialog className="me-sheet mat-body" ref={ref} aria-label={title}
    onCancel={event => { if (event.target !== event.currentTarget) return; event.preventDefault(); dismiss(); }}
    onClick={event => {
      if (event.currentTarget !== event.target) return;
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientY < box.top || event.clientX < box.left || event.clientX > box.right) dismiss();
    }}>
    <div className="me-handle" aria-hidden="true" />
    <div className="me-tools" style={{justifyContent:'flex-end'}}>
      <button type="button" aria-label="返回" title="关闭" disabled={busy} onClick={dismiss}><SoftCloseIcon /></button>
    </div>
    <InMaterialSheet.Provider value={true}>{children}</InMaterialSheet.Provider>
  </dialog>;
}

export function MobileFileDetail({ auth, user, item, saving, bookmark, download, go }: {
  item: MaterialDetail; saving: boolean; bookmark: () => void; download: () => void;
} & Pick<MaterialProps, 'go' | 'auth' | 'user'>) {
  const { groupId, id, revision, body, summary } = item;
  const format = item.format.toUpperCase();
  const plain = /^(txt|md)$/i.test(format);
  const guide = item.retrieve && groupId && (body || summary);
  const { data, error, reload } = useAcademic<StudentTasks>(auth, '/papers/tasks',
    { groupId, materialId:id, materialRevision:revision }, user.active?.role==='student');
  // A previous API may return all tasks. Only a scoped response can supply these links.
  const tasks = data?.materialId===id ? data.items : [];
  const related = tasks.length>0;
  const content = <div className="me-content">
    <p>{body || '暂无正文'}</p>
    <details className="me-properties">
      <summary>文件信息</summary>
      <dl>{[['原件',item.filename],['分类',item.category],['目录',item.folder],['更新',stamp(item.updatedAt)]].map(([key,value])=>
        value && <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
    </details>
    <small>{item.retrieve && body ? '允许小铃检索正文' : '小铃无法检索此资料的正文'}</small>
  </div>;
  const permission = item.download ? '下载原件' : '未开放原件下载';
  const info = fileSize(item.byteSize);
  return <article className="me-file">
    <div className="me-top">
      <div className="me-cover" aria-hidden="true">
        <BookCoverArt index={0} circuits={false} /><b>{format}</b>
      </div>
      <div>
        <small>{item.lessonAt ? stamp(item.lessonAt) : item.folder && item.folder!=='未分组' ? item.folder : item.category}</small>
        <h2>{item.title}</h2>
        {related ? <button type="button" className="me-original" aria-label={permission} disabled={saving || !item.download}
          onClick={download}>{info}{item.download ? <Download size={15}/> : '　仅阅读'}</button> : <small>{info}</small>}
      </div>
      <button type="button" disabled={saving} aria-pressed={item.saved}
        aria-label={item.saved ? '取消收藏' : '收藏'} onClick={bookmark}>
        <Bookmark size={22} fill={item.saved ? 'currentColor' : 'none'} />
      </button>
    </div>
    {related ? <>
      <details open={plain && !!body && body.length <= 160}>
        <summary className="me-summary" aria-label={'查看正文 ' + (summary || item.title)}>
          {summary || '查看正文'}<ChevronRight size={16}/>
        </summary>
        {content}
      </details>
      {tasks.map(task=><button type="button" className="me-link" key={task.recipientId}
        aria-label={'打开作业 '+task.title} onClick={()=>go({page:'answer',recipientId:task.recipientId})}>
        <NotebookPen size={18}/><span>{task.title}</span><small>{task.count} 题</small><ChevronRight size={16}/>
      </button>)}
    </> : <>
      <p className="me-summary">{summary || '暂无摘要'}</p>
      <details open={plain && !!body && body.length <= 160}>
        <summary className="me-link"><NotebookPen size={18} /><span>{plain ? '解析正文' : '补充正文'}</span>
          <small>{body ? body.length + ' 字' : '暂无正文'}</small><ChevronRight size={16} />
        </summary>
        {content}
      </details>
      <button type="button" className="me-link" disabled={saving || !item.download}
        aria-label={permission} onClick={download}>
        <Download size={18} /><span>{permission}</span><small>V{revision}</small><ChevronRight size={16} />
      </button>
      {error && <button type="button" className="me-link" onClick={reload}>重新加载关联作业</button>}
    </>}
    {guide && <button type="button" className="me-cta" aria-label="小铃导读"
      onClick={() => go({ page: 'agent', kind: 'outline', groupId, materialId: id, agentRevision: revision })}>
      <BunnyIcon size={20} strokeWidth={2} />让小铃导读这份资料
    </button>}
  </article>;
}

// The named field is either the selected preset or the custom input, never both.
export function MobileUploadStart({ target, file, fileError, pick, title, name, category, categories, setCategory }: {
  target: string; file?: File; fileError?: string; pick: (file?: File) => void;
  title: string; name: (value: string) => void; category: string; setCategory: (value: string) => void;
  categories: string[];
}) {
  const [custom,setCustom]=useState(()=>!categories.includes(category));
  return <>
    <div className="me-heading"><strong>上传资料</strong><small>{target.replaceAll(' · ','　')}</small></div>
    <label className="me-choose">
      <SoftFolderPlusIcon size={20} />
      <span><strong>{file ? file.name : '文档或图片'}</strong>
        <small>{file ? fileSize(file.size) : '单份上限 12 MiB'}</small></span>
      <b>{file ? '重新选择' : '选择文件'}</b>
      <input required type="file" aria-label="选择本机文件" accept=".txt,.md,.pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg"
        onChange={e => pick(e.target.files?.[0])} />
    </label>
    {fileError && <p role="alert" className="mat-error">{fileError}</p>}
    <input value={title} required type="text" name="title" aria-label="资料名称" placeholder="资料名称"
      maxLength={120} onChange={e => name(e.target.value)} />
    <label className="me-category">资料分类
      <select aria-label="资料分类" name={custom?undefined:'category'} value={custom?'':category}
        onChange={e=>{setCustom(!e.target.value);setCategory(e.target.value);}}>
        {categories.map(option=><option key={option} value={option}>{option}</option>)}
        <option value="">自定义分类</option>
      </select>
    </label>
    {custom && <input type="text" required maxLength={40} name="category" aria-label="自定义分类"
      placeholder="输入分类名称" value={category} onChange={e=>setCategory(e.target.value)}/>}
  </>;
}

export function MobileTargets({ groups, selected, toggle }: {
  groups: MaterialGroup[]; selected: string[]; toggle: (id: string) => void;
}) {
  const unique = new Set(groups.map(g => g.name)).size === groups.length;
  return <details className="me-options me-targets">
    <summary>下发班级{selected.length>0 && <b>{selected.length}</b>}</summary>
    <div>{groups.map(g => <button key={g.id} type="button" aria-pressed={selected.includes(g.id)}
      aria-label={groupName(g)} onClick={() => toggle(g.id)}>
      {selected.includes(g.id) && <Check size={12} />}<span>{unique ? g.name : g.course+'　'+g.name}</span>
    </button>)}</div>
  </details>;
}

type Rights = Pick<MaterialDetail, 'download' | 'quiz' | 'retrieve'>;
export type Delivery = { item: MaterialDetail; groups: MaterialGroup[]; rights: Rights; labels?: string[] };

// Upload has already committed. One receipt key per grant lets the teacher
// retry an interrupted request without uploading again or replaying other grants.
export function DeliverMaterial({ delivery, auth, go, desktop }: Pick<MaterialProps, 'auth' | 'go' | 'desktop'> & { delivery: Delivery }) {
  const { item, groups, rights } = delivery;
  const [keys] = useState(() => groups.map(() => requestKey()));
  const [index, advance] = useState(0);
  const [problem, report] = useState('');
  const client = useRef({ auth, go });
  client.current = { auth, go };
  useEffect(() => {
    if (problem) return;
    const controller = new AbortController();
    const { signal } = controller;
    const group = groups[index];
    void client.current.auth.academic<MaterialDetail>('/materials/grant', {
      id: item.id, revision: item.revision, groupId: group.id, active: true, ...rights,
    }, signal, keys[index]).then(result => {
      if (signal.aborted) return;
      if (!result.grants.some(g => g.groupId === group.id && g.active)) {
        report('当前共享状态已变化，请在资料详情核对。');
      } else if (index + 1 < groups.length) {
        advance(index + 1);
      } else {
        client.current.go({ page: 'material', materialId: item.id }, true);
        client.current.auth.notify('已上传并下发 ' + groups.length + ' 个班');
      }
    }, e => { if (!signal.aborted) report(errorText(e)); });
    return () => controller.abort();
  }, [groups, index, item, keys, problem, rights]);
  if (desktop) return <div className="me-delivery" data-edited="true" data-delivering={problem ? undefined : ''} role="status">
    <div className="pc-mat-notice" role={problem ? 'alert' : undefined}>
      {problem ? <CloudOff size={20}/> : <CloudUpload size={20}/>}
      <span>{problem || '正在下发…'}</span>
    </div>
    <div className="pc-mat-receipt">
      <div>
        <strong>{item.title} 已保存至我的资料</strong>
        <p>{item.filename}　·　{fileSize(item.byteSize)}　·　V{item.revision}</p>
      </div>
      <div>
        <p>已确认 {index} / {groups.length} 个班 · {delivery.labels?.[index] || groupName(groups[index])}</p>
        <ol>{groups.map((group, n) =>
          <li key={group.id}>
            <span>{delivery.labels?.[n] || groupName(group)}</span>
            <small>{n < index ? <><Check size={16}/>已确认</> : n > index ? '待下发' : problem ? '待确认' : '下发中'}</small>
          </li>)}</ol>
      </div>
    </div>
    {problem && <div className="pc-mat-retry">
      <button type="button" onClick={() => go({ page: 'material', materialId: item.id }, true)}>查看资料和共享状态</button>
      <button type="button" className="me-cta" onClick={() => report('')}><RefreshCw size={17}/>重试并继续下发</button>
    </div>}
  </div>;
  return <div className="me-delivery" data-delivering={problem ? undefined : ''} role="status">
    <strong>{item.title} 已保存至我的资料</strong>
    <p>已确认 {index} / {groups.length} 个班　{groups[index].name}</p>
    {problem ? <>
      <p role="alert" className="mat-error">{problem}</p>
      <button type="button" className="me-cta" onClick={() => report('')}>重试并继续下发</button>
      <button type="button" onClick={() => go({ page: 'material', materialId: item.id }, true)}>查看资料和共享状态</button>
    </> : <p>正在下发…</p>}
  </div>;
}
