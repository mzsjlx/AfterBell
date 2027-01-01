import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, Bookmark, BookOpen, ChevronDown, ChevronRight, ClipboardList, Ellipsis, FileCheck2,
  FileLock2, FlaskConical, Folder, FolderOpen, Library, LibraryBig, List, NotepadText, Plus, Presentation,
  RefreshCw, SlidersHorizontal, SwatchBook,
} from 'lucide-react';
import { SoftBackIcon } from '../components/mobile/MuseIcons';
import { MuseFileTypeIcon } from '../components/mobile/MuseFileIcon';
import { BookCoverArt } from '../components/mobile/BookCoverArt';
import { errorText, useMutation, type Route } from './study';
import { PAGE_SIZE, Pager, Pending, SearchField } from './StudyTools';
import { accessChanged, groupName, libraries, QuizCheck, refFor, stamp, useLibraryRead,
  type MaterialProps } from './MaterialTools';
import type { MaterialItem, MaterialList } from './material-api';
import './mobile-material-list.css';

const groups = [
  ['全部资料', LibraryBig], ['课堂课件', Presentation], ['平时补充', NotepadText], ['习题试卷', ClipboardList],
  ['实验指导', FlaskConical], ['拓展阅读', BookOpen], ['参考答案', FileCheck2], ['私人草稿', FileLock2],
] as const;
const labels = [['全部资料',undefined],['课件讲义','slides'],['习题参考','practice'],['已收藏','saved']] as const;
const size = (n: number) => n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' :
  n >= 1024 ? Math.ceil(n / 1024) + 'KB' : n + 'B';
const meta = (item: MaterialItem) => item.format.toUpperCase() + ' · ' + size(item.byteSize);
function FileIcon({ item, width }: {item:MaterialItem; width:number}) {
  const format = item.format.toLowerCase();
  const type = format === 'pptx' ? 'PPT' : format === 'xlsx' ? '实践案例' :
    format === 'pdf' ? 'PDF' : format === 'docx' ? 'DOC' : undefined;
  return type ? <MuseFileTypeIcon fileType={type} size={width} /> :
    <span className="ml-extension">{format.toUpperCase()}</span>;
}

type Options = MaterialProps & { data?: MaterialList; reload:()=>void; done:()=>void };
function LibraryOptions({ route, go, user, data, reload, done, onAppearance }: Options) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const sheet = ref.current!;
    sheet.showModal();
    return () => sheet.close();
  }, []);
  const { library, groupId, lessonId, limit = PAGE_SIZE } = route;
  const scope = (library: MaterialItem['library'], groupId?: string) =>
    go({ page:'materials', library, groupId, limit },true);
  const filter = (patch:Partial<Route>) => go({...route,offset:0,...patch},true);
  const course = library === 'course';
  return <dialog ref={ref} className="ml-options" aria-label="资料选项"
    onCancel={event=>{event.preventDefault();done();}} onClick={event=>{
      if (event.target===ref.current && event.clientY < ref.current.getBoundingClientRect().top) done();
    }}>
    <div className="ml-option-head"><strong>资料选项</strong><button onClick={done}>完成</button></div>
    <div className="ml-switch">
      {(Object.keys(libraries) as MaterialItem['library'][]).map(key =>
        key==='personal' && user.active?.role!=='teacher' ? null :
          <button key={key} aria-pressed={key===library}
            onClick={()=>key===library ? reload() : scope(key)}>{libraries[key]}</button>)}
    </div>
    {data && <>
      {course && <label>教学班<select aria-label="选择教学班" value={groupId || ''}
        onChange={e=>scope('course',e.target.value || undefined)}>
        <option value="">选择教学班</option>
        {data.groups.map(g=><option key={g.id} value={g.id}>{groupName(g)}</option>)}
      </select></label>}
      {(!course || groupId) && <>
        {course && user.active?.role==='teacher' &&
          <SearchField label="搜索资料" route={route} go={go}/>}
        {([['folder','目录',data.folders],['category','分类',data.categories],['format','格式',data.formats]] as const)
          .map(([field,title,choices])=><label key={field}>{title}
            <select aria-label={'筛选'+title} value={route[field] || ''} onChange={e=>filter({
              [field]:e.target.value || undefined, ...(field==='category' && {categorySet:undefined}),
            })}>
              <option value="">全部{title}</option>
              {route[field] && !choices.includes(route[field]) && <option>{route[field]}</option>}
              {choices.map(v=><option key={v} value={v}>{field==='format'?v.toUpperCase():v}</option>)}
            </select>
          </label>)}
        {course && <label>课次<select aria-label="筛选课次" value={lessonId || ''}
          onChange={e=>filter({lessonId:e.target.value || undefined})}>
          <option value="">全部课次</option>
          {lessonId && !data.lessons.some(l=>l.id===lessonId) && <option value={lessonId}>本节课</option>}
          {data.lessons.map(l=><option key={l.id} value={l.id}>{stamp(l.startedAt)}</option>)}
        </select></label>}
        <label>每页<select aria-label="每页资料" value={limit} onChange={e=>filter({limit:Number(e.target.value)})}>
          {[3,...(limit===4 || limit===6 ? [limit] : []),12,24,48].map(n=><option key={n} value={n}>{n} 份</option>)}
        </select></label>
        {user.active?.role==='teacher' ? <button aria-pressed={!!route.savedOnly}
          onClick={()=>filter({savedOnly:!route.savedOnly})}><Bookmark size={17}/>已收藏</button> :
          course && <button onClick={()=>filter({orderBy:route.orderBy==='lesson'?'category':'lesson'})}>
            {route.orderBy==='lesson'?'按分类':'按课次'}</button>}
      </>}
    </>}
    <div className="ml-option-head">
      <button onClick={reload}><RefreshCw size={16}/>刷新资料</button>
      <button onClick={onAppearance}><SwatchBook size={17}/>切换外观</button>
    </div>
  </dialog>;
}

function Recent({ data, circuits, open }: {
  data:MaterialList; circuits:boolean; open:(item:MaterialItem)=>void;
}) {
  return <div className="ml-shelf">
    <div><strong>继续学习</strong><span>已读 {data.readTotal}/{data.total} 份</span></div>
    <div className="ml-recent">{data.recent?.map((item,rank)=>{
      const index = rank===0 ? 0 : circuits ? 2 : 1;
      const action = item.opened ? '继续阅读' : '开始阅读';
      return <button key={item.id} className={'ml-jacket ml-coat'+index} onClick={()=>open(item)}
        aria-label={action+' '+item.title}>
        <BookCoverArt index={index} circuits={circuits} />
        <span>{meta(item)}</span><strong>{item.title}</strong>
        <small>{action}<ArrowRight size={14}/></small>
      </button>;
    })}</div>
  </div>;
}

function FileRows({ route, user, auth, go, data, reload }: MaterialProps & {data:MaterialList;reload:()=>void}) {
  const {library,selected=[],groupId,orderBy} = route;
  const selecting = route.selecting || selected.length > 0;
  const teacher = user.active?.role==='teacher';
  const archive = teacher && library==='course';
  const personal = teacher && library==='personal';
  const {write,saving} = useMutation(auth);
  const [closed,collapse]=useState<string[]>([]);
  const folders = new Map<string, MaterialItem[]>();
  for (const file of data.items) {
    const name = personal ? '' : orderBy==='category' || library==='school' ? file.category || '未分类' :
      file.lessonAt ? stamp(file.lessonAt) : file.folder && file.folder!=='未分组' ? file.folder :
        archive ? '未关联课次' : file.category || '拓展阅读';
    if (!folders.has(name)) folders.set(name,[]);
    folders.get(name)!.push(file);
  }
  const expanded=Array.from(folders.keys()).some(k=>!closed.includes(k));
  const row=(item:MaterialItem)=>{
    const chosen=selected.some(c=>c.id===item.id && c.revision===item.revision);
    const open=()=>go({page:'material',materialId:item.id,groupId});
    const pick=()=>{
      const others=selected.filter(c=>c.id!==item.id);
      go({...route,selected:chosen ? others : [...others,refFor(item)]},true);
    };
    return <div className="ml-row" key={item.id}>
      {teacher && selecting && item.quiz && <input type="checkbox" checked={chosen}
        aria-label={'选择资料 '+item.title} disabled={!chosen && selected.length>=100} onChange={pick}/>}
      <button className="ml-item" aria-label={'打开资料 '+item.title} onClick={open}>
        <FileIcon item={item} width={personal ? 39 : archive ? 35 : 33}/>
        <span><strong>{item.title}</strong>
          <small>{personal && (item.category || '未分类')+' · '}{meta(item)}
            {!teacher && item.opened!==undefined && (item.opened?' · 已学习':' · 未读')}
            {archive && item.audienceCount!=null && ' · '+item.viewerCount+'/'+item.audienceCount+' 已看'}
            {archive && item.library==='personal' && ' · 个人共享'}
          </small>
          {personal && item.sharedCount!=null && <small>{item.sharedCount ? '已共享 '+item.sharedCount+' 班':'仅自己可见'}</small>}
          {teacher && !item.quiz && <small>未开放出题</small>}
        </span>
      </button>
      {teacher ? <>
        {item.quiz && !selecting && <button className="ml-quiz" aria-label={'出题 '+item.title}
          onClick={()=>go({page:'compose',selected:[refFor(item)],groupId})}>出题</button>}
        <button className="ml-more" aria-label={'资料详情与操作 '+item.title} onClick={open}>
          <Ellipsis size={20}/>{item.saved && <Bookmark size={12} fill="currentColor"/>}
        </button>
      </> : <button className="ml-mark" aria-pressed={item.saved} disabled={saving}
        aria-label={(item.saved?'取消收藏 ':'收藏 ')+item.title} onClick={()=>
          write('/materials/bookmark',{id:item.id,groupId,saved:!item.saved},reload,e=>{
            auth.notify(errorText(e));if (accessChanged(e)) reload();
          })}><Bookmark size={19} fill={item.saved?'currentColor':'none'}/></button>}
    </div>;
  };
  return <>
    {archive && <div className="ml-synced"><span>已同步 {data.total} 份</span>
      <button onClick={()=>collapse(expanded ? [...folders.keys()] : [])}>{expanded?'全部收起':'全部展开'}</button></div>}
    {Array.from(folders,([key,files])=>{
      const hidden=archive && closed.includes(key);
      return <section key={key} className="ml-folder">
        {archive ? <button className="ml-chapter" aria-expanded={!hidden}
          onClick={()=>collapse(hidden ? closed.filter(k=>k!==key) : [...closed,key])}>
          <Folder size={20}/><strong>{key}</strong><span>{files.length}</span>
          {hidden?<ChevronRight size={17}/>:<ChevronDown size={17}/>}
        </button> : key && <strong className="ml-chapter-label">{key}</strong>}
        {!hidden && files.map(row)}
      </section>;
    })}
  </>;
}

export function MobileMaterialList(props: MaterialProps & {backdrop?:boolean}) {
  const {route,go,back,user,auth,backdrop}=props;
  const {library,groupId,lessonId,folder,category,format,categorySet,q,savedOnly,offset,
    limit=PAGE_SIZE,selected=[],compactShelf} = route;
  const selecting = route.selecting || selected.length > 0;
  const [options,show]=useState(false);
  const teacher=user.active?.role==='teacher';
  const personal=library==='personal';
  const course=library==='course';
  const archive=teacher && course;
  const chooseGroup=course && !groupId;
  const orderBy=route.orderBy || (archive?'lesson':'recent');
  const result=useLibraryRead<MaterialList>(auth,'list',chooseGroup ? {library:'school',limit:1} :
    {library,groupId,lessonId,folder,category,categorySet,format,q,savedOnly,limit,offset,orderBy,shelf:true});
  const {data,reload}=result;
  const group=data?.groups.find(g=>g.id===groupId);
  const title=personal?'我的资料':course?'课程资料':'学校资料';
  const filtered=!!(lessonId || folder || category || format || categorySet || q || savedOnly);
  const patch=(update:Partial<Route>)=>go({...route,offset:0,...update},true);
  const heading=teacher && course ? group?.name : group?.course;
  const counts=data?.categoryCounts || {};
  const total=Object.values(counts).reduce((n,value)=>n+value,0);
  const tab=savedOnly?'saved':categorySet;
  useEffect(()=>{
    if (!data || !selected.length || backdrop) return;
    const valid=selected.filter(c=>!data.items.some(i=>i.id===c.id && (!i.quiz || i.revision!==c.revision)));
    if (valid.length!==selected.length) go({...route,selected:valid},true);
  },[data,selected,go,route,backdrop]);
  return <div className="ml-page" data-teacher={teacher} data-library={library}>
    <header className="ml-bar">
      <button aria-label="返回" data-trial-back="page" disabled={auth.busy} onClick={back}><SoftBackIcon size={24}/></button>
      <div><h1>{title}</h1>{heading && <small>{heading}</small>}
        <button className="ml-settings" aria-label="筛选资料" aria-haspopup="dialog" onClick={()=>show(true)}>
          <ChevronDown size={14}/>
        </button>
      </div>
      {teacher ? <>
        {!!data && !chooseGroup && <button className="ml-select" aria-pressed={!!selecting}
          onClick={()=>go({...route,selecting:!selecting,selected:[]},true)}>
          {selecting?'取消':archive?'合并出题':'多选'}</button>}
        {data?.canUpload && !chooseGroup && <button className="ml-upload" aria-label="上传资料"
          onClick={()=>go({page:'upload',library,groupId,lessonId,category,folder})}>
          <Plus size={archive?22:16}/>{!archive && '上传'}</button>}
      </> : <button aria-label={compactShelf?'显示继续学习':'精简列表'}
        onClick={()=>go({...route,compactShelf:!compactShelf},true)}>{compactShelf?<Library size={19}/>:<List size={21}/>}</button>}
    </header>
    {options && <LibraryOptions {...props} data={data} reload={reload} done={()=>show(false)}/>}
    {!data ? <Pending {...result}/> : chooseGroup ?
      <button className="ml-choose" onClick={()=>show(true)}><SlidersHorizontal size={18}/>
        {data.groups.length?'选择教学班后查看课程资料':'暂无可查看的教学班'}</button> : <>
      {!archive && <SearchField route={route} go={(r,replace)=>r.q===q && !offset ? reload() : go(r,replace)}
        label="搜索资料" placeholder={teacher?'搜索资料、章节或课程':'搜索课件、例题或章节'}/>}
      {!teacher && <>
        {!filtered && !compactShelf && !offset && !!data.recent?.length &&
          <Recent data={data} circuits={!!group?.course.includes('电路')} open={item=>go({
            page:'material',materialId:item.id,groupId,
          })}/>}
        <div className="ml-tabs">{labels.map(([label,key])=>
          <button key={label} aria-pressed={tab===key && !category}
            onClick={()=>patch({category:undefined,categorySet:key==='saved'?undefined:key,savedOnly:key==='saved'})}>
            {label}</button>)}</div>
      </>}
      {personal && <div className="ml-grid">{groups.map(([label,Icon],i)=>{
        const value=i===0?undefined:label;
        return <button key={label} aria-pressed={category===value} onClick={()=>patch({category:value})}>
          <span><Icon size={24} strokeWidth={1.8}/><b>{i===0?total:counts[label] || 0}</b></span>{label}
        </button>;
      })}</div>}
      {archive && <div className="ml-switch">
        <button aria-pressed={orderBy==='lesson'} onClick={()=>patch({orderBy:'lesson'})}>按课次进度</button>
        <button aria-pressed={orderBy==='category'} onClick={()=>patch({orderBy:'category'})}>按资料类别</button>
      </div>}
      {(filtered || personal) && <div className="ml-total">
        <span>{category || (filtered?'筛选结果':'全部文件')}（{data.total}）</span>
        {filtered && <button onClick={()=>patch({q:undefined,category:undefined,categorySet:undefined,folder:undefined,
          format:undefined,savedOnly:undefined,lessonId:undefined})}>清除筛选</button>}
      </div>}
      {teacher && selecting && <div className="mat-selection">
        <strong>已选 {selected.length} 份</strong>
        <button className="mat-link" onClick={()=>go({...route,selected:[]},true)}>清空选择</button>
        <QuizCheck auth={auth} go={go} items={selected} key={JSON.stringify(selected)}
          invalidate={()=>{go({...route,selected:[]},true);reload();}}/>
      </div>}
      {data.items.length ? <FileRows {...props} data={data} reload={reload}/> :
        <div className="edu-empty"><FolderOpen size={30}/>
          {offset?'本页已无资料':filtered?'没有匹配的资料':'暂无资料'}
          {!!offset && <button onClick={()=>patch({})}>回到首页</button>}
        </div>}
      <Pager route={route} go={go} total={data.total}/>
    </>}
  </div>;
}
