import { useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, Bookmark, Download, Maximize, Minus, NotebookPen, Plus, X } from 'lucide-react';
import { BunnyIcon } from '../components/assistant/Bunny';
import { MaterialCover } from './MaterialCover';
import { triggerDownload } from './MaterialEditor';
import {
  accessChanged, fileSize, groupName, libraries, QuizCheck, refFor, stamp, useLibraryRead,
  type MaterialGroup, type MaterialProps,
} from './MaterialTools';
import type { MaterialDetail, MaterialItem } from './material-api';
import type { StudentTasks } from './paper-api';
import { errorText, useAcademic, useMutation } from './study';
import { Pending } from './StudyTools';
import './desktop-material-reader.css';

type Actions = {
  item: MaterialDetail; saving: boolean; bookmark: () => void; download: () => void;
};
type Reader = MaterialProps & Actions & { reload: () => void; management: ReactNode };
type Preview = MaterialProps & {
  item: MaterialItem; groups: MaterialGroup[]; close: () => void; refresh: () => void;
};
type Details = Pick<MaterialProps, 'auth' | 'go'> & { item: MaterialDetail };

function Original({ item, saving, bookmark, download }: Actions) {
  const saved = item.saved ? '取消收藏' : '收藏';
  return <>
    <button type="button" aria-label={saved} title={saved} aria-pressed={item.saved} disabled={saving}
      className="pmr-icon" onClick={bookmark}>
      <Bookmark size={19} fill={item.saved ? 'currentColor' : 'none'} />
    </button>
    <button type="button" disabled={saving || !item.download} onClick={download}>
      <Download size={17} />{item.download ? '下载原件' : '未开放原件下载'}
    </button>
  </>;
}

function Guide({ item, go }: Pick<Details, 'item' | 'go'>) {
  const { id, groupId, revision, retrieve, summary, body } = item;
  if (!retrieve || !groupId || !(summary || body)) return null;
  return <button type="button" className="pmr-guide" onClick={() =>
    go({ page:'agent', kind:'outline', groupId, materialId:id, agentRevision:revision })}>
    <BunnyIcon size={21}/>小铃导读
  </button>;
}

function Exercises({ auth, item, go }: Details) {
  const { groupId, id, revision } = item;
  const { data, error, reload } = useAcademic<StudentTasks>(auth, '/papers/tasks',
    { groupId, materialId:id, materialRevision:revision });
  if (error) return <button type="button" onClick={reload}>重新加载关联作业</button>;
  // Older servers may return all assignments. Never treat those as linked to the document.
  if (data?.materialId !== id || !data.items.length) return null;
  return <div className="pmr-exercises">
    <h3>关联练习</h3>
    {data.items.map(task => <button key={task.recipientId} type="button" aria-label={'打开作业 ' + task.title}
      onClick={() => go({ page:'answer', recipientId:task.recipientId })}>
      <NotebookPen size={19}/><span>{task.title}</span><small>{task.count} 题</small><ArrowUpRight size={17}/>
    </button>)}
  </div>;
}

// Personal permissions are independent of each class. Toggling retrieval for
// the owner must never rewrite a class's download, retrieval or quiz grant.
function QuickShare({ item, groups, saving, grant, details }: {
  item: MaterialDetail; groups: MaterialGroup[]; saving: boolean; details: () => void;
  grant: (id: string | undefined, active: boolean, retrieve: boolean) => void;
}) {
  const choices = groups.filter(group => group.canPublish);
  const unique = new Set(choices.map(g => g.name)).size === choices.length;
  // The list does not carry term or class codes. Identical course/class labels
  // must be resolved by the management form before changing any grant.
  const byLabel = new Map<string, MaterialGroup[]>();
  for (const group of choices) {
    const key = groupName(group);
    if (!byLabel.has(key)) byLabel.set(key, []);
    byLabel.get(key)!.push(group);
  }
  const active = new Set(item.grants.filter(g => g.active).map(g => g.groupId));
  const permissions = [item.download && '下载', item.retrieve && '小铃检索', item.quiz && '出题'].filter(Boolean);
  return <div className="pmr-share">
    <h3>班级共享</h3>
    <div className="pmr-groups">
      {!choices.length && <small>暂无可下发的教学班</small>}
      {Array.from(byLabel, ([name, matched]) => {
        if (matched.length > 1) return <button key={name} type="button" disabled={saving} onClick={details}>
          <span>{name} · {matched.length} 个同名班
            <small>已共享 {matched.filter(g => active.has(g.id)).length} 个班，请在详情核对班号</small>
          </span>
          <ArrowUpRight size={17}/>
        </button>;
        const group = matched[0];
        const shared = active.has(group.id);
        const action = shared ? '解除共享' : '共享到班级';
        const scope = !shared && permissions.length ? '允许查看、' + permissions.join('、') : '仅允许查看';
        return <label key={name}>
          <input type="checkbox" disabled={saving} aria-label={'分享到 ' + groupName(group)}
            checked={shared} onChange={() => {
              if (window.confirm('确认' + action + '？\n「' + item.title + '」 · V' + item.revision +
                '\n' + groupName(group) + (shared ? '' : '\n' + scope))) grant(group.id, !shared, item.retrieve);
            }}/>
          {unique ? group.name : groupName(group)}
        </label>;
      })}
    </div>
    <label className="pmr-retrieve"><BunnyIcon size={20}/>允许小铃检索
      <input type="checkbox" aria-label="允许小铃检索" checked={item.retrieve} disabled={saving} onChange={() => {
        if (window.confirm('确认' + (item.retrieve ? '关闭' : '开启') + '「' + item.title +
          '」的个人检索权限？\n各班权限保持不变。')) grant(undefined, true, !item.retrieve);
      }}/>
    </label>
  </div>;
}

function PreviewCard({ item, groups, auth, user, go, refresh, close, reload }:
    Omit<Preview, 'item'> & { item: MaterialDetail; reload: () => void }) {
  const { saving, write } = useMutation(auth);
  const ref = refFor(item);
  const fail = (error: unknown) => {
    auth.notify(errorText(error));
    if (accessChanged(error)) { reload(); refresh(); }
  };
  const bookmark = () => write('/materials/bookmark', { id:item.id, groupId:ref.groupId, saved:!item.saved },
    () => { reload(); refresh(); }, fail);
  const download = () => write<Blob>('/materials/download', ref, blob => triggerDownload(blob, item.filename), fail);
  const grant = (groupId: string | undefined, active: boolean, retrieve: boolean) =>
    write('/materials/grant', {
      id:item.id, revision:item.revision, groupId, active, retrieve, download:item.download, quiz:item.quiz,
    }, () => {
      auth.notify(active ? '权限已保存' : '已解除共享');
      reload();
      refresh();
    }, fail);
  const personal = item.manage && item.library === 'personal' && !item.groupId;
  const details = () => go({ page:'material', materialId:item.id, groupId:ref.groupId });
  return <>
    <div className="pmr-cover"><MaterialCover item={item} large /></div>
    <div className="pmr-title">
      <h2>{item.title}</h2>
      <small>{item.category}　·　{item.format.toUpperCase()}　·　{fileSize(item.byteSize)}　·　V{item.revision}</small>
    </div>
    {personal ? <QuickShare {...{ item, groups, saving, grant, details }}/> : <>
      <p className="pmr-abstract">{item.summary || item.body.slice(0, 240) || '暂无摘要'}</p>
      {user.active?.role === 'student' && <Exercises {...{ auth, go, item }}/>}
    </>}
    <div className="pmr-tools">
      <Original {...{ item, saving, bookmark, download }}/>
      <Guide item={item} go={go}/>
      <button type="button" className={item.quiz ? '' : 'pmr-primary'} onClick={details}>
        查看详情<ArrowUpRight size={17}/>
      </button>
    </div>
    {item.quiz && <div className="pmr-tools pmr-quiz">
      <QuizCheck auth={auth} go={go} items={[ref]} invalidate={() => { reload(); refresh(); }}/>
    </div>}
    <button type="button" className="pmr-close pmr-icon" onClick={close} aria-label="关闭预览"><X size={19}/></button>
  </>;
}

export function DesktopPreview(props: Preview) {
  const { item, auth } = props;
  const result = useLibraryRead<MaterialDetail>(auth, 'detail', { id:item.id, groupId:item.groupId || undefined });
  return <div className="pc-mp" role="region" aria-label="资料预览">
    {result.data ? <PreviewCard {...props} item={result.data} reload={result.reload}/> : <>
      <button type="button" className="pmr-close pmr-icon" onClick={props.close} aria-label="关闭预览"><X size={19}/></button>
      <Pending {...result}/>
    </>}
  </div>;
}

// The online API only extracts plain text and Markdown. Keep supplemental
// copy labelled separately and leave original downloads behind their grant.
function ReadingPane({ item, auth }: Pick<Reader, 'item' | 'auth'>) {
  const pane = useRef<HTMLDivElement>(null);
  const [scale, zoom] = useState(100);
  const auto = /^(md|txt)$/i.test(item.format);
  return <div className="pc-mr-pane" ref={pane}>
    <div className="pmr-tools">
      <span>{auto ? '解析正文' : '补充正文'}</span>
      {item.body && <>
        <button type="button" className="pmr-icon" disabled={scale <= 80} aria-label="缩小字号"
          onClick={() => zoom(scale - 10)}><Minus size={17}/></button>
        <button type="button" aria-label="还原字号" onClick={() => zoom(100)}>{scale}%</button>
        <button type="button" className="pmr-icon" disabled={scale >= 180} aria-label="放大字号"
          onClick={() => zoom(scale + 10)}><Plus size={17}/></button>
        {document.fullscreenEnabled && <button type="button" className="pmr-icon" aria-label="切换全屏阅读"
          onClick={async () => {
            try {
              if (document.fullscreenElement) await document.exitFullscreen();
              else await pane.current?.requestFullscreen();
            } catch { auth.notify('当前浏览器无法切换全屏'); }
          }}><Maximize size={17}/></button>}
      </>}
    </div>
    <article className="pc-mr-page">
      <small>{item.folder}　/　{item.category}</small>
      <h2>{item.title}</h2>
      <div className="pc-mr-copy" style={{ fontSize:scale + '%' }}>{item.body || '暂无正文'}</div>
    </article>
  </div>;
}

export function DesktopMaterialReader(props: Reader) {
  const { item, auth, go, user, management, reload } = props;
  return <div className="pc-mr">
    <div className="pmr-tools pc-mr-bar">
      <span>{item.groupId ? '课程资料' : libraries[item.library]}　/　<strong>{item.filename}</strong></span>
      <Original {...props}/>
      <Guide item={item} go={go}/>
    </div>
    <div className="pc-mr-columns">
      <div>
        {item.manage ? <div className="pc-mr-info">
          <h3>资料信息</h3>
          <div className="pc-mr-book">
            <div><h2>{item.title}</h2><small>{item.format.toUpperCase()}　·　{fileSize(item.byteSize)}</small></div>
            <MaterialCover item={item}/>
          </div>
          <div className="pc-mr-row">目录<strong>{item.folder}</strong></div>
          <div className="pc-mr-row">资料分类<strong>{item.category}</strong></div>
          {item.lessonAt && <div className="pc-mr-row">关联课次<strong>{stamp(item.lessonAt)}</strong></div>}
          <small>摘要</small><p>{item.summary || '暂无摘要'}</p>
        </div> : null}
        <ReadingPane item={item} auth={auth}/>
      </div>
      <div className="pc-mr-side">
        {!item.manage && <>
          <h3>摘要</h3><p>{item.summary || '暂无摘要'}</p>
          {item.lessonAt && <small>关联课次 · {stamp(item.lessonAt)}</small>}
          {user.active?.role === 'student' && <Exercises {...{ auth, go, item }}/>}
        </>}
        <div className="pc-mr-source">
          <strong>原件 · V{item.revision}</strong>
          <small>{item.format.toUpperCase()}　·　{fileSize(item.byteSize)}　·　{stamp(item.updatedAt)} 更新</small>
          <small>{item.retrieve && item.body ? '允许小铃检索正文' : '小铃无法检索此资料的正文'}</small>
        </div>
        {management}
        {item.quiz && <div className="pmr-tools pmr-quiz">
          <QuizCheck auth={auth} go={go} items={[refFor(item)]} invalidate={reload}/>
        </div>}
      </div>
    </div>
  </div>;
}
