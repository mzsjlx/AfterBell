import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight, Bookmark, ChevronDown, ChevronRight, Copy, Ellipsis, File, FolderOpen,
  LockKeyhole, Plus, RefreshCw, SlidersHorizontal, X,
} from 'lucide-react';
import { errorText, useMutation, type MaterialRef, type Route } from './study';
import type { MaterialItem, MaterialList } from './material-api';
import { Pager, Pending, SearchField, PAGE_SIZE } from './StudyTools';
import {
  fileSize, groupName, libraries, QuizCheck, refFor, stamp, useLibraryRead, type MaterialProps,
} from './MaterialTools';
import { MaterialCover } from './MaterialCover';
import { DesktopPreview } from './DesktopMaterialReader';
import './desktop-library.css';

type Library = MaterialItem['library'];
type Update = (patch: Partial<Route>) => void;
const tabs = [['全部资料',undefined],['课件讲义','slides'],['习题参考','practice'],['已收藏','saved']] as const;
const date = new Intl.DateTimeFormat('zh-CN', { timeZone:'Asia/Shanghai',month:'short',day:'numeric' });
const same = (ref: MaterialRef, item: MaterialItem) =>
  ref.id === item.id && ref.revision === item.revision && ref.groupId === (item.groupId || undefined);

function Selection({ route, go, auth, refresh, labels }: MaterialProps & {refresh: () => void; labels:MaterialItem[]}) {
  const selected = route.selected || [];
  const replace = (items:MaterialRef[]) => go({...route, selecting:true, selected:items}, true);
  // Display only items selected here. Never store titles in a route or use the
  // quiz endpoint for display (it records use). Compose rechecks every version.
  return <div className="pcl-selection">
    <div><strong>已选 {selected.length} 份</strong><button onClick={()=>replace([])} disabled={!selected.length}
      aria-label="清空选择">清空</button></div>
    {selected.length ? <>
      <div className="pcl-picked">{selected.map((ref,index)=>{
        const item=labels.find(i=>same(ref,i));
        const title=item?.title || '其他页资料 '+(index+1);
        return <div key={ref.id}>{item && <MaterialCover item={item}/>}
          <span><b>{title}</b><small>{item && item.category+' · '+item.format.toUpperCase()+' · '}V{ref.revision}</small></span>
          <button aria-label={'移除 '+title} onClick={()=>replace(selected.filter(c=>c.id!==ref.id))}><X size={18}/></button>
        </div>;
      })}</div>
      <div className="pcl-confirm">
        <QuizCheck auth={auth} go={go} items={selected} key={JSON.stringify(selected)}
          invalidate={()=>{ replace([]); refresh(); }}/>
      </div>
    </> : <p>勾选左侧资料，合并出题</p>}
  </div>;
}

function Filters({route,data,update,teacher}:{route:Route;data:MaterialList;update:Update;teacher:boolean}) {
  return <div className="pcl-options">
    {!teacher && route.library==='course' && <select aria-label="资料排序" value={route.orderBy || ''}
      onChange={e=>update({orderBy:(e.target.value || undefined) as Route['orderBy']})}>
      <option value="">最近更新</option><option value="lesson">按课次</option><option value="category">按分类</option>
    </select>}
    {([['folder','目录',data.folders],['category','分类',data.categories],['format','格式',data.formats]] as const)
      .map(([key,name,values])=><select key={key} aria-label={'筛选'+name} value={route[key] || ''}
        onChange={e=>update({[key]:e.target.value || undefined,...(key==='category' && {categorySet:undefined})})}>
        <option value="">全部{name}</option>
        {route[key] && !values.includes(route[key]) && <option>{route[key]}</option>}
        {values.map(v=><option key={v} value={v}>{key==='format'?v.toUpperCase():v}</option>)}
      </select>)}
    {route.library==='course' && <select aria-label="筛选课次" value={route.lessonId || ''}
      onChange={e=>update({lessonId:e.target.value || undefined})}>
      <option value="">全部课次</option>
      {route.lessonId && !data.lessons.some(l=>l.id===route.lessonId) && <option value={route.lessonId}>本节课</option>}
      {data.lessons.map(l=><option key={l.id} value={l.id}>{stamp(l.startedAt)}</option>)}
    </select>}
  </div>;
}

function StudentRows({auth,data,open,preview,refresh}:Pick<MaterialProps,'auth'> & {
  data:MaterialList; open:(item:MaterialItem)=>void; preview:(id:string)=>void; refresh:()=>void;
}) {
  const {saving,write}=useMutation(auth);
  return <div className="pcl-table">
    <div className="pcl-line"><span>资料名称</span><span>目录</span><span>大小</span><span>更新日期</span></div>
    {data.items.map(item=><div key={item.id} className="pcl-line">
      <button aria-label={'打开资料 '+item.title} onClick={()=>open(item)}>
        <File size={20}/><b>{item.title}<span>.{item.format}</span></b>
      </button>
      <span>{item.folder || '—'}</span><span>{fileSize(item.byteSize)}</span>
      <time title={stamp(item.updatedAt)}>{date.format(new Date(item.updatedAt))}</time>
      <button disabled={saving} aria-pressed={item.saved} aria-label={(item.saved?'取消收藏 ':'收藏 ')+item.title}
        onClick={()=>write('/materials/bookmark',{id:item.id,groupId:item.groupId || undefined,saved:!item.saved},refresh,
          e=>{auth.notify(errorText(e));refresh();})}><Bookmark size={20} fill={item.saved?'currentColor':'none'}/></button>
      <button aria-label={'预览资料 '+item.title} onClick={()=>preview(item.id)}><Ellipsis size={21}/></button>
    </div>)}
  </div>;
}

export default function DesktopLibrary(props:MaterialProps) {
  const {route,user,auth,go,courseHeader}=props;
  const {library='school',folder,format,category,categorySet,lessonId,groupId,q,offset=0,savedOnly,selected=[]}=route;
  const teacher=user.active?.role==='teacher';
  const personal=library==='personal', course=library==='course', chooseGroup=course && !groupId;
  const archive=teacher && course;
  const grouped=course && (teacher || !!route.orderBy);
  const selecting=teacher && (!!route.selecting || !!selected.length);
  const [showScopes,show]=useState(false);
  const [showFilters,expand]=useState(false);
  const [closed,fold]=useState<string[]>([]);
  const orderBy=route.orderBy || (archive?'lesson':'recent');
  const limit=route.limit || (personal?6:teacher?PAGE_SIZE:4);
  const result=useLibraryRead<MaterialList>(auth,'list',chooseGroup ? {library:'school',limit:1} :
    {library,groupId,lessonId,folder,category,categorySet,format,q,savedOnly,limit,offset,orderBy,shelf:true});
  const {data,reload}=result;
  const [labels,remember] = useState<MaterialItem[]>([]);
  useEffect(()=>{
    remember(previous=>selected.flatMap(ref=>
      data?.items.find(i=>same(ref,i)) ?? previous.find(i=>same(ref,i)) ?? []));
  },[data,route.selected]);
  const group=data?.groups.find(g=>g.id===groupId);
  const update:Update=patch=>go({...route,offset:0,materialId:undefined,...patch},true);
  const scope=(next:Library,id?:string)=>{
    if (library===next && (!id && !groupId || id===groupId)) return reload();
    fold([]);expand(false);show(false);
    go({page:'materials',library:next,groupId:id,limit:route.limit},true);
  };
  const open=(item:MaterialItem)=>go({page:'material',materialId:item.id,groupId:item.groupId || undefined});
  const preview=(id:string)=>go({...route,materialId:id,selecting:false,selected:[]},true);
  const active=selecting || chooseGroup ? undefined : route.materialId===undefined && personal ?
    data?.items[0] : data?.items.find(item=>item.id===route.materialId);
  const filtered=!!(q || lessonId || category || folder || format || categorySet || savedOnly);
  const recent=(!teacher && !filtered && !offset && !active && data?.recent?.filter(i=>i.opened)) || [];
  useEffect(()=>{
    if (!data || !selected.length) return;
    const valid=selected.filter(ref=>!data.items.some(i=>i.id===ref.id && (!i.quiz || !same(ref,i))));
    if (valid.length!==selected.length) go({...route,selected:valid},true);
  },[data,selected,go,route]);
  const switcher=<div className="pcl-switch">{(Object.keys(libraries) as Library[]).map(key=>
    key==='personal' && !teacher ? null :
      <button key={key} aria-pressed={key===library} onClick={()=>key===library?reload():scope(key)}>{libraries[key]}</button>)}
  </div>;
  const upload=data?.canUpload && !chooseGroup &&
    <button className="pcl-primary" onClick={()=>go({page:'upload',library,groupId,lessonId,category,folder})}>
      <Plus size={20}/>上传资料</button>;
  const multi=teacher && !chooseGroup && <button className="pcl-multi" aria-pressed={selecting}
    onClick={()=>go({...route,selecting:!selecting,selected:[],materialId:undefined},true)}>
    <Copy size={17}/>{selecting?'取消多选':archive?'合并出题':'多选'}</button>;
  const count=data && !chooseGroup && <span className="pcl-total">{personal?null:"共 "}{data.total} 份</span>;
  const header=<>
    {personal ? <><button className="pcl-heading" aria-expanded={showScopes}
      onClick={()=>show(!showScopes)} title="切换资料范围"><strong>我的资料</strong><ChevronDown size={18}/></button>{count}</> : switcher}
    {course && data && <select aria-label="选择教学班" value={groupId || ''} title={group && groupName(group)}
      onChange={e=>scope('course',e.target.value || undefined)}>
      <option value="">选择教学班</option>
      {groupId && !group && <option value={groupId}>当前教学班</option>}
      {data.groups.map(g=><option key={g.id} value={g.id}>{groupName(g)}</option>)}
    </select>}
    {!chooseGroup && <SearchField label="搜索资料" placeholder="搜索资料、章节或课程" route={route}
      go={r=>r.q===q && !offset ? reload() : update({q:r.q})}/>}
    {personal && <>{multi}{upload}</>}
  </>;
  const selectedItems=(data?.items || []).filter(i=>i.quiz);
  const select=(items:MaterialRef[])=>go({...route,selected:items,selecting:true},true);
  const picked=(item:MaterialItem)=>selected.some(c=>same(c,item));
  const all=!!selectedItems.length && selectedItems.every(picked);
  const extra=selectedItems.filter(i=>!picked(i));
  function row(item:MaterialItem) {
    const checked=picked(item);
    return <div className="pcl-file" key={item.id} data-active={active?.id===item.id || checked}>
      {item.quiz && <input type="checkbox" aria-label={'选择资料 '+item.title}
        checked={checked} disabled={!checked && selected.length>=100}
        onChange={()=>select(checked ? selected.filter(c=>c.id!==item.id) : [...selected,refFor(item)])}/>}
      <button className="pcl-name" aria-label={(selecting?'查看资料 ':'预览资料 ')+item.title}
        onClick={()=>selecting?open(item):preview(item.id)}>
        <MaterialCover item={item}/><span><b>{item.title}</b>
          <small>{item.category || '未分类'} · {item.format.toUpperCase()}
            {!personal && ' · '+fileSize(item.byteSize)+' · V'+item.revision}
            {item.viewerCount!==undefined && ' · '+item.viewerCount+'/'+item.audienceCount+' 人已读'}
            {!item.quiz && ' · 未开放出题'}</small>
        </span>
      </button>
      {personal ? <span className="pcl-share">{item.sharedCount?'已共享 '+item.sharedCount+' 班':
        <><LockKeyhole size={15}/>仅自己可见</>}</span> : <>

        {item.quiz && !selecting && <button className="pcl-quiz" aria-label={'出题 '+item.title}
          onClick={()=>go({page:'compose',selected:[refFor(item)],groupId})}>出题</button>}
      </>}
      {item.saved && <Bookmark size={16} fill="currentColor" aria-label="已收藏"/>}
      <button className="pcl-more" aria-label={'打开资料 '+item.title} title="打开资料详情" onClick={()=>open(item)}>
        {personal?<ChevronRight size={18}/>:<Ellipsis size={20}/>}
      </button>
    </div>;
  }
  const sections=new Map<string,MaterialItem[]>();
  if (grouped) for (const item of data?.items || []) {
    const key=orderBy==='lesson' ? item.lessonId || '' : item.category;
    if (!sections.has(key)) sections.set(key,[]);
    sections.get(key)!.push(item);
  }
  const studentRows=(items:MaterialItem[])=>data && <StudentRows auth={auth} data={{...data,items}}
    open={open} preview={preview} refresh={reload}/>;
  const collapsed=sections.size>0 && [...sections.keys()].every(k=>closed.includes(k));
  const reset=()=>update({savedOnly:undefined,lessonId:undefined,category:undefined,folder:undefined,
    format:undefined,q:undefined,categorySet:undefined});
  return <div className="pc-library edu-body" data-library={library} data-picking={selecting} data-ready={!!data}>
    {courseHeader && createPortal(header,courseHeader)}
    {personal && showScopes && switcher}
    {!data ? <><Pending {...result}/>{result.error && course && groupId &&
      <button onClick={()=>scope('course')}>重新选班</button>}</> : chooseGroup ?
      <div className="edu-empty"><FolderOpen size={34}/>{data.groups.length?'选择教学班后查看课程资料':'暂无可查看的教学班'}</div> : <>
      {!personal && <div className="pcl-title"><h2>{course?'课程资料':'学校资料'}</h2>{count}{multi}{upload}</div>}
      {!!recent.length && <div className="pcl-recent"><h3>最近阅读</h3>
        {recent.map(item=><button key={item.id} onClick={()=>open(item)} aria-label={'继续阅读 '+item.title}>
          <MaterialCover item={item}/><span><b>{item.title}</b>
            <small>{item.format.toUpperCase()} · {item.folder || item.category} · {fileSize(item.byteSize)}</small>
            <span className="pcl-primary">继续阅读 <ArrowUpRight size={18}/></span>
          </span>
        </button>)}</div>}
      <div className="pcl-strip"><div className="pcl-tabs">
        {archive ? (['lesson','category'] as const).map(key=>
          <button key={key} aria-pressed={key===orderBy} aria-label={key==='lesson'?'按课次':'按分类'}
            onClick={()=>{fold([]);if (key===orderBy) reload();else update({orderBy:key});}}>
            {key==='lesson'?'按课次进度':'按资料类别'}</button>) : teacher ?
          [undefined,...data.categories].map(c=><button key={c || ''} aria-pressed={category===c}
            onClick={()=>update({category:c})}>{c || '全部资料'}</button>) :
          tabs.map(([name,key])=><button key={name} aria-pressed={!category && (savedOnly?'saved':categorySet)===key}
            onClick={()=>update({category:undefined,categorySet:key==='saved'?undefined:key,savedOnly:key==='saved'})}>{name}</button>)}
      </div>
        {grouped && <button onClick={()=>fold(collapsed?[]:[...sections.keys()])}>
          {collapsed?'全部展开':'全部收起'} <ChevronDown size={16}/></button>}
        {!teacher && <select aria-label="选择目录" value={folder || ''} onChange={e=>update({folder:e.target.value || undefined})}>
          <option value="">全部目录</option>{data.folders.map(f=><option key={f}>{f}</option>)}
        </select>}
        {teacher && <button aria-label="已收藏" title="已收藏" aria-pressed={!!savedOnly}
          onClick={()=>update({savedOnly:!savedOnly})}><Bookmark size={18} fill={savedOnly?'currentColor':'none'}/></button>}
        <button aria-expanded={showFilters} onClick={()=>expand(!showFilters)}><SlidersHorizontal size={17}/>筛选</button>
        <button aria-label="刷新资料" title="刷新资料" onClick={reload}><RefreshCw size={17}/></button>
        {filtered && <button onClick={reset}>清除筛选</button>}
      </div>
      {showFilters && <Filters teacher={teacher} route={route} data={data} update={update}/>}
      <div className="pcl-grid" data-split={!!active || selecting}>
        <div className="pcl-list">
          {teacher && (selecting || personal) && <div className="pcl-caption">
            {selecting && <input type="checkbox" aria-label="全选本页" checked={all}
              disabled={!selectedItems.length || extra.length+selected.length>100}
              onChange={()=>select(all?selected.filter(c=>!selectedItems.some(i=>i.id===c.id)):
                [...selected,...extra.map(refFor)])}/>}
            {selecting?'全选本页':'资料名称'}{personal && <span>共享范围</span>}
          </div>}
          {!data.items.length ? <div className="edu-empty"><FolderOpen size={30}/>
            <span>{offset?'本页已无资料':filtered?'没有匹配的资料':'暂无资料'}</span>
            {!!offset && <button onClick={()=>update({})}>回到首页</button>}</div> :
            !grouped ? teacher ? data.items.map(row) : studentRows(data.items) : [...sections].map(([key,items])=>
                <details key={key} open={!closed.includes(key)} className="pcl-section">
                  <summary onClick={e=>{e.preventDefault();fold(closed.includes(key)?closed.filter(k=>k!==key):[...closed,key]);}}>
                    <FolderOpen size={22}/>{orderBy==='lesson' ?
                      items[0].lessonAt ? <>{stamp(items[0].lessonAt)}{items.every(i=>i.folder===items[0].folder) && '　'+items[0].folder}</> : '未关联课次' : key || '未分类'}
                    <small>{data.total>limit && '本页 '}{items.length} 份</small><ChevronDown size={18}/>
                  </summary>
                  {teacher?items.map(row):studentRows(items)}
                </details>)}
          <div className="pcl-pager">
            <select aria-label="每页资料" value={limit} onChange={e=>update({limit:Number(e.target.value)})}>
              {[3,4,6,12,24,48].map(n=><option key={n} value={n}>每页 {n} 份</option>)}
            </select>
            <Pager route={{...route,limit}} go={r=>go({...r,materialId:undefined},true)} total={data.total}/>
          </div>
        </div>
        {selecting ? <Selection {...props} refresh={reload} labels={labels}/> : active &&
          <DesktopPreview key={active.id} {...props} item={active} groups={data.groups} close={()=>preview('')} refresh={reload}/>}
      </div>
    </>}
  </div>;
}
